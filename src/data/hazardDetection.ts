import {
  HazardLevel,
  HazardOverallStatus,
  HighestHazardSeverity,
} from "../types";

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

export const ALLOWED_IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"];

export const MAX_IMAGE_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export function validateHazardImageFile(file: File): string | null {
  const mime = (file.type || "").toLowerCase();
  const nameLower = file.name.toLowerCase();
  const hasValidExt = ALLOWED_IMAGE_EXTENSIONS.some((ext) =>
    nameLower.endsWith(ext)
  );
  const hasValidMime =
    ALLOWED_IMAGE_MIME_TYPES.includes(mime) || mime === "image/jpg";

  if (!hasValidMime && !hasValidExt) {
    return "Unsupported file format. Please upload a JPG, JPEG, PNG, or WEBP image.";
  }

  // Explicitly reject mismatch if browser reports a non-image MIME type
  if (mime && !hasValidMime) {
    return "Invalid file type detected. Only JPG, JPEG, PNG, and WEBP images are supported.";
  }

  if (file.size === 0) {
    return "The selected file is empty. Please choose a valid image file.";
  }

  if (file.size > MAX_IMAGE_FILE_SIZE_BYTES) {
    return `Image size (${formatImageBytes(
      file.size
    )}) exceeds the maximum allowed limit of 10 MB.`;
  }

  return null;
}

export function formatImageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Failed to read image file."));
      }
    };
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.readAsDataURL(file);
  });
}

export function createThumbnailDataUrl(
  imageDataUrl: string,
  maxWidth = 180
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(imageDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.72));
    };
    img.onerror = () => resolve(imageDataUrl);
    img.src = imageDataUrl;
  });
}

export function getHazardLevelBadgeClass(severity: HazardLevel | HighestHazardSeverity): string {
  switch (severity) {
    case "Critical":
      return "bg-red-950/90 text-red-400 border-red-500/60";
    case "High":
      return "bg-orange-950/90 text-orange-400 border-orange-500/60";
    case "Medium":
      return "bg-yellow-950/90 text-yellow-300 border-yellow-500/60";
    case "Low":
      return "bg-emerald-950/90 text-emerald-400 border-emerald-500/60";
    case "None":
    default:
      return "bg-slate-900 text-emerald-300 border-emerald-700/50";
  }
}

export function getHazardBoxColor(severity: HazardLevel): {
  border: string;
  bg: string;
  labelBg: string;
} {
  switch (severity) {
    case "Critical":
      return {
        border: "border-red-500",
        bg: "bg-red-500/15",
        labelBg: "bg-red-600 text-white",
      };
    case "High":
      return {
        border: "border-orange-500",
        bg: "bg-orange-500/15",
        labelBg: "bg-orange-600 text-white",
      };
    case "Medium":
      return {
        border: "border-yellow-400",
        bg: "bg-yellow-400/15",
        labelBg: "bg-yellow-500 text-slate-950",
      };
    case "Low":
    default:
      return {
        border: "border-emerald-400",
        bg: "bg-emerald-400/15",
        labelBg: "bg-emerald-600 text-white",
      };
  }
}

export function getOverallStatusMeta(status: HazardOverallStatus): {
  label: string;
  className: string;
  summaryTitle: string;
} {
  switch (status) {
    case "HAZARD_DETECTED":
      return {
        label: "Hazard Detected",
        className: "bg-red-950/80 text-red-300 border-red-600/60",
        summaryTitle: "Visible fire-safety hazard(s) identified",
      };
    case "INCONCLUSIVE":
      return {
        label: "Inconclusive",
        className: "bg-amber-950/80 text-amber-300 border-amber-600/60",
        summaryTitle: "Analysis is inconclusive based on image clarity",
      };
    case "NO_VISIBLE_HAZARD":
    default:
      return {
        label: "No Visible Hazard",
        className: "bg-emerald-950/70 text-emerald-300 border-emerald-600/60",
        summaryTitle: "No visible fire or safety hazard identified",
      };
  }
}

export function formatAnalysisTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
