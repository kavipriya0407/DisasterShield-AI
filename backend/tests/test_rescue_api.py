import sys
from pathlib import Path
import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import init_db
from app.main import app


@pytest.fixture()
def client(tmp_path, monkeypatch):
    db_file = tmp_path / "test_rescue.db"
    monkeypatch.setenv("DISASTERSHIELD_DB_PATH", str(db_file))
    monkeypatch.setenv(
        "DISASTERSHIELD_JWT_SECRET", "pytest-ephemeral-secret-key-at-least-32-chars"
    )
    monkeypatch.setenv("DISASTERSHIELD_ADMIN_EMAIL", "admin@disastershield.ai")
    monkeypatch.setenv("DISASTERSHIELD_ADMIN_PASSWORD", "Admin@12345")
    init_db()
    with TestClient(app) as test_client:
        yield test_client


def login_headers(client: TestClient, email: str, password: str) -> dict[str, str]:
    res = client.post(
        "/api/auth/login",
        json={"email": email, "password": password},
    )
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def register_responder_headers(client: TestClient, email: str = "field@example.com") -> dict[str, str]:
    res = client.post(
        "/api/auth/register",
        json={
            "name": "Field Responder",
            "email": email,
            "password": "ResponderPass123!",
            "confirm_password": "ResponderPass123!",
        },
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_rescue_rbac_enforcement(client):
    endpoints = [
        ("GET", "/api/rescue/overview"),
        ("GET", "/api/rescue/requests"),
        ("GET", "/api/rescue/missions"),
        ("GET", "/api/rescue/incidents"),
        ("GET", "/api/rescue/teams"),
        ("GET", "/api/rescue/activity"),
    ]
    # Unauthenticated -> 401
    for method, path in endpoints:
        assert client.request(method, path).status_code == 401

    # Responder / USER -> 403
    resp_headers = register_responder_headers(client)
    for method, path in endpoints:
        assert client.request(method, path, headers=resp_headers).status_code == 403

    # ADMIN -> 403 on /api/rescue/* (strict RESCUE_AUTHORITY RBAC)
    admin_headers = login_headers(client, "admin@disastershield.ai", "Admin@12345")
    for method, path in endpoints:
        assert client.request(method, path, headers=admin_headers).status_code == 403

    # RESCUE_AUTHORITY -> 200
    ra_headers = login_headers(
        client, "elena.vance@coastal-rescue.demo", "AuthorityDemo@123"
    )
    for method, path in endpoints:
        assert client.request(method, path, headers=ra_headers).status_code == 200


def test_rescue_overview_incidents_teams_and_regional_scope(client):
    coastal_headers = login_headers(
        client, "elena.vance@coastal-rescue.demo", "AuthorityDemo@123"
    )
    metro_headers = login_headers(
        client, "vikram.rao@metro-rescue.demo", "AuthorityDemo@123"
    )

    ov = client.get("/api/rescue/overview", headers=coastal_headers)
    assert ov.status_code == 200
    body = ov.json()
    assert body["user_region"] == "Coastal Zone"
    assert body["incidents"]["total"] >= 1
    assert body["requests"]["total"] >= 1
    assert body["teams"]["total"] >= 1

    # Incidents scoped to Coastal Zone
    incidents = client.get("/api/rescue/incidents", headers=coastal_headers).json()
    assert len(incidents) >= 1
    assert all(inc["region"] == "Coastal Zone" for inc in incidents)

    # Update incident status in own region -> 200
    inc_id = incidents[0]["id"]
    upd_inc = client.patch(
        f"/api/rescue/incidents/{inc_id}/status",
        headers=coastal_headers,
        json={"status": "Monitoring"},
    )
    assert upd_inc.status_code == 200
    assert upd_inc.json()["status"] == "Monitoring"

    # Cross-region incident update blocked -> 403
    assert (
        client.patch(
            f"/api/rescue/incidents/{inc_id}/status",
            headers=metro_headers,
            json={"status": "Resolved"},
        ).status_code
        == 403
    )

    # Teams scoped & updatable in own region
    teams = client.get("/api/rescue/teams", headers=coastal_headers).json()
    assert len(teams) >= 1
    assert all(t["region"] == "Coastal Zone" for t in teams)
    team_id = teams[0]["id"]
    upd_team = client.patch(
        f"/api/rescue/teams/{team_id}/status",
        headers=coastal_headers,
        json={
            "availability": "Deployed",
            "deployment_status": "Harbor Sweep",
            "assigned_zone": "East Pier Sector 1",
        },
    )
    assert upd_team.status_code == 200
    assert upd_team.json()["availability"] == "Deployed"
    assert upd_team.json()["assigned_zone"] == "East Pier Sector 1"

    # Cross-region team update blocked -> 403
    assert (
        client.patch(
            f"/api/rescue/teams/{team_id}/status",
            headers=metro_headers,
            json={"availability": "Available"},
        ).status_code
        == 403
    )


def test_rescue_requests_missions_lifecycle_and_activity(client):
    coastal_headers = login_headers(
        client, "elena.vance@coastal-rescue.demo", "AuthorityDemo@123"
    )
    metro_headers = login_headers(
        client, "vikram.rao@metro-rescue.demo", "AuthorityDemo@123"
    )

    # Log a new rescue request
    create_req = client.post(
        "/api/rescue/requests",
        headers=coastal_headers,
        json={
            "title": "Pier Flooding Evacuation",
            "description": "18 residents stranded near berth 4.",
            "location": "East Pier Berth 4",
            "severity": "Critical",
            "priority": "High",
            "affected_people": 18,
            "requested_by": "Harbor Ops",
        },
    )
    assert create_req.status_code == 201
    req_data = create_req.json()
    req_id = req_data["id"]
    assert req_data["region"] == "Coastal Zone"
    assert req_data["status"] == "Pending"

    # Cross-region accept blocked -> 403
    assert (
        client.patch(
            f"/api/rescue/requests/{req_id}/status",
            headers=metro_headers,
            json={"status": "Accepted"},
        ).status_code
        == 403
    )

    # Get Coastal team to assign
    teams = client.get("/api/rescue/teams", headers=coastal_headers).json()
    team_id = teams[0]["id"]

    # Accept request -> auto-creates mission
    acc_res = client.patch(
        f"/api/rescue/requests/{req_id}/status",
        headers=coastal_headers,
        json={"status": "Accepted", "assigned_team_id": team_id, "notes": "Dispatching boats"},
    )
    assert acc_res.status_code == 200
    assert acc_res.json()["status"] == "Accepted"

    # Re-accepting same request does NOT crash on UNIQUE mission_code
    re_acc = client.patch(
        f"/api/rescue/requests/{req_id}/status",
        headers=coastal_headers,
        json={"status": "Accepted"},
    )
    assert re_acc.status_code == 200

    # Invalid status -> 422
    assert (
        client.patch(
            f"/api/rescue/requests/{req_id}/status",
            headers=coastal_headers,
            json={"status": "BogusStatus"},
        ).status_code
        == 422
    )

    missions = client.get("/api/rescue/missions", headers=coastal_headers).json()
    matching = [m for m in missions if m["request_id"] == req_id]
    assert len(matching) == 1
    mission_id = matching[0]["id"]
    assert matching[0]["assigned_team_id"] == team_id

    # Advance mission: Accepted -> In Progress -> Completed
    in_prog = client.patch(
        f"/api/rescue/missions/{mission_id}/status",
        headers=coastal_headers,
        json={"status": "In Progress", "notes": "Boats en route"},
    )
    assert in_prog.status_code == 200
    assert in_prog.json()["status"] == "In Progress"
    assert in_prog.json()["started_at"] is not None

    completed = client.patch(
        f"/api/rescue/missions/{mission_id}/status",
        headers=coastal_headers,
        json={"status": "Completed"},
    )
    assert completed.status_code == 200
    assert completed.json()["status"] == "Completed"
    assert completed.json()["completed_at"] is not None

    # Linked request automatically synced to Completed
    reqs_after = client.get(
        "/api/rescue/requests",
        headers=coastal_headers,
        params={"status_filter": "Completed", "q": "Berth 4"},
    ).json()
    assert len(reqs_after) == 1
    assert reqs_after[0]["id"] == req_id

    # Activity timeline contains real SQLite events
    act = client.get("/api/rescue/activity", headers=coastal_headers)
    assert act.status_code == 200
    assert len(act.json()) > 0
