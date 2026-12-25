import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarQuickAddModal } from "./CalendarQuickAddModal";
import {
  AlertCircle,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Film,
  ListPlus,
  ListVideo,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import {
  PlatformIcon,
  PLATFORM_NAMES,
} from "../../shared/components/PlatformIcon";
import {
  SafeDeleteModal,
  type SafeDeleteTarget,
} from "../../shared/components/SafeDeleteModal";
import { CalendarGridSkeleton } from "../../shared/components/PageLoader";
import type { StudioProject } from "../../shared/types/studio";
import {
  deleteFacebookScheduledPost,
  listFacebookScheduledPostsWithMeta,
  type FacebookScheduledPost,
} from "../facebook/api";
import {
  deleteYouTubeVideo,
  listYouTubeScheduledVideosWithMeta,
  type YouTubeVideoItem,
} from "../youtube/api";
import {
  YouTubePlaylistsModal,
  type SelectedPlaylistVideo,
} from "../youtube/YouTubePlaylistsModal";
import {
  approveCampaign,
  deleteCampaign,
  editCampaign,
  editFacebookPost,
  editYouTubeVideo,
  listCampaigns,
  retryCampaignFailed,
  type PublishCampaign,
  type SocialPlatform,
} from "./api";

interface CalendarPageProps {
  projects?: StudioProject[];
}

type PostStatus = "scheduled" | "published" | "failed" | "pending_approval";
type ViewMode = "day" | "week" | "month";

interface UnifiedPost {
  id: string;
  kind: "campaign" | "youtube" | "facebook";
  title: string;
  caption: string;
  firstComment?: string;
  isoTime: string;
  dayKey: string;
  sortMs: number;
  status: PostStatus;
  platforms: Array<{
    platform: SocialPlatform;
    accountName: string;
    jobStatus?: string;
    remoteUrl?: string;
    errorMessage?: string;
  }>;
  thumbnailUrl?: string;
  videoUrl?: string;
  externalUrl?: string;
  projectSlug?: string;
  campaign?: PublishCampaign;
  ytVideo?: YouTubeVideoItem;
  fbPost?: FacebookScheduledPost;
}

const ICT_TZ = "Asia/Phnom_Penh";

function toICTDateKey(d: Date): string {
  return d.toLocaleDateString("en-CA", { timeZone: ICT_TZ });
}

function getTodayICTKey(): string {
  return toICTDateKey(new Date());
}

function isoToICTDateKey(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return toICTDateKey(d);
}

function parseDateKey(key: string): Date {
  return new Date(`${key}T12:00:00Z`);
}

function addDaysToKey(key: string, delta: number): string {
  const d = parseDateKey(key);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function formatICTTime(iso?: string): string {
  if (!iso) return "Immediate";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString("en-US", {
    timeZone: ICT_TZ,
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatICTFull(iso?: string): string {
  if (!iso) return "Immediate";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    timeZone: ICT_TZ,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function extractICTDateAndTime(iso?: string): { date: string; time: string } {
  const d = iso ? new Date(iso) : new Date(Date.now() + 3600 * 1000);
  if (Number.isNaN(d.getTime())) {
    return { date: getTodayICTKey(), time: "19:30" };
  }
  const date = d.toLocaleDateString("en-CA", { timeZone: ICT_TZ });
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ICT_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const hh = parts.find((p) => p.type === "hour")?.value ?? "19";
  const mm = parts.find((p) => p.type === "minute")?.value ?? "30";
  return { date, time: `${hh}:${mm}` };
}

function toMs(iso?: string): number {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

const STATUS_STYLE: Record<
  PostStatus,
  { label: string; dot: string; badge: string; border: string }
> = {
  scheduled: {
    label: "Scheduled",
    dot: "bg-[#1D4ED8]",
    badge: "bg-[var(--studio-accent-soft)] text-[var(--studio-accent)] border-[#BFDBFE]",
    border: "border-l-[#1D4ED8]",
  },
  published: {
    label: "Published",
    dot: "bg-[#15803D]",
    badge: "bg-[var(--studio-success-bg)] text-[var(--studio-success-ink)] border-[var(--studio-success-border)]",
    border: "border-l-[#15803D]",
  },
  pending_approval: {
    label: "Pending Approval",
    dot: "bg-[#B45309]",
    badge: "bg-[var(--studio-warning-bg)] text-[var(--studio-warning-ink)] border-[var(--studio-warning-border)]",
    border: "border-l-[#B45309]",
  },
  failed: {
    label: "Failed",
    dot: "bg-[#B91C1C]",
    badge: "bg-[var(--studio-danger-bg)] text-[var(--studio-danger-ink)] border-[var(--studio-danger-border)]",
    border: "border-l-[#B91C1C]",
  },
};

export const CalendarPage: React.FC<CalendarPageProps> = ({ projects = [] }) => {
  const [quickAddDate, setQuickAddDate] = useState<string | null>(null);
  const [campaigns, setCampaigns] = useState<PublishCampaign[]>([]);
  const [ytVideos, setYtVideos] = useState<YouTubeVideoItem[]>([]);
  const [fbPosts, setFbPosts] = useState<FacebookScheduledPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>("week");
  const [anchorDate, setAnchorDate] = useState<string>(() => getTodayICTKey());
  const [statusFilter, setStatusFilter] = useState<PostStatus | "all">("all");
  const [platformFilter, setPlatformFilter] = useState<SocialPlatform | "all">("all");

  const [selectedPost, setSelectedPost] = useState<UnifiedPost | null>(null);
  const [editingPost, setEditingPost] = useState<UnifiedPost | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editCaption, setEditCaption] = useState("");
  const [editFirstComment, setEditFirstComment] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [editPrivacy, setEditPrivacy] = useState("public");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SafeDeleteTarget | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [playlistsModalOpen, setPlaylistsModalOpen] = useState(false);
  const [playlistModalVideos, setPlaylistModalVideos] = useState<SelectedPlaylistVideo[]>([]);

  const todayKey = useMemo(() => getTodayICTKey(), []);

  const projectBySlug = useMemo(() => {
    const map = new Map<string, StudioProject>();
    for (const p of projects) map.set(p.slug, p);
    return map;
  }, [projects]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [campaignList, ytRes, fbRes] = await Promise.all([
        listCampaigns(),
        listYouTubeScheduledVideosWithMeta(undefined, false).catch(() => ({
          videos: [] as YouTubeVideoItem[],
        })),
        listFacebookScheduledPostsWithMeta(undefined, false).catch(() => ({
          posts: [] as FacebookScheduledPost[],
        })),
      ]);
      setCampaigns(campaignList);
      setYtVideos(ytRes.videos ?? []);
      setFbPosts(fbRes.posts ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load calendar posts.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!editingPost && !selectedPost) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (editingPost) {
        setEditingPost(null);
      } else if (selectedPost) {
        setSelectedPost(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingPost, selectedPost]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3500);
  };

  const allPosts = useMemo<UnifiedPost[]>(() => {
    const posts: UnifiedPost[] = [];
    const seenRemoteIds = new Set<string>();
    const fbCampaignKeys: Array<{ ms: number; titleNorm: string; captionNorm: string }> = [];
    const ytCampaignKeys: Array<{ ms: number; titleNorm: string }> = [];
    const norm = (s?: string) => (s || "").trim().toLowerCase().slice(0, 60);
    const nowMs = Date.now();

    for (const c of campaigns) {
      if (c.status === "canceled") continue;
      const iso = c.scheduledAt || c.createdAt;
      const dayKey = isoToICTDateKey(iso);
      const cmpMs = toMs(iso);
      const hasFailed = c.jobs.some((j) => j.status === "failed");
      const allPublished =
        c.jobs.length > 0 && c.jobs.every((j) => j.status === "published");
      const status: PostStatus = hasFailed
        ? "failed"
        : c.approvalStatus === "pending_approval"
          ? "pending_approval"
          : allPublished
            ? "published"
            : "scheduled";

      for (const j of c.jobs) {
        if (j.remotePostId) {
          seenRemoteIds.add(`${j.platform}:${j.remotePostId}`);
          const tail = j.remotePostId.split("_").pop();
          if (tail) seenRemoteIds.add(`${j.platform}:${tail}`);
        }
      }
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

      const proj = projectBySlug.get(c.projectSlug);
      posts.push({
        id: `cmp:${c.id}`,
        kind: "campaign",
        title: c.title || c.projectSlug,
        caption: c.baseCaption || "",
        firstComment: c.firstComment,
        isoTime: iso,
        dayKey,
        sortMs: cmpMs,
        status,
        platforms: c.jobs.map((j) => ({
          platform: j.platform,
          accountName: j.destinationName || PLATFORM_NAMES[j.platform] || j.platform,
          jobStatus: j.status,
          remoteUrl: j.remoteUrl,
          errorMessage: j.errorMessage,
        })),
        thumbnailUrl: proj?.hasThumbnail ? proj.thumbnailUrl : undefined,
        videoUrl: proj?.hasVideo ? proj.videoUrl : undefined,
        externalUrl: c.jobs.find((j) => j.remoteUrl)?.remoteUrl,
        projectSlug: c.projectSlug,
        campaign: c,
      });
    }

    for (const v of ytVideos) {
      if (seenRemoteIds.has(`youtube:${v.id}`)) continue;
      const iso = v.publishAt || v.publishedAt || "";
      if (!iso) continue;
      const vMs = toMs(iso);
      const vTitle = norm(v.title);
      if (
        ytCampaignKeys.some(
          (k) =>
            Math.abs(k.ms - vMs) <= 120_000 &&
            k.titleNorm &&
            (vTitle.startsWith(k.titleNorm.slice(0, 24)) ||
              k.titleNorm.startsWith(vTitle.slice(0, 24))),
        )
      ) {
        continue;
      }
      const isScheduled = Boolean(v.publishAt) && toMs(v.publishAt) > nowMs;
      posts.push({
        id: `yt:${v.id}`,
        kind: "youtube",
        title: v.title,
        caption: v.description || "",
        isoTime: iso,
        dayKey: isoToICTDateKey(iso),
        sortMs: vMs,
        status: isScheduled ? "scheduled" : "published",
        platforms: [
          {
            platform: "youtube",
            accountName: v.channelTitle || "YouTube Channel",
            jobStatus: isScheduled ? "scheduled" : v.privacyStatus || "public",
            remoteUrl: v.watchUrl,
          },
        ],
        thumbnailUrl: v.thumbnailUrl,
        externalUrl: v.watchUrl,
        ytVideo: v,
      });
    }

    for (const p of fbPosts) {
      const idTail = p.id.split("_").pop();
      if (
        seenRemoteIds.has(`facebook:${p.id}`) ||
        (idTail && seenRemoteIds.has(`facebook:${idTail}`))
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
            ((k.titleNorm && fbMsg.includes(k.titleNorm.slice(0, 24))) ||
              (k.captionNorm && fbMsg.startsWith(k.captionNorm.slice(0, 24))) ||
              !fbMsg),
        )
      ) {
        continue;
      }
      const isScheduled =
        Boolean(p.scheduled_publish_time) &&
        p.scheduled_publish_time! * 1000 > nowMs;
      posts.push({
        id: `fb:${p.id}`,
        kind: "facebook",
        title: p.message || `Facebook Post (${p.id})`,
        caption: p.message || "",
        isoTime: iso,
        dayKey: isoToICTDateKey(iso),
        sortMs: fbMs,
        status: isScheduled ? "scheduled" : "published",
        platforms: [
          {
            platform: "facebook",
            accountName: "Facebook Page",
            jobStatus: isScheduled ? "scheduled" : "published",
            remoteUrl: p.permalink_url,
          },
        ],
        thumbnailUrl: p.full_picture,
        externalUrl: p.permalink_url,
        fbPost: p,
      });
    }

    return posts.sort((a, b) => a.sortMs - b.sortMs);
  }, [campaigns, ytVideos, fbPosts, projectBySlug]);

  useEffect(() => {
    if (!selectedPost) return;
    const updated = allPosts.find((p) => p.id === selectedPost.id);
    if (updated) {
      setSelectedPost(updated);
    } else {
      setSelectedPost(null);
    }
  }, [allPosts, selectedPost]);

  useEffect(() => {
    const validIds = new Set(allPosts.map((p) => p.id));
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (validIds.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [allPosts]);

  const statusCounts = useMemo(() => {
    const counts = {
      all: allPosts.length,
      scheduled: 0,
      published: 0,
      pending_approval: 0,
      failed: 0,
    };
    for (const p of allPosts) counts[p.status] += 1;
    return counts;
  }, [allPosts]);

  const filteredPosts = useMemo(() => {
    return allPosts.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (
        platformFilter !== "all" &&
        !p.platforms.some((pl) => pl.platform === platformFilter)
      ) {
        return false;
      }
      return true;
    });
  }, [allPosts, statusFilter, platformFilter]);

  const postsByDay = useMemo(() => {
    const map: Record<string, UnifiedPost[]> = {};
    for (const p of filteredPosts) {
      if (!p.dayKey) continue;
      if (!map[p.dayKey]) map[p.dayKey] = [];
      map[p.dayKey].push(p);
    }
    return map;
  }, [filteredPosts]);

  const stepPeriod = (dir: -1 | 1) => {
    if (viewMode === "day") {
      setAnchorDate((prev) => addDaysToKey(prev, dir));
    } else if (viewMode === "week") {
      setAnchorDate((prev) => addDaysToKey(prev, dir * 7));
    } else {
      const d = parseDateKey(anchorDate);
      d.setUTCDate(1);
      d.setUTCMonth(d.getUTCMonth() + dir);
      setAnchorDate(d.toISOString().slice(0, 10));
    }
  };

  const weekDays = useMemo(() => {
    const d = parseDateKey(anchorDate);
    const dow = d.getUTCDay();
    const mondayOffset = dow === 0 ? -6 : 1 - dow;
    const mondayKey = addDaysToKey(anchorDate, mondayOffset);
    return Array.from({ length: 7 }, (_, i) => {
      const key = addDaysToKey(mondayKey, i);
      const dt = parseDateKey(key);
      return {
        key,
        weekday: dt.toLocaleDateString("en-US", {
          weekday: "short",
          timeZone: "UTC",
        }),
        dayNum: dt.getUTCDate(),
        monthShort: dt.toLocaleDateString("en-US", {
          month: "short",
          timeZone: "UTC",
        }),
      };
    });
  }, [anchorDate]);

  const monthCells = useMemo(() => {
    const d = parseDateKey(anchorDate);
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth();
    const firstKey = `${year}-${String(month + 1).padStart(2, "0")}-01`;
    const firstDate = parseDateKey(firstKey);
    const firstDow = firstDate.getUTCDay();
    const startOffset = firstDow === 0 ? -6 : 1 - firstDow;
    const gridStartKey = addDaysToKey(firstKey, startOffset);

    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const totalCells = Math.ceil((Math.abs(startOffset) + daysInMonth) / 7) * 7;

    return Array.from({ length: totalCells }, (_, i) => {
      const key = addDaysToKey(gridStartKey, i);
      const cellDate = parseDateKey(key);
      return {
        key,
        dayNum: cellDate.getUTCDate(),
        inMonth: cellDate.getUTCMonth() === month,
      };
    });
  }, [anchorDate]);

  const periodLabel = useMemo(() => {
    const d = parseDateKey(anchorDate);
    if (viewMode === "day") {
      return d.toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      });
    }
    if (viewMode === "week") {
      const first = weekDays[0];
      const last = weekDays[6];
      return `${first.monthShort} ${first.dayNum} – ${last.monthShort} ${last.dayNum}, ${d.getUTCFullYear()}`;
    }
    return d.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }, [anchorDate, viewMode, weekDays]);

  const openEditModal = (post: UnifiedPost) => {
    setEditingPost(post);
    setEditTitle(post.title);
    setEditCaption(post.caption);
    setEditFirstComment(post.firstComment || "");
    const { date, time } = extractICTDateAndTime(post.isoTime);
    setEditDate(date);
    setEditTime(time);
    setEditPrivacy(post.ytVideo?.privacyStatus || "public");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPost) return;
    setSavingEdit(true);
    setError(null);
    try {
      if (editingPost.kind === "campaign" && editingPost.campaign) {
        const scheduledAt =
          editDate && editTime ? `${editDate}T${editTime}:00+07:00` : undefined;
        const res = await editCampaign(editingPost.campaign.id, {
          title: editTitle.trim(),
          baseCaption: editCaption,
          firstComment: editFirstComment,
          scheduledAt,
        });
        const synced = res.syncedPlatforms ?? [];
        const warns = res.warnings ?? [];
        if (synced.length > 0) {
          showNotice(`Updated and synced to: ${synced.join(", ")}.`);
        } else {
          showNotice("Scheduled campaign updated locally.");
        }
        if (warns.length > 0) {
          setError(`Saved locally, but some platforms could not be updated remotely: ${warns.join(" | ")}`);
        }
      } else if (editingPost.kind === "youtube" && editingPost.ytVideo) {
        await editYouTubeVideo(editingPost.ytVideo.id, {
          title: editTitle.trim(),
          description: editCaption,
          privacyStatus: editPrivacy,
        });
        showNotice("YouTube video details updated.");
      } else if (editingPost.kind === "facebook" && editingPost.fbPost) {
        await editFacebookPost(editingPost.fbPost.id, editCaption);
        showNotice("Facebook post caption updated.");
      }
      setEditingPost(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save changes.");
    } finally {
      setSavingEdit(false);
    }
  };

  const requestDelete = (post: UnifiedPost) => {
    if (post.kind === "campaign" && post.campaign) {
      const c = post.campaign;
      setDeleteTarget({
        scope: "scheduled_post",
        title: `Delete campaign "${c.title || c.projectSlug}"?`,
        itemName: `${c.projectSlug} · ${c.jobs.length} destination(s)`,
        consequences: [
          "Removes this scheduled campaign from the queue before publishing.",
          "Deletion is recorded in studio/studio.db.",
        ],
        safeNotes: ["Your local studio MP4 video file is NOT deleted."],
        onConfirm: async () => {
          await deleteCampaign(c.id);
          setSelectedPost(null);
          showNotice("Scheduled campaign deleted.");
          await load();
        },
      });
    } else if (post.kind === "youtube" && post.ytVideo) {
      const v = post.ytVideo;
      setDeleteTarget({
        scope: post.status === "scheduled" ? "scheduled_post" : "social_post",
        title: `Delete YouTube video "${v.title}"?`,
        itemName: `YouTube ID: ${v.id}`,
        platformLabel: "YouTube",
        consequences: [
          "Permanently deletes this video from YouTube and local SQLite cache.",
        ],
        safeNotes: ["Your local studio MP4 video file is NOT deleted."],
        onConfirm: async () => {
          await deleteYouTubeVideo(v.id);
          setSelectedPost(null);
          showNotice("YouTube video deleted.");
          await load();
        },
      });
    } else if (post.kind === "facebook" && post.fbPost) {
      const p = post.fbPost;
      setDeleteTarget({
        scope: post.status === "scheduled" ? "scheduled_post" : "social_post",
        title: `Delete Facebook post?`,
        itemName: p.message || p.id,
        platformLabel: "Facebook",
        consequences: [
          "Deletes this scheduled post from Facebook Page and local SQLite cache.",
        ],
        safeNotes: ["Your local studio MP4 video file is NOT deleted."],
        onConfirm: async () => {
          await deleteFacebookScheduledPost(p.id);
          setSelectedPost(null);
          showNotice("Facebook post deleted.");
          await load();
        },
      });
    }
  };

  const handleApprove = async (campaignId: string) => {
    try {
      await approveCampaign(campaignId);
      showNotice("Campaign approved for automatic publishing.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approval failed.");
    }
  };

  const handleRetry = async (campaignId: string) => {
    try {
      await retryCampaignFailed(campaignId);
      showNotice("Failed destinations queued for retry.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Retry failed.");
    }
  };

  const dayPosts = postsByDay[anchorDate] ?? [];

  const visiblePosts = useMemo(() => {
    if (viewMode === "day") return dayPosts;
    if (viewMode === "week") {
      return weekDays.flatMap((d) => postsByDay[d.key] ?? []);
    }
    return monthCells.flatMap((c) => postsByDay[c.key] ?? []);
  }, [viewMode, dayPosts, weekDays, monthCells, postsByDay]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectMode(true);
    setSelectedIds(new Set(visiblePosts.map((p) => p.id)));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const toggleSelectMode = () => {
    setSelectMode((prev) => {
      if (prev) setSelectedIds(new Set());
      return !prev;
    });
  };

  const extractYouTubeVideoId = (post: UnifiedPost): string | null => {
    if (post.ytVideo?.id) return post.ytVideo.id;
    if (post.campaign?.jobs) {
      const ytJob = post.campaign.jobs.find(
        (j) => j.platform === "youtube" && j.remotePostId,
      );
      if (ytJob?.remotePostId) return ytJob.remotePostId;
    }
    return null;
  };

  const selectedYouTubeVideos = useMemo<SelectedPlaylistVideo[]>(() => {
    const result: SelectedPlaylistVideo[] = [];
    const seen = new Set<string>();
    for (const p of allPosts) {
      if (!selectedIds.has(p.id)) continue;
      const vid = extractYouTubeVideoId(p);
      if (vid && !seen.has(vid)) {
        seen.add(vid);
        result.push({ videoId: vid, title: p.title });
      }
    }
    return result;
  }, [allPosts, selectedIds]);

  const openPlaylistsModal = (videos: SelectedPlaylistVideo[] = []) => {
    setPlaylistModalVideos(videos);
    setPlaylistsModalOpen(true);
  };

  const requestBulkDelete = () => {
    const selectedPosts = allPosts.filter((p) => selectedIds.has(p.id));
    if (selectedPosts.length === 0) return;

    const cmpCount = selectedPosts.filter((p) => p.kind === "campaign").length;
    const ytCount = selectedPosts.filter((p) => p.kind === "youtube").length;
    const fbCount = selectedPosts.filter((p) => p.kind === "facebook").length;
    const parts = [
      cmpCount > 0 ? `${cmpCount} campaign${cmpCount === 1 ? "" : "s"}` : "",
      ytCount > 0 ? `${ytCount} YouTube video${ytCount === 1 ? "" : "s"}` : "",
      fbCount > 0 ? `${fbCount} Facebook post${fbCount === 1 ? "" : "s"}` : "",
    ].filter(Boolean);

    setDeleteTarget({
      scope: "scheduled_post",
      title: `Delete ${selectedPosts.length} selected post${selectedPosts.length === 1 ? "" : "s"}?`,
      itemName: parts.join(" · "),
      consequences: [
        "Deletes all selected campaigns from the publishing queue and/or deletes selected YouTube and Facebook posts from their platforms.",
        "All deletions are recorded in studio/studio.db.",
      ],
      safeNotes: ["Your local studio MP4 video files are NOT deleted."],
      onConfirm: async () => {
        let succeeded = 0;
        let failed = 0;
        let firstError = "";
        for (const post of selectedPosts) {
          try {
            if (post.kind === "campaign" && post.campaign) {
              await deleteCampaign(post.campaign.id);
            } else if (post.kind === "youtube" && post.ytVideo) {
              await deleteYouTubeVideo(post.ytVideo.id);
            } else if (post.kind === "facebook" && post.fbPost) {
              await deleteFacebookScheduledPost(post.fbPost.id);
            }
            succeeded += 1;
          } catch (err) {
            failed += 1;
            if (!firstError) {
              firstError = err instanceof Error ? err.message : "Delete failed";
            }
          }
        }
        setSelectedIds(new Set());
        setSelectMode(false);
        if (selectedPost && selectedPosts.some((p) => p.id === selectedPost.id)) {
          setSelectedPost(null);
        }
        if (failed > 0) {
          setError(
            `Deleted ${succeeded} of ${selectedPosts.length} posts (${failed} failed: ${firstError}).`,
          );
        } else {
          showNotice(
            `Deleted ${succeeded} post${succeeded === 1 ? "" : "s"}.`,
          );
        }
        await load();
      },
    });
  };

  return (
    <div className="space-y-5 pb-6">
      <div className="sr-only" role="status" aria-live="polite">
        {notice || ""}
      </div>

      <header className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-[var(--studio-ink)]">
              Publishing Calendar
            </h1>
            <span className="px-2 py-0.5 rounded-[2px] bg-[var(--studio-surface)] border border-[var(--studio-border)] text-[11px] text-[var(--studio-muted)] font-mono">
              ICT (UTC+7)
            </span>
          </div>
          <p className="text-[13px] text-[var(--studio-muted)] mt-0.5">
            Schedule, preview, edit, and manage posts across Multi-Platform Hub, YouTube, and Facebook.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openPlaylistsModal([])}
            className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-[var(--studio-surface)] hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)] transition-colors"
            title="Create or manage YouTube playlists"
          >
            <ListVideo className="h-3.5 w-3.5 text-[#DC2626]" />
            Playlists
          </button>

          <button
            type="button"
            onClick={toggleSelectMode}
            className={`h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] border text-xs font-medium transition-colors ${
              selectMode
                ? "bg-[var(--studio-primary)] text-white border-[var(--studio-primary)]"
                : "bg-[var(--studio-surface)] text-[var(--studio-ink)] border-[var(--studio-border-strong)] hover:bg-[var(--studio-surface-subtle)]"
            }`}
            title="Select multiple posts"
          >
            <CheckSquare className="h-3.5 w-3.5" />
            {selectMode ? "Done Selecting" : "Multi-Select"}
          </button>

          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="h-8 w-8 inline-flex items-center justify-center rounded-[3px] border border-[var(--studio-border-strong)] bg-[var(--studio-surface)] hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-secondary)] disabled:opacity-50 transition-colors"
            title="Refresh calendar"
            aria-label="Refresh calendar"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>

          <button
            type="button"
            onClick={() => setQuickAddDate(anchorDate < todayKey ? todayKey : anchorDate)}
            className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-xs font-medium transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Schedule Post
          </button>
        </div>
      </header>

      <section className="studio-card p-3.5 space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center border border-[var(--studio-border-strong)] rounded-[3px] bg-[var(--studio-surface-subtle)] divide-x divide-[var(--studio-border)] text-xs overflow-hidden">
              <button
                type="button"
                onClick={() => stepPeriod(-1)}
                className="h-8 w-8 inline-flex items-center justify-center hover:bg-white text-[var(--studio-secondary)] transition-colors"
                aria-label="Previous period"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setAnchorDate(todayKey)}
                className="h-8 px-3 font-medium text-[var(--studio-ink)] hover:bg-white transition-colors"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => stepPeriod(1)}
                className="h-8 w-8 inline-flex items-center justify-center hover:bg-white text-[var(--studio-secondary)] transition-colors"
                aria-label="Next period"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="text-sm font-semibold tracking-tight text-[var(--studio-ink)]">
              {periodLabel}
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Calendar view mode"
            className="inline-flex rounded-[3px] border border-[var(--studio-border)] p-0.5 bg-[var(--studio-surface-subtle)] text-xs self-start md:self-auto"
          >
            {(["day", "week", "month"] as ViewMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                role="tab"
                aria-selected={viewMode === mode}
                onClick={() => setViewMode(mode)}
                className={`h-7 px-3 rounded-[2px] font-medium capitalize transition-colors ${
                  viewMode === mode
                    ? "bg-[var(--studio-primary)] text-white"
                    : "text-[var(--studio-secondary)] hover:text-[var(--studio-ink)]"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-2.5 border-t border-[var(--studio-border)] flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(
              [
                { id: "all", label: "All", count: statusCounts.all },
                { id: "scheduled", label: "Scheduled", count: statusCounts.scheduled },
                { id: "published", label: "Published", count: statusCounts.published },
                {
                  id: "pending_approval",
                  label: "Pending",
                  count: statusCounts.pending_approval,
                },
                { id: "failed", label: "Failed", count: statusCounts.failed },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`h-7 inline-flex items-center gap-1.5 px-2.5 rounded-[2px] border text-xs font-medium transition-colors ${
                    active
                      ? "bg-[var(--studio-accent-soft)] text-[var(--studio-accent)] border-[#93C5FD]"
                      : "bg-white text-[var(--studio-secondary)] border-[var(--studio-border)] hover:bg-[var(--studio-surface-subtle)]"
                  }`}
                >
                  {tab.id !== "all" && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${STATUS_STYLE[tab.id].dot}`}
                    />
                  )}
                  <span>{tab.label}</span>
                  <span
                    className={`px-1 py-0 rounded-[2px] text-[10px] font-mono font-semibold tabular-nums ${
                      active
                        ? "bg-white text-[var(--studio-accent)]"
                        : "bg-[var(--studio-surface-subtle)] text-[var(--studio-muted)]"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="calendar-platform-filter" className="text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
              Platform
            </label>
            <select
              id="calendar-platform-filter"
              value={platformFilter}
              onChange={(e) =>
                setPlatformFilter(e.target.value as SocialPlatform | "all")
              }
              className="h-8 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs font-medium text-[var(--studio-ink)]"
            >
              <option value="all">All Platforms</option>
              <option value="youtube">YouTube</option>
              <option value="facebook">Facebook</option>
              <option value="instagram">Instagram</option>
              <option value="tiktok">TikTok</option>
              <option value="telegram">Telegram</option>
            </select>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 px-4 py-3 rounded-[3px] bg-[var(--studio-danger-bg)] border border-[var(--studio-danger-border)] text-xs text-[var(--studio-danger-ink)]"
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="p-0.5 hover:opacity-70"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {notice && (
        <div className="flex items-center justify-between gap-2 px-4 py-3 rounded-[3px] bg-[var(--studio-success-bg)] border border-[var(--studio-success-border)] text-xs text-[var(--studio-success-ink)]">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            className="p-0.5 hover:opacity-70"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {(selectMode || selectedIds.size > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-[3px] bg-[var(--studio-accent-soft)] border border-[#BFDBFE] text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded-[2px] bg-[var(--studio-accent)] text-white font-semibold tabular-nums">
              {selectedIds.size} selected
            </span>
            <button
              type="button"
              onClick={selectAllVisible}
              disabled={visiblePosts.length === 0}
              className="h-7 px-2.5 rounded-[2px] border border-[#93C5FD] bg-white hover:bg-[#DBEAFE] text-[var(--studio-accent)] font-medium disabled:opacity-40 transition-colors"
            >
              Select All ({visiblePosts.length})
            </button>
            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={clearSelection}
                className="h-7 px-2.5 rounded-[2px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-ink)] font-medium transition-colors"
              >
                Clear
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selectedYouTubeVideos.length > 0 && (
              <button
                type="button"
                onClick={() => openPlaylistsModal(selectedYouTubeVideos)}
                className="h-7 inline-flex items-center gap-1.5 px-3 rounded-[2px] bg-[var(--studio-accent)] hover:bg-[#1E40AF] text-white font-medium transition-colors"
              >
                <ListPlus className="h-3.5 w-3.5" />
                Add to Playlist ({selectedYouTubeVideos.length})
              </button>
            )}
            <button
              type="button"
              onClick={requestBulkDelete}
              disabled={selectedIds.size === 0}
              className="h-7 inline-flex items-center gap-1.5 px-3 rounded-[2px] bg-[var(--studio-danger-ink)] hover:bg-[#7F1D1D] text-white font-medium disabled:opacity-40 transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Selected ({selectedIds.size})
            </button>
            <button
              type="button"
              onClick={toggleSelectMode}
              className="h-7 px-2.5 rounded-[2px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-ink)] font-medium transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <CalendarGridSkeleton />
      ) : viewMode === "month" ? (
        <div className="studio-card overflow-hidden">
          <div className="grid grid-cols-7 border-b border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-muted)]">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <div key={d} className="px-3 py-2 text-center sm:text-left">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-[var(--studio-border)]">
            {monthCells.map((cell) => {
              const items = postsByDay[cell.key] ?? [];
              const isToday = cell.key === todayKey;
              const isPast = cell.key < todayKey;
              return (
                <div
                  key={cell.key}
                  onClick={() => {
                    if (!isPast) setQuickAddDate(cell.key);
                  }}
                  title={isPast ? undefined : `Click to add post on ${cell.key}`}
                  className={`min-h-[144px] p-2 flex flex-col gap-1.5 transition-colors ${
                    isPast ? "cursor-default" : "cursor-pointer"
                  } ${
                    isToday
                      ? "bg-[#F8FAFF] hover:bg-[#EEF2FF]/70"
                      : isPast
                        ? cell.inMonth
                          ? "bg-[#FAFAFC]"
                          : "bg-[var(--studio-surface-subtle)] text-[var(--studio-muted)]"
                        : cell.inMonth
                          ? "bg-white hover:bg-[#F5F7FF]"
                          : "bg-[var(--studio-surface-subtle)] text-[var(--studio-muted)] hover:bg-[#EEF2FF]/50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setAnchorDate(cell.key);
                        setViewMode("day");
                      }}
                      className={`h-6 w-6 rounded-[2px] text-xs font-semibold tabular-nums flex items-center justify-center transition-colors ${
                        isToday
                          ? "bg-[var(--studio-primary)] text-white"
                          : "hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-ink)]"
                      }`}
                      title={`Open day view for ${cell.key}`}
                    >
                      {cell.dayNum}
                    </button>
                    {items.length > 0 && (
                      <span className="px-1.5 py-0 rounded-[2px] bg-[var(--studio-accent-soft)] text-[var(--studio-accent)] text-[10px] font-mono font-semibold tabular-nums">
                        {items.length}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 flex-1">
                    {items.slice(0, 4).map((post) => {
                      const st = STATUS_STYLE[post.status];
                      const isSelected = selectedIds.has(post.id);
                      return (
                        <div
                          key={post.id}
                          onClick={(e) => e.stopPropagation()}
                          className={`flex items-center gap-1 rounded-[2px] border border-l-[3px] ${st.border} transition-colors min-w-0 ${
                            isSelected
                              ? "bg-[var(--studio-accent-soft)] border-[#93C5FD]"
                              : "bg-[var(--studio-surface-subtle)] border-[var(--studio-border)] hover:bg-[var(--studio-accent-soft)] hover:border-[#BFDBFE]"
                          }`}
                        >
                          {(selectMode || isSelected) && (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelect(post.id)}
                              aria-label={`Select ${post.title}`}
                              className="ml-1.5 h-3.5 w-3.5 rounded-[2px] border-[#A1A1AA] text-[var(--studio-accent)] shrink-0 cursor-pointer"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              selectMode
                                ? toggleSelect(post.id)
                                : setSelectedPost(post)
                            }
                            className="flex-1 min-w-0 text-left px-1.5 py-1 flex items-center gap-1"
                          >
                            <span className="inline-flex items-center gap-0.5 shrink-0">
                              {Array.from(
                                new Set(
                                  post.platforms.length > 0
                                    ? post.platforms.map((pl) => pl.platform)
                                    : (["youtube"] as SocialPlatform[]),
                                ),
                              ).map((pl) => (
                                <PlatformIcon key={pl} platform={pl} size={12} />
                              ))}
                            </span>
                            <span className="text-[10px] font-mono text-[var(--studio-muted)] shrink-0 hidden sm:inline tabular-nums">
                              {formatICTTime(post.isoTime).replace(/ (AM|PM)/, "$1")}
                            </span>
                            <span className="text-[11px] font-medium text-[var(--studio-ink)] truncate">
                              {post.title}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                    {items.length > 4 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setAnchorDate(cell.key);
                          setViewMode("day");
                        }}
                        className="w-full text-left px-1.5 py-0.5 text-[11px] font-medium text-[var(--studio-accent)] hover:underline"
                      >
                        +{items.length - 4} more
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : viewMode === "week" ? (
        <div className="studio-card overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-7 divide-y md:divide-y-0 md:divide-x divide-[var(--studio-border)]">
            {weekDays.map((day) => {
              const items = postsByDay[day.key] ?? [];
              const isToday = day.key === todayKey;
              const isPast = day.key < todayKey;
              return (
                <div
                  key={day.key}
                  className={`min-h-[520px] flex flex-col ${
                    isToday ? "bg-[#F8FAFF]/60" : isPast ? "bg-[#FAFAFC]" : "bg-white"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAnchorDate(day.key);
                      setViewMode("day");
                    }}
                    className={`px-3 py-2.5 border-b border-[var(--studio-border)] flex items-center justify-between text-left transition-colors ${
                      isToday
                        ? "bg-[var(--studio-accent-soft)] hover:bg-[#DBEAFE]"
                        : "bg-[var(--studio-surface-subtle)] hover:bg-[#EFEFEF]"
                    }`}
                  >
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--studio-muted)]">
                        {day.weekday}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span
                          className={`text-[13px] font-semibold tabular-nums ${
                            isToday ? "text-[var(--studio-accent)]" : "text-[var(--studio-ink)]"
                          }`}
                        >
                          {day.monthShort} {day.dayNum}
                        </span>
                        {isToday && (
                          <span className="px-1.5 py-0 rounded-[2px] bg-[var(--studio-primary)] text-white text-[9px] font-semibold uppercase">
                            Today
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded-[2px] text-[11px] font-mono font-semibold tabular-nums ${
                        items.length > 0
                          ? "bg-[var(--studio-accent-soft)] text-[var(--studio-accent)] border border-[#BFDBFE]"
                          : "bg-white border border-[var(--studio-border)] text-[var(--studio-muted)]"
                      }`}
                    >
                      {items.length}
                    </span>
                  </button>

                  <div
                    onClick={() => {
                      if (!isPast) setQuickAddDate(day.key);
                    }}
                    title={isPast ? undefined : `Click to add post on ${day.key}`}
                    className={`p-2 space-y-2 flex-1 transition-colors ${
                      isPast ? "cursor-default" : "cursor-pointer hover:bg-[#F5F7FF]/60"
                    }`}
                  >
                    {items.length === 0 ? (
                      <div className="h-full min-h-[120px] flex items-center justify-center text-center text-[11px] text-[var(--studio-muted)]">
                        No posts
                      </div>
                    ) : (
                      items.map((post) => {
                        const st = STATUS_STYLE[post.status];
                        const isSelected = selectedIds.has(post.id);
                        return (
                          <div
                            key={post.id}
                            onClick={(e) => e.stopPropagation()}
                            className={`rounded-[3px] border border-l-[3px] ${st.border} transition-colors ${
                              isSelected
                                ? "border-[#93C5FD] bg-[var(--studio-accent-soft)]"
                                : "border-[var(--studio-border)] bg-white hover:border-[var(--studio-border-strong)]"
                            }`}
                          >
                            <div className="px-2.5 pt-2 flex items-center justify-between gap-1.5 text-[11px]">
                              <span className="font-mono font-medium text-[var(--studio-secondary)] inline-flex items-center gap-1.5 tabular-nums">
                                {(selectMode || isSelected) && (
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={() => toggleSelect(post.id)}
                                    aria-label={`Select ${post.title}`}
                                    className="h-3.5 w-3.5 rounded-[2px] border-[#A1A1AA] text-[var(--studio-accent)] cursor-pointer"
                                  />
                                )}
                                <Clock className="h-3 w-3 text-[var(--studio-muted)]" />
                                {formatICTTime(post.isoTime)}
                              </span>
                              <span
                                className={`h-2 w-2 rounded-full shrink-0 ${st.dot}`}
                                title={st.label}
                              />
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                selectMode
                                  ? toggleSelect(post.id)
                                  : setSelectedPost(post)
                              }
                              className="w-full text-left p-2.5 pt-1.5 space-y-2"
                            >
                              {post.thumbnailUrl && (
                                <div className="relative overflow-hidden rounded-[2px] bg-[#18181B] border border-[var(--studio-border)]">
                                  <img
                                    src={post.thumbnailUrl}
                                    alt=""
                                    className="w-full h-24 object-cover"
                                  />
                                </div>
                              )}

                              <div className="text-xs font-semibold text-[var(--studio-ink)] line-clamp-2 leading-snug">
                                {post.title}
                              </div>

                              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                {post.platforms.map((pl, idx) => (
                                  <span
                                    key={`${pl.platform}-${idx}`}
                                    title={`${pl.accountName} (${pl.jobStatus || post.status})`}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-[10px] font-medium text-[var(--studio-secondary)]"
                                  >
                                    <PlatformIcon platform={pl.platform} size={11} />
                                    <span className="truncate max-w-[92px]">
                                      {pl.accountName}
                                    </span>
                                  </span>
                                ))}
                              </div>
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="studio-card overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--studio-ink)] tabular-nums">
                {dayPosts.length} post{dayPosts.length === 1 ? "" : "s"}
              </span>
              <span className="text-xs text-[var(--studio-muted)] font-mono">
                {anchorDate}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setViewMode("week")}
              className="text-xs font-medium text-[var(--studio-accent)] hover:underline"
            >
              ← Back to Week
            </button>
          </div>

          {dayPosts.length === 0 ? (
            <div
              onClick={() => {
                if (anchorDate >= todayKey) setQuickAddDate(anchorDate);
              }}
              className={`p-12 text-center space-y-3 transition-colors ${
                anchorDate >= todayKey ? "cursor-pointer hover:bg-[#F5F7FF]/60" : ""
              }`}
            >
              <p className="text-sm text-[var(--studio-muted)]">
                No posts scheduled or published on this day.
              </p>
              {anchorDate >= todayKey && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setQuickAddDate(anchorDate);
                  }}
                  className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-xs font-medium transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Schedule for {anchorDate}
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[var(--studio-border)]">
              {dayPosts.map((post) => {
                const st = STATUS_STYLE[post.status];
                const isSelected = selectedIds.has(post.id);
                return (
                  <div
                    key={post.id}
                    className={`p-4 border-l-[3px] ${st.border} flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                      isSelected
                        ? "bg-[var(--studio-accent-soft)]"
                        : "bg-white hover:bg-[var(--studio-surface-subtle)]"
                    }`}
                  >
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      {(selectMode || isSelected) && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(post.id)}
                          aria-label={`Select ${post.title}`}
                          className="mt-1.5 h-4 w-4 rounded-[2px] border-[#A1A1AA] text-[var(--studio-accent)] shrink-0 cursor-pointer"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          selectMode
                            ? toggleSelect(post.id)
                            : setSelectedPost(post)
                        }
                        className="flex items-start gap-3.5 min-w-0 flex-1 text-left"
                      >
                        {post.thumbnailUrl ? (
                          <img
                            src={post.thumbnailUrl}
                            alt=""
                            className="h-20 w-14 rounded-[2px] object-cover bg-[#18181B] border border-[var(--studio-border)] shrink-0"
                          />
                        ) : (
                          <div className="h-20 w-14 rounded-[2px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-[var(--studio-muted)] flex items-center justify-center shrink-0">
                            <Film className="h-5 w-5" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] font-mono font-medium text-[var(--studio-ink)] tabular-nums">
                              <Clock className="h-3 w-3 text-[var(--studio-muted)]" />
                              {formatICTTime(post.isoTime)} ICT
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-[2px] border text-[11px] font-medium ${st.badge}`}
                            >
                              {st.label}
                            </span>
                          </div>
                          <div className="text-sm font-semibold text-[var(--studio-ink)] line-clamp-2 leading-snug">
                            {post.title}
                          </div>
                          {post.caption && (
                            <div className="text-xs text-[var(--studio-muted)] line-clamp-1">
                              {post.caption}
                            </div>
                          )}
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {post.platforms.map((pl, idx) => (
                              <span
                                key={`${pl.platform}-${idx}`}
                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-[11px] font-medium text-[var(--studio-secondary)]"
                              >
                                <PlatformIcon platform={pl.platform} size={12} />
                                <span>{pl.accountName}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSelectedPost(post)}
                        className="h-8 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)] transition-colors"
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(post)}
                        className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)] transition-colors"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      {post.status === "pending_approval" && post.campaign && (
                        <button
                          type="button"
                          onClick={() => void handleApprove(post.campaign!.id)}
                          className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-[3px] bg-[#15803D] hover:bg-[#166534] text-white text-xs font-medium transition-colors"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Approve
                        </button>
                      )}
                      {post.status === "failed" && post.campaign && (
                        <button
                          type="button"
                          onClick={() => void handleRetry(post.campaign!.id)}
                          className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-[3px] bg-[var(--studio-accent)] hover:bg-[#1E40AF] text-white text-xs font-medium transition-colors"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Retry
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => requestDelete(post)}
                        className="h-8 w-8 inline-flex items-center justify-center rounded-[3px] border border-[var(--studio-border)] text-[var(--studio-muted)] hover:text-[var(--studio-danger-ink)] hover:border-[var(--studio-danger-border)] hover:bg-[var(--studio-danger-bg)] transition-colors"
                        title="Delete post"
                        aria-label={`Delete ${post.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {selectedPost && (
        <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label="Post details">
          <div
            className="fixed inset-0 bg-black/35"
            onClick={() => setSelectedPost(null)}
          />
          <aside className="relative z-10 w-full max-w-md bg-white h-full border-l border-[var(--studio-border)] flex flex-col">
            <div className="px-4 py-3 border-b border-[var(--studio-border)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`px-2 py-0.5 rounded-[2px] border text-[11px] font-medium ${
                    STATUS_STYLE[selectedPost.status].badge
                  }`}
                >
                  {STATUS_STYLE[selectedPost.status].label}
                </span>
                <span className="text-xs font-mono text-[var(--studio-muted)] truncate tabular-nums">
                  {formatICTFull(selectedPost.isoTime)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPost(null)}
                aria-label="Close post details"
                className="p-1 rounded-[2px] hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {selectedPost.videoUrl ? (
                <div className="rounded-[3px] overflow-hidden bg-black border border-[var(--studio-border)] flex justify-center">
                  <video
                    src={selectedPost.videoUrl}
                    poster={selectedPost.thumbnailUrl}
                    controls
                    className="max-h-72 w-auto"
                  />
                </div>
              ) : selectedPost.thumbnailUrl ? (
                <div className="rounded-[3px] overflow-hidden bg-[#18181B] border border-[var(--studio-border)]">
                  <img
                    src={selectedPost.thumbnailUrl}
                    alt={selectedPost.title}
                    className="w-full max-h-60 object-contain"
                  />
                </div>
              ) : (
                <div className="h-36 rounded-[3px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] flex flex-col items-center justify-center gap-1.5 text-xs text-[var(--studio-muted)]">
                  <Film className="h-6 w-6 text-[var(--studio-muted)]" />
                  <span>No local preview available</span>
                </div>
              )}

              <div className="space-y-1.5">
                <h2 className="text-sm font-semibold text-[var(--studio-ink)] leading-snug">
                  {selectedPost.title}
                </h2>
                {selectedPost.caption && (
                  <p className="text-xs text-[var(--studio-secondary)] whitespace-pre-wrap leading-relaxed bg-[var(--studio-surface-subtle)] p-3 rounded-[3px] border border-[var(--studio-border)]">
                    {selectedPost.caption}
                  </p>
                )}
                {selectedPost.firstComment && (
                  <div className="text-xs text-[var(--studio-secondary)] pt-1">
                    <span className="font-semibold text-[var(--studio-ink)]">
                      First Comment:{" "}
                    </span>
                    {selectedPost.firstComment}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--studio-muted)]">
                  Destinations ({selectedPost.platforms.length})
                </div>
                <div className="border border-[var(--studio-border)] rounded-[3px] divide-y divide-[var(--studio-border)]">
                  {selectedPost.platforms.map((pl, idx) => (
                    <div
                      key={`${pl.platform}-${idx}`}
                      className="px-3 py-2.5 flex items-start justify-between gap-2 text-xs"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <PlatformIcon
                          platform={pl.platform}
                          size={16}
                          className="mt-0.5"
                        />
                        <div className="min-w-0">
                          <div className="font-medium text-[var(--studio-ink)] truncate">
                            {pl.accountName}
                          </div>
                          <div className="text-[11px] text-[var(--studio-muted)] capitalize">
                            {pl.jobStatus || selectedPost.status}
                          </div>
                          {pl.errorMessage && (
                            <div className="mt-1 text-[11px] text-[var(--studio-danger-ink)]">
                              {pl.errorMessage}
                            </div>
                          )}
                        </div>
                      </div>
                      {pl.remoteUrl && (
                        <a
                          href={pl.remoteUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--studio-accent)] hover:underline shrink-0"
                        >
                          Open <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEditModal(selectedPost)}
                  className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  {selectedPost.kind === "campaign"
                    ? "Edit / Reschedule"
                    : "Edit Details"}
                </button>

                {(() => {
                  const ytId = extractYouTubeVideoId(selectedPost);
                  if (!ytId) return null;
                  return (
                    <button
                      type="button"
                      onClick={() =>
                        openPlaylistsModal([
                          { videoId: ytId, title: selectedPost.title },
                        ])
                      }
                      className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)]"
                    >
                      <ListPlus className="h-3.5 w-3.5 text-[#DC2626]" />
                      Add to Playlist
                    </button>
                  );
                })()}

                {selectedPost.status === "pending_approval" &&
                  selectedPost.campaign && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleApprove(selectedPost.campaign!.id)
                      }
                      className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] bg-[#15803D] hover:bg-[#166534] text-white text-xs font-medium"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Approve
                    </button>
                  )}

                {selectedPost.status === "failed" && selectedPost.campaign && (
                  <button
                    type="button"
                    onClick={() => void handleRetry(selectedPost.campaign!.id)}
                    className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] bg-[var(--studio-accent)] hover:bg-[#1E40AF] text-white text-xs font-medium"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retry Failed
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => requestDelete(selectedPost)}
                className="h-8 inline-flex items-center gap-1 px-2.5 rounded-[3px] text-xs font-medium text-[var(--studio-danger-ink)] hover:bg-[var(--studio-danger-bg)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </div>
          </aside>
        </div>
      )}

      {editingPost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="calendar-edit-title"
        >
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="w-full max-w-lg studio-card overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[var(--studio-border)] flex items-center justify-between bg-[var(--studio-surface-subtle)]">
              <h3 id="calendar-edit-title" className="text-sm font-semibold text-[var(--studio-ink)]">
                {editingPost.kind === "campaign"
                  ? "Edit & Reschedule Post"
                  : editingPost.kind === "youtube"
                    ? "Edit YouTube Video"
                    : "Edit Facebook Post"}
              </h3>
              <button
                type="button"
                onClick={() => setEditingPost(null)}
                aria-label="Close modal"
                className="p-1 rounded-[2px] text-[var(--studio-muted)] hover:text-[var(--studio-ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              {editingPost.kind !== "facebook" && (
                <label className="block space-y-1">
                  <span className="font-medium text-[var(--studio-secondary)]">Title</span>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full h-9 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-[var(--studio-ink)]"
                  />
                </label>
              )}

              <label className="block space-y-1">
                <span className="font-medium text-[var(--studio-secondary)]">
                  {editingPost.kind === "youtube" ? "Description" : "Caption"}
                </span>
                <textarea
                  rows={4}
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  className="w-full px-3 py-2 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-[var(--studio-ink)]"
                />
              </label>

              {editingPost.kind === "campaign" && (
                <>
                  <label className="block space-y-1">
                    <span className="font-medium text-[var(--studio-secondary)]">
                      First Comment (Optional)
                    </span>
                    <input
                      type="text"
                      value={editFirstComment}
                      onChange={(e) => setEditFirstComment(e.target.value)}
                      className="w-full h-9 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-[var(--studio-ink)]"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <label className="block space-y-1">
                      <span className="font-medium text-[var(--studio-secondary)]">
                        Date (Phnom Penh ICT)
                      </span>
                      <input
                        type="date"
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value)}
                        className="w-full h-9 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white font-mono text-[var(--studio-ink)]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-medium text-[var(--studio-secondary)]">
                        Time (ICT)
                      </span>
                      <input
                        type="time"
                        value={editTime}
                        onChange={(e) => setEditTime(e.target.value)}
                        className="w-full h-9 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white font-mono text-[var(--studio-ink)]"
                      />
                    </label>
                  </div>
                </>
              )}

              {editingPost.kind === "youtube" && (
                <label className="block space-y-1">
                  <span className="font-medium text-[var(--studio-secondary)]">
                    Privacy Status
                  </span>
                  <select
                    value={editPrivacy}
                    onChange={(e) => setEditPrivacy(e.target.value)}
                    className="w-full h-9 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-[var(--studio-ink)]"
                  >
                    <option value="public">Public</option>
                    <option value="unlisted">Unlisted</option>
                    <option value="private">Private</option>
                  </select>
                </label>
              )}
            </div>

            <div className="px-4 py-3 border-t border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingPost(null)}
                className="h-8 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="h-8 inline-flex items-center gap-1.5 px-3.5 rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-xs font-medium disabled:opacity-50"
              >
                {savingEdit && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      <SafeDeleteModal
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
      />

      <YouTubePlaylistsModal
        open={playlistsModalOpen}
        onClose={() => setPlaylistsModalOpen(false)}
        selectedVideos={playlistModalVideos}
        onCompleted={(msg) => showNotice(msg)}
      />

      <CalendarQuickAddModal
        open={Boolean(quickAddDate)}
        dateKey={quickAddDate || anchorDate}
        projects={projects}
        onClose={() => setQuickAddDate(null)}
        onScheduled={(msg) => {
          showNotice(msg);
          void load();
        }}
      />
    </div>
  );
};
