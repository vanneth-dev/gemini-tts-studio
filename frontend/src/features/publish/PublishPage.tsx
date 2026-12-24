import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Film,
  Hash,
  Image as ImageIcon,
  Layers,
  ListChecks,
  ListVideo,
  Loader2,
  MessageSquare,
  Play,
  Save,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Users,
  Wand2,
  X,
} from "lucide-react";
import { APP_CONFIG } from "../../shared/config/configuration";
import {
  createCampaign,
  getMMOUnscheduled,
  listCampaigns,
  listDestinationGroups,
  listDestinations,
  researchCambodiaTopics,
  type DestinationGroup,
  type MMOAlreadyPostedProject,
  type MMOUnscheduledProject,
  type PlatformOverride,
  type PublishCampaign,
  type SocialDestination,
  type SocialPlatform,
} from "../hub/api";
import { PlatformIcon } from "../../shared/components/PlatformIcon";
import {
  extractErrorMessage,
  formatBytes,
  type StudioProject,
} from "../../shared/types/studio";
import {
  listFacebookScheduledPostsWithMeta,
  type FacebookScheduledPost,
} from "../facebook/api";
import {
  listYouTubeScheduledVideosWithMeta,
  type YouTubeVideoItem,
} from "../youtube/api";
import { YouTubePlaylistsModal } from "../youtube/YouTubePlaylistsModal";
import { parsePostTxt } from "./parsePostTxt";
import { PublishQueuePanel } from "./PublishQueuePanel";
import { BatchSchedulePanel } from "./BatchSchedulePanel";

interface PublishPageProps {
  projects: StudioProject[];
}

type PageTab = "wizard" | "queue" | "batch";
type WizardStep = 1 | 2 | 3 | 4 | 5;
type ScheduleMode = "now" | "schedule" | "queue";

interface SavedPublishDraft {
  projectSlug: string;
  selectedDestIds: string[];
  title: string;
  caption: string;
  firstComment: string;
  useThumbnail: boolean;
  overrides: Record<string, PlatformOverride>;
  scheduleMode: ScheduleMode;
  scheduleInput: string;
  savedAt: string;
}

const STORAGE_DESTS_KEY = "studio_publish_selected_dests_v2";
const STORAGE_DRAFT_KEY = "studio_publish_draft_v2";

const PLATFORM_ORDER: Array<{
  id: SocialPlatform;
  title: string;
  charLimit: number;
  titleLimit?: number;
}> = [
  { id: "facebook", title: "Facebook Pages", charLimit: 63206 },
  { id: "youtube", title: "YouTube Channels", charLimit: 5000, titleLimit: 100 },
  { id: "tiktok", title: "TikTok Accounts", charLimit: 2200 },
  { id: "telegram", title: "Telegram Channels", charLimit: 1024 },
  { id: "instagram", title: "Instagram Accounts", charLimit: 2200 },
];

const CURATED_KHMER_HASHTAGS = [
  "#KhmerTech",
  "#KhmerDev",
  "#CodingKH",
  "#ProgrammingKH",
  "#ITCambodia",
  "#Shorts",
  "#Reels",
  "#PhnomPenh",
  "#AIKhmer",
];

const STEPS: Array<{ id: WizardStep; label: string; short: string }> = [
  { id: 1, label: "Select Video", short: "Video" },
  { id: 2, label: "Platforms & Accounts", short: "Accounts" },
  { id: 3, label: "Customize Content", short: "Content" },
  { id: 4, label: "Publishing Time", short: "Schedule" },
  { id: 5, label: "Preview & Publish", short: "Publish" },
];

function toDateTimeLocal(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function defaultScheduleInput(): string {
  const d = new Date(Date.now() + 30 * 60 * 1000);
  d.setSeconds(0, 0);
  return toDateTimeLocal(d);
}

function presetICTDate(daysOffset: number, hour: number, minute: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  d.setHours(hour, minute, 0, 0);
  if (d.getTime() < Date.now() + 12 * 60 * 1000) {
    d.setDate(d.getDate() + 1);
  }
  return toDateTimeLocal(d);
}

function formatICTReadable(scheduleInput: string): string {
  const d = new Date(scheduleInput);
  if (Number.isNaN(d.getTime())) return "Invalid date";
  return (
    d.toLocaleString("en-US", {
      timeZone: "Asia/Phnom_Penh",
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }) + " ICT"
  );
}

function isDestSelectable(d: SocialDestination): boolean {
  return d.enabled && d.status !== "needs_reconnect" && d.status !== "error";
}

function destStatusBadge(d: SocialDestination): { label: string; cls: string; dot: string } {
  if (!d.enabled) {
    return {
      label: "Disabled",
      cls: "bg-[var(--studio-surface-subtle)] text-[var(--studio-muted)] border-[var(--studio-border)]",
      dot: "bg-[#A1A1AA]",
    };
  }
  switch (d.status) {
    case "connected":
      return {
        label: "Connected",
        cls: "bg-[var(--studio-success-bg)] text-[var(--studio-success-ink)] border-[var(--studio-success-border)]",
        dot: "bg-[#15803D]",
      };
    case "unverified":
      return {
        label: "Unverified",
        cls: "bg-[var(--studio-warning-bg)] text-[var(--studio-warning-ink)] border-[var(--studio-warning-border)]",
        dot: "bg-[#B45309]",
      };
    case "needs_reconnect":
      return {
        label: "Reconnect",
        cls: "bg-[var(--studio-danger-bg)] text-[var(--studio-danger-ink)] border-[var(--studio-danger-border)]",
        dot: "bg-[#B91C1C]",
      };
    default:
      return {
        label: "Auth Error",
        cls: "bg-[var(--studio-danger-bg)] text-[var(--studio-danger-ink)] border-[var(--studio-danger-border)]",
        dot: "bg-[#B91C1C]",
      };
  }
}

export const PublishPage: React.FC<PublishPageProps> = ({ projects }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get("tab") as PageTab) || "wizard";

  const [activeTab, setActiveTab] = useState<PageTab>(
    initialTab === "queue" || initialTab === "batch" ? initialTab : "wizard",
  );
  const [batchPlatform, setBatchPlatform] = useState<"facebook" | "youtube">(
    searchParams.get("platform") === "youtube" ? "youtube" : "facebook",
  );
  const [step, setStep] = useState<WizardStep>(1);

  useEffect(() => {
    const urlTab = searchParams.get("tab");
    if (urlTab === "queue" || urlTab === "batch") {
      setActiveTab(urlTab);
    } else if (!urlTab) {
      setActiveTab("wizard");
    }
  }, [searchParams]);

  const [destinations, setDestinations] = useState<SocialDestination[]>([]);
  const [groups, setGroups] = useState<DestinationGroup[]>([]);
  const [campaigns, setCampaigns] = useState<PublishCampaign[]>([]);
  const [allMMOVideos, setAllMMOVideos] = useState<MMOUnscheduledProject[]>([]);
  const [hidePostedVideos, setHidePostedVideos] = useState(true);
  const [remoteYtVideos, setRemoteYtVideos] = useState<YouTubeVideoItem[]>([]);
  const [remoteFbPosts, setRemoteFbPosts] = useState<FacebookScheduledPost[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const videoProjects = useMemo(() => projects.filter((p) => p.hasVideo), [projects]);
  const [videoSearch, setVideoSearch] = useState("");
  const [seriesFilter, setSeriesFilter] = useState("all");
  const [selectedSlug, setSelectedSlug] = useState<string>("");
  const [useThumbnail, setUseThumbnail] = useState(true);

  const [selectedDestIds, setSelectedDestIds] = useState<string[]>([]);

  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [firstComment, setFirstComment] = useState("");
  const [overrides, setOverrides] = useState<Record<string, PlatformOverride>>({});
  const [activeOverrideTab, setActiveOverrideTab] = useState<SocialPlatform | "base">("base");
  const [aiHashtags, setAiHashtags] = useState<string[]>([]);
  const [loadingAiTags, setLoadingAiTags] = useState(false);

  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>("schedule");
  const [scheduleInput, setScheduleInput] = useState<string>(defaultScheduleInput);
  const [confirmDuplicateOverride, setConfirmDuplicateOverride] = useState(false);

  const [pendingAction, setPendingAction] = useState<ScheduleMode | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [lastCreatedCampaign, setLastCreatedCampaign] = useState<PublishCampaign | null>(null);

  const [savedDraft, setSavedDraft] = useState<SavedPublishDraft | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_DRAFT_KEY);
      return raw ? (JSON.parse(raw) as SavedPublishDraft) : null;
    } catch {
      return null;
    }
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [playlistsModalOpen, setPlaylistsModalOpen] = useState(false);
  const skipNextPostTxtRef = useRef(false);

  useEffect(() => {
    if (!pendingAction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPendingAction(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pendingAction]);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    setErrorMsg(null);
  }, []);

  const loadHubData = useCallback(async (forceSyncRemote = false) => {
    setLoadingData(true);
    try {
      const [dests, grps, cmps, unschedRes, ytRes, fbRes] = await Promise.all([
        listDestinations(),
        listDestinationGroups(),
        listCampaigns(),
        getMMOUnscheduled().catch(() => ({
          totalVideos: 0,
          unscheduledCount: 0,
          alreadyPostedCount: 0,
          projects: [] as MMOUnscheduledProject[],
          allVideos: [] as MMOUnscheduledProject[],
          alreadyPosted: [] as MMOAlreadyPostedProject[],
        })),
        listYouTubeScheduledVideosWithMeta(undefined, forceSyncRemote).catch(() => ({
          videos: [] as YouTubeVideoItem[],
        })),
        listFacebookScheduledPostsWithMeta(undefined, forceSyncRemote).catch(() => ({
          posts: [] as FacebookScheduledPost[],
        })),
      ]);
      setDestinations(dests);
      setGroups(grps);
      setCampaigns(cmps);
      setAllMMOVideos(unschedRes.allVideos ?? unschedRes.projects ?? []);
      setRemoteYtVideos(ytRes.videos ?? []);
      setRemoteFbPosts(fbRes.posts ?? []);

      setSelectedDestIds((prev) => {
        if (prev.length > 0) return prev;
        const selectableIds = new Set(dests.filter(isDestSelectable).map((d) => d.id));
        const urlPlat = searchParams.get("platform");
        if (urlPlat) {
          const matching = dests
            .filter((d) => d.platform === urlPlat && isDestSelectable(d))
            .map((d) => d.id);
          if (matching.length > 0) return matching;
        }
        try {
          const stored = localStorage.getItem(STORAGE_DESTS_KEY);
          if (stored) {
            const parsed = JSON.parse(stored) as string[];
            const valid = parsed.filter((id) => selectableIds.has(id));
            if (valid.length > 0) return valid;
          }
        } catch {
          return dests.filter((d) => d.enabled && d.status === "connected").map((d) => d.id);
        }
        return dests.filter((d) => d.enabled && d.status === "connected").map((d) => d.id);
      });
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setLoadingData(false);
    }
  }, [searchParams]);

  useEffect(() => {
    void loadHubData();
  }, [loadHubData]);

  useEffect(() => {
    if (selectedDestIds.length > 0) {
      try {
        localStorage.setItem(STORAGE_DESTS_KEY, JSON.stringify(selectedDestIds));
      } catch {
        return;
      }
    }
  }, [selectedDestIds]);

  const connectedPlatforms = useMemo(
    () =>
      Array.from(
        new Set(
          destinations
            .filter(isDestSelectable)
            .map((d) => d.platform.toLowerCase()),
        ),
      ),
    [destinations],
  );

  const postedBySlug = useMemo(() => {
    const map = new Map<string, { status: string; platforms: string[] }>();
    for (const v of allMMOVideos) {
      if (v.postedPlatforms && v.postedPlatforms.length > 0) {
        map.set(v.slug, {
          status: v.postedStatus || "published",
          platforms: v.postedPlatforms.map((p) => p.toLowerCase()),
        });
      }
    }
    return map;
  }, [allMMOVideos]);

  const fullyPostedSlugs = useMemo(() => {
    const set = new Set<string>();
    for (const [slug, info] of postedBySlug.entries()) {
      const fully =
        connectedPlatforms.length === 0 ||
        connectedPlatforms.every((pl) => info.platforms.includes(pl));
      if (fully) set.add(slug);
    }
    return set;
  }, [postedBySlug, connectedPlatforms]);

  useEffect(() => {
    if (!selectedSlug && videoProjects.length > 0) {
      const urlSlug = searchParams.get("project");
      if (urlSlug && videoProjects.some((p) => p.slug === urlSlug)) {
        setSelectedSlug(urlSlug);
      } else {
        const firstUnposted = videoProjects.find((p) => !fullyPostedSlugs.has(p.slug));
        setSelectedSlug((firstUnposted ?? videoProjects[0]).slug);
      }
    }
  }, [videoProjects, selectedSlug, searchParams, fullyPostedSlugs]);

  const selectedProject = useMemo(
    () => videoProjects.find((p) => p.slug === selectedSlug) ?? null,
    [videoProjects, selectedSlug],
  );

  useEffect(() => {
    if (!selectedSlug || !selectedProject) return;
    if (skipNextPostTxtRef.current) {
      skipNextPostTxtRef.current = false;
      return;
    }

    setUseThumbnail(selectedProject.hasThumbnail);
    setConfirmDuplicateOverride(false);

    if (!selectedProject.hasPost) {
      const parsed = parsePostTxt("", selectedProject.name);
      setTitle(parsed.title);
      return;
    }

    let cancelled = false;
    fetch(`${APP_CONFIG.apiBaseUrl}/projects/media/post/${selectedSlug}`)
      .then((r) => (r.ok ? r.text() : ""))
      .then((raw) => {
        if (cancelled) return;
        const parsed = parsePostTxt(raw, selectedProject.name);
        setTitle(parsed.title);
        setCaption(parsed.caption || "");
        setFirstComment(parsed.firstComment || "");
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [selectedSlug, selectedProject]);

  useEffect(() => {
    if (!lastCreatedCampaign) return;
    const active = lastCreatedCampaign.jobs.some(
      (j) => j.status === "queued" || j.status === "publishing",
    );
    if (!active) return;

    let ticks = 0;
    const timer = window.setInterval(async () => {
      ticks++;
      try {
        const fresh = await listCampaigns();
        setCampaigns(fresh);
        const updated = fresh.find((c) => c.id === lastCreatedCampaign.id);
        if (updated) {
          setLastCreatedCampaign(updated);
          const stillBusy = updated.jobs.some(
            (j) => j.status === "queued" || j.status === "publishing",
          );
          if (!stillBusy) window.clearInterval(timer);
        }
      } catch {
        return;
      }
      if (ticks >= 6) window.clearInterval(timer);
    }, 3000);

    return () => window.clearInterval(timer);
  }, [lastCreatedCampaign]);

  const seriesList = useMemo(() => {
    const s = new Set<string>();
    for (const p of videoProjects) {
      if (p.series) s.add(p.series);
    }
    return Array.from(s).sort();
  }, [videoProjects]);

  const filteredVideos = useMemo(() => {
    const q = videoSearch.trim().toLowerCase();
    return videoProjects.filter((p) => {
      if (hidePostedVideos && fullyPostedSlugs.has(p.slug)) return false;
      if (seriesFilter !== "all" && p.series !== seriesFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        (p.series || "").toLowerCase().includes(q)
      );
    });
  }, [videoProjects, videoSearch, seriesFilter, hidePostedVideos, fullyPostedSlugs]);

  const selectedDestinations = useMemo(
    () => destinations.filter((d) => selectedDestIds.includes(d.id)),
    [destinations, selectedDestIds],
  );

  const selectedPlatforms = useMemo(() => {
    const set = new Set<SocialPlatform>();
    for (const d of selectedDestinations) set.add(d.platform);
    return PLATFORM_ORDER.filter((p) => set.has(p.id));
  }, [selectedDestinations]);

  const destinationsByPlatform = useMemo(() => {
    const map: Record<SocialPlatform, SocialDestination[]> = {
      facebook: [],
      youtube: [],
      tiktok: [],
      telegram: [],
      instagram: [],
    };
    for (const d of destinations) {
      if (map[d.platform]) map[d.platform].push(d);
    }
    return map;
  }, [destinations]);

  const getEffectiveContent = useCallback(
    (plat: SocialPlatform) => {
      const ov = overrides[plat];
      const effTitle = (ov?.title ?? "").trim() || title.trim();
      const effCaption = (ov?.caption ?? "").trim() || caption.trim();
      const meta = PLATFORM_ORDER.find((p) => p.id === plat)!;
      const captionTooLong = effCaption.length > meta.charLimit;
      const titleTooLong = meta.titleLimit ? effTitle.length > meta.titleLimit : false;
      return {
        title: effTitle,
        caption: effCaption,
        charLimit: meta.charLimit,
        titleLimit: meta.titleLimit,
        captionTooLong,
        titleTooLong,
      };
    },
    [overrides, title, caption],
  );

  const contentValidationErrors = useMemo(() => {
    const errs: string[] = [];
    if (!title.trim()) errs.push("Enter a video title.");
    if (!caption.trim()) errs.push("Enter a main caption.");
    for (const p of selectedPlatforms) {
      const eff = getEffectiveContent(p.id);
      if (eff.titleTooLong && eff.titleLimit) {
        errs.push(`${p.title}: title exceeds ${eff.titleLimit} chars (${eff.title.length}).`);
      }
      if (eff.captionTooLong) {
        errs.push(`${p.title}: caption exceeds ${eff.charLimit} chars (${eff.caption.length}).`);
      }
    }
    return errs;
  }, [title, caption, selectedPlatforms, getEffectiveContent]);

  const duplicateCheck = useMemo(() => {
    if (!selectedSlug || selectedDestIds.length === 0) {
      return { blocked: false, warning: false, conflicts: [] as string[] };
    }
    const targetTs =
      scheduleMode === "now" ? Date.now() : new Date(scheduleInput).getTime();
    const destSet = new Set(selectedDestIds);
    const hardConflicts: string[] = [];
    const softConflicts: string[] = [];

    for (const c of campaigns) {
      if (c.status === "canceled" || c.projectSlug !== selectedSlug) continue;
      const overlappingJobs = c.jobs.filter(
        (j) => destSet.has(j.destinationId) && j.status !== "canceled" && j.status !== "failed",
      );
      if (overlappingJobs.length === 0) continue;

      const cTs = c.scheduledAt ? new Date(c.scheduledAt).getTime() : new Date(c.createdAt).getTime();
      const nearSameTime =
        !Number.isNaN(targetTs) &&
        !Number.isNaN(cTs) &&
        Math.abs(targetTs - cTs) <= 30 * 60 * 1000;

      const names = overlappingJobs.map((j) => j.destinationName).join(", ");
      const when = c.scheduledAt ? formatICTReadable(c.scheduledAt) : "already dispatched";
      const desc = `${names} (${when})`;

      if (nearSameTime && (c.status === "pending" || c.status === "running")) {
        hardConflicts.push(desc);
      } else {
        softConflicts.push(desc);
      }
    }

    const postedInfo = postedBySlug.get(selectedSlug);
    if (postedInfo && postedInfo.platforms.length > 0) {
      const postedPlatSet = new Set(postedInfo.platforms.map((p) => p.toLowerCase()));
      const matchedDests = destinations.filter(
        (d) => destSet.has(d.id) && postedPlatSet.has(d.platform.toLowerCase()),
      );
      if (matchedDests.length > 0) {
        const names = matchedDests.map((d) => d.name).join(", ");
        const desc = `${names} (already ${postedInfo.status} on ${postedInfo.platforms.join(", ")})`;
        if (!softConflicts.includes(desc) && !hardConflicts.includes(desc)) {
          softConflicts.push(desc);
        }
      }
    }

    return {
      blocked: hardConflicts.length > 0,
      warning: softConflicts.length > 0,
      conflicts: hardConflicts.length > 0 ? hardConflicts : softConflicts,
    };
  }, [selectedSlug, selectedDestIds, scheduleMode, scheduleInput, campaigns, postedBySlug, destinations]);

  const sameDayScheduled = useMemo(() => {
    if (scheduleMode === "now") return [];
    const target = new Date(scheduleInput);
    if (Number.isNaN(target.getTime())) return [];
    const dayKey = target.toLocaleDateString("en-CA", { timeZone: "Asia/Phnom_Penh" });
    return campaigns.filter((c) => {
      if (c.status === "canceled" || !c.scheduledAt) return false;
      const d = new Date(c.scheduledAt);
      if (Number.isNaN(d.getTime())) return false;
      return d.toLocaleDateString("en-CA", { timeZone: "Asia/Phnom_Penh" }) === dayKey;
    });
  }, [campaigns, scheduleMode, scheduleInput]);

  const toggleDestination = (id: string) => {
    setSelectedDestIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const selectAllReady = () => {
    setSelectedDestIds(destinations.filter(isDestSelectable).map((d) => d.id));
  };

  const clearSelection = () => {
    setSelectedDestIds([]);
  };

  const togglePlatformAll = (plat: SocialPlatform) => {
    const platReady = destinationsByPlatform[plat].filter(isDestSelectable).map((d) => d.id);
    if (platReady.length === 0) return;
    const allSelected = platReady.every((id) => selectedDestIds.includes(id));
    if (allSelected) {
      setSelectedDestIds((prev) => prev.filter((id) => !platReady.includes(id)));
    } else {
      setSelectedDestIds((prev) => Array.from(new Set([...prev, ...platReady])));
    }
  };

  const applyGroup = (g: DestinationGroup) => {
    const ready = new Set(destinations.filter(isDestSelectable).map((d) => d.id));
    setSelectedDestIds(g.destinationIds.filter((id) => ready.has(id)));
    showNotice(`Selected group "${g.name}".`);
  };

  const appendHashtag = (tag: string) => {
    const clean = tag.startsWith("#") ? tag : `#${tag}`;
    if (activeOverrideTab === "base") {
      setCaption((prev) => (prev.includes(clean) ? prev : `${prev.trim()} ${clean}`.trim()));
    } else {
      const current = overrides[activeOverrideTab]?.caption ?? caption;
      if (current.includes(clean)) return;
      setOverrides((prev) => ({
        ...prev,
        [activeOverrideTab]: {
          ...prev[activeOverrideTab],
          caption: `${current.trim()} ${clean}`.trim(),
        },
      }));
    }
  };

  const handleAutoAdaptAll = () => {
    const baseTitle = title.trim() || selectedProject?.name || "Khmer Tech Short";
    const baseCap = caption.trim();
    const next: Record<string, PlatformOverride> = { ...overrides };

    for (const p of selectedPlatforms) {
      if (p.id === "youtube") {
        let ytTitle = baseTitle;
        if (!ytTitle.toLowerCase().includes("#shorts") && ytTitle.length <= 92) {
          ytTitle = `${ytTitle} #Shorts`;
        }
        if (ytTitle.length > 100) ytTitle = ytTitle.slice(0, 97).trim() + "...";
        next.youtube = {
          ...next.youtube,
          title: ytTitle,
          caption: baseCap.slice(0, 5000),
        };
      } else if (p.id === "telegram") {
        const tgCap =
          baseCap.length > 1024 ? baseCap.slice(0, 1020).trim() + "..." : baseCap;
        next.telegram = { ...next.telegram, caption: tgCap };
      } else if (p.id === "tiktok" || p.id === "instagram") {
        const shortCap =
          baseCap.length > 2200 ? baseCap.slice(0, 2196).trim() + "..." : baseCap;
        next[p.id] = { ...next[p.id], caption: shortCap };
      } else if (p.id === "facebook") {
        next.facebook = { ...next.facebook, caption: baseCap };
      }
    }

    setOverrides(next);
    showNotice("Adapted titles and captions to each selected platform's limits.");
  };

  const handleSuggestAIHashtags = async () => {
    setLoadingAiTags(true);
    setErrorMsg(null);
    try {
      const query = `${title.trim()} ${caption.slice(0, 120)}`.trim() || "Khmer tech & developer Reels Cambodia";
      const res = await researchCambodiaTopics(query);
      const extracted = new Set<string>();
      for (const idea of res.ideas ?? []) {
        const cat = idea.category.replace(/[^a-zA-Z0-9]/g, "");
        if (cat.length >= 2) extracted.add(`#${cat}`);
        const matches = `${idea.titleKhmer} ${idea.hookKhmer}`.match(/#[A-Za-z0-9_\u1780-\u17FF]+/g);
        if (matches) matches.forEach((m) => extracted.add(m));
      }
      ["#KhmerAI", "#CambodiaTech", "#LearnCodingKH", "#PhnomPenhDev", "#KhmerReels"].forEach(
        (t) => extracted.add(t),
      );
      setAiHashtags(Array.from(extracted).slice(0, 12));
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setLoadingAiTags(false);
    }
  };

  const pickNextTwoPerDaySlot = () => {
    const taken = new Set<string>();
    for (const c of campaigns) {
      if (c.status === "canceled" || !c.scheduledAt) continue;
      const d = new Date(c.scheduledAt);
      if (!Number.isNaN(d.getTime())) {
        taken.add(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}`);
      }
    }
    const minTs = Date.now() + 15 * 60 * 1000;
    for (let dayOffset = 0; dayOffset < 30; dayOffset++) {
      for (const [h, m] of [
        [12, 0],
        [19, 30],
      ]) {
        const cand = new Date();
        cand.setDate(cand.getDate() + dayOffset);
        cand.setHours(h, m, 0, 0);
        if (cand.getTime() < minTs) continue;
        const key = `${cand.getFullYear()}-${cand.getMonth()}-${cand.getDate()}-${cand.getHours()}`;
        if (!taken.has(key)) {
          setScheduleInput(toDateTimeLocal(cand));
          return;
        }
      }
    }
    setScheduleInput(presetICTDate(1, 12, 0));
  };

  const handleSaveDraft = () => {
    const draft: SavedPublishDraft = {
      projectSlug: selectedSlug,
      selectedDestIds,
      title,
      caption,
      firstComment,
      useThumbnail,
      overrides,
      scheduleMode,
      scheduleInput,
      savedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(STORAGE_DRAFT_KEY, JSON.stringify(draft));
      setSavedDraft(draft);
      showNotice("Draft saved locally. You can resume anytime.");
    } catch {
      setErrorMsg("Could not save draft to browser storage.");
    }
  };

  const handleRestoreDraft = () => {
    if (!savedDraft) return;
    skipNextPostTxtRef.current = true;
    setSelectedSlug(savedDraft.projectSlug);
    setSelectedDestIds(savedDraft.selectedDestIds);
    setTitle(savedDraft.title);
    setCaption(savedDraft.caption);
    setFirstComment(savedDraft.firstComment);
    setUseThumbnail(savedDraft.useThumbnail);
    setOverrides(savedDraft.overrides || {});
    setScheduleMode(savedDraft.scheduleMode);
    setScheduleInput(savedDraft.scheduleInput || defaultScheduleInput());
    showNotice("Restored saved draft.");
  };

  const handleClearDraft = () => {
    localStorage.removeItem(STORAGE_DRAFT_KEY);
    setSavedDraft(null);
  };

  const executePublish = async (mode: ScheduleMode) => {
    setErrorMsg(null);
    setNotice(null);

    if (!selectedSlug) {
      setErrorMsg("Please select a video first.");
      return;
    }
    if (selectedDestIds.length === 0) {
      setErrorMsg("Please select at least one destination account.");
      return;
    }
    if (contentValidationErrors.length > 0) {
      setErrorMsg(contentValidationErrors[0]);
      return;
    }
    if (duplicateCheck.blocked) {
      setErrorMsg("Duplicate schedule blocked. Pick a different time or destination.");
      return;
    }
    if (duplicateCheck.warning && !confirmDuplicateOverride) {
      setErrorMsg("Please confirm the duplicate warning in Step 4 before publishing.");
      return;
    }

    let scheduledAtIso: string | undefined;
    if (mode !== "now") {
      const parsed = new Date(scheduleInput);
      if (Number.isNaN(parsed.getTime())) {
        setErrorMsg("Please choose a valid schedule date and time.");
        return;
      }
      if (parsed.getTime() < Date.now() + 2 * 60 * 1000) {
        setErrorMsg("Scheduled time must be at least 2 minutes in the future.");
        return;
      }
      scheduledAtIso = parsed.toISOString();
    }

    setSubmitting(true);
    setPendingAction(null);
    try {
      const created = await createCampaign({
        projectSlug: selectedSlug,
        title: title.trim(),
        baseCaption: caption.trim(),
        firstComment: firstComment.trim() || undefined,
        useThumbnail,
        destinationIds: selectedDestIds,
        platformOverrides: overrides,
        publishNow: mode === "now",
        scheduledAt: scheduledAtIso,
        requireApproval: mode === "queue",
      });
      setLastCreatedCampaign(created);
      localStorage.removeItem(STORAGE_DRAFT_KEY);
      setSavedDraft(null);
      await loadHubData();

      if (mode === "now") {
        showNotice(
          `Dispatched to ${created.jobs.length} destination${created.jobs.length === 1 ? "" : "s"}. Live status is updating below.`,
        );
      } else if (mode === "queue") {
        showNotice(
          `Added to Queue (pending approval) for ${formatICTReadable(scheduleInput)}.`,
        );
      } else {
        showNotice(
          `Scheduled across ${created.jobs.length} destination${created.jobs.length === 1 ? "" : "s"} for ${formatICTReadable(scheduleInput)}.`,
        );
      }
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const requestPublish = (mode: ScheduleMode) => {
    if (selectedDestIds.length > 1) {
      setPendingAction(mode);
    } else {
      void executePublish(mode);
    }
  };

  const stepValid: Record<WizardStep, boolean> = {
    1: Boolean(selectedSlug),
    2: selectedDestIds.length > 0,
    3: contentValidationErrors.length === 0,
    4:
      !duplicateCheck.blocked &&
      (!duplicateCheck.warning || confirmDuplicateOverride) &&
      (scheduleMode === "now" || !Number.isNaN(new Date(scheduleInput).getTime())),
    5: true,
  };

  const activeQueueCount = useMemo(() => {
    const localCount = campaigns.filter((c) => c.status !== "canceled").length;
    const seenRemote = new Set<string>();
    for (const c of campaigns) {
      for (const j of c.jobs ?? []) {
        if (j.remotePostId) seenRemote.add(`${j.platform}:${j.remotePostId}`);
      }
    }
    const extraYt = remoteYtVideos.filter((v) => !seenRemote.has(`youtube:${v.id}`)).length;
    const extraFb = remoteFbPosts.filter((p) => !seenRemote.has(`facebook:${p.id}`)).length;
    return localCount + extraYt + extraFb;
  }, [campaigns, remoteYtVideos, remoteFbPosts]);

  const failedQueueCount = useMemo(
    () =>
      campaigns.filter((c) => c.status === "failed" || c.status === "partial_failed")
        .length,
    [campaigns],
  );

  const switchTab = (next: PageTab) => {
    setActiveTab(next);
    if (next === "wizard") {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ tab: next }, { replace: true });
    }
  };

  return (
    <div className="space-y-5">
      <div className="sr-only" role="status" aria-live="polite">
        {notice || ""}
      </div>

      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[var(--studio-border)] pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--studio-ink)]">
            Publish &amp; Queue
          </h1>
          <p className="text-[13px] text-[var(--studio-muted)] mt-0.5">
            Step-by-step multi-platform publishing · Asia/Phnom_Penh (ICT)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Publish workspace mode"
            className="inline-flex rounded-[3px] border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-0.5 text-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "wizard"}
              onClick={() => switchTab("wizard")}
              className={`h-7 inline-flex items-center gap-1.5 px-3 rounded-[2px] font-medium transition-colors ${
                activeTab === "wizard"
                  ? "bg-[var(--studio-primary)] text-white"
                  : "text-[var(--studio-secondary)] hover:text-[var(--studio-ink)]"
              }`}
            >
              <Send className="h-3.5 w-3.5" />
              Guided Publish
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "queue"}
              onClick={() => switchTab("queue")}
              className={`h-7 inline-flex items-center gap-1.5 px-3 rounded-[2px] font-medium transition-colors ${
                activeTab === "queue"
                  ? "bg-[var(--studio-primary)] text-white"
                  : "text-[var(--studio-secondary)] hover:text-[var(--studio-ink)]"
              }`}
            >
              <ListChecks className="h-3.5 w-3.5" />
              Queue &amp; Status
              <span className="text-[11px] font-mono opacity-80 tabular-nums">
                ({activeQueueCount})
              </span>
              {failedQueueCount > 0 && (
                <span className="h-1.5 w-1.5 rounded-full bg-[#DC2626]" title={`${failedQueueCount} failed`} />
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "batch"}
              onClick={() => switchTab("batch")}
              className={`h-7 inline-flex items-center gap-1.5 px-3 rounded-[2px] font-medium transition-colors ${
                activeTab === "batch"
                  ? "bg-[var(--studio-primary)] text-white"
                  : "text-[var(--studio-secondary)] hover:text-[var(--studio-ink)]"
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Multi-Day Batch
            </button>
          </div>

          <button
            type="button"
            onClick={() => setPlaylistsModalOpen(true)}
            className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)]"
          >
            <ListVideo className="h-3.5 w-3.5 text-[#DC2626]" />
            Playlists
          </button>

          <Link
            to="/accounts"
            className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)]"
          >
            <Users className="h-3.5 w-3.5 text-[var(--studio-accent)]" />
            Accounts
          </Link>
        </div>
      </header>

      {activeTab === "wizard" && savedDraft && (
        <div className="bg-[var(--studio-accent-soft)] border border-[#BFDBFE] rounded-[3px] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[var(--studio-accent)]">
            <Save className="h-3.5 w-3.5 shrink-0" />
            <span>
              Saved draft for <strong className="font-mono">{savedDraft.projectSlug}</strong>{" "}
              ({new Date(savedDraft.savedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRestoreDraft}
              className="h-7 px-2.5 rounded-[2px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white font-medium text-[11px]"
            >
              Resume Draft
            </button>
            <button
              type="button"
              onClick={handleClearDraft}
              className="text-[var(--studio-accent)] hover:underline text-[11px]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-3 rounded-[3px] bg-[var(--studio-danger-bg)] border border-[var(--studio-danger-border)] text-xs text-[var(--studio-danger-ink)] flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2 font-medium">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Dismiss error"
            className="text-[var(--studio-danger-ink)] hover:opacity-70"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {notice && (
        <div className="px-4 py-3 rounded-[3px] bg-[var(--studio-success-bg)] border border-[var(--studio-success-border)] text-xs text-[var(--studio-success-ink)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            className="text-[var(--studio-success-ink)] hover:opacity-70"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {activeTab === "queue" ? (
        <PublishQueuePanel
          campaigns={campaigns}
          remoteYtVideos={remoteYtVideos}
          remoteFbPosts={remoteFbPosts}
          loading={loadingData}
          onRefresh={() => loadHubData(true)}
          onNotice={showNotice}
          onError={(msg) => setErrorMsg(msg)}
        />
      ) : activeTab === "batch" ? (
        <div className="space-y-4">
          <div className="studio-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[var(--studio-secondary)]">
              Schedule multiple rendered videos across consecutive days (1 or 2 videos/day ICT).
            </div>
            <div className="inline-flex rounded-[3px] border border-[var(--studio-border)] p-0.5 bg-[var(--studio-surface-subtle)] text-xs">
              <button
                type="button"
                onClick={() => setBatchPlatform("facebook")}
                className={`h-7 inline-flex items-center gap-1.5 px-3 rounded-[2px] font-medium ${
                  batchPlatform === "facebook"
                    ? "bg-[var(--studio-primary)] text-white"
                    : "text-[var(--studio-secondary)]"
                }`}
              >
                <PlatformIcon platform="facebook" size={14} />
                Facebook
              </button>
              <button
                type="button"
                onClick={() => setBatchPlatform("youtube")}
                className={`h-7 inline-flex items-center gap-1.5 px-3 rounded-[2px] font-medium ${
                  batchPlatform === "youtube"
                    ? "bg-[var(--studio-primary)] text-white"
                    : "text-[var(--studio-secondary)]"
                }`}
              >
                <PlatformIcon platform="youtube" size={14} />
                YouTube
              </button>
            </div>
          </div>
          <BatchSchedulePanel
            platform={batchPlatform}
            projects={videoProjects}
            onBatchFinished={() => void loadHubData()}
          />
        </div>
      ) : (
        <div className="space-y-5">
          <nav
            aria-label="Publishing steps"
            className="studio-card p-1.5"
          >
            <ol className="grid grid-cols-5 gap-1">
              {STEPS.map((s) => {
                const isCurrent = step === s.id;
                const isDone = step > s.id && stepValid[s.id];
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => setStep(s.id)}
                      aria-current={isCurrent ? "step" : undefined}
                      className={`w-full flex items-center justify-center sm:justify-start gap-2 px-2.5 py-2 rounded-[2px] text-xs font-medium transition-colors ${
                        isCurrent
                          ? "bg-[var(--studio-primary)] text-white"
                          : isDone
                            ? "bg-[var(--studio-success-bg)] text-[var(--studio-success-ink)] hover:bg-[#DCFCE7]"
                            : "text-[var(--studio-secondary)] hover:bg-[var(--studio-surface-subtle)]"
                      }`}
                    >
                      <span
                        className={`h-5 w-5 rounded-[2px] text-[11px] font-mono font-semibold flex items-center justify-center shrink-0 ${
                          isCurrent
                            ? "bg-white text-[var(--studio-primary)]"
                            : isDone
                              ? "bg-[#15803D] text-white"
                              : "bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-[var(--studio-muted)]"
                        }`}
                      >
                        {isDone ? <Check className="h-3 w-3" /> : s.id}
                      </span>
                      <span className="hidden md:inline truncate">{s.label}</span>
                      <span className="md:hidden truncate text-[11px]">{s.short}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>

          {step === 1 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-8 studio-card p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--studio-ink)]">
                      1. Select Video
                    </h2>
                    <p className="text-xs text-[var(--studio-muted)]">
                      Choose a rendered studio MP4. Captions from <code className="font-mono">post.txt</code> auto-fill automatically.
                    </p>
                  </div>
                  <span className="text-xs font-mono text-[var(--studio-muted)] tabular-nums">
                    {filteredVideos.length} video{filteredVideos.length === 1 ? "" : "s"}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Search className="h-3.5 w-3.5 text-[var(--studio-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={videoSearch}
                      onChange={(e) => setVideoSearch(e.target.value)}
                      placeholder="Search project name or series..."
                      aria-label="Search videos"
                      className="w-full h-8 pl-8 pr-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)] placeholder:text-[var(--studio-muted)]"
                    />
                  </div>
                  {seriesList.length > 0 && (
                    <select
                      value={seriesFilter}
                      onChange={(e) => setSeriesFilter(e.target.value)}
                      aria-label="Filter by series"
                      className="h-8 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
                    >
                      <option value="all">All Series</option>
                      {seriesList.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  )}
                  {fullyPostedSlugs.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setHidePostedVideos((v) => !v)}
                      className={`h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] border text-xs font-medium transition-colors shrink-0 ${
                        hidePostedVideos
                          ? "bg-[var(--studio-success-bg)] border-[var(--studio-success-border)] text-[var(--studio-success-ink)]"
                          : "bg-white border-[var(--studio-border-strong)] text-[var(--studio-ink)] hover:bg-[var(--studio-surface-subtle)]"
                      }`}
                      title="Hide videos already posted on all connected platforms"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {hidePostedVideos
                        ? `Hiding ${fullyPostedSlugs.size} posted`
                        : `Showing ${fullyPostedSlugs.size} posted`}
                    </button>
                  )}
                </div>

                {videoProjects.length === 0 ? (
                  <div className="py-12 text-center space-y-2 border border-dashed border-[var(--studio-border-strong)] rounded-[3px]">
                    <Film className="h-7 w-7 mx-auto text-[var(--studio-muted)]" />
                    <p className="text-sm font-medium text-[var(--studio-ink)]">
                      No rendered MP4 videos found yet
                    </p>
                    <p className="text-xs text-[var(--studio-muted)]">
                      Generate a video in Video Studio first, then return here to publish.
                    </p>
                    <Link
                      to="/video"
                      className="h-8 inline-flex items-center gap-1.5 px-3.5 mt-1 rounded-[3px] bg-[var(--studio-primary)] text-white text-xs font-medium hover:bg-[var(--studio-primary-hover)]"
                    >
                      Open Video Studio
                    </Link>
                  </div>
                ) : filteredVideos.length === 0 ? (
                  <div className="py-10 text-center space-y-2 text-xs text-[var(--studio-muted)]">
                    <p>
                      {videoSearch.trim()
                        ? `No videos match "${videoSearch}".`
                        : "All rendered videos are already posted or scheduled on all connected platforms."}
                    </p>
                    {hidePostedVideos && fullyPostedSlugs.size > 0 && (
                      <button
                        type="button"
                        onClick={() => setHidePostedVideos(false)}
                        className="text-[var(--studio-accent)] hover:underline font-medium"
                      >
                        Show {fullyPostedSlugs.size} already posted video{fullyPostedSlugs.size === 1 ? "" : "s"}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[460px] overflow-y-auto pr-1">
                    {filteredVideos.map((proj) => {
                      const active = proj.slug === selectedSlug;
                      const postedInfo = postedBySlug.get(proj.slug);
                      const remainingPlats = postedInfo
                        ? connectedPlatforms.filter(
                            (pl) => !postedInfo.platforms.includes(pl),
                          )
                        : [];
                      return (
                        <button
                          key={proj.slug}
                          type="button"
                          onClick={() => setSelectedSlug(proj.slug)}
                          className={`flex items-center gap-3 p-2.5 rounded-[3px] border text-left transition-colors ${
                            active
                              ? "border-[var(--studio-accent)] bg-[var(--studio-accent-soft)]"
                              : postedInfo && remainingPlats.length === 0
                                ? "border-[var(--studio-success-border)] bg-[var(--studio-success-bg)]/40 hover:bg-[var(--studio-success-bg)]"
                                : "border-[var(--studio-border)] bg-white hover:border-[var(--studio-border-strong)] hover:bg-[var(--studio-surface-subtle)]"
                          }`}
                        >
                          <div className="h-16 w-10 rounded-[2px] bg-[#18181B] overflow-hidden shrink-0 flex items-center justify-center border border-[var(--studio-border)]">
                            {proj.hasThumbnail && proj.thumbnailUrl ? (
                              <img
                                src={proj.thumbnailUrl}
                                alt={proj.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Play className="h-4 w-4 text-[#A1A1AA]" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-semibold text-[var(--studio-ink)] truncate">
                                {proj.name}
                              </span>
                              {active ? (
                                <CheckCircle2 className="h-4 w-4 text-[var(--studio-accent)] shrink-0" />
                              ) : postedInfo && remainingPlats.length === 0 ? (
                                <CheckCircle2 className="h-4 w-4 text-[var(--studio-success-ink)] shrink-0" />
                              ) : null}
                            </div>
                            <div className="text-[11px] font-mono text-[var(--studio-muted)] truncate">
                              {proj.slug}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--studio-muted)]">
                              <span className="tabular-nums">{formatBytes(proj.sizeBytes)}</span>
                              {postedInfo && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] bg-[var(--studio-success-bg)] border border-[var(--studio-success-border)] text-[var(--studio-success-ink)] font-medium">
                                  ✓ {postedInfo.platforms.join(", ")}
                                  {remainingPlats.length > 0
                                    ? ` · Ready for ${remainingPlats.join(", ")}`
                                    : postedInfo.status === "published"
                                      ? " (Posted)"
                                      : " (Scheduled)"}
                                </span>
                              )}
                              {proj.series && (
                                <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-[var(--studio-secondary)]">
                                  {proj.series}
                                </span>
                              )}
                              {proj.hasPost && (
                                <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--studio-success-bg)] text-[var(--studio-success-ink)]">
                                  post.txt
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="lg:col-span-4 studio-card p-4 space-y-3 lg:sticky lg:top-16">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--studio-secondary)]">
                    Video Preview
                  </span>
                  {selectedProject && (
                    <span className="text-[11px] font-mono text-[var(--studio-muted)] tabular-nums">
                      {formatBytes(selectedProject.sizeBytes)}
                    </span>
                  )}
                </div>

                {selectedProject?.videoUrl ? (
                  <>
                    <div className="rounded-[3px] overflow-hidden bg-black aspect-[9/16] max-h-[380px] mx-auto flex items-center justify-center border border-[var(--studio-border)]">
                      <video
                        key={selectedProject.videoUrl}
                        src={selectedProject.videoUrl}
                        poster={
                          useThumbnail && selectedProject.hasThumbnail
                            ? selectedProject.thumbnailUrl
                            : undefined
                        }
                        controls
                        playsInline
                        className="h-full w-full object-contain"
                      />
                    </div>

                    <div className="pt-2 border-t border-[var(--studio-border)] space-y-2 text-xs">
                      <div className="font-medium text-[var(--studio-ink)] truncate">
                        {selectedProject.name}
                      </div>
                      <label className="flex items-center gap-2 text-[var(--studio-secondary)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useThumbnail}
                          disabled={!selectedProject.hasThumbnail}
                          onChange={(e) => setUseThumbnail(e.target.checked)}
                          className="rounded-[2px] border-[var(--studio-border-strong)]"
                        />
                        <ImageIcon className="h-3.5 w-3.5 text-[var(--studio-muted)]" />
                        <span>
                          {selectedProject.hasThumbnail
                            ? "Attach cover thumbnail"
                            : "No thumbnail.png in project"}
                        </span>
                      </label>
                    </div>
                  </>
                ) : (
                  <div className="aspect-[9/16] max-h-[320px] rounded-[3px] bg-[var(--studio-surface-subtle)] border border-dashed border-[var(--studio-border-strong)] flex items-center justify-center text-xs text-[var(--studio-muted)]">
                    Select a video to preview
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="studio-card p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--studio-ink)]">
                    2. Select Platforms &amp; Accounts
                  </h2>
                  <p className="text-xs text-[var(--studio-muted)] mt-0.5">
                    Pick one or more pages, channels, and accounts. Your selection is remembered automatically.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded-[2px] bg-[var(--studio-accent-soft)] text-[var(--studio-accent)] border border-[#BFDBFE] text-xs font-semibold tabular-nums">
                    {selectedDestIds.length} destination{selectedDestIds.length === 1 ? "" : "s"} selected
                  </span>
                  <button
                    type="button"
                    onClick={selectAllReady}
                    className="h-8 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)]"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={clearSelection}
                    disabled={selectedDestIds.length === 0}
                    className="h-8 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-secondary)] disabled:opacity-40"
                  >
                    Clear Selection
                  </button>
                </div>
              </div>

              {groups.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[var(--studio-muted)] inline-flex items-center gap-1">
                    <Layers className="h-3.5 w-3.5" />
                    Groups:
                  </span>
                  {groups.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => applyGroup(g)}
                      className="h-7 px-2.5 rounded-[2px] border border-[var(--studio-border-strong)] bg-white hover:border-[#93C5FD] hover:bg-[var(--studio-accent-soft)] text-[var(--studio-ink)] font-medium"
                    >
                      {g.name}{" "}
                      <span className="text-[var(--studio-muted)] font-mono tabular-nums">
                        ({g.destinationIds.length})
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {loadingData ? (
                <div className="studio-card p-10 text-center text-xs text-[var(--studio-muted)] flex flex-col items-center gap-2">
                  <Loader2 className="h-5 w-5 animate-spin text-[var(--studio-accent)]" />
                  Loading connected accounts...
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {PLATFORM_ORDER.map((plat) => {
                    const list = destinationsByPlatform[plat.id];
                    const readyCount = list.filter(isDestSelectable).length;
                    const selectedInPlat = list.filter((d) =>
                      selectedDestIds.includes(d.id),
                    ).length;

                    return (
                      <section
                        key={plat.id}
                        className="studio-card overflow-hidden flex flex-col"
                      >
                        <div className="px-4 py-2.5 border-b border-[var(--studio-border)] flex items-center justify-between gap-2 bg-[var(--studio-surface-subtle)]">
                          <div className="flex items-center gap-2">
                            <PlatformIcon platform={plat.id} size={16} />
                            <h3 className="text-xs font-semibold text-[var(--studio-ink)]">
                              {plat.title}
                            </h3>
                            <span className="text-[11px] font-mono text-[var(--studio-muted)] tabular-nums">
                              ({selectedInPlat}/{list.length})
                            </span>
                          </div>

                          {readyCount > 0 ? (
                            <button
                              type="button"
                              onClick={() => togglePlatformAll(plat.id)}
                              className="text-[11px] font-medium text-[var(--studio-accent)] hover:underline"
                            >
                              {selectedInPlat === readyCount ? "Clear" : "Select all"}
                            </button>
                          ) : (
                            <Link
                              to="/accounts"
                              className="text-[11px] font-medium text-[var(--studio-accent)] hover:underline"
                            >
                              + Connect
                            </Link>
                          )}
                        </div>

                        {list.length === 0 ? (
                          <div className="p-4 text-xs text-[var(--studio-muted)] flex items-center justify-between">
                            <span>No {plat.title.toLowerCase()} connected yet.</span>
                            <Link
                              to="/accounts"
                              className="text-[var(--studio-accent)] hover:underline font-medium"
                            >
                              Add account
                            </Link>
                          </div>
                        ) : (
                          <div className="divide-y divide-[var(--studio-border)]">
                            {list.map((dest) => {
                              const selectable = isDestSelectable(dest);
                              const checked = selectedDestIds.includes(dest.id);
                              const badge = destStatusBadge(dest);
                              const alreadyOnThisPlatform = Boolean(
                                selectedSlug &&
                                  postedBySlug
                                    .get(selectedSlug)
                                    ?.platforms.includes(dest.platform.toLowerCase()),
                              );

                              return (
                                <label
                                  key={dest.id}
                                  className={`px-4 py-3 flex items-start justify-between gap-3 transition-colors ${
                                    selectable
                                      ? checked
                                        ? "bg-[var(--studio-accent-soft)]/70 cursor-pointer"
                                        : "hover:bg-[var(--studio-surface-subtle)] cursor-pointer"
                                      : "bg-[var(--studio-surface-subtle)] opacity-75 cursor-not-allowed"
                                  }`}
                                >
                                  <div className="flex items-start gap-2.5 min-w-0">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      disabled={!selectable}
                                      onChange={() => {
                                        if (selectable) toggleDestination(dest.id);
                                      }}
                                      className="mt-0.5 rounded-[2px] border-[var(--studio-border-strong)] text-[var(--studio-accent)]"
                                    />
                                    <div className="min-w-0">
                                      <div className="text-xs font-semibold text-[var(--studio-ink)] truncate">
                                        {dest.name}
                                      </div>
                                      <div className="text-[11px] text-[var(--studio-muted)] truncate">
                                        {dest.handle || dest.accountIdentifier || plat.id}
                                      </div>
                                      {dest.lastError && !selectable && (
                                        <p className="mt-1 text-[11px] text-[var(--studio-danger-ink)] line-clamp-2">
                                          {dest.lastError}
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex flex-col items-end gap-1 shrink-0">
                                    <span
                                      className={`inline-flex items-center gap-1.5 text-[10px] font-medium px-2 py-0.5 rounded-[2px] border ${badge.cls}`}
                                    >
                                      <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                                      {badge.label}
                                    </span>
                                    {alreadyOnThisPlatform && (
                                      <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-[2px] border bg-[var(--studio-success-bg)] text-[var(--studio-success-ink)] border-[var(--studio-success-border)]">
                                        ✓ Already posted
                                      </span>
                                    )}
                                    {!selectable && (
                                      <Link
                                        to="/accounts"
                                        onClick={(e) => e.stopPropagation()}
                                        className="text-[10px] text-[var(--studio-accent)] hover:underline font-medium"
                                      >
                                        Fix in Accounts
                                      </Link>
                                    )}
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-8 space-y-4">
                <div className="studio-card p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-[var(--studio-ink)]">
                        3. Customize Content
                      </h2>
                      <p className="text-xs text-[var(--studio-muted)]">
                        Write one title &amp; caption, then auto-adapt or fine-tune per platform.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAutoAdaptAll}
                      disabled={selectedPlatforms.length === 0}
                      className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] bg-[var(--studio-accent-soft)] hover:bg-[#DBEAFE] text-[var(--studio-accent)] border border-[#BFDBFE] text-xs font-medium disabled:opacity-40"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      Auto-Adapt to Platforms
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--studio-border)] pb-2.5">
                    <button
                      type="button"
                      onClick={() => setActiveOverrideTab("base")}
                      className={`h-7 px-3 rounded-[2px] text-xs font-medium transition-colors ${
                        activeOverrideTab === "base"
                          ? "bg-[var(--studio-primary)] text-white"
                          : "bg-[var(--studio-surface-subtle)] text-[var(--studio-secondary)] hover:text-[var(--studio-ink)]"
                      }`}
                    >
                      Main (All Platforms)
                    </button>
                    {selectedPlatforms.map((p) => {
                      const eff = getEffectiveContent(p.id);
                      const hasErr = eff.captionTooLong || eff.titleTooLong;
                      const customized = Boolean(
                        overrides[p.id]?.caption || overrides[p.id]?.title,
                      );
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setActiveOverrideTab(p.id)}
                          className={`h-7 inline-flex items-center gap-1.5 px-2.5 rounded-[2px] text-xs font-medium transition-colors ${
                            activeOverrideTab === p.id
                              ? "bg-[var(--studio-primary)] text-white"
                              : hasErr
                                ? "bg-[var(--studio-danger-bg)] text-[var(--studio-danger-ink)] border border-[var(--studio-danger-border)]"
                                : "bg-white text-[var(--studio-secondary)] border border-[var(--studio-border)] hover:bg-[var(--studio-surface-subtle)]"
                          }`}
                        >
                          <PlatformIcon platform={p.id} size={13} />
                          <span className="capitalize">{p.id}</span>
                          {customized && !hasErr && (
                            <span className="h-1.5 w-1.5 rounded-full bg-[var(--studio-accent)]" />
                          )}
                          {hasErr && <AlertCircle className="h-3 w-3 text-[#DC2626]" />}
                        </button>
                      );
                    })}
                  </div>

                  {activeOverrideTab === "base" ? (
                    <div className="space-y-3">
                      <label className="block">
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-medium text-[var(--studio-secondary)]">Title</span>
                          <span
                            className={`font-mono text-[11px] tabular-nums ${
                              title.length > 100 ? "text-[var(--studio-danger-ink)] font-semibold" : "text-[var(--studio-muted)]"
                            }`}
                          >
                            {title.length} / 100
                          </span>
                        </div>
                        <input
                          type="text"
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          placeholder="Short, clear title for your video..."
                          className="w-full h-9 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
                        />
                      </label>

                      <label className="block">
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-medium text-[var(--studio-secondary)]">Caption</span>
                          <span className="font-mono text-[11px] text-[var(--studio-muted)] tabular-nums">
                            {caption.length} chars
                          </span>
                        </div>
                        <textarea
                          rows={6}
                          value={caption}
                          onChange={(e) => setCaption(e.target.value)}
                          placeholder="Write your Khmer / English caption and call to action..."
                          className="w-full px-3 py-2 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)] leading-relaxed"
                        />
                      </label>

                      <label className="block">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--studio-secondary)] mb-1">
                          <MessageSquare className="h-3.5 w-3.5 text-[var(--studio-muted)]" />
                          First Comment <span className="font-normal text-[var(--studio-muted)]">(optional)</span>
                        </span>
                        <input
                          type="text"
                          value={firstComment}
                          onChange={(e) => setFirstComment(e.target.value)}
                          placeholder="e.g. Link / GitHub / question to boost comments..."
                          className="w-full h-9 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
                        />
                      </label>
                    </div>
                  ) : (
                    (() => {
                      const platMeta = PLATFORM_ORDER.find((p) => p.id === activeOverrideTab)!;
                      const eff = getEffectiveContent(activeOverrideTab);
                      const ov = overrides[activeOverrideTab] ?? {};

                      return (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between text-xs text-[var(--studio-muted)]">
                            <span>
                              Customizing <strong className="text-[var(--studio-ink)]">{platMeta.title}</strong>{" "}
                              (leave blank to inherit main content)
                            </span>
                            {(ov.title || ov.caption) && (
                              <button
                                type="button"
                                onClick={() =>
                                  setOverrides((prev) => {
                                    const next = { ...prev };
                                    delete next[activeOverrideTab];
                                    return next;
                                  })
                                }
                                className="text-[var(--studio-accent)] hover:underline text-[11px]"
                              >
                                Reset to main
                              </button>
                            )}
                          </div>

                          {platMeta.titleLimit && (
                            <label className="block">
                              <div className="flex items-center justify-between text-xs mb-1">
                                <span className="font-medium text-[var(--studio-secondary)]">
                                  YouTube Title Override
                                </span>
                                <span
                                  className={`font-mono text-[11px] tabular-nums ${
                                    eff.titleTooLong
                                      ? "text-[var(--studio-danger-ink)] font-semibold"
                                      : "text-[var(--studio-muted)]"
                                  }`}
                                >
                                  {eff.title.length} / {platMeta.titleLimit}
                                </span>
                              </div>
                              <input
                                type="text"
                                value={ov.title ?? ""}
                                onChange={(e) =>
                                  setOverrides((prev) => ({
                                    ...prev,
                                    [activeOverrideTab]: {
                                      ...prev[activeOverrideTab],
                                      title: e.target.value,
                                    },
                                  }))
                                }
                                placeholder={title || "Inherits main title..."}
                                className="w-full h-9 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
                              />
                            </label>
                          )}

                          <label className="block">
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="font-medium text-[var(--studio-secondary)]">
                                {platMeta.title} Caption Override
                              </span>
                              <span
                                className={`font-mono text-[11px] tabular-nums ${
                                  eff.captionTooLong
                                    ? "text-[var(--studio-danger-ink)] font-semibold"
                                    : "text-[var(--studio-muted)]"
                                }`}
                              >
                                {eff.caption.length} / {platMeta.charLimit}
                              </span>
                            </div>
                            <textarea
                              rows={6}
                              value={ov.caption ?? ""}
                              onChange={(e) =>
                                setOverrides((prev) => ({
                                  ...prev,
                                  [activeOverrideTab]: {
                                    ...prev[activeOverrideTab],
                                    caption: e.target.value,
                                  },
                                }))
                              }
                              placeholder={caption || "Inherits main caption..."}
                              className="w-full px-3 py-2 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)] leading-relaxed"
                            />
                          </label>
                        </div>
                      );
                    })()
                  )}

                  <div className="pt-3 border-t border-[var(--studio-border)] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--studio-secondary)]">
                        <Hash className="h-3.5 w-3.5 text-[var(--studio-muted)]" />
                        Hashtag Suggestions
                      </span>
                      <button
                        type="button"
                        disabled={loadingAiTags}
                        onClick={() => void handleSuggestAIHashtags()}
                        className="h-7 inline-flex items-center gap-1.5 px-2.5 rounded-[2px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[11px] font-medium text-[var(--studio-accent)] disabled:opacity-50"
                      >
                        {loadingAiTags ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Sparkles className="h-3 w-3" />
                        )}
                        {loadingAiTags ? "Suggesting..." : "Suggest with AI"}
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(aiHashtags.length > 0 ? aiHashtags : CURATED_KHMER_HASHTAGS).map(
                        (tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => appendHashtag(tag)}
                            className="px-2 py-1 rounded-[2px] border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] hover:bg-[var(--studio-accent-soft)] hover:border-[#BFDBFE] hover:text-[var(--studio-accent)] text-[11px] text-[var(--studio-secondary)] transition-colors"
                          >
                            {tag}
                          </button>
                        ),
                      )}
                    </div>
                  </div>

                  {contentValidationErrors.length > 0 && (
                    <div className="p-3 rounded-[3px] bg-[var(--studio-danger-bg)] border border-[var(--studio-danger-border)] text-xs text-[var(--studio-danger-ink)] space-y-1">
                      {contentValidationErrors.map((err, i) => (
                        <div key={i} className="flex items-center gap-1.5">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>{err}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-16">
                {selectedProject?.videoUrl && (
                  <div className="studio-card p-3 space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[var(--studio-secondary)]">
                      Video Preview
                    </div>
                    <div className="rounded-[2px] overflow-hidden bg-black aspect-[9/16] max-h-[300px] mx-auto border border-[var(--studio-border)]">
                      <video
                        src={selectedProject.videoUrl}
                        poster={
                          useThumbnail && selectedProject.hasThumbnail
                            ? selectedProject.thumbnailUrl
                            : undefined
                        }
                        controls
                        playsInline
                        className="h-full w-full object-contain"
                      />
                    </div>
                  </div>
                )}

                <div className="studio-card p-3 space-y-2 text-xs">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--studio-secondary)]">
                    Platform Limits
                  </div>
                  {selectedPlatforms.length === 0 ? (
                    <p className="text-[var(--studio-muted)]">
                      Select accounts in Step 2 to check platform character limits.
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--studio-border)]">
                      {selectedPlatforms.map((p) => {
                        const eff = getEffectiveContent(p.id);
                        const ok = !eff.captionTooLong && !eff.titleTooLong;
                        return (
                          <div
                            key={p.id}
                            className="flex items-center justify-between py-1.5"
                          >
                            <span className="inline-flex items-center gap-1.5 text-[var(--studio-ink)] capitalize">
                              <PlatformIcon platform={p.id} size={13} />
                              {p.id}
                            </span>
                            <span
                              className={`font-mono text-[11px] tabular-nums ${
                                ok ? "text-[var(--studio-success-ink)]" : "text-[var(--studio-danger-ink)] font-semibold"
                              }`}
                            >
                              {eff.caption.length}/{eff.charLimit}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="studio-card p-5 space-y-5">
              <div>
                <h2 className="text-sm font-semibold text-[var(--studio-ink)]">
                  4. Choose Publishing Time
                </h2>
                <p className="text-xs text-[var(--studio-muted)] mt-0.5">
                  All scheduled times default to Cambodia time (Asia/Phnom_Penh · ICT UTC+7).
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(
                  [
                    {
                      id: "now" as ScheduleMode,
                      title: "Publish Now",
                      desc: "Send immediately to all selected accounts.",
                      icon: Send,
                    },
                    {
                      id: "schedule" as ScheduleMode,
                      title: "Schedule for Later",
                      desc: "Automatically publish at your chosen ICT date & time.",
                      icon: CalendarClock,
                    },
                    {
                      id: "queue" as ScheduleMode,
                      title: "Add to Queue",
                      desc: "Reserve a time slot and hold for manual approval.",
                      icon: Clock,
                    },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = scheduleMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setScheduleMode(opt.id)}
                      className={`p-4 rounded-[3px] border text-left transition-colors space-y-1.5 ${
                        active
                          ? "border-[var(--studio-accent)] bg-[var(--studio-accent-soft)]"
                          : "border-[var(--studio-border)] hover:border-[var(--studio-border-strong)] bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <Icon
                          className={`h-4 w-4 ${active ? "text-[var(--studio-accent)]" : "text-[var(--studio-muted)]"}`}
                        />
                        {active && <CheckCircle2 className="h-4 w-4 text-[var(--studio-accent)]" />}
                      </div>
                      <div className="text-xs font-semibold text-[var(--studio-ink)]">
                        {opt.title}
                      </div>
                      <p className="text-[11px] text-[var(--studio-muted)] leading-relaxed">
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              {scheduleMode !== "now" && (
                <div className="p-4 rounded-[3px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] space-y-4">
                  <div className="flex flex-wrap items-end gap-4">
                    <label className="block">
                      <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)] block mb-1">
                        Date &amp; Time (Asia/Phnom_Penh)
                      </span>
                      <input
                        type="datetime-local"
                        value={scheduleInput}
                        onChange={(e) => setScheduleInput(e.target.value)}
                        className="h-9 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs font-mono text-[var(--studio-ink)]"
                      />
                    </label>

                    <div className="h-9 inline-flex items-center px-3 rounded-[3px] bg-white border border-[var(--studio-border)] text-xs">
                      <span className="text-[var(--studio-muted)] mr-1.5">Publishing at:</span>
                      <strong className="text-[var(--studio-ink)] tabular-nums">
                        {formatICTReadable(scheduleInput)}
                      </strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={pickNextTwoPerDaySlot}
                      className="h-7 px-2.5 rounded-[2px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-[11px] font-medium"
                    >
                      Next Open 2/Day Slot
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleInput(presetICTDate(0, 12, 0))}
                      className="h-7 px-2.5 rounded-[2px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[11px] text-[var(--studio-ink)]"
                    >
                      12:00 PM Lunch
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleInput(presetICTDate(0, 19, 30))}
                      className="h-7 px-2.5 rounded-[2px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[11px] text-[var(--studio-ink)]"
                    >
                      7:30 PM Peak
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleInput(presetICTDate(1, 12, 0))}
                      className="h-7 px-2.5 rounded-[2px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[11px] text-[var(--studio-ink)]"
                    >
                      Tomorrow 12:00 PM
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleInput(presetICTDate(1, 19, 30))}
                      className="h-7 px-2.5 rounded-[2px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[11px] text-[var(--studio-ink)]"
                    >
                      Tomorrow 7:30 PM
                    </button>
                  </div>

                  {sameDayScheduled.length > 0 && (
                    <div className="pt-3 border-t border-[var(--studio-border)] space-y-1.5 text-xs">
                      <div className="font-medium text-[var(--studio-secondary)]">
                        Already scheduled on this day ({sameDayScheduled.length}):
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {sameDayScheduled.map((c) => (
                          <span
                            key={c.id}
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[2px] bg-white border border-[var(--studio-border)] text-[11px] text-[var(--studio-ink)]"
                          >
                            <Clock className="h-3 w-3 text-[var(--studio-accent)]" />
                            <span className="font-mono tabular-nums">
                              {new Date(c.scheduledAt).toLocaleTimeString("en-US", {
                                timeZone: "Asia/Phnom_Penh",
                                hour: "numeric",
                                minute: "2-digit",
                              })}
                            </span>
                            · <span className="truncate max-w-[160px]">{c.title || c.projectSlug}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {duplicateCheck.blocked && (
                <div className="p-3.5 rounded-[3px] bg-[var(--studio-danger-bg)] border border-[var(--studio-danger-border)] text-xs text-[var(--studio-danger-ink)] flex items-start gap-2.5">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-semibold">
                      Duplicate schedule detected (blocked)
                    </div>
                    <p>
                      This video is already scheduled within 30 minutes for:{" "}
                      <strong>{duplicateCheck.conflicts.join("; ")}</strong>. Choose a different time or remove the duplicate destination.
                    </p>
                  </div>
                </div>
              )}

              {!duplicateCheck.blocked && duplicateCheck.warning && (
                <div className="p-3.5 rounded-[3px] bg-[var(--studio-warning-bg)] border border-[var(--studio-warning-border)] text-xs text-[var(--studio-warning-ink)] space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">
                        This video was already scheduled or published to some selected accounts
                      </div>
                      <p className="mt-0.5">
                        Previous match: {duplicateCheck.conflicts.join("; ")}
                      </p>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                    <input
                      type="checkbox"
                      checked={confirmDuplicateOverride}
                      onChange={(e) => setConfirmDuplicateOverride(e.target.checked)}
                      className="rounded-[2px] border-[var(--studio-warning-border)]"
                    />
                    I intentionally want to publish this video again to the same account(s)
                  </label>
                </div>
              )}
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <div className="studio-card p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--studio-border)] pb-3">
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--studio-ink)]">
                      5. Preview &amp; Publish
                    </h2>
                    <p className="text-xs text-[var(--studio-muted)]">
                      Verify your video, destinations, captions, and schedule before confirming.
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-[2px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-[var(--studio-ink)] text-xs font-medium tabular-nums">
                    {scheduleMode === "now"
                      ? "Publish Immediately"
                      : scheduleMode === "queue"
                        ? `Queue (Approval) · ${formatICTReadable(scheduleInput)}`
                        : `Schedule · ${formatICTReadable(scheduleInput)}`}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                  <div className="md:col-span-4 space-y-2.5">
                    <div className="text-[11px] font-semibold text-[var(--studio-muted)] uppercase tracking-wider">
                      Selected Video
                    </div>
                    {selectedProject ? (
                      <div className="p-3 rounded-[3px] border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] space-y-2.5">
                        {selectedProject.videoUrl && (
                          <div className="rounded-[2px] overflow-hidden bg-black aspect-[9/16] max-h-[240px] mx-auto border border-[var(--studio-border)]">
                            <video
                              src={selectedProject.videoUrl}
                              poster={
                                useThumbnail && selectedProject.hasThumbnail
                                  ? selectedProject.thumbnailUrl
                                  : undefined
                              }
                              controls
                              playsInline
                              className="h-full w-full object-contain"
                            />
                          </div>
                        )}
                        <div className="text-xs">
                          <div className="font-semibold text-[var(--studio-ink)]">
                            {selectedProject.name}
                          </div>
                          <div className="text-[11px] font-mono text-[var(--studio-muted)] tabular-nums">
                            {selectedProject.slug} · {formatBytes(selectedProject.sizeBytes)}
                          </div>
                          <div className="text-[11px] text-[var(--studio-muted)] mt-1">
                            Cover thumbnail: {useThumbnail && selectedProject.hasThumbnail ? "Included" : "Default frame"}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-[var(--studio-danger-ink)]">No video selected.</p>
                    )}
                  </div>

                  <div className="md:col-span-8 space-y-4">
                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold text-[var(--studio-muted)] uppercase tracking-wider">
                        Destination Accounts ({selectedDestinations.length})
                      </div>
                      {selectedDestinations.length === 0 ? (
                        <p className="text-xs text-[var(--studio-danger-ink)]">
                          No accounts selected. Go back to Step 2.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {selectedDestinations.map((d) => (
                            <span
                              key={d.id}
                              className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[2px] border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] text-xs text-[var(--studio-ink)]"
                            >
                              <PlatformIcon platform={d.platform} size={13} />
                              <span className="font-medium">{d.name}</span>
                              {d.handle && (
                                <span className="text-[11px] text-[var(--studio-muted)]">
                                  {d.handle}
                                </span>
                              )}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold text-[var(--studio-muted)] uppercase tracking-wider">
                        Captions per Platform
                      </div>
                      <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                        {selectedPlatforms.map((p) => {
                          const eff = getEffectiveContent(p.id);
                          return (
                            <div
                              key={p.id}
                              className="p-3 rounded-[3px] border border-[var(--studio-border)] bg-white space-y-1 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--studio-ink)]">
                                  <PlatformIcon platform={p.id} size={13} />
                                  {p.title}
                                </span>
                                <span
                                  className={`font-mono text-[11px] tabular-nums ${
                                    eff.captionTooLong || eff.titleTooLong
                                      ? "text-[var(--studio-danger-ink)] font-semibold"
                                      : "text-[var(--studio-muted)]"
                                  }`}
                                >
                                  {eff.caption.length}/{eff.charLimit} chars
                                </span>
                              </div>
                              {p.id === "youtube" && (
                                <div className="font-medium text-[var(--studio-ink)]">
                                  Title: {eff.title}
                                </div>
                              )}
                              <p className="text-[var(--studio-secondary)] whitespace-pre-wrap line-clamp-4 leading-relaxed">
                                {eff.caption}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-[var(--studio-border)] flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleSaveDraft}
                    className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)]"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Draft
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={submitting || !stepValid[1] || !stepValid[2] || !stepValid[3] || !stepValid[4]}
                      onClick={() =>
                        requestPublish(scheduleMode === "queue" ? "queue" : "schedule")
                      }
                      className="h-8 inline-flex items-center gap-1.5 px-3.5 rounded-[3px] border border-[var(--studio-accent)] bg-white hover:bg-[var(--studio-accent-soft)] text-[var(--studio-accent)] text-xs font-medium disabled:opacity-40"
                    >
                      <CalendarClock className="h-3.5 w-3.5" />
                      {scheduleMode === "queue" ? "Add to Queue" : "Schedule"}
                    </button>

                    <button
                      type="button"
                      disabled={submitting || !stepValid[1] || !stepValid[2] || !stepValid[3] || duplicateCheck.blocked}
                      onClick={() => requestPublish("now")}
                      className="h-8 inline-flex items-center gap-1.5 px-4 rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-xs font-medium disabled:opacity-40"
                    >
                      {submitting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      {submitting ? "Submitting..." : "Publish Now"}
                    </button>
                  </div>
                </div>
              </div>

              {lastCreatedCampaign && (
                <div className="studio-card p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[var(--studio-ink)]">
                      Live Destination Status — {lastCreatedCampaign.title}
                    </div>
                    <button
                      type="button"
                      onClick={() => switchTab("queue")}
                      className="text-xs font-medium text-[var(--studio-accent)] hover:underline"
                    >
                      Open Full Queue →
                    </button>
                  </div>
                  <div className="divide-y divide-[var(--studio-border)]">
                    {lastCreatedCampaign.jobs.map((j) => (
                      <div
                        key={j.id}
                        className="py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <PlatformIcon platform={j.platform} size={14} />
                          <span className="font-medium text-[var(--studio-ink)] truncate">
                            {j.destinationName}
                          </span>
                          {j.errorMessage && (
                            <span className="text-[11px] text-[var(--studio-danger-ink)] truncate">
                              · {j.errorMessage}
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[11px] capitalize px-2 py-0.5 rounded-[2px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-[var(--studio-secondary)] shrink-0">
                          {j.status.replace("_", " ")}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1) as WizardStep)}
              className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)] disabled:opacity-40"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>

            {step < 5 && (
              <button
                type="button"
                disabled={!stepValid[step]}
                onClick={() => setStep((s) => Math.min(5, s + 1) as WizardStep)}
                className="h-8 inline-flex items-center gap-1.5 px-4 rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-xs font-medium disabled:opacity-40"
              >
                Continue to {STEPS[step].label}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      <YouTubePlaylistsModal
        open={playlistsModalOpen}
        onClose={() => setPlaylistsModalOpen(false)}
        onCompleted={(msg) => showNotice(msg)}
      />

      {pendingAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="publish-confirm-title"
        >
          <div className="w-full max-w-md studio-card overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex items-center justify-between">
              <span id="publish-confirm-title" className="text-xs font-semibold text-[var(--studio-ink)]">
                Confirm Multi-Destination{" "}
                {pendingAction === "now"
                  ? "Publish"
                  : pendingAction === "queue"
                    ? "Queue"
                    : "Schedule"}
              </span>
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                aria-label="Close dialog"
                className="p-1 rounded-[2px] text-[var(--studio-muted)] hover:text-[var(--studio-ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <p className="text-[var(--studio-secondary)]">
                You are about to{" "}
                <strong className="text-[var(--studio-ink)]">
                  {pendingAction === "now"
                    ? "publish immediately"
                    : pendingAction === "queue"
                      ? `queue for approval (${formatICTReadable(scheduleInput)})`
                      : `schedule for ${formatICTReadable(scheduleInput)}`}
                </strong>{" "}
                to <strong className="text-[var(--studio-ink)]">{selectedDestinations.length} accounts</strong>:
              </p>
              <div className="max-h-44 overflow-y-auto divide-y divide-[var(--studio-border)] border border-[var(--studio-border)] rounded-[3px]">
                {selectedDestinations.map((d) => (
                  <div key={d.id} className="px-3 py-2 flex items-center gap-2">
                    <PlatformIcon platform={d.platform} size={14} />
                    <span className="font-medium text-[var(--studio-ink)]">{d.name}</span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-[var(--studio-muted)]">
                Each destination publishes independently. If one fails, successful posts are never duplicated on retry.
              </p>
            </div>
            <div className="px-4 py-3 border-t border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="h-8 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs font-medium text-[var(--studio-ink)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void executePublish(pendingAction)}
                className="h-8 px-3.5 rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-xs font-medium"
              >
                Confirm &amp;{" "}
                {pendingAction === "now"
                  ? "Publish Now"
                  : pendingAction === "queue"
                    ? "Add to Queue"
                    : "Schedule"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
