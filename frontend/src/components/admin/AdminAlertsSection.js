"use client";

import { useCallback, useEffect, useState } from "react";
import {
  createAdminAlert,
  deleteAdminAlert,
  fetchAdminAlerts,
  updateAdminAlert,
} from "@/lib/adminApi";
import { PencilIcon, PlusIcon, SearchIcon, TrashIcon } from "../Icons";

const REGION_OPTIONS = ["Metro Basin", "Coastal Zone", "Highland Sector", "All Regions"];
const SEVERITY_OPTIONS = ["Critical", "High", "Moderate", "Low"];
const STATUS_OPTIONS = ["Active", "Monitoring", "Resolved"];

const SEVERITY_BADGE = {
  Critical: "border-rose-500/40 bg-rose-500/20 text-rose-200",
  High: "border-amber-500/40 bg-amber-500/20 text-amber-200",
  Moderate: "border-violet-500/40 bg-violet-500/20 text-violet-200",
  Low: "border-cyan-500/35 bg-cyan-500/15 text-cyan-200",
};

const STATUS_BADGE = {
  Active: "border-rose-500/35 bg-rose-500/15 text-rose-300",
  Monitoring: "border-amber-500/35 bg-amber-500/15 text-amber-200",
  Resolved: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
};

export default function AdminAlertsSection({ onMutated }) {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [regionFilter, setRegionFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    title: "",
    severity: "High",
    region: "Metro Basin",
    status: "Active",
    summary: "",
  });

  const [editingAlert, setEditingAlert] = useState(null);

  const fetchAlertsData = useCallback(
    () =>
      fetchAdminAlerts({
        region: regionFilter,
        severity: severityFilter,
        status: statusFilter,
        q: searchQuery.trim(),
      }),
    [regionFilter, severityFilter, statusFilter, searchQuery]
  );

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchAlertsData();
      setAlerts(data);
    } catch (err) {
      setError(err?.message || "Failed to load alerts from SQLite.");
    } finally {
      setLoading(false);
    }
  }, [fetchAlertsData]);

  useEffect(() => {
    let active = true;
    fetchAlertsData()
      .then((data) => {
        if (!active) return;
        setAlerts(data);
        setError("");
      })
      .catch((err) => {
        if (active) setError(err?.message || "Failed to load alerts from SQLite.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAlertsData]);

  async function handleCreateSubmit(e) {
    e.preventDefault();
    setError("");
    setFeedback("");
    try {
      const created = await createAdminAlert(createForm);
      setCreateForm({
        title: "",
        severity: "High",
        region: "Metro Basin",
        status: "Active",
        summary: "",
      });
      setShowCreate(false);
      setFeedback(`Published alert "${created.title}" to SQLite.`);
      await loadAlerts();
      onMutated?.();
    } catch (err) {
      setError(err?.message || "Failed to create alert.");
    }
  }

  async function handleEditSubmit(e) {
    e.preventDefault();
    if (!editingAlert) return;
    setError("");
    setFeedback("");
    try {
      const updated = await updateAdminAlert(editingAlert.id, {
        title: editingAlert.title,
        severity: editingAlert.severity,
        region: editingAlert.region,
        status: editingAlert.status,
        summary: editingAlert.summary,
      });
      setEditingAlert(null);
      setFeedback(`Updated alert "${updated.title}".`);
      await loadAlerts();
      onMutated?.();
    } catch (err) {
      setError(err?.message || "Failed to update alert.");
    }
  }

  async function handleQuickStatus(alertRow, nextStatus) {
    setError("");
    setFeedback("");
    try {
      await updateAdminAlert(alertRow.id, { status: nextStatus });
      setFeedback(`Marked "${alertRow.title}" as ${nextStatus}.`);
      await loadAlerts();
      onMutated?.();
    } catch (err) {
      setError(err?.message || "Failed to update status.");
    }
  }

  async function handleDelete(alertRow) {
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Delete alert "${alertRow.title}"?`)
    ) {
      return;
    }
    setError("");
    setFeedback("");
    try {
      await deleteAdminAlert(alertRow.id);
      setFeedback(`Deleted alert "${alertRow.title}".`);
      await loadAlerts();
      onMutated?.();
    } catch (err) {
      setError(err?.message || "Failed to delete alert.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-bold text-white">
            Disaster Alerts Control
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Broadcast, escalate, resolve, and delete hazard advisories stored in SQLite (`disaster_alerts`).
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((p) => !p)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-violet-700/30 hover:from-violet-500 hover:to-indigo-500"
        >
          <PlusIcon className="h-4 w-4" />
          {showCreate ? "Close Form" : "Create Alert"}
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-4 py-2.5 text-xs font-medium text-emerald-200">
          {feedback}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs font-medium text-rose-200"
        >
          {error}
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreateSubmit}
          className="grid grid-cols-1 gap-4 rounded-2xl border border-violet-400/30 bg-[#08122b] p-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div className="sm:col-span-2 lg:col-span-3">
            <h3 className="text-sm font-bold text-white">
              Issue New Disaster Alert
            </h3>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Alert Title
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={createForm.title}
              onChange={(e) =>
                setCreateForm((p) => ({ ...p, title: e.target.value }))
              }
              placeholder="Coastal Storm Surge Advisory — Sector B"
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Region
            </label>
            <select
              value={createForm.region}
              onChange={(e) =>
                setCreateForm((p) => ({ ...p, region: e.target.value }))
              }
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            >
              {REGION_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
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
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            >
              {SEVERITY_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Status
            </label>
            <select
              value={createForm.status}
              onChange={(e) =>
                setCreateForm((p) => ({ ...p, status: e.target.value }))
              }
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            >
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Operational Summary
            </label>
            <textarea
              rows={2}
              required
              minLength={3}
              value={createForm.summary}
              onChange={(e) =>
                setCreateForm((p) => ({ ...p, summary: e.target.value }))
              }
              placeholder="Recommended response actions and affected corridor details..."
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            />
          </div>

          <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-3">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-xl border border-violet-500/25 px-4 py-2 text-xs font-semibold text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2 text-xs font-bold text-white"
            >
              Publish Alert
            </button>
          </div>
        </form>
      )}

      {editingAlert && (
        <form
          onSubmit={handleEditSubmit}
          className="grid grid-cols-1 gap-4 rounded-2xl border border-indigo-400/40 bg-[#0a1636] p-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div className="flex items-center justify-between sm:col-span-2 lg:col-span-3">
            <h3 className="text-sm font-bold text-white">
              Edit Alert #{editingAlert.id}
            </h3>
            <button
              type="button"
              onClick={() => setEditingAlert(null)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Close
            </button>
          </div>

          <div className="lg:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Title
            </label>
            <input
              type="text"
              required
              value={editingAlert.title}
              onChange={(e) =>
                setEditingAlert((p) => ({ ...p, title: e.target.value }))
              }
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Region
            </label>
            <select
              value={editingAlert.region}
              onChange={(e) =>
                setEditingAlert((p) => ({ ...p, region: e.target.value }))
              }
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            >
              {REGION_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Severity
            </label>
            <select
              value={editingAlert.severity}
              onChange={(e) =>
                setEditingAlert((p) => ({ ...p, severity: e.target.value }))
              }
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            >
              {SEVERITY_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Status
            </label>
            <select
              value={editingAlert.status}
              onChange={(e) =>
                setEditingAlert((p) => ({ ...p, status: e.target.value }))
              }
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            >
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Summary
            </label>
            <textarea
              rows={2}
              required
              value={editingAlert.summary}
              onChange={(e) =>
                setEditingAlert((p) => ({ ...p, summary: e.target.value }))
              }
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            />
          </div>

          <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-3">
            <button
              type="button"
              onClick={() => setEditingAlert(null)}
              className="rounded-xl border border-violet-500/25 px-4 py-2 text-xs font-semibold text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2 text-xs font-bold text-white"
            >
              Save Alert
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search alert title or summary..."
            className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-violet-400"
          />
        </div>

        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-slate-200 outline-none focus:border-violet-400"
        >
          <option value="all">All Severities</option>
          {SEVERITY_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-slate-200 outline-none focus:border-violet-400"
        >
          <option value="all">All Statuses</option>
          {STATUS_OPTIONS.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <select
          value={regionFilter}
          onChange={(e) => setRegionFilter(e.target.value)}
          className="rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-slate-200 outline-none focus:border-violet-400"
        >
          <option value="all">All Regions</option>
          {REGION_OPTIONS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>

      {/* Alert Cards */}
      <div className="space-y-3">
        {loading ? (
          <div className="rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-8 text-center text-xs text-slate-400">
            Loading alerts from SQLite...
          </div>
        ) : alerts.length === 0 ? (
          <div className="rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-8 text-center text-xs text-slate-400">
            No alerts match the current filter.
          </div>
        ) : (
          alerts.map((alert) => (
            <article
              key={alert.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-5 sm:flex-row sm:items-center"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      SEVERITY_BADGE[alert.severity] || SEVERITY_BADGE.Moderate
                    }`}
                  >
                    {alert.severity}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                      STATUS_BADGE[alert.status] || STATUS_BADGE.Active
                    }`}
                  >
                    {alert.status}
                  </span>
                  <span className="text-[11px] font-medium text-violet-300">
                    {alert.region}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-white">{alert.title}</h3>
                <p className="text-xs text-slate-300">{alert.summary}</p>
                <p className="text-[10px] text-slate-500">
                  Updated: {alert.updated_at}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {alert.status !== "Resolved" ? (
                  <button
                    type="button"
                    onClick={() => handleQuickStatus(alert, "Resolved")}
                    className="rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    Resolve
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleQuickStatus(alert, "Active")}
                    className="rounded-lg border border-amber-500/35 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
                  >
                    Reopen
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditingAlert({ ...alert })}
                  className="inline-flex items-center gap-1 rounded-lg border border-violet-500/25 bg-[#071026] px-2.5 py-1.5 text-[11px] font-semibold text-violet-200 hover:bg-violet-500/15"
                >
                  <PencilIcon className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(alert)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/20"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
