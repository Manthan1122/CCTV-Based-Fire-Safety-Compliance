import { CCTVAlert, HazardLevel } from "../types";

/**
 * Central WhatsApp emergency contact configuration.
 * Update here or override via VITE_WHATSAPP_ALERT_NUMBER in .env.
 */
export const DEFAULT_WHATSAPP_RECIPIENT = "+91 7498492601";
export const DEFAULT_FACILITY_NAME = "FireSafe AI Monitored Facility";

const SEVERITY_PRIORITY: Record<HazardLevel, number> = {
  Critical: 4,
  High: 3,
  Medium: 2,
  Low: 1,
};

/**
 * Normalizes a phone number into digits-only international format (no spaces or +).
 */
export function normalizeWhatsAppNumber(raw: string): string {
  return String(raw || "").replace(/\D/g, "");
}

export function getConfiguredWhatsAppNumber(): string {
  const envNumber =
    typeof import.meta !== "undefined" && import.meta.env?.VITE_WHATSAPP_ALERT_NUMBER
      ? String(import.meta.env.VITE_WHATSAPP_ALERT_NUMBER)
      : "";
  const chosen = envNumber.trim() || DEFAULT_WHATSAPP_RECIPIENT;
  return normalizeWhatsAppNumber(chosen);
}

export function getConfiguredFacilityName(): string {
  const envFacility =
    typeof import.meta !== "undefined" && import.meta.env?.VITE_FACILITY_NAME
      ? String(import.meta.env.VITE_FACILITY_NAME).trim()
      : "";
  return envFacility || DEFAULT_FACILITY_NAME;
}

export function getWhatsAppContactLabel(): string {
  return "Configured Emergency Contact";
}

function formatAlertTimestamp(iso: string | null | undefined): string {
  if (!iso) return "Not Available";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatHazardLabel(alert: CCTVAlert): string {
  if (alert.hazardName && alert.hazardName.trim()) {
    return alert.hazardName.trim();
  }
  if (alert.hazardType === "Fire") return "Fire Detected";
  if (alert.hazardType === "Smoke") return "Smoke Detected";
  return "Hazard Detected";
}

/**
 * Returns all unresolved AI hazard alerts (Active and Acknowledged, excluding Resolved),
 * sorted with unacknowledged Active alerts first, then severity (Critical -> Low),
 * then latest detection timestamp.
 */
export function getSortedActiveAlerts(alerts: CCTVAlert[]): CCTVAlert[] {
  return alerts
    .filter((a) => a.status !== "Resolved")
    .sort((a, b) => {
      const aActiveRank = a.status === "Active" ? 1 : 0;
      const bActiveRank = b.status === "Active" ? 1 : 0;
      if (bActiveRank !== aActiveRank) return bActiveRank - aActiveRank;

      const sevDiff =
        (SEVERITY_PRIORITY[b.severity] || 0) - (SEVERITY_PRIORITY[a.severity] || 0);
      if (sevDiff !== 0) return sevDiff;
      const tA = new Date(a.lastSeenAt || a.detectedAt).getTime() || 0;
      const tB = new Date(b.lastSeenAt || b.detectedAt).getTime() || 0;
      return tB - tA;
    });
}

export function buildSingleIncidentMessage(
  alert: CCTVAlert,
  facilityName = getConfiguredFacilityName()
): string {
  const lines: string[] = [
    "🚨 FIRESAFE AI – EMERGENCY ALERT",
    "",
    `Facility: ${facilityName || "Not Available"}`,
    `Camera: ${alert.cameraName || "Not Available"}`,
    `Camera ID: ${alert.cameraId || "Not Available"}`,
    `Location: ${alert.location || "Not Available"}`,
    `Hazard: ${formatHazardLabel(alert)}`,
    `Severity: ${alert.severity || "Not Available"}`,
  ];

  if (typeof alert.confidence === "number" && Number.isFinite(alert.confidence)) {
    lines.push(`Confidence: ${Math.round(alert.confidence * 100)}%`);
  }

  lines.push(`Detection Time: ${formatAlertTimestamp(alert.detectedAt)}`);
  lines.push("");
  lines.push("AI Assessment:");
  lines.push(alert.description?.trim() || "Not Available");
  lines.push("");
  lines.push("Recommended Action:");
  if (Array.isArray(alert.recommendations) && alert.recommendations.length > 0) {
    for (const rec of alert.recommendations) {
      if (rec && rec.trim()) {
        lines.push(`- ${rec.trim()}`);
      }
    }
  } else {
    lines.push("Not Available");
  }

  lines.push("");
  lines.push("IMPORTANT:");
  lines.push(
    "This is an AI-generated alert. Please verify the situation physically and initiate the appropriate emergency response."
  );

  return lines.join("\n");
}

export function buildConsolidatedMessage(
  activeAlerts: CCTVAlert[],
  facilityName = getConfiguredFacilityName()
): string {
  const sorted = getSortedActiveAlerts(activeAlerts);
  if (sorted.length === 0) {
    return buildManualEmergencyMessage();
  }
  if (sorted.length === 1) {
    return buildSingleIncidentMessage(sorted[0], facilityName);
  }

  const lines: string[] = [
    "🚨 FIRESAFE AI – CONSOLIDATED EMERGENCY ALERT",
    "",
    `Facility: ${facilityName || "Not Available"}`,
    `Active Incidents: ${sorted.length}`,
    `Prepared At: ${formatAlertTimestamp(new Date().toISOString())}`,
    "",
  ];

  sorted.forEach((alert, idx) => {
    lines.push(`--- Incident ${idx + 1} ---`);
    lines.push(`Camera: ${alert.cameraName || "Not Available"} (${alert.cameraId || "Not Available"})`);
    lines.push(`Location: ${alert.location || "Not Available"}`);
    lines.push(`Hazard: ${formatHazardLabel(alert)}`);
    lines.push(`Severity: ${alert.severity || "Not Available"}`);
    if (typeof alert.confidence === "number" && Number.isFinite(alert.confidence)) {
      lines.push(`Confidence: ${Math.round(alert.confidence * 100)}%`);
    }
    lines.push(`Detection Time: ${formatAlertTimestamp(alert.detectedAt)}`);
    lines.push(`AI Assessment: ${alert.description?.trim() || "Not Available"}`);
    if (Array.isArray(alert.recommendations) && alert.recommendations.length > 0) {
      lines.push(`Recommended Action: ${alert.recommendations[0]}`);
    }
    lines.push("");
  });

  lines.push("IMPORTANT:");
  lines.push(
    "This is an AI-generated alert summary. Please verify each situation physically and initiate the appropriate emergency response."
  );

  return lines.join("\n");
}

export function buildManualEmergencyMessage(
  customNote?: string,
  facilityName = getConfiguredFacilityName()
): string {
  const noteText = (customNote || "").trim();
  const lines: string[] = [
    "🚨 FIRESAFE AI – MANUAL EMERGENCY ALERT",
    "",
    `Facility: ${facilityName || "Not Available"}`,
    "Source: Manual Operator Notification (No active AI hazard detection at time of alert)",
    `Time Prepared: ${formatAlertTimestamp(new Date().toISOString())}`,
  ];

  if (noteText) {
    lines.push("");
    lines.push("Operator Note:");
    lines.push(noteText);
  }

  lines.push("");
  lines.push("IMPORTANT:");
  lines.push(
    "This notification was prepared manually by an operator, not triggered by an AI detection. Please verify the situation immediately and follow the facility emergency procedure."
  );

  return lines.join("\n");
}

export function buildWhatsAppClickToChatUrl(
  message: string,
  rawNumber?: string
): string {
  const normalized = normalizeWhatsAppNumber(
    rawNumber !== undefined ? rawNumber : getConfiguredWhatsAppNumber()
  );
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
