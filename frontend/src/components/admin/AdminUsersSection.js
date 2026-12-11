"use client";

import { useCallback, useEffect, useState } from "react";
import {
  createAdminUser,
  deleteAdminUser,
  fetchAdminUsers,
  updateAdminUser,
} from "@/lib/adminApi";
import { PencilIcon, PlusIcon, SearchIcon, TrashIcon } from "../Icons";

const REGION_OPTIONS = ["All Regions", "Metro Basin", "Coastal Zone", "Highland Sector"];
const ROLE_OPTIONS = ["ADMIN", "RESCUE_AUTHORITY", "responder", "USER"];

const ROLE_BADGE = {
  ADMIN: "border-violet-400/40 bg-violet-500/20 text-violet-200",
  RESCUE_AUTHORITY: "border-indigo-400/40 bg-indigo-500/20 text-indigo-200",
  responder: "border-cyan-400/35 bg-cyan-500/15 text-cyan-200",
  USER: "border-slate-500/40 bg-slate-600/20 text-slate-300",
};

export default function AdminUsersSection({
  mode = "users",
  currentUser,
  onMutated,
}) {
  const isAuthoritiesMode = mode === "authorities";

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [regionFilter, setRegionFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: "",
    email: "",
    password: "",
    role: isAuthoritiesMode ? "RESCUE_AUTHORITY" : "responder",
    organization: "",
    region: "Metro Basin",
    is_active: true,
  });

  const [editingUser, setEditingUser] = useState(null);

  const fetchUsersData = useCallback(() => {
    const filters = {
      region: regionFilter,
      q: searchQuery.trim(),
    };
    if (isAuthoritiesMode) {
      if (roleFilter === "all") {
        filters.role_group = "authorities";
      } else {
        filters.role = roleFilter;
      }
    } else if (roleFilter !== "all") {
      filters.role = roleFilter;
    }
    if (statusFilter === "active") filters.is_active = true;
    if (statusFilter === "inactive") filters.is_active = false;
    return fetchAdminUsers(filters);
  }, [isAuthoritiesMode, regionFilter, roleFilter, searchQuery, statusFilter]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchUsersData();
      setItems(data);
    } catch (err) {
      setError(err?.message || "Failed to load users from SQLite.");
    } finally {
      setLoading(false);
    }
  }, [fetchUsersData]);

  useEffect(() => {
    let active = true;
    fetchUsersData()
      .then((data) => {
        if (!active) return;
        setItems(data);
        setError("");
      })
      .catch((err) => {
        if (active) setError(err?.message || "Failed to load users from SQLite.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchUsersData]);

  async function handleCreateSubmit(e) {
    e.preventDefault();
    setError("");
    setFeedback("");
    try {
      const created = await createAdminUser({
        ...createForm,
        name: createForm.name.trim(),
        email: createForm.email.trim(),
        organization: createForm.organization.trim(),
      });
      setCreateForm({
        name: "",
        email: "",
        password: "",
        role: isAuthoritiesMode ? "RESCUE_AUTHORITY" : "responder",
        organization: "",
        region: "Metro Basin",
        is_active: true,
      });
      setShowCreate(false);
      setFeedback(`Created account for ${created.name} (${created.role}).`);
      await loadUsers();
      onMutated?.();
    } catch (err) {
      setError(err?.message || "Failed to create account.");
    }
  }

  async function handleEditSubmit(e) {
    e.preventDefault();
    if (!editingUser) return;
    setError("");
    setFeedback("");
    try {
      const payload = {
        name: editingUser.name.trim(),
        email: editingUser.email.trim(),
        role: editingUser.role,
        organization: editingUser.organization.trim(),
        region: editingUser.region,
        is_active: Boolean(editingUser.is_active),
      };
      if (editingUser.newPassword && editingUser.newPassword.trim()) {
        payload.password = editingUser.newPassword.trim();
      }
      const updated = await updateAdminUser(editingUser.id, payload);
      setEditingUser(null);
      setFeedback(`Updated ${updated.name} in SQLite.`);
      await loadUsers();
      onMutated?.();
    } catch (err) {
      setError(err?.message || "Failed to update user.");
    }
  }

  async function handleToggleActive(userRow) {
    setError("");
    setFeedback("");
    try {
      const updated = await updateAdminUser(userRow.id, {
        is_active: !userRow.is_active,
      });
      setFeedback(
        `${updated.name} is now ${updated.is_active ? "Active" : "Deactivated"}.`
      );
      await loadUsers();
      onMutated?.();
    } catch (err) {
      setError(err?.message || "Could not update status.");
    }
  }

  async function handleDelete(userRow) {
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Delete account "${userRow.name}" (${userRow.email})?`)
    ) {
      return;
    }
    setError("");
    setFeedback("");
    try {
      await deleteAdminUser(userRow.id);
      setFeedback(`Deleted ${userRow.email} from SQLite.`);
      await loadUsers();
      onMutated?.();
    } catch (err) {
      setError(err?.message || "Failed to delete user.");
    }
  }

  return (
    <div className="space-y-5">
      {/* Header & Add Button */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-bold text-white">
            {isAuthoritiesMode
              ? "Rescue Authorities & Command Leads"
              : "User & Role Management"}
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            {isAuthoritiesMode
              ? "Manage authorized Rescue Authority and responder command accounts in SQLite."
              : "Create, edit, activate/deactivate, and assign roles across all SQLite user accounts."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((prev) => !prev)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-violet-700/30 transition hover:from-violet-500 hover:to-indigo-500"
        >
          <PlusIcon className="h-4 w-4" />
          {showCreate
            ? "Close Form"
            : isAuthoritiesMode
            ? "Add Rescue Authority"
            : "Add User"}
        </button>
      </div>

      {/* Feedback / Errors */}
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
      {showCreate && (
        <form
          onSubmit={handleCreateSubmit}
          className="grid grid-cols-1 gap-4 rounded-2xl border border-violet-400/30 bg-[#08122b] p-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div className="sm:col-span-2 lg:col-span-3">
            <h3 className="text-sm font-bold text-white">
              {isAuthoritiesMode
                ? "Register New Rescue Authority"
                : "Create New User Account"}
            </h3>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Full Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={createForm.name}
              onChange={(e) =>
                setCreateForm((p) => ({ ...p, name: e.target.value }))
              }
              placeholder="Capt. Elena Vance"
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Email Address
            </label>
            <input
              type="email"
              required
              value={createForm.email}
              onChange={(e) =>
                setCreateForm((p) => ({ ...p, email: e.target.value }))
              }
              placeholder="authority@disastershield.ai"
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Initial Password (min 8 chars)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={createForm.password}
              onChange={(e) =>
                setCreateForm((p) => ({ ...p, password: e.target.value }))
              }
              placeholder="StrongPassword123!"
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Role
            </label>
            <select
              value={createForm.role}
              onChange={(e) =>
                setCreateForm((p) => ({ ...p, role: e.target.value }))
              }
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            >
              {(isAuthoritiesMode
                ? ["RESCUE_AUTHORITY", "responder"]
                : ROLE_OPTIONS
              ).map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Organization / Agency
            </label>
            <input
              type="text"
              value={createForm.organization}
              onChange={(e) =>
                setCreateForm((p) => ({ ...p, organization: e.target.value }))
              }
              placeholder="Coastal Guard Command"
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Assigned Region
            </label>
            <select
              value={createForm.region}
              onChange={(e) =>
                setCreateForm((p) => ({ ...p, region: e.target.value }))
              }
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            >
              {REGION_OPTIONS.map((reg) => (
                <option key={reg} value={reg}>
                  {reg}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-end gap-2 sm:col-span-2 lg:col-span-3">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-xl border border-violet-500/25 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-violet-500/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2 text-xs font-bold text-white hover:from-violet-500 hover:to-indigo-500"
            >
              Save to SQLite
            </button>
          </div>
        </form>
      )}

      {/* Edit Modal / Inline Panel */}
      {editingUser && (
        <form
          onSubmit={handleEditSubmit}
          className="grid grid-cols-1 gap-4 rounded-2xl border border-indigo-400/40 bg-[#0a1636] p-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div className="flex items-center justify-between sm:col-span-2 lg:col-span-3">
            <h3 className="text-sm font-bold text-white">
              Edit Account: {editingUser.email}
            </h3>
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Close
            </button>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Full Name
            </label>
            <input
              type="text"
              required
              value={editingUser.name}
              onChange={(e) =>
                setEditingUser((p) => ({ ...p, name: e.target.value }))
              }
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Email
            </label>
            <input
              type="email"
              required
              value={editingUser.email}
              onChange={(e) =>
                setEditingUser((p) => ({ ...p, email: e.target.value }))
              }
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Role
            </label>
            <select
              value={editingUser.role}
              onChange={(e) =>
                setEditingUser((p) => ({ ...p, role: e.target.value }))
              }
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Organization
            </label>
            <input
              type="text"
              value={editingUser.organization}
              onChange={(e) =>
                setEditingUser((p) => ({ ...p, organization: e.target.value }))
              }
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Region
            </label>
            <select
              value={editingUser.region}
              onChange={(e) =>
                setEditingUser((p) => ({ ...p, region: e.target.value }))
              }
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            >
              {REGION_OPTIONS.map((reg) => (
                <option key={reg} value={reg}>
                  {reg}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-300">
              Reset Password (optional)
            </label>
            <input
              type="password"
              minLength={8}
              value={editingUser.newPassword || ""}
              onChange={(e) =>
                setEditingUser((p) => ({ ...p, newPassword: e.target.value }))
              }
              placeholder="Leave blank to keep current"
              className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
            />
          </div>

          <div className="flex items-center justify-between sm:col-span-2 lg:col-span-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={Boolean(editingUser.is_active)}
                onChange={(e) =>
                  setEditingUser((p) => ({ ...p, is_active: e.target.checked }))
                }
                className="h-4 w-4 accent-violet-500"
              />
              Account Active
            </label>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded-xl border border-violet-500/25 px-4 py-2 text-xs font-semibold text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-2 text-xs font-bold text-white"
              >
                Update Account
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Filter Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-violet-500/20 bg-[#09142e]/95 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, email, agency..."
            className="w-full rounded-xl border border-violet-500/25 bg-[#060d20] py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-violet-400"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          aria-label="Filter by role"
          className="rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-slate-200 outline-none focus:border-violet-400"
        >
          <option value="all">
            {isAuthoritiesMode ? "All Authority Roles" : "All Roles"}
          </option>
          {(isAuthoritiesMode
            ? ["RESCUE_AUTHORITY", "responder"]
            : ROLE_OPTIONS
          ).map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>

        <select
          value={regionFilter}
          onChange={(e) => setRegionFilter(e.target.value)}
          aria-label="Filter by region"
          className="rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-slate-200 outline-none focus:border-violet-400"
        >
          <option value="all">All Regions</option>
          {REGION_OPTIONS.map((reg) => (
            <option key={reg} value={reg}>
              {reg}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="rounded-xl border border-violet-500/25 bg-[#060d20] px-3 py-2 text-xs text-slate-200 outline-none focus:border-violet-400"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active Only</option>
          <option value="inactive">Inactive Only</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-violet-500/20 bg-[#09142e]/95">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead>
              <tr className="border-b border-violet-500/20 bg-[#071026] text-[11px] uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Name &amp; Email</th>
                <th className="px-3 py-3">Role</th>
                <th className="px-3 py-3">Organization</th>
                <th className="px-3 py-3">Region</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-violet-500/10">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Loading records from SQLite...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No matching accounts found.
                  </td>
                </tr>
              ) : (
                items.map((row) => {
                  const isSelf = Number(currentUser?.id) === Number(row.id);
                  const badgeTone =
                    ROLE_BADGE[row.role] || ROLE_BADGE.USER;
                  return (
                    <tr key={row.id} className="hover:bg-violet-500/5">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-white">
                          {row.name}{" "}
                          {isSelf && (
                            <span className="ml-1 text-[10px] text-violet-300">
                              (You)
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-slate-400">{row.email}</p>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${badgeTone}`}
                        >
                          {row.role}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-slate-300">
                        {row.organization || "—"}
                      </td>
                      <td className="px-3 py-3 text-slate-300">{row.region}</td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => handleToggleActive(row)}
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold transition ${
                            row.is_active
                              ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                              : "border-rose-500/35 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
                          } disabled:cursor-not-allowed disabled:opacity-60`}
                        >
                          {row.is_active ? "Active" : "Inactive"}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingUser({ ...row, newPassword: "" })
                            }
                            aria-label={`Edit ${row.name}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-violet-500/25 bg-[#071026] px-2.5 py-1.5 text-[11px] font-semibold text-violet-200 hover:border-violet-400 hover:bg-violet-500/15"
                          >
                            <PencilIcon className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => handleDelete(row)}
                            aria-label={`Delete ${row.name}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200 hover:border-rose-400 hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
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
