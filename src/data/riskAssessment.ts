import {
  AnalysisHistoryEntry,
  CameraAnalysisState,
  CameraFeed,
  CameraRuntimeState,
  CCTVAlert,
  HazardLevel,
  RiskTrendPoint,
  ZoneRiskLevel,
} from "../types";

/**
 * Transparent Risk Assessment Scoring Methodology
 * ------------------------------------------------
 * This application uses AI visual analysis of recorded CCTV frames and uploaded images.
 * It does NOT measure physical temperature, smoke density (PPM), CO, or occupancy.
 *
 * Risk levels are derived strictly from the hazard type and severity returned by Gemini.
 * Confidence scores are NEVER used as a substitute for hazard severity.
 *
 * Score & Level Mapping (for successful valid assessments only):
 * - NO_VISIBLE_HAZARD:              LOW      (score: 10)
 * - INCONCLUSIVE (needs check):     MEDIUM   (score: 40)
 * - HAZARD_DETECTED:
 *   - Explicit Critical severity:   CRITICAL (score: 95)
 *   - Fire + High severity:         CRITICAL (score: 85)
 *   - High severity (Smoke/Other):  HIGH     (score: 75)
 *   - Smoke + Medium severity:      HIGH     (score: 65)
 *   - Medium severity (Fire/Other): MEDIUM   (score: 50)
 *   - Low severity:                 LOW      (score: 25)
 *
 * Non-Safe Unavailable States (NEVER shown as LOW or SAFE):
 * - Camera offline / missing file:  CAMERA OFFLINE
 * - Gemini error / HTTP 503:        AI ANALYSIS UNAVAILABLE
 * - No successful assessment yet:   NOT ASSESSED
 */

export type AssessedRiskLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface RiskEvaluation {
  level: AssessedRiskLevel;
  score: number;
}

const ASSESSED_RANK: Record<AssessedRiskLevel, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

export function evaluateRiskFromHazard(
  detectionStatus: "HAZARD_DETECTED" | "NO_VISIBLE_HAZARD" | "INCONCLUSIVE",
  hazardType: "Fire" | "Smoke" | "Fire & Smoke" | "Other" | "None",
  severity: HazardLevel | "None"
): RiskEvaluation {
  if (detectionStatus === "NO_VISIBLE_HAZARD") {
    return { level: "LOW", score: 10 };
  }
  if (detectionStatus === "INCONCLUSIVE") {
    return { level: "MEDIUM", score: 40 };
  }

  const isFire = hazardType === "Fire" || hazardType === "Fire & Smoke";
  const isSmoke = hazardType === "Smoke" || hazardType === "Fire & Smoke";

  if (severity === "Critical") {
    return { level: "CRITICAL", score: 95 };
  }
  if (severity === "High") {
    return isFire
      ? { level: "CRITICAL", score: 85 }
      : { level: "HIGH", score: 75 };
  }
  if (severity === "Medium") {
    return isSmoke
      ? { level: "HIGH", score: 65 }
      : { level: "MEDIUM", score: 50 };
  }
  return { level: "LOW", score: 25 };
}

export function classifyUploadedImageHazardType(
  entry: AnalysisHistoryEntry
): "Fire" | "Smoke" | "Fire & Smoke" | "Other" | "None" {
  const hazards = entry.analysis.hazards || [];
  if (hazards.length === 0) return "None";

  const hasFire = hazards.some((h) =>
    /\b(fire|flame|flames|burning|ignition|blaze|sparking|arcing)\b/i.test(
      `${h.category} ${h.name}`
    )
  );
  const hasSmoke = hazards.some((h) =>
    /\b(smoke|haze|plume|fume|smolder)\b/i.test(`${h.category} ${h.name}`)
  );

  if (hasFire && hasSmoke) return "Fire & Smoke";
  if (hasFire) return "Fire";
  if (hasSmoke) return "Smoke";
  return "Other";
}

export function evaluateUploadedImageRisk(
  entry: AnalysisHistoryEntry
): RiskEvaluation {
  const type = classifyUploadedImageHazardType(entry);
  return evaluateRiskFromHazard(
    entry.analysis.overallStatus,
    type,
    entry.analysis.highestSeverity
  );
}

export interface ZoneMatrixRow {
  camera: CameraFeed;
  isOnline: boolean;
  cameraStatusLabel: string;
  aiStatus: string;
  detectedHazard: string;
  riskLevel: ZoneRiskLevel;
  riskScore: number | null;
  lastAnalyzedAt: string | null;
  summary: string;
}

export function buildZoneMatrixRow(
  camera: CameraFeed,
  runtimeState: CameraRuntimeState | undefined,
  analysis: CameraAnalysisState | undefined
): ZoneMatrixRow {
  const isOffline =
    camera.available === false || Boolean(runtimeState?.errorMessage);
  const isOnline =
    !isOffline && (Boolean(runtimeState?.isLoaded) || camera.available === true);

  const cameraStatusLabel = isOffline
    ? "Offline"
    : runtimeState?.isPlaying
    ? "Playing"
    : runtimeState?.isLoaded
    ? runtimeState.status
    : camera.available === true
    ? "Available"
    : "Loading";

  if (isOffline) {
    return {
      camera,
      isOnline: false,
      cameraStatusLabel: "Offline",
      aiStatus: analysis?.aiStatus || "Idle",
      detectedHazard: "Unavailable",
      riskLevel: "CAMERA OFFLINE",
      riskScore: null,
      lastAnalyzedAt: analysis?.lastAnalyzedAt || null,
      summary:
        runtimeState?.errorMessage || "Video source file is offline or unavailable.",
    };
  }

  if (analysis?.aiStatus === "Error") {
    return {
      camera,
      isOnline,
      cameraStatusLabel,
      aiStatus: "Error",
      detectedHazard: "Unavailable",
      riskLevel: "AI ANALYSIS UNAVAILABLE",
      riskScore: null,
      lastAnalyzedAt: analysis.lastAnalyzedAt,
      summary:
        analysis.lastError ||
        "AI frame analysis is temporarily unavailable (e.g., Gemini 503/network error).",
    };
  }

  if (!analysis || analysis.detectionStatus === "AWAITING") {
    return {
      camera,
      isOnline,
      cameraStatusLabel,
      aiStatus: analysis?.aiStatus || "Idle",
      detectedHazard: "Not Assessed",
      riskLevel: "NOT ASSESSED",
      riskScore: null,
      lastAnalyzedAt: null,
      summary:
        analysis?.summary ||
        "No successful AI frame assessment has been completed for this zone yet.",
    };
  }

  const evalResult = evaluateRiskFromHazard(
    analysis.detectionStatus,
    analysis.latestHazardType,
    analysis.severity
  );

  let detectedHazard = "No Hazard";
  if (analysis.detectionStatus === "INCONCLUSIVE") {
    detectedHazard = "Inconclusive";
  } else if (analysis.detectionStatus === "HAZARD_DETECTED") {
    if (analysis.latestHazardType === "Fire & Smoke") {
      detectedHazard = "Fire & Smoke";
    } else if (analysis.latestHazardType === "Fire") {
      detectedHazard = "Fire";
    } else if (analysis.latestHazardType === "Smoke") {
      detectedHazard = "Smoke";
    } else {
      detectedHazard = "Other Hazard";
    }
  }

  return {
    camera,
    isOnline,
    cameraStatusLabel,
    aiStatus: analysis.aiStatus,
    detectedHazard,
    riskLevel: evalResult.level,
    riskScore: evalResult.score,
    lastAnalyzedAt: analysis.lastAnalyzedAt,
    summary: analysis.summary,
  };
}

export function calculateOverallFacilityRisk(
  zoneRows: ZoneMatrixRow[],
  cctvAlerts: CCTVAlert[],
  imageHistory: AnalysisHistoryEntry[]
): { level: AssessedRiskLevel | "NOT ASSESSED"; score: number | null; basis: string } {
  let highest: AssessedRiskLevel | null = null;
  let highestScore: number | null = null;
  let basis = "No successful AI hazard assessments available yet.";

  const consider = (level: AssessedRiskLevel, score: number, reason: string) => {
    if (!highest || ASSESSED_RANK[level] > ASSESSED_RANK[highest]) {
      highest = level;
      highestScore = score;
      basis = reason;
    } else if (level === highest && (highestScore === null || score > highestScore)) {
      highestScore = score;
      basis = reason;
    }
  };

  for (const row of zoneRows) {
    if (
      row.riskLevel === "CRITICAL" ||
      row.riskLevel === "HIGH" ||
      row.riskLevel === "MEDIUM" ||
      row.riskLevel === "LOW"
    ) {
      consider(
        row.riskLevel,
        row.riskScore ?? 0,
        `Based on latest CCTV assessment in ${row.camera.name}.`
      );
    }
  }

  for (const alert of cctvAlerts) {
    if (alert.status === "Resolved") continue;
    const ev = evaluateRiskFromHazard(
      "HAZARD_DETECTED",
      alert.hazardType,
      alert.severity
    );
    consider(
      ev.level,
      ev.score,
      `Active ${alert.hazardType.toLowerCase()} alert in ${alert.cameraName}.`
    );
  }

  for (const entry of imageHistory) {
    const ev = evaluateUploadedImageRisk(entry);
    consider(
      ev.level,
      ev.score,
      `Uploaded image analysis (${entry.filename}).`
    );
  }

  if (!highest) {
    return { level: "NOT ASSESSED", score: null, basis };
  }
  return { level: highest, score: highestScore, basis };
}

export function computeHazardDistribution(
  zoneRows: ZoneMatrixRow[],
  analysisMap: Record<string, CameraAnalysisState>,
  imageHistory: AnalysisHistoryEntry[]
): Array<{ name: string; count: number; fill: string }> {
  let smoke = 0;
  let fire = 0;
  let other = 0;
  let none = 0;

  // Include latest successful CCTV zone assessments (exclude Error, AWAITING, INCONCLUSIVE)
  for (const row of zoneRows) {
    const analysis = analysisMap[row.camera.id];
    if (!analysis || analysis.aiStatus !== "Completed") continue;
    if (analysis.detectionStatus === "INCONCLUSIVE") continue;

    if (analysis.detectionStatus === "NO_VISIBLE_HAZARD") {
      none += 1;
    } else if (analysis.detectionStatus === "HAZARD_DETECTED") {
      const hasFire =
        analysis.latestHazardType === "Fire" ||
        analysis.latestHazardType === "Fire & Smoke";
      const hasSmoke =
        analysis.latestHazardType === "Smoke" ||
        analysis.latestHazardType === "Fire & Smoke";
      if (hasFire) fire += 1;
      if (hasSmoke) smoke += 1;
      if (!hasFire && !hasSmoke) other += 1;
    }
  }

  // Include successfully analyzed uploaded images (exclude INCONCLUSIVE)
  for (const entry of imageHistory) {
    if (entry.analysis.overallStatus === "INCONCLUSIVE") continue;
    if (entry.analysis.overallStatus === "NO_VISIBLE_HAZARD") {
      none += 1;
    } else {
      const t = classifyUploadedImageHazardType(entry);
      if (t === "Fire & Smoke") {
        fire += 1;
        smoke += 1;
      } else if (t === "Fire") {
        fire += 1;
      } else if (t === "Smoke") {
        smoke += 1;
      } else {
        other += 1;
      }
    }
  }

  return [
    { name: "Smoke Detected", count: smoke, fill: "#f59e0b" },
    { name: "Fire Detected", count: fire, fill: "#ef4444" },
    { name: "Other Visible Hazards", count: other, fill: "#a855f7" },
    { name: "No Hazard Detected", count: none, fill: "#10b981" },
  ];
}

export function getRiskLevelBadgeClass(level: ZoneRiskLevel): string {
  switch (level) {
    case "CRITICAL":
      return "bg-red-950/90 text-red-300 border-red-500/80";
    case "HIGH":
      return "bg-orange-950/90 text-orange-300 border-orange-500/70";
    case "MEDIUM":
      return "bg-yellow-950/90 text-yellow-200 border-yellow-500/70";
    case "LOW":
      return "bg-emerald-950/90 text-emerald-300 border-emerald-500/60";
    case "CAMERA OFFLINE":
      return "bg-red-950/60 text-red-300 border-red-800/80";
    case "AI ANALYSIS UNAVAILABLE":
      return "bg-slate-800 text-amber-300 border-amber-700/70";
    case "NOT ASSESSED":
    default:
      return "bg-slate-900 text-slate-300 border-slate-700";
  }
}

export function formatShortTimestamp(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function buildTrendPointFromCCTV(
  state: CameraAnalysisState
): RiskTrendPoint | null {
  if (state.aiStatus !== "Completed" || !state.lastAnalyzedAt) return null;
  if (state.detectionStatus === "AWAITING") return null;

  const ev = evaluateRiskFromHazard(
    state.detectionStatus,
    state.latestHazardType,
    state.severity
  );

  return {
    id: `cctv-${state.cameraId}-${state.lastAnalyzedAt}`,
    timestamp: state.lastAnalyzedAt,
    label: formatShortTimestamp(state.lastAnalyzedAt),
    source: "CCTV Monitoring",
    zoneName: state.cameraName,
    cameraId: state.cameraId,
    riskScore: ev.score,
    riskLevel: ev.level,
    hazardLabel: state.latestHazardLabel,
  };
}

export function buildTrendPointFromImage(
  entry: AnalysisHistoryEntry
): RiskTrendPoint {
  const ev = evaluateUploadedImageRisk(entry);
  const type = classifyUploadedImageHazardType(entry);
  return {
    id: `img-${entry.id}`,
    timestamp: entry.analyzedAt,
    label: formatShortTimestamp(entry.analyzedAt),
    source: "AI Hazard Detection",
    zoneName: entry.zoneName?.trim() || "Uploaded Image",
    cameraId: null,
    riskScore: ev.score,
    riskLevel: ev.level,
    hazardLabel:
      entry.analysis.overallStatus === "INCONCLUSIVE"
        ? "Inconclusive"
        : type === "None"
        ? "No Hazard"
        : type,
  };
}
