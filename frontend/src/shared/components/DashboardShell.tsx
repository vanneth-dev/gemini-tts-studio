import React, { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Bot,
  Brain,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Clapperboard,
  Clock,
  FolderKanban,
  LayoutDashboard,
  Menu,
  Mic,
  Plus,
  RefreshCw,
  ScrollText,
  Send,
  Share2,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import type { DashboardSection } from "../types/studio";
import { trackActivity } from "../../features/hub/api";

interface DashboardShellProps {
  onRefresh: () => void;
  refreshing: boolean;
  serverHealthy: boolean;
  projectCount: number;
  audioCount: number;
  ruleCount: number;
  children: React.ReactNode;
}

interface NavItem {
  id: DashboardSection;
  to: string;
  label: string;
  khmer: string;
  icon: React.ComponentType<{ className?: string }>;
}

const CORE_MMO_NAV: NavItem[] = [
  { id: "overview", to: "/", label: "MMO Hub", khmer: "ផ្ទាំងគ្រប់គ្រងរហ័ស", icon: LayoutDashboard },
  { id: "video", to: "/video", label: "Create Video", khmer: "បង្កើតវីដេអូ AI", icon: Clapperboard },
  { id: "publish", to: "/publish", label: "Publish", khmer: "ផុស & កំណត់ម៉ោង", icon: Share2 },
  { id: "calendar", to: "/calendar", label: "Calendar", khmer: "ប្រតិទិនផុស", icon: CalendarDays },
  { id: "automation", to: "/automation", label: "Autopilot", khmer: "ស្វ័យប្រវត្តិ 24/7", icon: Bot },
];

const SECONDARY_TOOLS_NAV: NavItem[] = [
  { id: "research", to: "/research", label: "AI Research", khmer: "ស្វែងរកប្រធានបទ", icon: Sparkles },
  { id: "accounts", to: "/accounts", label: "Channels", khmer: "គណនី & ផេក", icon: Users },
  { id: "projects", to: "/projects", label: "Library", khmer: "គម្រោង MP4", icon: FolderKanban },
  { id: "voice", to: "/voice", label: "Voice TTS", khmer: "សំឡេង Khmer", icon: Mic },
  { id: "analytics", to: "/analytics", label: "Analytics", khmer: "ស្ថិតិ & លទ្ធផល", icon: BarChart3 },
  { id: "logs", to: "/logs", label: "Logs & Activity", khmer: "កំណត់ត្រា & ការប្រើប្រាស់", icon: ScrollText },
  { id: "memory", to: "/memory", label: "Memory Rules", khmer: "ច្បាប់ស្វ័យប្រវត្តិ", icon: Brain },
];

const ALL_NAV_ITEMS = [...CORE_MMO_NAV, ...SECONDARY_TOOLS_NAV];

function usePhnomPenhClock(): string {
  const format = () =>
    new Date().toLocaleTimeString("en-US", {
      timeZone: "Asia/Phnom_Penh",
      hour: "2-digit",
      minute: "2-digit",
    });
  const [time, setTime] = useState(format);
  useEffect(() => {
    const id = window.setInterval(() => setTime(format()), 30000);
    return () => window.clearInterval(id);
  }, []);
  return time;
}

export const DashboardShell: React.FC<DashboardShellProps> = ({
  onRefresh,
  refreshing,
  serverHealthy,
  projectCount,
  audioCount,
  ruleCount,
  children,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const ictTime = usePhnomPenhClock();

  const isSecondaryActive = SECONDARY_TOOLS_NAV.some((item) =>
    location.pathname.startsWith(item.to),
  );
  const [toolsExpanded, setToolsExpanded] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("mmo_sidebar_tools_open");
      if (saved !== null) return saved === "1";
    } catch {
      // Ignore storage error
    }
    return isSecondaryActive;
  });

  useEffect(() => {
    if (isSecondaryActive) setToolsExpanded(true);
  }, [isSecondaryActive]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const matched =
      ALL_NAV_ITEMS.find((item) =>
        item.to === "/"
          ? location.pathname === "/"
          : location.pathname.startsWith(item.to),
      ) ?? CORE_MMO_NAV[0];
    trackActivity({
      feature: matched.id,
      eventType: "page_view",
      action: `visit:${location.pathname}${location.search}`,
      path: `${location.pathname}${location.search}`,
    });
  }, [location.pathname, location.search]);

  const toggleTools = () => {
    setToolsExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("mmo_sidebar_tools_open", next ? "1" : "0");
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const activeNav =
    ALL_NAV_ITEMS.find((item) =>
      item.to === "/"
        ? location.pathname === "/"
        : location.pathname.startsWith(item.to),
    ) ?? CORE_MMO_NAV[0];

  const getBadge = (id: DashboardSection): number | null => {
    if (id === "projects") return projectCount;
    if (id === "voice") return audioCount;
    if (id === "memory") return ruleCount;
    return null;
  };

  const renderNavItem = (item: NavItem, compact = false) => {
    const Icon = item.icon;
    const badge = getBadge(item.id);
    return (
      <NavLink
        key={item.id}
        to={item.to}
        end={item.to === "/"}
        className={({ isActive }) => {
          const base = `flex items-center justify-between gap-2 px-2.5 ${
            compact ? "py-1.5 text-[12.5px]" : "py-2 text-[13px]"
          } rounded-lg text-left transition-colors whitespace-nowrap`;
          if (isActive) {
            return `${base} bg-[#EFF6FF] text-[#1D4ED8] font-semibold`;
          }
          return `${base} text-[#374151] hover:bg-[#F3F4F6]`;
        }}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon className="h-4 w-4 shrink-0 opacity-85" />
          <span className="min-w-0">
            <span className="block leading-tight truncate">{item.label}</span>
            {!compact && (
              <span className="block text-[10.5px] text-[#6B7280] font-normal truncate mt-0.5">
                {item.khmer}
              </span>
            )}
          </span>
        </span>
        {badge !== null && (
          <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-[#F3F4F6] text-[#4B5563]">
            {badge}
          </span>
        )}
      </NavLink>
    );
  };

  const renderNavContent = () => (
    <>
      <div className="px-4 py-3.5 border-b border-[#ECEEEB] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate("/")}
          className="flex items-center gap-2.5 text-left min-w-0"
        >
          <img
            src="/favicon.svg"
            alt="Khmer MMO Studio"
            className="h-8 w-8 rounded-lg shrink-0 shadow-xs"
          />
          <div className="min-w-0">
            <div className="text-[13px] font-semibold tracking-tight text-[#14171F] truncate">
              Khmer MMO Studio
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-[#5B6270]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  serverHealthy ? "bg-[#22C55E]" : "bg-[#EF4444]"
                }`}
              />
              <span>{serverHealthy ? "Local Online" : "Offline"}</span>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="md:hidden p-1.5 rounded-md text-[#6B7280] hover:bg-[#F3F4F6]"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Streamlined 5-Tab Core MMO Workflow + Collapsible Studio Tools */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        <div className="space-y-0.5">
          <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
            Core Workflow
          </div>
          {CORE_MMO_NAV.map((item) => renderNavItem(item, false))}
        </div>

        <div className="pt-2 border-t border-[#ECEEEB] space-y-0.5">
          <button
            type="button"
            onClick={toggleTools}
            className="w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] hover:text-[#111827] rounded-md"
          >
            <span>Studio Tools ({SECONDARY_TOOLS_NAV.length})</span>
            {toolsExpanded ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>
          {toolsExpanded && (
            <div className="space-y-0.5 pt-0.5">
              {SECONDARY_TOOLS_NAV.map((item) => renderNavItem(item, true))}
            </div>
          )}
        </div>
      </nav>

      {/* Bottom Sync Footer */}
      <div className="p-3 border-t border-[#ECEEEB]">
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-md border border-[#E5E7EB] bg-[#F9FAFB] hover:bg-[#F3F4F6] text-[#374151] transition-colors disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Sync Studio Data
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F6F3] text-[#14171F]">
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden md:flex md:w-60 shrink-0 bg-white border-r border-[#E5E7EB] flex-col sticky top-0 h-screen">
        {renderNavContent()}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 max-w-[82vw] bg-white h-full flex flex-col shadow-2xl z-10">
            {renderNavContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area + Sticky Top Command Bar */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-[#E5E7EB] px-4 md:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="md:hidden p-1.5 rounded-md border border-[#E5E7EB] text-[#374151] hover:bg-[#F3F4F6]"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-[#14171F] truncate">
                  {activeNav.label}
                </span>
                <span className="hidden sm:inline text-xs text-[#6B7280] truncate">
                  · {activeNav.khmer}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              title="Cambodia Local Time (Asia/Phnom_Penh) · YouTube & Facebook scheduled posts upload natively so your Mac can sleep"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F6F6F3] border border-[#E5E7EB] text-[11px] font-mono text-[#374151]"
            >
              <Clock className="h-3 w-3 text-[#2563EB]" />
              Phnom Penh {ictTime}
            </span>

            <button
              type="button"
              onClick={() => navigate("/publish")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-xs font-semibold transition-colors"
            >
              <Send className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Publish</span>
            </button>

            <button
              type="button"
              onClick={() => navigate("/video")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#14171F] hover:bg-[#272B36] text-white text-xs font-semibold transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New Video</span>
            </button>
          </div>
        </header>

        <main className="flex-1 min-w-0 w-full px-4 py-5 md:px-6 md:py-6">
          <div className="max-w-7xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
};
