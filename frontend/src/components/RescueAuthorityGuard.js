"use client";

import Link from "next/link";
import { LockIcon, ShieldCheckIcon } from "./Icons";
import { getDashboardPathForRole } from "@/lib/auth";
import { useSessionGuard } from "@/lib/useSessionGuard";

export default function RescueAuthorityGuard({ children }) {
  const {
    user,
    checking,
    accessDenied,
    deniedRole,
    connectionError,
    redirectTarget,
    retry,
    handleLogout,
  } = useSessionGuard({
    requiredRole: "RESCUE_AUTHORITY",
    loginPath: "/rescue/login",
  });

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050b1a] px-4">
        <div className="flex flex-col items-center gap-4 rounded-3xl border border-emerald-500/25 bg-[#09142e]/95 p-8 text-center shadow-2xl shadow-emerald-950/30">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white animate-pulse">
            <ShieldCheckIcon className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">
              Verifying Rescue Authority Access
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Validating JWT and RESCUE_AUTHORITY role in SQLite...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (redirectTarget) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050b1a] px-4">
        <div className="flex max-w-sm flex-col items-center gap-4 rounded-3xl border border-emerald-500/25 bg-[#09142e]/95 p-8 text-center shadow-2xl">
          <p className="text-sm font-semibold text-white">
            Redirecting to Rescue Login...
          </p>
          <p className="text-xs text-slate-400">
            Your rescue authority session is missing or expired.
          </p>
          <Link
            href={redirectTarget}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
          >
            Continue to Rescue Login
          </Link>
        </div>
      </div>
    );
  }

  if (connectionError && !accessDenied) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050b1a] px-4">
        <div className="max-w-md space-y-4 rounded-3xl border border-rose-500/30 bg-[#09142e]/95 p-7 text-center shadow-2xl">
          <p className="text-base font-bold text-white">
            Backend Verification Unavailable
          </p>
          <p className="text-xs leading-relaxed text-rose-200">
            {connectionError}
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={retry}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-emerald-500/30 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-emerald-500/15"
            >
              Rescue Login
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (accessDenied) {
    const roleHome = getDashboardPathForRole(deniedRole || user?.role);
    const roleHomeLabel =
      roleHome === "/admin" ? "Go to Admin Dashboard" : "Go to Command Dashboard";
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050b1a] px-4">
        <div className="max-w-md space-y-5 rounded-3xl border border-rose-500/35 bg-[#09142e]/95 p-8 text-center shadow-2xl shadow-emerald-950/30">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-500/35 bg-rose-500/15 text-rose-300">
            <LockIcon className="h-6 w-6" />
          </div>
          <div className="space-y-2">
            <span className="inline-block rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-200">
              403 • Restricted Area
            </span>
            <h1 className="text-xl font-bold text-white">
              Rescue Authority Privileges Required
            </h1>
            <p className="text-xs leading-relaxed text-slate-300">
              {connectionError ||
                `Your current account (${user?.email || "signed-in user"}) holds role "${deniedRole}". Only users with the RESCUE_AUTHORITY role can access the DisasterShield-AI Rescue Authority Dashboard.`}
            </p>
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-emerald-700/30 transition hover:from-emerald-500 hover:to-teal-500"
            >
              Sign In as Rescue Authority
            </button>
            <Link
              href={roleHome}
              className="rounded-xl border border-emerald-500/30 bg-[#0d193a] px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-emerald-500/15"
            >
              {roleHomeLabel}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!user) return null;

  return children({ user, onLogout: handleLogout });
}
