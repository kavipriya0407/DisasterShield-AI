"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchAdminSettings, updateAdminSettings } from "@/lib/adminApi";

const REGION_OPTIONS = ["All Regions", "Metro Basin", "Coastal Zone", "Highland Sector"];

export default function AdminSettingsSection() {
  const [settingsMap, setSettingsMap] = useState({
    default_region: "All Regions",
    alert_threshold_score: "75",
    maintenance_banner: "false",
  });
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const fetchSettingsData = useCallback(() => fetchAdminSettings(), []);

  useEffect(() => {
    let active = true;
    fetchSettingsData()
      .then((data) => {
        if (!active) return;
        setItems(data.items || []);
        setSettingsMap((prev) => ({ ...prev, ...(data.map || {}) }));
        setError("");
      })
      .catch((err) => {
        if (active) setError(err?.message || "Failed to load system settings.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchSettingsData]);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback("");
    setError("");
    try {
      const updated = await updateAdminSettings(settingsMap);
      setItems(updated.items || []);
      setSettingsMap((prev) => ({ ...prev, ...(updated.map || {}) }));
      setFeedback("System settings saved to SQLite (`system_settings`).");
    } catch (err) {
      setError(err?.message || "Failed to update settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-5">
        <h2 className="text-lg font-bold text-white">
          System Configuration &amp; Thresholds
        </h2>
        <p className="mt-0.5 text-xs text-slate-400">
          Persisted directly in SQLite (`system_settings` table) via `/api/admin/settings`.
        </p>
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

      {loading ? (
        <div className="rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-8 text-center text-xs text-slate-400">
          Loading settings from SQLite...
        </div>
      ) : (
        <form
          onSubmit={handleSave}
          className="space-y-5 rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-6"
        >
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <label
                htmlFor="setting-default-region"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                Default Command Region
              </label>
              <select
                id="setting-default-region"
                value={settingsMap.default_region || "All Regions"}
                onChange={(e) =>
                  setSettingsMap((p) => ({ ...p, default_region: e.target.value }))
                }
                className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3.5 py-2.5 text-xs text-white outline-none focus:border-violet-400"
              >
                {REGION_OPTIONS.map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="setting-alert-threshold"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                Alert Escalation Threshold Score ({settingsMap.alert_threshold_score || "75"})
              </label>
              <input
                id="setting-alert-threshold"
                type="number"
                min={1}
                max={100}
                value={settingsMap.alert_threshold_score || "75"}
                onChange={(e) =>
                  setSettingsMap((p) => ({
                    ...p,
                    alert_threshold_score: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3.5 py-2.5 text-xs text-white outline-none focus:border-violet-400"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-violet-500/20 bg-[#071026] p-4">
              <div>
                <p className="text-xs font-bold text-white">
                  Maintenance Notice Banner
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Flag scheduled telemetry maintenance for field responders.
                </p>
              </div>
              <input
                type="checkbox"
                aria-label="Maintenance Notice Banner"
                checked={settingsMap.maintenance_banner === "true"}
                onChange={(e) =>
                  setSettingsMap((p) => ({
                    ...p,
                    maintenance_banner: e.target.checked ? "true" : "false",
                  }))
                }
                className="h-4 w-4 accent-violet-500"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-violet-700/30 hover:from-violet-500 hover:to-indigo-500 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Settings to SQLite"}
            </button>
          </div>
        </form>
      )}

      {/* Raw SQLite Settings Audit Table */}
      <section className="overflow-hidden rounded-2xl border border-violet-500/20 bg-[#09142e]/95">
        <div className="border-b border-violet-500/15 px-5 py-3.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
            SQLite `system_settings` Rows
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-violet-500/15 bg-[#071026] text-[11px] uppercase text-slate-400">
                <th className="px-4 py-2.5">Key</th>
                <th className="px-4 py-2.5">Value</th>
                <th className="px-4 py-2.5">Last Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-violet-500/10">
              {items.map((item) => (
                <tr key={item.key}>
                  <td className="px-4 py-2.5 font-mono text-violet-300">
                    {item.key}
                  </td>
                  <td className="px-4 py-2.5 text-white">{item.value}</td>
                  <td className="px-4 py-2.5 text-slate-400">
                    {item.updated_at}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
