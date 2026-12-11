"use client";

import { useCallback, useEffect, useState } from "react";
import {
  fetchRescueActivity,
  fetchRescueTeams,
  updateRescueTeamStatus,
} from "@/lib/rescueApi";
import {
  fetchAmbulances,
  fetchHospitals,
  fetchResources,
} from "@/lib/servicesApi";
import { SearchIcon } from "../Icons";

const TITLES = {
  teams: "Rescue Team Status",
  activity: "Live Operations & Team Activity",
  ambulances: "Regional Ambulances",
  hospitals: "Regional Hospitals & ICU",
  resources: "Emergency Resources",
};

const AVAIL_BADGE = {
  Available: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200",
  Deployed: "border-cyan-400/40 bg-cyan-500/15 text-cyan-200",
  Standby: "border-indigo-400/35 bg-indigo-500/15 text-indigo-200",
  Maintenance: "border-slate-500/40 bg-slate-500/15 text-slate-300",
  "High Load": "border-amber-400/40 bg-amber-500/15 text-amber-200",
  "Low Stock": "border-amber-400/40 bg-amber-500/15 text-amber-200",
  "Fully Allocated": "border-rose-400/40 bg-rose-500/15 text-rose-200",
};

export default function RescueTeamsSection({
  mode = "teams",
  userRegion,
  onMutated,
}) {
  const [items, setItems] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [availFilter, setAvailFilter] = useState("all");
  const [scopeAllRegions, setScopeAllRegions] = useState(false);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [editingTeam, setEditingTeam] = useState(null);

  const effectiveRegion =
    scopeAllRegions || !userRegion || userRegion === "All Regions"
      ? "all"
      : userRegion;

  const fetchData = useCallback(async () => {
    if (mode === "activity") {
      return fetchRescueActivity();
    }
    if (mode === "teams") {
      return fetchRescueTeams({
        availability: availFilter,
        q: searchQuery.trim(),
      });
    }
    const filters = {
      region: effectiveRegion,
      availability: availFilter,
      q: searchQuery.trim(),
    };
    if (mode === "ambulances") return fetchAmbulances(filters);
    if (mode === "hospitals") return fetchHospitals(filters);
    return fetchResources(filters);
  }, [mode, effectiveRegion, availFilter, searchQuery]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchData();
      setItems(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(e?.message || "Failed to load data.");
    } finally {
      setLoading(false);
    }
  }, [fetchData]);

  useEffect(() => {
    let active = true;
    fetchData()
      .then((data) => {
        if (active) {
          setItems(Array.isArray(data) ? data : []);
          setError("");
        }
      })
      .catch((e) => {
        if (active) setError(e?.message || "Failed to load data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchData]);

  async function handleSaveTeam(e) {
    e.preventDefault();
    if (!editingTeam) return;
    setError("");
    setFeedback("");
    try {
      await updateRescueTeamStatus(editingTeam.id, {
        availability: editingTeam.availability,
        deployment_status: editingTeam.deployment_status,
        assigned_zone: editingTeam.assigned_zone,
      });
      setFeedback(`Updated team ${editingTeam.team_code} in SQLite.`);
      setEditingTeam(null);
      await load();
      onMutated?.();
    } catch (err) {
      setError(err?.message || "Failed to update rescue team.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-white">
            {TITLES[mode] || "Rescue Teams"}{" "}
            <span className="text-xs font-normal text-slate-400">
              ({items.length})
            </span>
          </h3>
          {mode !== "teams" && mode !== "activity" && userRegion && userRegion !== "All Regions" && (
            <button
              type="button"
              onClick={() => setScopeAllRegions((p) => !p)}
              className="mt-0.5 text-[11px] font-medium text-emerald-300 hover:text-emerald-200"
            >
              {scopeAllRegions
                ? `Showing all regions • Switch to ${userRegion} only`
                : `Filtered to ${userRegion} • Show all regions`}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={load}
          className="rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/25"
        >
          Refresh
        </button>
      </div>

      {mode !== "activity" && (
        <div className="grid grid-cols-1 gap-3 rounded-2xl border border-emerald-500/20 bg-[#09142e]/90 p-4 sm:grid-cols-2">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${mode}...`}
              className="w-full rounded-xl border border-emerald-500/25 bg-[#060d20] py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-400"
            />
          </div>

          <select
            value={availFilter}
            onChange={(e) => setAvailFilter(e.target.value)}
            aria-label="Filter by availability"
            className="rounded-xl border border-emerald-500/25 bg-[#060d20] px-3 py-2 text-xs text-slate-200 outline-none focus:border-emerald-400"
          >
            <option value="all">All Statuses</option>
            {["Available", "Deployed", "Standby", "High Load", "Low Stock", "Maintenance"].map(
              (a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              )
            )}
          </select>
        </div>
      )}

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

      {editingTeam && mode === "teams" && (
        <form
          onSubmit={handleSaveTeam}
          className="grid grid-cols-1 gap-4 rounded-2xl border border-emerald-400/35 bg-[#08122b] p-5 sm:grid-cols-3"
        >
          <div className="flex items-center justify-between sm:col-span-3">
            <h4 className="text-sm font-bold text-white">
              Update Team • {editingTeam.team_code} ({editingTeam.name})
            </h4>
            <button
              type="button"
              onClick={() => setEditingTeam(null)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Close
            </button>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Availability
            </label>
            <select
              value={editingTeam.availability}
              onChange={(e) =>
                setEditingTeam((p) => ({ ...p, availability: e.target.value }))
              }
              className="w-full rounded-xl border border-emerald-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
            >
              {["Available", "Deployed", "Standby", "Maintenance"].map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Deployment Status
            </label>
            <input
              type="text"
              required
              value={editingTeam.deployment_status}
              onChange={(e) =>
                setEditingTeam((p) => ({
                  ...p,
                  deployment_status: e.target.value,
                }))
              }
              className="w-full rounded-xl border border-emerald-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Assigned Zone
            </label>
            <input
              type="text"
              required
              value={editingTeam.assigned_zone}
              onChange={(e) =>
                setEditingTeam((p) => ({ ...p, assigned_zone: e.target.value }))
              }
              className="w-full rounded-xl border border-emerald-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
            />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-3">
            <button
              type="button"
              onClick={() => setEditingTeam(null)}
              className="rounded-xl border border-emerald-500/25 px-4 py-2 text-xs font-semibold text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2 text-xs font-bold text-white"
            >
              Save Team Status
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-slate-400">Loading...</p>
      ) : items.length === 0 ? (
        <p className="rounded-2xl border border-slate-700/40 bg-[#09142e]/90 p-6 text-center text-sm text-slate-400">
          No records found for your region.
        </p>
      ) : mode === "activity" ? (
        <div className="space-y-2.5">
          {items.map((act) => (
            <div
              key={act.id}
              className="flex flex-col justify-between gap-2 rounded-2xl border border-emerald-500/20 bg-[#09142e]/90 px-4 py-3 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-200">
                    {act.category}
                  </span>
                  <span className="text-xs font-bold text-white">
                    {act.title}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {act.detail} • {act.region}
                </p>
              </div>
              <span className="shrink-0 text-[11px] text-slate-500">
                {act.updated_at}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((it) => {
            const badgeTone =
              AVAIL_BADGE[it.availability] || AVAIL_BADGE.Standby;
            return (
              <article
                key={it.id}
                className="flex flex-col justify-between rounded-2xl border border-emerald-500/20 bg-[#09142e]/90 p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-bold text-white">
                      {it.team_code
                        ? `${it.team_code} • ${it.name}`
                        : it.name || it.resource_name || it.vehicle_id || "Record"}
                    </h4>
                    {it.availability && (
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badgeTone}`}
                      >
                        {it.availability}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {it.region || ""}
                    {it.station ? ` • ${it.station}` : ""}
                    {it.location ? ` • ${it.location}` : ""}
                    {it.address ? ` • ${it.address}` : ""}
                  </p>
                  <p className="mt-2 text-xs text-slate-300">
                    {mode === "teams"
                      ? `${it.members_count ?? 0} members • ${it.deployment_status || ""} • Zone: ${it.assigned_zone || "Standby"}`
                      : mode === "hospitals"
                      ? `${it.available_beds ?? 0}/${it.total_beds ?? 0} beds • ICU ${it.icu_available ?? 0}/${it.icu_total ?? 0}`
                      : mode === "resources"
                      ? `${it.total_quantity - it.allocated_quantity}/${it.total_quantity ?? 0} ${it.unit || "units"} free • ${it.allocated_to || ""}`
                      : `Assigned: ${it.assigned_to || "Unassigned"}`}
                  </p>
                </div>

                {mode === "teams" && (
                  <button
                    type="button"
                    onClick={() => setEditingTeam({ ...it })}
                    className="mt-3 w-full rounded-lg border border-emerald-400/30 bg-[#071026] px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/15"
                  >
                    Update Deployment Status
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
