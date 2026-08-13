import React, { useState, useEffect } from "react";
import {
  Flame,
  Thermometer,
  Wind,
  Users,
  AlertTriangle,
  Zap,
  Activity,
  CheckCircle2,
  RefreshCw,
  Info,
  Shield,
  Layers
} from "lucide-react";
import { Zone, IncidentAlert } from "../types";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from "recharts";

interface RiskDashboardProps {
  zones: Zone[];
  setZones: React.Dispatch<React.SetStateAction<Zone[]>>;
  alerts: IncidentAlert[];
  setAlerts: React.Dispatch<React.SetStateAction<IncidentAlert[]>>;
  onSelectZoneForAnalysis: (zone: Zone) => void;
}

export const RiskDashboard: React.FC<RiskDashboardProps> = ({
  zones,
  setZones,
  setAlerts,
  onSelectZoneForAnalysis,
}) => {
  const [selectedZoneId, setSelectedZoneId] = useState<string>(zones[0]?.id || "zone-1");
  const [isSimulating, setIsSimulating] = useState(false);

  // Time-series mock data generator for Recharts
  const [chartData, setChartData] = useState<any[]>([]);

  useEffect(() => {
    // Generate recent 10-minute history
    const times = ["08:00", "08:02", "08:04", "08:06", "08:08", "08:10", "08:12", "08:14", "08:16", "08:18", "08:20"];
    const baseZone = zones.find((z) => z.id === selectedZoneId) || zones[0];
    const initialChart = times.map((time, idx) => {
      const tempVariance = Math.sin(idx) * 2;
      const smokeVariance = Math.cos(idx) * 5;
      return {
        time,
        Temperature: Math.max(20, Math.round((baseZone.temperature + tempVariance) * 10) / 10),
        SmokePPM: Math.max(5, Math.round(baseZone.smokePpm + smokeVariance)),
        COPPM: Math.max(2, Math.round(baseZone.coPpm + Math.sin(idx * 0.5) * 3)),
      };
    });
    setChartData(initialChart);
  }, [selectedZoneId, zones]);

  const selectedZone = zones.find((z) => z.id === selectedZoneId) || zones[0];

  const handleSimulateHazard = (zoneId: string, hazardType: "OVERHEAT" | "SMOKE" | "CHEMICAL" | "NORMAL") => {
    setIsSimulating(true);
    setTimeout(() => {
      setZones((prev) =>
        prev.map((z) => {
          if (z.id === zoneId) {
            if (hazardType === "OVERHEAT") {
              return {
                ...z,
                temperature: 78.5,
                smokePpm: 180,
                coPpm: 65,
                riskScore: 89,
                severity: "CRITICAL",
              };
            } else if (hazardType === "SMOKE") {
              return {
                ...z,
                temperature: 52.0,
                smokePpm: 240,
                coPpm: 90,
                riskScore: 94,
                severity: "CRITICAL",
              };
            } else if (hazardType === "CHEMICAL") {
              return {
                ...z,
                temperature: 61.2,
                smokePpm: 310,
                coPpm: 140,
                riskScore: 98,
                severity: "CRITICAL",
              };
            } else {
              // Normalize
              return {
                ...z,
                temperature: 24.0,
                smokePpm: 15,
                coPpm: 8,
                riskScore: 12,
                severity: "SAFE",
              };
            }
          }
          return z;
        })
      );

      if (hazardType !== "NORMAL") {
        const targetZone = zones.find((z) => z.id === zoneId);
        const newAlert: IncidentAlert = {
          id: `alt-${Date.now()}`,
          timestamp: "Just now",
          zoneId,
          zoneName: targetZone?.name || "Zone",
          title: `Simulated Hazard: ${hazardType} Spike`,
          severity: "CRITICAL",
          message: `Sensor anomaly triggered in ${targetZone?.name}. Thermal & gas thresholds breached!`,
          acknowledged: false,
        };
        setAlerts((prev) => [newAlert, ...prev]);
      }
      setIsSimulating(false);
    }, 600);
  };

  const avgRiskScore = Math.round(
    zones.reduce((acc, z) => acc + z.riskScore, 0) / (zones.length || 1)
  );

  const getSeverityBadge = (severity: string) => {
    switch (severity) {
      case "CRITICAL":
        return "bg-red-950 text-red-400 border-red-800 animate-pulse";
      case "HIGH":
        return "bg-orange-950 text-orange-400 border-orange-800";
      case "MEDIUM":
        return "bg-amber-950 text-amber-400 border-amber-800";
      case "SAFE":
      default:
        return "bg-emerald-950 text-emerald-400 border-emerald-800";
    }
  };

  return (
    <div className="space-y-6">
      {/* Top High-Level Sensory Overview Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0e1117] border border-slate-800 rounded p-4 shadow-lg flex items-center justify-between">
          <div>
            <p className="text-[10px] text-slate-500 uppercase tracking-widest font-semibold">
              Facility Fire Risk Index
            </p>
            <div className="flex items-baseline space-x-2 mt-1">
              <span className="text-2xl font-mono font-bold text-white">{avgRiskScore}</span>
              <span className="text-xs font-mono text-slate-500">/ 100</span>
            </div>
            <p className="text-[11px] text-red-400 mt-1 flex items-center gap-1 font-mono">
              <Activity className="w-3 h-3" /> WEIGHTED HAZARD MODEL
            </p>
          </div>
          <div
            className={`w-11 h-11 rounded-sm flex items-center justify-center border ${
              avgRiskScore > 70
                ? "bg-red-950/80 border-red-700 text-red-400"
                : avgRiskScore > 40
                ? "bg-amber-950/80 border-amber-700 text-amber-400"
                : "bg-emerald-950/80 border-emerald-700 text-emerald-400"
            }`}
          >
            <Flame className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-[#0e1117] border border-slate-800 rounded p-4 shadow-lg flex items-center justify-between">
          <div>
            <p className="text-[10px] text-slate-500 uppercase tracking-widest font-semibold">
              Max Temp Hotspot
            </p>
            <div className="flex items-baseline space-x-2 mt-1">
              <span className="text-2xl font-mono font-bold text-white">
                {Math.max(...zones.map((z) => z.temperature))}°C
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1 font-mono">
              Chemical & Solvents Bay
            </p>
          </div>
          <div className="w-11 h-11 rounded-sm bg-red-950/30 border border-red-800/60 text-red-400 flex items-center justify-center">
            <Thermometer className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-[#0e1117] border border-slate-800 rounded p-4 shadow-lg flex items-center justify-between">
          <div>
            <p className="text-[10px] text-slate-500 uppercase tracking-widest font-semibold">
              Peak Smoke Density
            </p>
            <div className="flex items-baseline space-x-2 mt-1">
              <span className="text-2xl font-mono font-bold text-white">
                {Math.max(...zones.map((z) => z.smokePpm))} PPM
              </span>
            </div>
            <p className="text-[11px] text-red-400 mt-1 flex items-center gap-1 font-mono">
              <AlertTriangle className="w-3 h-3" /> THRESHOLD WARNING
            </p>
          </div>
          <div className="w-11 h-11 rounded-sm bg-red-950/30 border border-red-800/60 text-red-400 flex items-center justify-center">
            <Wind className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-[#0e1117] border border-slate-800 rounded p-4 shadow-lg flex items-center justify-between">
          <div>
            <p className="text-[10px] text-slate-500 uppercase tracking-widest font-semibold">
              Facility Personnel
            </p>
            <div className="flex items-baseline space-x-2 mt-1">
              <span className="text-2xl font-mono font-bold text-white">
                {zones.reduce((acc, z) => acc + z.occupants, 0)}
              </span>
              <span className="text-xs font-mono text-slate-500">HEADCOUNT</span>
            </div>
            <p className="text-[11px] text-emerald-400 mt-1 flex items-center gap-1 font-mono">
              <CheckCircle2 className="w-3 h-3" /> EGRESS PATHS OPEN
            </p>
          </div>
          <div className="w-11 h-11 rounded-sm bg-slate-900 border border-slate-800 text-slate-300 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Grid: Zones List & Telemetry Graph */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Zone Selection Grid (7 Cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs uppercase tracking-widest text-slate-500 font-semibold flex items-center gap-2">
              <Layers className="w-4 h-4 text-red-500" />
              Primary Sector Nodes ({zones.length})
            </h2>
            <span className="text-xs text-slate-500 font-mono">SELECT NODE TO SYNC TELEMETRY</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {zones.map((zone) => {
              const isSelected = zone.id === selectedZoneId;
              const isCritical = zone.severity === "CRITICAL";
              return (
                <div
                  key={zone.id}
                  onClick={() => setSelectedZoneId(zone.id)}
                  className={`p-4 rounded border transition cursor-pointer relative overflow-hidden ${
                    isSelected
                      ? "bg-[#11141b] border-red-500/80 shadow-lg border-l-4 border-l-red-500"
                      : isCritical
                      ? "bg-[#0e1117] border-slate-800 hover:border-slate-700 border-l-2 border-l-red-500"
                      : "bg-[#0e1117] border-slate-800 hover:border-slate-700 border-l-2 border-l-slate-700"
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold text-xs uppercase tracking-wider text-white font-mono">{zone.name}</h3>
                      <p className="text-[10px] text-slate-500 mt-0.5">{zone.location}</p>
                    </div>
                    <span
                      className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-sm border uppercase ${getSeverityBadge(
                        zone.severity
                      )}`}
                    >
                      {zone.severity}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 text-xs border-t border-slate-800/80 pt-2.5 font-mono">
                    <div>
                      <span className="text-[9px] text-slate-500 uppercase block">TEMP</span>
                      <span
                        className={`text-sm font-bold ${
                          zone.temperature > 40 ? "text-red-400" : "text-white"
                        }`}
                      >
                        {zone.temperature}°C
                      </span>
                    </div>
                    <div>
                      <span className="text-[9px] text-slate-500 uppercase block">SMOKE</span>
                      <span
                        className={`text-sm font-bold ${
                          zone.smokePpm > 100 ? "text-red-400" : "text-white"
                        }`}
                      >
                        {zone.smokePpm}P
                      </span>
                    </div>
                    <div>
                      <span className="text-[9px] text-slate-500 uppercase block">CO</span>
                      <span className="text-sm font-bold text-white">{zone.coPpm}P</span>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-[10px] font-mono pt-2 border-t border-slate-800/40">
                    <span className="text-slate-500 uppercase">INDEX: <strong className="text-red-400">{zone.riskScore}</strong></span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectZoneForAnalysis(zone);
                      }}
                      className="text-red-400 hover:text-red-300 font-semibold uppercase tracking-wider flex items-center gap-1"
                    >
                      INSPECT →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Quick Simulation Trigger Suite */}
          <div className="bg-[#0e1117] border border-slate-800 rounded p-4 shadow-lg space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs uppercase tracking-widest text-slate-500 font-semibold flex items-center gap-2">
                <Zap className="w-4 h-4 text-red-500" />
                Live Sector Anomaly Injector
              </h3>
              {isSimulating && (
                <span className="text-xs font-mono text-red-400 animate-pulse flex items-center gap-1">
                  <RefreshCw className="w-3 h-3 animate-spin" /> INJECTING...
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Inject thermal or toxic anomalies into sector <strong>{selectedZone.name}</strong>.
            </p>

            <div className="flex flex-wrap gap-2 pt-1 font-mono">
              <button
                onClick={() => handleSimulateHazard(selectedZoneId, "OVERHEAT")}
                disabled={isSimulating}
                className="px-3 py-1.5 bg-red-950/60 hover:bg-red-900/80 text-red-400 border border-red-500/40 rounded text-xs font-semibold uppercase transition"
              >
                🔥 Overheat (78°C)
              </button>
              <button
                onClick={() => handleSimulateHazard(selectedZoneId, "SMOKE")}
                disabled={isSimulating}
                className="px-3 py-1.5 bg-red-950/60 hover:bg-red-900/80 text-red-400 border border-red-500/40 rounded text-xs font-semibold uppercase transition"
              >
                💨 Smoke Spike (240 PPM)
              </button>
              <button
                onClick={() => handleSimulateHazard(selectedZoneId, "CHEMICAL")}
                disabled={isSimulating}
                className="px-3 py-1.5 bg-purple-950/60 hover:bg-purple-900/80 text-purple-300 border border-purple-500/40 rounded text-xs font-semibold uppercase transition"
              >
                ☣️ Gas Leak (310 PPM)
              </button>
              <button
                onClick={() => handleSimulateHazard(selectedZoneId, "NORMAL")}
                disabled={isSimulating}
                className="px-3 py-1.5 bg-emerald-950/60 hover:bg-emerald-900/80 text-emerald-400 border border-emerald-500/40 rounded text-xs font-semibold uppercase transition ml-auto"
              >
                ✅ Reset Baseline
              </button>
            </div>
          </div>
        </div>

        {/* Right: Real-time Telemetry Curves & Zone Details (5 Cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-[#0e1117] border border-slate-800 rounded p-4 shadow-lg space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-xs uppercase tracking-widest font-semibold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-red-500" />
                  Sensory Stream: {selectedZone.name}
                </h3>
                <p className="text-[10px] text-slate-500 font-mono mt-0.5">10-MINUTE SAMPLING MATRIX</p>
              </div>
              <span className="px-2 py-0.5 rounded bg-slate-900 text-[10px] font-mono text-emerald-400 border border-slate-800">
                100ms SYNC
              </span>
            </div>

            {/* Recharts Chart */}
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorTemp" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef4444" stopOpacity={0.8} />
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="colorSmoke" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f97316" stopOpacity={0.8} />
                      <stop offset="95%" stopColor="#f97316" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" opacity={0.6} />
                  <XAxis dataKey="time" stroke="#64748b" fontSize={10} fontFamily="monospace" />
                  <YAxis stroke="#64748b" fontSize={10} fontFamily="monospace" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0c0e12",
                      borderColor: "#334155",
                      borderRadius: "4px",
                      fontSize: "11px",
                      fontFamily: "monospace",
                      color: "#fff",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "10px", fontFamily: "monospace", paddingTop: "5px" }} />
                  <Area
                    type="monotone"
                    dataKey="Temperature"
                    stroke="#ef4444"
                    fillOpacity={1}
                    fill="url(#colorTemp)"
                    name="Temp (°C)"
                  />
                  <Area
                    type="monotone"
                    dataKey="SmokePPM"
                    stroke="#f97316"
                    fillOpacity={1}
                    fill="url(#colorSmoke)"
                    name="Smoke (PPM)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* Detailed Zone Parameters */}
            <div className="space-y-2 border-t border-slate-800 pt-3">
              <h4 className="text-[10px] uppercase tracking-widest text-slate-500 font-semibold flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-red-500" />
                Sector Subsystem Telemetry
              </h4>

              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="p-2.5 rounded bg-[#11141b] border border-slate-800">
                  <span className="text-slate-500 block text-[10px] uppercase">SPRINKLER CIRCUIT</span>
                  <span className="font-semibold text-emerald-400 flex items-center gap-1 mt-0.5">
                    <CheckCircle2 className="w-3 h-3" /> {selectedZone.sprinklerStatus}
                  </span>
                </div>

                <div className="p-2.5 rounded bg-[#11141b] border border-slate-800">
                  <span className="text-slate-500 block text-[10px] uppercase">FIRE DOOR BARRIER</span>
                  <span className="font-semibold text-white mt-0.5 block">
                    {selectedZone.fireDoorStatus}
                  </span>
                </div>

                <div className="p-2.5 rounded bg-[#11141b] border border-slate-800">
                  <span className="text-slate-500 block text-[10px] uppercase">EXTINGUISHERS</span>
                  <span className="font-semibold text-red-400 mt-0.5 block">
                    {selectedZone.extinguisherCount} UNITS
                  </span>
                </div>

                <div className="p-2.5 rounded bg-[#11141b] border border-slate-800">
                  <span className="text-slate-500 block text-[10px] uppercase">NFPA AUDIT DATE</span>
                  <span className="font-semibold text-slate-300 mt-0.5 block">
                    {selectedZone.lastInspectionDate}
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-400 bg-[#11141b] p-2.5 rounded border border-slate-800 mt-2 leading-relaxed">
                <Info className="w-3.5 h-3.5 text-red-400 inline mr-1" />
                {selectedZone.description}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
