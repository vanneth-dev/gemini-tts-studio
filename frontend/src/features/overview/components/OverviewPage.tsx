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
  CloudUpload,
  ExternalLink,
  Film,
  Loader2,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Users,
  X,
  Zap,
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
  getMMOUnscheduled,
  listCampaigns,
  listDestinations,
  mmoBulkSchedule,
  runAutoGenNow,
  type AutoGenLiveState,
  type AutomationConfig,
  type DashboardSummary,
  type MMOAlreadyPostedProject,
  type MMOUnscheduledProject,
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

const QUICK_STYLES = [
  { id: "stickman", label: "Stickman Comedy" },
  { id: "pixar-3d", label: "Pixar 3D Story" },
  { id: "coding-tutorial", label: "Coding / AI" },
  { id: "chibi-story", label: "Chibi 2D" },
];

const QUICK_NICHES = [
  "កំហុស Git ដែល Developer ខ្មែរគ្រប់គ្នាធ្លាប់ជួប",
  "ឧបករណ៍ AI ឥតគិតថ្លៃ ៣ សម្រាប់សិស្ស និងអ្នកធ្វើការ",
  "វិធីការពារគណនី Telegram & Facebook ពី Link បោកប្រាស់",
];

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
  scheduled: { label: "Scheduled", dot: "bg-[#2563EB]", text: "text-[#1D4ED8]" },
  pending_approval: { label: "Pending", dot: "bg-[#D97706]", text: "text-[#B45309]" },
  failed: { label: "Failed", dot: "bg-[#DC2626]", text: "text-[#B91C1C]" },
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
  const [allMMOVideos, setAllMMOVideos] = useState<MMOUnscheduledProject[]>([]);
  const [showPostedPreview, setShowPostedPreview] = useState(false);

  // Quick MMO Factory state
  const [quickTopic, setQuickTopic] = useState("");
  const [quickStyle, setQuickStyle] = useState("stickman");

  // 1-Click Bulk Schedule state
  const [bulkPerDay, setBulkPerDay] = useState<1 | 2>(1);
  const [bulkDestIds, setBulkDestIds] = useState<string[]>([]);
  const [bulkSelectedSlugs, setBulkSelectedSlugs] = useState<string[]>([]);
  const [confirmBulkModal, setConfirmBulkModal] = useState(false);
  const [bulkRunning, setBulkRunning] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [startingAutoGen, setStartingAutoGen] = useState(false);

  const connectedDests = useMemo(
    () => destinations.filter((d) => d.enabled && d.status !== "needs_reconnect" && d.status !== "error"),
    [destinations],
  );

  const selectedBulkPlatforms = useMemo(() => {
    const activeDests =
      bulkDestIds.length > 0
        ? connectedDests.filter((d) => bulkDestIds.includes(d.id))
        : connectedDests;
    return Array.from(new Set(activeDests.map((d) => d.platform.toLowerCase())));
  }, [connectedDests, bulkDestIds]);

  const { unscheduled, alreadyPosted } = useMemo(() => {
    const ready: MMOUnscheduledProject[] = [];
    const hidden: MMOAlreadyPostedProject[] = [];

    for (const v of allMMOVideos) {
      const postedSet = new Set((v.postedPlatforms ?? []).map((p) => p.toLowerCase()));
      const isFullyPostedOnSelected =
        postedSet.size > 0 &&
        (selectedBulkPlatforms.length === 0 ||
          selectedBulkPlatforms.every((pl) => postedSet.has(pl)));

      if (isFullyPostedOnSelected) {
        hidden.push({
          slug: v.slug,
          name: v.name,
          status: v.postedStatus || "published",
          platforms: v.postedPlatforms ?? [],
          hasThumbnail: v.hasThumbnail,
          thumbnailUrl: v.thumbnailUrl,
        });
      } else {
        ready.push(v);
      }
    }

    return { unscheduled: ready, alreadyPosted: hidden };
  }, [allMMOVideos, selectedBulkPlatforms]);

  useEffect(() => {
    setBulkSelectedSlugs((prev) => {
      const validSet = new Set(unscheduled.map((p) => p.slug));
      const kept = prev.filter((slug) => validSet.has(slug));
      if (kept.length > 0) return kept;
      return unscheduled.slice(0, 10).map((p) => p.slug);
    });
  }, [unscheduled]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        summaryRes,
        destList,
        campaignList,
        autoState,
        unschedRes,
        ytRes,
        fbRes,
      ] = await Promise.all([
        getDashboardSummary(),
        listDestinations(),
        listCampaigns(),
        getAutomationState(),
        getMMOUnscheduled().catch(() => ({
          totalVideos: 0,
          unscheduledCount: 0,
          alreadyPostedCount: 0,
          projects: [] as MMOUnscheduledProject[],
          allVideos: [] as MMOUnscheduledProject[],
          alreadyPosted: [] as MMOAlreadyPostedProject[],
        })),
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
      setAllMMOVideos(unschedRes.allVideos ?? unschedRes.projects ?? []);
      setYtVideos(ytRes.videos ?? []);
      setFbPosts(fbRes.posts ?? []);

      setBulkDestIds((prev) => {
        if (prev.length > 0) return prev;
        return destList
          .filter((d) => d.enabled && d.status === "connected")
          .map((d) => d.id);
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load MMO Hub.",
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

  const handleQuickCreate = () => {
    const params = new URLSearchParams();
    if (quickTopic.trim()) params.set("topic", quickTopic.trim());
    if (quickStyle) params.set("style", quickStyle);
    navigate(`/video?${params.toString()}`);
  };

  const handleQuickAutoGen = async () => {
    if (startingAutoGen || autoGenLive?.running) return;
    setStartingAutoGen(true);
    setError(null);
    try {
      const res = await runAutoGenNow({
        niche: quickTopic.trim() || undefined,
        style: quickStyle || undefined,
      });
      setAutoGenLive(res.live);
      setNotice("Auto-Gen Worker started: researching, rendering MP4 & scheduling.");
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

  const handleBulkSchedule = async () => {
    const orderedSelectedSlugs = unscheduled
      .filter((p) => bulkSelectedSlugs.includes(p.slug))
      .map((p) => p.slug);
    if (bulkRunning || orderedSelectedSlugs.length === 0) return;
    if (bulkDestIds.length === 0) {
      setError("Select at least one connected channel for 1-Click Bulk Schedule.");
      return;
    }
    setBulkRunning(true);
    setError(null);
    setNotice(null);
    try {
      const res = await mmoBulkSchedule({
        destinationIds: bulkDestIds,
        projectSlugs: orderedSelectedSlugs,
        videosPerDay: bulkPerDay,
        times: bulkPerDay === 2 ? ["12:00", "19:30"] : ["19:30"],
        maxVideos: orderedSelectedSlugs.length,
      });
      setConfirmBulkModal(false);
      setBulkSelectedSlugs([]);
      setNotice(res.message);
      await loadDashboard();
    } catch (err) {
      setConfirmBulkModal(false);
      setError(
        err instanceof Error ? err.message : "Bulk scheduling failed.",
      );
    } finally {
      setBulkRunning(false);
    }
  };

  const toggleBulkDest = (id: string) => {
    setBulkDestIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleBulkVideo = (slug: string) => {
    setBulkSelectedSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug],
    );
  };

  const selectAllBulkVideos = () => {
    setBulkSelectedSlugs(unscheduled.map((p) => p.slug));
  };

  const clearBulkVideos = () => {
    setBulkSelectedSlugs([]);
  };

  const todayKey = useMemo(() => getICTDateKey(), []);
  const projectBySlug = useMemo(() => {
    const map = new Map<string, StudioProject>();
    for (const p of projects) map.set(p.slug, p);
    return map;
  }, [projects]);

  const { stats, upcoming } = useMemo(() => {
    let scheduledTotal = 0;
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
        scheduledTotal += 1;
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
        scheduledTotal += 1;
        list.push({
          id: `yt:${v.id}`,
          title: v.title,
          isoTime: iso,
          sortMs: toMs(iso),
          platforms: [{ platform: "youtube", accountName: v.channelTitle || "YouTube" }],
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
        scheduledTotal += 1;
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
        scheduledTotal,
        publishedToday,
        failedToday,
      },
      upcoming: list.slice(0, 6),
    };
  }, [campaigns, ytVideos, fbPosts, todayKey, projectBySlug]);

  const renderedVideos = useMemo(
    () => projects.filter((p) => p.hasVideo),
    [projects],
  );
  const totalFailed = summary?.failedJobs ?? 0;

  return (
    <div className="space-y-6 pb-6">
      {/* Compact Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111827]">
            MMO Studio Hub
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2.5 text-xs text-[#6B7280]">
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${
                  summary?.automationEnabled ? "bg-[#16A34A]" : "bg-[#D97706]"
                }`}
              />
              Autopilot {summary?.automationEnabled ? "Active" : "Paused"}
            </span>
            <span>·</span>
            <span>
              YouTube &amp; Facebook upload natively so your Mac can sleep
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate("/research")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-[#F9FAFB] border border-[#E5E7EB] text-xs font-medium text-[#111827]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
            AI Ideas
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

      {/* Live Alerts */}
      {autoGenLive?.running && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-xs">
          <div className="flex items-center gap-2.5 text-[#1E3A8A]">
            <Loader2 className="h-4 w-4 animate-spin text-[#2563EB] shrink-0" />
            <span>
              <strong>Auto-Generating Video</strong> ({autoGenLive.step})
              {autoGenLive.topic ? ` — ${autoGenLive.topic}` : ""}
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate("/automation")}
            className="font-semibold text-[#1D4ED8] hover:underline"
          >
            View Log →
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={() => setError(null)} className="font-semibold underline">
            Dismiss
          </button>
        </div>
      )}

      {notice && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534]">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => navigate("/publish?tab=queue")}
            className="font-semibold underline shrink-0"
          >
            View Queue →
          </button>
        </div>
      )}

      {/* 2-Card 1-Screen MMO Factory: Quick Create + 1-Click Bulk Native Schedule */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Quick Create Video */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-[#EAECEF] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-[#111827] text-white">
                  <Zap className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-[#111827]">
                    1. Quick Create Video
                  </h2>
                  <p className="text-[11px] text-[#6B7280]">
                    Type an idea or tap a Khmer preset → generate MP4 &amp; captions
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate("/video")}
                className="text-xs font-medium text-[#2563EB] hover:underline"
              >
                Full Studio
              </button>
            </div>

            <input
              type="text"
              value={quickTopic}
              onChange={(e) => setQuickTopic(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && quickTopic.trim()) handleQuickCreate();
              }}
              placeholder="e.g. កំហុស coding ១ ជួរដែលធ្វើឱ្យ server គាំង..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D1D5DB] text-xs text-[#111827] focus:outline-none focus:border-[#2563EB]"
            />

            <div className="flex flex-wrap gap-1.5">
              {QUICK_NICHES.map((niche) => (
                <button
                  key={niche}
                  type="button"
                  onClick={() => setQuickTopic(niche)}
                  className="px-2 py-1 rounded-md bg-[#F9FAFB] hover:bg-[#EFF6FF] border border-[#E5E7EB] hover:border-[#BFDBFE] text-[11px] text-[#374151] hover:text-[#1D4ED8] truncate max-w-full transition-colors"
                >
                  + {niche}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {QUICK_STYLES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setQuickStyle(st.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                    quickStyle === st.id
                      ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD]"
                      : "bg-white text-[#4B5563] border-[#E5E7EB] hover:bg-[#F9FAFB]"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F3F4F6]">
            <button
              type="button"
              onClick={handleQuickCreate}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#111827] hover:bg-[#1F2937] text-white text-xs font-semibold transition-colors"
            >
              <Clapperboard className="h-3.5 w-3.5" />
              Create in Studio
            </button>
            <button
              type="button"
              disabled={startingAutoGen || Boolean(autoGenLive?.running)}
              onClick={() => void handleQuickAutoGen()}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-xs font-semibold transition-colors disabled:opacity-50"
            >
              {startingAutoGen || autoGenLive?.running ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Bot className="h-3.5 w-3.5" />
              )}
              1-Click Auto-Gen
            </button>
          </div>
        </div>

        {/* Right: 1-Click Bulk Native Schedule (Cloud-Safe for Local Mac) */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-[#EAECEF] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-[#2563EB] text-white">
                  <CloudUpload className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-[#111827]">
                    2. 1-Click Bulk Schedule (Cloud-Safe)
                  </h2>
                  <p className="text-[11px] text-[#6B7280]">
                    Uploads selected MP4s to YouTube &amp; Facebook now with future ICT dates
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#EFF6FF] text-[#1D4ED8] text-xs font-semibold tabular-nums">
                {unscheduled.length} ready
              </span>
            </div>

            {/* Cadence Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#4B5563] font-medium">Daily Pace (ICT):</span>
              <div className="inline-flex rounded-lg border border-[#E5E7EB] p-0.5 bg-[#F9FAFB]">
                <button
                  type="button"
                  onClick={() => setBulkPerDay(1)}
                  className={`px-3 py-1 rounded-md text-xs font-medium ${
                    bulkPerDay === 1
                      ? "bg-white text-[#111827] shadow-2xs"
                      : "text-[#6B7280]"
                  }`}
                >
                  1 / day (7:30 PM)
                </button>
                <button
                  type="button"
                  onClick={() => setBulkPerDay(2)}
                  className={`px-3 py-1 rounded-md text-xs font-medium ${
                    bulkPerDay === 2
                      ? "bg-white text-[#111827] shadow-2xs"
                      : "text-[#6B7280]"
                  }`}
                >
                  2 / day (12:00 &amp; 7:30 PM)
                </button>
              </div>
            </div>

            {/* Video Selector Checklist */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
                <span>
                  Select Videos ({bulkSelectedSlugs.length} / {unscheduled.length}) ·{" "}
                  <span className="text-[#374151] font-medium">Oldest 1st → Latest Last</span>
                </span>
                {unscheduled.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={selectAllBulkVideos}
                      className="text-[#2563EB] hover:underline font-medium"
                    >
                      Select All
                    </button>
                    <span className="text-[#D1D5DB]">·</span>
                    <button
                      type="button"
                      onClick={clearBulkVideos}
                      className="text-[#6B7280] hover:text-[#111827] font-medium"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>
              {unscheduled.length === 0 ? (
                <div className="p-2.5 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] text-xs text-[#6B7280]">
                  All rendered videos are already scheduled or published.
                </div>
              ) : (
                <div className="max-h-36 overflow-y-auto rounded-lg border border-[#E5E7EB] divide-y divide-[#F3F4F6] bg-[#FAFAFA]">
                  {(() => {
                    let slotNum = 0;
                    return unscheduled.map((proj) => {
                      const checked = bulkSelectedSlugs.includes(proj.slug);
                      const orderIdx = checked ? ++slotNum : null;
                      return (
                        <label
                          key={proj.slug}
                          className={`flex items-center gap-2.5 px-2.5 py-2 cursor-pointer transition-colors ${
                            checked ? "bg-[#EFF6FF]/60" : "bg-white hover:bg-[#F9FAFB]"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleBulkVideo(proj.slug)}
                            className="h-3.5 w-3.5 rounded border-[#D1D5DB] text-[#2563EB] focus:ring-[#2563EB] shrink-0"
                          />
                          <span className="w-4 text-[10px] font-mono text-[#6B7280] text-right shrink-0">
                            {orderIdx ? `${orderIdx}.` : "—"}
                          </span>
                          {proj.hasThumbnail && proj.thumbnailUrl ? (
                            <img
                              src={proj.thumbnailUrl}
                              alt=""
                              className="h-7 w-7 rounded object-cover bg-[#111827] shrink-0"
                            />
                          ) : (
                            <div className="h-7 w-7 rounded bg-[#F3F4F6] text-[#9CA3AF] flex items-center justify-center shrink-0">
                              <Film className="h-3.5 w-3.5" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-medium text-[#111827] truncate">
                              {proj.name || proj.slug}
                            </div>
                            <div className="text-[10px] text-[#6B7280] flex flex-wrap items-center gap-1.5">
                              <span>{formatBytes(proj.sizeBytes)}</span>
                              {proj.hasPost && (
                                <span className="text-[#15803D] font-medium">· post.txt</span>
                              )}
                              {proj.postedPlatforms && proj.postedPlatforms.length > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] font-medium">
                                  ✓ {proj.postedPlatforms.join(", ")}
                                  {(() => {
                                    const rem = selectedBulkPlatforms.filter(
                                      (pl) => !proj.postedPlatforms?.includes(pl),
                                    );
                                    return rem.length > 0 ? ` · Ready for ${rem.join(", ")}` : "";
                                  })()}
                                </span>
                              )}
                            </div>
                          </div>
                        </label>
                      );
                    });
                  })()}
                </div>
              )}

              {alreadyPosted.length > 0 && (
                <div className="pt-1 space-y-1.5">
                  <button
                    type="button"
                    onClick={() => setShowPostedPreview((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#15803D] hover:underline"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    {alreadyPosted.length} already posted on selected channel
                    {selectedBulkPlatforms.length === 1 ? "" : "s"} (hidden to prevent duplicates)
                    <span className="text-[#6B7280] font-normal">
                      {showPostedPreview ? "· Hide" : "· View"}
                    </span>
                  </button>
                  {showPostedPreview && (
                    <div className="max-h-28 overflow-y-auto rounded-lg border border-[#BBF7D0] bg-[#F0FDF4]/60 divide-y divide-[#DCFCE7]">
                      {alreadyPosted.map((p) => (
                        <div
                          key={p.slug}
                          className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="inline-flex items-center gap-1.5 text-[#166534] truncate">
                            <CheckCircle2 className="h-3 w-3 text-[#16A34A] shrink-0" />
                            <span className="truncate font-medium">{p.name || p.slug}</span>
                          </span>
                          <span className="shrink-0 px-1.5 py-0.5 rounded bg-white border border-[#BBF7D0] text-[10px] font-medium text-[#15803D] capitalize">
                            {p.status} · {p.platforms.join(", ") || "posted"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Target Channels Chips */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
                <span>Target Channels ({bulkDestIds.length} selected)</span>
                <button
                  type="button"
                  onClick={() => navigate("/accounts")}
                  className="text-[#2563EB] hover:underline font-medium"
                >
                  Manage Channels
                </button>
              </div>
              {connectedDests.length === 0 ? (
                <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
                  No connected channels yet. Connect YouTube or Facebook in Channels first.
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {connectedDests.map((d) => {
                    const active = bulkDestIds.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => toggleBulkDest(d.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                          active
                            ? "bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8]"
                            : "bg-white border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB]"
                        }`}
                      >
                        <PlatformIcon platform={d.platform} size={14} />
                        <span className="truncate max-w-[140px]">{d.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F3F4F6]">
            <button
              type="button"
              disabled={bulkRunning || bulkSelectedSlugs.length === 0 || bulkDestIds.length === 0}
              onClick={() => setConfirmBulkModal(true)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors disabled:opacity-45"
            >
              {bulkRunning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CloudUpload className="h-3.5 w-3.5" />
              )}
              {bulkRunning
                ? "Scheduling & Uploading..."
                : unscheduled.length === 0
                  ? "All Videos Scheduled"
                  : bulkSelectedSlugs.length === 0
                    ? "Select Videos to Schedule"
                    : `Schedule ${bulkSelectedSlugs.length} Video${bulkSelectedSlugs.length === 1 ? "" : "s"} (${bulkPerDay}/day)`}
            </button>
            <button
              type="button"
              onClick={() => navigate("/publish")}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[#374151] text-xs font-semibold"
            >
              <Send className="h-3.5 w-3.5" />
              Single Post
            </button>
          </div>
        </div>
      </section>

      {/* Compact 4-Metric Bar */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          {
            label: "Unscheduled MP4s",
            value: unscheduled.length,
            sub: `${renderedVideos.length} total MP4s · ${files.length} voices`,
            icon: Film,
            iconClass: "text-[#4B5563] bg-[#F3F4F6]",
            valueClass: "text-[#111827]",
            to: "/projects",
          },
          {
            label: "Scheduled Queue",
            value: stats.scheduledTotal,
            sub: `${summary?.pendingApproval ?? 0} pending approval`,
            icon: CalendarClock,
            iconClass: "text-[#1D4ED8] bg-[#EFF6FF]",
            valueClass: "text-[#111827]",
            to: "/calendar",
          },
          {
            label: "Published Today",
            value: stats.publishedToday,
            sub: `${summary?.publishedJobs ?? 0} total · ${summary?.connectedPlatforms ?? 0} platforms`,
            icon: CheckCircle2,
            iconClass: "text-[#15803D] bg-[#F0FDF4]",
            valueClass: "text-[#111827]",
            to: "/analytics",
          },
          {
            label: "Needs Attention",
            value: totalFailed,
            sub:
              totalFailed > 0
                ? "Click to retry failed jobs"
                : autoConfig?.autoGenEnabled
                  ? `Autopilot ${autoConfig.autoGenDailyTarget || 1}/day`
                  : "All queues healthy",
            icon: AlertTriangle,
            iconClass:
              totalFailed > 0
                ? "text-[#DC2626] bg-[#FEF2F2]"
                : "text-[#6B7280] bg-[#F3F4F6]",
            valueClass: totalFailed > 0 ? "text-[#DC2626]" : "text-[#111827]",
            to: totalFailed > 0 ? "/publish?tab=queue" : "/automation",
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => navigate(kpi.to)}
              className="group bg-white rounded-xl border border-[#EAECEF] p-4 text-left hover:border-[#CBD5E1] transition-all"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#6B7280]">{kpi.label}</span>
                <span className={`p-1.5 rounded-lg ${kpi.iconClass}`}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${kpi.valueClass}`}>
                {loading ? "—" : kpi.value}
              </div>
              <div className="mt-1 text-[11px] text-[#6B7280] flex items-center justify-between gap-2">
                <span className="truncate">{kpi.sub}</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#9CA3AF] group-hover:text-[#2563EB] shrink-0" />
              </div>
            </button>
          );
        })}
      </section>

      {/* Upcoming Schedule + Connected Channels */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 bg-white rounded-xl border border-[#EAECEF] overflow-hidden">
          <div className="px-5 py-3.5 flex items-center justify-between border-b border-[#F3F4F6]">
            <div>
              <h2 className="text-sm font-semibold text-[#111827]">
                Upcoming Schedule
              </h2>
              <p className="text-[11px] text-[#6B7280]">
                Native cloud-scheduled &amp; queued posts (Asia/Phnom_Penh)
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
            <div className="px-5 py-8 text-center space-y-2">
              <p className="text-xs text-[#6B7280]">No upcoming posts scheduled yet.</p>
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
                    className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-[#FAFAF8] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt=""
                          className="h-10 w-10 rounded-lg object-cover bg-[#111827] shrink-0"
                        />
                      ) : (
                        <div className="h-10 w-10 rounded-lg bg-[#F3F4F6] text-[#9CA3AF] flex items-center justify-center shrink-0">
                          <Film className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[#111827] truncate">
                          {item.title}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6B7280]">
                          <span className="inline-flex items-center gap-1 font-mono text-[#374151]">
                            <Clock className="h-3 w-3 text-[#9CA3AF]" />
                            {dt.day} · {dt.time}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            {item.platforms.map((pl, idx) => (
                              <span key={`${pl.platform}-${idx}`} className="inline-flex items-center gap-1">
                                <PlatformIcon platform={pl.platform} size={13} />
                                <span className="truncate max-w-[110px]">{pl.accountName}</span>
                              </span>
                            ))}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${st.text}`}>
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

        {/* Connected Channels */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-[#EAECEF] overflow-hidden">
          <div className="px-5 py-3.5 flex items-center justify-between border-b border-[#F3F4F6]">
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
              <p className="text-xs text-[#6B7280]">No social channels connected yet.</p>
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
                const st = ACCOUNT_DOT[dest.status] ?? ACCOUNT_DOT.unverified;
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
                          <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                          <span>{st.label}</span>
                          {dest.handle && <span className="truncate">· {dest.handle}</span>}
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
      </section>

      {/* Latest Ready Reels Shelf (1-Click Pre-Selected Publish) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#111827]">
              Ready Videos ({renderedVideos.length})
            </h2>
            <p className="text-xs text-[#6B7280]">
              Click Publish on any video to jump straight in with caption &amp; thumbnail loaded
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate("/projects")}
            className="text-xs font-medium text-[#2563EB] hover:underline"
          >
            View All Library
          </button>
        </div>

        {renderedVideos.length === 0 ? (
          <div className="bg-white rounded-xl border border-[#EAECEF] p-8 text-center text-xs text-[#6B7280]">
            No rendered MP4 videos yet. Use <strong>Quick Create Video</strong> above to make your first Reel.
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
                      onClick={() =>
                        navigate(`/publish?project=${encodeURIComponent(project.slug)}`)
                      }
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

      {/* Bulk Schedule Confirmation Modal */}
      {confirmBulkModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-confirm-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E5E7EB] shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#F3F4F6] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-[#EFF6FF] text-[#2563EB]">
                  <CloudUpload className="h-4 w-4" />
                </span>
                <h3 id="bulk-confirm-title" className="text-sm font-semibold text-[#111827]">
                  Confirm Bulk Schedule
                </h3>
              </div>
              <button
                type="button"
                disabled={bulkRunning}
                onClick={() => setConfirmBulkModal(false)}
                className="p-1 rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] disabled:opacity-50"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="px-5 py-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] p-2.5">
                  <div className="text-[11px] text-[#6B7280]">Selected Videos</div>
                  <div className="mt-0.5 text-sm font-semibold text-[#111827] tabular-nums">
                    {bulkSelectedSlugs.length} video{bulkSelectedSlugs.length === 1 ? "" : "s"}
                  </div>
                </div>
                <div className="rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] p-2.5">
                  <div className="text-[11px] text-[#6B7280]">Daily Pace (ICT)</div>
                  <div className="mt-0.5 text-sm font-semibold text-[#111827]">
                    {bulkPerDay === 1 ? "1 / day · 7:30 PM" : "2 / day · 12 & 7:30 PM"}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-[#4B5563]">
                  Target Channels ({bulkDestIds.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {connectedDests
                    .filter((d) => bulkDestIds.includes(d.id))
                    .map((d) => (
                      <span
                        key={d.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] text-[11px] font-medium"
                      >
                        <PlatformIcon platform={d.platform} size={13} />
                        {d.name}
                      </span>
                    ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-[#4B5563]">
                  Videos to Schedule
                </div>
                <div className="max-h-36 overflow-y-auto rounded-lg border border-[#E5E7EB] divide-y divide-[#F3F4F6]">
                  {unscheduled
                    .filter((p) => bulkSelectedSlugs.includes(p.slug))
                    .map((p, idx) => {
                      const alreadyOnSelected = (p.postedPlatforms ?? []).filter((pl) =>
                        selectedBulkPlatforms.includes(pl),
                      );
                      return (
                        <div
                          key={p.slug}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-[11px] text-[#111827]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono text-[#6B7280] w-4 shrink-0">
                              {idx + 1}.
                            </span>
                            <span className="truncate font-medium">{p.name || p.slug}</span>
                          </div>
                          {alreadyOnSelected.length > 0 && (
                            <span className="shrink-0 px-1.5 py-0.5 rounded bg-[#F0FDF4] border border-[#BBF7D0] text-[10px] font-medium text-[#15803D]">
                              skips {alreadyOnSelected.join(", ")}
                            </span>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[11px] text-[#1E3A8A]">
                YouTube &amp; Facebook will upload immediately with native future publish dates so your Mac can sleep safely.
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#F9FAFB] border-t border-[#F3F4F6] flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={bulkRunning}
                onClick={() => setConfirmBulkModal(false)}
                className="px-3.5 py-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F3F4F6] text-xs font-medium text-[#374151] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={bulkRunning}
                onClick={() => void handleBulkSchedule()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
              >
                {bulkRunning ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CloudUpload className="h-3.5 w-3.5" />
                )}
                {bulkRunning ? "Scheduling & Uploading..." : "Confirm & Schedule"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
