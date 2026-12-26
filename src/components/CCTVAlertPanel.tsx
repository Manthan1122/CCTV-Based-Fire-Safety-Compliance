import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Flame,
  Wind,
  CheckCircle2,
  Eye,
  Camera,
  Trash2,
  Clock,
  HelpCircle,
} from "lucide-react";
import {
  CameraAnalysisState,
  CameraFeed,
  CCTVAlert,
  CCTVHazardType,
  HazardLevel,
} from "../types";
import {
  formatShortTime,
  getAlertStatusBadgeClass,
  getDetectionSeverityBadgeClass,
} from "../data/cctvMonitoring";

interface CCTVAlertPanelProps {
  cameras: CameraFeed[];
  analysisMap: Record<string, CameraAnalysisState>;
  alerts: CCTVAlert[];
  onAcknowledgeAlert: (alertId: string) => void;
  onResolveAlert: (alertId: string) => void;
  onClearResolvedAlerts: () => void;
  onViewCameraFeed: (cameraId: string) => void;
}

export const CCTVAlertPanel: React.FC<CCTVAlertPanelProps> = ({
  cameras,
  analysisMap,
  alerts,
  onAcknowledgeAlert,
  onResolveAlert,
  onClearResolvedAlerts,
  onViewCameraFeed,
}) => {
  const [typeFilter, setTypeFilter] = useState<"ALL" | CCTVHazardType>("ALL");
  const [severityFilter, setSeverityFilter] = useState<"ALL" | HazardLevel>("ALL");
  const [cameraFilter, setCameraFilter] = useState<string>("ALL");
  const [expandedAlertId, setExpandedAlertId] = useState<string | null>(null);
  const [confirmResolveId, setConfirmResolveId] = useState<string | null>(null);

  const resolvedCount = alerts.filter((a) => a.status === "Resolved").length;

  const filteredAlerts = useMemo(() => {
    return alerts.filter((alert) => {
      if (typeFilter !== "ALL" && alert.hazardType !== typeFilter) return false;
      if (severityFilter !== "ALL" && alert.severity !== severityFilter) return false;
      if (cameraFilter !== "ALL" && alert.cameraId !== cameraFilter) return false;
      return true;
    });
  }, [alerts, typeFilter, severityFilter, cameraFilter]);

  return (
    <section className="bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2 font-sans">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            Live Detection Alert Panel
          </h3>
          <p className="text-[11px] font-mono text-slate-500 mt-0.5">
            Newest alerts first · Reassessed automatically on each subsequent frame analysis
          </p>
        </div>

        {resolvedCount > 0 && (
          <button
            type="button"
            onClick={onClearResolvedAlerts}
            className="px-3 py-1.5 bg-[#11141b] hover:bg-slate-800 border border-slate-700 text-slate-300 rounded text-[11px] font-mono flex items-center gap-1.5 self-start sm:self-auto transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Resolved ({resolvedCount})</span>
          </button>
        )}
      </div>

      {/* Camera-wise Live Status Overview Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {cameras.map((cam) => {
          const analysis = analysisMap[cam.id];
          const isHazard = analysis?.detectionStatus === "HAZARD_DETECTED";
          const isInconclusive = analysis?.detectionStatus === "INCONCLUSIVE";
          const isClear = analysis?.detectionStatus === "NO_VISIBLE_HAZARD";

          return (
            <button
              key={cam.id}
              type="button"
              onClick={() => onViewCameraFeed(cam.id)}
              className={`text-left p-3 rounded-lg border transition text-xs font-mono space-y-1 ${
                isHazard
                  ? "bg-red-950/30 border-red-600/70 hover:border-red-500"
                  : isInconclusive
                  ? "bg-amber-950/25 border-amber-700/60 hover:border-amber-500"
                  : isClear
                  ? "bg-emerald-950/20 border-emerald-800/60 hover:border-emerald-600"
                  : "bg-[#11141b] border-slate-800 hover:border-slate-700"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-white truncate">
                  {cam.id} | {cam.name}
                </span>
                {isHazard ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                ) : isInconclusive ? (
                  <HelpCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                ) : isClear ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                )}
              </div>
              <p
                className={`text-[10px] truncate ${
                  isHazard
                    ? "text-red-300 font-semibold"
                    : isInconclusive
                    ? "text-amber-300"
                    : isClear
                    ? "text-emerald-300"
                    : "text-slate-400"
                }`}
              >
                {analysis?.aiStatus === "Analyzing"
                  ? "Analyzing frame..."
                  : analysis?.aiStatus === "Error"
                  ? "AI Error — retry scheduled"
                  : isHazard
                  ? `${analysis.latestHazardLabel} (${analysis.severity})`
                  : isInconclusive
                  ? "ANALYSIS INCONCLUSIVE"
                  : isClear
                  ? "No Visible Hazard"
                  : "Awaiting analysis"}
              </p>
              <p className="text-[10px] text-slate-500 flex items-center justify-between">
                <span>AI: {analysis?.aiStatus || "Idle"}</span>
                <span>{isHazard ? "Active" : isClear ? "Clear" : "—"}</span>
              </p>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 pt-1 font-mono text-xs">
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as "ALL" | CCTVHazardType)}
          className="bg-[#11141b] border border-slate-800 rounded px-3 py-1.5 text-slate-200 focus:outline-none focus:border-red-500"
          aria-label="Filter alerts by hazard type"
        >
          <option value="ALL">All Hazard Types</option>
          <option value="Smoke">Smoke</option>
          <option value="Fire">Fire</option>
          <option value="Other">Other</option>
        </select>

        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value as "ALL" | HazardLevel)}
          className="bg-[#11141b] border border-slate-800 rounded px-3 py-1.5 text-slate-200 focus:outline-none focus:border-red-500"
          aria-label="Filter alerts by severity"
        >
          <option value="ALL">All Severities</option>
          <option value="Critical">Critical</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>

        <select
          value={cameraFilter}
          onChange={(e) => setCameraFilter(e.target.value)}
          className="bg-[#11141b] border border-slate-800 rounded px-3 py-1.5 text-slate-200 focus:outline-none focus:border-red-500"
          aria-label="Filter alerts by camera"
        >
          <option value="ALL">All Cameras</option>
          {cameras.map((cam) => (
            <option key={cam.id} value={cam.id}>
              {cam.id} · {cam.name}
            </option>
          ))}
        </select>

        {(typeFilter !== "ALL" || severityFilter !== "ALL" || cameraFilter !== "ALL") && (
          <button
            type="button"
            onClick={() => {
              setTypeFilter("ALL");
              setSeverityFilter("ALL");
              setCameraFilter("ALL");
            }}
            className="text-[11px] text-slate-400 hover:text-white underline px-1"
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* Alert List */}
      {filteredAlerts.length === 0 ? (
        <div className="p-8 rounded-lg bg-[#11141b] border border-slate-800 text-center space-y-2">
          <CheckCircle2 className="w-7 h-7 text-slate-600 mx-auto" />
          <p className="text-xs text-slate-400 font-mono">
            {alerts.length === 0
              ? "No smoke, fire, or hazard alerts recorded yet. Active alerts appear automatically when detected in analyzed frames."
              : "No alerts match the selected filters."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredAlerts.map((alert) => {
            const isExpanded = expandedAlertId === alert.id;
            const isConfirming = confirmResolveId === alert.id;

            return (
              <article
                key={alert.id}
                className={`p-4 rounded-lg border text-xs space-y-2.5 ${
                  alert.status === "Resolved"
                    ? "bg-[#11141b]/50 border-slate-800/80 opacity-80"
                    : alert.severity === "Critical"
                    ? "bg-red-950/20 border-red-700/70"
                    : "bg-[#11141b] border-slate-800"
                }`}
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
                      <span className="font-bold text-white font-sans">
                        {alert.cameraId} | {alert.cameraName}
                      </span>
                      <span className="text-slate-600">·</span>
                      <span className="font-semibold text-slate-100">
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

                    <p className="text-[11px] font-mono text-slate-400 flex flex-wrap gap-x-2.5 gap-y-0.5">
                      <span>{alert.location}</span>
                      <span>Type: {alert.hazardType}</span>
                      <span>Detected: {formatShortTime(alert.detectedAt)}</span>
                      {typeof alert.confidence === "number" && (
                        <span>Confidence: {Math.round(alert.confidence * 100)}%</span>
                      )}
                    </p>
                  </div>
                </div>

                <p className="text-slate-300 leading-relaxed">{alert.description}</p>

                {isExpanded && (
                  <div className="p-3 rounded bg-slate-950/70 border border-slate-800 space-y-2">
                    <span className="text-[10px] font-mono uppercase text-slate-400 font-semibold block">
                      Advisory Recommendations
                    </span>
                    <ul className="space-y-1 text-slate-300">
                      {alert.recommendations.map((rec, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          <span>{rec}</span>
                        </li>
                      ))}
                    </ul>
                    {alert.resolutionReason && (
                      <p className="text-[10px] font-mono text-emerald-400 pt-1">
                        Resolution note: {alert.resolutionReason}
                      </p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => setExpandedAlertId(isExpanded ? null : alert.id)}
                    className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 rounded text-[11px] font-mono flex items-center gap-1.5 transition"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{isExpanded ? "Hide Details" : "Details"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onViewCameraFeed(alert.cameraId)}
                    className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded text-[11px] font-mono flex items-center gap-1.5 transition"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>View Camera</span>
                  </button>

                  {alert.status === "Active" && (
                    <button
                      type="button"
                      onClick={() => onAcknowledgeAlert(alert.id)}
                      className="px-2.5 py-1 bg-amber-950/70 hover:bg-amber-900 border border-amber-600/60 text-amber-200 rounded text-[11px] font-mono font-semibold transition"
                    >
                      Acknowledge
                    </button>
                  )}

                  {alert.status !== "Resolved" &&
                    (!isConfirming ? (
                      <button
                        type="button"
                        onClick={() => setConfirmResolveId(alert.id)}
                        className="px-2.5 py-1 bg-emerald-950/60 hover:bg-emerald-900 border border-emerald-700/60 text-emerald-300 rounded text-[11px] font-mono ml-auto transition"
                      >
                        Mark Resolved
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5 ml-auto bg-slate-950 px-2 py-0.5 rounded border border-emerald-700/60">
                        <span className="text-[10px] font-mono text-slate-300">
                          Confirm?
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
                          No
                        </button>
                      </div>
                    ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
