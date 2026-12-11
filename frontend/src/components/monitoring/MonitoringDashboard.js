"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ActivityIcon,
  BellIcon,
  CloudRainIcon,
  MapPinIcon,
  PlusIcon,
  RadarIcon,
  RefreshIcon,
  SearchIcon,
  TrashIcon,
} from "../Icons";
import {
  createMonitoringIncident,
  deleteMonitoringIncident,
  fetchLiveWeatherTelemetry,
  fetchMonitoringIncidents,
  fetchMonitoringOverview,
  syncMonitoringFeeds,
  updateMonitoringIncident,
} from "@/lib/monitoringApi";

const ALERT_BADGE = {
  Critical: "border-rose-500/40 bg-rose-500/20 text-rose-200",
  High: "border-amber-500/40 bg-amber-500/20 text-amber-200",
  Moderate: "border-cyan-500/35 bg-cyan-500/15 text-cyan-200",
  Low: "border-emerald-500/35 bg-emerald-500/15 text-emerald-200",
};

const STATUS_BADGE = {
  Active: "border-rose-500/35 bg-rose-500/15 text-rose-300",
  Escalating: "border-amber-500/40 bg-amber-500/20 text-amber-200",
  Monitoring: "border-blue-400/35 bg-blue-500/15 text-blue-200",
  Contained: "border-cyan-400/35 bg-cyan-500/15 text-cyan-200",
  Resolved: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
};

const SOURCE_BADGE = {
  USGS: "border-indigo-400/35 bg-indigo-500/15 text-indigo-200",
  NASA_EONET: "border-violet-400/35 bg-violet-500/15 text-violet-200",
  LOCAL: "border-cyan-400/35 bg-cyan-500/15 text-cyan-200",
};

const DISASTER_TYPES = [
  "Earthquake",
  "Wildfire",
  "Cyclone",
  "Flood",
  "Volcano",
  "Landslide",
  "Heatwave",
];
const ALERT_LEVELS = ["Critical", "High", "Moderate", "Low"];
const STATUS_OPTIONS = ["Active", "Escalating", "Monitoring", "Contained", "Resolved"];
const REGION_OPTIONS = ["Metro Basin", "Coastal Zone", "Highland Sector", "Global Feed"];

export default function MonitoringDashboard() {
  const [overview, setOverview] = useState(null);
  const [incidents, setIncidents] = useState([]);
  const [weather, setWeather] = useState(null);

  const [sourceFilter, setSourceFilter] = useState("all");
  const [alertFilter, setAlertFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [autoRefresh, setAutoRefresh] = useState(true);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const [showAdd, setShowAdd] = useState(false);
  const [createForm, setCreateForm] = useState({
    title: "",
    disaster_type: "Flood",
    disaster_status: "Active",
    alert_level: "High",
    affected_area: "",
    region: "Metro Basin",
    magnitude_or_metric: "",
    summary: "",
  });

  const fetchAllData = useCallback(async () => {
    const [ovData, incData, wxData] = await Promise.all([
      fetchMonitoringOverview(),
      fetchMonitoringIncidents({
        source: sourceFilter,
        alert_level: alertFilter,
        disaster_status: statusFilter,
        disaster_type: typeFilter,
        q: searchQuery.trim(),
      }),
      fetchLiveWeatherTelemetry(),
    ]);
    return { ovData, incData, wxData };
  }, [sourceFilter, alertFilter, statusFilter, typeFilter, searchQuery]);

  const reloadData = useCallback(async () => {
    setError("");
    try {
      const { ovData, incData, wxData } = await fetchAllData();
      setOverview(ovData);
      setIncidents(incData);
      setWeather(wxData);
    } catch (err) {
      setError(err?.message || "Failed to load real-time monitoring data.");
    } finally {
      setLoading(false);
    }
  }, [fetchAllData]);

  useEffect(() => {
    let active = true;
    fetchAllData()
      .then(({ ovData, incData, wxData }) => {
        if (!active) return;
        setOverview(ovData);
        setIncidents(incData);
        setWeather(wxData);
        setError("");
      })
      .catch((err) => {
        if (active) {
          setError(err?.message || "Failed to load real-time monitoring data.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAllData]);

  useEffect(() => {
    if (!autoRefresh) return () => {};
    const timer = setInterval(() => {
      reloadData();
    }, 30000);
    return () => clearInterval(timer);
  }, [autoRefresh, reloadData]);

  async function handleSyncFeeds() {
    setSyncing(true);
    setError("");
    setFeedback("");
    try {
      const res = await syncMonitoringFeeds();
      const summary = (res.sync_results || [])
        .map((r) => `${r.source}: ${r.fetched} fetched (${r.inserted} new)`)
        .join(" • ");
      setFeedback(`Live feeds synced to SQLite at ${res.synced_at} — ${summary}`);
      if (res.overview) setOverview(res.overview);
      if (res.weather) setWeather(res.weather);
      const updatedList = await fetchMonitoringIncidents({
        source: sourceFilter,
        alert_level: alertFilter,
        disaster_status: statusFilter,
        disaster_type: typeFilter,
        q: searchQuery.trim(),
      });
      setIncidents(updatedList);
    } catch (err) {
      setError(err?.message || "Failed to sync live external feeds.");
    } finally {
      setSyncing(false);
    }
  }

  async function handleCreateSubmit(e) {
    e.preventDefault();
    setError("");
    setFeedback("");
    try {
      const created = await createMonitoringIncident(createForm);
      setCreateForm({
        title: "",
        disaster_type: "Flood",
        disaster_status: "Active",
        alert_level: "High",
        affected_area: "",
        region: "Metro Basin",
        magnitude_or_metric: "",
        summary: "",
      });
      setShowAdd(false);
      setFeedback(`Logged live incident "${created.title}" into SQLite.`);
      await reloadData();
    } catch (err) {
      setError(err?.message || "Failed to log monitoring incident.");
    }
  }

  async function handleUpdateField(item, patch) {
    setError("");
    setFeedback("");
    try {
      await updateMonitoringIncident(item.id, patch);
      setFeedback(`Updated "${item.title}" in SQLite.`);
      await reloadData();
    } catch (err) {
      setError(err?.message || "Failed to update incident.");
    }
  }

  async function handleDelete(item) {
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Remove "${item.title}" from SQLite monitoring?`)
    ) {
      return;
    }
    setError("");
    setFeedback("");
    try {
      await deleteMonitoringIncident(item.id);
      setFeedback(`Removed "${item.title}" from monitoring.`);
      await reloadData();
    } catch (err) {
      setError(err?.message || "Failed to delete incident.");
    }
  }

  return (
    <div className="space-y-6">
      {/* Command Header */}
      <section className="relative overflow-hidden rounded-3xl border border-cyan-500/25 bg-gradient-to-br from-[#0b1736] via-[#08122b] to-[#060d1f] p-6 shadow-2xl shadow-blue-950/50 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-cyan-500/10 blur-3xl"
        />
        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                Live Feeds: USGS • NASA EONET • Open-Meteo
              </span>
              <span className="rounded-full border border-blue-400/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-200">
                Persisted in SQLite
              </span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Real-Time Disaster Monitoring
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              Live seismic, natural event, and atmospheric feeds synchronized with
              SQLite. Track active disaster statuses, affected areas, and alert
              levels with zero mock data.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                autoRefresh
                  ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                  : "border-slate-600/50 bg-[#09142e] text-slate-300"
              }`}
            >
              Auto-Refresh (30s): {autoRefresh ? "ON" : "OFF"}
            </button>
            <button
              type="button"
              disabled={syncing}
              onClick={handleSyncFeeds}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-blue-600/25 transition hover:from-blue-500 hover:to-cyan-400 disabled:opacity-60"
            >
              <RefreshIcon className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing Live APIs..." : "Sync Live APIs"}
            </button>
            <Link
              href="/dashboard"
              className="rounded-xl border border-blue-400/30 bg-blue-500/10 px-4 py-2 text-xs font-semibold text-blue-100 hover:bg-blue-500/20"
            >
              &larr; Dashboard
            </Link>
          </div>
        </div>
      </section>

      {feedback && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-4 py-2.5 text-xs font-medium text-emerald-200">
          {feedback}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs font-medium text-rose-200"
        >
          {error}
        </div>
      )}

      {/* KPI Summary Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-blue-500/20 bg-[#09142e]/95 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Tracked Incidents
            </span>
            <RadarIcon className="h-5 w-5 text-cyan-400" />
          </div>
          <p className="mt-2 text-3xl font-bold text-white">
            {overview?.incidents?.total ?? "--"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {overview
              ? `${overview.incidents.active} active • ${overview.incidents.escalating} escalating`
              : "Sync live APIs to populate"}
          </p>
        </div>

        <div className="rounded-2xl border border-rose-500/25 bg-[#09142e]/95 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Critical &amp; High Alerts
            </span>
            <BellIcon className="h-5 w-5 text-rose-400" />
          </div>
          <p className="mt-2 text-3xl font-bold text-rose-300">
            {overview
              ? overview.incidents.critical + overview.incidents.high
              : "--"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {overview
              ? `${overview.incidents.critical} Critical • ${overview.incidents.high} High`
              : "Live alert severity count"}
          </p>
        </div>

        <div className="rounded-2xl border border-blue-500/20 bg-[#09142e]/95 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Affected Areas
            </span>
            <MapPinIcon className="h-5 w-5 text-amber-400" />
          </div>
          <p className="mt-2 text-3xl font-bold text-white">
            {overview?.affected_areas?.length ?? "--"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Active geographic zones in SQLite
          </p>
        </div>

        <div className="rounded-2xl border border-blue-500/20 bg-[#09142e]/95 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Local Command Alerts
            </span>
            <ActivityIcon className="h-5 w-5 text-emerald-400" />
          </div>
          <p className="mt-2 text-3xl font-bold text-emerald-300">
            {overview?.local_command_summary?.alerts_active ?? "--"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {overview
              ? `${overview.local_command_summary.open_rescue_requests} open rescue requests`
              : "SQLite local alerts"}
          </p>
        </div>
      </section>

      {/* Live Open-Meteo Weather Telemetry + Feed Sync Status */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-2xl border border-blue-500/20 bg-[#09142e]/95 p-5 xl:col-span-8">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CloudRainIcon className="h-5 w-5 text-cyan-400" />
              <div>
                <h2 className="text-base font-bold text-white">
                  Live Regional Weather Telemetry (Open-Meteo API)
                </h2>
                <p className="text-xs text-slate-400">
                  Real-time atmospheric readings &amp; derived wind/rain alert levels
                </p>
              </div>
            </div>
            {weather?.status && (
              <span className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-cyan-200">
                {weather.status}
              </span>
            )}
          </div>

          {!weather?.sectors?.length ? (
            <p className="rounded-xl border border-blue-500/15 bg-[#071026] p-4 text-xs text-slate-400">
              {weather?.message || "Fetching live Open-Meteo weather telemetry..."}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {weather.sectors.map((sec) => (
                <div
                  key={sec.region}
                  className="rounded-xl border border-blue-500/15 bg-[#071026] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white">{sec.region}</h3>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                        ALERT_BADGE[sec.alert_level] || ALERT_BADGE.Low
                      }`}
                    >
                      {sec.alert_level}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">{sec.station}</p>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-slate-500">Temp:</span>{" "}
                      <strong className="text-white">{sec.temperature_c}°C</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Humidity:</span>{" "}
                      <strong className="text-white">{sec.humidity_pct}%</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Wind:</span>{" "}
                      <strong className="text-cyan-200">{sec.wind_speed_kmh} km/h</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Gusts:</span>{" "}
                      <strong className="text-amber-200">{sec.wind_gusts_kmh} km/h</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Rain:</span>{" "}
                      <strong className="text-white">{sec.precipitation_mm} mm</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Pressure:</span>{" "}
                      <strong className="text-white">{sec.surface_pressure_hpa} hPa</strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-blue-500/20 bg-[#09142e]/95 p-5 xl:col-span-4">
          <h2 className="text-base font-bold text-white">
            External API Sync Log
          </h2>
          <p className="text-xs text-slate-400">
            Last live sync status persisted in SQLite
          </p>

          <div className="mt-4 space-y-2.5">
            {!overview?.sync_status?.length ? (
              <p className="rounded-xl border border-blue-500/15 bg-[#071026] p-4 text-xs text-slate-400">
                Click &ldquo;Sync Live APIs&rdquo; to ingest USGS Earthquakes and
                NASA EONET events into SQLite.
              </p>
            ) : (
              overview.sync_status.map((log) => (
                <div
                  key={log.source}
                  className="rounded-xl border border-blue-500/15 bg-[#071026] p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{log.source}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        log.status === "ok"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : log.status === "partial"
                          ? "bg-amber-500/20 text-amber-200"
                          : "bg-rose-500/20 text-rose-300"
                      }`}
                    >
                      {log.status} • {log.fetched_count}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">{log.message}</p>
                  <p className="mt-1 text-[10px] text-slate-500">
                    {log.last_synced_at}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Affected Areas Summary */}
      {overview?.affected_areas?.length > 0 && (
        <section className="rounded-2xl border border-blue-500/20 bg-[#09142e]/95 p-5">
          <h2 className="text-base font-bold text-white">
            Active Affected Areas (SQLite)
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {overview.affected_areas.map((area, idx) => (
              <button
                key={`${area.affected_area}-${idx}`}
                type="button"
                onClick={() => setSearchQuery(area.affected_area)}
                className="inline-flex items-center gap-2 rounded-xl border border-blue-500/20 bg-[#071026] px-3 py-1.5 text-xs text-slate-200 hover:border-cyan-400/50"
              >
                <span className="font-semibold text-white">{area.affected_area}</span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                    ALERT_BADGE[area.highest_alert_level] || ALERT_BADGE.Moderate
                  }`}
                >
                  {area.highest_alert_level} • {area.incident_count}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Incident Controls & Log Local Incident */}
      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-blue-500/20 bg-[#09142e]/95 p-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-bold text-white">
              Live Incident Feed ({incidents.length})
            </h2>
            <p className="text-xs text-slate-400">
              Update disaster status and alert levels in real time or log a local field incident.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((p) => !p)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2 text-xs font-bold text-white hover:from-blue-500 hover:to-cyan-400"
          >
            <PlusIcon className="h-4 w-4" />
            {showAdd ? "Close Form" : "Log Field Incident"}
          </button>
        </div>

        {showAdd && (
          <form
            onSubmit={handleCreateSubmit}
            className="grid grid-cols-1 gap-4 rounded-2xl border border-cyan-400/30 bg-[#08122b] p-5 sm:grid-cols-2 lg:grid-cols-3"
          >
            <div className="lg:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                Incident Title
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={createForm.title}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, title: e.target.value }))
                }
                placeholder="Riverbank Breach Warning — Sector 5"
                className="w-full rounded-xl border border-blue-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                Disaster Type
              </label>
              <select
                value={createForm.disaster_type}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, disaster_type: e.target.value }))
                }
                className="w-full rounded-xl border border-blue-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
              >
                {DISASTER_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                Affected Area
              </label>
              <input
                type="text"
                required
                value={createForm.affected_area}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, affected_area: e.target.value }))
                }
                placeholder="Lower River Basin, Sector 5"
                className="w-full rounded-xl border border-blue-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                Region
              </label>
              <select
                value={createForm.region}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, region: e.target.value }))
                }
                className="w-full rounded-xl border border-blue-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
              >
                {REGION_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                Alert Level &amp; Status
              </label>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={createForm.alert_level}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, alert_level: e.target.value }))
                  }
                  className="w-full rounded-xl border border-blue-500/25 bg-[#060d20] px-2.5 py-2 text-xs text-white outline-none focus:border-cyan-400"
                >
                  {ALERT_LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
                <select
                  value={createForm.disaster_status}
                  onChange={(e) =>
                    setCreateForm((p) => ({
                      ...p,
                      disaster_status: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-blue-500/25 bg-[#060d20] px-2.5 py-2 text-xs text-white outline-none focus:border-cyan-400"
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                Measured Metric
              </label>
              <input
                type="text"
                value={createForm.magnitude_or_metric}
                onChange={(e) =>
                  setCreateForm((p) => ({
                    ...p,
                    magnitude_or_metric: e.target.value,
                  }))
                }
                placeholder="Gauge 4.8m • 65 km/h gusts"
                className="w-full rounded-xl border border-blue-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                Situation Summary
              </label>
              <input
                type="text"
                value={createForm.summary}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, summary: e.target.value }))
                }
                placeholder="Field observation details..."
                className="w-full rounded-xl border border-blue-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
              />
            </div>
            <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-3">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-xl border border-blue-500/25 px-4 py-2 text-xs font-semibold text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-2 text-xs font-bold text-white"
              >
                Save to SQLite
              </button>
            </div>
          </form>
        )}

        {/* Filter Bar */}
        <div className="grid grid-cols-1 gap-3 rounded-2xl border border-blue-500/20 bg-[#09142e]/95 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title or area..."
              className="w-full rounded-xl border border-blue-500/25 bg-[#060d20] py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-400"
            />
          </div>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            aria-label="Filter by source"
            className="rounded-xl border border-blue-500/25 bg-[#060d20] px-3 py-2 text-xs text-slate-200 outline-none focus:border-cyan-400"
          >
            <option value="all">All Sources</option>
            <option value="USGS">USGS Earthquakes</option>
            <option value="NASA_EONET">NASA EONET</option>
            <option value="LOCAL">Local Field Logs</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by disaster type"
            className="rounded-xl border border-blue-500/25 bg-[#060d20] px-3 py-2 text-xs text-slate-200 outline-none focus:border-cyan-400"
          >
            <option value="all">All Disaster Types</option>
            {DISASTER_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={alertFilter}
            onChange={(e) => setAlertFilter(e.target.value)}
            aria-label="Filter by alert level"
            className="rounded-xl border border-blue-500/25 bg-[#060d20] px-3 py-2 text-xs text-slate-200 outline-none focus:border-cyan-400"
          >
            <option value="all">All Alert Levels</option>
            {ALERT_LEVELS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by disaster status"
            className="rounded-xl border border-blue-500/25 bg-[#060d20] px-3 py-2 text-xs text-slate-200 outline-none focus:border-cyan-400"
          >
            <option value="all">All Statuses</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {/* Incident List */}
        {loading ? (
          <div className="rounded-2xl border border-blue-500/20 bg-[#09142e]/95 p-8 text-center text-xs text-slate-400">
            Loading live disaster monitoring feed...
          </div>
        ) : incidents.length === 0 ? (
          <div className="rounded-2xl border border-blue-500/20 bg-[#09142e]/95 p-8 text-center text-sm text-slate-300">
            No monitoring incidents match your filter yet. Click{" "}
            <strong className="text-cyan-300">Sync Live APIs</strong> above to
            fetch real-time USGS &amp; NASA EONET incidents into SQLite.
          </div>
        ) : (
          <div className="space-y-3">
            {incidents.map((item) => (
              <article
                key={item.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-blue-500/20 bg-[#09142e]/95 p-5 lg:flex-row lg:items-center"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        SOURCE_BADGE[item.source] || SOURCE_BADGE.LOCAL
                      }`}
                    >
                      {item.source}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        ALERT_BADGE[item.alert_level] || ALERT_BADGE.Moderate
                      }`}
                    >
                      {item.alert_level}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                        STATUS_BADGE[item.disaster_status] || STATUS_BADGE.Active
                      }`}
                    >
                      {item.disaster_status}
                    </span>
                    <span className="text-xs font-semibold text-cyan-300">
                      {item.disaster_type}
                    </span>
                    {item.magnitude_or_metric && (
                      <span className="text-xs text-slate-300">
                        • {item.magnitude_or_metric}
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-bold text-white">{item.title}</h3>
                  <p className="text-xs text-slate-300">
                    Affected Area:{" "}
                    <strong className="text-white">{item.affected_area}</strong>{" "}
                    ({item.region})
                    {item.latitude != null && item.longitude != null
                      ? ` • ${Number(item.latitude).toFixed(3)}, ${Number(item.longitude).toFixed(3)}`
                      : ""}
                  </p>
                  {item.summary && (
                    <p className="text-xs text-slate-400">{item.summary}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                    <span>Occurred: {item.occurred_at}</span>
                    <span>Updated: {item.updated_at}</span>
                    {item.source_url && (
                      <a
                        href={item.source_url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-cyan-300 hover:underline"
                      >
                        Official Source &rarr;
                      </a>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    aria-label={`Alert level for ${item.title}`}
                    value={item.alert_level}
                    onChange={(e) =>
                      handleUpdateField(item, { alert_level: e.target.value })
                    }
                    className="rounded-lg border border-blue-500/25 bg-[#060d20] px-2.5 py-1.5 text-[11px] text-slate-200 outline-none focus:border-cyan-400"
                  >
                    {ALERT_LEVELS.map((l) => (
                      <option key={l} value={l}>
                        Alert: {l}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label={`Status for ${item.title}`}
                    value={item.disaster_status}
                    onChange={(e) =>
                      handleUpdateField(item, { disaster_status: e.target.value })
                    }
                    className="rounded-lg border border-blue-500/25 bg-[#060d20] px-2.5 py-1.5 text-[11px] text-slate-200 outline-none focus:border-cyan-400"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        Status: {s}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    aria-label={`Delete ${item.title}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/20"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
