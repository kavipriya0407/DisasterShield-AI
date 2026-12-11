"use client";

import Link from "next/link";
import {
  RadarIcon,
  ShieldAlertIcon,
  SparklesIcon,
  TruckIcon,
} from "./Icons";
import { REGIONS } from "@/data/regions";

const STAT_ICONS = {
  alert: ShieldAlertIcon,
  radar: RadarIcon,
  truck: TruckIcon,
  sparkles: SparklesIcon,
};

const TONE_STYLES = {
  rose: {
    iconWrap: "bg-rose-500/15 text-rose-400 border-rose-500/25",
    badge: "bg-rose-500/15 text-rose-300 border-rose-500/20",
    glow: "hover:border-rose-400/35",
  },
  cyan: {
    iconWrap: "bg-cyan-500/15 text-cyan-300 border-cyan-500/25",
    badge: "bg-cyan-500/15 text-cyan-300 border-cyan-500/20",
    glow: "hover:border-cyan-400/35",
  },
  emerald: {
    iconWrap: "bg-emerald-500/15 text-emerald-300 border-emerald-500/25",
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/20",
    glow: "hover:border-emerald-400/35",
  },
  blue: {
    iconWrap: "bg-blue-500/15 text-blue-300 border-blue-500/25",
    badge: "bg-blue-500/15 text-blue-300 border-blue-500/20",
    glow: "hover:border-blue-400/35",
  },
};

export default function OverviewStats({
  user,
  dashboardStats,
  selectedRegion,
  activeIncidentCount,
  servicesSummary,
  alertsCount,
  highestRisk,
  onOpenSos,
}) {
  const regionName =
    REGIONS.find((r) => r.id === selectedRegion)?.label ||
    dashboardStats?.user_context?.effective_region ||
    "All Regions";
  const roleLabel = String(
    dashboardStats?.user_context?.role || user?.role || "USER"
  ).toUpperCase();
  const userId = dashboardStats?.user_context?.user_id ?? user?.id ?? "--";
  const assignedRegion =
    dashboardStats?.user_context?.assigned_region ||
    user?.region ||
    "All Regions";

  const unitsReady = servicesSummary
    ? (servicesSummary.ambulances?.available || 0) +
      (servicesSummary.fire_teams?.ready || 0)
    : "--";
  const unitsTotal = servicesSummary
    ? (servicesSummary.ambulances?.total || 0) +
      (servicesSummary.fire_teams?.total || 0)
    : "--";

  const stats = [
    {
      id: "incidents",
      label: `Active Alerts (${regionName})`,
      value: String(dashboardStats?.alerts?.active ?? alertsCount ?? 0),
      change: dashboardStats
        ? `${dashboardStats.alerts.unacknowledged_by_user} unread (#${userId})`
        : `${activeIncidentCount ?? 0} map zones`,
      tone: "rose",
      detail: dashboardStats
        ? `${dashboardStats.alerts.critical} critical • ${dashboardStats.alerts.acknowledged_by_user} acknowledged by you • ${dashboardStats.operations.monitoring_incidents} live feeds`
        : "Live SQLite disaster alerts & USGS/EONET feeds",
      icon: "alert",
    },
    {
      id: "role-queue",
      label: dashboardStats?.role_metric?.label || "Operational Queue",
      value: dashboardStats ? String(dashboardStats.role_metric.value) : "--",
      change: `${roleLabel} • ID #${userId}`,
      tone: "cyan",
      detail:
        dashboardStats?.role_metric?.subtext ||
        `Assigned region: ${assignedRegion}`,
      icon: "radar",
    },
    {
      id: "units",
      label: `Emergency Units (${regionName})`,
      value: servicesSummary ? `${unitsReady}/${unitsTotal}` : "--",
      change: servicesSummary
        ? `${servicesSummary.hospitals?.available_beds ?? 0} beds • ${servicesSummary.resources?.remaining_units ?? 0} stock`
        : "SQLite",
      tone: "emerald",
      detail: servicesSummary
        ? `${servicesSummary.hospitals?.icu_available ?? 0} ICU beds across ${servicesSummary.hospitals?.total ?? 0} hospitals`
        : "Ambulances, Fire Rescue & Hospitals in SQLite",
      icon: "truck",
    },
    {
      id: "ml-risk",
      label: "Peak ML Risk Index",
      value: highestRisk ? `${highestRisk.risk_score}/100` : "--",
      change: highestRisk ? highestRisk.risk_level : "NumPy ML",
      tone: "blue",
      detail: highestRisk
        ? `${highestRisk.hazard_type} (${highestRisk.region}) • ${dashboardStats?.operations?.risk_predictions ?? 0} predictions`
        : "Open-Meteo + SQLite ML inference",
      icon: "sparkles",
    },
  ];

  return (
    <section id="overview" className="space-y-6">
      {/* Hero Command Header */}
      <div className="relative overflow-hidden rounded-3xl border border-blue-500/20 bg-gradient-to-br from-[#0b1736] via-[#08122b] to-[#060d1f] p-6 shadow-2xl shadow-blue-950/50 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-cyan-500/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-blue-600/10 blur-3xl"
        />

        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-200">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              Live FastAPI + SQLite + Open-Meteo
              <span className="text-slate-400">|</span>
              <span className="text-cyan-200">
                ID #{userId} • {roleLabel}
              </span>
              <span className="text-slate-400">|</span>
              <span className="text-blue-200">
                Assigned: {assignedRegion} • View: {regionName}
              </span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl lg:text-4xl">
              DisasterShield-AI Command Center
            </h1>
            <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
              Real-time multi-hazard monitoring, Python ML risk prediction,
              interactive disaster mapping, live Open-Meteo weather warnings,
              and SQLite-backed emergency coordination.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href="#map"
              className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:from-blue-500 hover:to-cyan-400"
            >
              Explore Disaster Map
            </a>
            <Link
              href="/monitoring"
              className="inline-flex items-center justify-center rounded-xl border border-blue-400/25 bg-blue-500/10 px-4 py-2.5 text-sm font-semibold text-blue-100 transition hover:bg-blue-500/20"
            >
              Live Monitoring
            </Link>
            <button
              type="button"
              onClick={onOpenSos}
              className="inline-flex items-center justify-center rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-sm font-semibold text-rose-200 transition hover:bg-rose-500/25"
            >
              Send Emergency SOS
            </button>
          </div>
        </div>
      </div>

      {/* 4 Live KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => {
          const Icon = STAT_ICONS[stat.icon] || RadarIcon;
          const style = TONE_STYLES[stat.tone] || TONE_STYLES.blue;

          return (
            <div
              key={stat.id}
              className={`group rounded-2xl border border-blue-500/15 bg-[#09142e]/90 p-5 shadow-lg shadow-black/20 transition-all duration-300 hover:-translate-y-0.5 ${style.glow}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl border ${style.iconWrap}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${style.badge}`}
                >
                  {stat.change}
                </span>
              </div>

              <div className="mt-4">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  {stat.label}
                </p>
                <p className="mt-1 text-3xl font-bold tracking-tight text-white">
                  {stat.value}
                </p>
                <p className="mt-1.5 text-xs text-slate-400">{stat.detail}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
