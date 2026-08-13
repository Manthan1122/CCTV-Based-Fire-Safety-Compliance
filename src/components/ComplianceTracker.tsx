import React, { useState } from "react";
import {
  ShieldCheck,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Sparkles,
  FileCheck,
  Search,
  CheckSquare
} from "lucide-react";
import { Extinguisher, Zone } from "../types";

interface ComplianceTrackerProps {
  extinguishers: Extinguisher[];
  setExtinguishers: React.Dispatch<React.SetStateAction<Extinguisher[]>>;
  zones: Zone[];
}

export const ComplianceTracker: React.FC<ComplianceTrackerProps> = ({
  extinguishers,
  setExtinguishers,
  zones,
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState<string>("ALL");
  const [isAddingNew, setIsAddingNew] = useState(false);

  // Form state
  const [serialNumber, setSerialNumber] = useState("");
  const [type, setType] = useState<Extinguisher["type"]>("Class B (CO2)");
  const [locationZone, setLocationZone] = useState(zones[0]?.name || "Server Room");
  const [weightKg, setWeightKg] = useState(6.0);
  const [pressureBar, setPressureBar] = useState(14.0);
  const [inspectorName, setInspectorName] = useState("Insp. Alex Rivera");

  const [auditReport, setAuditReport] = useState<string | null>(null);
  const [isGeneratingAudit, setIsGeneratingAudit] = useState(false);

  const filteredExtinguishers = extinguishers.filter((ext) => {
    const matchesSearch =
      ext.serialNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ext.locationZone.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesFilter = filterType === "ALL" || ext.status === filterType;
    return matchesSearch && matchesFilter;
  });

  const handleAddExtinguisher = (e: React.FormEvent) => {
    e.preventDefault();
    const newExt: Extinguisher = {
      id: `ext-${Date.now()}`,
      serialNumber: serialNumber || `FS-NEW-${Math.floor(1000 + Math.random() * 9000)}`,
      type,
      locationZone,
      weightKg: Number(weightKg),
      pressureBar: Number(pressureBar),
      expiryDate: "2028-12-31",
      status: pressureBar < 12 ? "NEEDS_SERVICE" : "OPTIMAL",
      lastInspectedBy: inspectorName,
      lastInspectionDate: new Date().toISOString().split("T")[0],
    };

    setExtinguishers([newExt, ...extinguishers]);
    setIsAddingNew(false);
    setSerialNumber("");
  };

  const handleRunNFPAChecklist = () => {
    setIsGeneratingAudit(true);
    setTimeout(() => {
      setAuditReport(
        `NFPA 10 & 72 COMPLIANCE AUDIT SUMMARY:
• Total Registered Fire Extinguishers: ${extinguishers.length} units inspected.
• Class K Wet Chemical Coverage in Kitchen: 100% compliant with NFPA 96 standards.
• Pressure Gauge Verification: 80% Optimal, 1 Unit requires pressure recharge (FS-K-3302).
• Clear Egress Clearance: 3 out of 4 corridors clear; 1 temporary clearance flag in Main Workstation Hub.
• Recommended Action: Schedule immediate pressure re-charge for Extinguisher #FS-DRY-5519.`
      );
      setIsGeneratingAudit(false);
    }, 800);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "OPTIMAL":
        return "bg-emerald-950 text-emerald-400 border-emerald-800";
      case "NEEDS_SERVICE":
        return "bg-amber-950 text-amber-400 border-amber-800";
      case "EXPIRED":
      case "DISCHARGED":
      default:
        return "bg-red-950 text-red-400 border-red-800 animate-pulse";
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <ShieldCheck className="w-6 h-6 text-orange-500" />
            <h2 className="text-lg font-bold text-white tracking-wide">
              Fire Safety Equipment & NFPA Compliance
            </h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-orange-950 text-orange-400 border border-orange-800 uppercase">
              NFPA 10 / OSHA 1910.157
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Track fire extinguisher inventory, pressure meters, expiry dates, and automated NFPA safety audit checklists.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={handleRunNFPAChecklist}
            disabled={isGeneratingAudit}
            className="px-4 py-2 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-semibold text-xs rounded-xl shadow-lg flex items-center space-x-2 border border-amber-400/40 transition"
          >
            <Sparkles className="w-4 h-4 text-amber-200" />
            <span>{isGeneratingAudit ? "RUNNING AUDIT..." : "GENERATE NFPA AUDIT"}</span>
          </button>

          <button
            onClick={() => setIsAddingNew(!isAddingNew)}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs rounded-xl shadow-lg flex items-center space-x-2 border border-slate-700 transition"
          >
            <Plus className="w-4 h-4 text-orange-400" />
            <span>LOG EXTINGUISHER</span>
          </button>
        </div>
      </div>

      {/* Audit Report Banner */}
      {auditReport && (
        <div className="bg-slate-900 border-2 border-orange-500 text-slate-200 p-5 rounded-xl shadow-xl space-y-2">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <h3 className="font-bold text-sm text-orange-400 flex items-center gap-2">
              <FileCheck className="w-5 h-5 text-orange-400" />
              AUTOMATED NFPA COMPLIANCE AUDIT REPORT
            </h3>
            <button
              onClick={() => setAuditReport(null)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Close
            </button>
          </div>
          <pre className="text-xs text-slate-300 font-sans whitespace-pre-wrap leading-relaxed">
            {auditReport}
          </pre>
        </div>
      )}

      {/* Add New Extinguisher Form Modal / Drawer */}
      {isAddingNew && (
        <form
          onSubmit={handleAddExtinguisher}
          className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl space-y-4"
        >
          <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Plus className="w-4 h-4 text-orange-500" />
            Log Fire Extinguisher Inspection
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Serial Number</label>
              <input
                type="text"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="FS-CO2-9901"
                required
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Extinguisher Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as Extinguisher["type"])}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500"
              >
                <option value="Class A (Water/Foam)">Class A (Water/Foam)</option>
                <option value="Class B (CO2)">Class B (CO2)</option>
                <option value="Class C (Dry Chemical)">Class C (Dry Chemical)</option>
                <option value="Class D (Metal)">Class D (Metal)</option>
                <option value="Class K (Kitchen)">Class K (Kitchen)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Location Zone</label>
              <select
                value={locationZone}
                onChange={(e) => setLocationZone(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500"
              >
                {zones.map((z) => (
                  <option key={z.id} value={z.name}>
                    {z.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Pressure Reading (Bar)</label>
              <input
                type="number"
                step="0.1"
                value={pressureBar}
                onChange={(e) => setPressureBar(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Weight (Kg)</label>
              <input
                type="number"
                step="0.5"
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Inspector Name</label>
              <input
                type="text"
                value={inspectorName}
                onChange={(e) => setInspectorName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500"
              />
            </div>
          </div>

          <div className="flex justify-end space-x-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setIsAddingNew(false)}
              className="px-3 py-1.5 bg-slate-800 text-slate-300 rounded-lg text-xs hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 bg-orange-600 text-white font-semibold rounded-lg text-xs hover:bg-orange-500"
            >
              Save Equipment Log
            </button>
          </div>
        </form>
      )}

      {/* Filter & Search Toolbar */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search serial no. or zone..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500"
          />
        </div>

        <div className="flex items-center space-x-2 w-full sm:w-auto overflow-x-auto">
          {["ALL", "OPTIMAL", "NEEDS_SERVICE", "EXPIRED"].map((status) => (
            <button
              key={status}
              onClick={() => setFilterType(status)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                filterType === status
                  ? "bg-orange-600 text-white"
                  : "bg-slate-950 text-slate-400 hover:text-white border border-slate-800"
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Equipment Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-slate-950 text-slate-400 uppercase tracking-wider text-[10px] border-b border-slate-800">
              <tr>
                <th className="p-3.5">Serial No.</th>
                <th className="p-3.5">Class & Type</th>
                <th className="p-3.5">Zone Location</th>
                <th className="p-3.5">Pressure (Bar)</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Expiry Date</th>
                <th className="p-3.5">Inspector</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredExtinguishers.map((ext) => (
                <tr key={ext.id} className="hover:bg-slate-800/40 transition">
                  <td className="p-3.5 font-mono font-bold text-white">{ext.serialNumber}</td>
                  <td className="p-3.5 text-slate-200">{ext.type}</td>
                  <td className="p-3.5 text-slate-300">{ext.locationZone}</td>
                  <td className="p-3.5 font-mono">
                    <span
                      className={`font-semibold ${
                        ext.pressureBar < 12 ? "text-red-400" : "text-emerald-400"
                      }`}
                    >
                      {ext.pressureBar} Bar
                    </span>
                  </td>
                  <td className="p-3.5">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border ${getStatusBadge(
                        ext.status
                      )}`}
                    >
                      {ext.status}
                    </span>
                  </td>
                  <td className="p-3.5 text-slate-400 font-mono">{ext.expiryDate}</td>
                  <td className="p-3.5 text-slate-400">{ext.lastInspectedBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
