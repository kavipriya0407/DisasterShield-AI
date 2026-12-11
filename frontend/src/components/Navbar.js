"use client";

import { useState } from "react";
import Link from "next/link";
import { MenuIcon, ShieldAlertIcon, XIcon } from "./Icons";
import { REGIONS } from "@/data/regions";

const NAV_ITEMS = [
  { href: "/dashboard#overview", label: "Overview" },
  { href: "/dashboard#map", label: "Monitoring Map" },
  { href: "/dashboard#alerts", label: "Alerts" },
  { href: "/dashboard#ai-risk", label: "AI Prediction" },
  { href: "/services", label: "Services Hub" },
  { href: "/dashboard#weather", label: "Weather" },
];

export default function Navbar({
  selectedRegion,
  onRegionChange,
  onOpenSos,
  unacknowledgedCount,
  user,
  onLogout,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-blue-500/15 bg-[#050b1a]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand Logo */}
        <Link href="/dashboard" className="flex items-center gap-3 group">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-cyan-500 to-indigo-600 text-white shadow-lg shadow-blue-500/25 transition-transform duration-300 group-hover:scale-105">
            <ShieldAlertIcon className="h-5 w-5" />
            <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-[#050b1a] bg-cyan-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-white sm:text-lg">
                DisasterShield<span className="text-cyan-400">-AI</span>
              </span>
              <span className="hidden rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-300 sm:inline-block">
                Command Hub
              </span>
            </div>
            <p className="hidden text-xs text-slate-400 sm:block">
              Prediction &amp; Emergency Response
            </p>
          </div>
        </Link>

        {/* Desktop Nav Links */}
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="relative rounded-lg px-2.5 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-blue-500/10 hover:text-white"
            >
              {item.label}
              {item.href === "/dashboard#alerts" && unacknowledgedCount > 0 && (
                <span className="ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500/90 px-1 text-[10px] font-bold text-white">
                  {unacknowledgedCount}
                </span>
              )}
            </Link>
          ))}
        </nav>

        {/* Controls */}
        <div className="flex items-center gap-2">
          <label htmlFor="region-select" className="sr-only">
            Filter Region
          </label>
          <select
            id="region-select"
            value={selectedRegion}
            onChange={(e) => onRegionChange(e.target.value)}
            className="hidden rounded-lg border border-blue-500/25 bg-[#0b1631] px-2.5 py-2 text-xs font-medium text-slate-200 outline-none transition focus:border-cyan-400 sm:block"
          >
            {REGIONS.map((region) => (
              <option key={region.id} value={region.id}>
                {region.label}
              </option>
            ))}
          </select>

          {user && (
            <div className="hidden items-center gap-2 rounded-xl border border-blue-500/20 bg-[#0b1631] px-2.5 py-1.5 xl:flex">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="max-w-[120px] truncate text-xs font-medium text-slate-200">
                {user.name}
              </span>
            </div>
          )}

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="hidden rounded-xl border border-blue-400/25 bg-blue-500/10 px-3 py-2 text-xs font-semibold text-blue-100 transition hover:bg-blue-500/20 sm:inline-flex"
            >
              Logout
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSos}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-rose-600/25 transition hover:from-rose-500 hover:to-red-500 active:scale-[0.98] sm:text-sm"
          >
            <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
            SOS
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-blue-500/20 bg-[#0b1631] text-slate-200 transition hover:bg-blue-500/15 lg:hidden"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? (
              <XIcon className="h-5 w-5" />
            ) : (
              <MenuIcon className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Menu */}
      {mobileOpen && (
        <div className="border-t border-blue-500/15 bg-[#071026] px-4 py-4 lg:hidden">
          {user && (
            <div className="mb-3 flex items-center justify-between rounded-xl border border-blue-500/15 bg-[#0b1631]/70 px-3 py-2 text-xs">
              <span className="text-slate-300">
                Signed in as <strong className="text-white">{user.name}</strong>
              </span>
              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onLogout();
                  }}
                  className="rounded-lg border border-rose-500/30 bg-rose-500/15 px-2.5 py-1 font-semibold text-rose-200"
                >
                  Logout
                </button>
              )}
            </div>
          )}

          <div className="mb-3 sm:hidden">
            <label
              htmlFor="mobile-region-select"
              className="mb-1 block text-xs font-medium text-slate-400"
            >
              Active Region Filter
            </label>
            <select
              id="mobile-region-select"
              value={selectedRegion}
              onChange={(e) => onRegionChange(e.target.value)}
              className="w-full rounded-lg border border-blue-500/25 bg-[#0b1631] px-3 py-2 text-sm text-slate-100 outline-none"
            >
              {REGIONS.map((region) => (
                <option key={region.id} value={region.id}>
                  {region.label}
                </option>
              ))}
            </select>
          </div>

          <nav className="grid grid-cols-2 gap-2" aria-label="Mobile navigation">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-between rounded-lg border border-blue-500/10 bg-[#0b1631]/70 px-3 py-2.5 text-sm font-medium text-slate-200 hover:border-cyan-400/30 hover:text-white"
              >
                <span>{item.label}</span>
                {item.href === "/dashboard#alerts" && unacknowledgedCount > 0 && (
                  <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {unacknowledgedCount}
                  </span>
                )}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </header>
  );
}
