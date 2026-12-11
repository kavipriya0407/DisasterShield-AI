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
    db_file = tmp_path / "test_alerts.db"
    monkeypatch.setenv("DISASTERSHIELD_DB_PATH", str(db_file))
    monkeypatch.setenv(
        "DISASTERSHIELD_JWT_SECRET", "pytest-ephemeral-secret-key-at-least-32-chars"
    )
    init_db()
    with TestClient(app) as test_client:
        yield test_client


def register_and_get_headers(client: TestClient, email: str = "alerts@example.com") -> dict[str, str]:
    res = client.post(
        "/api/auth/register",
        json={
            "name": "Alerts Tester",
            "email": email,
            "password": "AlertsPassword123!",
            "confirm_password": "AlertsPassword123!",
        },
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_alerts_require_auth(client):
    assert client.get("/api/alerts").status_code == 401
    assert client.get("/api/alerts/notifications").status_code == 401
    assert client.post("/api/alerts/1/acknowledge").status_code == 401
    assert client.post(
        "/api/alerts/sos",
        json={"category": "Flood Rescue", "location": "Sector 1"},
    ).status_code == 401


def test_alerts_acknowledge_notifications_and_sos_persistence(client):
    headers = register_and_get_headers(client)

    alerts = client.get("/api/alerts", headers=headers)
    assert alerts.status_code == 200
    items = alerts.json()
    assert len(items) >= 4
    first_id = items[0]["id"]
    assert items[0]["acknowledged"] is False
    assert len(items[0]["instructions"]) >= 2

    notif_before = client.get("/api/alerts/notifications", headers=headers).json()
    unread_before = notif_before["unacknowledged_alerts"]

    # Toggle acknowledge -> True
    ack1 = client.post(f"/api/alerts/{first_id}/acknowledge", headers=headers)
    assert ack1.status_code == 200
    assert ack1.json()["acknowledged"] is True

    notif_after = client.get("/api/alerts/notifications", headers=headers).json()
    assert notif_after["unacknowledged_alerts"] == unread_before - 1

    # Toggle acknowledge -> False
    ack2 = client.post(f"/api/alerts/{first_id}/acknowledge", headers=headers)
    assert ack2.status_code == 200
    assert ack2.json()["acknowledged"] is False

    # Submit SOS -> persists into rescue_requests for Rescue Authority
    sos_res = client.post(
        "/api/alerts/sos",
        headers=headers,
        json={
            "category": "Flood Rescue",
            "location": "Harbor Jetty 3",
            "region": "Coastal Zone",
            "notes": "Rising water blocking exit",
            "affected_people": 6,
        },
    )
    assert sos_res.status_code == 201
    sos_body = sos_res.json()
    assert sos_body["reference_code"].startswith("SOS-")
    assert sos_body["status"] == "Pending"

    # Rescue Authority sees the SOS request in /api/rescue/requests
    ra_login = client.post(
        "/api/auth/login",
        json={
            "email": "elena.vance@coastal-rescue.demo",
            "password": "AuthorityDemo@123",
        },
    )
    assert ra_login.status_code == 200
    ra_headers = {"Authorization": f"Bearer {ra_login.json()['access_token']}"}
    ra_reqs = client.get(
        "/api/rescue/requests",
        headers=ra_headers,
        params={"q": "Harbor Jetty 3"},
    ).json()
    assert len(ra_reqs) == 1
    assert ra_reqs[0]["affected_people"] == 6


def test_weather_warnings_derivation():
    from app.services.live_feeds import _derive_weather_warnings

    warns = _derive_weather_warnings(
        region="Coastal Zone",
        wind_gusts=82.0,
        precip=22.5,
        temp_c=40.0,
        humidity_pct=65.0,
        weather_code=95,
    )
    types = {w["type"] for w in warns}
    assert "Wind / Cyclone Gust Warning" in types
    assert "Heavy Rainfall / Flood Watch" in types
    assert "Heatwave Advisory" in types
    assert "Severe Thunderstorm Warning" in types


def test_dynamic_dashboard_stats_by_user_role_and_region(client):
    u1_headers = register_and_get_headers(client, email="u1@example.com")
    u2_headers = register_and_get_headers(client, email="u2@example.com")

    # User 1 default stats (non-admin defaults to user's assigned region Metro Basin)
    s1 = client.get("/api/alerts/dashboard-stats", headers=u1_headers).json()
    assert s1["user_context"]["role"] == "RESPONDER"
    assert s1["user_context"]["effective_region"] == "Metro Basin"
    assert s1["alerts"]["acknowledged_by_user"] == 0
    assert s1["operations"]["user_submitted_requests"] == 0

    # User 1 acknowledges first alert in Metro Basin and submits an SOS
    metro_alerts = client.get(
        "/api/alerts", headers=u1_headers, params={"region": "Metro Basin"}
    ).json()
    assert len(metro_alerts) >= 1
    client.post(f"/api/alerts/{metro_alerts[0]['id']}/acknowledge", headers=u1_headers)
    client.post(
        "/api/alerts/sos",
        headers=u1_headers,
        json={"category": "Medical", "location": "Metro Sector 4", "region": "Metro Basin"},
    )

    s1_after = client.get("/api/alerts/dashboard-stats", headers=u1_headers).json()
    s2_same_region = client.get("/api/alerts/dashboard-stats", headers=u2_headers).json()
    assert s1_after["alerts"]["acknowledged_by_user"] == 1
    assert s1_after["operations"]["user_submitted_requests"] == 1
    assert s1_after["role_metric"]["value"] == 1
    assert s2_same_region["alerts"]["acknowledged_by_user"] == 0
    assert s2_same_region["operations"]["user_submitted_requests"] == 0

    # Rescue Authority role stats
    ra_token = client.post(
        "/api/auth/login",
        json={"email": "elena.vance@coastal-rescue.demo", "password": "AuthorityDemo@123"},
    ).json()["access_token"]
    ra_stats = client.get(
        "/api/alerts/dashboard-stats", headers={"Authorization": f"Bearer {ra_token}"}
    ).json()
    assert ra_stats["user_context"]["role"] == "RESCUE_AUTHORITY"
    assert ra_stats["user_context"]["effective_region"] == "Coastal Zone"
    assert ra_stats["role_metric"]["label"] == "Command Dispatch Queue"

    # Admin role stats across All Regions vs filtered region
    admin_token = client.post(
        "/api/auth/login",
        json={"email": "admin@disastershield.ai", "password": "Admin@12345"},
    ).json()["access_token"]
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    admin_all = client.get("/api/alerts/dashboard-stats", headers=admin_headers).json()
    admin_coastal = client.get(
        "/api/alerts/dashboard-stats",
        headers=admin_headers,
        params={"region": "Coastal Zone"},
    ).json()
    assert admin_all["user_context"]["role"] == "ADMIN"
    assert admin_all["user_context"]["effective_region"] == "All Regions"
    assert admin_all["role_metric"]["label"] == "Active Platform Accounts"
    assert admin_all["role_metric"]["value"] >= 6
    assert admin_coastal["alerts"]["active"] < admin_all["alerts"]["active"]
