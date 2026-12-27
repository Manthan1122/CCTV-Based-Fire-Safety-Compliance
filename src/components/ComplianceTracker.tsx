import React, { useMemo, useState } from "react";
import {
  ShieldCheck,
  Plus,
  Search,
  FileText,
  X,
  Eye,
  ClipboardCheck,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  XCircle,
} from "lucide-react";
import { Extinguisher, Zone } from "../types";

interface ComplianceTrackerProps {
  extinguishers: Extinguisher[];
  setExtinguishers: React.Dispatch<React.SetStateAction<Extinguisher[]>>;
  zones: Zone[];
}

type ChecklistChoice = "Not Checked" | "Pass" | "Fail";

interface ChecklistItem {
  id: string;
  question: string;
  choice: ChecklistChoice;
  remark: string;
}

const INITIAL_CHECKLIST: ChecklistItem[] = [
  { id: "chk-1", question: "Is the extinguisher accessible?", choice: "Not Checked", remark: "" },
  { id: "chk-2", question: "Is the pressure gauge within its specified range?", choice: "Not Checked", remark: "" },
  { id: "chk-3", question: "Are the safety pin and seal intact?", choice: "Not Checked", remark: "" },
  { id: "chk-4", question: "Is there any visible physical damage?", choice: "Not Checked", remark: "" },
  { id: "chk-5", question: "Is the inspection/expiry date valid?", choice: "Not Checked", remark: "" },
  { id: "chk-6", question: "Are emergency exits clear?", choice: "Not Checked", remark: "" },
];

type DisplayStatus = "GOOD CONDITION" | "SERVICE REQUIRED" | "EXPIRED" | "NOT INSPECTED";

function getDisplayStatus(ext: Extinguisher): DisplayStatus {
  if (ext.status === "EXPIRED") return "EXPIRED";
  if (ext.status === "NEEDS_SERVICE" || ext.status === "DISCHARGED") {
    return "SERVICE REQUIRED";
  }
  if (!ext.lastInspectionDate || !ext.lastInspectionDate.trim()) {
    return "NOT INSPECTED";
  }
  return "GOOD CONDITION";
}

function getStatusBadgeClass(status: DisplayStatus): string {
  switch (status) {
    case "GOOD CONDITION":
      return "bg-emerald-950/80 text-emerald-300 border-emerald-600/60";
    case "SERVICE REQUIRED":
      return "bg-amber-950/80 text-amber-300 border-amber-600/60";
    case "EXPIRED":
      return "bg-red-950/80 text-red-300 border-red-600/70";
    case "NOT INSPECTED":
    default:
      return "bg-slate-800 text-slate-300 border-slate-600";
  }
}

export const ComplianceTracker: React.FC<ComplianceTrackerProps> = ({
  extinguishers,
  setExtinguishers,
  zones,
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState<"ALL" | DisplayStatus>("ALL");
  const [isAddingNew, setIsAddingNew] = useState(false);

  // Selected extinguisher details / edit panel
  const [selectedExtId, setSelectedExtId] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<Extinguisher["status"]>("OPTIMAL");
  const [editInspector, setEditInspector] = useState("");
  const [editInspectionDate, setEditInspectionDate] = useState("");
  const [editRemarks, setEditRemarks] = useState("");

  // Add new extinguisher form state
  const [serialNumber, setSerialNumber] = useState("");
  const [type, setType] = useState<Extinguisher["type"]>("Class B (CO2)");
  const [locationZone, setLocationZone] = useState(zones[0]?.name || "");
  const [pressureBar, setPressureBar] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [newStatus, setNewStatus] = useState<Extinguisher["status"]>("OPTIMAL");
  const [inspectorName, setInspectorName] = useState("");
  const [newRemarks, setNewRemarks] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Inspection checklist
  const [checklist, setChecklist] = useState<ChecklistItem[]>(INITIAL_CHECKLIST);
  const [checklistInspector, setChecklistInspector] = useState("");

  // Generated plain-language audit report
  const [auditReport, setAuditReport] = useState<{
    generatedAt: string;
    inspector: string;
    lines: string[];
    failedItems: string[];
    actions: string[];
  } | null>(null);

  // Summary counts strictly from actual records
  const counts = useMemo(() => {
    let good = 0;
    let service = 0;
    let expired = 0;
    for (const ext of extinguishers) {
      const ds = getDisplayStatus(ext);
      if (ds === "GOOD CONDITION") good += 1;
      else if (ds === "SERVICE REQUIRED") service += 1;
      else if (ds === "EXPIRED") expired += 1;
    }
    return {
      total: extinguishers.length,
      good,
      service,
      expired,
    };
  }, [extinguishers]);

  const filteredExtinguishers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return extinguishers.filter((ext) => {
      const ds = getDisplayStatus(ext);
      const matchesFilter = filterStatus === "ALL" || ds === filterStatus;
      const matchesSearch =
        !q ||
        ext.serialNumber.toLowerCase().includes(q) ||
        ext.locationZone.toLowerCase().includes(q) ||
        ext.type.toLowerCase().includes(q);
      return matchesFilter && matchesSearch;
    });
  }, [extinguishers, searchTerm, filterStatus]);

  const selectedExt = selectedExtId
    ? extinguishers.find((e) => e.id === selectedExtId) || null
    : null;

  const openDetails = (ext: Extinguisher) => {
    setSelectedExtId(ext.id);
    setEditStatus(ext.status);
    setEditInspector(ext.lastInspectedBy || "");
    setEditInspectionDate(ext.lastInspectionDate || "");
    setEditRemarks(ext.remarks || "");
  };

  const handleSaveDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExt) return;
    setExtinguishers((prev) =>
      prev.map((item) =>
        item.id === selectedExt.id
          ? {
              ...item,
              status: editStatus,
              lastInspectedBy: editInspector.trim(),
              lastInspectionDate: editInspectionDate.trim(),
              remarks: editRemarks.trim(),
            }
          : item
      )
    );
    setSelectedExtId(null);
  };

  const resetAddForm = () => {
    setSerialNumber("");
    setType("Class B (CO2)");
    setLocationZone(zones[0]?.name || "");
    setPressureBar("");
    setExpiryDate("");
    setNewStatus("OPTIMAL");
    setInspectorName("");
    setNewRemarks("");
    setFormError(null);
  };

  const openAddModal = () => {
    setFormError(null);
    setSuccessMessage(null);
    setIsAddingNew(true);
  };

  const closeAddModal = () => {
    setIsAddingNew(false);
    resetAddForm();
  };

  const handleAddExtinguisher = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = serialNumber.trim();
    const cleanLocation = locationZone.trim();
    const cleanExpiry = expiryDate.trim();
    const cleanInspector = inspectorName.trim();
    const cleanRemarks = newRemarks.trim();

    if (!cleanId) {
      setFormError("Equipment ID / Serial Number is required.");
      return;
    }
    if (
      extinguishers.some(
        (ext) => ext.serialNumber.trim().toLowerCase() === cleanId.toLowerCase()
      )
    ) {
      setFormError(`An extinguisher with Equipment ID "${cleanId}" already exists.`);
      return;
    }
    if (!cleanLocation) {
      setFormError("Location is required.");
      return;
    }
    if (!cleanExpiry) {
      setFormError("Expiry Date is required.");
      return;
    }

    let parsedPressure = 0;
    if (pressureBar.trim() !== "") {
      const p = Number(pressureBar);
      if (!Number.isFinite(p) || p < 0) {
        setFormError("Pressure must be a valid non-negative number.");
        return;
      }
      parsedPressure = p;
    }

    const todayIso = new Date().toISOString().split("T")[0];
    const newExt: Extinguisher = {
      id: `ext-${Date.now()}`,
      serialNumber: cleanId,
      type,
      locationZone: cleanLocation,
      weightKg: 0,
      pressureBar: parsedPressure,
      expiryDate: cleanExpiry,
      status: newStatus,
      lastInspectedBy: cleanInspector,
      // Record today's inspection date when an operator marks status explicitly
      lastInspectionDate: cleanInspector || newStatus === "OPTIMAL" ? todayIso : "",
      remarks: cleanRemarks,
    };

    setExtinguishers((prev) => [newExt, ...prev]);
    setIsAddingNew(false);
    resetAddForm();
    setSuccessMessage(`Extinguisher "${cleanId}" was added to the inventory.`);
  };

  const updateChecklistChoice = (id: string, choice: ChecklistChoice) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, choice } : item))
    );
  };

  const updateChecklistRemark = (id: string, remark: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, remark } : item))
    );
  };

  const handleGenerateAuditReport = () => {
    const failed = checklist.filter((c) => c.choice === "Fail");
    const lines: string[] = [
      `Total fire extinguishers recorded: ${counts.total}.`,
      `${counts.good} extinguisher${counts.good === 1 ? " is" : "s are"} currently marked in good condition.`,
      `${counts.service} extinguisher${counts.service === 1 ? " requires" : "s require"} service or maintenance.`,
      `${counts.expired} extinguisher${counts.expired === 1 ? " has" : "s have"} expired and ${counts.expired === 1 ? "requires" : "require"} replacement or servicing according to applicable requirements.`,
    ];

    const actions: string[] = [];
    for (const ext of extinguishers) {
      const ds = getDisplayStatus(ext);
      if (ds === "EXPIRED") {
        actions.push(
          `Replace or service expired extinguisher ${ext.serialNumber} (${ext.locationZone}).`
        );
      } else if (ds === "SERVICE REQUIRED") {
        actions.push(
          `Schedule maintenance for extinguisher ${ext.serialNumber} (${ext.locationZone}).`
        );
      }
    }
    for (const item of failed) {
      actions.push(
        `Correct failed checklist item: "${item.question}"${
          item.remark.trim() ? ` — Remark: ${item.remark.trim()}` : ""
        }`
      );
    }
    if (actions.length === 0) {
      actions.push(
        "No immediate corrective actions are flagged from current records or checklist items. Continue routine scheduled inspections."
      );
    }

    setAuditReport({
      generatedAt: new Date().toLocaleString(),
      inspector: checklistInspector.trim() || "Not Recorded",
      lines,
      failedItems: failed.map(
        (f) => `${f.question}${f.remark.trim() ? ` (${f.remark.trim()})` : ""}`
      ),
      actions,
    });
  };

  return (
    <div className="space-y-6">
      {/* 1. Page Heading */}
      <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-red-500 shrink-0" />
            <h2 className="text-lg font-bold text-white tracking-tight font-sans">
              Fire Safety Equipment &amp; NFPA Compliance
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            Monitor fire extinguishers, track maintenance, and manage safety inspections.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 font-mono text-xs">
          <button
            type="button"
            onClick={handleGenerateAuditReport}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded border border-red-500 shadow flex items-center gap-1.5 uppercase tracking-wider transition"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>GENERATE SAFETY AUDIT REPORT</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="px-3.5 py-2 bg-[#11141b] hover:bg-slate-800 text-slate-100 font-semibold rounded border border-slate-700 flex items-center gap-1.5 transition"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-400" />
            <span>Add Extinguisher</span>
          </button>
        </div>
      </div>

      {/* Success Feedback Banner */}
      {successMessage && (
        <div
          role="status"
          className="bg-emerald-950/50 border border-emerald-700/70 text-emerald-200 rounded-lg px-4 py-3 text-xs flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successMessage}</span>
          </span>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="text-emerald-300 hover:text-white"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2. Simple Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-4 shadow-lg space-y-1">
          <p className="text-[10px] font-mono uppercase tracking-widest text-slate-500 font-bold">
            Total Extinguishers
          </p>
          <p className="text-2xl font-mono font-bold text-white tabular-nums">
            {counts.total}
          </p>
        </div>

        <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-4 shadow-lg space-y-1">
          <p className="text-[10px] font-mono uppercase tracking-widest text-slate-500 font-bold">
            In Good Condition
          </p>
          <p className="text-2xl font-mono font-bold text-emerald-400 tabular-nums">
            {counts.good}
          </p>
        </div>

        <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-4 shadow-lg space-y-1">
          <p className="text-[10px] font-mono uppercase tracking-widest text-slate-500 font-bold">
            Service Required
          </p>
          <p className="text-2xl font-mono font-bold text-amber-300 tabular-nums">
            {counts.service}
          </p>
        </div>

        <div className="bg-[#0e1117] border border-slate-800 rounded-lg p-4 shadow-lg space-y-1">
          <p className="text-[10px] font-mono uppercase tracking-widest text-slate-500 font-bold">
            Expired
          </p>
          <p
            className={`text-2xl font-mono font-bold tabular-nums ${
              counts.expired > 0 ? "text-red-400" : "text-white"
            }`}
          >
            {counts.expired}
          </p>
        </div>
      </section>

      {/* Generated Safety Audit Report */}
      {auditReport && (
        <section className="bg-[#0e1117] border border-slate-700 rounded-lg p-5 shadow-lg space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2 font-sans">
                <FileText className="w-4 h-4 text-red-500" />
                Safety Audit Report
              </h3>
              <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                Date: {auditReport.generatedAt} · Inspector: {auditReport.inspector}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAuditReport(null)}
              className="p-1 text-slate-400 hover:text-white rounded border border-slate-800 bg-[#11141b]"
              aria-label="Close audit report"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded bg-[#11141b] border border-slate-800 space-y-2">
              <h4 className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold">
                Equipment Summary
              </h4>
              <ul className="space-y-1.5 text-slate-200 leading-relaxed">
                {auditReport.lines.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
              {auditReport.failedItems.length > 0 && (
                <div className="pt-2 border-t border-slate-800 space-y-1">
                  <span className="text-[10px] font-mono uppercase text-red-400 font-bold block">
                    Failed Inspection Items ({auditReport.failedItems.length})
                  </span>
                  <ul className="space-y-1 text-red-200">
                    {auditReport.failedItems.map((fi, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                        <span>{fi}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="p-3.5 rounded bg-[#11141b] border border-slate-800 space-y-2">
              <h4 className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold">
                Recommended Corrective Actions
              </h4>
              <ul className="space-y-1.5 text-slate-200 leading-relaxed">
                {auditReport.actions.map((act, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{act}</span>
                  </li>
                ))}
              </ul>
              <p className="text-[10px] font-mono text-slate-500 pt-2 border-t border-slate-800">
                Note: This internal summary reflects recorded data only and does not certify official NFPA or OSHA compliance.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Add Extinguisher Modal */}
      {isAddingNew && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-ext-modal-title"
        >
          <form
            onSubmit={handleAddExtinguisher}
            noValidate
            className="bg-[#0e1117] border border-slate-700 rounded-xl max-w-xl w-full p-5 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h3
                  id="add-ext-modal-title"
                  className="text-sm font-bold text-white font-sans"
                >
                  Add Fire Extinguisher
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Enter equipment details to add a new record to the inventory.
                </p>
              </div>
              <button
                type="button"
                onClick={closeAddModal}
                className="p-1 text-slate-400 hover:text-white rounded bg-slate-900 border border-slate-700"
                aria-label="Close Add Extinguisher modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-950/60 border border-red-700/70 text-red-200 flex items-start gap-2 text-xs"
              >
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
              <div>
                <label className="block text-[10px] text-slate-400 uppercase mb-1">
                  Equipment ID / Serial No. *
                </label>
                <input
                  type="text"
                  value={serialNumber}
                  onChange={(e) => {
                    setSerialNumber(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="e.g., FS-ABC-2001"
                  className="w-full bg-[#11141b] border border-slate-700 rounded px-3 py-2 text-white focus:outline-none focus:border-red-500"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 uppercase mb-1">
                  Extinguisher Type *
                </label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as Extinguisher["type"])}
                  className="w-full bg-[#11141b] border border-slate-700 rounded px-3 py-2 text-white focus:outline-none focus:border-red-500"
                >
                  <option value="Class A (Water/Foam)">Class A (Water/Foam)</option>
                  <option value="Class B (CO2)">Class B (CO2)</option>
                  <option value="Class C (Dry Chemical)">Class C (Dry Chemical)</option>
                  <option value="Class D (Metal)">Class D (Metal)</option>
                  <option value="Class K (Kitchen)">Class K (Kitchen)</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 uppercase mb-1">
                  Location *
                </label>
                <input
                  type="text"
                  value={locationZone}
                  onChange={(e) => {
                    setLocationZone(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="e.g., Main Corridor"
                  className="w-full bg-[#11141b] border border-slate-700 rounded px-3 py-2 text-white focus:outline-none focus:border-red-500"
                />
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 uppercase mb-1">
                  Pressure (Bar, optional)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={pressureBar}
                  onChange={(e) => setPressureBar(e.target.value)}
                  placeholder="Not recorded if blank"
                  className="w-full bg-[#11141b] border border-slate-700 rounded px-3 py-2 text-white focus:outline-none focus:border-red-500"
                />
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 uppercase mb-1">
                  Expiry Date *
                </label>
                <input
                  type="date"
                  value={expiryDate}
                  onChange={(e) => {
                    setExpiryDate(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  className="w-full bg-[#11141b] border border-slate-700 rounded px-3 py-2 text-white focus:outline-none focus:border-red-500"
                />
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 uppercase mb-1">
                  Inspection Status *
                </label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as Extinguisher["status"])}
                  className="w-full bg-[#11141b] border border-slate-700 rounded px-3 py-2 text-white focus:outline-none focus:border-red-500"
                >
                  <option value="OPTIMAL">Good Condition</option>
                  <option value="NEEDS_SERVICE">Service Required</option>
                  <option value="DISCHARGED">Discharged (Service Required)</option>
                  <option value="EXPIRED">Expired</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[10px] text-slate-400 uppercase mb-1">
                  Inspector Name (optional)
                </label>
                <input
                  type="text"
                  value={inspectorName}
                  onChange={(e) => setInspectorName(e.target.value)}
                  placeholder="Not Recorded if blank"
                  className="w-full bg-[#11141b] border border-slate-700 rounded px-3 py-2 text-white focus:outline-none focus:border-red-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[10px] text-slate-400 uppercase mb-1">
                  Remarks (optional)
                </label>
                <textarea
                  rows={2}
                  value={newRemarks}
                  onChange={(e) => setNewRemarks(e.target.value)}
                  placeholder="Optional inspection or maintenance notes..."
                  className="w-full bg-[#11141b] border border-slate-700 rounded px-3 py-2 text-white focus:outline-none focus:border-red-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800 font-mono">
              <button
                type="button"
                onClick={closeAddModal}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-red-600 hover:bg-red-700 border border-red-500 text-white font-bold rounded transition"
              >
                Save Extinguisher
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 3. Fire Extinguisher Inventory */}
      <section className="bg-[#0e1117] border border-slate-800 rounded-lg shadow-lg overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search equipment ID, type, or location..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-[#11141b] border border-slate-800 rounded pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-red-500 font-mono"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(
              ["ALL", "GOOD CONDITION", "SERVICE REQUIRED", "EXPIRED", "NOT INSPECTED"] as const
            ).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setFilterStatus(status)}
                className={`px-2.5 py-1.5 rounded text-[10px] font-mono font-bold uppercase whitespace-nowrap border transition ${
                  filterStatus === status
                    ? "bg-red-600/20 text-red-300 border-red-500/70"
                    : "bg-[#11141b] text-slate-400 border-slate-800 hover:text-slate-200"
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#11141b] text-slate-400 uppercase tracking-wider text-[10px] font-mono border-b border-slate-800">
              <tr>
                <th className="px-4 py-3">Equipment ID</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">Pressure</th>
                <th className="px-4 py-3">Expiry Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredExtinguishers.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-slate-500 font-mono"
                  >
                    No extinguishers match the current search or status filter.
                  </td>
                </tr>
              ) : (
                filteredExtinguishers.map((ext) => {
                  const displayStatus = getDisplayStatus(ext);
                  return (
                    <tr
                      key={ext.id}
                      onClick={() => openDetails(ext)}
                      className="hover:bg-[#11141b]/70 cursor-pointer transition"
                    >
                      <td className="px-4 py-3 font-mono font-bold text-white whitespace-nowrap">
                        {ext.serialNumber}
                      </td>
                      <td className="px-4 py-3 text-slate-200 whitespace-nowrap">
                        {ext.type}
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        {ext.locationZone}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-300 whitespace-nowrap">
                        {ext.pressureBar > 0 ? `${ext.pressureBar} Bar` : "Not Recorded"}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-300 whitespace-nowrap">
                        {ext.expiryDate || "Not Recorded"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-block text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${getStatusBadgeClass(
                            displayStatus
                          )}`}
                        >
                          {displayStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openDetails(ext);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded text-[11px] font-mono transition"
                        >
                          <Eye className="w-3 h-3" />
                          <span>View Details</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Extinguisher Details Modal */}
      {selectedExt && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveDetails}
            className="bg-[#0e1117] border border-slate-700 rounded-xl max-w-lg w-full p-5 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-slate-500">
                  Extinguisher Details
                </span>
                <h3 className="text-base font-bold text-white font-mono">
                  {selectedExt.serialNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedExtId(null)}
                className="p-1 text-slate-400 hover:text-white rounded bg-slate-900 border border-slate-700"
                aria-label="Close details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <dl className="grid grid-cols-2 gap-2.5 font-mono">
              <div className="p-2.5 rounded bg-[#11141b] border border-slate-800">
                <dt className="text-[10px] text-slate-500 uppercase">Type</dt>
                <dd className="text-slate-100 mt-0.5">{selectedExt.type}</dd>
              </div>
              <div className="p-2.5 rounded bg-[#11141b] border border-slate-800">
                <dt className="text-[10px] text-slate-500 uppercase">Location</dt>
                <dd className="text-slate-100 mt-0.5">{selectedExt.locationZone}</dd>
              </div>
              <div className="p-2.5 rounded bg-[#11141b] border border-slate-800">
                <dt className="text-[10px] text-slate-500 uppercase">Pressure</dt>
                <dd className="text-slate-100 mt-0.5">
                  {selectedExt.pressureBar > 0
                    ? `${selectedExt.pressureBar} Bar`
                    : "Not Recorded"}
                </dd>
                <dd className="text-[9px] text-slate-500 mt-0.5">
                  Verify against manufacturer range
                </dd>
              </div>
              <div className="p-2.5 rounded bg-[#11141b] border border-slate-800">
                <dt className="text-[10px] text-slate-500 uppercase">Expiry Date</dt>
                <dd className="text-slate-100 mt-0.5">
                  {selectedExt.expiryDate || "Not Recorded"}
                </dd>
              </div>
            </dl>

            <div className="space-y-3 pt-2 border-t border-slate-800 font-mono">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] text-slate-400 uppercase mb-1">
                    Condition Status
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as Extinguisher["status"])}
                    className="w-full bg-[#11141b] border border-slate-700 rounded px-2.5 py-2 text-white focus:outline-none focus:border-red-500"
                  >
                    <option value="OPTIMAL">Good Condition</option>
                    <option value="NEEDS_SERVICE">Service Required</option>
                    <option value="DISCHARGED">Discharged (Service Required)</option>
                    <option value="EXPIRED">Expired</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 uppercase mb-1">
                    Last Inspection Date
                  </label>
                  <input
                    type="date"
                    value={editInspectionDate}
                    onChange={(e) => setEditInspectionDate(e.target.value)}
                    className="w-full bg-[#11141b] border border-slate-700 rounded px-2.5 py-2 text-white focus:outline-none focus:border-red-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 uppercase mb-1">
                  Inspector Name
                </label>
                <input
                  type="text"
                  value={editInspector}
                  onChange={(e) => setEditInspector(e.target.value)}
                  placeholder="Not Recorded"
                  className="w-full bg-[#11141b] border border-slate-700 rounded px-2.5 py-2 text-white focus:outline-none focus:border-red-500"
                />
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 uppercase mb-1">
                  Maintenance Remarks
                </label>
                <textarea
                  rows={2}
                  value={editRemarks}
                  onChange={(e) => setEditRemarks(e.target.value)}
                  placeholder="Add short maintenance notes..."
                  className="w-full bg-[#11141b] border border-slate-700 rounded px-2.5 py-2 text-white focus:outline-none focus:border-red-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedExtId(null)}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded font-mono"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded font-mono"
              >
                Save Update
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 5. Simple Safety Inspection Checklist */}
      <section className="bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-xs font-mono uppercase tracking-widest text-slate-300 font-bold flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-emerald-400" />
              Safety Inspection Checklist
            </h3>
            <p className="text-[11px] text-slate-500 font-mono mt-0.5">
              Record visual checks manually. Items default to Not Checked.
            </p>
          </div>
          <input
            type="text"
            value={checklistInspector}
            onChange={(e) => setChecklistInspector(e.target.value)}
            placeholder="Inspector name (optional)"
            className="bg-[#11141b] border border-slate-800 rounded px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-red-500 font-mono sm:w-56"
          />
        </div>

        <div className="space-y-2.5">
          {checklist.map((item, idx) => (
            <div
              key={item.id}
              className="p-3 rounded-lg bg-[#11141b] border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-start gap-2 min-w-0">
                <span className="font-mono text-slate-500 shrink-0">{idx + 1}.</span>
                <span className="text-slate-100 font-medium">{item.question}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {(["Pass", "Fail", "Not Checked"] as ChecklistChoice[]).map((choice) => {
                  const active = item.choice === choice;
                  const cls =
                    choice === "Pass"
                      ? active
                        ? "bg-emerald-700 text-white border-emerald-500"
                        : "bg-slate-900 text-slate-400 border-slate-700 hover:text-emerald-300"
                      : choice === "Fail"
                      ? active
                        ? "bg-red-700 text-white border-red-500"
                        : "bg-slate-900 text-slate-400 border-slate-700 hover:text-red-300"
                      : active
                      ? "bg-slate-700 text-white border-slate-500"
                      : "bg-slate-900 text-slate-400 border-slate-700 hover:text-slate-200";
                  return (
                    <button
                      key={choice}
                      type="button"
                      onClick={() => updateChecklistChoice(item.id, choice)}
                      className={`px-2.5 py-1 rounded border text-[11px] font-mono font-semibold transition ${cls}`}
                    >
                      {choice}
                    </button>
                  );
                })}

                <input
                  type="text"
                  value={item.remark}
                  onChange={(e) => updateChecklistRemark(item.id, e.target.value)}
                  placeholder="Short remark..."
                  className="bg-slate-950 border border-slate-800 rounded px-2.5 py-1 text-[11px] text-slate-200 placeholder-slate-600 focus:outline-none focus:border-slate-600 font-mono w-44"
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 6. Applicable Safety Standards (Compact Supporting Reference) */}
      <section className="bg-[#0e1117] border border-slate-800 rounded-lg p-5 shadow-lg space-y-3">
        <h3 className="text-xs font-mono uppercase tracking-widest text-slate-300 font-bold flex items-center gap-2 border-b border-slate-800 pb-2.5">
          <BookOpen className="w-4 h-4 text-sky-400" />
          Applicable Safety Standards
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded bg-[#11141b] border border-slate-800 space-y-1">
            <p className="font-mono font-bold text-white">NFPA 10 — Portable Fire Extinguishers</p>
            <p className="text-slate-400 leading-relaxed">
              Covers selection, placement, inspection, maintenance, and servicing of portable fire extinguishers.
            </p>
          </div>
          <div className="p-3 rounded bg-[#11141b] border border-slate-800 space-y-1">
            <p className="font-mono font-bold text-white">OSHA 29 CFR 1910.157</p>
            <p className="text-slate-400 leading-relaxed">
              General workplace requirements for portable fire extinguishers, employee access, and annual maintenance checks.
            </p>
          </div>
        </div>
        <p className="text-[11px] font-mono text-slate-500 flex items-start gap-1.5 pt-1">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
          <span>
            Completing this checklist helps organize internal inspection records only and does not constitute official NFPA or OSHA compliance certification.
          </span>
        </p>
      </section>
    </div>
  );
};
