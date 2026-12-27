import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import { createServer as createViteServer } from "vite";

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const VIDEO_DIR = path.resolve(process.cwd(), "video");

interface ServerCameraConfig {
  id: string;
  name: string;
  location: string;
  filename: string;
  feedType: "Recorded Demo Feed";
}

const CCTV_CAMERAS: ServerCameraConfig[] = [
  {
    id: "CAM-01",
    name: "Main Corridor",
    location: "Block A - Floor 1 Corridor",
    filename: "Corridor.mp4",
    feedType: "Recorded Demo Feed",
  },
  {
    id: "CAM-02",
    name: "Emergency Ward",
    location: "Block A - Emergency Wing",
    filename: "Emergency_Ward.mp4",
    feedType: "Recorded Demo Feed",
  },
  {
    id: "CAM-03",
    name: "Hospital Lobby",
    location: "Main Building - Ground Floor",
    filename: "Hospital_Lobby.mp4",
    feedType: "Recorded Demo Feed",
  },
  {
    id: "CAM-04",
    name: "Parking Area",
    location: "Exterior - North Parking Lot",
    filename: "Parking.mp4",
    feedType: "Recorded Demo Feed",
  },
];

const ALLOWED_VIDEO_FILES = new Set(CCTV_CAMERAS.map((cam) => cam.filename));

// --- In-Memory CCTV AI Video Analysis & Alert Store (no database) ---
type CCTVAIStatus = "Idle" | "Analyzing" | "Completed" | "Error";
type CCTVDetectionStatus =
  | "AWAITING"
  | "HAZARD_DETECTED"
  | "NO_VISIBLE_HAZARD"
  | "INCONCLUSIVE";
type CCTVHazardType = "Fire" | "Smoke" | "Other";
type CCTVAlertStatus = "Active" | "Acknowledged" | "Resolved";
type EmergencyStatusLevel = "NORMAL" | "WARNING" | "CRITICAL";

interface CCTVDetectionDetail {
  id: string;
  name: string;
  category: string;
  hazardType: CCTVHazardType;
  severity: NormalizedSeverity;
  confidence: number | null;
  description: string;
  location: string;
  risk: string;
  recommendations: string[];
  box2d: [number, number, number, number] | null;
}

interface ServerCameraAnalysisState {
  cameraId: string;
  cameraName: string;
  location: string;
  aiStatus: CCTVAIStatus;
  detectionStatus: CCTVDetectionStatus;
  latestHazardLabel: string;
  latestHazardType: CCTVHazardType | "Fire & Smoke" | "None";
  severity: NormalizedSeverity | "None";
  confidence: number | null;
  summary: string;
  uncertaintyNote: string | null;
  recommendations: string[];
  detections: CCTVDetectionDetail[];
  lastFrameTime: number | null;
  lastFrameSignature: string | null;
  lastAnalyzedAt: string | null;
  lastError: string | null;
  model: string | null;
  inFlight: boolean;
}

interface ServerCCTVAlert {
  id: string;
  cameraId: string;
  cameraName: string;
  location: string;
  hazardType: CCTVHazardType;
  hazardName: string;
  severity: NormalizedSeverity;
  confidence: number | null;
  description: string;
  recommendations: string[];
  box2d: [number, number, number, number] | null;
  videoTimestamp: number | null;
  detectedAt: string;
  lastSeenAt: string;
  status: CCTVAlertStatus;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  resolutionReason: string | null;
}

const DEFAULT_ANALYSIS_INTERVAL_MS = 20_000;
const MIN_ANALYSIS_INTERVAL_MS = 10_000;
const MAX_ANALYSIS_INTERVAL_MS = 120_000;
const MAX_CCTV_FRAME_BYTES = 5 * 1024 * 1024;
const MAX_ALERTS_RETAINED = 100;

const cctvMonitoringConfig = {
  enabled: true,
  intervalMs: DEFAULT_ANALYSIS_INTERVAL_MS,
};

const cameraAnalysisMap = new Map<string, ServerCameraAnalysisState>();
for (const cam of CCTV_CAMERAS) {
  cameraAnalysisMap.set(cam.id, {
    cameraId: cam.id,
    cameraName: cam.name,
    location: cam.location,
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
    inFlight: false,
  });
}

let cctvAlerts: ServerCCTVAlert[] = [];
let alertSequence = 1;

function classifyHazardType(category: string, name: string): CCTVHazardType {
  const combined = `${category} ${name}`.toLowerCase();
  const hasFire = /\b(fire|flame|flames|burning|ignition|blaze|sparking|arcing)\b/.test(combined);
  const hasSmoke = /\b(smoke|haze|plume|fume|smolder)\b/.test(combined);
  if (hasFire) return "Fire";
  if (hasSmoke) return "Smoke";
  return "Other";
}

function getAdvisoryRecommendations(hazardType: CCTVHazardType): string[] {
  if (hazardType === "Fire") {
    return [
      "Treat the alert as urgent and request immediate on-site verification.",
      "Notify the designated facility emergency response team.",
      "Follow the facility's approved evacuation procedure if occupants are at risk.",
      "Contact the local fire emergency service if an actual fire is confirmed or suspected.",
    ];
  }
  if (hazardType === "Smoke") {
    return [
      "Verify the affected camera feed and surrounding area.",
      "Notify the facility fire safety team.",
      "Inspect the affected zone only if it is safe to do so.",
      "Keep evacuation routes and emergency exits accessible.",
      "Follow the facility's approved emergency response procedure.",
    ];
  }
  return [
    "Review the affected camera feed to verify the observed condition.",
    "Notify the facility safety supervisor for inspection.",
    "Ensure nearby exits and fire safety equipment remain unobstructed.",
  ];
}

function computeCCTVSummaryAndEmergencyStatus() {
  const states = Array.from(cameraAnalysisMap.values()).map(({ inFlight, ...rest }) => rest);
  const unresolvedAlerts = cctvAlerts.filter((a) => a.status !== "Resolved");
  const activeSmokeFireAlerts = unresolvedAlerts.filter(
    (a) => a.hazardType === "Fire" || a.hazardType === "Smoke"
  );
  const criticalAlerts = unresolvedAlerts.filter((a) => a.severity === "Critical");
  const camerasWithActiveHazards = new Set(unresolvedAlerts.map((a) => a.cameraId)).size;
  const hasInconclusiveOnly =
    unresolvedAlerts.length === 0 &&
    states.some((s) => s.detectionStatus === "INCONCLUSIVE");

  let emergencyStatus: EmergencyStatusLevel = "NORMAL";
  let emergencyReason = "No active fire or smoke hazards detected across monitored feeds.";

  const hasCriticalHazard = unresolvedAlerts.some(
    (a) =>
      a.severity === "Critical" ||
      (a.hazardType === "Fire" && a.severity === "High")
  );

  if (hasCriticalHazard) {
    emergencyStatus = "CRITICAL";
    emergencyReason =
      "High-priority fire or critical hazard detected by AI frame analysis. Immediate on-site verification recommended.";
  } else if (unresolvedAlerts.length > 0) {
    emergencyStatus = "WARNING";
    emergencyReason =
      "Potential hazard detected by AI frame analysis. Human verification required.";
  } else if (hasInconclusiveOnly) {
    emergencyStatus = "WARNING";
    emergencyReason =
      "One or more camera frame analyses were inconclusive and require manual visual verification.";
  }

  return {
    cameraStates: states,
    alerts: cctvAlerts,
    config: cctvMonitoringConfig,
    emergencyStatus,
    emergencyReason,
    summary: {
      camerasWithActiveHazards,
      totalActiveAlerts: unresolvedAlerts.length,
      activeSmokeFireAlerts: activeSmokeFireAlerts.length,
      criticalAlerts: criticalAlerts.length,
      unacknowledgedAlerts: cctvAlerts.filter((a) => a.status === "Active").length,
    },
  };
}

function normalizeOrigin(raw: string): string {
  return raw.trim().replace(/\/+$/, "").toLowerCase();
}

const LOCAL_DEV_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

const CONFIGURED_FRONTEND_ORIGINS = String(process.env.FRONTEND_URL || "")
  .split(",")
  .map(normalizeOrigin)
  .filter(Boolean);

const ALLOWED_CORS_ORIGINS = new Set<string>(
  process.env.NODE_ENV === "production"
    ? CONFIGURED_FRONTEND_ORIGINS
    : [...CONFIGURED_FRONTEND_ORIGINS, ...LOCAL_DEV_ORIGINS]
);

app.use((req, res, next) => {
  const originHeader = req.headers.origin;
  if (!originHeader) {
    return next();
  }

  const normalizedOrigin = normalizeOrigin(originHeader);
  const isAllowed = ALLOWED_CORS_ORIGINS.has(normalizedOrigin);

  if (isAllowed) {
    res.setHeader("Access-Control-Allow-Origin", originHeader);
    res.setHeader("Vary", "Origin");
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD"
    );
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, Range"
    );
    res.setHeader(
      "Access-Control-Expose-Headers",
      "Content-Range, Accept-Ranges, Content-Length"
    );
  }

  if (req.method === "OPTIONS") {
    return isAllowed
      ? res.sendStatus(204)
      : res.status(403).json({ success: false, error: "CORS origin not allowed" });
  }

  if (!isAllowed && req.path.startsWith("/api/")) {
    return res.status(403).json({ success: false, error: "CORS origin not allowed" });
  }

  return next();
});

app.use(express.json({ limit: "20mb" }));

// Lazy init for Gemini AI Client
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY environment variable is missing.");
  }
  return new GoogleGenAI({ apiKey });
}

const PRIMARY_GEMINI_VISION_MODEL =
  process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
const FALLBACK_GEMINI_VISION_MODELS = ["gemini-3.1-flash-lite"];
const GEMINI_REQUEST_TIMEOUT_MS = 35_000;

function redactSecrets(text: string): string {
  const apiKey = process.env.GEMINI_API_KEY;
  let safe = text.replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED]");
  if (apiKey && apiKey.length >= 8) {
    safe = safe.split(apiKey).join("[REDACTED]");
  }
  return safe;
}

function getErrorStatus(error: any): number {
  const direct = Number(error?.status || error?.statusCode || 0);
  if (direct >= 400 && direct <= 599) return direct;
  const msg = String(error?.message || "");
  const match = /"code"\s*:\s*(\d{3})/.exec(msg);
  if (match) return Number(match[1]);
  return 0;
}

function isRetryableModelError(error: any): boolean {
  const status = getErrorStatus(error);
  const msg = String(error?.message || "");
  return (
    status === 503 ||
    status === 429 ||
    status === 404 ||
    /unavailable|high demand|resource_exhausted|quota|not_found/i.test(msg)
  );
}

async function generateHazardContentWithTimeout(
  ai: GoogleGenAI,
  model: string,
  contents: any,
  systemInstruction: string
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_REQUEST_TIMEOUT_MS);
  try {
    return await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        temperature: 0.2,
        abortSignal: controller.signal,
      },
    });
  } finally {
    clearTimeout(timer);
  }
}
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

type NormalizedSeverity = "Critical" | "High" | "Medium" | "Low";
const SEVERITY_RANK: Record<NormalizedSeverity, number> = {
  Critical: 4,
  High: 3,
  Medium: 2,
  Low: 1,
};

function normalizeHazardSeverity(raw: unknown): NormalizedSeverity {
  const val = String(raw ?? "").trim().toLowerCase();
  if (val === "critical") return "Critical";
  if (val === "high") return "High";
  if (val === "medium" || val === "moderate") return "Medium";
  return "Low";
}

function normalizeLegacySeverity(
  overallStatus: "HAZARD_DETECTED" | "NO_VISIBLE_HAZARD" | "INCONCLUSIVE",
  highest: NormalizedSeverity | "None"
): "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "SAFE" {
  if (overallStatus === "NO_VISIBLE_HAZARD") return "SAFE";
  if (highest === "Critical") return "CRITICAL";
  if (highest === "High") return "HIGH";
  if (highest === "Medium") return "MEDIUM";
  if (highest === "Low") return "LOW";
  return "SAFE";
}

function sanitizeConfidence(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (raw < 0 || raw > 1) return null;
  return Math.round(raw * 1000) / 1000;
}

function sanitizeBox2D(raw: unknown): [number, number, number, number] | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const nums = raw.map((v) => (typeof v === "number" ? v : NaN));
  if (nums.some((n) => !Number.isFinite(n))) return null;
  const [ymin, xmin, ymax, xmax] = nums;
  if (ymin < 0 || xmin < 0 || ymax > 1000 || xmax > 1000) return null;
  if (ymax <= ymin || xmax <= xmin) return null;
  // Require a non-trivial region (> 1% width/height) to filter degenerate boxes
  if (ymax - ymin < 10 || xmax - xmin < 10) return null;
  return [Math.round(ymin), Math.round(xmin), Math.round(ymax), Math.round(xmax)];
}

function sanitizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean)
    .slice(0, 12);
}

function parseJsonFromGemini(rawText: string): Record<string, any> | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const fencedMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function sanitizeTextInput(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

// Health endpoint
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "FireSafe-AI Engine" });
});

// CCTV Cameras metadata endpoint
app.get("/api/cameras", async (_req, res) => {
  try {
    const cameras = await Promise.all(
      CCTV_CAMERAS.map(async (cam) => {
        const filePath = path.join(VIDEO_DIR, cam.filename);
        let available = false;
        let sizeBytes: number | null = null;

        try {
          const stats = await fs.promises.stat(filePath);
          available = stats.isFile();
          sizeBytes = stats.isFile() ? stats.size : null;
        } catch {
          available = false;
          sizeBytes = null;
        }

        return {
          id: cam.id,
          name: cam.name,
          location: cam.location,
          filename: cam.filename,
          feedType: cam.feedType,
          streamUrl: `/api/videos/${encodeURIComponent(cam.filename)}`,
          available,
          sizeBytes,
        };
      })
    );

    return res.json({ success: true, cameras });
  } catch (error: any) {
    console.error("Error listing CCTV cameras:", error);
    return res.status(500).json({
      success: false,
      error: "Failed to retrieve CCTV camera list",
    });
  }
});

// CCTV Video streaming endpoint with HTTP Range support (206 Partial Content)
app.get("/api/videos/:filename", async (req, res) => {
  try {
    const requestedFile = path.basename(req.params.filename || "");
    if (!requestedFile || requestedFile !== req.params.filename || !ALLOWED_VIDEO_FILES.has(requestedFile)) {
      return res.status(404).json({ success: false, error: "Requested CCTV video not found" });
    }

    const filePath = path.resolve(VIDEO_DIR, requestedFile);
    if (!filePath.startsWith(VIDEO_DIR + path.sep)) {
      return res.status(403).json({ success: false, error: "Access denied" });
    }

    let stats: fs.Stats;
    try {
      stats = await fs.promises.stat(filePath);
      if (!stats.isFile()) {
        return res.status(404).json({ success: false, error: "Video file is unavailable" });
      }
    } catch {
      return res.status(404).json({ success: false, error: "Video file is missing from server storage" });
    }

    const fileSize = stats.size;
    const rangeHeader = req.headers.range;

    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Content-Type", "video/mp4");
    res.setHeader("Cache-Control", "no-cache");

    if (!rangeHeader) {
      res.writeHead(200, {
        "Content-Length": fileSize,
      });

      if (req.method === "HEAD") {
        return res.end();
      }

      const stream = fs.createReadStream(filePath);
      stream.on("error", (err) => {
        console.error(`Video stream error (${requestedFile}):`, err);
        if (!res.headersSent) {
          res.status(500).json({ success: false, error: "Failed to stream video" });
        } else {
          res.destroy(err);
        }
      });
      res.on("close", () => stream.destroy());
      return stream.pipe(res);
    }

    // Parse single HTTP byte range (RFC 9110)
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match || (match[1] === "" && match[2] === "")) {
      res.setHeader("Content-Range", `bytes */${fileSize}`);
      return res.status(416).json({ success: false, error: "Malformed Range header" });
    }

    let start: number;
    let end: number;

    if (match[1] === "") {
      const suffixLength = Number(match[2]);
      if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
        res.setHeader("Content-Range", `bytes */${fileSize}`);
        return res.status(416).json({ success: false, error: "Invalid suffix Range" });
      }
      start = Math.max(fileSize - suffixLength, 0);
      end = fileSize - 1;
    } else {
      start = Number(match[1]);
      end = match[2] === "" ? fileSize - 1 : Number(match[2]);
    }

    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      end < start ||
      start >= fileSize
    ) {
      res.setHeader("Content-Range", `bytes */${fileSize}`);
      return res.status(416).json({ success: false, error: "Requested range not satisfiable" });
    }

    end = Math.min(end, fileSize - 1);
    const chunkSize = end - start + 1;

    res.writeHead(206, {
      "Content-Range": `bytes ${start}-${end}/${fileSize}`,
      "Content-Length": chunkSize,
    });

    if (req.method === "HEAD") {
      return res.end();
    }

    const stream = fs.createReadStream(filePath, { start, end });
    stream.on("error", (err) => {
      console.error(`Video range stream error (${requestedFile}):`, err);
      if (!res.headersSent) {
        res.status(500).json({ success: false, error: "Failed to stream requested video range" });
      } else {
        res.destroy(err);
      }
    });
    res.on("close", () => stream.destroy());
    return stream.pipe(res);
  } catch (error: any) {
    console.error("Unexpected video serving error:", error);
    if (!res.headersSent) {
      return res.status(500).json({ success: false, error: "Unexpected video server error" });
    }
    return res.end();
  }
});

// --- CCTV Automatic AI Monitoring & Alert Management Endpoints ---
app.get("/api/cctv/monitoring/status", (_req, res) => {
  return res.json({
    success: true,
    ...computeCCTVSummaryAndEmergencyStatus(),
  });
});

app.post("/api/cctv/monitoring/control", (req, res) => {
  const { enabled, intervalMs } = req.body || {};

  if (typeof enabled === "boolean") {
    cctvMonitoringConfig.enabled = enabled;
  }

  if (intervalMs !== undefined) {
    const parsed = Number(intervalMs);
    if (!Number.isFinite(parsed)) {
      return res.status(400).json({
        success: false,
        error: "Invalid intervalMs value. Must be a number in milliseconds.",
      });
    }
    cctvMonitoringConfig.intervalMs = Math.min(
      MAX_ANALYSIS_INTERVAL_MS,
      Math.max(MIN_ANALYSIS_INTERVAL_MS, Math.round(parsed))
    );
  }

  return res.json({
    success: true,
    ...computeCCTVSummaryAndEmergencyStatus(),
  });
});

app.post("/api/cctv/analyze-frame", async (req, res) => {
  const { cameraId, frameBase64, mimeType, videoTimestamp, frameSignature } =
    req.body || {};

  const camera = CCTV_CAMERAS.find((c) => c.id === cameraId);
  if (!camera) {
    return res.status(404).json({
      success: false,
      error: "Unknown camera ID.",
    });
  }

  const camState = cameraAnalysisMap.get(camera.id)!;

  // Prevent overlapping requests for the same camera
  if (camState.inFlight) {
    return res.status(409).json({
      success: false,
      skipped: true,
      error: `Frame analysis is already in progress for ${camera.id}.`,
    });
  }

  // Skip identical frame if already successfully analyzed
  const safeSig =
    typeof frameSignature === "string" && frameSignature.trim()
      ? frameSignature.trim().slice(0, 128)
      : null;

  if (
    safeSig &&
    camState.lastFrameSignature === safeSig &&
    camState.aiStatus === "Completed"
  ) {
    const { inFlight, ...publicState } = camState;
    return res.json({
      success: true,
      skipped: true,
      reason: "Duplicate frame skipped to avoid redundant AI analysis.",
      cameraState: publicState,
      ...computeCCTVSummaryAndEmergencyStatus(),
    });
  }

  if (!frameBase64 || typeof frameBase64 !== "string") {
    return res.status(400).json({
      success: false,
      error: "frameBase64 is required for CCTV frame analysis.",
    });
  }

  const rawMime = typeof mimeType === "string" ? mimeType.trim().toLowerCase() : "";
  const dataUrlMatch = /^data:([^;,]+);base64,([\s\S]+)$/.exec(frameBase64.trim());
  const detectedMime = rawMime || (dataUrlMatch ? dataUrlMatch[1].toLowerCase() : "");

  if (!ALLOWED_IMAGE_MIME_TYPES.has(detectedMime)) {
    return res.status(400).json({
      success: false,
      error: "Unsupported frame format. Use JPEG, PNG, or WEBP.",
    });
  }

  const cleanBase64 = (dataUrlMatch ? dataUrlMatch[2] : frameBase64).replace(
    /\s+/g,
    ""
  );
  if (!cleanBase64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleanBase64)) {
    return res.status(400).json({
      success: false,
      error: "Invalid base64 video frame payload.",
    });
  }

  const decodedBuffer = Buffer.from(cleanBase64, "base64");
  if (decodedBuffer.length === 0 || decodedBuffer.length > MAX_CCTV_FRAME_BYTES) {
    return res.status(decodedBuffer.length === 0 ? 400 : 413).json({
      success: false,
      error:
        decodedBuffer.length === 0
          ? "Extracted video frame is empty."
          : "Extracted video frame exceeds 5 MB limit.",
    });
  }

  const normalizedMime = detectedMime === "image/jpg" ? "image/jpeg" : detectedMime;
  const safeVideoTime =
    typeof videoTimestamp === "number" && Number.isFinite(videoTimestamp) && videoTimestamp >= 0
      ? Math.round(videoTimestamp * 10) / 10
      : null;

  camState.inFlight = true;
  camState.aiStatus = "Analyzing";
  camState.lastError = null;

  try {
    const ai = getGeminiClient();

    const systemInstruction = `You are FireSafe-AI analyzing a single extracted frame from a recorded hospital CCTV demo video feed.
STRICT RULES:
1. Base every finding strictly on what is visibly present in this video frame. Never invent flames, smoke, or hazards that are not visible.
2. Focus primarily on:
   - Smoke (visible smoke, dark/gray/white plumes, haze suggesting burning)
   - Fire / visible flames (open flames, glowing combustion, burning objects)
   - Other visible fire-related hazards (sparking/electrical fire damage, clearly blocked emergency exits, obstructed fire extinguishers)
3. If NO fire, smoke, or fire-related hazard is clearly visible, set "overallStatus" to "NO_VISIBLE_HAZARD" and "hazards" to [].
4. If the frame is too dark, blurry, distorted, or ambiguous to determine safely, set "overallStatus" to "INCONCLUSIVE" and explain why in "uncertaintyNote".
5. Set "confidence" (0.0 to 1.0) ONLY when meaningful; otherwise set to null.
6. Set "box2d" to [ymin, xmin, ymax, xmax] integers (0 to 1000) ONLY when clearly localized; otherwise null.
7. Return valid JSON only (no markdown).

JSON schema:
{
  "overallStatus": "HAZARD_DETECTED" | "NO_VISIBLE_HAZARD" | "INCONCLUSIVE",
  "summary": "1-2 concise factual sentences describing what is visible in the frame.",
  "uncertaintyNote": "string or null",
  "hazards": [
    {
      "name": "Short name (e.g., Smoke Detected, Visible Flames)",
      "category": "Fire Hazard" | "Smoke Hazard" | "Electrical Hazard" | "Egress Obstruction" | "Safety Equipment Issue" | "Other Safety Violation",
      "severity": "Low" | "Medium" | "High" | "Critical",
      "confidence": 0.0,
      "description": "Concise visual observation.",
      "location": "Region in the frame.",
      "risk": "Potential safety risk.",
      "recommendations": ["Advisory step."],
      "box2d": [0, 0, 0, 0]
    }
  ]
}`;

    const userPrompt = `Inspect this CCTV frame from camera ${camera.id} (${camera.name}, ${camera.location}) at video timestamp ${safeVideoTime !== null ? `${safeVideoTime}s` : "unknown"}. Identify any visible smoke, flames/fire, or fire-related safety hazards.`;

    const modelsToTry = Array.from(
      new Set([PRIMARY_GEMINI_VISION_MODEL, ...FALLBACK_GEMINI_VISION_MODELS])
    );

    let response: any = null;
    let usedModel = PRIMARY_GEMINI_VISION_MODEL;
    let lastErr: any = null;

    for (const model of modelsToTry) {
      try {
        usedModel = model;
        response = await generateHazardContentWithTimeout(
          ai,
          model,
          {
            parts: [
              { inlineData: { data: cleanBase64, mimeType: normalizedMime } },
              { text: userPrompt },
            ],
          },
          systemInstruction
        );
        break;
      } catch (err: any) {
        lastErr = err;
        if (process.env.NODE_ENV !== "production") {
          console.error(`[CCTV-AI:${camera.id}] Model "${model}" failed:`, {
            name: err?.name,
            status: getErrorStatus(err) || undefined,
            code: err?.code ?? err?.cause?.code,
            message: redactSecrets(String(err?.message || err)).slice(0, 400),
          });
        }
        if (!isRetryableModelError(err)) throw err;
      }
    }

    if (!response) {
      throw lastErr || new Error("No Gemini model responded.");
    }

    const parsed = parseJsonFromGemini(response.text || "");
    if (!parsed) {
      throw new Error("INVALID_JSON_RESPONSE");
    }

    const nowIso = new Date().toISOString();
    const rawHazards = Array.isArray(parsed.hazards) ? parsed.hazards : [];
    const detections: CCTVDetectionDetail[] = rawHazards
      .filter((h: any) => h && typeof h === "object")
      .slice(0, 10)
      .map((h: any, idx: number) => {
        const name = sanitizeTextInput(h.name, 100) || `Hazard ${idx + 1}`;
        const category = sanitizeTextInput(h.category, 80) || "Fire Safety Violation";
        const hazardType = classifyHazardType(category, name);
        const severity = normalizeHazardSeverity(h.severity);
        const confidence = sanitizeConfidence(h.confidence);
        const description =
          sanitizeTextInput(h.description, 400) || "Visual anomaly observed in frame.";
        const locationText =
          sanitizeTextInput(h.location, 120) || "Camera view area";
        const risk =
          sanitizeTextInput(h.risk, 300) || "Potential fire-safety hazard.";
        const modelRecs = sanitizeStringArray(h.recommendations);
        const recommendations =
          modelRecs.length > 0 ? modelRecs : getAdvisoryRecommendations(hazardType);
        const box2d = sanitizeBox2D(h.box2d ?? h.box_2d);

        return {
          id: `${camera.id}-det-${idx + 1}`,
          name,
          category,
          hazardType,
          severity,
          confidence,
          description,
          location: locationText,
          risk,
          recommendations,
          box2d,
        };
      });

    const rawStatus = String(parsed.overallStatus || "").trim().toUpperCase();
    let detectionStatus: CCTVDetectionStatus;
    if (rawStatus === "INCONCLUSIVE") {
      detectionStatus = "INCONCLUSIVE";
    } else if (detections.length > 0) {
      detectionStatus = "HAZARD_DETECTED";
    } else if (rawStatus === "HAZARD_DETECTED") {
      detectionStatus = "INCONCLUSIVE";
    } else {
      detectionStatus = "NO_VISIBLE_HAZARD";
    }

    const summary =
      sanitizeTextInput(parsed.summary, 400) ||
      (detectionStatus === "NO_VISIBLE_HAZARD"
        ? "NO VISIBLE HAZARD DETECTED"
        : detectionStatus === "INCONCLUSIVE"
        ? "ANALYSIS INCONCLUSIVE"
        : `${detections.length} hazard(s) detected in ${camera.name}.`);

    const uncertaintyNote =
      typeof parsed.uncertaintyNote === "string" && parsed.uncertaintyNote.trim()
        ? parsed.uncertaintyNote.trim().slice(0, 300)
        : detectionStatus === "INCONCLUSIVE"
        ? "Frame clarity was insufficient for reliable hazard detection."
        : null;

    // Update alerts based on real reassessment
    if (detectionStatus === "HAZARD_DETECTED") {
      const seenTypes = new Set(detections.map((d) => d.hazardType));

      for (const det of detections) {
        const existing = cctvAlerts.find(
          (a) =>
            a.cameraId === camera.id &&
            a.hazardType === det.hazardType &&
            a.status !== "Resolved"
        );

        if (existing) {
          existing.lastSeenAt = nowIso;
          existing.hazardName = det.name;
          existing.description = det.description;
          existing.confidence = det.confidence;
          existing.box2d = det.box2d;
          existing.videoTimestamp = safeVideoTime;
          existing.recommendations = det.recommendations;
          if (SEVERITY_RANK[det.severity] > SEVERITY_RANK[existing.severity]) {
            existing.severity = det.severity;
          }
        } else {
          const newAlert: ServerCCTVAlert = {
            id: `cctv-alert-${alertSequence++}`,
            cameraId: camera.id,
            cameraName: camera.name,
            location: camera.location,
            hazardType: det.hazardType,
            hazardName: det.name,
            severity: det.severity,
            confidence: det.confidence,
            description: det.description,
            recommendations: det.recommendations,
            box2d: det.box2d,
            videoTimestamp: safeVideoTime,
            detectedAt: nowIso,
            lastSeenAt: nowIso,
            status: "Active",
            acknowledgedAt: null,
            resolvedAt: null,
            resolutionReason: null,
          };
          cctvAlerts = [newAlert, ...cctvAlerts].slice(0, MAX_ALERTS_RETAINED);
        }
      }

      // Auto-resolve previously active alerts on this camera whose hazard type disappeared in this frame
      for (const alert of cctvAlerts) {
        if (
          alert.cameraId === camera.id &&
          alert.status !== "Resolved" &&
          !seenTypes.has(alert.hazardType)
        ) {
          alert.status = "Resolved";
          alert.resolvedAt = nowIso;
          alert.resolutionReason =
            "Subsequent frame analysis no longer detected this hazard type.";
        }
      }
    } else if (detectionStatus === "NO_VISIBLE_HAZARD") {
      // Reassessment confirmed clear frame -> resolve previously active alerts for this camera
      for (const alert of cctvAlerts) {
        if (alert.cameraId === camera.id && alert.status !== "Resolved") {
          alert.status = "Resolved";
          alert.resolvedAt = nowIso;
          alert.resolutionReason =
            "Subsequent frame analysis reported no visible hazard.";
        }
      }
    }

    // Compute camera-level headline fields
    let topSeverity: NormalizedSeverity | "None" = "None";
    let topConfidence: number | null = null;
    let latestHazardType: CCTVHazardType | "Fire & Smoke" | "None" = "None";
    let latestHazardLabel = "NO VISIBLE HAZARD DETECTED";

    if (detectionStatus === "INCONCLUSIVE") {
      latestHazardLabel = "ANALYSIS INCONCLUSIVE";
    } else if (detections.length > 0) {
      let best = detections[0];
      for (const d of detections) {
        if (SEVERITY_RANK[d.severity] > SEVERITY_RANK[best.severity]) {
          best = d;
        }
      }
      topSeverity = best.severity;
      topConfidence = best.confidence;

      const hasFire = detections.some((d) => d.hazardType === "Fire");
      const hasSmoke = detections.some((d) => d.hazardType === "Smoke");
      if (hasFire && hasSmoke) {
        latestHazardType = "Fire & Smoke";
        latestHazardLabel = "Fire & Smoke Detected";
      } else if (hasFire) {
        latestHazardType = "Fire";
        latestHazardLabel = best.name || "Fire Detected";
      } else if (hasSmoke) {
        latestHazardType = "Smoke";
        latestHazardLabel = best.name || "Smoke Detected";
      } else {
        latestHazardType = "Other";
        latestHazardLabel = best.name;
      }
    }

    const recommendations = Array.from(
      new Set(detections.flatMap((d) => d.recommendations))
    ).slice(0, 6);

    camState.aiStatus = "Completed";
    camState.detectionStatus = detectionStatus;
    camState.latestHazardLabel = latestHazardLabel;
    camState.latestHazardType = latestHazardType;
    camState.severity = topSeverity;
    camState.confidence = topConfidence;
    camState.summary = summary;
    camState.uncertaintyNote = uncertaintyNote;
    camState.recommendations = recommendations;
    camState.detections = detections;
    camState.lastFrameTime = safeVideoTime;
    camState.lastFrameSignature = safeSig;
    camState.lastAnalyzedAt = nowIso;
    camState.lastError = null;
    camState.model = usedModel;

    const { inFlight, ...publicState } = camState;
    return res.json({
      success: true,
      skipped: false,
      cameraState: publicState,
      ...computeCCTVSummaryAndEmergencyStatus(),
    });
  } catch (error: any) {
    const rawMsg = redactSecrets(String(error?.message || error || ""));
    const statusCode = getErrorStatus(error);
    let friendly = "Frame analysis failed. Video playback continues normally.";
    let httpStatus = 500;

    if (rawMsg.includes("GEMINI_API_KEY")) {
      httpStatus = 503;
      friendly = "Gemini API key is not configured on the server.";
    } else if (rawMsg === "INVALID_JSON_RESPONSE") {
      httpStatus = 502;
      friendly = "Gemini returned an invalid JSON response for this frame.";
    } else if (error?.name === "AbortError" || /aborted|timeout/i.test(rawMsg)) {
      httpStatus = 504;
      friendly = "Frame analysis timed out. Will retry on next interval.";
    } else if (statusCode === 429 || /quota|rate limit|resource_exhausted/i.test(rawMsg)) {
      httpStatus = 429;
      friendly = "Gemini API rate limit or quota reached. Pausing until next retry.";
    } else if (statusCode === 503 || /unavailable|high demand|overloaded/i.test(rawMsg)) {
      httpStatus = 503;
      friendly = "Gemini AI is temporarily under high demand. Will retry automatically.";
    } else if (statusCode === 401 || statusCode === 403 || /api_key_invalid/i.test(rawMsg)) {
      httpStatus = 502;
      friendly = "Gemini API authentication failed. Verify GEMINI_API_KEY.";
    } else if (/fetch failed|enotfound|econnreset|etimedout/i.test(rawMsg)) {
      httpStatus = 502;
      friendly = "Network error reaching Gemini API. Playback unaffected.";
    }

    camState.aiStatus = "Error";
    camState.lastError = friendly;
    camState.lastAnalyzedAt = new Date().toISOString();
    // Never create fake alerts on analysis failure!

    const { inFlight, ...publicState } = camState;
    return res.status(httpStatus).json({
      success: false,
      error: friendly,
      cameraState: publicState,
      ...computeCCTVSummaryAndEmergencyStatus(),
    });
  } finally {
    camState.inFlight = false;
  }
});

app.post("/api/cctv/alerts/:id/acknowledge", (req, res) => {
  const alert = cctvAlerts.find((a) => a.id === req.params.id);
  if (!alert) {
    return res.status(404).json({ success: false, error: "Alert not found." });
  }
  if (alert.status === "Resolved") {
    return res.status(400).json({
      success: false,
      error: "Resolved alerts cannot be acknowledged.",
    });
  }
  alert.status = "Acknowledged";
  alert.acknowledgedAt = new Date().toISOString();

  return res.json({
    success: true,
    alert,
    ...computeCCTVSummaryAndEmergencyStatus(),
  });
});

app.post("/api/cctv/alerts/:id/resolve", (req, res) => {
  const alert = cctvAlerts.find((a) => a.id === req.params.id);
  if (!alert) {
    return res.status(404).json({ success: false, error: "Alert not found." });
  }
  const reason = sanitizeTextInput(req.body?.reason, 300);
  alert.status = "Resolved";
  alert.resolvedAt = new Date().toISOString();
  alert.resolutionReason = reason || "Manually marked as resolved by operator.";

  return res.json({
    success: true,
    alert,
    ...computeCCTVSummaryAndEmergencyStatus(),
  });
});

app.delete("/api/cctv/alerts/resolved", (_req, res) => {
  cctvAlerts = cctvAlerts.filter((a) => a.status !== "Resolved");
  return res.json({
    success: true,
    ...computeCCTVSummaryAndEmergencyStatus(),
  });
});

// AI Visual Fire & Safety Hazard Analysis Endpoint
app.post("/api/gemini/analyze-fire-hazard", async (req, res) => {
  try {
    const {
      imageBase64,
      mimeType,
      facilityName,
      zoneName,
      description,
      notes,
    } = req.body || {};

    if (!imageBase64 || typeof imageBase64 !== "string") {
      return res.status(400).json({
        success: false,
        error: "An image is required for AI hazard analysis.",
      });
    }

    const rawMime =
      typeof mimeType === "string" ? mimeType.trim().toLowerCase() : "";
    const dataUrlMatch = /^data:([^;,]+);base64,([\s\S]+)$/.exec(
      imageBase64.trim()
    );
    const detectedMime = rawMime || (dataUrlMatch ? dataUrlMatch[1].toLowerCase() : "");

    if (!ALLOWED_IMAGE_MIME_TYPES.has(detectedMime)) {
      return res.status(400).json({
        success: false,
        error: "Unsupported image format. Please upload a JPG, JPEG, PNG, or WEBP image.",
      });
    }

    const cleanBase64 = (dataUrlMatch ? dataUrlMatch[2] : imageBase64).replace(
      /\s+/g,
      ""
    );

    if (!cleanBase64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleanBase64)) {
      return res.status(400).json({
        success: false,
        error: "Invalid base64 image payload.",
      });
    }

    const decodedBuffer = Buffer.from(cleanBase64, "base64");
    if (decodedBuffer.length === 0) {
      return res.status(400).json({
        success: false,
        error: "Uploaded image payload is empty.",
      });
    }
    if (decodedBuffer.length > MAX_IMAGE_BYTES) {
      return res.status(413).json({
        success: false,
        error: "Image exceeds the 10 MB maximum allowed file size.",
      });
    }

    const normalizedMime = detectedMime === "image/jpg" ? "image/jpeg" : detectedMime;
    const safeFacility = sanitizeTextInput(facilityName, 160);
    const safeZone = sanitizeTextInput(zoneName, 160);
    const safeDescription = sanitizeTextInput(description || notes, 800);

    const ai = getGeminiClient();

    const systemInstruction = `You are FireSafe-AI, an objective fire safety inspector analyzing a single uploaded facility photograph.
STRICT RULES:
1. Base every finding strictly on what is visibly present in the image. Never invent hazards, flames, smoke, temperatures, or compliance failures that are not visible.
2. Check for: visible flames/fire, smoke/haze plumes, electrical hazards (exposed wiring, sparks, scorching, overloaded panels), blocked emergency exits/egress paths, blocked or obstructed fire extinguishers/safety equipment, and other visible fire safety violations.
3. If NO fire-related hazard is clearly visible, set "overallStatus" to "NO_VISIBLE_HAZARD", "hazardCount" to 0, "hazards" to [], and state clearly in "summary" that no visible fire hazard was identified.
4. If the image is blurry, too dark, obstructed, low-resolution, or ambiguous to assess reliably, set "overallStatus" to "INCONCLUSIVE" and explain why in "uncertaintyNote".
5. Set "confidence" on each hazard to a decimal between 0.0 and 1.0 representing your visual certainty ONLY if meaningful; otherwise set "confidence" to null.
6. Set "box2d" on a hazard to [ymin, xmin, ymax, xmax] normalized integers from 0 to 1000 ONLY when the hazard region is clearly and precisely localized in the image; otherwise set "box2d" to null.
7. Never include markdown outside the JSON object.

Return valid JSON matching this exact structure:
{
  "overallStatus": "HAZARD_DETECTED" | "NO_VISIBLE_HAZARD" | "INCONCLUSIVE",
  "summary": "2-3 factual sentences describing what is visible.",
  "uncertaintyNote": "string explaining visual limitations, or null if image is clear",
  "hazards": [
    {
      "name": "Short hazard name (e.g., Visible Smoke)",
      "category": "Fire Hazard" | "Smoke Hazard" | "Electrical Hazard" | "Egress Obstruction" | "Safety Equipment Issue" | "Other Safety Violation",
      "severity": "Critical" | "High" | "Medium" | "Low",
      "confidence": 0.0,
      "description": "Factual description of what is visible in the image.",
      "location": "Specific visual location in the image (e.g., center-right corridor doorway).",
      "risk": "Potential safety risk if unaddressed.",
      "recommendations": ["Specific, actionable preventive step."],
      "box2d": [0, 0, 0, 0]
    }
  ],
  "generalRecommendations": ["Practical facility recommendations tied strictly to the observed scene."]
}`;

    const contextLines: string[] = [];
    if (safeFacility) contextLines.push(`Facility / Building: ${safeFacility}`);
    if (safeZone) contextLines.push(`Location / Zone: ${safeZone}`);
    if (safeDescription) contextLines.push(`User notes: ${safeDescription}`);

    const userPrompt =
      contextLines.length > 0
        ? `Analyze this uploaded facility image for visible fire-related safety hazards.\n${contextLines.join("\n")}`
        : "Analyze this uploaded facility image for visible fire-related safety hazards.";

    const modelsToTry = Array.from(
      new Set([PRIMARY_GEMINI_VISION_MODEL, ...FALLBACK_GEMINI_VISION_MODELS])
    );

    let response: any = null;
    let usedModel = PRIMARY_GEMINI_VISION_MODEL;
    let lastModelError: any = null;

    for (const model of modelsToTry) {
      try {
        usedModel = model;
        response = await generateHazardContentWithTimeout(
          ai,
          model,
          {
            parts: [
              {
                inlineData: {
                  data: cleanBase64,
                  mimeType: normalizedMime,
                },
              },
              { text: userPrompt },
            ],
          },
          systemInstruction
        );
        break;
      } catch (err: any) {
        lastModelError = err;
        if (process.env.NODE_ENV !== "production") {
          console.error(`[FireHazard] Gemini model "${model}" failed:`, {
            name: err?.name,
            status: getErrorStatus(err) || undefined,
            code: err?.code ?? err?.cause?.code,
            cause: err?.cause?.message,
            message: redactSecrets(String(err?.message || err)).slice(0, 600),
          });
        }
        // Only try the next real Gemini model for model-specific availability/quota errors
        if (!isRetryableModelError(err)) {
          throw err;
        }
      }
    }

    if (!response) {
      throw lastModelError || new Error("No Gemini vision model returned a response.");
    }

    const parsed = parseJsonFromGemini(response.text || "");
    if (!parsed) {
      return res.status(502).json({
        success: false,
        error: "Gemini AI returned an invalid JSON response. Please retry the analysis.",
      });
    }

    const rawHazards = Array.isArray(parsed.hazards) ? parsed.hazards : [];
    const hazards = rawHazards
      .filter((h: any) => h && typeof h === "object")
      .slice(0, 15)
      .map((h: any, idx: number) => {
        const name = sanitizeTextInput(h.name, 120) || `Observed Hazard ${idx + 1}`;
        const category = sanitizeTextInput(h.category, 80) || "Fire Safety Violation";
        const severity = normalizeHazardSeverity(h.severity);
        const confidence = sanitizeConfidence(h.confidence);
        const descriptionText =
          sanitizeTextInput(h.description, 600) || "No visual detail provided.";
        const locationText =
          sanitizeTextInput(h.location, 160) || "Unspecified area in image";
        const riskText =
          sanitizeTextInput(h.risk, 400) || "Potential fire or life-safety risk.";
        const recommendations = sanitizeStringArray(h.recommendations);
        const box2d = sanitizeBox2D(h.box2d ?? h.box_2d);

        return {
          id: `hazard-${idx + 1}`,
          name,
          category,
          severity,
          confidence,
          description: descriptionText,
          location: locationText,
          risk: riskText,
          recommendations,
          box2d,
        };
      });

    const rawStatus = String(parsed.overallStatus || "").trim().toUpperCase();
    let overallStatus: "HAZARD_DETECTED" | "NO_VISIBLE_HAZARD" | "INCONCLUSIVE";
    if (rawStatus === "INCONCLUSIVE") {
      overallStatus = "INCONCLUSIVE";
    } else if (rawStatus === "NO_VISIBLE_HAZARD" && hazards.length === 0) {
      overallStatus = "NO_VISIBLE_HAZARD";
    } else if (hazards.length > 0) {
      overallStatus = "HAZARD_DETECTED";
    } else if (rawStatus === "HAZARD_DETECTED") {
      // Model flagged hazard status without listing any specific hazard
      overallStatus = "INCONCLUSIVE";
    } else {
      overallStatus = "NO_VISIBLE_HAZARD";
    }

    let highestSeverity: NormalizedSeverity | "None" = "None";
    let highestRank = 0;
    for (const h of hazards) {
      const rank = SEVERITY_RANK[h.severity];
      if (rank > highestRank) {
        highestRank = rank;
        highestSeverity = h.severity;
      }
    }

    const summary =
      sanitizeTextInput(parsed.summary, 800) ||
      (overallStatus === "NO_VISIBLE_HAZARD"
        ? "No visible fire, smoke, or obvious fire-safety hazards were identified in the uploaded image."
        : overallStatus === "INCONCLUSIVE"
        ? "The image analysis is inconclusive based on the available visual clarity."
        : `${hazards.length} potential fire-safety hazard(s) observed in the uploaded image.`);

    const uncertaintyNote =
      typeof parsed.uncertaintyNote === "string" && parsed.uncertaintyNote.trim()
        ? parsed.uncertaintyNote.trim().slice(0, 500)
        : overallStatus === "INCONCLUSIVE"
        ? "Visual clarity or context was insufficient for a definitive fire-safety determination."
        : null;

    const generalRecommendations = sanitizeStringArray(parsed.generalRecommendations);

    // Derive legacy fields strictly from actual parsed hazards (no fake values)
    const legacySeverity = normalizeLegacySeverity(overallStatus, highestSeverity);
    const derivedRiskScore =
      overallStatus === "NO_VISIBLE_HAZARD"
        ? 0
        : highestSeverity === "Critical"
        ? 90
        : highestSeverity === "High"
        ? 75
        : highestSeverity === "Medium"
        ? 50
        : highestSeverity === "Low"
        ? 25
        : 0;

    const immediateActions =
      generalRecommendations.length > 0
        ? generalRecommendations
        : Array.from(
            new Set(hazards.flatMap((h) => h.recommendations))
          ).slice(0, 8);

    const analysis = {
      overallStatus,
      summary,
      hazardCount: hazards.length,
      highestSeverity,
      uncertaintyNote,
      hazards,
      generalRecommendations,
      model: usedModel,
      analyzedAt: new Date().toISOString(),
      // Backward-compatible fields for VideoDetector.tsx
      riskScore: derivedRiskScore,
      severity: legacySeverity,
      hazardSummary: summary,
      detectedHazards: hazards.map((h) => ({
        id: h.id,
        category: h.category,
        description: h.description,
        location: h.location,
        severity: h.severity.toUpperCase(),
      })),
      thermalAnomalies: [],
      complianceFlags: [],
      immediateActions,
      evacuationAdvice: uncertaintyNote || "",
    };

    return res.json({ success: true, analysis });
  } catch (error: any) {
    const rawMsg = redactSecrets(String(error?.message || error || ""));
    const statusCode = getErrorStatus(error);
    const causeCode = String(error?.cause?.code || error?.code || "");

    if (process.env.NODE_ENV !== "production") {
      console.error("[FireHazard] Analysis failed:", {
        name: error?.name,
        status: statusCode || undefined,
        code: causeCode || undefined,
        message: rawMsg.slice(0, 600),
      });
    } else {
      console.error("[FireHazard] Analysis failed:", statusCode || error?.name || "error");
    }

    if (rawMsg.includes("GEMINI_API_KEY")) {
      return res.status(503).json({
        success: false,
        error: "Gemini API key is not configured on the server. Set GEMINI_API_KEY in .env and restart the server.",
      });
    }
    if (error?.name === "AbortError" || /aborted|timeout/i.test(rawMsg)) {
      return res.status(504).json({
        success: false,
        error: "Gemini AI analysis timed out. Try a smaller or compressed image and retry.",
      });
    }
    if (statusCode === 401 || statusCode === 403 || /api_key_invalid|permission denied|unauthenticated/i.test(rawMsg)) {
      return res.status(502).json({
        success: false,
        error: "Gemini API authentication failed. Verify that GEMINI_API_KEY in .env is valid and has access enabled.",
      });
    }
    if (statusCode === 404 || /not_found|no longer available|not supported for generatecontent/i.test(rawMsg)) {
      return res.status(502).json({
        success: false,
        error: `The configured Gemini model (${PRIMARY_GEMINI_VISION_MODEL}) is unavailable or unsupported for this API key.`,
      });
    }
    if (statusCode === 429 || /quota|rate limit|resource_exhausted/i.test(rawMsg)) {
      return res.status(429).json({
        success: false,
        error: "Gemini API quota or rate limit exceeded. Wait briefly or check your Gemini API plan and billing limits.",
      });
    }
    if (statusCode === 503 || /unavailable|high demand|overloaded/i.test(rawMsg)) {
      return res.status(503).json({
        success: false,
        error: "Gemini AI is temporarily experiencing high demand. Please retry in a moment.",
      });
    }
    if (/invalid argument|unable to process input image|unsupported mime/i.test(rawMsg) || statusCode === 400) {
      return res.status(400).json({
        success: false,
        error: "Gemini AI rejected the uploaded image data. Please try a different JPG, PNG, or WEBP image.",
      });
    }
    if (/fetch failed|enotfound|econnrefused|econnreset|etimedout|network/i.test(rawMsg) || /ENOTFOUND|ECONNRESET|ETIMEDOUT|ECONNREFUSED/.test(causeCode)) {
      return res.status(502).json({
        success: false,
        error: "Could not reach the Gemini API service due to a network error. Check your internet connection and retry.",
      });
    }

    return res.status(500).json({
      success: false,
      error: "Unexpected server error while analyzing the image with Gemini AI. Check the server terminal for details.",
    });
  }
});

// Fire Safety AI Assistant Chat Endpoint
app.post("/api/gemini/chat", async (req, res) => {
  try {
    const { message, history } = req.body || {};
    const userMessage = sanitizeTextInput(message, 2000);

    if (!userMessage) {
      return res.status(400).json({
        success: false,
        error: "Please enter a question before sending.",
      });
    }

    const ai = getGeminiClient();

    const systemInstruction = `You are FireSafe AI Assistant, an authoritative expert on fire safety engineering, NFPA codes, OSHA standards, industrial hazard mitigation, fire extinguisher operation (PASS method), building evacuation SOPs, and emergency response.
Keep your answers clear, actionable, structured, and easy to read with bullet points where appropriate. Always prioritize life safety in emergency situations.`;

    // Build single-request multi-turn conversation history without wasting extra API calls
    const contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> = [];
    if (Array.isArray(history) && history.length > 0) {
      for (const item of history.slice(-12)) {
        if (item && typeof item === "object") {
          const userTurn = sanitizeTextInput(item.user ?? (item.sender === "user" ? item.text : ""), 1500);
          const aiTurn = sanitizeTextInput(item.model ?? (item.sender === "ai" ? item.text : ""), 1500);
          if (userTurn) {
            contents.push({ role: "user", parts: [{ text: userTurn }] });
          } else if (aiTurn && contents.length > 0) {
            contents.push({ role: "model", parts: [{ text: aiTurn }] });
          }
        }
      }
    }
    contents.push({ role: "user", parts: [{ text: userMessage }] });

    const modelsToTry = Array.from(
      new Set([PRIMARY_GEMINI_VISION_MODEL, ...FALLBACK_GEMINI_VISION_MODELS])
    );

    let response: any = null;
    let usedModel = PRIMARY_GEMINI_VISION_MODEL;
    let lastError: any = null;

    for (const model of modelsToTry) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), GEMINI_REQUEST_TIMEOUT_MS);
      try {
        usedModel = model;
        response = await ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            abortSignal: controller.signal,
          },
        });
        break;
      } catch (err: any) {
        lastError = err;
        if (process.env.NODE_ENV !== "production") {
          console.error(`[FireSafeChat] Model "${model}" failed:`, {
            name: err?.name,
            status: getErrorStatus(err) || undefined,
            code: err?.code ?? err?.cause?.code,
            message: redactSecrets(String(err?.message || err)).slice(0, 400),
          });
        }
        if (!isRetryableModelError(err)) {
          throw err;
        }
      } finally {
        clearTimeout(timer);
      }
    }

    if (!response) {
      throw lastError || new Error("No Gemini model responded.");
    }

    const replyText = typeof response.text === "string" ? response.text.trim() : "";
    if (!replyText) {
      return res.status(502).json({
        success: false,
        error: "Gemini AI returned an empty response. Please try rephrasing your question.",
      });
    }

    return res.json({ success: true, text: replyText, model: usedModel });
  } catch (error: any) {
    const rawMsg = redactSecrets(String(error?.message || error || ""));
    const statusCode = getErrorStatus(error);
    const causeCode = String(error?.cause?.code || error?.code || "");

    if (process.env.NODE_ENV !== "production") {
      console.error("[FireSafeChat] Request failed:", {
        name: error?.name,
        status: statusCode || undefined,
        code: causeCode || undefined,
        message: rawMsg.slice(0, 400),
      });
    } else {
      console.error("[FireSafeChat] Request failed:", statusCode || error?.name || "error");
    }

    if (rawMsg.includes("GEMINI_API_KEY")) {
      return res.status(503).json({
        success: false,
        error: "Gemini API key is not configured on the server. Set GEMINI_API_KEY in .env and restart the server.",
      });
    }
    if (error?.name === "AbortError" || /aborted|timeout/i.test(rawMsg)) {
      return res.status(504).json({
        success: false,
        error: "The AI assistant timed out waiting for Gemini. Please try again.",
      });
    }
    if (statusCode === 401 || statusCode === 403 || /api_key_invalid|permission denied|unauthenticated/i.test(rawMsg)) {
      return res.status(502).json({
        success: false,
        error: "Gemini API authentication failed. Verify GEMINI_API_KEY in .env.",
      });
    }
    if (statusCode === 404 || /not_found|no longer available/i.test(rawMsg)) {
      return res.status(502).json({
        success: false,
        error: `The configured Gemini model (${PRIMARY_GEMINI_VISION_MODEL}) is unavailable for this API key.`,
      });
    }
    if (statusCode === 429 || /quota|rate limit|resource_exhausted/i.test(rawMsg)) {
      return res.status(429).json({
        success: false,
        error: "Gemini API quota or rate limit exceeded. Please wait briefly and try again.",
      });
    }
    if (statusCode === 503 || /unavailable|high demand|overloaded/i.test(rawMsg)) {
      return res.status(503).json({
        success: false,
        error: "Gemini AI is temporarily experiencing high demand. Please retry in a moment.",
      });
    }
    if (/fetch failed|enotfound|econnrefused|econnreset|etimedout/i.test(rawMsg) || /ENOTFOUND|ECONNRESET|ETIMEDOUT|ECONNREFUSED/.test(causeCode)) {
      return res.status(502).json({
        success: false,
        error: "Could not reach the Gemini API service due to a network error.",
      });
    }

    return res.status(500).json({
      success: false,
      error: "Unexpected server error while communicating with Ignis AI Assistant.",
    });
  }
});

// Return JSON 404 for unknown API endpoints instead of SPA index.html
app.use("/api", (_req, res) => {
  res.status(404).json({ success: false, error: "API endpoint not found" });
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`FireSafe-AI Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
