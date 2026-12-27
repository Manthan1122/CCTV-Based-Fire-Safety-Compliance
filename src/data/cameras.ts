import { CameraFeed, CameraRuntimeState, CameraStatus } from "../types";
import { apiUrl } from "../config/api";

export const DEFAULT_CAMERAS: CameraFeed[] = [
  {
    id: "CAM-01",
    name: "Main Corridor",
    location: "Block A - Floor 1 Corridor",
    filename: "Corridor.mp4",
    feedType: "Recorded Demo Feed",
    streamUrl: apiUrl("/api/videos/Corridor.mp4"),
  },
  {
    id: "CAM-02",
    name: "Emergency Ward",
    location: "Block A - Emergency Wing",
    filename: "Emergency_Ward.mp4",
    feedType: "Recorded Demo Feed",
    streamUrl: apiUrl("/api/videos/Emergency_Ward.mp4"),
  },
  {
    id: "CAM-03",
    name: "Hospital Lobby",
    location: "Main Building - Ground Floor",
    filename: "Hospital_Lobby.mp4",
    feedType: "Recorded Demo Feed",
    streamUrl: apiUrl("/api/videos/Hospital_Lobby.mp4"),
  },
  {
    id: "CAM-04",
    name: "Parking Area",
    location: "Exterior - North Parking Lot",
    filename: "Parking.mp4",
    feedType: "Recorded Demo Feed",
    streamUrl: apiUrl("/api/videos/Parking.mp4"),
  },
];

export function deriveCameraStatus(
  isLoaded: boolean,
  isPlaying: boolean,
  hasPlayed: boolean,
  errorMessage: string | null
): CameraStatus {
  if (errorMessage || !isLoaded) {
    return errorMessage ? "Offline" : "Online";
  }
  if (isPlaying) return "Playing";
  if (hasPlayed) return "Paused";
  return "Online";
}

export function createInitialCameraState(available?: boolean): CameraRuntimeState {
  const unavailable = available === false;
  return {
    isLoaded: false,
    isLoading: !unavailable,
    isPlaying: false,
    hasPlayed: false,
    isMuted: true,
    isBuffering: false,
    errorMessage: unavailable ? "Video source file is missing on the server." : null,
    currentTime: 0,
    duration: 0,
    resolution: null,
    status: "Offline",
  };
}

export function getVideoErrorMessage(mediaError: MediaError | null): string {
  if (!mediaError) {
    return "Unable to load camera video stream.";
  }
  switch (mediaError.code) {
    case MediaError.MEDIA_ERR_ABORTED:
      return "Video playback was aborted before completion.";
    case MediaError.MEDIA_ERR_NETWORK:
      return "Network error interrupted the video stream.";
    case MediaError.MEDIA_ERR_DECODE:
      return "Video stream could not be decoded by the browser.";
    case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
      return "Video source is missing, inaccessible, or unsupported.";
    default:
      return "Playback error occurred while loading the camera feed.";
  }
}

export function formatPlaybackTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0) {
    return "Unavailable";
  }
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function getCameraStatusBadgeClass(status: CameraStatus, isLoading: boolean): string {
  if (isLoading && status !== "Offline") {
    return "bg-slate-800/90 text-slate-300 border-slate-600";
  }
  switch (status) {
    case "Playing":
      return "bg-emerald-950/90 text-emerald-400 border-emerald-500/50";
    case "Online":
      return "bg-sky-950/90 text-sky-300 border-sky-500/50";
    case "Paused":
      return "bg-amber-950/90 text-amber-300 border-amber-500/50";
    case "Offline":
    default:
      return "bg-red-950/90 text-red-400 border-red-500/60";
  }
}

export function getCameraStatusDotClass(status: CameraStatus, isLoading: boolean): string {
  if (isLoading && status !== "Offline") {
    return "bg-slate-400 animate-pulse";
  }
  switch (status) {
    case "Playing":
      return "bg-emerald-400 animate-pulse";
    case "Online":
      return "bg-sky-400";
    case "Paused":
      return "bg-amber-400";
    case "Offline":
    default:
      return "bg-red-500";
  }
}
