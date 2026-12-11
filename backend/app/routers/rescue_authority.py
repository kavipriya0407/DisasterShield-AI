import sqlite3
from typing import Any, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.database import get_connection, utc_now_iso
from app.schemas import (
    RescueIncidentStatusUpdate,
    RescueMissionUpdate,
    RescueRequestCreate,
    RescueRequestStatusUpdate,
    RescueTeamStatusUpdate,
)
from app.security import require_rescue_authority

router = APIRouter(
    prefix="/api/rescue",
    tags=["Rescue Authority"],
    dependencies=[Depends(require_rescue_authority)],
)

VALID_REQUEST_STATUSES = ["Pending", "Accepted", "In Progress", "Completed"]
VALID_MISSION_STATUSES = ["Accepted", "In Progress", "Completed"]
VALID_INCIDENT_STATUSES = ["Active", "Monitoring", "Resolved"]
VALID_TEAM_AVAILABILITIES = ["Available", "Deployed", "Standby", "Maintenance"]


def _serialize_row(row: sqlite3.Row) -> dict[str, Any]:
    item = dict(row)
    if "is_demo" in item:
        item["is_demo"] = bool(item["is_demo"])
    return item


def _region_filter(user_region: str) -> tuple[str, list[Any]]:
    if not user_region or user_region.lower() == "all regions":
        return "", []
    return "WHERE LOWER(region) = LOWER(?)", [user_region]


def _enforce_region_access(user_region: str, record_region: str) -> None:
    if (
        user_region
        and user_region.lower() != "all regions"
        and record_region
        and record_region.lower() != user_region.lower()
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Access restricted to your assigned region ({user_region}).",
        )


def _resolve_team_info(
    conn: sqlite3.Connection,
    team_id: Optional[int],
    user_region: str,
) -> tuple[Optional[int], str]:
    if team_id is None:
        return None, ""
    team = conn.execute(
        "SELECT id, team_code, name, region FROM fire_rescue_teams WHERE id = ?",
        (team_id,),
    ).fetchone()
    if not team:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assigned rescue team not found.",
        )
    _enforce_region_access(user_region, team["region"])
    return team["id"], f"{team['team_code']} • {team['name']}"


# --- 1. Rescue Authority Overview ---
@router.get("/overview")
def get_rescue_overview(current_user: dict = Depends(require_rescue_authority)):
    conn = get_connection()
    try:
        user_region = current_user.get("region") or "All Regions"
        where_reg, reg_params = _region_filter(user_region)

        incidents_row = conn.execute(
            f"""
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN LOWER(status) = 'active' THEN 1 ELSE 0 END) AS active,
                SUM(CASE WHEN LOWER(severity) = 'critical' AND LOWER(status) != 'resolved' THEN 1 ELSE 0 END) AS critical
            FROM disaster_alerts
            {where_reg}
            """,
            reg_params,
        ).fetchone()

        requests_row = conn.execute(
            f"""
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN LOWER(status) = 'pending' THEN 1 ELSE 0 END) AS pending,
                SUM(CASE WHEN LOWER(status) = 'accepted' THEN 1 ELSE 0 END) AS accepted,
                SUM(CASE WHEN LOWER(status) = 'in progress' THEN 1 ELSE 0 END) AS in_progress,
                SUM(CASE WHEN LOWER(status) = 'completed' THEN 1 ELSE 0 END) AS completed
            FROM rescue_requests
            {where_reg}
            """,
            reg_params,
        ).fetchone()

        missions_row = conn.execute(
            """
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN LOWER(status) IN ('accepted', 'in progress') THEN 1 ELSE 0 END) AS active,
                SUM(CASE WHEN LOWER(status) = 'completed' THEN 1 ELSE 0 END) AS completed
            FROM rescue_missions
            WHERE assigned_authority_id = ?
            """,
            (current_user["id"],),
        ).fetchone()

        teams_row = conn.execute(
            f"""
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN LOWER(availability) IN ('available', 'standby') THEN 1 ELSE 0 END) AS ready,
                SUM(CASE WHEN LOWER(availability) = 'deployed' THEN 1 ELSE 0 END) AS deployed,
                COALESCE(SUM(members_count), 0) AS total_members
            FROM fire_rescue_teams
            {where_reg}
            """,
            reg_params,
        ).fetchone()

        amb_row = conn.execute(
            f"""
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN LOWER(availability) = 'available' THEN 1 ELSE 0 END) AS available,
                SUM(CASE WHEN LOWER(availability) = 'deployed' THEN 1 ELSE 0 END) AS deployed
            FROM ambulances
            {where_reg}
            """,
            reg_params,
        ).fetchone()

        hosp_row = conn.execute(
            f"""
            SELECT
                COUNT(*) AS total,
                COALESCE(SUM(available_beds), 0) AS available_beds,
                COALESCE(SUM(icu_available), 0) AS icu_available
            FROM hospitals
            {where_reg}
            """,
            reg_params,
        ).fetchone()

        res_row = conn.execute(
            f"""
            SELECT
                COUNT(*) AS total_items,
                COALESCE(SUM(total_quantity), 0) AS total_units,
                COALESCE(SUM(allocated_quantity), 0) AS allocated_units
            FROM emergency_resources
            {where_reg}
            """,
            reg_params,
        ).fetchone()

        return {
            "generated_at": utc_now_iso(),
            "user_region": user_region,
            "incidents": {
                "total": incidents_row["total"] or 0,
                "active": incidents_row["active"] or 0,
                "critical": incidents_row["critical"] or 0,
            },
            "requests": {
                "total": requests_row["total"] or 0,
                "pending": requests_row["pending"] or 0,
                "accepted": requests_row["accepted"] or 0,
                "in_progress": requests_row["in_progress"] or 0,
                "completed": requests_row["completed"] or 0,
            },
            "missions": {
                "total": missions_row["total"] or 0,
                "active": missions_row["active"] or 0,
                "completed": missions_row["completed"] or 0,
            },
            "teams": {
                "total": teams_row["total"] or 0,
                "ready": teams_row["ready"] or 0,
                "deployed": teams_row["deployed"] or 0,
                "total_members": teams_row["total_members"] or 0,
            },
            "ambulances": {
                "total": amb_row["total"] or 0,
                "available": amb_row["available"] or 0,
                "deployed": amb_row["deployed"] or 0,
            },
            "hospitals": {
                "total": hosp_row["total"] or 0,
                "available_beds": hosp_row["available_beds"] or 0,
                "icu_available": hosp_row["icu_available"] or 0,
            },
            "resources": {
                "total_items": res_row["total_items"] or 0,
                "total_units": res_row["total_units"] or 0,
                "allocated_units": res_row["allocated_units"] or 0,
                "remaining_units": (res_row["total_units"] or 0) - (res_row["allocated_units"] or 0),
            },
        }
    finally:
        conn.close()


# --- 2. Rescue Requests ---
@router.get("/requests")
def list_rescue_requests(
    status_filter: Optional[str] = Query(default=None),
    severity: Optional[str] = Query(default=None),
    region: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
    current_user: dict = Depends(require_rescue_authority),
):
    clauses: list[str] = []
    params: list[Any] = []

    user_region = current_user.get("region") or "All Regions"
    if user_region.lower() != "all regions":
        clauses.append("LOWER(region) = LOWER(?)")
        params.append(user_region)
    elif region and region.lower() != "all":
        clauses.append("LOWER(region) = LOWER(?)")
        params.append(region.strip())

    if status_filter and status_filter.lower() != "all":
        clauses.append("LOWER(status) = LOWER(?)")
        params.append(status_filter.strip())

    if severity and severity.lower() != "all":
        clauses.append("LOWER(severity) = LOWER(?)")
        params.append(severity.strip())

    if q and q.strip():
        like = f"%{q.strip()}%"
        clauses.append(
            "(title LIKE ? OR description LIKE ? OR location LIKE ? OR requested_by LIKE ?)"
        )
        params.extend([like, like, like, like])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    conn = get_connection()
    try:
        rows = conn.execute(
            f"SELECT * FROM rescue_requests {where_sql} ORDER BY id DESC",
            params,
        ).fetchall()
        return [_serialize_row(r) for r in rows]
    finally:
        conn.close()


@router.post("/requests", status_code=status.HTTP_201_CREATED)
def create_rescue_request(
    payload: RescueRequestCreate,
    current_user: dict = Depends(require_rescue_authority),
):
    user_region = current_user.get("region") or "All Regions"
    target_region = (payload.region or "").strip() or (
        "Metro Basin" if user_region.lower() == "all regions" else user_region
    )
    _enforce_region_access(user_region, target_region)

    now = utc_now_iso()
    conn = get_connection()
    try:
        cursor = conn.execute(
            """
            INSERT INTO rescue_requests
            (title, description, location, region, severity, status, requested_by, affected_people, priority, is_demo, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 'Pending', ?, ?, ?, 1, ?, ?)
            """,
            (
                payload.title.strip(),
                payload.description.strip(),
                payload.location.strip(),
                target_region,
                payload.severity.strip(),
                payload.requested_by.strip() or current_user["name"],
                payload.affected_people,
                payload.priority.strip(),
                now,
                now,
            ),
        )
        conn.commit()
        created = conn.execute(
            "SELECT * FROM rescue_requests WHERE id = ?", (cursor.lastrowid,)
        ).fetchone()
        return _serialize_row(created)
    finally:
        conn.close()


@router.patch("/requests/{request_id}/status")
def update_request_status(
    request_id: int,
    payload: RescueRequestStatusUpdate,
    current_user: dict = Depends(require_rescue_authority),
):
    new_status = payload.status.strip()
    if new_status not in VALID_REQUEST_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Status must be one of: {', '.join(VALID_REQUEST_STATUSES)}",
        )

    user_region = current_user.get("region") or "All Regions"
    conn = get_connection()
    try:
        existing = conn.execute(
            "SELECT * FROM rescue_requests WHERE id = ?", (request_id,)
        ).fetchone()
        if not existing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Rescue request not found",
            )
        _enforce_region_access(user_region, existing["region"])

        now = utc_now_iso()
        team_id, team_name = _resolve_team_info(
            conn, payload.assigned_team_id, user_region
        )

        updates: dict[str, Any] = {"status": new_status, "updated_at": now}
        if new_status in ("Accepted", "In Progress") and not existing["assigned_authority_id"]:
            updates["assigned_authority_id"] = current_user["id"]
            updates["assigned_authority_name"] = current_user["name"]
        elif new_status == "Accepted":
            updates["assigned_authority_id"] = current_user["id"]
            updates["assigned_authority_name"] = current_user["name"]

        set_clause = ", ".join(f"{col} = ?" for col in updates.keys())
        values = list(updates.values()) + [request_id]
        conn.execute(
            f"UPDATE rescue_requests SET {set_clause} WHERE id = ?", values
        )

        existing_mission = conn.execute(
            "SELECT * FROM rescue_missions WHERE request_id = ? ORDER BY id DESC LIMIT 1",
            (request_id,),
        ).fetchone()

        if new_status == "Accepted":
            if existing_mission:
                conn.execute(
                    """
                    UPDATE rescue_missions
                    SET status = 'Accepted',
                        assigned_authority_id = ?,
                        assigned_authority_name = ?,
                        assigned_team_id = COALESCE(?, assigned_team_id),
                        assigned_team_name = CASE WHEN ? != '' THEN ? ELSE assigned_team_name END,
                        notes = CASE WHEN ? IS NOT NULL THEN ? ELSE notes END,
                        updated_at = ?
                    WHERE id = ?
                    """,
                    (
                        current_user["id"],
                        current_user["name"],
                        team_id,
                        team_name,
                        team_name,
                        payload.notes,
                        payload.notes or "",
                        now,
                        existing_mission["id"],
                    ),
                )
            else:
                mission_code = f"MSN-{request_id:04d}-{current_user['id']}"
                code_conflict = conn.execute(
                    "SELECT 1 FROM rescue_missions WHERE mission_code = ?",
                    (mission_code,),
                ).fetchone()
                if code_conflict:
                    mission_code = f"MSN-{request_id:04d}-{current_user['id']}-{int(existing['id'])}"
                conn.execute(
                    """
                    INSERT INTO rescue_missions
                    (request_id, mission_code, title, status, assigned_team_id, assigned_team_name, assigned_authority_id, assigned_authority_name, location, region, notes, is_demo, created_at, updated_at)
                    VALUES (?, ?, ?, 'Accepted', ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
                    """,
                    (
                        request_id,
                        mission_code,
                        existing["title"],
                        team_id,
                        team_name,
                        current_user["id"],
                        current_user["name"],
                        existing["location"],
                        existing["region"],
                        (payload.notes or "").strip(),
                        now,
                        now,
                    ),
                )
        elif existing_mission and new_status in ("In Progress", "Completed"):
            extra_set = ""
            extra_vals: list[Any] = []
            if new_status == "In Progress" and not existing_mission["started_at"]:
                extra_set = ", started_at = ?"
                extra_vals.append(now)
            elif new_status == "Completed":
                extra_set = ", completed_at = ?"
                extra_vals.append(now)
            conn.execute(
                f"UPDATE rescue_missions SET status = ?, updated_at = ?{extra_set} WHERE id = ?",
                [new_status, now, *extra_vals, existing_mission["id"]],
            )

        conn.commit()
        updated = conn.execute(
            "SELECT * FROM rescue_requests WHERE id = ?", (request_id,)
        ).fetchone()
        return _serialize_row(updated)
    finally:
        conn.close()


# --- 3. Rescue Missions ---
@router.get("/missions")
def list_rescue_missions(
    status_filter: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
    current_user: dict = Depends(require_rescue_authority),
):
    clauses = ["assigned_authority_id = ?"]
    params: list[Any] = [current_user["id"]]

    if status_filter and status_filter.lower() != "all":
        clauses.append("LOWER(status) = LOWER(?)")
        params.append(status_filter.strip())

    if q and q.strip():
        like = f"%{q.strip()}%"
        clauses.append(
            "(mission_code LIKE ? OR title LIKE ? OR location LIKE ? OR assigned_team_name LIKE ?)"
        )
        params.extend([like, like, like, like])

    where_sql = f"WHERE {' AND '.join(clauses)}"
    conn = get_connection()
    try:
        rows = conn.execute(
            f"SELECT * FROM rescue_missions {where_sql} ORDER BY id DESC",
            params,
        ).fetchall()
        return [_serialize_row(r) for r in rows]
    finally:
        conn.close()


@router.patch("/missions/{mission_id}/status")
def update_mission_status(
    mission_id: int,
    payload: RescueMissionUpdate,
    current_user: dict = Depends(require_rescue_authority),
):
    if payload.status is None and payload.assigned_team_id is None and payload.notes is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Provide status, assigned_team_id, or notes to update.",
        )

    new_status = payload.status.strip() if payload.status is not None else None
    if new_status is not None and new_status not in VALID_MISSION_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Status must be one of: {', '.join(VALID_MISSION_STATUSES)}",
        )

    user_region = current_user.get("region") or "All Regions"
    conn = get_connection()
    try:
        existing = conn.execute(
            "SELECT * FROM rescue_missions WHERE id = ? AND assigned_authority_id = ?",
            (mission_id, current_user["id"]),
        ).fetchone()
        if not existing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Rescue mission not found",
            )

        now = utc_now_iso()
        updates: dict[str, Any] = {"updated_at": now}

        if new_status is not None:
            updates["status"] = new_status
            if new_status == "In Progress" and not existing["started_at"]:
                updates["started_at"] = now
            if new_status == "Completed":
                if not existing["started_at"]:
                    updates["started_at"] = now
                updates["completed_at"] = now

        if payload.assigned_team_id is not None:
            team_id, team_name = _resolve_team_info(
                conn, payload.assigned_team_id, user_region
            )
            updates["assigned_team_id"] = team_id
            updates["assigned_team_name"] = team_name

        if payload.notes is not None:
            updates["notes"] = payload.notes.strip()

        set_clause = ", ".join(f"{col} = ?" for col in updates.keys())
        values = list(updates.values()) + [mission_id]
        conn.execute(
            f"UPDATE rescue_missions SET {set_clause} WHERE id = ?", values
        )

        if new_status is not None:
            conn.execute(
                "UPDATE rescue_requests SET status = ?, updated_at = ? WHERE id = ?",
                (new_status, now, existing["request_id"]),
            )
        conn.commit()

        updated = conn.execute(
            "SELECT * FROM rescue_missions WHERE id = ?", (mission_id,)
        ).fetchone()
        return _serialize_row(updated)
    finally:
        conn.close()


# --- 4. Assigned Incidents (Disaster Alerts) ---
@router.get("/incidents")
def list_assigned_incidents(
    severity: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
    current_user: dict = Depends(require_rescue_authority),
):
    user_region = current_user.get("region") or "All Regions"
    clauses: list[str] = []
    params: list[Any] = []

    if user_region.lower() != "all regions":
        clauses.append("LOWER(region) = LOWER(?)")
        params.append(user_region)

    if severity and severity.lower() != "all":
        clauses.append("LOWER(severity) = LOWER(?)")
        params.append(severity.strip())

    if status_filter and status_filter.lower() != "all":
        clauses.append("LOWER(status) = LOWER(?)")
        params.append(status_filter.strip())

    if q and q.strip():
        like = f"%{q.strip()}%"
        clauses.append("(title LIKE ? OR summary LIKE ? OR region LIKE ?)")
        params.extend([like, like, like])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    conn = get_connection()
    try:
        rows = conn.execute(
            f"SELECT * FROM disaster_alerts {where_sql} ORDER BY id DESC",
            params,
        ).fetchall()
        return [_serialize_row(r) for r in rows]
    finally:
        conn.close()


@router.patch("/incidents/{incident_id}/status")
def update_incident_status(
    incident_id: int,
    payload: RescueIncidentStatusUpdate,
    current_user: dict = Depends(require_rescue_authority),
):
    new_status = payload.status.strip()
    if new_status not in VALID_INCIDENT_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Status must be one of: {', '.join(VALID_INCIDENT_STATUSES)}",
        )

    user_region = current_user.get("region") or "All Regions"
    conn = get_connection()
    try:
        existing = conn.execute(
            "SELECT * FROM disaster_alerts WHERE id = ?", (incident_id,)
        ).fetchone()
        if not existing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Assigned incident not found",
            )
        _enforce_region_access(user_region, existing["region"])

        now = utc_now_iso()
        conn.execute(
            "UPDATE disaster_alerts SET status = ?, updated_at = ? WHERE id = ?",
            (new_status, now, incident_id),
        )
        conn.commit()
        updated = conn.execute(
            "SELECT * FROM disaster_alerts WHERE id = ?", (incident_id,)
        ).fetchone()
        return _serialize_row(updated)
    finally:
        conn.close()


# --- 5. Rescue Teams ---
@router.get("/teams")
def list_rescue_teams(
    availability: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
    current_user: dict = Depends(require_rescue_authority),
):
    user_region = current_user.get("region") or "All Regions"
    clauses: list[str] = []
    params: list[Any] = []

    if user_region.lower() != "all regions":
        clauses.append("LOWER(region) = LOWER(?)")
        params.append(user_region)

    if availability and availability.lower() != "all":
        clauses.append("LOWER(availability) = LOWER(?)")
        params.append(availability.strip())

    if q and q.strip():
        like = f"%{q.strip()}%"
        clauses.append(
            "(team_code LIKE ? OR name LIKE ? OR station LIKE ? OR assigned_zone LIKE ?)"
        )
        params.extend([like, like, like, like])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    conn = get_connection()
    try:
        rows = conn.execute(
            f"SELECT * FROM fire_rescue_teams {where_sql} ORDER BY region, name",
            params,
        ).fetchall()
        return [_serialize_row(r) for r in rows]
    finally:
        conn.close()


@router.patch("/teams/{team_id}/status")
def update_rescue_team_status(
    team_id: int,
    payload: RescueTeamStatusUpdate,
    current_user: dict = Depends(require_rescue_authority),
):
    if (
        payload.availability is None
        and payload.deployment_status is None
        and payload.assigned_zone is None
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Provide availability, deployment_status, or assigned_zone.",
        )

    if (
        payload.availability is not None
        and payload.availability.strip() not in VALID_TEAM_AVAILABILITIES
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Availability must be one of: {', '.join(VALID_TEAM_AVAILABILITIES)}",
        )

    user_region = current_user.get("region") or "All Regions"
    conn = get_connection()
    try:
        existing = conn.execute(
            "SELECT * FROM fire_rescue_teams WHERE id = ?", (team_id,)
        ).fetchone()
        if not existing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Rescue team not found",
            )
        _enforce_region_access(user_region, existing["region"])

        updates: dict[str, Any] = {"updated_at": utc_now_iso()}
        if payload.availability is not None:
            updates["availability"] = payload.availability.strip()
        if payload.deployment_status is not None:
            updates["deployment_status"] = payload.deployment_status.strip()
        if payload.assigned_zone is not None:
            updates["assigned_zone"] = payload.assigned_zone.strip()

        set_clause = ", ".join(f"{col} = ?" for col in updates.keys())
        values = list(updates.values()) + [team_id]
        conn.execute(
            f"UPDATE fire_rescue_teams SET {set_clause} WHERE id = ?", values
        )
        conn.commit()
        updated = conn.execute(
            "SELECT * FROM fire_rescue_teams WHERE id = ?", (team_id,)
        ).fetchone()
        return _serialize_row(updated)
    finally:
        conn.close()


# --- 6. Team & Operations Activity Timeline ---
@router.get("/activity")
def list_rescue_activity(current_user: dict = Depends(require_rescue_authority)):
    user_region = current_user.get("region") or "All Regions"
    where_reg, reg_params = _region_filter(user_region)

    conn = get_connection()
    try:
        timeline: list[dict[str, Any]] = []

        for r in conn.execute(
            f"SELECT id, mission_code, title, status, assigned_team_name, location, region, updated_at FROM rescue_missions {where_reg} ORDER BY id DESC LIMIT 8",
            reg_params,
        ).fetchall():
            timeline.append(
                {
                    "id": f"mission-{r['id']}",
                    "category": "Mission",
                    "title": f"{r['mission_code']} • {r['title']}",
                    "detail": f"{r['status']}{(' • ' + r['assigned_team_name']) if r['assigned_team_name'] else ''} • {r['location']}",
                    "region": r["region"],
                    "status": r["status"],
                    "updated_at": r["updated_at"],
                }
            )

        for r in conn.execute(
            f"SELECT id, title, status, severity, location, region, updated_at FROM rescue_requests {where_reg} ORDER BY id DESC LIMIT 8",
            reg_params,
        ).fetchall():
            timeline.append(
                {
                    "id": f"request-{r['id']}",
                    "category": "Request",
                    "title": r["title"],
                    "detail": f"{r['status']} ({r['severity']}) • {r['location']}",
                    "region": r["region"],
                    "status": r["status"],
                    "updated_at": r["updated_at"],
                }
            )

        for r in conn.execute(
            f"SELECT id, team_code, name, availability, deployment_status, assigned_zone, region, updated_at FROM fire_rescue_teams {where_reg} ORDER BY id DESC LIMIT 8",
            reg_params,
        ).fetchall():
            timeline.append(
                {
                    "id": f"team-{r['id']}",
                    "category": "Team",
                    "title": f"{r['team_code']} • {r['name']}",
                    "detail": f"{r['availability']} • {r['deployment_status']} ({r['assigned_zone']})",
                    "region": r["region"],
                    "status": r["availability"],
                    "updated_at": r["updated_at"],
                }
            )

        for r in conn.execute(
            f"SELECT id, title, severity, status, region, updated_at FROM disaster_alerts {where_reg} ORDER BY id DESC LIMIT 6",
            reg_params,
        ).fetchall():
            timeline.append(
                {
                    "id": f"incident-{r['id']}",
                    "category": "Incident",
                    "title": r["title"],
                    "detail": f"{r['severity']} • {r['status']}",
                    "region": r["region"],
                    "status": r["status"],
                    "updated_at": r["updated_at"],
                }
            )

        timeline.sort(key=lambda item: item.get("updated_at") or "", reverse=True)
        return timeline[:20]
    finally:
        conn.close()
