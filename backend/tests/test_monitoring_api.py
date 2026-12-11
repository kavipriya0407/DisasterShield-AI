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
    db_file = tmp_path / "test_monitoring.db"
    monkeypatch.setenv("DISASTERSHIELD_DB_PATH", str(db_file))
    monkeypatch.setenv(
        "DISASTERSHIELD_JWT_SECRET", "pytest-ephemeral-secret-key-at-least-32-chars"
    )
    init_db()
    with TestClient(app) as test_client:
        yield test_client


def register_and_get_headers(client: TestClient) -> dict[str, str]:
    res = client.post(
        "/api/auth/register",
        json={
            "name": "Monitoring Operator",
            "email": "monitor@example.com",
            "password": "MonitorPass123!",
            "confirm_password": "MonitorPass123!",
        },
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_monitoring_requires_auth(client):
    assert client.get("/api/monitoring/overview").status_code == 401
    assert client.get("/api/monitoring/incidents").status_code == 401
    assert client.post("/api/monitoring/sync").status_code == 401
    assert client.get("/api/monitoring/weather").status_code == 401


def test_monitoring_sync_upsert_and_triage_preservation(client, monkeypatch):
    import app.routers.monitoring as mon_router

    monkeypatch.setattr(
        mon_router,
        "fetch_usgs_incidents",
        lambda: {
            "source": "USGS",
            "status": "ok",
            "incidents": [
                {
                    "external_id": "usgs:eq1",
                    "source": "USGS",
                    "title": "M 5.4 - Coastal Trench",
                    "disaster_type": "Earthquake",
                    "disaster_status": "Active",
                    "alert_level": "High",
                    "affected_area": "Coastal Trench",
                    "region": "Global Feed",
                    "latitude": 12.5,
                    "longitude": 80.1,
                    "magnitude_or_metric": "M 5.4 • Depth 10.0 km",
                    "summary": "USGS seismic test event",
                    "source_url": "https://earthquake.usgs.gov/example",
                    "occurred_at": "2026-12-11 10:00:00 UTC",
                }
            ],
            "message": "Synced 1 live earthquake event(s) from USGS.",
        },
    )
    monkeypatch.setattr(
        mon_router,
        "fetch_nasa_eonet_incidents",
        lambda: {
            "source": "NASA_EONET",
            "status": "ok",
            "incidents": [
                {
                    "external_id": "eonet:EONET_999",
                    "source": "NASA_EONET",
                    "title": "Wildfire - Highland Ridge",
                    "disaster_type": "Wildfire",
                    "disaster_status": "Active",
                    "alert_level": "Critical",
                    "affected_area": "Highland Ridge",
                    "region": "Global Feed",
                    "latitude": 11.4,
                    "longitude": 76.7,
                    "magnitude_or_metric": "6200 acres",
                    "summary": "NASA EONET test event",
                    "source_url": "https://eonet.gsfc.nasa.gov/example",
                    "occurred_at": "2026-12-11 09:30:00 UTC",
                }
            ],
            "message": "Synced 1 open natural event(s) from NASA EONET.",
        },
    )
    monkeypatch.setattr(
        mon_router,
        "fetch_open_meteo_telemetry",
        lambda: {
            "source": "Open-Meteo",
            "status": "ok",
            "sectors": [
                {
                    "region": "Metro Basin",
                    "station": "Metro Basin Gauge",
                    "latitude": 13.0827,
                    "longitude": 80.2707,
                    "temperature_c": 29.4,
                    "humidity_pct": 74,
                    "precipitation_mm": 0.0,
                    "wind_speed_kmh": 14.2,
                    "wind_gusts_kmh": 24.5,
                    "surface_pressure_hpa": 1011.2,
                    "alert_level": "Low",
                    "observed_at": "2026-12-11T10:00",
                    "source": "Open-Meteo",
                }
            ],
            "message": "Fetched live weather telemetry for 1 region(s).",
        },
    )

    headers = register_and_get_headers(client)

    sync1 = client.post("/api/monitoring/sync", headers=headers)
    assert sync1.status_code == 200
    body1 = sync1.json()
    assert body1["overview"]["incidents"]["total"] == 2
    assert len(body1["weather"]["sectors"]) == 1

    # Operator updates triage status of usgs:eq1 to Contained
    items = client.get(
        "/api/monitoring/incidents", headers=headers, params={"source": "USGS"}
    ).json()
    assert len(items) == 1
    eq_id = items[0]["id"]
    upd = client.patch(
        f"/api/monitoring/incidents/{eq_id}",
        headers=headers,
        json={"disaster_status": "Contained", "alert_level": "Moderate"},
    )
    assert upd.status_code == 200
    assert upd.json()["disaster_status"] == "Contained"

    # Second sync updates existing rows without duplicating or resetting operator triage
    sync2 = client.post("/api/monitoring/sync", headers=headers)
    assert sync2.status_code == 200
    assert sync2.json()["overview"]["incidents"]["total"] == 2
    items_after = client.get(
        "/api/monitoring/incidents", headers=headers, params={"source": "USGS"}
    ).json()
    assert len(items_after) == 1
    assert items_after[0]["disaster_status"] == "Contained"
    assert items_after[0]["alert_level"] == "Moderate"


def test_monitoring_local_crud_filtering_and_weather(client, monkeypatch):
    import app.routers.monitoring as mon_router

    monkeypatch.setattr(
        mon_router,
        "fetch_open_meteo_telemetry",
        lambda: {
            "source": "Open-Meteo",
            "status": "error",
            "sectors": [],
            "message": "Simulated network timeout",
        },
    )

    headers = register_and_get_headers(client)

    # Weather gracefully reports error without mock data
    wx = client.get("/api/monitoring/weather", headers=headers)
    assert wx.status_code == 200
    assert wx.json()["status"] == "error"
    assert wx.json()["sectors"] == []

    # Invalid alert_level -> 422
    bad = client.post(
        "/api/monitoring/incidents",
        headers=headers,
        json={
            "title": "Invalid Level",
            "disaster_type": "Flood",
            "alert_level": "ExtremeBogus",
            "affected_area": "Sector 1",
        },
    )
    assert bad.status_code == 422

    # Create local incident
    created = client.post(
        "/api/monitoring/incidents",
        headers=headers,
        json={
            "title": "River Overflow Sector 3",
            "disaster_type": "Flood",
            "disaster_status": "Escalating",
            "alert_level": "Critical",
            "affected_area": "Lower River Basin",
            "region": "Metro Basin",
            "magnitude_or_metric": "Gauge 4.9m",
            "summary": "Water breached lower levee.",
        },
    )
    assert created.status_code == 201
    inc_id = created.json()["id"]
    assert created.json()["source"] == "LOCAL"

    filtered = client.get(
        "/api/monitoring/incidents",
        headers=headers,
        params={
            "source": "LOCAL",
            "alert_level": "Critical",
            "disaster_status": "Escalating",
            "q": "Levee",
        },
    )
    assert filtered.status_code == 200
    assert len(filtered.json()) == 1

    ov = client.get("/api/monitoring/overview", headers=headers)
    assert ov.status_code == 200
    assert ov.json()["incidents"]["escalating"] == 1
    assert ov.json()["affected_areas"][0]["affected_area"] == "Lower River Basin"

    deleted = client.delete(f"/api/monitoring/incidents/{inc_id}", headers=headers)
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True
