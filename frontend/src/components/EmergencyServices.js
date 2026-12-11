"use client";

import { useState } from "react";
import Link from "next/link";
import {
  FlameIcon,
  HospitalIcon,
  NavigationIcon,
  PhoneCallIcon,
  SearchIcon,
  TruckIcon,
} from "./Icons";

const SERVICE_TYPES = ["All", "Hospital", "Fire Team", "Ambulance"];

const STATUS_STYLE = {
  Available: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
  "High Load": "border-amber-500/30 bg-amber-500/15 text-amber-200",
  Deployed: "border-cyan-500/30 bg-cyan-500/15 text-cyan-200",
  Standby: "border-blue-400/30 bg-blue-500/15 text-blue-200",
  Maintenance: "border-slate-500/30 bg-slate-500/15 text-slate-300",
  Full: "border-rose-500/30 bg-rose-500/15 text-rose-300",
};

function getServiceIcon(type) {
  if (type === "Hospital") return HospitalIcon;
  if (type === "Fire Team") return FlameIcon;
  return TruckIcon;
}

export default function EmergencyServices({
  hospitals = [],
  fireTeams = [],
  ambulances = [],
  servicesSummary = null,
  onLocateOnMap,
}) {
  const [typeFilter, setTypeFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [selectedContactId, setSelectedContactId] = useState(null);

  const combinedServices = [
    ...hospitals.map((h) => ({
      id: `hosp-${h.id}`,
      type: "Hospital",
      name: h.name,
      region: h.region,
      address: h.address,
      status: h.availability,
      capacity: `${h.available_beds}/${h.total_beds} beds • ICU ${h.icu_available}/${h.icu_total}`,
      contact: h.contact_demo || "Hospital Dispatch",
      markerPrefix: "alert-",
    })),
    ...fireTeams.map((f) => ({
      id: `fire-${f.id}`,
      type: "Fire Team",
      name: `${f.team_code} — ${f.name}`,
      region: f.region,
      address: `${f.station} • Zone: ${f.assigned_zone}`,
      status: f.availability,
      capacity: `${f.members_count} personnel • ${f.deployment_status}`,
      contact: `${f.station} Radio`,
      markerPrefix: "alert-",
    })),
    ...ambulances.map((a) => ({
      id: `amb-${a.id}`,
      type: "Ambulance",
      name: a.vehicle_id,
      region: a.region,
      address: a.location,
      status: a.availability,
      capacity: `Assigned: ${a.assigned_to}`,
      contact: a.notes || "ALS Fleet Dispatch",
      markerPrefix: "alert-",
    })),
  ];

  const filteredServices = combinedServices.filter((srv) => {
    const matchesType = typeFilter === "All" || srv.type === typeFilter;
    const normalized = query.trim().toLowerCase();
    const matchesQuery =
      !normalized ||
      srv.name.toLowerCase().includes(normalized) ||
      srv.region.toLowerCase().includes(normalized) ||
      srv.address.toLowerCase().includes(normalized);
    return matchesType && matchesQuery;
  });

  return (
    <section
      id="services"
      className="rounded-3xl border border-blue-500/20 bg-[#09142e]/90 p-5 shadow-xl shadow-black/25 sm:p-6"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-blue-500/15 pb-4 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <HospitalIcon className="h-5 w-5 text-emerald-400" />
            <h2 className="text-xl font-bold text-white sm:text-2xl">
              Hospitals, Fire Teams &amp; Ambulances
            </h2>
            <span className="rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
              Live SQLite Directory
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Search live SQLite hospitals, fire &amp; rescue squads, and
            ambulance units, or manage records in the Services Hub.
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Link
              href="/services"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-md shadow-blue-600/25 transition hover:from-blue-500 hover:to-cyan-400"
            >
              Open Emergency Services Management &rarr;
            </Link>
            {servicesSummary && (
              <span className="rounded-full border border-cyan-400/25 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-200">
                SQLite Live: {servicesSummary.ambulances.available}/
                {servicesSummary.ambulances.total} Ambulances •{" "}
                {servicesSummary.hospitals.available_beds} Beds •{" "}
                {servicesSummary.fire_teams.ready} Fire Teams
              </span>
            )}
          </div>
        </div>

        {/* Search & Filter */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search facility or region..."
              aria-label="Search emergency services"
              className="w-full rounded-xl border border-blue-500/25 bg-[#071026] py-2 pl-9 pr-3 text-xs text-slate-100 placeholder-slate-500 outline-none transition focus:border-cyan-400 sm:w-56"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SERVICE_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setTypeFilter(type)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  typeFilter === type
                    ? "bg-cyan-500 text-slate-950"
                    : "border border-blue-500/20 bg-[#0d1b3e] text-slate-300 hover:border-cyan-400/35 hover:text-white"
                }`}
              >
                {type}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Services Grid */}
      <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filteredServices.map((srv) => {
          const Icon = getServiceIcon(srv.type);
          const isContactOpen = selectedContactId === srv.id;

          return (
            <div
              key={srv.id}
              className="flex flex-col justify-between rounded-2xl border border-blue-500/15 bg-[#0b1736] p-4 transition duration-200 hover:-translate-y-0.5 hover:border-cyan-400/35"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-blue-400/20 bg-blue-500/15 text-cyan-300">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        {srv.type} • {srv.region}
                      </span>
                      <h3 className="text-sm font-bold text-white">
                        {srv.name}
                      </h3>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                      STATUS_STYLE[srv.status] || STATUS_STYLE.Standby
                    }`}
                  >
                    {srv.status}
                  </span>
                </div>

                <div className="mt-3 space-y-1 text-xs text-slate-300">
                  <p className="text-slate-400">{srv.address}</p>
                  <p>
                    <span className="text-slate-400">Readiness: </span>
                    <span className="font-medium text-slate-100">
                      {srv.capacity}
                    </span>
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-2 border-t border-blue-500/10 pt-3">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onLocateOnMap?.(srv.region)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-blue-400/30 bg-blue-500/15 px-2.5 py-1.5 text-xs font-semibold text-blue-100 transition hover:bg-blue-500/25"
                  >
                    <NavigationIcon className="h-3.5 w-3.5" />
                    View Region Map
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedContactId(isContactOpen ? null : srv.id)
                    }
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
                  >
                    <PhoneCallIcon className="h-3.5 w-3.5" />
                    {isContactOpen ? "Hide Desk" : "Dispatch Info"}
                  </button>
                </div>

                {isContactOpen && (
                  <div className="rounded-lg border border-emerald-500/20 bg-[#071026] px-3 py-2 text-xs text-slate-200">
                    Dispatch Info:{" "}
                    <strong className="text-emerald-300">{srv.contact}</strong>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {filteredServices.length === 0 && (
          <div className="col-span-full rounded-2xl border border-blue-500/15 bg-[#0b1736] p-6 text-center text-sm text-slate-400">
            No emergency services matched &ldquo;{query}&rdquo;.
          </div>
        )}
      </div>
    </section>
  );
}
