import React from "react";
import { ShieldAlert, Radio, AlertTriangle, Bell } from "lucide-react";
import { IncidentAlert } from "../types";

interface HeaderProps {
  alerts: IncidentAlert[];
  onTriggerPanic: () => void;
  activeTab: string;
}

export const Header: React.FC<HeaderProps> = ({ alerts, onTriggerPanic }) => {
  const unacknowledgedCount = alerts.filter((a) => !a.acknowledged).length;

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
                <span className="text-[10px] uppercase tracking-widest font-mono font-semibold px-2 py-0.5 rounded-sm bg-red-950/60 text-red-400 border border-red-500/30">
                  LIVE ENGINE
                </span>
              </div>
              <p className="text-[11px] text-slate-500 hidden sm:block tracking-wide uppercase">
                Geometric Hazard Detection & Fire Command
              </p>
            </div>
          </div>

          {/* Status Indicators */}
          <div className="hidden lg:flex items-center space-x-6 text-xs text-slate-400 font-mono">
            <div className="flex items-center space-x-2 text-emerald-400">
              <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></div>
              <span className="font-medium uppercase tracking-wider">SYSTEM STABLE</span>
            </div>

            <div className="h-4 w-px bg-slate-800"></div>

            <div className="flex items-center space-x-2">
              <Radio className="w-3.5 h-3.5 text-slate-400" />
              <span>
                GATEWAY: <strong className="text-white">12/12</strong>
              </span>
            </div>

            <div className="h-4 w-px bg-slate-800"></div>

            {unacknowledgedCount > 0 ? (
              <div className="flex items-center space-x-2 bg-red-950/40 px-2.5 py-1 rounded-sm border border-red-500/40 text-red-400 animate-pulse">
                <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
                <span className="font-semibold uppercase tracking-wider">
                  {unacknowledgedCount} ALERTS
                </span>
              </div>
            ) : (
              <div className="flex items-center space-x-2 text-slate-400">
                <ShieldAlert className="w-3.5 h-3.5 text-emerald-400" />
                <span>NO HAZARD</span>
              </div>
            )}
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center space-x-3">
            <div className="relative">
              <button
                id="alert-bell-btn"
                className="p-2 text-slate-400 hover:text-white rounded-sm bg-[#0e1117] hover:bg-slate-800 border border-slate-800 transition"
                title="Active Alerts"
              >
                <Bell className="w-4 h-4" />
                {unacknowledgedCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-600 text-white text-[9px] font-bold font-mono rounded-xs flex items-center justify-center">
                    {unacknowledgedCount}
                  </span>
                )}
              </button>
            </div>

            {/* Panic / Emergency Button */}
            <button
              id="panic-alarm-btn"
              onClick={onTriggerPanic}
              className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-sm shadow-lg shadow-red-900/30 uppercase tracking-wider flex items-center space-x-1.5 transition active:scale-95"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-white animate-bounce" />
              <span>LOCKDOWN / ALARM</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};

