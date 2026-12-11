"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ActivityIcon,
  BellIcon,
  CloudRainIcon,
  HospitalIcon,
  RadarIcon,
  ShieldAlertIcon,
  SparklesIcon,
  TruckIcon,
} from "./Icons";
import {
  clearStoredAuth,
  fetchCurrentUser,
  getDashboardPathForRole,
  getStoredToken,
  isJwtExpired,
} from "@/lib/auth";

const FEATURES = [
  {
    icon: SparklesIcon,
    title: "AI Multi-Hazard Risk Prediction",
    description:
      "Interactive 24-hour, 72-hour, and 7-day NumPy ML risk curves for flood, cyclone, wildfire, and landslide hazards.",
    tone: "text-cyan-300 border-cyan-500/25 bg-cyan-500/15",
  },
  {
    icon: RadarIcon,
    title: "Tactical Disaster Monitoring Map",
    description:
      "Interactive GIS grid with hazard type filtering, risk halos, emergency unit overlays, and incident inspection.",
    tone: "text-blue-300 border-blue-500/25 bg-blue-500/15",
  },
  {
    icon: BellIcon,
    title: "Emergency Alerts & Protocols",
    description:
      "Severity-coded hazard advisories with expandable safety steps and acknowledgement tracking.",
    tone: "text-rose-300 border-rose-500/25 bg-rose-500/15",
  },
  {
    icon: HospitalIcon,
    title: "Hospital & ICU Capacity Tracking",
    description:
      "SQLite-persisted hospital directories tracking general beds, ICU availability, and regional load status.",
    tone: "text-emerald-300 border-emerald-500/25 bg-emerald-500/15",
  },
  {
    icon: TruckIcon,
    title: "Ambulances, Fire Teams & Resources",
    description:
      "Full CRUD fleet assignment, fire squad deployment status, and emergency equipment allocation.",
    tone: "text-amber-300 border-amber-500/25 bg-amber-500/15",
  },
  {
    icon: CloudRainIcon,
    title: "Weather & River Telemetry",
    description:
      "Live Open-Meteo atmospheric, rainfall, wind gust, and flood warning telemetry with metric/imperial toggles.",
    tone: "text-sky-300 border-sky-500/25 bg-sky-500/15",
  },
];

export default function LandingPage() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    const token = getStoredToken();
    if (!token) return () => {};
    if (isJwtExpired(token)) {
      clearStoredAuth();
      return () => {};
    }

    fetchCurrentUser(token)
      .then((verifiedUser) => {
        if (active) router.replace(getDashboardPathForRole(verifiedUser?.role));
      })
      .catch((err) => {
        if (active && (err?.status === 401 || err?.status === 403)) {
          clearStoredAuth();
        }
      });

    return () => {
      active = false;
    };
  }, [router]);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Public Header */}
      <header className="sticky top-0 z-40 border-b border-blue-500/15 bg-[#050b1a]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-cyan-500 to-indigo-600 text-white shadow-lg shadow-blue-500/25">
              <ShieldAlertIcon className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-white">
                DisasterShield<span className="text-cyan-400">-AI</span>
              </span>
              <p className="hidden text-xs text-slate-400 sm:block">
                AI Disaster Prediction &amp; Emergency Response
              </p>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-300 md:flex">
            <a href="#features" className="hover:text-white">
              Features
            </a>
            <a href="#architecture" className="hover:text-white">
              Architecture
            </a>
            <a href="#security" className="hover:text-white">
              Security
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/rescue/login"
              className="hidden rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/20 sm:inline-flex sm:text-sm"
            >
              Rescue Portal
            </Link>
            <Link
              href="/admin/login"
              className="hidden rounded-xl border border-violet-400/35 bg-violet-500/10 px-3.5 py-2 text-xs font-semibold text-violet-200 transition hover:bg-violet-500/20 sm:inline-flex sm:text-sm"
            >
              Admin Portal
            </Link>
            <Link
              href="/login"
              className="rounded-xl border border-blue-400/30 bg-blue-500/10 px-4 py-2 text-xs font-semibold text-blue-100 transition hover:bg-blue-500/20 sm:text-sm"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:from-blue-500 hover:to-cyan-400 sm:text-sm"
            >
              Register
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-16 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        {/* Hero Section */}
        <section className="relative overflow-hidden rounded-3xl border border-blue-500/20 bg-gradient-to-br from-[#0b1736] via-[#08122b] to-[#060d1f] p-7 shadow-2xl shadow-blue-950/50 sm:p-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-20 h-80 w-80 rounded-full bg-cyan-500/10 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-blue-600/15 blur-3xl"
          />

          <div className="relative grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3.5 py-1 text-xs font-semibold text-cyan-200">
                <span className="h-2 w-2 rounded-full bg-cyan-400" />
                Live FastAPI • SQLite • NumPy ML • Open-Meteo
              </div>

              <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
                Predict Hazards Early.{" "}
                <span className="bg-gradient-to-r from-cyan-300 to-blue-400 bg-clip-text text-transparent">
                  Coordinate Response Faster.
                </span>
              </h1>

              <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
                <strong className="text-white">DisasterShield-AI</strong> is a
                unified disaster intelligence and emergency coordination
                platform built with Next.js, FastAPI, and SQLite. Sign in or
                create an account to access the protected command dashboard,
                interactive monitoring map, AI risk forecasts, and emergency
                services hub.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/register"
                  className="rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/30 transition hover:from-blue-500 hover:to-cyan-400"
                >
                  Create Responder Account
                </Link>
                <Link
                  href="/login"
                  className="rounded-xl border border-blue-400/30 bg-blue-500/10 px-6 py-3 text-sm font-semibold text-blue-100 transition hover:bg-blue-500/20"
                >
                  Sign In to Dashboard
                </Link>
              </div>
            </div>

            {/* Preview Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-blue-500/25 bg-[#071026]/95 p-5 shadow-xl">
                <div className="flex items-center justify-between border-b border-blue-500/15 pb-3">
                  <span className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                    Protected Modules Inside
                  </span>
                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                    JWT Protected
                  </span>
                </div>

                <div className="mt-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between rounded-xl border border-blue-500/15 bg-[#0b1736] p-3">
                    <span className="font-semibold text-white">
                      Command Dashboard (`/dashboard`)
                    </span>
                    <span className="text-cyan-300">Map • AI • Alerts</span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-blue-500/15 bg-[#0b1736] p-3">
                    <span className="font-semibold text-white">
                      Services Hub (`/services`)
                    </span>
                    <span className="text-emerald-300">SQLite CRUD</span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-blue-500/15 bg-[#0b1736] p-3">
                    <span className="font-semibold text-white">
                      Auth &amp; Session Guard
                    </span>
                    <span className="text-blue-300">Argon2 + HS256 JWT</span>
                  </div>
                </div>

                <p className="mt-4 text-[11px] leading-relaxed text-slate-400">
                  Backed by local SQLite persistence, USGS &amp; NASA EONET
                  feeds, Open-Meteo weather forecasts, and local Python ML risk
                  inference with zero external paid APIs.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Features Grid */}
        <section id="features" className="space-y-6">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl font-bold text-white sm:text-3xl">
              Core Platform Capabilities
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              Everything disaster coordinators need in one dark-mode command
              center.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="rounded-2xl border border-blue-500/15 bg-[#09142e]/90 p-6 transition hover:-translate-y-0.5 hover:border-cyan-400/35"
                >
                  <div
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${feat.tone}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-white">
                    {feat.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">
                    {feat.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Architecture & Security */}
        <section
          id="architecture"
          className="grid grid-cols-1 gap-6 lg:grid-cols-2"
        >
          <div className="rounded-3xl border border-blue-500/20 bg-[#09142e]/90 p-6">
            <div className="flex items-center gap-2.5 text-cyan-300">
              <ActivityIcon className="h-5 w-5" />
              <h2 className="text-lg font-bold text-white">
                Local-First Full-Stack Architecture
              </h2>
            </div>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-300">
              <li>• Next.js App Router frontend with Tailwind CSS v4</li>
              <li>• FastAPI REST API with Pydantic v2 schema validation</li>
              <li>• Local SQLite persistence for users, tokens &amp; services</li>
              <li>• Zero paid third-party AI tools or external API keys</li>
            </ul>
          </div>

          <div
            id="security"
            className="rounded-3xl border border-blue-500/20 bg-[#09142e]/90 p-6"
          >
            <div className="flex items-center gap-2.5 text-emerald-300">
              <ShieldAlertIcon className="h-5 w-5" />
              <h2 className="text-lg font-bold text-white">
                Authentication &amp; Access Security
              </h2>
            </div>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-300">
              <li>• Argon2 password hashing via `pwdlib` (no plain-text storage)</li>
              <li>• Signed HS256 JWT tokens with 24-hour expiration</li>
              <li>• Server-side token revocation on logout via SQLite</li>
              <li>• Protected `/dashboard`, `/services`, and `/api/services/*` routes</li>
            </ul>
          </div>
        </section>
      </main>

      <footer className="border-t border-blue-500/15 bg-[#040917] py-6 text-center text-xs text-slate-500">
        DisasterShield-AI • AI-Powered Disaster Prediction &amp; Emergency
        Response System
      </footer>
    </div>
  );
}
