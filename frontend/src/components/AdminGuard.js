"use client";

import Link from "next/link";
import { LockIcon, ShieldCheckIcon } from "./Icons";
import { getDashboardPathForRole } from "@/lib/auth";
import { useSessionGuard } from "@/lib/useSessionGuard";

export default function AdminGuard({ children }) {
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
    requiredRole: "ADMIN",
    loginPath: "/admin/login",
  });

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050b1a] px-4">
        <div className="flex flex-col items-center gap-4 rounded-3xl border border-violet-500/25 bg-[#09142e]/95 p-8 text-center shadow-2xl shadow-violet-950/30">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white animate-pulse">
            <ShieldCheckIcon className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">
              Verifying Administrator Access
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Validating JWT and ADMIN role in SQLite...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (redirectTarget) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050b1a] px-4">
        <div className="flex max-w-sm flex-col items-center gap-4 rounded-3xl border border-violet-500/25 bg-[#09142e]/95 p-8 text-center shadow-2xl">
          <p className="text-sm font-semibold text-white">
            Redirecting to Admin Login...
          </p>
          <p className="text-xs text-slate-400">
            Your administrator session is missing or expired.
          </p>
          <Link
            href={redirectTarget}
            className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white hover:bg-violet-500"
          >
            Continue to Admin Login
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
              className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white hover:bg-violet-500"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-violet-500/30 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-violet-500/15"
            >
              Admin Login
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (accessDenied) {
    const roleHome = getDashboardPathForRole(deniedRole || user?.role);
    const roleHomeLabel =
      roleHome === "/rescue"
        ? "Go to Rescue Authority Console"
        : "Go to Command Dashboard";
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050b1a] px-4">
        <div className="max-w-md space-y-5 rounded-3xl border border-rose-500/35 bg-[#09142e]/95 p-8 text-center shadow-2xl shadow-violet-950/30">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-500/35 bg-rose-500/15 text-rose-300">
            <LockIcon className="h-6 w-6" />
          </div>
          <div className="space-y-2">
            <span className="inline-block rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-violet-200">
              403 • Restricted Area
            </span>
            <h1 className="text-xl font-bold text-white">
              Administrator Privileges Required
            </h1>
            <p className="text-xs leading-relaxed text-slate-300">
              {connectionError ||
                `Your current account (${user?.email || "signed-in user"}) holds role "${deniedRole}". Only users with the ADMIN role can access the DisasterShield-AI Admin Dashboard.`}
            </p>
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-violet-700/30 transition hover:from-violet-500 hover:to-indigo-500"
            >
              Sign In as Admin
            </button>
            <Link
              href={roleHome}
              className="rounded-xl border border-violet-500/30 bg-[#0d193a] px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-violet-500/15"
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
