import React, { useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  Expand,
  RefreshCw,
  VideoOff,
  Loader2,
  MapPin,
  AlertTriangle,
  Flame,
  Wind,
  CheckCircle2,
  HelpCircle,
  ScanSearch,
  Clock,
} from "lucide-react";
import { CameraAnalysisState, CameraFeed, CameraRuntimeState } from "../types";
import {
  deriveCameraStatus,
  formatPlaybackTime,
  getCameraStatusBadgeClass,
  getCameraStatusDotClass,
  getVideoErrorMessage,
} from "../data/cameras";
import {
  formatShortTime,
  getDetectionSeverityBadgeClass,
} from "../data/cctvMonitoring";

interface CameraFeedCardProps {
  camera: CameraFeed;
  state: CameraRuntimeState;
  analysis?: CameraAnalysisState;
  reloadKey: number;
  onStateChange: (cameraId: string, patch: Partial<CameraRuntimeState>) => void;
  onExpand: (camera: CameraFeed) => void;
  onReload: (cameraId: string) => void;
  onManualScan: (cameraId: string) => void;
  onRegisterVideo: (cameraId: string, el: HTMLVideoElement | null) => void;
}

export const CameraFeedCard: React.FC<CameraFeedCardProps> = ({
  camera,
  state,
  analysis,
  reloadKey,
  onStateChange,
  onExpand,
  onReload,
  onManualScan,
  onRegisterVideo,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hasPlayedRef = useRef<boolean>(state.hasPlayed);
  const userPausedRef = useRef<boolean>(false);
  const attemptedAutoplayRef = useRef<boolean>(false);

  const [autoplayError, setAutoplayError] = useState<string | null>(null);

  hasPlayedRef.current = state.hasPlayed;

  const videoSrc =
    reloadKey > 0 ? `${camera.streamUrl}?reload=${reloadKey}` : camera.streamUrl;

  useEffect(() => {
    onRegisterVideo(camera.id, videoRef.current);
    return () => {
      onRegisterVideo(camera.id, null);
    };
  }, [camera.id, onRegisterVideo]);

  const attemptAutoplay = async (video: HTMLVideoElement) => {
    if (userPausedRef.current || attemptedAutoplayRef.current) return;
    attemptedAutoplayRef.current = true;
    video.muted = true;

    try {
      await video.play();
      setAutoplayError(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        setAutoplayError(
          "Autoplay was blocked by your browser. Click Play to start this feed."
        );
      } else if (err instanceof DOMException && err.name === "AbortError") {
        // Ignore play() interrupted by load()
        attemptedAutoplayRef.current = false;
      } else {
        setAutoplayError("Automatic playback could not start. Click Retry to play.");
      }
    }
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    userPausedRef.current = false;
    attemptedAutoplayRef.current = false;
    setAutoplayError(null);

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
  }, [reloadKey, camera.available, camera.id]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = state.isMuted;
    }
  }, [state.isMuted]);

  const handleTogglePlay = async () => {
    const video = videoRef.current;
    if (!video || state.errorMessage || camera.available === false) return;

    if (video.paused) {
      userPausedRef.current = false;
      setAutoplayError(null);
      try {
        await video.play();
      } catch (err) {
        const message =
          err instanceof DOMException && err.name === "NotAllowedError"
            ? "Playback was blocked by browser policy. Click Play again."
            : "Unable to start video playback.";
        setAutoplayError(message);
      }
    } else {
      userPausedRef.current = true;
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
      // Fullscreen declined by browser policy.
    }
  };

  const statusLabel =
    state.isLoading && !state.errorMessage && !state.isLoaded
      ? "Loading"
      : state.status;

  const isHazard = analysis?.detectionStatus === "HAZARD_DETECTED";
  const isInconclusive = analysis?.detectionStatus === "INCONCLUSIVE";
  const isClear = analysis?.detectionStatus === "NO_VISIBLE_HAZARD";
  const isCriticalOrFire =
    isHazard &&
    (analysis?.severity === "Critical" ||
      analysis?.latestHazardType === "Fire" ||
      analysis?.latestHazardType === "Fire & Smoke");

  const boxedDetections = (analysis?.detections || []).filter(
    (d) => Array.isArray(d.box2d) && d.box2d.length === 4
  );

  const cardBorderClass = isCriticalOrFire
    ? "border-red-500 ring-1 ring-red-500/40"
    : isHazard
    ? "border-orange-500/90 ring-1 ring-orange-500/30"
    : state.errorMessage
    ? "border-red-800/80"
    : state.status === "Playing"
    ? "border-emerald-700/60"
    : "border-slate-800 hover:border-slate-700";

  return (
    <article
      className={`bg-[#0e1117] border rounded-lg overflow-hidden shadow-lg flex flex-col transition ${cardBorderClass}`}
    >
      {/* Card Header */}
      <div className="px-4 py-3 bg-[#11141b] border-b border-slate-800 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200 tracking-wider">
              {camera.id}
            </span>
            <h3 className="text-sm font-bold text-white truncate font-sans">
              {camera.name}
            </h3>
            {isHazard && (
              <span
                className={`inline-flex items-center gap-1 text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border ${getDetectionSeverityBadgeClass(
                  analysis.severity
                )}`}
              >
                {analysis.latestHazardType === "Fire" ||
                analysis.latestHazardType === "Fire & Smoke" ? (
                  <Flame className="w-2.5 h-2.5" />
                ) : analysis.latestHazardType === "Smoke" ? (
                  <Wind className="w-2.5 h-2.5" />
                ) : (
                  <AlertTriangle className="w-2.5 h-2.5" />
                )}
                {analysis.severity} ALERT
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-1 truncate">
            <MapPin className="w-3 h-3 text-slate-500 shrink-0" />
            <span className="truncate">{camera.location}</span>
          </p>
        </div>

        <div className="flex flex-col items-end gap-1 shrink-0">
          <span
            className={`inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${getCameraStatusBadgeClass(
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
          <span className="text-[9px] font-mono uppercase tracking-wider text-slate-500">
            {camera.feedType}
          </span>
        </div>
      </div>

      {/* Video Viewport */}
      <div
        ref={containerRef}
        className="relative aspect-video bg-black flex items-center justify-center overflow-hidden"
      >
        <video
          ref={videoRef}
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
            if (v.paused) {
              attemptAutoplay(v);
            }
          }}
          onPlay={() => {
            hasPlayedRef.current = true;
            setAutoplayError(null);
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
            setAutoplayError(null);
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

        {/* Real AI Bounding Boxes (ONLY when Gemini returned valid box2d coordinates) */}
        {!state.errorMessage &&
          isHazard &&
          boxedDetections.map((det) => {
            const [ymin, xmin, ymax, xmax] = det.box2d!;
            const isCrit = det.severity === "Critical";
            const isHigh = det.severity === "High";
            const borderColor = isCrit
              ? "border-red-500 bg-red-500/15"
              : isHigh
              ? "border-orange-500 bg-orange-500/15"
              : "border-yellow-400 bg-yellow-400/15";
            const labelBg = isCrit
              ? "bg-red-600 text-white"
              : isHigh
              ? "bg-orange-600 text-white"
              : "bg-yellow-500 text-slate-950";
            return (
              <div
                key={det.id}
                style={{
                  top: `${ymin / 10}%`,
                  left: `${xmin / 10}%`,
                  height: `${(ymax - ymin) / 10}%`,
                  width: `${(xmax - xmin) / 10}%`,
                }}
                className={`absolute border-2 pointer-events-none rounded-sm ${borderColor}`}
              >
                <span
                  className={`absolute top-0 left-0 px-1.5 py-0.5 text-[9px] font-mono font-bold rounded-br-sm whitespace-nowrap ${labelBg}`}
                >
                  {det.name}
                  {typeof det.confidence === "number"
                    ? ` ${Math.round(det.confidence * 100)}%`
                    : ""}
                </span>
              </div>
            );
          })}

        {/* Minimal corner HUD label */}
        {!state.errorMessage && (
          <div className="absolute top-2.5 left-2.5 pointer-events-none flex items-center gap-2 bg-slate-950/75 border border-slate-700/80 px-2 py-1 rounded text-[10px] font-mono text-slate-200">
            <span
              className={`w-1.5 h-1.5 rounded-full ${getCameraStatusDotClass(
                state.status,
                state.isLoading && !state.isLoaded
              )}`}
            />
            <span>{camera.id}</span>
            {state.resolution && (
              <span className="text-slate-400 border-l border-slate-700 pl-2">
                {state.resolution}
              </span>
            )}
          </div>
        )}

        {/* AI Analyzing pill */}
        {analysis?.aiStatus === "Analyzing" && !state.errorMessage && (
          <div className="absolute top-2.5 right-2.5 bg-slate-950/85 border border-sky-600/70 px-2 py-1 rounded flex items-center gap-1.5 text-[10px] font-mono text-sky-300">
            <Loader2 className="w-3 h-3 animate-spin" />
            <span>AI Scanning</span>
          </div>
        )}

        {/* Loading Overlay */}
        {state.isLoading && !state.isLoaded && !state.errorMessage && (
          <div className="absolute inset-0 bg-slate-950/80 flex flex-col items-center justify-center gap-2 text-slate-300">
            <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
            <span className="text-xs font-mono uppercase tracking-wider">
              Loading camera stream...
            </span>
          </div>
        )}

        {/* Buffering Indicator */}
        {state.isBuffering &&
          state.isLoaded &&
          !state.errorMessage &&
          analysis?.aiStatus !== "Analyzing" && (
            <div className="absolute top-2.5 right-2.5 bg-slate-950/80 border border-slate-700 px-2 py-1 rounded flex items-center gap-1.5 text-[10px] font-mono text-amber-300">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Buffering</span>
            </div>
          )}

        {/* Autoplay Blocked Notice */}
        {autoplayError && !state.errorMessage && !state.isPlaying && (
          <div className="absolute inset-x-3 bottom-3 bg-slate-950/90 border border-amber-600/70 rounded p-2.5 flex items-center justify-between gap-2 text-[11px] text-amber-200">
            <span>{autoplayError}</span>
            <button
              type="button"
              onClick={handleTogglePlay}
              className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-slate-950 font-mono font-bold rounded text-[10px] shrink-0"
            >
              Retry Play
            </button>
          </div>
        )}

        {/* Offline / Error Overlay */}
        {state.errorMessage && (
          <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center p-4 text-center gap-3">
            <div className="w-11 h-11 rounded-full bg-red-950/80 border border-red-700/60 flex items-center justify-center">
              <VideoOff className="w-5 h-5 text-red-400" />
            </div>
            <div className="space-y-1 max-w-xs">
              <p className="text-xs font-mono font-bold uppercase text-red-400 tracking-wider">
                Camera Offline
              </p>
              <p className="text-xs text-slate-400 leading-relaxed">
                {state.errorMessage}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onReload(camera.id)}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 rounded text-xs font-mono flex items-center gap-1.5 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Feed</span>
            </button>
          </div>
        )}
      </div>

      {/* AI Detection Status Strip */}
      <div
        className={`px-3.5 py-2.5 border-t text-[11px] space-y-1 ${
          isHazard
            ? "bg-red-950/25 border-red-800/60"
            : isInconclusive
            ? "bg-amber-950/20 border-amber-800/50"
            : "bg-[#0c0e12] border-slate-800"
        }`}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 min-w-0 font-mono">
            {analysis?.aiStatus === "Analyzing" ? (
              <Loader2 className="w-3.5 h-3.5 text-sky-400 animate-spin shrink-0" />
            ) : isHazard ? (
              <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
            ) : isInconclusive ? (
              <HelpCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            ) : isClear ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : (
              <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            )}
            <span
              className={`font-bold truncate ${
                isHazard
                  ? "text-red-300"
                  : isInconclusive
                  ? "text-amber-300"
                  : isClear
                  ? "text-emerald-300"
                  : "text-slate-300"
              }`}
            >
              {analysis?.latestHazardLabel || "Awaiting first frame scan"}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px]">
            <span className="text-slate-500">
              AI: <strong className="text-slate-300">{analysis?.aiStatus || "Idle"}</strong>
            </span>
            {typeof analysis?.confidence === "number" && (
              <span className="px-1.5 py-0.2 rounded bg-slate-900 border border-slate-700 text-slate-300 tabular-nums">
                {Math.round(analysis.confidence * 100)}%
              </span>
            )}
          </div>
        </div>

        <p className="text-[11px] text-slate-400 line-clamp-2 leading-snug">
          {analysis?.aiStatus === "Error" && analysis.lastError
            ? analysis.lastError
            : analysis?.summary || "Periodic frame inspection will begin automatically once video playback starts."}
        </p>

        <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 pt-0.5">
          <span>Last AI scan: {formatShortTime(analysis?.lastAnalyzedAt || null)}</span>
          {analysis?.lastFrameTime !== null && analysis?.lastFrameTime !== undefined && (
            <span>Frame: {analysis.lastFrameTime.toFixed(1)}s</span>
          )}
        </div>
      </div>

      {/* Playback Controls Bar */}
      <div className="px-3 py-2.5 bg-[#11141b] border-t border-slate-800 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            disabled={Boolean(state.errorMessage) || camera.available === false}
            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-100 border border-slate-700 rounded text-xs font-mono flex items-center gap-1.5 transition"
            title={state.isPlaying ? "Pause Feed" : "Play Feed"}
          >
            {state.isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 text-amber-400" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 text-emerald-400" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            disabled={Boolean(state.errorMessage) || camera.available === false}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 border border-slate-700 rounded transition"
            title={state.isMuted ? "Unmute Audio" : "Mute Audio"}
            aria-label={state.isMuted ? `Unmute ${camera.name}` : `Mute ${camera.name}`}
          >
            {state.isMuted ? (
              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-sky-400" />
            )}
          </button>

          <span className="text-[11px] font-mono text-slate-400 pl-1 tabular-nums">
            {formatPlaybackTime(state.currentTime)} / {formatPlaybackTime(state.duration)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onManualScan(camera.id)}
            disabled={
              Boolean(state.errorMessage) ||
              !state.isLoaded ||
              analysis?.aiStatus === "Analyzing"
            }
            className="px-2 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 border border-slate-700 rounded text-[11px] font-mono flex items-center gap-1 transition"
            title="Analyze current frame now"
          >
            <ScanSearch className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden sm:inline">Scan</span>
          </button>

          <button
            type="button"
            onClick={handleFullscreen}
            disabled={Boolean(state.errorMessage) || camera.available === false}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 border border-slate-700 rounded transition"
            title="Fullscreen"
            aria-label={`Fullscreen ${camera.name}`}
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onExpand(camera)}
            className="px-2.5 py-1.5 bg-slate-900 hover:bg-red-950/70 text-slate-200 hover:text-red-300 border border-slate-700 hover:border-red-600/60 rounded text-xs font-mono flex items-center gap-1.5 transition"
            title="Expand Camera View"
          >
            <Expand className="w-3.5 h-3.5" />
            <span>Expand</span>
          </button>
        </div>
      </div>
    </article>
  );
};
