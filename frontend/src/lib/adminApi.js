import { apiRequest, buildQuery } from "./servicesApi";

// Overview & Reports (SQLite live aggregations)
export function fetchAdminOverview() {
  return apiRequest("/api/admin/overview");
}

export function fetchAdminReports() {
  return apiRequest("/api/admin/reports");
}

// Users & Rescue Authorities Management
export function fetchAdminUsers(filters) {
  return apiRequest(`/api/admin/users${buildQuery(filters)}`);
}

export function createAdminUser(payload) {
  return apiRequest("/api/admin/users", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateAdminUser(id, payload) {
  return apiRequest(`/api/admin/users/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteAdminUser(id) {
  return apiRequest(`/api/admin/users/${id}`, {
    method: "DELETE",
  });
}

// Disaster Alerts Management
export function fetchAdminAlerts(filters) {
  return apiRequest(`/api/admin/alerts${buildQuery(filters)}`);
}

export function createAdminAlert(payload) {
  return apiRequest("/api/admin/alerts", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateAdminAlert(id, payload) {
  return apiRequest(`/api/admin/alerts/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteAdminAlert(id) {
  return apiRequest(`/api/admin/alerts/${id}`, {
    method: "DELETE",
  });
}

// System Settings
export function fetchAdminSettings() {
  return apiRequest("/api/admin/settings");
}

export function updateAdminSettings(settingsMap) {
  return apiRequest("/api/admin/settings", {
    method: "PUT",
    body: JSON.stringify({ settings: settingsMap }),
  });
}
