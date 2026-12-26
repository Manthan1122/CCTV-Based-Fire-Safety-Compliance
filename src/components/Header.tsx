import React from "react";
import { ShieldCheck, AlertTriangle, Bell, Video } from "lucide-react";
import { EmergencyStatusLevel } from "../types";
import { getEmergencyStatusStyle } from "../data/cctvMonitoring";

interface HeaderProps {
  activeAlertsCount: number;
  emergencyStatus: EmergencyStatusLevel;
  onOpenEmergencyCenter: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeAlertsCount,
  emergencyStatus,
  onOpenEmergencyCenter,
}) => {
  const statusStyle = getEmergencyStatusStyle(emergencyStatus);

  return (
    <header className="bg-[#11141b] border-b border-slate-800 text-slate-300 sticky top-0 z-40 shadow-2xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Logo & Branding */}
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 bg-red-600 rounded-sm flex items-center justify-center font-bold text-white shadow-md shadow-red-900/30">
              F
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-semibold tracking-tight text-white font-sans">
                  FIRESAFE <span className="text-red-500">AI</span>
                </h1>
                <span className="text-[10px] uppercase tracking-widest font-mono font-semibold px-2 py-0.5 rounded-sm bg-slate-900 text-slate-300 border border-slate-700 hidden sm:inline">
                  DEMO MONITOR
                </span>
              </div>
              <p className="text-[11px] text-slate-500 hidden sm:block tracking-wide uppercase">
                CCTV-Based Fire Safety Compliance
              </p>
            </div>
          </div>

          {/* Dynamic Status Indicators */}
          <div className="hidden lg:flex items-center space-x-5 text-xs text-slate-400 font-mono">
            <div
              className={`flex items-center space-x-2 px-2.5 py-1 rounded-sm border ${statusStyle.badgeClass}`}
            >
              <span className={`w-2 h-2 rounded-full ${statusStyle.dotClass}`} />
              <span className="font-semibold uppercase tracking-wider">
                STATUS: {statusStyle.label}
              </span>
            </div>

            <div className="h-4 w-px bg-slate-800" />

            <div className="flex items-center space-x-2 text-slate-300">
              <Video className="w-3.5 h-3.5 text-slate-400" />
              <span>RECORDED DEMO FEEDS</span>
            </div>

            <div className="h-4 w-px bg-slate-800" />

            {activeAlertsCount > 0 ? (
              <div className="flex items-center space-x-2 text-amber-300">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                <span className="font-semibold uppercase tracking-wider tabular-nums">
                  {activeAlertsCount} ACTIVE{" "}
                  {activeAlertsCount === 1 ? "ALERT" : "ALERTS"}
                </span>
              </div>
            ) : (
              <div className="flex items-center space-x-2 text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>NO ACTIVE ALERTS</span>
              </div>
            )}
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center space-x-2.5">
            <button
              id="alert-bell-btn"
              type="button"
              onClick={onOpenEmergencyCenter}
              className="relative p-2 text-slate-300 hover:text-white rounded-sm bg-[#0e1117] hover:bg-slate-800 border border-slate-800 transition"
              title="Open Emergency Response Center"
              aria-label="Open Emergency Response Center"
            >
              <Bell className="w-4 h-4" />
              {activeAlertsCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 bg-red-600 text-white text-[9px] font-bold font-mono rounded-xs flex items-center justify-center tabular-nums">
                  {activeAlertsCount}
                </span>
              )}
            </button>

            <button
              id="emergency-center-btn"
              type="button"
              onClick={onOpenEmergencyCenter}
              className={`px-3 py-2 font-bold text-xs rounded-sm border uppercase tracking-wider flex items-center gap-1.5 transition ${
                emergencyStatus === "CRITICAL"
                  ? "bg-red-600 hover:bg-red-700 text-white border-red-500 shadow-lg shadow-red-900/30"
                  : emergencyStatus === "WARNING"
                  ? "bg-amber-950/90 hover:bg-amber-900 text-amber-200 border-amber-500/70"
                  : "bg-[#0e1117] hover:bg-slate-800 text-slate-100 border-slate-700"
              }`}
            >
              {emergencyStatus === "NORMAL" ? (
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Emergency Center</span>
              <span className="sm:hidden">Alerts</span>
              {activeAlertsCount > 0 && (
                <span className="px-1.5 py-0.2 rounded bg-black/30 text-[10px] font-mono tabular-nums">
                  {activeAlertsCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
