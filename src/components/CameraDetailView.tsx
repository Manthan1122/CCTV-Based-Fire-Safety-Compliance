import React, { useEffect, useRef } from "react";
import {
  ArrowLeft,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  RefreshCw,
  VideoOff,
  Loader2,
  MapPin,
  FileVideo,
  Monitor,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  ScanSearch,
} from "lucide-react";
import { CameraAnalysisState, CameraFeed, CameraRuntimeState } from "../types";
import {
  deriveCameraStatus,
  formatFileSize,
  formatPlaybackTime,
  getCameraStatusBadgeClass,
  getCameraStatusDotClass,
  getVideoErrorMessage,
} from "../data/cameras";
import {
  formatShortTime,
  getDetectionSeverityBadgeClass,
} from "../data/cctvMonitoring";

interface CameraDetailViewProps {
  camera: CameraFeed;
  state: CameraRuntimeState;
  analysis?: CameraAnalysisState;
  reloadKey: number;
  allCameras: CameraFeed[];
  onBack: () => void;
  onSelectCamera: (camera: CameraFeed) => void;
  onStateChange: (cameraId: string, patch: Partial<CameraRuntimeState>) => void;
  onReload: (cameraId: string) => void;
  onManualScan: (cameraId: string) => void;
  onRegisterVideo: (cameraId: string, el: HTMLVideoElement | null) => void;
}

export const CameraDetailView: React.FC<CameraDetailViewProps> = ({
  camera,
  state,
  analysis,
  reloadKey,
  allCameras,
  onBack,
  onSelectCamera,
  onStateChange,
  onReload,
  onManualScan,
  onRegisterVideo,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hasPlayedRef = useRef<boolean>(state.hasPlayed);

  hasPlayedRef.current = state.hasPlayed;

  const videoSrc =
    reloadKey > 0 ? `${camera.streamUrl}?reload=${reloadKey}` : camera.streamUrl;

  const currentIndex = allCameras.findIndex((c) => c.id === camera.id);
  const prevCamera =
    currentIndex > 0 ? allCameras[currentIndex - 1] : allCameras[allCameras.length - 1];
  const nextCamera =
    currentIndex < allCameras.length - 1 ? allCameras[currentIndex + 1] : allCameras[0];

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (camera.available === false) {
      hasPlayedRef.current = false;
      onStateChange(camera.id, {
        isLoaded: false,
        isLoading: false,
        isPlaying: false,
        hasPlayed: false,
        isBuffering: false,
        errorMessage: "Video source file is missing on the server.",
        status: "Offline",
      });
      return;
    }

    hasPlayedRef.current = false;
    video.load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey, camera.id, camera.available]);

  useEffect(() => {
    onRegisterVideo(camera.id, videoRef.current);
    return () => onRegisterVideo(camera.id, null);
  }, [camera.id, reloadKey, onRegisterVideo]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = state.isMuted;
    }
  }, [state.isMuted]);

  const handleTogglePlay = async () => {
    const video = videoRef.current;
    if (!video || state.errorMessage || camera.available === false) return;

    if (video.paused) {
      try {
        await video.play();
      } catch (err) {
        const message =
          err instanceof DOMException && err.name === "NotAllowedError"
            ? "Playback was blocked by browser autoplay rules. Click Play again."
            : "Unable to start video playback.";
        onStateChange(camera.id, {
          isPlaying: false,
          isBuffering: false,
          errorMessage: message,
          status: "Offline",
        });
      }
    } else {
      video.pause();
    }
  };

  const handleToggleMute = () => {
    const video = videoRef.current;
    const nextMuted = !state.isMuted;
    if (video) {
      video.muted = nextMuted;
    }
    onStateChange(camera.id, { isMuted: nextMuted });
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current;
    const targetTime = Number(e.target.value);
    if (!video || !Number.isFinite(targetTime)) return;
    video.currentTime = targetTime;
    onStateChange(camera.id, { currentTime: targetTime });
  };

  const handleFullscreen = async () => {
    const target = containerRef.current;
    if (!target) return;

    try {
      if (document.fullscreenElement === target) {
        await document.exitFullscreen();
      } else if (target.requestFullscreen) {
        await target.requestFullscreen();
      } else if (videoRef.current?.requestFullscreen) {
        await videoRef.current.requestFullscreen();
      }
    } catch {
      // Browser declined fullscreen request.
    }
  };

  const statusLabel =
    state.isLoading && !state.errorMessage && !state.isLoaded
      ? "Loading"
      : state.status;

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={onBack}
            className="px-3.5 py-2 bg-[#11141b] hover:bg-slate-800 border border-slate-700 text-slate-200 rounded text-xs font-mono font-semibold flex items-center gap-1.5 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Camera Grid</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200">
              {camera.id}
            </span>
            <h2 className="text-base font-bold text-white font-sans">{camera.name}</h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase px-2.5 py-1 rounded border ${getCameraStatusBadgeClass(
              state.status,
              state.isLoading && !state.isLoaded
            )}`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${getCameraStatusDotClass(
                state.status,
                state.isLoading && !state.isLoaded
              )}`}
            />
            {statusLabel}
          </span>

          {allCameras.length > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onSelectCamera(prevCamera)}
                className="p-1.5 bg-[#11141b] hover:bg-slate-800 border border-slate-700 text-slate-300 rounded transition"
                title={`Previous: ${prevCamera.name}`}
                aria-label="Previous camera"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onSelectCamera(nextCamera)}
                className="p-1.5 bg-[#11141b] hover:bg-slate-800 border border-slate-700 text-slate-300 rounded transition"
                title={`Next: ${nextCamera.name}`}
                aria-label="Next camera"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Content Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Expanded Video Player (8 cols) */}
        <div className="xl:col-span-8 bg-[#0e1117] border border-slate-800 rounded-lg overflow-hidden shadow-lg flex flex-col">
          <div
            ref={containerRef}
            className="relative aspect-video bg-black flex items-center justify-center overflow-hidden"
          >
            <video
              ref={videoRef}
              key={`${camera.id}-${reloadKey}`}
              src={camera.available === false ? undefined : videoSrc}
              className="w-full h-full object-contain bg-black"
              crossOrigin="anonymous"
              preload="auto"
              autoPlay
              muted={state.isMuted}
              loop
              playsInline
              onLoadStart={() => {
                if (camera.available === false) return;
                hasPlayedRef.current = false;
                onStateChange(camera.id, {
                  isLoading: true,
                  isLoaded: false,
                  isPlaying: false,
                  hasPlayed: false,
                  isBuffering: false,
                  currentTime: 0,
                  errorMessage: null,
                  status: "Online",
                });
              }}
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                const resolution =
                  v.videoWidth > 0 && v.videoHeight > 0
                    ? `${v.videoWidth}×${v.videoHeight}`
                    : null;
                onStateChange(camera.id, {
                  isLoaded: true,
                  isLoading: false,
                  errorMessage: null,
                  duration: Number.isFinite(v.duration) ? v.duration : 0,
                  resolution,
                  status: deriveCameraStatus(true, !v.paused, hasPlayedRef.current, null),
                });
              }}
              onCanPlay={(e) => {
                const v = e.currentTarget;
                onStateChange(camera.id, {
                  isLoaded: true,
                  isLoading: false,
                  isBuffering: false,
                  errorMessage: null,
                  status: deriveCameraStatus(true, !v.paused, hasPlayedRef.current, null),
                });
              }}
              onPlay={() => {
                hasPlayedRef.current = true;
                onStateChange(camera.id, {
                  isLoaded: true,
                  isLoading: false,
                  isPlaying: true,
                  hasPlayed: true,
                  isBuffering: false,
                  errorMessage: null,
                  status: "Playing",
                });
              }}
              onPause={() => {
                onStateChange(camera.id, {
                  isPlaying: false,
                  isBuffering: false,
                  status: deriveCameraStatus(
                    true,
                    false,
                    hasPlayedRef.current,
                    state.errorMessage
                  ),
                });
              }}
              onWaiting={() => {
                onStateChange(camera.id, { isBuffering: true });
              }}
              onPlaying={() => {
                hasPlayedRef.current = true;
                onStateChange(camera.id, {
                  isLoaded: true,
                  isLoading: false,
                  isBuffering: false,
                  isPlaying: true,
                  hasPlayed: true,
                  errorMessage: null,
                  status: "Playing",
                });
              }}
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                onStateChange(camera.id, {
                  currentTime: v.currentTime,
                  duration: Number.isFinite(v.duration) ? v.duration : state.duration,
                });
              }}
              onEnded={() => {
                onStateChange(camera.id, {
                  isPlaying: false,
                  status: deriveCameraStatus(true, false, true, null),
                });
              }}
              onError={(e) => {
                const msg = getVideoErrorMessage(e.currentTarget.error);
                onStateChange(camera.id, {
                  isLoaded: false,
                  isLoading: false,
                  isPlaying: false,
                  isBuffering: false,
                  errorMessage: msg,
                  status: "Offline",
                });
              }}
            />

            {/* Loading State */}
            {state.isLoading && !state.isLoaded && !state.errorMessage && (
              <div className="absolute inset-0 bg-slate-950/80 flex flex-col items-center justify-center gap-2 text-slate-300">
                <Loader2 className="w-7 h-7 animate-spin text-sky-400" />
                <span className="text-xs font-mono uppercase tracking-wider">
                  Connecting to camera feed...
                </span>
              </div>
            )}

            {/* Buffering Badge */}
            {state.isBuffering && state.isLoaded && !state.errorMessage && (
              <div className="absolute top-3 right-3 bg-slate-950/85 border border-slate-700 px-2.5 py-1 rounded flex items-center gap-1.5 text-[11px] font-mono text-amber-300">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Buffering</span>
              </div>
            )}

            {/* Error State */}
            {state.errorMessage && (
              <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center p-6 text-center gap-3">
                <div className="w-12 h-12 rounded-full bg-red-950/80 border border-red-700/60 flex items-center justify-center">
                  <VideoOff className="w-6 h-6 text-red-400" />
                </div>
                <div className="space-y-1 max-w-sm">
                  <p className="text-sm font-mono font-bold uppercase text-red-400 tracking-wider">
                    Camera Offline
                  </p>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {state.errorMessage}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onManualScan(camera.id)}
                  disabled={
                    Boolean(state.errorMessage) ||
                    !state.isLoaded ||
                    analysis?.aiStatus === "Analyzing"
                  }
                  className="px-3 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 border border-slate-700 rounded text-xs font-mono flex items-center gap-1.5 transition"
                >
                  <ScanSearch className="w-3.5 h-3.5 text-sky-400" />
                  <span>
                    {analysis?.aiStatus === "Analyzing" ? "Scanning..." : "Scan Frame"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onReload(camera.id)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 rounded text-xs font-mono flex items-center gap-1.5 transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reload Camera Feed</span>
                </button>
              </div>
            )}
          </div>

          {/* Seek Bar + Playback Controls */}
          <div className="p-4 bg-[#11141b] border-t border-slate-800 space-y-3">
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-mono text-slate-400 tabular-nums w-11 text-right">
                {formatPlaybackTime(state.currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={state.duration > 0 ? state.duration : 0}
                step={0.1}
                value={Math.min(state.currentTime, state.duration || 0)}
                onChange={handleSeek}
                disabled={!state.isLoaded || state.duration <= 0 || Boolean(state.errorMessage)}
                className="flex-1 accent-red-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer disabled:opacity-40"
                aria-label="Seek video timeline"
              />
              <span className="text-[11px] font-mono text-slate-400 tabular-nums w-11">
                {formatPlaybackTime(state.duration)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  disabled={Boolean(state.errorMessage) || camera.available === false}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-white border border-slate-700 rounded text-xs font-mono font-semibold flex items-center gap-1.5 transition"
                >
                  {state.isPlaying ? (
                    <>
                      <Pause className="w-4 h-4 text-amber-400" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 text-emerald-400" />
                      <span>Play</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleToggleMute}
                  disabled={Boolean(state.errorMessage) || camera.available === false}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 border border-slate-700 rounded text-xs font-mono flex items-center gap-1.5 transition"
                >
                  {state.isMuted ? (
                    <>
                      <VolumeX className="w-4 h-4 text-slate-400" />
                      <span>Muted</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4 text-sky-400" />
                      <span>Audio On</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onManualScan(camera.id)}
                  disabled={
                    Boolean(state.errorMessage) ||
                    !state.isLoaded ||
                    analysis?.aiStatus === "Analyzing"
                  }
                  className="px-3 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 border border-slate-700 rounded text-xs font-mono flex items-center gap-1.5 transition"
                >
                  <ScanSearch className="w-3.5 h-3.5 text-sky-400" />
                  <span>
                    {analysis?.aiStatus === "Analyzing" ? "Scanning..." : "Scan Frame"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onReload(camera.id)}
                  className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 rounded text-xs font-mono flex items-center gap-1.5 transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reload</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleFullscreen}
                disabled={Boolean(state.errorMessage) || camera.available === false}
                className="px-3 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 border border-slate-700 rounded text-xs font-mono flex items-center gap-1.5 transition"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Fullscreen</span>
              </button>
            </div>
          </div>
        </div>

        {/* Camera Information Sidebar (4 cols) */}
        <aside className="xl:col-span-4 bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg space-y-5">
          <div className="border-b border-slate-800 pb-3">
            <h3 className="text-xs font-mono uppercase tracking-widest text-slate-400 font-bold flex items-center gap-2">
              <Monitor className="w-4 h-4 text-red-500" />
              Camera Feed Information
            </h3>
          </div>

          <dl className="space-y-3 text-xs font-mono">
            <div className="p-3 rounded bg-[#11141b] border border-slate-800 flex items-center justify-between gap-2">
              <dt className="text-slate-500 uppercase text-[10px]">Camera ID</dt>
              <dd className="text-white font-bold">{camera.id}</dd>
            </div>

            <div className="p-3 rounded bg-[#11141b] border border-slate-800 flex items-center justify-between gap-2">
              <dt className="text-slate-500 uppercase text-[10px]">Name</dt>
              <dd className="text-white font-semibold text-right">{camera.name}</dd>
            </div>

            <div className="p-3 rounded bg-[#11141b] border border-slate-800 space-y-1">
              <dt className="text-slate-500 uppercase text-[10px] flex items-center gap-1">
                <MapPin className="w-3 h-3" /> Hospital Location
              </dt>
              <dd className="text-slate-200">{camera.location}</dd>
            </div>

            <div className="p-3 rounded bg-[#11141b] border border-slate-800 flex items-center justify-between gap-2">
              <dt className="text-slate-500 uppercase text-[10px]">Feed Type</dt>
              <dd className="text-slate-200">{camera.feedType}</dd>
            </div>

            <div className="p-3 rounded bg-[#11141b] border border-slate-800 flex items-center justify-between gap-2">
              <dt className="text-slate-500 uppercase text-[10px]">Playback Status</dt>
              <dd
                className={`font-bold uppercase ${
                  state.errorMessage
                    ? "text-red-400"
                    : state.status === "Playing"
                    ? "text-emerald-400"
                    : state.status === "Paused"
                    ? "text-amber-300"
                    : "text-sky-300"
                }`}
              >
                {statusLabel}
              </dd>
            </div>

            <div className="p-3 rounded bg-[#11141b] border border-slate-800 flex items-center justify-between gap-2">
              <dt className="text-slate-500 uppercase text-[10px]">Resolution</dt>
              <dd className="text-slate-200">{state.resolution || "Pending metadata"}</dd>
            </div>

            <div className="p-3 rounded bg-[#11141b] border border-slate-800 flex items-center justify-between gap-2">
              <dt className="text-slate-500 uppercase text-[10px]">Duration</dt>
              <dd className="text-slate-200 tabular-nums">
                {state.duration > 0 ? formatPlaybackTime(state.duration) : "Pending metadata"}
              </dd>
            </div>

            <div className="p-3 rounded bg-[#11141b] border border-slate-800 space-y-1">
              <dt className="text-slate-500 uppercase text-[10px] flex items-center gap-1">
                <FileVideo className="w-3 h-3" /> Source File
              </dt>
              <dd className="text-slate-300 break-all">{camera.filename}</dd>
              {typeof camera.sizeBytes === "number" && (
                <dd className="text-[11px] text-slate-500">
                  File size: {formatFileSize(camera.sizeBytes)}
                </dd>
              )}
            </div>
          </dl>

          {state.errorMessage && (
            <div className="p-3 rounded bg-red-950/60 border border-red-700/70 text-xs text-red-300">
              <strong className="block font-mono uppercase text-[10px] text-red-400 mb-1">
                Playback Error Details
              </strong>
              {state.errorMessage}
            </div>
          )}

          {/* Latest AI Detection Summary */}
          <div className="border-t border-slate-800 pt-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-[10px] font-mono uppercase tracking-widest text-slate-400 font-bold">
                AI Detection Status
              </h4>
              <span className="text-[10px] font-mono text-slate-400">
                {analysis?.aiStatus || "Idle"}
              </span>
            </div>

            <div className="p-3 rounded bg-[#11141b] border border-slate-800 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-bold text-white flex items-center gap-1.5">
                  {analysis?.detectionStatus === "HAZARD_DETECTED" ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                  ) : analysis?.detectionStatus === "INCONCLUSIVE" ? (
                    <HelpCircle className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                  {analysis?.latestHazardLabel || "Awaiting first frame scan"}
                </span>
                {analysis && analysis.severity !== "None" && (
                  <span
                    className={`text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border ${getDetectionSeverityBadgeClass(
                      analysis.severity
                    )}`}
                  >
                    {analysis.severity}
                  </span>
                )}
              </div>

              <p className="text-slate-300 leading-relaxed text-[11px]">
                {analysis?.aiStatus === "Error" && analysis.lastError
                  ? analysis.lastError
                  : analysis?.summary || "No video frame analyzed yet."}
              </p>

              <p className="text-[10px] font-mono text-slate-500">
                Last scan: {formatShortTime(analysis?.lastAnalyzedAt || null)}
                {analysis?.model ? ` · ${analysis.model}` : ""}
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
