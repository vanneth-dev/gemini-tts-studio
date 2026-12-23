import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Bot,
  CalendarClock,
  CheckCircle2,
  Clapperboard,
  Clock,
  ExternalLink,
  Film,
  Loader2,
  Play,
  RefreshCw,
  Send,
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
  runAutoGenNow,
  type AutoGenLiveState,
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
  status: "scheduled" | "pending_approval" | "failed";
  thumbnailUrl?: string;
  externalUrl?: string;
}

function getICTDateKey(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Phnom_Penh" });
}

function formatICTShort(iso?: string): { day: string; time: string } {
  if (!iso) return { day: "Now", time: "" };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { day: iso, time: "" };
  const todayKey = getICTDateKey();
  const itemKey = getICTDateKey(iso);
  const day =
    itemKey === todayKey
      ? "Today"
      : d.toLocaleDateString("en-US", {
          timeZone: "Asia/Phnom_Penh",
          month: "short",
          day: "numeric",
        });
  const time = d.toLocaleTimeString("en-US", {
    timeZone: "Asia/Phnom_Penh",
    hour: "2-digit",
    minute: "2-digit",
  });
  return { day, time };
}

function toMs(iso?: string): number {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

const STATUS_PILL: Record<
  UpcomingItem["status"],
  { label: string; dot: string; text: string }
> = {
  scheduled: {
    label: "Scheduled",
    dot: "bg-[#2563EB]",
    text: "text-[#1D4ED8]",
  },
  pending_approval: {
    label: "Pending",
    dot: "bg-[#D97706]",
    text: "text-[#B45309]",
  },
  failed: {
    label: "Failed",
    dot: "bg-[#DC2626]",
    text: "text-[#B91C1C]",
  },
};

const ACCOUNT_DOT: Record<string, { label: string; dot: string }> = {
  connected: { label: "Connected", dot: "bg-[#16A34A]" },
  unverified: { label: "Unverified", dot: "bg-[#D97706]" },
  needs_reconnect: { label: "Reconnect", dot: "bg-[#DC2626]" },
  error: { label: "Error", dot: "bg-[#DC2626]" },
};

export const OverviewPage: React.FC<OverviewPageProps> = ({
  projects,
  files,
}) => {
  const navigate = useNavigate();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [destinations, setDestinations] = useState<SocialDestination[]>([]);
  const [campaigns, setCampaigns] = useState<PublishCampaign[]>([]);
  const [ytVideos, setYtVideos] = useState<YouTubeVideoItem[]>([]);
  const [fbPosts, setFbPosts] = useState<FacebookScheduledPost[]>([]);
  const [autoConfig, setAutoConfig] = useState<AutomationConfig | null>(null);
  const [autoGenLive, setAutoGenLive] = useState<AutoGenLiveState | null>(null);
  const [runs, setRuns] = useState<AutomationRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [startingAutoGen, setStartingAutoGen] = useState(false);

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
      setAutoGenLive(autoState.autoGenLive ?? summaryRes.autoGenLive ?? null);
      setRuns(autoState.runs ?? []);
      setYtVideos(ytRes.videos ?? []);
      setFbPosts(fbRes.posts ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load studio overview.",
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
      void loadDashboard();
    } finally {
      setCheckingId(null);
    }
  };

  const handleQuickAutoGen = async () => {
    if (startingAutoGen || autoGenLive?.running) return;
    setStartingAutoGen(true);
    setError(null);
    try {
      const res = await runAutoGenNow();
      setAutoGenLive(res.live);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not start auto video generation.",
      );
    } finally {
      setStartingAutoGen(false);
    }
  };

  const todayKey = useMemo(() => getICTDateKey(), []);
  const projectBySlug = useMemo(() => {
    const map = new Map<string, StudioProject>();
    for (const p of projects) map.set(p.slug, p);
    return map;
  }, [projects]);

  const { stats, upcoming } = useMemo(() => {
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
    const list: UpcomingItem[] = [];
    const nowMs = Date.now();

    for (const c of campaigns) {
      const iso = c.scheduledAt || c.createdAt;
      const hasFailed = c.jobs.some((j) => j.status === "failed");
      const allPublished =
        c.jobs.length > 0 && c.jobs.every((j) => j.status === "published");
      const isPendingApproval = c.approvalStatus === "pending_approval";
      const isCanceled = c.status === "canceled";

      for (const j of c.jobs) {
        if (j.remotePostId) seenRemote.add(`${j.platform}:${j.remotePostId}`);
        if (
          j.status === "published" &&
          getICTDateKey(j.publishedAt || j.updatedAt) === todayKey
        ) {
          publishedToday += 1;
        }
        if (
          j.status === "failed" &&
          getICTDateKey(j.updatedAt || j.createdAt) === todayKey
        ) {
          failedToday += 1;
        }
      }

      if (!isCanceled && !allPublished) {
        if (getICTDateKey(iso) === todayKey) scheduledToday += 1;
        const proj = projectBySlug.get(c.projectSlug);
        list.push({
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
        list.push({
          id: `yt:${v.id}`,
          title: v.title,
          isoTime: iso,
          sortMs: toMs(iso),
          platforms: [
            {
              platform: "youtube",
              accountName: v.channelTitle || "YouTube",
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
        list.push({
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

    list.sort((a, b) => a.sortMs - b.sortMs);

    return {
      stats: {
        generatedToday,
        scheduledToday,
        publishedToday,
        failedToday,
      },
      upcoming: list.slice(0, 6),
    };
  }, [projects, campaigns, ytVideos, fbPosts, todayKey, projectBySlug]);

  const renderedVideos = useMemo(
    () => projects.filter((p) => p.hasVideo),
    [projects],
  );
  const researchRuns = useMemo(
    () =>
      runs
        .filter((r) => r.runType.toLowerCase().includes("research"))
        .slice(0, 4),
    [runs],
  );

  const todayLabel = useMemo(
    () =>
      new Date().toLocaleDateString("en-US", {
        timeZone: "Asia/Phnom_Penh",
        weekday: "long",
        month: "long",
        day: "numeric",
      }),
    [],
  );

  const totalFailed = summary?.failedJobs ?? 0;

  return (
    <div className="space-y-8 pb-6">
      {/* Top Studio Header */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-xs font-medium text-[#6B7280]">{todayLabel} · Phnom Penh</p>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111827] mt-0.5">
            Dashboard
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => navigate("/automation")}
              className="inline-flex items-center gap-1.5 text-[#374151] hover:text-[#1D4ED8] transition-colors"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  summary?.automationEnabled ? "bg-[#16A34A]" : "bg-[#D97706]"
                }`}
              />
              <span>
                Worker {summary?.automationEnabled ? "Active" : "Paused"}
              </span>
            </button>
            <span className="text-[#D1D5DB]">/</span>
            <button
              type="button"
              onClick={() => navigate("/automation")}
              className="inline-flex items-center gap-1.5 text-[#374151] hover:text-[#1D4ED8] transition-colors"
            >
              <Bot className="h-3.5 w-3.5 text-[#2563EB]" />
              <span>
                Auto-Gen{" "}
                {autoConfig?.autoGenEnabled
                  ? `On (${autoConfig.autoGenDailyTarget || 1}/day)`
                  : "Off"}
              </span>
            </button>
          </div>
        </div>

        {/* Clean Primary Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={startingAutoGen || Boolean(autoGenLive?.running)}
            onClick={() => void handleQuickAutoGen()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111827] hover:bg-[#1F2937] text-white text-xs font-medium transition-colors disabled:opacity-55"
          >
            {startingAutoGen || autoGenLive?.running ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Bot className="h-3.5 w-3.5 text-[#60A5FA]" />
            )}
            {autoGenLive?.running ? "Auto-Generating..." : "Auto-Gen Video"}
          </button>
          <button
            type="button"
            onClick={() => navigate("/video")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-[#F9FAFB] border border-[#E5E7EB] text-[#111827] text-xs font-medium transition-colors"
          >
            <Clapperboard className="h-3.5 w-3.5 text-[#4B5563]" />
            Video Studio
          </button>
          <button
            type="button"
            onClick={() => navigate("/research")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-[#F9FAFB] border border-[#E5E7EB] text-[#111827] text-xs font-medium transition-colors"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
            AI Research
          </button>
          <button
            type="button"
            onClick={() => navigate("/publish")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium transition-colors"
          >
            <Send className="h-3.5 w-3.5" />
            Publish
          </button>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={loading}
            title="Refresh"
            className="p-2 rounded-lg bg-white hover:bg-[#F3F4F6] border border-[#E5E7EB] text-[#6B7280] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </header>

      {/* Live Auto-Gen Progress Notice */}
      {autoGenLive?.running && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-xs">
          <div className="flex items-center gap-2.5 text-[#1E3A8A]">
            <Loader2 className="h-4 w-4 animate-spin text-[#2563EB] shrink-0" />
            <span>
              <strong>Worker Auto-Generating Video</strong> ({autoGenLive.step})
              {autoGenLive.topic ? ` — ${autoGenLive.topic}` : ""}
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate("/automation")}
            className="font-semibold text-[#1D4ED8] hover:underline"
          >
            View Live Log →
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* Today's Metrics Row — Spacious, Quiet, High-Contrast */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Generated Today",
            value: stats.generatedToday,
            sub: `${renderedVideos.length} MP4s · ${files.length} voice takes`,
            icon: Film,
            iconClass: "text-[#4B5563] bg-[#F3F4F6]",
            valueClass: "text-[#111827]",
            to: "/projects",
          },
          {
            label: "Scheduled Today",
            value: stats.scheduledToday,
            sub: `${upcoming.length} upcoming · ${summary?.pendingApproval ?? 0} pending`,
            icon: CalendarClock,
            iconClass: "text-[#1D4ED8] bg-[#EFF6FF]",
            valueClass: "text-[#111827]",
            to: "/calendar",
          },
          {
            label: "Published Today",
            value: stats.publishedToday,
            sub: `${summary?.publishedJobs ?? 0} published across ${summary?.connectedPlatforms ?? 0} platforms`,
            icon: CheckCircle2,
            iconClass: "text-[#15803D] bg-[#F0FDF4]",
            valueClass: "text-[#111827]",
            to: "/analytics",
          },
          {
            label: "Failed Videos",
            value: stats.failedToday,
            sub:
              totalFailed > 0
                ? `${totalFailed} failed job(s) need retry`
                : "All publishing queues healthy",
            icon: AlertTriangle,
            iconClass:
              totalFailed > 0
                ? "text-[#DC2626] bg-[#FEF2F2]"
                : "text-[#6B7280] bg-[#F3F4F6]",
            valueClass: totalFailed > 0 ? "text-[#DC2626]" : "text-[#111827]",
            to: "/calendar",
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => navigate(kpi.to)}
              className="group bg-white rounded-xl border border-[#EAECEF] p-5 text-left hover:border-[#CBD5E1] transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#6B7280]">
                  {kpi.label}
                </span>
                <span className={`p-1.5 rounded-lg ${kpi.iconClass}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div
                className={`mt-3 text-3xl font-semibold tracking-tight tabular-nums ${kpi.valueClass}`}
              >
                {loading ? "—" : kpi.value}
              </div>
              <div className="mt-1.5 text-[11px] text-[#6B7280] flex items-center justify-between gap-2">
                <span className="truncate">{kpi.sub}</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#9CA3AF] group-hover:text-[#2563EB] shrink-0 transition-colors" />
              </div>
            </button>
          );
        })}
      </section>

      {/* Main Operations Grid (7 / 5 split) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: Upcoming Publishing Schedule */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-[#EAECEF] overflow-hidden">
          <div className="px-5 py-4 flex items-center justify-between border-b border-[#F3F4F6]">
            <div>
              <h2 className="text-sm font-semibold text-[#111827]">
                Upcoming Schedule
              </h2>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Next posts queued across YouTube, Facebook &amp; Hub
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/calendar")}
              className="text-xs font-medium text-[#2563EB] hover:underline"
            >
              Open Calendar
            </button>
          </div>

          {loading ? (
            <div className="p-8 flex items-center justify-center gap-2 text-xs text-[#6B7280]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading schedule...
            </div>
          ) : upcoming.length === 0 ? (
            <div className="px-5 py-10 text-center space-y-2.5">
              <p className="text-xs text-[#6B7280]">
                No upcoming posts scheduled yet.
              </p>
              <button
                type="button"
                onClick={() => navigate("/publish")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-xs font-medium"
              >
                <Send className="h-3.5 w-3.5" />
                Schedule a Video
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#F3F4F6]">
              {upcoming.map((item) => {
                const dt = formatICTShort(item.isoTime);
                const st = STATUS_PILL[item.status];
                return (
                  <div
                    key={item.id}
                    onClick={() => navigate("/calendar")}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") navigate("/calendar");
                    }}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#FAFAF8] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt=""
                          className="h-11 w-11 rounded-lg object-cover bg-[#111827] shrink-0"
                        />
                      ) : (
                        <div className="h-11 w-11 rounded-lg bg-[#F3F4F6] text-[#9CA3AF] flex items-center justify-center shrink-0">
                          <Film className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[#111827] truncate">
                          {item.title}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6B7280]">
                          <span className="inline-flex items-center gap-1 font-mono text-[#374151]">
                            <Clock className="h-3 w-3 text-[#9CA3AF]" />
                            {dt.day} · {dt.time}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            {item.platforms.map((pl, idx) => (
                              <span
                                key={`${pl.platform}-${idx}`}
                                className="inline-flex items-center gap-1"
                              >
                                <PlatformIcon platform={pl.platform} size={13} />
                                <span className="truncate max-w-[110px]">
                                  {pl.accountName}
                                </span>
                              </span>
                            ))}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${st.text}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                        {st.label}
                      </span>
                      {item.externalUrl && (
                        <a
                          href={item.externalUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-[#9CA3AF] hover:text-[#2563EB]"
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
        </div>

        {/* Right 5 cols: Connected Accounts + Recent AI Research */}
        <div className="lg:col-span-5 space-y-6">
          {/* Connected Social Accounts */}
          <div className="bg-white rounded-xl border border-[#EAECEF] overflow-hidden">
            <div className="px-5 py-4 flex items-center justify-between border-b border-[#F3F4F6]">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#4B5563]" />
                <h2 className="text-sm font-semibold text-[#111827]">
                  Connected Channels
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

            {destinations.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <p className="text-xs text-[#6B7280]">
                  No social channels connected yet.
                </p>
                <button
                  type="button"
                  onClick={() => navigate("/accounts")}
                  className="px-3 py-1.5 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] text-xs font-medium"
                >
                  Connect Account
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#F3F4F6]">
                {destinations.map((dest) => {
                  const st =
                    ACCOUNT_DOT[dest.status] ?? ACCOUNT_DOT.unverified;
                  return (
                    <div
                      key={dest.id}
                      className="px-5 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <PlatformIcon platform={dest.platform} size={20} />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#111827] truncate">
                            {dest.name}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-[#6B7280] mt-0.5">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${st.dot}`}
                            />
                            <span>{st.label}</span>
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
                        className="px-2.5 py-1 rounded-md border border-[#E5E7EB] hover:bg-[#F3F4F6] text-[11px] font-medium text-[#374151] shrink-0 disabled:opacity-50"
                      >
                        {checkingId === dest.id ? "..." : "Verify"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recent AI Research */}
          <div className="bg-white rounded-xl border border-[#EAECEF] overflow-hidden">
            <div className="px-5 py-4 flex items-center justify-between border-b border-[#F3F4F6]">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#2563EB]" />
                <h2 className="text-sm font-semibold text-[#111827]">
                  Recent AI Research
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate("/research")}
                className="text-xs font-medium text-[#2563EB] hover:underline"
              >
                New Research
              </button>
            </div>

            {researchRuns.length === 0 ? (
              <div className="p-5 text-xs text-[#6B7280]">
                No Cambodia topic research runs yet. Generate viral Khmer hooks and peak ICT slots in{" "}
                <button
                  type="button"
                  onClick={() => navigate("/research")}
                  className="text-[#2563EB] font-medium hover:underline"
                >
                  AI Research
                </button>
                .
              </div>
            ) : (
              <div className="divide-y divide-[#F3F4F6]">
                {researchRuns.map((run) => (
                  <div
                    key={run.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 text-xs hover:bg-[#FAFAF8]"
                  >
                    <span className="font-medium text-[#111827] truncate">
                      {run.topic || "Cambodia Topic Research"}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/research?niche=${encodeURIComponent(run.topic)}`,
                        )
                      }
                      className="text-[11px] font-medium text-[#2563EB] hover:underline shrink-0"
                    >
                      Re-run
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Visual Reels Shelf — Real 9:16 Video Posters */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#111827]">
              Ready to Publish ({renderedVideos.length})
            </h2>
            <p className="text-xs text-[#6B7280]">
              Latest rendered Khmer Reels from your studio library
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate("/projects")}
            className="text-xs font-medium text-[#2563EB] hover:underline"
          >
            View All Projects
          </button>
        </div>

        {renderedVideos.length === 0 ? (
          <div className="bg-white rounded-xl border border-[#EAECEF] p-8 text-center text-xs text-[#6B7280]">
            No rendered MP4 videos yet. Click <strong>Auto-Gen Video</strong> or{" "}
            <strong>Video Studio</strong> above to create your first Reel.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {renderedVideos.slice(0, 6).map((project) => (
              <div
                key={project.slug}
                className="group bg-white rounded-xl border border-[#EAECEF] overflow-hidden hover:border-[#CBD5E1] transition-all flex flex-col"
              >
                <div
                  onClick={() => navigate(`/projects/${project.slug}`)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") navigate(`/projects/${project.slug}`);
                  }}
                  className="relative aspect-[9/14] bg-[#111827] overflow-hidden cursor-pointer"
                >
                  {project.hasThumbnail && project.thumbnailUrl ? (
                    <img
                      src={project.thumbnailUrl}
                      alt={project.slug}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#6B7280]">
                      <Film className="h-6 w-6" />
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 to-transparent" />
                  <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/60 text-white font-mono text-[10px]">
                    {formatBytes(project.sizeBytes)}
                  </span>
                  <span className="absolute top-2 right-2 h-7 w-7 rounded-full bg-black/50 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <Play className="h-3.5 w-3.5 fill-white ml-0.5" />
                  </span>
                </div>

                <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                  <div className="text-xs font-medium text-[#111827] line-clamp-2 leading-snug">
                    {project.name || project.slug}
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-medium pt-1 border-t border-[#F3F4F6]">
                    <button
                      type="button"
                      onClick={() => navigate(`/projects/${project.slug}`)}
                      className="text-[#4B5563] hover:text-[#111827]"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate("/publish")}
                      className="text-[#2563EB] hover:underline"
                    >
                      Publish
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
