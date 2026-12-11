"use client";

import { useState } from "react";
import AuthGuard from "@/components/AuthGuard";
import Sidebar from "@/components/Sidebar";
import ServicesManager from "@/components/ServicesManager";
import EmergencySosModal from "@/components/EmergencySosModal";
import Footer from "@/components/Footer";
import { ShieldAlertIcon } from "@/components/Icons";

export default function ServicesPage() {
  const [selectedRegion, setSelectedRegion] = useState("all");
  const [sosOpen, setSosOpen] = useState(false);

  return (
    <AuthGuard>
      {({ user, onLogout }) => (
        <div className="min-h-screen flex flex-col">
          <Sidebar
            selectedRegion={selectedRegion}
            onRegionChange={setSelectedRegion}
            onOpenSos={() => setSosOpen(true)}
            user={user}
            onLogout={onLogout}
          />

          <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
            <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
              <ServicesManager
                selectedRegion={selectedRegion}
                onRegionChange={setSelectedRegion}
                user={user}
              />
            </main>

            <Footer />
          </div>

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
          />
        </div>
      )}
    </AuthGuard>
  );
}
