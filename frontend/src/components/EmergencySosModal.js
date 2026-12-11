"use client";

import { useState } from "react";
import { CheckCircleIcon, ShieldAlertIcon, XIcon } from "./Icons";
import { submitSosSignal } from "@/lib/alertsApi";

const SOS_CATEGORIES = [
  "Flood Rescue",
  "Medical Emergency",
  "Fire / Smoke",
  "Structural / Trapped",
];
const REGIONS = ["Metro Basin", "Coastal Zone", "Highland Sector"];

export default function EmergencySosModal({ isOpen, onClose, onSubmitted }) {
  const [category, setCategory] = useState("Flood Rescue");
  const [region, setRegion] = useState("Metro Basin");
  const [locationNote, setLocationNote] = useState("Sector 4 Civic Avenue");
  const [affectedPeople, setAffectedPeople] = useState(1);
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submittedRecord, setSubmittedRecord] = useState(null);

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const res = await submitSosSignal({
        category,
        region,
        location: locationNote.trim(),
        notes: details.trim(),
        affected_people: Number(affectedPeople) || 1,
      });
      setSubmittedRecord(res);
      onSubmitted?.(res);
    } catch (err) {
      setError(err?.message || "Failed to dispatch SOS request to SQLite.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleResetAndClose() {
    setSubmittedRecord(null);
    setDetails("");
    setError("");
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sos-modal-title"
    >
      <div className="relative w-full max-w-lg rounded-3xl border border-rose-500/35 bg-[#09142e] p-6 shadow-2xl shadow-rose-950/50">
        <button
          type="button"
          onClick={handleResetAndClose}
          aria-label="Close SOS modal"
          className="absolute right-4 top-4 rounded-lg border border-blue-500/20 bg-[#0d1b3e] p-1.5 text-slate-300 transition hover:text-white"
        >
          <XIcon className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-600/20 text-rose-400 ring-1 ring-rose-500/40">
            <ShieldAlertIcon className="h-6 w-6" />
          </div>
          <div>
            <h2 id="sos-modal-title" className="text-lg font-bold text-white">
              Emergency SOS Dispatch
            </h2>
            <p className="text-xs text-rose-200/80">
              Persists live rescue request directly to SQLite for Rescue
              Authorities.
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs text-rose-200"
          >
            {error}
          </div>
        )}

        {!submittedRecord ? (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                Select Emergency Type
              </p>
              <div className="grid grid-cols-2 gap-2">
                {SOS_CATEGORIES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setCategory(item)}
                    className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
                      category === item
                        ? "border-rose-400 bg-rose-500/20 text-white"
                        : "border-blue-500/20 bg-[#071026] text-slate-300 hover:border-rose-400/40"
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="sos-region"
                  className="mb-1 block text-xs font-semibold text-slate-300"
                >
                  Region
                </label>
                <select
                  id="sos-region"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="w-full rounded-xl border border-blue-500/25 bg-[#071026] px-3 py-2 text-sm text-white outline-none focus:border-cyan-400"
                >
                  {REGIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="sos-people"
                  className="mb-1 block text-xs font-semibold text-slate-300"
                >
                  People Affected
                </label>
                <input
                  id="sos-people"
                  type="number"
                  min={1}
                  required
                  value={affectedPeople}
                  onChange={(e) => setAffectedPeople(e.target.value)}
                  className="w-full rounded-xl border border-blue-500/25 bg-[#071026] px-3 py-2 text-sm text-white outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="sos-location"
                className="mb-1 block text-xs font-semibold text-slate-300"
              >
                Location / Landmark
              </label>
              <input
                id="sos-location"
                type="text"
                value={locationNote}
                onChange={(e) => setLocationNote(e.target.value)}
                required
                className="w-full rounded-xl border border-blue-500/25 bg-[#071026] px-3 py-2 text-sm text-white outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label
                htmlFor="sos-notes"
                className="mb-1 block text-xs font-semibold text-slate-300"
              >
                Situation Notes (Optional)
              </label>
              <textarea
                id="sos-notes"
                rows={3}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Describe people needing help, water level, or access hazards..."
                className="w-full rounded-xl border border-blue-500/25 bg-[#071026] px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-cyan-400"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleResetAndClose}
                className="rounded-xl border border-blue-500/25 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-blue-500/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-gradient-to-r from-rose-600 to-red-600 px-5 py-2 text-xs font-bold text-white shadow-lg shadow-rose-600/30 transition hover:from-rose-500 hover:to-red-500 disabled:opacity-60"
              >
                {submitting ? "Dispatching..." : "Submit SOS to SQLite"}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-5 space-y-4 rounded-2xl border border-emerald-500/30 bg-[#071427] p-4">
            <div className="flex items-start gap-3">
              <CheckCircleIcon className="mt-0.5 h-6 w-6 shrink-0 text-emerald-400" />
              <div>
                <h3 className="text-sm font-bold text-white">
                  SOS Request Persisted ({submittedRecord.reference_code})
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Category: <strong>{submittedRecord.category}</strong> • Region:{" "}
                  <strong>{submittedRecord.region}</strong> • Location:{" "}
                  <strong>{submittedRecord.location}</strong>
                </p>
                <p className="mt-2 text-xs text-emerald-300">
                  Saved to SQLite (`rescue_requests` #{submittedRecord.id}) with
                  status <strong>{submittedRecord.status}</strong> for regional
                  Rescue Authorities.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSubmittedRecord(null)}
                className="rounded-xl border border-blue-500/25 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-blue-500/10"
              >
                New SOS Request
              </button>
              <button
                type="button"
                onClick={handleResetAndClose}
                className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
