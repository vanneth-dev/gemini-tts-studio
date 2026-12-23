import React, { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Bot,
  Brain,
  CalendarDays,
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

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "Publish & Grow",
    items: [
      { id: "overview", to: "/", label: "Dashboard", khmer: "ទិដ្ឋភាពទូទៅ", icon: LayoutDashboard },
      { id: "calendar", to: "/calendar", label: "Calendar", khmer: "ប្រតិទិនផុស", icon: CalendarDays },
      { id: "publish", to: "/publish", label: "Publishing Center", khmer: "ផុសច្រើនផេក & វីដេអូ", icon: Share2 },
      { id: "automation", to: "/automation", label: "Automation", khmer: "គោលនយោបាយស្វ័យប្រវត្តិ", icon: Bot },
      { id: "research", to: "/research", label: "AI Research", khmer: "ស្រាវជ្រាវប្រធានបទ AI", icon: Sparkles },
      { id: "accounts", to: "/accounts", label: "Accounts", khmer: "គណនី & ផេកទាំងអស់", icon: Users },
      { id: "analytics", to: "/analytics", label: "Analytics", khmer: "ស្ថិតិ & លទ្ធផល", icon: BarChart3 },
    ],
  },
  {
    title: "Create Studio",
    items: [
      { id: "video", to: "/video", label: "Video Studio", khmer: "បង្កើតវីដេអូ 10 Styles", icon: Clapperboard },
      { id: "voice", to: "/voice", label: "Voice Studio", khmer: "សំឡេង Khmer TTS", icon: Mic },
      { id: "projects", to: "/projects", label: "Projects", khmer: "គម្រោង & MP4", icon: FolderKanban },
    ],
  },
  {
    title: "System",
    items: [
      { id: "logs", to: "/logs", label: "Audit Logs", khmer: "កំណត់ត្រា SQLite", icon: ScrollText },
      { id: "memory", to: "/memory", label: "Memory Rules", khmer: "ច្បាប់ស្វ័យប្រវត្តិ", icon: Brain },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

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

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const activeNav =
    ALL_NAV_ITEMS.find((item) =>
      item.to === "/"
        ? location.pathname === "/"
        : location.pathname.startsWith(item.to),
    ) ?? ALL_NAV_ITEMS[0];

  const getBadge = (id: DashboardSection): number | null => {
    if (id === "projects") return projectCount;
    if (id === "voice") return audioCount;
    if (id === "memory") return ruleCount;
    return null;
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
            alt="Khmer Video Studio"
            className="h-8 w-8 rounded-lg shrink-0 shadow-xs"
          />
          <div className="min-w-0">
            <div className="text-[13px] font-semibold tracking-tight text-[#14171F] truncate">
              Khmer Video Studio
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-[#5B6270]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  serverHealthy ? "bg-[#22C55E]" : "bg-[#EF4444]"
                }`}
              />
              <span>{serverHealthy ? "Studio Online" : "Backend Offline"}</span>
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

      {/* Grouped Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="space-y-0.5">
            <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
              {group.title}
            </div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const badge = getBadge(item.id);
              return (
                <NavLink
                  key={item.id}
                  to={item.to}
                  end={item.to === "/"}
                  className={({ isActive }) => {
                    const base =
                      "flex items-center justify-between gap-2 px-2.5 py-2 rounded-[6px] text-left text-[13px] transition-colors whitespace-nowrap";
                    if (isActive) {
                      return `${base} bg-[#EFF6FF] text-[#1D4ED8] font-medium`;
                    }
                    return `${base} text-[#374151] hover:bg-[#F3F4F6]`;
                  }}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 shrink-0 opacity-85" />
                    <span className="min-w-0">
                      <span className="block leading-tight truncate">{item.label}</span>
                      <span className="block text-[10.5px] text-[#6B7280] font-normal truncate mt-0.5">
                        {item.khmer}
                      </span>
                    </span>
                  </span>
                  {badge !== null && (
                    <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-[#F3F4F6] text-[#4B5563]">
                      {badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </div>
        ))}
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
              title="Cambodia Local Time (Asia/Phnom_Penh)"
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
