import React, { useEffect, useRef, useState } from "react";
import {
  ScanEye,
  Upload,
  Sparkles,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Loader2,
  Trash2,
  RefreshCw,
  Image as ImageIcon,
  HelpCircle,
  History,
  Eye,
  EyeOff,
  MapPin,
  Clock,
  FileImage,
  Building2,
} from "lucide-react";
import {
  Zone,
  ImageHazardAnalysis,
  AnalysisHistoryEntry,
} from "../types";
import {
  validateHazardImageFile,
  formatImageBytes,
  readFileAsDataUrl,
  createThumbnailDataUrl,
  getHazardLevelBadgeClass,
  getHazardBoxColor,
  getOverallStatusMeta,
  formatAnalysisTimestamp,
} from "../data/hazardDetection";
import { saveUploadedImageHazardDetection } from "../lib/firestoreHistory";
import { apiUrl } from "../config/api";

interface AIAnalyzerProps {
  selectedZoneFromDashboard?: Zone | null;
  history?: AnalysisHistoryEntry[];
  onHistoryChange?: React.Dispatch<React.SetStateAction<AnalysisHistoryEntry[]>>;
}

type AnalysisPhase = "IDLE" | "READY" | "ANALYZING" | "COMPLETE" | "ERROR";

const MAX_HISTORY_ITEMS = 12;

export const AIAnalyzer: React.FC<AIAnalyzerProps> = ({
  selectedZoneFromDashboard,
  history: externalHistory,
  onHistoryChange,
}) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMeta, setPreviewMeta] = useState<{
    filename: string;
    sizeBytes: number;
    mimeType: string;
    dimensions: string | null;
  } | null>(null);

  // Optional context fields
  const [facilityName, setFacilityName] = useState<string>("");
  const [zoneName, setZoneName] = useState<string>(
    selectedZoneFromDashboard ? selectedZoneFromDashboard.name : ""
  );
  const [description, setDescription] = useState<string>("");

  // Upload & analysis state
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [phase, setPhase] = useState<AnalysisPhase>("IDLE");
  const [analysisResult, setAnalysisResult] = useState<ImageHazardAnalysis | null>(
    null
  );
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [showOverlays, setShowOverlays] = useState<boolean>(true);
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null);

  // Session-only history (lifted to App when provided so Risk Assessment stays in sync)
  const [localHistory, setLocalHistory] = useState<AnalysisHistoryEntry[]>([]);
  const history = externalHistory ?? localHistory;
  const setHistory = onHistoryChange ?? setLocalHistory;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const objectUrlRef = useRef<string | null>(null);
  const inFlightRef = useRef<boolean>(false);

  // Update zone if user clicks "INSPECT ->" from RiskDashboard
  useEffect(() => {
    if (selectedZoneFromDashboard?.name) {
      setZoneName(selectedZoneFromDashboard.name);
    }
  }, [selectedZoneFromDashboard]);

  // Revoke any active object URL on unmount
  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  const revokePreviewObjectUrl = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  };

  const applySelectedFile = (file: File) => {
    const error = validateHazardImageFile(file);
    if (error) {
      setValidationError(error);
      return;
    }

    revokePreviewObjectUrl();
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;

    const normalizedMime =
      file.type && file.type.length > 0
        ? file.type.toLowerCase()
        : file.name.toLowerCase().endsWith(".png")
        ? "image/png"
        : file.name.toLowerCase().endsWith(".webp")
        ? "image/webp"
        : "image/jpeg";

    setSelectedFile(file);
    setPreviewUrl(url);
    setPreviewMeta({
      filename: file.name,
      sizeBytes: file.size,
      mimeType: normalizedMime,
      dimensions: null,
    });
    setValidationError(null);
    setAnalysisResult(null);
    setAnalysisError(null);
    setActiveHistoryId(null);
    setShowOverlays(true);
    setPhase("READY");
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      applySelectedFile(file);
    }
    // Allow selecting the same file again
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (inFlightRef.current) return;

    const file = e.dataTransfer.files?.[0];
    if (file) {
      applySelectedFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!inFlightRef.current && !isDragging) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleClearImage = () => {
    if (inFlightRef.current) return;
    revokePreviewObjectUrl();
    setSelectedFile(null);
    setPreviewUrl(null);
    setPreviewMeta(null);
    setValidationError(null);
    setAnalysisResult(null);
    setAnalysisError(null);
    setActiveHistoryId(null);
    setPhase("IDLE");
  };

  const handleAnalyzeImage = async () => {
    if (inFlightRef.current) return;

    if (!selectedFile || !previewMeta) {
      setValidationError("Please upload a JPG, JPEG, PNG, or WEBP image before analyzing.");
      return;
    }

    const fileError = validateHazardImageFile(selectedFile);
    if (fileError) {
      setValidationError(fileError);
      return;
    }

    inFlightRef.current = true;
    setPhase("ANALYZING");
    setValidationError(null);
    setAnalysisError(null);
    setAnalysisResult(null);
    setActiveHistoryId(null);

    const controller = new AbortController();
    const requestTimer = window.setTimeout(() => controller.abort(), 75_000);

    try {
      const dataUrl = await readFileAsDataUrl(selectedFile);

      const response = await fetch(apiUrl("/api/gemini/analyze-fire-hazard"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        signal: controller.signal,
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType: previewMeta.mimeType,
          facilityName: facilityName.trim(),
          zoneName: zoneName.trim(),
          description: description.trim(),
        }),
      });

      const payload = await response.json().catch(() => null);

      if (!response.ok || !payload?.success || !payload?.analysis) {
        if (payload?.error && typeof payload.error === "string") {
          throw new Error(payload.error);
        }
        if (response.status === 413) {
          throw new Error("The uploaded image exceeds the allowed request size limit (10 MB).");
        }
        if (response.status === 429) {
          throw new Error("Gemini API quota or rate limit exceeded. Please wait and retry.");
        }
        if (response.status === 503) {
          throw new Error("Gemini AI service is temporarily busy or unavailable. Please retry in a moment.");
        }
        if (response.status === 504) {
          throw new Error("The analysis request timed out. Try a smaller image and retry.");
        }
        if (response.status === 502) {
          throw new Error("The backend could not complete the request to Gemini AI. Check server logs.");
        }
        throw new Error(`Analysis request failed (HTTP ${response.status}).`);
      }

      const result: ImageHazardAnalysis = payload.analysis;
      if (!result.overallStatus || !Array.isArray(result.hazards)) {
        throw new Error(
          "The server returned an incomplete analysis response. Please try again."
        );
      }

      setAnalysisResult(result);
      setShowOverlays(true);
      setPhase("COMPLETE");

      // Record in session-only history
      const thumbnailDataUrl = await createThumbnailDataUrl(dataUrl, 180);
      const entryId = `hist-${Date.now()}`;
      const entry: AnalysisHistoryEntry = {
        id: entryId,
        filename: previewMeta.filename,
        fileSizeBytes: previewMeta.sizeBytes,
        mimeType: previewMeta.mimeType,
        facilityName: facilityName.trim(),
        zoneName: zoneName.trim(),
        description: description.trim(),
        thumbnailDataUrl,
        previewDataUrl: dataUrl,
        analyzedAt: result.analyzedAt || new Date().toISOString(),
        analysis: result,
      };

      setHistory((prev) => [entry, ...prev].slice(0, MAX_HISTORY_ITEMS));
      setActiveHistoryId(entryId);

      // Persist genuine detected hazards to Firestore `detections` (skip NO_VISIBLE_HAZARD / INCONCLUSIVE)
      if (result.overallStatus === "HAZARD_DETECTED" && result.hazards.length > 0) {
        const zoneLabel = zoneName.trim() || facilityName.trim();
        for (const hazard of result.hazards) {
          void saveUploadedImageHazardDetection(entryId, hazard, zoneLabel);
        }
      }
    } catch (err: any) {
      setAnalysisResult(null);
      setPhase("ERROR");
      if (err?.name === "AbortError") {
        setAnalysisError(
          "The analysis request timed out before Gemini responded. Try a smaller or compressed image and retry."
        );
      } else if (err instanceof TypeError && /fetch|network/i.test(err.message || "")) {
        setAnalysisError(
          "Unable to reach the FireSafe AI backend server. Make sure the server is running and try again."
        );
      } else {
        setAnalysisError(
          err?.message ||
            "Unable to complete AI hazard analysis. No result was generated."
        );
      }
    } finally {
      window.clearTimeout(requestTimer);
      inFlightRef.current = false;
    }
  };

  const handleSelectHistoryEntry = (entry: AnalysisHistoryEntry) => {
    if (inFlightRef.current) return;
    revokePreviewObjectUrl();
    setSelectedFile(null);
    setPreviewUrl(entry.previewDataUrl);
    setPreviewMeta({
      filename: entry.filename,
      sizeBytes: entry.fileSizeBytes,
      mimeType: entry.mimeType,
      dimensions: null,
    });
    setFacilityName(entry.facilityName);
    setZoneName(entry.zoneName);
    setDescription(entry.description);
    setValidationError(null);
    setAnalysisError(null);
    setAnalysisResult(entry.analysis);
    setActiveHistoryId(entry.id);
    setShowOverlays(true);
    setPhase("COMPLETE");
  };

  const handleClearHistory = () => {
    if (inFlightRef.current) return;
    setHistory([]);
    setActiveHistoryId(null);
  };

  const hazardsWithBoxes = analysisResult
    ? analysisResult.hazards.filter((h) => Array.isArray(h.box2d) && h.box2d.length === 4)
    : [];

  const statusPillMeta = (() => {
    switch (phase) {
      case "ANALYZING":
        return {
          label: "Analyzing Image...",
          className: "bg-sky-950/80 text-sky-300 border-sky-500/60",
          dotClass: "bg-sky-400 animate-pulse",
        };
      case "COMPLETE":
        return {
          label: "Analysis Complete",
          className: "bg-emerald-950/80 text-emerald-300 border-emerald-500/60",
          dotClass: "bg-emerald-400",
        };
      case "ERROR":
        return {
          label: "Analysis Failed",
          className: "bg-red-950/80 text-red-300 border-red-500/60",
          dotClass: "bg-red-500",
        };
      case "READY":
        return {
          label: "Image Ready",
          className: "bg-amber-950/80 text-amber-300 border-amber-500/60",
          dotClass: "bg-amber-400",
        };
      case "IDLE":
      default:
        return {
          label: "Idle — Awaiting Image",
          className: "bg-slate-900 text-slate-300 border-slate-700",
          dotClass: "bg-slate-500",
        };
    }
  })();

  const overallMeta = analysisResult
    ? getOverallStatusMeta(analysisResult.overallStatus)
    : null;

  const isAnalyzing = phase === "ANALYZING";

  return (
    <div className="space-y-6">
      {/* Hidden shared file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* A. Page Header */}
      <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <ScanEye className="w-5 h-5 text-red-500 shrink-0" />
            <h2 className="text-lg font-bold text-white tracking-tight font-sans">
              AI Hazard Detection
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded border ${statusPillMeta.className}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${statusPillMeta.dotClass}`} />
              {statusPillMeta.label}
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Upload facility images and use AI-powered visual analysis to identify fire, smoke and potential safety hazards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <span className="text-[10px] font-mono uppercase tracking-wider px-2.5 py-1.5 rounded bg-[#11141b] border border-slate-800 text-slate-400">
            JPG, JPEG, PNG, WEBP · Max 10 MB
          </span>
        </div>
      </div>

      {/* Main Workspace Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Upload & Optional Context (5 cols) */}
        <section className="xl:col-span-5 space-y-4">
          <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-xs font-mono uppercase tracking-widest text-slate-300 font-bold flex items-center gap-2">
                <FileImage className="w-4 h-4 text-red-500" />
                Upload Image for Hazard Detection
              </h3>
              {previewMeta && (
                <button
                  type="button"
                  onClick={handleClearImage}
                  disabled={isAnalyzing}
                  className="text-[11px] font-mono text-slate-400 hover:text-red-400 disabled:opacity-40 flex items-center gap-1 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              )}
            </div>

            {/* Drag and Drop Area */}
            <div
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onClick={() => {
                if (!isAnalyzing) fileInputRef.current?.click();
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === " ") && !isAnalyzing) {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`border-2 border-dashed rounded-lg p-6 text-center transition cursor-pointer ${
                isDragging
                  ? "border-red-500 bg-red-950/20"
                  : "border-slate-700 hover:border-red-500/70 bg-[#11141b]"
              } ${isAnalyzing ? "opacity-60 pointer-events-none" : ""}`}
            >
              <div className="w-11 h-11 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center mx-auto mb-3">
                <Upload className="w-5 h-5 text-red-400" />
              </div>
              <p className="text-xs font-semibold text-white">
                {isDragging
                  ? "Drop image here to upload"
                  : "Drag and drop a facility image here"}
              </p>
              <p className="text-[11px] text-slate-400 mt-1 font-mono">
                or click to browse files (JPG, JPEG, PNG, WEBP · max 10 MB)
              </p>
              <div className="mt-3">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded text-[11px] font-mono text-slate-100">
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>{previewMeta ? "Replace Image" : "Browse Files"}</span>
                </span>
              </div>
            </div>

            {/* Validation Error Banner */}
            {validationError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-950/60 border border-red-700/70 text-xs text-red-200 flex items-start gap-2"
              >
                <AlertOctagon className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{validationError}</span>
              </div>
            )}

            {/* Selected Image Metadata */}
            {previewMeta && (
              <div className="p-3 rounded-lg bg-[#11141b] border border-slate-800 text-xs font-mono space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 uppercase text-[10px]">Filename</span>
                  <span className="text-slate-100 truncate max-w-[230px]" title={previewMeta.filename}>
                    {previewMeta.filename}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 uppercase text-[10px]">File Size</span>
                  <span className="text-slate-200">{formatImageBytes(previewMeta.sizeBytes)}</span>
                </div>
                {previewMeta.dimensions && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 uppercase text-[10px]">Dimensions</span>
                    <span className="text-slate-200">{previewMeta.dimensions}</span>
                  </div>
                )}
              </div>
            )}

            {/* Optional Context Fields */}
            <div className="space-y-3 pt-2 border-t border-slate-800 font-mono">
              <p className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">
                Optional Context (Not Required)
              </p>

              <div>
                <label
                  htmlFor="hazard-facility-input"
                  className="block text-[10px] font-semibold text-slate-400 uppercase mb-1"
                >
                  Facility / Building Name
                </label>
                <input
                  id="hazard-facility-input"
                  type="text"
                  value={facilityName}
                  onChange={(e) => setFacilityName(e.target.value)}
                  disabled={isAnalyzing}
                  placeholder="e.g., City General Hospital"
                  className="w-full bg-[#11141b] border border-slate-800 rounded px-3 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-red-500 disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="hazard-zone-input"
                  className="block text-[10px] font-semibold text-slate-400 uppercase mb-1"
                >
                  Location / Zone
                </label>
                <input
                  id="hazard-zone-input"
                  type="text"
                  value={zoneName}
                  onChange={(e) => setZoneName(e.target.value)}
                  disabled={isAnalyzing}
                  placeholder="e.g., Emergency Ward Corridor"
                  className="w-full bg-[#11141b] border border-slate-800 rounded px-3 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-red-500 disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="hazard-desc-input"
                  className="block text-[10px] font-semibold text-slate-400 uppercase mb-1"
                >
                  Description (Optional)
                </label>
                <textarea
                  id="hazard-desc-input"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  disabled={isAnalyzing}
                  rows={2}
                  placeholder="Any context about the scene or equipment..."
                  className="w-full bg-[#11141b] border border-slate-800 rounded px-3 py-2 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-red-500 disabled:opacity-60"
                />
              </div>
            </div>

            {/* Analyze Button */}
            <button
              type="button"
              onClick={handleAnalyzeImage}
              disabled={!selectedFile || isAnalyzing}
              className="w-full px-4 py-3 bg-red-600 hover:bg-red-700 disabled:bg-slate-800 disabled:text-slate-500 disabled:border-slate-700 disabled:cursor-not-allowed text-white font-bold text-xs rounded border border-red-500 shadow-md flex items-center justify-center gap-2 uppercase tracking-wider transition"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Analyzing with Gemini Vision...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {activeHistoryId && !selectedFile
                      ? "Upload Image to Re-Analyze"
                      : "Analyze Image"}
                  </span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* Right Column: Image Preview + Results (7 cols) */}
        <section className="xl:col-span-7 space-y-5">
          {/* C. Large Image Preview */}
          <div className="bg-[#0e1117] border border-slate-800 rounded-lg overflow-hidden shadow-lg">
            <div className="px-4 py-3 bg-[#11141b] border-b border-slate-800 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-slate-400" />
                <span className="text-xs font-mono uppercase tracking-wider text-slate-300 font-bold">
                  Image Preview & Detection Overlay
                </span>
              </div>

              {hazardsWithBoxes.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowOverlays((prev) => !prev)}
                  className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded text-[11px] font-mono text-slate-200 flex items-center gap-1.5 transition"
                >
                  {showOverlays ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Hide Boxes ({hazardsWithBoxes.length})</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>Show Boxes ({hazardsWithBoxes.length})</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="relative bg-slate-950 min-h-[260px] flex items-center justify-center p-3">
              {previewUrl ? (
                <div className="relative inline-block max-w-full">
                  <img
                    src={previewUrl}
                    alt={previewMeta?.filename || "Uploaded facility scene"}
                    onLoad={(e) => {
                      const img = e.currentTarget;
                      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                        setPreviewMeta((prev) =>
                          prev
                            ? {
                                ...prev,
                                dimensions: `${img.naturalWidth}×${img.naturalHeight}`,
                              }
                            : prev
                        );
                      }
                    }}
                    className="block max-h-[440px] w-auto max-w-full rounded border border-slate-800"
                  />

                  {/* Render overlays ONLY when Gemini returned valid box2d coordinates */}
                  {showOverlays &&
                    hazardsWithBoxes.map((hazard) => {
                      const [ymin, xmin, ymax, xmax] = hazard.box2d!;
                      const colors = getHazardBoxColor(hazard.severity);
                      return (
                        <div
                          key={hazard.id}
                          style={{
                            top: `${ymin / 10}%`,
                            left: `${xmin / 10}%`,
                            height: `${(ymax - ymin) / 10}%`,
                            width: `${(xmax - xmin) / 10}%`,
                          }}
                          className={`absolute border-2 ${colors.border} ${colors.bg} rounded-sm pointer-events-none`}
                        >
                          <span
                            className={`absolute -top-5 left-0 px-1.5 py-0.5 text-[10px] font-mono font-bold rounded-sm whitespace-nowrap shadow ${colors.labelBg}`}
                          >
                            {hazard.name} ({hazard.severity})
                          </span>
                        </div>
                      );
                    })}

                  {/* Processing Overlay */}
                  {isAnalyzing && (
                    <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-[1px] rounded flex flex-col items-center justify-center gap-3 p-6 text-center">
                      <Loader2 className="w-8 h-8 text-red-400 animate-spin" />
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-white font-sans">
                          Analyzing Image with Gemini Vision
                        </p>
                        <p className="text-xs text-slate-300 font-mono">
                          Inspecting for visible flames, smoke, electrical risks, and egress obstructions...
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-12 px-4 text-center space-y-2">
                  <ImageIcon className="w-10 h-10 text-slate-700 mx-auto" />
                  <p className="text-xs font-semibold text-slate-300">
                    No Image Uploaded
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono max-w-sm mx-auto">
                    Upload a JPG, JPEG, PNG, or WEBP photo of a facility area to preview it and run Gemini AI hazard detection.
                  </p>
                </div>
              )}
            </div>

            {analysisResult && hazardsWithBoxes.length === 0 && (
              <div className="px-4 py-2 bg-[#11141b] border-t border-slate-800 text-[11px] font-mono text-slate-400">
                No localized bounding coordinates were returned by the model for this image; review the text-based findings below.
              </div>
            )}
          </div>

          {/* API Error State */}
          {analysisError && (
            <div
              role="alert"
              className="bg-red-950/60 border border-red-700/80 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <AlertOctagon className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-red-400">
                    AI Analysis Failed
                  </h4>
                  <p className="text-xs text-red-200 leading-relaxed">
                    {analysisError}
                  </p>
                </div>
              </div>
              {selectedFile && (
                <button
                  type="button"
                  onClick={handleAnalyzeImage}
                  disabled={isAnalyzing}
                  className="px-3.5 py-2 bg-red-900 hover:bg-red-800 border border-red-600 text-white rounded text-xs font-mono font-semibold flex items-center gap-1.5 shrink-0 transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          )}

          {/* Empty State before Analysis */}
          {!analysisResult && !isAnalyzing && !analysisError && (
            <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-8 text-center space-y-2.5 shadow-lg">
              <Sparkles className="w-7 h-7 text-slate-600 mx-auto" />
              <h3 className="text-sm font-bold text-slate-200">
                Ready for AI Hazard Detection
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {selectedFile
                  ? 'Click "Analyze Image" to send the uploaded photo to Gemini Vision and view factual detection findings.'
                  : "Upload a facility image on the left to begin visual fire-safety inspection."}
              </p>
            </div>
          )}

          {/* D. AI Detection Results */}
          {analysisResult && overallMeta && !isAnalyzing && (
            <div className="space-y-4">
              {/* 1. Overall Analysis Summary */}
              <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
                  <div className="space-y-1">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-slate-500 block">
                      Overall Analysis Summary
                    </span>
                    <h3 className="text-sm font-bold text-white font-sans">
                      {overallMeta.summaryTitle}
                    </h3>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase px-3 py-1 rounded border shrink-0 ${overallMeta.className}`}
                  >
                    {analysisResult.overallStatus === "HAZARD_DETECTED" ? (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    ) : analysisResult.overallStatus === "INCONCLUSIVE" ? (
                      <HelpCircle className="w-3.5 h-3.5" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    {overallMeta.label}
                  </span>
                </div>

                {/* Metrics Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono">
                  <div className="p-3 rounded bg-[#11141b] border border-slate-800">
                    <span className="text-[10px] uppercase text-slate-500 block">
                      Hazards Identified
                    </span>
                    <span className="text-xl font-bold text-white tabular-nums mt-0.5 block">
                      {analysisResult.hazardCount}
                    </span>
                  </div>

                  <div className="p-3 rounded bg-[#11141b] border border-slate-800">
                    <span className="text-[10px] uppercase text-slate-500 block">
                      Highest Severity
                    </span>
                    <span
                      className={`inline-block mt-1 px-2 py-0.5 rounded text-[11px] font-bold border uppercase ${getHazardLevelBadgeClass(
                        analysisResult.highestSeverity
                      )}`}
                    >
                      {analysisResult.highestSeverity === "None"
                        ? "No Hazard"
                        : analysisResult.highestSeverity}
                    </span>
                  </div>

                  <div className="p-3 rounded bg-[#11141b] border border-slate-800 col-span-2 sm:col-span-1">
                    <span className="text-[10px] uppercase text-slate-500 block">
                      Model Used
                    </span>
                    <span className="text-xs font-semibold text-slate-200 mt-1 block truncate">
                      {analysisResult.model || "Gemini Vision"}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 rounded bg-[#11141b] border border-slate-800 text-xs text-slate-200 leading-relaxed">
                  {analysisResult.summary}
                </div>

                {analysisResult.uncertaintyNote && (
                  <div className="p-3.5 rounded bg-amber-950/40 border border-amber-700/60 text-xs text-amber-200 flex items-start gap-2.5">
                    <HelpCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-mono font-bold uppercase text-[10px] text-amber-400 block mb-0.5">
                        Uncertainty / Image Clarity Note
                      </span>
                      <span>{analysisResult.uncertaintyNote}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Hazard Classification List */}
              {analysisResult.hazards.length > 0 && (
                <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg space-y-4">
                  <div className="border-b border-slate-800 pb-3">
                    <h3 className="text-xs font-mono uppercase tracking-widest text-slate-300 font-bold flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-orange-400" />
                      Hazard Classification ({analysisResult.hazards.length})
                    </h3>
                  </div>

                  <div className="space-y-3">
                    {analysisResult.hazards.map((hazard) => (
                      <article
                        key={hazard.id}
                        className="p-4 rounded-lg bg-[#11141b] border border-slate-800 space-y-3 text-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-bold text-white font-sans">
                              {hazard.name}
                            </h4>
                            <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                              {hazard.category}
                              {hazard.location ? ` · ${hazard.location}` : ""}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 flex-wrap">
                            <span
                              className={`text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded border ${getHazardLevelBadgeClass(
                                hazard.severity
                              )}`}
                            >
                              {hazard.severity}
                            </span>

                            {typeof hazard.confidence === "number" && (
                              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 tabular-nums">
                                Confidence: {Math.round(hazard.confidence * 100)}%
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                          <div className="p-2.5 rounded bg-slate-950/70 border border-slate-800/80 space-y-1">
                            <span className="text-[10px] font-mono uppercase text-slate-500 block font-semibold">
                              Observed Evidence
                            </span>
                            <p className="text-slate-200 leading-relaxed">
                              {hazard.description}
                            </p>
                          </div>

                          <div className="p-2.5 rounded bg-slate-950/70 border border-slate-800/80 space-y-1">
                            <span className="text-[10px] font-mono uppercase text-slate-500 block font-semibold">
                              Potential Safety Risk
                            </span>
                            <p className="text-slate-200 leading-relaxed">
                              {hazard.risk}
                            </p>
                          </div>
                        </div>

                        {hazard.recommendations.length > 0 && (
                          <div className="pt-1 space-y-1.5">
                            <span className="text-[10px] font-mono uppercase text-slate-500 block font-semibold">
                              Recommended Preventive Actions
                            </span>
                            <ul className="space-y-1">
                              {hazard.recommendations.map((rec, i) => (
                                <li
                                  key={i}
                                  className="flex items-start gap-2 text-slate-300"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                                  <span>{rec}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                </div>
              )}

              {/* 3. General Safety Recommendations */}
              {analysisResult.generalRecommendations.length > 0 && (
                <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg space-y-3">
                  <h3 className="text-xs font-mono uppercase tracking-widest text-slate-300 font-bold flex items-center gap-2 border-b border-slate-800 pb-3">
                    <ShieldAlert className="w-4 h-4 text-emerald-400" />
                    Safety Recommendations
                  </h3>
                  <ul className="space-y-2 text-xs text-slate-200">
                    {analysisResult.generalRecommendations.map((rec, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span className="leading-relaxed">{rec}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* E. Session Analysis History */}
      <section className="bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-xs font-mono uppercase tracking-widest text-slate-300 font-bold flex items-center gap-2">
              <History className="w-4 h-4 text-red-500" />
              Analysis History ({history.length})
            </h3>
            <p className="text-[11px] text-slate-500 font-mono mt-0.5">
              Current browser session only — history clears automatically when the page refreshes.
            </p>
          </div>

          {history.length > 0 && (
            <button
              type="button"
              onClick={handleClearHistory}
              disabled={isAnalyzing}
              className="px-3 py-1.5 bg-[#11141b] hover:bg-slate-800 border border-slate-700 text-slate-300 rounded text-[11px] font-mono flex items-center gap-1.5 self-start sm:self-auto transition disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Session History</span>
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 font-mono">
            No completed analyses in this session yet. Results appear here automatically after each successful scan.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {history.map((entry) => {
              const entryMeta = getOverallStatusMeta(entry.analysis.overallStatus);
              const isSelected = entry.id === activeHistoryId;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => handleSelectHistoryEntry(entry)}
                  className={`text-left p-3 rounded-lg border transition flex gap-3 ${
                    isSelected
                      ? "bg-[#11141b] border-red-500/80 shadow-md"
                      : "bg-[#11141b]/70 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <img
                    src={entry.thumbnailDataUrl}
                    alt={entry.filename}
                    className="w-16 h-16 rounded object-cover border border-slate-700 shrink-0 bg-slate-950"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p
                      className="text-xs font-bold text-white truncate"
                      title={entry.filename}
                    >
                      {entry.filename}
                    </p>
                    {(entry.facilityName || entry.zoneName) && (
                      <p className="text-[10px] font-mono text-slate-400 truncate flex items-center gap-1">
                        {entry.facilityName ? (
                          <Building2 className="w-3 h-3 shrink-0" />
                        ) : (
                          <MapPin className="w-3 h-3 shrink-0" />
                        )}
                        <span className="truncate">
                          {[entry.facilityName, entry.zoneName]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </p>
                    )}
                    <p className="text-[10px] font-mono text-slate-500 flex items-center gap-1">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>{formatAnalysisTimestamp(entry.analyzedAt)}</span>
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span
                        className={`text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border ${entryMeta.className}`}
                      >
                        {entryMeta.label}
                      </span>
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
                        {entry.analysis.hazardCount}{" "}
                        {entry.analysis.hazardCount === 1 ? "hazard" : "hazards"}
                      </span>
                      <span
                        className={`text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border ${getHazardLevelBadgeClass(
                          entry.analysis.highestSeverity
                        )}`}
                      >
                        {entry.analysis.highestSeverity === "None"
                          ? "Safe"
                          : entry.analysis.highestSeverity}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
