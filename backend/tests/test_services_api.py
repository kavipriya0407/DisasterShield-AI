import sys
from pathlib import Path
import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import init_db
from app.main import app


def register_and_get_headers(test_client: TestClient, email: str = "tester@example.com"):
    res = test_client.post(
        "/api/auth/register",
        json={
            "name": "Services Viewer",
            "email": email,
            "password": "TestPassword123!",
            "confirm_password": "TestPassword123!",
        },
    )
    assert res.status_code == 201
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def login_and_get_headers(test_client: TestClient, email: str, password: str):
    res = test_client.post(
        "/api/auth/login",
        json={"email": email, "password": password},
    )
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


@pytest.fixture()
def client(tmp_path, monkeypatch):
    db_file = tmp_path / "test_disastershield.db"
    monkeypatch.setenv("DISASTERSHIELD_DB_PATH", str(db_file))
    monkeypatch.setenv(
        "DISASTERSHIELD_JWT_SECRET", "pytest-ephemeral-secret-key-at-least-32-chars"
    )
    init_db()
    with TestClient(app) as test_client:
        yield test_client


def test_health_summary_and_clean_seeded_records(client):
    res_health = client.get("/health")
    assert res_health.status_code == 200
    assert res_health.json() == {"status": "ok", "database": "sqlite"}

    assert client.get("/api/services/summary").status_code == 401

    headers = register_and_get_headers(client)
    res_summary = client.get("/api/services/summary", headers=headers)
    assert res_summary.status_code == 200
    data = res_summary.json()
    assert "demo_notice" not in data
    assert data["ambulances"]["total"] >= 4
    assert data["hospitals"]["total"] >= 3
    assert data["fire_teams"]["total"] >= 3
    assert data["resources"]["total_items"] >= 4

    # Region-filtered summary should reflect subset counts
    coastal_summary = client.get(
        "/api/services/summary", headers=headers, params={"region": "Coastal Zone"}
    ).json()
    assert coastal_summary["region_filter"] == "Coastal Zone"
    assert coastal_summary["ambulances"]["total"] < data["ambulances"]["total"]

    # Seeded rows must have zero legacy Demo markers
    for item in client.get("/api/services/ambulances", headers=headers).json():
        assert "demo" not in item["vehicle_id"].lower()
        assert "(demo)" not in item["notes"].lower()
        assert item["is_demo"] is False
    for item in client.get("/api/services/hospitals", headers=headers).json():
        assert "(demo)" not in item["name"].lower()
        assert item["is_demo"] is False


def test_user_role_is_readonly_in_services_hub(client):
    user_headers = register_and_get_headers(client, email="readonly-user@example.com")

    # GET routes succeed for standard user / responder
    assert client.get("/api/services/ambulances", headers=user_headers).status_code == 200
    assert client.get("/api/services/hospitals", headers=user_headers).status_code == 200
    assert client.get("/api/services/fire-teams", headers=user_headers).status_code == 200
    assert client.get("/api/services/resources", headers=user_headers).status_code == 200

    # All mutations must return 403 Forbidden
    assert (
        client.post(
            "/api/services/ambulances",
            headers=user_headers,
            json={
                "vehicle_id": "AMB-RO-1",
                "location": "East Gate",
                "region": "Metro Basin",
            },
        ).status_code
        == 403
    )
    assert (
        client.patch(
            "/api/services/ambulances/1",
            headers=user_headers,
            json={"availability": "Deployed"},
        ).status_code
        == 403
    )
    assert client.delete("/api/services/ambulances/1", headers=user_headers).status_code == 403
    assert (
        client.post(
            "/api/services/hospitals",
            headers=user_headers,
            json={
                "name": "Blocked Hospital",
                "region": "Metro Basin",
                "address": "1 Way",
                "total_beds": 10,
                "available_beds": 5,
                "icu_total": 2,
                "icu_available": 1,
            },
        ).status_code
        == 403
    )
    assert client.delete("/api/services/hospitals/1", headers=user_headers).status_code == 403
    assert (
        client.post(
            "/api/services/resources/1/allocate",
            headers=user_headers,
            json={"quantity": 1, "allocated_to": "Unauthorized"},
        ).status_code
        == 403
    )


def test_rescue_authority_region_scoped_rbac(client):
    # Coastal Zone Rescue Authority can mutate Coastal Zone records only
    coastal_headers = login_and_get_headers(
        client, "elena.vance@coastal-rescue.demo", "AuthorityDemo@123"
    )

    created = client.post(
        "/api/services/ambulances",
        headers=coastal_headers,
        json={
            "vehicle_id": "AMB-COAST-201",
            "location": "Harbor North Dock",
            "region": "Coastal Zone",
            "availability": "Available",
            "assigned_to": "Pier 2",
        },
    )
    assert created.status_code == 201
    amb_id = created.json()["id"]

    # Cross-region create is blocked
    cross_create = client.post(
        "/api/services/ambulances",
        headers=coastal_headers,
        json={
            "vehicle_id": "AMB-METRO-999",
            "location": "Metro Ring",
            "region": "Metro Basin",
        },
    )
    assert cross_create.status_code == 403

    # Cross-region update/delete is blocked (find a Metro Basin ambulance)
    metro_ambs = client.get(
        "/api/services/ambulances",
        headers=coastal_headers,
        params={"region": "Metro Basin"},
    ).json()
    assert len(metro_ambs) >= 1
    assert (
        client.patch(
            f"/api/services/ambulances/{metro_ambs[0]['id']}",
            headers=coastal_headers,
            json={"availability": "Deployed"},
        ).status_code
        == 403
    )
    assert (
        client.delete(
            f"/api/services/ambulances/{metro_ambs[0]['id']}",
            headers=coastal_headers,
        ).status_code
        == 403
    )

    assert (
        client.delete(f"/api/services/ambulances/{amb_id}", headers=coastal_headers).status_code
        == 200
    )


def test_admin_crud_all_services_and_persistence(tmp_path, monkeypatch):
    db_file = tmp_path / "persist.db"
    monkeypatch.setenv("DISASTERSHIELD_DB_PATH", str(db_file))
    monkeypatch.setenv(
        "DISASTERSHIELD_JWT_SECRET", "pytest-ephemeral-secret-key-at-least-32-chars"
    )
    init_db()

    with TestClient(app) as c1:
        admin_headers = login_and_get_headers(c1, "admin@disastershield.ai", "Admin@12345")

        # Ambulance CRUD
        amb_res = c1.post(
            "/api/services/ambulances",
            headers=admin_headers,
            json={
                "vehicle_id": "AMB-TEST-901",
                "location": "East Bridge Staging",
                "region": "Coastal Zone",
                "availability": "Available",
            },
        )
        assert amb_res.status_code == 201
        amb_id = amb_res.json()["id"]
        assert c1.delete(f"/api/services/ambulances/{amb_id}", headers=admin_headers).status_code == 200

        # Hospital CRUD + validation
        bad_hosp = c1.post(
            "/api/services/hospitals",
            headers=admin_headers,
            json={
                "name": "Invalid Hospital",
                "region": "Metro Basin",
                "address": "123 St",
                "total_beds": 10,
                "available_beds": 20,
                "icu_total": 5,
                "icu_available": 2,
            },
        )
        assert bad_hosp.status_code == 422

        hosp_res = c1.post(
            "/api/services/hospitals",
            headers=admin_headers,
            json={
                "name": "Riverfront Trauma Clinic",
                "region": "Metro Basin",
                "address": "River Road",
                "total_beds": 50,
                "available_beds": 15,
                "icu_total": 10,
                "icu_available": 4,
            },
        )
        assert hosp_res.status_code == 201
        hosp_id = hosp_res.json()["id"]
        assert c1.delete(f"/api/services/hospitals/{hosp_id}", headers=admin_headers).status_code == 200

        # Resource CRUD + Allocation persistence
        create_res = c1.post(
            "/api/services/resources",
            headers=admin_headers,
            json={
                "resource_name": "High-Capacity Water Pumps",
                "category": "Flood Equipment",
                "region": "Metro Basin",
                "total_quantity": 10,
                "allocated_quantity": 2,
                "allocated_to": "Central Depot",
                "unit": "pumps",
            },
        )
        assert create_res.status_code == 201
        res_id = create_res.json()["id"]

        alloc_res = c1.post(
            f"/api/services/resources/{res_id}/allocate",
            headers=admin_headers,
            json={"quantity": 7, "allocated_to": "FRT-07"},
        )
        assert alloc_res.status_code == 200
        assert alloc_res.json()["allocated_quantity"] == 9
        assert alloc_res.json()["availability"] == "Low Stock"

        over_res = c1.post(
            f"/api/services/resources/{res_id}/allocate",
            headers=admin_headers,
            json={"quantity": 5, "allocated_to": "FRT-07"},
        )
        assert over_res.status_code == 422

    init_db()
    with TestClient(app) as c2:
        headers2 = login_and_get_headers(c2, "admin@disastershield.ai", "Admin@12345")
        items = c2.get(
            "/api/services/resources",
            headers=headers2,
            params={"q": "High-Capacity Water Pumps"},
        ).json()
        assert len(items) == 1
        assert items[0]["allocated_quantity"] == 9
        assert items[0]["allocated_to"] == "FRT-07"
        assert c2.delete(f"/api/services/resources/{res_id}", headers=headers2).status_code == 200
