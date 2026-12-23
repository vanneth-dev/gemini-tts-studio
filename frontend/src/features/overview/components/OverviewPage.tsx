import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Bot,
  CalendarDays,
  CheckCircle2,
  Clapperboard,
  Clock,
  ExternalLink,
  Film,
  Loader2,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import { PlatformIcon } from "../../../shared/components/PlatformIcon";
import {
  formatBytes,
  type AudioFileItem,
  type StudioConfig,
  type StudioMemory,
  type StudioProject,
} from "../../../shared/types/studio";
import {
  listFacebookScheduledPostsWithMeta,
  type FacebookScheduledPost,
} from "../../facebook/api";
import {
  listYouTubeScheduledVideosWithMeta,
  type YouTubeVideoItem,
} from "../../youtube/api";
import {
  checkDestination,
  getAutomationState,
  getDashboardSummary,
  listCampaigns,
  listDestinations,
  type AutomationConfig,
  type AutomationRun,
  type DashboardSummary,
  type PublishCampaign,
  type SocialDestination,
  type SocialPlatform,
} from "../../hub/api";

interface OverviewPageProps {
  config: StudioConfig | null;
  projects: StudioProject[];
  files: AudioFileItem[];
  memory: StudioMemory | null;
}

interface UpcomingItem {
  id: string;
  title: string;
  isoTime: string;
  sortMs: number;
  platforms: Array<{ platform: SocialPlatform; accountName: string }>;
  status: "scheduled" | "pending_approval" | "failed" | "published";
  thumbnailUrl?: string;
  externalUrl?: string;
}

function getICTDateKey(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Phnom_Penh" });
}

function formatICTDateTime(iso?: string): { date: string; time: string } {
  if (!iso) return { date: "Immediate", time: "" };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: iso, time: "" };
  const todayKey = getICTDateKey();
  const itemKey = getICTDateKey(iso);
  const date =
    itemKey === todayKey
      ? "Today"
      : d.toLocaleDateString("en-US", {
          timeZone: "Asia/Phnom_Penh",
          weekday: "short",
          month: "short",
          day: "numeric",
        });
  const time = d.toLocaleTimeString("en-US", {
    timeZone: "Asia/Phnom_Penh",
    hour: "2-digit",
    minute: "2-digit",
  });
  return { date, time };
}

function formatRelativeDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    timeZone: "Asia/Phnom_Penh",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function toMs(iso?: string): number {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

const STATUS_BADGE: Record<
  UpcomingItem["status"],
  { label: string; className: string }
> = {
  scheduled: {
    label: "Scheduled",
    className: "bg-[#EFF6FF] text-[#1D4ED8]",
  },
  pending_approval: {
    label: "Pending Approval",
    className: "bg-[#FEFCE8] text-[#A16207]",
  },
  failed: {
    label: "Failed",
    className: "bg-[#FEF2F2] text-[#B91C1C]",
  },
  published: {
    label: "Published",
    className: "bg-[#F0FDF4] text-[#15803D]",
  },
};

const ACCOUNT_STATUS_META: Record<
  string,
  { label: string; dot: string; text: string }
> = {
  connected: { label: "Connected", dot: "bg-[#16A34A]", text: "text-[#15803D]" },
  unverified: { label: "Unverified", dot: "bg-[#D97706]", text: "text-[#B45309]" },
  needs_reconnect: {
    label: "Reconnect",
    dot: "bg-[#DC2626]",
    text: "text-[#B91C1C]",
  },
  error: { label: "Error", dot: "bg-[#DC2626]", text: "text-[#B91C1C]" },
};

const PRESET_LABELS: Record<string, string> = {
  one_per_day: "1 Video / Day (19:30 ICT)",
  two_per_day: "2 Videos / Day (12:00 & 19:30 ICT)",
  weekdays_only: "Weekdays Only (Mon–Fri)",
  weekends_only: "Weekends Only (Sat–Sun)",
  manual_approval: "Manual Approval Queue",
  full_auto: "Full Auto Publishing",
};

export const OverviewPage: React.FC<OverviewPageProps> = ({
  config,
  projects,
  files,
  memory,
}) => {
  const navigate = useNavigate();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [destinations, setDestinations] = useState<SocialDestination[]>([]);
  const [campaigns, setCampaigns] = useState<PublishCampaign[]>([]);
  const [ytVideos, setYtVideos] = useState<YouTubeVideoItem[]>([]);
  const [fbPosts, setFbPosts] = useState<FacebookScheduledPost[]>([]);
  const [autoConfig, setAutoConfig] = useState<AutomationConfig | null>(null);
  const [runs, setRuns] = useState<AutomationRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checkingId, setCheckingId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        summaryRes,
        destList,
        campaignList,
        autoState,
        ytRes,
        fbRes,
      ] = await Promise.all([
        getDashboardSummary(),
        listDestinations(),
        listCampaigns(),
        getAutomationState(),
        listYouTubeScheduledVideosWithMeta(undefined, false).catch(() => ({
          videos: [] as YouTubeVideoItem[],
        })),
        listFacebookScheduledPostsWithMeta(undefined, false).catch(() => ({
          posts: [] as FacebookScheduledPost[],
        })),
      ]);
      setSummary(summaryRes);
      setDestinations(destList);
      setCampaigns(campaignList);
      setAutoConfig(autoState.config);
      setRuns(autoState.runs ?? []);
      setYtVideos(ytRes.videos ?? []);
      setFbPosts(fbRes.posts ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load dashboard data.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleVerifyAccount = async (id: string) => {
    setCheckingId(id);
    try {
      const res = await checkDestination(id);
      setDestinations((prev) =>
        prev.map((d) => (d.id === id ? res.destination : d)),
      );
    } catch {
      // Errors are reflected in destination status after refresh
      void loadDashboard();
    } finally {
      setCheckingId(null);
    }
  };

  const todayKey = useMemo(() => getICTDateKey(), []);
  const projectBySlug = useMemo(() => {
    const map = new Map<string, StudioProject>();
    for (const p of projects) map.set(p.slug, p);
    return map;
  }, [projects]);

  // Unified timeline stats for Today (Asia/Phnom_Penh)
  const { todayStats, upcomingItems } = useMemo(() => {
    const generatedToday = projects.filter(
      (p) =>
        p.hasVideo &&
        (getICTDateKey(p.createdAt) === todayKey ||
          getICTDateKey(p.updatedAt) === todayKey),
    ).length;

    let scheduledToday = 0;
    let publishedToday = 0;
    let failedToday = 0;
    const seenRemote = new Set<string>();
    const upcoming: UpcomingItem[] = [];
    const nowMs = Date.now();

    for (const c of campaigns) {
      const iso = c.scheduledAt || c.createdAt;
      const dayKey = getICTDateKey(iso);
      const hasFailed = c.jobs.some((j) => j.status === "failed");
      const allPublished =
        c.jobs.length > 0 && c.jobs.every((j) => j.status === "published");
      const isPendingApproval = c.approvalStatus === "pending_approval";
      const isCanceled = c.status === "canceled";

      for (const j of c.jobs) {
        if (j.remotePostId) seenRemote.add(`${j.platform}:${j.remotePostId}`);
        if (j.status === "published" && getICTDateKey(j.publishedAt || j.updatedAt) === todayKey) {
          publishedToday += 1;
        }
        if (j.status === "failed" && getICTDateKey(j.updatedAt || j.createdAt) === todayKey) {
          failedToday += 1;
        }
      }

      if (!isCanceled && !allPublished && dayKey === todayKey) {
        scheduledToday += 1;
      }

      if (!isCanceled && !allPublished) {
        const proj = projectBySlug.get(c.projectSlug);
        upcoming.push({
          id: `cmp:${c.id}`,
          title: c.title || c.projectSlug,
          isoTime: iso,
          sortMs: toMs(iso),
          platforms: c.jobs.map((j) => ({
            platform: j.platform,
            accountName: j.destinationName,
          })),
          status: hasFailed
            ? "failed"
            : isPendingApproval
              ? "pending_approval"
              : "scheduled",
          thumbnailUrl: proj?.hasThumbnail ? proj.thumbnailUrl : undefined,
        });
      }
    }

    for (const v of ytVideos) {
      if (seenRemote.has(`youtube:${v.id}`)) continue;
      const iso = v.publishAt || v.publishedAt || "";
      if (!iso) continue;
      const isScheduled = Boolean(v.publishAt) && toMs(v.publishAt) > nowMs;
      if (isScheduled) {
        if (getICTDateKey(iso) === todayKey) scheduledToday += 1;
        upcoming.push({
          id: `yt:${v.id}`,
          title: v.title,
          isoTime: iso,
          sortMs: toMs(iso),
          platforms: [
            {
              platform: "youtube",
              accountName: v.channelTitle || "YouTube Channel",
            },
          ],
          status: "scheduled",
          thumbnailUrl: v.thumbnailUrl,
          externalUrl: v.watchUrl,
        });
      } else if (getICTDateKey(iso) === todayKey) {
        publishedToday += 1;
      }
    }

    for (const p of fbPosts) {
      if (seenRemote.has(`facebook:${p.id}`)) continue;
      const iso = p.scheduled_publish_time
        ? new Date(p.scheduled_publish_time * 1000).toISOString()
        : p.created_time || "";
      if (!iso) continue;
      const isScheduled =
        Boolean(p.scheduled_publish_time) &&
        p.scheduled_publish_time! * 1000 > nowMs;
      if (isScheduled) {
        if (getICTDateKey(iso) === todayKey) scheduledToday += 1;
        upcoming.push({
          id: `fb:${p.id}`,
          title: p.message || `Facebook Post (${p.id})`,
          isoTime: iso,
          sortMs: toMs(iso),
          platforms: [{ platform: "facebook", accountName: "Facebook Page" }],
          status: "scheduled",
          thumbnailUrl: p.full_picture,
          externalUrl: p.permalink_url,
        });
      } else if (getICTDateKey(iso) === todayKey) {
        publishedToday += 1;
      }
    }

    upcoming.sort((a, b) => a.sortMs - b.sortMs);

    return {
      todayStats: {
        generatedToday,
        scheduledToday,
        publishedToday,
        failedToday,
      },
      upcomingItems: upcoming.slice(0, 6),
    };
  }, [projects, campaigns, ytVideos, fbPosts, todayKey, projectBySlug]);

  const researchRuns = useMemo(
    () =>
      runs
        .filter((r) => r.runType.toLowerCase().includes("research"))
        .slice(0, 5),
    [runs],
  );

  const renderedVideos = useMemo(
    () => projects.filter((p) => p.hasVideo),
    [projects],
  );
  const activeRules = (memory?.learnedRules ?? []).filter((r) => r.enabled).length;
  const totalFailed = summary?.failedJobs ?? 0;

  const todayFormatted = useMemo(
    () =>
      new Date().toLocaleDateString("en-US", {
        timeZone: "Asia/Phnom_Penh",
        weekday: "long",
        month: "short",
        day: "numeric",
      }),
    [],
  );

  return (
    <div className="space-y-6">
      {/* Top Header & Quick Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-[#E5E7EB] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#5B6270]">
            <span>{todayFormatted} · ICT</span>
            <span className="text-[#D1D5DB]">•</span>
            <button
              type="button"
              onClick={() => navigate("/automation")}
              className="inline-flex items-center gap-1.5 font-medium text-[#374151] hover:text-[#1D4ED8] transition-colors"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  summary?.automationEnabled ? "bg-[#16A34A]" : "bg-[#D97706]"
                }`}
              />
              Automation {summary?.automationEnabled ? "Active" : "Paused"}
            </button>
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[#14171F]">
            Studio Overview
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate("/video")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#14171F] hover:bg-[#272B36] text-white text-xs font-medium transition-colors"
          >
            <Clapperboard className="h-3.5 w-3.5" />
            Generate Video
          </button>
          <button
            type="button"
            onClick={() => navigate("/research")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-[#14171F] text-xs font-medium transition-colors"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
            AI Research
          </button>
          <button
            type="button"
            onClick={() => navigate("/publish")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium transition-colors"
          >
            <Send className="h-3.5 w-3.5" />
            Publish Content
          </button>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={loading}
            title="Refresh dashboard"
            className="p-2 rounded-md border border-[#E5E7EB] bg-white hover:bg-[#F3F4F6] text-[#4B5563] transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="font-semibold underline hover:no-underline shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Today's Statistics Strip (Flat segmented metrics, no nested cards) */}
      <section className="bg-white border border-[#E5E7EB] rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[#E5E7EB]">
        <button
          type="button"
          onClick={() => navigate("/projects")}
          className="p-4 text-left hover:bg-[#FAFAF8] transition-colors group"
        >
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
            Generated Today
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-[#14171F] tabular-nums">
              {loading ? "—" : todayStats.generatedToday}
            </span>
            <span className="text-xs text-[#6B7280]">
              / {renderedVideos.length} MP4s ready
            </span>
          </div>
          <div className="mt-1 text-[11px] text-[#5B6270] flex items-center justify-between">
            <span>{files.length} Khmer voice takes</span>
            <ArrowRight className="h-3 w-3 opacity-0 group-hover:opacity-100 text-[#2563EB] transition-opacity" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate("/calendar")}
          className="p-4 text-left hover:bg-[#FAFAF8] transition-colors group"
        >
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
            Scheduled Today
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-[#1D4ED8] tabular-nums">
              {loading ? "—" : todayStats.scheduledToday}
            </span>
            <span className="text-xs text-[#6B7280]">
              / {upcomingItems.length} upcoming
            </span>
          </div>
          <div className="mt-1 text-[11px] text-[#5B6270] flex items-center justify-between">
            <span>{summary?.pendingApproval ?? 0} pending approval</span>
            <ArrowRight className="h-3 w-3 opacity-0 group-hover:opacity-100 text-[#2563EB] transition-opacity" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate("/analytics")}
          className="p-4 text-left hover:bg-[#FAFAF8] transition-colors group"
        >
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
            Published Today
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tracking-tight text-[#15803D] tabular-nums">
              {loading ? "—" : todayStats.publishedToday}
            </span>
            <span className="text-xs text-[#6B7280]">
              / {summary?.publishedJobs ?? 0} total jobs
            </span>
          </div>
          <div className="mt-1 text-[11px] text-[#5B6270] flex items-center justify-between">
            <span>Across {summary?.connectedPlatforms ?? 0} platforms</span>
            <ArrowRight className="h-3 w-3 opacity-0 group-hover:opacity-100 text-[#2563EB] transition-opacity" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate("/calendar")}
          className="p-4 text-left hover:bg-[#FAFAF8] transition-colors group"
        >
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
            Failed Videos
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span
              className={`text-2xl font-semibold tracking-tight tabular-nums ${
                totalFailed > 0 ? "text-[#DC2626]" : "text-[#14171F]"
              }`}
            >
              {loading ? "—" : todayStats.failedToday}
            </span>
            <span className="text-xs text-[#6B7280]">
              / {totalFailed} total failed
            </span>
          </div>
          <div className="mt-1 text-[11px] text-[#5B6270] flex items-center justify-between">
            <span>
              {totalFailed > 0 ? "Open Calendar to retry" : "All queues healthy"}
            </span>
            <ArrowRight className="h-3 w-3 opacity-0 group-hover:opacity-100 text-[#2563EB] transition-opacity" />
          </div>
        </button>
      </section>

      {/* Main 12-column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (8 cols): Upcoming Schedule, AI Research Activity, Recent Videos */}
        <div className="lg:col-span-8 space-y-6">
          {/* Upcoming Publishing Schedule */}
          <section className="bg-white border border-[#E5E7EB] rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-[#2563EB]" />
                <h2 className="text-sm font-semibold text-[#14171F]">
                  Upcoming Publishing Schedule
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate("/calendar")}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
              >
                Full Calendar <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {loading ? (
              <div className="p-6 flex items-center justify-center gap-2 text-xs text-[#6B7280]">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading schedule...
              </div>
            ) : upcomingItems.length === 0 ? (
              <div className="px-4 py-8 text-center space-y-2">
                <p className="text-xs text-[#6B7280]">
                  No upcoming posts scheduled across YouTube, Facebook, or Multi-Platform Hub.
                </p>
                <button
                  type="button"
                  onClick={() => navigate("/publish")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-xs font-medium"
                >
                  <Send className="h-3 w-3" />
                  Schedule a Video
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#F3F4F6]">
                {upcomingItems.map((item) => {
                  const dt = formatICTDateTime(item.isoTime);
                  const badge = STATUS_BADGE[item.status];
                  return (
                    <div
                      key={item.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FAFAF8] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {item.thumbnailUrl ? (
                          <img
                            src={item.thumbnailUrl}
                            alt=""
                            className="h-10 w-10 rounded object-cover border border-[#E5E7EB] shrink-0 bg-[#14171F]"
                          />
                        ) : (
                          <div className="h-10 w-10 rounded bg-[#F3F4F6] text-[#6B7280] flex items-center justify-center shrink-0">
                            <Film className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#14171F] truncate">
                            {item.title}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#5B6270]">
                            <span className="inline-flex items-center gap-1 font-mono text-[#374151]">
                              <Clock className="h-3 w-3 text-[#9CA3AF]" />
                              {dt.date} {dt.time}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              {item.platforms.map((pl, idx) => (
                                <span
                                  key={`${pl.platform}-${idx}`}
                                  className="inline-flex items-center gap-1 text-[#4B5563]"
                                >
                                  <PlatformIcon platform={pl.platform} size={13} />
                                  <span className="truncate max-w-[130px]">
                                    {pl.accountName}
                                  </span>
                                </span>
                              ))}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        {item.externalUrl && (
                          <a
                            href={item.externalUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1 text-[#6B7280] hover:text-[#1D4ED8]"
                            title="Open on platform"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recent AI Research Activity */}
          <section className="bg-white border border-[#E5E7EB] rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#2563EB]" />
                <h2 className="text-sm font-semibold text-[#14171F]">
                  Recent AI Research Activity
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate("/research")}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
              >
                Open AI Research <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {loading ? (
              <div className="p-5 text-xs text-[#6B7280] text-center">
                Loading research history...
              </div>
            ) : researchRuns.length === 0 ? (
              <div className="px-4 py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <p className="text-xs text-[#6B7280]">
                  No Cambodia AI topic research runs yet. Generate Khmer viral hooks and optimal Phnom Penh posting slots.
                </p>
                <button
                  type="button"
                  onClick={() => navigate("/research")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-xs font-medium text-[#14171F] shrink-0"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
                  Start Research
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#F3F4F6]">
                {researchRuns.map((run) => (
                  <div
                    key={run.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-[#FAFAF8]"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#14171F] truncate">
                        {run.topic || "Cambodia Topic Research"}
                      </div>
                      <div className="text-[11px] text-[#6B7280] font-mono">
                        {formatRelativeDate(run.startedAt)} ICT
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                          run.status === "completed"
                            ? "bg-[#F0FDF4] text-[#15803D]"
                            : "bg-[#FEF2F2] text-[#B91C1C]"
                        }`}
                      >
                        {run.status}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          navigate(`/research?niche=${encodeURIComponent(run.topic)}`)
                        }
                        className="text-[11px] font-medium text-[#2563EB] hover:underline"
                      >
                        Re-run
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Recent Rendered Projects */}
          <section className="bg-white border border-[#E5E7EB] rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Film className="h-4 w-4 text-[#4B5563]" />
                <h2 className="text-sm font-semibold text-[#14171F]">
                  Recent Video Projects
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate("/projects")}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
              >
                All {projects.length} Projects <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {projects.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-[#6B7280]">
                No video projects found yet. Click <strong>Generate Video</strong> to render your first Khmer Reel.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:gap-px bg-[#F3F4F6]">
                {projects.slice(0, 4).map((project) => (
                  <div
                    key={project.slug}
                    className="bg-white p-3.5 flex items-center gap-3 hover:bg-[#FAFAF8] transition-colors"
                  >
                    {project.hasThumbnail && project.thumbnailUrl ? (
                      <img
                        src={project.thumbnailUrl}
                        alt={project.slug}
                        className="h-14 w-9 rounded object-cover bg-[#14171F] border border-[#E5E7EB] shrink-0"
                      />
                    ) : (
                      <div className="h-14 w-9 rounded bg-[#14171F] text-[#9CA3AF] flex items-center justify-center shrink-0">
                        <Film className="h-3.5 w-3.5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-[#14171F] truncate">
                        {project.name || project.slug}
                      </div>
                      <div className="text-[11px] text-[#6B7280] font-mono truncate mt-0.5">
                        {project.hasVideo
                          ? `MP4 · ${formatBytes(project.sizeBytes)}`
                          : "Draft"}
                        {project.series ? ` · ${project.series}` : ""}
                      </div>
                      <div className="flex items-center gap-3 mt-1.5 text-[11px] font-medium">
                        <button
                          type="button"
                          onClick={() => navigate(`/projects/${project.slug}`)}
                          className="text-[#374151] hover:text-[#14171F] hover:underline"
                        >
                          Open
                        </button>
                        {project.hasVideo && (
                          <button
                            type="button"
                            onClick={() => navigate("/publish")}
                            className="text-[#2563EB] hover:underline"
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
          </section>
        </div>

        {/* Right Column (4 cols): Connected Social Accounts + Automation Summary */}
        <div className="lg:col-span-4 space-y-6">
          {/* Connected Social Accounts & Channel Status */}
          <section className="bg-white border border-[#E5E7EB] rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#2563EB]" />
                <h2 className="text-sm font-semibold text-[#14171F]">
                  Connected Accounts
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate("/accounts")}
                className="text-xs font-medium text-[#2563EB] hover:underline"
              >
                Manage
              </button>
            </div>

            {loading ? (
              <div className="p-5 text-xs text-[#6B7280] text-center">
                Checking channel status...
              </div>
            ) : destinations.length === 0 ? (
              <div className="p-5 text-center space-y-2">
                <p className="text-xs text-[#6B7280]">
                  No social accounts connected yet.
                </p>
                <button
                  type="button"
                  onClick={() => navigate("/accounts")}
                  className="px-3 py-1.5 rounded-md bg-[#EFF6FF] text-[#1D4ED8] text-xs font-medium"
                >
                  Connect Account
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#F3F4F6]">
                {destinations.map((dest) => {
                  const st =
                    ACCOUNT_STATUS_META[dest.status] ??
                    ACCOUNT_STATUS_META.unverified;
                  return (
                    <div
                      key={dest.id}
                      className="px-4 py-3 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <PlatformIcon platform={dest.platform} size={18} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-medium text-[#14171F] truncate">
                              {dest.name}
                            </span>
                            {!dest.enabled && (
                              <span className="text-[10px] text-[#9CA3AF]">
                                (Off)
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-[#6B7280] truncate">
                            <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${st.dot}`} />
                            <span className={st.text}>{st.label}</span>
                            {dest.handle && (
                              <span className="truncate">· {dest.handle}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={checkingId === dest.id}
                        onClick={() => void handleVerifyAccount(dest.id)}
                        className="px-2 py-1 rounded border border-[#E5E7EB] hover:bg-[#F3F4F6] text-[11px] font-medium text-[#374151] shrink-0 disabled:opacity-50"
                      >
                        {checkingId === dest.id ? "..." : "Verify"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Automation & Studio Configuration Summary */}
          <section className="bg-white border border-[#E5E7EB] rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-[#4B5563]" />
                <h2 className="text-sm font-semibold text-[#14171F]">
                  Automation Policy
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate("/automation")}
                className="text-xs font-medium text-[#2563EB] hover:underline"
              >
                Configure
              </button>
            </div>

            <dl className="divide-y divide-[#F3F4F6] text-xs">
              <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                <dt className="text-[#6B7280]">Worker Status</dt>
                <dd className="font-medium flex items-center gap-1.5">
                  {autoConfig?.enabled ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
                      <span className="text-[#15803D]">Active (15s loop)</span>
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="h-3.5 w-3.5 text-[#D97706]" />
                      <span className="text-[#B45309]">Paused</span>
                    </>
                  )}
                </dd>
              </div>
              <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                <dt className="text-[#6B7280]">Preset</dt>
                <dd className="font-medium text-[#14171F] text-right">
                  {PRESET_LABELS[autoConfig?.preset ?? ""] ??
                    autoConfig?.preset ??
                    "—"}
                </dd>
              </div>
              <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                <dt className="text-[#6B7280]">Approval Mode</dt>
                <dd className="font-medium text-[#14171F]">
                  {autoConfig?.requireApproval ? "Manual Approval" : "Full Auto"}
                </dd>
              </div>
              <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                <dt className="text-[#6B7280]">Voices &amp; Rules</dt>
                <dd className="font-mono text-[#374151]">
                  {config?.voices.length ?? 0} voices · {activeRules} rules
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
};
