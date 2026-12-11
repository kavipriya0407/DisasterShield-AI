"use client";

import { useState } from "react";
import { ActivityIcon } from "./Icons";

const CATEGORY_STYLE = {
  "ML Prediction": "border-cyan-500/30 bg-cyan-500/15 text-cyan-200",
  Alert: "border-rose-500/30 bg-rose-500/15 text-rose-200",
  Monitoring: "border-emerald-500/30 bg-emerald-500/15 text-emerald-200",
};

const DOT_STYLE = {
  Critical: "bg-rose-500",
  High: "bg-amber-400",
  Moderate: "bg-cyan-400",
  Low: "bg-emerald-400",
};

export default function RecentActivity({ items = [] }) {
  const [filter, setFilter] = useState("All");
  const [expandedId, setExpandedId] = useState(null);

  const visibleItems =
    filter === "All"
      ? items
      : items.filter((item) => item.category === filter);

  return (
    <section
      id="activity"
      className="rounded-3xl border border-blue-500/20 bg-[#09142e]/90 p-5 shadow-xl shadow-black/25 sm:p-6"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-blue-500/15 pb-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <ActivityIcon className="h-5 w-5 text-blue-400" />
            <h2 className="text-xl font-bold text-white sm:text-2xl">
              Recent Disaster Activity
            </h2>
            <span className="rounded-full border border-blue-400/25 bg-blue-500/10 px-2.5 py-0.5 text-[11px] font-medium text-blue-200">
              Live SQLite Timeline
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Chronological log of SQLite disaster alerts, live monitoring feeds,
            and Python ML predictions.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {["All", "Alert", "Monitoring", "ML Prediction"].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                filter === cat
                  ? "bg-blue-600 text-white"
                  : "border border-blue-500/20 bg-[#0d1b3e] text-slate-300 hover:border-blue-400/40 hover:text-white"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <ol className="mt-5 space-y-3">
        {visibleItems.length === 0 ? (
          <li className="rounded-2xl border border-blue-500/15 bg-[#0b1736] p-5 text-center text-xs text-slate-400">
            No activity items match this filter yet.
          </li>
        ) : (
          visibleItems.map((item) => {
            const isOpen = expandedId === item.id;
            return (
              <li
                key={item.id}
                className="rounded-2xl border border-blue-500/15 bg-[#0b1736] p-4 transition hover:border-blue-400/30"
              >
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                  <div className="flex items-start gap-3">
                    <span
                      className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                        DOT_STYLE[item.severity] || "bg-cyan-400"
                      }`}
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                            CATEGORY_STYLE[item.category] ||
                            "border-blue-500/30 bg-blue-500/15 text-blue-200"
                          }`}
                        >
                          {item.category}
                        </span>
                        <span className="text-xs text-slate-400">
                          {item.timestamp}
                        </span>
                      </div>
                      <h3 className="mt-1 text-sm font-bold text-white">
                        {item.title}
                      </h3>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : item.id)}
                    className="self-start rounded-lg border border-blue-500/20 bg-[#071026] px-2.5 py-1 text-xs font-medium text-cyan-300 transition hover:border-cyan-400/40 sm:self-center"
                  >
                    {isOpen ? "Less" : "Details"}
                  </button>
                </div>

                {isOpen && (
                  <p className="mt-3 border-t border-blue-500/10 pt-2.5 text-xs leading-relaxed text-slate-300">
                    {item.detail}
                  </p>
                )}
              </li>
            );
          })
        )}
      </ol>
    </section>
  );
}
