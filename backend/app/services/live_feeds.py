import json
import urllib.error
import urllib.request
from datetime import datetime, timezone
from typing import Any

USGS_FEED_URL = (
    "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson"
)
NASA_EONET_URL = "https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=15"

MONITORED_SECTORS = [
    {
        "region": "Metro Basin",
        "label": "Metro Basin Gauge",
        "latitude": 13.0827,
        "longitude": 80.2707,
    },
    {
        "region": "Coastal Zone",
        "label": "Coastal Zone Station",
        "latitude": 12.9141,
        "longitude": 80.2270,
    },
    {
        "region": "Highland Sector",
        "label": "Highland Ridge Sensor",
        "latitude": 11.4102,
        "longitude": 76.6950,
    },
]

EONET_CATEGORY_MAP = {
    "wildfires": "Wildfire",
    "severeStorms": "Cyclone",
    "floods": "Flood",
    "volcanoes": "Volcano",
    "landslides": "Landslide",
    "earthquakes": "Earthquake",
    "drought": "Drought",
    "seaLakeIce": "Ice Hazard",
    "tempExtremes": "Heatwave",
}


def _http_get_json(url: str, timeout: int = 8) -> Any:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "DisasterShield-AI/1.0 (+https://localhost)"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _ms_to_utc_iso(ms: Any) -> str:
    try:
        dt = datetime.fromtimestamp(float(ms) / 1000.0, tz=timezone.utc)
        return dt.strftime("%Y-%m-%d %H:%M:%S UTC")
    except Exception:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")


def _iso_to_utc_str(raw_iso: str) -> str:
    try:
        cleaned = raw_iso.replace("Z", "+00:00")
        dt = datetime.fromisoformat(cleaned).astimezone(timezone.utc)
        return dt.strftime("%Y-%m-%d %H:%M:%S UTC")
    except Exception:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")


def _usgs_alert_level(mag: float, pager_alert: str | None, tsunami: int) -> str:
    alert = (pager_alert or "").lower()
    if alert == "red" or mag >= 6.0 or (tsunami == 1 and mag >= 5.5):
        return "Critical"
    if alert == "orange" or mag >= 5.0 or tsunami == 1:
        return "High"
    if alert == "yellow" or mag >= 3.5:
        return "Moderate"
    return "Low"


def _eonet_alert_level(category_id: str, mag_val: Any) -> str:
    if category_id in ("severeStorms", "volcanoes"):
        return "High"
    if category_id == "wildfires":
        try:
            if mag_val is not None and float(mag_val) >= 5000:
                return "Critical"
            if mag_val is not None and float(mag_val) >= 500:
                return "High"
        except Exception:
            pass
        return "Moderate"
    if category_id in ("floods", "landslides", "earthquakes"):
        return "High"
    return "Moderate"


def fetch_usgs_incidents(limit: int = 15, timeout: int = 8) -> dict[str, Any]:
    try:
        data = _http_get_json(USGS_FEED_URL, timeout=timeout)
        features = data.get("features") or []
        incidents: list[dict[str, Any]] = []
        for feat in features[:limit]:
            props = feat.get("properties") or {}
            geom = feat.get("geometry") or {}
            coords = geom.get("coordinates") or [None, None, None]
            lon = coords[0] if len(coords) > 0 else None
            lat = coords[1] if len(coords) > 1 else None
            depth = coords[2] if len(coords) > 2 else None

            mag = float(props.get("mag") or 0.0)
            tsunami = int(props.get("tsunami") or 0)
            place = str(props.get("place") or "Global Seismic Zone").strip()
            alert_level = _usgs_alert_level(mag, props.get("alert"), tsunami)
            disaster_status = "Escalating" if tsunami == 1 or mag >= 5.5 else "Active"

            metric_parts = [f"M {mag:.1f}"]
            if depth is not None:
                metric_parts.append(f"Depth {float(depth):.1f} km")
            if tsunami == 1:
                metric_parts.append("Tsunami Watch")

            incidents.append(
                {
                    "external_id": f"usgs:{feat.get('id')}",
                    "source": "USGS",
                    "title": str(props.get("title") or f"M {mag:.1f} Earthquake - {place}"),
                    "disaster_type": "Earthquake",
                    "disaster_status": disaster_status,
                    "alert_level": alert_level,
                    "affected_area": place,
                    "region": "Global Feed",
                    "latitude": lat,
                    "longitude": lon,
                    "magnitude_or_metric": " • ".join(metric_parts),
                    "summary": f"USGS real-time seismic feed: {place} ({' • '.join(metric_parts)}).",
                    "source_url": str(props.get("url") or ""),
                    "occurred_at": _ms_to_utc_iso(props.get("time")),
                }
            )
        return {
            "source": "USGS",
            "status": "ok",
            "incidents": incidents,
            "message": f"Synced {len(incidents)} live earthquake event(s) from USGS.",
        }
    except Exception as exc:
        return {
            "source": "USGS",
            "status": "error",
            "incidents": [],
            "message": f"USGS feed unavailable: {exc}",
        }


def fetch_nasa_eonet_incidents(limit: int = 15, timeout: int = 8) -> dict[str, Any]:
    try:
        url = f"https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit={limit}"
        data = _http_get_json(url, timeout=timeout)
        events = data.get("events") or []
        incidents: list[dict[str, Any]] = []
        for ev in events:
            ev_id = ev.get("id")
            if not ev_id:
                continue
            categories = ev.get("categories") or []
            cat_id = categories[0].get("id", "") if categories else ""
            cat_title = categories[0].get("title", "Natural Event") if categories else "Natural Event"
            disaster_type = EONET_CATEGORY_MAP.get(cat_id, cat_title)

            geoms = ev.get("geometry") or []
            latest_geom = geoms[-1] if geoms else {}
            coords = latest_geom.get("coordinates") or []
            lon = coords[0] if isinstance(coords, list) and len(coords) >= 2 and isinstance(coords[0], (int, float)) else None
            lat = coords[1] if isinstance(coords, list) and len(coords) >= 2 and isinstance(coords[1], (int, float)) else None

            mag_val = latest_geom.get("magnitudeValue")
            mag_unit = latest_geom.get("magnitudeUnit") or ""
            metric = f"{mag_val} {mag_unit}".strip() if mag_val is not None else cat_title

            sources = ev.get("sources") or []
            source_url = sources[0].get("url", "") if sources else ""

            title = str(ev.get("title") or "NASA EONET Active Event")
            affected_area = title.split(" - ")[-1].strip() if " - " in title else title

            incidents.append(
                {
                    "external_id": f"eonet:{ev_id}",
                    "source": "NASA_EONET",
                    "title": title,
                    "disaster_type": disaster_type,
                    "disaster_status": "Active",
                    "alert_level": _eonet_alert_level(cat_id, mag_val),
                    "affected_area": affected_area,
                    "region": "Global Feed",
                    "latitude": lat,
                    "longitude": lon,
                    "magnitude_or_metric": metric,
                    "summary": f"NASA EONET live natural event ({cat_title}).",
                    "source_url": source_url,
                    "occurred_at": _iso_to_utc_str(str(latest_geom.get("date") or "")),
                }
            )
        return {
            "source": "NASA_EONET",
            "status": "ok",
            "incidents": incidents,
            "message": f"Synced {len(incidents)} open natural event(s) from NASA EONET.",
        }
    except Exception as exc:
        return {
            "source": "NASA_EONET",
            "status": "error",
            "incidents": [],
            "message": f"NASA EONET feed unavailable: {exc}",
        }


def _derive_weather_alert_level(
    wind_gusts: float, precipitation: float, temperature_c: float, humidity_pct: float
) -> str:
    if wind_gusts >= 75 or precipitation >= 20 or temperature_c >= 42:
        return "Critical"
    if wind_gusts >= 50 or precipitation >= 8 or temperature_c >= 38 or (humidity_pct <= 22 and temperature_c >= 33):
        return "High"
    if wind_gusts >= 30 or precipitation >= 2:
        return "Moderate"
    return "Low"


def _weather_code_label(code: Any) -> str:
    try:
        c = int(code)
    except Exception:
        return "Observed Conditions"
    if c == 0:
        return "Clear Sky"
    if c in (1, 2, 3):
        return "Partly Cloudy"
    if c in (45, 48):
        return "Fog / Low Visibility"
    if c in (51, 53, 55, 61, 63, 65, 80, 81, 82):
        return "Rain Showers"
    if c in (95, 96, 99):
        return "Thunderstorm Activity"
    return "Variable Weather"


def _derive_weather_warnings(
    region: str,
    wind_gusts: float,
    precip: float,
    temp_c: float,
    humidity_pct: float,
    weather_code: Any,
) -> list[dict[str, str]]:
    warnings: list[dict[str, str]] = []
    if wind_gusts >= 50:
        warnings.append(
            {
                "region": region,
                "type": "Wind / Cyclone Gust Warning",
                "level": "Critical" if wind_gusts >= 75 else "High",
                "detail": f"Wind gusts measured at {wind_gusts:.1f} km/h.",
            }
        )
    if precip >= 8:
        warnings.append(
            {
                "region": region,
                "type": "Heavy Rainfall / Flood Watch",
                "level": "Critical" if precip >= 20 else "High",
                "detail": f"Live precipitation at {precip:.1f} mm/h.",
            }
        )
    if temp_c >= 38:
        warnings.append(
            {
                "region": region,
                "type": "Heatwave Advisory",
                "level": "Critical" if temp_c >= 42 else "High",
                "detail": f"Ambient temperature reached {temp_c:.1f}°C.",
            }
        )
    if humidity_pct <= 22 and temp_c >= 33:
        warnings.append(
            {
                "region": region,
                "type": "Wildfire Dryness Warning",
                "level": "High",
                "detail": f"Low humidity ({humidity_pct:.0f}%) with {temp_c:.1f}°C heat.",
            }
        )
    try:
        if int(weather_code) in (95, 96, 99):
            warnings.append(
                {
                    "region": region,
                    "type": "Severe Thunderstorm Warning",
                    "level": "High",
                    "detail": "Convective thunderstorm activity detected by Open-Meteo.",
                }
            )
    except Exception:
        pass
    return warnings


def fetch_open_meteo_telemetry(timeout: int = 8) -> dict[str, Any]:
    results: list[dict[str, Any]] = []
    warnings: list[dict[str, str]] = []
    errors: list[str] = []
    for sector in MONITORED_SECTORS:
        url = (
            "https://api.open-meteo.com/v1/forecast"
            f"?latitude={sector['latitude']}&longitude={sector['longitude']}"
            "&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_gusts_10m,surface_pressure,weather_code"
        )
        try:
            payload = _http_get_json(url, timeout=timeout)
            cur = payload.get("current") or {}
            wind_gusts = float(cur.get("wind_gusts_10m") or 0.0)
            precip = float(cur.get("precipitation") or 0.0)
            temp_c = float(cur.get("temperature_2m") or 0.0)
            humidity_pct = float(cur.get("relative_humidity_2m") or 0.0)
            w_code = cur.get("weather_code")
            sector_warnings = _derive_weather_warnings(
                sector["region"], wind_gusts, precip, temp_c, humidity_pct, w_code
            )
            warnings.extend(sector_warnings)
            results.append(
                {
                    "region": sector["region"],
                    "station": sector["label"],
                    "latitude": sector["latitude"],
                    "longitude": sector["longitude"],
                    "temperature_c": cur.get("temperature_2m"),
                    "humidity_pct": cur.get("relative_humidity_2m"),
                    "precipitation_mm": precip,
                    "wind_speed_kmh": cur.get("wind_speed_10m"),
                    "wind_gusts_kmh": wind_gusts,
                    "surface_pressure_hpa": cur.get("surface_pressure"),
                    "weather_code": w_code,
                    "condition": _weather_code_label(w_code),
                    "alert_level": _derive_weather_alert_level(
                        wind_gusts, precip, temp_c, humidity_pct
                    ),
                    "warnings": sector_warnings,
                    "observed_at": cur.get("time") or "",
                    "source": "Open-Meteo",
                }
            )
        except Exception as exc:
            errors.append(f"{sector['region']}: {exc}")

    return {
        "source": "Open-Meteo",
        "status": "ok" if results and not errors else ("partial" if results else "error"),
        "sectors": results,
        "warnings": warnings,
        "message": (
            f"Fetched live weather telemetry for {len(results)} region(s)."
            if not errors
            else f"Open-Meteo partial/error: {'; '.join(errors)}"
        ),
    }
