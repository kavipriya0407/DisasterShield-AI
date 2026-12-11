"use client";

import { useCallback, useEffect, useState } from "react";
import {
  createRescueRequest,
  fetchRescueRequests,
  fetchRescueTeams,
  updateRequestStatus,
} from "@/lib/rescueApi";
import { PlusIcon, SearchIcon } from "../Icons";

const FLOW = ["Pending", "Accepted", "In Progress", "Completed"];
const NEXT = {
  Pending: "Accepted",
  Accepted: "In Progress",
  "In Progress": "Completed",
};
const STC = {
  Pending: "border-amber-400/40 bg-amber-500/15 text-amber-200",
  Accepted: "border-cyan-400/35 bg-cyan-500/15 text-cyan-200",
  "In Progress": "border-emerald-400/40 bg-emerald-500/15 text-emerald-200",
  Completed: "border-slate-500/40 bg-slate-500/15 text-slate-200",
};

export default function RescueRequestsSection({ userRegion, onMutated }) {
  const [items, setItems] = useState([]);
  const [teams, setTeams] = useState([]);
  const [selectedTeamByReq, setSelectedTeamByReq] = useState({});
  const [filter, setFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    title: "",
    description: "",
    location: "",
    severity: "High",
    priority: "High",
    affected_people: 10,
    requested_by: "Field Dispatch",
  });

  const fetchList = useCallback(
    () =>
      fetchRescueRequests({
        status_filter: filter,
        q: searchQuery.trim(),
      }),
    [filter, searchQuery]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [reqData, teamData] = await Promise.all([
        fetchList(),
        fetchRescueTeams(),
      ]);
      setItems(reqData);
      setTeams(teamData);
    } catch (e) {
      setError(e?.message || "Failed to load rescue requests.");
    } finally {
      setLoading(false);
    }
  }, [fetchList]);

  useEffect(() => {
    let active = true;
    Promise.all([fetchList(), fetchRescueTeams()])
      .then(([reqData, teamData]) => {
        if (!active) return;
        setItems(reqData);
        setTeams(teamData);
        setError("");
      })
      .catch((e) => {
        if (active) setError(e?.message || "Failed to load rescue requests.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchList]);

  async function advance(item) {
    const next = NEXT[item.status];
    if (!next) return;
    setBusyId(item.id);
    setError("");
    setFeedback("");
    try {
      const chosenTeamId = selectedTeamByReq[item.id];
      const payload = { status: next };
      if (next === "Accepted" && chosenTeamId) {
        payload.assigned_team_id = Number(chosenTeamId);
      }
      await updateRequestStatus(item.id, payload);
      setFeedback(
        next === "Accepted"
          ? `Accepted "${item.title}" and created a field mission.`
          : `Updated "${item.title}" to ${next}.`
      );
      await load();
      onMutated?.();
    } catch (e) {
      setError(e?.message || "Failed to update status.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateSubmit(e) {
    e.preventDefault();
    setError("");
    setFeedback("");
    try {
      const created = await createRescueRequest({
        ...createForm,
        affected_people: Number(createForm.affected_people),
        region:
          userRegion && userRegion !== "All Regions"
            ? userRegion
            : "Metro Basin",
      });
      setCreateForm({
        title: "",
        description: "",
        location: "",
        severity: "High",
        priority: "High",
        affected_people: 10,
        requested_by: "Field Dispatch",
      });
      setShowCreate(false);
      setFeedback(`Logged rescue request "${created.title}" into SQLite.`);
      await load();
      onMutated?.();
    } catch (e) {
      setError(e?.message || "Failed to log rescue request.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-emerald-500/20 bg-[#09142e]/90 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search rescue requests by title, location, or agency..."
            className="w-full rounded-xl border border-emerald-500/25 bg-[#060d20] py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-400"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((p) => !p)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-emerald-700/30 hover:from-emerald-500 hover:to-teal-500"
        >
          <PlusIcon className="h-4 w-4" />
          {showCreate ? "Close Form" : "Log Rescue Request"}
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreateSubmit}
          className="grid grid-cols-1 gap-4 rounded-2xl border border-emerald-400/30 bg-[#08122b] p-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div className="sm:col-span-2 lg:col-span-3">
            <h3 className="text-sm font-bold text-white">
              Log New Rescue Request ({userRegion || "All Regions"})
            </h3>
          </div>
          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Request Title
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={createForm.title}
              onChange={(e) =>
                setCreateForm((p) => ({ ...p, title: e.target.value }))
              }
              placeholder="Emergency Evacuation — Harbor Block C"
              className="w-full rounded-xl border border-emerald-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Location
            </label>
            <input
              type="text"
              required
              value={createForm.location}
              onChange={(e) =>
                setCreateForm((p) => ({ ...p, location: e.target.value }))
              }
              placeholder="East Pier Sector 2"
              className="w-full rounded-xl border border-emerald-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Severity
            </label>
            <select
              value={createForm.severity}
              onChange={(e) =>
                setCreateForm((p) => ({ ...p, severity: e.target.value }))
              }
              className="w-full rounded-xl border border-emerald-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
            >
              {["Critical", "High", "Moderate", "Low"].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Affected People
            </label>
            <input
              type="number"
              min={0}
              required
              value={createForm.affected_people}
              onChange={(e) =>
                setCreateForm((p) => ({ ...p, affected_people: e.target.value }))
              }
              className="w-full rounded-xl border border-emerald-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Requested By
            </label>
            <input
              type="text"
              required
              value={createForm.requested_by}
              onChange={(e) =>
                setCreateForm((p) => ({ ...p, requested_by: e.target.value }))
              }
              className="w-full rounded-xl border border-emerald-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Description
            </label>
            <textarea
              rows={2}
              required
              minLength={3}
              value={createForm.description}
              onChange={(e) =>
                setCreateForm((p) => ({ ...p, description: e.target.value }))
              }
              placeholder="Situation report and immediate rescue equipment required..."
              className="w-full rounded-xl border border-emerald-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
            />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-3">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-xl border border-emerald-500/25 px-4 py-2 text-xs font-semibold text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2 text-xs font-bold text-white"
            >
              Submit Request
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {["all", ...FLOW].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilter(s)}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
              filter === s
                ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-100"
                : "border-slate-600/50 bg-slate-800/40 text-slate-300"
            }`}
          >
            {s === "all" ? "All Statuses" : s}
          </button>
        ))}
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
        <p className="text-sm text-slate-400">Loading rescue requests...</p>
      ) : items.length === 0 ? (
        <p className="rounded-2xl border border-slate-700/40 bg-[#09142e]/90 p-6 text-center text-sm text-slate-400">
          No rescue requests match this filter.
        </p>
      ) : (
        <div className="space-y-3">
          {items.map((it) => (
            <article
              key={it.id}
              className="rounded-2xl border border-emerald-500/20 bg-[#09142e]/90 p-5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-white">{it.title}</h3>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                    STC[it.status] || STC.Pending
                  }`}
                >
                  {it.status}
                </span>
                <span className="rounded-full border border-rose-400/35 bg-rose-500/10 px-2 py-0.5 text-[11px] text-rose-200">
                  {it.severity} • {it.priority} priority
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-300">{it.description}</p>
              <p className="mt-2 text-xs text-slate-500">
                {it.location} • {it.region} • {it.affected_people} affected •
                Requested by {it.requested_by}
                {it.assigned_authority_name
                  ? ` • Assigned: ${it.assigned_authority_name}`
                  : ""}
              </p>

              {NEXT[it.status] && (
                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  {it.status === "Pending" && teams.length > 0 && (
                    <select
                      value={selectedTeamByReq[it.id] || ""}
                      onChange={(e) =>
                        setSelectedTeamByReq((prev) => ({
                          ...prev,
                          [it.id]: e.target.value,
                        }))
                      }
                      aria-label={`Assign team for ${it.title}`}
                      className="rounded-lg border border-emerald-500/25 bg-[#060d20] px-2.5 py-2 text-xs text-slate-200 outline-none focus:border-emerald-400"
                    >
                      <option value="">Assign Team (optional)</option>
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.team_code} • {t.name} ({t.availability})
                        </option>
                      ))}
                    </select>
                  )}

                  <button
                    type="button"
                    disabled={busyId === it.id}
                    onClick={() => advance(it)}
                    className="rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-emerald-700/30 transition hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50"
                  >
                    {busyId === it.id
                      ? "Updating..."
                      : it.status === "Pending"
                      ? `Accept Request → ${NEXT[it.status]}`
                      : `Mark ${NEXT[it.status]}`}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
