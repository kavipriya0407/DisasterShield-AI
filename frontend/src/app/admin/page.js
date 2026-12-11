"use client";

import AdminGuard from "@/components/AdminGuard";
import AdminDashboardShell from "@/components/admin/AdminDashboardShell";

export default function AdminDashboardPage() {
  return (
    <AdminGuard>
      {({ user, onLogout }) => (
        <AdminDashboardShell user={user} onLogout={onLogout} />
      )}
    </AdminGuard>
  );
}
