"use client";

import Link from "next/link";
import { ShieldAlertIcon } from "./Icons";
import { useSessionGuard } from "@/lib/useSessionGuard";

export default function AuthGuard({ children, redirectByRole = false }) {
  const {
    user,
    checking,
    accessDenied,
    connectionError,
    redirectTarget,
    retry,
    handleLogout,
  } = useSessionGuard({
    loginPath: "/login",
    redirectByRole,
  });

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050b1a] px-4">
        <div className="flex flex-col items-center gap-4 rounded-3xl border border-blue-500/20 bg-[#09142e]/90 p-8 text-center shadow-2xl">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-cyan-500 text-white animate-pulse">
            <ShieldAlertIcon className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">
              Verifying DisasterShield-AI Session
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Checking JWT authentication...
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (redirectTarget) {
    const isRoleRedirect =
      redirectTarget.startsWith("/admin") || redirectTarget.startsWith("/rescue");
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050b1a] px-4">
        <div className="flex max-w-sm flex-col items-center gap-4 rounded-3xl border border-blue-500/20 bg-[#09142e]/90 p-8 text-center shadow-2xl">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 to-cyan-500 text-white">
            <ShieldAlertIcon className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">
              {isRoleRedirect
                ? "Opening Role Dashboard..."
                : "Redirecting to Sign In..."}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {isRoleRedirect
                ? `Routing ${user?.role || "account"} to your command workspace.`
                : "Your session is missing or expired."}
            </p>
          </div>
          <Link
            href={redirectTarget}
            className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400"
          >
            Continue
          </Link>
        </div>
      </div>
    );
  }

  if (connectionError || accessDenied) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050b1a] px-4">
        <div className="max-w-md space-y-4 rounded-3xl border border-rose-500/30 bg-[#09142e]/95 p-7 text-center shadow-2xl">
          <p className="text-base font-bold text-white">
            {accessDenied
              ? "Account Access Restricted"
              : "Backend Verification Unavailable"}
          </p>
          <p className="text-xs leading-relaxed text-rose-200">
            {connectionError || "Unable to verify your account access."}
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={retry}
              className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-blue-500/30 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-blue-500/15"
            >
              Back to Login
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!user) return null;

  return children({ user, onLogout: handleLogout });
}
