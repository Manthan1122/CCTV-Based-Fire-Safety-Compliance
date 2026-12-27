import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  PlayCircle,
  AlertTriangle,
  Flame,
  ShieldAlert,
  Search,
  RefreshCw,
  VideoOff,
  X,
  PauseCircle,
  Sparkles,
} from "lucide-react";
import {
  CameraAnalysisState,
  CameraFeed,
  CameraRuntimeState,
  CCTVAlert,
  CCTVMonitoringConfig,
  CCTVMonitoringSummary,
} from "../types";
import { DEFAULT_CAMERAS, createInitialCameraState } from "../data/cameras";
import { apiUrl } from "../config/api";
import {
  CCTV_INTERVAL_OPTIONS,
  captureVideoFrame,
  createInitialAnalysisState,
} from "../data/cctvMonitoring";
import { CameraFeedCard } from "./CameraFeedCard";
import { CameraDetailView } from "./CameraDetailView";
import { CCTVAlertPanel } from "./CCTVAlertPanel";

type StatusFilter = "ALL" | "ONLINE" | "PLAYING" | "PAUSED" | "OFFLINE";

interface CCTVMonitoringProps {
  cameras?: CameraFeed[];
  cameraStates?: Record<string, CameraRuntimeState>;
  onCamerasChange?: (cameras: CameraFeed[]) => void;
  onCameraStatesChange?: React.Dispatch<React.SetStateAction<Record<string, CameraRuntimeState>>>;
  analysisMap: Record<string, CameraAnalysisState>;
  alerts: CCTVAlert[];
  config: CCTVMonitoringConfig;
  summary: CCTVMonitoringSummary;
  focusedCameraId: string | null;
  onClearFocusedCamera: () => void;
  onSyncPayload: (payload: any) => void;
  onToggleMonitoring: (enabled: boolean) => void;
  onChangeInterval: (intervalMs: number) => void;
  onAcknowledgeAlert: (alertId: string) => void;
  onResolveAlert: (alertId: string) => void;
  onClearResolvedAlerts: () => void;
}

export const CCTVMonitoring: React.FC<CCTVMonitoringProps> = ({
  cameras: externalCameras,
  cameraStates: externalCameraStates,
  onCamerasChange,
  onCameraStatesChange,
  analysisMap,
  alerts,
  config,
  summary,
  focusedCameraId,
  onClearFocusedCamera,
  onSyncPayload,
  onToggleMonitoring,
  onChangeInterval,
  onAcknowledgeAlert,
  onResolveAlert,
  onClearResolvedAlerts,
}) => {
  const [localCameras, setLocalCameras] = useState<CameraFeed[]>(DEFAULT_CAMERAS);
  const [localCameraStates, setLocalCameraStates] = useState<Record<string, CameraRuntimeState>>(() =>
    Object.fromEntries(
      DEFAULT_CAMERAS.map((cam) => [cam.id, createInitialCameraState(cam.available)])
    )
  );
  const cameras = externalCameras ?? localCameras;
  const setCameras = useCallback(
    (next: CameraFeed[]) => {
      if (onCamerasChange) onCamerasChange(next);
      else setLocalCameras(next);
    },
    [onCamerasChange]
  );
  const cameraStates = externalCameraStates ?? localCameraStates;
  const setCameraStates = onCameraStatesChange ?? setLocalCameraStates;
  const [reloadKeys, setReloadKeys] = useState<Record<string, number>>({});
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [selectedCameraId, setSelectedCameraId] = useState<string | null>(null);
  const [isFetchingCatalog, setIsFetchingCatalog] = useState<boolean>(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const inFlightCamerasRef = useRef<Set<string>>(new Set());
  const lastAttemptRef = useRef<Record<string, number>>({});
  const camerasRef = useRef<CameraFeed[]>(cameras);
  const configRef = useRef<CCTVMonitoringConfig>(config);

  camerasRef.current = cameras;
  configRef.current = config;

  // Open expanded camera view if requested from Emergency Response Center
  useEffect(() => {
    if (focusedCameraId) {
      setSelectedCameraId(focusedCameraId);
      onClearFocusedCamera();
    }
  }, [focusedCameraId, onClearFocusedCamera]);

  const handleRegisterVideo = useCallback(
    (cameraId: string, el: HTMLVideoElement | null) => {
      videoRefs.current[cameraId] = el;
    },
    []
  );

  const fetchCameraCatalog = useCallback(async (triggerReload = false) => {
    setIsFetchingCatalog(true);
    setCatalogError(null);

    try {
      const response = await fetch(apiUrl("/api/cameras"));
      if (!response.ok) {
        throw new Error(`Camera catalog request failed (HTTP ${response.status}).`);
      }

      const data = await response.json();
      if (!data.success || !Array.isArray(data.cameras)) {
        throw new Error(data.error || "Invalid camera catalog response from server.");
      }

      const fetched: CameraFeed[] = data.cameras.map((cam: CameraFeed) => ({
        ...cam,
        streamUrl: apiUrl(cam.streamUrl),
      }));
      setCameras(fetched);

      setCameraStates((prev) => {
        const next: Record<string, CameraRuntimeState> = {};
        for (const cam of fetched) {
          if (!triggerReload && prev[cam.id]) {
            next[cam.id] =
              cam.available === false ? createInitialCameraState(false) : prev[cam.id];
          } else {
            next[cam.id] = createInitialCameraState(cam.available);
          }
        }
        return next;
      });

      if (triggerReload) {
        setReloadKeys((prev) => {
          const next: Record<string, number> = { ...prev };
          for (const cam of fetched) {
            next[cam.id] = (next[cam.id] || 0) + 1;
          }
          return next;
        });
      }
    } catch (err: any) {
      setCatalogError(
        err?.message || "Could not reach backend camera service. Using configured camera routes."
      );
      if (triggerReload) {
        setReloadKeys((prev) => {
          const next: Record<string, number> = { ...prev };
          for (const cam of camerasRef.current) {
            next[cam.id] = (next[cam.id] || 0) + 1;
          }
          return next;
        });
      }
    } finally {
      setIsFetchingCatalog(false);
    }
  }, []);

  useEffect(() => {
    fetchCameraCatalog(false);
  }, [fetchCameraCatalog]);

  const analyzeCameraFrame = useCallback(
    async (cameraId: string, forceManual = false) => {
      const video = videoRefs.current[cameraId];
      if (!video || inFlightCamerasRef.current.has(cameraId)) return;

      const captured = captureVideoFrame(video);
      if (!captured) return;

      inFlightCamerasRef.current.add(cameraId);
      lastAttemptRef.current[cameraId] = Date.now();

      try {
        const response = await fetch(apiUrl("/api/cctv/analyze-frame"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cameraId,
            frameBase64: captured.frameBase64,
            mimeType: captured.mimeType,
            videoTimestamp: captured.videoTimestamp,
            // Force unique signature when operator manually clicks Scan
            frameSignature: forceManual
              ? `${captured.frameSignature}-${Date.now()}`
              : captured.frameSignature,
          }),
        });

        const payload = await response.json().catch(() => null);
        if (payload && Array.isArray(payload.cameraStates)) {
          onSyncPayload(payload);
        }
      } catch {
        // Keep video playback uninterrupted on transient network errors.
      } finally {
        inFlightCamerasRef.current.delete(cameraId);
      }
    },
    [onSyncPayload]
  );

  // Staggered periodic AI frame analysis scheduler
  useEffect(() => {
    if (!config.enabled) return;

    const tick = () => {
      if (!configRef.current.enabled) return;
      const now = Date.now();
      const intervalMs = configRef.current.intervalMs;

      camerasRef.current.forEach((cam, idx) => {
        const video = videoRefs.current[cam.id];
        if (!video || video.readyState < 2 || inFlightCamerasRef.current.has(cam.id)) {
          return;
        }

        const lastAttempt = lastAttemptRef.current[cam.id] || 0;
        // Stagger initial scan across cameras to avoid burst quota spikes
        const initialDelayMs = 2000 + idx * 3500;
        if (lastAttempt === 0) {
          lastAttemptRef.current[cam.id] = now - intervalMs + initialDelayMs;
          return;
        }

        if (now - lastAttempt >= intervalMs) {
          void analyzeCameraFrame(cam.id, false);
        }
      });
    };

    const timer = window.setInterval(tick, 1500);
    return () => window.clearInterval(timer);
  }, [config.enabled, analyzeCameraFrame]);

  const handleStateChange = useCallback(
    (cameraId: string, patch: Partial<CameraRuntimeState>) => {
      setCameraStates((prev) => {
        const current = prev[cameraId] || createInitialCameraState();
        return {
          ...prev,
          [cameraId]: { ...current, ...patch },
        };
      });
    },
    []
  );

  const handleReloadCamera = useCallback((cameraId: string) => {
    setCameraStates((prev) => ({
      ...prev,
      [cameraId]: createInitialCameraState(true),
    }));
    setReloadKeys((prev) => ({
      ...prev,
      [cameraId]: (prev[cameraId] || 0) + 1,
    }));
  }, []);

  // Playback metrics derived strictly from actual HTML video states
  const playbackMetrics = useMemo(() => {
    let online = 0;
    let playing = 0;
    let paused = 0;
    let offline = 0;

    for (const cam of cameras) {
      const s = cameraStates[cam.id];
      if (!s) continue;

      if (s.errorMessage) {
        offline += 1;
      } else if (s.isLoaded) {
        online += 1;
        if (s.status === "Playing") {
          playing += 1;
        } else if (s.status === "Paused") {
          paused += 1;
        }
      }
    }

    return {
      total: cameras.length,
      online,
      playing,
      paused,
      offline,
    };
  }, [cameras, cameraStates]);

  const filteredCameras = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return cameras.filter((cam) => {
      const state = cameraStates[cam.id] || createInitialCameraState(cam.available);
      const matchesQuery =
        !query ||
        cam.name.toLowerCase().includes(query) ||
        cam.id.toLowerCase().includes(query) ||
        cam.location.toLowerCase().includes(query);

      if (!matchesQuery) return false;

      switch (statusFilter) {
        case "ONLINE":
          return state.isLoaded && !state.errorMessage;
        case "PLAYING":
          return state.isLoaded && !state.errorMessage && state.status === "Playing";
        case "PAUSED":
          return state.isLoaded && !state.errorMessage && state.status === "Paused";
        case "OFFLINE":
          return Boolean(state.errorMessage);
        case "ALL":
        default:
          return true;
      }
    });
  }, [cameras, cameraStates, searchQuery, statusFilter]);

  const selectedCamera = selectedCameraId
    ? cameras.find((c) => c.id === selectedCameraId) || null
    : null;

  if (selectedCamera) {
    return (
      <CameraDetailView
        camera={selectedCamera}
        state={
          cameraStates[selectedCamera.id] ||
          createInitialCameraState(selectedCamera.available)
        }
        analysis={
          analysisMap[selectedCamera.id] ||
          createInitialAnalysisState(
            selectedCamera.id,
            selectedCamera.name,
            selectedCamera.location
          )
        }
        reloadKey={reloadKeys[selectedCamera.id] || 0}
        allCameras={cameras}
        onBack={() => setSelectedCameraId(null)}
        onSelectCamera={(cam) => setSelectedCameraId(cam.id)}
        onStateChange={handleStateChange}
        onReload={handleReloadCamera}
        onManualScan={(id) => void analyzeCameraFrame(id, true)}
        onRegisterVideo={handleRegisterVideo}
      />
    );
  }

  const filterOptions: Array<{ id: StatusFilter; label: string; count: number }> = [
    { id: "ALL", label: "All", count: playbackMetrics.total },
    { id: "ONLINE", label: "Online", count: playbackMetrics.online },
    { id: "PLAYING", label: "Playing", count: playbackMetrics.playing },
    { id: "PAUSED", label: "Paused", count: playbackMetrics.paused },
    { id: "OFFLINE", label: "Offline", count: playbackMetrics.offline },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner + Auto AI Controls */}
      <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Camera className="w-5 h-5 text-red-500 shrink-0" />
            <h2 className="text-lg font-bold text-white tracking-tight font-sans">
              CCTV Surveillance Monitoring
            </h2>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-900 text-slate-300 border border-slate-700 uppercase tracking-wider">
              Recorded Demo Feeds
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Automatic muted playback with periodic Gemini Vision smoke &amp; fire frame detection on recorded hospital demo videos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 font-mono text-xs">
          {/* Auto AI Analysis Toggle */}
          <button
            type="button"
            onClick={() => onToggleMonitoring(!config.enabled)}
            className={`px-3 py-2 rounded border font-semibold flex items-center gap-1.5 transition ${
              config.enabled
                ? "bg-emerald-950/70 hover:bg-emerald-900/80 text-emerald-300 border-emerald-600/60"
                : "bg-[#11141b] hover:bg-slate-800 text-slate-300 border-slate-700"
            }`}
          >
            {config.enabled ? (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Auto AI: ON</span>
              </>
            ) : (
              <>
                <PauseCircle className="w-3.5 h-3.5" />
                <span>Auto AI: PAUSED</span>
              </>
            )}
          </button>

          {/* Interval Selector */}
          <select
            value={config.intervalMs}
            onChange={(e) => onChangeInterval(Number(e.target.value))}
            className="bg-[#11141b] border border-slate-700 rounded px-2.5 py-2 text-slate-200 focus:outline-none focus:border-red-500"
            aria-label="Frame analysis interval"
          >
            {CCTV_INTERVAL_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                Interval: {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => fetchCameraCatalog(true)}
            disabled={isFetchingCatalog}
            className="px-3.5 py-2 bg-[#11141b] hover:bg-slate-800 border border-slate-700 text-slate-100 rounded font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetchingCatalog ? "animate-spin" : ""}`} />
            <span>Refresh Feeds</span>
          </button>
        </div>
      </div>

      {/* Catalog Error Banner */}
      {catalogError && (
        <div className="bg-amber-950/50 border border-amber-700/70 text-amber-200 rounded-lg p-3.5 flex items-start justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold block">Camera catalog warning</span>
              <span className="text-amber-300/90">{catalogError}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCatalogError(null)}
            className="text-amber-300 hover:text-white"
            aria-label="Dismiss warning"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Surveillance Overview Statistics (6 Real Calculated KPIs) */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-3.5 shadow-lg space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase text-slate-500 font-semibold">
              Total Cameras
            </span>
            <Camera className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-2xl font-mono font-bold text-white tabular-nums">
            {playbackMetrics.total}
          </p>
        </div>

        <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-3.5 shadow-lg space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase text-slate-500 font-semibold">
              Online Cameras
            </span>
            <CheckCircle2 className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-2xl font-mono font-bold text-sky-300 tabular-nums">
            {playbackMetrics.online}
          </p>
        </div>

        <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-3.5 shadow-lg space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase text-slate-500 font-semibold">
              Currently Playing
            </span>
            <PlayCircle className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-mono font-bold text-emerald-400 tabular-nums">
            {playbackMetrics.playing}
          </p>
        </div>

        <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-3.5 shadow-lg space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase text-slate-500 font-semibold">
              Active Hazards
            </span>
            <AlertTriangle
              className={`w-4 h-4 ${
                summary.camerasWithActiveHazards > 0
                  ? "text-orange-400"
                  : "text-slate-500"
              }`}
            />
          </div>
          <p
            className={`text-2xl font-mono font-bold tabular-nums ${
              summary.camerasWithActiveHazards > 0 ? "text-orange-300" : "text-slate-200"
            }`}
          >
            {summary.camerasWithActiveHazards}
          </p>
          <p className="text-[9px] font-mono text-slate-500">Cameras affected</p>
        </div>

        <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-3.5 shadow-lg space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase text-slate-500 font-semibold">
              Smoke/Fire Alerts
            </span>
            <Flame
              className={`w-4 h-4 ${
                summary.activeSmokeFireAlerts > 0 ? "text-red-400" : "text-slate-500"
              }`}
            />
          </div>
          <p
            className={`text-2xl font-mono font-bold tabular-nums ${
              summary.activeSmokeFireAlerts > 0 ? "text-red-300" : "text-slate-200"
            }`}
          >
            {summary.activeSmokeFireAlerts}
          </p>
          <p className="text-[9px] font-mono text-slate-500">Active alerts</p>
        </div>

        <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-3.5 shadow-lg space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase text-slate-500 font-semibold">
              Critical Alerts
            </span>
            <ShieldAlert
              className={`w-4 h-4 ${
                summary.criticalAlerts > 0 ? "text-red-500" : "text-slate-500"
              }`}
            />
          </div>
          <p
            className={`text-2xl font-mono font-bold tabular-nums ${
              summary.criticalAlerts > 0 ? "text-red-400" : "text-slate-200"
            }`}
          >
            {summary.criticalAlerts}
          </p>
        </div>
      </div>

      {/* Search & Status Filter Toolbar */}
      <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by camera name, ID, or location..."
            className="w-full bg-[#11141b] border border-slate-800 rounded pl-9 pr-8 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-red-500 font-mono"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-2.5 text-slate-500 hover:text-slate-300"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          {filterOptions.map((option) => {
            const active = statusFilter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setStatusFilter(option.id)}
                className={`px-3 py-1.5 rounded text-xs font-mono font-semibold whitespace-nowrap border transition flex items-center gap-1.5 ${
                  active
                    ? "bg-red-600/20 text-red-300 border-red-500/70"
                    : "bg-[#11141b] text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700"
                }`}
              >
                <span>{option.label}</span>
                <span className="text-[10px] opacity-80 tabular-nums">({option.count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Camera Grid */}
      {cameras.length === 0 ? (
        <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-12 text-center space-y-2">
          <VideoOff className="w-8 h-8 text-slate-600 mx-auto" />
          <h3 className="text-sm font-bold text-white">No Cameras Configured</h3>
          <p className="text-xs text-slate-400 font-mono">
            No CCTV feeds were returned by the server. Click Refresh Feeds to retry.
          </p>
        </div>
      ) : filteredCameras.length === 0 ? (
        <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-12 text-center space-y-3">
          <Search className="w-8 h-8 text-slate-600 mx-auto" />
          <div>
            <h3 className="text-sm font-bold text-white">No Matching Cameras</h3>
            <p className="text-xs text-slate-400 font-mono mt-1">
              No cameras match your current search or status filter.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setStatusFilter("ALL");
            }}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 rounded text-xs font-mono transition"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredCameras.map((camera) => (
            <CameraFeedCard
              key={camera.id}
              camera={camera}
              state={
                cameraStates[camera.id] || createInitialCameraState(camera.available)
              }
              analysis={
                analysisMap[camera.id] ||
                createInitialAnalysisState(camera.id, camera.name, camera.location)
              }
              reloadKey={reloadKeys[camera.id] || 0}
              onStateChange={handleStateChange}
              onExpand={(cam) => setSelectedCameraId(cam.id)}
              onReload={handleReloadCamera}
              onManualScan={(id) => void analyzeCameraFrame(id, true)}
              onRegisterVideo={handleRegisterVideo}
            />
          ))}
        </div>
      )}

      {/* Camera-wise Live Detection Alert Panel */}
      <CCTVAlertPanel
        cameras={cameras}
        analysisMap={analysisMap}
        alerts={alerts}
        onAcknowledgeAlert={onAcknowledgeAlert}
        onResolveAlert={onResolveAlert}
        onClearResolvedAlerts={onClearResolvedAlerts}
        onViewCameraFeed={(cameraId) => setSelectedCameraId(cameraId)}
      />
    </div>
  );
};
