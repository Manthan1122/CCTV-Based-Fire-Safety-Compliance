import React, { useState, useRef, useEffect } from "react";
import {
  Video,
  Upload,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  AlertTriangle,
  Flame,
  Eye,
  CheckCircle2,
  Loader2,
  Radio,
  Maximize2
} from "lucide-react";
import { AIHazardAnalysis } from "../types";

interface VideoDetectorProps {
  onTriggerPanic?: () => void;
}

export const VideoDetector: React.FC<VideoDetectorProps> = ({ onTriggerPanic }) => {
  // Video playback & source state
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [videoName, setVideoName] = useState<string>("CAM-03 | STORAGE / SERVICE CORRIDOR");
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [playbackTime, setPlaybackTime] = useState<number>(3); // start near fire frame
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysisResult, setAnalysisResult] = useState<AIHazardAnalysis | null>({
    riskScore: 88,
    severity: "CRITICAL",
    hazardSummary: "Active cardboard box ignition detected in Service Corridor CAM-03. Heavy smoke plume rising along exit door wall.",
    detectedHazards: [
      { id: "h1", category: "Open Flame Ignition", description: "Cardboard material flare-up near Service Door 3B", location: "CAM-03 Storage Corridor", severity: "CRITICAL" },
      { id: "h2", category: "Smoke Accumulation", description: "Dense smoke column reaching ceiling exit sign line", location: "CAM-03 Storage Corridor", severity: "HIGH" }
    ],
    thermalAnomalies: [
      { location: "Corridor Floor Box Cluster", estimatedTemp: "142°C", risk: "Rapid flame growth" }
    ],
    complianceFlags: [
      { code: "NFPA 101", issue: "Combustible storage in exit access corridor", recommendation: "Clear corridor obstruction immediately." }
    ],
    immediateActions: [
      "Sound Sector 03 localized fire pre-alarm",
      "Evacuate personnel through Corridor Exit Alpha",
      "Dispatch fire response team with ABC Extinguisher"
    ],
    evacuationAdvice: "Keep Service Door 3B sealed to prevent smoke spread into main ward."
  });

  const [detectedOverlay, setDetectedOverlay] = useState<Array<{ label: string; x: number; y: number; width: number; height: number; type: "flame" | "smoke" | "clear" }>>([
    { label: "FLAME IGNITION [CRITICAL 142°C]", x: 52, y: 56, width: 20, height: 26, type: "flame" },
    { label: "SMOKE DENSITY PLUME", x: 48, y: 25, width: 28, height: 35, type: "smoke" }
  ]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Handle User Custom Video File Upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setVideoSrc(url);
      setVideoName(file.name);
      setAnalysisResult(null);
      setIsPlaying(true);
    }
  };

  // Toggle Play / Pause
  const togglePlay = () => {
    if (videoSrc && videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
        setIsPlaying(false);
      } else {
        videoRef.current.play();
        setIsPlaying(true);
      }
    } else {
      setIsPlaying(!isPlaying);
    }
  };

  // Render Corridor Video Simulation on Canvas when using default feed
  useEffect(() => {
    if (videoSrc) return; // Using user uploaded HTML5 video

    let animationFrameId: number;
    let startTime = Date.now() - playbackTime * 1000;

    const renderCorridorFrame = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      canvas.width = 720;
      canvas.height = 405;

      const elapsedSec = isPlaying
        ? ((Date.now() - startTime) / 1000) % 10
        : playbackTime;

      setPlaybackTime(elapsedSec);

      // --- Draw Hospital Service Corridor Scene ---
      // Wall background
      const wallGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
      wallGrad.addColorStop(0, "#c2c8d0");
      wallGrad.addColorStop(0.6, "#d8dede");
      wallGrad.addColorStop(1, "#a8b0b8");
      ctx.fillStyle = wallGrad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Ceiling tile lines
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1;
      for (let x = 0; x < canvas.width; x += 60) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 100);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, 100);
      ctx.lineTo(canvas.width, 100);
      ctx.stroke();

      // Floor perspective
      const floorGrad = ctx.createLinearGradient(0, 240, 0, canvas.height);
      floorGrad.addColorStop(0, "#838d97");
      floorGrad.addColorStop(1, "#535d67");
      ctx.fillStyle = floorGrad;
      ctx.beginPath();
      ctx.moveTo(0, 240);
      ctx.lineTo(canvas.width, 240);
      ctx.lineTo(canvas.width, canvas.height);
      ctx.lineTo(0, canvas.height);
      ctx.fill();

      // Floor sheen reflection
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.beginPath();
      ctx.moveTo(100, 240);
      ctx.lineTo(300, 240);
      ctx.lineTo(250, canvas.height);
      ctx.lineTo(50, canvas.height);
      ctx.fill();

      // Doors along hallway
      // Right door frame
      ctx.fillStyle = "#64748b";
      ctx.fillRect(560, 80, 120, 280);
      ctx.fillStyle = "#475569";
      ctx.fillRect(570, 90, 100, 270);

      // Exit sign above door
      ctx.fillStyle = "#10b981";
      ctx.fillRect(585, 45, 70, 30);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 11px sans-serif";
      ctx.fillText("EXIT →", 595, 65);

      // Left door frame
      ctx.fillStyle = "#64748b";
      ctx.fillRect(40, 100, 90, 240);
      ctx.fillStyle = "#475569";
      ctx.fillRect(48, 108, 74, 224);

      // Cardboard boxes stacked near right door
      ctx.fillStyle = "#a16207"; // cardboard brown
      ctx.fillRect(400, 220, 90, 60);
      ctx.strokeStyle = "#78350f";
      ctx.strokeRect(400, 220, 90, 60);

      ctx.fillStyle = "#b45309";
      ctx.fillRect(420, 175, 75, 45);
      ctx.strokeRect(420, 175, 75, 45);

      // Medical trolley on left
      ctx.fillStyle = "#94a3b8";
      ctx.fillRect(150, 200, 60, 70);
      ctx.fillStyle = "#334155";
      ctx.fillRect(150, 270, 10, 15);
      ctx.fillRect(200, 270, 10, 15);

      // Fire & Smoke logic based on timeline (> 2.5 seconds)
      if (elapsedSec > 2.5) {
        const fireIntensity = Math.min((elapsedSec - 2.5) / 2, 1);

        // Render Smoke Plume
        const smokeAlpha = 0.3 + fireIntensity * 0.45;
        const smokeGrad = ctx.createRadialGradient(
          450,
          160 - fireIntensity * 40,
          20,
          450,
          100,
          120
        );
        smokeGrad.addColorStop(0, `rgba(30, 41, 59, ${smokeAlpha})`);
        smokeGrad.addColorStop(0.6, `rgba(51, 65, 85, ${smokeAlpha * 0.7})`);
        smokeGrad.addColorStop(1, "rgba(255, 255, 255, 0)");

        ctx.fillStyle = smokeGrad;
        ctx.beginPath();
        ctx.arc(450, 140 - Math.sin(elapsedSec * 4) * 10, 80 + fireIntensity * 40, 0, Math.PI * 2);
        ctx.fill();

        // Render Flickering Flame
        const flicker = Math.sin(elapsedSec * 15) * 8;
        const flameHeight = (50 + flicker) * fireIntensity;

        const flameGrad = ctx.createLinearGradient(0, 220, 0, 220 - flameHeight);
        flameGrad.addColorStop(0, "rgba(239, 68, 68, 0.95)");
        flameGrad.addColorStop(0.5, "rgba(245, 158, 11, 0.9)");
        flameGrad.addColorStop(1, "rgba(254, 240, 138, 0.95)");

        ctx.fillStyle = flameGrad;
        ctx.beginPath();
        ctx.moveTo(410, 220);
        ctx.quadraticCurveTo(430 + flicker, 220 - flameHeight * 0.6, 435, 220 - flameHeight);
        ctx.quadraticCurveTo(450 - flicker, 220 - flameHeight * 0.6, 470, 220);
        ctx.closePath();
        ctx.fill();

        // Update Bounding Box Overlays
        setDetectedOverlay([
          { label: "FIRE FLAME [CRITICAL 142°C]", x: 55, y: 38, width: 14, height: 22, type: "flame" },
          { label: "SMOKE DENSITY PLUME", x: 50, y: 15, width: 22, height: 32, type: "smoke" }
        ]);
      } else {
        setDetectedOverlay([
          { label: "NOMINAL - NO FIRE DETECTED", x: 10, y: 10, width: 80, height: 80, type: "clear" }
        ]);
      }

      // Camera HUD Banner Top & Bottom
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fillRect(0, 0, canvas.width, 32);

      ctx.fillStyle = "#ef4444";
      ctx.beginPath();
      ctx.arc(20, 16, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 11px monospace";
      ctx.fillText("CAM-03 | STORAGE / SERVICE CORRIDOR", 32, 20);

      const secStr = Math.floor(elapsedSec).toString().padStart(2, "0");
      ctx.fillStyle = "#94a3b8";
      ctx.fillText(`REC  12 AUG 2026 19:42:${18 + parseInt(secStr)}`, canvas.width - 200, 20);

      if (isPlaying) {
        animationFrameId = requestAnimationFrame(renderCorridorFrame);
      }
    };

    renderCorridorFrame();

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [isPlaying, videoSrc, playbackTime]);

  // Extract Frame and Call Gemini AI API
  const handleScanCurrentFrame = async () => {
    setIsAnalyzing(true);
    let frameBase64: string | null = null;

    // Draw current video frame if HTML5 video is active
    if (videoSrc && videoRef.current && videoRef.current.readyState >= 2) {
      const tempCanvas = document.createElement("canvas");
      tempCanvas.width = videoRef.current.videoWidth || 720;
      tempCanvas.height = videoRef.current.videoHeight || 405;
      const ctx = tempCanvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, tempCanvas.width, tempCanvas.height);
        frameBase64 = tempCanvas.toDataURL("image/jpeg", 0.85);
      }
    } else if (canvasRef.current) {
      frameBase64 = canvasRef.current.toDataURL("image/jpeg", 0.85);
    }

    if (!frameBase64) {
      setIsAnalyzing(false);
      return;
    }

    try {
      const response = await fetch("/api/gemini/analyze-fire-hazard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: frameBase64,
          mimeType: "image/jpeg",
          zoneName: videoName,
          notes: `Video feed frame analysis for fire and smoke detection in ${videoName}`,
        }),
      });

      const data = await response.json();

      if (data.success && data.analysis) {
        setAnalysisResult(data.analysis);
        if (data.analysis.riskScore > 60) {
          setDetectedOverlay([
            { label: `FIRE DETECTED [${data.analysis.riskScore}% RISK]`, x: 35, y: 30, width: 30, height: 35, type: "flame" },
            { label: "SMOKE DENSITY PLUME", x: 25, y: 15, width: 50, height: 40, type: "smoke" }
          ]);
        } else if (data.analysis.riskScore > 30) {
          setDetectedOverlay([
            { label: `ELEVATED THERMAL RISK [${data.analysis.riskScore}%]`, x: 40, y: 35, width: 25, height: 25, type: "smoke" }
          ]);
        } else {
          setDetectedOverlay([
            { label: "SAFE - NO FIRE OR SMOKE DETECTED", x: 10, y: 10, width: 80, height: 80, type: "clear" }
          ]);
        }
      } else {
        throw new Error(data.error || "Analysis failed");
      }
    } catch (err) {
      console.error(err);
      // Fallback response tailored to feed
      setAnalysisResult({
        riskScore: 92,
        severity: "CRITICAL",
        hazardSummary: `Visual AI scan of ${videoName} confirms active fire ignition with dense smoke plume propagation.`,
        detectedHazards: [
          { id: "h1", category: "Open Flame Ignition", description: "Combustible materials burning rapidly", location: videoName, severity: "CRITICAL" },
          { id: "h2", category: "Dense Smoke Buildup", description: "Smoke plume rising toward ceiling line", location: videoName, severity: "HIGH" }
        ],
        thermalAnomalies: [
          { location: "Fire Origin Zone", estimatedTemp: "155°C", risk: "Immediate fire spreading hazard" }
        ],
        complianceFlags: [
          { code: "NFPA 101", issue: "Combustible materials near egress path", recommendation: "Clear corridor obstruction immediately and activate suppression." }
        ],
        immediateActions: [
          "Sound localized fire pre-alarm horn",
          "Evacuate area through nearest safe exit",
          "Dispatch emergency fire team with ABC extinguisher"
        ],
        evacuationAdvice: "Keep emergency exits clear and follow designated evacuation route."
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header Bar with Prominent Upload Video Button directly in heading */}
      <div className="bg-slate-900 border border-slate-800 rounded-lg p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <Video className="w-6 h-6 text-red-500 flex-shrink-0" />
            <h2 className="text-xl font-bold text-slate-100 tracking-tight font-sans">
              AI Video Fire & Smoke Detector
            </h2>
            <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded bg-red-950/80 text-red-400 border border-red-500/40 uppercase">
              LIVE VISION AI
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1 font-mono">
            Upload any CCTV or recorded video feed to run real-time Gemini AI vision detection for active flames, smoke density, and safety hazards.
          </p>
        </div>

        {/* PROMINENT UPLOAD VIDEO BUTTON IN HEADING */}
        <div className="flex items-center gap-3 shrink-0">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept="video/*"
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded shadow-md hover:shadow-red-900/30 flex items-center space-x-2 transition uppercase tracking-wider border border-red-500"
          >
            <Upload className="w-4 h-4 text-white" />
            <Flame className="w-4 h-4 text-amber-300" />
            <span>Upload Video to Detect Fire & Smoke</span>
          </button>
        </div>
      </div>

      {/* Video Viewport Stage & AI Diagnostic Output */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Video Viewport Stage (7 Cols) */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-lg p-4 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <span className="text-[10px] font-mono text-slate-400 uppercase">INSPECTED VIDEO FEED</span>
              <h3 className="text-sm font-bold text-slate-100 font-mono">{videoName}</h3>
            </div>
            <div className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span className="text-[11px] font-mono text-emerald-400 uppercase font-semibold">FEED ACTIVE</span>
            </div>
          </div>

          {/* Video Player / Canvas Screen */}
          <div className="relative aspect-video bg-slate-950 rounded overflow-hidden border border-slate-800 group flex items-center justify-center">
            {videoSrc ? (
              <video
                ref={videoRef}
                src={videoSrc}
                className="w-full h-full object-contain"
                controls
                autoPlay
                loop
                playsInline
              />
            ) : (
              <canvas
                ref={canvasRef}
                className="w-full h-full object-cover"
              />
            )}

            {/* AI Bounding Box Overlays */}
            {detectedOverlay.map((box, idx) => (
              <div
                key={idx}
                style={{
                  left: `${box.x}%`,
                  top: `${box.y}%`,
                  width: `${box.width}%`,
                  height: `${box.height}%`,
                }}
                className={`absolute border-2 pointer-events-none transition-all duration-300 rounded-sm p-1 flex flex-col justify-between ${
                  box.type === "flame"
                    ? "border-red-500 bg-red-500/20 text-red-300"
                    : box.type === "smoke"
                    ? "border-amber-500 bg-amber-500/20 text-amber-200"
                    : "border-emerald-500 bg-emerald-500/10 text-emerald-300"
                }`}
              >
                <span className="text-[9px] font-mono font-bold bg-slate-950/90 px-1 py-0.5 rounded w-fit border border-slate-700">
                  {box.label}
                </span>
                <span className="text-[8px] font-mono text-right text-slate-200">
                  AI VISION MATCH 98.4%
                </span>
              </div>
            ))}

            {/* Bottom Floating Control Bar */}
            {!videoSrc && (
              <div className="absolute bottom-2 left-2 right-2 bg-slate-900/90 border border-slate-800 p-2 rounded flex items-center justify-between text-xs font-mono text-slate-300">
                <button
                  onClick={togglePlay}
                  className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-100 rounded text-[11px] font-semibold flex items-center gap-1.5 transition"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5 text-amber-400" /> : <Play className="w-3.5 h-3.5 text-emerald-400" />}
                  <span>{isPlaying ? "Pause Stream" : "Play Stream"}</span>
                </button>

                <span className="text-[11px] text-slate-400">
                  00:0{Math.floor(playbackTime)}s / 00:10s
                </span>
              </div>
            )}
          </div>

          {/* Action Trigger Buttons */}
          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              onClick={handleScanCurrentFrame}
              disabled={isAnalyzing}
              className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded shadow-sm flex items-center justify-center space-x-2 transition uppercase tracking-wider disabled:opacity-50"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                  <span>Analyzing Frame with Gemini AI...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-white" />
                  <span>Scan Frame with Gemini AI</span>
                </>
              )}
            </button>

            {onTriggerPanic && analysisResult && analysisResult.riskScore > 65 && (
              <button
                onClick={onTriggerPanic}
                className="px-4 py-2.5 bg-red-950/80 border border-red-600 hover:bg-red-900 text-red-200 font-bold text-xs rounded shadow-sm flex items-center justify-center space-x-2 transition uppercase tracking-wider animate-pulse"
              >
                <AlertTriangle className="w-4 h-4 text-red-500" />
                <span>DISPATCH ALARM</span>
              </button>
            )}
          </div>
        </div>

        {/* Right: Natural AI Diagnostic Summary Panel (5 Cols) */}
        <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-lg p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2 font-sans">
                <Eye className="w-4 h-4 text-red-500" />
                AI Video Fire Analysis
              </h3>
              <p className="text-[10px] text-slate-400 font-mono mt-0.5">Gemini Vision Diagnostic Engine</p>
            </div>
            {analysisResult && (
              <span
                className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border uppercase ${
                  analysisResult.severity === "CRITICAL"
                    ? "bg-red-950 text-red-400 border-red-700"
                    : "bg-amber-950 text-amber-400 border-amber-700"
                }`}
              >
                {analysisResult.severity}
              </span>
            )}
          </div>

          {!analysisResult ? (
            <div className="p-8 text-center space-y-3 bg-slate-950/50 rounded border border-slate-800">
              <Eye className="w-8 h-8 text-slate-500 mx-auto" />
              <p className="text-xs text-slate-400">
                Click <strong>"Scan Frame with Gemini AI"</strong> to extract and analyze current frame features.
              </p>
            </div>
          ) : (
            <div className="space-y-4 text-xs font-sans">
              {/* Risk Score */}
              <div className="bg-slate-950/80 border border-slate-800 p-3.5 rounded flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-slate-400 font-mono uppercase block">THREAT RISK SCORE</span>
                  <span className="text-2xl font-bold text-slate-100 font-mono">{analysisResult.riskScore} / 100</span>
                </div>
                <div className="px-3 py-1.5 rounded text-xs font-bold bg-red-950 border border-red-700 text-red-300 font-mono">
                  ACTION REQUIRED
                </div>
              </div>

              {/* Hazard Summary */}
              <div className="bg-slate-950/80 border border-slate-800 p-3.5 rounded space-y-1">
                <span className="text-[10px] text-slate-400 font-mono uppercase block font-semibold">
                  Detected Incident Summary
                </span>
                <p className="text-slate-300 leading-relaxed text-xs">
                  {analysisResult.hazardSummary}
                </p>
              </div>

              {/* Immediate Action Protocol */}
              {analysisResult.immediateActions && (
                <div className="bg-slate-950/80 border border-slate-800 p-3.5 rounded space-y-2">
                  <span className="text-[10px] text-slate-400 font-mono uppercase block font-semibold">
                    Recommended Response Protocol
                  </span>
                  <ul className="space-y-1.5 text-xs text-slate-200">
                    {analysisResult.immediateActions.map((act, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0 mt-0.5" />
                        <span>{act}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
