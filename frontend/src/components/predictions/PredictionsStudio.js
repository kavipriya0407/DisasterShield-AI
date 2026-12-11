"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ActivityIcon,
  RefreshIcon,
  SparklesIcon,
  TrashIcon,
} from "../Icons";
import {
  deletePredictionRecord,
  fetchLatestPredictions,
  fetchPredictionHistory,
  fetchPredictionModels,
  runRiskPrediction,
} from "@/lib/predictionsApi";

const REGIONS = ["Metro Basin", "Coastal Zone", "Highland Sector"];
const TIMEFRAMES = [
  { id: "24h", label: "24 Hours" },
  { id: "72h", label: "72 Hours" },
  { id: "7d", label: "7 Days" },
];
const HAZARDS = ["Flood", "Cyclone", "Wildfire", "Seismic & Landslide"];

function getRiskTone(score) {
  if (score >= 75) {
    return {
      text: "text-rose-300",
      stroke: "#f43f5e",
      bar: "bg-rose-500",
      badge: "border-rose-500/40 bg-rose-500/20 text-rose-200",
    };
  }
  if (score >= 55) {
    return {
      text: "text-amber-300",
      stroke: "#fbbf24",
      bar: "bg-amber-400",
      badge: "border-amber-500/40 bg-amber-500/20 text-amber-200",
    };
  }
  if (score >= 30) {
    return {
      text: "text-cyan-300",
      stroke: "#22d3ee",
      bar: "bg-cyan-400",
      badge: "border-cyan-500/35 bg-cyan-500/15 text-cyan-200",
    };
  }
  return {
    text: "text-emerald-300",
    stroke: "#34d399",
    bar: "bg-emerald-400",
    badge: "border-emerald-500/35 bg-emerald-500/15 text-emerald-200",
  };
}

export default function PredictionsStudio() {
  const [region, setRegion] = useState("Metro Basin");
  const [timeframe, setTimeframe] = useState("24h");
  const [selectedHazard, setSelectedHazard] = useState("Flood");
  const [selectedPointIdx, setSelectedPointIdx] = useState(null);

  const [predictions, setPredictions] = useState([]);
  const [modelsMeta, setModelsMeta] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  // Optional custom environmental scenario inputs (blank = use live Open-Meteo + SQLite)
  const [useCustomScenario, setUseCustomScenario] = useState(false);
  const [scenario, setScenario] = useState({
    precipitation_mm: 18,
    cum_24h_precip_mm: 110,
    wind_speed_kmh: 55,
    wind_gusts_kmh: 82,
    temperature_c: 31,
    humidity_pct: 84,
    surface_pressure_hpa: 994,
    seismic_index: 2.5,
  });

  const fetchAll = useCallback(async () => {
    const [latestRes, modelsRes, histRes] = await Promise.all([
      fetchLatestPredictions({ region, timeframe }),
      fetchPredictionModels(),
      fetchPredictionHistory({ region, limit: 16 }),
    ]);
    return { latestRes, modelsRes, histRes };
  }, [region, timeframe]);

  const reload = useCallback(async () => {
    setError("");
    try {
      const { latestRes, modelsRes, histRes } = await fetchAll();
      setPredictions(latestRes?.predictions || []);
      setModelsMeta(modelsRes);
      setHistory(histRes || []);
    } catch (err) {
      setError(err?.message || "Failed to load ML risk predictions.");
    } finally {
      setLoading(false);
    }
  }, [fetchAll]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then(({ latestRes, modelsRes, histRes }) => {
        if (!active) return;
        setPredictions(latestRes?.predictions || []);
        setModelsMeta(modelsRes);
        setHistory(histRes || []);
        setError("");
      })
      .catch((err) => {
        if (active) setError(err?.message || "Failed to load ML risk predictions.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAll]);

  async function handleRunInference(e) {
    if (e) e.preventDefault();
    setRunning(true);
    setError("");
    setFeedback("");
    try {
      const payload = { region, timeframe };
      if (useCustomScenario) {
        Object.entries(scenario).forEach(([k, v]) => {
          payload[k] = Number(v);
        });
      }
      const res = await runRiskPrediction(payload);
      setPredictions(res?.predictions || []);
      setSelectedPointIdx(null);
      setFeedback(
        `ML inference completed & saved to SQLite (${res.data_source}).`
      );
      const histRes = await fetchPredictionHistory({ region, limit: 16 });
      setHistory(histRes || []);
    } catch (err) {
      setError(err?.message || "ML prediction failed.");
    } finally {
      setRunning(false);
    }
  }

  async function handleDeleteHistory(id) {
    setError("");
    try {
      await deletePredictionRecord(id);
      setHistory((prev) => prev.filter((item) => item.id !== id));
      setFeedback("Prediction record deleted from SQLite.");
    } catch (err) {
      setError(err?.message || "Failed to delete prediction record.");
    }
  }

  const activePred =
    predictions.find((p) => p.hazard_type === selectedHazard) ||
    predictions[0] ||
    null;
  const score = activePred?.risk_score ?? 0;
  const tone = getRiskTone(score);

  const width = 560;
  const height = 200;
  const padX = 28;
  const padY = 22;
  const chartW = width - padX * 2;
  const chartH = height - padY * 2;
  const trajectory = activePred?.trajectory || [];
  const coords = trajectory.map((pt, idx) => {
    const x =
      trajectory.length > 1
        ? padX + (idx / (trajectory.length - 1)) * chartW
        : width / 2;
    const y = padY + (1 - Math.min(100, Math.max(0, pt.value)) / 100) * chartH;
    return { ...pt, x, y, idx };
  });
  const linePoints = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const areaPath =
    coords.length > 0
      ? `M ${coords[0].x},${height - padY} L ${coords
          .map((c) => `${c.x},${c.y}`)
          .join(" L ")} L ${coords[coords.length - 1].x},${height - padY} Z`
      : "";
  const activePoint =
    selectedPointIdx !== null && coords[selectedPointIdx]
      ? coords[selectedPointIdx]
      : coords[Math.floor(coords.length / 2)] || null;

  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - Math.min(100, Math.max(0, score)) / 100);

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="relative overflow-hidden rounded-3xl border border-violet-500/25 bg-gradient-to-br from-[#0b1736] via-[#091330] to-[#060d1f] p-6 shadow-2xl shadow-violet-950/30 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-violet-500/15 blur-3xl"
        />
        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-violet-400/35 bg-violet-500/15 px-3 py-1 text-xs font-semibold text-violet-200">
                <SparklesIcon className="h-3.5 w-3.5" />
                {modelsMeta?.engine || "NumPy + Pandas ML Models"}
              </span>
              <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-200">
                Live Open-Meteo + SQLite
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              AI Disaster Risk Prediction Studio
            </h1>
            <p className="text-sm text-slate-300">
              Multi-hazard machine learning forecasts for Flood, Cyclone,
              Wildfire, and Seismic &amp; Landslide risk using trained Python
              Logistic Regression models and live atmospheric data.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              aria-label="Select region"
              className="rounded-xl border border-violet-500/30 bg-[#071026] px-3 py-2 text-xs font-semibold text-white outline-none focus:border-violet-400"
            >
              {REGIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-xl border border-violet-500/25 bg-[#071026] p-1">
              {TIMEFRAMES.map((tf) => (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => setTimeframe(tf.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    timeframe === tf.id
                      ? "bg-violet-600 text-white"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={running}
              onClick={handleRunInference}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-violet-700/30 hover:from-violet-500 hover:to-indigo-500 disabled:opacity-60"
            >
              <RefreshIcon className={`h-3.5 w-3.5 ${running ? "animate-spin" : ""}`} />
              {running ? "Running ML..." : "Run ML Prediction"}
            </button>

            <Link
              href="/dashboard"
              className="rounded-xl border border-blue-400/30 bg-blue-500/10 px-3.5 py-2 text-xs font-semibold text-blue-100 hover:bg-blue-500/20"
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

      {/* Multi-Hazard Comparative Bar Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {HAZARDS.map((h) => {
          const item = predictions.find((p) => p.hazard_type === h);
          const sc = item?.risk_score ?? 0;
          const t = getRiskTone(sc);
          const isSelected = selectedHazard === h;

          return (
            <button
              key={h}
              type="button"
              onClick={() => {
                setSelectedHazard(h);
                setSelectedPointIdx(null);
              }}
              className={`rounded-2xl border p-5 text-left transition ${
                isSelected
                  ? "border-violet-400/60 bg-[#0d1a3d] shadow-lg shadow-violet-950/40"
                  : "border-blue-500/20 bg-[#09142e]/95 hover:border-violet-400/35"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white">{h}</span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${t.badge}`}
                >
                  {item?.risk_level || "--"}
                </span>
              </div>
              <p className={`mt-2 text-3xl font-extrabold ${t.text}`}>
                {item ? `${sc}` : "--"}
                <span className="text-sm font-normal text-slate-400">/100</span>
              </p>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#060d20]">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${t.bar}`}
                  style={{ width: `${Math.min(100, Math.max(2, sc))}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] text-slate-400">
                {item
                  ? `Confidence ${item.confidence}% • Val Acc ${item.model_accuracy}%`
                  : "Loading..."}
              </p>
            </button>
          );
        })}
      </section>

      {/* Main Visual Charts Grid */}
      {loading && !activePred ? (
        <div className="rounded-2xl border border-blue-500/20 bg-[#09142e]/95 p-8 text-center text-xs text-slate-400">
          Running Python ML models on Open-Meteo &amp; SQLite data...
        </div>
      ) : activePred ? (
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Gauge */}
          <div className="flex flex-col items-center justify-between rounded-2xl border border-blue-500/20 bg-[#09142e]/95 p-5 text-center lg:col-span-4">
            <div className="w-full text-left">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {activePred.hazard_type} Risk Score
              </p>
              <p className="mt-0.5 text-xs text-slate-400">
                {activePred.model_name}
              </p>
            </div>

            <div className="relative my-4 flex h-36 w-36 items-center justify-center">
              <svg
                width="144"
                height="144"
                className="h-36 w-36 -rotate-90"
                viewBox="0 0 120 120"
              >
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke="#172554"
                  strokeWidth="10"
                />
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke={tone.stroke}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute flex flex-col items-center">
                <span className={`text-3xl font-extrabold ${tone.text}`}>
                  {score}
                </span>
                <span className="text-[11px] font-semibold uppercase text-slate-300">
                  {activePred.risk_level}
                </span>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-slate-300">
              {activePred.summary}
            </p>
          </div>

          {/* Trajectory SVG Chart */}
          <div className="rounded-2xl border border-blue-500/20 bg-[#09142e]/95 p-5 lg:col-span-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-white">
                  Projected Risk Trajectory ({timeframe})
                </h2>
                <p className="text-xs text-slate-400">
                  Source: {activePred.data_source}
                </p>
              </div>
              {activePoint && (
                <div className="rounded-lg border border-violet-500/30 bg-[#071026] px-2.5 py-1 text-xs">
                  <span className="text-slate-400">{activePoint.label}: </span>
                  <strong className="text-violet-300">
                    {activePoint.value}/100
                  </strong>
                </div>
              )}
            </div>

            <div className="mt-4">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="h-52 w-full overflow-visible"
                role="img"
                aria-label={`${activePred.hazard_type} risk trajectory chart`}
              >
                <defs>
                  <linearGradient id="studioAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={tone.stroke} stopOpacity="0.35" />
                    <stop offset="100%" stopColor={tone.stroke} stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                {[25, 50, 75, 100].map((val) => {
                  const gy = padY + (1 - val / 100) * chartH;
                  return (
                    <g key={val}>
                      <line
                        x1={padX}
                        y1={gy}
                        x2={width - padX}
                        y2={gy}
                        stroke="#1e3a8a"
                        strokeOpacity="0.35"
                        strokeDasharray="4 4"
                      />
                      <text x={4} y={gy + 4} fill="#64748b" fontSize="10">
                        {val}
                      </text>
                    </g>
                  );
                })}
                <path d={areaPath} fill="url(#studioAreaGrad)" />
                <polyline
                  fill="none"
                  stroke={tone.stroke}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={linePoints}
                />
                {coords.map((pt) => {
                  const isActive = activePoint?.idx === pt.idx;
                  return (
                    <g key={pt.label}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 7 : 5}
                        fill={isActive ? "#ffffff" : tone.stroke}
                        stroke="#09142e"
                        strokeWidth="2.5"
                        className="cursor-pointer transition-all"
                        onClick={() => setSelectedPointIdx(pt.idx)}
                      />
                      <text
                        x={pt.x}
                        y={height - 4}
                        textAnchor="middle"
                        fill="#94a3b8"
                        fontSize="10"
                      >
                        {pt.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Feature Importance Drivers */}
          <div className="rounded-2xl border border-blue-500/20 bg-[#09142e]/95 p-5 lg:col-span-3">
            <h2 className="text-sm font-bold text-white">
              ML Feature Contributions
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Standardized model drivers
            </p>
            <div className="mt-4 space-y-3.5">
              {(activePred.drivers || []).map((drv) => (
                <div key={drv.feature}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="truncate pr-2 text-slate-200">
                      {drv.name}
                    </span>
                    <span className="font-bold text-violet-300">
                      {drv.contribution_pct}%
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#060d20]">
                      <div
                        className={`h-full rounded-full ${tone.bar}`}
                        style={{
                          width: `${Math.min(100, Math.max(4, drv.contribution_pct))}%`,
                        }}
                      />
                    </div>
                    <span className="text-[10px] text-slate-400">
                      ({drv.value})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Custom Environmental Scenario Runner + Model Evaluation Metrics */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <form
          onSubmit={handleRunInference}
          className="space-y-4 rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-5 xl:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white">
                Environmental Scenario Inference
              </h2>
              <p className="text-xs text-slate-400">
                Toggle custom parameters to test storm, flood, or drought stress
                scenarios on the Python ML models.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-violet-200">
              <input
                type="checkbox"
                checked={useCustomScenario}
                onChange={(e) => setUseCustomScenario(e.target.checked)}
                className="h-4 w-4 accent-violet-500"
              />
              Use Custom Inputs
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["precipitation_mm", "Rain (mm/h)", 0, 200],
              ["cum_24h_precip_mm", "24h Rain (mm)", 0, 500],
              ["wind_speed_kmh", "Wind (km/h)", 0, 200],
              ["wind_gusts_kmh", "Gusts (km/h)", 0, 260],
              ["temperature_c", "Temp (°C)", -10, 55],
              ["humidity_pct", "Humidity (%)", 0, 100],
              ["surface_pressure_hpa", "Pressure (hPa)", 900, 1040],
              ["seismic_index", "Seismic Index", 0, 8],
            ].map(([key, label, min, max]) => (
              <div key={key}>
                <label className="mb-1 block text-[11px] font-semibold text-slate-300">
                  {label}
                </label>
                <input
                  type="number"
                  step="any"
                  min={min}
                  max={max}
                  disabled={!useCustomScenario}
                  value={scenario[key]}
                  onChange={(e) =>
                    setScenario((p) => ({ ...p, [key]: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-1.5 text-xs text-white outline-none focus:border-violet-400 disabled:opacity-50"
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={running}
              className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2 text-xs font-bold text-white hover:from-violet-500 hover:to-indigo-500 disabled:opacity-60"
            >
              {running
                ? "Running Inference..."
                : useCustomScenario
                ? "Run Scenario ML Prediction"
                : "Run Live Forecast ML Prediction"}
            </button>
          </div>
        </form>

        <section className="rounded-2xl border border-blue-500/20 bg-[#09142e]/95 p-5 xl:col-span-5">
          <div className="flex items-center gap-2">
            <ActivityIcon className="h-4 w-4 text-cyan-400" />
            <h2 className="text-base font-bold text-white">
              Python ML Model Metrics
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Holdout 80/20 validation benchmarks per hazard classifier
          </p>

          <div className="mt-4 space-y-2.5">
            {(modelsMeta?.models || []).map((m) => (
              <div
                key={m.hazard_type}
                className="rounded-xl border border-blue-500/15 bg-[#071026] px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{m.hazard_type}</span>
                  <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                    Val Acc: {m.validation_accuracy}%
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  {m.model_name} • Log-Loss: {m.log_loss} • Samples:{" "}
                  {m.training_samples}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Persisted SQLite Prediction History */}
      <section className="overflow-hidden rounded-2xl border border-blue-500/20 bg-[#09142e]/95">
        <div className="flex items-center justify-between border-b border-blue-500/15 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-white">
              SQLite Prediction History ({history.length})
            </h2>
            <p className="text-xs text-slate-400">
              Audit trail of ML hazard inferences stored in `risk_predictions`
            </p>
          </div>
          <button
            type="button"
            onClick={reload}
            className="rounded-lg border border-blue-500/25 bg-[#071026] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-cyan-400/50"
          >
            Refresh
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead>
              <tr className="border-b border-blue-500/15 bg-[#071026] text-[11px] uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Hazard &amp; Region</th>
                <th className="px-3 py-3">Window</th>
                <th className="px-3 py-3">Score</th>
                <th className="px-3 py-3">Source</th>
                <th className="px-3 py-3">Timestamp</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-500/10">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                    No stored predictions yet.
                  </td>
                </tr>
              ) : (
                history.map((row) => {
                  const rowTone = getRiskTone(row.risk_score);
                  return (
                    <tr key={row.id} className="hover:bg-blue-500/5">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-white">
                          {row.hazard_type}
                        </p>
                        <p className="text-[11px] text-slate-400">{row.region}</p>
                      </td>
                      <td className="px-3 py-3 text-slate-300">{row.timeframe}</td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${rowTone.badge}`}
                        >
                          {row.risk_score}/100 ({row.risk_level})
                        </span>
                      </td>
                      <td className="px-3 py-3 max-w-[220px] truncate text-slate-400">
                        {row.data_source}
                      </td>
                      <td className="px-3 py-3 text-slate-400">
                        {row.created_at}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteHistory(row.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/20"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
