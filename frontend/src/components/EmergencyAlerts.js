"use client";

import { useState } from "react";
import { BellIcon, CheckCircleIcon, ShieldAlertIcon } from "./Icons";

const SEVERITY_BADGE = {
  Critical: "border-rose-500/40 bg-rose-500/15 text-rose-300",
  High: "border-amber-500/40 bg-amber-500/15 text-amber-200",
  Moderate: "border-cyan-500/40 bg-cyan-500/15 text-cyan-200",
  Low: "border-emerald-500/35 bg-emerald-500/15 text-emerald-200",
};

const BORDER_ACCENT = {
  Critical: "border-l-rose-500",
  High: "border-l-amber-400",
  Moderate: "border-l-cyan-400",
  Low: "border-l-emerald-400",
};

export default function EmergencyAlerts({
  alerts = [],
  notifications = null,
  onToggleAcknowledge,
}) {
  const [severityFilter, setSeverityFilter] = useState("All");
  const [expandedId, setExpandedId] = useState(null);

  const filteredAlerts =
    severityFilter === "All"
      ? alerts
      : alerts.filter((a) => a.severity === severityFilter);

  return (
    <section
      id="alerts"
      className="rounded-3xl border border-blue-500/20 bg-[#09142e]/90 p-5 shadow-xl shadow-black/25 sm:p-6"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-blue-500/15 pb-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <BellIcon className="h-5 w-5 text-rose-400" />
            <h2 className="text-xl font-bold text-white sm:text-2xl">
              Emergency Alerts &amp; Notifications
            </h2>
            <span className="rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-medium text-rose-200">
              {notifications
                ? `${notifications.unread_count} Unread • SQLite`
                : "SQLite Live Feed"}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Real-time SQLite hazard advisories with safety protocols and
            per-user acknowledgement tracking.
          </p>
        </div>

        {/* Severity Filter Pills */}
        <div className="flex flex-wrap gap-1.5">
          {["All", "Critical", "High", "Moderate"].map((level) => {
            const active = severityFilter === level;
            return (
              <button
                key={level}
                type="button"
                onClick={() => setSeverityFilter(level)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-blue-600 text-white shadow-md shadow-blue-600/25"
                    : "border border-blue-500/20 bg-[#0d1b3e] text-slate-300 hover:border-blue-400/40 hover:text-white"
                }`}
              >
                {level}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Notifications Strip */}
      {notifications?.items?.length > 0 && (
        <div className="mt-4 rounded-2xl border border-blue-500/15 bg-[#071026] p-3.5">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-bold uppercase tracking-wider text-slate-300">
              Recent Live Notifications
            </span>
            <span className="text-slate-400">
              {notifications.pending_rescue_requests} pending SOS / rescue
              request(s)
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {notifications.items.slice(0, 5).map((n) => (
              <span
                key={n.id}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/20 bg-[#0b1736] px-2.5 py-1 text-[11px] text-slate-200"
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    n.severity === "Critical"
                      ? "bg-rose-500"
                      : n.severity === "High"
                      ? "bg-amber-400"
                      : "bg-cyan-400"
                  }`}
                />
                <strong className="text-cyan-300">{n.kind}:</strong>
                <span className="max-w-[240px] truncate">{n.title}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Alert Cards */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {filteredAlerts.map((alert) => {
          const isAck = Boolean(alert.acknowledged);
          const isExpanded = expandedId === alert.id;

          return (
            <article
              key={alert.id}
              className={`rounded-2xl border border-blue-500/15 border-l-4 bg-[#0b1736] p-4 transition hover:border-blue-400/30 ${
                BORDER_ACCENT[alert.severity] || "border-l-blue-500"
              } ${isAck ? "opacity-75" : ""}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      SEVERITY_BADGE[alert.severity] || SEVERITY_BADGE.Moderate
                    }`}
                  >
                    <ShieldAlertIcon className="h-3 w-3" />
                    {alert.severity}
                  </span>
                  <span className="rounded-full bg-slate-800/90 px-2.5 py-0.5 text-[11px] text-slate-300">
                    {alert.region}
                  </span>
                  <span className="rounded-full border border-blue-500/25 px-2 py-0.5 text-[10px] text-blue-200">
                    {alert.status}
                  </span>
                </div>
                <span className="text-xs text-slate-400">
                  {alert.updated_at || alert.created_at}
                </span>
              </div>

              <h3 className="mt-3 text-base font-bold text-white">
                {alert.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                {alert.summary}
              </p>

              {/* Action Row */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-blue-500/10 pt-3">
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : alert.id)}
                  className="text-xs font-semibold text-cyan-300 transition hover:text-cyan-200"
                >
                  {isExpanded ? "Hide Safety Protocol" : "View Safety Protocol"}
                </button>

                <button
                  type="button"
                  onClick={() => onToggleAcknowledge?.(alert.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    isAck
                      ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                      : "border border-blue-400/30 bg-blue-500/15 text-blue-200 hover:bg-blue-500/25"
                  }`}
                >
                  <CheckCircleIcon className="h-3.5 w-3.5" />
                  {isAck ? "Acknowledged" : "Acknowledge"}
                </button>
              </div>

              {isExpanded && (
                <div className="mt-3 rounded-xl border border-blue-500/15 bg-[#071026] p-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Recommended Safety Steps
                  </p>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-200">
                    {(alert.instructions || []).map((step, index) => (
                      <li key={index} className="flex items-start gap-2">
                        <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </article>
          );
        })}

        {filteredAlerts.length === 0 && (
          <div className="col-span-full rounded-2xl border border-blue-500/15 bg-[#0b1736] p-6 text-center text-sm text-slate-400">
            No SQLite alerts match the selected region and severity filter.
          </div>
        )}
      </div>
    </section>
  );
}
