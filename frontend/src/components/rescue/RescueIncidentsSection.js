"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchAssignedIncidents, updateIncidentStatus } from "@/lib/rescueApi";
import { SearchIcon } from "../Icons";

const SEV = {
  Critical: "border-rose-400/40 bg-rose-500/15 text-rose-200",
  High: "border-amber-400/40 bg-amber-500/15 text-amber-200",
  Moderate: "border-cyan-400/35 bg-cyan-500/15 text-cyan-200",
  Low: "border-emerald-400/35 bg-emerald-500/15 text-emerald-200",
};

const STATUS_BADGE = {
  Active: "border-rose-400/40 bg-rose-500/15 text-rose-200",
  Monitoring: "border-amber-400/40 bg-amber-500/15 text-amber-200",
  Resolved: "border-emerald-400/35 bg-emerald-500/15 text-emerald-200",
};

export default function RescueIncidentsSection({ onMutated }) {
  const [items, setItems] = useState([]);
  const [severityFilter, setSeverityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const fetchList = useCallback(
    () =>
      fetchAssignedIncidents({
        severity: severityFilter,
        status_filter: statusFilter,
        q: searchQuery.trim(),
      }),
    [severityFilter, statusFilter, searchQuery]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setItems(await fetchList());
    } catch (e) {
      setError(e?.message || "Failed to load assigned incidents.");
    } finally {
      setLoading(false);
    }
  }, [fetchList]);

  useEffect(() => {
    let active = true;
    fetchList()
      .then((data) => {
        if (active) {
          setItems(data);
          setError("");
        }
      })
      .catch((e) => {
        if (active) setError(e?.message || "Failed to load assigned incidents.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchList]);

  async function handleStatusChange(item, nextStatus) {
    setBusyId(item.id);
    setError("");
    setFeedback("");
    try {
      await updateIncidentStatus(item.id, nextStatus);
      setFeedback(`Incident "${item.title}" updated to ${nextStatus}.`);
      await load();
      onMutated?.();
    } catch (e) {
      setError(e?.message || "Failed to update incident status.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-emerald-500/20 bg-[#09142e]/90 p-4 sm:grid-cols-3">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search assigned incidents..."
            className="w-full rounded-xl border border-emerald-500/25 bg-[#060d20] py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-400"
          />
        </div>

        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          aria-label="Filter incidents by severity"
          className="rounded-xl border border-emerald-500/25 bg-[#060d20] px-3 py-2 text-xs text-slate-200 outline-none focus:border-emerald-400"
        >
          <option value="all">All Severities</option>
          {["Critical", "High", "Moderate", "Low"].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter incidents by status"
          className="rounded-xl border border-emerald-500/25 bg-[#060d20] px-3 py-2 text-xs text-slate-200 outline-none focus:border-emerald-400"
        >
          <option value="all">All Statuses</option>
          {["Active", "Monitoring", "Resolved"].map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-400">
          {items.length} incident(s) in your region
        </p>
        <button
          type="button"
          onClick={load}
          className="rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/25"
        >
          Refresh
        </button>
      </div>

      {feedback && (
        <p className="rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-4 py-2.5 text-xs text-emerald-200">
          {feedback}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-xs text-rose-200"
        >
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-slate-400">Loading assigned incidents...</p>
      ) : !error && items.length === 0 ? (
        <p className="rounded-2xl border border-slate-700/40 bg-[#09142e]/90 p-6 text-center text-sm text-slate-400">
          No assigned incidents match the current filter.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {items.map((it) => (
            <article
              key={it.id}
              className="flex flex-col justify-between rounded-2xl border border-emerald-500/20 bg-[#09142e]/90 p-5"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-white">{it.title}</h3>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                      SEV[it.severity] || SEV.Low
                    }`}
                  >
                    {it.severity}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                      STATUS_BADGE[it.status] || STATUS_BADGE.Active
                    }`}
                  >
                    {it.status}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-300">{it.summary}</p>
                <p className="mt-2 text-xs text-slate-500">
                  {it.region} • Updated {it.updated_at || it.created_at}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap gap-2 border-t border-emerald-500/15 pt-3">
                {["Active", "Monitoring", "Resolved"].map((st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={busyId === it.id || it.status === st}
                    onClick={() => handleStatusChange(it, st)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                      it.status === st
                        ? "border-emerald-400/50 bg-emerald-500/25 text-emerald-100"
                        : "border-slate-600/50 bg-[#071026] text-slate-300 hover:border-emerald-400/40 hover:text-white"
                    } disabled:opacity-50`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
