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
    db_file = tmp_path / "test_admin.db"
    monkeypatch.setenv("DISASTERSHIELD_DB_PATH", str(db_file))
    monkeypatch.setenv(
        "DISASTERSHIELD_JWT_SECRET", "pytest-ephemeral-secret-key-at-least-32-chars"
    )
    monkeypatch.setenv("DISASTERSHIELD_ADMIN_EMAIL", "admin@disastershield.ai")
    monkeypatch.setenv("DISASTERSHIELD_ADMIN_PASSWORD", "Admin@12345")
    init_db()
    with TestClient(app) as test_client:
        yield test_client


def get_admin_headers(client: TestClient) -> dict[str, str]:
    res = client.post(
        "/api/auth/login",
        json={"email": "admin@disastershield.ai", "password": "Admin@12345"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["user"]["role"] == "ADMIN"
    return {"Authorization": f"Bearer {body['access_token']}"}


def get_responder_headers(client: TestClient, email: str = "field@example.com") -> dict[str, str]:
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


def test_admin_routes_require_admin_role(client):
    admin_endpoints = [
        ("GET", "/api/admin/overview"),
        ("GET", "/api/admin/users"),
        ("GET", "/api/admin/alerts"),
        ("GET", "/api/admin/reports"),
        ("GET", "/api/admin/settings"),
    ]
    for method, path in admin_endpoints:
        assert client.request(method, path).status_code == 401

    responder_headers = get_responder_headers(client)
    for method, path in admin_endpoints:
        res = client.request(method, path, headers=responder_headers)
        assert res.status_code == 403

    assert (
        client.post(
            "/api/admin/users",
            headers=responder_headers,
            json={
                "name": "Unauthorized Add",
                "email": "unauth@example.com",
                "password": "Password123!",
                "role": "ADMIN",
            },
        ).status_code
        == 403
    )


def test_admin_overview_and_reports_realtime_sqlite(client):
    headers = get_admin_headers(client)

    overview_res = client.get("/api/admin/overview", headers=headers)
    assert overview_res.status_code == 200
    ov = overview_res.json()
    assert ov["users"]["admins"] >= 1
    assert ov["users"]["authorities"] >= 3
    assert ov["ambulances"]["total"] >= 4
    assert ov["hospitals"]["total"] >= 3
    assert ov["fire_teams"]["total"] >= 3
    assert ov["resources"]["total_items"] >= 4
    assert ov["alerts"]["total"] >= 4
    assert len(ov["regional_breakdown"]) == 3
    assert len(ov["recent_activity"]) > 0

    reports_res = client.get("/api/admin/reports", headers=headers)
    assert reports_res.status_code == 200
    rep = reports_res.json()
    assert len(rep["regional_summary"]) >= 3
    assert len(rep["alert_by_severity"]) > 0
    assert len(rep["resource_categories"]) > 0
    assert len(rep["user_roles"]) > 0


def test_admin_user_and_authority_crud_and_guards(client):
    headers = get_admin_headers(client)

    # Create a rescue authority
    create_res = client.post(
        "/api/admin/users",
        headers=headers,
        json={
            "name": "Director Arjun Patel",
            "email": "arjun.patel@rescue.demo",
            "password": "AuthorityPass123!",
            "role": "RESCUE_AUTHORITY",
            "organization": "Regional Disaster Response Force",
            "region": "Coastal Zone",
            "is_active": True,
        },
    )
    assert create_res.status_code == 201
    created = create_res.json()
    uid = created["id"]
    assert created["role"] == "RESCUE_AUTHORITY"
    assert created["organization"] == "Regional Disaster Response Force"

    # Duplicate email fails
    dup_res = client.post(
        "/api/admin/users",
        headers=headers,
        json={
            "name": "Duplicate",
            "email": "ARJUN.PATEL@rescue.demo",
            "password": "AuthorityPass123!",
            "role": "RESCUE_AUTHORITY",
        },
    )
    assert dup_res.status_code == 409

    # Filter authorities group
    auth_list = client.get(
        "/api/admin/users",
        headers=headers,
        params={"role_group": "authorities", "region": "Coastal Zone", "q": "Arjun"},
    )
    assert auth_list.status_code == 200
    assert len(auth_list.json()) == 1

    # Deactivate user -> login blocked
    patch_res = client.patch(
        f"/api/admin/users/{uid}",
        headers=headers,
        json={"is_active": False, "region": "Metro Basin"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["is_active"] is False
    assert patch_res.json()["region"] == "Metro Basin"

    login_deactivated = client.post(
        "/api/auth/login",
        json={"email": "arjun.patel@rescue.demo", "password": "AuthorityPass123!"},
    )
    assert login_deactivated.status_code == 403

    # Self-delete / self-deactivate / last-admin guards
    me_id = client.get("/api/auth/me", headers=headers).json()["id"]
    assert (
        client.patch(
            f"/api/admin/users/{me_id}",
            headers=headers,
            json={"is_active": False},
        ).status_code
        == 400
    )
    assert (
        client.patch(
            f"/api/admin/users/{me_id}",
            headers=headers,
            json={"role": "RESCUE_AUTHORITY"},
        ).status_code
        == 400
    )
    assert client.delete(f"/api/admin/users/{me_id}", headers=headers).status_code == 400

    # Delete created user
    del_res = client.delete(f"/api/admin/users/{uid}", headers=headers)
    assert del_res.status_code == 200
    assert del_res.json()["deleted"] is True


def test_admin_alerts_and_settings_crud(client):
    headers = get_admin_headers(client)

    # Alerts CRUD
    create_alert = client.post(
        "/api/admin/alerts",
        headers=headers,
        json={
            "title": "Dam Spillway Surge Alert",
            "severity": "Critical",
            "region": "Metro Basin",
            "status": "Active",
            "summary": "Upstream reservoir reached 94% capacity.",
        },
    )
    assert create_alert.status_code == 201
    alert_id = create_alert.json()["id"]

    filtered = client.get(
        "/api/admin/alerts",
        headers=headers,
        params={"severity": "Critical", "region": "Metro Basin", "q": "Spillway"},
    )
    assert filtered.status_code == 200
    assert len(filtered.json()) == 1

    updated = client.patch(
        f"/api/admin/alerts/{alert_id}",
        headers=headers,
        json={"status": "Resolved", "severity": "Moderate"},
    )
    assert updated.status_code == 200
    assert updated.json()["status"] == "Resolved"
    assert updated.json()["severity"] == "Moderate"

    deleted = client.delete(f"/api/admin/alerts/{alert_id}", headers=headers)
    assert deleted.status_code == 200

    # Settings GET & PUT
    get_settings = client.get("/api/admin/settings", headers=headers)
    assert get_settings.status_code == 200
    assert "default_region" in get_settings.json()["map"]

    put_settings = client.put(
        "/api/admin/settings",
        headers=headers,
        json={
            "settings": {
                "default_region": "Coastal Zone",
                "alert_threshold_score": "82",
                "maintenance_banner": "true",
            }
        },
    )
    assert put_settings.status_code == 200
    assert put_settings.json()["map"]["default_region"] == "Coastal Zone"
    assert put_settings.json()["map"]["alert_threshold_score"] == "82"
    assert put_settings.json()["map"]["maintenance_banner"] == "true"
