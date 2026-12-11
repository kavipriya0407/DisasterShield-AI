"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchAdminOverview } from "@/lib/adminApi";
import { RefreshIcon } from "../Icons";
import AdminSidebar, { ADMIN_NAV_ITEMS } from "./AdminSidebar";
import AdminOverviewSection from "./AdminOverviewSection";
import AdminUsersSection from "./AdminUsersSection";
import AdminServicesSection from "./AdminServicesSection";
import AdminAlertsSection from "./AdminAlertsSection";
import AdminReportsSection from "./AdminReportsSection";
import AdminSettingsSection from "./AdminSettingsSection";

export default function AdminDashboardShell({ user, onLogout }) {
  const [activeSection, setActiveSection] = useState("overview");
  const [overview, setOverview] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [overviewError, setOverviewError] = useState("");

  const fetchOverviewData = useCallback(() => fetchAdminOverview(), []);

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    setOverviewError("");
    try {
      const data = await fetchOverviewData();
      setOverview(data);
    } catch (err) {
      setOverviewError(
        err?.message || "Failed to connect to FastAPI admin endpoints."
      );
    } finally {
      setLoadingOverview(false);
    }
  }, [fetchOverviewData]);

  useEffect(() => {
    let active = true;
    fetchOverviewData()
      .then((data) => {
        if (!active) return;
        setOverview(data);
        setOverviewError("");
      })
      .catch((err) => {
        if (!active) return;
        setOverviewError(
          err?.message || "Failed to connect to FastAPI admin endpoints."
        );
      })
      .finally(() => {
        if (active) setLoadingOverview(false);
      });
    return () => {
      active = false;
    };
  }, [fetchOverviewData]);

  const activeMeta =
    ADMIN_NAV_ITEMS.find((item) => item.id === activeSection) ||
    ADMIN_NAV_ITEMS[0];

  return (
    <div className="min-h-screen flex flex-col bg-[#050b1a]">
      <AdminSidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        overview={overview}
        user={user}
        onLogout={onLogout}
      />

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {/* Top Command Header */}
          <header className="relative overflow-hidden rounded-3xl border border-violet-500/25 bg-gradient-to-br from-[#0b1736] via-[#091330] to-[#060d1f] p-6 shadow-2xl shadow-violet-950/30">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-violet-600/15 blur-3xl"
            />
            <div className="relative flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-2 rounded-full border border-violet-400/35 bg-violet-500/15 px-3 py-1 text-[11px] font-semibold text-violet-200">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        overviewError ? "bg-rose-400" : "bg-emerald-400"
                      }`}
                    />
                    {overviewError ? "Backend Unreachable" : "Live SQLite Connected"}
                  </span>
                  <span className="rounded-full border border-indigo-400/30 bg-indigo-500/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
                    ADMIN Role Verified
                  </span>
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  {activeMeta.label}
                </h1>
                <p className="text-xs text-slate-400">
                  Signed in as {user?.name} ({user?.email})
                  {overview?.generated_at ? ` • Synced ${overview.generated_at}` : ""}
                </p>
              </div>

              <button
                type="button"
                onClick={loadOverview}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-violet-400/35 bg-violet-500/15 px-4 py-2 text-xs font-semibold text-violet-100 transition hover:bg-violet-500/25"
              >
                <RefreshIcon className="h-3.5 w-3.5" />
                Refresh SQLite Stats
              </button>
            </div>
          </header>

          {overviewError && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-xs text-rose-200"
            >
              {overviewError}
            </div>
          )}

          {/* Active Section Content */}
          {activeSection === "overview" && (
            <AdminOverviewSection
              overview={overview}
              loading={loadingOverview}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === "users" && (
            <AdminUsersSection
              key="users"
              mode="users"
              currentUser={user}
              onMutated={loadOverview}
            />
          )}

          {activeSection === "authorities" && (
            <AdminUsersSection
              key="authorities"
              mode="authorities"
              currentUser={user}
              onMutated={loadOverview}
            />
          )}

          {(activeSection === "ambulances" ||
            activeSection === "hospitals" ||
            activeSection === "fire-teams" ||
            activeSection === "resources") && (
            <AdminServicesSection
              key={activeSection}
              resourceType={activeSection}
              onMutated={loadOverview}
            />
          )}

          {activeSection === "alerts" && (
            <AdminAlertsSection onMutated={loadOverview} />
          )}

          {activeSection === "reports" && <AdminReportsSection />}

          {activeSection === "settings" && <AdminSettingsSection />}
        </main>
      </div>
    </div>
  );
}
