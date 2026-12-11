"use client";

export default function RescueOverviewSection({
  overview,
  loading,
  onNavigate,
}) {
  if (loading && !overview) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="h-28 animate-pulse rounded-2xl border border-emerald-500/15 bg-[#09142e]/80"
          />
        ))}
      </div>
    );
  }

  if (!overview) {
    return (
      <p className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-300">
        Rescue overview unavailable. Check backend connection.
      </p>
    );
  }

  const cards = [
    {
      label: "Assigned Incidents",
      value: overview.incidents?.total ?? 0,
      sub: `${overview.incidents?.active ?? 0} active • ${overview.incidents?.critical ?? 0} critical`,
      target: "incidents",
    },
    {
      label: "Pending Requests",
      value: overview.requests?.pending ?? 0,
      sub: `${overview.requests?.total ?? 0} total requests in region`,
      target: "requests",
    },
    {
      label: "Active Missions",
      value: overview.missions?.active ?? 0,
      sub: `${overview.missions?.completed ?? 0} completed missions`,
      target: "missions",
    },
    {
      label: "Rescue Teams",
      value: overview.teams?.total ?? 0,
      sub: `${overview.teams?.ready ?? 0} ready • ${overview.teams?.total_members ?? 0} members`,
      target: "teams",
    },
    {
      label: "Ambulances",
      value: `${overview.ambulances?.available ?? 0}/${overview.ambulances?.total ?? 0}`,
      sub: `${overview.ambulances?.deployed ?? 0} deployed in region`,
      target: "ambulances",
    },
    {
      label: "Hospital Beds & ICU",
      value: overview.hospitals?.available_beds ?? 0,
      sub: `${overview.hospitals?.icu_available ?? 0} ICU beds available`,
      target: "hospitals",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-400">
          Operational Scope:{" "}
          <span className="font-semibold text-emerald-300">
            {overview.user_region || "All Regions"}
          </span>
        </p>
        <button
          type="button"
          onClick={() => onNavigate?.("resources")}
          className="text-xs font-semibold text-emerald-300 hover:text-emerald-200"
        >
          Resources: {overview.resources?.remaining_units ?? 0}/
          {overview.resources?.total_units ?? 0} units free &rarr;
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <button
            key={c.label}
            type="button"
            onClick={() => onNavigate?.(c.target)}
            className="rounded-2xl border border-emerald-500/25 bg-[#09142e]/90 p-5 text-left shadow-lg transition hover:-translate-y-0.5 hover:border-emerald-400/50"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300/80">
              {c.label}
            </p>
            <p className="mt-2 text-3xl font-bold text-white">{c.value}</p>
            <p className="mt-1 text-xs text-slate-400">{c.sub}</p>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-amber-500/25 bg-[#09142e]/90 p-4">
          <p className="text-xs text-slate-400">Pending Requests</p>
          <p className="mt-1 text-xl font-bold text-amber-200">
            {overview.requests?.pending ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-cyan-500/25 bg-[#09142e]/90 p-4">
          <p className="text-xs text-slate-400">Accepted Requests</p>
          <p className="mt-1 text-xl font-bold text-cyan-200">
            {overview.requests?.accepted ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-500/25 bg-[#09142e]/90 p-4">
          <p className="text-xs text-slate-400">In Progress</p>
          <p className="mt-1 text-xl font-bold text-emerald-200">
            {overview.requests?.in_progress ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-700/40 bg-[#09142e]/90 p-4">
          <p className="text-xs text-slate-400">Completed Requests</p>
          <p className="mt-1 text-xl font-bold text-white">
            {overview.requests?.completed ?? 0}
          </p>
        </div>
      </div>
    </div>
  );
}
