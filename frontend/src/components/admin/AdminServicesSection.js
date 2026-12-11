"use client";

import { useCallback, useEffect, useState } from "react";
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
  updateAmbulance,
  updateFireTeam,
  updateHospital,
  updateResource,
} from "@/lib/servicesApi";
import { PencilIcon, PlusIcon, SearchIcon, TrashIcon } from "../Icons";

const REGION_OPTIONS = ["Metro Basin", "Coastal Zone", "Highland Sector"];
const SECTION_META = {
  ambulances: {
    title: "Ambulance Fleet Management",
    subtitle: "Manage emergency medical vehicles via /api/services/ambulances.",
    addLabel: "Add Ambulance",
    availOptions: ["Available", "Deployed", "Maintenance"],
  },
  hospitals: {
    title: "Hospitals & ICU Capacity",
    subtitle: "Track hospital general beds and ICU slots via /api/services/hospitals.",
    addLabel: "Add Hospital",
    availOptions: ["Available", "High Load", "Full"],
  },
  "fire-teams": {
    title: "Fire & Rescue Squads",
    subtitle: "Coordinate fire & extraction squads via /api/services/fire-teams.",
    addLabel: "Add Fire Team",
    availOptions: ["Available", "Deployed", "Standby"],
  },
  resources: {
    title: "Emergency Resource Stockpile",
    subtitle: "Manage and allocate emergency supplies via /api/services/resources.",
    addLabel: "Add Resource",
    availOptions: ["Available", "Low Stock", "Fully Allocated"],
  },
};

const BADGE_TONE = {
  Available: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
  Deployed: "border-violet-400/40 bg-violet-500/20 text-violet-200",
  Standby: "border-indigo-400/35 bg-indigo-500/15 text-indigo-200",
  "High Load": "border-amber-500/35 bg-amber-500/15 text-amber-200",
  "Low Stock": "border-amber-500/35 bg-amber-500/15 text-amber-200",
  Maintenance: "border-slate-500/40 bg-slate-600/20 text-slate-300",
  "Fully Allocated": "border-rose-500/35 bg-rose-500/15 text-rose-300",
  Full: "border-rose-500/35 bg-rose-500/15 text-rose-300",
};

const INITIAL_FORMS = {
  ambulances: {
    vehicle_id: "",
    location: "",
    region: "Metro Basin",
    availability: "Available",
    assigned_to: "Standby",
    notes: "",
  },
  hospitals: {
    name: "",
    region: "Metro Basin",
    address: "",
    total_beds: 120,
    available_beds: 30,
    icu_total: 20,
    icu_available: 6,
    availability: "Available",
    contact_demo: "Ext. 100",
  },
  "fire-teams": {
    team_code: "",
    name: "",
    station: "",
    region: "Metro Basin",
    members_count: 10,
    availability: "Available",
    deployment_status: "Standby",
    assigned_zone: "Standby Base",
  },
  resources: {
    resource_name: "",
    category: "Water Rescue",
    region: "Metro Basin",
    total_quantity: 25,
    allocated_quantity: 0,
    allocated_to: "Central Reserve",
    unit: "units",
  },
};

export default function AdminServicesSection({ resourceType, onMutated }) {
  const meta = SECTION_META[resourceType] || SECTION_META.ambulances;

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [regionFilter, setRegionFilter] = useState("all");
  const [availFilter, setAvailFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const [showAdd, setShowAdd] = useState(false);
  const [formState, setFormState] = useState(INITIAL_FORMS[resourceType]);
  const [editing, setEditing] = useState(null);

  const [allocating, setAllocating] = useState(null);
  const [allocateQty, setAllocateQty] = useState(1);
  const [allocateTarget, setAllocateTarget] = useState("");

  const fetchRecordsData = useCallback(async () => {
    const filters = {
      region: regionFilter,
      availability: availFilter,
      q: searchQuery.trim(),
    };
    if (resourceType === "ambulances") return fetchAmbulances(filters);
    if (resourceType === "hospitals") return fetchHospitals(filters);
    if (resourceType === "fire-teams") return fetchFireTeams(filters);
    return fetchResources(filters);
  }, [resourceType, regionFilter, availFilter, searchQuery]);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchRecordsData();
      setRecords(data);
    } catch (err) {
      setError(err?.message || "Failed to load records from SQLite.");
    } finally {
      setLoading(false);
    }
  }, [fetchRecordsData]);

  useEffect(() => {
    let active = true;
    fetchRecordsData()
      .then((data) => {
        if (!active) return;
        setRecords(data);
        setError("");
      })
      .catch((err) => {
        if (active) setError(err?.message || "Failed to load records from SQLite.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchRecordsData]);

  async function handleCreate(e) {
    e.preventDefault();
    setError("");
    setFeedback("");
    try {
      if (resourceType === "ambulances") {
        await createAmbulance(formState);
      } else if (resourceType === "hospitals") {
        await createHospital({
          ...formState,
          total_beds: Number(formState.total_beds),
          available_beds: Number(formState.available_beds),
          icu_total: Number(formState.icu_total),
          icu_available: Number(formState.icu_available),
        });
      } else if (resourceType === "fire-teams") {
        await createFireTeam({
          ...formState,
          members_count: Number(formState.members_count),
        });
      } else {
        await createResource({
          ...formState,
          total_quantity: Number(formState.total_quantity),
          allocated_quantity: Number(formState.allocated_quantity),
        });
      }
      setFormState(INITIAL_FORMS[resourceType]);
      setShowAdd(false);
      setFeedback("Record saved to SQLite database.");
      await loadRecords();
      onMutated?.();
    } catch (err) {
      setError(err?.message || "Failed to create record.");
    }
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    if (!editing) return;
    setError("");
    setFeedback("");
    try {
      if (resourceType === "ambulances") {
        await updateAmbulance(editing.id, {
          location: editing.location,
          region: editing.region,
          availability: editing.availability,
          assigned_to: editing.assigned_to,
          notes: editing.notes,
        });
      } else if (resourceType === "hospitals") {
        await updateHospital(editing.id, {
          name: editing.name,
          region: editing.region,
          address: editing.address,
          total_beds: Number(editing.total_beds),
          available_beds: Number(editing.available_beds),
          icu_total: Number(editing.icu_total),
          icu_available: Number(editing.icu_available),
          availability: editing.availability,
          contact_demo: editing.contact_demo,
        });
      } else if (resourceType === "fire-teams") {
        await updateFireTeam(editing.id, {
          name: editing.name,
          station: editing.station,
          region: editing.region,
          members_count: Number(editing.members_count),
          availability: editing.availability,
          deployment_status: editing.deployment_status,
          assigned_zone: editing.assigned_zone,
        });
      } else {
        await updateResource(editing.id, {
          resource_name: editing.resource_name,
          category: editing.category,
          region: editing.region,
          total_quantity: Number(editing.total_quantity),
          allocated_quantity: Number(editing.allocated_quantity),
          allocated_to: editing.allocated_to,
          unit: editing.unit,
        });
      }
      setEditing(null);
      setFeedback("Record updated in SQLite.");
      await loadRecords();
      onMutated?.();
    } catch (err) {
      setError(err?.message || "Failed to update record.");
    }
  }

  async function handleDelete(id, label) {
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Delete "${label}" from SQLite?`)
    ) {
      return;
    }
    setError("");
    setFeedback("");
    try {
      if (resourceType === "ambulances") await deleteAmbulance(id);
      else if (resourceType === "hospitals") await deleteHospital(id);
      else if (resourceType === "fire-teams") await deleteFireTeam(id);
      else await deleteResource(id);
      setFeedback(`Deleted "${label}" from SQLite.`);
      await loadRecords();
      onMutated?.();
    } catch (err) {
      setError(err?.message || "Failed to delete record.");
    }
  }

  async function handleHospitalDelta(hosp, field, delta) {
    setError("");
    setFeedback("");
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
      setFeedback(`Updated capacity for ${hosp.name}.`);
      await loadRecords();
      onMutated?.();
    } catch (err) {
      setError(err?.message || "Failed to update capacity.");
    }
  }

  async function handleAllocateSubmit(e) {
    e.preventDefault();
    if (!allocating) return;
    setError("");
    setFeedback("");
    try {
      await allocateResource(allocating.id, {
        quantity: Number(allocateQty),
        allocated_to: allocateTarget.trim(),
      });
      setFeedback(
        `Allocated ${allocateQty} ${allocating.unit} of ${allocating.resource_name} to ${allocateTarget}.`
      );
      setAllocating(null);
      setAllocateQty(1);
      setAllocateTarget("");
      await loadRecords();
      onMutated?.();
    } catch (err) {
      setError(err?.message || "Allocation failed.");
    }
  }

  return (
    <div className="space-y-5">
      {/* Section Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-bold text-white">{meta.title}</h2>
          <p className="mt-0.5 text-xs text-slate-400">{meta.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((p) => !p)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-violet-700/30 hover:from-violet-500 hover:to-indigo-500"
        >
          <PlusIcon className="h-4 w-4" />
          {showAdd ? "Close Form" : meta.addLabel}
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-4 py-2.5 text-xs font-medium text-emerald-200">
          {feedback}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs font-medium text-rose-200"
        >
          {error}
        </div>
      )}

      {/* Create Form */}
      {showAdd && (
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-4 rounded-2xl border border-violet-400/30 bg-[#08122b] p-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div className="sm:col-span-2 lg:col-span-3">
            <h3 className="text-sm font-bold text-white">{meta.addLabel}</h3>
          </div>

          {resourceType === "ambulances" && (
            <>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Vehicle ID
                </label>
                <input
                  type="text"
                  required
                  value={formState.vehicle_id}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, vehicle_id: e.target.value }))
                  }
                  placeholder="AMB-201"
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Location
                </label>
                <input
                  type="text"
                  required
                  value={formState.location}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, location: e.target.value }))
                  }
                  placeholder="Sector 7 Transit Hub"
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Region
                </label>
                <select
                  value={formState.region}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, region: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                >
                  {REGION_OPTIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Availability
                </label>
                <select
                  value={formState.availability}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, availability: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                >
                  {meta.availOptions.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Assigned To
                </label>
                <input
                  type="text"
                  value={formState.assigned_to}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, assigned_to: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Notes
                </label>
                <input
                  type="text"
                  value={formState.notes}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, notes: e.target.value }))
                  }
                  placeholder="ALS equipped"
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
            </>
          )}

          {resourceType === "hospitals" && (
            <>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Hospital Name
                </label>
                <input
                  type="text"
                  required
                  value={formState.name}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, name: e.target.value }))
                  }
                  placeholder="Harbor Trauma Medical Center"
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Region
                </label>
                <select
                  value={formState.region}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, region: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                >
                  {REGION_OPTIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Address
                </label>
                <input
                  type="text"
                  required
                  value={formState.address}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, address: e.target.value }))
                  }
                  placeholder="100 Harbor Blvd"
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Total Beds
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={formState.total_beds}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, total_beds: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Available Beds
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={formState.available_beds}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, available_beds: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  ICU Total / Available
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={0}
                    required
                    value={formState.icu_total}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, icu_total: e.target.value }))
                    }
                    placeholder="ICU Total"
                    className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                  />
                  <input
                    type="number"
                    min={0}
                    required
                    value={formState.icu_available}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, icu_available: e.target.value }))
                    }
                    placeholder="ICU Avail"
                    className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Status
                </label>
                <select
                  value={formState.availability}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, availability: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                >
                  {meta.availOptions.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Contact Extension
                </label>
                <input
                  type="text"
                  value={formState.contact_demo}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, contact_demo: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
            </>
          )}

          {resourceType === "fire-teams" && (
            <>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Team Code
                </label>
                <input
                  type="text"
                  required
                  value={formState.team_code}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, team_code: e.target.value }))
                  }
                  placeholder="FRT-22"
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Squad Name
                </label>
                <input
                  type="text"
                  required
                  value={formState.name}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, name: e.target.value }))
                  }
                  placeholder="Hazmat & Structural Rescue"
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Home Station
                </label>
                <input
                  type="text"
                  required
                  value={formState.station}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, station: e.target.value }))
                  }
                  placeholder="Fire Station 12"
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Region
                </label>
                <select
                  value={formState.region}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, region: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                >
                  {REGION_OPTIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Personnel Count
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={formState.members_count}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, members_count: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Availability
                </label>
                <select
                  value={formState.availability}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, availability: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                >
                  {meta.availOptions.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Deployment Status
                </label>
                <input
                  type="text"
                  required
                  value={formState.deployment_status}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, deployment_status: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Assigned Zone
                </label>
                <input
                  type="text"
                  value={formState.assigned_zone}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, assigned_zone: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
            </>
          )}

          {resourceType === "resources" && (
            <>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Resource Name
                </label>
                <input
                  type="text"
                  required
                  value={formState.resource_name}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, resource_name: e.target.value }))
                  }
                  placeholder="High-Capacity Dewatering Pumps"
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Category
                </label>
                <input
                  type="text"
                  required
                  value={formState.category}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, category: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Region
                </label>
                <select
                  value={formState.region}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, region: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                >
                  {REGION_OPTIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Total Quantity
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={formState.total_quantity}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, total_quantity: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Allocated Quantity
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={formState.allocated_quantity}
                  onChange={(e) =>
                    setFormState((p) => ({
                      ...p,
                      allocated_quantity: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Allocated To / Unit
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={formState.allocated_to}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, allocated_to: e.target.value }))
                    }
                    className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                  />
                  <input
                    type="text"
                    required
                    value={formState.unit}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, unit: e.target.value }))
                    }
                    placeholder="units"
                    className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                  />
                </div>
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-3">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-xl border border-violet-500/25 px-4 py-2 text-xs font-semibold text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2 text-xs font-bold text-white"
            >
              Save Record
            </button>
          </div>
        </form>
      )}

      {/* Edit Panel */}
      {editing && (
        <form
          onSubmit={handleSaveEdit}
          className="grid grid-cols-1 gap-4 rounded-2xl border border-indigo-400/40 bg-[#0a1636] p-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div className="flex items-center justify-between sm:col-span-2 lg:col-span-3">
            <h3 className="text-sm font-bold text-white">
              Edit Record #{editing.id}
            </h3>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Close
            </button>
          </div>

          {resourceType === "ambulances" && (
            <>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Location
                </label>
                <input
                  type="text"
                  required
                  value={editing.location}
                  onChange={(e) =>
                    setEditing((p) => ({ ...p, location: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Region
                </label>
                <select
                  value={editing.region}
                  onChange={(e) =>
                    setEditing((p) => ({ ...p, region: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                >
                  {REGION_OPTIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Availability
                </label>
                <select
                  value={editing.availability}
                  onChange={(e) =>
                    setEditing((p) => ({ ...p, availability: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                >
                  {meta.availOptions.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Assigned To
                </label>
                <input
                  type="text"
                  value={editing.assigned_to}
                  onChange={(e) =>
                    setEditing((p) => ({ ...p, assigned_to: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Notes
                </label>
                <input
                  type="text"
                  value={editing.notes || ""}
                  onChange={(e) =>
                    setEditing((p) => ({ ...p, notes: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
            </>
          )}

          {resourceType === "hospitals" && (
            <>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Hospital Name
                </label>
                <input
                  type="text"
                  required
                  value={editing.name}
                  onChange={(e) =>
                    setEditing((p) => ({ ...p, name: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Region
                </label>
                <select
                  value={editing.region}
                  onChange={(e) =>
                    setEditing((p) => ({ ...p, region: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                >
                  {REGION_OPTIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Address
                </label>
                <input
                  type="text"
                  required
                  value={editing.address}
                  onChange={(e) =>
                    setEditing((p) => ({ ...p, address: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Total / Available Beds
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={0}
                    required
                    value={editing.total_beds}
                    onChange={(e) =>
                      setEditing((p) => ({ ...p, total_beds: e.target.value }))
                    }
                    className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                  />
                  <input
                    type="number"
                    min={0}
                    required
                    value={editing.available_beds}
                    onChange={(e) =>
                      setEditing((p) => ({ ...p, available_beds: e.target.value }))
                    }
                    className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  ICU Total / Available
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={0}
                    required
                    value={editing.icu_total}
                    onChange={(e) =>
                      setEditing((p) => ({ ...p, icu_total: e.target.value }))
                    }
                    className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                  />
                  <input
                    type="number"
                    min={0}
                    required
                    value={editing.icu_available}
                    onChange={(e) =>
                      setEditing((p) => ({ ...p, icu_available: e.target.value }))
                    }
                    className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Status
                </label>
                <select
                  value={editing.availability}
                  onChange={(e) =>
                    setEditing((p) => ({ ...p, availability: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                >
                  {meta.availOptions.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>
            </>
          )}

          {resourceType === "fire-teams" && (
            <>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Squad Name
                </label>
                <input
                  type="text"
                  required
                  value={editing.name}
                  onChange={(e) =>
                    setEditing((p) => ({ ...p, name: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Station
                </label>
                <input
                  type="text"
                  required
                  value={editing.station}
                  onChange={(e) =>
                    setEditing((p) => ({ ...p, station: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Region
                </label>
                <select
                  value={editing.region}
                  onChange={(e) =>
                    setEditing((p) => ({ ...p, region: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                >
                  {REGION_OPTIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Members
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={editing.members_count}
                  onChange={(e) =>
                    setEditing((p) => ({ ...p, members_count: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Availability
                </label>
                <select
                  value={editing.availability}
                  onChange={(e) =>
                    setEditing((p) => ({ ...p, availability: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                >
                  {meta.availOptions.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Deployment / Zone
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={editing.deployment_status}
                    onChange={(e) =>
                      setEditing((p) => ({
                        ...p,
                        deployment_status: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                  />
                  <input
                    type="text"
                    value={editing.assigned_zone}
                    onChange={(e) =>
                      setEditing((p) => ({ ...p, assigned_zone: e.target.value }))
                    }
                    className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                  />
                </div>
              </div>
            </>
          )}

          {resourceType === "resources" && (
            <>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Resource Name
                </label>
                <input
                  type="text"
                  required
                  value={editing.resource_name}
                  onChange={(e) =>
                    setEditing((p) => ({ ...p, resource_name: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Category
                </label>
                <input
                  type="text"
                  required
                  value={editing.category}
                  onChange={(e) =>
                    setEditing((p) => ({ ...p, category: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Region
                </label>
                <select
                  value={editing.region}
                  onChange={(e) =>
                    setEditing((p) => ({ ...p, region: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                >
                  {REGION_OPTIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Total / Allocated Qty
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    required
                    value={editing.total_quantity}
                    onChange={(e) =>
                      setEditing((p) => ({ ...p, total_quantity: e.target.value }))
                    }
                    className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                  />
                  <input
                    type="number"
                    min={0}
                    required
                    value={editing.allocated_quantity}
                    onChange={(e) =>
                      setEditing((p) => ({
                        ...p,
                        allocated_quantity: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Allocated To
                </label>
                <input
                  type="text"
                  value={editing.allocated_to}
                  onChange={(e) =>
                    setEditing((p) => ({ ...p, allocated_to: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
                  Unit
                </label>
                <input
                  type="text"
                  required
                  value={editing.unit}
                  onChange={(e) =>
                    setEditing((p) => ({ ...p, unit: e.target.value }))
                  }
                  className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-3">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-xl border border-violet-500/25 px-4 py-2 text-xs font-semibold text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2 text-xs font-bold text-white"
            >
              Save Changes
            </button>
          </div>
        </form>
      )}

      {/* Resource Allocation Panel */}
      {allocating && resourceType === "resources" && (
        <form
          onSubmit={handleAllocateSubmit}
          className="grid grid-cols-1 gap-4 rounded-2xl border border-violet-400/40 bg-[#0a1636] p-5 sm:grid-cols-3"
        >
          <div className="sm:col-span-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">
              Allocate {allocating.resource_name} (Remaining:{" "}
              {allocating.total_quantity - allocating.allocated_quantity}{" "}
              {allocating.unit})
            </h3>
            <button
              type="button"
              onClick={() => setAllocating(null)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Close
            </button>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Quantity to Allocate
            </label>
            <input
              type="number"
              min={1}
              max={Math.max(1, allocating.total_quantity - allocating.allocated_quantity)}
              required
              value={allocateQty}
              onChange={(e) => setAllocateQty(e.target.value)}
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Destination Unit / Hub
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={allocateTarget}
              onChange={(e) => setAllocateTarget(e.target.value)}
              placeholder="FRT-07 • River Basin"
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            />
          </div>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2 text-xs font-bold text-white"
            >
              Confirm Allocation
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-4 sm:grid-cols-3">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search records..."
            className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-violet-400"
          />
        </div>
        <select
          value={regionFilter}
          onChange={(e) => setRegionFilter(e.target.value)}
          className="rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-slate-200 outline-none focus:border-violet-400"
        >
          <option value="all">All Regions</option>
          {REGION_OPTIONS.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
        <select
          value={availFilter}
          onChange={(e) => setAvailFilter(e.target.value)}
          className="rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-slate-200 outline-none focus:border-violet-400"
        >
          <option value="all">All Availability</option>
          {meta.availOptions.map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </select>
      </div>

      {/* Records Table */}
      <div className="overflow-hidden rounded-2xl border border-violet-500/20 bg-[#09142e]/95">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead>
              <tr className="border-b border-violet-500/20 bg-[#071026] text-[11px] uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Identifier / Name</th>
                <th className="px-3 py-3">Region</th>
                <th className="px-3 py-3">Details / Capacity</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-violet-500/10">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    Loading records from SQLite...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    No records match the current filters.
                  </td>
                </tr>
              ) : (
                records.map((row) => {
                  const title =
                    row.vehicle_id ||
                    row.name ||
                    row.resource_name ||
                    `#${row.id}`;
                  const badgeTone =
                    BADGE_TONE[row.availability] || BADGE_TONE.Standby;

                  return (
                    <tr key={row.id} className="hover:bg-violet-500/5">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-white">
                          {row.team_code ? `${row.team_code} — ${row.name}` : title}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {row.location || row.address || row.station || row.category}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-slate-300">{row.region}</td>
                      <td className="px-3 py-3 text-slate-300">
                        {resourceType === "ambulances" && (
                          <span>Assigned: {row.assigned_to}</span>
                        )}
                        {resourceType === "hospitals" && (
                          <div className="flex flex-wrap items-center gap-2">
                            <span>
                              Beds: <strong className="text-white">{row.available_beds}/{row.total_beds}</strong>
                            </span>
                            <button
                              type="button"
                              onClick={() => handleHospitalDelta(row, "beds", -1)}
                              className="rounded border border-violet-500/30 px-1.5 py-0.5 text-[10px] hover:bg-violet-500/20"
                            >
                              -1
                            </button>
                            <button
                              type="button"
                              onClick={() => handleHospitalDelta(row, "beds", 1)}
                              className="rounded border border-violet-500/30 px-1.5 py-0.5 text-[10px] hover:bg-violet-500/20"
                            >
                              +1
                            </button>
                            <span className="ml-1">
                              ICU: <strong className="text-cyan-300">{row.icu_available}/{row.icu_total}</strong>
                            </span>
                          </div>
                        )}
                        {resourceType === "fire-teams" && (
                          <span>
                            {row.members_count} members • {row.deployment_status} ({row.assigned_zone})
                          </span>
                        )}
                        {resourceType === "resources" && (
                          <span>
                            Remaining:{" "}
                            <strong className="text-white">
                              {row.total_quantity - row.allocated_quantity}/{row.total_quantity}
                            </strong>{" "}
                            {row.unit} • {row.allocated_to}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${badgeTone}`}
                        >
                          {row.availability}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          {resourceType === "resources" &&
                            row.total_quantity - row.allocated_quantity > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setAllocating(row);
                                  setAllocateQty(1);
                                  setAllocateTarget(row.allocated_to || "");
                                }}
                                className="rounded-lg border border-indigo-400/35 bg-indigo-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-200 hover:bg-indigo-500/25"
                              >
                                Allocate
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={() => setEditing({ ...row })}
                            className="inline-flex items-center gap-1 rounded-lg border border-violet-500/25 bg-[#071026] px-2.5 py-1.5 text-[11px] font-semibold text-violet-200 hover:bg-violet-500/15"
                          >
                            <PencilIcon className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(row.id, title)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/20"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
