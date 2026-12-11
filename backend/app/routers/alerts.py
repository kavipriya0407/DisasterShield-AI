from typing import Any, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.database import get_connection, utc_now_iso
from app.schemas import SosRequestCreate
from app.security import get_current_user

router = APIRouter(
    prefix="/api/alerts",
    tags=["Emergency Alerts & Notifications"],
    dependencies=[Depends(get_current_user)],
)

SAFETY_PROTOCOLS = {
    "flood": [
        "Move to higher ground immediately and avoid walking or driving through floodwater.",
        "Disconnect main electrical breakers if water approaches interior outlets.",
        "Keep emergency go-bag, potable water, and communication devices charged.",
    ],
    "cyclone": [
        "Stay indoors away from glass windows and secure loose exterior objects.",
        "Monitor official marine/coastal evacuation bulletins and backup power reserves.",
        "Prepare medical kits and remain sheltered until official all-clear.",
    ],
    "wildfire": [
        "Close all windows/vents, switch HVAC to recirculate, and wear N95 protection in smoke.",
        "Keep primary and secondary evacuation routes clear of vehicles.",
        "Follow local fire authority perimeter orders immediately.",
    ],
}


def _protocol_for_title(title: str) -> list[str]:
    low = title.lower()
    if "flood" in low or "river" in low:
        return SAFETY_PROTOCOLS["flood"]
    if "cyclone" in low or "gale" in low or "storm" in low:
        return SAFETY_PROTOCOLS["cyclone"]
    if "fire" in low or "smoke" in low:
        return SAFETY_PROTOCOLS["wildfire"]
    return [
        "Follow instructions from regional Rescue Authorities and emergency services.",
        "Keep emergency communication channels clear and check nearby shelter availability.",
    ]


@router.get("")
def list_emergency_alerts(
    region: Optional[str] = Query(default=None),
    severity: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    current_user: dict = Depends(get_current_user),
):
    clauses: list[str] = []
    params: list[Any] = [current_user["id"]]

    if region and region.lower() != "all":
        clauses.append("LOWER(a.region) = LOWER(?)")
        params.append(region.strip())
    if severity and severity.lower() != "all":
        clauses.append("LOWER(a.severity) = LOWER(?)")
        params.append(severity.strip())
    if status_filter and status_filter.lower() != "all":
        clauses.append("LOWER(a.status) = LOWER(?)")
        params.append(status_filter.strip())

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    conn = get_connection()
    try:
        rows = conn.execute(
            f"""
            SELECT a.*,
                CASE WHEN ack.user_id IS NOT NULL THEN 1 ELSE 0 END AS acknowledged,
                ack.acknowledged_at
            FROM disaster_alerts a
            LEFT JOIN alert_acknowledgements ack
                ON ack.alert_id = a.id AND ack.user_id = ?
            {where_sql}
            ORDER BY a.id DESC
            """,
            params,
        ).fetchall()

        result = []
        for row in rows:
            item = dict(row)
            item["is_demo"] = bool(item.get("is_demo", 0))
            item["acknowledged"] = bool(item.get("acknowledged", 0))
            item["instructions"] = _protocol_for_title(item.get("title", ""))
            result.append(item)
        return result
    finally:
        conn.close()


@router.post("/{alert_id}/acknowledge")
def toggle_alert_acknowledgement(
    alert_id: int,
    current_user: dict = Depends(get_current_user),
):
    conn = get_connection()
    try:
        exists = conn.execute(
            "SELECT id FROM disaster_alerts WHERE id = ?", (alert_id,)
        ).fetchone()
        if not exists:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Alert not found.",
            )

        existing_ack = conn.execute(
            "SELECT 1 FROM alert_acknowledgements WHERE alert_id = ? AND user_id = ?",
            (alert_id, current_user["id"]),
        ).fetchone()

        if existing_ack:
            conn.execute(
                "DELETE FROM alert_acknowledgements WHERE alert_id = ? AND user_id = ?",
                (alert_id, current_user["id"]),
            )
            acknowledged = False
        else:
            conn.execute(
                "INSERT INTO alert_acknowledgements (alert_id, user_id, acknowledged_at) VALUES (?, ?, ?)",
                (alert_id, current_user["id"], utc_now_iso()),
            )
            acknowledged = True

        conn.commit()
        return {"alert_id": alert_id, "acknowledged": acknowledged}
    finally:
        conn.close()


@router.get("/notifications")
def get_live_notifications(current_user: dict = Depends(get_current_user)):
    conn = get_connection()
    try:
        # 1. Unacknowledged active/monitoring alerts from SQLite
        alert_rows = conn.execute(
            """
            SELECT a.id, a.title, a.severity, a.region, a.status, a.updated_at,
                   CASE WHEN ack.user_id IS NOT NULL THEN 1 ELSE 0 END AS acknowledged
            FROM disaster_alerts a
            LEFT JOIN alert_acknowledgements ack
                ON ack.alert_id = a.id AND ack.user_id = ?
            WHERE LOWER(a.status) != 'resolved'
            ORDER BY a.id DESC
            LIMIT 10
            """,
            (current_user["id"],),
        ).fetchall()

        # 2. High/Critical live monitoring incidents
        mon_rows = conn.execute(
            """
            SELECT id, source, title, disaster_type, alert_level, affected_area, occurred_at
            FROM monitoring_incidents
            WHERE LOWER(disaster_status) != 'resolved'
              AND LOWER(alert_level) IN ('critical', 'high')
            ORDER BY id DESC
            LIMIT 6
            """
        ).fetchall()

        # 3. Pending SOS / rescue requests count
        pending_requests = conn.execute(
            "SELECT COUNT(*) FROM rescue_requests WHERE LOWER(status) = 'pending'"
        ).fetchone()[0]

        notifications = []
        for r in alert_rows:
            notifications.append(
                {
                    "id": f"alert-{r['id']}",
                    "kind": "Alert",
                    "title": r["title"],
                    "severity": r["severity"],
                    "region": r["region"],
                    "acknowledged": bool(r["acknowledged"]),
                    "timestamp": r["updated_at"],
                }
            )
        for m in mon_rows:
            notifications.append(
                {
                    "id": f"mon-{m['id']}",
                    "kind": f"Live {m['source']}",
                    "title": m["title"],
                    "severity": m["alert_level"],
                    "region": m["affected_area"],
                    "acknowledged": False,
                    "timestamp": m["occurred_at"],
                }
            )

        unread_alerts = sum(1 for r in alert_rows if not r["acknowledged"])
        return {
            "unread_count": unread_alerts + len(mon_rows),
            "unacknowledged_alerts": unread_alerts,
            "pending_rescue_requests": pending_requests,
            "items": notifications[:12],
        }
    finally:
        conn.close()


@router.get("/dashboard-stats")
def get_dashboard_stats(
    region: Optional[str] = Query(default=None),
    current_user: dict = Depends(get_current_user),
):
    """Return dynamic SQLite dashboard statistics scoped by logged-in user ID, role, and region."""
    role = str(current_user.get("role") or "USER").upper()
    assigned_region = str(current_user.get("region") or "All Regions").strip()

    if region and region.strip().lower() not in {"all", "all regions"}:
        effective_region = region.strip()
    elif region and region.strip().lower() in {"all", "all regions"}:
        effective_region = "All Regions"
    elif role != "ADMIN" and assigned_region.lower() != "all regions":
        effective_region = assigned_region
    else:
        effective_region = "All Regions"

    region_where = ""
    region_params: list[Any] = []
    if effective_region != "All Regions":
        region_where = " AND LOWER(region) = LOWER(?)"
        region_params = [effective_region]

    conn = get_connection()
    try:
        alerts_row = conn.execute(
            f"""
            SELECT
                COUNT(*) AS total_alerts,
                SUM(CASE WHEN LOWER(status) IN ('active', 'monitoring') THEN 1 ELSE 0 END) AS active_alerts,
                SUM(CASE WHEN LOWER(status) IN ('active', 'monitoring') AND LOWER(severity) = 'critical' THEN 1 ELSE 0 END) AS critical_alerts,
                SUM(CASE WHEN LOWER(status) IN ('active', 'monitoring') AND ack.user_id IS NOT NULL THEN 1 ELSE 0 END) AS acknowledged_by_user,
                SUM(CASE WHEN LOWER(status) IN ('active', 'monitoring') AND ack.user_id IS NULL THEN 1 ELSE 0 END) AS unacknowledged_by_user
            FROM disaster_alerts da
            LEFT JOIN alert_acknowledgements ack
              ON ack.alert_id = da.id AND ack.user_id = ?
            WHERE 1=1 {region_where}
            """,
            [current_user["id"], *region_params],
        ).fetchone()

        req_row = conn.execute(
            f"""
            SELECT
                COUNT(*) AS total_requests,
                SUM(CASE WHEN LOWER(status) = 'pending' THEN 1 ELSE 0 END) AS pending_requests,
                SUM(CASE WHEN (user_id = ? OR (user_id IS NULL AND LOWER(requested_by) = LOWER(?))) THEN 1 ELSE 0 END) AS user_requests,
                SUM(CASE WHEN (user_id = ? OR (user_id IS NULL AND LOWER(requested_by) = LOWER(?))) AND LOWER(status) = 'pending' THEN 1 ELSE 0 END) AS user_pending_requests
            FROM rescue_requests
            WHERE 1=1 {region_where}
            """,
            [
                current_user["id"],
                current_user["name"],
                current_user["id"],
                current_user["name"],
                *region_params,
            ],
        ).fetchone()

        missions_row = conn.execute(
            f"""
            SELECT
                COUNT(*) AS total_missions,
                SUM(CASE WHEN LOWER(status) IN ('assigned', 'in progress', 'en route', 'dispatched') THEN 1 ELSE 0 END) AS active_missions
            FROM rescue_missions
            WHERE 1=1 {region_where}
            """,
            region_params,
        ).fetchone()

        mon_active = conn.execute(
            "SELECT COUNT(*) FROM monitoring_incidents WHERE LOWER(disaster_status) != 'resolved'"
        ).fetchone()[0]

        pred_count = conn.execute(
            f"SELECT COUNT(*) FROM risk_predictions WHERE 1=1 {region_where}",
            region_params,
        ).fetchone()[0]

        if role == "ADMIN":
            users_row = conn.execute(
                """
                SELECT
                    SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_users,
                    SUM(CASE WHEN UPPER(role) = 'RESCUE_AUTHORITY' THEN 1 ELSE 0 END) AS authorities,
                    SUM(CASE WHEN UPPER(role) IN ('USER', 'RESPONDER') THEN 1 ELSE 0 END) AS field_users
                FROM users
                """
            ).fetchone()
            active_users = users_row["active_users"] or 0
            authorities = users_row["authorities"] or 0
            field_users = users_row["field_users"] or 0
            role_metric = {
                "label": "Active Platform Accounts",
                "value": active_users,
                "subtext": f"{authorities} rescue authorities • {field_users} user accounts",
            }
        elif role == "RESCUE_AUTHORITY":
            pending_req = req_row["pending_requests"] or 0
            active_mis = missions_row["active_missions"] or 0
            role_metric = {
                "label": "Command Dispatch Queue",
                "value": pending_req + active_mis,
                "subtext": f"{pending_req} pending requests • {active_mis} active missions in {effective_region}",
            }
        else:
            user_reqs = req_row["user_requests"] or 0
            user_pending = req_row["user_pending_requests"] or 0
            role_metric = {
                "label": "My Submitted SOS & Requests",
                "value": user_reqs,
                "subtext": f"{user_pending} awaiting dispatch • ID #{current_user['id']}",
            }

        return {
            "user_context": {
                "user_id": current_user["id"],
                "name": current_user["name"],
                "role": role,
                "assigned_region": assigned_region,
                "effective_region": effective_region,
            },
            "alerts": {
                "total": alerts_row["total_alerts"] or 0,
                "active": alerts_row["active_alerts"] or 0,
                "critical": alerts_row["critical_alerts"] or 0,
                "acknowledged_by_user": alerts_row["acknowledged_by_user"] or 0,
                "unacknowledged_by_user": alerts_row["unacknowledged_by_user"] or 0,
            },
            "operations": {
                "pending_rescue_requests": req_row["pending_requests"] or 0,
                "active_missions": missions_row["active_missions"] or 0,
                "monitoring_incidents": mon_active or 0,
                "risk_predictions": pred_count or 0,
                "user_submitted_requests": req_row["user_requests"] or 0,
            },
            "role_metric": role_metric,
        }
    finally:
        conn.close()


@router.post("/sos", status_code=status.HTTP_201_CREATED)
def submit_sos_signal(
    payload: SosRequestCreate,
    current_user: dict = Depends(get_current_user),
):
    now = utc_now_iso()
    title = f"SOS: {payload.category.strip()} — {payload.location.strip()}"
    description = (
        payload.notes.strip()
        or f"Emergency SOS signal submitted via command dashboard by {current_user['name']}."
    )
    conn = get_connection()
    try:
        cursor = conn.execute(
            """
            INSERT INTO rescue_requests
            (title, description, location, region, severity, status, requested_by, user_id, affected_people, priority, is_demo, created_at, updated_at)
            VALUES (?, ?, ?, ?, 'Critical', 'Pending', ?, ?, ?, 'Critical', 0, ?, ?)
            """,
            (
                title,
                description,
                payload.location.strip(),
                payload.region.strip(),
                current_user["name"],
                current_user["id"],
                payload.affected_people,
                now,
                now,
            ),
        )
        conn.commit()
        req_id = cursor.lastrowid
        return {
            "id": req_id,
            "reference_code": f"SOS-{req_id:05d}",
            "status": "Pending",
            "region": payload.region.strip(),
            "location": payload.location.strip(),
            "category": payload.category.strip(),
            "created_at": now,
        }
    finally:
        conn.close()
