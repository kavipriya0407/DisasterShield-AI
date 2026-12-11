"use client";

import { useCallback, useEffect, useState } from "react";
import {
  fetchRescueMissions,
  fetchRescueTeams,
  updateMissionStatus,
} from "@/lib/rescueApi";
import { SearchIcon } from "../Icons";

const NEXT = { Accepted: "In Progress", "In Progress": "Completed" };
const STC = {
  Accepted: "border-cyan-400/35 bg-cyan-500/15 text-cyan-200",
  "In Progress": "border-emerald-400/40 bg-emerald-500/15 text-emerald-200",
  Completed: "border-slate-500/40 bg-slate-500/15 text-slate-200",
};

export default function RescueMissionsSection({ onMutated }) {
  const [items, setItems] = useState([]);
  const [teams, setTeams] = useState([]);
  const [filter, setFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [editingMission, setEditingMission] = useState(null);

  const fetchList = useCallback(
    () =>
      fetchRescueMissions({
        status_filter: filter,
        q: searchQuery.trim(),
      }),
    [filter, searchQuery]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [msnData, teamData] = await Promise.all([
        fetchList(),
        fetchRescueTeams(),
      ]);
      setItems(msnData);
      setTeams(teamData);
    } catch (e) {
      setError(e?.message || "Failed to load missions.");
    } finally {
      setLoading(false);
    }
  }, [fetchList]);

  useEffect(() => {
    let active = true;
    Promise.all([fetchList(), fetchRescueTeams()])
      .then(([msnData, teamData]) => {
        if (!active) return;
        setItems(msnData);
        setTeams(teamData);
        setError("");
      })
      .catch((e) => {
        if (active) setError(e?.message || "Failed to load missions.");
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
      await updateMissionStatus(item.id, { status: next });
      setFeedback(`Mission ${item.mission_code} updated to ${next}.`);
      await load();
      onMutated?.();
    } catch (e) {
      setError(e?.message || "Failed to update mission status.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveAssignment(e) {
    e.preventDefault();
    if (!editingMission) return;
    setBusyId(editingMission.id);
    setError("");
    setFeedback("");
    try {
      const payload = { notes: editingMission.notes || "" };
      if (editingMission.assigned_team_id) {
        payload.assigned_team_id = Number(editingMission.assigned_team_id);
      }
      await updateMissionStatus(editingMission.id, payload);
      setFeedback(`Saved team assignment & notes for ${editingMission.mission_code}.`);
      setEditingMission(null);
      await load();
      onMutated?.();
    } catch (err) {
      setError(err?.message || "Failed to update mission details.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-emerald-500/20 bg-[#09142e]/90 p-4">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search missions by code, title, location, or assigned team..."
            className="w-full rounded-xl border border-emerald-500/25 bg-[#060d20] py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-400"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {["all", "Accepted", "In Progress", "Completed"].map((s) => (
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
            {s === "all" ? "All Missions" : s}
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

      {editingMission && (
        <form
          onSubmit={handleSaveAssignment}
          className="grid grid-cols-1 gap-4 rounded-2xl border border-emerald-400/35 bg-[#08122b] p-5 sm:grid-cols-2"
        >
          <div className="flex items-center justify-between sm:col-span-2">
            <h3 className="text-sm font-bold text-white">
              Dispatch Team &amp; Notes • {editingMission.mission_code}
            </h3>
            <button
              type="button"
              onClick={() => setEditingMission(null)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Close
            </button>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Assigned Rescue Team
            </label>
            <select
              value={editingMission.assigned_team_id || ""}
              onChange={(e) =>
                setEditingMission((p) => ({
                  ...p,
                  assigned_team_id: e.target.value,
                }))
              }
              className="w-full rounded-xl border border-emerald-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
            >
              <option value="">Select Rescue Team...</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.team_code} • {t.name} ({t.availability})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Mission Field Notes
            </label>
            <input
              type="text"
              value={editingMission.notes || ""}
              onChange={(e) =>
                setEditingMission((p) => ({ ...p, notes: e.target.value }))
              }
              placeholder="Staging route, boat count, medical triage notes..."
              className="w-full rounded-xl border border-emerald-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
            />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button
              type="button"
              onClick={() => setEditingMission(null)}
              className="rounded-xl border border-emerald-500/25 px-4 py-2 text-xs font-semibold text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyId === editingMission.id}
              className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2 text-xs font-bold text-white"
            >
              Save Mission Details
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-slate-400">Loading your missions...</p>
      ) : items.length === 0 ? (
        <p className="rounded-2xl border border-slate-700/40 bg-[#09142e]/90 p-6 text-center text-sm text-slate-400">
          No missions assigned to you yet. Accept a rescue request to create a
          mission.
        </p>
      ) : (
        <div className="space-y-3">
          {items.map((it) => (
            <article
              key={it.id}
              className="rounded-2xl border border-emerald-500/20 bg-[#09142e]/90 p-5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-200">
                  {it.mission_code}
                </span>
                <h3 className="text-base font-bold text-white">{it.title}</h3>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                    STC[it.status] || STC.Accepted
                  }`}
                >
                  {it.status}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {it.location} • {it.region}
                {it.assigned_team_name ? ` • Team: ${it.assigned_team_name}` : ""}
                {it.started_at ? ` • Started ${it.started_at}` : ""}
                {it.completed_at ? ` • Completed ${it.completed_at}` : ""}
              </p>
              {it.notes && (
                <p className="mt-1.5 text-sm text-slate-300">{it.notes}</p>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                {NEXT[it.status] && (
                  <button
                    type="button"
                    disabled={busyId === it.id}
                    onClick={() => advance(it)}
                    className="rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-emerald-700/30 transition hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50"
                  >
                    {busyId === it.id
                      ? "Updating..."
                      : `Mark ${NEXT[it.status]}`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setEditingMission({
                      id: it.id,
                      mission_code: it.mission_code,
                      assigned_team_id: it.assigned_team_id || "",
                      notes: it.notes || "",
                    })
                  }
                  className="rounded-lg border border-emerald-400/30 bg-[#071026] px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/15"
                >
                  Assign Team / Notes
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
