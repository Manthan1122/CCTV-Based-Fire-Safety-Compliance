import React, { useCallback, useEffect, useState } from "react";
import { Header } from "./components/Header";
import { Navigation } from "./components/Navigation";
import { RiskDashboard } from "./components/RiskDashboard";
import { CCTVMonitoring } from "./components/CCTVMonitoring";
import { AIAnalyzer } from "./components/AIAnalyzer";
import { EvacuationSimulator } from "./components/EvacuationSimulator";
import { ComplianceTracker } from "./components/ComplianceTracker";
import { AIChatbot } from "./components/AIChatbot";
import { EmergencyModal } from "./components/EmergencyModal";

import {
  Zone,
  Extinguisher,
  CameraFeed,
  CameraRuntimeState,
  CameraAnalysisState,
  CCTVAlert,
  CCTVMonitoringConfig,
  CCTVMonitoringSummary,
  EmergencyStatusLevel,
  AnalysisHistoryEntry,
  RiskTrendPoint,
} from "./types";
import { initialZones, initialExtinguishers } from "./data/mockData";
import { DEFAULT_CAMERAS, createInitialCameraState } from "./data/cameras";
import { DEFAULT_CCTV_INTERVAL_MS } from "./data/cctvMonitoring";
import {
  buildTrendPointFromCCTV,
  buildTrendPointFromImage,
} from "./data/riskAssessment";
import { saveCCTVAlertDetection } from "./lib/firestoreHistory";
import { apiUrl } from "./config/api";

const EMPTY_CCTV_SUMMARY: CCTVMonitoringSummary = {
  camerasWithActiveHazards: 0,
  totalActiveAlerts: 0,
  activeSmokeFireAlerts: 0,
  criticalAlerts: 0,
  unacknowledgedAlerts: 0,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<string>("cctv");
  const [zones] = useState<Zone[]>(initialZones);
  const [extinguishers, setExtinguishers] = useState<Extinguisher[]>(initialExtinguishers);

  const [selectedZoneForAnalysis] = useState<Zone | null>(null);
  const [isEmergencyCenterOpen, setIsEmergencyCenterOpen] = useState<boolean>(false);
  const [focusedCameraId, setFocusedCameraId] = useState<string | null>(null);

  // Shared CCTV camera catalog & live runtime playback status
  const [cameras, setCameras] = useState<CameraFeed[]>(DEFAULT_CAMERAS);
  const [cameraStates, setCameraStates] = useState<Record<string, CameraRuntimeState>>(() =>
    Object.fromEntries(
      DEFAULT_CAMERAS.map((cam) => [cam.id, createInitialCameraState(cam.available)])
    )
  );

  // Shared AI Hazard Detection session history (uploaded images)
  const [imageHistory, setImageHistory] = useState<AnalysisHistoryEntry[]>([]);

  // Real risk trend history built strictly from completed AI analyses
  const [riskTrendPoints, setRiskTrendPoints] = useState<RiskTrendPoint[]>([]);

  // Real CCTV AI Monitoring & Alert state synced with Express backend
  const [cctvAnalysisMap, setCctvAnalysisMap] = useState<Record<string, CameraAnalysisState>>({});
  const [cctvAlerts, setCctvAlerts] = useState<CCTVAlert[]>([]);
  const [cctvConfig, setCctvConfig] = useState<CCTVMonitoringConfig>({
    enabled: true,
    intervalMs: DEFAULT_CCTV_INTERVAL_MS,
  });
  const [cctvSummary, setCctvSummary] = useState<CCTVMonitoringSummary>(EMPTY_CCTV_SUMMARY);
  const [emergencyStatus, setEmergencyStatus] = useState<EmergencyStatusLevel>("NORMAL");
  const [emergencyReason, setEmergencyReason] = useState<string>(
    "No active fire or smoke hazards detected across monitored feeds."
  );

  const appendTrendPoints = useCallback((points: RiskTrendPoint[]) => {
    if (points.length === 0) return;
    setRiskTrendPoints((prev) => {
      const existingIds = new Set(prev.map((p) => p.id));
      const fresh = points.filter((p) => !existingIds.has(p.id));
      if (fresh.length === 0) return prev;
      return [...prev, ...fresh].slice(-60);
    });
  }, []);

  const applyCCTVPayload = useCallback((payload: any) => {
    if (Array.isArray(payload?.cameraStates)) {
      const nextMap: Record<string, CameraAnalysisState> = {};
      const newPoints: RiskTrendPoint[] = [];
      for (const state of payload.cameraStates) {
        if (state?.cameraId) {
          nextMap[state.cameraId] = state;
          const pt = buildTrendPointFromCCTV(state);
          if (pt) newPoints.push(pt);
        }
      }
      setCctvAnalysisMap(nextMap);
      appendTrendPoints(newPoints);
    }
    if (Array.isArray(payload?.alerts)) {
      setCctvAlerts(payload.alerts);
      // Persist only unresolved genuine CCTV hazard detections to Firestore (deduplicated by alert ID)
      for (const alert of payload.alerts as CCTVAlert[]) {
        if (alert && alert.status !== "Resolved") {
          void saveCCTVAlertDetection(alert);
        }
      }
    }
    if (payload?.config) {
      setCctvConfig(payload.config);
    }
    if (payload?.summary) {
      setCctvSummary(payload.summary);
    }
    if (
      payload?.emergencyStatus === "NORMAL" ||
      payload?.emergencyStatus === "WARNING" ||
      payload?.emergencyStatus === "CRITICAL"
    ) {
      setEmergencyStatus(payload.emergencyStatus);
    }
    if (typeof payload?.emergencyReason === "string") {
      setEmergencyReason(payload.emergencyReason);
    }
  }, []);

  const syncCCTVStatus = useCallback(async () => {
    try {
      const res = await fetch(apiUrl("/api/cctv/monitoring/status"));
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success) {
        applyCCTVPayload(data);
      }
    } catch {
      // Backend unreachable; keep current state without fabricating alerts.
    }
  }, [applyCCTVPayload]);

  useEffect(() => {
    void syncCCTVStatus();
    // Preload camera catalog availability so Risk Assessment shows real status even before visiting CCTV tab
    void (async () => {
      try {
        const res = await fetch(apiUrl("/api/cameras"));
        if (!res.ok) return;
        const data = await res.json();
        if (data?.success && Array.isArray(data.cameras)) {
          setCameras(
            data.cameras.map((cam: CameraFeed) => ({
              ...cam,
              streamUrl: apiUrl(cam.streamUrl),
            }))
          );
        }
      } catch {
        // Keep defaults without inventing offline/online state
      }
    })();
  }, [syncCCTVStatus]);

  // Append trend point whenever a new uploaded image analysis completes
  useEffect(() => {
    if (imageHistory.length === 0) return;
    const points = imageHistory.map(buildTrendPointFromImage);
    appendTrendPoints(points);
  }, [imageHistory, appendTrendPoints]);

  const handleToggleCCTVMonitoring = useCallback(
    async (enabled: boolean) => {
      try {
        const res = await fetch(apiUrl("/api/cctv/monitoring/control"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ enabled }),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.success) {
          applyCCTVPayload(data);
        }
      } catch {
        // Leave existing config unchanged on network error.
      }
    },
    [applyCCTVPayload]
  );

  const handleChangeCCTVInterval = useCallback(
    async (intervalMs: number) => {
      try {
        const res = await fetch(apiUrl("/api/cctv/monitoring/control"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ intervalMs }),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.success) {
          applyCCTVPayload(data);
        }
      } catch {
        // Leave existing config unchanged on network error.
      }
    },
    [applyCCTVPayload]
  );

  const handleAcknowledgeAlert = useCallback(
    async (alertId: string) => {
      try {
        const res = await fetch(
          apiUrl(`/api/cctv/alerts/${encodeURIComponent(alertId)}/acknowledge`),
          {
            method: "POST",
          }
        );
        const data = await res.json().catch(() => null);
        if (res.ok && data?.success) {
          applyCCTVPayload(data);
        }
      } catch {
        // Ignore transient failure cleanly.
      }
    },
    [applyCCTVPayload]
  );

  const handleResolveAlert = useCallback(
    async (alertId: string) => {
      try {
        const res = await fetch(
          apiUrl(`/api/cctv/alerts/${encodeURIComponent(alertId)}/resolve`),
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reason: "Marked as resolved by operator." }),
          }
        );
        const data = await res.json().catch(() => null);
        if (res.ok && data?.success) {
          applyCCTVPayload(data);
        }
      } catch {
        // Ignore transient failure cleanly.
      }
    },
    [applyCCTVPayload]
  );

  const handleClearResolvedAlerts = useCallback(async () => {
    try {
      const res = await fetch(apiUrl("/api/cctv/alerts/resolved"), {
        method: "DELETE",
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        applyCCTVPayload(data);
      }
    } catch {
      // Ignore transient failure cleanly.
    }
  }, [applyCCTVPayload]);

  const handleViewCameraFeed = useCallback((cameraId: string) => {
    setFocusedCameraId(cameraId);
    setActiveTab("cctv");
  }, []);

  return (
    <div className="min-h-screen bg-[#0c0e12] text-slate-300 font-sans antialiased selection:bg-red-600 selection:text-white flex flex-col justify-between">
      <div className="flex flex-col min-h-screen">
        {/* Sticky Top Header (uses real CCTV AI alert counts & dynamic emergency status) */}
        <Header
          activeAlertsCount={cctvSummary.totalActiveAlerts}
          emergencyStatus={emergencyStatus}
          onOpenEmergencyCenter={() => setIsEmergencyCenterOpen(true)}
        />

        {/* Main Body with Vertical Sidebar & Active Workspace */}
        <div className="flex-1 flex flex-col lg:flex-row max-w-[1600px] w-full mx-auto">
          <Navigation
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            unacknowledgedAlertsCount={cctvSummary.unacknowledgedAlerts}
          />

          <main className="flex-1 p-4 sm:p-6 lg:p-8 min-w-0">
            {activeTab === "dashboard" && (
              <RiskDashboard
                cameras={cameras}
                cameraStates={cameraStates}
                cctvAnalysisMap={cctvAnalysisMap}
                cctvAlerts={cctvAlerts}
                imageHistory={imageHistory}
                riskTrendPoints={riskTrendPoints}
                onOpenCamera={handleViewCameraFeed}
                onOpenImageDetection={() => setActiveTab("analyzer")}
              />
            )}

            {activeTab === "cctv" && (
              <CCTVMonitoring
                cameras={cameras}
                cameraStates={cameraStates}
                onCamerasChange={setCameras}
                onCameraStatesChange={setCameraStates}
                analysisMap={cctvAnalysisMap}
                alerts={cctvAlerts}
                config={cctvConfig}
                summary={cctvSummary}
                focusedCameraId={focusedCameraId}
                onClearFocusedCamera={() => setFocusedCameraId(null)}
                onSyncPayload={applyCCTVPayload}
                onToggleMonitoring={(enabled) => void handleToggleCCTVMonitoring(enabled)}
                onChangeInterval={(ms) => void handleChangeCCTVInterval(ms)}
                onAcknowledgeAlert={(id) => void handleAcknowledgeAlert(id)}
                onResolveAlert={(id) => void handleResolveAlert(id)}
                onClearResolvedAlerts={() => void handleClearResolvedAlerts()}
              />
            )}

            {activeTab === "analyzer" && (
              <AIAnalyzer
                selectedZoneFromDashboard={selectedZoneForAnalysis}
                history={imageHistory}
                onHistoryChange={setImageHistory}
              />
            )}

            {activeTab === "evacuation" && (
              <EvacuationSimulator
                cameras={cameras}
                cameraStates={cameraStates}
                cctvAnalysisMap={cctvAnalysisMap}
                cctvAlerts={cctvAlerts}
                onOpenCamera={handleViewCameraFeed}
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

      {/* Footer Branding Strip */}
      <footer className="h-10 bg-[#0c0e12] border-t border-slate-800 px-6 flex items-center justify-between text-[10px] text-slate-400 tracking-widest uppercase font-medium mt-auto">
        <div className="text-slate-300 font-semibold">FIRESAFE AI · INTELLIGENT FIRE SAFETY</div>
        <div className="hidden md:block text-slate-500">SMARTER MONITORING. SAFER SPACES.</div>
        <div className="hidden sm:block text-slate-400">AI-POWERED FIRE RISK INTELLIGENCE</div>
      </footer>

      {/* Redesigned Emergency Response Center */}
      <EmergencyModal
        isOpen={isEmergencyCenterOpen}
        onClose={() => setIsEmergencyCenterOpen(false)}
        emergencyStatus={emergencyStatus}
        emergencyReason={emergencyReason}
        alerts={cctvAlerts}
        onAcknowledgeAlert={(id) => void handleAcknowledgeAlert(id)}
        onResolveAlert={(id) => void handleResolveAlert(id)}
        onViewCameraFeed={handleViewCameraFeed}
      />
    </div>
  );
}
