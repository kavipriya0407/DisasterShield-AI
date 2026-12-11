"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ActivityIcon,
  CheckCircleIcon,
  FlameIcon,
  HospitalIcon,
  LayersIcon,
  SearchIcon,
  ShieldAlertIcon,
  TruckIcon,
} from "./Icons";
import {
  allocateResource,
  createAmbulance,
  createFireTeam,
  createHospital,
  createResource,
  deleteAmbulance,
  deleteFireTeam,
  deleteHospital,
  deleteResource,
  fetchAmbulances,
  fetchFireTeams,
  fetchHospitals,
  fetchResources,
  fetchServicesSummary,
  getDisplayBackendUrl,
  updateAmbulance,
  updateFireTeam,
  updateHospital,
  updateResource,
} from "@/lib/servicesApi";

const TABS = [
  { id: "ambulances", label: "Ambulances", icon: TruckIcon },
  { id: "hospitals", label: "Hospitals & ICU", icon: HospitalIcon },
  { id: "fire-teams", label: "Fire & Rescue", icon: FlameIcon },
  { id: "resources", label: "Resource Allocation", icon: LayersIcon },
];

const REGION_OPTIONS = ["all", "Metro Basin", "Coastal Zone", "Highland Sector"];
const AVAILABILITY_OPTIONS = [
  "all",
  "Available",
  "Deployed",
  "Standby",
  "High Load",
  "Maintenance",
  "Low Stock",
  "Fully Allocated",
];

const BADGE_TONE = {
  Available: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
  Deployed: "border-cyan-500/35 bg-cyan-500/15 text-cyan-200",
  Standby: "border-blue-400/35 bg-blue-500/15 text-blue-200",
  "High Load": "border-amber-500/35 bg-amber-500/15 text-amber-200",
  "Low Stock": "border-amber-500/35 bg-amber-500/15 text-amber-200",
  Maintenance: "border-slate-500/40 bg-slate-600/20 text-slate-300",
  "Fully Allocated": "border-rose-500/35 bg-rose-500/15 text-rose-300",
  Full: "border-rose-500/35 bg-rose-500/15 text-rose-300",
};

const INITIAL_AMBULANCE_FORM = {
  vehicle_id: "",
  location: "",
  region: "Metro Basin",
  availability: "Available",
  assigned_to: "Standby",
  notes: "",
};

const INITIAL_HOSPITAL_FORM = {
  name: "",
  region: "Metro Basin",
  address: "",
  total_beds: 100,
  available_beds: 25,
  icu_total: 16,
  icu_available: 4,
  availability: "Available",
  contact_demo: "Ext. 000",
};

const INITIAL_FIRE_FORM = {
  team_code: "",
  name: "",
  station: "",
  region: "Metro Basin",
  members_count: 10,
  availability: "Available",
  deployment_status: "Standby",
  assigned_zone: "Standby Base",
};

const INITIAL_RESOURCE_FORM = {
  resource_name: "",
  category: "Water Rescue",
  region: "Metro Basin",
  total_quantity: 20,
  allocated_quantity: 0,
  allocated_to: "Central Reserve",
  unit: "units",
};

export default function ServicesManager({
  selectedRegion,
  onRegionChange,
  user = null,
}) {
  const userRole = String(user?.role || "USER").toUpperCase();
  const isAdmin = userRole === "ADMIN";
  const isAuthority = userRole === "RESCUE_AUTHORITY";
  const canManageAny = isAdmin || isAuthority;
  const assignedRegion = String(user?.region || "").trim();
  const isAllRegionsAuthority =
    !assignedRegion || assignedRegion.toLowerCase() === "all regions";
  const defaultRegion =
    isAuthority && !isAllRegionsAuthority ? assignedRegion : "Metro Basin";
  const editableRegionOptions =
    isAuthority && !isAllRegionsAuthority
      ? [assignedRegion]
      : ["Metro Basin", "Coastal Zone", "Highland Sector"];

  function canManageRecordRegion(recordRegion) {
    if (!canManageAny) return false;
    if (isAdmin || isAllRegionsAuthority) return true;
    return (
      String(recordRegion || "").trim().toLowerCase() ===
      assignedRegion.toLowerCase()
    );
  }

  const [activeTab, setActiveTab] = useState("ambulances");
  const [availabilityFilter, setAvailabilityFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [summary, setSummary] = useState(null);
  const [ambulances, setAmbulances] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [fireTeams, setFireTeams] = useState([]);
  const [resources, setResources] = useState([]);

  const [loading, setLoading] = useState(true);
  const [backendConnected, setBackendConnected] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");

  // Form states
  const [showAddForm, setShowAddForm] = useState(false);
  const [ambulanceForm, setAmbulanceForm] = useState(INITIAL_AMBULANCE_FORM);
  const [hospitalForm, setHospitalForm] = useState(INITIAL_HOSPITAL_FORM);
  const [fireForm, setFireForm] = useState(INITIAL_FIRE_FORM);
  const [resourceForm, setResourceForm] = useState(INITIAL_RESOURCE_FORM);

  // Inline editing / allocation states
  const [editingItem, setEditingItem] = useState(null);
  const [allocatingItem, setAllocatingItem] = useState(null);
  const [allocateQty, setAllocateQty] = useState(1);
  const [allocateTarget, setAllocateTarget] = useState("");

  const regionParam =
    selectedRegion === "coastal"
      ? "Coastal Zone"
      : selectedRegion === "metro"
      ? "Metro Basin"
      : selectedRegion === "highland"
      ? "Highland Sector"
      : selectedRegion;

  const fetchAllRecords = useCallback(async () => {
    const filters = {
      region: regionParam,
      availability: availabilityFilter,
      q: searchQuery.trim(),
    };
    const [sumData, ambData, hospData, fireData, resData] = await Promise.all([
      fetchServicesSummary({ region: regionParam }),
      fetchAmbulances(filters),
      fetchHospitals(filters),
      fetchFireTeams(filters),
      fetchResources(filters),
    ]);
    return { sumData, ambData, hospData, fireData, resData };
  }, [regionParam, availabilityFilter, searchQuery]);

  const applyFetchedData = useCallback(
    ({ sumData, ambData, hospData, fireData, resData }) => {
      setSummary(sumData);
      setAmbulances(ambData);
      setHospitals(hospData);
      setFireTeams(fireData);
      setResources(resData);
      setBackendConnected(true);
      setErrorMessage("");
    },
    []
  );

  const loadAllData = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const data = await fetchAllRecords();
      applyFetchedData(data);
    } catch (err) {
      setBackendConnected(false);
      setErrorMessage(
        err?.message
          ? `Could not connect to FastAPI backend (${err.message}). Start FastAPI on ${getDisplayBackendUrl()} to load and persist SQLite records.`
          : "Could not connect to FastAPI backend."
      );
    } finally {
      setLoading(false);
    }
  }, [fetchAllRecords, applyFetchedData]);

  useEffect(() => {
    let active = true;
    fetchAllRecords()
      .then((data) => {
        if (active) applyFetchedData(data);
      })
      .catch((err) => {
        if (!active) return;
        setBackendConnected(false);
        setErrorMessage(
          err?.message
            ? `Could not connect to FastAPI backend (${err.message}). Start FastAPI on ${getDisplayBackendUrl()} to load and persist SQLite records.`
            : "Could not connect to FastAPI backend."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAllRecords, applyFetchedData]);

  function notifySuccess(msg) {
    setStatusMessage(msg);
    setErrorMessage("");
  }

  function handleRegionSelect(value) {
    if (value === "Metro Basin") onRegionChange("metro");
    else if (value === "Coastal Zone") onRegionChange("coastal");
    else if (value === "Highland Sector") onRegionChange("highland");
    else onRegionChange("all");
  }

  // --- CRUD Handlers ---
  async function handleAddSubmit(e) {
    e.preventDefault();
    try {
      if (activeTab === "ambulances") {
        await createAmbulance(ambulanceForm);
        setAmbulanceForm({ ...INITIAL_AMBULANCE_FORM, region: defaultRegion });
        notifySuccess("Ambulance record added to SQLite database.");
      } else if (activeTab === "hospitals") {
        await createHospital({
          ...hospitalForm,
          total_beds: Number(hospitalForm.total_beds),
          available_beds: Number(hospitalForm.available_beds),
          icu_total: Number(hospitalForm.icu_total),
          icu_available: Number(hospitalForm.icu_available),
        });
        setHospitalForm({ ...INITIAL_HOSPITAL_FORM, region: defaultRegion });
        notifySuccess("Hospital facility added to SQLite database.");
      } else if (activeTab === "fire-teams") {
        await createFireTeam({
          ...fireForm,
          members_count: Number(fireForm.members_count),
        });
        setFireForm({ ...INITIAL_FIRE_FORM, region: defaultRegion });
        notifySuccess("Fire & rescue team added to SQLite database.");
      } else {
        await createResource({
          ...resourceForm,
          total_quantity: Number(resourceForm.total_quantity),
          allocated_quantity: Number(resourceForm.allocated_quantity),
        });
        setResourceForm({ ...INITIAL_RESOURCE_FORM, region: defaultRegion });
        notifySuccess("Emergency resource added to SQLite database.");
      }
      setShowAddForm(false);
      await loadAllData();
    } catch (err) {
      setErrorMessage(err.message || "Failed to save record.");
    }
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    if (!editingItem) return;
    try {
      const { tab, data } = editingItem;
      if (tab === "ambulances") {
        await updateAmbulance(data.id, {
          location: data.location,
          region: data.region,
          availability: data.availability,
          assigned_to: data.assigned_to,
          notes: data.notes,
        });
      } else if (tab === "hospitals") {
        await updateHospital(data.id, {
          name: data.name,
          region: data.region,
          address: data.address,
          total_beds: Number(data.total_beds),
          available_beds: Number(data.available_beds),
          icu_total: Number(data.icu_total),
          icu_available: Number(data.icu_available),
          availability: data.availability,
          contact_demo: data.contact_demo,
        });
      } else if (tab === "fire-teams") {
        await updateFireTeam(data.id, {
          name: data.name,
          station: data.station,
          region: data.region,
          members_count: Number(data.members_count),
          availability: data.availability,
          deployment_status: data.deployment_status,
          assigned_zone: data.assigned_zone,
        });
      } else {
        await updateResource(data.id, {
          resource_name: data.resource_name,
          category: data.category,
          region: data.region,
          total_quantity: Number(data.total_quantity),
          allocated_quantity: Number(data.allocated_quantity),
          allocated_to: data.allocated_to,
          unit: data.unit,
        });
      }
      setEditingItem(null);
      notifySuccess("Record updated in SQLite database.");
      await loadAllData();
    } catch (err) {
      setErrorMessage(err.message || "Failed to update record.");
    }
  }

  async function handleDelete(tab, id, label) {
    try {
      if (tab === "ambulances") await deleteAmbulance(id);
      else if (tab === "hospitals") await deleteHospital(id);
      else if (tab === "fire-teams") await deleteFireTeam(id);
      else await deleteResource(id);

      notifySuccess(`Deleted "${label}" from SQLite database.`);
      await loadAllData();
    } catch (err) {
      setErrorMessage(err.message || "Failed to delete record.");
    }
  }

  async function handleQuickHospitalDelta(hosp, field, delta) {
    const nextBeds =
      field === "beds"
        ? Math.max(0, Math.min(hosp.total_beds, hosp.available_beds + delta))
        : hosp.available_beds;
    const nextIcu =
      field === "icu"
        ? Math.max(0, Math.min(hosp.icu_total, hosp.icu_available + delta))
        : hosp.icu_available;

    try {
      await updateHospital(hosp.id, {
        available_beds: nextBeds,
        icu_available: nextIcu,
      });
      notifySuccess(`Updated bed/ICU counts for ${hosp.name}.`);
      await loadAllData();
    } catch (err) {
      setErrorMessage(err.message || "Could not update bed count.");
    }
  }

  async function handleAllocateSubmit(e) {
    e.preventDefault();
    if (!allocatingItem) return;
    try {
      await allocateResource(allocatingItem.id, {
        quantity: Number(allocateQty),
        allocated_to: allocateTarget.trim(),
      });
      notifySuccess(
        `Allocated ${allocateQty} ${allocatingItem.unit} of ${allocatingItem.resource_name} to ${allocateTarget}.`
      );
      setAllocatingItem(null);
      setAllocateQty(1);
      setAllocateTarget("");
      await loadAllData();
    } catch (err) {
      setErrorMessage(err.message || "Allocation failed.");
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-blue-500/20 bg-gradient-to-br from-[#0b1736] via-[#08122b] to-[#060d1f] p-6 shadow-2xl shadow-blue-950/50 sm:p-8">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-200">
                <span
                  className={`h-2 w-2 rounded-full ${
                    backendConnected ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
                {backendConnected
                  ? "Connected: FastAPI + SQLite"
                  : "Backend Offline"}
              </span>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-medium ${
                  canManageAny
                    ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
                    : "border-slate-400/30 bg-slate-500/15 text-slate-200"
                }`}
              >
                {isAdmin
                  ? "Admin Management Access — All Regions"
                  : isAuthority
                  ? `Rescue Authority Access — ${assignedRegion || "All Regions"}`
                  : "Read-Only Access — View Only"}
              </span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Emergency Services Hub
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              {canManageAny
                ? "Live ambulances, hospital bed & ICU capacities, fire and rescue squads, and emergency resource allocations stored in SQLite."
                : "Read-only view of live ambulances, hospital capacities, fire & rescue squads, and emergency resources. Modifications are restricted to Administrators and authorized Rescue Authorities."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/dashboard"
              className="rounded-xl border border-blue-400/30 bg-blue-500/10 px-4 py-2 text-xs font-semibold text-blue-100 transition hover:bg-blue-500/20"
            >
              &larr; Back to Dashboard
            </Link>
            <button
              type="button"
              onClick={loadAllData}
              className="rounded-xl border border-cyan-400/30 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
            >
              Refresh SQLite Data
            </button>
          </div>
        </div>
      </section>

      {/* Summary KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-blue-500/15 bg-[#09142e]/90 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Ambulances Ready
            </span>
            <TruckIcon className="h-5 w-5 text-cyan-400" />
          </div>
          <p className="mt-2 text-3xl font-bold text-white">
            {summary ? `${summary.ambulances.available}/${summary.ambulances.total}` : "--"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Active fleet tracked in SQLite
          </p>
        </div>

        <div className="rounded-2xl border border-blue-500/15 bg-[#09142e]/90 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Available Hospital Beds
            </span>
            <HospitalIcon className="h-5 w-5 text-emerald-400" />
          </div>
          <p className="mt-2 text-3xl font-bold text-white">
            {summary ? summary.hospitals.available_beds : "--"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {summary
              ? `${summary.hospitals.icu_available}/${summary.hospitals.icu_total} ICU beds open`
              : "ICU capacity"}
          </p>
        </div>

        <div className="rounded-2xl border border-blue-500/15 bg-[#09142e]/90 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Fire &amp; Rescue Teams
            </span>
            <FlameIcon className="h-5 w-5 text-amber-400" />
          </div>
          <p className="mt-2 text-3xl font-bold text-white">
            {summary ? `${summary.fire_teams.ready}/${summary.fire_teams.total}` : "--"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {summary
              ? `${summary.fire_teams.deployed} currently deployed`
              : "Ready / Standby"}
          </p>
        </div>

        <div className="rounded-2xl border border-blue-500/15 bg-[#09142e]/90 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Resources Unallocated
            </span>
            <ActivityIcon className="h-5 w-5 text-blue-400" />
          </div>
          <p className="mt-2 text-3xl font-bold text-white">
            {summary ? summary.resources.remaining_units : "--"}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {summary
              ? `${summary.resources.allocated_units} allocated of ${summary.resources.total_units} total`
              : "Emergency equipment reserve"}
          </p>
        </div>
      </section>

      {/* Feedback Alerts */}
      {statusMessage && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          <span className="inline-flex items-center gap-2">
            <CheckCircleIcon className="h-4 w-4 text-emerald-400" />
            {statusMessage}
          </span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-emerald-300 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/15 px-4 py-3 text-xs text-rose-200">
          <span className="inline-flex items-center gap-2">
            <ShieldAlertIcon className="h-4 w-4 text-rose-400" />
            {errorMessage}
          </span>
          <button
            type="button"
            onClick={() => setErrorMessage("")}
            className="text-rose-200 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Workspace Card */}
      <section className="rounded-3xl border border-blue-500/20 bg-[#09142e]/90 p-5 shadow-xl shadow-black/25 sm:p-6">
        {/* Tabs & Add Button */}
        <div className="flex flex-col justify-between gap-4 border-b border-blue-500/15 pb-4 lg:flex-row lg:items-center">
          <div className="flex flex-wrap gap-2">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setShowAddForm(false);
                    setEditingItem(null);
                    setAllocatingItem(null);
                  }}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? "bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-md shadow-blue-600/25"
                      : "border border-blue-500/20 bg-[#0b1736] text-slate-300 hover:border-cyan-400/35 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {canManageAny ? (
            <button
              type="button"
              onClick={() => {
                setShowAddForm((prev) => {
                  const next = !prev;
                  if (next) {
                    setAmbulanceForm({ ...INITIAL_AMBULANCE_FORM, region: defaultRegion });
                    setHospitalForm({ ...INITIAL_HOSPITAL_FORM, region: defaultRegion });
                    setFireForm({ ...INITIAL_FIRE_FORM, region: defaultRegion });
                    setResourceForm({ ...INITIAL_RESOURCE_FORM, region: defaultRegion });
                  }
                  return next;
                });
                setEditingItem(null);
              }}
              className="inline-flex items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
            >
              {showAddForm ? "Close Form" : "+ Add Record"}
            </button>
          ) : (
            <span className="inline-flex items-center rounded-xl border border-slate-500/30 bg-slate-800/60 px-3.5 py-2 text-xs font-semibold text-slate-300">
              Read-Only Mode
            </span>
          )}
        </div>

        {/* Search & Filters */}
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ID, name, location, zone..."
              aria-label="Search emergency service records"
              className="w-full rounded-xl border border-blue-500/25 bg-[#071026] py-2 pl-9 pr-3 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-400"
            />
          </div>

          <select
            value={regionParam}
            onChange={(e) => handleRegionSelect(e.target.value)}
            aria-label="Filter by region"
            className="rounded-xl border border-blue-500/25 bg-[#071026] px-3 py-2 text-xs text-slate-100 outline-none focus:border-cyan-400"
          >
            {REGION_OPTIONS.map((reg) => (
              <option key={reg} value={reg}>
                {reg === "all" ? "All Regions" : reg}
              </option>
            ))}
          </select>

          <select
            value={availabilityFilter}
            onChange={(e) => setAvailabilityFilter(e.target.value)}
            aria-label="Filter by availability"
            className="rounded-xl border border-blue-500/25 bg-[#071026] px-3 py-2 text-xs text-slate-100 outline-none focus:border-cyan-400"
          >
            {AVAILABILITY_OPTIONS.map((avail) => (
              <option key={avail} value={avail}>
                {avail === "all" ? "All Availability Statuses" : avail}
              </option>
            ))}
          </select>
        </div>

        {/* Create Record Form */}
        {canManageAny && showAddForm && (
          <form
            onSubmit={handleAddSubmit}
            className="mt-5 rounded-2xl border border-cyan-400/25 bg-[#071026] p-4"
          >
            <h3 className="text-sm font-bold text-white">
              Add New Record ({TABS.find((t) => t.id === activeTab)?.label})
            </h3>

            {activeTab === "ambulances" && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <input
                  required
                  placeholder="Vehicle ID (e.g. AMB-120)"
                  value={ambulanceForm.vehicle_id}
                  onChange={(e) =>
                    setAmbulanceForm({ ...ambulanceForm, vehicle_id: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
                />
                <input
                  required
                  placeholder="Current Location"
                  value={ambulanceForm.location}
                  onChange={(e) =>
                    setAmbulanceForm({ ...ambulanceForm, location: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
                />
                <select
                  value={ambulanceForm.region}
                  onChange={(e) =>
                    setAmbulanceForm({ ...ambulanceForm, region: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                >
                  {editableRegionOptions.map((reg) => (
                    <option key={reg} value={reg}>
                      {reg}
                    </option>
                  ))}
                </select>
                <select
                  value={ambulanceForm.availability}
                  onChange={(e) =>
                    setAmbulanceForm({
                      ...ambulanceForm,
                      availability: e.target.value,
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                >
                  <option>Available</option>
                  <option>Deployed</option>
                  <option>Standby</option>
                  <option>Maintenance</option>
                </select>
                <input
                  placeholder="Assigned To"
                  value={ambulanceForm.assigned_to}
                  onChange={(e) =>
                    setAmbulanceForm({ ...ambulanceForm, assigned_to: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
                />
                <input
                  placeholder="Operational Notes"
                  value={ambulanceForm.notes}
                  onChange={(e) =>
                    setAmbulanceForm({ ...ambulanceForm, notes: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
                />
              </div>
            )}

            {activeTab === "hospitals" && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <input
                  required
                  placeholder="Hospital Name"
                  value={hospitalForm.name}
                  onChange={(e) =>
                    setHospitalForm({ ...hospitalForm, name: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                />
                <select
                  value={hospitalForm.region}
                  onChange={(e) =>
                    setHospitalForm({ ...hospitalForm, region: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                >
                  {editableRegionOptions.map((reg) => (
                    <option key={reg} value={reg}>
                      {reg}
                    </option>
                  ))}
                </select>
                <input
                  required
                  placeholder="Address"
                  value={hospitalForm.address}
                  onChange={(e) =>
                    setHospitalForm({ ...hospitalForm, address: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                />
                <select
                  value={hospitalForm.availability}
                  onChange={(e) =>
                    setHospitalForm({ ...hospitalForm, availability: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                >
                  <option>Available</option>
                  <option>High Load</option>
                  <option>Full</option>
                </select>
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="Total Beds"
                  value={hospitalForm.total_beds}
                  onChange={(e) =>
                    setHospitalForm({ ...hospitalForm, total_beds: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                />
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="Available Beds"
                  value={hospitalForm.available_beds}
                  onChange={(e) =>
                    setHospitalForm({
                      ...hospitalForm,
                      available_beds: e.target.value,
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                />
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="Total ICU Beds"
                  value={hospitalForm.icu_total}
                  onChange={(e) =>
                    setHospitalForm({ ...hospitalForm, icu_total: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                />
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="Available ICU Beds"
                  value={hospitalForm.icu_available}
                  onChange={(e) =>
                    setHospitalForm({
                      ...hospitalForm,
                      icu_available: e.target.value,
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                />
              </div>
            )}

            {activeTab === "fire-teams" && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <input
                  required
                  placeholder="Team Code (e.g. FRT-15)"
                  value={fireForm.team_code}
                  onChange={(e) =>
                    setFireForm({ ...fireForm, team_code: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                />
                <input
                  required
                  placeholder="Team Name"
                  value={fireForm.name}
                  onChange={(e) =>
                    setFireForm({ ...fireForm, name: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                />
                <input
                  required
                  placeholder="Home Station"
                  value={fireForm.station}
                  onChange={(e) =>
                    setFireForm({ ...fireForm, station: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                />
                <select
                  value={fireForm.region}
                  onChange={(e) =>
                    setFireForm({ ...fireForm, region: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                >
                  {editableRegionOptions.map((reg) => (
                    <option key={reg} value={reg}>
                      {reg}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="Crew Members"
                  value={fireForm.members_count}
                  onChange={(e) =>
                    setFireForm({ ...fireForm, members_count: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                />
                <select
                  value={fireForm.availability}
                  onChange={(e) =>
                    setFireForm({ ...fireForm, availability: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                >
                  <option>Available</option>
                  <option>Standby</option>
                  <option>Deployed</option>
                </select>
                <input
                  required
                  placeholder="Deployment Status"
                  value={fireForm.deployment_status}
                  onChange={(e) =>
                    setFireForm({ ...fireForm, deployment_status: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                />
                <input
                  placeholder="Assigned Zone"
                  value={fireForm.assigned_zone}
                  onChange={(e) =>
                    setFireForm({ ...fireForm, assigned_zone: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                />
              </div>
            )}

            {activeTab === "resources" && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <input
                  required
                  placeholder="Resource Name"
                  value={resourceForm.resource_name}
                  onChange={(e) =>
                    setResourceForm({
                      ...resourceForm,
                      resource_name: e.target.value,
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                />
                <input
                  required
                  placeholder="Category (e.g. Water Rescue)"
                  value={resourceForm.category}
                  onChange={(e) =>
                    setResourceForm({ ...resourceForm, category: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                />
                <select
                  value={resourceForm.region}
                  onChange={(e) =>
                    setResourceForm({ ...resourceForm, region: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                >
                  {editableRegionOptions.map((reg) => (
                    <option key={reg} value={reg}>
                      {reg}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="Total Quantity"
                  value={resourceForm.total_quantity}
                  onChange={(e) =>
                    setResourceForm({
                      ...resourceForm,
                      total_quantity: e.target.value,
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                />
                <input
                  type="number"
                  min={0}
                  required
                  placeholder="Initial Allocated"
                  value={resourceForm.allocated_quantity}
                  onChange={(e) =>
                    setResourceForm({
                      ...resourceForm,
                      allocated_quantity: e.target.value,
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                />
                <input
                  required
                  placeholder="Unit (e.g. boats, kits)"
                  value={resourceForm.unit}
                  onChange={(e) =>
                    setResourceForm({ ...resourceForm, unit: e.target.value })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white outline-none"
                />
              </div>
            )}

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="rounded-lg border border-blue-500/25 px-3 py-1.5 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-cyan-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-400"
              >
                Save to SQLite
              </button>
            </div>
          </form>
        )}

        {/* Inline Edit Modal/Card */}
        {canManageAny && editingItem && (
          <form
            onSubmit={handleSaveEdit}
            className="mt-5 rounded-2xl border border-blue-400/35 bg-[#071026] p-4"
          >
            <h3 className="text-sm font-bold text-white">
              Edit Record #{editingItem.data.id}
            </h3>

            {editingItem.tab === "ambulances" && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <input
                  required
                  value={editingItem.data.location}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      data: { ...editingItem.data, location: e.target.value },
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white"
                />
                <select
                  value={editingItem.data.availability}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      data: { ...editingItem.data, availability: e.target.value },
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white"
                >
                  <option>Available</option>
                  <option>Deployed</option>
                  <option>Standby</option>
                  <option>Maintenance</option>
                </select>
                <input
                  value={editingItem.data.assigned_to}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      data: { ...editingItem.data, assigned_to: e.target.value },
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white"
                />
                <input
                  value={editingItem.data.notes}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      data: { ...editingItem.data, notes: e.target.value },
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white"
                />
              </div>
            )}

            {editingItem.tab === "hospitals" && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <input
                  required
                  value={editingItem.data.name}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      data: { ...editingItem.data, name: e.target.value },
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white"
                />
                <select
                  value={editingItem.data.availability}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      data: { ...editingItem.data, availability: e.target.value },
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white"
                >
                  <option>Available</option>
                  <option>High Load</option>
                  <option>Full</option>
                </select>
                <input
                  type="number"
                  min={0}
                  value={editingItem.data.available_beds}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      data: { ...editingItem.data, available_beds: e.target.value },
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white"
                />
                <input
                  type="number"
                  min={0}
                  value={editingItem.data.icu_available}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      data: { ...editingItem.data, icu_available: e.target.value },
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white"
                />
              </div>
            )}

            {editingItem.tab === "fire-teams" && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <select
                  value={editingItem.data.availability}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      data: { ...editingItem.data, availability: e.target.value },
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white"
                >
                  <option>Available</option>
                  <option>Standby</option>
                  <option>Deployed</option>
                </select>
                <input
                  required
                  value={editingItem.data.deployment_status}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      data: {
                        ...editingItem.data,
                        deployment_status: e.target.value,
                      },
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white"
                />
                <input
                  required
                  value={editingItem.data.assigned_zone}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      data: { ...editingItem.data, assigned_zone: e.target.value },
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white"
                />
                <input
                  type="number"
                  min={1}
                  value={editingItem.data.members_count}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      data: { ...editingItem.data, members_count: e.target.value },
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white"
                />
              </div>
            )}

            {editingItem.tab === "resources" && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <input
                  required
                  value={editingItem.data.resource_name}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      data: { ...editingItem.data, resource_name: e.target.value },
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white"
                />
                <input
                  type="number"
                  min={0}
                  value={editingItem.data.allocated_quantity}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      data: {
                        ...editingItem.data,
                        allocated_quantity: e.target.value,
                      },
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white"
                />
                <input
                  required
                  value={editingItem.data.allocated_to}
                  onChange={(e) =>
                    setEditingItem({
                      ...editingItem,
                      data: { ...editingItem.data, allocated_to: e.target.value },
                    })
                  }
                  className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white"
                />
              </div>
            )}

            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-lg border border-blue-500/25 px-3 py-1.5 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Update Record
              </button>
            </div>
          </form>
        )}

        {/* Quick Resource Allocation Panel */}
        {canManageAny && allocatingItem && (
          <form
            onSubmit={handleAllocateSubmit}
            className="mt-5 rounded-2xl border border-emerald-400/30 bg-[#071427] p-4"
          >
            <h3 className="text-sm font-bold text-white">
              Allocate Resource: {allocatingItem.resource_name}
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Remaining unallocated:{" "}
              {allocatingItem.total_quantity - allocatingItem.allocated_quantity}{" "}
              {allocatingItem.unit}
            </p>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="number"
                min={1}
                max={Math.max(
                  1,
                  allocatingItem.total_quantity - allocatingItem.allocated_quantity
                )}
                required
                value={allocateQty}
                onChange={(e) => setAllocateQty(e.target.value)}
                className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white"
              />
              <input
                required
                placeholder="Assign to team / shelter / zone"
                value={allocateTarget}
                onChange={(e) => setAllocateTarget(e.target.value)}
                className="rounded-lg border border-blue-500/25 bg-[#0b1736] px-3 py-2 text-xs text-white sm:col-span-2"
              />
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAllocatingItem(null)}
                className="rounded-lg border border-blue-500/25 px-3 py-1.5 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                Confirm Allocation
              </button>
            </div>
          </form>
        )}

        {/* Active Tab Content */}
        <div className="mt-5">
          {loading ? (
            <div className="rounded-2xl border border-blue-500/15 bg-[#0b1736] p-8 text-center text-sm text-slate-400">
              Loading SQLite emergency service records...
            </div>
          ) : (
            <>
              {/* 1. Ambulances Grid */}
              {activeTab === "ambulances" && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {ambulances.map((amb) => (
                    <div
                      key={amb.id}
                      className="rounded-2xl border border-blue-500/15 bg-[#0b1736] p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-semibold text-cyan-300">
                            {amb.region}
                          </span>
                          <h3 className="text-base font-bold text-white">
                            {amb.vehicle_id}
                          </h3>
                        </div>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            BADGE_TONE[amb.availability] || BADGE_TONE.Standby
                          }`}
                        >
                          {amb.availability}
                        </span>
                      </div>

                      <div className="mt-3 space-y-1 text-xs text-slate-300">
                        <p>
                          <span className="text-slate-400">Location: </span>
                          {amb.location}
                        </p>
                        <p>
                          <span className="text-slate-400">Assignment: </span>
                          <strong className="text-white">{amb.assigned_to}</strong>
                        </p>
                        {amb.notes && (
                          <p className="text-slate-400">{amb.notes}</p>
                        )}
                      </div>

                      {canManageRecordRegion(amb.region) ? (
                        <div className="mt-4 flex flex-wrap gap-2 border-t border-blue-500/10 pt-3">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingItem({ tab: "ambulances", data: { ...amb } })
                            }
                            className="rounded-lg border border-blue-400/30 bg-blue-500/15 px-3 py-1.5 text-xs font-semibold text-blue-100 hover:bg-blue-500/25"
                          >
                            Edit / Assign
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleDelete("ambulances", amb.id, amb.vehicle_id)
                            }
                            className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                          >
                            Delete
                          </button>
                        </div>
                      ) : (
                        <div className="mt-4 border-t border-blue-500/10 pt-3 text-[11px] text-slate-400">
                          {canManageAny
                            ? `Read-only (${amb.region} authority)`
                            : "Read-only"}
                        </div>
                      )}
                    </div>
                  ))}
                  {ambulances.length === 0 && (
                    <p className="col-span-full py-6 text-center text-sm text-slate-400">
                      No ambulances match your filters.
                    </p>
                  )}
                </div>
              )}

              {/* 2. Hospitals Grid */}
              {activeTab === "hospitals" && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {hospitals.map((hosp) => (
                    <div
                      key={hosp.id}
                      className="rounded-2xl border border-blue-500/15 bg-[#0b1736] p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-semibold text-emerald-300">
                            {hosp.region} • {hosp.contact_demo}
                          </span>
                          <h3 className="text-base font-bold text-white">
                            {hosp.name}
                          </h3>
                          <p className="text-xs text-slate-400">{hosp.address}</p>
                        </div>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            BADGE_TONE[hosp.availability] || BADGE_TONE.Available
                          }`}
                        >
                          {hosp.availability}
                        </span>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-blue-500/15 bg-[#071026] p-3 text-xs">
                        <div>
                          <span className="text-slate-400">General Beds</span>
                          <p className="mt-0.5 text-base font-bold text-white">
                            {hosp.available_beds} / {hosp.total_beds}
                          </p>
                          {canManageRecordRegion(hosp.region) && (
                            <div className="mt-1.5 flex gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuickHospitalDelta(hosp, "beds", -1)
                                }
                                className="rounded border border-blue-500/25 px-2 py-0.5 text-slate-200 hover:bg-blue-500/20"
                              >
                                -1
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuickHospitalDelta(hosp, "beds", 1)
                                }
                                className="rounded border border-blue-500/25 px-2 py-0.5 text-slate-200 hover:bg-blue-500/20"
                              >
                                +1
                              </button>
                            </div>
                          )}
                        </div>

                        <div>
                          <span className="text-slate-400">ICU Capacity</span>
                          <p className="mt-0.5 text-base font-bold text-cyan-300">
                            {hosp.icu_available} / {hosp.icu_total}
                          </p>
                          {canManageRecordRegion(hosp.region) && (
                            <div className="mt-1.5 flex gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuickHospitalDelta(hosp, "icu", -1)
                                }
                                className="rounded border border-blue-500/25 px-2 py-0.5 text-slate-200 hover:bg-blue-500/20"
                              >
                                -1
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuickHospitalDelta(hosp, "icu", 1)
                                }
                                className="rounded border border-blue-500/25 px-2 py-0.5 text-slate-200 hover:bg-blue-500/20"
                              >
                                +1
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {canManageRecordRegion(hosp.region) ? (
                        <div className="mt-4 flex flex-wrap gap-2 border-t border-blue-500/10 pt-3">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingItem({ tab: "hospitals", data: { ...hosp } })
                            }
                            className="rounded-lg border border-blue-400/30 bg-blue-500/15 px-3 py-1.5 text-xs font-semibold text-blue-100 hover:bg-blue-500/25"
                          >
                            Edit Details
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleDelete("hospitals", hosp.id, hosp.name)
                            }
                            className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                          >
                            Delete
                          </button>
                        </div>
                      ) : (
                        <div className="mt-4 border-t border-blue-500/10 pt-3 text-[11px] text-slate-400">
                          {canManageAny
                            ? `Read-only (${hosp.region} authority)`
                            : "Read-only"}
                        </div>
                      )}
                    </div>
                  ))}
                  {hospitals.length === 0 && (
                    <p className="col-span-full py-6 text-center text-sm text-slate-400">
                      No hospitals match your filters.
                    </p>
                  )}
                </div>
              )}

              {/* 3. Fire & Rescue Teams Grid */}
              {activeTab === "fire-teams" && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {fireTeams.map((team) => (
                    <div
                      key={team.id}
                      className="rounded-2xl border border-blue-500/15 bg-[#0b1736] p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-semibold text-amber-300">
                            {team.team_code} • {team.region}
                          </span>
                          <h3 className="text-base font-bold text-white">
                            {team.name}
                          </h3>
                          <p className="text-xs text-slate-400">
                            {team.station} • {team.members_count} personnel
                          </p>
                        </div>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            BADGE_TONE[team.availability] || BADGE_TONE.Standby
                          }`}
                        >
                          {team.availability}
                        </span>
                      </div>

                      <div className="mt-3 space-y-1 rounded-xl border border-blue-500/15 bg-[#071026] p-3 text-xs">
                        <p>
                          <span className="text-slate-400">Deployment Status: </span>
                          <strong className="text-cyan-200">
                            {team.deployment_status}
                          </strong>
                        </p>
                        <p>
                          <span className="text-slate-400">Assigned Zone: </span>
                          <span className="text-slate-100">{team.assigned_zone}</span>
                        </p>
                      </div>

                      {canManageRecordRegion(team.region) ? (
                        <div className="mt-4 flex flex-wrap gap-2 border-t border-blue-500/10 pt-3">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingItem({ tab: "fire-teams", data: { ...team } })
                            }
                            className="rounded-lg border border-blue-400/30 bg-blue-500/15 px-3 py-1.5 text-xs font-semibold text-blue-100 hover:bg-blue-500/25"
                          >
                            Update Deployment
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleDelete("fire-teams", team.id, team.team_code)
                            }
                            className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                          >
                            Delete
                          </button>
                        </div>
                      ) : (
                        <div className="mt-4 border-t border-blue-500/10 pt-3 text-[11px] text-slate-400">
                          {canManageAny
                            ? `Read-only (${team.region} authority)`
                            : "Read-only"}
                        </div>
                      )}
                    </div>
                  ))}
                  {fireTeams.length === 0 && (
                    <p className="col-span-full py-6 text-center text-sm text-slate-400">
                      No fire &amp; rescue teams match your filters.
                    </p>
                  )}
                </div>
              )}

              {/* 4. Resource Allocation Grid */}
              {activeTab === "resources" && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {resources.map((res) => {
                    const remaining = res.total_quantity - res.allocated_quantity;
                    const pct =
                      res.total_quantity > 0
                        ? Math.round((res.allocated_quantity / res.total_quantity) * 100)
                        : 0;
                    return (
                      <div
                        key={res.id}
                        className="rounded-2xl border border-blue-500/15 bg-[#0b1736] p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-[11px] font-semibold text-blue-300">
                              {res.category} • {res.region}
                            </span>
                            <h3 className="text-base font-bold text-white">
                              {res.resource_name}
                            </h3>
                          </div>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              BADGE_TONE[res.availability] || BADGE_TONE.Available
                            }`}
                          >
                            {res.availability}
                          </span>
                        </div>

                        <div className="mt-3 space-y-2 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400">
                              Allocated: {res.allocated_quantity} /{" "}
                              {res.total_quantity} {res.unit}
                            </span>
                            <span className="font-semibold text-cyan-300">
                              {remaining} {res.unit} left
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-[#060e22]">
                            <div
                              className="h-full rounded-full bg-cyan-400 transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <p className="text-slate-300">
                            <span className="text-slate-400">Assigned To: </span>
                            {res.allocated_to}
                          </p>
                        </div>

                        {canManageRecordRegion(res.region) ? (
                          <div className="mt-4 flex flex-wrap gap-2 border-t border-blue-500/10 pt-3">
                            <button
                              type="button"
                              disabled={remaining <= 0}
                              onClick={() => {
                                setAllocatingItem(res);
                                setAllocateQty(1);
                                setAllocateTarget(res.allocated_to);
                              }}
                              className="rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-45"
                            >
                              Allocate Units
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingItem({ tab: "resources", data: { ...res } })
                              }
                              className="rounded-lg border border-blue-400/30 bg-blue-500/15 px-3 py-1.5 text-xs font-semibold text-blue-100 hover:bg-blue-500/25"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleDelete("resources", res.id, res.resource_name)
                              }
                              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                            >
                              Delete
                            </button>
                          </div>
                        ) : (
                          <div className="mt-4 border-t border-blue-500/10 pt-3 text-[11px] text-slate-400">
                            {canManageAny
                              ? `Read-only (${res.region} authority)`
                              : "Read-only"}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {resources.length === 0 && (
                    <p className="col-span-full py-6 text-center text-sm text-slate-400">
                      No emergency resources match your filters.
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
