import React from "react";
import { AlertTriangle, Flame, PhoneCall, VolumeX, ShieldAlert, CheckCircle2 } from "lucide-react";

interface EmergencyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const EmergencyModal: React.FC<EmergencyModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-[#0e1117] border-2 border-red-600 rounded max-w-xl w-full p-6 shadow-2xl space-y-6 relative overflow-hidden animate-in fade-in zoom-in duration-200">
        {/* Glow effect */}
        <div className="absolute -top-12 -left-12 w-48 h-48 bg-red-600/30 rounded-full blur-3xl" />

        {/* Header Alert */}
        <div className="flex items-center space-x-3 text-red-500 border-b border-slate-800 pb-4">
          <div className="p-3 bg-red-950/80 rounded border border-red-700 animate-bounce">
            <Flame className="w-8 h-8 text-red-500" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-white tracking-wide uppercase font-sans">
              🚨 CRITICAL FIRE ALARM ACTIVATED
            </h2>
            <p className="text-xs text-red-400 font-semibold font-mono mt-0.5">
              EMERGENCY BROADCAST TRANSMITTING ACROSS ALL FACILITY ZONES
            </p>
          </div>
        </div>

        {/* Immediate Action Protocol */}
        <div className="space-y-3 font-mono">
          <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-red-500" />
            Mandatory Emergency Response Checklist
          </h3>

          <div className="space-y-2 text-xs">
            <div className="p-3 bg-[#11141b] border border-slate-800 rounded flex items-start gap-3">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
              <div>
                <strong className="text-white block">1. Initiate Manual Pull Station & Sirens</strong>
                <span className="text-slate-400">Audio annunciator beacons flashing across all corridors.</span>
              </div>
            </div>

            <div className="p-3 bg-[#11141b] border border-slate-800 rounded flex items-start gap-3">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
              <div>
                <strong className="text-white block">2. Evacuate Personnel via Exit Alpha & Beta</strong>
                <span className="text-slate-400">Fire doors automatically releasing to seal smoke barriers.</span>
              </div>
            </div>

            <div className="p-3 bg-[#11141b] border border-slate-800 rounded flex items-start gap-3">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
              <div>
                <strong className="text-white block">3. Dispatch Emergency Fire Brigade (911)</strong>
                <span className="text-slate-400">GPS location & zone hazard profile relayed to dispatchers.</span>
              </div>
            </div>
          </div>
        </div>

        {/* Emergency Calls & Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 font-mono">
          <a
            href="tel:911"
            className="px-4 py-3 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded uppercase tracking-wider shadow-lg flex items-center justify-center space-x-2 border border-red-400 transition"
          >
            <PhoneCall className="w-4 h-4 text-white" />
            <span>DIRECT CALL 911 FIRE DISPATCH</span>
          </a>

          <button
            onClick={onClose}
            className="px-4 py-3 bg-[#11141b] hover:bg-slate-800 text-slate-200 font-semibold text-xs rounded uppercase tracking-wider border border-slate-700 flex items-center justify-center space-x-2 transition"
          >
            <VolumeX className="w-4 h-4 text-slate-400" />
            <span>ACKNOWLEDGE & STAND DOWN</span>
          </button>
        </div>
      </div>
    </div>
  );
};
