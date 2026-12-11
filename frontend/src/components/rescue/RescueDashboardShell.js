"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchRescueOverview } from "@/lib/rescueApi";
import { RefreshIcon } from "../Icons";
import RescueAuthoritySidebar, {
  RESCUE_NAV_ITEMS,
} from "@/components/RescueAuthoritySidebar";
import RescueOverviewSection from "./RescueOverviewSection";
import RescueIncidentsSection from "./RescueIncidentsSection";
import RescueRequestsSection from "./RescueRequestsSection";
import RescueMissionsSection from "./RescueMissionsSection";
import RescueMapSection from "./RescueMapSection";
import RescueTeamsSection from "./RescueTeamsSection";

export default function RescueDashboardShell({ user, onLogout }) {
  const [activeSection, setActiveSection] = useState("overview");
  const [overview, setOverview] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [overviewError, setOverviewError] = useState("");

  const fetchOverviewData = useCallback(() => fetchRescueOverview(), []);

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    setOverviewError("");
    try {
      const data = await fetchOverviewData();
      setOverview(data);
    } catch (err) {
      setOverviewError(
        err?.message || "Failed to connect to FastAPI rescue endpoints."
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
          err?.message || "Failed to connect to FastAPI rescue endpoints."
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
    RESCUE_NAV_ITEMS.find((item) => item.id === activeSection) ||
    RESCUE_NAV_ITEMS[0];

  return (
    <div className="min-h-screen flex flex-col bg-[#050b1a]">
      <RescueAuthoritySidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        overview={overview}
        user={user}
        onLogout={onLogout}
      />

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {/* Top Command Header */}
          <header className="relative overflow-hidden rounded-3xl border border-emerald-500/25 bg-gradient-to-br from-[#0b1736] via-[#091330] to-[#060d1f] p-6 shadow-2xl shadow-emerald-950/30">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-emerald-600/15 blur-3xl"
            />
            <div className="relative flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-200">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        overviewError ? "bg-rose-400" : "bg-emerald-400"
                      }`}
                    />
                    {overviewError ? "Backend Unreachable" : "Live SQLite Connected"}
                  </span>
                  <span className="rounded-full border border-teal-400/30 bg-teal-500/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-teal-200">
                    RESCUE_AUTHORITY • {user?.region || "All Regions"}
                  </span>
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  {activeMeta.label}
                </h1>
                <p className="text-xs text-slate-400">
                  Signed in as {user?.name} ({user?.email})
                  {user?.organization ? ` • ${user.organization}` : ""}
                  {overview?.generated_at ? ` • Synced ${overview.generated_at}` : ""}
                </p>
              </div>

              <button
                type="button"
                onClick={loadOverview}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-500/25"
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
            <RescueOverviewSection
              overview={overview}
              loading={loadingOverview}
              onNavigate={setActiveSection}
            />
          )}
          {activeSection === "incidents" && (
            <RescueIncidentsSection onMutated={loadOverview} />
          )}
          {activeSection === "requests" && (
            <RescueRequestsSection
              userRegion={user?.region}
              onMutated={loadOverview}
            />
          )}
          {activeSection === "missions" && (
            <RescueMissionsSection onMutated={loadOverview} />
          )}
          {activeSection === "map" && (
            <RescueMapSection onOpenRequests={() => setActiveSection("requests")} />
          )}
          {(activeSection === "teams" ||
            activeSection === "ambulances" ||
            activeSection === "hospitals" ||
            activeSection === "resources" ||
            activeSection === "activity") && (
            <RescueTeamsSection
              key={activeSection}
              mode={activeSection}
              userRegion={user?.region}
              onMutated={loadOverview}
            />
          )}
        </main>
      </div>
    </div>
  );
}
