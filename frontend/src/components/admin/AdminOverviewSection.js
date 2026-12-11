"use client";

import {
  ActivityIcon,
  BellIcon,
  FlameIcon,
  HospitalIcon,
  LayersIcon,
  ShieldCheckIcon,
  TruckIcon,
  UsersIcon,
} from "../Icons";

export default function AdminOverviewSection({ overview, loading, onNavigate }) {
  if (loading && !overview) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="h-32 animate-pulse rounded-2xl border border-violet-500/15 bg-[#09142e]/80"
          />
        ))}
      </div>
    );
  }

  if (!overview) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-200">
        Unable to load real-time SQLite overview statistics.
      </div>
    );
  }

  const kpiCards = [
    {
      id: "users",
      label: "Registered Users",
      value: overview.users.total,
      sub: `${overview.users.active} active • ${overview.users.admins} ADMIN`,
      icon: UsersIcon,
      accent: "text-violet-300 border-violet-500/30 bg-violet-500/15",
    },
    {
      id: "authorities",
      label: "Rescue Authorities",
      value: overview.users.authorities,
      sub: `${overview.users.responders} field responders`,
      icon: ShieldCheckIcon,
      accent: "text-indigo-300 border-indigo-500/30 bg-indigo-500/15",
    },
    {
      id: "ambulances",
      label: "Ambulances Ready",
      value: `${overview.ambulances.available}/${overview.ambulances.total}`,
      sub: `${overview.ambulances.deployed} deployed • ${overview.ambulances.maintenance} maintenance`,
      icon: TruckIcon,
      accent: "text-cyan-300 border-cyan-500/30 bg-cyan-500/15",
    },
    {
      id: "hospitals",
      label: "Hospital Beds & ICU",
      value: `${overview.hospitals.available_beds}/${overview.hospitals.total_beds}`,
      sub: `${overview.hospitals.icu_available}/${overview.hospitals.icu_total} ICU across ${overview.hospitals.total} hospitals`,
      icon: HospitalIcon,
      accent: "text-emerald-300 border-emerald-500/30 bg-emerald-500/15",
    },
    {
      id: "fire-teams",
      label: "Fire & Rescue Teams",
      value: `${overview.fire_teams.ready}/${overview.fire_teams.total}`,
      sub: `${overview.fire_teams.deployed} deployed • ${overview.fire_teams.total_members} personnel`,
      icon: FlameIcon,
      accent: "text-amber-300 border-amber-500/30 bg-amber-500/15",
    },
    {
      id: "alerts",
      label: "Active Alerts",
      value: overview.alerts.active,
      sub: `${overview.alerts.critical} critical • ${overview.alerts.total} total in SQLite`,
      icon: BellIcon,
      accent: "text-rose-300 border-rose-500/30 bg-rose-500/15",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Real-time KPI Grid */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onNavigate(card.id)}
              className="group rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-5 text-left transition hover:-translate-y-0.5 hover:border-violet-400/50 hover:shadow-lg hover:shadow-violet-950/40"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {card.label}
                </span>
                <span
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border ${card.accent}`}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-bold text-white">{card.value}</p>
              <p className="mt-1.5 text-xs text-slate-400 group-hover:text-slate-300">
                {card.sub}
              </p>
            </button>
          );
        })}
      </section>

      {/* Resource Summary Strip */}
      <section className="rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-500/30 bg-violet-500/15 text-violet-300">
              <LayersIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                Emergency Resource Stockpile (SQLite)
              </h2>
              <p className="text-xs text-slate-400">
                {overview.resources.total_items} resource lines •{" "}
                {overview.resources.remaining_units} of{" "}
                {overview.resources.total_units} units unallocated •{" "}
                {overview.resources.constrained_items} constrained items
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate("resources")}
            className="rounded-xl border border-violet-400/35 bg-violet-500/15 px-4 py-2 text-xs font-semibold text-violet-200 transition hover:bg-violet-500/25"
          >
            Manage Resources &rarr;
          </button>
        </div>
      </section>

      {/* Regional Breakdown + Recent Activity */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-5 xl:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-white">
                Regional Readiness Matrix
              </h2>
              <p className="text-xs text-slate-400">
                Live counts aggregated directly from SQLite tables
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("reports")}
              className="text-xs font-semibold text-violet-300 hover:text-violet-200"
            >
              Full Reports &rarr;
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead>
                <tr className="border-b border-violet-500/20 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 pr-3">Region</th>
                  <th className="py-2.5 px-2">Authorities</th>
                  <th className="py-2.5 px-2">Ambulances</th>
                  <th className="py-2.5 px-2">Avail. Beds</th>
                  <th className="py-2.5 px-2">Fire Teams</th>
                  <th className="py-2.5 px-2">Resources</th>
                  <th className="py-2.5 pl-2">Open Alerts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-violet-500/10">
                {overview.regional_breakdown.map((row) => (
                  <tr key={row.region} className="text-slate-200">
                    <td className="py-3 pr-3 font-semibold text-white">
                      {row.region}
                    </td>
                    <td className="py-3 px-2">{row.authorities}</td>
                    <td className="py-3 px-2">{row.ambulances}</td>
                    <td className="py-3 px-2 text-emerald-300 font-medium">
                      {row.available_beds}
                    </td>
                    <td className="py-3 px-2">{row.fire_teams}</td>
                    <td className="py-3 px-2">{row.resources}</td>
                    <td className="py-3 pl-2">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          row.active_alerts > 0
                            ? "bg-rose-500/20 text-rose-300"
                            : "bg-emerald-500/15 text-emerald-300"
                        }`}
                      >
                        {row.active_alerts}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-5 xl:col-span-5">
          <div className="mb-4 flex items-center gap-2">
            <ActivityIcon className="h-4 w-4 text-violet-400" />
            <h2 className="text-base font-bold text-white">
              Recent SQLite Records
            </h2>
          </div>

          <div className="space-y-2.5">
            {overview.recent_activity.map((item, idx) => (
              <div
                key={`${item.category}-${item.id}-${idx}`}
                className="flex items-start justify-between gap-3 rounded-xl border border-violet-500/15 bg-[#071026] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-violet-200">
                      {item.category}
                    </span>
                    <span className="truncate text-xs font-semibold text-white">
                      {item.label}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-slate-400">
                    {item.detail} • {item.region}
                  </p>
                </div>
                <span className="shrink-0 text-[10px] text-slate-500">
                  {item.ts ? item.ts.replace(" UTC", "") : ""}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
