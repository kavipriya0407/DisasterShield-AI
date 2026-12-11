import sqlite3
from typing import Any, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.database import get_connection, utc_now_iso
from app.routers.services import delete_row_by_id, rows_to_dicts, update_row_by_id
from app.schemas import (
    AdminUserCreate,
    AdminUserUpdate,
    AlertCreate,
    AlertUpdate,
    SettingsUpdateRequest,
)
from app.security import hash_password, require_admin

router = APIRouter(
    prefix="/api/admin",
    tags=["Admin"],
    dependencies=[Depends(require_admin)],
)

USER_PUBLIC_COLUMNS = (
    "id, name, email, role, organization, region, is_active, created_at"
)
CORE_REGIONS = ["Metro Basin", "Coastal Zone", "Highland Sector"]


def _serialize_user(row: sqlite3.Row) -> dict[str, Any]:
    item = dict(row)
    item["is_active"] = bool(item.get("is_active", 1))
    item["organization"] = item.get("organization") or ""
    item["region"] = item.get("region") or "Metro Basin"
    return item


def _count_active_admins(conn: sqlite3.Connection, exclude_user_id: Optional[int] = None) -> int:
    if exclude_user_id is not None:
        row = conn.execute(
            """
            SELECT COUNT(*) FROM users
            WHERE UPPER(role) = 'ADMIN' AND is_active = 1 AND id != ?
            """,
            (exclude_user_id,),
        ).fetchone()
    else:
        row = conn.execute(
            "SELECT COUNT(*) FROM users WHERE UPPER(role) = 'ADMIN' AND is_active = 1"
        ).fetchone()
    return int(row[0])


# --- 1. Admin Overview (Real-Time SQLite Statistics) ---
@router.get("/overview")
def get_admin_overview():
    conn = get_connection()
    try:
        users_row = conn.execute(
            """
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active,
                SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END) AS inactive,
                SUM(CASE WHEN UPPER(role) = 'ADMIN' THEN 1 ELSE 0 END) AS admins,
                SUM(CASE WHEN UPPER(role) = 'RESCUE_AUTHORITY' THEN 1 ELSE 0 END) AS authorities,
                SUM(CASE WHEN UPPER(role) = 'RESPONDER' THEN 1 ELSE 0 END) AS responders
            FROM users
            """
        ).fetchone()

        amb_row = conn.execute(
            """
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN LOWER(availability) = 'available' THEN 1 ELSE 0 END) AS available,
                SUM(CASE WHEN LOWER(availability) = 'deployed' THEN 1 ELSE 0 END) AS deployed,
                SUM(CASE WHEN LOWER(availability) = 'maintenance' THEN 1 ELSE 0 END) AS maintenance
            FROM ambulances
            """
        ).fetchone()

        hosp_row = conn.execute(
            """
            SELECT
                COUNT(*) AS total,
                COALESCE(SUM(total_beds), 0) AS total_beds,
                COALESCE(SUM(available_beds), 0) AS available_beds,
                COALESCE(SUM(icu_total), 0) AS icu_total,
                COALESCE(SUM(icu_available), 0) AS icu_available
            FROM hospitals
            """
        ).fetchone()

        fire_row = conn.execute(
            """
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN LOWER(availability) IN ('available', 'standby') THEN 1 ELSE 0 END) AS ready,
                SUM(CASE WHEN LOWER(availability) = 'deployed' THEN 1 ELSE 0 END) AS deployed,
                COALESCE(SUM(members_count), 0) AS total_members
            FROM fire_rescue_teams
            """
        ).fetchone()

        res_row = conn.execute(
            """
            SELECT
                COUNT(*) AS total_items,
                COALESCE(SUM(total_quantity), 0) AS total_units,
                COALESCE(SUM(allocated_quantity), 0) AS allocated_units,
                SUM(CASE WHEN LOWER(availability) IN ('low stock', 'fully allocated') THEN 1 ELSE 0 END) AS constrained_items
            FROM emergency_resources
            """
        ).fetchone()

        alerts_row = conn.execute(
            """
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN LOWER(status) = 'active' THEN 1 ELSE 0 END) AS active,
                SUM(CASE WHEN LOWER(severity) = 'critical' AND LOWER(status) != 'resolved' THEN 1 ELSE 0 END) AS critical,
                SUM(CASE WHEN LOWER(status) = 'monitoring' THEN 1 ELSE 0 END) AS monitoring,
                SUM(CASE WHEN LOWER(status) = 'resolved' THEN 1 ELSE 0 END) AS resolved
            FROM disaster_alerts
            """
        ).fetchone()

        regional_breakdown = []
        for region in CORE_REGIONS:
            reg_auth = conn.execute(
                """
                SELECT COUNT(*) FROM users
                WHERE LOWER(region) = LOWER(?) AND UPPER(role) IN ('RESCUE_AUTHORITY', 'RESPONDER') AND is_active = 1
                """,
                (region,),
            ).fetchone()[0]
            reg_amb = conn.execute(
                "SELECT COUNT(*) FROM ambulances WHERE LOWER(region) = LOWER(?)",
                (region,),
            ).fetchone()[0]
            reg_hosp_beds = conn.execute(
                "SELECT COALESCE(SUM(available_beds), 0) FROM hospitals WHERE LOWER(region) = LOWER(?)",
                (region,),
            ).fetchone()[0]
            reg_fire = conn.execute(
                "SELECT COUNT(*) FROM fire_rescue_teams WHERE LOWER(region) = LOWER(?)",
                (region,),
            ).fetchone()[0]
            reg_res = conn.execute(
                "SELECT COUNT(*) FROM emergency_resources WHERE LOWER(region) = LOWER(?)",
                (region,),
            ).fetchone()[0]
            reg_alerts = conn.execute(
                "SELECT COUNT(*) FROM disaster_alerts WHERE LOWER(region) = LOWER(?) AND LOWER(status) != 'resolved'",
                (region,),
            ).fetchone()[0]

            regional_breakdown.append(
                {
                    "region": region,
                    "authorities": reg_auth,
                    "ambulances": reg_amb,
                    "available_beds": reg_hosp_beds,
                    "fire_teams": reg_fire,
                    "resources": reg_res,
                    "active_alerts": reg_alerts,
                }
            )

        activity_rows = []
        for r in conn.execute(
            "SELECT id, title AS label, status AS detail, region, updated_at AS ts FROM disaster_alerts ORDER BY id DESC LIMIT 4"
        ).fetchall():
            activity_rows.append({"category": "Alert", **dict(r)})
        for r in conn.execute(
            "SELECT id, vehicle_id AS label, availability AS detail, region, updated_at AS ts FROM ambulances ORDER BY id DESC LIMIT 3"
        ).fetchall():
            activity_rows.append({"category": "Ambulance", **dict(r)})
        for r in conn.execute(
            "SELECT id, name AS label, deployment_status AS detail, region, updated_at AS ts FROM fire_rescue_teams ORDER BY id DESC LIMIT 3"
        ).fetchall():
            activity_rows.append({"category": "Fire Team", **dict(r)})
        for r in conn.execute(
            "SELECT id, name AS label, role AS detail, region, created_at AS ts FROM users ORDER BY id DESC LIMIT 3"
        ).fetchall():
            activity_rows.append({"category": "User", **dict(r)})

        activity_rows.sort(key=lambda item: item.get("ts") or "", reverse=True)

        return {
            "generated_at": utc_now_iso(),
            "users": {
                "total": users_row["total"] or 0,
                "active": users_row["active"] or 0,
                "inactive": users_row["inactive"] or 0,
                "admins": users_row["admins"] or 0,
                "authorities": users_row["authorities"] or 0,
                "responders": users_row["responders"] or 0,
            },
            "ambulances": {
                "total": amb_row["total"] or 0,
                "available": amb_row["available"] or 0,
                "deployed": amb_row["deployed"] or 0,
                "maintenance": amb_row["maintenance"] or 0,
            },
            "hospitals": {
                "total": hosp_row["total"] or 0,
                "total_beds": hosp_row["total_beds"] or 0,
                "available_beds": hosp_row["available_beds"] or 0,
                "icu_total": hosp_row["icu_total"] or 0,
                "icu_available": hosp_row["icu_available"] or 0,
            },
            "fire_teams": {
                "total": fire_row["total"] or 0,
                "ready": fire_row["ready"] or 0,
                "deployed": fire_row["deployed"] or 0,
                "total_members": fire_row["total_members"] or 0,
            },
            "resources": {
                "total_items": res_row["total_items"] or 0,
                "total_units": res_row["total_units"] or 0,
                "allocated_units": res_row["allocated_units"] or 0,
                "remaining_units": (res_row["total_units"] or 0) - (res_row["allocated_units"] or 0),
                "constrained_items": res_row["constrained_items"] or 0,
            },
            "alerts": {
                "total": alerts_row["total"] or 0,
                "active": alerts_row["active"] or 0,
                "critical": alerts_row["critical"] or 0,
                "monitoring": alerts_row["monitoring"] or 0,
                "resolved": alerts_row["resolved"] or 0,
            },
            "regional_breakdown": regional_breakdown,
            "recent_activity": activity_rows[:10],
        }
    finally:
        conn.close()


# --- 2. Users & Rescue Authorities Management ---
@router.get("/users")
def list_users(
    role: Optional[str] = Query(default=None),
    role_group: Optional[str] = Query(default=None),
    region: Optional[str] = Query(default=None),
    is_active: Optional[bool] = Query(default=None),
    q: Optional[str] = Query(default=None),
):
    clauses: list[str] = []
    params: list[Any] = []

    if role and role.lower() != "all":
        clauses.append("LOWER(role) = LOWER(?)")
        params.append(role.strip())
    elif role_group and role_group.lower() == "authorities":
        clauses.append("UPPER(role) IN ('RESCUE_AUTHORITY', 'RESPONDER')")

    if region and region.lower() != "all":
        clauses.append("LOWER(region) = LOWER(?)")
        params.append(region.strip())

    if is_active is not None:
        clauses.append("is_active = ?")
        params.append(1 if is_active else 0)

    if q and q.strip():
        like = f"%{q.strip()}%"
        clauses.append(
            "(name LIKE ? OR email LIKE ? OR organization LIKE ? OR region LIKE ?)"
        )
        params.extend([like, like, like, like])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    conn = get_connection()
    try:
        rows = conn.execute(
            f"SELECT {USER_PUBLIC_COLUMNS} FROM users {where_sql} ORDER BY id DESC",
            params,
        ).fetchall()
        return [_serialize_user(r) for r in rows]
    finally:
        conn.close()


@router.post("/users", status_code=status.HTTP_201_CREATED)
def create_user(payload: AdminUserCreate):
    normalized_email = payload.email.strip().lower()
    cleaned_name = payload.name.strip()
    if len(cleaned_name) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Name must be at least 2 characters.",
        )

    conn = get_connection()
    try:
        existing = conn.execute(
            "SELECT id FROM users WHERE LOWER(email) = ?", (normalized_email,)
        ).fetchone()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email already exists.",
            )

        now = utc_now_iso()
        cursor = conn.execute(
            """
            INSERT INTO users (name, email, password_hash, role, organization, region, is_active, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                cleaned_name,
                normalized_email,
                hash_password(payload.password),
                payload.role,
                payload.organization.strip(),
                payload.region.strip(),
                1 if payload.is_active else 0,
                now,
            ),
        )
        conn.commit()
        created = conn.execute(
            f"SELECT {USER_PUBLIC_COLUMNS} FROM users WHERE id = ?",
            (cursor.lastrowid,),
        ).fetchone()
        return _serialize_user(created)
    except sqlite3.IntegrityError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        ) from exc
    finally:
        conn.close()


@router.patch("/users/{user_id}")
def update_user(
    user_id: int,
    payload: AdminUserUpdate,
    current_user: dict = Depends(require_admin),
):
    conn = get_connection()
    try:
        existing = conn.execute(
            f"SELECT {USER_PUBLIC_COLUMNS} FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
        if not existing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found.",
            )

        updates = payload.model_dump(exclude_unset=True)
        if not updates:
            return _serialize_user(existing)

        is_self = int(current_user["id"]) == int(user_id)
        if is_self and updates.get("is_active") is False:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You cannot deactivate your own admin account.",
            )
        if (
            is_self
            and "role" in updates
            and str(updates["role"]).upper() != "ADMIN"
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You cannot remove ADMIN role from your own active session.",
            )

        was_active_admin = (
            str(existing["role"]).upper() == "ADMIN" and bool(existing["is_active"])
        )
        next_role = updates.get("role", existing["role"])
        next_active = updates.get("is_active", bool(existing["is_active"]))
        will_be_active_admin = str(next_role).upper() == "ADMIN" and bool(next_active)
        if was_active_admin and not will_be_active_admin:
            if _count_active_admins(conn, exclude_user_id=user_id) == 0:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="At least one active ADMIN account must remain.",
                )

        db_updates: dict[str, Any] = {}
        if "name" in updates and updates["name"] is not None:
            cleaned = updates["name"].strip()
            if len(cleaned) < 2:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail="Name must be at least 2 characters.",
                )
            db_updates["name"] = cleaned
        if "email" in updates and updates["email"] is not None:
            norm_email = updates["email"].strip().lower()
            conflict = conn.execute(
                "SELECT id FROM users WHERE LOWER(email) = ? AND id != ?",
                (norm_email, user_id),
            ).fetchone()
            if conflict:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Another account already uses this email.",
                )
            db_updates["email"] = norm_email
        if "password" in updates and updates["password"]:
            db_updates["password_hash"] = hash_password(updates["password"])
        if "role" in updates and updates["role"] is not None:
            db_updates["role"] = updates["role"]
        if "organization" in updates and updates["organization"] is not None:
            db_updates["organization"] = updates["organization"].strip()
        if "region" in updates and updates["region"] is not None:
            db_updates["region"] = updates["region"].strip()
        if "is_active" in updates and updates["is_active"] is not None:
            db_updates["is_active"] = 1 if updates["is_active"] else 0

        if not db_updates:
            return _serialize_user(existing)

        set_clause = ", ".join(f"{col} = ?" for col in db_updates.keys())
        values = list(db_updates.values()) + [user_id]
        conn.execute(f"UPDATE users SET {set_clause} WHERE id = ?", values)
        conn.commit()

        updated = conn.execute(
            f"SELECT {USER_PUBLIC_COLUMNS} FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
        return _serialize_user(updated)
    except sqlite3.IntegrityError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Could not update user: {exc}",
        ) from exc
    finally:
        conn.close()


@router.delete("/users/{user_id}")
def delete_user(
    user_id: int,
    current_user: dict = Depends(require_admin),
):
    if int(current_user["id"]) == int(user_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot delete your own admin account.",
        )

    conn = get_connection()
    try:
        existing = conn.execute(
            "SELECT id, role, is_active FROM users WHERE id = ?", (user_id,)
        ).fetchone()
        if not existing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found.",
            )
        if str(existing["role"]).upper() == "ADMIN" and bool(existing["is_active"]):
            if _count_active_admins(conn, exclude_user_id=user_id) == 0:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Cannot delete the last active ADMIN account.",
                )

        conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
        conn.commit()
        return {"deleted": True, "id": user_id}
    finally:
        conn.close()


# --- 3. Disaster Alerts Management ---
@router.get("/alerts")
def list_alerts(
    region: Optional[str] = Query(default=None),
    severity: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    q: Optional[str] = Query(default=None),
):
    clauses: list[str] = []
    params: list[Any] = []

    if region and region.lower() != "all":
        clauses.append("LOWER(region) = LOWER(?)")
        params.append(region.strip())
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
        return rows_to_dicts(rows)
    finally:
        conn.close()


@router.post("/alerts", status_code=status.HTTP_201_CREATED)
def create_alert(payload: AlertCreate):
    conn = get_connection()
    now = utc_now_iso()
    try:
        cursor = conn.execute(
            """
            INSERT INTO disaster_alerts
            (title, severity, region, status, summary, is_demo, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.title.strip(),
                payload.severity.strip(),
                payload.region.strip(),
                payload.status.strip(),
                payload.summary.strip(),
                1 if payload.is_demo else 0,
                now,
                now,
            ),
        )
        conn.commit()
        created = conn.execute(
            "SELECT * FROM disaster_alerts WHERE id = ?", (cursor.lastrowid,)
        ).fetchone()
        return rows_to_dicts([created])[0]
    finally:
        conn.close()


@router.patch("/alerts/{alert_id}")
def update_alert(alert_id: int, payload: AlertUpdate):
    updates = {
        k: v.strip() if isinstance(v, str) else v
        for k, v in payload.model_dump(exclude_unset=True).items()
    }
    return update_row_by_id("disaster_alerts", alert_id, updates, "Alert")


@router.delete("/alerts/{alert_id}")
def delete_alert(alert_id: int):
    return delete_row_by_id("disaster_alerts", alert_id, "Alert")


# --- 4. Real-Time SQLite Reports ---
@router.get("/reports")
def get_admin_reports():
    conn = get_connection()
    try:
        regional_summary = []
        all_regions_rows = conn.execute(
            """
            SELECT DISTINCT region FROM (
                SELECT region FROM ambulances
                UNION SELECT region FROM hospitals
                UNION SELECT region FROM fire_rescue_teams
                UNION SELECT region FROM emergency_resources
                UNION SELECT region FROM disaster_alerts
            ) ORDER BY region
            """
        ).fetchall()
        regions = [r["region"] for r in all_regions_rows if r["region"]]
        for r in CORE_REGIONS:
            if r not in regions:
                regions.append(r)

        for region in regions:
            amb = conn.execute(
                """
                SELECT COUNT(*) AS total,
                    SUM(CASE WHEN LOWER(availability) = 'available' THEN 1 ELSE 0 END) AS available
                FROM ambulances WHERE LOWER(region) = LOWER(?)
                """,
                (region,),
            ).fetchone()
            hosp = conn.execute(
                """
                SELECT COUNT(*) AS total,
                    COALESCE(SUM(total_beds), 0) AS total_beds,
                    COALESCE(SUM(available_beds), 0) AS available_beds,
                    COALESCE(SUM(icu_total), 0) AS icu_total,
                    COALESCE(SUM(icu_available), 0) AS icu_available
                FROM hospitals WHERE LOWER(region) = LOWER(?)
                """,
                (region,),
            ).fetchone()
            fire = conn.execute(
                """
                SELECT COUNT(*) AS total,
                    COALESCE(SUM(members_count), 0) AS members,
                    SUM(CASE WHEN LOWER(availability) = 'deployed' THEN 1 ELSE 0 END) AS deployed
                FROM fire_rescue_teams WHERE LOWER(region) = LOWER(?)
                """,
                (region,),
            ).fetchone()
            res = conn.execute(
                """
                SELECT COUNT(*) AS items,
                    COALESCE(SUM(total_quantity), 0) AS total_units,
                    COALESCE(SUM(allocated_quantity), 0) AS allocated_units
                FROM emergency_resources WHERE LOWER(region) = LOWER(?)
                """,
                (region,),
            ).fetchone()
            alerts = conn.execute(
                """
                SELECT COUNT(*) AS total,
                    SUM(CASE WHEN LOWER(status) = 'active' THEN 1 ELSE 0 END) AS active
                FROM disaster_alerts WHERE LOWER(region) = LOWER(?)
                """,
                (region,),
            ).fetchone()
            auth_count = conn.execute(
                """
                SELECT COUNT(*) FROM users
                WHERE LOWER(region) = LOWER(?) AND UPPER(role) IN ('RESCUE_AUTHORITY', 'RESPONDER') AND is_active = 1
                """,
                (region,),
            ).fetchone()[0]

            total_beds = hosp["total_beds"] or 0
            avail_beds = hosp["available_beds"] or 0
            bed_occupancy_pct = (
                round(((total_beds - avail_beds) / total_beds) * 100, 1)
                if total_beds > 0
                else 0.0
            )
            total_units = res["total_units"] or 0
            alloc_units = res["allocated_units"] or 0
            resource_util_pct = (
                round((alloc_units / total_units) * 100, 1) if total_units > 0 else 0.0
            )

            regional_summary.append(
                {
                    "region": region,
                    "authorities_active": auth_count,
                    "ambulances_total": amb["total"] or 0,
                    "ambulances_available": amb["available"] or 0,
                    "hospitals_total": hosp["total"] or 0,
                    "beds_available": avail_beds,
                    "beds_total": total_beds,
                    "bed_occupancy_pct": bed_occupancy_pct,
                    "icu_available": hosp["icu_available"] or 0,
                    "icu_total": hosp["icu_total"] or 0,
                    "fire_teams_total": fire["total"] or 0,
                    "fire_personnel": fire["members"] or 0,
                    "fire_deployed": fire["deployed"] or 0,
                    "resource_items": res["items"] or 0,
                    "resource_units_total": total_units,
                    "resource_units_allocated": alloc_units,
                    "resource_utilization_pct": resource_util_pct,
                    "alerts_total": alerts["total"] or 0,
                    "alerts_active": alerts["active"] or 0,
                }
            )

        alert_by_severity = [
            dict(r)
            for r in conn.execute(
                "SELECT severity, COUNT(*) AS count FROM disaster_alerts GROUP BY severity ORDER BY count DESC"
            ).fetchall()
        ]
        alert_by_status = [
            dict(r)
            for r in conn.execute(
                "SELECT status, COUNT(*) AS count FROM disaster_alerts GROUP BY status ORDER BY count DESC"
            ).fetchall()
        ]
        resource_categories = [
            dict(r)
            for r in conn.execute(
                """
                SELECT category,
                    COUNT(*) AS items_count,
                    COALESCE(SUM(total_quantity), 0) AS total_quantity,
                    COALESCE(SUM(allocated_quantity), 0) AS allocated_quantity,
                    COALESCE(SUM(total_quantity - allocated_quantity), 0) AS remaining_quantity
                FROM emergency_resources
                GROUP BY category
                ORDER BY total_quantity DESC
                """
            ).fetchall()
        ]
        user_roles = [
            dict(r)
            for r in conn.execute(
                """
                SELECT role,
                    COUNT(*) AS total,
                    SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active
                FROM users
                GROUP BY role
                ORDER BY total DESC
                """
            ).fetchall()
        ]

        return {
            "generated_at": utc_now_iso(),
            "regional_summary": regional_summary,
            "alert_by_severity": alert_by_severity,
            "alert_by_status": alert_by_status,
            "resource_categories": resource_categories,
            "user_roles": user_roles,
        }
    finally:
        conn.close()


# --- 5. System Settings ---
@router.get("/settings")
def get_system_settings():
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT key, value, updated_at FROM system_settings ORDER BY key"
        ).fetchall()
        items = [dict(r) for r in rows]
        return {
            "items": items,
            "map": {item["key"]: item["value"] for item in items},
        }
    finally:
        conn.close()


@router.put("/settings")
def update_system_settings(payload: SettingsUpdateRequest):
    conn = get_connection()
    now = utc_now_iso()
    try:
        for raw_key, raw_val in payload.settings.items():
            key = str(raw_key).strip()
            if not key or len(key) > 80:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail="Setting key must be 1-80 characters.",
                )
            val = str(raw_val).strip()
            conn.execute(
                """
                INSERT INTO system_settings (key, value, updated_at)
                VALUES (?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET
                    value = excluded.value,
                    updated_at = excluded.updated_at
                """,
                (key, val, now),
            )
        conn.commit()
        rows = conn.execute(
            "SELECT key, value, updated_at FROM system_settings ORDER BY key"
        ).fetchall()
        items = [dict(r) for r in rows]
        return {
            "items": items,
            "map": {item["key"]: item["value"] for item in items},
        }
    finally:
        conn.close()
