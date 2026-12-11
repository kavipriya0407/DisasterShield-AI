"use client";

import { useEffect, useMemo, useState } from "react";
import DisasterMap from "@/components/DisasterMap";
import {
  fetchAssignedIncidents,
  fetchRescueRequests,
  fetchRescueTeams,
} from "@/lib/rescueApi";
import { fetchAmbulances, fetchHospitals } from "@/lib/servicesApi";

const REGION_ID = {
  "Metro Basin": "metro",
  "Coastal Zone": "coastal",
  "Highland Sector": "highland",
};

function hashPos(seed) {
  let h = 0;
  for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return { x: 15 + (h % 65), y: 15 + ((h * 7) % 60) };
}

function typeOf(title) {
  const t = String(title || "").toLowerCase();
  if (t.includes("flood")) return "Flood";
  if (t.includes("cyclone") || t.includes("storm")) return "Cyclone";
  if (t.includes("wildfire") || t.includes("fire")) return "Wildfire";
  if (t.includes("landslide")) return "Landslide";
  if (t.includes("earthquake")) return "Earthquake";
  return "Flood";
}

export default function RescueMapSection({ onOpenRequests }) {
  const [incidents, setIncidents] = useState([]);
  const [requests, setRequests] = useState([]);
  const [teams, setTeams] = useState([]);
  const [ambulances, setAmbulances] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchAssignedIncidents(),
      fetchRescueRequests(),
      fetchRescueTeams(),
      fetchAmbulances(),
      fetchHospitals(),
    ])
      .then(([inc, req, tms, ambs, hosps]) => {
        if (!active) return;
        setIncidents(inc || []);
        setRequests(req || []);
        setTeams(tms || []);
        setAmbulances(ambs || []);
        setHospitals(hosps || []);
        setError("");
      })
      .catch((e) => {
        if (active) setError(e?.message || "Failed to load affected locations.");
      });
    return () => {
      active = false;
    };
  }, []);

  const markers = useMemo(() => {
    const fromInc = incidents.map((it) => ({
      id: `inc-${it.id}`,
      title: it.title,
      type: typeOf(it.title),
      region: REGION_ID[it.region] || "metro",
      severity: it.severity,
      status: it.status,
      source: "SQLite Alert",
      coordinates: it.region,
      ...hashPos(it.title),
      radius: it.severity === "Critical" ? 14 : 10,
      affectedEstimate: it.region,
      summary: it.summary,
    }));
    const fromReq = requests
      .filter((r) => r.status !== "Completed")
      .map((r) => ({
        id: `req-${r.id}`,
        title: r.title,
        type: typeOf(r.title),
        region: REGION_ID[r.region] || "metro",
        severity: r.severity,
        status: r.status,
        source: "Rescue Request",
        coordinates: r.location,
        ...hashPos(r.location + r.title),
        radius: 11,
        affectedEstimate: `${r.affected_people} affected`,
        summary: r.description,
      }));
    return [...fromInc, ...fromReq];
  }, [incidents, requests]);

  const units = useMemo(() => {
    const tUnits = teams.map((t) => ({
      id: `ra-team-${t.id}`,
      category: "team",
      kind: t.team_code,
      label: t.name,
      region: t.region,
      status: `${t.availability} (${t.deployment_status})`,
      detail: `${t.members_count} personnel • Zone: ${t.assigned_zone}`,
      ...hashPos(t.team_code + t.region),
    }));
    const aUnits = ambulances.map((a) => ({
      id: `ra-amb-${a.id}`,
      category: "ambulance",
      kind: a.vehicle_id,
      label: `${a.vehicle_id} (${a.location})`,
      region: a.region,
      status: a.availability,
      detail: `Assigned: ${a.assigned_to}`,
      ...hashPos(a.vehicle_id + a.region),
    }));
    const hUnits = hospitals.map((h) => ({
      id: `ra-hosp-${h.id}`,
      category: "hospital",
      kind: "Hospital",
      label: h.name,
      region: h.region,
      status: `${h.available_beds}/${h.total_beds} beds`,
      detail: `${h.address} • ICU ${h.icu_available}/${h.icu_total}`,
      ...hashPos(h.name + h.region),
    }));
    return [...tUnits, ...aUnits, ...hUnits];
  }, [teams, ambulances, hospitals]);

  const filtered =
    filter === "all" ? markers : markers.filter((m) => m.type === filter);

  return (
    <div className="space-y-4">
      {error && (
        <p className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-xs text-rose-200">
          {error}
        </p>
      )}
      <DisasterMap
        markers={filtered}
        units={units}
        selectedMarkerId={selectedId}
        onSelectMarker={setSelectedId}
        disasterFilter={filter}
        onFilterChange={setFilter}
        onOpenSos={() => onOpenRequests?.()}
      />
      <p className="text-xs text-slate-500">
        Affected zones, rescue teams, ambulances, and hospitals are loaded from
        SQLite.
      </p>
    </div>
  );
}
