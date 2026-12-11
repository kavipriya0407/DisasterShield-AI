import sqlite3
import uuid
from typing import Any, Optional
from fastapi import APIRouter, Depends, Query, status

from app.database import get_connection, utc_now_iso
from app.routers.services import delete_row_by_id, update_row_by_id
from app.schemas import MonitoringIncidentCreate, MonitoringIncidentUpdate
from app.security import get_current_user
from app.services.live_feeds import (
    fetch_nasa_eonet_incidents,
    fetch_open_meteo_telemetry,
    fetch_usgs_incidents,
)

router = APIRouter(
    prefix="/api/monitoring",
    tags=["Real-Time Disaster Monitoring"],
    dependencies=[Depends(get_current_user)],
)


def _record_sync_log(
    conn: sqlite3.Connection,
    source: str,
    sync_status: str,
    fetched_count: int,
    message: str,
    now: str,
) -> None:
    conn.execute(
        """
        INSERT INTO monitoring_sync_log (source, status, fetched_count, message, last_synced_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(source) DO UPDATE SET
            status = excluded.status,
            fetched_count = excluded.fetched_count,
            message = excluded.message,
            last_synced_at = excluded.last_synced_at
        """,
        (source, sync_status, fetched_count, message, now),
    )


def _upsert_external_incidents(
    conn: sqlite3.Connection,
    incidents: list[dict[str, Any]],
    now: str,
) -> tuple[int, int]:
    inserted = 0
    updated = 0
    for inc in incidents:
        ext_id = inc.get("external_id")
        if not ext_id:
            continue
        existing = conn.execute(
            "SELECT id FROM monitoring_incidents WHERE external_id = ?",
            (ext_id,),
        ).fetchone()
        if existing:
            conn.execute(
                """
                UPDATE monitoring_incidents
                SET title = ?,
                    disaster_type = ?,
                    affected_area = ?,
                    latitude = ?,
                    longitude = ?,
                    magnitude_or_metric = ?,
                    summary = ?,
                    source_url = ?,
                    occurred_at = ?,
                    updated_at = ?
                WHERE external_id = ?
                """,
                (
                    inc["title"],
                    inc["disaster_type"],
                    inc["affected_area"],
                    inc.get("latitude"),
                    inc.get("longitude"),
                    inc.get("magnitude_or_metric", ""),
                    inc.get("summary", ""),
                    inc.get("source_url", ""),
                    inc["occurred_at"],
                    now,
                    ext_id,
                ),
            )
            updated += 1
        else:
            conn.execute(
                """
                INSERT INTO monitoring_incidents
                (external_id, source, title, disaster_type, disaster_status, alert_level, affected_area, region, latitude, longitude, magnitude_or_metric, summary, source_url, occurred_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    ext_id,
                    inc["source"],
                    inc["title"],
                    inc["disaster_type"],
                    inc["disaster_status"],
                    inc["alert_level"],
                    inc["affected_area"],
                    inc["region"],
                    inc.get("latitude"),
                    inc.get("longitude"),
                    inc.get("magnitude_or_metric", ""),
                    inc.get("summary", ""),
                    inc.get("source_url", ""),
                    inc["occurred_at"],
                    now,
                ),
            )
            inserted += 1
    return inserted, updated


def _build_overview_payload(conn: sqlite3.Connection) -> dict[str, Any]:
    counts = conn.execute(
        """
        SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN LOWER(disaster_status) = 'active' THEN 1 ELSE 0 END) AS active,
            SUM(CASE WHEN LOWER(disaster_status) = 'escalating' THEN 1 ELSE 0 END) AS escalating,
            SUM(CASE WHEN LOWER(disaster_status) = 'monitoring' THEN 1 ELSE 0 END) AS monitoring,
            SUM(CASE WHEN LOWER(disaster_status) = 'contained' THEN 1 ELSE 0 END) AS contained,
            SUM(CASE WHEN LOWER(disaster_status) = 'resolved' THEN 1 ELSE 0 END) AS resolved,
            SUM(CASE WHEN LOWER(alert_level) = 'critical' AND LOWER(disaster_status) != 'resolved' THEN 1 ELSE 0 END) AS critical,
            SUM(CASE WHEN LOWER(alert_level) = 'high' AND LOWER(disaster_status) != 'resolved' THEN 1 ELSE 0 END) AS high,
            SUM(CASE WHEN LOWER(alert_level) = 'moderate' AND LOWER(disaster_status) != 'resolved' THEN 1 ELSE 0 END) AS moderate,
            SUM(CASE WHEN LOWER(alert_level) = 'low' AND LOWER(disaster_status) != 'resolved' THEN 1 ELSE 0 END) AS low
        FROM monitoring_incidents
        """
    ).fetchone()

    by_source = [
        dict(r)
        for r in conn.execute(
            "SELECT source, COUNT(*) AS count FROM monitoring_incidents GROUP BY source ORDER BY count DESC"
        ).fetchall()
    ]
    by_type = [
        dict(r)
        for r in conn.execute(
            "SELECT disaster_type, COUNT(*) AS count FROM monitoring_incidents GROUP BY disaster_type ORDER BY count DESC"
        ).fetchall()
    ]
    affected_areas = [
        dict(r)
        for r in conn.execute(
            """
            SELECT affected_area, region, COUNT(*) AS incident_count,
                MAX(CASE alert_level
                    WHEN 'Critical' THEN 4
                    WHEN 'High' THEN 3
                    WHEN 'Moderate' THEN 2
                    ELSE 1 END) AS severity_rank
            FROM monitoring_incidents
            WHERE LOWER(disaster_status) != 'resolved'
            GROUP BY affected_area, region
            ORDER BY severity_rank DESC, incident_count DESC
            LIMIT 12
            """
        ).fetchall()
    ]
    rank_to_level = {4: "Critical", 3: "High", 2: "Moderate", 1: "Low"}
    for area in affected_areas:
        area["highest_alert_level"] = rank_to_level.get(
            area.pop("severity_rank", 2), "Moderate"
        )

    local_alerts = conn.execute(
        """
        SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN LOWER(status) = 'active' THEN 1 ELSE 0 END) AS active,
            SUM(CASE WHEN LOWER(severity) = 'critical' AND LOWER(status) != 'resolved' THEN 1 ELSE 0 END) AS critical
        FROM disaster_alerts
        """
    ).fetchone()

    open_requests = conn.execute(
        "SELECT COUNT(*) FROM rescue_requests WHERE LOWER(status) != 'completed'"
    ).fetchone()[0]

    sync_status = [
        dict(r)
        for r in conn.execute(
            "SELECT source, status, fetched_count, message, last_synced_at FROM monitoring_sync_log ORDER BY source"
        ).fetchall()
    ]

    return {
        "generated_at": utc_now_iso(),
        "incidents": {
            "total": counts["total"] or 0,
            "active": counts["active"] or 0,
            "escalating": counts["escalating"] or 0,
            "monitoring": counts["monitoring"] or 0,
            "contained": counts["contained"] or 0,
            "resolved": counts["resolved"] or 0,
            "critical": counts["critical"] or 0,
            "high": counts["high"] or 0,
            "moderate": counts["moderate"] or 0,
            "low": counts["low"] or 0,
        },
        "by_source": by_source,
        "by_type": by_type,
        "affected_areas": affected_areas,
        "local_command_summary": {
            "alerts_total": local_alerts["total"] or 0,
            "alerts_active": local_alerts["active"] or 0,
            "alerts_critical": local_alerts["critical"] or 0,
            "open_rescue_requests": open_requests or 0,
        },
        "sync_status": sync_status,
    }


@router.get("/overview")
def get_monitoring_overview():
    conn = get_connection()
    try:
        return _build_overview_payload(conn)
    finally:
        conn.close()


@router.post("/sync")
def sync_live_disaster_feeds():
    now = utc_now_iso()
    usgs_res = fetch_usgs_incidents()
    eonet_res = fetch_nasa_eonet_incidents()
    weather_res = fetch_open_meteo_telemetry()

    conn = get_connection()
    try:
        sync_results = []
        for res in (usgs_res, eonet_res):
            inserted, updated = 0, 0
            if res["incidents"]:
                inserted, updated = _upsert_external_incidents(
                    conn, res["incidents"], now
                )
            _record_sync_log(
                conn,
                res["source"],
                res["status"],
                len(res["incidents"]),
                res["message"],
                now,
            )
            sync_results.append(
                {
                    "source": res["source"],
                    "status": res["status"],
                    "fetched": len(res["incidents"]),
                    "inserted": inserted,
                    "updated": updated,
                    "message": res["message"],
                }
            )

        _record_sync_log(
            conn,
            weather_res["source"],
            weather_res["status"],
            len(weather_res["sectors"]),
            weather_res["message"],
            now,
        )
        conn.commit()
        overview = _build_overview_payload(conn)
        return {
            "synced_at": now,
            "sync_results": sync_results,
            "weather": weather_res,
            "overview": overview,
        }
    finally:
        conn.close()


@router.get("/weather")
def get_live_weather_telemetry():
    now = utc_now_iso()
    weather_res = fetch_open_meteo_telemetry()
    conn = get_connection()
    try:
        _record_sync_log(
            conn,
            weather_res["source"],
            weather_res["status"],
            len(weather_res["sectors"]),
            weather_res["message"],
            now,
        )
        conn.commit()
    finally:
        conn.close()
    return {"fetched_at": now, **weather_res}


@router.get("/incidents")
def list_monitoring_incidents(
    source: Optional[str] = Query(default=None),
    alert_level: Optional[str] = Query(default=None),
    disaster_status: Optional[str] = Query(default=None),
    disaster_type: Optional[str] = Query(default=None),
    region: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
):
    clauses: list[str] = []
    params: list[Any] = []

    if source and source.lower() != "all":
        clauses.append("LOWER(source) = LOWER(?)")
        params.append(source.strip())
    if alert_level and alert_level.lower() != "all":
        clauses.append("LOWER(alert_level) = LOWER(?)")
        params.append(alert_level.strip())
    if disaster_status and disaster_status.lower() != "all":
        clauses.append("LOWER(disaster_status) = LOWER(?)")
        params.append(disaster_status.strip())
    if disaster_type and disaster_type.lower() != "all":
        clauses.append("LOWER(disaster_type) = LOWER(?)")
        params.append(disaster_type.strip())
    if region and region.lower() != "all":
        clauses.append("LOWER(region) = LOWER(?)")
        params.append(region.strip())
    if q and q.strip():
        like = f"%{q.strip()}%"
        clauses.append(
            "(title LIKE ? OR affected_area LIKE ? OR disaster_type LIKE ? OR summary LIKE ?)"
        )
        params.extend([like, like, like, like])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    conn = get_connection()
    try:
        rows = conn.execute(
            f"""
            SELECT * FROM monitoring_incidents
            {where_sql}
            ORDER BY occurred_at DESC, id DESC
            """,
            params,
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


@router.post("/incidents", status_code=status.HTTP_201_CREATED)
def create_monitoring_incident(payload: MonitoringIncidentCreate):
    now = utc_now_iso()
    ext_id = f"local:{uuid.uuid4().hex[:12]}"
    conn = get_connection()
    try:
        cursor = conn.execute(
            """
            INSERT INTO monitoring_incidents
            (external_id, source, title, disaster_type, disaster_status, alert_level, affected_area, region, latitude, longitude, magnitude_or_metric, summary, source_url, occurred_at, updated_at)
            VALUES (?, 'LOCAL', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)
            """,
            (
                ext_id,
                payload.title.strip(),
                payload.disaster_type.strip(),
                payload.disaster_status.strip(),
                payload.alert_level.strip(),
                payload.affected_area.strip(),
                payload.region.strip(),
                payload.latitude,
                payload.longitude,
                payload.magnitude_or_metric.strip(),
                payload.summary.strip(),
                now,
                now,
            ),
        )
        conn.commit()
        created = conn.execute(
            "SELECT * FROM monitoring_incidents WHERE id = ?", (cursor.lastrowid,)
        ).fetchone()
        return dict(created)
    finally:
        conn.close()


@router.patch("/incidents/{incident_id}")
def update_monitoring_incident(
    incident_id: int, payload: MonitoringIncidentUpdate
):
    updates = {
        k: v.strip() if isinstance(v, str) else v
        for k, v in payload.model_dump(exclude_unset=True).items()
    }
    return update_row_by_id(
        "monitoring_incidents", incident_id, updates, "Monitoring incident"
    )


@router.delete("/incidents/{incident_id}")
def delete_monitoring_incident(incident_id: int):
    return delete_row_by_id(
        "monitoring_incidents", incident_id, "Monitoring incident"
    )
