import sqlite3
from typing import Any, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.database import get_connection, utc_now_iso
from app.security import get_current_user, require_services_manager
from app.schemas import (
    AmbulanceCreate,
    AmbulanceUpdate,
    FireTeamCreate,
    FireTeamUpdate,
    HospitalCreate,
    HospitalUpdate,
    ResourceAllocateRequest,
    ResourceCreate,
    ResourceUpdate,
)

router = APIRouter(
    prefix="/api/services",
    tags=["Emergency Services"],
    dependencies=[Depends(get_current_user)],
)


def rows_to_dicts(rows: list[sqlite3.Row]) -> list[dict[str, Any]]:
    result = []
    for row in rows:
        item = dict(row)
        if "is_demo" in item:
            item["is_demo"] = bool(item["is_demo"])
        result.append(item)
    return result


def enforce_service_region_access(current_user: dict, target_region: str) -> None:
    """Restrict RESCUE_AUTHORITY mutations to their assigned operational region."""
    if str(current_user.get("role", "")).upper() == "ADMIN":
        return
    assigned = str(current_user.get("region") or "").strip()
    target = (target_region or "").strip()
    if assigned and assigned.lower() != "all regions" and target.lower() != assigned.lower():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Region restricted: your Rescue Authority account is assigned to '{assigned}', not '{target}'.",
        )


def get_existing_row(table: str, record_id: int, not_found_label: str) -> sqlite3.Row:
    conn = get_connection()
    try:
        row = conn.execute(f"SELECT * FROM {table} WHERE id = ?", (record_id,)).fetchone()
        if not row:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"{not_found_label} not found",
            )
        return row
    finally:
        conn.close()


def build_filter_clause(
    region: Optional[str],
    availability: Optional[str],
    q: Optional[str],
    search_columns: list[str],
) -> tuple[str, list[Any]]:
    clauses: list[str] = []
    params: list[Any] = []

    if region and region.strip().lower() not in {"all", "all regions"}:
        clauses.append("LOWER(region) = LOWER(?)")
        params.append(region.strip())

    if availability and availability.lower() != "all":
        clauses.append("LOWER(availability) = LOWER(?)")
        params.append(availability.strip())

    if q and q.strip():
        like = f"%{q.strip()}%"
        or_parts = [f"{col} LIKE ?" for col in search_columns]
        clauses.append(f"({' OR '.join(or_parts)})")
        params.extend([like] * len(search_columns))

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    return where_sql, params


def compute_resource_availability(total_qty: int, allocated_qty: int) -> str:
    remaining = total_qty - allocated_qty
    if remaining <= 0:
        return "Fully Allocated"
    if total_qty > 0 and (remaining / total_qty) <= 0.2:
        return "Low Stock"
    return "Available"


def update_row_by_id(
    table: str,
    record_id: int,
    updates: dict[str, Any],
    not_found_label: str,
) -> dict[str, Any]:
    conn = get_connection()
    try:
        existing = conn.execute(
            f"SELECT * FROM {table} WHERE id = ?", (record_id,)
        ).fetchone()
        if not existing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"{not_found_label} not found",
            )

        if not updates:
            return rows_to_dicts([existing])[0]

        updates["updated_at"] = utc_now_iso()
        set_clause = ", ".join(f"{col} = ?" for col in updates.keys())
        values = list(updates.values()) + [record_id]

        conn.execute(f"UPDATE {table} SET {set_clause} WHERE id = ?", values)
        conn.commit()

        updated = conn.execute(
            f"SELECT * FROM {table} WHERE id = ?", (record_id,)
        ).fetchone()
        return rows_to_dicts([updated])[0]
    except sqlite3.IntegrityError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Conflict updating {not_found_label.lower()}: {exc}",
        ) from exc
    finally:
        conn.close()


def delete_row_by_id(table: str, record_id: int, not_found_label: str) -> dict[str, Any]:
    conn = get_connection()
    try:
        cursor = conn.execute(f"DELETE FROM {table} WHERE id = ?", (record_id,))
        conn.commit()
        if cursor.rowcount == 0:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"{not_found_label} not found",
            )
        return {"deleted": True, "id": record_id}
    finally:
        conn.close()


# --- Summary Endpoint ---
@router.get("/summary")
def get_services_summary(region: Optional[str] = Query(default=None)):
    where_sql = ""
    params: list[Any] = []
    if region and region.strip().lower() not in {"all", "all regions"}:
        where_sql = "WHERE LOWER(region) = LOWER(?)"
        params = [region.strip()]

    conn = get_connection()
    try:
        amb = conn.execute(
            f"""
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN LOWER(availability) = 'available' THEN 1 ELSE 0 END) AS available
            FROM ambulances
            {where_sql}
            """,
            params,
        ).fetchone()
        hosp = conn.execute(
            f"""
            SELECT
                COUNT(*) AS total,
                COALESCE(SUM(available_beds), 0) AS available_beds,
                COALESCE(SUM(total_beds), 0) AS total_beds,
                COALESCE(SUM(icu_available), 0) AS icu_available,
                COALESCE(SUM(icu_total), 0) AS icu_total
            FROM hospitals
            {where_sql}
            """,
            params,
        ).fetchone()
        fire = conn.execute(
            f"""
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN LOWER(availability) IN ('available', 'standby') THEN 1 ELSE 0 END) AS ready,
                SUM(CASE WHEN LOWER(availability) = 'deployed' THEN 1 ELSE 0 END) AS deployed
            FROM fire_rescue_teams
            {where_sql}
            """,
            params,
        ).fetchone()
        res = conn.execute(
            f"""
            SELECT
                COUNT(*) AS total,
                COALESCE(SUM(total_quantity), 0) AS total_units,
                COALESCE(SUM(allocated_quantity), 0) AS allocated_units
            FROM emergency_resources
            {where_sql}
            """,
            params,
        ).fetchone()

        return {
            "region_filter": region.strip() if params else "All Regions",
            "ambulances": {
                "total": amb["total"],
                "available": amb["available"] or 0,
            },
            "hospitals": {
                "total": hosp["total"],
                "available_beds": hosp["available_beds"],
                "total_beds": hosp["total_beds"],
                "icu_available": hosp["icu_available"],
                "icu_total": hosp["icu_total"],
            },
            "fire_teams": {
                "total": fire["total"],
                "ready": fire["ready"] or 0,
                "deployed": fire["deployed"] or 0,
            },
            "resources": {
                "total_items": res["total"],
                "total_units": res["total_units"],
                "allocated_units": res["allocated_units"],
                "remaining_units": res["total_units"] - res["allocated_units"],
            },
        }
    finally:
        conn.close()


# --- 1. Ambulance Management ---
@router.get("/ambulances")
def list_ambulances(
    region: Optional[str] = Query(default=None),
    availability: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
):
    where_sql, params = build_filter_clause(
        region, availability, q, ["vehicle_id", "location", "assigned_to", "region"]
    )
    conn = get_connection()
    try:
        rows = conn.execute(
            f"SELECT * FROM ambulances {where_sql} ORDER BY id DESC", params
        ).fetchall()
        return rows_to_dicts(rows)
    finally:
        conn.close()


@router.post("/ambulances", status_code=status.HTTP_201_CREATED)
def create_ambulance(
    payload: AmbulanceCreate,
    current_user: dict = Depends(require_services_manager),
):
    enforce_service_region_access(current_user, payload.region)
    conn = get_connection()
    now = utc_now_iso()
    try:
        cursor = conn.execute(
            """
            INSERT INTO ambulances
            (vehicle_id, location, region, availability, assigned_to, notes, is_demo, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.vehicle_id.strip(),
                payload.location.strip(),
                payload.region.strip(),
                payload.availability.strip(),
                payload.assigned_to.strip() or "Unassigned",
                payload.notes.strip(),
                1 if payload.is_demo else 0,
                now,
            ),
        )
        conn.commit()
        created = conn.execute(
            "SELECT * FROM ambulances WHERE id = ?", (cursor.lastrowid,)
        ).fetchone()
        return rows_to_dicts([created])[0]
    except sqlite3.IntegrityError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Ambulance with vehicle_id '{payload.vehicle_id}' already exists.",
        ) from exc
    finally:
        conn.close()


@router.patch("/ambulances/{ambulance_id}")
def update_ambulance(
    ambulance_id: int,
    payload: AmbulanceUpdate,
    current_user: dict = Depends(require_services_manager),
):
    existing = get_existing_row("ambulances", ambulance_id, "Ambulance")
    enforce_service_region_access(current_user, existing["region"])
    updates = {
        k: v.strip() if isinstance(v, str) else v
        for k, v in payload.model_dump(exclude_unset=True).items()
    }
    if "region" in updates:
        enforce_service_region_access(current_user, updates["region"])
    return update_row_by_id("ambulances", ambulance_id, updates, "Ambulance")


@router.delete("/ambulances/{ambulance_id}")
def delete_ambulance(
    ambulance_id: int,
    current_user: dict = Depends(require_services_manager),
):
    existing = get_existing_row("ambulances", ambulance_id, "Ambulance")
    enforce_service_region_access(current_user, existing["region"])
    return delete_row_by_id("ambulances", ambulance_id, "Ambulance")


# --- 2. Hospital Management ---
@router.get("/hospitals")
def list_hospitals(
    region: Optional[str] = Query(default=None),
    availability: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
):
    where_sql, params = build_filter_clause(
        region, availability, q, ["name", "address", "region"]
    )
    conn = get_connection()
    try:
        rows = conn.execute(
            f"SELECT * FROM hospitals {where_sql} ORDER BY id DESC", params
        ).fetchall()
        return rows_to_dicts(rows)
    finally:
        conn.close()


@router.post("/hospitals", status_code=status.HTTP_201_CREATED)
def create_hospital(
    payload: HospitalCreate,
    current_user: dict = Depends(require_services_manager),
):
    enforce_service_region_access(current_user, payload.region)
    conn = get_connection()
    now = utc_now_iso()
    try:
        cursor = conn.execute(
            """
            INSERT INTO hospitals
            (name, region, address, total_beds, available_beds, icu_total, icu_available, availability, contact_demo, is_demo, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.name.strip(),
                payload.region.strip(),
                payload.address.strip(),
                payload.total_beds,
                payload.available_beds,
                payload.icu_total,
                payload.icu_available,
                payload.availability.strip(),
                payload.contact_demo.strip() or "Ext. 000",
                1 if payload.is_demo else 0,
                now,
            ),
        )
        conn.commit()
        created = conn.execute(
            "SELECT * FROM hospitals WHERE id = ?", (cursor.lastrowid,)
        ).fetchone()
        return rows_to_dicts([created])[0]
    finally:
        conn.close()


@router.patch("/hospitals/{hospital_id}")
def update_hospital(
    hospital_id: int,
    payload: HospitalUpdate,
    current_user: dict = Depends(require_services_manager),
):
    conn = get_connection()
    try:
        existing = conn.execute(
            "SELECT * FROM hospitals WHERE id = ?", (hospital_id,)
        ).fetchone()
        if not existing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Hospital not found",
            )
        enforce_service_region_access(current_user, existing["region"])
        updates = {
            k: v.strip() if isinstance(v, str) else v
            for k, v in payload.model_dump(exclude_unset=True).items()
        }
        if "region" in updates:
            enforce_service_region_access(current_user, updates["region"])
        next_total_beds = updates.get("total_beds", existing["total_beds"])
        next_avail_beds = updates.get("available_beds", existing["available_beds"])
        next_icu_total = updates.get("icu_total", existing["icu_total"])
        next_icu_avail = updates.get("icu_available", existing["icu_available"])

        if next_avail_beds > next_total_beds:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="available_beds cannot exceed total_beds",
            )
        if next_icu_avail > next_icu_total:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="icu_available cannot exceed icu_total",
            )
    finally:
        conn.close()

    return update_row_by_id("hospitals", hospital_id, updates, "Hospital")


@router.delete("/hospitals/{hospital_id}")
def delete_hospital(
    hospital_id: int,
    current_user: dict = Depends(require_services_manager),
):
    existing = get_existing_row("hospitals", hospital_id, "Hospital")
    enforce_service_region_access(current_user, existing["region"])
    return delete_row_by_id("hospitals", hospital_id, "Hospital")


# --- 3. Fire & Rescue Teams ---
@router.get("/fire-teams")
def list_fire_teams(
    region: Optional[str] = Query(default=None),
    availability: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
):
    where_sql, params = build_filter_clause(
        region,
        availability,
        q,
        ["team_code", "name", "station", "assigned_zone", "region"],
    )
    conn = get_connection()
    try:
        rows = conn.execute(
            f"SELECT * FROM fire_rescue_teams {where_sql} ORDER BY id DESC", params
        ).fetchall()
        return rows_to_dicts(rows)
    finally:
        conn.close()


@router.post("/fire-teams", status_code=status.HTTP_201_CREATED)
def create_fire_team(
    payload: FireTeamCreate,
    current_user: dict = Depends(require_services_manager),
):
    enforce_service_region_access(current_user, payload.region)
    conn = get_connection()
    now = utc_now_iso()
    try:
        cursor = conn.execute(
            """
            INSERT INTO fire_rescue_teams
            (team_code, name, station, region, members_count, availability, deployment_status, assigned_zone, is_demo, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.team_code.strip(),
                payload.name.strip(),
                payload.station.strip(),
                payload.region.strip(),
                payload.members_count,
                payload.availability.strip(),
                payload.deployment_status.strip(),
                payload.assigned_zone.strip() or "Standby Base",
                1 if payload.is_demo else 0,
                now,
            ),
        )
        conn.commit()
        created = conn.execute(
            "SELECT * FROM fire_rescue_teams WHERE id = ?", (cursor.lastrowid,)
        ).fetchone()
        return rows_to_dicts([created])[0]
    except sqlite3.IntegrityError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Fire & rescue team '{payload.team_code}' already exists.",
        ) from exc
    finally:
        conn.close()


@router.patch("/fire-teams/{team_id}")
def update_fire_team(
    team_id: int,
    payload: FireTeamUpdate,
    current_user: dict = Depends(require_services_manager),
):
    existing = get_existing_row("fire_rescue_teams", team_id, "Fire & rescue team")
    enforce_service_region_access(current_user, existing["region"])
    updates = {
        k: v.strip() if isinstance(v, str) else v
        for k, v in payload.model_dump(exclude_unset=True).items()
    }
    if "region" in updates:
        enforce_service_region_access(current_user, updates["region"])
    return update_row_by_id("fire_rescue_teams", team_id, updates, "Fire & rescue team")


@router.delete("/fire-teams/{team_id}")
def delete_fire_team(
    team_id: int,
    current_user: dict = Depends(require_services_manager),
):
    existing = get_existing_row("fire_rescue_teams", team_id, "Fire & rescue team")
    enforce_service_region_access(current_user, existing["region"])
    return delete_row_by_id("fire_rescue_teams", team_id, "Fire & rescue team")


# --- 4. Emergency Resource Allocation ---
@router.get("/resources")
def list_resources(
    region: Optional[str] = Query(default=None),
    availability: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
):
    where_sql, params = build_filter_clause(
        region,
        availability,
        q,
        ["resource_name", "category", "allocated_to", "region"],
    )
    conn = get_connection()
    try:
        rows = conn.execute(
            f"SELECT * FROM emergency_resources {where_sql} ORDER BY id DESC", params
        ).fetchall()
        return rows_to_dicts(rows)
    finally:
        conn.close()


@router.post("/resources", status_code=status.HTTP_201_CREATED)
def create_resource(
    payload: ResourceCreate,
    current_user: dict = Depends(require_services_manager),
):
    enforce_service_region_access(current_user, payload.region)
    conn = get_connection()
    now = utc_now_iso()
    availability = payload.availability or compute_resource_availability(
        payload.total_quantity, payload.allocated_quantity
    )
    try:
        cursor = conn.execute(
            """
            INSERT INTO emergency_resources
            (resource_name, category, region, total_quantity, allocated_quantity, allocated_to, availability, unit, is_demo, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.resource_name.strip(),
                payload.category.strip(),
                payload.region.strip(),
                payload.total_quantity,
                payload.allocated_quantity,
                payload.allocated_to.strip() or "Central Reserve",
                availability.strip(),
                payload.unit.strip(),
                1 if payload.is_demo else 0,
                now,
            ),
        )
        conn.commit()
        created = conn.execute(
            "SELECT * FROM emergency_resources WHERE id = ?", (cursor.lastrowid,)
        ).fetchone()
        return rows_to_dicts([created])[0]
    finally:
        conn.close()


@router.patch("/resources/{resource_id}")
def update_resource(
    resource_id: int,
    payload: ResourceUpdate,
    current_user: dict = Depends(require_services_manager),
):
    conn = get_connection()
    try:
        existing = conn.execute(
            "SELECT * FROM emergency_resources WHERE id = ?", (resource_id,)
        ).fetchone()
        if not existing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Resource not found",
            )
        enforce_service_region_access(current_user, existing["region"])
        updates = {
            k: v.strip() if isinstance(v, str) else v
            for k, v in payload.model_dump(exclude_unset=True).items()
        }
        if "region" in updates:
            enforce_service_region_access(current_user, updates["region"])
        next_total = updates.get("total_quantity", existing["total_quantity"])
        next_alloc = updates.get("allocated_quantity", existing["allocated_quantity"])
        if next_alloc > next_total:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="allocated_quantity cannot exceed total_quantity",
            )
        if "availability" not in updates and (
            "total_quantity" in updates or "allocated_quantity" in updates
        ):
            updates["availability"] = compute_resource_availability(
                next_total, next_alloc
            )
    finally:
        conn.close()

    return update_row_by_id("emergency_resources", resource_id, updates, "Resource")


@router.post("/resources/{resource_id}/allocate")
def allocate_resource(
    resource_id: int,
    payload: ResourceAllocateRequest,
    current_user: dict = Depends(require_services_manager),
):
    conn = get_connection()
    try:
        existing = conn.execute(
            "SELECT * FROM emergency_resources WHERE id = ?", (resource_id,)
        ).fetchone()
        if not existing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Resource not found",
            )
        enforce_service_region_access(current_user, existing["region"])
        new_allocated = existing["allocated_quantity"] + payload.quantity
        if new_allocated > existing["total_quantity"]:
            available = existing["total_quantity"] - existing["allocated_quantity"]
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=f"Only {available} {existing['unit']} remaining to allocate.",
            )
        next_availability = compute_resource_availability(
            existing["total_quantity"], new_allocated
        )
    finally:
        conn.close()

    return update_row_by_id(
        "emergency_resources",
        resource_id,
        {
            "allocated_quantity": new_allocated,
            "allocated_to": payload.allocated_to.strip(),
            "availability": next_availability,
        },
        "Resource",
    )


@router.delete("/resources/{resource_id}")
def delete_resource(
    resource_id: int,
    current_user: dict = Depends(require_services_manager),
):
    existing = get_existing_row("emergency_resources", resource_id, "Resource")
    enforce_service_region_access(current_user, existing["region"])
    return delete_row_by_id("emergency_resources", resource_id, "Resource")
