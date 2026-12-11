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
  registerUser,
  setStoredAuth,
} from "@/lib/auth";

const emptySubscribe = () => () => {};

export default function RegisterPage() {
  const router = useRouter();
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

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

  async function handleSubmit(e) {
    e.preventDefault();
    if (!isHydrated || submitting) return;
    setError("");

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Password and confirm password do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await registerUser({
        name: trimmedName,
        email: trimmedEmail,
        password,
        confirm_password: confirmPassword,
      });
      setStoredAuth(data.access_token, data.user);
      router.replace("/dashboard");
    } catch (err) {
      setError(err?.message || "Registration failed. Please try again.");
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
            Create Responder Account
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Register to access the DisasterShield-AI monitoring dashboard.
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
              htmlFor="register-name"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Full Name
            </label>
            <input
              id="register-name"
              name="name"
              type="text"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Asha Kumar"
              className="w-full rounded-xl border border-blue-500/25 bg-[#071026] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-cyan-400"
            />
          </div>

          <div>
            <label
              htmlFor="register-email"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Email Address
            </label>
            <input
              id="register-email"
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
                htmlFor="register-password"
                className="text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                Password (min 8 chars)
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
              id="register-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
              className="w-full rounded-xl border border-blue-500/25 bg-[#071026] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-cyan-400"
            />
          </div>

          <div>
            <label
              htmlFor="register-confirm-password"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Confirm Password
            </label>
            <input
              id="register-confirm-password"
              name="confirmPassword"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your password"
              className="w-full rounded-xl border border-blue-500/25 bg-[#071026] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition focus:border-cyan-400"
            />
          </div>

          <button
            type={isHydrated ? "submit" : "button"}
            disabled={!isHydrated || submitting}
            className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:from-blue-500 hover:to-cyan-400 disabled:opacity-60"
          >
            {!isHydrated
              ? "Preparing Form..."
              : submitting
              ? "Creating Account..."
              : "Create Account"}
          </button>

          <div className="flex items-center justify-between border-t border-blue-500/15 pt-4 text-xs text-slate-400">
            <Link href="/" className="hover:text-cyan-300">
              &larr; Public Landing
            </Link>
            <span>
              Already registered?{" "}
              <Link
                href="/login"
                className="font-semibold text-cyan-300 hover:text-cyan-200"
              >
                Sign in
              </Link>
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}
