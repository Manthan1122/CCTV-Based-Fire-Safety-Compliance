import React, { useState } from "react";
import { Header } from "./components/Header";
import { Navigation } from "./components/Navigation";
import { RiskDashboard } from "./components/RiskDashboard";
import { VideoDetector } from "./components/VideoDetector";
import { AIAnalyzer } from "./components/AIAnalyzer";
import { EvacuationSimulator } from "./components/EvacuationSimulator";
import { ComplianceTracker } from "./components/ComplianceTracker";
import { AIChatbot } from "./components/AIChatbot";
import { EmergencyModal } from "./components/EmergencyModal";

import { Zone, Extinguisher, IncidentAlert } from "./types";
import { initialZones, initialExtinguishers, initialAlerts } from "./data/mockData";

export default function App() {
  const [activeTab, setActiveTab] = useState<string>("video-detector");
  const [zones, setZones] = useState<Zone[]>(initialZones);
  const [extinguishers, setExtinguishers] = useState<Extinguisher[]>(initialExtinguishers);
  const [alerts, setAlerts] = useState<IncidentAlert[]>(initialAlerts);

  const [selectedZoneForAnalysis, setSelectedZoneForAnalysis] = useState<Zone | null>(null);
  const [isPanicModalOpen, setIsPanicModalOpen] = useState<boolean>(false);

  const handleSelectZoneForAnalysis = (zone: Zone) => {
    setSelectedZoneForAnalysis(zone);
    setActiveTab("analyzer");
  };

  const unacknowledgedAlertsCount = alerts.filter((a) => !a.acknowledged).length;

  return (
    <div className="min-h-screen bg-[#0c0e12] text-slate-300 font-sans antialiased selection:bg-red-600 selection:text-white flex flex-col min-h-screen justify-between">
      <div className="flex flex-col min-h-screen">
        {/* Sticky Top Header */}
        <Header
          alerts={alerts}
          onTriggerPanic={() => setIsPanicModalOpen(true)}
          activeTab={activeTab}
        />

        {/* Main Body with Vertical Sidebar & Active Workspace */}
        <div className="flex-1 flex flex-col lg:flex-row max-w-[1600px] w-full mx-auto">
          {/* Vertical Navigation Sidebar */}
          <Navigation
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            unacknowledgedAlertsCount={unacknowledgedAlertsCount}
          />

          {/* Main Content Workspace */}
          <main className="flex-1 p-4 sm:p-6 lg:p-8 min-w-0">
            {activeTab === "dashboard" && (
              <RiskDashboard
                zones={zones}
                setZones={setZones}
                alerts={alerts}
                setAlerts={setAlerts}
                onSelectZoneForAnalysis={handleSelectZoneForAnalysis}
              />
            )}

            {activeTab === "video-detector" && (
              <VideoDetector onTriggerPanic={() => setIsPanicModalOpen(true)} />
            )}

            {activeTab === "analyzer" && (
              <AIAnalyzer selectedZoneFromDashboard={selectedZoneForAnalysis} />
            )}

            {activeTab === "evacuation" && (
              <EvacuationSimulator
                zones={zones}
                onTriggerPanic={() => setIsPanicModalOpen(true)}
              />
            )}

            {activeTab === "compliance" && (
              <ComplianceTracker
                extinguishers={extinguishers}
                setExtinguishers={setExtinguishers}
                zones={zones}
              />
            )}

            {activeTab === "assistant" && <AIChatbot />}
          </main>
        </div>
      </div>

      {/* Footer Telemetry Strip */}
      <footer className="h-10 bg-[#0c0e12] border-t border-slate-800 px-6 flex items-center justify-between text-[10px] text-slate-500 font-mono mt-auto">
        <div>LAT: 34.0522° N | LONG: 118.2437° W</div>
        <div className="hidden sm:block">ENCRYPTED TUNNEL: FIRESAFE_X_992</div>
        <div>IGNIS-4 MODEL STATUS: 12/12 SYNCHRONIZED</div>
      </footer>

      {/* Emergency Panic Modal Overlay */}
      <EmergencyModal
        isOpen={isPanicModalOpen}
        onClose={() => setIsPanicModalOpen(false)}
      />
    </div>
  );
}

