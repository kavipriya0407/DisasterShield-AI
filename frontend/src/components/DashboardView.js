"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Sidebar from "@/components/Sidebar";
import OverviewStats from "@/components/OverviewStats";
import DisasterMap from "@/components/DisasterMap";
import EmergencyAlerts from "@/components/EmergencyAlerts";
import RiskPredictionSection from "@/components/RiskPredictionSection";
import EmergencyServices from "@/components/EmergencyServices";
import WeatherMonitoring from "@/components/WeatherMonitoring";
import RecentActivity from "@/components/RecentActivity";
import EmergencySosModal from "@/components/EmergencySosModal";
import Footer from "@/components/Footer";
import { ShieldAlertIcon } from "@/components/Icons";
import {
  fetchDashboardStats,
  fetchEmergencyAlerts,
  fetchLiveNotifications,
  toggleAlertAcknowledge,
} from "@/lib/alertsApi";
import { fetchMonitoringIncidents } from "@/lib/monitoringApi";
import { fetchLatestPredictions } from "@/lib/predictionsApi";
import {
  fetchAmbulances,
  fetchFireTeams,
  fetchHospitals,
  fetchServicesSummary,
} from "@/lib/servicesApi";

const REGION_SLUG_TO_NAME = {
  all: "all",
  coastal: "Coastal Zone",
  metro: "Metro Basin",
  highland: "Highland Sector",
};

const REGION_TO_SLUG = {
  "Coastal Zone": "coastal",
  "Metro Basin": "metro",
  "Highland Sector": "highland",
};

function resolveInitialRegionSlug(user) {
  const role = String(user?.role || "").toUpperCase();
  const reg = String(user?.region || "").trim();
  if (role === "ADMIN" || !reg || reg.toLowerCase() === "all regions") {
    return "all";
  }
  return REGION_TO_SLUG[reg] || "all";
}

function regionAnchor(region, seed) {
  let h = 0;
  for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) % 997;
  const r = String(region || "").toLowerCase();
  if (r.includes("coastal")) {
    return { x: 74 + (h % 18), y: 24 + ((h * 7) % 50) };
  }
  if (r.includes("highland")) {
    return { x: 14 + (h % 24), y: 16 + ((h * 7) % 34) };
  }
  if (r.includes("metro")) {
    return { x: 36 + (h % 28), y: 38 + ((h * 7) % 34) };
  }
  return { x: 18 + (h % 66), y: 18 + ((h * 7) % 62) };
}

function inferHazardType(title, explicitType) {
  if (explicitType) return explicitType;
  const t = String(title || "").toLowerCase();
  if (t.includes("flood")) return "Flood";
  if (t.includes("cyclone") || t.includes("gale") || t.includes("storm"))
    return "Cyclone";
  if (t.includes("fire") || t.includes("smoke")) return "Wildfire";
  if (t.includes("slope") || t.includes("landslide")) return "Landslide";
  if (t.includes("earthquake") || t.includes("seismic")) return "Earthquake";
  return "Flood";
}

export default function DashboardView({ user, onLogout }) {
  const [selectedRegion, setSelectedRegion] = useState(() =>
    resolveInitialRegionSlug(user)
  );
  const [disasterFilter, setDisasterFilter] = useState("all");
  const [selectedMarkerId, setSelectedMarkerId] = useState(null);
  const [sosOpen, setSosOpen] = useState(false);

  const [alerts, setAlerts] = useState([]);
  const [notifications, setNotifications] = useState(null);
  const [dashboardStats, setDashboardStats] = useState(null);
  const [monitoringIncidents, setMonitoringIncidents] = useState([]);
  const [servicesSummary, setServicesSummary] = useState(null);
  const [ambulances, setAmbulances] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [fireTeams, setFireTeams] = useState([]);
  const [latestPredictions, setLatestPredictions] = useState([]);

  const regionParam = REGION_SLUG_TO_NAME[selectedRegion] || "all";

  const fetchDashboardData = useCallback(async () => {
    const filterOpts = regionParam === "all" ? {} : { region: regionParam };
    const predRegion = regionParam === "all" ? "Metro Basin" : regionParam;

    const [
      alertsRes,
      notifRes,
      statsRes,
      monRes,
      sumRes,
      ambRes,
      hospRes,
      fireRes,
      predRes,
    ] = await Promise.all([
      fetchEmergencyAlerts(filterOpts),
      fetchLiveNotifications(),
      fetchDashboardStats({ region: regionParam }),
      fetchMonitoringIncidents(),
      fetchServicesSummary(filterOpts),
      fetchAmbulances(filterOpts),
      fetchHospitals(filterOpts),
      fetchFireTeams(filterOpts),
      fetchLatestPredictions({ region: predRegion, timeframe: "24h" }),
    ]);
    return {
      alertsRes,
      notifRes,
      statsRes,
      monRes,
      sumRes,
      ambRes,
      hospRes,
      fireRes,
      predRes,
    };
  }, [regionParam]);

  const applyData = useCallback((d) => {
    setAlerts(d.alertsRes || []);
    setNotifications(d.notifRes || null);
    setDashboardStats(d.statsRes || null);
    setMonitoringIncidents(d.monRes || []);
    setServicesSummary(d.sumRes || null);
    setAmbulances(d.ambRes || []);
    setHospitals(d.hospRes || []);
    setFireTeams(d.fireRes || []);
    setLatestPredictions(d.predRes?.predictions || []);
  }, []);

  const reloadDashboard = useCallback(async () => {
    try {
      const data = await fetchDashboardData();
      applyData(data);
    } catch {
      // Child components display targeted errors if backend is unreachable
    }
  }, [fetchDashboardData, applyData]);

  useEffect(() => {
    let active = true;
    fetchDashboardData()
      .then((data) => {
        if (active) applyData(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [fetchDashboardData, applyData]);

  async function handleToggleAcknowledge(alertId) {
    try {
      await toggleAlertAcknowledge(alertId);
      await reloadDashboard();
    } catch {
      // Ignore transient errors
    }
  }

  // Build real Affected Zone markers from SQLite disaster_alerts + monitoring_incidents
  const mapMarkers = useMemo(() => {
    const alertMarkers = alerts
      .filter((a) => String(a.status).toLowerCase() !== "resolved")
      .map((a) => {
        const type = inferHazardType(a.title);
        return {
          id: `alert-${a.id}`,
          title: a.title,
          type,
          region: REGION_TO_SLUG[a.region] || "metro",
          severity: a.severity,
          status: a.status,
          source: "SQLite Alert",
          coordinates: a.region,
          ...regionAnchor(a.region, a.title),
          radius: a.severity === "Critical" ? 14 : 11,
          affectedEstimate: a.region,
          summary: a.summary,
        };
      });

    const monMarkers = monitoringIncidents
      .filter((m) => String(m.disaster_status).toLowerCase() !== "resolved")
      .slice(0, 8)
      .map((m) => ({
        id: `mon-${m.id}`,
        title: m.title,
        type: inferHazardType(m.title, m.disaster_type),
        region: REGION_TO_SLUG[m.region] || "metro",
        severity: m.alert_level,
        status: m.disaster_status,
        source: m.source,
        coordinates: m.affected_area,
        ...regionAnchor(m.region, m.title + m.affected_area),
        radius: m.alert_level === "Critical" ? 13 : 9,
        affectedEstimate: m.magnitude_or_metric || m.affected_area,
        summary: m.summary,
      }));

    return [...alertMarkers, ...monMarkers].filter((m) => {
      const regionOk =
        selectedRegion === "all" || m.region === selectedRegion;
      const typeOk =
        disasterFilter === "all" || m.type === disasterFilter;
      return regionOk && typeOk;
    });
  }, [alerts, monitoringIncidents, selectedRegion, disasterFilter]);

  // Build real Rescue Team + Emergency Service units from SQLite
  const mapUnits = useMemo(() => {
    const tUnits = fireTeams.map((t) => ({
      id: `unit-team-${t.id}`,
      category: "team",
      kind: t.team_code,
      label: t.name,
      region: t.region,
      status: `${t.availability} (${t.deployment_status})`,
      detail: `${t.members_count} personnel stationed at ${t.station} • Zone: ${t.assigned_zone}`,
      ...regionAnchor(t.region, t.team_code),
    }));
    const aUnits = ambulances.map((a) => ({
      id: `unit-amb-${a.id}`,
      category: "ambulance",
      kind: a.vehicle_id,
      label: `${a.vehicle_id} (${a.location})`,
      region: a.region,
      status: a.availability,
      detail: `Assigned: ${a.assigned_to} • ${a.notes || "ALS Unit"}`,
      ...regionAnchor(a.region, a.vehicle_id),
    }));
    const hUnits = hospitals.map((h) => ({
      id: `unit-hosp-${h.id}`,
      category: "hospital",
      kind: "Hospital",
      label: h.name,
      region: h.region,
      status: `${h.available_beds}/${h.total_beds} beds • ${h.availability}`,
      detail: `${h.address} • ICU: ${h.icu_available}/${h.icu_total}`,
      ...regionAnchor(h.region, h.name),
    }));
    return [...tUnits, ...aUnits, ...hUnits];
  }, [fireTeams, ambulances, hospitals]);

  // Build real chronological SQLite activity timeline
  const activityItems = useMemo(() => {
    const fromAlerts = alerts.map((a) => ({
      id: `act-alert-${a.id}`,
      category: "Alert",
      severity: a.severity,
      title: a.title,
      detail: `${a.region} • ${a.status} — ${a.summary}`,
      timestamp: a.updated_at || a.created_at,
    }));
    const fromMon = monitoringIncidents.slice(0, 6).map((m) => ({
      id: `act-mon-${m.id}`,
      category: "Monitoring",
      severity: m.alert_level,
      title: `[${m.source}] ${m.title}`,
      detail: `${m.affected_area} • ${m.disaster_status} — ${m.summary}`,
      timestamp: m.updated_at || m.occurred_at,
    }));
    const fromPreds = latestPredictions.map((p) => ({
      id: `act-pred-${p.id}`,
      category: "ML Prediction",
      severity: p.risk_level,
      title: `${p.hazard_type} ML Risk: ${p.risk_score}/100 (${p.risk_level})`,
      detail: p.summary,
      timestamp: p.created_at,
    }));
    return [...fromAlerts, ...fromMon, ...fromPreds]
      .sort((a, b) => String(b.timestamp || "").localeCompare(String(a.timestamp || "")))
      .slice(0, 12);
  }, [alerts, monitoringIncidents, latestPredictions]);

  const highestRisk = useMemo(() => {
    if (!latestPredictions.length) return null;
    return [...latestPredictions].sort((a, b) => b.risk_score - a.risk_score)[0];
  }, [latestPredictions]);

  const unacknowledgedCount =
    dashboardStats?.alerts?.unacknowledged_by_user ??
    notifications?.unread_count ??
    alerts.filter((a) => !a.acknowledged && a.status !== "Resolved").length;

  function handleLocateRegionOnMap(regionName) {
    const slug = REGION_TO_SLUG[regionName] || "all";
    setSelectedRegion(slug);
    setDisasterFilter("all");
    setSelectedMarkerId(null);
    const mapElement = document.getElementById("map");
    if (mapElement) {
      mapElement.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Sidebar
        selectedRegion={selectedRegion}
        onRegionChange={(region) => {
          setSelectedRegion(region);
          setSelectedMarkerId(null);
        }}
        onOpenSos={() => setSosOpen(true)}
        unacknowledgedCount={unacknowledgedCount}
        user={user}
        onLogout={onLogout}
      />

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <main className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <OverviewStats
            user={user}
            dashboardStats={dashboardStats}
            selectedRegion={selectedRegion}
            activeIncidentCount={mapMarkers.length}
            servicesSummary={servicesSummary}
            alertsCount={alerts.length}
            highestRisk={highestRisk}
            onOpenSos={() => setSosOpen(true)}
          />

          <DisasterMap
            markers={mapMarkers}
            units={mapUnits}
            selectedMarkerId={selectedMarkerId}
            onSelectMarker={setSelectedMarkerId}
            disasterFilter={disasterFilter}
            onFilterChange={(type) => {
              setDisasterFilter(type);
              setSelectedMarkerId(null);
            }}
            onOpenSos={() => setSosOpen(true)}
          />

          <EmergencyAlerts
            alerts={alerts}
            notifications={notifications}
            onToggleAcknowledge={handleToggleAcknowledge}
          />

          <RiskPredictionSection />

          <EmergencyServices
            hospitals={hospitals}
            fireTeams={fireTeams}
            ambulances={ambulances}
            servicesSummary={servicesSummary}
            onLocateOnMap={handleLocateRegionOnMap}
          />

          <WeatherMonitoring />

          <RecentActivity items={activityItems} />
        </main>

        <Footer />
      </div>

      {/* Floating Emergency SOS Button */}
      <button
        type="button"
        onClick={() => setSosOpen(true)}
        aria-label="Open Emergency SOS Modal"
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full border border-rose-400/50 bg-gradient-to-r from-rose-600 to-red-600 px-5 py-3 text-sm font-bold text-white shadow-2xl shadow-rose-900/60 transition duration-200 hover:scale-105 hover:from-rose-500 hover:to-red-500 active:scale-95"
      >
        <ShieldAlertIcon className="h-5 w-5 animate-pulse" />
        <span>Emergency SOS</span>
      </button>

      <EmergencySosModal
        isOpen={sosOpen}
        onClose={() => setSosOpen(false)}
        onSubmitted={() => reloadDashboard()}
      />
    </div>
  );
}
