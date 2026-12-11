const TOKEN_KEY = "disastershield_token";
const USER_KEY = "disastershield_user";
const AUTH_REQUEST_TIMEOUT_MS = 8000;

export function getApiBaseUrl() {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  // Use relative /api/* paths in the browser so Next.js proxies cleanly to FastAPI
  if (typeof window !== "undefined") {
    return "";
  }
  return "http://127.0.0.1:8000";
}

export function getDisplayBackendUrl() {
  return process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
}

export function getDashboardPathForRole(role) {
  const normalized = String(role || "").trim().toUpperCase();
  if (normalized === "ADMIN") return "/admin";
  if (normalized === "RESCUE_AUTHORITY") return "/rescue";
  return "/dashboard";
}

export class AuthApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = "AuthApiError";
    this.status = status;
  }
}

export function decodeJwtPayload(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3 || typeof atob !== "function") return null;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

export function isJwtExpired(token) {
  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload.exp !== "number") {
    return !payload;
  }
  return payload.exp * 1000 <= Date.now();
}

export function getStoredToken() {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getStoredUser() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredAuth(token, user) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TOKEN_KEY, token);
    window.localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredAuth() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(USER_KEY);
  } catch {
    // Ignore storage errors
  }
}

async function parseError(res, fallback) {
  try {
    const text = await res.text();
    if (!text) {
      if (res.status >= 500) {
        return `Backend service unavailable at ${getDisplayBackendUrl()} (HTTP ${res.status}).`;
      }
      return fallback;
    }
    const data = JSON.parse(text);
    if (typeof data?.detail === "string") return data.detail;
    if (Array.isArray(data?.detail) && data.detail[0]?.msg) {
      return data.detail[0].msg;
    }
  } catch {
    if (res.status >= 500) {
      return `Cannot connect to FastAPI backend at ${getDisplayBackendUrl()} (HTTP ${res.status}). Make sure FastAPI is running on port 8000.`;
    }
  }
  return fallback;
}

async function authFetch(path, options = {}, fallbackError = "Request failed") {
  const apiBase = getApiBaseUrl();
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeoutId = controller
    ? setTimeout(() => controller.abort(), AUTH_REQUEST_TIMEOUT_MS)
    : null;

  let res;
  try {
    res = await fetch(`${apiBase}${path}`, {
      ...options,
      signal: options.signal || controller?.signal,
    });
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new AuthApiError(
        `Session verification timed out connecting to FastAPI at ${getDisplayBackendUrl()}. Check that the backend server is running.`,
        504
      );
    }
    throw new AuthApiError(
      `Cannot connect to FastAPI backend at ${getDisplayBackendUrl()}. Make sure FastAPI is running on port 8000.`,
      0
    );
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  if (!res.ok) {
    const message = await parseError(res, `${fallbackError} (${res.status})`);
    throw new AuthApiError(message, res.status);
  }

  return res.json();
}

export async function registerUser({ name, email, password, confirm_password }) {
  return authFetch(
    "/api/auth/register",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password, confirm_password }),
    },
    "Registration failed"
  );
}

export async function loginUser({ email, password }) {
  return authFetch(
    "/api/auth/login",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    },
    "Invalid email or password"
  );
}

export async function fetchCurrentUser(token) {
  const activeToken = token || getStoredToken();
  if (!activeToken) {
    throw new AuthApiError("No authentication token found.", 401);
  }
  if (isJwtExpired(activeToken)) {
    clearStoredAuth();
    throw new AuthApiError("Your session has expired. Please log in again.", 401);
  }
  const user = await authFetch(
    "/api/auth/me",
    {
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${activeToken}`,
      },
    },
    "Session invalid or expired"
  );
  setStoredAuth(activeToken, user);
  return user;
}

export async function logoutUser(token) {
  const activeToken = token || getStoredToken();
  if (activeToken) {
    try {
      await authFetch("/api/auth/logout", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${activeToken}`,
        },
      });
    } catch {
      // Clear local session even if backend logout request fails
    }
  }
  clearStoredAuth();
}
