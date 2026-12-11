import { apiRequest, buildQuery } from "./servicesApi";

export function fetchRescueOverview() {
  return apiRequest("/api/rescue/overview");
}

export function fetchRescueRequests(filters = {}) {
  const normalized =
    typeof filters === "string"
      ? { status_filter: filters }
      : filters;
  return apiRequest(`/api/rescue/requests${buildQuery(normalized)}`);
}

export function createRescueRequest(payload) {
  return apiRequest("/api/rescue/requests", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateRequestStatus(requestId, statusOrPayload) {
  const body =
    typeof statusOrPayload === "string"
      ? { status: statusOrPayload }
      : statusOrPayload;
  return apiRequest(`/api/rescue/requests/${requestId}/status`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function fetchRescueMissions(filters = {}) {
  const normalized =
    typeof filters === "string"
      ? { status_filter: filters }
      : filters;
  return apiRequest(`/api/rescue/missions${buildQuery(normalized)}`);
}

export function updateMissionStatus(missionId, statusOrPayload) {
  const body =
    typeof statusOrPayload === "string"
      ? { status: statusOrPayload }
      : statusOrPayload;
  return apiRequest(`/api/rescue/missions/${missionId}/status`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function fetchAssignedIncidents(filters = {}) {
  return apiRequest(`/api/rescue/incidents${buildQuery(filters)}`);
}

export function updateIncidentStatus(incidentId, status) {
  return apiRequest(`/api/rescue/incidents/${incidentId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function fetchRescueTeams(filters = {}) {
  return apiRequest(`/api/rescue/teams${buildQuery(filters)}`);
}

export function updateRescueTeamStatus(teamId, payload) {
  return apiRequest(`/api/rescue/teams/${teamId}/status`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function fetchRescueActivity() {
  return apiRequest("/api/rescue/activity");
}
