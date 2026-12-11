"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ActivityIcon,
  FlameIcon,
  HospitalIcon,
  LayersIcon,
  MapPinIcon,
  NavigationIcon,
  TruckIcon,
  WavesIcon,
  WindIcon,
} from "./Icons";

const DISASTER_TYPES = [
  { id: "all", label: "All Hazards" },
  { id: "Flood", label: "Flood" },
  { id: "Cyclone", label: "Cyclone" },
  { id: "Wildfire", label: "Wildfire" },
  { id: "Earthquake", label: "Earthquake" },
  { id: "Landslide", label: "Landslide" },
];

const SEVERITY_STYLE = {
  Critical: {
    dot: "bg-rose-500",
    ring: "bg-rose-500/25 border-rose-400/60",
    badge: "bg-rose-500/20 text-rose-300 border-rose-500/30",
  },
  High: {
    dot: "bg-amber-400",
    ring: "bg-amber-500/20 border-amber-400/60",
    badge: "bg-amber-500/20 text-amber-200 border-amber-500/30",
  },
  Moderate: {
    dot: "bg-cyan-400",
    ring: "bg-cyan-500/20 border-cyan-400/60",
    badge: "bg-cyan-500/20 text-cyan-200 border-cyan-500/30",
  },
  Low: {
    dot: "bg-emerald-400",
    ring: "bg-emerald-500/20 border-emerald-400/60",
    badge: "bg-emerald-500/20 text-emerald-200 border-emerald-500/30",
  },
};

function getHazardIcon(type) {
  switch (type) {
    case "Flood":
      return WavesIcon;
    case "Cyclone":
      return WindIcon;
    case "Wildfire":
      return FlameIcon;
    case "Earthquake":
      return ActivityIcon;
    default:
      return MapPinIcon;
  }
}

export default function DisasterMap({
  markers = [],
  units = [],
  selectedMarkerId,
  onSelectMarker,
  disasterFilter,
  onFilterChange,
  onOpenSos,
}) {
  const [showAffectedZones, setShowAffectedZones] = useState(true);
  const [showRescueTeams, setShowRescueTeams] = useState(true);
  const [showEmergencyServices, setShowEmergencyServices] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [selectedUnitId, setSelectedUnitId] = useState(null);

  const selectedMarker =
    markers.find((m) => m.id === selectedMarkerId) || markers[0] || null;
  const selectedUnit = units.find((u) => u.id === selectedUnitId) || null;

  const visibleUnits = units.filter((u) => {
    if (u.category === "team") return showRescueTeams;
    return showEmergencyServices;
  });

  return (
    <section
      id="map"
      className="rounded-3xl border border-blue-500/20 bg-[#09142e]/90 p-5 shadow-xl shadow-black/25 sm:p-6"
    >
      {/* Section Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-blue-500/15 pb-4 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold text-white sm:text-2xl">
              Interactive Disaster Monitoring Map
            </h2>
            <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
              Live SQLite &amp; Feeds
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Inspect active affected zones, deployed rescue teams, ambulances,
            and hospitals stored in SQLite.
          </p>
        </div>

        {/* Hazard Type Filters */}
        <div className="flex flex-wrap gap-1.5">
          {DISASTER_TYPES.map((type) => {
            const active = disasterFilter === type.id;
            return (
              <button
                key={type.id}
                type="button"
                onClick={() => onFilterChange(type.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/25"
                    : "border border-blue-500/20 bg-[#0d1b3e] text-slate-300 hover:border-cyan-400/40 hover:text-white"
                }`}
              >
                {type.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Map + Inspector Grid */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <div className="relative h-[380px] overflow-hidden rounded-2xl border border-blue-500/25 bg-[#050d21] sm:h-[440px]">
            {/* Map Layer Controls */}
            <div className="absolute left-3 top-3 z-20 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowAffectedZones((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md transition ${
                  showAffectedZones
                    ? "border-cyan-400/40 bg-cyan-500/20 text-cyan-200"
                    : "border-blue-500/20 bg-[#0a1530]/80 text-slate-400"
                }`}
              >
                <LayersIcon className="h-3.5 w-3.5" />
                Affected Zones
              </button>
              <button
                type="button"
                onClick={() => setShowRescueTeams((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md transition ${
                  showRescueTeams
                    ? "border-amber-400/40 bg-amber-500/20 text-amber-200"
                    : "border-blue-500/20 bg-[#0a1530]/80 text-slate-400"
                }`}
              >
                <FlameIcon className="h-3 w-3" />
                Rescue Teams
              </button>
              <button
                type="button"
                onClick={() => setShowEmergencyServices((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md transition ${
                  showEmergencyServices
                    ? "border-emerald-400/40 bg-emerald-500/20 text-emerald-200"
                    : "border-blue-500/20 bg-[#0a1530]/80 text-slate-400"
                }`}
              >
                <HospitalIcon className="h-3 w-3" />
                Emergency Services
              </button>
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md transition ${
                  showGrid
                    ? "border-blue-400/40 bg-blue-500/20 text-blue-200"
                    : "border-blue-500/20 bg-[#0a1530]/80 text-slate-400"
                }`}
              >
                Grid
              </button>
            </div>

            {/* Zoom Controls */}
            <div className="absolute right-3 top-3 z-20 flex items-center gap-1 rounded-lg border border-blue-500/25 bg-[#0a1530]/90 p-1 backdrop-blur-md">
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.max(1, Number((z - 0.2).toFixed(2))))
                }
                className="rounded px-2 py-0.5 text-xs font-bold text-slate-200 hover:bg-blue-500/20"
                aria-label="Zoom out map"
              >
                -
              </button>
              <span className="px-1.5 text-[11px] font-medium text-slate-300">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.min(1.4, Number((z + 0.2).toFixed(2))))
                }
                className="rounded px-2 py-0.5 text-xs font-bold text-slate-200 hover:bg-blue-500/20"
                aria-label="Zoom in map"
              >
                +
              </button>
            </div>

            {/* Tactical SVG Surface */}
            <div
              className="relative h-full w-full transition-transform duration-300 ease-out"
              style={{ transform: `scale(${zoom})` }}
            >
              <svg
                viewBox="0 0 1000 600"
                preserveAspectRatio="none"
                className="h-full w-full"
                aria-hidden="true"
              >
                <defs>
                  <radialGradient id="radarGlow" cx="50%" cy="50%" r="55%">
                    <stop offset="0%" stopColor="#1e3a8a" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#050d21" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <rect width="1000" height="600" fill="url(#radarGlow)" />

                {showGrid && (
                  <g stroke="#1d4ed8" strokeOpacity="0.14" strokeWidth="1">
                    {[100, 200, 300, 400, 500, 600, 700, 800, 900].map((x) => (
                      <line key={`vx-${x}`} x1={x} y1="0" x2={x} y2="600" />
                    ))}
                    {[100, 200, 300, 400, 500].map((y) => (
                      <line key={`hy-${y}`} x1="0" y1={y} x2="1000" y2={y} />
                    ))}
                  </g>
                )}

                <path
                  d="M0,140 C180,110 260,190 420,175 C570,160 660,90 830,130 L1000,110"
                  fill="none"
                  stroke="#38bdf8"
                  strokeOpacity="0.15"
                  strokeWidth="2"
                  strokeDasharray="6 6"
                />
                <path
                  d="M90,40 C210,160 250,280 360,335 C475,390 550,350 710,415 C810,455 890,510 960,570"
                  fill="none"
                  stroke="#0ea5e9"
                  strokeOpacity="0.35"
                  strokeWidth="12"
                  strokeLinecap="round"
                />
                <path
                  d="M90,40 C210,160 250,280 360,335 C475,390 550,350 710,415 C810,455 890,510 960,570"
                  fill="none"
                  stroke="#7dd3fc"
                  strokeOpacity="0.45"
                  strokeWidth="2"
                />
                <path
                  d="M780,0 C745,140 805,220 765,330 C735,415 820,495 860,600 L1000,600 L1000,0 Z"
                  fill="#0c4a6e"
                  fillOpacity="0.22"
                  stroke="#38bdf8"
                  strokeOpacity="0.32"
                  strokeWidth="2"
                />

                <text x="115" y="95" fill="#64748b" fontSize="14" fontWeight="600">
                  HIGHLAND SECTOR
                </text>
                <text x="370" y="455" fill="#64748b" fontSize="14" fontWeight="600">
                  METRO BASIN
                </text>
                <text x="775" y="255" fill="#64748b" fontSize="14" fontWeight="600">
                  COASTAL ZONE
                </text>
              </svg>

              {/* Rescue Teams & Emergency Services Overlay (SQLite) */}
              {visibleUnits.map((unit) => {
                const isTeam = unit.category === "team";
                const isHosp = unit.category === "hospital";
                const isUnitSelected = selectedUnit?.id === unit.id;
                const UnitIcon = isTeam
                  ? FlameIcon
                  : isHosp
                  ? HospitalIcon
                  : TruckIcon;

                return (
                  <button
                    key={unit.id}
                    type="button"
                    onClick={() => setSelectedUnitId(unit.id)}
                    style={{ left: `${unit.x}%`, top: `${unit.y}%` }}
                    title={`${unit.label} (${unit.status})`}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 z-10 flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold shadow-md transition hover:scale-105 ${
                      isTeam
                        ? "border-amber-400/50 bg-[#231907]/90 text-amber-200"
                        : "border-emerald-400/50 bg-[#06241f]/90 text-emerald-200"
                    } ${isUnitSelected ? "ring-2 ring-white" : ""}`}
                  >
                    <UnitIcon className="h-3 w-3 shrink-0" />
                    <span className="hidden sm:inline">{unit.kind}</span>
                  </button>
                );
              })}

              {/* Affected Zone & Hazard Markers */}
              {markers.map((marker) => {
                const style =
                  SEVERITY_STYLE[marker.severity] || SEVERITY_STYLE.Moderate;
                const Icon = getHazardIcon(marker.type);
                const isSelected = !selectedUnit && selectedMarker?.id === marker.id;

                return (
                  <div
                    key={marker.id}
                    style={{ left: `${marker.x}%`, top: `${marker.y}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2"
                  >
                    {showAffectedZones && (
                      <span
                        aria-hidden="true"
                        style={{
                          width: `${(marker.radius || 11) * 5}px`,
                          height: `${(marker.radius || 11) * 5}px`,
                        }}
                        className={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border ${
                          style.ring
                        } ${marker.severity === "Critical" ? "animate-pulse" : ""}`}
                      />
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUnitId(null);
                        onSelectMarker(marker.id);
                      }}
                      aria-label={`Inspect ${marker.title}`}
                      className={`relative z-10 flex h-9 w-9 items-center justify-center rounded-full border-2 text-white shadow-lg transition-transform duration-200 hover:scale-110 ${
                        isSelected
                          ? "scale-115 border-white ring-4 ring-cyan-400/40"
                          : "border-slate-900"
                      } ${style.dot}`}
                    >
                      <Icon className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Bottom Legend */}
            <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-500/20 bg-[#071128]/90 px-3 py-2 text-[11px] text-slate-300 backdrop-blur-md">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                  Critical Zone
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  High / Rescue Team
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  Emergency Service
                </span>
              </div>
              <span className="text-slate-400">
                {markers.length} zone(s) • {visibleUnits.length} unit(s)
              </span>
            </div>
          </div>
        </div>

        {/* Selected Zone / Unit Inspector */}
        <div className="lg:col-span-4">
          {selectedUnit ? (
            <div className="flex h-full flex-col justify-between rounded-2xl border border-emerald-500/25 bg-[#0b1736] p-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
                    {selectedUnit.kind} • SQLite
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedUnitId(null)}
                    className="text-xs text-slate-400 hover:text-white"
                  >
                    Back to Hazard
                  </button>
                </div>
                <h3 className="text-lg font-bold text-white">
                  {selectedUnit.label}
                </h3>
                <p className="text-xs text-slate-300">
                  Region: <strong>{selectedUnit.region}</strong> • Status:{" "}
                  <strong className="text-emerald-300">
                    {selectedUnit.status}
                  </strong>
                </p>
                <p className="text-sm text-slate-300">{selectedUnit.detail}</p>
              </div>
              <div className="mt-5 flex gap-2">
                <Link
                  href="/services"
                  className="inline-flex flex-1 items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/25"
                >
                  Manage in Services Hub
                </Link>
              </div>
            </div>
          ) : selectedMarker ? (
            <div className="flex h-full flex-col justify-between rounded-2xl border border-blue-500/20 bg-[#0b1736] p-5">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                      (SEVERITY_STYLE[selectedMarker.severity] ||
                        SEVERITY_STYLE.Moderate).badge
                    }`}
                  >
                    {selectedMarker.severity} • {selectedMarker.type}
                  </span>
                  {selectedMarker.source && (
                    <span className="text-xs font-medium text-cyan-300">
                      {selectedMarker.source}
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="text-lg font-bold text-white">
                    {selectedMarker.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    {selectedMarker.coordinates} • {selectedMarker.status}
                  </p>
                </div>

                <p className="text-sm leading-relaxed text-slate-300">
                  {selectedMarker.summary}
                </p>

                {selectedMarker.affectedEstimate && (
                  <div className="rounded-xl border border-blue-500/15 bg-[#071026] p-3 text-xs">
                    <span className="text-slate-400">Impact / Scope: </span>
                    <span className="font-semibold text-slate-100">
                      {selectedMarker.affectedEstimate}
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                <a
                  href="#services"
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-blue-400/30 bg-blue-500/15 px-3 py-2 text-xs font-semibold text-blue-100 transition hover:bg-blue-500/25"
                >
                  <NavigationIcon className="h-3.5 w-3.5" />
                  Nearest Services
                </a>
                <button
                  type="button"
                  onClick={onOpenSos}
                  className="inline-flex flex-1 items-center justify-center rounded-xl bg-rose-600/90 px-3 py-2 text-xs font-semibold text-white transition hover:bg-rose-500"
                >
                  Send SOS Alert
                </button>
              </div>
            </div>
          ) : (
            <div className="flex h-full items-center justify-center rounded-2xl border border-blue-500/20 bg-[#0b1736] p-6 text-center text-sm text-slate-400">
              No affected zones match the current region and hazard filter.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
