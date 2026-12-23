import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Database,
  ExternalLink,
  Eye,
  FileText,
  Film,
  Hash,
  Image as ImageIcon,
  ListTodo,
  MessageSquare,
  Pencil,
  RefreshCw,
  Send,
  Settings2,
  Share2,
  Trash2,
  Upload,
  Users,
  X,
  Youtube,
} from "lucide-react";
import { APP_CONFIG } from "../../shared/config/configuration";
import {
  SearchableSelect,
  type SelectOption,
} from "../../shared/components/SearchableSelect";
import {
  SafeDeleteModal,
  type SafeDeleteTarget,
} from "../../shared/components/SafeDeleteModal";
import { editFacebookPost, editYouTubeVideo } from "../hub/api";
import {
  extractErrorMessage,
  formatBytes,
  type StudioProject,
} from "../../shared/types/studio";
import {
  deleteFacebookScheduledPost,
  getFacebookConfig,
  getFacebookReelStatus,
  listFacebookScheduledPostsWithMeta,
  scheduleFacebookFeedPost,
  scheduleFacebookReelFromProject,
  scheduleFacebookReelUpload,
  type FacebookConfigStatus,
  type FacebookCredentialOverride,
  type FacebookScheduledPost,
} from "../facebook/api";
import {
  deleteYouTubeVideo,
  getYouTubeConfig,
  listYouTubeScheduledVideosWithMeta,
  scheduleYouTubeVideoFromProject,
  scheduleYouTubeVideoUpload,
  type YouTubeConfigStatus,
  type YouTubeVideoItem,
} from "../youtube/api";
import { BatchSchedulePanel } from "./BatchSchedulePanel";
import { LivePostPreview } from "./LivePostPreview";
import { listPublishLogs, type PublishLogEntry } from "./logsApi";
import { parsePostTxt } from "./parsePostTxt";
import { MultiPublishPanel } from "../hub/MultiPublishPanel";

interface PublishPageProps {
  projects: StudioProject[];
}

type PublishPlatform = "facebook" | "youtube";
type ComposerMode = "hub" | "single" | "batch";
type FacebookMode = "reel" | "feed";
type VideoSource = "project" | "upload";
type RightPanelTab = "preview" | "queue" | "logs";

const QUICK_HASHTAGS = [
  "#khmertech",
  "#coding",
  "#programming",
  "#developer",
  "#shorts",
  "#reels",
];

function toDateTimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function defaultScheduleDate(): string {
  const d = new Date(Date.now() + 30 * 60 * 1000);
  d.setSeconds(0, 0);
  return toDateTimeLocalValue(d);
}

function presetDateAt(daysOffset: number, hour: number, minute: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  d.setHours(hour, minute, 0, 0);
  if (d.getTime() < Date.now() + 12 * 60 * 1000) {
    d.setDate(d.getDate() + 1);
  }
  return toDateTimeLocalValue(d);
}

function formatUnixTime(unixSec?: number): string {
  if (!unixSec) return "—";
  return new Date(unixSec * 1000).toLocaleString();
}

function formatIsoTime(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

function formatShortSchedule(publishNow: boolean, scheduleInput: string): string {
  if (publishNow) return "Now";
  const d = new Date(scheduleInput);
  if (Number.isNaN(d.getTime())) return "Scheduled";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const PublishPage: React.FC<PublishPageProps> = ({ projects }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlPlatform = searchParams.get("platform");
  const activePlatform: PublishPlatform =
    urlPlatform === "youtube" ? "youtube" : "facebook";

  const setPlatform = (next: PublishPlatform) => {
    setSearchParams({ platform: next }, { replace: true });
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  // Multi-Platform Hub vs Single vs Multi-Day Batch mode
  // Honor ?platform=youtube or ?platform=facebook directly in the URL
  const [composerMode, setComposerMode] = useState<ComposerMode>(() =>
    urlPlatform === "youtube" || urlPlatform === "facebook" ? "single" : "hub",
  );

  // Config & API Settings drawer
  const [fbConfig, setFbConfig] = useState<FacebookConfigStatus | null>(null);
  const [ytConfig, setYtConfig] = useState<YouTubeConfigStatus | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [overrideFbPageId, setOverrideFbPageId] = useState(APP_CONFIG.facebook.defaultPageId);
  const [overrideFbToken, setOverrideFbToken] = useState("");
  const [overrideYtToken, setOverrideYtToken] = useState("");

  // Right panel switcher (Preview vs Scheduled Queue)
  const [rightTab, setRightTab] = useState<RightPanelTab>(() =>
    urlPlatform === "youtube" || urlPlatform === "facebook" ? "queue" : "preview",
  );

  // Single Composer state
  const videoProjects = useMemo(() => projects.filter((p) => p.hasVideo), [projects]);
  const [fbMode, setFbMode] = useState<FacebookMode>("reel");
  const [videoSource, setVideoSource] = useState<VideoSource>("project");
  const [selectedSlug, setSelectedSlug] = useState<string>("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);

  // Thumbnail state (auto-uses project thumbnail.png OR custom uploaded PNG/JPG)
  const [useThumbnail, setUseThumbnail] = useState<boolean>(true);
  const [customThumbFile, setCustomThumbFile] = useState<File | null>(null);

  const [title, setTitle] = useState<string>("");
  const [caption, setCaption] = useState<string>("");
  const [firstComment, setFirstComment] = useState<string>("");
  const [feedLink, setFeedLink] = useState<string>("");

  // YouTube extra options (collapsed by default)
  const [showYtMore, setShowYtMore] = useState(false);
  const [tagsInput, setTagsInput] = useState("khmertech, coding, programming, shorts");
  const [categoryId, setCategoryId] = useState<string>(APP_CONFIG.youtube.defaultCategoryId);
  const [madeForKids, setMadeForKids] = useState(false);
  const [ytPrivacy, setYtPrivacy] = useState<"public" | "unlisted" | "private">("public");

  // Schedule state
  const [publishNow, setPublishNow] = useState(false);
  const [scheduleInput, setScheduleInput] = useState<string>(defaultScheduleDate);

  // Queue & SQLite cache state
  const [fbPosts, setFbPosts] = useState<FacebookScheduledPost[]>([]);
  const [ytVideos, setYtVideos] = useState<YouTubeVideoItem[]>([]);
  const [queueSource, setQueueSource] = useState<"sqlite" | "api">("sqlite");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [loadingQueue, setLoadingQueue] = useState(false);
  const [publishLogs, setPublishLogs] = useState<PublishLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Feedback state
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastFbVideoId, setLastFbVideoId] = useState<string | null>(null);
  const [fbReelStatusJson, setFbReelStatusJson] = useState<string | null>(null);
  const [checkingFbStatus, setCheckingFbStatus] = useState(false);
  const [lastYtLink, setLastYtLink] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SafeDeleteTarget | null>(null);
  const [editingFbPost, setEditingFbPost] = useState<FacebookScheduledPost | null>(null);
  const [editFbMessage, setEditFbMessage] = useState("");
  const [editingYtVideo, setEditingYtVideo] = useState<YouTubeVideoItem | null>(null);
  const [editYtTitle, setEditYtTitle] = useState("");
  const [editYtDesc, setEditYtDesc] = useState("");
  const [savingPostEdit, setSavingPostEdit] = useState(false);

  const fbOverride = useMemo<FacebookCredentialOverride | undefined>(() => {
    const pageId = overrideFbPageId.trim();
    const accessToken = overrideFbToken.trim();
    if (!pageId && !accessToken) return undefined;
    return { pageId: pageId || undefined, accessToken: accessToken || undefined };
  }, [overrideFbPageId, overrideFbToken]);

  const ytTokenOverride = overrideYtToken.trim() || undefined;
  const fbReady = Boolean(fbConfig?.configured || (overrideFbPageId.trim() && overrideFbToken.trim()));
  const ytReady = Boolean(ytConfig?.configured || ytTokenOverride);
  const activeReady = activePlatform === "facebook" ? fbReady : ytReady;

  const projectOptions = useMemo<SelectOption[]>(() => {
    return videoProjects.map((p) => {
      const meta = [formatBytes(p.sizeBytes)];
      if (p.series) meta.push(`Series: ${p.series}`);
      if (p.styleId) meta.push(p.styleId);
      if (p.hasPost) meta.push("post.txt");
      if (p.hasThumbnail) meta.push("thumb");
      return {
        value: p.slug,
        label: p.slug,
        description: meta.join(" · "),
        thumbnailUrl: p.hasThumbnail ? p.thumbnailUrl : undefined,
      };
    });
  }, [videoProjects]);

  const selectedProject = useMemo(
    () => videoProjects.find((p) => p.slug === selectedSlug) ?? null,
    [videoProjects, selectedSlug],
  );

  // Local MP4 & custom thumbnail preview URLs
  const uploadObjectUrl = useMemo(() => {
    if (!uploadFile) return null;
    return URL.createObjectURL(uploadFile);
  }, [uploadFile]);

  const customThumbUrl = useMemo(() => {
    if (!customThumbFile) return null;
    return URL.createObjectURL(customThumbFile);
  }, [customThumbFile]);

  useEffect(() => {
    return () => {
      if (uploadObjectUrl) URL.revokeObjectURL(uploadObjectUrl);
    };
  }, [uploadObjectUrl]);

  useEffect(() => {
    return () => {
      if (customThumbUrl) URL.revokeObjectURL(customThumbUrl);
    };
  }, [customThumbUrl]);

  useEffect(() => {
    if (!selectedSlug && videoProjects.length > 0) {
      setSelectedSlug(videoProjects[0].slug);
    }
  }, [videoProjects, selectedSlug]);

  // Auto-load 1-option post.txt (TITLE / TAGS / CAPTION) whenever user picks a studio project
  useEffect(() => {
    if (videoSource !== "project" || !selectedSlug) return;
    const proj = videoProjects.find((p) => p.slug === selectedSlug);
    if (!proj) return;

    setCustomThumbFile(null);
    setUseThumbnail(proj.hasThumbnail);

    if (!proj.hasPost) {
      const parsed = parsePostTxt("", proj.name);
      setTitle(parsed.title);
      return;
    }

    let cancelled = false;
    fetch(`${APP_CONFIG.apiBaseUrl}/projects/media/post/${selectedSlug}`)
      .then((r) => (r.ok ? r.text() : ""))
      .then((text) => {
        if (cancelled) return;
        const parsed = parsePostTxt(text, proj.name);
        setTitle(parsed.title);
        setTagsInput(parsed.tags);
        setFirstComment(parsed.firstComment);
        if (parsed.caption) setCaption(parsed.caption);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [videoSource, selectedSlug, videoProjects]);

  // Load configs on mount
  useEffect(() => {
    Promise.all([
      getFacebookConfig().catch(() => null),
      getYouTubeConfig().catch(() => null),
    ]).then(([fb, yt]) => {
      if (fb) setFbConfig(fb);
      if (yt) setYtConfig(yt);
    });
  }, []);

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const res = await listPublishLogs(activePlatform, 50);
      setPublishLogs(res.logs);
    } catch {
      // non-fatal
    } finally {
      setLoadingLogs(false);
    }
  }, [activePlatform]);

  const refreshQueue = useCallback(
    async (forceRefresh = false) => {
      setLoadingQueue(true);
      setErrorMsg(null);
      try {
        if (activePlatform === "facebook") {
          const res = await listFacebookScheduledPostsWithMeta(fbOverride, forceRefresh);
          setFbPosts(res.posts);
          setQueueSource(res.source);
          setLastSyncedAt(res.lastSyncedAt || null);
        } else {
          const res = await listYouTubeScheduledVideosWithMeta(ytTokenOverride, forceRefresh);
          setYtVideos(res.videos);
          setQueueSource(res.source);
          setLastSyncedAt(res.lastSyncedAt || null);
        }
        if (forceRefresh) {
          void loadLogs();
        }
      } catch (err) {
        setErrorMsg(extractErrorMessage(err));
      } finally {
        setLoadingQueue(false);
      }
    },
    [activePlatform, fbOverride, ytTokenOverride, loadLogs],
  );

  // Load cached queue from local SQLite automatically (0 external API calls)
  useEffect(() => {
    if (rightTab === "queue") {
      void refreshQueue(false);
    } else if (rightTab === "logs") {
      void loadLogs();
    }
  }, [rightTab, activePlatform, refreshQueue, loadLogs]);

  const appendHashtag = (tag: string) => {
    setCaption((prev) => {
      if (prev.includes(tag)) return prev;
      return prev.trim() ? `${prev.trim()} ${tag}` : tag;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setFbReelStatusJson(null);
    setLastFbVideoId(null);
    setLastYtLink(null);

    try {
      let unixTime: number | undefined;
      let isoTime: string | undefined;
      if (!publishNow) {
        const parsed = new Date(scheduleInput);
        if (Number.isNaN(parsed.getTime())) {
          throw new Error("Please pick a valid schedule date and time.");
        }
        unixTime = Math.floor(parsed.getTime() / 1000);
        isoTime = parsed.toISOString();
      }

      setSubmitting(true);

      if (activePlatform === "facebook") {
        if (fbMode === "feed") {
          const res = await scheduleFacebookFeedPost({
            message: caption.trim(),
            link: feedLink.trim() || undefined,
            firstComment: firstComment.trim() || undefined,
            scheduledPublishTime: unixTime,
            publishNow,
            ...fbOverride,
          });
          const commentNote = res.firstCommentId
            ? " · First comment posted ✓"
            : res.firstCommentWarning
              ? ` · Comment note: ${res.firstCommentWarning}`
              : "";
          setSuccessMsg(
            res.published
              ? `Published on Facebook Page (Post ID: ${res.postId})${commentNote}`
              : `Scheduled on Facebook for ${formatUnixTime(res.scheduledPublishTime)} (Post ID: ${res.postId})${commentNote}`,
          );
        } else {
          const res =
            videoSource === "project"
              ? await scheduleFacebookReelFromProject({
                  projectSlug: selectedSlug,
                  description: caption.trim(),
                  firstComment: firstComment.trim() || undefined,
                  scheduledPublishTime: unixTime,
                  publishNow,
                  useThumbnail,
                  thumbnailFile: customThumbFile,
                  ...fbOverride,
                })
              : await (async () => {
                  if (!uploadFile) throw new Error("Please select an MP4 file.");
                  return scheduleFacebookReelUpload({
                    file: uploadFile,
                    description: caption.trim(),
                    firstComment: firstComment.trim() || undefined,
                    scheduledPublishTime: unixTime,
                    publishNow,
                    useThumbnail,
                    thumbnailFile: customThumbFile,
                    override: fbOverride,
                  });
                })();
          setLastFbVideoId(res.videoId);
          const thumbNote = res.thumbnailUploaded
            ? " · Cover thumbnail attached ✓"
            : res.thumbnailWarning
              ? ` · Thumbnail note: ${res.thumbnailWarning}`
              : "";
          const commentNote = res.firstCommentId
            ? " · First comment posted ✓"
            : res.firstCommentWarning
              ? ` · Comment note: ${res.firstCommentWarning}`
              : "";
          setSuccessMsg(
            res.videoState === "PUBLISHED"
              ? `Reel uploaded & publishing now on Facebook (Video ID: ${res.videoId})${thumbNote}${commentNote}`
              : `Reel scheduled on Facebook for ${formatUnixTime(res.scheduledPublishTime)} (Video ID: ${res.videoId})${thumbNote}${commentNote}`,
          );
        }
      } else {
        const tags = tagsInput
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean);

        const res =
          videoSource === "project"
            ? await scheduleYouTubeVideoFromProject({
                projectSlug: selectedSlug,
                title: title.trim(),
                description: caption.trim(),
                firstComment: firstComment.trim() || undefined,
                tags,
                categoryId,
                publishAt: isoTime,
                publishNow,
                privacyStatus: ytPrivacy,
                madeForKids,
                useThumbnail,
                thumbnailFile: customThumbFile,
                accessToken: ytTokenOverride,
              })
            : await (async () => {
                if (!uploadFile) throw new Error("Please select an MP4 file.");
                return scheduleYouTubeVideoUpload({
                  file: uploadFile,
                  title: title.trim(),
                  description: caption.trim(),
                  firstComment: firstComment.trim() || undefined,
                  tags,
                  categoryId,
                  publishAt: isoTime,
                  publishNow,
                  privacyStatus: ytPrivacy,
                  madeForKids,
                  useThumbnail,
                  thumbnailFile: customThumbFile,
                  accessToken: ytTokenOverride,
                });
              })();

        setLastYtLink(res.shortsUrl || res.watchUrl);
        const thumbNote = res.thumbnailUploaded
          ? " · Thumbnail uploaded ✓"
          : res.thumbnailWarning
            ? ` · Thumbnail note: ${res.thumbnailWarning}`
            : "";
        const commentNote = res.firstCommentId
          ? " · First comment posted ✓"
          : res.firstCommentWarning
            ? ` · Comment note: ${res.firstCommentWarning}`
            : "";
        setSuccessMsg(
          publishNow
            ? `Uploaded to YouTube (${res.privacyStatus}, ID: ${res.videoId})${thumbNote}${commentNote}`
            : `Scheduled on YouTube for ${formatIsoTime(res.publishAt)} (ID: ${res.videoId})${thumbNote}${commentNote}`,
        );
      }

      // Reload from local SQLite cache & logs (0 extra API calls)
      void refreshQueue(false);
      void loadLogs();
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckFbStatus = async () => {
    if (!lastFbVideoId) return;
    setCheckingFbStatus(true);
    try {
      const res = await getFacebookReelStatus(lastFbVideoId, fbOverride);
      setFbReelStatusJson(JSON.stringify(res.status, null, 2));
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setCheckingFbStatus(false);
    }
  };

  const requestDeleteFb = (post: FacebookScheduledPost) => {
    const isScheduled = Boolean(post.scheduled_publish_time);
    setDeleteTarget({
      scope: isScheduled ? "scheduled_post" : "social_post",
      title: isScheduled
        ? "Delete scheduled Facebook post?"
        : "Permanently delete live Facebook post?",
      itemName: `${post.message ? post.message.slice(0, 70) : post.id} (${post.id})`,
      platformLabel: "Facebook Page",
      consequences: isScheduled
        ? [
            "Calls Facebook Graph API to delete this scheduled post before it publishes.",
            "Action is logged in studio/studio.db.",
          ]
        : [
            "Calls Facebook Graph API to permanently delete this post from your Facebook Page.",
            "Action is logged in studio/studio.db.",
          ],
      safeNotes: ["Your local studio MP4 video file is NOT deleted."],
      onConfirm: async () => {
        await deleteFacebookScheduledPost(post.id, fbOverride);
        setFbPosts((prev) => prev.filter((p) => p.id !== post.id));
        setSuccessMsg(`Deleted Facebook post ${post.id} (logged in SQLite).`);
        void loadLogs();
      },
    });
  };

  const requestDeleteYt = (v: YouTubeVideoItem) => {
    const isScheduled = Boolean(v.publishAt);
    setDeleteTarget({
      scope: isScheduled ? "scheduled_post" : "social_post",
      title: isScheduled
        ? `Delete scheduled YouTube video "${v.title}"?`
        : `Permanently delete live YouTube video "${v.title}"?`,
      itemName: `${v.title} (Video ID: ${v.id})`,
      platformLabel: "YouTube Channel",
      consequences: [
        "Calls YouTube Data API v3 (DELETE /videos) to permanently remove this video from your channel.",
        "Video URL, views, and comments on YouTube cannot be recovered.",
        "Deletion is logged in studio/studio.db.",
      ],
      safeNotes: ["Your local studio MP4 video file is NOT deleted."],
      onConfirm: async () => {
        await deleteYouTubeVideo(v.id, ytTokenOverride);
        setYtVideos((prev) => prev.filter((item) => item.id !== v.id));
        setSuccessMsg(`Deleted YouTube video ${v.id} (logged in SQLite).`);
        void loadLogs();
      },
    });
  };

  const handleSaveFbEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFbPost) return;
    setSavingPostEdit(true);
    setErrorMsg(null);
    try {
      await editFacebookPost(editingFbPost.id, editFbMessage.trim());
      setFbPosts((prev) =>
        prev.map((p) =>
          p.id === editingFbPost.id ? { ...p, message: editFbMessage.trim() } : p,
        ),
      );
      setEditingFbPost(null);
      setSuccessMsg(`Updated Facebook post ${editingFbPost.id} (logged in SQLite).`);
      void loadLogs();
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setSavingPostEdit(false);
    }
  };

  const handleSaveYtEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingYtVideo) return;
    setSavingPostEdit(true);
    setErrorMsg(null);
    try {
      await editYouTubeVideo(editingYtVideo.id, {
        title: editYtTitle.trim(),
        description: editYtDesc.trim(),
      });
      setYtVideos((prev) =>
        prev.map((v) =>
          v.id === editingYtVideo.id
            ? {
                ...v,
                title: editYtTitle.trim(),
                description: editYtDesc.trim() || v.description,
              }
            : v,
        ),
      );
      setEditingYtVideo(null);
      setSuccessMsg(`Updated YouTube video ${editingYtVideo.id} (logged in SQLite).`);
      void loadLogs();
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setSavingPostEdit(false);
    }
  };

  const needsVideo = activePlatform === "youtube" || fbMode === "reel";
  const previewVideoUrl =
    videoSource === "project" ? selectedProject?.videoUrl ?? null : uploadObjectUrl;
  const activeThumbPreviewUrl = useThumbnail
    ? customThumbUrl ??
      (videoSource === "project" && selectedProject?.hasThumbnail
        ? selectedProject.thumbnailUrl
        : undefined)
    : undefined;

  const scheduleSummary = formatShortSchedule(publishNow, scheduleInput);
  const queueCount = activePlatform === "facebook" ? fbPosts.length : ytVideos.length;

  const canSubmit =
    !submitting &&
    (needsVideo
      ? videoSource === "project"
        ? Boolean(selectedSlug)
        : Boolean(uploadFile)
      : Boolean(caption.trim() || feedLink.trim())) &&
    (activePlatform === "youtube" ? Boolean(title.trim()) : true);

  const primaryBtnText = submitting
    ? activePlatform === "facebook"
      ? "Sending to Facebook..."
      : "Uploading to YouTube..."
    : publishNow
      ? activePlatform === "facebook"
        ? fbMode === "reel"
          ? "Publish Reel Now"
          : "Publish Post Now"
        : "Publish to YouTube Now"
      : activePlatform === "facebook"
        ? fbMode === "reel"
          ? `Schedule Reel · ${scheduleSummary}`
          : `Schedule Post · ${scheduleSummary}`
        : `Schedule Short · ${scheduleSummary}`;

  return (
    <div className="space-y-4">
      {/* Mode Switcher Bar */}
      <div className="studio-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-md bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center">
              <Share2 className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-semibold text-[#14171F] leading-tight">
                Publishing Center
              </h1>
              <p className="text-[11px] text-[#64748B]">
                ផុសវីដេអូច្រើនផ្លេតហ្វមព្រមគ្នា
              </p>
            </div>
          </div>

          {/* Multi-Platform Hub vs Single vs Multi-Day Batch Toggle */}
          <div className="inline-flex rounded-lg border border-[#E2E5EC] p-0.5 bg-[#F6F6F3] text-xs">
            <button
              type="button"
              onClick={() => setComposerMode("hub")}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                composerMode === "hub"
                  ? "bg-white text-[#1D4ED8] shadow-xs"
                  : "text-[#525866] hover:text-[#14171F]"
              }`}
            >
              Multi-Platform Hub
            </button>
            <button
              type="button"
              onClick={() => setComposerMode("single")}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                composerMode === "single"
                  ? "bg-white text-[#14171F] shadow-xs"
                  : "text-[#525866] hover:text-[#14171F]"
              }`}
            >
              Quick Single
            </button>
            <button
              type="button"
              onClick={() => setComposerMode("batch")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors ${
                composerMode === "batch"
                  ? "bg-white text-[#1D4ED8] shadow-xs"
                  : "text-[#525866] hover:text-[#14171F]"
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Single-Platform Batch
            </button>
          </div>
        </div>

        {/* Contextual Right Controls */}
        {composerMode === "hub" ? (
          <Link
            to="/accounts"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#E2E5EC] bg-white hover:bg-[#F8FAFC] text-xs font-medium text-[#374151] transition-colors"
          >
            <Users className="h-3.5 w-3.5 text-[#2563EB]" />
            Manage Accounts
          </Link>
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPlatform("facebook")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                activePlatform === "facebook"
                  ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]"
                  : "bg-white text-[#374151] border-[#E2E5EC] hover:bg-[#F9FAFB]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  fbReady ? "bg-[#22C55E]" : "bg-[#D1D5DB]"
                }`}
              />
              <CalendarClock className="h-3.5 w-3.5" />
              Facebook Pages
            </button>

            <button
              type="button"
              onClick={() => setPlatform("youtube")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                activePlatform === "youtube"
                  ? "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]"
                  : "bg-white text-[#374151] border-[#E2E5EC] hover:bg-[#F9FAFB]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  ytReady ? "bg-[#22C55E]" : "bg-[#D1D5DB]"
                }`}
              />
              <Youtube className="h-3.5 w-3.5" />
              YouTube Shorts
            </button>

            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs border transition-colors ${
                showSettings
                  ? "bg-[#F3F4F6] text-[#14171F] border-[#9CA3AF]"
                  : "bg-white text-[#525866] border-[#E2E5EC] hover:bg-[#F9FAFB]"
              }`}
              title="API Config & Token Overrides"
            >
              <Settings2 className="h-3.5 w-3.5" />
              API Keys
            </button>
          </div>
        )}
      </div>

      {/* Collapsible API Settings Drawer (Single / Batch modes only) */}
      {composerMode !== "hub" && showSettings && (
        <div className="studio-card p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[#14171F]">
              {activePlatform === "facebook"
                ? "Facebook Graph API Configuration (.env)"
                : "YouTube Data API v3 Configuration (.env)"}
            </span>
            <span
              className={`text-[11px] font-medium px-2 py-0.5 rounded-[3px] border ${
                activeReady
                  ? "bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]"
                  : "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]"
              }`}
            >
              {activeReady ? "Connected" : "Add keys in .env or override below"}
            </span>
          </div>

          {activePlatform === "facebook" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-[11px] text-[#525866]">
                  Page ID (`.env`: {fbConfig?.pageId || "not set"})
                </span>
                <input
                  type="text"
                  value={overrideFbPageId}
                  onChange={(e) => setOverrideFbPageId(e.target.value)}
                  placeholder="Optional override Page ID"
                  className="mt-1 w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] font-mono text-xs focus:outline-none focus:border-[#3B82F6]"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-[#525866]">
                  Page Access Token (`.env`: {fbConfig?.hasAccessToken ? "configured" : "not set"})
                </span>
                <input
                  type="password"
                  value={overrideFbToken}
                  onChange={(e) => setOverrideFbToken(e.target.value)}
                  placeholder="Optional override EAAG... token"
                  className="mt-1 w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] font-mono text-xs focus:outline-none focus:border-[#3B82F6]"
                />
              </label>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <div className="p-2 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] text-[11px] text-[#525866]">
                <div>Client ID / Secret: {ytConfig?.hasClientId && ytConfig?.hasClientSecret ? "Configured in .env" : "Not set"}</div>
                <div className="mt-0.5">Refresh Token: {ytConfig?.hasRefreshToken ? "Configured (auto-refresh)" : "Not set"}</div>
              </div>
              <label className="block">
                <span className="text-[11px] text-[#525866]">
                  Bearer Access Token Override (optional)
                </span>
                <input
                  type="password"
                  value={overrideYtToken}
                  onChange={(e) => setOverrideYtToken(e.target.value)}
                  placeholder="ya29...."
                  className="mt-1 w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] font-mono text-xs focus:outline-none focus:border-[#3B82F6]"
                />
              </label>
            </div>
          )}
        </div>
      )}

      {/* MULTI-PLATFORM HUB MODE */}
      {composerMode === "hub" ? (
        <MultiPublishPanel projects={projects} />
      ) : composerMode === "batch" ? (
        <BatchSchedulePanel
          platform={activePlatform}
          projects={videoProjects}
          fbOverride={fbOverride}
          ytTokenOverride={ytTokenOverride}
          onBatchFinished={() => {
            void refreshQueue(false);
            void loadLogs();
          }}
        />
      ) : (
        <>
          {/* Alerts */}
          {errorMsg && (
            <div className="p-2.5 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="p-2.5 rounded-[4px] bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {successMsg}
              </span>
              <div className="flex items-center gap-2">
                {lastFbVideoId && (
                  <button
                    type="button"
                    onClick={() => void handleCheckFbStatus()}
                    disabled={checkingFbStatus}
                    className="px-2 py-1 rounded-[4px] bg-white border border-[#86EFAC] text-[#166534] hover:bg-[#DCFCE7] text-[11px] font-medium"
                  >
                    {checkingFbStatus ? "Checking..." : "Check Reel Status"}
                  </button>
                )}
                {lastYtLink && (
                  <a
                    href={lastYtLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] bg-white border border-[#86EFAC] text-[#166534] hover:bg-[#DCFCE7] text-[11px] font-medium"
                  >
                    Open on YouTube <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          )}
          {fbReelStatusJson && (
            <pre className="p-2.5 rounded-[4px] bg-[#0F1115] text-[#F5F7FA] text-[11px] font-mono overflow-x-auto">
              {fbReelStatusJson}
            </pre>
          )}

          {/* SINGLE POST: 2-Column 3-Step Composer + Sticky Live Preview/Queue */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="lg:col-span-7 space-y-3"
            >
              {/* STEP 1: Content, Media & Thumbnail */}
              <div className="studio-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-5 w-5 rounded-[3px] bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-[11px] font-semibold flex items-center justify-center">
                      1
                    </span>
                    <span className="text-xs font-semibold text-[#14171F]">
                      Choose Video & Thumbnail
                      <span className="ml-1 font-normal text-[#6B7280]">· វីដេអូ & រូបគម្រប</span>
                    </span>
                  </div>

                  {activePlatform === "facebook" && (
                    <div className="inline-flex rounded-md border border-[#D8DCE6] p-0.5 bg-[#F9FAFB] text-[11px]">
                      <button
                        type="button"
                        onClick={() => setFbMode("reel")}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[3px] font-medium transition-colors ${
                          fbMode === "reel"
                            ? "bg-white text-[#1D4ED8] shadow-xs"
                            : "text-[#525866]"
                        }`}
                      >
                        <Film className="h-3 w-3" />
                        9:16 Reel
                      </button>
                      <button
                        type="button"
                        onClick={() => setFbMode("feed")}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[3px] font-medium transition-colors ${
                          fbMode === "feed"
                            ? "bg-white text-[#1D4ED8] shadow-xs"
                            : "text-[#525866]"
                        }`}
                      >
                        <FileText className="h-3 w-3" />
                        Text / Link Post
                      </button>
                    </div>
                  )}
                </div>

                {needsVideo ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setVideoSource("project")}
                        className={`px-2.5 py-1 rounded-[4px] border text-xs ${
                          videoSource === "project"
                            ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE] font-medium"
                            : "bg-white text-[#525866] border-[#D1D5DB]"
                        }`}
                      >
                        Studio Project ({videoProjects.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setVideoSource("upload")}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border text-xs ${
                          videoSource === "upload"
                            ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE] font-medium"
                            : "bg-white text-[#525866] border-[#D1D5DB]"
                        }`}
                      >
                        <Upload className="h-3 w-3" />
                        Upload MP4
                      </button>
                    </div>

                    {videoSource === "project" ? (
                      <SearchableSelect
                        options={projectOptions}
                        value={selectedSlug}
                        onChange={setSelectedSlug}
                        placeholder={
                          videoProjects.length === 0
                            ? "No rendered MP4 projects found"
                            : "Search & pick a rendered project MP4..."
                        }
                        searchPlaceholder="Type project name, series, or style..."
                        disabled={videoProjects.length === 0}
                      />
                    ) : (
                      <label className="flex flex-col items-center justify-center border border-dashed border-[#D1D5DB] hover:border-[#3B82F6] rounded-[4px] p-4 bg-[#F9FAFB] cursor-pointer text-center transition-colors">
                        <Upload className="h-4 w-4 text-[#6B7280] mb-1" />
                        <span className="text-xs font-medium text-[#14171F]">
                          {uploadFile
                            ? `${uploadFile.name} (${formatBytes(uploadFile.size)})`
                            : "Click to choose an MP4 video"}
                        </span>
                        <span className="text-[11px] text-[#6B7280] mt-0.5">
                          9:16 H.264 MP4 recommended for Reels & Shorts
                        </span>
                        <input
                          type="file"
                          accept="video/mp4"
                          onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                          className="hidden"
                        />
                      </label>
                    )}

                    {/* Cover Thumbnail Bar (Auto-attaches output/thumbnail.png or lets you upload custom PNG/JPG) */}
                    <div className="p-2.5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {activeThumbPreviewUrl ? (
                          <img
                            src={activeThumbPreviewUrl}
                            alt="Cover thumbnail"
                            className="h-12 w-7 object-cover rounded-[3px] bg-[#0F1115] border border-[#D1D5DB] shrink-0"
                          />
                        ) : (
                          <div className="h-12 w-7 rounded-[3px] bg-white border border-[#D1D5DB] shrink-0 flex items-center justify-center text-[#9CA3AF]">
                            <ImageIcon className="h-3.5 w-3.5" />
                          </div>
                        )}

                        <div className="min-w-0">
                          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#14171F] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={useThumbnail}
                              onChange={(e) => setUseThumbnail(e.target.checked)}
                            />
                            Attach Custom Cover Thumbnail
                          </label>
                          <p className="text-[11px] text-[#6B7280] truncate">
                            {customThumbFile
                              ? `Custom file: ${customThumbFile.name}`
                              : videoSource === "project" && selectedProject?.hasThumbnail
                                ? "Auto-attached from output/thumbnail.png"
                                : "No thumbnail selected — upload PNG/JPG below"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <label className="px-2 py-1 rounded-md border border-[#D8DCE6] bg-white hover:bg-[#F3F4F6] text-[11px] font-medium text-[#374151] cursor-pointer">
                          {customThumbFile ? "Change" : "Upload Cover"}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={(e) => {
                              const f = e.target.files?.[0] ?? null;
                              setCustomThumbFile(f);
                              if (f) setUseThumbnail(true);
                            }}
                            className="hidden"
                          />
                        </label>
                        {customThumbFile && (
                          <button
                            type="button"
                            onClick={() => setCustomThumbFile(null)}
                            className="p-1 text-[#6B7280] hover:text-[#DC2626]"
                            title="Reset to project thumbnail"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#6B7280]">
                    Creating a standard Facebook Page Feed post (text + optional link card).
                  </p>
                )}
              </div>

              {/* STEP 2: Caption & Details */}
              <div className="studio-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-5 w-5 rounded-[3px] bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-[11px] font-semibold flex items-center justify-center">
                      2
                    </span>
                    <span className="text-xs font-semibold text-[#14171F]">
                      Write Caption
                      <span className="ml-1 font-normal text-[#6B7280]">· អត្ថបទផុស</span>
                    </span>
                  </div>
                  <span className="text-[11px] text-[#6B7280] font-mono">
                    {caption.length} chars
                  </span>
                </div>

                {activePlatform === "youtube" && (
                  <label className="block">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#374151]">
                        Video Title
                      </span>
                      <span className="text-[11px] text-[#6B7280] font-mono">
                        {title.length}/100
                      </span>
                    </div>
                    <input
                      type="text"
                      maxLength={100}
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Redis Caching ជួយឱ្យ API លឿន ១០ ដង #Shorts"
                      className="mt-1 w-full px-2.5 py-2 rounded-md border border-[#D8DCE6] text-xs text-[#14171F] focus:outline-none focus:border-[#3B82F6]"
                    />
                  </label>
                )}

                <textarea
                  rows={5}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder={
                    activePlatform === "youtube"
                      ? "Write your YouTube description & hashtags..."
                      : "Write your Khmer / English caption..."
                  }
                  className="w-full px-2.5 py-2 rounded-md border border-[#D8DCE6] text-xs text-[#14171F] leading-relaxed focus:outline-none focus:border-[#3B82F6]"
                />

                <div className="flex flex-wrap items-center gap-1.5">
                  <Hash className="h-3 w-3 text-[#9CA3AF]" />
                  {QUICK_HASHTAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => appendHashtag(tag)}
                      className="text-[11px] px-2 py-0.5 rounded-[3px] bg-[#F9FAFB] border border-[#E5E7EB] hover:border-[#BFDBFE] hover:bg-[#EFF6FF] text-[#4B5563]"
                    >
                      {tag}
                    </button>
                  ))}
                </div>

                {/* Optional First Comment (auto-posts on Publish Now; manual 1-click pin) */}
                <label className="block pt-1 border-t border-[#F3F4F6]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#374151]">
                      <MessageSquare className="h-3.5 w-3.5 text-[#3B82F6]" />
                      First Comment
                      <span className="font-normal text-[#6B7280]">· ខមិនដំបូង (optional)</span>
                    </span>
                    <span className="text-[10px] text-[#6B7280]">
                      {publishNow
                        ? "Auto-posts after publish · Pin 1-click in Studio"
                        : "Works on Post Now (APIs block comments on scheduled)"}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={firstComment}
                    onChange={(e) => setFirstComment(e.target.value)}
                    placeholder="e.g. កូដពេញនៅក្នុង GitHub bio ឬបងប្អូនចង់ឱ្យធ្វើវគ្គ ២ អត់?"
                    className="mt-1 w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs text-[#14171F] focus:outline-none focus:border-[#3B82F6]"
                  />
                </label>

                {activePlatform === "facebook" && fbMode === "feed" && (
                  <label className="block pt-1">
                    <span className="text-xs font-medium text-[#374151]">
                      Optional Link URL
                    </span>
                    <input
                      type="url"
                      value={feedLink}
                      onChange={(e) => setFeedLink(e.target.value)}
                      placeholder="https://..."
                      className="mt-1 w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs text-[#14171F] focus:outline-none focus:border-[#3B82F6]"
                    />
                  </label>
                )}

                {activePlatform === "youtube" && (
                  <div className="pt-1 border-t border-[#F3F4F6]">
                    <button
                      type="button"
                      onClick={() => setShowYtMore((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#525866] hover:text-[#14171F]"
                    >
                      {showYtMore ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                      More YouTube Options (Tags, Category, Kids)
                    </button>

                    {showYtMore && (
                      <div className="mt-2.5 grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        <label className="block">
                          <span className="text-[11px] font-medium text-[#374151]">
                            Tags (comma-separated)
                          </span>
                          <input
                            type="text"
                            value={tagsInput}
                            onChange={(e) => setTagsInput(e.target.value)}
                            className="mt-1 w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs focus:outline-none focus:border-[#3B82F6]"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[11px] font-medium text-[#374151]">
                            Category
                          </span>
                          <select
                            value={categoryId}
                            onChange={(e) => setCategoryId(e.target.value)}
                            className="mt-1 w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] bg-white text-xs focus:outline-none focus:border-[#3B82F6]"
                          >
                            <option value="28">28 · Science & Technology</option>
                            <option value="27">27 · Education</option>
                            <option value="23">23 · Comedy</option>
                            <option value="24">24 · Entertainment</option>
                            <option value="22">22 · People & Blogs</option>
                          </select>
                        </label>
                        <label className="md:col-span-2 inline-flex items-center gap-2 text-xs text-[#374151] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={madeForKids}
                            onChange={(e) => setMadeForKids(e.target.checked)}
                            className="rounded border-[#D1D5DB]"
                          />
                          Made for Kids
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* STEP 3: When to Publish + Big Primary CTA */}
              <div className="studio-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-5 w-5 rounded-[3px] bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-[11px] font-semibold flex items-center justify-center">
                      3
                    </span>
                    <span className="text-xs font-semibold text-[#14171F]">
                      When to Post
                      <span className="ml-1 font-normal text-[#6B7280]">· កំណត់ម៉ោង</span>
                    </span>
                  </div>

                  <div className="inline-flex rounded-md border border-[#D8DCE6] p-0.5 bg-[#F9FAFB] text-[11px]">
                    <button
                      type="button"
                      onClick={() => setPublishNow(false)}
                      className={`px-2.5 py-1 rounded-[3px] font-medium transition-colors ${
                        !publishNow
                          ? "bg-white text-[#14171F] shadow-xs"
                          : "text-[#525866]"
                      }`}
                    >
                      Schedule Auto
                    </button>
                    <button
                      type="button"
                      onClick={() => setPublishNow(true)}
                      className={`px-2.5 py-1 rounded-[3px] font-medium transition-colors ${
                        publishNow
                          ? "bg-white text-[#14171F] shadow-xs"
                          : "text-[#525866]"
                      }`}
                    >
                      Post Now
                    </button>
                  </div>
                </div>

                {!publishNow ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="datetime-local"
                      value={scheduleInput}
                      onChange={(e) => setScheduleInput(e.target.value)}
                      className="px-2.5 py-1.5 rounded-md border border-[#D8DCE6] bg-white text-xs text-[#14171F] focus:outline-none focus:border-[#3B82F6]"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setScheduleInput(
                            toDateTimeLocalValue(new Date(Date.now() + 15 * 60 * 1000)),
                          )
                        }
                        className="text-[11px] px-2 py-1 rounded-[3px] bg-[#F9FAFB] border border-[#E5E7EB] hover:border-[#3B82F6] text-[#374151]"
                      >
                        +15m
                      </button>
                      <button
                        type="button"
                        onClick={() => setScheduleInput(presetDateAt(0, 19, 30))}
                        className="text-[11px] px-2 py-1 rounded-[3px] bg-[#F9FAFB] border border-[#E5E7EB] hover:border-[#3B82F6] text-[#374151]"
                      >
                        7:30 PM Peak
                      </button>
                      <button
                        type="button"
                        onClick={() => setScheduleInput(presetDateAt(0, 20, 30))}
                        className="text-[11px] px-2 py-1 rounded-[3px] bg-[#F9FAFB] border border-[#E5E7EB] hover:border-[#3B82F6] text-[#374151]"
                      >
                        8:30 PM Students
                      </button>
                      <button
                        type="button"
                        onClick={() => setScheduleInput(presetDateAt(1, 19, 30))}
                        className="text-[11px] px-2 py-1 rounded-[3px] bg-[#F9FAFB] border border-[#E5E7EB] hover:border-[#3B82F6] text-[#374151]"
                      >
                        Tomorrow 7:30 PM
                      </button>
                    </div>
                  </div>
                ) : (
                  activePlatform === "youtube" && (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-[#525866]">Visibility:</span>
                      {(["public", "unlisted", "private"] as const).map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setYtPrivacy(v)}
                          className={`px-2 py-0.5 rounded-[3px] border capitalize ${
                            ytPrivacy === v
                              ? "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] font-medium"
                              : "bg-white text-[#525866] border-[#D1D5DB]"
                          }`}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  )
                )}

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[4px] text-white text-xs font-semibold transition-colors disabled:opacity-50 ${
                    activePlatform === "youtube"
                      ? "bg-[#DC2626] hover:bg-[#B91C1C]"
                      : "bg-[#3B82F6] hover:bg-[#2563EB]"
                  }`}
                >
                  <Send className="h-3.5 w-3.5" />
                  {primaryBtnText}
                </button>
              </div>
            </form>

            {/* RIGHT: Sticky Live Preview, SQLite Queue & DB Logs */}
            <div className="lg:col-span-5 lg:sticky lg:top-4 studio-card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2.5">
                <div className="inline-flex rounded-md border border-[#D8DCE6] p-0.5 bg-[#F9FAFB] text-xs">
                  <button
                    type="button"
                    onClick={() => setRightTab("preview")}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-[3px] font-medium transition-colors ${
                      rightTab === "preview"
                        ? "bg-white text-[#14171F] shadow-xs"
                        : "text-[#525866]"
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightTab("queue")}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-[3px] font-medium transition-colors ${
                      rightTab === "queue"
                        ? "bg-white text-[#14171F] shadow-xs"
                        : "text-[#525866]"
                    }`}
                  >
                    <ListTodo className="h-3.5 w-3.5" />
                    Queue ({queueCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightTab("logs")}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-[3px] font-medium transition-colors ${
                      rightTab === "logs"
                        ? "bg-white text-[#14171F] shadow-xs"
                        : "text-[#525866]"
                    }`}
                  >
                    <Database className="h-3.5 w-3.5" />
                    DB Logs
                  </button>
                </div>

                {rightTab === "queue" && (
                  <button
                    type="button"
                    onClick={() => void refreshQueue(true)}
                    disabled={loadingQueue}
                    title="Fetch latest from Facebook/YouTube API and update local SQLite DB"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[11px] font-medium text-[#1D4ED8] disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${loadingQueue ? "animate-spin" : ""}`}
                    />
                    Refresh API
                  </button>
                )}
                {rightTab === "logs" && (
                  <button
                    type="button"
                    onClick={() => void loadLogs()}
                    disabled={loadingLogs}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#D8DCE6] bg-white hover:bg-[#F9FAFB] text-[11px] text-[#374151] disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${loadingLogs ? "animate-spin" : ""}`}
                    />
                    Reload
                  </button>
                )}
              </div>

              {rightTab === "queue" && (
                <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-[3px] bg-[#F9FAFB] border border-[#E5E7EB] text-[11px] text-[#525866]">
                  <span className="inline-flex items-center gap-1">
                    <Database className="h-3 w-3 text-[#22C55E]" />
                    {queueSource === "api" ? "Synced from API → SQLite" : "Loaded from local SQLite (0 API calls)"}
                  </span>
                  <span className="font-mono text-[10px]">
                    {lastSyncedAt ? formatIsoTime(lastSyncedAt) : "Not synced yet"}
                  </span>
                </div>
              )}

              {rightTab === "logs" ? (
                publishLogs.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#6B7280] space-y-1">
                    <Database className="h-6 w-6 mx-auto text-[#9CA3AF]" />
                    <p className="font-medium text-[#374151]">No SQLite logs yet</p>
                    <p className="text-[11px]">
                      Every publish, schedule, delete, and API sync is logged to studio/studio.db.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[500px] overflow-y-auto pr-0.5">
                    {publishLogs.map((logItem) => (
                      <div
                        key={logItem.id}
                        className="p-2.5 rounded-[4px] border border-[#E5E7EB] bg-[#F9FAFB] space-y-1 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#14171F]">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                logItem.status === "ok" ? "bg-[#22C55E]" : "bg-[#EF4444]"
                              }`}
                            />
                            {logItem.action}
                            {logItem.projectSlug && (
                              <span className="text-[11px] font-mono text-[#525866]">
                                · {logItem.projectSlug}
                              </span>
                            )}
                          </span>
                          <span className="text-[10px] font-mono text-[#6B7280]">
                            {formatIsoTime(logItem.createdAt)}
                          </span>
                        </div>
                        {(logItem.title || logItem.caption) && (
                          <p className="text-[11px] text-[#374151] line-clamp-2">
                            {logItem.title || logItem.caption}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[#6B7280]">
                          {logItem.remoteId && (
                            <span className="font-mono px-1.5 py-0.5 rounded-[3px] bg-white border border-[#E5E7EB]">
                              ID: {logItem.remoteId}
                            </span>
                          )}
                          {logItem.thumbnailUploaded && (
                            <span className="px-1.5 py-0.5 rounded-[3px] bg-[#F0FDF4] text-[#15803D]">
                              Thumb ✓
                            </span>
                          )}
                          {logItem.firstCommentId && (
                            <span className="px-1.5 py-0.5 rounded-[3px] bg-[#EFF6FF] text-[#1D4ED8]">
                              Comment ✓
                            </span>
                          )}
                        </div>
                        {logItem.detail && (
                          <p className="text-[10px] text-[#6B7280] break-words">
                            {logItem.detail}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )
              ) : rightTab === "preview" ? (
                <LivePostPreview
                  platform={activePlatform}
                  fbMode={fbMode}
                  videoUrl={previewVideoUrl}
                  posterUrl={activeThumbPreviewUrl}
                  title={title}
                  caption={caption}
                  link={feedLink}
                  scheduleSummary={scheduleSummary}
                />
              ) : activePlatform === "facebook" ? (
                fbPosts.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#6B7280] space-y-1">
                    <CalendarClock className="h-6 w-6 mx-auto text-[#9CA3AF]" />
                    <p className="font-medium text-[#374151]">No scheduled Facebook posts</p>
                    <p className="text-[11px]">
                      {fbReady
                        ? "Schedule a post on the left or click Refresh."
                        : "Click API Keys above or set FACEBOOK_PAGE_ID & token in .env."}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[500px] overflow-y-auto pr-0.5">
                    {fbPosts.map((post) => (
                      <div
                        key={post.id}
                        className="p-2.5 rounded-[4px] border border-[#E5E7EB] bg-[#F9FAFB] space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-[#1D4ED8] flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatUnixTime(post.scheduled_publish_time)}
                          </span>
                          <div className="flex items-center gap-1">
                            {post.id.includes("_") && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingFbPost(post);
                                  setEditFbMessage(post.message || "");
                                }}
                                className="text-[#6B7280] hover:text-[#1D4ED8] p-0.5"
                                title="Edit Facebook Page post caption"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => requestDeleteFb(post)}
                              className="text-[#9CA3AF] hover:text-[#DC2626] p-0.5"
                              title="Delete scheduled post (2-step confirmation)"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <p className="text-xs text-[#14171F] line-clamp-3 whitespace-pre-wrap">
                          {post.message || "(No text caption)"}
                        </p>
                      </div>
                    ))}
                  </div>
                )
              ) : ytVideos.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#6B7280] space-y-1">
                  <Youtube className="h-6 w-6 mx-auto text-[#9CA3AF]" />
                  <p className="font-medium text-[#374151]">No YouTube uploads loaded</p>
                  <p className="text-[11px]">
                    {ytReady
                      ? "Schedule a Short on the left or click Refresh."
                      : "Click API Keys above or set YOUTUBE_* OAuth keys in .env."}
                  </p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
                  {ytVideos.map((v) => (
                    <div
                      key={v.id}
                      className="p-2.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] hover:bg-white transition-colors space-y-1.5"
                    >
                      <div className="flex items-start gap-2.5">
                        <a
                          href={v.shortsUrl || v.watchUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="shrink-0"
                        >
                          <img
                            src={v.thumbnailUrl || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`}
                            alt={v.title}
                            className="h-14 w-24 object-cover rounded-md bg-[#0F1115] border border-[#E5E7EB]"
                          />
                        </a>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1">
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded capitalize ${
                                  v.publishAt
                                    ? "bg-[#FEF2F2] text-[#B91C1C]"
                                    : v.privacyStatus === "public"
                                      ? "bg-[#F0FDF4] text-[#15803D]"
                                      : "bg-[#F3F4F6] text-[#4B5563]"
                                }`}
                              >
                                {v.publishAt ? "scheduled" : v.privacyStatus || "uploaded"}
                              </span>
                              <span className="text-[10px] font-mono text-[#64748B] flex items-center gap-0.5">
                                <Clock className="h-2.5 w-2.5" />
                                {v.publishAt
                                  ? formatIsoTime(v.publishAt)
                                  : v.publishedAt
                                    ? formatIsoTime(v.publishedAt)
                                    : v.id}
                              </span>
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <a
                                href={v.watchUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#6B7280] hover:text-[#1D4ED8] p-0.5"
                                title="Open on YouTube"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingYtVideo(v);
                                  setEditYtTitle(v.title || "");
                                  setEditYtDesc(v.description || "");
                                }}
                                className="text-[#6B7280] hover:text-[#1D4ED8] p-0.5"
                                title="Edit YouTube title & description"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => requestDeleteYt(v)}
                                className="text-[#9CA3AF] hover:text-[#DC2626] p-0.5"
                                title="Delete YouTube video (2-step confirmation)"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                          <p className="text-xs font-semibold text-[#14171F] line-clamp-2 leading-snug">
                            {v.title}
                          </p>
                          {v.description && (
                            <p className="text-[11px] text-[#525866] line-clamp-2 whitespace-pre-wrap">
                              {v.description}
                            </p>
                          )}
                          {(v.viewCount || v.likeCount || v.commentCount) && (
                            <div className="flex items-center gap-2.5 text-[10px] font-mono text-[#64748B] pt-0.5">
                              {v.viewCount !== undefined && <span>{Number(v.viewCount).toLocaleString()} views</span>}
                              {v.likeCount !== undefined && <span>{Number(v.likeCount).toLocaleString()} likes</span>}
                              {v.commentCount !== undefined && <span>{Number(v.commentCount).toLocaleString()} comments</span>}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Edit Facebook Post Modal */}
      {editingFbPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={(e) => void handleSaveFbEdit(e)}
            className="w-full max-w-md bg-white border border-[#E2E5EC] rounded-xl shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-2.5 border-b border-[#E5E7EB] flex items-center justify-between bg-[#F9FAFB]">
              <span className="text-xs font-semibold text-[#14171F]">
                Edit Facebook Page Post
              </span>
              <button
                type="button"
                onClick={() => setEditingFbPost(null)}
                className="text-[#6B7280] hover:text-[#14171F]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 space-y-2 text-xs">
              <textarea
                rows={4}
                value={editFbMessage}
                onChange={(e) => setEditFbMessage(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs"
              />
            </div>
            <div className="px-4 py-2.5 border-t border-[#E5E7EB] bg-[#F9FAFB] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingFbPost(null)}
                className="px-3 py-1.5 rounded-md border border-[#D8DCE6] bg-white text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPostEdit}
                className="px-3.5 py-1.5 rounded-[4px] bg-[#3B82F6] text-white text-xs font-semibold disabled:opacity-50"
              >
                {savingPostEdit ? "Updating..." : "Save to Facebook"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit YouTube Video Modal */}
      {editingYtVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={(e) => void handleSaveYtEdit(e)}
            className="w-full max-w-md bg-white border border-[#E2E5EC] rounded-xl shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-2.5 border-b border-[#E5E7EB] flex items-center justify-between bg-[#F9FAFB]">
              <span className="text-xs font-semibold text-[#14171F]">
                Edit YouTube Video ({editingYtVideo.id})
              </span>
              <button
                type="button"
                onClick={() => setEditingYtVideo(null)}
                className="text-[#6B7280] hover:text-[#14171F]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <label className="block">
                <span className="text-[11px] font-medium text-[#374151]">Title</span>
                <input
                  type="text"
                  maxLength={100}
                  required
                  value={editYtTitle}
                  onChange={(e) => setEditYtTitle(e.target.value)}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-medium text-[#374151]">
                  Description (optional)
                </span>
                <textarea
                  rows={4}
                  value={editYtDesc}
                  onChange={(e) => setEditYtDesc(e.target.value)}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs"
                />
              </label>
            </div>
            <div className="px-4 py-2.5 border-t border-[#E5E7EB] bg-[#F9FAFB] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingYtVideo(null)}
                className="px-3 py-1.5 rounded-md border border-[#D8DCE6] bg-white text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPostEdit}
                className="px-3.5 py-1.5 rounded-[4px] bg-[#DC2626] text-white text-xs font-semibold disabled:opacity-50"
              >
                {savingPostEdit ? "Updating..." : "Save to YouTube"}
              </button>
            </div>
          </form>
        </div>
      )}

      <SafeDeleteModal target={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </div>
  );
};
