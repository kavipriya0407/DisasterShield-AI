"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BellIcon,
  FlameIcon,
  HospitalIcon,
  LayersIcon,
  LogOutIcon,
  MapPinIcon,
  ActivityIcon,
  MenuIcon,
  RadarIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  TruckIcon,
  UsersIcon,
  XIcon,
} from "./Icons";

export const RESCUE_NAV_ITEMS = [
  { id: "overview", label: "Overview", icon: RadarIcon },
  { id: "incidents", label: "Assigned Incidents", icon: ShieldAlertIcon },
  { id: "requests", label: "Rescue Requests", icon: BellIcon },
  { id: "missions", label: "Active Missions", icon: ActivityIcon },
  { id: "map", label: "Affected Locations", icon: MapPinIcon },
  { id: "teams", label: "Rescue Teams", icon: UsersIcon },
  { id: "ambulances", label: "Ambulances", icon: TruckIcon },
  { id: "hospitals", label: "Hospitals", icon: HospitalIcon },
  { id: "resources", label: "Resources", icon: LayersIcon },
  { id: "activity", label: "Team Activity", icon: FlameIcon },
];

export default function RescueAuthoritySidebar({
  activeSection,
  onSelectSection,
  overview,
  user,
  onLogout,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const initials = (user?.name || "RA")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  function getBadgeCount(id) {
    if (!overview) return null;
    if (id === "incidents") return overview.incidents?.total ?? null;
    if (id === "requests") return overview.requests?.pending ?? null;
    if (id === "missions") return overview.missions?.active ?? null;
    if (id === "teams") return overview.teams?.total ?? null;
    if (id === "ambulances") return overview.ambulances?.total ?? null;
    if (id === "hospitals") return overview.hospitals?.total ?? null;
    if (id === "resources") return overview.resources?.total_items ?? null;
    return null;
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#060d20]/95 backdrop-blur-xl">
      {/* Top: Rescue Authority Brand */}
      <div className="border-b border-emerald-500/20 px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onSelectSection("overview");
              setMobileOpen(false);
            }}
            className="group flex items-center gap-3 text-left"
          >
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-600 text-white shadow-lg shadow-emerald-600/30 transition-transform duration-300 group-hover:scale-105">
              <ShieldCheckIcon className="h-5 w-5" />
              <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-[#060d20] bg-emerald-400" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-base font-bold tracking-tight text-white">
                  DisasterShield<span className="text-emerald-400">-AI</span>
                </span>
              </div>
              <p className="truncate text-[11px] font-medium text-emerald-300/80">
                Rescue Authority Center
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close rescue sidebar"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/25 bg-[#0b1631] text-slate-300 hover:text-white lg:hidden"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Middle: 10 Vertical Navigation Items */}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <p className="mb-2 px-2.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
          Rescue Operations
        </p>
        <nav className="space-y-1" aria-label="Rescue Authority sidebar navigation">
          {RESCUE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isCurrent = activeSection === item.id;
            const badge = getBadgeCount(item.id);

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectSection(item.id);
                  setMobileOpen(false);
                }}
                aria-current={isCurrent ? "page" : undefined}
                className={`group flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-all ${
                  isCurrent
                    ? "border-emerald-400/40 bg-gradient-to-r from-emerald-600/30 to-teal-600/20 text-white shadow-sm shadow-emerald-950/50"
                    : "border-transparent text-slate-300 hover:border-emerald-500/20 hover:bg-emerald-500/10 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isCurrent
                        ? "text-emerald-300"
                        : "text-slate-400 group-hover:text-emerald-300"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>

                {badge !== null && (
                  <span
                    className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold ${
                      (item.id === "requests" || item.id === "incidents") && badge > 0
                        ? "bg-rose-500/90 text-white"
                        : isCurrent
                        ? "bg-emerald-500/40 text-emerald-100"
                        : "bg-[#0d193a] text-slate-300"
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom: Responder Link + Rescue Authority Profile & Logout */}
      <div className="space-y-3 border-t border-emerald-500/20 p-3.5">
        <Link
          href="/dashboard"
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/25 bg-[#09142e] px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:border-emerald-400/50 hover:bg-emerald-500/15"
        >
          <ShieldAlertIcon className="h-3.5 w-3.5 text-emerald-400" />
          Responder View
        </Link>

        <div className="rounded-xl border border-emerald-500/20 bg-[#09142e] p-3">
          <div className="flex items-center gap-2.5">
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-xs font-bold text-white">
              {initials || "RA"}
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#09142e] bg-emerald-400" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-xs font-bold text-white">
                  {user?.name || "Rescue Authority"}
                </p>
                <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-200">
                  RESCUE
                </span>
              </div>
              <p className="truncate text-[11px] text-slate-400">
                {user?.region || user?.email || ""}
              </p>
            </div>
          </div>

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-100 transition hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-200"
            >
              <LogOutIcon className="h-3.5 w-3.5" />
              Sign Out
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile / Tablet Top Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-emerald-500/20 bg-[#050b1a]/90 px-4 py-3 backdrop-blur-xl lg:hidden">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open rescue sidebar"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/30 bg-[#0b1631] text-slate-200 hover:bg-emerald-500/15"
          >
            <MenuIcon className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-600 to-teal-600 text-white">
              <ShieldCheckIcon className="h-4 w-4" />
            </div>
            <div>
              <span className="text-sm font-bold text-white">
                DisasterShield<span className="text-emerald-400">-AI</span>
              </span>
              <span className="ml-2 rounded bg-emerald-500/25 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-200">
                RESCUE
              </span>
            </div>
          </div>
        </div>

        <span className="rounded-lg border border-emerald-500/25 bg-[#09142e] px-2.5 py-1 text-xs font-semibold text-emerald-200">
          {RESCUE_NAV_ITEMS.find((i) => i.id === activeSection)?.label || "Overview"}
        </span>
      </header>

      {/* Desktop Fixed Left Sidebar */}
      <aside
        className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:block lg:w-64 lg:border-r lg:border-emerald-500/20"
        aria-label="Rescue Authority desktop sidebar"
      >
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            aria-hidden="true"
          />
          <aside
            className="relative z-10 h-full w-72 max-w-[85vw] border-r border-emerald-500/25 shadow-2xl"
            aria-label="Rescue Authority mobile sidebar"
          >
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
