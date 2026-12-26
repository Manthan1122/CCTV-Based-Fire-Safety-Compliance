import React, { useState } from "react";
import {
  X,
  ShieldCheck,
  AlertTriangle,
  Flame,
  Wind,
  CheckCircle2,
  Eye,
  Info,
  Camera,
  Clock,
  MessageCircle,
} from "lucide-react";
import { CCTVAlert, EmergencyStatusLevel } from "../types";
import {
  formatShortTime,
  getAdvisoryChecklistForAlerts,
  getAlertStatusBadgeClass,
  getDetectionSeverityBadgeClass,
  getEmergencyStatusStyle,
} from "../data/cctvMonitoring";
import { WhatsAppAlertModal } from "./WhatsAppAlertModal";

interface EmergencyModalProps {
  isOpen: boolean;
  onClose: () => void;
  emergencyStatus: EmergencyStatusLevel;
  emergencyReason: string;
  alerts: CCTVAlert[];
  onAcknowledgeAlert: (alertId: string) => void;
  onResolveAlert: (alertId: string) => void;
  onViewCameraFeed: (cameraId: string) => void;
}

export const EmergencyModal: React.FC<EmergencyModalProps> = ({
  isOpen,
  onClose,
  emergencyStatus,
  emergencyReason,
  alerts,
  onAcknowledgeAlert,
  onResolveAlert,
  onViewCameraFeed,
}) => {
  const [expandedAlertId, setExpandedAlertId] = useState<string | null>(null);
  const [confirmResolveId, setConfirmResolveId] = useState<string | null>(null);
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState<boolean>(false);

  if (!isOpen) return null;

  const activeAlerts = alerts.filter((a) => a.status !== "Resolved");
  const statusStyle = getEmergencyStatusStyle(emergencyStatus);
  const checklist = getAdvisoryChecklistForAlerts(activeAlerts);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="erc-title"
    >
      <div className="bg-[#0e1117] border border-slate-700 rounded-xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-4 bg-[#11141b] border-b border-slate-800 flex flex-col sm:flex-row sm:items-start justify-between gap-3 shrink-0">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <ShieldCheck
                className={`w-5 h-5 shrink-0 ${
                  emergencyStatus === "CRITICAL"
                    ? "text-red-500"
                    : emergencyStatus === "WARNING"
                    ? "text-amber-400"
                    : "text-emerald-400"
                }`}
              />
              <h2
                id="erc-title"
                className="text-lg font-bold text-white tracking-tight font-sans"
              >
                EMERGENCY RESPONSE CENTER
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded border ${statusStyle.badgeClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${statusStyle.dotClass}`} />
                {statusStyle.label}
              </span>
            </div>
            <p className="text-xs text-slate-400 font-mono">
              Centralized Fire Safety Alerts &amp; Emergency Monitoring
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start">
            <button
              id="send-whatsapp-alert-btn"
              type="button"
              onClick={() => setIsWhatsAppModalOpen(true)}
              className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] font-mono uppercase tracking-wider rounded border border-emerald-400/50 shadow-md shadow-emerald-950/50 flex items-center gap-1.5 transition"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
              <span>SEND WHATSAPP ALERT</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white transition shrink-0"
              aria-label="Close Emergency Response Center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Software-Only Notice */}
          <div className="p-3 rounded-lg bg-slate-900/90 border border-slate-700 text-[11px] text-slate-300 flex items-start gap-2.5 font-mono">
            <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <span>
              Software monitoring panel for recorded CCTV demo feeds. This application does not control physical alarms, sirens, fire doors, or automatically contact emergency services.
            </span>
          </div>

          {/* A. Emergency Status */}
          <section className={`p-4 rounded-lg border space-y-1.5 ${statusStyle.panelClass}`}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-[11px] font-mono uppercase tracking-widest text-slate-300 font-bold">
                Emergency Status
              </h3>
              <span
                className={`text-xs font-mono font-bold px-2 py-0.5 rounded border ${statusStyle.badgeClass}`}
              >
                {statusStyle.label}
              </span>
            </div>
            <p className="text-xs text-slate-100 leading-relaxed">
              {emergencyReason || statusStyle.defaultSummary}
            </p>
            <p className="text-[10px] font-mono text-slate-400">
              Active unresolved alerts: <strong className="text-white">{activeAlerts.length}</strong>
            </p>
          </section>

          {/* B. Active Emergency Alerts */}
          <section className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h3 className="text-xs font-mono uppercase tracking-widest text-slate-300 font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                Active Emergency Alerts ({activeAlerts.length})
              </h3>
            </div>

            {activeAlerts.length === 0 ? (
              <div className="p-6 rounded-lg bg-[#11141b] border border-slate-800 text-center space-y-2">
                <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" />
                <p className="text-xs text-slate-300">
                  No active emergency alerts. All monitored feeds are currently clear or awaiting analysis.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeAlerts.map((alert) => {
                  const isExpanded = expandedAlertId === alert.id;
                  const isConfirmingResolve = confirmResolveId === alert.id;

                  return (
                    <article
                      key={alert.id}
                      className="p-4 rounded-lg bg-[#11141b] border border-slate-800 space-y-3 text-xs"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            {alert.hazardType === "Fire" ? (
                              <Flame className="w-4 h-4 text-red-500 shrink-0" />
                            ) : alert.hazardType === "Smoke" ? (
                              <Wind className="w-4 h-4 text-amber-400 shrink-0" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-orange-400 shrink-0" />
                            )}
                            <span className="font-bold text-white text-sm font-sans">
                              {alert.hazardName}
                            </span>
                            <span
                              className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${getDetectionSeverityBadgeClass(
                                alert.severity
                              )}`}
                            >
                              {alert.severity}
                            </span>
                            <span
                              className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${getAlertStatusBadgeClass(
                                alert.status
                              )}`}
                            >
                              {alert.status}
                            </span>
                          </div>
                          <p className="text-[11px] font-mono text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>
                              {alert.cameraId} · {alert.cameraName}
                            </span>
                            <span className="text-slate-600">|</span>
                            <span>{alert.location}</span>
                            <span className="text-slate-600">|</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatShortTime(alert.detectedAt)}
                            </span>
                          </p>
                        </div>

                        {typeof alert.confidence === "number" && (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 shrink-0 tabular-nums">
                            Confidence: {Math.round(alert.confidence * 100)}%
                          </span>
                        )}
                      </div>

                      <p className="text-slate-200 leading-relaxed">{alert.description}</p>

                      {isExpanded && (
                        <div className="p-3 rounded bg-slate-950/70 border border-slate-800 space-y-2">
                          <span className="text-[10px] font-mono uppercase text-slate-400 font-semibold block">
                            Recommended Response
                          </span>
                          <ul className="space-y-1 text-slate-300">
                            {alert.recommendations.map((rec, i) => (
                              <li key={i} className="flex items-start gap-2">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                                <span>{rec}</span>
                              </li>
                            ))}
                          </ul>
                          <div className="text-[10px] font-mono text-slate-500 pt-1 flex flex-wrap gap-x-3 gap-y-1">
                            <span>Last seen: {formatShortTime(alert.lastSeenAt)}</span>
                            {alert.videoTimestamp !== null && (
                              <span>Video timestamp: {alert.videoTimestamp.toFixed(1)}s</span>
                            )}
                            {alert.acknowledgedAt && (
                              <span>Acknowledged: {formatShortTime(alert.acknowledgedAt)}</span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* D. Alert Management Actions */}
                      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-800/80">
                        {alert.status === "Active" && (
                          <button
                            type="button"
                            onClick={() => onAcknowledgeAlert(alert.id)}
                            className="px-3 py-1.5 bg-amber-950/70 hover:bg-amber-900/80 border border-amber-600/60 text-amber-200 rounded text-[11px] font-mono font-semibold transition"
                          >
                            Acknowledge Alert
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            onViewCameraFeed(alert.cameraId);
                            onClose();
                          }}
                          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 rounded text-[11px] font-mono flex items-center gap-1.5 transition"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>View Camera Feed</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedAlertId(isExpanded ? null : alert.id)
                          }
                          className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 rounded text-[11px] font-mono flex items-center gap-1.5 transition"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{isExpanded ? "Hide Details" : "View Detection Details"}</span>
                        </button>

                        {!isConfirmingResolve ? (
                          <button
                            type="button"
                            onClick={() => setConfirmResolveId(alert.id)}
                            className="px-3 py-1.5 bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-700/60 text-emerald-300 rounded text-[11px] font-mono ml-auto transition"
                          >
                            Mark as Resolved
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5 ml-auto bg-slate-950 px-2.5 py-1 rounded border border-emerald-700/60">
                            <span className="text-[10px] font-mono text-slate-300">
                              Confirm resolve?
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                onResolveAlert(alert.id);
                                setConfirmResolveId(null);
                              }}
                              className="px-2 py-0.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded text-[10px] font-mono font-bold"
                            >
                              Yes
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmResolveId(null)}
                              className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-mono"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* C. Recommended Emergency Response */}
          <section className="p-4 rounded-lg bg-[#11141b] border border-slate-800 space-y-2.5">
            <h3 className="text-xs font-mono uppercase tracking-widest text-slate-300 font-bold">
              {checklist.heading}
            </h3>
            <ol className="space-y-2 text-xs text-slate-200 list-decimal list-inside">
              {checklist.items.map((item, idx) => (
                <li key={idx} className="leading-relaxed">
                  {item}
                </li>
              ))}
            </ol>
            <p className="text-[10px] font-mono text-slate-500 pt-1">
              Advisory guidance only — follow your facility&apos;s official fire safety procedures.
            </p>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-[#11141b] border-t border-slate-800 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 rounded text-xs font-mono font-semibold transition"
          >
            Close Panel
          </button>
        </div>
      </div>

      {/* WhatsApp Confirmation Dialog */}
      <WhatsAppAlertModal
        isOpen={isWhatsAppModalOpen}
        onClose={() => setIsWhatsAppModalOpen(false)}
        alerts={alerts}
      />
    </div>
  );
};
