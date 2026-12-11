"use client";

import AuthGuard from "@/components/AuthGuard";
import DashboardView from "@/components/DashboardView";

export default function DashboardPage() {
  return (
    <AuthGuard redirectByRole>
      {({ user, onLogout }) => (
        <DashboardView user={user} onLogout={onLogout} />
      )}
    </AuthGuard>
  );
}
