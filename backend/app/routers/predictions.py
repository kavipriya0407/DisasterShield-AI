import json
import sqlite3
from typing import Any, Optional
from fastapi import APIRouter, Depends, Query, status

from app.database import get_connection, utc_now_iso
from app.routers.services import delete_row_by_id
from app.schemas import RiskPredictionRunRequest
from app.security import get_current_user
from app.services.risk_ml import (
    HAZARD_TYPES,
    get_trained_models,
    run_multi_hazard_inference,
)

router = APIRouter(
    prefix="/api/predictions",
    tags=["AI Risk Prediction"],
    dependencies=[Depends(get_current_user)],
)


def _gather_sqlite_signals(conn: sqlite3.Connection, region: str) -> dict[str, float]:
    flood_alerts = conn.execute(
        """
        SELECT COUNT(*) FROM disaster_alerts
        WHERE LOWER(region) = LOWER(?) AND LOWER(status) != 'resolved'
          AND LOWER(title) LIKE '%flood%'
        """,
        (region,),
    ).fetchone()[0]

    wildfire_alerts = conn.execute(
        """
        SELECT COUNT(*) FROM disaster_alerts
        WHERE LOWER(region) = LOWER(?) AND LOWER(status) != 'resolved'
          AND (LOWER(title) LIKE '%fire%' OR LOWER(title) LIKE '%smoke%')
        """,
        (region,),
    ).fetchone()[0]

    total_alerts = conn.execute(
        """
        SELECT COUNT(*) FROM disaster_alerts
        WHERE LOWER(region) = LOWER(?) AND LOWER(status) != 'resolved'
        """,
        (region,),
    ).fetchone()[0]

    mon_flood = conn.execute(
        """
        SELECT COUNT(*) FROM monitoring_incidents
        WHERE LOWER(disaster_status) != 'resolved'
          AND LOWER(disaster_type) = 'flood'
          AND (LOWER(region) = LOWER(?) OR LOWER(region) = 'global feed')
        """,
        (region,),
    ).fetchone()[0]

    mon_fire = conn.execute(
        """
        SELECT COUNT(*) FROM monitoring_incidents
        WHERE LOWER(disaster_status) != 'resolved'
          AND LOWER(disaster_type) = 'wildfire'
          AND (LOWER(region) = LOWER(?) OR LOWER(region) = 'global feed')
        """,
        (region,),
    ).fetchone()[0]

    usgs_quakes = conn.execute(
        """
        SELECT COUNT(*) FROM monitoring_incidents
        WHERE LOWER(disaster_status) != 'resolved'
          AND LOWER(disaster_type) = 'earthquake'
        """
    ).fetchone()[0]

    landslide_alerts = conn.execute(
        """
        SELECT COUNT(*) FROM disaster_alerts
        WHERE LOWER(region) = LOWER(?) AND LOWER(status) != 'resolved'
          AND (LOWER(title) LIKE '%slope%' OR LOWER(title) LIKE '%landslide%')
        """,
        (region,),
    ).fetchone()[0]

    # Normalize live seismic & slope signals onto a bounded 0-8 scale for the ML model
    seismic_index = min(8.0, round(0.4 * float(usgs_quakes > 0) + min(4.0, usgs_quakes * 0.15) + landslide_alerts * 1.4, 2))

    return {
        "flood_signals": float(flood_alerts + min(2, mon_flood)),
        "wildfire_signals": float(wildfire_alerts + min(2, mon_fire)),
        "total_signals": float(total_alerts),
        "usgs_active_earthquakes": float(usgs_quakes),
        "seismic_index": seismic_index,
    }


def _serialize_prediction_row(row: sqlite3.Row) -> dict[str, Any]:
    item = dict(row)
    item["input_features"] = json.loads(item.pop("input_features_json", "{}"))
    item["drivers"] = json.loads(item.pop("drivers_json", "[]"))
    item["trajectory"] = json.loads(item.pop("trajectory_json", "[]"))
    return item


def _persist_inference_results(
    conn: sqlite3.Connection,
    inference: dict[str, Any],
    created_by: str,
) -> list[dict[str, Any]]:
    now = utc_now_iso()
    saved: list[dict[str, Any]] = []
    for pred in inference["predictions"]:
        cursor = conn.execute(
            """
            INSERT INTO risk_predictions
            (region, hazard_type, timeframe, risk_score, risk_level, confidence, model_name, model_accuracy, data_source, input_features_json, drivers_json, trajectory_json, summary, created_by, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                pred["region"],
                pred["hazard_type"],
                pred["timeframe"],
                pred["risk_score"],
                pred["risk_level"],
                pred["confidence"],
                pred["model_name"],
                pred["model_accuracy"],
                pred["data_source"],
                json.dumps(pred["input_features"]),
                json.dumps(pred["drivers"]),
                json.dumps(pred["trajectory"]),
                pred["summary"],
                created_by,
                now,
            ),
        )
        row = conn.execute(
            "SELECT * FROM risk_predictions WHERE id = ?", (cursor.lastrowid,)
        ).fetchone()
        saved.append(_serialize_prediction_row(row))
    conn.commit()
    return saved


@router.get("/models")
def get_ml_models_metadata():
    models = get_trained_models()
    return {
        "engine": "NumPy + Pandas Supervised Logistic Regression",
        "models": [
            {
                "hazard_type": m.hazard,
                "model_name": m.model_name,
                "features": [m.feature_labels.get(f, f) for f in m.features],
                "validation_accuracy": m.validation_accuracy,
                "log_loss": m.log_loss,
                "training_samples": m.training_samples,
            }
            for m in models.values()
        ],
    }


@router.post("/run", status_code=status.HTTP_201_CREATED)
def run_prediction(
    payload: RiskPredictionRunRequest,
    current_user: dict = Depends(get_current_user),
):
    overrides = {
        "precipitation_mm": payload.precipitation_mm,
        "cum_24h_precip_mm": payload.cum_24h_precip_mm,
        "wind_speed_kmh": payload.wind_speed_kmh,
        "wind_gusts_kmh": payload.wind_gusts_kmh,
        "temperature_c": payload.temperature_c,
        "humidity_pct": payload.humidity_pct,
        "surface_pressure_hpa": payload.surface_pressure_hpa,
        "seismic_index": payload.seismic_index,
    }
    clean_overrides = {k: v for k, v in overrides.items() if v is not None}

    conn = get_connection()
    try:
        sqlite_signals = _gather_sqlite_signals(conn, payload.region)
        inference = run_multi_hazard_inference(
            region=payload.region,
            timeframe=payload.timeframe,
            sqlite_signals=sqlite_signals,
            overrides=clean_overrides or None,
        )
        saved = _persist_inference_results(
            conn, inference, created_by=current_user.get("email", "System")
        )
        return {
            "region": inference["region"],
            "timeframe": inference["timeframe"],
            "data_source": inference["data_source"],
            "input_snapshot": inference["input_snapshot"],
            "sqlite_signals": inference["sqlite_signals"],
            "predictions": saved,
        }
    finally:
        conn.close()


@router.get("/latest")
def get_latest_predictions(
    region: str = Query(default="Metro Basin"),
    timeframe: str = Query(default="24h"),
    current_user: dict = Depends(get_current_user),
):
    if timeframe not in {"24h", "72h", "7d"}:
        timeframe = "24h"

    conn = get_connection()
    try:
        latest_items: list[dict[str, Any]] = []
        for hazard in HAZARD_TYPES:
            row = conn.execute(
                """
                SELECT * FROM risk_predictions
                WHERE LOWER(region) = LOWER(?) AND hazard_type = ? AND timeframe = ?
                ORDER BY id DESC LIMIT 1
                """,
                (region, hazard, timeframe),
            ).fetchone()
            if row:
                latest_items.append(_serialize_prediction_row(row))

        if len(latest_items) < len(HAZARD_TYPES):
            sqlite_signals = _gather_sqlite_signals(conn, region)
            inference = run_multi_hazard_inference(
                region=region,
                timeframe=timeframe,
                sqlite_signals=sqlite_signals,
                overrides=None,
            )
            latest_items = _persist_inference_results(
                conn, inference, created_by=current_user.get("email", "System")
            )

        return {
            "region": region,
            "timeframe": timeframe,
            "predictions": latest_items,
        }
    finally:
        conn.close()


@router.get("/history")
def list_prediction_history(
    region: Optional[str] = Query(default=None),
    hazard_type: Optional[str] = Query(default=None),
    timeframe: Optional[str] = Query(default=None),
    limit: int = Query(default=30, ge=1, le=200),
):
    clauses: list[str] = []
    params: list[Any] = []
    if region and region.lower() != "all":
        clauses.append("LOWER(region) = LOWER(?)")
        params.append(region.strip())
    if hazard_type and hazard_type.lower() != "all":
        clauses.append("LOWER(hazard_type) = LOWER(?)")
        params.append(hazard_type.strip())
    if timeframe and timeframe.lower() != "all":
        clauses.append("timeframe = ?")
        params.append(timeframe.strip())

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    params.append(limit)

    conn = get_connection()
    try:
        rows = conn.execute(
            f"SELECT * FROM risk_predictions {where_sql} ORDER BY id DESC LIMIT ?",
            params,
        ).fetchall()
        return [_serialize_prediction_row(r) for r in rows]
    finally:
        conn.close()


@router.delete("/history/{prediction_id}")
def delete_prediction_record(prediction_id: int):
    return delete_row_by_id(
        "risk_predictions", prediction_id, "Risk prediction record"
    )
