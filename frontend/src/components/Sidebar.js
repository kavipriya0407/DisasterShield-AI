"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { fetchLiveNotifications } from "@/lib/alertsApi";
import {
  ActivityIcon,
  BellIcon,
  CloudRainIcon,
  HospitalIcon,
  LogOutIcon,
  MapPinIcon,
  MenuIcon,
  RadarIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SlidersIcon,
  SparklesIcon,
  XIcon,
} from "./Icons";
import { REGIONS } from "@/data/regions";

const SIDEBAR_ITEMS = [
  { id: "overview", href: "/dashboard#overview", label: "Overview", icon: RadarIcon },
  { id: "monitoring", href: "/monitoring", label: "Live Monitoring", icon: ActivityIcon },
  { id: "map", href: "/dashboard#map", label: "Monitoring Map", icon: MapPinIcon },
  { id: "alerts", href: "/dashboard#alerts", label: "Emergency Alerts", icon: BellIcon },
  { id: "ai-risk", href: "/predictions", label: "AI Risk ML", icon: SparklesIcon },
  { id: "services", href: "/services", label: "Services Hub", icon: HospitalIcon },
  { id: "weather", href: "/dashboard#weather", label: "Weather", icon: CloudRainIcon },
  { id: "activity", href: "/dashboard#activity", label: "Recent Activity", icon: ActivityIcon },
];

export default function Sidebar({
  selectedRegion,
  onRegionChange,
  onOpenSos,
  unacknowledgedCount,
  user,
  onLogout,
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [liveUnreadCount, setLiveUnreadCount] = useState(0);
  const [activeItem, setActiveItem] = useState(
    pathname === "/services"
      ? "services"
      : pathname === "/monitoring"
      ? "monitoring"
      : pathname === "/predictions"
      ? "ai-risk"
      : "overview"
  );

  useEffect(() => {
    if (unacknowledgedCount !== undefined && unacknowledgedCount !== null) {
      return;
    }
    let active = true;
    fetchLiveNotifications()
      .then((data) => {
        if (active) {
          setLiveUnreadCount(Number(data?.unacknowledged_alerts ?? 0));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [unacknowledgedCount]);

  const effectiveUnreadCount =
    unacknowledgedCount !== undefined && unacknowledgedCount !== null
      ? unacknowledgedCount
      : liveUnreadCount;

  const initials = (user?.name || "DS")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#060d20]/95 backdrop-blur-xl">
      {/* Top: Brand Logo */}
      <div className="border-b border-blue-500/15 px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/dashboard"
            onClick={() => {
              setActiveItem("overview");
              setMobileOpen(false);
            }}
            className="group flex items-center gap-3"
          >
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-cyan-500 to-indigo-600 text-white shadow-lg shadow-blue-500/25 transition-transform duration-300 group-hover:scale-105">
              <ShieldAlertIcon className="h-5 w-5" />
              <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-[#060d20] bg-cyan-400" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-base font-bold tracking-tight text-white">
                  DisasterShield<span className="text-cyan-400">-AI</span>
                </span>
              </div>
              <p className="truncate text-[11px] text-slate-400">
                Prediction &amp; Response
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation sidebar"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-blue-500/20 bg-[#0b1631] text-slate-300 hover:text-white lg:hidden"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Middle: Vertical Navigation Items */}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <p className="mb-2 px-2.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
          Command Navigation
        </p>
        <nav className="space-y-1" aria-label="Sidebar navigation">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const isCurrent =
              item.id === "services"
                ? pathname === "/services"
                : item.id === "monitoring"
                ? pathname === "/monitoring"
                : item.id === "ai-risk"
                ? pathname === "/predictions"
                : pathname !== "/services" &&
                  pathname !== "/monitoring" &&
                  pathname !== "/predictions" &&
                  activeItem === item.id;

            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={() => {
                  setActiveItem(item.id);
                  setMobileOpen(false);
                }}
                className={`group flex items-center justify-between rounded-xl border px-3 py-2.5 text-sm font-medium transition-all ${
                  isCurrent
                    ? "border-cyan-400/35 bg-gradient-to-r from-blue-600/25 to-cyan-500/15 text-white shadow-sm shadow-blue-950/50"
                    : "border-transparent text-slate-300 hover:border-blue-500/15 hover:bg-blue-500/10 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isCurrent
                        ? "text-cyan-300"
                        : "text-slate-400 group-hover:text-cyan-300"
                    }`}
                  />
                  <span>{item.label}</span>
                </span>

                {item.id === "alerts" && effectiveUnreadCount > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500/90 px-1.5 text-[10px] font-bold text-white">
                    {effectiveUnreadCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Quick SOS Trigger */}
        <div className="mt-5 space-y-2 px-1">
          {String(user?.role || "").toUpperCase() === "ADMIN" && (
            <Link
              href="/admin"
              onClick={() => setMobileOpen(false)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-violet-400/35 bg-gradient-to-r from-violet-600/25 to-indigo-600/25 px-3.5 py-2.5 text-xs font-bold text-violet-100 shadow-sm transition hover:border-violet-400/60 hover:from-violet-600/40 hover:to-indigo-600/40"
            >
              <ShieldCheckIcon className="h-4 w-4 text-violet-300" />
              Open Admin Console
            </Link>
          )}
          {String(user?.role || "").toUpperCase() === "RESCUE_AUTHORITY" && (
            <Link
              href="/rescue"
              onClick={() => setMobileOpen(false)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/35 bg-gradient-to-r from-emerald-600/25 to-teal-600/25 px-3.5 py-2.5 text-xs font-bold text-emerald-100 shadow-sm transition hover:border-emerald-400/60 hover:from-emerald-600/40 hover:to-teal-600/40"
            >
              <ShieldCheckIcon className="h-4 w-4 text-emerald-300" />
              Open Rescue Console
            </Link>
          )}
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenSos();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-lg shadow-rose-900/40 transition hover:from-rose-500 hover:to-red-500 active:scale-[0.98]"
          >
            <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
            Trigger Emergency SOS
          </button>
        </div>
      </div>

      {/* Bottom: Profile & Settings */}
      <div className="space-y-3 border-t border-blue-500/15 p-3.5">
        {/* Region Scope Setting */}
        <div className="rounded-xl border border-blue-500/15 bg-[#09142e] p-2.5">
          <label
            htmlFor="sidebar-region-select"
            className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400"
          >
            <SlidersIcon className="h-3.5 w-3.5 text-cyan-400" />
            Region Filter
          </label>
          <select
            id="sidebar-region-select"
            value={selectedRegion}
            onChange={(e) => onRegionChange(e.target.value)}
            className="w-full rounded-lg border border-blue-500/25 bg-[#060d20] px-2.5 py-1.5 text-xs font-medium text-slate-100 outline-none transition focus:border-cyan-400"
          >
            {REGIONS.map((region) => (
              <option key={region.id} value={region.id}>
                {region.label}
              </option>
            ))}
          </select>
        </div>

        {/* Responder Profile & Logout */}
        <div className="rounded-xl border border-blue-500/15 bg-[#09142e] p-3">
          <div className="flex items-center gap-2.5">
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-xs font-bold text-white">
              {initials || "DS"}
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#09142e] bg-emerald-400" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-white">
                {user?.name || "Responder"}
              </p>
              <p className="truncate text-[11px] text-slate-400">
                {user?.email || "Authenticated Session"}
              </p>
            </div>
          </div>

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-blue-400/25 bg-blue-500/10 px-3 py-1.5 text-xs font-semibold text-blue-100 transition hover:border-rose-400/40 hover:bg-rose-500/15 hover:text-rose-200"
            >
              <LogOutIcon className="h-3.5 w-3.5" />
              Logout
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile / Tablet Compact Top Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-blue-500/15 bg-[#050b1a]/90 px-4 py-3 backdrop-blur-xl lg:hidden">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation sidebar"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-blue-500/25 bg-[#0b1631] text-slate-200 hover:bg-blue-500/15"
          >
            <MenuIcon className="h-5 w-5" />
          </button>

          <Link href="/dashboard" className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-cyan-500 text-white">
              <ShieldAlertIcon className="h-4 w-4" />
            </div>
            <span className="text-base font-bold text-white">
              DisasterShield<span className="text-cyan-400">-AI</span>
            </span>
          </Link>
        </div>

        <button
          type="button"
          onClick={onOpenSos}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 px-3 py-1.5 text-xs font-bold text-white shadow-md shadow-rose-900/40"
        >
          <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
          SOS
        </button>
      </header>

      {/* Desktop Fixed Left Sidebar */}
      <aside
        className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:block lg:w-64 lg:border-r lg:border-blue-500/15"
        aria-label="Desktop sidebar"
      >
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            aria-hidden="true"
          />
          <aside
            className="relative z-10 h-full w-72 max-w-[85vw] border-r border-blue-500/20 shadow-2xl"
            aria-label="Mobile sidebar"
          >
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
