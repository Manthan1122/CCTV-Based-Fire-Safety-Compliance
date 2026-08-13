import React, { useState } from "react";
import {
  ScanEye,
  Upload,
  Sparkles,
  AlertOctagon,
  CheckCircle2,
  AlertTriangle,
  Flame,
  Thermometer,
  ShieldAlert,
  FileText,
  Loader2,
  Camera
} from "lucide-react";
import { Zone, AIHazardAnalysis } from "../types";
import { sampleThermalPresets } from "../data/mockData";

interface AIAnalyzerProps {
  selectedZoneFromDashboard?: Zone | null;
}

export const AIAnalyzer: React.FC<AIAnalyzerProps> = ({ selectedZoneFromDashboard }) => {
  const [selectedPresetId, setSelectedPresetId] = useState<string>(sampleThermalPresets[0].id);
  const [customImageBase64, setCustomImageBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>("image/jpeg");
  const [zoneName, setZoneName] = useState<string>(
    selectedZoneFromDashboard ? selectedZoneFromDashboard.name : sampleThermalPresets[0].zoneName
  );
  const [notes, setNotes] = useState<string>(sampleThermalPresets[0].notes);

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [analysisResult, setAnalysisResult] = useState<AIHazardAnalysis | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectedPreset = sampleThermalPresets.find((p) => p.id === selectedPresetId) || sampleThermalPresets[0];

  const handlePresetSelect = (preset: typeof sampleThermalPresets[0]) => {
    setSelectedPresetId(preset.id);
    setCustomImageBase64(null);
    setZoneName(preset.zoneName);
    setNotes(preset.notes);
    setAnalysisResult(null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setMimeType(file.type || "image/jpeg");
      const reader = new FileReader();
      reader.onload = (event) => {
        const base64 = event.target?.result as string;
        setCustomImageBase64(base64);
        setAnalysisResult(null);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRunInspection = async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/gemini/analyze-fire-hazard", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          imageBase64: customImageBase64 ? customImageBase64 : null,
          mimeType: customImageBase64 ? mimeType : null,
          zoneName: zoneName || "Main Facility Area",
          notes: notes || selectedPreset.description,
        }),
      });

      const data = await response.json();

      if (data.success && data.analysis) {
        setAnalysisResult(data.analysis);
      } else {
        throw new Error(data.error || "Inspection failed to analyze scene");
      }
    } catch (err: any) {
      console.error("Analysis failed:", err);
      setErrorMessage(err.message || "Failed to contact Gemini Fire Hazard AI engine");
    } finally {
      setIsLoading(false);
    }
  };

  const renderPresetSvgGraphic = (svgType: string) => {
    switch (svgType) {
      case "server":
        return (
          <div className="w-full h-52 bg-slate-950 rounded-xl border border-slate-800 relative flex flex-col items-center justify-center p-4 overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-t from-red-950/40 via-transparent to-transparent" />
            <div className="flex space-x-3 z-10">
              <div className="w-16 h-36 bg-slate-900 border border-slate-700 rounded p-1 flex flex-col justify-between">
                <div className="w-full h-3 bg-emerald-500/80 rounded-sm animate-pulse" />
                <div className="w-full h-3 bg-emerald-500/80 rounded-sm" />
                <div className="w-full h-3 bg-red-600 rounded-sm animate-ping" />
                <div className="w-full h-3 bg-emerald-500/80 rounded-sm" />
              </div>
              <div className="w-16 h-36 bg-slate-900 border border-red-600/80 rounded p-1 flex flex-col justify-between relative shadow-lg shadow-red-900/50">
                <div className="w-full h-3 bg-red-500 rounded-sm animate-bounce" />
                <div className="w-full h-3 bg-red-600 rounded-sm" />
                <div className="w-full h-3 bg-orange-500 rounded-sm" />
                <Flame className="w-8 h-8 text-orange-500 absolute inset-0 m-auto animate-pulse" />
              </div>
            </div>
            <div className="absolute top-2 left-2 bg-red-950/80 border border-red-800 text-red-300 text-[10px] font-mono px-2 py-0.5 rounded">
              THERMAL HOTSPOT: 78.5°C
            </div>
          </div>
        );
      case "kitchen":
        return (
          <div className="w-full h-52 bg-slate-950 rounded-xl border border-slate-800 relative flex flex-col items-center justify-center p-4 overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-tr from-amber-950/50 via-orange-900/20 to-transparent" />
            <div className="z-10 text-center space-y-2">
              <Flame className="w-16 h-16 text-orange-500 mx-auto animate-bounce" />
              <p className="text-xs text-orange-300 font-mono">Duct Grease Ignition Zone</p>
            </div>
            <div className="absolute top-2 left-2 bg-orange-950/80 border border-orange-800 text-orange-300 text-[10px] font-mono px-2 py-0.5 rounded">
              FLUID FLAME TEMP: 140°C
            </div>
          </div>
        );
      case "chemical":
        return (
          <div className="w-full h-52 bg-slate-950 rounded-xl border border-slate-800 relative flex flex-col items-center justify-center p-4 overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-b from-purple-950/40 via-transparent to-transparent" />
            <div className="z-10 text-center space-y-2">
              <AlertOctagon className="w-14 h-14 text-purple-400 mx-auto animate-pulse" />
              <p className="text-xs text-purple-300 font-mono">Solvent VOC Gas Cloud Detected</p>
            </div>
            <div className="absolute top-2 left-2 bg-purple-950/80 border border-purple-800 text-purple-300 text-[10px] font-mono px-2 py-0.5 rounded">
              VOC LEVEL: 310 PPM
            </div>
          </div>
        );
      case "exit":
      default:
        return (
          <div className="w-full h-52 bg-slate-950 rounded-xl border border-slate-800 relative flex flex-col items-center justify-center p-4 overflow-hidden">
            <div className="z-10 text-center space-y-2">
              <AlertTriangle className="w-14 h-14 text-amber-400 mx-auto animate-bounce" />
              <p className="text-xs text-amber-300 font-mono">NFPA Egress Obstruction Detected</p>
            </div>
            <div className="absolute top-2 left-2 bg-amber-950/80 border border-amber-800 text-amber-300 text-[10px] font-mono px-2 py-0.5 rounded">
              EXIT CORRIDOR 100% BLOCKED
            </div>
          </div>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Title Header */}
      <div className="bg-[#0e1117] border border-slate-800 rounded p-5 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <ScanEye className="w-5 h-5 text-red-500" />
            <h2 className="text-lg font-bold text-white tracking-wide font-sans">
              AI Thermal & Visual Hazard Inspector
            </h2>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-sm bg-red-950/80 text-red-400 border border-red-500/40 uppercase">
              Gemini 3.6 Flash
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1 font-mono">
            Feed CCTV optical images or infrared thermal camera captures for instant AI hazard categorization and NFPA safety rule auditing.
          </p>
        </div>

        <button
          onClick={handleRunInspection}
          disabled={isLoading}
          className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-sm shadow-md flex items-center justify-center space-x-2 uppercase tracking-wider active:scale-95 transition disabled:opacity-50"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-white" />
              <span>Analyzing CCTV Feed...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4 text-white" />
              <span>RUN GEMINI AI INSPECTION</span>
            </>
          )}
        </button>
      </div>

      {/* Main Grid: Feed Selection vs Inspection Output */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Input Source Selector (5 Cols) */}
        <div className="lg:col-span-5 space-y-4">
          {/* Preset Camera Feed Options */}
          <div className="bg-[#0e1117] border border-slate-800 rounded p-4 shadow-lg space-y-3">
            <h3 className="text-xs font-mono uppercase tracking-widest text-slate-400 font-semibold flex items-center gap-2">
              <Camera className="w-4 h-4 text-red-500" />
              Preset CCTV & Thermal Feeds
            </h3>

            <div className="grid grid-cols-2 gap-2">
              {sampleThermalPresets.map((preset) => {
                const isSelected = preset.id === selectedPresetId && !customImageBase64;
                return (
                  <button
                    key={preset.id}
                    onClick={() => handlePresetSelect(preset)}
                    className={`p-3 rounded border text-left transition font-mono ${
                      isSelected
                        ? "bg-[#11141b] border-red-500/80 text-white shadow-md border-l-2 border-l-red-500"
                        : "bg-[#11141b]/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                    }`}
                  >
                    <span className="text-xs font-semibold block line-clamp-1">{preset.title}</span>
                    <span className="text-[10px] text-slate-500 mt-1 block line-clamp-1">
                      {preset.zoneName}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Custom Upload Box */}
            <div className="pt-2 border-t border-slate-800/80">
              <label className="block text-xs font-semibold text-slate-400 mb-2 font-mono uppercase">
                Or Upload CCTV / Thermal Image File
              </label>
              <div className="relative border border-dashed border-slate-800 hover:border-red-500/80 bg-[#11141b] rounded p-4 text-center cursor-pointer transition">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <Upload className="w-5 h-5 text-slate-400 mx-auto mb-1" />
                <span className="text-xs text-slate-300 font-medium block">
                  {customImageBase64 ? "Custom Image Uploaded (Click to replace)" : "Click to select or drag photo"}
                </span>
                <span className="text-[10px] text-slate-500 font-mono block mt-0.5">
                  Supports PNG, JPG, WEBP (Optical or Thermal Infrared)
                </span>
              </div>
            </div>

            {/* Zone & Context Form */}
            <div className="space-y-3 pt-2 font-mono">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Target Zone Name
                </label>
                <input
                  type="text"
                  value={zoneName}
                  onChange={(e) => setZoneName(e.target.value)}
                  className="w-full bg-[#11141b] border border-slate-800 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
                  placeholder="e.g. Server Room B1"
                />
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                  Inspection Context & Sensor Notes
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  className="w-full bg-[#11141b] border border-slate-800 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
                  placeholder="e.g. Temperature rising rapidly near electrical panel..."
                />
              </div>
            </div>
          </div>

          {/* Active Preview Display */}
          <div className="bg-[#0e1117] border border-slate-800 rounded p-4 shadow-lg space-y-2">
            <span className="text-[10px] font-mono uppercase tracking-widest text-slate-500 font-semibold block">
              Active Stream Preview
            </span>
            {customImageBase64 ? (
              <div className="rounded overflow-hidden border border-slate-800 max-h-52 flex items-center justify-center bg-black">
                <img src={customImageBase64} alt="Custom Feed" className="object-contain max-h-52 w-full" />
              </div>
            ) : (
              renderPresetSvgGraphic(selectedPreset.svgType)
            )}
          </div>
        </div>

        {/* Right Column: AI Analysis Output Results (7 Cols) */}
        <div className="lg:col-span-7 space-y-4">
          {errorMessage && (
            <div className="bg-red-950/80 border border-red-800 text-red-300 p-4 rounded-xl text-xs flex items-center gap-2">
              <AlertOctagon className="w-5 h-5 text-red-400 flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {!analysisResult && !isLoading && !errorMessage && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-12 text-center shadow-lg space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-orange-950/60 border border-orange-800 text-orange-400 flex items-center justify-center mx-auto">
                <Sparkles className="w-6 h-6 animate-pulse" />
              </div>
              <h3 className="text-sm font-bold text-white">Ready for AI Fire Hazard Analysis</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Click <strong>"RUN GEMINI AI INSPECTION"</strong> to send the selected optical/thermal frame to the backend Gemini AI engine for real-time safety evaluation.
              </p>
            </div>
          )}

          {isLoading && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-12 text-center shadow-lg space-y-3">
              <Loader2 className="w-10 h-10 text-orange-500 animate-spin mx-auto" />
              <h3 className="text-sm font-bold text-white">Gemini AI Inspecting Frame...</h3>
              <p className="text-xs text-slate-400">
                Evaluating thermal anomalies, smoke density vectors, NFPA egress compliance, and fire risk scores.
              </p>
            </div>
          )}

          {analysisResult && !isLoading && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg space-y-5">
              {/* Header Score & Severity */}
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
                    AI Hazard Risk Index
                  </span>
                  <div className="flex items-baseline space-x-2 mt-0.5">
                    <span className="text-3xl font-extrabold text-white">
                      {analysisResult.riskScore}
                    </span>
                    <span className="text-xs text-slate-400">/ 100</span>
                  </div>
                </div>

                <div className="text-right">
                  <span
                    className={`inline-block px-3 py-1 rounded-lg text-xs font-extrabold border ${
                      analysisResult.severity === "CRITICAL"
                        ? "bg-red-950 text-red-400 border-red-800 animate-pulse"
                        : analysisResult.severity === "HIGH"
                        ? "bg-orange-950 text-orange-400 border-orange-800"
                        : "bg-emerald-950 text-emerald-400 border-emerald-800"
                    }`}
                  >
                    {analysisResult.severity} SEVERITY
                  </span>
                  <span className="text-[10px] text-slate-400 block mt-1">
                    Zone: {zoneName}
                  </span>
                </div>
              </div>

              {/* Summary */}
              <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800 text-xs text-slate-200">
                <span className="font-bold text-orange-400 block mb-1">Executive AI Hazard Summary</span>
                {analysisResult.hazardSummary}
              </div>

              {/* Detected Hazards */}
              {analysisResult.detectedHazards && analysisResult.detectedHazards.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-orange-500" />
                    Identified Hazards ({analysisResult.detectedHazards.length})
                  </h4>
                  <div className="grid grid-cols-1 gap-2">
                    {analysisResult.detectedHazards.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-3 bg-slate-950/60 border border-slate-800 rounded-lg flex items-start justify-between text-xs gap-3"
                      >
                        <div>
                          <span className="font-semibold text-slate-100 block">{item.category}</span>
                          <p className="text-slate-400 mt-0.5">{item.description}</p>
                          <span className="text-[10px] text-orange-400 mt-1 block">Location: {item.location}</span>
                        </div>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-red-950 text-red-400 border border-red-800 font-mono font-bold flex-shrink-0">
                          {item.severity}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Thermal Anomalies */}
              {analysisResult.thermalAnomalies && analysisResult.thermalAnomalies.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Thermometer className="w-3.5 h-3.5 text-red-500" />
                    Thermal Anomalies
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {analysisResult.thermalAnomalies.map((ano, idx) => (
                      <div key={idx} className="p-2.5 bg-slate-950/60 border border-slate-800 rounded-lg">
                        <span className="text-slate-400 block text-[10px]">Location</span>
                        <span className="font-semibold text-white block">{ano.location}</span>
                        <div className="flex items-center justify-between mt-1 text-[11px]">
                          <span className="text-red-400 font-mono font-bold">{ano.estimatedTemp}</span>
                          <span className="text-slate-400">{ano.risk}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* NFPA & OSHA Compliance Flags */}
              {analysisResult.complianceFlags && analysisResult.complianceFlags.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-amber-500" />
                    NFPA / OSHA Safety Code Flags
                  </h4>
                  <div className="space-y-1.5 text-xs">
                    {analysisResult.complianceFlags.map((flag, idx) => (
                      <div key={idx} className="p-2.5 bg-amber-950/30 border border-amber-800/60 rounded-lg text-amber-200">
                        <div className="flex items-center justify-between font-bold text-[11px]">
                          <span>Code: {flag.code}</span>
                          <span className="text-amber-400">Violation</span>
                        </div>
                        <p className="mt-0.5 text-slate-300">{flag.issue}</p>
                        <p className="mt-1 text-[11px] text-amber-300 font-medium">
                          Fix: {flag.recommendation}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Immediate Actions */}
              {analysisResult.immediateActions && analysisResult.immediateActions.length > 0 && (
                <div className="space-y-2 border-t border-slate-800 pt-3">
                  <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-emerald-400" />
                    Immediate Response Protocols
                  </h4>
                  <ul className="space-y-1 text-xs">
                    {analysisResult.immediateActions.map((action, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-slate-200">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0 mt-0.5" />
                        <span>{action}</span>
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
