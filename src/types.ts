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
  pressureBar: number; // Normal is ~13-15 bar
  expiryDate: string;
  status: "OPTIMAL" | "NEEDS_SERVICE" | "EXPIRED" | "DISCHARGED";
  lastInspectedBy: string;
  lastInspectionDate: string;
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
