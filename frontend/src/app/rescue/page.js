"use client";
import RescueAuthorityGuard from "@/components/RescueAuthorityGuard";
import RescueDashboardShell from "@/components/rescue/RescueDashboardShell";
export default function RescueAuthorityPage() {
  return (
    <RescueAuthorityGuard>
      {({ user, onLogout }) => <RescueDashboardShell user={user} onLogout={onLogout} />}
    </RescueAuthorityGuard>
  );
}
