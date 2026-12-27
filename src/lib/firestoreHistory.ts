import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db, ensureAnonymousAuth, isFirebaseConfigured } from "./firebase";
import { AnalyzedHazardItem, CCTVAlert, HazardLevel } from "../types";

export const DETECTIONS_COLLECTION = "detections";
export const EVACUATION_HISTORY_COLLECTION = "evacuationHistory";

export type FirestoreDetectionType = "Fire" | "Smoke" | "Unknown Hazard";
export type FirestoreDetectionSource = "CCTV" | "Uploaded Image";
export type FirestoreEvacuationTrigger = "Fire" | "Smoke" | "Manual";
export type FirestoreEvacuationStatus = "Generated" | "Updated" | "Cancelled";

export interface DetectionRecordInput {
  detectionId: string;
  cameraId: string | null;
  zoneName: string;
  detectionType: FirestoreDetectionType;
  confidence: number | null;
  severity: HazardLevel;
  source: FirestoreDetectionSource;
}

export interface EvacuationRecordInput {
  evacuationId: string;
  trigger: FirestoreEvacuationTrigger;
  affectedZone: string;
  route: string;
  exitPoint: string;
  assemblyPoint: string;
  status: FirestoreEvacuationStatus;
}

// Track saved keys within the current session to prevent duplicate Firestore writes
const savedDetectionIds = new Set<string>();
const savedEvacuationIds = new Set<string>();

function mapHazardTypeToDetectionType(
  rawType: string,
  name = "",
  category = ""
): FirestoreDetectionType {
  const combined = `${rawType} ${name} ${category}`.toLowerCase();
  if (/\b(fire|flame|flames|burning|ignition|blaze|sparking|arcing)\b/.test(combined)) {
    return "Fire";
  }
  if (/\b(smoke|haze|plume|fume|smolder)\b/.test(combined)) {
    return "Smoke";
  }
  return "Unknown Hazard";
}

function sanitizeConfidence(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < 0 || value > 1) return null;
  return Math.round(value * 1000) / 1000;
}

/**
 * Saves a single genuine AI hazard detection to `detections`.
 * Uses setDoc(doc(db, 'detections', detectionId)) for natural idempotency.
 */
export async function saveDetectionRecord(
  input: DetectionRecordInput
): Promise<boolean> {
  if (!isFirebaseConfigured) return false;
  if (!input.detectionId || savedDetectionIds.has(input.detectionId)) return false;

  const user = await ensureAnonymousAuth();
  if (!user) return false;

  savedDetectionIds.add(input.detectionId);
  try {
    await setDoc(doc(db, DETECTIONS_COLLECTION, input.detectionId), {
      detectionId: input.detectionId,
      cameraId: input.cameraId ?? null,
      zoneName: input.zoneName.trim() || "Unspecified Zone",
      detectionType: input.detectionType,
      confidence: sanitizeConfidence(input.confidence),
      severity: input.severity,
      source: input.source,
      timestamp: serverTimestamp(),
      createdBy: user.uid,
    });
    return true;
  } catch (error: any) {
    savedDetectionIds.delete(input.detectionId);
    console.warn(
      "[Firestore] Failed to save detection record:",
      error?.code || error?.message || error
    );
    return false;
  }
}

/**
 * Saves an active genuine CCTV alert to `detections` (source: "CCTV").
 */
export async function saveCCTVAlertDetection(alert: CCTVAlert): Promise<boolean> {
  if (alert.status === "Resolved") return false;
  const detectionType = mapHazardTypeToDetectionType(
    alert.hazardType,
    alert.hazardName
  );
  return saveDetectionRecord({
    detectionId: `cctv-${alert.id}`,
    cameraId: alert.cameraId || null,
    zoneName: alert.cameraName || alert.location || "Unspecified Zone",
    detectionType,
    confidence: alert.confidence,
    severity: alert.severity,
    source: "CCTV",
  });
}

/**
 * Saves a genuine hazard item returned from AI Hazard Detection image upload (source: "Uploaded Image").
 */
export async function saveUploadedImageHazardDetection(
  analysisKey: string,
  hazard: AnalyzedHazardItem,
  zoneName: string
): Promise<boolean> {
  const detectionType = mapHazardTypeToDetectionType(
    hazard.category,
    hazard.name
  );
  return saveDetectionRecord({
    detectionId: `img-${analysisKey}-${hazard.id}`,
    cameraId: null,
    zoneName: zoneName.trim() || hazard.location?.trim() || "Uploaded Image",
    detectionType,
    confidence: hazard.confidence,
    severity: hazard.severity,
    source: "Uploaded Image",
  });
}

/**
 * Saves an evacuation route record to `evacuationHistory`.
 */
export async function saveEvacuationHistoryRecord(
  input: EvacuationRecordInput
): Promise<boolean> {
  if (!isFirebaseConfigured) return false;
  if (!input.evacuationId || savedEvacuationIds.has(input.evacuationId)) return false;

  const user = await ensureAnonymousAuth();
  if (!user) return false;

  savedEvacuationIds.add(input.evacuationId);
  try {
    await setDoc(doc(db, EVACUATION_HISTORY_COLLECTION, input.evacuationId), {
      evacuationId: input.evacuationId,
      trigger: input.trigger,
      affectedZone: input.affectedZone.trim() || "Unspecified Zone",
      route: input.route.trim() || "Not Available",
      exitPoint: input.exitPoint.trim() || "Not Available",
      assemblyPoint: input.assemblyPoint.trim() || "Outdoor Assembly Point",
      status: input.status,
      timestamp: serverTimestamp(),
      createdBy: user.uid,
    });
    return true;
  } catch (error: any) {
    savedEvacuationIds.delete(input.evacuationId);
    console.warn(
      "[Firestore] Failed to save evacuation history record:",
      error?.code || error?.message || error
    );
    return false;
  }
}
