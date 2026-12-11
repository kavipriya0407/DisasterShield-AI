from dataclasses import dataclass
from functools import lru_cache
from typing import Any, Optional
import numpy as np
import pandas as pd

from app.services.live_feeds import MONITORED_SECTORS, _http_get_json

HAZARD_TYPES = ["Flood", "Cyclone", "Wildfire", "Seismic & Landslide"]
TIMEFRAMES = ["24h", "72h", "7d"]

SECTOR_COORDS = {
    s["region"]: (s["latitude"], s["longitude"]) for s in MONITORED_SECTORS
}


@dataclass
class HazardMLModel:
    hazard: str
    model_name: str
    features: list[str]
    feature_labels: dict[str, str]
    mean: np.ndarray
    scale: np.ndarray
    weights: np.ndarray
    bias: float
    validation_accuracy: float
    log_loss: float
    training_samples: int

    def predict_proba(self, feature_dict: dict[str, float]) -> float:
        x = np.array([float(feature_dict[f]) for f in self.features], dtype=np.float64)
        x_std = (x - self.mean) / self.scale
        logit = float(np.dot(x_std, self.weights) + self.bias)
        logit = max(-20.0, min(20.0, logit))
        return float(1.0 / (1.0 + np.exp(-logit)))

    def explain_drivers(self, feature_dict: dict[str, float]) -> list[dict[str, Any]]:
        x = np.array([float(feature_dict[f]) for f in self.features], dtype=np.float64)
        x_std = (x - self.mean) / self.scale
        # Positive risk contribution per feature based on learned weight * standardized value
        raw_contribs = np.maximum(0.0, self.weights * x_std)
        if float(np.sum(raw_contribs)) <= 1e-9:
            raw_contribs = np.abs(self.weights)
        total = float(np.sum(raw_contribs)) or 1.0
        drivers = []
        for idx, feat in enumerate(self.features):
            share_pct = round((float(raw_contribs[idx]) / total) * 100.0, 1)
            drivers.append(
                {
                    "feature": feat,
                    "name": self.feature_labels.get(feat, feat),
                    "value": round(float(feature_dict[feat]), 2),
                    "contribution_pct": share_pct,
                }
            )
        drivers.sort(key=lambda d: d["contribution_pct"], reverse=True)
        return drivers


def _sigmoid(z: np.ndarray) -> np.ndarray:
    z_clipped = np.clip(z, -25.0, 25.0)
    return 1.0 / (1.0 + np.exp(-z_clipped))


def _train_logistic_model(
    hazard: str,
    model_name: str,
    features: list[str],
    feature_labels: dict[str, str],
    X: np.ndarray,
    y: np.ndarray,
    epochs: int = 900,
    lr: float = 0.15,
    l2: float = 0.01,
) -> HazardMLModel:
    # Deterministic 80/20 train-validation split
    rng = np.random.default_rng(42)
    indices = rng.permutation(len(X))
    split = int(len(X) * 0.8)
    train_idx, val_idx = indices[:split], indices[split:]

    X_train, y_train = X[train_idx], y[train_idx]
    X_val, y_val = X[val_idx], y[val_idx]

    mean = X_train.mean(axis=0)
    scale = np.where(X_train.std(axis=0) > 1e-6, X_train.std(axis=0), 1.0)

    X_tr_s = (X_train - mean) / scale
    X_val_s = (X_val - mean) / scale

    w = np.zeros(X.shape[1], dtype=np.float64)
    b = 0.0
    n = float(len(X_tr_s))

    for _ in range(epochs):
        preds = _sigmoid(X_tr_s @ w + b)
        err = preds - y_train
        grad_w = (X_tr_s.T @ err) / n + l2 * w
        grad_b = float(np.mean(err))
        w -= lr * grad_w
        b -= lr * grad_b

    val_probs = _sigmoid(X_val_s @ w + b)
    val_preds = (val_probs >= 0.5).astype(np.float64)
    val_acc = float(np.mean(val_preds == y_val))
    eps = 1e-7
    val_loss = float(
        -np.mean(
            y_val * np.log(np.clip(val_probs, eps, 1.0 - eps))
            + (1.0 - y_val) * np.log(np.clip(1.0 - val_probs, eps, 1.0 - eps))
        )
    )

    return HazardMLModel(
        hazard=hazard,
        model_name=model_name,
        features=features,
        feature_labels=feature_labels,
        mean=mean,
        scale=scale,
        weights=w,
        bias=b,
        validation_accuracy=round(val_acc * 100.0, 2),
        log_loss=round(val_loss, 4),
        training_samples=int(len(X)),
    )


def _generate_training_corpus() -> dict[str, tuple[np.ndarray, np.ndarray]]:
    """
    Generate structured physical-hazard training matrices from domain threshold
    distributions (with realistic sensor variance) to train each NumPy Logistic
    Regression classifier.
    """
    rng = np.random.default_rng(2026)
    n = 1200

    # 1. Flood: precip_mm, cum_24h_precip_mm, humidity_pct, pressure_hpa, active_flood_signals
    precip = rng.uniform(0.0, 45.0, n)
    cum24 = np.clip(precip * rng.uniform(2.0, 7.5, n) + rng.normal(5.0, 8.0, n), 0.0, 260.0)
    hum = rng.uniform(35.0, 100.0, n)
    press = rng.uniform(978.0, 1025.0, n)
    flood_sig = rng.integers(0, 4, n).astype(np.float64)
    flood_score_latent = (
        0.09 * precip
        + 0.045 * cum24
        + 0.04 * (hum - 60.0)
        - 0.08 * (press - 1008.0)
        + 0.9 * flood_sig
        + rng.normal(0.0, 0.7, n)
        - 5.2
    )
    y_flood = (flood_score_latent > 0.0).astype(np.float64)
    X_flood = np.column_stack([precip, cum24, hum, press, flood_sig])

    # 2. Cyclone: wind_speed_kmh, wind_gusts_kmh, pressure_hpa, precip_mm, humidity_pct
    wind = rng.uniform(5.0, 130.0, n)
    gusts = np.clip(wind * rng.uniform(1.15, 1.6, n), 8.0, 190.0)
    c_press = rng.uniform(950.0, 1024.0, n)
    c_precip = rng.uniform(0.0, 50.0, n)
    c_hum = rng.uniform(45.0, 100.0, n)
    cyclone_latent = (
        0.065 * wind
        + 0.045 * gusts
        - 0.14 * (c_press - 1004.0)
        + 0.04 * c_precip
        + 0.02 * (c_hum - 70.0)
        + rng.normal(0.0, 0.7, n)
        - 6.0
    )
    y_cyclone = (cyclone_latent > 0.0).astype(np.float64)
    X_cyclone = np.column_stack([wind, gusts, c_press, c_precip, c_hum])

    # 3. Wildfire: temp_c, humidity_pct, wind_speed_kmh, precip_mm, active_fire_signals
    temp = rng.uniform(10.0, 47.0, n)
    w_hum = rng.uniform(10.0, 95.0, n)
    w_wind = rng.uniform(2.0, 80.0, n)
    w_precip = rng.exponential(3.5, n)
    fire_sig = rng.integers(0, 4, n).astype(np.float64)
    wildfire_latent = (
        0.16 * (temp - 24.0)
        - 0.085 * (w_hum - 45.0)
        + 0.045 * w_wind
        - 0.45 * w_precip
        + 0.85 * fire_sig
        + rng.normal(0.0, 0.7, n)
        - 0.5
    )
    y_wildfire = (wildfire_latent > 0.0).astype(np.float64)
    X_wildfire = np.column_stack([temp, w_hum, w_wind, w_precip, fire_sig])

    # 4. Seismic & Landslide: cum_24h_precip_mm, precip_mm, seismic_index, wind_gusts_kmh
    s_cum24 = rng.uniform(0.0, 220.0, n)
    s_precip = rng.uniform(0.0, 40.0, n)
    seismic_idx = rng.uniform(0.0, 8.0, n)
    s_gusts = rng.uniform(5.0, 120.0, n)
    seismic_latent = (
        0.028 * s_cum24
        + 0.05 * s_precip
        + 0.95 * seismic_idx
        + 0.015 * s_gusts
        + rng.normal(0.0, 0.65, n)
        - 4.6
    )
    y_seismic = (seismic_latent > 0.0).astype(np.float64)
    X_seismic = np.column_stack([s_cum24, s_precip, seismic_idx, s_gusts])

    return {
        "Flood": (X_flood, y_flood),
        "Cyclone": (X_cyclone, y_cyclone),
        "Wildfire": (X_wildfire, y_wildfire),
        "Seismic & Landslide": (X_seismic, y_seismic),
    }


@lru_cache(maxsize=1)
def get_trained_models() -> dict[str, HazardMLModel]:
    corpus = _generate_training_corpus()
    specs = {
        "Flood": (
            "NumPy Logistic Regression (Flood v1)",
            ["precipitation_mm", "cum_24h_precip_mm", "humidity_pct", "surface_pressure_hpa", "active_hazard_signals"],
            {
                "precipitation_mm": "Hourly Precipitation (mm)",
                "cum_24h_precip_mm": "24h Cumulative Rain (mm)",
                "humidity_pct": "Relative Humidity (%)",
                "surface_pressure_hpa": "Surface Pressure (hPa)",
                "active_hazard_signals": "Active Flood Signals (SQLite)",
            },
        ),
        "Cyclone": (
            "NumPy Logistic Regression (Cyclone v1)",
            ["wind_speed_kmh", "wind_gusts_kmh", "surface_pressure_hpa", "precipitation_mm", "humidity_pct"],
            {
                "wind_speed_kmh": "Sustained Wind (km/h)",
                "wind_gusts_kmh": "Wind Gusts (km/h)",
                "surface_pressure_hpa": "Barometric Pressure (hPa)",
                "precipitation_mm": "Hourly Rainfall (mm)",
                "humidity_pct": "Relative Humidity (%)",
            },
        ),
        "Wildfire": (
            "NumPy Logistic Regression (Wildfire v1)",
            ["temperature_c", "humidity_pct", "wind_speed_kmh", "precipitation_mm", "active_hazard_signals"],
            {
                "temperature_c": "Ambient Temperature (°C)",
                "humidity_pct": "Low Humidity Driver (%)",
                "wind_speed_kmh": "Wind Spread Factor (km/h)",
                "precipitation_mm": "Moisture / Rain Suppression (mm)",
                "active_hazard_signals": "Active Fire Signals (SQLite)",
            },
        ),
        "Seismic & Landslide": (
            "NumPy Logistic Regression (Seismic/Slope v1)",
            ["cum_24h_precip_mm", "precipitation_mm", "seismic_index", "wind_gusts_kmh"],
            {
                "cum_24h_precip_mm": "24h Slope Saturation (mm)",
                "precipitation_mm": "Hourly Rainfall (mm)",
                "seismic_index": "Live Seismic Index (USGS/SQLite)",
                "wind_gusts_kmh": "Surface Wind Gusts (km/h)",
            },
        ),
    }

    trained: dict[str, HazardMLModel] = {}
    for hazard, (model_name, feat_list, labels) in specs.items():
        X, y = corpus[hazard]
        trained[hazard] = _train_logistic_model(
            hazard, model_name, feat_list, labels, X, y
        )
    return trained


def risk_level_from_score(score: float) -> str:
    if score >= 75.0:
        return "Critical"
    if score >= 55.0:
        return "High"
    if score >= 30.0:
        return "Moderate"
    return "Low"


def fetch_hourly_open_meteo_df(region: str, timeout: int = 8) -> tuple[Optional[pd.DataFrame], str]:
    lat, lon = SECTOR_COORDS.get(region, SECTOR_COORDS["Metro Basin"])
    url = (
        "https://api.open-meteo.com/v1/forecast"
        f"?latitude={lat}&longitude={lon}"
        "&hourly=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_gusts_10m,surface_pressure"
        "&forecast_days=7&timezone=UTC"
    )
    try:
        payload = _http_get_json(url, timeout=timeout)
        hourly = payload.get("hourly") or {}
        times = hourly.get("time") or []
        if not times:
            return None, "Open-Meteo returned empty hourly series"
        df = pd.DataFrame(
            {
                "time": pd.to_datetime(times),
                "temperature_c": pd.to_numeric(pd.Series(hourly.get("temperature_2m")), errors="coerce"),
                "humidity_pct": pd.to_numeric(pd.Series(hourly.get("relative_humidity_2m")), errors="coerce"),
                "precipitation_mm": pd.to_numeric(pd.Series(hourly.get("precipitation")), errors="coerce").fillna(0.0),
                "wind_speed_kmh": pd.to_numeric(pd.Series(hourly.get("wind_speed_10m")), errors="coerce"),
                "wind_gusts_kmh": pd.to_numeric(pd.Series(hourly.get("wind_gusts_10m")), errors="coerce"),
                "surface_pressure_hpa": pd.to_numeric(pd.Series(hourly.get("surface_pressure")), errors="coerce"),
            }
        ).ffill().bfill()
        df["cum_24h_precip_mm"] = (
            df["precipitation_mm"].rolling(window=24, min_periods=1).sum()
        )
        return df, "Open-Meteo Hourly Forecast + SQLite Signals"
    except Exception as exc:
        return None, f"SQLite + Operator Baseline (Open-Meteo unavailable: {exc})"


def _build_trajectory(
    model: HazardMLModel,
    df: Optional[pd.DataFrame],
    timeframe: str,
    base_features: dict[str, float],
    overrides: Optional[dict[str, float]],
) -> list[dict[str, Any]]:
    if df is None or df.empty:
        # Single baseline inference point when no hourly series is available
        score = round(model.predict_proba(base_features) * 100.0, 1)
        return [{"label": "Now", "value": score}]

    if timeframe == "24h":
        sub = df.iloc[:24:3].copy()
        labels = [f"+{(i + 1) * 3}h" for i in range(len(sub))]
    elif timeframe == "72h":
        sub = df.iloc[:72:8].copy()
        labels = [f"+{(i + 1) * 8}h" for i in range(len(sub))]
    else:
        df_copy = df.copy()
        df_copy["day"] = df_copy["time"].dt.strftime("%b %d")
        sub = (
            df_copy.groupby("day", sort=False)
            .agg(
                {
                    "temperature_c": "max",
                    "humidity_pct": "mean",
                    "precipitation_mm": "max",
                    "cum_24h_precip_mm": "max",
                    "wind_speed_kmh": "max",
                    "wind_gusts_kmh": "max",
                    "surface_pressure_hpa": "min",
                }
            )
            .reset_index()
        )
        labels = sub["day"].tolist()

    points = []
    for idx, (_, row) in enumerate(sub.iterrows()):
        step_feats = dict(base_features)
        for col in [
            "temperature_c",
            "humidity_pct",
            "precipitation_mm",
            "cum_24h_precip_mm",
            "wind_speed_kmh",
            "wind_gusts_kmh",
            "surface_pressure_hpa",
        ]:
            if col in row and not pd.isna(row[col]):
                step_feats[col] = float(row[col])
        if overrides:
            for k, v in overrides.items():
                if v is not None and k in step_feats:
                    step_feats[k] = float(v)
        prob = model.predict_proba(step_feats)
        points.append({"label": labels[idx], "value": round(prob * 100.0, 1)})
    return points


def run_multi_hazard_inference(
    region: str,
    timeframe: str,
    sqlite_signals: dict[str, float],
    overrides: Optional[dict[str, float]] = None,
) -> dict[str, Any]:
    models = get_trained_models()
    df, data_source = fetch_hourly_open_meteo_df(region)

    if overrides and any(v is not None for v in overrides.values()):
        data_source = f"Custom Scenario + {data_source}"

    # Extract current/headline atmospheric feature vector
    if df is not None and not df.empty:
        first = df.iloc[0]
        base_weather = {
            "temperature_c": float(first["temperature_c"]),
            "humidity_pct": float(first["humidity_pct"]),
            "precipitation_mm": float(first["precipitation_mm"]),
            "cum_24h_precip_mm": float(df["cum_24h_precip_mm"].iloc[:24].max()),
            "wind_speed_kmh": float(first["wind_speed_kmh"]),
            "wind_gusts_kmh": float(first["wind_gusts_kmh"]),
            "surface_pressure_hpa": float(first["surface_pressure_hpa"]),
        }
    else:
        base_weather = {
            "temperature_c": 26.0,
            "humidity_pct": 68.0,
            "precipitation_mm": 0.0,
            "cum_24h_precip_mm": 4.0,
            "wind_speed_kmh": 12.0,
            "wind_gusts_kmh": 20.0,
            "surface_pressure_hpa": 1012.0,
        }

    if overrides:
        for k, v in overrides.items():
            if v is not None:
                base_weather[k] = float(v)

    predictions: list[dict[str, Any]] = []
    for hazard in HAZARD_TYPES:
        model = models[hazard]
        if hazard == "Flood":
            active_sig = float(sqlite_signals.get("flood_signals", 0.0))
        elif hazard == "Wildfire":
            active_sig = float(sqlite_signals.get("wildfire_signals", 0.0))
        else:
            active_sig = float(sqlite_signals.get("total_signals", 0.0))

        feat_vec = {
            **base_weather,
            "active_hazard_signals": active_sig,
            "seismic_index": float(
                overrides.get("seismic_index")
                if overrides and overrides.get("seismic_index") is not None
                else sqlite_signals.get("seismic_index", 0.5)
            ),
        }

        trajectory = _build_trajectory(model, df, timeframe, feat_vec, overrides)
        peak_traj = max((p["value"] for p in trajectory), default=0.0)
        current_score = round(model.predict_proba(feat_vec) * 100.0, 1)
        # Composite risk reflects peak projected ML probability in the selected window
        composite_score = round(max(current_score, peak_traj), 1)
        risk_level = risk_level_from_score(composite_score)

        # Confidence combines model validation accuracy and live data coverage
        confidence = round(
            model.validation_accuracy * (0.98 if df is not None else 0.85), 1
        )
        drivers = model.explain_drivers(feat_vec)
        top_driver = drivers[0]["name"] if drivers else "Environmental telemetry"
        summary = (
            f"{model.model_name} predicts {risk_level} {hazard.lower()} risk "
            f"({composite_score}/100 over {timeframe}). Primary driver: {top_driver}."
        )

        predictions.append(
            {
                "region": region,
                "hazard_type": hazard,
                "timeframe": timeframe,
                "risk_score": composite_score,
                "risk_level": risk_level,
                "confidence": confidence,
                "model_name": model.model_name,
                "model_accuracy": model.validation_accuracy,
                "data_source": data_source,
                "input_features": {
                    k: round(float(feat_vec[k]), 2) for k in model.features
                },
                "drivers": drivers,
                "trajectory": trajectory,
                "summary": summary,
            }
        )

    return {
        "region": region,
        "timeframe": timeframe,
        "data_source": data_source,
        "input_snapshot": {k: round(v, 2) for k, v in base_weather.items()},
        "sqlite_signals": sqlite_signals,
        "predictions": predictions,
    }
