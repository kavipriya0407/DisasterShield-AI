"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LockIcon, ShieldCheckIcon } from "@/components/Icons";
import {
  clearStoredAuth,
  fetchCurrentUser,
  getDashboardPathForRole,
  getStoredToken,
  isJwtExpired,
  loginUser,
  logoutUser,
  setStoredAuth,
} from "@/lib/auth";

const emptySubscribe = () => () => {};

export default function RescueLoginPage() {
  const router = useRouter();
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [nonRescueBanner, setNonRescueBanner] = useState(null);

  useEffect(() => {
    let active = true;
    if (typeof window !== "undefined") {
      const reason = new URLSearchParams(window.location.search).get("reason");
      if (reason === "expired") {
        Promise.resolve().then(() => {
          if (active) {
            setError("Your rescue authority session has expired. Please sign in again.");
          }
        });
      }
    }

    const token = getStoredToken();
    if (!token) return () => {};

    if (isJwtExpired(token)) {
      clearStoredAuth();
      Promise.resolve().then(() => {
        if (active) {
          setError("Your rescue authority session has expired. Please sign in again.");
        }
      });
      return () => {};
    }

    fetchCurrentUser(token)
      .then((verifiedUser) => {
        if (!active) return;
        if (String(verifiedUser?.role || "").toUpperCase() === "RESCUE_AUTHORITY") {
          router.replace("/rescue");
        } else {
          setNonRescueBanner(verifiedUser);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err?.status === 401 || err?.status === 403) {
          clearStoredAuth();
          setError(err?.message || "Your rescue authority session has expired. Please sign in again.");
        } else {
          setError(err?.message || "Unable to verify session with FastAPI backend.");
        }
      });

    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!isHydrated || submitting) return;
    setError("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Please enter both your rescue authority email and password.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await loginUser({ email: trimmedEmail, password });
      const role = String(data?.user?.role || "").toUpperCase();

      if (role !== "RESCUE_AUTHORITY") {
        await logoutUser(data.access_token);
        setError(
          `Access denied: RESCUE_AUTHORITY role required. Account "${data?.user?.email}" has role "${data?.user?.role || "unknown"}".`
        );
        return;
      }

      setStoredAuth(data.access_token, data.user);
      router.replace("/rescue");
    } catch (err) {
      setError(err?.message || "Invalid rescue authority credentials.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSwitchFromResponder() {
    await logoutUser();
    setNonRescueBanner(null);
    setError("");
  }

  return (
    <div className="relative flex min-h-screen flex-col justify-center overflow-hidden bg-[#050b1a] px-4 py-10 sm:px-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/4 top-10 h-80 w-80 rounded-full bg-emerald-600/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-10 right-1/4 h-80 w-80 rounded-full bg-teal-600/15 blur-3xl"
      />

      <div className="relative mx-auto w-full max-w-md space-y-6">
        <div className="text-center">
          <Link href="/" className="inline-flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-600 text-white shadow-lg shadow-emerald-600/30">
              <ShieldCheckIcon className="h-6 w-6" />
            </div>
            <span className="text-xl font-bold tracking-tight text-white">
              DisasterShield<span className="text-emerald-400">-AI</span>
            </span>
          </Link>

          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-200">
            <LockIcon className="h-3.5 w-3.5" />
            RESCUE_AUTHORITY Role Verification Required
          </div>

          <h1 className="mt-3 text-2xl font-bold text-white">
            Rescue Authority Console
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Sign in with a <code className="text-emerald-300">RESCUE_AUTHORITY</code> account to coordinate assigned incidents, rescue requests, field missions, and rescue teams.
          </p>
        </div>

        {nonRescueBanner && (
          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-100">
            <p className="font-semibold">
              Signed in as {nonRescueBanner.email} ({nonRescueBanner.role})
            </p>
            <p className="mt-1 text-amber-200/80">
              This session does not have RESCUE_AUTHORITY privileges. Sign out to log in with a RESCUE_AUTHORITY account or return to your responder dashboard.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleSwitchFromResponder}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500"
              >
                Sign Out &amp; Switch
              </button>
              <Link
                href={getDashboardPathForRole(nonRescueBanner.role)}
                className="rounded-lg border border-emerald-400/30 px-3 py-1.5 font-semibold text-slate-200 hover:bg-emerald-500/15"
              >
                Go to Dashboard
              </Link>
            </div>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-4 rounded-3xl border border-emerald-500/25 bg-[#09142e]/95 p-6 shadow-2xl shadow-black/50 sm:p-8"
        >
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-medium text-rose-200"
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="rescue-email"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Rescue Authority Email
            </label>
            <input
              id="rescue-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="authority@disastershield.ai"
              className="w-full rounded-xl border border-emerald-500/25 bg-[#071026] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-400"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="rescue-password"
                className="text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                Password
              </label>
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="text-xs font-medium text-emerald-300 hover:text-emerald-200"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            <input
              id="rescue-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter rescue authority password"
              className="w-full rounded-xl border border-emerald-500/25 bg-[#071026] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-emerald-400"
            />
          </div>

          <button
            type={isHydrated ? "submit" : "button"}
            disabled={!isHydrated || submitting}
            className="w-full rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 py-2.5 text-sm font-bold text-white shadow-lg shadow-emerald-700/30 transition hover:from-emerald-500 hover:to-cyan-500 disabled:opacity-60"
          >
            {!isHydrated
              ? "Preparing Rescue Authority Sign In..."
              : submitting
              ? "Verifying RESCUE_AUTHORITY Role..."
              : "Sign In to Rescue Authority Console"}
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-500/15 pt-4 text-xs text-slate-400">
            <Link href="/" className="hover:text-emerald-300">
              &larr; Public Landing
            </Link>
            <Link
              href="/admin/login"
              className="font-medium text-violet-300 hover:text-violet-200"
            >
              Admin Login
            </Link>
            <Link
              href="/login"
              className="font-semibold text-emerald-300 hover:text-emerald-200"
            >
              Responder Sign In &rarr;
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
