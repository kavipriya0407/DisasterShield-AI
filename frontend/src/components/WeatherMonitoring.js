"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CloudRainIcon,
  DropletsIcon,
  GaugeIcon,
  RefreshIcon,
  ShieldAlertIcon,
  ThermometerIcon,
  WindIcon,
} from "./Icons";
import { fetchLiveWeatherTelemetry } from "@/lib/monitoringApi";

const LEVEL_TONE = {
  Critical: "border-rose-500/40 bg-rose-500/20 text-rose-200",
  High: "border-amber-500/40 bg-amber-500/20 text-amber-200",
  Moderate: "border-cyan-500/35 bg-cyan-500/15 text-cyan-200",
  Low: "border-emerald-500/35 bg-emerald-500/15 text-emerald-200",
};

function formatTemp(tempC, useFahrenheit) {
  if (tempC === null || tempC === undefined) return "--";
  if (useFahrenheit) return `${Math.round((Number(tempC) * 9) / 5 + 32)}°F`;
  return `${Number(tempC).toFixed(1)}°C`;
}

export default function WeatherMonitoring() {
  const [useFahrenheit, setUseFahrenheit] = useState(false);
  const [weather, setWeather] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadWeather = useCallback(async () => {
    setError("");
    try {
      const data = await fetchLiveWeatherTelemetry();
      setWeather(data);
    } catch (err) {
      setError(err?.message || "Unable to fetch live Open-Meteo weather.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchLiveWeatherTelemetry()
      .then((data) => {
        if (!active) return;
        setWeather(data);
        setError("");
      })
      .catch((err) => {
        if (active) {
          setError(err?.message || "Unable to fetch live Open-Meteo weather.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const sectors = weather?.sectors || [];
  const warnings = weather?.warnings || [];

  return (
    <section
      id="weather"
      className="rounded-3xl border border-blue-500/20 bg-[#09142e]/90 p-5 shadow-xl shadow-black/25 sm:p-6"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-blue-500/15 pb-4 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <CloudRainIcon className="h-5 w-5 text-cyan-400" />
            <h2 className="text-xl font-bold text-white sm:text-2xl">
              Live Weather &amp; Disaster Warnings
            </h2>
            <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
              Open-Meteo Free Live API
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Real-time temperature, rainfall, relative humidity, wind gusts,
            pressure, and automated threshold disaster warnings across monitored
            sectors.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-blue-500/20 bg-[#071026] p-1">
            <button
              type="button"
              onClick={() => setUseFahrenheit(false)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                !useFahrenheit
                  ? "bg-blue-600 text-white"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              °C Metric
            </button>
            <button
              type="button"
              onClick={() => setUseFahrenheit(true)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                useFahrenheit
                  ? "bg-blue-600 text-white"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              °F Imperial
            </button>
          </div>

          <button
            type="button"
            onClick={loadWeather}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
          >
            <RefreshIcon className="h-3.5 w-3.5" />
            Refresh Weather
          </button>
        </div>
      </div>

      {/* Live Weather Warnings Banner */}
      {warnings.length > 0 ? (
        <div className="mt-4 space-y-2">
          {warnings.map((w, idx) => (
            <div
              key={`${w.region}-${w.type}-${idx}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs"
            >
              <div className="flex items-center gap-2">
                <ShieldAlertIcon className="h-4 w-4 text-amber-300" />
                <span className="font-bold text-white">
                  {w.region} — {w.type}
                </span>
                <span className="text-amber-100/90">{w.detail}</span>
              </div>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                  LEVEL_TONE[w.level] || LEVEL_TONE.High
                }`}
              >
                {w.level}
              </span>
            </div>
          ))}
        </div>
      ) : (
        weather?.status === "ok" && (
          <div className="mt-4 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-200">
            All monitored regions currently below severe weather warning
            thresholds ({weather.fetched_at}).
          </div>
        )
      )}

      {error && (
        <p className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </p>
      )}

      {loading && sectors.length === 0 ? (
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-2xl border border-blue-500/15 bg-[#0b1736]"
            />
          ))}
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          {sectors.map((sec) => (
            <article
              key={sec.region}
              className="rounded-2xl border border-blue-500/15 bg-[#0b1736] p-4 transition hover:border-cyan-400/35"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-white">{sec.region}</h3>
                  <p className="text-[11px] text-slate-400">
                    {sec.station} • {sec.condition || "Observed"}
                  </p>
                </div>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    LEVEL_TONE[sec.alert_level] || LEVEL_TONE.Low
                  }`}
                >
                  {sec.alert_level}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div className="flex items-center gap-2 rounded-xl border border-blue-500/10 bg-[#071026] p-2.5">
                  <ThermometerIcon className="h-4 w-4 text-amber-300" />
                  <div>
                    <p className="text-[10px] text-slate-400">Temperature</p>
                    <p className="font-bold text-white">
                      {formatTemp(sec.temperature_c, useFahrenheit)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 rounded-xl border border-blue-500/10 bg-[#071026] p-2.5">
                  <CloudRainIcon className="h-4 w-4 text-blue-300" />
                  <div>
                    <p className="text-[10px] text-slate-400">Rainfall</p>
                    <p className="font-bold text-white">
                      {sec.precipitation_mm} mm
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 rounded-xl border border-blue-500/10 bg-[#071026] p-2.5">
                  <DropletsIcon className="h-4 w-4 text-cyan-300" />
                  <div>
                    <p className="text-[10px] text-slate-400">Humidity</p>
                    <p className="font-bold text-white">
                      {sec.humidity_pct}%
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 rounded-xl border border-blue-500/10 bg-[#071026] p-2.5">
                  <WindIcon className="h-4 w-4 text-emerald-300" />
                  <div>
                    <p className="text-[10px] text-slate-400">Wind / Gusts</p>
                    <p className="font-bold text-white">
                      {sec.wind_speed_kmh} / {sec.wind_gusts_kmh} km/h
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-blue-500/10 pt-2.5 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <GaugeIcon className="h-3.5 w-3.5 text-blue-300" />
                  {sec.surface_pressure_hpa} hPa
                </span>
                <span>Observed: {sec.observed_at}</span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
