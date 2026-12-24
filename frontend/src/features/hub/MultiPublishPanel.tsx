import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Star,
  Trash2,
  X,
  XCircle,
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
import {
  extractErrorMessage,
  formatBytes,
  type StudioProject,
} from "../../shared/types/studio";
import { parsePostTxt } from "../publish/parsePostTxt";
import {
  approveCampaign,
  createCampaign,
  deleteCampaign,
  deleteCampaignJob,
  editCampaign,
  editCampaignJob,
  getJobCapabilities,
  listCampaigns,
  listDestinationGroups,
  listDestinations,
  PLATFORM_META,
  refreshCampaignJobStatus,
  retryCampaignFailed,
  type CampaignJob,
  type DestinationGroup,
  type PlatformOverride,
  type PublishCampaign,
  type SocialDestination,
  type SocialPlatform,
} from "./api";

interface MultiPublishPanelProps {
  projects: StudioProject[];
}

interface HubQueuedVideo {
  slug: string;
  project: StudioProject;
  title: string;
  caption: string;
  firstComment: string;
  useThumbnail: boolean;
  scheduleDateTime: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function defaultCambodiaSchedule(): string {
  const d = new Date(Date.now() + 30 * 60 * 1000);
  d.setSeconds(0, 0);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function defaultStartDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function computeDayDateTime(
  startDateStr: string,
  timeStr: string,
  itemIndex: number,
  stepDays: number,
  secondTimeStr = "19:30",
): string {
  const [y, m, d] = startDateStr.split("-").map(Number);
  const dayOffset = stepDays === 0 ? Math.floor(itemIndex / 2) : itemIndex * stepDays;
  const slotTime = stepDays === 0 && itemIndex % 2 === 1 ? secondTimeStr : timeStr;
  const [hh, mm] = slotTime.split(":").map(Number);
  const dt = new Date(
    y || 2026,
    (m || 1) - 1,
    (d || 1) + dayOffset,
    hh || 19,
    mm || 30,
    0,
    0,
  );
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}T${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`;
}

export const MultiPublishPanel: React.FC<MultiPublishPanelProps> = ({
  projects,
}) => {
  const videoProjects = useMemo(
    () => projects.filter((p) => p.hasVideo),
    [projects],
  );
  const [destinations, setDestinations] = useState<SocialDestination[]>([]);
  const [groups, setGroups] = useState<DestinationGroup[]>([]);
  const [campaigns, setCampaigns] = useState<PublishCampaign[]>([]);

  // Single vs Multi-Video mode inside Multi-Platform Hub
  const [videoMode, setVideoMode] = useState<"single" | "multi">("multi");

  // Single-video state
  const [selectedSlug, setSelectedSlug] = useState("");
  const [title, setTitle] = useState("");
  const [baseCaption, setBaseCaption] = useState("");
  const [firstComment, setFirstComment] = useState("");
  const [useThumbnail, setUseThumbnail] = useState(true);

  // Multi-video queue state
  const [videoSearch, setVideoSearch] = useState("");
  const [seriesFilter, setSeriesFilter] = useState("all");
  const [queuedVideos, setQueuedVideos] = useState<HubQueuedVideo[]>([]);
  const [startDate, setStartDate] = useState(defaultStartDate);
  const [postTime, setPostTime] = useState("19:30");
  const [postTime2, setPostTime2] = useState("19:30");
  const [dayGap, setDayGap] = useState(1);
  const [dispatchProgress, setDispatchProgress] = useState<string | null>(null);

  // Destinations & per-platform overrides
  const [selectedDestIds, setSelectedDestIds] = useState<string[]>([]);
  const [overrides, setOverrides] = useState<Record<string, PlatformOverride>>(
    {},
  );
  const [activeOverrideTab, setActiveOverrideTab] =
    useState<SocialPlatform>("facebook");

  const [publishNow, setPublishNow] = useState(false);
  const [scheduleInput, setScheduleInput] = useState(defaultCambodiaSchedule);
  const [requireApproval, setRequireApproval] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SafeDeleteTarget | null>(
    null,
  );
  const [refreshingJobId, setRefreshingJobId] = useState<string | null>(null);

  const [editingCampaign, setEditingCampaign] =
    useState<PublishCampaign | null>(null);
  const [editCampTitle, setEditCampTitle] = useState("");
  const [editCampCaption, setEditCampCaption] = useState("");
  const [editCampSchedule, setEditCampSchedule] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [editingJob, setEditingJob] = useState<{
    campaign: PublishCampaign;
    job: CampaignJob;
  } | null>(null);
  const [editJobTitle, setEditJobTitle] = useState("");
  const [editJobCaption, setEditJobCaption] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [d, g, c] = await Promise.all([
        listDestinations(),
        listDestinationGroups(),
        listCampaigns(),
      ]);
      setDestinations(d);
      setGroups(g);
      setCampaigns(c);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!selectedSlug && videoProjects.length > 0) {
      setSelectedSlug(videoProjects[0].slug);
    }
  }, [videoProjects, selectedSlug]);

  // Auto-fill from 1-option post.txt in Single Video mode
  useEffect(() => {
    if (!selectedSlug) return;
    const proj = videoProjects.find((p) => p.slug === selectedSlug);
    if (!proj) return;
    setUseThumbnail(proj.hasThumbnail);
    if (!proj.hasPost) {
      setTitle(proj.name);
      return;
    }
    let cancelled = false;
    fetch(`${APP_CONFIG.apiBaseUrl}/projects/media/post/${selectedSlug}`)
      .then((r) => (r.ok ? r.text() : ""))
      .then((txt) => {
        if (cancelled) return;
        const parsed = parsePostTxt(txt, proj.name);
        setTitle(parsed.title);
        setBaseCaption(parsed.caption);
        setFirstComment(parsed.firstComment);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedSlug, videoProjects]);

  const seriesList = useMemo(() => {
    const set = new Set<string>();
    videoProjects.forEach((p) => {
      if (p.series) set.add(p.series);
    });
    return Array.from(set).sort();
  }, [videoProjects]);

  const filteredVideoProjects = useMemo(() => {
    const q = videoSearch.trim().toLowerCase();
    return videoProjects.filter((p) => {
      if (seriesFilter !== "all" && p.series !== seriesFilter) return false;
      if (!q) return true;
      return (
        p.slug.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.series ?? "").toLowerCase().includes(q)
      );
    });
  }, [videoProjects, seriesFilter, videoSearch]);

  const recalcQueuedDates = (
    list: HubQueuedVideo[],
    nextStart = startDate,
    nextTime = postTime,
    nextGap = dayGap,
    nextTime2 = postTime2,
  ): HubQueuedVideo[] => {
    return list.map((item, idx) => ({
      ...item,
      scheduleDateTime: computeDayDateTime(
        nextStart,
        nextTime,
        idx,
        nextGap,
        nextTime2,
      ),
    }));
  };

  const addVideosToQueue = async (toAdd: StudioProject[]) => {
    const existing = new Set(queuedVideos.map((v) => v.slug));
    const fresh = toAdd.filter((p) => !existing.has(p.slug));
    if (fresh.length === 0) return;

    const loaded = await Promise.all(
      fresh.map(async (proj) => {
        let rawPost = "";
        if (proj.hasPost) {
          try {
            const res = await fetch(
              `${APP_CONFIG.apiBaseUrl}/projects/media/post/${proj.slug}`,
            );
            if (res.ok) rawPost = await res.text();
          } catch {
            // fallback to project name
          }
        }
        const parsed = parsePostTxt(rawPost, proj.name);
        return {
          slug: proj.slug,
          project: proj,
          title: parsed.title,
          caption: parsed.caption,
          firstComment: parsed.firstComment,
          useThumbnail: proj.hasThumbnail,
          scheduleDateTime: "",
        };
      }),
    );

    setQueuedVideos((prev) => recalcQueuedDates([...prev, ...loaded]));
  };

  const removeQueuedVideo = (slug: string) => {
    setQueuedVideos((prev) =>
      recalcQueuedDates(prev.filter((v) => v.slug !== slug)),
    );
  };

  const moveQueuedVideo = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= queuedVideos.length) return;
    setQueuedVideos((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return recalcQueuedDates(copy);
    });
  };

  const updateQueuedVideo = (slug: string, patch: Partial<HubQueuedVideo>) => {
    setQueuedVideos((prev) =>
      prev.map((item) => (item.slug === slug ? { ...item, ...patch } : item)),
    );
  };

  const applyMultiDayRule = (
    nextStart: string,
    nextTime: string,
    nextGap: number,
    nextTime2 = postTime2,
  ) => {
    let resolvedTime1 = nextTime;
    let resolvedTime2 = nextTime2;
    if (nextGap === 0 && dayGap !== 0) {
      resolvedTime1 = "12:00";
      resolvedTime2 = "19:30";
    }
    setStartDate(nextStart);
    setPostTime(resolvedTime1);
    setPostTime2(resolvedTime2);
    setDayGap(nextGap);
    setQueuedVideos((prev) =>
      recalcQueuedDates(prev, nextStart, resolvedTime1, nextGap, resolvedTime2),
    );
  };

  const enabledDests = useMemo(
    () => destinations.filter((d) => d.enabled),
    [destinations],
  );

  const projectOptions = useMemo<SelectOption[]>(
    () =>
      videoProjects.map((p) => ({
        value: p.slug,
        label: p.slug,
        description: `${formatBytes(p.sizeBytes)}${p.series ? ` · ${p.series}` : ""}`,
        thumbnailUrl: p.hasThumbnail ? p.thumbnailUrl : undefined,
      })),
    [videoProjects],
  );

  const selectedPlatforms = useMemo(() => {
    const set = new Set<SocialPlatform>();
    for (const d of destinations) {
      if (selectedDestIds.includes(d.id)) set.add(d.platform);
    }
    return Array.from(set);
  }, [destinations, selectedDestIds]);

  const toggleDest = (id: string) => {
    setSelectedDestIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const applyGroup = (g: DestinationGroup) => {
    const valid = g.destinationIds.filter((id) =>
      enabledDests.some((d) => d.id === id),
    );
    setSelectedDestIds(valid);
  };

  const updateOverride = (
    platform: SocialPlatform,
    patch: Partial<PlatformOverride>,
  ) => {
    setOverrides((prev) => ({
      ...prev,
      [platform]: { ...(prev[platform] ?? {}), ...patch },
    }));
  };

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setDispatchProgress(null);

    if (selectedDestIds.length === 0) {
      setErrorMsg("Select at least one publishing destination.");
      return;
    }

    if (videoMode === "single") {
      if (!selectedSlug) {
        setErrorMsg("Select a rendered project MP4.");
        return;
      }
      let scheduledAt: string | undefined;
      if (!publishNow) {
        const parsed = new Date(scheduleInput);
        if (Number.isNaN(parsed.getTime())) {
          setErrorMsg("Pick a valid schedule date & time.");
          return;
        }
        scheduledAt = parsed.toISOString();
      }

      setSubmitting(true);
      try {
        const created = await createCampaign({
          projectSlug: selectedSlug,
          title: title.trim() || selectedSlug,
          baseCaption: baseCaption.trim(),
          firstComment: firstComment.trim() || undefined,
          useThumbnail,
          destinationIds: selectedDestIds,
          platformOverrides: overrides,
          publishNow,
          scheduledAt,
          requireApproval,
        });
        setCampaigns((prev) => [created, ...prev]);
        setSuccessMsg(
          requireApproval
            ? `Campaign queued for manual approval across ${created.jobs.length} destination(s).`
            : publishNow
              ? `Publishing simultaneously to ${created.jobs.length} destination(s) independently...`
              : `Scheduled across ${created.jobs.length} destination(s) (Asia/Phnom_Penh).`,
        );
        setTimeout(() => void loadData(), 2500);
      } catch (err) {
        setErrorMsg(extractErrorMessage(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // MULTI-VIDEO BATCH DISPATCH ACROSS ALL SELECTED DESTINATIONS
    if (queuedVideos.length === 0) {
      setErrorMsg("Select at least one rendered video project in Step 1.");
      return;
    }

    setSubmitting(true);
    const createdList: PublishCampaign[] = [];
    const failedSlugs: string[] = [];

    try {
      for (let i = 0; i < queuedVideos.length; i++) {
        const v = queuedVideos[i];
        setDispatchProgress(
          `Dispatching video ${i + 1}/${queuedVideos.length}: ${v.slug}...`,
        );

        let scheduledAt: string | undefined;
        if (!publishNow) {
          const parsed = new Date(v.scheduleDateTime);
          if (Number.isNaN(parsed.getTime())) {
            failedSlugs.push(`${v.slug} (invalid date)`);
            continue;
          }
          scheduledAt = parsed.toISOString();
        }

        try {
          const created = await createCampaign({
            projectSlug: v.slug,
            title: v.title.trim() || v.project.name || v.slug,
            baseCaption: v.caption.trim(),
            firstComment: v.firstComment.trim() || undefined,
            useThumbnail: v.useThumbnail,
            destinationIds: selectedDestIds,
            platformOverrides: overrides,
            publishNow,
            scheduledAt,
            requireApproval,
          });
          createdList.push(created);
        } catch (err) {
          failedSlugs.push(`${v.slug} (${extractErrorMessage(err)})`);
        }
      }

      if (createdList.length > 0) {
        setCampaigns((prev) => [...createdList.reverse(), ...prev]);
        const totalJobs = createdList.reduce(
          (acc, c) => acc + c.jobs.length,
          0,
        );
        setSuccessMsg(
          requireApproval
            ? `Queued ${createdList.length} video(s) (${totalJobs} destination jobs) for manual approval.`
            : publishNow
              ? `Publishing ${createdList.length} video(s) across ${selectedDestIds.length} destination(s) (${totalJobs} independent jobs)...`
              : `Scheduled ${createdList.length} video(s) across ${selectedDestIds.length} destination(s) (${totalJobs} independent jobs, Asia/Phnom_Penh).`,
        );
        if (failedSlugs.length === 0) {
          setQueuedVideos([]);
        }
        setTimeout(() => void loadData(), 2500);
      }

      if (failedSlugs.length > 0) {
        setErrorMsg(`Failed to create campaign for: ${failedSlugs.join("; ")}`);
      }
    } finally {
      setSubmitting(false);
      setDispatchProgress(null);
    }
  };

  const handleRetryFailed = async (campaignId: string, jobId?: string) => {
    try {
      const res = await retryCampaignFailed(campaignId, jobId);
      setSuccessMsg(
        `Retrying ${res.retried} failed job(s) without duplicating published posts.`,
      );
      setTimeout(() => void loadData(), 2000);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    }
  };

  const openEditCampaign = (c: PublishCampaign) => {
    setEditingCampaign(c);
    setEditCampTitle(c.title || "");
    setEditCampCaption(c.baseCaption || "");
    if (c.scheduledAt) {
      const d = new Date(c.scheduledAt);
      if (!Number.isNaN(d.getTime())) {
        setEditCampSchedule(
          `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`,
        );
      }
    } else {
      setEditCampSchedule("");
    }
  };

  const handleSaveCampaignEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCampaign) return;
    setSavingEdit(true);
    setErrorMsg(null);
    try {
      let scheduledAt: string | undefined;
      if (editCampSchedule) {
        const parsed = new Date(editCampSchedule);
        if (!Number.isNaN(parsed.getTime())) scheduledAt = parsed.toISOString();
      }
      await editCampaign(editingCampaign.id, {
        title: editCampTitle.trim(),
        baseCaption: editCampCaption.trim(),
        scheduledAt,
      });
      setEditingCampaign(null);
      setSuccessMsg("Updated scheduled campaign and logged to SQLite.");
      await loadData();
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const openEditJob = (campaign: PublishCampaign, job: CampaignJob) => {
    setEditingJob({ campaign, job });
    setEditJobTitle(campaign.title || "");
    setEditJobCaption(campaign.baseCaption || "");
  };

  const handleSaveJobEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingJob) return;
    setSavingEdit(true);
    setErrorMsg(null);
    try {
      await editCampaignJob(editingJob.campaign.id, editingJob.job.id, {
        title: editJobTitle.trim(),
        caption: editJobCaption.trim(),
      });
      setEditingJob(null);
      setSuccessMsg(
        `Updated live post on ${editingJob.job.destinationName} and logged to SQLite.`,
      );
      await loadData();
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleRefreshJobStatus = async (
    campaignId: string,
    job: CampaignJob,
  ) => {
    setRefreshingJobId(job.id);
    setErrorMsg(null);
    try {
      const res = await refreshCampaignJobStatus(campaignId, job.id);
      setSuccessMsg(
        `Refreshed ${job.destinationName} from API → ${res.status}${res.detail ? ` (${res.detail})` : ""}`,
      );
      await loadData();
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setRefreshingJobId(null);
    }
  };

  const requestDeleteCampaign = (c: PublishCampaign) => {
    const hasPublished = c.jobs.some((j) => j.status === "published");
    setDeleteTarget({
      scope: "scheduled_post",
      title: `Delete scheduled campaign "${c.title || c.projectSlug}"?`,
      itemName: `${c.projectSlug} · ${c.jobs.length} destination(s)`,
      consequences: [
        "Deletes this scheduled campaign record from studio.db so pending jobs will not publish.",
        "Action is recorded in SQLite audit logs.",
      ],
      safeNotes: [
        "Your local studio MP4 video file is NOT deleted.",
        ...(hasPublished
          ? [
              "Already-published posts on social platforms are NOT deleted by this action.",
            ]
          : []),
      ],
      onConfirm: async () => {
        await deleteCampaign(c.id);
        setSuccessMsg(
          `Deleted scheduled campaign "${c.title || c.projectSlug}".`,
        );
        await loadData();
      },
    });
  };

  const requestDeleteJob = (c: PublishCampaign, j: CampaignJob) => {
    const isLive =
      (j.status === "published" || j.status === "scheduled_remote") &&
      Boolean(j.remotePostId);
    const meta = PLATFORM_META[j.platform] ?? PLATFORM_META.facebook;
    setDeleteTarget({
      scope: isLive ? "social_post" : "scheduled_post",
      title: isLive
        ? `Permanently delete live post from ${j.destinationName}?`
        : `Delete scheduled job for ${j.destinationName}?`,
      itemName: `${meta.label} · ${j.destinationName}${j.remotePostId ? ` (Remote ID: ${j.remotePostId})` : ""}`,
      platformLabel: meta.label,
      consequences: isLive
        ? [
            `Calls the official ${meta.label} API to permanently delete this post from ${j.destinationName}.`,
            "Comments, likes, and views on this social post will be permanently lost.",
            "Deletion is logged in studio/studio.db.",
          ]
        : [
            `Cancels and removes this queued job for ${j.destinationName} before publication.`,
            "Deletion is logged in studio/studio.db.",
          ],
      safeNotes: [
        "Your local studio MP4 video file is NOT deleted.",
        "Other destinations in this campaign are NOT affected.",
      ],
      onConfirm: async () => {
        await deleteCampaignJob(c.id, j.id);
        setSuccessMsg(
          isLive
            ? `Deleted live post from ${j.destinationName} (logged in SQLite).`
            : `Deleted scheduled job for ${j.destinationName}.`,
        );
        await loadData();
      },
    });
  };

  const activeVideoCount =
    videoMode === "multi" ? queuedVideos.length : selectedSlug ? 1 : 0;
  const totalJobsCount = activeVideoCount * selectedDestIds.length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
      {/* LEFT: Multi-Video + Multi-Destination Campaign Composer */}
      <form
        onSubmit={(e) => void handleLaunch(e)}
        className="lg:col-span-7 space-y-3"
      >
        {errorMsg && (
          <div className="p-2.5 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div className="p-2.5 rounded-[4px] bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {successMsg}
          </div>
        )}

        {/* 1. Video Selection (Multi-Video OR 1 Video) */}
        <div className="studio-card p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#14171F] flex items-center gap-1.5">
              <Film className="h-3.5 w-3.5 text-[#3B82F6]" />
              <span>
                1. Select Video{videoMode === "multi" ? "s" : ""}
                <span className="ml-1 font-normal text-[#6B7280]">
                  {videoMode === "multi"
                    ? `· រើសច្រើនវីដេអូ (${queuedVideos.length} selected)`
                    : "· វីដេអូ ១ ផុសច្រើនផេកព្រមគ្នា"}
                </span>
              </span>
            </div>

            <div className="inline-flex rounded-md border border-[#D8DCE6] p-0.5 bg-[#F9FAFB] text-[11px]">
              <button
                type="button"
                onClick={() => setVideoMode("multi")}
                className={`px-2 py-0.5 rounded-[3px] font-medium ${
                  videoMode === "multi"
                    ? "bg-white text-[#1D4ED8] shadow-xs"
                    : "text-[#525866]"
                }`}
              >
                Multi-Video ({queuedVideos.length})
              </button>
              <button
                type="button"
                onClick={() => setVideoMode("single")}
                className={`px-2 py-0.5 rounded-[3px] font-medium ${
                  videoMode === "single"
                    ? "bg-white text-[#14171F] shadow-xs"
                    : "text-[#525866]"
                }`}
              >
                1 Video
              </button>
            </div>
          </div>

          {videoMode === "single" ? (
            <>
              <SearchableSelect
                options={projectOptions}
                value={selectedSlug}
                onChange={setSelectedSlug}
                placeholder="Search rendered project MP4..."
              />
              <label className="inline-flex items-center gap-1.5 text-xs text-[#374151] cursor-pointer">
                <input
                  type="checkbox"
                  checked={useThumbnail}
                  onChange={(e) => setUseThumbnail(e.target.checked)}
                />
                Attach project cover thumbnail (Facebook & YouTube)
              </label>
            </>
          ) : (
            <div className="space-y-2.5">
              {/* Search + Series Filter + Add All / Clear */}
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="h-3.5 w-3.5 text-[#9CA3AF] absolute left-2 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={videoSearch}
                    onChange={(e) => setVideoSearch(e.target.value)}
                    placeholder="Search rendered MP4 projects..."
                    className="w-full pl-7 pr-2 py-1 rounded-md border border-[#D8DCE6] text-xs focus:outline-none focus:border-[#3B82F6]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void addVideosToQueue(filteredVideoProjects)}
                  disabled={filteredVideoProjects.length === 0}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] bg-[#EFF6FF] text-[#1D4ED8] text-[11px] font-medium disabled:opacity-40"
                >
                  <Plus className="h-3 w-3" />
                  Add All ({filteredVideoProjects.length})
                </button>
                {queuedVideos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setQueuedVideos([])}
                    className="px-2 py-1 rounded-[4px] bg-[#F3F4F6] text-[#4B5563] text-[11px]"
                  >
                    Clear
                  </button>
                )}
              </div>

              {seriesList.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setSeriesFilter("all")}
                    className={`text-[10px] px-2 py-0.5 rounded-[3px] border ${
                      seriesFilter === "all"
                        ? "bg-[#14171F] text-white border-[#14171F]"
                        : "bg-white text-[#525866] border-[#D1D5DB]"
                    }`}
                  >
                    All ({videoProjects.length})
                  </button>
                  {seriesList.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSeriesFilter(s)}
                      className={`text-[10px] px-2 py-0.5 rounded-[3px] border ${
                        seriesFilter === s
                          ? "bg-[#14171F] text-white border-[#14171F]"
                          : "bg-white text-[#525866] border-[#D1D5DB]"
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}

              {/* Clickable Thumbnail Project Picker Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[210px] overflow-y-auto pr-0.5">
                {filteredVideoProjects.map((p) => {
                  const idx = queuedVideos.findIndex((v) => v.slug === p.slug);
                  const isAdded = idx >= 0;
                  return (
                    <button
                      key={p.slug}
                      type="button"
                      onClick={() =>
                        isAdded
                          ? removeQueuedVideo(p.slug)
                          : void addVideosToQueue([p])
                      }
                      className={`flex items-center gap-2 p-1.5 rounded-[4px] border text-left transition-colors ${
                        isAdded
                          ? "bg-[#EFF6FF] border-[#3B82F6]"
                          : "bg-[#F9FAFB] border-[#E5E7EB] hover:bg-white"
                      }`}
                    >
                      {p.hasThumbnail && p.thumbnailUrl ? (
                        <img
                          src={p.thumbnailUrl}
                          alt={p.slug}
                          className="h-10 w-6 object-cover rounded-[2px] bg-[#0F1115] border border-[#D1D5DB] shrink-0"
                        />
                      ) : (
                        <div className="h-10 w-6 rounded-[2px] bg-[#0F1115] shrink-0 flex items-center justify-center text-[#9CA3AF]">
                          <ImageIcon className="h-3 w-3" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-medium text-[#14171F] truncate">
                          {p.slug}
                        </div>
                        <div className="text-[10px] text-[#6B7280] font-mono truncate">
                          {formatBytes(p.sizeBytes)}
                          {p.hasPost ? " · post.txt" : ""}
                        </div>
                      </div>
                      {isAdded ? (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-[3px] bg-[#1D4ED8] text-white shrink-0">
                          {publishNow
                            ? `#${idx + 1}`
                            : dayGap === 0
                              ? `Day ${Math.floor(idx / 2) + 1} · ${(idx % 2) + 1}/2`
                              : `Day ${idx + 1}`}
                        </span>
                      ) : (
                        <Plus className="h-3.5 w-3.5 text-[#6B7280] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Queued Videos Editor (auto-loaded from each project's post.txt) */}
              {queuedVideos.length > 0 && (
                <div className="pt-2 border-t border-[#E5E7EB] space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#14171F]">
                    <span>
                      Selected Video Queue ({queuedVideos.length} video
                      {queuedVideos.length === 1 ? "" : "s"})
                    </span>
                    <span className="font-normal text-[#6B7280]">
                      Auto-filled from each project&apos;s post.txt
                    </span>
                  </div>

                  <div className="space-y-2 max-h-[300px] overflow-y-auto pr-0.5">
                    {queuedVideos.map((v, idx) => (
                      <div
                        key={v.slug}
                        className="p-2 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="px-1.5 py-0.5 rounded-[3px] bg-[#14171F] text-white text-[10px] font-semibold shrink-0">
                              {publishNow
                                ? `Video ${idx + 1}`
                                : dayGap === 0
                                  ? `Day ${Math.floor(idx / 2) + 1} · ${(idx % 2) + 1}/2`
                                  : `Day ${idx + 1}`}
                            </span>
                            <span className="text-xs font-medium text-[#14171F] truncate">
                              {v.slug}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            {!publishNow && (
                              <input
                                type="datetime-local"
                                value={v.scheduleDateTime}
                                onChange={(e) =>
                                  updateQueuedVideo(v.slug, {
                                    scheduleDateTime: e.target.value,
                                  })
                                }
                                className="px-1.5 py-0.5 rounded-[3px] border border-[#D1D5DB] bg-white text-[10px]"
                              />
                            )}
                            <button
                              type="button"
                              onClick={() => moveQueuedVideo(idx, -1)}
                              disabled={idx === 0}
                              className="p-0.5 text-[#6B7280] hover:text-[#14171F] disabled:opacity-30"
                              title="Move up"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveQueuedVideo(idx, 1)}
                              disabled={idx === queuedVideos.length - 1}
                              className="p-0.5 text-[#6B7280] hover:text-[#14171F] disabled:opacity-30"
                              title="Move down"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeQueuedVideo(v.slug)}
                              className="p-0.5 text-[#9CA3AF] hover:text-[#DC2626]"
                              title="Remove video"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="flex items-start gap-2">
                          {v.project.hasThumbnail && v.project.thumbnailUrl && (
                            <img
                              src={v.project.thumbnailUrl}
                              alt={v.slug}
                              className="h-14 w-8 object-cover rounded-[2px] bg-[#0F1115] border border-[#D1D5DB] shrink-0"
                            />
                          )}
                          <div className="flex-1 min-w-0 space-y-1">
                            <input
                              type="text"
                              value={v.title}
                              onChange={(e) =>
                                updateQueuedVideo(v.slug, {
                                  title: e.target.value,
                                })
                              }
                              placeholder="Video title..."
                              className="w-full px-2 py-1 rounded-[3px] border border-[#D1D5DB] bg-white text-[11px]"
                            />
                            <textarea
                              rows={2}
                              value={v.caption}
                              onChange={(e) =>
                                updateQueuedVideo(v.slug, {
                                  caption: e.target.value,
                                })
                              }
                              placeholder="Caption..."
                              className="w-full px-2 py-1 rounded-[3px] border border-[#D1D5DB] bg-white text-[11px]"
                            />
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                              <label className="inline-flex items-center gap-1 text-[#374151] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={v.useThumbnail}
                                  disabled={!v.project.hasThumbnail}
                                  onChange={(e) =>
                                    updateQueuedVideo(v.slug, {
                                      useThumbnail: e.target.checked,
                                    })
                                  }
                                />
                                {v.project.hasThumbnail
                                  ? "Attach cover thumbnail"
                                  : "No thumbnail.png"}
                              </label>
                              <input
                                type="text"
                                value={v.firstComment}
                                onChange={(e) =>
                                  updateQueuedVideo(v.slug, {
                                    firstComment: e.target.value,
                                  })
                                }
                                placeholder="Optional first comment..."
                                className="flex-1 min-w-[140px] px-1.5 py-0.5 rounded-[3px] border border-[#E5E7EB] bg-white text-[10px]"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 2. Multi-Account / Multi-Page Destination Picker */}
        <div className="studio-card p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#14171F]">
              2. Select Publishing Destinations ({selectedDestIds.length}/
              {enabledDests.length})
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setSelectedDestIds(enabledDests.map((d) => d.id))
                }
                className="px-2 py-0.5 rounded-[3px] bg-[#EFF6FF] text-[#1D4ED8] text-[11px] font-medium"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={() => setSelectedDestIds([])}
                className="px-2 py-0.5 rounded-[3px] bg-[#F3F4F6] text-[#4B5563] text-[11px]"
              >
                Clear
              </button>
            </div>
          </div>

          {groups.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[#6B7280] inline-flex items-center gap-1">
                <Layers className="h-3 w-3" /> Groups:
              </span>
              {groups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => applyGroup(g)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] border border-[#E5E7EB] bg-[#F9FAFB] hover:border-[#3B82F6] text-[11px] text-[#374151]"
                >
                  {g.isFavorite && (
                    <Star className="h-2.5 w-2.5 text-[#F59E0B] fill-[#F59E0B]" />
                  )}
                  {g.name} ({g.destinationIds.length})
                </button>
              ))}
            </div>
          )}

          {enabledDests.length === 0 ? (
            <div className="p-3 rounded-[4px] bg-[#FEFCE8] border border-[#FEF08A] text-xs text-[#854D0E]">
              No enabled destinations yet. Open <strong>Accounts</strong> in the
              sidebar to connect Facebook Pages, YouTube Channels, Telegram
              Channels, TikTok, or Instagram accounts.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {enabledDests.map((d) => {
                const checked = selectedDestIds.includes(d.id);
                const meta =
                  PLATFORM_META[d.platform] ?? PLATFORM_META.facebook;
                return (
                  <label
                    key={d.id}
                    className={`flex items-center justify-between gap-2 p-2 rounded-[4px] border cursor-pointer transition-colors ${
                      checked
                        ? "bg-[#EFF6FF] border-[#3B82F6]"
                        : "bg-[#F9FAFB] border-[#E5E7EB] hover:bg-white"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDest(d.id)}
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-medium text-[#14171F] truncate">
                          {d.name}
                        </span>
                        <span className="block text-[10px] text-[#6B7280] font-mono truncate">
                          {d.handle || d.accountIdentifier || d.platform}
                        </span>
                      </span>
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-[3px] border shrink-0 ${meta.badgeClass}`}
                    >
                      {meta.short}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* 3. Caption (Single Mode) + Per-Platform Customization (Both Modes) */}
        <div className="studio-card p-4 space-y-2.5">
          <div className="text-xs font-semibold text-[#14171F]">
            3.{" "}
            {videoMode === "single"
              ? "Caption & Per-Platform Customization"
              : "Per-Platform Hashtags & Caption Overrides (Applied to All Queued Videos)"}
          </div>

          {videoMode === "single" && (
            <>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Video Title (auto-filled from post.txt)"
                className="w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs"
              />
              <textarea
                rows={4}
                value={baseCaption}
                onChange={(e) => setBaseCaption(e.target.value)}
                placeholder="Default Khmer / English caption shared across all selected destinations..."
                className="w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs leading-relaxed"
              />
              <input
                type="text"
                value={firstComment}
                onChange={(e) => setFirstComment(e.target.value)}
                placeholder="Optional first comment (Facebook & YouTube)"
                className="w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs"
              />
            </>
          )}

          {selectedPlatforms.length > 0 ? (
            <div
              className={`${videoMode === "single" ? "pt-2 border-t border-[#F3F4F6]" : ""} space-y-2`}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-[#525866]">
                  Customize per platform:
                </span>
                {selectedPlatforms.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setActiveOverrideTab(p)}
                    className={`px-2 py-0.5 rounded-[3px] text-[11px] font-medium ${
                      activeOverrideTab === p
                        ? "bg-[#EFF6FF] text-[#1D4ED8]"
                        : "bg-[#F3F4F6] text-[#4B5563]"
                    }`}
                  >
                    {PLATFORM_META[p].label}
                  </button>
                ))}
              </div>
              <div className="p-2.5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] space-y-2">
                <input
                  type="text"
                  value={overrides[activeOverrideTab]?.hashtags ?? ""}
                  onChange={(e) =>
                    updateOverride(activeOverrideTab, {
                      hashtags: e.target.value,
                    })
                  }
                  placeholder={`Extra hashtags for ${PLATFORM_META[activeOverrideTab].label} (e.g. #khmertech #cambodia)`}
                  className="w-full px-2 py-1 rounded-md border border-[#D8DCE6] bg-white text-xs"
                />
                {videoMode === "single" && (
                  <textarea
                    rows={2}
                    value={overrides[activeOverrideTab]?.caption ?? ""}
                    onChange={(e) =>
                      updateOverride(activeOverrideTab, {
                        caption: e.target.value,
                      })
                    }
                    placeholder={`Optional custom caption override for ${PLATFORM_META[activeOverrideTab].label} (leave blank to use default)`}
                    className="w-full px-2 py-1 rounded-md border border-[#D8DCE6] bg-white text-xs"
                  />
                )}
              </div>
            </div>
          ) : (
            videoMode === "multi" && (
              <p className="text-[11px] text-[#6B7280]">
                Select one or more destinations in Step 2 to customize extra
                platform hashtags.
              </p>
            )
          )}
        </div>

        {/* 4. Schedule (Single OR Multi-Day Day 1, 2, 3...), Approval & Launch */}
        <div className="studio-card p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-md border border-[#D8DCE6] p-0.5 bg-[#F9FAFB] text-xs">
              <button
                type="button"
                onClick={() => setPublishNow(false)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[3px] font-medium ${
                  !publishNow
                    ? "bg-white text-[#1D4ED8] shadow-xs"
                    : "text-[#525866]"
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                {videoMode === "multi"
                  ? "Multi-Day Schedule (Day 1, 2, 3...)"
                  : "Schedule (Phnom Penh)"}
              </button>
              <button
                type="button"
                onClick={() => setPublishNow(true)}
                className={`px-2.5 py-1 rounded-[3px] font-medium ${
                  publishNow
                    ? "bg-white text-[#14171F] shadow-xs"
                    : "text-[#525866]"
                }`}
              >
                Publish Now
              </button>
            </div>

            <label className="inline-flex items-center gap-1.5 text-xs text-[#374151] cursor-pointer">
              <input
                type="checkbox"
                checked={requireApproval}
                onChange={(e) => setRequireApproval(e.target.checked)}
              />
              Require manual approval first
            </label>
          </div>

          {!publishNow &&
            (videoMode === "single" ? (
              <input
                type="datetime-local"
                value={scheduleInput}
                onChange={(e) => setScheduleInput(e.target.value)}
                className="px-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs"
              />
            ) : (
              <div className="p-2.5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <label className="block">
                  <span className="text-[11px] font-medium text-[#374151]">
                    Day 1 Start Date
                  </span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) =>
                      applyMultiDayRule(e.target.value, postTime, dayGap)
                    }
                    className="mt-1 w-full px-2 py-1 rounded-md border border-[#D8DCE6] bg-white text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-medium text-[#374151]">
                    {dayGap === 0 ? "Slot 1 & Slot 2 (ICT)" : "Publish Time (ICT)"}
                  </span>
                  {dayGap === 0 ? (
                    <div className="mt-1 flex items-center gap-1">
                      <input
                        type="time"
                        value={postTime}
                        onChange={(e) =>
                          applyMultiDayRule(startDate, e.target.value, dayGap, postTime2)
                        }
                        className="w-full px-1.5 py-1 rounded-md border border-[#D8DCE6] bg-white text-xs"
                        title="Slot 1 (e.g. 12:00 Lunch)"
                      />
                      <input
                        type="time"
                        value={postTime2}
                        onChange={(e) =>
                          applyMultiDayRule(startDate, postTime, dayGap, e.target.value)
                        }
                        className="w-full px-1.5 py-1 rounded-md border border-[#D8DCE6] bg-white text-xs"
                        title="Slot 2 (e.g. 19:30 Evening)"
                      />
                    </div>
                  ) : (
                    <div className="mt-1 flex items-center gap-1">
                      <input
                        type="time"
                        value={postTime}
                        onChange={(e) =>
                          applyMultiDayRule(startDate, e.target.value, dayGap)
                        }
                        className="w-full px-2 py-1 rounded-md border border-[#D8DCE6] bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          applyMultiDayRule(startDate, "19:30", dayGap)
                        }
                        className="px-1.5 py-1 rounded-[3px] border border-[#D1D5DB] bg-white text-[10px] hover:border-[#3B82F6]"
                        title="Phnom Penh Peak 7:30 PM"
                      >
                        19:30
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          applyMultiDayRule(startDate, "20:30", dayGap)
                        }
                        className="px-1.5 py-1 rounded-[3px] border border-[#D1D5DB] bg-white text-[10px] hover:border-[#3B82F6]"
                        title="Students Peak 8:30 PM"
                      >
                        20:30
                      </button>
                    </div>
                  )}
                </label>
                <label className="block">
                  <span className="text-[11px] font-medium text-[#374151]">
                    Spacing
                  </span>
                  <select
                    value={dayGap}
                    onChange={(e) =>
                      applyMultiDayRule(
                        startDate,
                        postTime,
                        Number(e.target.value),
                      )
                    }
                    className="mt-1 w-full px-2 py-1 rounded-md border border-[#D8DCE6] bg-white text-xs"
                  >
                    <option value={0}>2 videos / day (12:00 &amp; 19:30 ICT)</option>
                    <option value={1}>1 video / day (Day 1, 2, 3...)</option>
                    <option value={2}>Every 2 days (Day 1, 3, 5...)</option>
                    <option value={3}>Every 3 days (Day 1, 4, 7...)</option>
                    <option value={7}>Weekly (Every 7 days)</option>
                  </select>
                </label>
              </div>
            ))}

          <button
            type="submit"
            disabled={
              submitting ||
              selectedDestIds.length === 0 ||
              activeVideoCount === 0
            }
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {submitting
              ? dispatchProgress || "Dispatching Campaign..."
              : videoMode === "multi"
                ? requireApproval
                  ? `Queue ${activeVideoCount} Video(s) × ${selectedDestIds.length} Destination(s) for Approval (${totalJobsCount} jobs)`
                  : publishNow
                    ? `Publish ${activeVideoCount} Video(s) × ${selectedDestIds.length} Destination(s) Now (${totalJobsCount} jobs)`
                    : `Schedule ${activeVideoCount} Video(s) × ${selectedDestIds.length} Destination(s) (${totalJobsCount} jobs)`
                : requireApproval
                  ? `Queue for Approval (${selectedDestIds.length} destinations)`
                  : publishNow
                    ? `Publish Simultaneously to ${selectedDestIds.length} Destination(s)`
                    : `Schedule Across ${selectedDestIds.length} Destination(s)`}
          </button>
        </div>
      </form>

      {/* RIGHT: Independent Per-Destination Status Monitor */}
      <div className="lg:col-span-5 studio-card p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2">
          <div>
            <h2 className="text-xs font-semibold text-[#14171F]">
              Multi-Destination Campaigns ({campaigns.length})
            </h2>
            <p className="text-[11px] text-[#6B7280]">
              Independent per-account status & safe Retry Failed
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#D8DCE6] text-[11px] text-[#374151]"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {campaigns.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#6B7280]">
            No multi-platform campaigns yet. Select videos & destinations on the
            left and publish!
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[680px] overflow-y-auto pr-0.5">
            {campaigns.map((c) => {
              const failedCount = c.jobs.filter(
                (j) => j.status === "failed",
              ).length;
              return (
                <div
                  key={c.id}
                  className="p-2.5 rounded-[4px] border border-[#E5E7EB] bg-[#F9FAFB] space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#14171F] truncate">
                        {c.title || c.projectSlug}
                      </div>
                      <div className="text-[10px] text-[#6B7280] font-mono">
                        {c.projectSlug} ·{" "}
                        {c.scheduledAt
                          ? new Date(c.scheduledAt).toLocaleString()
                          : "Immediate"}
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-medium px-1.5 py-0.5 rounded-[3px] shrink-0 ${
                        c.approvalStatus === "pending_approval"
                          ? "bg-[#FEFCE8] text-[#A16207]"
                          : c.status === "completed"
                            ? "bg-[#F0FDF4] text-[#15803D]"
                            : c.status === "failed" ||
                                c.status === "partial_failed"
                              ? "bg-[#FEF2F2] text-[#B91C1C]"
                              : "bg-[#EFF6FF] text-[#1D4ED8]"
                      }`}
                    >
                      {c.approvalStatus === "pending_approval"
                        ? "Pending Approval"
                        : c.status}
                    </span>
                  </div>

                  {/* Independent Job Rows with API-Gated Edit / Delete / Refresh */}
                  <div className="space-y-1">
                    {c.jobs.map((j) => {
                      const meta =
                        PLATFORM_META[j.platform] ?? PLATFORM_META.facebook;
                      const caps = getJobCapabilities(j);
                      return (
                        <div
                          key={j.id}
                          className="flex items-center justify-between gap-2 px-2 py-1 rounded-[3px] bg-white border border-[#E5E7EB] text-[11px]"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`text-[9px] font-semibold px-1 py-0.5 rounded-[2px] border ${meta.badgeClass}`}
                            >
                              {meta.short}
                            </span>
                            <span className="truncate font-medium text-[#14171F]">
                              {j.destinationName}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {j.status === "published" ||
                            j.status === "scheduled_remote" ? (
                              <span
                                title={
                                  caps.reason || `Remote ID: ${j.remotePostId}`
                                }
                                className="inline-flex items-center gap-0.5 text-[#15803D] font-medium"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                {j.status === "scheduled_remote"
                                  ? "Scheduled"
                                  : "Published"}
                              </span>
                            ) : j.status === "failed" ? (
                              <span
                                title={j.errorMessage}
                                className="inline-flex items-center gap-0.5 text-[#DC2626] font-medium"
                              >
                                <XCircle className="h-3 w-3" />
                                Failed
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5 text-[#6B7280]">
                                <Clock className="h-3 w-3" />
                                {j.status}
                              </span>
                            )}
                            {j.remoteUrl && (
                              <a
                                href={j.remoteUrl}
                                target="_blank"
                                rel="noreferrer"
                                title="Open on platform"
                                className="text-[#3B82F6] hover:underline"
                              >
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                            {caps.canRefresh && (
                              <button
                                type="button"
                                disabled={refreshingJobId === j.id}
                                onClick={() =>
                                  void handleRefreshJobStatus(c.id, j)
                                }
                                title="Refresh live status from platform API"
                                className="text-[#525866] hover:text-[#1D4ED8] disabled:opacity-40"
                              >
                                <RefreshCw
                                  className={`h-3 w-3 ${refreshingJobId === j.id ? "animate-spin" : ""}`}
                                />
                              </button>
                            )}
                            {caps.canEditRemote && (
                              <button
                                type="button"
                                onClick={() => openEditJob(c, j)}
                                title={`Edit published ${meta.label} post via official API`}
                                className="text-[#525866] hover:text-[#1D4ED8]"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            )}
                            {caps.canDeleteRemote &&
                              j.status !== "canceled" && (
                                <button
                                  type="button"
                                  onClick={() => requestDeleteJob(c, j)}
                                  title={
                                    j.status === "published" ||
                                    j.status === "scheduled_remote"
                                      ? `Delete live post from ${meta.label} (2-step confirmation)`
                                      : "Delete scheduled job (2-step confirmation)"
                                  }
                                  className="text-[#9CA3AF] hover:text-[#DC2626]"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )}
                            {j.status === "failed" && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleRetryFailed(c.id, j.id)
                                }
                                title="Retry this destination only"
                                className="text-[#1D4ED8] hover:underline"
                              >
                                <RotateCcw className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Action bar for approval / edit scheduled / retry failed / safe delete */}
                  <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                    {c.approvalStatus === "pending_approval" && (
                      <button
                        type="button"
                        onClick={() =>
                          void approveCampaign(c.id).then(loadData)
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[3px] bg-[#16A34A] text-white text-[11px] font-medium"
                      >
                        <ShieldAlert className="h-3 w-3" />
                        Approve & Release
                      </button>
                    )}
                    {c.status === "pending" && (
                      <button
                        type="button"
                        onClick={() => openEditCampaign(c)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[3px] border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-[11px] text-[#374151]"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit Scheduled
                      </button>
                    )}
                    {failedCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleRetryFailed(c.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[3px] bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-[11px] font-medium"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Retry {failedCount} Failed Only
                      </button>
                    )}
                    {c.status !== "completed" && (
                      <button
                        type="button"
                        onClick={() => requestDeleteCampaign(c)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[3px] text-[11px] text-[#6B7280] hover:text-[#DC2626]"
                      >
                        <Trash2 className="h-3 w-3" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit Scheduled Campaign Modal */}
      {editingCampaign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={(e) => void handleSaveCampaignEdit(e)}
            className="w-full max-w-md bg-white border border-[var(--studio-border)] rounded-[3px] overflow-hidden"
          >
            <div className="px-4 py-2.5 border-b border-[#E5E7EB] flex items-center justify-between bg-[#F9FAFB]">
              <span className="text-xs font-semibold text-[#14171F]">
                Edit Scheduled Campaign
              </span>
              <button
                type="button"
                onClick={() => setEditingCampaign(null)}
                className="text-[#6B7280] hover:text-[#14171F]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <label className="block">
                <span className="text-[11px] font-medium text-[#374151]">
                  Title
                </span>
                <input
                  type="text"
                  value={editCampTitle}
                  onChange={(e) => setEditCampTitle(e.target.value)}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-medium text-[#374151]">
                  Caption
                </span>
                <textarea
                  rows={4}
                  value={editCampCaption}
                  onChange={(e) => setEditCampCaption(e.target.value)}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs"
                />
              </label>
              <label className="block">
                <span className="text-[11px] font-medium text-[#374151]">
                  Scheduled Time (Asia/Phnom_Penh)
                </span>
                <input
                  type="datetime-local"
                  value={editCampSchedule}
                  onChange={(e) => setEditCampSchedule(e.target.value)}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs"
                />
              </label>
            </div>
            <div className="px-4 py-2.5 border-t border-[#E5E7EB] bg-[#F9FAFB] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCampaign(null)}
                className="px-3 py-1.5 rounded-md border border-[#D8DCE6] bg-white text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-3.5 py-1.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
              >
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Live / Remote-Scheduled Post Modal (Official API Only) */}
      {editingJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={(e) => void handleSaveJobEdit(e)}
            className="w-full max-w-md bg-white border border-[var(--studio-border)] rounded-[3px] overflow-hidden"
          >
            <div className="px-4 py-2.5 border-b border-[#E5E7EB] flex items-center justify-between bg-[#F9FAFB]">
              <span className="text-xs font-semibold text-[#14171F]">
                Edit Live Post · {editingJob.job.destinationName}
              </span>
              <button
                type="button"
                onClick={() => setEditingJob(null)}
                className="text-[#6B7280] hover:text-[#14171F]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              {editingJob.job.platform === "youtube" && (
                <label className="block">
                  <span className="text-[11px] font-medium text-[#374151]">
                    YouTube Title
                  </span>
                  <input
                    type="text"
                    maxLength={100}
                    value={editJobTitle}
                    onChange={(e) => setEditJobTitle(e.target.value)}
                    className="mt-1 w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs"
                  />
                </label>
              )}
              <label className="block">
                <span className="text-[11px] font-medium text-[#374151]">
                  {editingJob.job.platform === "youtube"
                    ? "Description"
                    : "Caption / Message"}
                </span>
                <textarea
                  rows={4}
                  value={editJobCaption}
                  onChange={(e) => setEditJobCaption(e.target.value)}
                  className="mt-1 w-full px-2.5 py-1.5 rounded-md border border-[#D8DCE6] text-xs"
                />
              </label>
            </div>
            <div className="px-4 py-2.5 border-t border-[#E5E7EB] bg-[#F9FAFB] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingJob(null)}
                className="px-3 py-1.5 rounded-md border border-[#D8DCE6] bg-white text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-3.5 py-1.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
              >
                {savingEdit ? "Updating API..." : "Update on Platform"}
              </button>
            </div>
          </form>
        </div>
      )}

      <SafeDeleteModal
        target={deleteTarget}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
};
