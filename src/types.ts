export type RiskSeverity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "SAFE";

export interface SensorData {
  id: string;
  zoneId: string;
  type: "SMOKE" | "TEMPERATURE" | "CO2_GAS" | "FLAME" | "SPRINKLER_PRESSURE";
  value: number;
  unit: string;
  status: "NORMAL" | "WARNING" | "CRITICAL";
  lastUpdated: string;
}

export interface Zone {
  id: string;
  name: string;
  location: string;
  riskScore: number; // 0 - 100
  severity: RiskSeverity;
  temperature: number; // °C
  smokePpm: number; // PPM
  coPpm: number; // PPM
  occupants: number;
  sprinklerStatus: "READY" | "ACTIVE" | "FAULT";
  fireDoorStatus: "CLOSED" | "OPEN" | "LOCKED";
  lastInspectionDate: string;
  extinguisherCount: number;
  description: string;
}

export interface DetectedHazard {
  id: string;
  category: string;
  description: string;
  location: string;
  severity: RiskSeverity;
}

export interface ThermalAnomaly {
  location: string;
  estimatedTemp: string;
  risk: string;
}

export interface ComplianceFlag {
  code: string;
  issue: string;
  recommendation: string;
}

export interface AIHazardAnalysis {
  riskScore: number;
  severity: RiskSeverity;
  hazardSummary: string;
  detectedHazards: DetectedHazard[];
  thermalAnomalies: ThermalAnomaly[];
  complianceFlags: ComplianceFlag[];
  immediateActions: string[];
  evacuationAdvice: string;
}

export interface Extinguisher {
  id: string;
  serialNumber: string;
  type: "Class A (Water/Foam)" | "Class B (CO2)" | "Class C (Dry Chemical)" | "Class D (Metal)" | "Class K (Kitchen)";
  locationZone: string;
  weightKg: number;
  pressureBar: number; // Verify against manufacturer operating range
  expiryDate: string;
  status: "OPTIMAL" | "NEEDS_SERVICE" | "EXPIRED" | "DISCHARGED";
  lastInspectedBy: string;
  lastInspectionDate: string;
  remarks?: string;
}

export interface IncidentAlert {
  id: string;
  timestamp: string;
  zoneId: string;
  zoneName: string;
  title: string;
  severity: RiskSeverity;
  message: string;
  acknowledged: boolean;
}

export interface ChatMessage {
  id: string;
  sender: "user" | "ai";
  text: string;
  timestamp: string;
}

export type CameraStatus = "Online" | "Playing" | "Paused" | "Offline";

export interface CameraFeed {
  id: string;
  name: string;
  location: string;
  filename: string;
  feedType: "Recorded Demo Feed";
  streamUrl: string;
  available?: boolean;
  sizeBytes?: number | null;
}

export interface CameraRuntimeState {
  isLoaded: boolean;
  isLoading: boolean;
  isPlaying: boolean;
  hasPlayed: boolean;
  isMuted: boolean;
  isBuffering: boolean;
  errorMessage: string | null;
  currentTime: number;
  duration: number;
  resolution: string | null;
  status: CameraStatus;
}

export type HazardOverallStatus =
  | "HAZARD_DETECTED"
  | "NO_VISIBLE_HAZARD"
  | "INCONCLUSIVE";

export type HazardLevel = "Critical" | "High" | "Medium" | "Low";

export type HighestHazardSeverity = HazardLevel | "None";

// Normalized [ymin, xmin, ymax, xmax] coordinates on 0..1000 scale
export type HazardBox2D = [number, number, number, number];

export interface AnalyzedHazardItem {
  id: string;
  name: string;
  category: string;
  severity: HazardLevel;
  confidence: number | null;
  description: string;
  location: string;
  risk: string;
  recommendations: string[];
  box2d: HazardBox2D | null;
}

export interface ImageHazardAnalysis {
  overallStatus: HazardOverallStatus;
  summary: string;
  hazardCount: number;
  highestSeverity: HighestHazardSeverity;
  uncertaintyNote: string | null;
  hazards: AnalyzedHazardItem[];
  generalRecommendations: string[];
  model?: string;
  analyzedAt?: string;
}

export interface AnalysisHistoryEntry {
  id: string;
  filename: string;
  fileSizeBytes: number;
  mimeType: string;
  facilityName: string;
  zoneName: string;
  description: string;
  thumbnailDataUrl: string;
  previewDataUrl: string;
  analyzedAt: string;
  analysis: ImageHazardAnalysis;
}

export type CCTVAIStatus = "Idle" | "Analyzing" | "Completed" | "Error";

export type CCTVDetectionStatus =
  | "AWAITING"
  | "HAZARD_DETECTED"
  | "NO_VISIBLE_HAZARD"
  | "INCONCLUSIVE";

export type CCTVHazardType = "Fire" | "Smoke" | "Other";

export type CCTVAlertStatus = "Active" | "Acknowledged" | "Resolved";

export type EmergencyStatusLevel = "NORMAL" | "WARNING" | "CRITICAL";

export interface CCTVDetectionDetail {
  id: string;
  name: string;
  category: string;
  hazardType: CCTVHazardType;
  severity: HazardLevel;
  confidence: number | null;
  description: string;
  location: string;
  risk: string;
  recommendations: string[];
  box2d: HazardBox2D | null;
}

export interface CameraAnalysisState {
  cameraId: string;
  cameraName: string;
  location: string;
  aiStatus: CCTVAIStatus;
  detectionStatus: CCTVDetectionStatus;
  latestHazardLabel: string;
  latestHazardType: CCTVHazardType | "Fire & Smoke" | "None";
  severity: HighestHazardSeverity;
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
}

export interface CCTVAlert {
  id: string;
  cameraId: string;
  cameraName: string;
  location: string;
  hazardType: CCTVHazardType;
  hazardName: string;
  severity: HazardLevel;
  confidence: number | null;
  description: string;
  recommendations: string[];
  box2d: HazardBox2D | null;
  videoTimestamp: number | null;
  detectedAt: string;
  lastSeenAt: string;
  status: CCTVAlertStatus;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  resolutionReason: string | null;
}

export interface CCTVMonitoringConfig {
  enabled: boolean;
  intervalMs: number;
}

export interface CCTVMonitoringSummary {
  camerasWithActiveHazards: number;
  totalActiveAlerts: number;
  activeSmokeFireAlerts: number;
  criticalAlerts: number;
  unacknowledgedAlerts: number;
}

export type ZoneRiskLevel =
  | "CRITICAL"
  | "HIGH"
  | "MEDIUM"
  | "LOW"
  | "NOT ASSESSED"
  | "CAMERA OFFLINE"
  | "AI ANALYSIS UNAVAILABLE";

export interface RiskTrendPoint {
  id: string;
  timestamp: string; // ISO string
  label: string; // formatted short time for X-axis
  source: "CCTV Monitoring" | "AI Hazard Detection";
  zoneName: string; // e.g., Main Corridor or Uploaded Image
  cameraId: string | null;
  riskScore: number; // 0..100 transparent rule-based score
  riskLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  hazardLabel: string;
}
