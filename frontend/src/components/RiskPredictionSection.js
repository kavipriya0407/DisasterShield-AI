"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { SparklesIcon } from "./Icons";
import { fetchLatestPredictions, runRiskPrediction } from "@/lib/predictionsApi";

const HAZARDS = ["Flood", "Cyclone", "Wildfire", "Seismic & Landslide"];
const TIMEFRAMES = [
  { id: "24h", label: "Next 24h" },
  { id: "72h", label: "Next 72h" },
  { id: "7d", label: "Next 7 Days" },
];
const REGIONS = ["Metro Basin", "Coastal Zone", "Highland Sector"];

function getRiskColor(score) {
  if (score >= 75) return { text: "text-rose-400", stroke: "#f43f5e", bar: "bg-rose-500" };
  if (score >= 55) return { text: "text-amber-300", stroke: "#fbbf24", bar: "bg-amber-400" };
  if (score >= 30) return { text: "text-cyan-300", stroke: "#22d3ee", bar: "bg-cyan-400" };
  return { text: "text-emerald-300", stroke: "#34d399", bar: "bg-emerald-400" };
}

export default function RiskPredictionSection() {
  const [region, setRegion] = useState("Metro Basin");
  const [timeframe, setTimeframe] = useState("24h");
  const [hazard, setHazard] = useState("Flood");
  const [predictions, setPredictions] = useState([]);
  const [selectedPointIdx, setSelectedPointIdx] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isRecalculating, setIsRecalculating] = useState(false);
  const [recalcNote, setRecalcNote] = useState("");
  const [error, setError] = useState("");

  const fetchLatest = useCallback(
    () => fetchLatestPredictions({ region, timeframe }),
    [region, timeframe]
  );

  useEffect(() => {
    let active = true;
    fetchLatest()
      .then((res) => {
        if (!active) return;
        setPredictions(res?.predictions || []);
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
  }, [fetchLatest]);

  async function handleRunLiveML() {
    setIsRecalculating(true);
    setRecalcNote("");
    setError("");
    try {
      const res = await runRiskPrediction({ region, timeframe });
      setPredictions(res?.predictions || []);
      setSelectedPointIdx(null);
      setRecalcNote(
        `Python ML inference persisted to SQLite for ${region} (${timeframe}) • Source: ${res?.data_source || "Open-Meteo + SQLite"}`
      );
    } catch (err) {
      setError(err?.message || "Failed to run ML prediction.");
    } finally {
      setIsRecalculating(false);
    }
  }

  const forecast =
    predictions.find((p) => p.hazard_type === hazard) || predictions[0] || null;
  const score = forecast?.risk_score ?? 0;
  const colors = getRiskColor(score);

  const width = 560;
  const height = 190;
  const padX = 28;
  const padY = 22;
  const chartW = width - padX * 2;
  const chartH = height - padY * 2;

  const trajectory = forecast?.trajectory || [];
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
    <section
      id="ai-risk"
      className="rounded-3xl border border-blue-500/20 bg-[#09142e]/90 p-5 shadow-xl shadow-black/25 sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-blue-500/15 pb-4 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <SparklesIcon className="h-5 w-5 text-cyan-400" />
            <h2 className="text-xl font-bold text-white sm:text-2xl">
              AI-Based Disaster Risk Prediction
            </h2>
            <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
              NumPy ML + Open-Meteo + SQLite
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Real Python Logistic Regression multi-hazard forecasts driven by live
            hourly weather telemetry and SQLite incident signals.
          </p>
        </div>

        {/* Region + Timeframe + Run Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={region}
            onChange={(e) => {
              setRegion(e.target.value);
              setSelectedPointIdx(null);
            }}
            aria-label="Prediction region"
            className="rounded-xl border border-blue-500/25 bg-[#071026] px-3 py-1.5 text-xs font-semibold text-slate-200 outline-none focus:border-cyan-400"
          >
            {REGIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl border border-blue-500/20 bg-[#071026] p-1">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.id}
                type="button"
                onClick={() => {
                  setTimeframe(tf.id);
                  setSelectedPointIdx(null);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  timeframe === tf.id
                    ? "bg-blue-600 text-white"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleRunLiveML}
            disabled={isRecalculating}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-60"
          >
            <SparklesIcon className="h-3.5 w-3.5" />
            {isRecalculating ? "Running ML..." : "Run Live ML"}
          </button>

          <Link
            href="/predictions"
            className="rounded-xl border border-violet-400/35 bg-violet-500/15 px-3.5 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
          >
            Full ML Studio &rarr;
          </Link>
        </div>
      </div>

      {/* Hazard Tabs */}
      <div className="mt-4 flex flex-wrap gap-2">
        {HAZARDS.map((h) => (
          <button
            key={h}
            type="button"
            onClick={() => {
              setHazard(h);
              setSelectedPointIdx(null);
            }}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              hazard === h
                ? "bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-md shadow-blue-600/25"
                : "border border-blue-500/20 bg-[#0b1736] text-slate-300 hover:border-cyan-400/35 hover:text-white"
            }`}
          >
            {h}
          </button>
        ))}
      </div>

      {recalcNote && (
        <div className="mt-3 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
          {recalcNote}
        </div>
      )}
      {error && (
        <div className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/15 px-3.5 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}

      {loading && !forecast ? (
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="h-64 animate-pulse rounded-2xl bg-[#0b1736] lg:col-span-4" />
          <div className="h-64 animate-pulse rounded-2xl bg-[#0b1736] lg:col-span-5" />
          <div className="h-64 animate-pulse rounded-2xl bg-[#0b1736] lg:col-span-3" />
        </div>
      ) : forecast ? (
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Risk Score Gauge Card */}
          <div className="flex flex-col items-center justify-between rounded-2xl border border-blue-500/15 bg-[#0b1736] p-5 text-center lg:col-span-4">
            <div className="w-full text-left">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {hazard} ML Risk Index • {region}
              </p>
              <p className="mt-0.5 text-xs text-slate-400">
                {forecast.model_name} • Confidence {forecast.confidence}%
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
                  stroke={colors.stroke}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute flex flex-col items-center">
                <span className={`text-3xl font-extrabold ${colors.text}`}>
                  {score}
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  {forecast.risk_level}
                </span>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-slate-300">
              {forecast.summary}
            </p>
          </div>

          {/* Interactive Forecast Line/Area Chart */}
          <div className="rounded-2xl border border-blue-500/15 bg-[#0b1736] p-5 lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white">
                  ML Risk Trajectory ({timeframe})
                </h3>
                <p className="text-xs text-slate-400">
                  Click any node to inspect predicted score
                </p>
              </div>
              {activePoint && (
                <div className="rounded-lg border border-blue-500/25 bg-[#071026] px-2.5 py-1 text-xs">
                  <span className="text-slate-400">{activePoint.label}: </span>
                  <span className="font-bold text-cyan-300">
                    {activePoint.value}/100
                  </span>
                </div>
              )}
            </div>

            <div className="mt-4">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="h-48 w-full overflow-visible"
                role="img"
                aria-label={`${hazard} ML risk forecast chart`}
              >
                <defs>
                  <linearGradient id="riskAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={colors.stroke} stopOpacity="0.35" />
                    <stop offset="100%" stopColor={colors.stroke} stopOpacity="0.02" />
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

                <path d={areaPath} fill="url(#riskAreaGrad)" />
                <polyline
                  fill="none"
                  stroke={colors.stroke}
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
                        fill={isActive ? "#ffffff" : colors.stroke}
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

          {/* Contributing ML Feature Drivers */}
          <div className="rounded-2xl border border-blue-500/15 bg-[#0b1736] p-5 lg:col-span-3">
            <h3 className="text-sm font-bold text-white">Key ML Risk Drivers</h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Learned weight contribution (Val Acc: {forecast.model_accuracy}%)
            </p>

            <div className="mt-4 space-y-3.5">
              {(forecast.drivers || []).map((driver) => (
                <div key={driver.feature}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="truncate pr-2 font-medium text-slate-200">
                      {driver.name}
                    </span>
                    <span className="shrink-0 font-semibold text-cyan-300">
                      {driver.contribution_pct}%
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#060e22]">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${colors.bar}`}
                      style={{
                        width: `${Math.min(100, Math.max(4, driver.contribution_pct))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
