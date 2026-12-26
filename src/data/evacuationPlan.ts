import { CameraAnalysisState, CameraFeed, CameraRuntimeState, HazardLevel } from "../types";

/**
 * ILLUSTRATIVE SINGLE-FLOOR HOSPITAL EVACUATION PLAN
 * ---------------------------------------------------
 * NOTE: This is a configurable illustrative 2D demo layout representing
 * the four existing CCTV camera zones on one single floor.
 * It does NOT represent a verified real-world architectural blueprint.
 * No multi-floor navigation, elevators, or physical sensor counts are used.
 */

export type EvacuationZoneId =
  | "emergency-ward"
  | "parking-area"
  | "main-corridor"
  | "hospital-lobby";

export type ExitId = "exit-west" | "exit-south" | "exit-east";

export type ZoneSafetyState =
  | "CLEAR"
  | "HAZARD_AFFECTED"
  | "NEEDS_VERIFICATION"
  | "UNKNOWN"
  | "NOT ASSESSED";

export type RouteStatus = "CLEAR" | "VERIFY" | "BLOCKED";

export interface FloorZoneConfig {
  id: EvacuationZoneId;
  cameraId: string;
  name: string;
  shortLabel: string;
  locationNote: string;
  // SVG rectangle on 900x520 single-floor canvas
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

export interface FloorExitConfig {
  id: ExitId;
  name: string;
  shortLabel: string;
  description: string;
  x: number;
  y: number;
  connectedZoneId: EvacuationZoneId;
}

export interface CorridorEdgeConfig {
  id: string;
  from: EvacuationZoneId | ExitId;
  to: EvacuationZoneId | ExitId | "assembly-point";
  label: string;
  pathD: string; // SVG path string
}

export interface RouteCandidate {
  id: string;
  name: string;
  fromZoneId: EvacuationZoneId;
  exitId: ExitId;
  zonePath: EvacuationZoneId[]; // zones traversed (inclusive)
  edgeIds: string[]; // SVG edges to highlight
  steps: string[];
}

export interface SimulationScenario {
  id: string;
  label: string;
  zoneId: EvacuationZoneId;
  hazardType: "Fire" | "Smoke";
  severity: HazardLevel;
  description: string;
  instructions: string[];
}

export const FLOOR_ZONES: FloorZoneConfig[] = [
  {
    id: "emergency-ward",
    cameraId: "CAM-02",
    name: "Emergency Ward",
    shortLabel: "Emergency Ward",
    locationNote: "Upper-Left Wing",
    x: 90,
    y: 70,
    width: 240,
    height: 150,
    centerX: 210,
    centerY: 145,
  },
  {
    id: "parking-area",
    cameraId: "CAM-04",
    name: "Parking Area",
    shortLabel: "Parking Area",
    locationNote: "Upper-Right Exterior Zone",
    x: 570,
    y: 70,
    width: 240,
    height: 150,
    centerX: 690,
    centerY: 145,
  },
  {
    id: "main-corridor",
    cameraId: "CAM-01",
    name: "Main Corridor",
    shortLabel: "Main Corridor",
    locationNote: "Central Connecting Passage",
    x: 290,
    y: 235,
    width: 320,
    height: 92,
    centerX: 450,
    centerY: 281,
  },
  {
    id: "hospital-lobby",
    cameraId: "CAM-03",
    name: "Hospital Lobby",
    shortLabel: "Hospital Lobby",
    locationNote: "Lower-Central Entrance",
    x: 290,
    y: 355,
    width: 320,
    height: 110,
    centerX: 450,
    centerY: 410,
  },
];

export const FLOOR_EXITS: FloorExitConfig[] = [
  {
    id: "exit-west",
    name: "West Emergency Exit",
    shortLabel: "EXIT A (West)",
    description: "Direct side door from Emergency Ward to outdoor walkway",
    x: 26,
    y: 120,
    connectedZoneId: "emergency-ward",
  },
  {
    id: "exit-east",
    name: "East Parking Exit",
    shortLabel: "EXIT B (East)",
    description: "Exterior egress gate from Parking Area to perimeter path",
    x: 822,
    y: 120,
    connectedZoneId: "parking-area",
  },
  {
    id: "exit-south",
    name: "Main South Emergency Exit",
    shortLabel: "EXIT C (South)",
    description: "Primary entrance/exit doors from Hospital Lobby to courtyard",
    x: 450,
    y: 486,
    connectedZoneId: "hospital-lobby",
  },
];

export const ASSEMBLY_POINT = {
  id: "assembly-point" as const,
  name: "Outdoor Assembly Point",
  description: "Designated open gathering area clear of the building footprint",
  x: 750,
  y: 452,
};

export const FLOOR_EDGES: CorridorEdgeConfig[] = [
  {
    id: "edge-ew-corridor",
    from: "emergency-ward",
    to: "main-corridor",
    label: "West Corridor Door",
    pathD: "M 210 220 L 210 281 L 290 281",
  },
  {
    id: "edge-pk-corridor",
    from: "parking-area",
    to: "main-corridor",
    label: "East Corridor Door",
    pathD: "M 690 220 L 690 281 L 610 281",
  },
  {
    id: "edge-corridor-lobby",
    from: "main-corridor",
    to: "hospital-lobby",
    label: "Central Lobby Doors",
    pathD: "M 450 327 L 450 355",
  },
  {
    id: "edge-ew-exit-west",
    from: "emergency-ward",
    to: "exit-west",
    label: "Exit A Door",
    pathD: "M 90 145 L 48 145",
  },
  {
    id: "edge-pk-exit-east",
    from: "parking-area",
    to: "exit-east",
    label: "Exit B Gate",
    pathD: "M 810 145 L 852 145",
  },
  {
    id: "edge-lobby-exit-south",
    from: "hospital-lobby",
    to: "exit-south",
    label: "Exit C Doors",
    pathD: "M 450 465 L 450 486",
  },
  {
    id: "edge-exit-west-asm",
    from: "exit-west",
    to: "assembly-point",
    label: "Outer West Path",
    pathD: "M 32 162 L 32 505 L 750 505 L 750 482",
  },
  {
    id: "edge-exit-south-asm",
    from: "exit-south",
    to: "assembly-point",
    label: "South Courtyard Path",
    pathD: "M 495 492 L 720 492 L 720 472",
  },
  {
    id: "edge-exit-east-asm",
    from: "exit-east",
    to: "assembly-point",
    label: "East Perimeter Path",
    pathD: "M 862 162 L 862 452 L 826 452",
  },
];

export const ROUTE_CANDIDATES: RouteCandidate[] = [
  // From Emergency Ward
  {
    id: "ew-direct-west",
    name: "Emergency Ward → Exit A (West) → Assembly Point",
    fromZoneId: "emergency-ward",
    exitId: "exit-west",
    zonePath: ["emergency-ward"],
    edgeIds: ["edge-ew-exit-west", "edge-exit-west-asm"],
    steps: [
      "Exit directly through West Emergency Exit A.",
      "Follow the outer west walkway south to the Outdoor Assembly Point.",
    ],
  },
  {
    id: "ew-via-corridor-south",
    name: "Emergency Ward → Main Corridor → Lobby → Exit C (South)",
    fromZoneId: "emergency-ward",
    exitId: "exit-south",
    zonePath: ["emergency-ward", "main-corridor", "hospital-lobby"],
    edgeIds: [
      "edge-ew-corridor",
      "edge-corridor-lobby",
      "edge-lobby-exit-south",
      "edge-exit-south-asm",
    ],
    steps: [
      "Proceed through West Corridor Door into Main Corridor.",
      "Continue through Central Lobby Doors into Hospital Lobby.",
      "Exit via Main South Exit C to the Outdoor Assembly Point.",
    ],
  },
  // From Parking Area
  {
    id: "pk-direct-east",
    name: "Parking Area → Exit B (East) → Assembly Point",
    fromZoneId: "parking-area",
    exitId: "exit-east",
    zonePath: ["parking-area"],
    edgeIds: ["edge-pk-exit-east", "edge-exit-east-asm"],
    steps: [
      "Exit via East Parking Gate B.",
      "Follow the east perimeter path south to the Outdoor Assembly Point.",
    ],
  },
  {
    id: "pk-via-corridor-south",
    name: "Parking Area → Main Corridor → Lobby → Exit C (South)",
    fromZoneId: "parking-area",
    exitId: "exit-south",
    zonePath: ["parking-area", "main-corridor", "hospital-lobby"],
    edgeIds: [
      "edge-pk-corridor",
      "edge-corridor-lobby",
      "edge-lobby-exit-south",
      "edge-exit-south-asm",
    ],
    steps: [
      "Move through East Corridor Door into Main Corridor.",
      "Continue through Central Lobby Doors into Hospital Lobby.",
      "Exit via Main South Exit C to the Outdoor Assembly Point.",
    ],
  },
  // From Main Corridor
  {
    id: "mc-via-lobby-south",
    name: "Main Corridor → Hospital Lobby → Exit C (South)",
    fromZoneId: "main-corridor",
    exitId: "exit-south",
    zonePath: ["main-corridor", "hospital-lobby"],
    edgeIds: ["edge-corridor-lobby", "edge-lobby-exit-south", "edge-exit-south-asm"],
    steps: [
      "Proceed through Central Lobby Doors into Hospital Lobby.",
      "Exit via Main South Exit C to the Outdoor Assembly Point.",
    ],
  },
  {
    id: "mc-via-ew-west",
    name: "Main Corridor → Emergency Ward → Exit A (West)",
    fromZoneId: "main-corridor",
    exitId: "exit-west",
    zonePath: ["main-corridor", "emergency-ward"],
    edgeIds: ["edge-ew-corridor", "edge-ew-exit-west", "edge-exit-west-asm"],
    steps: [
      "Proceed west through West Corridor Door into Emergency Ward.",
      "Exit via West Emergency Exit A to the Outdoor Assembly Point.",
    ],
  },
  {
    id: "mc-via-pk-east",
    name: "Main Corridor → Parking Area → Exit B (East)",
    fromZoneId: "main-corridor",
    exitId: "exit-east",
    zonePath: ["main-corridor", "parking-area"],
    edgeIds: ["edge-pk-corridor", "edge-pk-exit-east", "edge-exit-east-asm"],
    steps: [
      "Proceed east through East Corridor Door into Parking Area.",
      "Exit via East Parking Gate B to the Outdoor Assembly Point.",
    ],
  },
  // From Hospital Lobby
  {
    id: "lb-direct-south",
    name: "Hospital Lobby → Exit C (South) → Assembly Point",
    fromZoneId: "hospital-lobby",
    exitId: "exit-south",
    zonePath: ["hospital-lobby"],
    edgeIds: ["edge-lobby-exit-south", "edge-exit-south-asm"],
    steps: [
      "Exit directly through Main South Exit C.",
      "Follow the south courtyard path to the Outdoor Assembly Point.",
    ],
  },
  {
    id: "lb-via-corridor-west",
    name: "Hospital Lobby → Main Corridor → Emergency Ward → Exit A (West)",
    fromZoneId: "hospital-lobby",
    exitId: "exit-west",
    zonePath: ["hospital-lobby", "main-corridor", "emergency-ward"],
    edgeIds: [
      "edge-corridor-lobby",
      "edge-ew-corridor",
      "edge-ew-exit-west",
      "edge-exit-west-asm",
    ],
    steps: [
      "Move north through Central Lobby Doors into Main Corridor.",
      "Proceed west into Emergency Ward.",
      "Exit via West Emergency Exit A to the Outdoor Assembly Point.",
    ],
  },
];

export const SIMULATION_SCENARIOS: SimulationScenario[] = [
  {
    id: "sim-parking-fire",
    label: "Parking Area – Fire",
    zoneId: "parking-area",
    hazardType: "Fire",
    severity: "Critical",
    description: "Simulated fire condition in the Parking Area (upper-right zone).",
    instructions: [
      "Keep personnel clear of Parking Area and East Corridor Door.",
      "Use West Emergency Exit A or Main South Exit C if verified clear.",
      "Notify facility safety team and follow approved evacuation protocol.",
    ],
  },
  {
    id: "sim-parking-smoke",
    label: "Parking Area – Smoke",
    zoneId: "parking-area",
    hazardType: "Smoke",
    severity: "High",
    description: "Simulated smoke condition in the Parking Area (upper-right zone).",
    instructions: [
      "Verify East Corridor Door and Parking Area visibility before entering.",
      "Route evacuees away from the east wing toward verified clear exits.",
      "Report the smoke condition to the facility safety supervisor.",
    ],
  },
  {
    id: "sim-corridor-smoke",
    label: "Main Corridor – Smoke",
    zoneId: "main-corridor",
    hazardType: "Smoke",
    severity: "High",
    description: "Simulated smoke plume in the Main Corridor (central connecting passage).",
    instructions: [
      "Avoid crossing Main Corridor until visually verified safe.",
      "Emergency Ward occupants should prefer direct West Exit A.",
      "Hospital Lobby occupants should prefer direct Main South Exit C.",
      "Parking Area occupants should prefer direct East Exit B.",
    ],
  },
  {
    id: "sim-ward-fire",
    label: "Emergency Ward – Fire",
    zoneId: "emergency-ward",
    hazardType: "Fire",
    severity: "Critical",
    description: "Simulated fire incident inside Emergency Ward (upper-left wing).",
    instructions: [
      "Avoid entering Emergency Ward or West Emergency Exit A from inside the corridor.",
      "Direct corridor and lobby occupants toward Main South Exit C or East Exit B if verified clear.",
      "Follow approved hospital emergency response procedures immediately.",
    ],
  },
  {
    id: "sim-lobby-smoke",
    label: "Hospital Lobby – Smoke",
    zoneId: "hospital-lobby",
    hazardType: "Smoke",
    severity: "High",
    description: "Simulated smoke buildup in Hospital Lobby (lower-central entrance).",
    instructions: [
      "Avoid routing through Main South Exit C if lobby visibility is compromised.",
      "Use West Emergency Exit A or East Parking Gate B as alternate egress paths.",
      "Notify facility safety team and verify exits physically before moving groups.",
    ],
  },
];

export interface ComputedZoneState {
  zone: FloorZoneConfig;
  camera: CameraFeed | undefined;
  safetyState: ZoneSafetyState;
  latestHazard: string;
  severity: HazardLevel | "None";
  lastAnalyzedAt: string | null;
  sourceLabel: "Simulation" | "CCTV Monitoring" | "No Data";
  detailText: string;
}

export function computeZoneSafetyState(
  zone: FloorZoneConfig,
  cameras: CameraFeed[],
  cameraStates: Record<string, CameraRuntimeState>,
  cctvAnalysisMap: Record<string, CameraAnalysisState>,
  activeSimulation: SimulationScenario | null
): ComputedZoneState {
  const camera = cameras.find((c) => c.id === zone.cameraId);

  if (activeSimulation && activeSimulation.zoneId === zone.id) {
    return {
      zone,
      camera,
      safetyState: "HAZARD_AFFECTED",
      latestHazard: `${activeSimulation.hazardType} (Simulation)`,
      severity: activeSimulation.severity,
      lastAnalyzedAt: null,
      sourceLabel: "Simulation",
      detailText: activeSimulation.description,
    };
  }

  const runtime = cameraStates[zone.cameraId];
  const analysis = cctvAnalysisMap[zone.cameraId];

  if (camera?.available === false || runtime?.errorMessage) {
    return {
      zone,
      camera,
      safetyState: "UNKNOWN",
      latestHazard: "Camera Offline",
      severity: "None",
      lastAnalyzedAt: analysis?.lastAnalyzedAt || null,
      sourceLabel: "CCTV Monitoring",
      detailText: runtime?.errorMessage || "Camera feed is offline; zone status is unknown.",
    };
  }

  if (analysis?.aiStatus === "Error") {
    return {
      zone,
      camera,
      safetyState: "UNKNOWN",
      latestHazard: "AI Analysis Unavailable",
      severity: "None",
      lastAnalyzedAt: analysis.lastAnalyzedAt,
      sourceLabel: "CCTV Monitoring",
      detailText:
        analysis.lastError || "AI analysis failed; zone cannot be assumed safe.",
    };
  }

  if (!analysis || analysis.detectionStatus === "AWAITING") {
    return {
      zone,
      camera,
      safetyState: "NOT ASSESSED",
      latestHazard: "Not Assessed",
      severity: "None",
      lastAnalyzedAt: null,
      sourceLabel: "No Data",
      detailText: "No successful AI frame analysis completed for this zone yet.",
    };
  }

  if (analysis.detectionStatus === "INCONCLUSIVE") {
    return {
      zone,
      camera,
      safetyState: "NEEDS_VERIFICATION",
      latestHazard: "Inconclusive",
      severity: "None",
      lastAnalyzedAt: analysis.lastAnalyzedAt,
      sourceLabel: "CCTV Monitoring",
      detailText:
        analysis.uncertaintyNote ||
        "Latest AI frame result was inconclusive; manual verification required.",
    };
  }

  if (analysis.detectionStatus === "HAZARD_DETECTED") {
    return {
      zone,
      camera,
      safetyState: "HAZARD_AFFECTED",
      latestHazard: analysis.latestHazardLabel,
      severity: analysis.severity,
      lastAnalyzedAt: analysis.lastAnalyzedAt,
      sourceLabel: "CCTV Monitoring",
      detailText: analysis.summary,
    };
  }

  return {
    zone,
    camera,
    safetyState: "CLEAR",
    latestHazard: "No Visible Hazard",
    severity: "None",
    lastAnalyzedAt: analysis.lastAnalyzedAt,
    sourceLabel: "CCTV Monitoring",
    detailText: analysis.summary,
  };
}

export interface EvaluatedRoute {
  route: RouteCandidate;
  status: RouteStatus;
  reason: string;
}

export function evaluateRoutesForZone(
  fromZoneId: EvacuationZoneId,
  zoneStatesMap: Record<EvacuationZoneId, ComputedZoneState>
): EvaluatedRoute[] {
  const candidates = ROUTE_CANDIDATES.filter((r) => r.fromZoneId === fromZoneId);
  const rank: Record<RouteStatus, number> = { CLEAR: 1, VERIFY: 2, BLOCKED: 3 };

  return candidates
    .map((route): EvaluatedRoute => {
      const states = route.zonePath.map((zId) => zoneStatesMap[zId]);
      const affected = states.find((s) => s.safetyState === "HAZARD_AFFECTED");
      const uncertain = states.find(
        (s) =>
          s.safetyState === "UNKNOWN" ||
          s.safetyState === "NOT ASSESSED" ||
          s.safetyState === "NEEDS_VERIFICATION"
      );

      // Note: Direct exit from an affected zone is marked VERIFY only if alternative exits exist;
      // any route traversing a hazard-affected zone is strictly BLOCKED (red) for safety transparency.
      if (affected) {
        return {
          route,
          status: "BLOCKED",
          reason: `Passes through hazard-affected zone: ${affected.zone.name}.`,
        };
      }
      if (uncertain) {
        return {
          route,
          status: "VERIFY",
          reason: `Zone "${uncertain.zone.name}" is ${uncertain.safetyState.toLowerCase().replace("_", " ")}; verify before using.`,
        };
      }
      return {
        route,
        status: "CLEAR",
        reason: "All zones on this route are verified clear by latest AI analysis.",
      };
    })
    .sort((a, b) => rank[a.status] - rank[b.status]);
}
