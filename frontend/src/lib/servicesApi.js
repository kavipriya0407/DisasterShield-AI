import {
  clearStoredAuth,
  getApiBaseUrl,
  getDisplayBackendUrl,
  getStoredToken,
} from "./auth";

export { getApiBaseUrl, getDisplayBackendUrl };

export function buildQuery(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "" && value !== "all") {
      sp.set(key, String(value));
    }
  });
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

const API_REQUEST_TIMEOUT_MS = 12000;

export async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeoutId = controller
    ? setTimeout(() => controller.abort(), API_REQUEST_TIMEOUT_MS)
    : null;

  let res;
  try {
    res = await fetch(`${getApiBaseUrl()}${path}`, {
      ...options,
      signal: options.signal || controller?.signal,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
    });
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new Error(
        `Request timed out connecting to FastAPI backend at ${getDisplayBackendUrl()}.`
      );
    }
    throw new Error(
      `Cannot connect to FastAPI backend at ${getDisplayBackendUrl()}.`
    );
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  if (res.status === 401) {
    clearStoredAuth();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("disastershield:auth-expired"));
    }
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const text = await res.text();
      if (text) {
        const errData = JSON.parse(text);
        if (typeof errData?.detail === "string") {
          message = errData.detail;
        } else if (Array.isArray(errData?.detail) && errData.detail[0]?.msg) {
          message = errData.detail[0].msg;
        }
      }
    } catch {
      if (res.status >= 500) {
        message = `Cannot connect to FastAPI backend at ${getDisplayBackendUrl()}.`;
      }
    }
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }

  return res.json();
}

export function fetchServicesSummary(filters = {}) {
  return apiRequest(`/api/services/summary${buildQuery(filters)}`);
}

// Ambulances
export function fetchAmbulances(filters) {
  return apiRequest(`/api/services/ambulances${buildQuery(filters)}`);
}
export function createAmbulance(payload) {
  return apiRequest("/api/services/ambulances", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export function updateAmbulance(id, payload) {
  return apiRequest(`/api/services/ambulances/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
export function deleteAmbulance(id) {
  return apiRequest(`/api/services/ambulances/${id}`, {
    method: "DELETE",
  });
}

// Hospitals
export function fetchHospitals(filters) {
  return apiRequest(`/api/services/hospitals${buildQuery(filters)}`);
}
export function createHospital(payload) {
  return apiRequest("/api/services/hospitals", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export function updateHospital(id, payload) {
  return apiRequest(`/api/services/hospitals/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
export function deleteHospital(id) {
  return apiRequest(`/api/services/hospitals/${id}`, {
    method: "DELETE",
  });
}

// Fire & Rescue Teams
export function fetchFireTeams(filters) {
  return apiRequest(`/api/services/fire-teams${buildQuery(filters)}`);
}
export function createFireTeam(payload) {
  return apiRequest("/api/services/fire-teams", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export function updateFireTeam(id, payload) {
  return apiRequest(`/api/services/fire-teams/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
export function deleteFireTeam(id) {
  return apiRequest(`/api/services/fire-teams/${id}`, {
    method: "DELETE",
  });
}

// Emergency Resources
export function fetchResources(filters) {
  return apiRequest(`/api/services/resources${buildQuery(filters)}`);
}
export function createResource(payload) {
  return apiRequest("/api/services/resources", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export function updateResource(id, payload) {
  return apiRequest(`/api/services/resources/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
export function allocateResource(id, payload) {
  return apiRequest(`/api/services/resources/${id}/allocate`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
export function deleteResource(id) {
  return apiRequest(`/api/services/resources/${id}`, {
    method: "DELETE",
  });
}
