import { apiRequest, buildQuery } from "./servicesApi";

export function fetchEmergencyAlerts(filters = {}) {
  return apiRequest(`/api/alerts${buildQuery(filters)}`);
}

export function toggleAlertAcknowledge(alertId) {
  return apiRequest(`/api/alerts/${alertId}/acknowledge`, {
    method: "POST",
  });
}

export function fetchLiveNotifications() {
  return apiRequest("/api/alerts/notifications");
}

export function fetchDashboardStats(filters = {}) {
  return apiRequest(`/api/alerts/dashboard-stats${buildQuery(filters)}`);
}

export function submitSosSignal(payload) {
  return apiRequest("/api/alerts/sos", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
