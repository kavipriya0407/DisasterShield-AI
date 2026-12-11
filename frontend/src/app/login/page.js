"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldAlertIcon } from "@/components/Icons";
import {
  clearStoredAuth,
  fetchCurrentUser,
  getDashboardPathForRole,
  getStoredToken,
  isJwtExpired,
  loginUser,
  setStoredAuth,
} from "@/lib/auth";

const emptySubscribe = () => () => {};


export default function LoginPage() {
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

  useEffect(() => {
    let active = true;
    if (typeof window !== "undefined") {
      const reason = new URLSearchParams(window.location.search).get("reason");
      if (reason === "expired") {
        Promise.resolve().then(() => {
          if (active) {
            setError("Your session has expired or is invalid. Please sign in again.");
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
          setError("Your session has expired. Please sign in again.");
        }
      });
      return () => {};
    }

    fetchCurrentUser(token)
      .then((verifiedUser) => {
        if (active) router.replace(getDashboardPathForRole(verifiedUser?.role));
      })
      .catch((err) => {
        if (!active) return;
        if (err?.status === 401 || err?.status === 403) {
          clearStoredAuth();
          setError(err?.message || "Your session has expired. Please sign in again.");
        } else {
          setError(err?.message || "Unable to reach backend authentication service.");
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
      setError("Please enter both your email and password.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await loginUser({ email: trimmedEmail, password });
      setStoredAuth(data.access_token, data.user);
      router.replace(getDashboardPathForRole(data?.user?.role));
    } catch (err) {
      setError(err?.message || "Invalid email or password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center px-4 py-10 sm:px-6">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="text-center">
          <Link href="/" className="inline-flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-cyan-500 to-indigo-600 text-white shadow-lg shadow-blue-500/25">
              <ShieldAlertIcon className="h-6 w-6" />
            </div>
            <span className="text-xl font-bold tracking-tight text-white">
              DisasterShield<span className="text-cyan-400">-AI</span>
            </span>
          </Link>
          <h1 className="mt-5 text-2xl font-bold text-white">
            Sign in to Command Center
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Access protected hazard dashboards and SQLite emergency services.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-4 rounded-3xl border border-blue-500/20 bg-[#09142e]/95 p-6 shadow-2xl shadow-black/40 sm:p-8"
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
              htmlFor="login-email"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Email Address
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="responder@example.com"
              className="w-full rounded-xl border border-blue-500/25 bg-[#071026] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-cyan-400"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                Password
              </label>
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="text-xs font-medium text-cyan-300 hover:text-cyan-200"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-xl border border-blue-500/25 bg-[#071026] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-cyan-400"
            />
          </div>

          <button
            type={isHydrated ? "submit" : "button"}
            disabled={!isHydrated || submitting}
            className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:from-blue-500 hover:to-cyan-400 disabled:opacity-60"
          >
            {!isHydrated
              ? "Preparing Sign In..."
              : submitting
              ? "Signing In..."
              : "Sign In"}
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-blue-500/15 pt-4 text-xs text-slate-400">
            <Link href="/" className="hover:text-cyan-300">
              &larr; Public Landing
            </Link>
            <Link href="/rescue/login" className="font-medium text-emerald-300 hover:text-emerald-200">
              Rescue Portal
            </Link>
            <Link href="/admin/login" className="font-medium text-violet-300 hover:text-violet-200">
              Admin Login
            </Link>
            <span>
              New user?{" "}
              <Link
                href="/register"
                className="font-semibold text-cyan-300 hover:text-cyan-200"
              >
                Create account
              </Link>
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}
