import React, { useState } from "react";
import {
  LayoutDashboard,
  Video,
  ScanEye,
  Navigation as NavIcon,
  ShieldCheck,
  Bot,
  Menu,
  X,
  Radio,
  Activity,
  ChevronRight
} from "lucide-react";

interface NavigationProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  unacknowledgedAlertsCount: number;
}

export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  setActiveTab,
  unacknowledgedAlertsCount,
}) => {
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const tabs = [
    {
      id: "dashboard",
      label: "Sensory Matrix & Risk",
      icon: LayoutDashboard,
      badge: unacknowledgedAlertsCount > 0 ? unacknowledgedAlertsCount : null,
      description: "Real-time telemetry & hazard index",
    },
    {
      id: "video-detector",
      label: "AI Video Fire & Smoke",
      icon: Video,
      badge: "NEW",
      description: "Upload video feeds & CCTV scan",
    },
    {
      id: "analyzer",
      label: "AI Thermal Inspector",
      icon: ScanEye,
      badge: null,
      description: "Frame snapshot & Gemini inspector",
    },
    {
      id: "evacuation",
      label: "Evacuation Egress",
      icon: NavIcon,
      badge: null,
      description: "2D map & emergency route SOPs",
    },
    {
      id: "compliance",
      label: "Extinguishers & Audit",
      icon: ShieldCheck,
      badge: null,
      description: "Equipment inventory & NFPA codes",
    },
    {
      id: "assistant",
      label: "Ignis AI Safety Assistant",
      icon: Bot,
      badge: null,
      description: "Code search & PASS guide",
    },
  ];

  return (
    <>
      {/* Mobile Top Navigation Drawer Bar */}
      <div className="lg:hidden bg-[#0e1117] border-b border-slate-800 p-3 flex items-center justify-between sticky top-16 z-30">
        <div className="flex items-center space-x-2">
          <Radio className="w-3.5 h-3.5 text-red-500 animate-pulse" />
          <span className="text-xs font-mono font-bold text-white uppercase tracking-wider">
            {tabs.find((t) => t.id === activeTab)?.label || "Navigation"}
          </span>
        </div>
        <button
          onClick={() => setIsMobileOpen(!isMobileOpen)}
          className="p-1.5 bg-[#11141b] border border-slate-800 rounded text-slate-300 hover:text-white"
        >
          {isMobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Vertical Navigation Sidebar (Desktop & Mobile Drawer) */}
      <aside
        className={`${
          isMobileOpen ? "block" : "hidden"
        } lg:block w-full lg:w-64 xl:w-72 bg-[#0e1117] border-r border-slate-800 p-4 lg:p-6 flex flex-col justify-between shrink-0 shadow-xl z-20`}
      >
        <div className="space-y-6">
          {/* Section Header */}
          <div>
            <h2 className="text-[10px] uppercase tracking-widest text-slate-500 font-bold font-mono mb-3">
              PRIMARY SYSTEM MODULES
            </h2>

            {/* Vertical Menu Links */}
            <div className="space-y-1.5">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    id={`nav-tab-${tab.id}`}
                    onClick={() => {
                      setActiveTab(tab.id);
                      setIsMobileOpen(false);
                    }}
                    className={`w-full text-left p-2.5 rounded transition flex items-center justify-between group ${
                      isActive
                        ? "bg-[#11141b] text-white border-l-4 border-l-red-500 border-t border-r border-b border-slate-800 shadow-md"
                        : "text-slate-400 hover:text-slate-200 hover:bg-[#11141b]/60 border border-transparent"
                    }`}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <div
                        className={`p-1.5 rounded ${
                          isActive
                            ? "bg-red-600/20 text-red-500 border border-red-500/40"
                            : "bg-slate-900 text-slate-500 group-hover:text-slate-300"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="truncate">
                        <div className="text-xs font-semibold tracking-wide flex items-center gap-1.5">
                          <span className={isActive ? "text-white font-bold" : "text-slate-300"}>
                            {tab.label}
                          </span>
                          {tab.badge && (
                            <span
                              className={`px-1.5 py-0.2 text-[9px] font-mono font-bold rounded-xs ${
                                tab.badge === "NEW"
                                  ? "bg-emerald-950 text-emerald-400 border border-emerald-800"
                                  : "bg-red-600 text-white animate-pulse"
                              }`}
                            >
                              {tab.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-500 truncate mt-0.5 font-mono">
                          {tab.description}
                        </p>
                      </div>
                    </div>
                    <ChevronRight
                      className={`w-3.5 h-3.5 transition ${
                        isActive ? "text-red-500 translate-x-0.5" : "text-slate-600 opacity-0 group-hover:opacity-100"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Clean System Status Card */}
          <div className="border-t border-slate-800/80 pt-4 space-y-2">
            <div className="p-3 bg-slate-900 border border-slate-800 rounded text-xs space-y-1">
              <div className="flex items-center justify-between text-slate-400 font-mono text-[10px]">
                <span>SYSTEM STATUS</span>
                <span className="text-emerald-400 font-bold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  ONLINE
                </span>
              </div>
              <p className="text-slate-300 font-semibold text-xs">AI Vision Engine Synced</p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
