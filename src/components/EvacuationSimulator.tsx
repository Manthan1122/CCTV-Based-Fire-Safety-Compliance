import React, { useState } from "react";
import {
  Navigation as NavIcon,
  DoorClosed,
  Siren,
  Users,
  Volume2,
  CheckCircle2,
  PhoneCall,
  ShieldAlert,
  Flame,
  Radio,
  Share2
} from "lucide-react";
import { Zone } from "../types";

interface EvacuationSimulatorProps {
  zones: Zone[];
  onTriggerPanic: () => void;
}

export const EvacuationSimulator: React.FC<EvacuationSimulatorProps> = ({
  zones,
  onTriggerPanic,
}) => {
  const [selectedZoneId, setSelectedZoneId] = useState<string>("zone-1");
  const [isDrillActive, setIsDrillActive] = useState<boolean>(false);
  const [audioAnnounced, setAudioAnnounced] = useState<boolean>(false);

  const selectedZone = zones.find((z) => z.id === selectedZoneId) || zones[0];

  const handleStartDrill = () => {
    setIsDrillActive(true);
    setAudioAnnounced(true);
  };

  const handleStopDrill = () => {
    setIsDrillActive(false);
    setAudioAnnounced(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <NavIcon className="w-6 h-6 text-orange-500" />
            <h2 className="text-lg font-bold text-white tracking-wide">
              Facility Evacuation & Emergency Dispatcher
            </h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800 uppercase">
              NFPA 101 EGRESS COMPLIANT
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Real-time escape path routing, active fire door status, occupancy tracking, and SOS public broadcast controls.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          {isDrillActive ? (
            <button
              onClick={handleStopDrill}
              className="px-4 py-2 bg-emerald-900/80 hover:bg-emerald-800 text-emerald-200 font-semibold text-xs rounded-xl border border-emerald-600 shadow-lg flex items-center space-x-2 transition"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>END EMERGENCY DRILL</span>
            </button>
          ) : (
            <button
              onClick={handleStartDrill}
              className="px-4 py-2 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-semibold text-xs rounded-xl shadow-lg flex items-center space-x-2 border border-amber-400/40 transition"
            >
              <Siren className="w-4 h-4 text-amber-200 animate-pulse" />
              <span>START EVACUATION DRILL</span>
            </button>
          )}

          <button
            onClick={onTriggerPanic}
            className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-red-900/40 flex items-center space-x-2 border border-red-400 transition"
          >
            <Flame className="w-4 h-4 animate-bounce" />
            <span>SOS FIRE DISPATCH</span>
          </button>
        </div>
      </div>

      {/* Broadcast Alert Bar */}
      {(isDrillActive || audioAnnounced) && (
        <div className="bg-red-950/90 border-2 border-red-600 text-red-200 p-4 rounded-xl flex items-center justify-between shadow-xl animate-pulse">
          <div className="flex items-center space-x-3">
            <Volume2 className="w-6 h-6 text-red-400 animate-bounce" />
            <div>
              <h3 className="font-bold text-sm text-white">
                🚨 EVACUATION DRILL IN PROGRESS - ALL OCCUPANTS PROCEED TO ASSEMBLY POINT A
              </h3>
              <p className="text-xs text-red-300">
                P.A. Audio Annunciators activated across all 5 zones. Fire doors sealing automatically.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold bg-red-900 px-3 py-1 rounded border border-red-700">
            BROADCAST ACTIVE
          </span>
        </div>
      )}

      {/* Main Grid: Interactive Floorplan vs Egress Route Specs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Floorplan Visualizer (8 Cols) */}
        <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <NavIcon className="w-4 h-4 text-orange-500" />
                Interactive 2D Facility Egress Map
              </h3>
              <p className="text-xs text-slate-400">Building Layout & Primary Escape Vectors</p>
            </div>

            <div className="flex items-center space-x-3 text-[11px] text-slate-300">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Safe Exit
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block animate-ping" /> Hazard Zone
              </span>
            </div>
          </div>

          {/* Interactive SVG / CSS Floor Map */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 min-h-[380px] relative overflow-hidden flex flex-col justify-between">
            {/* Background Grid Pattern */}
            <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] opacity-40" />

            {/* Top Corridor Exits */}
            <div className="flex justify-between items-center z-10">
              <div className="px-3 py-1 bg-emerald-950 border border-emerald-700 text-emerald-300 rounded text-[11px] font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> PRIMARY EXIT A (NORTH YARD)
              </div>
              <div className="px-3 py-1 bg-emerald-950 border border-emerald-700 text-emerald-300 rounded text-[11px] font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> SECONDARY EXIT B (EAST STAIRWELL)
              </div>
            </div>

            {/* Floor Map Zones Layout */}
            <div className="grid grid-cols-3 gap-3 my-4 z-10">
              {zones.map((zone) => {
                const isSelected = zone.id === selectedZoneId;
                const isCritical = zone.severity === "CRITICAL" || zone.severity === "HIGH";
                return (
                  <div
                    key={zone.id}
                    onClick={() => setSelectedZoneId(zone.id)}
                    className={`p-3 rounded-xl border transition cursor-pointer relative ${
                      isSelected
                        ? "bg-slate-800 border-orange-500 ring-2 ring-orange-500/30"
                        : isCritical
                        ? "bg-red-950/40 border-red-800/80 hover:bg-red-950/60"
                        : "bg-slate-900/80 border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-white line-clamp-1">{zone.name}</span>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                          isCritical ? "bg-red-900 text-red-200" : "bg-emerald-900 text-emerald-200"
                        }`}
                      >
                        {zone.severity}
                      </span>
                    </div>

                    <div className="text-[10px] space-y-1 text-slate-300">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Temp:</span>
                        <span className={zone.temperature > 40 ? "text-red-400 font-bold" : ""}>
                          {zone.temperature}°C
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Occupants:</span>
                        <span className="font-semibold">{zone.occupants} personnel</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Fire Doors:</span>
                        <span className="text-slate-200 font-medium">{zone.fireDoorStatus}</span>
                      </div>
                    </div>

                    {/* Animated Egress Direction Vector if Selected */}
                    {isSelected && (
                      <div className="mt-2 text-[10px] bg-orange-950/80 border border-orange-800 text-orange-300 p-1.5 rounded font-mono text-center animate-pulse">
                        ↑ EVACUATION VECTOR ACTIVE
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Bottom Assembly Line */}
            <div className="flex justify-between items-center z-10 border-t border-slate-800/80 pt-3">
              <div className="text-xs text-slate-400 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-orange-400" />
                Total Facility Headcount:{" "}
                <strong className="text-white">{zones.reduce((a, b) => a + b.occupants, 0)}</strong>
              </div>
              <div className="px-3 py-1 bg-amber-950 border border-amber-700 text-amber-300 rounded text-[11px] font-bold">
                DESIGNATED ASSEMBLY POINT ALPHA (GROUND OUTDOOR LAWN)
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Zone Specific Egress & Emergency Action (4 Cols) */}
        <div className="lg:col-span-4 space-y-4">
          {/* Selected Zone Route Specs */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg space-y-4">
            <div className="border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-orange-500" />
                Egress Plan: {selectedZone.name}
              </h3>
              <p className="text-xs text-slate-400">{selectedZone.location}</p>
            </div>

            <div className="space-y-2 text-xs">
              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold">
                  Primary Escape Route
                </span>
                <p className="text-slate-200 font-medium">
                  Corridor East → Fire Door ED-02 → Central Staircase North → Ground Exit A
                </p>
                <span className="text-[10px] text-emerald-400 block pt-1">
                  Est. Clear Time: 45 seconds
                </span>
              </div>

              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold">
                  Secondary Escape Route
                </span>
                <p className="text-slate-200 font-medium">
                  Service Bay Corridor → Stairwell B South → Emergency Ramp
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Fire Doors</span>
                  <span className="font-semibold text-slate-200 flex items-center gap-1 mt-0.5">
                    <DoorClosed className="w-3.5 h-3.5 text-orange-400" />
                    {selectedZone.fireDoorStatus}
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Sprinklers</span>
                  <span className="font-semibold text-emerald-400 flex items-center gap-1 mt-0.5">
                    <Radio className="w-3.5 h-3.5" /> {selectedZone.sprinklerStatus}
                  </span>
                </div>
              </div>
            </div>

            {/* Emergency Contacts */}
            <div className="border-t border-slate-800 pt-3 space-y-2">
              <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                Emergency Dispatch Contacts
              </h4>

              <div className="space-y-1.5 text-xs">
                <a
                  href="tel:911"
                  className="p-2.5 bg-red-950/80 hover:bg-red-900 border border-red-800 rounded-lg text-red-200 font-semibold flex items-center justify-between transition"
                >
                  <span className="flex items-center gap-2">
                    <PhoneCall className="w-4 h-4 text-red-400" />
                    Municipal Fire Department
                  </span>
                  <span className="font-mono text-red-400">911</span>
                </a>

                <button className="w-full p-2.5 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg text-slate-300 text-left font-medium flex items-center justify-between transition">
                  <span className="flex items-center gap-2">
                    <Share2 className="w-4 h-4 text-orange-400" />
                    Facility Safety Warden
                  </span>
                  <span className="font-mono text-slate-400">Ext. 4099</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
