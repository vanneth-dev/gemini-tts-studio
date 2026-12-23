import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  Bot,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clapperboard,
  Film,
  FolderKanban,
  Mic,
  ScrollText,
  Send,
  Sparkles,
  Users,
  XCircle,
} from "lucide-react";
import {
  VIDEO_STYLES,
  formatBytes,
  type AudioFileItem,
  type StudioConfig,
  type StudioMemory,
  type StudioProject,
} from "../../../shared/types/studio";
import { getDashboardSummary, type DashboardSummary } from "../../hub/api";

interface OverviewPageProps {
  config: StudioConfig | null;
  projects: StudioProject[];
  files: AudioFileItem[];
  memory: StudioMemory | null;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  config,
  projects,
  files,
  memory,
}) => {
  const navigate = useNavigate();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);

  useEffect(() => {
    getDashboardSummary()
      .then(setSummary)
      .catch(() => null);
  }, []);

  const renderedVideos = projects.filter((p) => p.hasVideo);
  const activeRules = (memory?.learnedRules ?? []).filter((r) => r.enabled).length;

  const primaryKPIs = [
    {
      label: "Connected Pages & Channels",
      khmer: "គណនី & ផេកភ្ជាប់រួច",
      value: String(summary?.enabledDestinations ?? 0),
      sub: `${summary?.connectedPlatforms ?? 0} platforms · ${summary?.destinationGroups ?? 0} groups`,
      icon: Users,
      accent: "text-[#2563EB] bg-[#EFF6FF]",
      to: "/accounts",
    },
    {
      label: "Upcoming Scheduled",
      khmer: "វីដេអូកំណត់ម៉ោងផុស",
      value: String(summary?.upcomingScheduled ?? 0),
      sub: `${summary?.pendingApproval ?? 0} waiting approval`,
      icon: CalendarClock,
      accent: "text-[#D97706] bg-[#FEFCE8]",
      to: "/calendar",
    },
    {
      label: "Published / Failed",
      khmer: "ផុសជោគជ័យ / បរាជ័យ",
      value: `${summary?.publishedJobs ?? 0} / ${summary?.failedJobs ?? 0}`,
      sub: summary?.failedJobs ? "Click to retry failed only" : "All destinations healthy",
      icon: summary?.failedJobs ? XCircle : CheckCircle2,
      accent: summary?.failedJobs
        ? "text-[#DC2626] bg-[#FEF2F2]"
        : "text-[#16A34A] bg-[#F0FDF4]",
      to: "/publish",
    },
    {
      label: "Rendered MP4 Videos",
      khmer: "វីដេអូរួចរាល់សម្រាប់ផុស",
      value: String(renderedVideos.length),
      sub: `${projects.length} total projects · ${files.length} voice takes`,
      icon: FolderKanban,
      accent: "text-[#7C3AED] bg-[#F5F3FF]",
      to: "/projects",
    },
  ];

  const quickTools = [
    {
      title: "AI Cambodia Topic Research",
      desc: "Generate Khmer viral hooks & optimal Phnom Penh posting slots",
      icon: Sparkles,
      to: "/automation",
    },
    {
      title: "7-Day Posting Calendar",
      desc: "Review daily slots, approve queued posts & manage schedules",
      icon: CalendarDays,
      to: "/calendar",
    },
    {
      title: "Cross-Platform Analytics",
      desc: "Track views, likes, comments & reach cached in local SQLite",
      icon: BarChart3,
      to: "/analytics",
    },
    {
      title: "SQLite Audit Logs",
      desc: "Search every publish, edit, delete & API sync record",
      icon: ScrollText,
      to: "/logs",
    },
  ];

  return (
    <div className="space-y-5">
      {/* Studio Action Hero */}
      <section className="rounded-xl bg-[#14171F] text-white p-5 md:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shadow-sm">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-white/10 text-[#93C5FD]">
            <Bot className="h-3.5 w-3.5" />
            <span>
              Cambodia Automation:{" "}
              {summary?.automationEnabled ? "ACTIVE" : "PAUSED"} ·{" "}
              {summary?.automationTimezone ?? "Asia/Phnom_Penh"}
            </span>
          </div>
          <h1 className="text-lg md:text-xl font-semibold tracking-tight">
            Ready to create & publish your Khmer Reels?
          </h1>
          <p className="text-xs md:text-[13px] text-[#9CA3AF]">
            Pick multiple rendered MP4s to schedule Day 1, Day 2, Day 3 across all your Facebook Pages, YouTube Channels, Telegram, TikTok & Instagram accounts at once.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate("/publish")}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors"
          >
            <Send className="h-3.5 w-3.5" />
            Multi-Video Publish
          </button>
          <button
            type="button"
            onClick={() => navigate("/video")}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors"
          >
            <Clapperboard className="h-3.5 w-3.5" />
            Create Video
          </button>
          <button
            type="button"
            onClick={() => navigate("/accounts")}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-white/15 hover:bg-white/10 text-[#E5E7EB] text-xs font-medium transition-colors"
          >
            <Users className="h-3.5 w-3.5" />
            Accounts
          </button>
        </div>
      </section>

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {primaryKPIs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => navigate(item.to)}
              className="studio-card p-4 text-left hover:border-[#BFDBFE] transition-colors group"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-[#374151]">{item.label}</div>
                  <div className="text-[11px] text-[#9CA3AF]">{item.khmer}</div>
                </div>
                <span className={`p-2 rounded-lg ${item.accent}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="text-2xl font-bold tracking-tight text-[#14171F] mt-3 font-mono">
                {item.value}
              </div>
              <div className="text-[11px] text-[#5B6270] mt-1 flex items-center justify-between">
                <span>{item.sub}</span>
                <ArrowRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 text-[#2563EB] transition-opacity" />
              </div>
            </button>
          );
        })}
      </section>

      {/* Main Content Split: Visual Recent Projects + Quick Studio Tools */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Visual Recent Rendered Videos */}
        <div className="lg:col-span-8 studio-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#14171F]">
                Recent Video Projects
              </h2>
              <p className="text-xs text-[#6B7280]">
                {renderedVideos.length} rendered MP4s ready to publish · {config?.voices.length ?? 0} Khmer voices · {activeRules} memory rules
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/projects")}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
            >
              All Projects <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {projects.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#6B7280] border border-dashed border-[#D1D5DB] rounded-lg">
              No projects found in <code>studio/projects/</code> yet. Click <strong>New Video</strong> to render your first Khmer Reel.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {projects.slice(0, 6).map((project) => (
                <div
                  key={project.slug}
                  className="p-2.5 rounded-lg border border-[#E5E7EB] bg-[#FAFAF8] hover:bg-white hover:border-[#CBD5E1] transition-colors flex items-center gap-3"
                >
                  {project.hasThumbnail && project.thumbnailUrl ? (
                    <img
                      src={project.thumbnailUrl}
                      alt={project.slug}
                      className="h-16 w-10 object-cover rounded-md bg-[#0F1115] border border-[#D1D5DB] shrink-0"
                    />
                  ) : (
                    <div className="h-16 w-10 rounded-md bg-[#14171F] text-[#9CA3AF] flex items-center justify-center shrink-0">
                      <Film className="h-4 w-4" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5">
                      {project.series && (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded bg-[#EFF6FF] text-[#1D4ED8] shrink-0">
                          {project.series}
                        </span>
                      )}
                      <span className="text-xs font-semibold text-[#14171F] truncate">
                        {project.name || project.slug}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#6B7280] font-mono truncate">
                      {project.hasVideo ? `MP4 · ${formatBytes(project.sizeBytes)}` : "Draft"}
                      {project.hasPost ? " · post.txt" : ""}
                    </div>
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => navigate(`/projects/${project.slug}`)}
                        className="px-2 py-0.5 rounded-md border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] text-[11px] font-medium text-[#374151]"
                      >
                        Open
                      </button>
                      {project.hasVideo && (
                        <button
                          type="button"
                          onClick={() => navigate("/publish")}
                          className="px-2 py-0.5 rounded-md bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[11px] font-medium text-[#1D4ED8]"
                        >
                          Publish
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Quick Workflow Shortcuts + Studio Engines */}
        <div className="lg:col-span-4 space-y-4">
          <div className="studio-card p-4 space-y-2.5">
            <h2 className="text-sm font-semibold text-[#14171F]">Quick Shortcuts</h2>
            <div className="space-y-2">
              {quickTools.map((tool) => {
                const Icon = tool.icon;
                return (
                  <button
                    key={tool.title}
                    type="button"
                    onClick={() => navigate(tool.to)}
                    className="w-full p-2.5 rounded-lg border border-[#ECEEEB] bg-[#FAFAF8] hover:bg-[#EFF6FF]/60 hover:border-[#BFDBFE] text-left flex items-start gap-2.5 transition-colors"
                  >
                    <Icon className="h-4 w-4 text-[#2563EB] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#14171F]">
                        {tool.title}
                      </div>
                      <div className="text-[11px] text-[#6B7280] leading-snug mt-0.5">
                        {tool.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="studio-card p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[#14171F]">
                10-Style Renderer & Voice
              </h2>
              <button
                type="button"
                onClick={() => navigate("/voice")}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline"
              >
                <Mic className="h-3 w-3" /> Voice Studio
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {VIDEO_STYLES.map((style) => (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => navigate("/video")}
                  className="px-2 py-1 rounded-md bg-[#F6F6F3] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] text-[11px] font-medium text-[#374151] transition-colors"
                >
                  #{style.number} {style.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
