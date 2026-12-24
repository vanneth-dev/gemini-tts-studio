import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  CalendarDays,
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
  dayKey: string; // YYYY-MM-DD in Asia/Phnom_Penh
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
  // Noon UTC avoids any timezone date-shift when adding/subtracting days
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
    dot: "bg-[#2563EB]",
    badge: "bg-[#EFF6FF] text-[#1D4ED8]",
    border: "border-l-[#2563EB]",
  },
  published: {
    label: "Published",
    dot: "bg-[#16A34A]",
    badge: "bg-[#F0FDF4] text-[#15803D]",
    border: "border-l-[#16A34A]",
  },
  pending_approval: {
    label: "Pending Approval",
    dot: "bg-[#D97706]",
    badge: "bg-[#FEFCE8] text-[#A16207]",
    border: "border-l-[#D97706]",
  },
  failed: {
    label: "Failed",
    dot: "bg-[#DC2626]",
    badge: "bg-[#FEF2F2] text-[#B91C1C]",
    border: "border-l-[#DC2626]",
  },
};

export const CalendarPage: React.FC<CalendarPageProps> = ({ projects = [] }) => {
  const navigate = useNavigate();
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

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3500);
  };

  // Merge campaigns + YouTube + Facebook into unified posts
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
      // Deduplicate Facebook Reels whose Graph API /scheduled_posts ID ({page}_{post}) differs from Reel video ID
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

  // Keep selectedPost synced after reloads
  useEffect(() => {
    if (!selectedPost) return;
    const updated = allPosts.find((p) => p.id === selectedPost.id);
    if (updated) {
      setSelectedPost(updated);
    } else {
      setSelectedPost(null);
    }
  }, [allPosts, selectedPost]);

  // Drop stale selections when posts reload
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

  // Date navigation helpers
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

  // Compute week days (Monday -> Sunday containing anchorDate)
  const weekDays = useMemo(() => {
    const d = parseDateKey(anchorDate);
    const dow = d.getUTCDay(); // 0=Sun..6=Sat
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

  // Compute month grid cells (Monday-aligned 5 or 6 weeks)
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

  // Edit / Reschedule handlers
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
      {/* Header & Primary Actions */}
      <header className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <span className="p-2.5 rounded-xl bg-[#2563EB] text-white shadow-2xs shrink-0">
            <CalendarDays className="h-5 w-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-[#111827]">
                Publishing Calendar
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-[#F3F4F6] border border-[#E5E7EB] text-[11px] text-[#4B5563] font-mono">
                ICT (UTC+7)
              </span>
            </div>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Schedule, preview, edit, and manage posts across Multi-Platform Hub, YouTube, and Facebook.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openPlaylistsModal([])}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-xs font-medium text-[#374151] shadow-2xs transition-colors"
            title="Create or manage YouTube playlists"
          >
            <ListVideo className="h-3.5 w-3.5 text-[#DC2626]" />
            Playlists
          </button>

          <button
            type="button"
            onClick={toggleSelectMode}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium shadow-2xs transition-colors ${
              selectMode
                ? "bg-[#111827] text-white border-[#111827]"
                : "bg-white text-[#374151] border-[#E5E7EB] hover:bg-[#F9FAFB]"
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
            className="p-2 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[#374151] shadow-2xs disabled:opacity-50 transition-colors"
            title="Refresh calendar"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>

          <button
            type="button"
            onClick={() => navigate("/publish")}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-2xs transition-colors"
          >
            <Plus className="h-4 w-4" />
            Schedule Post
          </button>
        </div>
      </header>

      {/* Unified Toolbar Card: Period Nav + View Switcher + Status & Platform Filters */}
      <section className="bg-white rounded-2xl border border-[#EAECEF] shadow-2xs p-3.5 space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            {/* Period Navigator */}
            <div className="inline-flex items-center border border-[#E5E7EB] rounded-xl bg-[#F9FAFB] divide-x divide-[#E5E7EB] text-xs overflow-hidden">
              <button
                type="button"
                onClick={() => stepPeriod(-1)}
                className="p-2 hover:bg-white text-[#374151] transition-colors"
                aria-label="Previous period"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setAnchorDate(todayKey)}
                className="px-3 py-2 font-semibold text-[#111827] hover:bg-white transition-colors"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => stepPeriod(1)}
                className="p-2 hover:bg-white text-[#374151] transition-colors"
                aria-label="Next period"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="text-base font-semibold tracking-tight text-[#111827]">
              {periodLabel}
            </div>
          </div>

          {/* Day / Week / Month Switcher */}
          <div className="inline-flex rounded-xl border border-[#E5E7EB] p-1 bg-[#F9FAFB] text-xs self-start md:self-auto">
            {(["day", "week", "month"] as ViewMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`px-3.5 py-1.5 rounded-lg font-medium capitalize transition-all ${
                  viewMode === mode
                    ? "bg-[#111827] text-white shadow-2xs"
                    : "text-[#6B7280] hover:text-[#111827]"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-2.5 border-t border-[#F3F4F6] flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
          {/* Status Filter Pills */}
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
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                    active
                      ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD] shadow-2xs"
                      : "bg-white text-[#4B5563] border-[#E5E7EB] hover:bg-[#F9FAFB]"
                  }`}
                >
                  {tab.id !== "all" && (
                    <span
                      className={`h-2 w-2 rounded-full ${STATUS_STYLE[tab.id].dot}`}
                    />
                  )}
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-semibold tabular-nums ${
                      active
                        ? "bg-white text-[#1D4ED8]"
                        : "bg-[#F3F4F6] text-[#6B7280]"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Platform Filter */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-[#6B7280]">Platform:</span>
            <select
              value={platformFilter}
              onChange={(e) =>
                setPlatformFilter(e.target.value as SocialPlatform | "all")
              }
              aria-label="Filter by platform"
              className="px-3 py-1.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] hover:bg-white text-xs font-medium text-[#374151] focus:outline-none focus:border-[#2563EB] transition-colors"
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

      {/* Feedback Banners */}
      {error && (
        <div className="flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="p-0.5 hover:opacity-70"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {notice && (
        <div className="flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534]">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-0.5 hover:opacity-70"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Multi-Select Bulk Action Bar */}
      {(selectMode || selectedIds.size > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-xs shadow-2xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-[#2563EB] text-white font-semibold tabular-nums">
              {selectedIds.size} selected
            </span>
            <button
              type="button"
              onClick={selectAllVisible}
              disabled={visiblePosts.length === 0}
              className="px-3 py-1.5 rounded-lg border border-[#93C5FD] bg-white hover:bg-[#DBEAFE] text-[#1D4ED8] font-medium disabled:opacity-40 transition-colors"
            >
              Select All ({visiblePosts.length})
            </button>
            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={clearSelection}
                className="px-3 py-1.5 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] text-[#374151] font-medium transition-colors"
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
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold transition-colors"
              >
                <ListPlus className="h-3.5 w-3.5" />
                Add to Playlist ({selectedYouTubeVideos.length})
              </button>
            )}
            <button
              type="button"
              onClick={requestBulkDelete}
              disabled={selectedIds.size === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold disabled:opacity-40 transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Selected ({selectedIds.size})
            </button>
            <button
              type="button"
              onClick={toggleSelectMode}
              className="px-3 py-1.5 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] text-[#374151] font-medium transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Calendar Views */}
      {loading ? (
        <div className="bg-white border border-[#EAECEF] rounded-2xl p-16 flex items-center justify-center gap-2.5 text-xs text-[#6B7280] shadow-2xs">
          <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
          Loading publishing calendar...
        </div>
      ) : viewMode === "month" ? (
        /* MONTHLY VIEW */
        <div className="bg-white border border-[#EAECEF] rounded-2xl overflow-hidden shadow-2xs">
          <div className="grid grid-cols-7 border-b border-[#EAECEF] bg-[#F9FAFB] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <div key={d} className="px-3 py-2.5 text-center sm:text-left">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-[#EAECEF]">
            {monthCells.map((cell) => {
              const items = postsByDay[cell.key] ?? [];
              const isToday = cell.key === todayKey;
              return (
                <div
                  key={cell.key}
                  className={`min-h-[148px] p-2 sm:p-2.5 flex flex-col gap-1.5 transition-colors ${
                    isToday
                      ? "bg-[#F8FAFF]"
                      : cell.inMonth
                        ? "bg-white"
                        : "bg-[#FAFAF8] text-[#9CA3AF]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        setAnchorDate(cell.key);
                        setViewMode("day");
                      }}
                      className={`h-7 w-7 rounded-full text-xs font-semibold flex items-center justify-center transition-colors ${
                        isToday
                          ? "bg-[#2563EB] text-white shadow-2xs"
                          : "hover:bg-[#F3F4F6] text-[#111827]"
                      }`}
                    >
                      {cell.dayNum}
                    </button>
                    {items.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#1D4ED8] text-[10px] font-mono font-semibold">
                        {items.length}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1.5 flex-1">
                    {items.slice(0, 4).map((post) => {
                      const st = STATUS_STYLE[post.status];
                      const isSelected = selectedIds.has(post.id);
                      return (
                        <button
                          key={post.id}
                          type="button"
                          onClick={() =>
                            selectMode
                              ? toggleSelect(post.id)
                              : setSelectedPost(post)
                          }
                          className={`w-full text-left px-2 py-1.5 rounded-lg border border-l-[3px] ${st.border} transition-all flex items-center gap-1.5 min-w-0 ${
                            isSelected
                              ? "bg-[#EFF6FF] border-[#93C5FD] ring-1 ring-[#2563EB]"
                              : "bg-[#F9FAFB] border-[#EAECEF] hover:bg-[#EFF6FF] hover:border-[#BFDBFE]"
                          }`}
                        >
                          {(selectMode || isSelected) && (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelect(post.id)}
                              onClick={(e) => e.stopPropagation()}
                              aria-label={`Select ${post.title}`}
                              className="h-3.5 w-3.5 rounded border-[#9CA3AF] text-[#2563EB] shrink-0 cursor-pointer"
                            />
                          )}
                          <span className="inline-flex items-center gap-0.5 shrink-0">
                            {Array.from(
                              new Set(
                                post.platforms.length > 0
                                  ? post.platforms.map((pl) => pl.platform)
                                  : (["youtube"] as SocialPlatform[]),
                              ),
                            ).map((pl) => (
                              <PlatformIcon key={pl} platform={pl} size={13} />
                            ))}
                          </span>
                          <span className="text-[10px] font-mono text-[#6B7280] shrink-0 hidden sm:inline">
                            {formatICTTime(post.isoTime).replace(/ (AM|PM)/, "$1")}
                          </span>
                          <span className="text-[11px] font-medium text-[#111827] truncate">
                            {post.title}
                          </span>
                        </button>
                      );
                    })}
                    {items.length > 4 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAnchorDate(cell.key);
                          setViewMode("day");
                        }}
                        className="w-full text-left px-2 py-0.5 text-[11px] font-semibold text-[#2563EB] hover:underline"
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
        /* WEEKLY VIEW — Tall, Spacious Columns & High-Clarity Post Cards */
        <div className="bg-white border border-[#EAECEF] rounded-2xl overflow-hidden shadow-2xs">
          <div className="grid grid-cols-1 md:grid-cols-7 divide-y md:divide-y-0 md:divide-x divide-[#EAECEF]">
            {weekDays.map((day) => {
              const items = postsByDay[day.key] ?? [];
              const isToday = day.key === todayKey;
              return (
                <div
                  key={day.key}
                  className={`min-h-[540px] flex flex-col ${
                    isToday ? "bg-[#F8FAFF]/80" : "bg-white"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAnchorDate(day.key);
                      setViewMode("day");
                    }}
                    className={`px-3.5 py-3 border-b border-[#EAECEF] flex items-center justify-between text-left transition-colors ${
                      isToday
                        ? "bg-[#EFF6FF]/75 hover:bg-[#DBEAFE]/60"
                        : "bg-[#FAFAFA] hover:bg-[#F3F4F6]"
                    }`}
                  >
                    <div>
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                        {day.weekday}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span
                          className={`text-sm font-semibold ${
                            isToday ? "text-[#2563EB]" : "text-[#111827]"
                          }`}
                        >
                          {day.monthShort} {day.dayNum}
                        </span>
                        {isToday && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#2563EB] text-white text-[9px] font-semibold uppercase">
                            Today
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold ${
                        items.length > 0
                          ? "bg-[#EFF6FF] text-[#1D4ED8] border border-[#DBEAFE]"
                          : "bg-[#F3F4F6] text-[#9CA3AF]"
                      }`}
                    >
                      {items.length}
                    </span>
                  </button>

                  <div className="p-2.5 space-y-2.5 flex-1">
                    {items.length === 0 ? (
                      <div className="h-full min-h-[120px] flex flex-col items-center justify-center text-center gap-1.5 text-[11px] text-[#9CA3AF]">
                        <span>No posts</span>
                      </div>
                    ) : (
                      items.map((post) => {
                        const st = STATUS_STYLE[post.status];
                        const isSelected = selectedIds.has(post.id);
                        return (
                          <div
                            key={post.id}
                            onClick={() =>
                              selectMode
                                ? toggleSelect(post.id)
                                : setSelectedPost(post)
                            }
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                if (selectMode) toggleSelect(post.id);
                                else setSelectedPost(post);
                              }
                            }}
                            className={`group p-2.5 rounded-xl border border-l-[3px] ${st.border} transition-all cursor-pointer space-y-2 ${
                              isSelected
                                ? "border-[#93C5FD] ring-2 ring-[#2563EB] bg-[#EFF6FF]/70 shadow-xs"
                                : "border-[#EAECEF] bg-white hover:border-[#93C5FD] hover:shadow-sm"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5 text-[11px]">
                              <span className="font-mono font-medium text-[#374151] inline-flex items-center gap-1.5">
                                {(selectMode || isSelected) && (
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={() => toggleSelect(post.id)}
                                    onClick={(e) => e.stopPropagation()}
                                    aria-label={`Select ${post.title}`}
                                    className="h-3.5 w-3.5 rounded border-[#9CA3AF] text-[#2563EB] cursor-pointer"
                                  />
                                )}
                                <Clock className="h-3 w-3 text-[#9CA3AF]" />
                                {formatICTTime(post.isoTime)}
                              </span>
                              <span
                                className={`h-2.5 w-2.5 rounded-full shrink-0 ${st.dot}`}
                                title={st.label}
                              />
                            </div>

                            {post.thumbnailUrl && (
                              <div className="relative overflow-hidden rounded-lg bg-[#111827] border border-black/10">
                                <img
                                  src={post.thumbnailUrl}
                                  alt=""
                                  className="w-full h-24 object-cover group-hover:scale-[1.03] transition-transform duration-200"
                                />
                              </div>
                            )}

                            <div className="text-[12.5px] font-semibold text-[#111827] line-clamp-2 leading-snug">
                              {post.title}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              {post.platforms.map((pl, idx) => (
                                <span
                                  key={`${pl.platform}-${idx}`}
                                  title={`${pl.accountName} (${pl.jobStatus || post.status})`}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#F9FAFB] border border-[#EAECEF] text-[10px] font-medium text-[#4B5563]"
                                >
                                  <PlatformIcon platform={pl.platform} size={12} />
                                  <span className="truncate max-w-[92px]">
                                    {pl.accountName}
                                  </span>
                                </span>
                              ))}
                            </div>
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
        /* DAILY VIEW — Spacious Timeline Cards */
        <div className="bg-white border border-[#EAECEF] rounded-2xl overflow-hidden shadow-2xs">
          <div className="px-5 py-3.5 border-b border-[#EAECEF] bg-[#F9FAFB] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-[#111827]">
                {dayPosts.length} post{dayPosts.length === 1 ? "" : "s"}
              </span>
              <span className="text-xs text-[#6B7280] font-mono">
                {anchorDate}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setViewMode("week")}
              className="text-xs font-medium text-[#2563EB] hover:underline"
            >
              ← Back to Week
            </button>
          </div>

          {dayPosts.length === 0 ? (
            <div className="p-14 text-center space-y-3">
              <p className="text-sm text-[#6B7280]">
                No posts scheduled or published on this day.
              </p>
              <button
                type="button"
                onClick={() => navigate("/publish")}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-xs font-semibold transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                Schedule for this day
              </button>
            </div>
          ) : (
            <div className="p-4 space-y-3 bg-[#F8F9FA]">
              {dayPosts.map((post) => {
                const st = STATUS_STYLE[post.status];
                const isSelected = selectedIds.has(post.id);
                return (
                  <div
                    key={post.id}
                    className={`p-4 rounded-xl border border-l-4 ${st.border} flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all ${
                      isSelected
                        ? "bg-[#EFF6FF]/85 border-[#93C5FD] shadow-xs"
                        : "bg-white border-[#EAECEF] hover:border-[#CBD5E1] hover:shadow-xs"
                    }`}
                  >
                    <div
                      onClick={() =>
                        selectMode
                          ? toggleSelect(post.id)
                          : setSelectedPost(post)
                      }
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          if (selectMode) toggleSelect(post.id);
                          else setSelectedPost(post);
                        }
                      }}
                      className="flex items-start gap-4 min-w-0 flex-1 cursor-pointer"
                    >
                      {(selectMode || isSelected) && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(post.id)}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Select ${post.title}`}
                          className="mt-1.5 h-4 w-4 rounded border-[#9CA3AF] text-[#2563EB] shrink-0 cursor-pointer"
                        />
                      )}
                      {post.thumbnailUrl ? (
                        <img
                          src={post.thumbnailUrl}
                          alt=""
                          className="h-20 w-14 rounded-lg object-cover bg-[#111827] border border-black/10 shrink-0"
                        />
                      ) : (
                        <div className="h-20 w-14 rounded-lg bg-[#F3F4F6] text-[#9CA3AF] flex items-center justify-center shrink-0">
                          <Film className="h-5 w-5" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F3F4F6] font-mono font-semibold text-[#111827]">
                            <Clock className="h-3 w-3 text-[#6B7280]" />
                            {formatICTTime(post.isoTime)} ICT
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${st.badge}`}
                          >
                            {st.label}
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-[#111827] line-clamp-2 leading-snug">
                          {post.title}
                        </div>
                        {post.caption && (
                          <div className="text-xs text-[#6B7280] line-clamp-1">
                            {post.caption}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {post.platforms.map((pl, idx) => (
                            <span
                              key={`${pl.platform}-${idx}`}
                              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#F9FAFB] border border-[#EAECEF] text-[11px] font-medium text-[#4B5563]"
                            >
                              <PlatformIcon platform={pl.platform} size={13} />
                              <span>{pl.accountName}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSelectedPost(post)}
                        className="px-3 py-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-xs font-medium text-[#374151] transition-colors"
                      >
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(post)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-xs font-medium text-[#374151] transition-colors"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      {post.status === "pending_approval" && post.campaign && (
                        <button
                          type="button"
                          onClick={() => void handleApprove(post.campaign!.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-medium transition-colors"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Approve
                        </button>
                      )}
                      {post.status === "failed" && post.campaign && (
                        <button
                          type="button"
                          onClick={() => void handleRetry(post.campaign!.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium transition-colors"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Retry
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => requestDelete(post)}
                        className="p-2 rounded-lg border border-[#E5E7EB] text-[#6B7280] hover:text-[#DC2626] hover:border-[#FECACA] hover:bg-[#FEF2F2] transition-colors"
                        title="Delete post"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Slide-Over Video Preview & Publishing Details Drawer */}
      {selectedPost && (
        <div className="fixed inset-0 z-40 flex justify-end">
          <div
            className="fixed inset-0 bg-black/35"
            onClick={() => setSelectedPost(null)}
          />
          <aside className="relative z-10 w-full max-w-md bg-white h-full border-l border-[#E5E7EB] shadow-2xl flex flex-col">
            <div className="px-4 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                    STATUS_STYLE[selectedPost.status].badge
                  }`}
                >
                  {STATUS_STYLE[selectedPost.status].label}
                </span>
                <span className="text-xs font-mono text-[#6B7280] truncate">
                  {formatICTFull(selectedPost.isoTime)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPost(null)}
                className="p-1 rounded hover:bg-[#F3F4F6] text-[#6B7280]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Video / Thumbnail Preview */}
              {selectedPost.videoUrl ? (
                <div className="rounded-md overflow-hidden bg-black border border-[#E5E7EB] flex justify-center">
                  <video
                    src={selectedPost.videoUrl}
                    poster={selectedPost.thumbnailUrl}
                    controls
                    className="max-h-72 w-auto"
                  />
                </div>
              ) : selectedPost.thumbnailUrl ? (
                <div className="rounded-md overflow-hidden bg-[#14171F] border border-[#E5E7EB]">
                  <img
                    src={selectedPost.thumbnailUrl}
                    alt={selectedPost.title}
                    className="w-full max-h-60 object-contain"
                  />
                </div>
              ) : (
                <div className="h-36 rounded-md bg-[#F9FAFB] border border-[#E5E7EB] flex flex-col items-center justify-center gap-1.5 text-xs text-[#6B7280]">
                  <Film className="h-6 w-6 text-[#9CA3AF]" />
                  <span>No local preview available</span>
                </div>
              )}

              {/* Title & Caption */}
              <div className="space-y-1.5">
                <h2 className="text-sm font-semibold text-[#14171F] leading-snug">
                  {selectedPost.title}
                </h2>
                {selectedPost.caption && (
                  <p className="text-xs text-[#4B5563] whitespace-pre-wrap leading-relaxed bg-[#FAFAF8] p-3 rounded border border-[#ECEEEB]">
                    {selectedPost.caption}
                  </p>
                )}
                {selectedPost.firstComment && (
                  <div className="text-xs text-[#5B6270] pt-1">
                    <span className="font-semibold text-[#374151]">
                      First Comment:{" "}
                    </span>
                    {selectedPost.firstComment}
                  </div>
                )}
              </div>

              {/* Destination Accounts & Job Breakdown */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  Destinations ({selectedPost.platforms.length})
                </div>
                <div className="border border-[#E5E7EB] rounded-md divide-y divide-[#F3F4F6]">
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
                          <div className="font-medium text-[#14171F] truncate">
                            {pl.accountName}
                          </div>
                          <div className="text-[11px] text-[#6B7280] capitalize">
                            {pl.jobStatus || selectedPost.status}
                          </div>
                          {pl.errorMessage && (
                            <div className="mt-1 text-[11px] text-[#B91C1C]">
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
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline shrink-0"
                        >
                          Open <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Drawer Footer Actions */}
            <div className="p-4 border-t border-[#E5E7EB] bg-[#FAFAF8] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEditModal(selectedPost)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] text-xs font-medium text-[#14171F]"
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] text-xs font-medium text-[#14171F]"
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-medium"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Approve
                    </button>
                  )}

                {selectedPost.status === "failed" && selectedPost.campaign && (
                  <button
                    type="button"
                    onClick={() => void handleRetry(selectedPost.campaign!.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retry Failed
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => requestDelete(selectedPost)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Edit & Reschedule Modal */}
      {editingPost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="w-full max-w-lg bg-white border border-[#E5E7EB] rounded-lg shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between bg-[#FAFAF8]">
              <h3 className="text-sm font-semibold text-[#14171F]">
                {editingPost.kind === "campaign"
                  ? "Edit & Reschedule Post"
                  : editingPost.kind === "youtube"
                    ? "Edit YouTube Video"
                    : "Edit Facebook Post"}
              </h3>
              <button
                type="button"
                onClick={() => setEditingPost(null)}
                className="p-1 text-[#6B7280] hover:text-[#14171F]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              {editingPost.kind !== "facebook" && (
                <label className="block space-y-1">
                  <span className="font-medium text-[#374151]">Title</span>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-[#D1D5DB] focus:outline-none focus:border-[#2563EB]"
                  />
                </label>
              )}

              <label className="block space-y-1">
                <span className="font-medium text-[#374151]">
                  {editingPost.kind === "youtube" ? "Description" : "Caption"}
                </span>
                <textarea
                  rows={4}
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-[#D1D5DB] focus:outline-none focus:border-[#2563EB]"
                />
              </label>

              {editingPost.kind === "campaign" && (
                <>
                  <label className="block space-y-1">
                    <span className="font-medium text-[#374151]">
                      First Comment (Optional)
                    </span>
                    <input
                      type="text"
                      value={editFirstComment}
                      onChange={(e) => setEditFirstComment(e.target.value)}
                      className="w-full px-3 py-2 rounded-md border border-[#D1D5DB] focus:outline-none focus:border-[#2563EB]"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <label className="block space-y-1">
                      <span className="font-medium text-[#374151]">
                        Date (Phnom Penh ICT)
                      </span>
                      <input
                        type="date"
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-md border border-[#D1D5DB] font-mono focus:outline-none focus:border-[#2563EB]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-medium text-[#374151]">
                        Time (ICT)
                      </span>
                      <input
                        type="time"
                        value={editTime}
                        onChange={(e) => setEditTime(e.target.value)}
                        className="w-full px-3 py-2 rounded-md border border-[#D1D5DB] font-mono focus:outline-none focus:border-[#2563EB]"
                      />
                    </label>
                  </div>
                </>
              )}

              {editingPost.kind === "youtube" && (
                <label className="block space-y-1">
                  <span className="font-medium text-[#374151]">
                    Privacy Status
                  </span>
                  <select
                    value={editPrivacy}
                    onChange={(e) => setEditPrivacy(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-[#D1D5DB] focus:outline-none focus:border-[#2563EB]"
                  >
                    <option value="public">Public</option>
                    <option value="unlisted">Unlisted</option>
                    <option value="private">Private</option>
                  </select>
                </label>
              )}
            </div>

            <div className="px-4 py-3 border-t border-[#E5E7EB] bg-[#FAFAF8] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingPost(null)}
                className="px-3 py-1.5 rounded-md border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] text-xs font-medium text-[#374151]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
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
    </div>
  );
};
