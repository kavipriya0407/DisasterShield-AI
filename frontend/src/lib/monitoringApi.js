import { apiRequest, buildQuery } from "./servicesApi";

export function fetchMonitoringOverview() {
  return apiRequest("/api/monitoring/overview");
}

export function fetchMonitoringIncidents(filters = {}) {
  return apiRequest(`/api/monitoring/incidents${buildQuery(filters)}`);
}

export function syncMonitoringFeeds() {
  return apiRequest("/api/monitoring/sync", {
    method: "POST",
  });
}

export function fetchLiveWeatherTelemetry() {
  return apiRequest("/api/monitoring/weather");
}

export function createMonitoringIncident(payload) {
  return apiRequest("/api/monitoring/incidents", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateMonitoringIncident(id, payload) {
  return apiRequest(`/api/monitoring/incidents/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteMonitoringIncident(id) {
  return apiRequest(`/api/monitoring/incidents/${id}`, {
    method: "DELETE",
  });
}
