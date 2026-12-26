import {
  CameraAnalysisState,
  CCTVAlert,
  CCTVAlertStatus,
  CCTVHazardType,
  EmergencyStatusLevel,
  HazardLevel,
  HighestHazardSeverity,
} from "../types";

export const DEFAULT_CCTV_INTERVAL_MS = 20_000;

export const CCTV_INTERVAL_OPTIONS = [
  { label: "15s", value: 15_000 },
  { label: "20s", value: 20_000 },
  { label: "30s", value: 30_000 },
  { label: "60s", value: 60_000 },
];

export function createInitialAnalysisState(
  cameraId: string,
  cameraName: string,
  location: string
): CameraAnalysisState {
  return {
    cameraId,
    cameraName,
    location,
    aiStatus: "Idle",
    detectionStatus: "AWAITING",
    latestHazardLabel: "Awaiting first frame scan",
    latestHazardType: "None",
    severity: "None",
    confidence: null,
    summary: "No video frame has been analyzed yet.",
    uncertaintyNote: null,
    recommendations: [],
    detections: [],
    lastFrameTime: null,
    lastFrameSignature: null,
    lastAnalyzedAt: null,
    lastError: null,
    model: null,
  };
}

export interface CapturedVideoFrame {
  frameBase64: string;
  mimeType: "image/jpeg";
  videoTimestamp: number;
  frameSignature: string;
}

/**
 * Extracts a resized JPEG frame and a compact perceptual signature from a loaded HTMLVideoElement.
 * Returns null if the video does not have a decoded frame yet.
 */
export function captureVideoFrame(video: HTMLVideoElement): CapturedVideoFrame | null {
  if (!video || video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
    return null;
  }

  const maxWidth = 640;
  const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
  const width = Math.max(1, Math.round(video.videoWidth * scale));
  const height = Math.max(1, Math.round(video.videoHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, width, height);
  const frameBase64 = canvas.toDataURL("image/jpeg", 0.78);

  // Build compact 8x8 luminance signature to skip identical/paused frames
  const sigCanvas = document.createElement("canvas");
  sigCanvas.width = 8;
  sigCanvas.height = 8;
  const sigCtx = sigCanvas.getContext("2d");
  let frameSignature = `${Math.floor(video.currentTime)}`;
  if (sigCtx) {
    sigCtx.drawImage(canvas, 0, 0, 8, 8);
    const data = sigCtx.getImageData(0, 0, 8, 8).data;
    const vals: number[] = [];
    for (let i = 0; i < data.length; i += 4) {
      // Quantize luminance to reduce tiny compression jitter noise
      const luma = Math.round((data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 16);
      vals.push(luma);
    }
    frameSignature = `${vals.join("")}`;
  }

  return {
    frameBase64,
    mimeType: "image/jpeg",
    videoTimestamp: Number.isFinite(video.currentTime) ? video.currentTime : 0,
    frameSignature,
  };
}

export function formatShortTime(iso: string | null): string {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function getDetectionSeverityBadgeClass(severity: HazardLevel | HighestHazardSeverity): string {
  switch (severity) {
    case "Critical":
      return "bg-red-950/90 text-red-300 border-red-500/70";
    case "High":
      return "bg-orange-950/90 text-orange-300 border-orange-500/70";
    case "Medium":
      return "bg-yellow-950/90 text-yellow-200 border-yellow-500/70";
    case "Low":
      return "bg-emerald-950/90 text-emerald-300 border-emerald-500/70";
    case "None":
    default:
      return "bg-slate-900 text-slate-300 border-slate-700";
  }
}

export function getAlertStatusBadgeClass(status: CCTVAlertStatus): string {
  switch (status) {
    case "Active":
      return "bg-red-950/90 text-red-300 border-red-500/60";
    case "Acknowledged":
      return "bg-amber-950/90 text-amber-300 border-amber-500/60";
    case "Resolved":
    default:
      return "bg-emerald-950/90 text-emerald-300 border-emerald-600/60";
  }
}

export function getEmergencyStatusStyle(status: EmergencyStatusLevel): {
  label: string;
  badgeClass: string;
  panelClass: string;
  dotClass: string;
  defaultSummary: string;
} {
  switch (status) {
    case "CRITICAL":
      return {
        label: "CRITICAL",
        badgeClass: "bg-red-950 text-red-300 border-red-500/80",
        panelClass: "border-red-600/80 bg-red-950/30",
        dotClass: "bg-red-500 animate-pulse",
        defaultSummary:
          "Confirmed high-priority fire hazard detected by AI frame analysis. Immediate human verification recommended.",
      };
    case "WARNING":
      return {
        label: "WARNING",
        badgeClass: "bg-amber-950 text-amber-300 border-amber-500/70",
        panelClass: "border-amber-600/70 bg-amber-950/25",
        dotClass: "bg-amber-400 animate-pulse",
        defaultSummary:
          "Potential hazard or inconclusive frame detected. Human verification required.",
      };
    case "NORMAL":
    default:
      return {
        label: "NORMAL",
        badgeClass: "bg-emerald-950 text-emerald-300 border-emerald-600/60",
        panelClass: "border-emerald-700/60 bg-emerald-950/20",
        dotClass: "bg-emerald-400",
        defaultSummary: "No active critical fire hazards detected across monitored feeds.",
      };
  }
}

export function getAdvisoryChecklistForAlerts(alerts: CCTVAlert[]): {
  heading: string;
  items: string[];
} {
  const unresolved = alerts.filter((a) => a.status !== "Resolved");
  const hasFire = unresolved.some((a) => a.hazardType === "Fire");
  const hasSmoke = unresolved.some((a) => a.hazardType === "Smoke");

  if (hasFire) {
    return {
      heading: "Advisory Fire Response Guidance",
      items: [
        "Treat the alert as urgent and request immediate on-site verification.",
        "Notify the designated facility emergency response team.",
        "Follow the facility's approved evacuation procedure.",
        "Contact the local fire emergency service if an actual fire is confirmed or suspected.",
      ],
    };
  }

  if (hasSmoke) {
    return {
      heading: "Advisory Smoke Response Guidance",
      items: [
        "Verify the affected camera feed and surrounding area.",
        "Notify the facility fire safety team.",
        "Inspect the affected zone only if it is safe to do so.",
        "Keep evacuation routes accessible and unobstructed.",
        "Follow the facility's approved emergency response procedure.",
      ],
    };
  }

  if (unresolved.length > 0) {
    return {
      heading: "Advisory Safety Verification Steps",
      items: [
        "Review the affected camera feed and confirm the observed condition.",
        "Notify the facility safety team for routine follow-up inspection.",
        "Ensure emergency exits and fire safety equipment remain clear.",
      ],
    };
  }

  return {
    heading: "Standard Monitoring Guidance",
    items: [
      "Continue routine visual monitoring of all recorded camera feeds.",
      "Review any inconclusive frame results manually when flagged.",
      "Ensure facility safety contacts and emergency procedures are accessible to staff.",
    ],
  };
}

export function getHazardTypeLabel(type: CCTVHazardType): string {
  if (type === "Fire") return "Fire";
  if (type === "Smoke") return "Smoke";
  return "Other";
}
