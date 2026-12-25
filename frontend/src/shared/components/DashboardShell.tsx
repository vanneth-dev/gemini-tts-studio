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
import { TopLoadingBar } from "./PageLoader";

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
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
}

const CORE_MMO_NAV: NavItem[] = [
  { id: "overview", to: "/", label: "Overview", icon: LayoutDashboard, iconColor: "text-[#4F46E5]" },
  { id: "video", to: "/video", label: "Video Studio", icon: Clapperboard, iconColor: "text-[#7C3AED]" },
  { id: "publish", to: "/publish", label: "Publish", icon: Share2, iconColor: "text-[#2563EB]" },
  { id: "calendar", to: "/calendar", label: "Calendar", icon: CalendarDays, iconColor: "text-[#0284C7]" },
  { id: "automation", to: "/automation", label: "Autopilot", icon: Bot, iconColor: "text-[#059669]" },
];

const SECONDARY_TOOLS_NAV: NavItem[] = [
  { id: "projects", to: "/projects", label: "Library", icon: FolderKanban, iconColor: "text-[#D97706]" },
  { id: "accounts", to: "/accounts", label: "Channels", icon: Users, iconColor: "text-[#0D9488]" },
  { id: "research", to: "/research", label: "AI Research", icon: Sparkles, iconColor: "text-[#C026D3]" },
  { id: "voice", to: "/voice", label: "Voice TTS", icon: Mic, iconColor: "text-[#E11D48]" },
  { id: "analytics", to: "/analytics", label: "Analytics", icon: BarChart3, iconColor: "text-[#0891B2]" },
  { id: "logs", to: "/logs", label: "Logs & Activity", icon: ScrollText, iconColor: "text-[#475569]" },
  { id: "memory", to: "/memory", label: "Memory Rules", icon: Brain, iconColor: "text-[#EA580C]" },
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
      return isSecondaryActive;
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
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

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
        return next;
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

  const renderNavItem = (item: NavItem) => {
    const Icon = item.icon;
    const badge = getBadge(item.id);
    return (
      <NavLink
        key={item.id}
        to={item.to}
        end={item.to === "/"}
        className={({ isActive }) =>
          `h-8 flex items-center justify-between gap-2 px-2.5 rounded-[3px] text-[13px] transition-colors whitespace-nowrap ${
            isActive
              ? "bg-[var(--studio-indigo-soft)] text-[var(--studio-indigo-ink)] font-semibold border border-[var(--studio-indigo-border)]"
              : "text-[var(--studio-secondary)] hover:bg-[var(--studio-surface-subtle)] hover:text-[var(--studio-ink)] border border-transparent"
          }`
        }
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon className={`h-4 w-4 shrink-0 ${item.iconColor}`} />
          <span className="truncate">{item.label}</span>
        </span>
        {badge !== null && (
          <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded-[2px] bg-[var(--studio-surface-subtle)] text-[var(--studio-muted)]">
            {badge}
          </span>
        )}
      </NavLink>
    );
  };

  const renderNavContent = () => (
    <>
      <div className="h-12 px-3.5 border-b border-[var(--studio-border)] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate("/")}
          className="flex items-center gap-2 text-left min-w-0"
        >
          <img
            src="/logo.png"
            alt="Khmer Reel Studio"
            className="h-7 w-7 rounded-[6px] shrink-0 object-cover border border-[var(--studio-border)] shadow-xs"
          />
          <div className="min-w-0">
            <div className="text-[13px] font-semibold tracking-tight text-[var(--studio-ink)] truncate">
              Khmer Reel Studio
            </div>
          </div>
        </button>

        <span
          title={serverHealthy ? "Local server online" : "Local server offline"}
          className={`hidden md:inline-block h-2 w-2 rounded-full shrink-0 ${
            serverHealthy ? "bg-[#16A34A]" : "bg-[#DC2626]"
          }`}
        />

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="md:hidden h-7 w-7 flex items-center justify-center rounded-[3px] text-[var(--studio-muted)] hover:bg-[var(--studio-surface-subtle)]"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        <div className="space-y-0.5">
          <div className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
            Workspace
          </div>
          {CORE_MMO_NAV.map((item) => renderNavItem(item))}
        </div>

        <div className="pt-3 border-t border-[var(--studio-border)] space-y-0.5">
          <button
            type="button"
            onClick={toggleTools}
            aria-expanded={toolsExpanded}
            className="w-full h-7 flex items-center justify-between px-2.5 text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)] hover:text-[var(--studio-ink)] rounded-[3px]"
          >
            <span>Tools ({SECONDARY_TOOLS_NAV.length})</span>
            {toolsExpanded ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>
          {toolsExpanded && (
            <div className="space-y-0.5 pt-0.5">
              {SECONDARY_TOOLS_NAV.map((item) => renderNavItem(item))}
            </div>
          )}
        </div>
      </nav>

      <div className="p-2.5 border-t border-[var(--studio-border)]">
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="w-full h-8 flex items-center justify-center gap-2 px-3 text-xs font-medium rounded-[3px] border border-[var(--studio-border-strong)] bg-[var(--studio-surface)] hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-ink)] transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Sync Studio Data
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex bg-[var(--studio-bg)] text-[var(--studio-ink)]">
      <a
        href="#studio-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-1.5 focus:rounded-[3px] focus:bg-[var(--studio-primary)] focus:text-white focus:text-xs"
      >
        Skip to main content
      </a>

      <aside className="hidden md:flex md:w-56 shrink-0 bg-[var(--studio-surface)] border-r border-[var(--studio-border)] flex-col sticky top-0 h-screen">
        {renderNavContent()}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-black/35"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-60 max-w-[82vw] bg-[var(--studio-surface)] border-r border-[var(--studio-border)] h-full flex flex-col z-10">
            {renderNavContent()}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="relative sticky top-0 z-30 bg-[var(--studio-surface)] border-b border-[var(--studio-border)] px-4 md:px-6 h-12 flex items-center justify-between gap-3">
          <TopLoadingBar active={refreshing} />
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="md:hidden h-8 w-8 flex items-center justify-center rounded-[3px] border border-[var(--studio-border-strong)] text-[var(--studio-ink)] hover:bg-[var(--studio-surface-subtle)]"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="text-[13px] font-semibold text-[var(--studio-ink)] truncate">
              {activeNav.label}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              title="Cambodia Local Time (Asia/Phnom_Penh)"
              className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[3px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-xs font-mono tabular-nums text-[var(--studio-secondary)]"
            >
              <Clock className="h-3.5 w-3.5 text-[var(--studio-muted)]" />
              ICT {ictTime}
            </span>

            <button
              type="button"
              onClick={() => navigate("/publish")}
              className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-[var(--studio-surface)] hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-ink)] text-xs font-medium transition-colors"
            >
              <Send className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Publish</span>
            </button>

            <button
              type="button"
              onClick={() => navigate("/video")}
              className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-xs font-medium transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New Video</span>
            </button>
          </div>
        </header>

        <main id="studio-main" className="flex-1 min-w-0 w-full px-4 py-6 md:px-6">
          <div className="max-w-7xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
};
