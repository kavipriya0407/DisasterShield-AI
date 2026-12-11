import { apiRequest, buildQuery } from "./servicesApi";

export function fetchPredictionModels() {
  return apiRequest("/api/predictions/models");
}

export function fetchLatestPredictions({ region = "Metro Basin", timeframe = "24h" } = {}) {
  return apiRequest(`/api/predictions/latest${buildQuery({ region, timeframe })}`);
}

export function runRiskPrediction(payload) {
  return apiRequest("/api/predictions/run", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchPredictionHistory(filters = {}) {
  return apiRequest(`/api/predictions/history${buildQuery(filters)}`);
}

export function deletePredictionRecord(id) {
  return apiRequest(`/api/predictions/history/${id}`, {
    method: "DELETE",
  });
}
