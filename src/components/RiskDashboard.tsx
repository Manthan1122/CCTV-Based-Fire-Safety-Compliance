import React, { useMemo } from "react";
import {
  ShieldAlert,
  Camera,
  AlertTriangle,
  FileImage,
  MapPin,
  ArrowRight,
  BarChart3,
  TrendingUp,
  Activity,
  Info,
  Clock,
  WifiOff,
  CheckCircle2,
  HelpCircle,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LineChart,
  Line,
  Legend,
} from "recharts";
import {
  AnalysisHistoryEntry,
  CameraAnalysisState,
  CameraFeed,
  CameraRuntimeState,
  CCTVAlert,
  RiskTrendPoint,
} from "../types";
import {
  buildZoneMatrixRow,
  calculateOverallFacilityRisk,
  classifyUploadedImageHazardType,
  computeHazardDistribution,
  evaluateUploadedImageRisk,
  formatShortTimestamp,
  getRiskLevelBadgeClass,
} from "../data/riskAssessment";

interface RiskDashboardProps {
  cameras: CameraFeed[];
  cameraStates: Record<string, CameraRuntimeState>;
  cctvAnalysisMap: Record<string, CameraAnalysisState>;
  cctvAlerts: CCTVAlert[];
  imageHistory: AnalysisHistoryEntry[];
  riskTrendPoints: RiskTrendPoint[];
  onOpenCamera: (cameraId: string) => void;
  onOpenImageDetection: () => void;
}

interface RecentActivityRow {
  id: string;
  timestamp: string;
  source: "CCTV Monitoring" | "AI Hazard Detection";
  zoneName: string;
  hazardType: string;
  riskLevel: string;
  status: string;
}

const ZONE_LINE_COLORS = [
  "#ef4444", // CAM-01 Main Corridor
  "#f59e0b", // CAM-02 Emergency Ward
  "#38bdf8", // CAM-03 Hospital Lobby
  "#a855f7", // CAM-04 Parking Area
  "#10b981", // AI Hazard Detection images
];

export const RiskDashboard: React.FC<RiskDashboardProps> = ({
  cameras,
  cameraStates,
  cctvAnalysisMap,
  cctvAlerts,
  imageHistory,
  riskTrendPoints,
  onOpenCamera,
  onOpenImageDetection,
}) => {
  // 1. Build Zone-wise Risk Matrix strictly from existing 4 CCTV cameras
  const zoneRows = useMemo(
    () =>
      cameras.map((cam) =>
        buildZoneMatrixRow(cam, cameraStates[cam.id], cctvAnalysisMap[cam.id])
      ),
    [cameras, cameraStates, cctvAnalysisMap]
  );

  // 2. Overall Summary Cards (strictly calculated, zero hardcoded sample values)
  const overallRisk = useMemo(
    () => calculateOverallFacilityRisk(zoneRows, cctvAlerts, imageHistory),
    [zoneRows, cctvAlerts, imageHistory]
  );

  const onlineCamerasCount = useMemo(
    () => zoneRows.filter((row) => row.isOnline).length,
    [zoneRows]
  );

  const activeFireSmokeCount = useMemo(() => {
    const uniqueActive = new Set<string>();
    for (const alert of cctvAlerts) {
      if (alert.status === "Resolved") continue;
      if (alert.hazardType === "Fire" || alert.hazardType === "Smoke") {
        uniqueActive.add(`${alert.cameraId}:${alert.hazardType}`);
      }
    }
    return uniqueActive.size;
  }, [cctvAlerts]);

  const imagesAnalyzedCount = imageHistory.length;

  // 3. Hazard Distribution (successful AI assessments only; excludes failures & inconclusive)
  const hazardDistribution = useMemo(
    () => computeHazardDistribution(zoneRows, cctvAnalysisMap, imageHistory),
    [zoneRows, cctvAnalysisMap, imageHistory]
  );

  const totalDistributionRecords = useMemo(
    () => hazardDistribution.reduce((sum, item) => sum + item.count, 0),
    [hazardDistribution]
  );

  // 4. Risk Trends (real historical analysis points recorded this session)
  const trendChartData = useMemo(() => {
    if (riskTrendPoints.length < 2) return [];
    const sorted = [...riskTrendPoints].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );
    return sorted.slice(-24).map((pt) => {
      const row: Record<string, string | number> = {
        time: pt.label,
        source: pt.source,
        hazard: pt.hazardLabel,
      };
      const seriesKey =
        pt.source === "CCTV Monitoring" ? pt.zoneName : "Uploaded Image Analysis";
      row[seriesKey] = pt.riskScore;
      return row;
    });
  }, [riskTrendPoints]);

  const trendSeriesKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const pt of trendChartData) {
      for (const k of Object.keys(pt)) {
        if (k !== "time" && k !== "source" && k !== "hazard") {
          keys.add(k);
        }
      }
    }
    return Array.from(keys);
  }, [trendChartData]);

  // 5. Recent Risk Activity Table (actual events only, newest first)
  const recentActivity = useMemo<RecentActivityRow[]>(() => {
    const rows: RecentActivityRow[] = [];

    // CCTV alerts (Active, Acknowledged, Resolved)
    for (const alert of cctvAlerts) {
      const evLevel =
        alert.severity === "Critical"
          ? "CRITICAL"
          : alert.severity === "High" && alert.hazardType === "Fire"
          ? "CRITICAL"
          : alert.severity === "High"
          ? "HIGH"
          : alert.severity === "Medium" && alert.hazardType === "Smoke"
          ? "HIGH"
          : alert.severity === "Medium"
          ? "MEDIUM"
          : "LOW";

      rows.push({
        id: `alert-${alert.id}`,
        timestamp: alert.lastSeenAt || alert.detectedAt,
        source: "CCTV Monitoring",
        zoneName: `${alert.cameraId} · ${alert.cameraName}`,
        hazardType: alert.hazardName || alert.hazardType,
        riskLevel: evLevel,
        status: alert.status,
      });
    }

    // CCTV camera assessments that are Clear, Inconclusive, or Failed (no duplicate of active alerts)
    for (const row of zoneRows) {
      const analysis = cctvAnalysisMap[row.camera.id];
      if (!analysis || !analysis.lastAnalyzedAt) continue;

      if (analysis.aiStatus === "Error") {
        rows.push({
          id: `cctv-err-${row.camera.id}-${analysis.lastAnalyzedAt}`,
          timestamp: analysis.lastAnalyzedAt,
          source: "CCTV Monitoring",
          zoneName: `${row.camera.id} · ${row.camera.name}`,
          hazardType: "Unavailable",
          riskLevel: "AI ANALYSIS UNAVAILABLE",
          status: "Failed Analysis",
        });
      } else if (analysis.detectionStatus === "NO_VISIBLE_HAZARD") {
        rows.push({
          id: `cctv-clear-${row.camera.id}-${analysis.lastAnalyzedAt}`,
          timestamp: analysis.lastAnalyzedAt,
          source: "CCTV Monitoring",
          zoneName: `${row.camera.id} · ${row.camera.name}`,
          hazardType: "No Hazard",
          riskLevel: "LOW",
          status: "Clear",
        });
      } else if (analysis.detectionStatus === "INCONCLUSIVE") {
        rows.push({
          id: `cctv-inc-${row.camera.id}-${analysis.lastAnalyzedAt}`,
          timestamp: analysis.lastAnalyzedAt,
          source: "CCTV Monitoring",
          zoneName: `${row.camera.id} · ${row.camera.name}`,
          hazardType: "Inconclusive",
          riskLevel: "MEDIUM",
          status: "Inconclusive",
        });
      }
    }

    // Successfully analyzed uploaded images
    for (const entry of imageHistory) {
      const hazardType = classifyUploadedImageHazardType(entry);
      const ev = evaluateUploadedImageRisk(entry);
      const statusLabel =
        entry.analysis.overallStatus === "INCONCLUSIVE"
          ? "Inconclusive"
          : entry.analysis.overallStatus === "NO_VISIBLE_HAZARD"
          ? "Clear"
          : "Completed";

      rows.push({
        id: `img-${entry.id}`,
        timestamp: entry.analyzedAt,
        source: "AI Hazard Detection",
        zoneName: entry.zoneName?.trim()
          ? `${entry.zoneName.trim()} (${entry.filename})`
          : entry.filename,
        hazardType:
          entry.analysis.overallStatus === "INCONCLUSIVE"
            ? "Inconclusive"
            : hazardType === "None"
            ? "No Hazard"
            : hazardType,
        riskLevel: ev.level,
        status: statusLabel,
      });
    }

    return rows
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      )
      .slice(0, 20);
  }, [cctvAlerts, zoneRows, cctvAnalysisMap, imageHistory]);

  return (
    <div className="space-y-6">
      {/* Section Heading */}
      <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-red-500 shrink-0" />
            <h2 className="text-lg font-bold text-white tracking-tight font-sans">
              SENSOR MATRIX &amp; RISK ASSESSMENT
            </h2>
          </div>
          <p className="text-xs text-slate-400 font-mono">
            Facility-wide hazard intelligence, zone monitoring and risk assessment.
          </p>
        </div>

        <div className="flex items-center gap-2 text-[10px] font-mono text-slate-300 bg-[#11141b] border border-slate-700 px-3 py-2 rounded shrink-0">
          <Info className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span>AI / CCTV Monitoring Sources · No Physical Hardware Sensors</span>
        </div>
      </div>

      {/* 1. Overall Safety Overview (4 Summary Cards) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* A. Overall Risk */}
        <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-4 shadow-lg flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <p className="text-[10px] font-mono uppercase tracking-widest text-slate-500 font-bold">
              Overall Risk
            </p>
            <span
              className={`inline-block text-sm font-mono font-bold uppercase px-2.5 py-0.5 rounded border ${getRiskLevelBadgeClass(
                overallRisk.level
              )}`}
            >
              {overallRisk.level}
            </span>
            <p className="text-[11px] text-slate-400 leading-snug">
              {overallRisk.basis}
            </p>
          </div>
          <div className="w-10 h-10 rounded bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
            <ShieldAlert
              className={`w-5 h-5 ${
                overallRisk.level === "CRITICAL"
                  ? "text-red-500"
                  : overallRisk.level === "HIGH"
                  ? "text-orange-400"
                  : overallRisk.level === "MEDIUM"
                  ? "text-yellow-300"
                  : overallRisk.level === "LOW"
                  ? "text-emerald-400"
                  : "text-slate-500"
              }`}
            />
          </div>
        </div>

        {/* B. Cameras Monitored */}
        <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-4 shadow-lg flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[10px] font-mono uppercase tracking-widest text-slate-500 font-bold">
              Cameras Monitored
            </p>
            <p className="text-2xl font-mono font-bold text-white tabular-nums">
              {onlineCamerasCount}
              <span className="text-sm text-slate-500 font-normal">
                {" "}
                / {cameras.length}
              </span>
            </p>
            <p className="text-[11px] text-slate-400">
              {onlineCamerasCount === cameras.length
                ? "All configured feeds available"
                : `${cameras.length - onlineCamerasCount} offline (not counted)`}
            </p>
          </div>
          <div className="w-10 h-10 rounded bg-sky-950/50 border border-sky-800/60 text-sky-400 flex items-center justify-center shrink-0">
            <Camera className="w-5 h-5" />
          </div>
        </div>

        {/* C. Active Hazards */}
        <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-4 shadow-lg flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[10px] font-mono uppercase tracking-widest text-slate-500 font-bold">
              Active Hazards
            </p>
            <p
              className={`text-2xl font-mono font-bold tabular-nums ${
                activeFireSmokeCount > 0 ? "text-red-400" : "text-white"
              }`}
            >
              {activeFireSmokeCount}
            </p>
            <p className="text-[11px] text-slate-400">
              Unique active fire &amp; smoke incidents
            </p>
          </div>
          <div
            className={`w-10 h-10 rounded border flex items-center justify-center shrink-0 ${
              activeFireSmokeCount > 0
                ? "bg-red-950/60 border-red-700/70 text-red-400"
                : "bg-slate-900 border-slate-800 text-slate-400"
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        {/* D. Images Analyzed */}
        <button
          type="button"
          onClick={onOpenImageDetection}
          className="text-left bg-[#0e1117] hover:border-slate-700 border border-slate-800 rounded-lg p-4 shadow-lg flex items-start justify-between gap-3 transition"
        >
          <div className="space-y-1">
            <p className="text-[10px] font-mono uppercase tracking-widest text-slate-500 font-bold">
              Images Analyzed
            </p>
            <p className="text-2xl font-mono font-bold text-white tabular-nums">
              {imagesAnalyzedCount}
            </p>
            <p className="text-[11px] text-slate-400">
              Successful AI Hazard Detection scans
            </p>
          </div>
          <div className="w-10 h-10 rounded bg-slate-900 border border-slate-800 text-slate-300 flex items-center justify-center shrink-0">
            <FileImage className="w-5 h-5" />
          </div>
        </button>
      </section>

      {/* 2. Zone-wise Risk Matrix */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-mono uppercase tracking-widest text-slate-300 font-bold">
              Zone-wise Risk Matrix ({zoneRows.length} Hospital Zones)
            </h3>
            <p className="text-[11px] text-slate-500 font-mono mt-0.5">
              Click any zone card to open its CCTV camera feed and latest detection details.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {zoneRows.map((row) => (
            <button
              key={row.camera.id}
              type="button"
              onClick={() => onOpenCamera(row.camera.id)}
              className={`text-left bg-[#0e1117] border rounded-lg p-4 shadow-lg flex flex-col justify-between gap-3 transition group ${
                row.riskLevel === "CRITICAL"
                  ? "border-red-600/80 hover:border-red-500"
                  : row.riskLevel === "HIGH"
                  ? "border-orange-600/70 hover:border-orange-500"
                  : row.riskLevel === "CAMERA OFFLINE"
                  ? "border-red-900/70 hover:border-red-700"
                  : row.riskLevel === "AI ANALYSIS UNAVAILABLE"
                  ? "border-amber-800/70 hover:border-amber-600"
                  : "border-slate-800 hover:border-slate-600"
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200">
                      {row.camera.id}
                    </span>
                    <h4 className="text-sm font-bold text-white mt-1.5 font-sans truncate">
                      {row.camera.name}
                    </h4>
                    <p className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span className="truncate">{row.camera.location}</span>
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border shrink-0 ${
                      row.isOnline
                        ? "bg-emerald-950/70 text-emerald-300 border-emerald-700/60"
                        : "bg-red-950/80 text-red-300 border-red-700/70"
                    }`}
                  >
                    {!row.isOnline && <WifiOff className="w-2.5 h-2.5" />}
                    {row.cameraStatusLabel}
                  </span>
                </div>

                {/* Risk Level Badge */}
                <div>
                  <span
                    className={`inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${getRiskLevelBadgeClass(
                      row.riskLevel
                    )}`}
                  >
                    {row.riskLevel === "LOW" && <CheckCircle2 className="w-3 h-3" />}
                    {row.riskLevel === "MEDIUM" && <HelpCircle className="w-3 h-3" />}
                    {(row.riskLevel === "HIGH" || row.riskLevel === "CRITICAL") && (
                      <AlertTriangle className="w-3 h-3" />
                    )}
                    {row.riskLevel}
                  </span>
                </div>

                {/* Hazard & AI Status */}
                <dl className="space-y-1 text-[11px] font-mono border-t border-slate-800/80 pt-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500">Hazard</dt>
                    <dd className="text-slate-200 font-semibold truncate">
                      {row.detectedHazard}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500">AI Status</dt>
                    <dd className="text-slate-300">{row.aiStatus}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500">Last Scan</dt>
                    <dd className="text-slate-400 tabular-nums">
                      {formatShortTimestamp(row.lastAnalyzedAt)}
                    </dd>
                  </div>
                </dl>

                <p className="text-[11px] text-slate-400 line-clamp-2 leading-snug">
                  {row.summary}
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-800/60 text-[10px] font-mono text-red-400 group-hover:text-red-300">
                <span>View Camera Details</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 3 & 4. Charts Grid: Hazard Distribution + Risk Trends */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Hazard Distribution (5 cols) */}
        <section className="xl:col-span-5 bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg space-y-4">
          <div className="border-b border-slate-800 pb-3">
            <h3 className="text-xs font-mono uppercase tracking-widest text-slate-300 font-bold flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-amber-400" />
              Hazard Distribution
            </h3>
            <p className="text-[11px] text-slate-500 font-mono mt-0.5">
              Successful AI assessments only (excludes API failures &amp; inconclusive scans)
            </p>
          </div>

          {totalDistributionRecords === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center p-4 bg-[#11141b] rounded-lg border border-slate-800 space-y-2">
              <BarChart3 className="w-8 h-8 text-slate-700" />
              <p className="text-xs font-semibold text-slate-300">
                No Successful Analysis Records Yet
              </p>
              <p className="text-[11px] text-slate-500 font-mono max-w-xs">
                Run a frame scan in CCTV Monitoring or upload an image in AI Hazard Detection to populate this chart.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={hazardDistribution}
                  margin={{ top: 10, right: 12, left: -18, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis
                    dataKey="name"
                    stroke="#64748b"
                    fontSize={10}
                    fontFamily="monospace"
                    interval={0}
                    angle={-12}
                    textAnchor="end"
                  />
                  <YAxis
                    stroke="#64748b"
                    fontSize={10}
                    fontFamily="monospace"
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0c0e12",
                      borderColor: "#334155",
                      borderRadius: "6px",
                      fontSize: "11px",
                      fontFamily: "monospace",
                      color: "#fff",
                    }}
                  />
                  <Bar dataKey="count" name="Assessments" radius={[4, 4, 0, 0]}>
                    {hazardDistribution.map((entry, idx) => (
                      <Cell key={`cell-${idx}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Risk Trends (7 cols) */}
        <section className="xl:col-span-7 bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg space-y-4">
          <div className="border-b border-slate-800 pb-3">
            <h3 className="text-xs font-mono uppercase tracking-widest text-slate-300 font-bold flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-sky-400" />
              Risk Trends Over Time
            </h3>
            <p className="text-[11px] text-slate-500 font-mono mt-0.5">
              Calculated risk score (0–100) from actual AI assessments recorded during this session
            </p>
          </div>

          {trendChartData.length < 2 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center p-4 bg-[#11141b] rounded-lg border border-slate-800 space-y-2">
              <TrendingUp className="w-8 h-8 text-slate-700" />
              <p className="text-xs font-semibold text-slate-300">
                Insufficient Historical Data
              </p>
              <p className="text-[11px] text-slate-500 font-mono max-w-sm">
                At least 2 completed AI analyses are required to plot risk trends over time ({riskTrendPoints.length} recorded so far).
              </p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={trendChartData}
                  margin={{ top: 10, right: 16, left: -16, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis
                    dataKey="time"
                    stroke="#64748b"
                    fontSize={10}
                    fontFamily="monospace"
                  />
                  <YAxis
                    domain={[0, 100]}
                    stroke="#64748b"
                    fontSize={10}
                    fontFamily="monospace"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0c0e12",
                      borderColor: "#334155",
                      borderRadius: "6px",
                      fontSize: "11px",
                      fontFamily: "monospace",
                      color: "#fff",
                    }}
                  />
                  <Legend
                    wrapperStyle={{
                      fontSize: "10px",
                      fontFamily: "monospace",
                      paddingTop: "4px",
                    }}
                  />
                  {trendSeriesKeys.map((key, idx) => (
                    <Line
                      key={key}
                      type="monotone"
                      dataKey={key}
                      stroke={ZONE_LINE_COLORS[idx % ZONE_LINE_COLORS.length]}
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      connectNulls
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* 5. Recent Risk Activity Table */}
      <section className="bg-[#0e1117] border border-slate-800 rounded-lg shadow-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-mono uppercase tracking-widest text-slate-300 font-bold flex items-center gap-2">
              <Activity className="w-4 h-4 text-red-500" />
              Recent Risk Activity
            </h3>
            <p className="text-[11px] text-slate-500 font-mono mt-0.5">
              Latest actual AI analysis events from CCTV Monitoring and AI Hazard Detection
            </p>
          </div>
          <span className="text-[10px] font-mono text-slate-500">
            {recentActivity.length} events
          </span>
        </div>

        {recentActivity.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 font-mono">
            No risk activity recorded yet. Events will appear here after CCTV frame scans or uploaded image analyses complete.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-[#11141b] text-slate-400 text-[10px] uppercase tracking-wider border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Camera / Zone</th>
                  <th className="px-4 py-3">Hazard Type</th>
                  <th className="px-4 py-3">Risk Level</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {recentActivity.map((item) => (
                  <tr key={item.id} className="hover:bg-[#11141b]/60 transition">
                    <td className="px-4 py-3 text-slate-400 whitespace-nowrap tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-600" />
                        {formatShortTimestamp(item.timestamp)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                      {item.source}
                    </td>
                    <td className="px-4 py-3 text-white max-w-[260px] truncate" title={item.zoneName}>
                      {item.zoneName}
                    </td>
                    <td className="px-4 py-3 text-slate-200 whitespace-nowrap">
                      {item.hazardType}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${getRiskLevelBadgeClass(
                          item.riskLevel as any
                        )}`}
                      >
                        {item.riskLevel}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                      {item.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
