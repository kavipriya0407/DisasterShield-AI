"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchAdminReports } from "@/lib/adminApi";
import { DownloadIcon, RefreshIcon } from "../Icons";

export default function AdminReportsSection() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchReportData = useCallback(() => fetchAdminReports(), []);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchReportData();
      setReport(data);
    } catch (err) {
      setError(err?.message || "Failed to generate SQLite reports.");
    } finally {
      setLoading(false);
    }
  }, [fetchReportData]);

  useEffect(() => {
    let active = true;
    fetchReportData()
      .then((data) => {
        if (!active) return;
        setReport(data);
        setError("");
      })
      .catch((err) => {
        if (active) setError(err?.message || "Failed to generate SQLite reports.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchReportData]);

  function downloadJson() {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "disastershield-admin-report.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  function downloadCsv() {
    if (!report?.regional_summary?.length) return;
    const headers = Object.keys(report.regional_summary[0]);
    const rows = report.regional_summary.map((row) =>
      headers.map((h) => JSON.stringify(row[h] ?? "")).join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "disastershield-regional-report.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  if (loading && !report) {
    return (
      <div className="rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-8 text-center text-xs text-slate-400">
        Generating real-time SQLite reports...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-6 text-xs text-rose-200">
        {error}
      </div>
    );
  }

  if (!report) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-bold text-white">
            Operational Analytics &amp; SQLite Reports
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Generated from live SQLite tables at {report.generated_at}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={loadReports}
            className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/30 bg-[#071026] px-3.5 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/15"
          >
            <RefreshIcon className="h-3.5 w-3.5" />
            Regenerate
          </button>
          <button
            type="button"
            onClick={downloadCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/35 bg-indigo-500/15 px-3.5 py-2 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/25"
          >
            <DownloadIcon className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={downloadJson}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:from-violet-500 hover:to-indigo-500"
          >
            <DownloadIcon className="h-3.5 w-3.5" />
            Export JSON
          </button>
        </div>
      </div>

      {/* Regional Summary Table */}
      <section className="overflow-hidden rounded-2xl border border-violet-500/20 bg-[#09142e]/95">
        <div className="border-b border-violet-500/15 px-5 py-4">
          <h3 className="text-sm font-bold text-white">
            Regional Capacity &amp; Utilization Report
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead>
              <tr className="border-b border-violet-500/20 bg-[#071026] text-[11px] uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Region</th>
                <th className="px-3 py-3">Authorities</th>
                <th className="px-3 py-3">Ambulances</th>
                <th className="px-3 py-3">Hospital Occupancy</th>
                <th className="px-3 py-3">ICU Free</th>
                <th className="px-3 py-3">Fire Personnel</th>
                <th className="px-3 py-3">Resource Utilization</th>
                <th className="px-4 py-3">Active Alerts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-violet-500/10">
              {report.regional_summary.map((row) => (
                <tr key={row.region} className="text-slate-200">
                  <td className="px-4 py-3 font-semibold text-white">
                    {row.region}
                  </td>
                  <td className="px-3 py-3">{row.authorities_active}</td>
                  <td className="px-3 py-3">
                    {row.ambulances_available}/{row.ambulances_total} ready
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-20 overflow-hidden rounded-full bg-[#060d20]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-violet-500 to-indigo-400"
                          style={{ width: `${Math.min(100, row.bed_occupancy_pct)}%` }}
                        />
                      </div>
                      <span>{row.bed_occupancy_pct}%</span>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-emerald-300">
                    {row.icu_available}/{row.icu_total}
                  </td>
                  <td className="px-3 py-3">
                    {row.fire_personnel} ({row.fire_deployed} deployed)
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-20 overflow-hidden rounded-full bg-[#060d20]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-purple-500 to-violet-400"
                          style={{
                            width: `${Math.min(100, row.resource_utilization_pct)}%`,
                          }}
                        />
                      </div>
                      <span>{row.resource_utilization_pct}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        row.alerts_active > 0
                          ? "bg-rose-500/20 text-rose-300"
                          : "bg-emerald-500/15 text-emerald-300"
                      }`}
                    >
                      {row.alerts_active}/{row.alerts_total}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Breakdown Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-5">
          <h3 className="text-sm font-bold text-white">Alerts by Severity</h3>
          <div className="mt-4 space-y-2.5 text-xs">
            {report.alert_by_severity.map((item) => (
              <div
                key={item.severity}
                className="flex items-center justify-between rounded-xl border border-violet-500/15 bg-[#071026] px-3.5 py-2.5"
              >
                <span className="font-medium text-slate-200">{item.severity}</span>
                <span className="font-bold text-violet-300">{item.count}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-5">
          <h3 className="text-sm font-bold text-white">Resources by Category</h3>
          <div className="mt-4 space-y-2.5 text-xs">
            {report.resource_categories.map((cat) => (
              <div
                key={cat.category}
                className="rounded-xl border border-violet-500/15 bg-[#071026] px-3.5 py-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{cat.category}</span>
                  <span className="text-violet-300">
                    {cat.remaining_quantity}/{cat.total_quantity} free
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  {cat.items_count} line items • {cat.allocated_quantity} allocated
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-5">
          <h3 className="text-sm font-bold text-white">Accounts by Role</h3>
          <div className="mt-4 space-y-2.5 text-xs">
            {report.user_roles.map((roleRow) => (
              <div
                key={roleRow.role}
                className="flex items-center justify-between rounded-xl border border-violet-500/15 bg-[#071026] px-3.5 py-2.5"
              >
                <span className="font-semibold text-white">{roleRow.role}</span>
                <span className="text-slate-300">
                  {roleRow.active}/{roleRow.total} active
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
