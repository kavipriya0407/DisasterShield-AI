"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  clearStoredAuth,
  fetchCurrentUser,
  getDashboardPathForRole,
  getStoredToken,
  isJwtExpired,
  logoutUser,
} from "@/lib/auth";

const WATCHDOG_TIMEOUT_MS = 10000;

export function useSessionGuard({
  requiredRole = null,
  loginPath = "/login",
  redirectByRole = false,
} = {}) {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [deniedRole, setDeniedRole] = useState("");
  const [connectionError, setConnectionError] = useState("");
  const [redirectTarget, setRedirectTarget] = useState("");

  const runVerification = useCallback(
    (isMounted = () => true) => {
      const token = getStoredToken();
      if (!token) {
        clearStoredAuth();
        Promise.resolve().then(() => {
          if (!isMounted()) return;
          setRedirectTarget(loginPath);
          setChecking(false);
        });
        router.replace(loginPath);
        return () => {};
      }

      if (isJwtExpired(token)) {
        clearStoredAuth();
        const expiredTarget = `${loginPath}?reason=expired`;
        Promise.resolve().then(() => {
          if (!isMounted()) return;
          setRedirectTarget(expiredTarget);
          setChecking(false);
        });
        router.replace(expiredTarget);
        return () => {};
      }

      let settled = false;
      const watchdog = setTimeout(() => {
        if (!settled && isMounted()) {
          settled = true;
          setConnectionError(
            "Session verification timed out. Please verify the FastAPI backend is reachable and retry."
          );
          setChecking(false);
        }
      }, WATCHDOG_TIMEOUT_MS);

      fetchCurrentUser(token)
        .then((verifiedUser) => {
          if (settled || !isMounted()) return;
          settled = true;
          clearTimeout(watchdog);

          const role = String(verifiedUser?.role || "").toUpperCase();

          if (redirectByRole) {
            const roleHome = getDashboardPathForRole(role);
            if (roleHome !== "/dashboard") {
              setUser(verifiedUser);
              setRedirectTarget(roleHome);
              setChecking(false);
              router.replace(roleHome);
              return;
            }
          }

          if (requiredRole && role !== requiredRole.toUpperCase()) {
            setUser(verifiedUser);
            setDeniedRole(verifiedUser?.role || "USER");
            setAccessDenied(true);
            setConnectionError("");
            setChecking(false);
            return;
          }

          setUser(verifiedUser);
          setAccessDenied(false);
          setConnectionError("");
          setRedirectTarget("");
          setChecking(false);
        })
        .catch((err) => {
          if (settled || !isMounted()) return;
          settled = true;
          clearTimeout(watchdog);

          if (err?.status === 401) {
            clearStoredAuth();
            const expiredTarget = `${loginPath}?reason=expired`;
            setRedirectTarget(expiredTarget);
            setChecking(false);
            router.replace(expiredTarget);
            return;
          }

          if (err?.status === 403) {
            clearStoredAuth();
            setAccessDenied(true);
            setConnectionError(err?.message || "Account access forbidden.");
            setChecking(false);
            return;
          }

          setConnectionError(
            err?.message || "Unable to verify session with FastAPI backend."
          );
          setChecking(false);
        });

      return () => {
        settled = true;
        clearTimeout(watchdog);
      };
    },
    [loginPath, redirectByRole, requiredRole, router]
  );

  useEffect(() => {
    let active = true;
    const cancel = runVerification(() => active);

    function handleAuthExpired() {
      if (!active) return;
      const expiredTarget = `${loginPath}?reason=expired`;
      setRedirectTarget(expiredTarget);
      setChecking(false);
      router.replace(expiredTarget);
    }

    if (typeof window !== "undefined") {
      window.addEventListener("disastershield:auth-expired", handleAuthExpired);
    }

    return () => {
      active = false;
      cancel?.();
      if (typeof window !== "undefined") {
        window.removeEventListener(
          "disastershield:auth-expired",
          handleAuthExpired
        );
      }
    };
  }, [loginPath, router, runVerification]);

  const retry = useCallback(() => {
    setChecking(true);
    setConnectionError("");
    setRedirectTarget("");
    runVerification(() => true);
  }, [runVerification]);

  const handleLogout = useCallback(async () => {
    await logoutUser();
    setUser(null);
    router.replace(loginPath);
  }, [loginPath, router]);

  return {
    user,
    checking,
    accessDenied,
    deniedRole,
    connectionError,
    redirectTarget,
    retry,
    handleLogout,
  };
}
