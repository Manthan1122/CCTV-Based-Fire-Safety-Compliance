import React, { useEffect, useMemo, useState } from "react";
import {
  X,
  MessageCircle,
  AlertTriangle,
  Flame,
  Wind,
  ExternalLink,
  Copy,
  Check,
  ShieldAlert,
  Info,
  Layers,
} from "lucide-react";
import { CCTVAlert } from "../types";
import {
  buildConsolidatedMessage,
  buildManualEmergencyMessage,
  buildSingleIncidentMessage,
  buildWhatsAppClickToChatUrl,
  getSortedActiveAlerts,
  getWhatsAppContactLabel,
} from "../config/whatsapp";
import {
  formatShortTime,
  getDetectionSeverityBadgeClass,
} from "../data/cctvMonitoring";

interface WhatsAppAlertModalProps {
  isOpen: boolean;
  onClose: () => void;
  alerts: CCTVAlert[];
}

type SelectionMode = "SINGLE" | "CONSOLIDATED" | "MANUAL";

export const WhatsAppAlertModal: React.FC<WhatsAppAlertModalProps> = ({
  isOpen,
  onClose,
  alerts,
}) => {
  const activeAlerts = useMemo(() => getSortedActiveAlerts(alerts), [alerts]);

  const [mode, setMode] = useState<SelectionMode>(
    activeAlerts.length > 0 ? "SINGLE" : "MANUAL"
  );
  const [selectedAlertId, setSelectedAlertId] = useState<string>(
    activeAlerts[0]?.id || ""
  );
  const [manualNote, setManualNote] = useState<string>("");
  const [showPreview, setShowPreview] = useState<boolean>(true);
  const [openedFeedback, setOpenedFeedback] = useState<boolean>(false);
  const [popupBlockedUrl, setPopupBlockedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  // Sync default mode/selection whenever dialog opens or alert list changes
  useEffect(() => {
    if (!isOpen) return;
    setOpenedFeedback(false);
    setPopupBlockedUrl(null);
    setCopied(false);

    if (activeAlerts.length > 0) {
      setMode("SINGLE");
      setSelectedAlertId((prev) =>
        activeAlerts.some((a) => a.id === prev) ? prev : activeAlerts[0].id
      );
    } else {
      setMode("SINGLE");
      setSelectedAlertId("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activeAlerts.length]);

  if (!isOpen) return null;

  const selectedAlert =
    activeAlerts.find((a) => a.id === selectedAlertId) || activeAlerts[0] || null;

  const hasValidAlertToSend =
    mode === "MANUAL"
      ? true
      : mode === "CONSOLIDATED"
      ? activeAlerts.length > 1
      : Boolean(selectedAlert);

  const preparedMessage = (() => {
    if (mode === "MANUAL") {
      return buildManualEmergencyMessage(manualNote);
    }
    if (mode === "CONSOLIDATED" && activeAlerts.length > 1) {
      return buildConsolidatedMessage(activeAlerts);
    }
    return selectedAlert ? buildSingleIncidentMessage(selectedAlert) : "";
  })();

  const whatsappUrl = preparedMessage
    ? buildWhatsAppClickToChatUrl(preparedMessage)
    : "";

  const handleContinue = () => {
    if (!hasValidAlertToSend || !whatsappUrl) return;
    setPopupBlockedUrl(null);
    const win = window.open(whatsappUrl, "_blank", "noopener,noreferrer");
    if (!win) {
      setPopupBlockedUrl(whatsappUrl);
      setOpenedFeedback(false);
    } else {
      setOpenedFeedback(true);
    }
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(preparedMessage);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may be unavailable; ignore gracefully.
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-confirm-title"
    >
      <div className="bg-[#0e1117] border border-emerald-700/70 rounded-xl max-w-xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#11141b] border-b border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-lg bg-emerald-950/80 border border-emerald-600/60 text-emerald-400 shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <h3
                id="wa-confirm-title"
                className="text-base font-bold text-white font-sans"
              >
                {mode === "MANUAL" && activeAlerts.length === 0
                  ? "Prepare Manual WhatsApp Alert"
                  : "Confirm WhatsApp Emergency Alert"}
              </h3>
              <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                Recipient: <strong className="text-emerald-300">{getWhatsAppContactLabel()}</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white transition"
            aria-label="Close WhatsApp confirmation dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* No Active Hazard State */}
          {activeAlerts.length === 0 && mode !== "MANUAL" && (
            <div className="p-3.5 rounded-lg bg-slate-900 border border-slate-700 flex items-start gap-2.5 text-slate-200">
              <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-white">
                  No active AI hazard detection available.
                </p>
                <p className="text-[11px] text-slate-400 font-mono">
                  Select an existing incident or trigger a valid CCTV/AI detection before sending an emergency alert. No detection data has been fabricated.
                </p>
              </div>
            </div>
          )}

          {/* Mode Selector when Active Alerts exist */}
          {activeAlerts.length > 0 && (
            <div className="flex flex-wrap gap-2 font-mono">
              <button
                type="button"
                onClick={() => setMode("SINGLE")}
                className={`px-3 py-1.5 rounded border text-[11px] font-semibold transition ${
                  mode === "SINGLE"
                    ? "bg-emerald-950/80 text-emerald-300 border-emerald-500/70"
                    : "bg-[#11141b] text-slate-400 border-slate-800 hover:text-slate-200"
                }`}
              >
                Single Incident
              </button>

              {activeAlerts.length > 1 && (
                <button
                  type="button"
                  onClick={() => setMode("CONSOLIDATED")}
                  className={`px-3 py-1.5 rounded border text-[11px] font-semibold flex items-center gap-1.5 transition ${
                    mode === "CONSOLIDATED"
                      ? "bg-emerald-950/80 text-emerald-300 border-emerald-500/70"
                      : "bg-[#11141b] text-slate-400 border-slate-800 hover:text-slate-200"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>All Active Incidents ({activeAlerts.length})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setMode("MANUAL")}
                className={`px-3 py-1.5 rounded border text-[11px] font-semibold transition ${
                  mode === "MANUAL"
                    ? "bg-amber-950/80 text-amber-300 border-amber-500/70"
                    : "bg-[#11141b] text-slate-400 border-slate-800 hover:text-slate-200"
                }`}
              >
                Manual Emergency Alert
              </button>
            </div>
          )}

          {/* Active Incident Picker (Single mode) */}
          {mode === "SINGLE" && activeAlerts.length > 0 && (
            <div className="space-y-2">
              <p className="text-[10px] font-mono uppercase tracking-widest text-slate-400 font-bold">
                {activeAlerts.length > 1
                  ? "Select Active Hazard Alert to Share"
                  : "Selected Active Hazard Alert"}
              </p>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {activeAlerts.map((alert) => {
                  const isSelected = selectedAlert?.id === alert.id;
                  return (
                    <button
                      key={alert.id}
                      type="button"
                      onClick={() => setSelectedAlertId(alert.id)}
                      className={`w-full text-left p-3 rounded-lg border transition space-y-1 ${
                        isSelected
                          ? "bg-emerald-950/25 border-emerald-500/70"
                          : "bg-[#11141b] border-slate-800 hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-bold text-white flex items-center gap-1.5">
                          {alert.hazardType === "Fire" ? (
                            <Flame className="w-3.5 h-3.5 text-red-500 shrink-0" />
                          ) : alert.hazardType === "Smoke" ? (
                            <Wind className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                          )}
                          <span>{alert.hazardName}</span>
                        </span>
                        <span
                          className={`text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border ${getDetectionSeverityBadgeClass(
                            alert.severity
                          )}`}
                        >
                          {alert.severity}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-slate-400">
                        {alert.cameraId} · {alert.cameraName} · {alert.location} ·{" "}
                        {formatShortTime(alert.detectedAt)}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Consolidated summary */}
          {mode === "CONSOLIDATED" && activeAlerts.length > 1 && (
            <div className="p-3 rounded-lg bg-[#11141b] border border-slate-800 flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-[11px] text-slate-300 leading-relaxed">
                Preparing a single consolidated message with all{" "}
                <strong className="text-white">{activeAlerts.length} active</strong>{" "}
                incidents sorted by severity and latest detection time.
              </div>
            </div>
          )}

          {/* Manual alert note input */}
          {mode === "MANUAL" && (
            <div className="space-y-1.5 font-mono">
              <label
                htmlFor="manual-wa-note"
                className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block"
              >
                Optional Operator Note
              </label>
              <textarea
                id="manual-wa-note"
                rows={2}
                value={manualNote}
                onChange={(e) => setManualNote(e.target.value)}
                placeholder="Briefly describe why you are sending a manual emergency alert..."
                className="w-full bg-[#11141b] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          )}

          {/* Message Preview */}
          {preparedMessage && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowPreview((p) => !p)}
                className="text-[10px] font-mono uppercase tracking-widest text-slate-400 hover:text-slate-200 font-bold"
              >
                {showPreview ? "Hide Message Preview" : "Show Message Preview"}
              </button>
              <button
                type="button"
                onClick={handleCopyMessage}
                className="text-[10px] font-mono text-slate-300 hover:text-white flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 border border-slate-700"
              >
                {copied ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy Text</span>
                  </>
                )}
              </button>
            </div>
            {showPreview && (
              <pre className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-sans text-slate-200 whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
                {preparedMessage}
              </pre>
            )}
          </div>
          )}

          {/* Neutral Feedback after opening WhatsApp Web */}
          {openedFeedback && (
            <div className="p-3 rounded-lg bg-emerald-950/40 border border-emerald-700/60 text-emerald-200 flex items-start gap-2.5 text-[11px]">
              <Info className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                WhatsApp opened. Review the emergency message and click Send to share it.
              </span>
            </div>
          )}

          {/* Popup Blocked Fallback */}
          {popupBlockedUrl && (
            <div className="p-3.5 rounded-lg bg-amber-950/50 border border-amber-600/70 text-amber-200 space-y-2 text-[11px]">
              <p className="font-semibold">
                Your browser blocked opening a new tab automatically.
              </p>
              <p className="text-amber-300/90">
                Use the direct link below to open WhatsApp Web manually, or copy the message text above.
              </p>
              <a
                href={popupBlockedUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpenedFeedback(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-mono font-bold rounded transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open WhatsApp Web</span>
              </a>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-[#11141b] border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-[10px] font-mono text-slate-500">
            Opens WhatsApp Web in a new tab · Manual review required
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded text-xs font-mono font-semibold transition"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleContinue}
              disabled={!hasValidAlertToSend}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 disabled:border-slate-700 disabled:cursor-not-allowed text-white rounded text-xs font-mono font-bold border border-emerald-400/50 flex items-center gap-1.5 transition"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Continue</span>
              <ExternalLink className="w-3 h-3 opacity-80" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
