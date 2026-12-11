import sys
from pathlib import Path
import pandas as pd
import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import init_db
from app.main import app


@pytest.fixture()
def client(tmp_path, monkeypatch):
    db_file = tmp_path / "test_predictions.db"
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
            "name": "ML Analyst",
            "email": "mlanalyst@example.com",
            "password": "AnalystPass123!",
            "confirm_password": "AnalystPass123!",
        },
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_predictions_require_auth(client):
    assert client.get("/api/predictions/models").status_code == 401
    assert client.get("/api/predictions/latest").status_code == 401
    assert client.post("/api/predictions/run", json={"region": "Metro Basin", "timeframe": "24h"}).status_code == 401
    assert client.get("/api/predictions/history").status_code == 401


def test_ml_models_metadata_and_validation_accuracy(client):
    headers = register_and_get_headers(client)
    res = client.get("/api/predictions/models", headers=headers)
    assert res.status_code == 200
    body = res.json()
    assert len(body["models"]) == 4
    for m in body["models"]:
        assert m["validation_accuracy"] >= 80.0
        assert m["training_samples"] == 1200
        assert len(m["features"]) >= 4


def test_run_prediction_persists_to_sqlite_and_responds_to_hazards(client, monkeypatch):
    import app.services.risk_ml as risk_ml

    # Provide a deterministic hourly DataFrame (no network dependency in pytest)
    times = pd.date_range("2026-12-11 00:00:00", periods=72, freq="h")
    sample_df = pd.DataFrame(
        {
            "time": times,
            "temperature_c": [28.0] * 72,
            "humidity_pct": [78.0] * 72,
            "precipitation_mm": [2.0] * 72,
            "cum_24h_precip_mm": [48.0] * 72,
            "wind_speed_kmh": [22.0] * 72,
            "wind_gusts_kmh": [35.0] * 72,
            "surface_pressure_hpa": [1006.0] * 72,
        }
    )
    monkeypatch.setattr(
        risk_ml,
        "fetch_hourly_open_meteo_df",
        lambda region, timeout=8: (sample_df, "Test Hourly Forecast + SQLite Signals"),
    )

    headers = register_and_get_headers(client)

    # Severe storm / flood scenario
    storm_res = client.post(
        "/api/predictions/run",
        headers=headers,
        json={
            "region": "Coastal Zone",
            "timeframe": "24h",
            "precipitation_mm": 38.0,
            "cum_24h_precip_mm": 185.0,
            "wind_speed_kmh": 95.0,
            "wind_gusts_kmh": 135.0,
            "temperature_c": 27.0,
            "humidity_pct": 94.0,
            "surface_pressure_hpa": 968.0,
            "seismic_index": 1.0,
        },
    )
    assert storm_res.status_code == 201
    storm_preds = {p["hazard_type"]: p for p in storm_res.json()["predictions"]}
    assert storm_preds["Flood"]["risk_score"] >= 75.0
    assert storm_preds["Cyclone"]["risk_score"] >= 75.0
    assert storm_preds["Flood"]["risk_level"] == "Critical"
    assert len(storm_preds["Flood"]["trajectory"]) == 8
    assert len(storm_preds["Flood"]["drivers"]) == 5

    # Severe wildfire heatwave scenario
    fire_res = client.post(
        "/api/predictions/run",
        headers=headers,
        json={
            "region": "Highland Sector",
            "timeframe": "7d",
            "precipitation_mm": 0.0,
            "cum_24h_precip_mm": 0.0,
            "wind_speed_kmh": 58.0,
            "wind_gusts_kmh": 74.0,
            "temperature_c": 43.0,
            "humidity_pct": 14.0,
            "surface_pressure_hpa": 1012.0,
            "seismic_index": 0.5,
        },
    )
    assert fire_res.status_code == 201
    fire_preds = {p["hazard_type"]: p for p in fire_res.json()["predictions"]}
    assert fire_preds["Wildfire"]["risk_score"] >= 75.0
    assert len(fire_preds["Wildfire"]["trajectory"]) == 3

    # Latest + History + Delete
    latest = client.get(
        "/api/predictions/latest",
        headers=headers,
        params={"region": "Coastal Zone", "timeframe": "24h"},
    )
    assert latest.status_code == 200
    assert len(latest.json()["predictions"]) == 4

    hist = client.get(
        "/api/predictions/history",
        headers=headers,
        params={"region": "Coastal Zone", "hazard_type": "Cyclone"},
    )
    assert hist.status_code == 200
    assert len(hist.json()) >= 1
    pid = hist.json()[0]["id"]

    del_res = client.delete(f"/api/predictions/history/{pid}", headers=headers)
    assert del_res.status_code == 200
    assert del_res.json()["deleted"] is True
