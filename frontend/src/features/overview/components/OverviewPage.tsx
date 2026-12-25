import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowUpRight,
  Bot,
  Check,
  CheckCircle2,
  Clapperboard,
  Clock,
  CloudUpload,
  ExternalLink,
  Film,
  Folder,
  ListVideo,
  Loader2,
  Maximize2,
  Minimize2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { AnimatedCounter } from "../../../shared/components/AnimatedCounter";
import { PlatformIcon } from "../../../shared/components/PlatformIcon";
import { SearchableSelect } from "../../../shared/components/SearchableSelect";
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
  createYouTubePlaylist,
  listYouTubePlaylists,
  listYouTubeScheduledVideosWithMeta,
  type YouTubePlaylistItem,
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

function getProjectFolder(p: MMOUnscheduledProject): string {
  const series = (p.series || "").trim();
  if (series) return series;
  const slashIdx = p.slug.indexOf("/");
  if (slashIdx > 0) return p.slug.slice(0, slashIdx);
  return "standalone";
}

const STATUS_META: Record<
  UpcomingItem["status"],
  { label: string; dot: string; text: string }
> = {
  scheduled: {
    label: "Scheduled",
    dot: "bg-[#1D4ED8]",
    text: "text-[#1D4ED8]",
  },
  pending_approval: {
    label: "Pending",
    dot: "bg-[#B45309]",
    text: "text-[#92400E]",
  },
  failed: { label: "Failed", dot: "bg-[#B91C1C]", text: "text-[#991B1B]" },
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

  const [quickTopic, setQuickTopic] = useState("");
  const [quickStyle, setQuickStyle] = useState("stickman");

  const [bulkPerDay, setBulkPerDay] = useState<1 | 2>(1);
  const [bulkDestIds, setBulkDestIds] = useState<string[]>([]);
  const [bulkSelectedSlugs, setBulkSelectedSlugs] = useState<string[]>([]);
  const [bulkFolder, setBulkFolder] = useState<string>("all");
  const [bulkSearch, setBulkSearch] = useState("");
  const [bulkListExpanded, setBulkListExpanded] = useState(false);
  const [ytPlaylists, setYtPlaylists] = useState<YouTubePlaylistItem[]>([]);
  const [bulkPlaylistId, setBulkPlaylistId] = useState<string>("");
  const [showCreatePlaylist, setShowCreatePlaylist] = useState(false);
  const [newPlaylistTitle, setNewPlaylistTitle] = useState("");
  const [newPlaylistPrivacy, setNewPlaylistPrivacy] = useState<
    "public" | "unlisted" | "private"
  >("public");
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [confirmBulkModal, setConfirmBulkModal] = useState(false);
  const [bulkRunning, setBulkRunning] = useState(false);

  const [loading, setLoading] = useState(true);
  const [countersReady, setCountersReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [startingAutoGen, setStartingAutoGen] = useState(false);

  const connectedDests = useMemo(
    () =>
      destinations.filter(
        (d) =>
          d.enabled && d.status !== "needs_reconnect" && d.status !== "error",
      ),
    [destinations],
  );

  const selectedBulkPlatforms = useMemo(() => {
    const activeDests =
      bulkDestIds.length > 0
        ? connectedDests.filter((d) => bulkDestIds.includes(d.id))
        : connectedDests;
    return Array.from(
      new Set(activeDests.map((d) => d.platform.toLowerCase())),
    );
  }, [connectedDests, bulkDestIds]);

  const { unscheduled, alreadyPosted } = useMemo(() => {
    const ready: MMOUnscheduledProject[] = [];
    const hidden: MMOAlreadyPostedProject[] = [];

    for (const v of allMMOVideos) {
      const postedSet = new Set(
        (v.postedPlatforms ?? []).map((p) => p.toLowerCase()),
      );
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

  useEffect(() => {
    if (!confirmBulkModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !bulkRunning) setConfirmBulkModal(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmBulkModal, bulkRunning]);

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
        playlistList,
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
        listYouTubePlaylists().catch(() => [] as YouTubePlaylistItem[]),
      ]);
      setSummary(summaryRes);
      setDestinations(destList);
      setCampaigns(campaignList);
      setAutoConfig(autoState.config);
      setAutoGenLive(autoState.autoGenLive ?? summaryRes.autoGenLive ?? null);
      setAllMMOVideos(unschedRes.allVideos ?? unschedRes.projects ?? []);
      setYtVideos(ytRes.videos ?? []);
      setFbPosts(fbRes.posts ?? []);
      setYtPlaylists(playlistList ?? []);

      setBulkDestIds((prev) => {
        if (prev.length > 0) return prev;
        return destList
          .filter((d) => d.enabled && d.status === "connected")
          .map((d) => d.id);
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load MMO Hub.");
    } finally {
      setLoading(false);
      setCountersReady(true);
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
      setNotice(
        "Auto-Gen Worker started: researching, rendering MP4, and scheduling.",
      );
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

  const handleCreatePlaylist = async () => {
    const title = newPlaylistTitle.trim();
    if (!title || creatingPlaylist) return;
    setCreatingPlaylist(true);
    setError(null);
    try {
      const res = await createYouTubePlaylist({
        title,
        privacyStatus: newPlaylistPrivacy,
      });
      const created = res.playlist;
      setYtPlaylists((prev) => [
        created,
        ...prev.filter((p) => p.id !== created.id),
      ]);
      setBulkPlaylistId(created.id);
      setNewPlaylistTitle("");
      setShowCreatePlaylist(false);
      setNotice(`Created YouTube playlist "${created.title}".`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to create YouTube playlist.",
      );
    } finally {
      setCreatingPlaylist(false);
    }
  };

  const handleBulkSchedule = async () => {
    const orderedSelectedSlugs = unscheduled
      .filter((p) => bulkSelectedSlugs.includes(p.slug))
      .map((p) => p.slug);
    if (bulkRunning || orderedSelectedSlugs.length === 0) return;
    if (bulkDestIds.length === 0) {
      setError(
        "Select at least one connected channel for 1-Click Bulk Schedule.",
      );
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
        youtubePlaylistId:
          selectedBulkPlatforms.includes("youtube") && bulkPlaylistId
            ? bulkPlaylistId
            : undefined,
      });
      setConfirmBulkModal(false);
      setBulkSelectedSlugs([]);
      setNotice(res.message);
      await loadDashboard();
    } catch (err) {
      setConfirmBulkModal(false);
      setError(err instanceof Error ? err.message : "Bulk scheduling failed.");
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

  const availableFolders = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of unscheduled) {
      const folder = getProjectFolder(p);
      counts.set(folder, (counts.get(folder) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => {
        if (a.name === "standalone" && b.name !== "standalone") return 1;
        if (b.name === "standalone" && a.name !== "standalone") return -1;
        return a.name.localeCompare(b.name);
      });
  }, [unscheduled]);

  useEffect(() => {
    if (
      bulkFolder !== "all" &&
      !availableFolders.some((f) => f.name === bulkFolder)
    ) {
      setBulkFolder("all");
    }
  }, [bulkFolder, availableFolders]);

  const filteredUnscheduled = useMemo(() => {
    const q = bulkSearch.trim().toLowerCase();
    return unscheduled.filter((p) => {
      if (bulkFolder !== "all" && getProjectFolder(p) !== bulkFolder) {
        return false;
      }
      if (!q) return true;
      return (
        (p.name || "").toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q)
      );
    });
  }, [unscheduled, bulkFolder, bulkSearch]);

  const selectedPlaylist = useMemo(
    () => ytPlaylists.find((p) => p.id === bulkPlaylistId) ?? null,
    [ytPlaylists, bulkPlaylistId],
  );

  const selectAllBulkVideos = () => {
    setBulkSelectedSlugs(filteredUnscheduled.map((p) => p.slug));
  };

  const selectFirstNBulkVideos = (n: number) => {
    setBulkSelectedSlugs(filteredUnscheduled.slice(0, n).map((p) => p.slug));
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
    const fbCampaignKeys: Array<{
      ms: number;
      titleNorm: string;
      captionNorm: string;
    }> = [];
    const ytCampaignKeys: Array<{ ms: number; titleNorm: string }> = [];
    const norm = (s?: string) =>
      (s || "").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 60);
    const list: UpcomingItem[] = [];
    const nowMs = Date.now();

    for (const c of campaigns) {
      const iso = c.scheduledAt || c.createdAt;
      const cmpMs = toMs(iso);
      const hasFailed = c.jobs.some((j) => j.status === "failed");
      const allPublished =
        c.jobs.length > 0 && c.jobs.every((j) => j.status === "published");
      const isPendingApproval = c.approvalStatus === "pending_approval";
      const isCanceled = c.status === "canceled";

      for (const j of c.jobs) {
        if (j.remotePostId) {
          seenRemote.add(`${j.platform}:${j.remotePostId}`);
          const tail = j.remotePostId.split("_").pop();
          if (tail) seenRemote.add(`${j.platform}:${tail}`);
        }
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

      if (!isCanceled) {
        if (c.jobs.some((j) => j.platform === "facebook")) {
          fbCampaignKeys.push({
            ms: cmpMs,
            titleNorm: norm(c.title),
            captionNorm: norm(c.baseCaption),
          });
        }
        if (c.jobs.some((j) => j.platform === "youtube")) {
          ytCampaignKeys.push({
            ms: cmpMs,
            titleNorm: norm(c.title),
          });
        }
      }

      if (!isCanceled && !allPublished) {
        scheduledTotal += 1;
        const proj = projectBySlug.get(c.projectSlug);
        list.push({
          id: `cmp:${c.id}`,
          title: c.title || c.projectSlug,
          isoTime: iso,
          sortMs: cmpMs,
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
      const vMs = toMs(iso);
      const vTitle = norm(v.title);
      if (
        ytCampaignKeys.some(
          (k) =>
            Math.abs(k.ms - vMs) <= 120_000 &&
            k.titleNorm &&
            (vTitle.startsWith(k.titleNorm.slice(0, 20)) ||
              k.titleNorm.startsWith(vTitle.slice(0, 20))),
        )
      ) {
        continue;
      }
      const isScheduled = Boolean(v.publishAt) && toMs(v.publishAt) > nowMs;
      if (isScheduled) {
        scheduledTotal += 1;
        list.push({
          id: `yt:${v.id}`,
          title: v.title,
          isoTime: iso,
          sortMs: vMs,
          platforms: [
            { platform: "youtube", accountName: v.channelTitle || "YouTube" },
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
      const idTail = p.id.split("_").pop();
      if (
        seenRemote.has(`facebook:${p.id}`) ||
        (idTail && seenRemote.has(`facebook:${idTail}`))
      ) {
        continue;
      }
      const iso = p.scheduled_publish_time
        ? new Date(p.scheduled_publish_time * 1000).toISOString()
        : p.created_time || "";
      if (!iso) continue;
      const fbMs = toMs(iso);
      const fbMsg = norm(p.message);
      if (
        fbCampaignKeys.some(
          (k) =>
            Math.abs(k.ms - fbMs) <= 120_000 &&
            ((k.titleNorm && fbMsg.includes(k.titleNorm.slice(0, 20))) ||
              (k.captionNorm && fbMsg.startsWith(k.captionNorm.slice(0, 20))) ||
              !fbMsg),
        )
      ) {
        continue;
      }
      const isScheduled =
        Boolean(p.scheduled_publish_time) &&
        p.scheduled_publish_time! * 1000 > nowMs;
      if (isScheduled) {
        scheduledTotal += 1;
        list.push({
          id: `fb:${p.id}`,
          title: p.message || `Facebook Post (${p.id})`,
          isoTime: iso,
          sortMs: fbMs,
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
    <div className="space-y-6 pb-8">
      <div className="sr-only" role="status" aria-live="polite">
        {notice ?? ""}
      </div>

      <header className="studio-fade-up flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--studio-ink)]">
            MMO Studio Overview
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--studio-muted)]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--studio-secondary)]">
              <span
                className={`h-2 w-2 rounded-full ${
                  summary?.automationEnabled ? "bg-[#16A34A]" : "bg-[#D97706]"
                }`}
              />
              Autopilot {summary?.automationEnabled ? "Active" : "Paused"}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Native cloud scheduling for YouTube &amp; Facebook
              (Asia/Phnom_Penh)
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate("/research")}
            className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] bg-[var(--studio-surface)] hover:bg-[var(--studio-surface-subtle)] border border-[var(--studio-border-strong)] text-xs font-medium text-[var(--studio-ink)] transition-colors"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--studio-accent)]" />
            AI Ideas
          </button>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={loading}
            className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] bg-[var(--studio-surface)] hover:bg-[var(--studio-surface-subtle)] border border-[var(--studio-border-strong)] text-xs font-medium text-[var(--studio-ink)] disabled:opacity-50 transition-colors"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
        </div>
      </header>

      {autoGenLive?.running && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-[3px] bg-[var(--studio-accent-soft)] border border-[#BFDBFE] text-xs">
          <div className="flex items-center gap-2 text-[#1E3A8A]">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--studio-accent)] shrink-0" />
            <span>
              <strong>Auto-Generating Video</strong> ({autoGenLive.step})
              {autoGenLive.topic ? ` — ${autoGenLive.topic}` : ""}
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate("/automation")}
            className="font-medium text-[var(--studio-accent)] hover:underline"
          >
            View Log
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-[3px] bg-[var(--studio-danger-bg)] border border-[var(--studio-danger-border)] text-xs text-[var(--studio-danger-ink)]"
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[3px] bg-white border border-[var(--studio-danger-border)] text-xs font-medium text-[var(--studio-danger-ink)] hover:bg-[#FEE2E2]"
            >
              <RotateCcw className="h-3 w-3" />
              Retry
            </button>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Dismiss error"
              className="p-1 text-[var(--studio-danger-ink)] hover:opacity-75"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-[3px] bg-[var(--studio-success-bg)] border border-[var(--studio-success-border)] text-xs text-[var(--studio-success-ink)]">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => navigate("/publish?tab=queue")}
            className="font-medium underline shrink-0"
          >
            Open Queue
          </button>
        </div>
      )}

      <section
        aria-label="Studio metrics"
        className="studio-card studio-fade-up studio-delay-1 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--studio-border)] overflow-hidden"
      >
        {[
          {
            label: "Unscheduled MP4s",
            value: unscheduled.length,
            sub: (
              <>
                <AnimatedCounter value={renderedVideos.length} ready={countersReady} /> rendered ·{" "}
                <AnimatedCounter value={files.length} ready={countersReady} /> voices
              </>
            ),
            valueClass: "text-[#4F46E5]",
            to: "/projects",
          },
          {
            label: "Scheduled Queue",
            value: stats.scheduledTotal,
            sub: (
              <>
                <AnimatedCounter value={summary?.pendingApproval ?? 0} ready={countersReady} /> pending
                approval
              </>
            ),
            valueClass: "text-[#0284C7]",
            to: "/calendar",
          },
          {
            label: "Published Today",
            value: stats.publishedToday,
            sub: (
              <>
                <AnimatedCounter value={summary?.publishedJobs ?? 0} ready={countersReady} /> total ·{" "}
                <AnimatedCounter value={summary?.connectedPlatforms ?? 0} ready={countersReady} />{" "}
                platforms
              </>
            ),
            valueClass: "text-[#059669]",
            to: "/analytics",
          },
          {
            label: "Needs Attention",
            value: totalFailed,
            sub:
              totalFailed > 0 ? (
                "Click to inspect failed jobs"
              ) : autoConfig?.autoGenEnabled ? (
                <>
                  Autopilot{" "}
                  <AnimatedCounter value={autoConfig.autoGenDailyTarget || 1} ready={countersReady} />
                  /day
                </>
              ) : (
                "All queues healthy"
              ),
            valueClass: totalFailed > 0 ? "text-[#E11D48]" : "text-[#D97706]",
            to: totalFailed > 0 ? "/publish?tab=queue" : "/automation",
          },
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => navigate(kpi.to)}
            className="group p-4 text-left hover:bg-[var(--studio-surface-subtle)] transition-all duration-200"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--studio-muted)]">
                {kpi.label}
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[var(--studio-muted)] group-hover:text-[var(--studio-ink)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform duration-200 shrink-0" />
            </div>
            <div
              className={`mt-1.5 text-2xl font-semibold tracking-tight font-mono tabular-nums ${kpi.valueClass}`}
            >
              <AnimatedCounter value={kpi.value} ready={countersReady} />
            </div>
            <div className="mt-1 text-xs text-[var(--studio-muted)] truncate">
              {kpi.sub}
            </div>
          </button>
        ))}
      </section>

      <section
        className={`studio-fade-up studio-delay-2 grid grid-cols-1 lg:grid-cols-12 gap-5 ${bulkListExpanded ? "items-start" : "items-stretch"}`}
      >
        <div className="lg:col-span-5 studio-card flex flex-col justify-between">
          <div className="p-4 space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--studio-border)]">
              <div>
                <h2 className="text-sm font-semibold text-[var(--studio-ink)]">
                  1. Quick Create Video
                </h2>
                <p className="text-xs text-[var(--studio-muted)] mt-0.5">
                  Enter a Khmer topic or pick a preset to generate MP4 &amp;
                  captions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate("/video")}
                className="text-xs font-medium text-[var(--studio-accent)] hover:underline shrink-0"
              >
                Full Studio
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="quick-video-topic"
                className="block text-xs font-medium text-[var(--studio-secondary)]"
              >
                Video Topic
              </label>
              <input
                id="quick-video-topic"
                type="text"
                value={quickTopic}
                onChange={(e) => setQuickTopic(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && quickTopic.trim())
                    handleQuickCreate();
                }}
                placeholder="e.g. កំហុស coding ១ ជួរដែលធ្វើឱ្យ server គាំង..."
                className="w-full h-9 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)] placeholder:text-[var(--studio-muted)]"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[var(--studio-secondary)]">
                Quick Ideas
              </span>
              <div className="flex flex-col gap-1.5">
                {QUICK_NICHES.map((niche) => (
                  <button
                    key={niche}
                    type="button"
                    onClick={() => setQuickTopic(niche)}
                    className="w-full text-left px-2.5 py-1.5 rounded-[3px] bg-[var(--studio-surface-subtle)] hover:bg-[var(--studio-accent-soft)] border border-[var(--studio-border)] hover:border-[#BFDBFE] text-xs text-[var(--studio-secondary)] hover:text-[var(--studio-accent)] truncate transition-colors"
                  >
                    + {niche}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[var(--studio-secondary)]">
                Visual Style
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {QUICK_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setQuickStyle(st.id)}
                    className={`h-8 px-2.5 rounded-[3px] text-xs font-medium border text-left transition-colors ${
                      quickStyle === st.id
                        ? "bg-[var(--studio-accent-soft)] text-[var(--studio-accent)] border-[#93C5FD]"
                        : "bg-white text-[var(--studio-secondary)] border-[var(--studio-border-strong)] hover:bg-[var(--studio-surface-subtle)]"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="p-4 border-t border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleQuickCreate}
              className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 px-4 rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-xs font-medium transition-colors"
            >
              <Clapperboard className="h-3.5 w-3.5" />
              Create in Studio
            </button>
            <button
              type="button"
              disabled={startingAutoGen || Boolean(autoGenLive?.running)}
              onClick={() => void handleQuickAutoGen()}
              className="h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-ink)] text-xs font-medium transition-colors disabled:opacity-50"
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

        <div className="lg:col-span-7 studio-card flex flex-col justify-between">
          <div className="p-4 space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--studio-border)]">
              <div>
                <h2 className="text-sm font-semibold text-[var(--studio-ink)]">
                  2. 1-Click Bulk Schedule (Cloud-Safe)
                </h2>
                <p className="text-xs text-[var(--studio-muted)] mt-0.5">
                  Upload selected MP4s now with native future ICT publish dates.
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-[2px] bg-[var(--studio-accent-soft)] border border-[#BFDBFE] text-[var(--studio-accent)] text-xs font-mono font-semibold tabular-nums shrink-0">
                <AnimatedCounter value={unscheduled.length} ready={countersReady} /> ready
              </span>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 p-3 rounded-[3px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)]">
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[var(--studio-secondary)] block">
                  Daily Pace (ICT)
                </span>
                <div className="inline-flex rounded-[3px] border border-[var(--studio-border-strong)] bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setBulkPerDay(1)}
                    className={`h-7 px-2.5 rounded-[2px] text-xs font-medium transition-colors ${
                      bulkPerDay === 1
                        ? "bg-[var(--studio-primary)] text-white"
                        : "text-[var(--studio-secondary)] hover:text-[var(--studio-ink)]"
                    }`}
                  >
                    1 / day (7:30 PM)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkPerDay(2)}
                    className={`h-7 px-2.5 rounded-[2px] text-xs font-medium transition-colors ${
                      bulkPerDay === 2
                        ? "bg-[var(--studio-primary)] text-white"
                        : "text-[var(--studio-secondary)] hover:text-[var(--studio-ink)]"
                    }`}
                  >
                    2 / day (12 &amp; 7:30 PM)
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--studio-secondary)]">
                    Target Channels ({bulkDestIds.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate("/accounts")}
                    className="text-[var(--studio-accent)] hover:underline font-medium"
                  >
                    Manage
                  </button>
                </div>
                {connectedDests.length === 0 ? (
                  <div className="p-2 rounded-[3px] bg-[var(--studio-danger-bg)] border border-[var(--studio-danger-border)] text-xs text-[var(--studio-danger-ink)]">
                    No connected channels yet.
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
                          aria-pressed={active}
                          className={`h-8 inline-flex items-center gap-1.5 px-2.5 rounded-[3px] border text-xs font-medium transition-colors ${
                            active
                              ? "bg-[var(--studio-accent-soft)] border-[#93C5FD] text-[var(--studio-accent)]"
                              : "bg-white border-[var(--studio-border-strong)] text-[var(--studio-secondary)] hover:bg-[var(--studio-surface-subtle)]"
                          }`}
                        >
                          <PlatformIcon platform={d.platform} size={14} />
                          <span className="truncate max-w-[130px]">
                            {d.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {selectedBulkPlatforms.includes("youtube") && (
                <div className="xl:col-span-2 pt-2.5 border-t border-[var(--studio-border)] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--studio-secondary)]">
                      <ListVideo className="h-3.5 w-3.5 text-[#DC2626]" />
                      YouTube Playlist (optional)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCreatePlaylist((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--studio-accent)] hover:underline"
                    >
                      <Plus className="h-3 w-3" />
                      {showCreatePlaylist ? "Cancel" : "New Playlist"}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <SearchableSelect
                      value={bulkPlaylistId}
                      onChange={setBulkPlaylistId}
                      placeholder="No playlist (upload only)"
                      searchPlaceholder="Search YouTube playlists..."
                      className="flex-1 min-w-[220px]"
                      options={[
                        {
                          value: "",
                          label: "No playlist (upload only)",
                          description: "Upload directly without adding to a playlist",
                        },
                        ...ytPlaylists.map((pl) => ({
                          value: pl.id,
                          label: pl.title,
                          description: `${pl.itemCount} video${pl.itemCount === 1 ? "" : "s"} · ${pl.privacyStatus}`,
                          thumbnailUrl: pl.thumbnailUrl || undefined,
                        })),
                      ]}
                    />
                  </div>

                  {showCreatePlaylist && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <input
                        type="text"
                        value={newPlaylistTitle}
                        onChange={(e) => setNewPlaylistTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && newPlaylistTitle.trim()) {
                            void handleCreatePlaylist();
                          }
                        }}
                        placeholder="New playlist title (e.g. C++ Basics in Khmer)..."
                        className="flex-1 min-w-[180px] h-8 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)] placeholder:text-[var(--studio-muted)]"
                      />
                      <select
                        aria-label="New playlist privacy"
                        value={newPlaylistPrivacy}
                        onChange={(e) =>
                          setNewPlaylistPrivacy(
                            e.target.value as "public" | "unlisted" | "private",
                          )
                        }
                        className="h-8 px-2 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
                      >
                        <option value="public">Public</option>
                        <option value="unlisted">Unlisted</option>
                        <option value="private">Private</option>
                      </select>
                      <button
                        type="button"
                        disabled={creatingPlaylist || !newPlaylistTitle.trim()}
                        onClick={() => void handleCreatePlaylist()}
                        className="h-8 inline-flex items-center gap-1 px-3 rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-hover)] text-white text-xs font-medium disabled:opacity-50"
                      >
                        {creatingPlaylist ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Plus className="h-3 w-3" />
                        )}
                        Create
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-[var(--studio-ink)]">
                    Select Videos
                  </span>
                  <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-[var(--studio-ink)] font-mono tabular-nums">
                    {bulkSelectedSlugs.length} / {unscheduled.length}
                  </span>
                  <span className="text-[var(--studio-muted)]">
                    Oldest first
                  </span>
                </div>
                {unscheduled.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 text-xs">
                    <button
                      type="button"
                      onClick={selectAllBulkVideos}
                      className="h-7 px-2 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-ink)] font-medium"
                    >
                      All
                    </button>
                    {unscheduled.length > 5 && (
                      <button
                        type="button"
                        onClick={() => selectFirstNBulkVideos(5)}
                        className="h-7 px-2 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-ink)] font-medium"
                      >
                        First 5
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={clearBulkVideos}
                      className="h-7 px-2 rounded-[3px] border border-[var(--studio-border)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-muted)] font-medium"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setBulkListExpanded((v) => !v)}
                      className="h-7 inline-flex items-center gap-1 px-2 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-ink)] font-medium"
                    >
                      {bulkListExpanded ? (
                        <>
                          <Minimize2 className="h-3 w-3" />
                          Compact
                        </>
                      ) : (
                        <>
                          <Maximize2 className="h-3 w-3" />
                          Expand
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              {availableFolders.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setBulkFolder("all")}
                    className={`h-7 inline-flex items-center gap-1 px-2 rounded-[3px] border text-xs font-medium transition-colors ${
                      bulkFolder === "all"
                        ? "bg-[var(--studio-primary)] border-[var(--studio-primary)] text-white"
                        : "bg-white border-[var(--studio-border-strong)] text-[var(--studio-secondary)] hover:bg-[var(--studio-surface-subtle)]"
                    }`}
                  >
                    <Folder className="h-3 w-3" />
                    All
                    <span className="font-mono text-[10px] opacity-80">
                      {unscheduled.length}
                    </span>
                  </button>
                  {availableFolders.map((folder) => {
                    const active = bulkFolder === folder.name;
                    return (
                      <button
                        key={folder.name}
                        type="button"
                        onClick={() => setBulkFolder(folder.name)}
                        className={`h-7 inline-flex items-center gap-1 px-2 rounded-[3px] border text-xs font-medium transition-colors ${
                          active
                            ? "bg-[var(--studio-accent-soft)] border-[#93C5FD] text-[var(--studio-accent)]"
                            : "bg-white border-[var(--studio-border-strong)] text-[var(--studio-secondary)] hover:bg-[var(--studio-surface-subtle)]"
                        }`}
                      >
                        <Folder className="h-3 w-3" />
                        <span>{folder.name}</span>
                        <span className="font-mono text-[10px] opacity-75">
                          {folder.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {unscheduled.length > 4 && (
                <div className="relative">
                  <label htmlFor="bulk-video-search" className="sr-only">
                    Filter videos by title or slug
                  </label>
                  <Search className="h-3.5 w-3.5 text-[var(--studio-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="bulk-video-search"
                    type="search"
                    value={bulkSearch}
                    onChange={(e) => setBulkSearch(e.target.value)}
                    placeholder="Filter videos by title or slug..."
                    className="w-full h-9 pl-9 pr-8 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)] placeholder:text-[var(--studio-muted)]"
                  />
                  {bulkSearch && (
                    <button
                      type="button"
                      onClick={() => setBulkSearch("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--studio-muted)] hover:text-[var(--studio-ink)]"
                      aria-label="Clear search"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}

              {unscheduled.length === 0 ? (
                <div className="p-6 rounded-[3px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-center text-xs text-[var(--studio-muted)]">
                  All rendered videos are already scheduled or published.
                </div>
              ) : filteredUnscheduled.length === 0 ? (
                <div className="p-6 rounded-[3px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-center space-y-2 text-xs text-[var(--studio-muted)]">
                  <p>
                    No videos match
                    {bulkFolder !== "all" ? ` folder "${bulkFolder}"` : ""}
                    {bulkSearch ? ` "${bulkSearch}"` : ""}.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setBulkFolder("all");
                      setBulkSearch("");
                    }}
                    className="h-7 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-[var(--studio-ink)] font-medium"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div
                  className={`${
                    bulkListExpanded ? "max-h-[760px]" : "max-h-[98px]"
                  } overflow-y-auto rounded-[3px] border border-[var(--studio-border)] divide-y divide-[var(--studio-border)] bg-white transition-[max-height] duration-200`}
                >
                  {(() => {
                    const orderMap = new Map<string, number>();
                    let slotNum = 0;
                    for (const p of unscheduled) {
                      if (bulkSelectedSlugs.includes(p.slug)) {
                        orderMap.set(p.slug, ++slotNum);
                      }
                    }
                    return filteredUnscheduled.map((proj) => {
                      const checked = bulkSelectedSlugs.includes(proj.slug);
                      const orderIdx = orderMap.get(proj.slug) ?? null;
                      const daySlot = orderIdx
                        ? bulkPerDay === 2
                          ? `Day ${Math.ceil(orderIdx / 2)} · ${orderIdx % 2 === 1 ? "12:00 PM" : "7:30 PM"}`
                          : `Day ${orderIdx} · 7:30 PM`
                        : null;
                      return (
                        <label
                          key={proj.slug}
                          className={`group flex items-center cursor-pointer select-none border-l-2 transition-colors ${
                            bulkListExpanded
                              ? "gap-3 px-3 py-2.5"
                              : "gap-2.5 px-2.5 py-1.5"
                          } ${
                            checked
                              ? "border-l-[var(--studio-accent)] bg-[var(--studio-accent-soft)]/70"
                              : "border-l-transparent hover:bg-[var(--studio-surface-subtle)]"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleBulkVideo(proj.slug)}
                            className="sr-only"
                          />
                          <span
                            aria-hidden="true"
                            className={`h-5 w-5 rounded-[4px] border-2 flex items-center justify-center shrink-0 transition-all ${
                              checked
                                ? "border-[var(--studio-accent)] bg-[var(--studio-accent)] text-white shadow-xs"
                                : "border-[var(--studio-border-strong)] bg-white text-transparent group-hover:border-[var(--studio-accent)]/75"
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" strokeWidth={3.5} />
                          </span>

                          <span
                            className={`min-w-[28px] h-5 px-1.5 rounded-[4px] text-[11px] leading-none font-mono font-bold flex items-center justify-center shrink-0 tabular-nums transition-colors ${
                              orderIdx
                                ? "bg-white border border-[#93C5FD] text-[var(--studio-accent)]"
                                : "border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] text-[var(--studio-muted)]/70"
                            }`}
                          >
                            {orderIdx ? `#${orderIdx}` : "—"}
                          </span>

                          {proj.hasThumbnail && proj.thumbnailUrl ? (
                            <img
                              src={proj.thumbnailUrl}
                              alt=""
                              className={`${
                                bulkListExpanded ? "h-12 w-9" : "h-9 w-7"
                              } rounded-[3px] object-cover bg-[#18181B] border border-[var(--studio-border)] shrink-0`}
                            />
                          ) : (
                            <div
                              className={`${
                                bulkListExpanded ? "h-12 w-9" : "h-9 w-7"
                              } rounded-[3px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-[var(--studio-muted)] flex items-center justify-center shrink-0`}
                            >
                              <Film className="h-4 w-4" />
                            </div>
                          )}

                          <div
                            className={`min-w-0 flex-1 ${bulkListExpanded ? "space-y-1" : "space-y-0.5"}`}
                          >
                            <div
                              className={`${bulkListExpanded ? "text-[13px]" : "text-xs"} font-medium text-[var(--studio-ink)] line-clamp-1`}
                            >
                              {proj.name || proj.slug}
                            </div>
                            <div className="text-[11px] text-[var(--studio-muted)] flex flex-wrap items-center gap-1.5">
                              {bulkFolder === "all" && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-[var(--studio-secondary)] font-medium leading-none">
                                  <Folder className="h-2.5 w-2.5" />
                                  {getProjectFolder(proj)}
                                </span>
                              )}
                              <span className="font-mono tabular-nums">
                                {formatBytes(proj.sizeBytes)}
                              </span>
                              {daySlot && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] bg-white border border-[#BFDBFE] text-[var(--studio-accent)] font-medium leading-none">
                                  <Clock className="h-3 w-3" />
                                  {daySlot}
                                </span>
                              )}
                              {proj.hasPost && (
                                <span className="px-1.5 py-0.5 rounded-[3px] bg-[var(--studio-success-bg)] border border-[var(--studio-success-border)] text-[var(--studio-success-ink)] font-medium leading-none">
                                  post.txt
                                </span>
                              )}
                              {proj.postedPlatforms &&
                                proj.postedPlatforms.length > 0 && (
                                  <span className="px-1.5 py-0.5 rounded-[3px] bg-[var(--studio-success-bg)] border border-[var(--studio-success-border)] text-[var(--studio-success-ink)] font-medium leading-none">
                                    Posted: {proj.postedPlatforms.join(", ")}
                                    {(() => {
                                      const rem = selectedBulkPlatforms.filter(
                                        (pl) =>
                                          !proj.postedPlatforms?.includes(pl),
                                      );
                                      return rem.length > 0
                                        ? ` · Ready for ${rem.join(", ")}`
                                        : "";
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
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--studio-success-ink)] hover:underline"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {alreadyPosted.length} already posted on selected channel
                    {selectedBulkPlatforms.length === 1 ? "" : "s"} (hidden)
                    <span className="text-[var(--studio-muted)] font-normal">
                      {showPostedPreview ? "· Hide" : "· View"}
                    </span>
                  </button>
                  {showPostedPreview && (
                    <div className="max-h-44 overflow-y-auto rounded-[3px] border border-[var(--studio-success-border)] bg-[var(--studio-success-bg)] divide-y divide-[#DCFCE7]">
                      {alreadyPosted.map((p) => (
                        <div
                          key={p.slug}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="inline-flex items-center gap-1.5 text-[var(--studio-success-ink)] truncate">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate font-medium">
                              {p.name || p.slug}
                            </span>
                          </span>
                          <span className="shrink-0 px-1.5 py-0.5 rounded-[2px] bg-white border border-[var(--studio-success-border)] text-xs font-medium text-[var(--studio-success-ink)] capitalize">
                            {p.status} · {p.platforms.join(", ") || "posted"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="p-4 border-t border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={
                bulkRunning ||
                bulkSelectedSlugs.length === 0 ||
                bulkDestIds.length === 0
              }
              onClick={() => setConfirmBulkModal(true)}
              className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 px-4 rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-hover)] text-white text-xs font-medium transition-colors disabled:opacity-45"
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
              className="h-9 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-ink)] text-xs font-medium"
            >
              <Send className="h-3.5 w-3.5" />
              Single Post
            </button>
          </div>
        </div>
      </section>

      <section className="studio-fade-up studio-delay-3 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 studio-card overflow-hidden">
          <div className="px-4 py-3 flex items-center justify-between border-b border-[var(--studio-border)] bg-[var(--studio-surface-subtle)]">
            <div>
              <h2 className="text-sm font-semibold text-[var(--studio-ink)]">
                Upcoming Schedule
              </h2>
              <p className="text-xs text-[var(--studio-muted)]">
                Cloud-scheduled &amp; queued posts (ICT)
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/calendar")}
              className="text-xs font-medium text-[var(--studio-accent)] hover:underline"
            >
              Open Calendar
            </button>
          </div>

          {upcoming.length === 0 ? (
            <div className="px-4 py-10 text-center space-y-2">
              <p className="text-xs text-[var(--studio-muted)]">
                No upcoming posts scheduled yet.
              </p>
              <button
                type="button"
                onClick={() => navigate("/publish")}
                className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-ink)] text-xs font-medium"
              >
                <Send className="h-3.5 w-3.5" />
                Schedule a Video
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--studio-border)]">
              {upcoming.map((item) => {
                const dt = formatICTShort(item.isoTime);
                const st = STATUS_META[item.status];
                return (
                  <div
                    key={item.id}
                    className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-[var(--studio-surface-subtle)] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => navigate("/calendar")}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt=""
                          className="h-9 w-9 rounded-[2px] object-cover bg-[#18181B] border border-[var(--studio-border)] shrink-0"
                        />
                      ) : (
                        <div className="h-9 w-9 rounded-[2px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-[var(--studio-muted)] flex items-center justify-center shrink-0">
                          <Film className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[var(--studio-ink)] truncate">
                          {item.title}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--studio-muted)]">
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[var(--studio-secondary)]">
                            <Clock className="h-3 w-3" />
                            {dt.day} · {dt.time}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            {item.platforms.map((pl, idx) => (
                              <span
                                key={`${pl.platform}-${idx}`}
                                className="inline-flex items-center gap-1"
                              >
                                <PlatformIcon
                                  platform={pl.platform}
                                  size={13}
                                />
                                <span className="truncate max-w-[110px]">
                                  {pl.accountName}
                                </span>
                              </span>
                            ))}
                          </span>
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-medium ${st.text}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${st.dot}`}
                        />
                        {st.label}
                      </span>
                      {item.externalUrl && (
                        <a
                          href={item.externalUrl}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Open ${item.title}`}
                          className="p-1 text-[var(--studio-muted)] hover:text-[var(--studio-accent)]"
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

        <div className="lg:col-span-5 studio-card overflow-hidden">
          <div className="px-4 py-3 flex items-center justify-between border-b border-[var(--studio-border)] bg-[var(--studio-surface-subtle)]">
            <h2 className="text-sm font-semibold text-[var(--studio-ink)]">
              Connected Channels
            </h2>
            <button
              type="button"
              onClick={() => navigate("/accounts")}
              className="text-xs font-medium text-[var(--studio-accent)] hover:underline"
            >
              Manage
            </button>
          </div>

          {destinations.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <p className="text-xs text-[var(--studio-muted)]">
                No social channels connected yet.
              </p>
              <button
                type="button"
                onClick={() => navigate("/accounts")}
                className="h-8 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-ink)] text-xs font-medium"
              >
                Connect Account
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--studio-border)]">
              {destinations.map((dest) => {
                const st = ACCOUNT_DOT[dest.status] ?? ACCOUNT_DOT.unverified;
                return (
                  <div
                    key={dest.id}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <PlatformIcon platform={dest.platform} size={18} />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--studio-ink)] truncate">
                          {dest.name}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-[var(--studio-muted)] mt-0.5">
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
                      className="h-7 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)] shrink-0 disabled:opacity-50"
                    >
                      {checkingId === dest.id ? "Checking..." : "Verify"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className="studio-fade-up studio-delay-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[var(--studio-ink)]">
              Ready Videos (<AnimatedCounter value={renderedVideos.length} ready={countersReady} />)
            </h2>
            <p className="text-xs text-[var(--studio-muted)]">
              Jump directly to publish with caption and cover thumbnail
              preloaded.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate("/projects")}
            className="text-xs font-medium text-[var(--studio-accent)] hover:underline"
          >
            View All Library
          </button>
        </div>

        {renderedVideos.length === 0 ? (
          <div className="studio-card p-8 text-center text-xs text-[var(--studio-muted)]">
            No rendered MP4 videos yet. Use <strong>Quick Create Video</strong>{" "}
            above to generate your first Reel.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {renderedVideos.slice(0, 6).map((project) => (
              <article
                key={project.slug}
                className="studio-card overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--studio-border-strong)] hover:shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => navigate(`/projects/${project.slug}`)}
                  className="relative aspect-[9/14] bg-[#18181B] overflow-hidden text-left group"
                >
                  {project.hasThumbnail && project.thumbnailUrl ? (
                    <img
                      src={project.thumbnailUrl}
                      alt={project.name || project.slug}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#A1A1AA]">
                      <Film className="h-6 w-6" />
                    </div>
                  )}
                  <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded-[2px] bg-black/75 text-white font-mono text-[11px] tabular-nums">
                    {formatBytes(project.sizeBytes)}
                  </span>
                </button>

                <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                  <div className="text-xs font-medium text-[var(--studio-ink)] line-clamp-2 leading-snug">
                    {project.name || project.slug}
                  </div>
                  <div className="flex items-center justify-between text-xs font-medium pt-2 border-t border-[var(--studio-border)]">
                    <button
                      type="button"
                      onClick={() => navigate(`/projects/${project.slug}`)}
                      className="text-[var(--studio-secondary)] hover:text-[var(--studio-ink)]"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/publish?project=${encodeURIComponent(project.slug)}`,
                        )
                      }
                      className="text-[var(--studio-accent)] hover:underline"
                    >
                      Publish
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {confirmBulkModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-confirm-title"
        >
          <div className="w-full max-w-md rounded-[3px] bg-[var(--studio-surface)] border border-[var(--studio-border-strong)] overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex items-center justify-between">
              <h3
                id="bulk-confirm-title"
                className="text-sm font-semibold text-[var(--studio-ink)]"
              >
                Confirm Bulk Schedule
              </h3>
              <button
                type="button"
                disabled={bulkRunning}
                onClick={() => setConfirmBulkModal(false)}
                className="h-7 w-7 flex items-center justify-center rounded-[3px] text-[var(--studio-muted)] hover:bg-[var(--studio-border)] disabled:opacity-50"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-[3px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] p-2.5">
                  <div className="text-xs text-[var(--studio-muted)]">
                    Selected Videos
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-[var(--studio-ink)] font-mono tabular-nums">
                    {bulkSelectedSlugs.length} video
                    {bulkSelectedSlugs.length === 1 ? "" : "s"}
                  </div>
                </div>
                <div className="rounded-[3px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] p-2.5">
                  <div className="text-xs text-[var(--studio-muted)]">
                    Daily Pace (ICT)
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-[var(--studio-ink)]">
                    {bulkPerDay === 1
                      ? "1 / day · 7:30 PM"
                      : "2 / day · 12 & 7:30 PM"}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-medium text-[var(--studio-secondary)]">
                  Target Channels ({bulkDestIds.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {connectedDests
                    .filter((d) => bulkDestIds.includes(d.id))
                    .map((d) => (
                      <span
                        key={d.id}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[2px] bg-[var(--studio-accent-soft)] border border-[#BFDBFE] text-[var(--studio-accent)] text-xs font-medium"
                      >
                        <PlatformIcon platform={d.platform} size={13} />
                        {d.name}
                      </span>
                    ))}
                </div>
              </div>

              {selectedBulkPlatforms.includes("youtube") &&
                selectedPlaylist && (
                  <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[3px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[var(--studio-secondary)] font-medium">
                      <ListVideo className="h-3.5 w-3.5 text-[#DC2626]" />
                      YouTube Playlist
                    </span>
                    <span className="font-semibold text-[var(--studio-ink)] truncate">
                      {selectedPlaylist.title}
                    </span>
                  </div>
                )}

              <div className="space-y-1.5">
                <div className="text-xs font-medium text-[var(--studio-secondary)]">
                  Videos to Schedule
                </div>
                <div className="max-h-56 overflow-y-auto rounded-[3px] border border-[var(--studio-border)] divide-y divide-[var(--studio-border)]">
                  {unscheduled
                    .filter((p) => bulkSelectedSlugs.includes(p.slug))
                    .map((p, idx) => {
                      const alreadyOnSelected = (
                        p.postedPlatforms ?? []
                      ).filter((pl) => selectedBulkPlatforms.includes(pl));
                      return (
                        <div
                          key={p.slug}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-xs text-[var(--studio-ink)]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono text-[var(--studio-muted)] w-5 shrink-0 tabular-nums">
                              {idx + 1}.
                            </span>
                            <span className="truncate font-medium">
                              {p.name || p.slug}
                            </span>
                          </div>
                          {alreadyOnSelected.length > 0 && (
                            <span className="shrink-0 px-1.5 py-0.5 rounded-[2px] bg-[var(--studio-success-bg)] border border-[var(--studio-success-border)] text-xs font-medium text-[var(--studio-success-ink)]">
                              skips {alreadyOnSelected.join(", ")}
                            </span>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>

              <div className="p-2.5 rounded-[3px] bg-[var(--studio-accent-soft)] border border-[#BFDBFE] text-xs text-[#1E3A8A]">
                YouTube &amp; Facebook upload immediately with native future
                publish dates so your Mac can sleep safely.
              </div>
            </div>

            <div className="px-4 py-3 bg-[var(--studio-surface-subtle)] border-t border-[var(--studio-border)] flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={bulkRunning}
                onClick={() => setConfirmBulkModal(false)}
                className="h-8 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={bulkRunning}
                onClick={() => void handleBulkSchedule()}
                className="h-8 inline-flex items-center gap-1.5 px-3.5 rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-hover)] text-white text-xs font-medium disabled:opacity-50"
              >
                {bulkRunning ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CloudUpload className="h-3.5 w-3.5" />
                )}
                {bulkRunning
                  ? "Scheduling & Uploading..."
                  : "Confirm & Schedule"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
