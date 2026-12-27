import React, { useMemo, useState } from "react";
import {
  Navigation as NavIcon,
  Play,
  RotateCcw,
  AlertTriangle,
  Flame,
  Wind,
  CheckCircle2,
  HelpCircle,
  DoorOpen,
  MapPin,
  Info,
  Clock,
  Camera,
  ShieldAlert,
  ArrowRight,
  Flag,
} from "lucide-react";
import { CameraAnalysisState, CameraFeed, CameraRuntimeState, CCTVAlert } from "../types";
import {
  ASSEMBLY_POINT,
  ComputedZoneState,
  EvacuationZoneId,
  FLOOR_EDGES,
  FLOOR_EXITS,
  FLOOR_ZONES,
  RouteStatus,
  SIMULATION_SCENARIOS,
  SimulationScenario,
  computeZoneSafetyState,
  evaluateRoutesForZone,
} from "../data/evacuationPlan";
import { formatShortTimestamp } from "../data/riskAssessment";
import { saveEvacuationHistoryRecord } from "../lib/firestoreHistory";

interface EvacuationSimulatorProps {
  cameras: CameraFeed[];
  cameraStates: Record<string, CameraRuntimeState>;
  cctvAnalysisMap: Record<string, CameraAnalysisState>;
  cctvAlerts: CCTVAlert[];
  onOpenCamera: (cameraId: string) => void;
}

interface ActivityLogItem {
  id: string;
  timestamp: string;
  source: "Simulation" | "CCTV Monitoring";
  message: string;
  tone: "danger" | "warning" | "neutral" | "clear";
}

function getZoneBadgeClass(state: ComputedZoneState["safetyState"]): string {
  switch (state) {
    case "HAZARD_AFFECTED":
      return "bg-red-950/90 text-red-300 border-red-500/80";
    case "CLEAR":
      return "bg-emerald-950/90 text-emerald-300 border-emerald-500/60";
    case "NEEDS_VERIFICATION":
      return "bg-amber-950/90 text-amber-300 border-amber-500/70";
    case "UNKNOWN":
    case "NOT ASSESSED":
    default:
      return "bg-slate-800 text-slate-300 border-slate-600";
  }
}

function getRouteBadgeClass(status: RouteStatus): string {
  switch (status) {
    case "CLEAR":
      return "bg-emerald-950/80 text-emerald-300 border-emerald-500/60";
    case "BLOCKED":
      return "bg-red-950/80 text-red-300 border-red-500/70";
    case "VERIFY":
    default:
      return "bg-amber-950/80 text-amber-300 border-amber-500/70";
  }
}

function getEdgeStrokeColor(status: RouteStatus): string {
  switch (status) {
    case "CLEAR":
      return "#10b981";
    case "BLOCKED":
      return "#ef4444";
    case "VERIFY":
    default:
      return "#f59e0b";
  }
}

export const EvacuationSimulator: React.FC<EvacuationSimulatorProps> = ({
  cameras,
  cameraStates,
  cctvAnalysisMap,
  cctvAlerts,
  onOpenCamera,
}) => {
  const [selectedZoneId, setSelectedZoneId] = useState<EvacuationZoneId>("main-corridor");
  const [activeSimulation, setActiveSimulation] = useState<SimulationScenario | null>(null);
  const [showScenarioMenu, setShowScenarioMenu] = useState<boolean>(false);
  const [simActivityLog, setSimActivityLog] = useState<ActivityLogItem[]>([]);

  // 1. Compute live zone safety states from CCTV data (+ active simulation overlay if any)
  const zoneStatesList = useMemo(
    () =>
      FLOOR_ZONES.map((zone) =>
        computeZoneSafetyState(
          zone,
          cameras,
          cameraStates,
          cctvAnalysisMap,
          activeSimulation
        )
      ),
    [cameras, cameraStates, cctvAnalysisMap, activeSimulation]
  );

  const zoneStatesMap = useMemo(() => {
    const map = {} as Record<EvacuationZoneId, ComputedZoneState>;
    for (const st of zoneStatesList) {
      map[st.zone.id] = st;
    }
    return map;
  }, [zoneStatesList]);

  const selectedZoneState = zoneStatesMap[selectedZoneId];

  // 2. Evaluate recommended & alternative routes for the selected zone
  const evaluatedRoutes = useMemo(
    () => evaluateRoutesForZone(selectedZoneId, zoneStatesMap),
    [selectedZoneId, zoneStatesMap]
  );

  const primaryRoute = evaluatedRoutes[0] || null;
  const alternativeRoute = evaluatedRoutes[1] || null;

  // 3. Determine edge visual status based on connected zones & selected routes
  const edgeStatuses = useMemo(() => {
    const map: Record<string, { status: RouteStatus; emphasized: boolean }> = {};

    for (const edge of FLOOR_EDGES) {
      const fromIsZone = FLOOR_ZONES.some((z) => z.id === edge.from);
      const toIsZone = FLOOR_ZONES.some((z) => z.id === edge.to);

      let status: RouteStatus = "VERIFY";
      const connectedStates: ComputedZoneState[] = [];
      if (fromIsZone) connectedStates.push(zoneStatesMap[edge.from as EvacuationZoneId]);
      if (toIsZone) connectedStates.push(zoneStatesMap[edge.to as EvacuationZoneId]);

      if (connectedStates.length === 0) {
        // Exterior path from exit to assembly point: derive from the exit's connected building zone
        const exitCfg = FLOOR_EXITS.find((ex) => ex.id === edge.from);
        if (exitCfg) {
          const exitZoneState = zoneStatesMap[exitCfg.connectedZoneId];
          if (exitZoneState.safetyState === "HAZARD_AFFECTED") {
            status = "BLOCKED";
          } else if (exitZoneState.safetyState === "CLEAR") {
            status = "CLEAR";
          } else {
            status = "VERIFY";
          }
        }
      } else if (connectedStates.some((s) => s.safetyState === "HAZARD_AFFECTED")) {
        status = "BLOCKED";
      } else if (connectedStates.every((s) => s.safetyState === "CLEAR")) {
        status = "CLEAR";
      } else {
        status = "VERIFY";
      }

      const inPrimary = Boolean(primaryRoute?.route.edgeIds.includes(edge.id));
      map[edge.id] = { status, emphasized: inPrimary };
    }

    return map;
  }, [zoneStatesMap, primaryRoute]);

  // 4. Compute Emergency Exit Status from connected zone state
  const exitStatuses = useMemo(
    () =>
      FLOOR_EXITS.map((exit) => {
        const connected = zoneStatesMap[exit.connectedZoneId];
        let status: RouteStatus = "VERIFY";
        let label = "Needs Verification";

        if (connected.safetyState === "HAZARD_AFFECTED") {
          status = "BLOCKED";
          label = "Affected / Avoid";
        } else if (connected.safetyState === "CLEAR") {
          status = "CLEAR";
          label = "Clear (Verified)";
        } else if (connected.safetyState === "UNKNOWN") {
          status = "VERIFY";
          label = "Unknown (Verify)";
        } else if (connected.safetyState === "NOT ASSESSED") {
          status = "VERIFY";
          label = "Not Assessed";
        }

        return { exit, status, label, connected };
      }),
    [zoneStatesMap]
  );

  // 5. Merge recent real CCTV events with simulation activity log
  const combinedActivity = useMemo<ActivityLogItem[]>(() => {
    const cctvItems: ActivityLogItem[] = cctvAlerts.slice(0, 8).map((alert) => ({
      id: `cctv-${alert.id}`,
      timestamp: alert.lastSeenAt || alert.detectedAt,
      source: "CCTV Monitoring",
      message: `${alert.cameraName} (${alert.cameraId}): ${alert.hazardName} — ${alert.status}`,
      tone:
        alert.status === "Resolved"
          ? "clear"
          : alert.severity === "Critical" || alert.hazardType === "Fire"
          ? "danger"
          : "warning",
    }));

    return [...simActivityLog, ...cctvItems]
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      )
      .slice(0, 10);
  }, [simActivityLog, cctvAlerts]);

  const handleRunSimulation = (scenario: SimulationScenario) => {
    const hadPreviousSim = Boolean(activeSimulation);
    setActiveSimulation(scenario);
    setSelectedZoneId(scenario.zoneId);
    setShowScenarioMenu(false);
    setSimActivityLog((prev) => [
      {
        id: `sim-${Date.now()}`,
        timestamp: new Date().toISOString(),
        source: "Simulation",
        message: `SIMULATION ONLY: Started "${scenario.label}"`,
        tone: "danger",
      },
      ...prev,
    ]);

    // Compute actual suggested route for the scenario and save to Firestore `evacuationHistory`
    const simulatedZoneStates = {} as Record<EvacuationZoneId, ComputedZoneState>;
    for (const z of FLOOR_ZONES) {
      simulatedZoneStates[z.id] = computeZoneSafetyState(
        z,
        cameras,
        cameraStates,
        cctvAnalysisMap,
        scenario
      );
    }
    const routes = evaluateRoutesForZone(scenario.zoneId, simulatedZoneStates);
    const chosen = routes[0];
    const exitCfg = chosen
      ? FLOOR_EXITS.find((e) => e.id === chosen.route.exitId)
      : undefined;
    const zoneCfg = FLOOR_ZONES.find((z) => z.id === scenario.zoneId);

    void saveEvacuationHistoryRecord({
      evacuationId: `evac-${Date.now()}-${scenario.id}`,
      trigger: scenario.hazardType,
      affectedZone: zoneCfg?.name || scenario.zoneId,
      route: chosen ? chosen.route.name : "No clear route available",
      exitPoint: exitCfg ? `${exitCfg.shortLabel} (${exitCfg.name})` : "Not Available",
      assemblyPoint: ASSEMBLY_POINT.name,
      status: hadPreviousSim ? "Updated" : "Generated",
    });
  };

  const handleResetSimulation = () => {
    if (!activeSimulation) return;
    const ended = activeSimulation;
    const zoneCfg = FLOOR_ZONES.find((z) => z.id === ended.zoneId);
    const exitCfg = primaryRoute
      ? FLOOR_EXITS.find((e) => e.id === primaryRoute.route.exitId)
      : undefined;

    setActiveSimulation(null);
    setShowScenarioMenu(false);
    setSimActivityLog((prev) => [
      {
        id: `sim-reset-${Date.now()}`,
        timestamp: new Date().toISOString(),
        source: "Simulation",
        message: `SIMULATION ONLY: Reset "${ended.label}"`,
        tone: "neutral",
      },
      ...prev,
    ]);

    void saveEvacuationHistoryRecord({
      evacuationId: `evac-cancel-${Date.now()}-${ended.id}`,
      trigger: "Manual",
      affectedZone: zoneCfg?.name || ended.zoneId,
      route: primaryRoute ? primaryRoute.route.name : "Simulation Reset",
      exitPoint: exitCfg ? `${exitCfg.shortLabel} (${exitCfg.name})` : "Not Available",
      assemblyPoint: ASSEMBLY_POINT.name,
      status: "Cancelled",
    });
  };

  // Emergency instructions (scenario-based when simulating, advisory otherwise)
  const instructions = activeSimulation
    ? activeSimulation.instructions
    : [
        "Verify any zone marked UNKNOWN, NOT ASSESSED, or NEEDS VERIFICATION before directing occupants.",
        "Avoid any zone or corridor highlighted in red due to active fire or smoke detection.",
        "Direct occupants along green verified routes toward the nearest clear emergency exit and Outdoor Assembly Point.",
        "Follow your facility's approved hospital evacuation procedures and coordinate with the safety team.",
      ];

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <NavIcon className="w-5 h-5 text-red-500 shrink-0" />
            <h2 className="text-lg font-bold text-white tracking-tight font-sans">
              EVACUATION &amp; EGRESS
            </h2>
            <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
              Single-Floor Illustrative Map
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Top-view 2D floor plan connecting all four hospital CCTV zones with dynamic route assessment.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 relative">
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowScenarioMenu((prev) => !prev)}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs font-mono uppercase tracking-wider rounded border border-red-500 shadow-md flex items-center gap-2 transition"
            >
              <Play className="w-3.5 h-3.5" />
              <span>RUN EVACUATION SIMULATION</span>
            </button>

            {showScenarioMenu && (
              <div className="absolute right-0 mt-2 w-64 bg-[#11141b] border border-slate-700 rounded-lg shadow-2xl z-30 p-1.5 space-y-1">
                <p className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold border-b border-slate-800">
                  Demo Scenarios (Simulation Only)
                </p>
                {SIMULATION_SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => handleRunSimulation(sc)}
                    className="w-full text-left px-2.5 py-2 rounded hover:bg-slate-800 text-xs font-mono text-slate-200 flex items-center justify-between gap-2 transition"
                  >
                    <span className="flex items-center gap-2">
                      {sc.hazardType === "Fire" ? (
                        <Flame className="w-3.5 h-3.5 text-red-500 shrink-0" />
                      ) : (
                        <Wind className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      )}
                      <span>{sc.label}</span>
                    </span>
                    <span className="text-[9px] text-slate-500 uppercase">
                      {sc.severity}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleResetSimulation}
            disabled={!activeSimulation}
            className="px-3.5 py-2 bg-[#11141b] hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-700 text-slate-200 font-semibold text-xs font-mono rounded flex items-center gap-1.5 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Simulation</span>
          </button>
        </div>
      </div>

      {/* Simulation Mode Banner */}
      {activeSimulation && (
        <div className="bg-amber-950/60 border-2 border-amber-500/80 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5 text-amber-100">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-mono font-bold uppercase tracking-wider text-amber-300">
                SIMULATION ONLY — {activeSimulation.label}
              </span>
              <p className="text-amber-200/90 mt-0.5">
                {activeSimulation.description} Live CCTV detection records are not modified.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetSimulation}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-slate-950 font-mono font-bold rounded text-[11px] shrink-0"
          >
            Exit Simulation
          </button>
        </div>
      )}

      {/* Main Map + Selected Zone Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Interactive 2D Single-Floor Architectural Floor Plan (8 cols) */}
        <section className="xl:col-span-8 bg-[#0e1117] border border-slate-800 rounded-lg overflow-hidden shadow-lg">
          <div className="px-4 py-3 bg-[#11141b] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-mono uppercase tracking-widest text-slate-300 font-bold flex items-center gap-2">
              <MapPin className="w-4 h-4 text-red-500" />
              Ground Floor Plan — Emergency Evacuation Layout
            </h3>

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-3 text-[10px] font-mono text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-0.5 bg-emerald-600 inline-block" /> Clear Route
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 border-t-2 border-dashed border-amber-500 inline-block" /> Verify Required
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 border-t-2 border-dashed border-red-500 inline-block" /> Blocked Route
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-red-500/40 border border-red-600 inline-block" /> Hazard Zone
              </span>
            </div>
          </div>

          {/* Architectural CAD Drafting Sheet */}
          <div className="bg-[#f1f5f9] p-3 sm:p-4 border-b border-slate-800">
            <svg
              viewBox="0 0 920 560"
              className="w-full h-auto block select-none rounded border border-slate-300 bg-[#f8fafc]"
              role="img"
              aria-label="Realistic single-floor hospital architectural evacuation floor plan"
            >
              <defs>
                {/* Subtle corridor tile grid */}
                <pattern id="cad-tile" width="22" height="22" patternUnits="userSpaceOnUse">
                  <path d="M 22 0 L 0 0 0 22" fill="none" stroke="#cbd5e1" strokeWidth="0.6" />
                </pattern>
                {/* Subtle site crosshatch for assembly lawn */}
                <pattern id="lawn-hatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <line x1="0" y1="0" x2="0" y2="12" stroke="#86efac" strokeWidth="1" opacity="0.65" />
                </pattern>
                {/* Red hazard diagonal hatch */}
                <pattern id="hazard-hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width="10" height="10" fill="#fee2e2" fillOpacity="0.65" />
                  <line x1="0" y1="0" x2="0" y2="10" stroke="#dc2626" strokeWidth="1.4" opacity="0.45" />
                </pattern>
                {/* Clean small route arrows */}
                <marker id="cad-arrow-clear" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 8 5 L 0 9 z" fill="#15803d" />
                </marker>
                <marker id="cad-arrow-verify" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 8 5 L 0 9 z" fill="#b45309" />
                </marker>
                <marker id="cad-arrow-blocked" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 8 5 L 0 9 z" fill="#dc2626" />
                </marker>
              </defs>

              {/* Exterior Sheet Title Block (top) */}
              <rect x="0" y="0" width="920" height="44" fill="#e2e8f0" />
              <line x1="0" y1="44" x2="920" y2="44" stroke="#94a3b8" strokeWidth="1" />
              <text x="20" y="27" fill="#0f172a" fontSize="13" fontFamily="sans-serif" fontWeight="700" letterSpacing="0.5">
                GROUND FLOOR PLAN — FIRE EVACUATION DIAGRAM
              </text>
              <text x="900" y="27" textAnchor="end" fill="#475569" fontSize="10" fontFamily="monospace">
                SINGLE FLOOR · ILLUSTRATIVE · NTS
              </text>

              {/* Exterior Paved Walkways */}
              <rect x="30" y="138" width="52" height="36" fill="#e2e8f0" stroke="#cbd5e1" strokeWidth="0.8" />
              <rect x="28" y="138" width="24" height="392" fill="#e2e8f0" stroke="#cbd5e1" strokeWidth="0.8" />
              <rect x="28" y="494" width="668" height="34" fill="#e2e8f0" stroke="#cbd5e1" strokeWidth="0.8" />
              <rect x="838" y="138" width="46" height="36" fill="#e2e8f0" stroke="#cbd5e1" strokeWidth="0.8" />
              <rect x="858" y="138" width="26" height="356" fill="#e2e8f0" stroke="#cbd5e1" strokeWidth="0.8" />
              <rect x="424" y="454" width="72" height="40" fill="#e2e8f0" stroke="#cbd5e1" strokeWidth="0.8" />

              {/* Building Exterior Footprint Base */}
              <rect x="82" y="76" width="756" height="378" fill="#ffffff" />

              {/* ===== 1. EMERGENCY WARD (Upper-Left) ===== */}
              {(() => {
                const zs = zoneStatesMap["emergency-ward"];
                const isSel = selectedZoneId === "emergency-ward";
                const isHazard = zs.safetyState === "HAZARD_AFFECTED";
                const isClear = zs.safetyState === "CLEAR";
                const isVerify = zs.safetyState === "NEEDS_VERIFICATION";
                return (
                  <g
                    onClick={() => setSelectedZoneId("emergency-ward")}
                    style={{ cursor: "pointer" }}
                    role="button"
                    tabIndex={0}
                    aria-label={`Emergency Ward (${zs.zone.cameraId}) - ${zs.safetyState}`}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedZoneId("emergency-ward");
                      }
                    }}
                  >
                    <rect
                      x="82"
                      y="76"
                      width="368"
                      height="158"
                      fill={
                        isHazard
                          ? "url(#hazard-hatch)"
                          : isClear
                          ? "#f0fdf4"
                          : isVerify
                          ? "#fffbeb"
                          : "#ffffff"
                      }
                    />
                    {/* Subtle architectural ward beds & nurse desk */}
                    <g fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.2">
                      {/* 4 patient beds along top wall */}
                      <rect x="110" y="90" width="44" height="62" rx="2" />
                      <rect x="116" y="95" width="32" height="12" rx="1" fill="#e2e8f0" />
                      <rect x="174" y="90" width="44" height="62" rx="2" />
                      <rect x="180" y="95" width="32" height="12" rx="1" fill="#e2e8f0" />
                      <rect x="302" y="90" width="44" height="62" rx="2" />
                      <rect x="308" y="95" width="32" height="12" rx="1" fill="#e2e8f0" />
                      <rect x="366" y="90" width="44" height="62" rx="2" />
                      <rect x="372" y="95" width="32" height="12" rx="1" fill="#e2e8f0" />
                      {/* Nurse station counter */}
                      <rect x="234" y="168" width="52" height="22" rx="2" fill="#f1f5f9" />
                    </g>
                    {/* Room selection border */}
                    {isSel && (
                      <rect
                        x="86"
                        y="80"
                        width="360"
                        height="150"
                        fill="none"
                        stroke="#2563eb"
                        strokeWidth="2.5"
                      />
                    )}
                    {/* Clean label */}
                    <text x="266" y="138" textAnchor="middle" fill="#0f172a" fontSize="14" fontFamily="sans-serif" fontWeight="700">
                      Emergency Ward
                    </text>
                    <text x="266" y="154" textAnchor="middle" fill="#475569" fontSize="10" fontFamily="monospace">
                      {zs.zone.cameraId} · {isHazard ? `HAZARD: ${zs.latestHazard}` : zs.safetyState}
                    </text>
                    {isHazard && (
                      <g transform="translate(266, 206)">
                        <rect x="-56" y="-10" width="112" height="18" rx="3" fill="#dc2626" />
                        <text x="0" y="3" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                          {zs.sourceLabel === "Simulation" ? "HAZARD (SIM)" : "FIRE / SMOKE ALERT"}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })()}

              {/* ===== 2. PARKING AREA (Upper-Right, connected to Main Corridor) ===== */}
              {(() => {
                const zs = zoneStatesMap["parking-area"];
                const isSel = selectedZoneId === "parking-area";
                const isHazard = zs.safetyState === "HAZARD_AFFECTED";
                const isClear = zs.safetyState === "CLEAR";
                const isVerify = zs.safetyState === "NEEDS_VERIFICATION";
                return (
                  <g
                    onClick={() => setSelectedZoneId("parking-area")}
                    style={{ cursor: "pointer" }}
                    role="button"
                    tabIndex={0}
                    aria-label={`Parking Area (${zs.zone.cameraId}) - ${zs.safetyState}`}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedZoneId("parking-area");
                      }
                    }}
                  >
                    <rect
                      x="470"
                      y="76"
                      width="368"
                      height="158"
                      fill={
                        isHazard
                          ? "url(#hazard-hatch)"
                          : isClear
                          ? "#ecfdf5"
                          : isVerify
                          ? "#fef3c7"
                          : "#e5e9f0"
                      }
                    />
                    {/* Painted parking bay lines */}
                    <g stroke="#94a3b8" strokeWidth="1.4" fill="none">
                      <line x1="510" y1="78" x2="510" y2="146" />
                      <line x1="566" y1="78" x2="566" y2="146" />
                      <line x1="622" y1="78" x2="622" y2="146" />
                      <line x1="678" y1="78" x2="678" y2="146" />
                      <line x1="734" y1="78" x2="734" y2="146" />
                      <line x1="790" y1="78" x2="790" y2="146" />
                      <line x1="484" y1="146" x2="824" y2="146" strokeDasharray="4 4" />
                    </g>
                    {isSel && (
                      <rect
                        x="474"
                        y="80"
                        width="360"
                        height="150"
                        fill="none"
                        stroke="#2563eb"
                        strokeWidth="2.5"
                      />
                    )}
                    <text x="654" y="176" textAnchor="middle" fill="#0f172a" fontSize="14" fontFamily="sans-serif" fontWeight="700">
                      Parking Area
                    </text>
                    <text x="654" y="192" textAnchor="middle" fill="#475569" fontSize="10" fontFamily="monospace">
                      {zs.zone.cameraId} · {isHazard ? `HAZARD: ${zs.latestHazard}` : zs.safetyState}
                    </text>
                    {isHazard && (
                      <g transform="translate(654, 212)">
                        <rect x="-56" y="-10" width="112" height="18" rx="3" fill="#dc2626" />
                        <text x="0" y="3" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                          {zs.sourceLabel === "Simulation" ? "HAZARD (SIM)" : "FIRE / SMOKE ALERT"}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })()}

              {/* Small structural divider wall between Emergency Ward and Parking Area */}
              <rect x="450" y="76" width="20" height="158" fill="#cbd5e1" stroke="#334155" strokeWidth="1.5" />

              {/* ===== 3. MAIN CORRIDOR (Central Connecting Passage) ===== */}
              {(() => {
                const zs = zoneStatesMap["main-corridor"];
                const isSel = selectedZoneId === "main-corridor";
                const isHazard = zs.safetyState === "HAZARD_AFFECTED";
                const isClear = zs.safetyState === "CLEAR";
                const isVerify = zs.safetyState === "NEEDS_VERIFICATION";
                return (
                  <g
                    onClick={() => setSelectedZoneId("main-corridor")}
                    style={{ cursor: "pointer" }}
                    role="button"
                    tabIndex={0}
                    aria-label={`Main Corridor (${zs.zone.cameraId}) - ${zs.safetyState}`}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedZoneId("main-corridor");
                      }
                    }}
                  >
                    <rect
                      x="82"
                      y="234"
                      width="756"
                      height="90"
                      fill={
                        isHazard
                          ? "url(#hazard-hatch)"
                          : isClear
                          ? "#f0fdf4"
                          : isVerify
                          ? "#fffbeb"
                          : "url(#cad-tile)"
                      }
                    />
                    {isSel && (
                      <rect
                        x="86"
                        y="238"
                        width="748"
                        height="82"
                        fill="none"
                        stroke="#2563eb"
                        strokeWidth="2.5"
                      />
                    )}
                    <text x="460" y="274" textAnchor="middle" fill="#0f172a" fontSize="14" fontFamily="sans-serif" fontWeight="700">
                      Main Corridor
                    </text>
                    <text x="460" y="291" textAnchor="middle" fill="#475569" fontSize="10" fontFamily="monospace">
                      {zs.zone.cameraId} · {isHazard ? `HAZARD: ${zs.latestHazard}` : zs.safetyState}
                    </text>
                  </g>
                );
              })()}

              {/* Side auxiliary utility spaces flanking Hospital Lobby (realistic rectangular building footprint) */}
              <rect x="82" y="324" width="168" height="130" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="1" />
              <line x1="82" y1="324" x2="250" y2="454" stroke="#cbd5e1" strokeWidth="0.9" />
              <line x1="250" y1="324" x2="82" y2="454" stroke="#cbd5e1" strokeWidth="0.9" />
              <text x="166" y="393" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="monospace">
                NON-MONITORED
              </text>

              <rect x="670" y="324" width="168" height="130" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="1" />
              <line x1="670" y1="324" x2="838" y2="454" stroke="#cbd5e1" strokeWidth="0.9" />
              <line x1="838" y1="324" x2="670" y2="454" stroke="#cbd5e1" strokeWidth="0.9" />
              <text x="754" y="393" textAnchor="middle" fill="#94a3b8" fontSize="9.5" fontFamily="monospace">
                NON-MONITORED
              </text>

              {/* ===== 4. HOSPITAL LOBBY (Lower-Central) ===== */}
              {(() => {
                const zs = zoneStatesMap["hospital-lobby"];
                const isSel = selectedZoneId === "hospital-lobby";
                const isHazard = zs.safetyState === "HAZARD_AFFECTED";
                const isClear = zs.safetyState === "CLEAR";
                const isVerify = zs.safetyState === "NEEDS_VERIFICATION";
                return (
                  <g
                    onClick={() => setSelectedZoneId("hospital-lobby")}
                    style={{ cursor: "pointer" }}
                    role="button"
                    tabIndex={0}
                    aria-label={`Hospital Lobby (${zs.zone.cameraId}) - ${zs.safetyState}`}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedZoneId("hospital-lobby");
                      }
                    }}
                  >
                    <rect
                      x="250"
                      y="324"
                      width="420"
                      height="130"
                      fill={
                        isHazard
                          ? "url(#hazard-hatch)"
                          : isClear
                          ? "#f0fdf4"
                          : isVerify
                          ? "#fffbeb"
                          : "#ffffff"
                      }
                    />
                    {/* Reception desk & seating silhouettes */}
                    <g fill="#f1f5f9" stroke="#94a3b8" strokeWidth="1.2">
                      <rect x="278" y="352" width="110" height="28" rx="3" />
                      <text x="333" y="370" textAnchor="middle" fill="#64748b" fontSize="8.5" fontFamily="monospace">
                        RECEPTION
                      </text>
                      <rect x="546" y="350" width="96" height="18" rx="2" />
                      <rect x="546" y="388" width="96" height="18" rx="2" />
                    </g>
                    {isSel && (
                      <rect
                        x="254"
                        y="328"
                        width="412"
                        height="122"
                        fill="none"
                        stroke="#2563eb"
                        strokeWidth="2.5"
                      />
                    )}
                    <text x="460" y="392" textAnchor="middle" fill="#0f172a" fontSize="14" fontFamily="sans-serif" fontWeight="700">
                      Hospital Lobby
                    </text>
                    <text x="460" y="408" textAnchor="middle" fill="#475569" fontSize="10" fontFamily="monospace">
                      {zs.zone.cameraId} · {isHazard ? `HAZARD: ${zs.latestHazard}` : zs.safetyState}
                    </text>
                    {isHazard && (
                      <g transform="translate(460, 428)">
                        <rect x="-56" y="-10" width="112" height="18" rx="3" fill="#dc2626" />
                        <text x="0" y="3" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontFamily="monospace" fontWeight="700">
                          {zs.sourceLabel === "Simulation" ? "HAZARD (SIM)" : "FIRE / SMOKE ALERT"}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })()}

              {/* ===== THICK ARCHITECTURAL WALLS ===== */}
              <g stroke="#1e293b" strokeWidth="6" strokeLinecap="square" fill="none">
                {/* Outer top wall */}
                <line x1="82" y1="76" x2="838" y2="76" />
                {/* Outer left wall (with gap for Exit A at y=140..176) */}
                <line x1="82" y1="76" x2="82" y2="140" />
                <line x1="82" y1="176" x2="82" y2="454" />
                {/* Outer right wall (with gap for Exit B at y=140..176) */}
                <line x1="838" y1="76" x2="838" y2="140" />
                <line x1="838" y1="176" x2="838" y2="454" />
                {/* Outer bottom wall (with gap for Exit C at x=436..484) */}
                <line x1="82" y1="454" x2="436" y2="454" />
                <line x1="484" y1="454" x2="838" y2="454" />
              </g>

              {/* Interior Partition Walls with real door gaps */}
              <g stroke="#334155" strokeWidth="4" strokeLinecap="square" fill="none">
                {/* Emergency Ward bottom wall (door gap at x=248..284) */}
                <line x1="82" y1="234" x2="248" y2="234" />
                <line x1="284" y1="234" x2="450" y2="234" />
                {/* Parking Area bottom wall (door gap at x=636..672) */}
                <line x1="470" y1="234" x2="636" y2="234" />
                <line x1="672" y1="234" x2="838" y2="234" />
                {/* Corridor / Lobby divider (double door gap at x=436..484) */}
                <line x1="82" y1="324" x2="436" y2="324" />
                <line x1="484" y1="324" x2="838" y2="324" />
                {/* Lobby side walls */}
                <line x1="250" y1="324" x2="250" y2="454" />
                <line x1="670" y1="324" x2="670" y2="454" />
              </g>

              {/* ===== ARCHITECTURAL DOOR SWING INDICATORS ===== */}
              <g stroke="#475569" strokeWidth="1.2" fill="none">
                {/* West Exit A outward swing */}
                <line x1="82" y1="140" x2="48" y2="140" strokeWidth="2" />
                <path d="M 48 140 A 34 34 0 0 0 82 174" strokeDasharray="3 2" />
                {/* East Exit B outward swing */}
                <line x1="838" y1="140" x2="872" y2="140" strokeWidth="2" />
                <path d="M 872 140 A 34 34 0 0 1 838 174" strokeDasharray="3 2" />
                {/* South Exit C double outward swing */}
                <line x1="436" y1="454" x2="436" y2="476" strokeWidth="2" />
                <path d="M 436 476 A 22 22 0 0 0 458 454" strokeDasharray="3 2" />
                <line x1="484" y1="454" x2="484" y2="476" strokeWidth="2" />
                <path d="M 484 476 A 22 22 0 0 1 462 454" strokeDasharray="3 2" />
                {/* Emergency Ward -> Corridor door swing */}
                <line x1="248" y1="234" x2="248" y2="266" strokeWidth="1.8" />
                <path d="M 248 266 A 32 32 0 0 0 280 234" strokeDasharray="3 2" />
                {/* Parking -> Corridor door swing */}
                <line x1="672" y1="234" x2="672" y2="266" strokeWidth="1.8" />
                <path d="M 672 266 A 32 32 0 0 1 640 234" strokeDasharray="3 2" />
                {/* Corridor -> Lobby double door swing */}
                <line x1="436" y1="324" x2="436" y2="346" strokeWidth="1.8" />
                <path d="M 436 346 A 22 22 0 0 0 458 324" strokeDasharray="3 2" />
                <line x1="484" y1="324" x2="484" y2="346" strokeWidth="1.8" />
                <path d="M 484 346 A 22 22 0 0 1 462 324" strokeDasharray="3 2" />
              </g>

              {/* ===== THIN CLEAN EVACUATION ROUTE LINES ===== */}
              {[
                { id: "edge-ew-corridor", d: "M 266 205 L 266 278 L 430 278" },
                { id: "edge-pk-corridor", d: "M 654 205 L 654 278 L 490 278" },
                { id: "edge-corridor-lobby", d: "M 460 296 L 460 358" },
                { id: "edge-ew-exit-west", d: "M 132 158 L 40 158" },
                { id: "edge-pk-exit-east", d: "M 786 158 L 870 158" },
                { id: "edge-lobby-exit-south", d: "M 460 420 L 460 508" },
                { id: "edge-exit-west-asm", d: "M 40 164 L 40 512 L 686 512" },
                { id: "edge-exit-south-asm", d: "M 460 512 L 686 512" },
                { id: "edge-exit-east-asm", d: "M 870 164 L 870 504 L 850 504" },
              ].map((seg) => {
                const info = edgeStatuses[seg.id];
                const stroke =
                  info?.status === "CLEAR"
                    ? "#15803d"
                    : info?.status === "BLOCKED"
                    ? "#dc2626"
                    : "#b45309";
                const marker =
                  info?.status === "CLEAR"
                    ? "url(#cad-arrow-clear)"
                    : info?.status === "BLOCKED"
                    ? "url(#cad-arrow-blocked)"
                    : "url(#cad-arrow-verify)";
                return (
                  <path
                    key={seg.id}
                    d={seg.d}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={info?.emphasized ? 3 : 1.8}
                    strokeDasharray={info?.status === "CLEAR" ? undefined : "6 4"}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={info?.emphasized ? 1 : 0.65}
                    markerEnd={marker}
                  />
                );
              })}

              {/* ===== EMERGENCY EXIT SIGNAGE ===== */}
              {exitStatuses.map(({ exit, status }) => {
                const fill =
                  status === "CLEAR"
                    ? "#15803d"
                    : status === "BLOCKED"
                    ? "#dc2626"
                    : "#b45309";
                const pos =
                  exit.id === "exit-west"
                    ? { x: 10, y: 112, w: 62, h: 20, label: "EXIT A" }
                    : exit.id === "exit-east"
                    ? { x: 848, y: 112, w: 62, h: 20, label: "EXIT B" }
                    : { x: 425, y: 484, w: 70, h: 20, label: "EXIT C" };
                return (
                  <g key={exit.id}>
                    <rect x={pos.x} y={pos.y} width={pos.w} height={pos.h} rx="2" fill={fill} />
                    <text
                      x={pos.x + pos.w / 2}
                      y={pos.y + 13.5}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="9.5"
                      fontFamily="monospace"
                      fontWeight="700"
                    >
                      {pos.label}
                    </text>
                  </g>
                );
              })}

              {/* ===== OUTDOOR ASSEMBLY POINT ===== */}
              <g>
                <rect
                  x="690"
                  y="474"
                  width="156"
                  height="64"
                  rx="4"
                  fill="url(#lawn-hatch)"
                  stroke="#15803d"
                  strokeWidth="2"
                  strokeDasharray="5 3"
                />
                <text x="768" y="502" textAnchor="middle" fill="#14532d" fontSize="11" fontFamily="sans-serif" fontWeight="700">
                  Assembly Point
                </text>
                <text x="768" y="518" textAnchor="middle" fill="#166534" fontSize="9" fontFamily="monospace">
                  OUTDOOR SAFE AREA
                </text>
              </g>

              {/* Simple North Compass Arrow */}
              <g transform="translate(884, 526)">
                <circle cx="0" cy="0" r="14" fill="#ffffff" stroke="#64748b" strokeWidth="1" />
                <path d="M 0 -9 L 4 5 L 0 2 L -4 5 z" fill="#0f172a" />
                <text x="0" y="-17" textAnchor="middle" fill="#334155" fontSize="9" fontFamily="monospace" fontWeight="700">
                  N
                </text>
              </g>
            </svg>
          </div>

          <div className="px-4 py-2.5 bg-[#11141b] border-t border-slate-800 flex items-center gap-2 text-[11px] font-mono text-slate-400">
            <Info className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>
              Illustrative single-floor architectural demo plan (not a verified blueprint). Click any room to inspect its camera status and evacuation routes.
            </span>
          </div>
        </section>

        {/* Selected Zone Inspector (4 cols) */}
        <aside className="xl:col-span-4 bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg space-y-4">
          <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-widest text-slate-500 font-bold">
                Selected Zone Details
              </span>
              <h3 className="text-base font-bold text-white mt-0.5 font-sans">
                {selectedZoneState.zone.name}
              </h3>
              <p className="text-[11px] font-mono text-slate-400">
                {selectedZoneState.zone.cameraId} · {selectedZoneState.zone.locationNote}
              </p>
            </div>
            <span
              className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border shrink-0 ${getZoneBadgeClass(
                selectedZoneState.safetyState
              )}`}
            >
              {selectedZoneState.safetyState === "HAZARD_AFFECTED"
                ? "HAZARD"
                : selectedZoneState.safetyState}
            </span>
          </div>

          <dl className="space-y-2.5 text-xs font-mono">
            <div className="p-3 rounded bg-[#11141b] border border-slate-800 flex items-center justify-between gap-2">
              <dt className="text-slate-500 uppercase text-[10px]">CCTV Camera ID</dt>
              <dd className="text-white font-bold">{selectedZoneState.zone.cameraId}</dd>
            </div>

            <div className="p-3 rounded bg-[#11141b] border border-slate-800 flex items-center justify-between gap-2">
              <dt className="text-slate-500 uppercase text-[10px]">Latest Detection</dt>
              <dd className="text-slate-100 font-semibold text-right">
                {selectedZoneState.latestHazard}
              </dd>
            </div>

            <div className="p-3 rounded bg-[#11141b] border border-slate-800 flex items-center justify-between gap-2">
              <dt className="text-slate-500 uppercase text-[10px]">Risk Status</dt>
              <dd className="text-slate-200">{selectedZoneState.safetyState}</dd>
            </div>

            <div className="p-3 rounded bg-[#11141b] border border-slate-800 flex items-center justify-between gap-2">
              <dt className="text-slate-500 uppercase text-[10px]">Last Analysis</dt>
              <dd className="text-slate-300 tabular-nums">
                {selectedZoneState.lastAnalyzedAt
                  ? formatShortTimestamp(selectedZoneState.lastAnalyzedAt)
                  : "Not available"}
              </dd>
            </div>
          </dl>

          <p className="text-xs text-slate-300 leading-relaxed bg-[#11141b] p-3 rounded border border-slate-800">
            {selectedZoneState.detailText}
          </p>

          <button
            type="button"
            onClick={() => onOpenCamera(selectedZoneState.zone.cameraId)}
            className="w-full px-4 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 rounded text-xs font-mono font-semibold flex items-center justify-center gap-2 transition"
          >
            <Camera className="w-4 h-4 text-red-400" />
            <span>Open {selectedZoneState.zone.cameraId} in CCTV Monitoring</span>
          </button>
        </aside>
      </div>

      {/* Bottom Operational Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Zone Safety Status */}
        <section className="bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg space-y-3">
          <h3 className="text-xs font-mono uppercase tracking-widest text-slate-300 font-bold flex items-center gap-2 border-b border-slate-800 pb-2.5">
            <ShieldAlert className="w-4 h-4 text-red-500" />
            Zone Safety Status
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {zoneStatesList.map((zs) => (
              <button
                key={zs.zone.id}
                type="button"
                onClick={() => setSelectedZoneId(zs.zone.id)}
                className={`text-left p-3 rounded-lg border transition space-y-1 ${
                  zs.zone.id === selectedZoneId
                    ? "bg-[#11141b] border-slate-500"
                    : "bg-[#11141b]/70 border-slate-800 hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">{zs.zone.name}</span>
                  <span className="text-[10px] font-mono text-slate-500">
                    {zs.zone.cameraId}
                  </span>
                </div>
                <span
                  className={`inline-block text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border ${getZoneBadgeClass(
                    zs.safetyState
                  )}`}
                >
                  {zs.safetyState}
                </span>
                <p className="text-[10px] font-mono text-slate-400 truncate">
                  {zs.latestHazard}
                </p>
              </button>
            ))}
          </div>
        </section>

        {/* Emergency Exit Status */}
        <section className="bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg space-y-3">
          <h3 className="text-xs font-mono uppercase tracking-widest text-slate-300 font-bold flex items-center gap-2 border-b border-slate-800 pb-2.5">
            <DoorOpen className="w-4 h-4 text-emerald-400" />
            Emergency Exit Status
          </h3>
          <div className="space-y-2.5">
            {exitStatuses.map(({ exit, status, label }) => (
              <div
                key={exit.id}
                className="p-3 rounded-lg bg-[#11141b] border border-slate-800 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-white font-sans">{exit.shortLabel} — {exit.name}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{exit.description}</p>
                </div>
                <span
                  className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border shrink-0 ${getRouteBadgeClass(
                    status
                  )}`}
                >
                  {label}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Recommended Route & Alternative Route */}
        <section className="bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg space-y-4">
          <h3 className="text-xs font-mono uppercase tracking-widest text-slate-300 font-bold flex items-center gap-2 border-b border-slate-800 pb-2.5">
            <Flag className="w-4 h-4 text-sky-400" />
            Evacuation Routes from {selectedZoneState.zone.name}
          </h3>

          {primaryRoute && (
            <div className="p-3.5 rounded-lg bg-[#11141b] border border-slate-800 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10px] font-mono uppercase text-slate-400 font-bold">
                  Recommended Evacuation Route
                </span>
                <span
                  className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${getRouteBadgeClass(
                    primaryRoute.status
                  )}`}
                >
                  {primaryRoute.status === "CLEAR"
                    ? "Verified Clear"
                    : primaryRoute.status === "BLOCKED"
                    ? "Blocked / Affected"
                    : "Verify Before Use"}
                </span>
              </div>
              <p className="font-bold text-white flex items-center gap-1.5 flex-wrap">
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>{primaryRoute.route.name}</span>
              </p>
              <p className="text-[11px] text-slate-400">{primaryRoute.reason}</p>
              <ol className="list-decimal list-inside space-y-1 text-slate-300 text-[11px] pt-1">
                {primaryRoute.route.steps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>
          )}

          {alternativeRoute ? (
            <div className="p-3.5 rounded-lg bg-[#11141b] border border-slate-800 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10px] font-mono uppercase text-slate-400 font-bold">
                  Alternative Route
                </span>
                <span
                  className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${getRouteBadgeClass(
                    alternativeRoute.status
                  )}`}
                >
                  {alternativeRoute.status === "CLEAR"
                    ? "Verified Clear"
                    : alternativeRoute.status === "BLOCKED"
                    ? "Blocked / Affected"
                    : "Verify Before Use"}
                </span>
              </div>
              <p className="font-semibold text-slate-200">{alternativeRoute.route.name}</p>
              <p className="text-[11px] text-slate-400">{alternativeRoute.reason}</p>
            </div>
          ) : (
            <p className="text-xs text-slate-500 font-mono">
              No additional alternative route is configured for this zone.
            </p>
          )}
        </section>

        {/* Emergency Instructions + Recent Evacuation Activity */}
        <section className="bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg space-y-4">
          <div className="space-y-2.5">
            <h3 className="text-xs font-mono uppercase tracking-widest text-slate-300 font-bold flex items-center gap-2 border-b border-slate-800 pb-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              Emergency Instructions
              {activeSimulation && (
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-600/60">
                  SIMULATION ONLY
                </span>
              )}
            </h3>
            <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-200">
              {instructions.map((ins, i) => (
                <li key={i} className="leading-relaxed">
                  {ins}
                </li>
              ))}
            </ol>
          </div>

          <div className="space-y-2 pt-3 border-t border-slate-800">
            <h4 className="text-[10px] font-mono uppercase tracking-widest text-slate-400 font-bold flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Recent Evacuation Activity
            </h4>
            {combinedActivity.length === 0 ? (
              <p className="text-[11px] font-mono text-slate-500 py-2">
                No recent evacuation simulations or CCTV hazard alerts recorded yet.
              </p>
            ) : (
              <ul className="space-y-1.5 max-h-40 overflow-y-auto pr-1 text-[11px] font-mono">
                {combinedActivity.map((item) => (
                  <li
                    key={item.id}
                    className="p-2 rounded bg-[#11141b] border border-slate-800 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span
                        className={`font-semibold block truncate ${
                          item.tone === "danger"
                            ? "text-red-300"
                            : item.tone === "warning"
                            ? "text-amber-300"
                            : item.tone === "clear"
                            ? "text-emerald-300"
                            : "text-slate-300"
                        }`}
                      >
                        {item.message}
                      </span>
                      <span className="text-[10px] text-slate-500">{item.source}</span>
                    </div>
                    <span className="text-[10px] text-slate-500 shrink-0 tabular-nums">
                      {formatShortTimestamp(item.timestamp)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
