import React from "react";
import { NavLink } from "react-router-dom";
import {
  BarChart3,
  Bot,
  Brain,
  CalendarDays,
  Clapperboard,
  FolderKanban,
  LayoutDashboard,
  Mic,
  RefreshCw,
  ScrollText,
  Share2,
  Users,
} from "lucide-react";
import type { DashboardSection } from "../types/studio";

interface DashboardShellProps {
  onRefresh: () => void;
  refreshing: boolean;
  serverHealthy: boolean;
  projectCount: number;
  audioCount: number;
  ruleCount: number;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: DashboardSection;
  to: string;
  label: string;
  khmer: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "overview", to: "/", label: "Dashboard", khmer: "ទិដ្ឋភាពទូទៅ", icon: LayoutDashboard },
  { id: "accounts", to: "/accounts", label: "Accounts", khmer: "គណនី & ផេកទាំងអស់", icon: Users },
  { id: "publish", to: "/publish", label: "Publishing Center", khmer: "ផុសច្រើនផេកព្រមគ្នា", icon: Share2 },
  { id: "calendar", to: "/calendar", label: "Calendar", khmer: "ប្រតិទិនផុស", icon: CalendarDays },
  { id: "automation", to: "/automation", label: "Automation", khmer: "ស្វ័យប្រវត្តិ & AI", icon: Bot },
  { id: "analytics", to: "/analytics", label: "Analytics", khmer: "ស្ថិតិ & លទ្ធផល", icon: BarChart3 },
  { id: "logs", to: "/logs", label: "Audit Logs", khmer: "កំណត់ត្រា SQLite", icon: ScrollText },
  { id: "video", to: "/video", label: "Video Studio", khmer: "បង្កើតវីដេអូ 10 Styles", icon: Clapperboard },
  { id: "voice", to: "/voice", label: "Voice Studio", khmer: "សំឡេង Khmer TTS", icon: Mic },
  { id: "projects", to: "/projects", label: "Projects", khmer: "គម្រោង & MP4", icon: FolderKanban },
  { id: "memory", to: "/memory", label: "Memory Rules", khmer: "ច្បាប់ស្វ័យប្រវត្តិ", icon: Brain },
];

export const DashboardShell: React.FC<DashboardShellProps> = ({
  onRefresh,
  refreshing,
  serverHealthy,
  projectCount,
  audioCount,
  ruleCount,
  children,
}) => {
  const getBadge = (id: DashboardSection): number | null => {
    if (id === "projects") {
      return projectCount;
    } else if (id === "voice") {
      return audioCount;
    } else if (id === "memory") {
      return ruleCount;
    } else {
      return null;
    }
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#F7F7F5] text-[#14171F]">
      <aside className="w-full md:w-52 shrink-0 bg-white border-b md:border-b-0 md:border-r border-[#E5E7EB] flex flex-col">
        <div className="px-3.5 py-2.5 border-b border-[#E5E7EB] flex items-center justify-between">
          <div>
            <h1 className="text-xs font-semibold tracking-tight text-[#14171F]">
              Khmer Video Studio
            </h1>
            <p className="text-[11px] text-[#6B7280] mt-0.5">
              TTS & 10-Style Renderer
            </p>
          </div>
          <span
            title={serverHealthy ? "Backend online (:8787)" : "Backend offline"}
            className={`h-2 w-2 rounded-full ${
              serverHealthy ? "bg-[#22C55E]" : "bg-[#EF4444]"
            }`}
          />
        </div>

        <nav className="p-2 flex md:flex-col gap-0.5 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const badge = getBadge(item.id);
            return (
              <NavLink
                key={item.id}
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }) => {
                  const base =
                    "flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[4px] text-left text-xs transition-colors whitespace-nowrap";
                  if (isActive) {
                    return `${base} bg-[#EFF6FF] text-[#1D4ED8] font-medium`;
                  } else {
                    return `${base} text-[#374151] hover:bg-[#F3F4F6]`;
                  }
                }}
              >
                <span className="flex items-center gap-2">
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    <span className="block leading-tight">{item.label}</span>
                    <span className="block text-[10px] text-[#6B7280] font-normal">
                      {item.khmer}
                    </span>
                  </span>
                </span>
                {badge !== null && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-[3px] bg-[#F3F4F6] text-[#4B5563]">
                    {badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="mt-auto hidden md:block p-2.5 border-t border-[#E5E7EB]">
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[4px] border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-[#374151] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Sync Studio Data
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 w-full p-3 md:p-4">
        {children}
      </main>
    </div>
  );
};
