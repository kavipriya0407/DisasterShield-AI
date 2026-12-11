import Link from "next/link";
import { ShieldAlertIcon } from "./Icons";

export default function Footer() {
  return (
    <footer className="mt-12 border-t border-blue-500/15 bg-[#040917] text-slate-400">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5 text-white">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-cyan-500">
                <ShieldAlertIcon className="h-5 w-5 text-white" />
              </div>
              <span className="text-base font-bold">
                DisasterShield<span className="text-cyan-400">-AI</span>
              </span>
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              AI-Powered Disaster Prediction and Emergency Response System.
              Built with Next.js, FastAPI, NumPy ML, Open-Meteo, and SQLite.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Platform Links
            </h3>
            <ul className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <li>
                <Link href="/dashboard#overview" className="hover:text-cyan-300">
                  Overview
                </Link>
              </li>
              <li>
                <Link href="/dashboard#map" className="hover:text-cyan-300">
                  Monitoring Map
                </Link>
              </li>
              <li>
                <Link href="/dashboard#alerts" className="hover:text-cyan-300">
                  Emergency Alerts
                </Link>
              </li>
              <li>
                <Link href="/dashboard#ai-risk" className="hover:text-cyan-300">
                  AI Prediction
                </Link>
              </li>
              <li>
                <Link href="/services" className="hover:text-cyan-300">
                  Services Hub
                </Link>
              </li>
              <li>
                <Link href="/dashboard#weather" className="hover:text-cyan-300">
                  Weather Telemetry
                </Link>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-blue-500/15 bg-[#081229] p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
              Emergency Operations Notice
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Live weather, USGS/EONET telemetry, and SQLite command data power
              this console. In an immediate life-safety emergency, always
              contact your local official emergency number (e.g., 112 / 911).
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-2 border-t border-blue-500/10 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>DisasterShield-AI • Command &amp; Coordination Platform</p>
          <p>Live FastAPI + SQLite + Open-Meteo Integration</p>
        </div>
      </div>
    </footer>
  );
}
