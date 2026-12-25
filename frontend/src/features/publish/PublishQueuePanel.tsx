import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import {
  approveCampaign,
  deleteCampaign,
  deleteCampaignJob,
  editCampaign,
  editCampaignJob,
  getJobCapabilities,
  refreshCampaignJobStatus,
  retryCampaignFailed,
  type CampaignJob,
  type PublishCampaign,
} from "../hub/api";
import { PlatformIcon, PLATFORM_NAMES } from "../../shared/components/PlatformIcon";
import {
  SafeDeleteModal,
  type SafeDeleteTarget,
} from "../../shared/components/SafeDeleteModal";
import { ListRowsSkeleton } from "../../shared/components/PageLoader";
import { extractErrorMessage } from "../../shared/types/studio";
import type { FacebookScheduledPost } from "../facebook/api";
import type { YouTubeVideoItem } from "../youtube/api";

interface PublishQueuePanelProps {
  campaigns: PublishCampaign[];
  remoteYtVideos?: YouTubeVideoItem[];
  remoteFbPosts?: FacebookScheduledPost[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

interface RemoteQueueItem {
  id: string;
  platform: "youtube" | "facebook";
  accountName: string;
  title: string;
  status: "scheduled" | "published";
  isoTime: string;
  thumbnailUrl?: string;
  externalUrl?: string;
}

type QueueFilter = "all" | "scheduled" | "pending_approval" | "published" | "failed";

function formatICT(iso?: string): string {
  if (!iso) return "Immediate";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return (
    d.toLocaleString("en-US", {
      timeZone: "Asia/Phnom_Penh",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }) + " ICT"
  );
}

function toDateTimeLocal(iso?: string): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + 30 * 60 * 1000);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function statusMeta(status: string): { label: string; cls: string } {
  switch (status) {
    case "published":
    case "completed":
      return {
        label: status === "completed" ? "Completed" : "Published",
        cls: "bg-[var(--studio-success-bg)] text-[var(--studio-success-ink)] border-[var(--studio-success-border)]",
      };
    case "scheduled_remote":
      return {
        label: "Scheduled",
        cls: "bg-[var(--studio-accent-soft)] text-[var(--studio-accent)] border-[#BFDBFE]",
      };
    case "publishing":
    case "running":
      return {
        label: "Publishing",
        cls: "bg-[var(--studio-accent-soft)] text-[var(--studio-accent)] border-[#BFDBFE]",
      };
    case "queued":
    case "pending":
      return {
        label: "Queued",
        cls: "bg-[var(--studio-surface-subtle)] text-[var(--studio-secondary)] border-[var(--studio-border)]",
      };
    case "partial_failed":
      return {
        label: "Partial Failure",
        cls: "bg-[var(--studio-warning-bg)] text-[var(--studio-warning-ink)] border-[var(--studio-warning-border)]",
      };
    case "failed":
      return {
        label: "Failed",
        cls: "bg-[var(--studio-danger-bg)] text-[var(--studio-danger-ink)] border-[var(--studio-danger-border)]",
      };
    case "canceled":
      return {
        label: "Canceled",
        cls: "bg-[var(--studio-surface-subtle)] text-[var(--studio-muted)] border-[var(--studio-border)]",
      };
    default:
      return {
        label: status,
        cls: "bg-[var(--studio-surface-subtle)] text-[var(--studio-secondary)] border-[var(--studio-border)]",
      };
  }
}

export const PublishQueuePanel: React.FC<PublishQueuePanelProps> = ({
  campaigns,
  remoteYtVideos = [],
  remoteFbPosts = [],
  loading,
  onRefresh,
  onNotice,
  onError,
}) => {
  const [filter, setFilter] = useState<QueueFilter>("all");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SafeDeleteTarget | null>(null);

  const [editingCampaign, setEditingCampaign] = useState<PublishCampaign | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editCaption, setEditCaption] = useState("");
  const [editSchedule, setEditSchedule] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [editingJob, setEditingJob] = useState<{
    campaign: PublishCampaign;
    job: CampaignJob;
  } | null>(null);
  const [editJobTitle, setEditJobTitle] = useState("");
  const [editJobCaption, setEditJobCaption] = useState("");

  useEffect(() => {
    if (!editingCampaign && !editingJob) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !savingEdit) {
        setEditingCampaign(null);
        setEditingJob(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingCampaign, editingJob, savingEdit]);

  const safeCampaigns = useMemo(
    () => (campaigns ?? []).map((c) => ({ ...c, jobs: c.jobs ?? [] })),
    [campaigns],
  );

  const remoteItems = useMemo<RemoteQueueItem[]>(() => {
    const seen = new Set<string>();
    for (const c of safeCampaigns) {
      for (const j of c.jobs) {
        if (j.remotePostId) seen.add(`${j.platform}:${j.remotePostId}`);
      }
    }
    const nowMs = Date.now();
    const out: RemoteQueueItem[] = [];

    for (const v of remoteYtVideos) {
      if (seen.has(`youtube:${v.id}`)) continue;
      const iso = v.publishAt || v.publishedAt || "";
      const pubMs = v.publishAt ? new Date(v.publishAt).getTime() : 0;
      const isScheduled = Boolean(v.publishAt) && !Number.isNaN(pubMs) && pubMs > nowMs;
      out.push({
        id: `yt:${v.id}`,
        platform: "youtube",
        accountName: v.channelTitle || "YouTube Channel",
        title: v.title || `YouTube Video (${v.id})`,
        status: isScheduled ? "scheduled" : "published",
        isoTime: iso,
        thumbnailUrl: v.thumbnailUrl,
        externalUrl: v.watchUrl,
      });
    }

    for (const p of remoteFbPosts) {
      if (seen.has(`facebook:${p.id}`)) continue;
      const iso = p.scheduled_publish_time
        ? new Date(p.scheduled_publish_time * 1000).toISOString()
        : p.created_time || "";
      const isScheduled =
        Boolean(p.scheduled_publish_time) && p.scheduled_publish_time! * 1000 > nowMs;
      out.push({
        id: `fb:${p.id}`,
        platform: "facebook",
        accountName: "Facebook Page",
        title: p.message || `Facebook Post (${p.id})`,
        status: isScheduled ? "scheduled" : "published",
        isoTime: iso,
        thumbnailUrl: p.full_picture,
        externalUrl: p.permalink_url,
      });
    }

    out.sort((a, b) => {
      if (a.status !== b.status) return a.status === "scheduled" ? -1 : 1;
      return (new Date(b.isoTime).getTime() || 0) - (new Date(a.isoTime).getTime() || 0);
    });
    return out;
  }, [safeCampaigns, remoteYtVideos, remoteFbPosts]);

  const isCampaignScheduled = (c: PublishCampaign) =>
    c.status !== "canceled" &&
    (c.status === "pending" ||
      c.status === "running" ||
      c.jobs.some((j) => j.status === "queued" || j.status === "scheduled_remote"));

  const isCampaignPublished = (c: PublishCampaign) =>
    c.status !== "canceled" &&
    c.jobs.some((j) => j.status === "published") &&
    !c.jobs.some(
      (j) =>
        j.status === "queued" ||
        j.status === "publishing" ||
        j.status === "scheduled_remote",
    );

  const counts = useMemo(() => {
    let scheduled = 0;
    let pendingApproval = 0;
    let published = 0;
    let failed = 0;
    for (const c of safeCampaigns) {
      if (c.status === "canceled") continue;
      if (c.approvalStatus === "pending_approval") pendingApproval++;
      if (isCampaignPublished(c)) published++;
      if (c.status === "failed" || c.status === "partial_failed") failed++;
      if (isCampaignScheduled(c)) scheduled++;
    }
    for (const r of remoteItems) {
      if (r.status === "scheduled") scheduled++;
      else published++;
    }
    return {
      all: safeCampaigns.length + remoteItems.length,
      scheduled,
      pendingApproval,
      published,
      failed,
    };
  }, [safeCampaigns, remoteItems]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return safeCampaigns.filter((c) => {
      if (filter === "pending_approval" && c.approvalStatus !== "pending_approval") {
        return false;
      }
      if (filter === "published" && !isCampaignPublished(c)) {
        return false;
      }
      if (filter === "failed" && c.status !== "failed" && c.status !== "partial_failed") {
        return false;
      }
      if (filter === "scheduled" && !isCampaignScheduled(c)) {
        return false;
      }
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.projectSlug.toLowerCase().includes(q) ||
        c.jobs.some(
          (j) =>
            j.destinationName.toLowerCase().includes(q) ||
            j.platform.toLowerCase().includes(q),
        )
      );
    });
  }, [safeCampaigns, filter, search]);

  const filteredRemote = useMemo(() => {
    if (filter === "pending_approval" || filter === "failed") return [];
    const q = search.trim().toLowerCase();
    return remoteItems.filter((r) => {
      if (filter === "scheduled" && r.status !== "scheduled") return false;
      if (filter === "published" && r.status !== "published") return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.accountName.toLowerCase().includes(q) ||
        r.platform.toLowerCase().includes(q)
      );
    });
  }, [remoteItems, filter, search]);

  const handleApprove = async (c: PublishCampaign) => {
    setBusyId(c.id);
    try {
      await approveCampaign(c.id);
      onNotice(`Approved "${c.title || c.projectSlug}" for publishing.`);
      await onRefresh();
    } catch (err) {
      onError(extractErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleRetry = async (campaignId: string, jobId?: string) => {
    setBusyId(jobId ?? campaignId);
    try {
      const res = await retryCampaignFailed(campaignId, jobId);
      onNotice(`Queued ${res.retried} failed job(s) for retry.`);
      await onRefresh();
    } catch (err) {
      onError(extractErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleRefreshJob = async (campaignId: string, job: CampaignJob) => {
    setBusyId(job.id);
    try {
      const res = await refreshCampaignJobStatus(campaignId, job.id);
      onNotice(
        res.detail ||
          `${PLATFORM_NAMES[job.platform] ?? job.platform} status: ${res.status}`,
      );
      await onRefresh();
    } catch (err) {
      onError(extractErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const openCampaignEdit = (c: PublishCampaign) => {
    setEditingCampaign(c);
    setEditTitle(c.title);
    setEditCaption(c.baseCaption);
    setEditSchedule(toDateTimeLocal(c.scheduledAt));
  };

  const handleSaveCampaignEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCampaign) return;
    setSavingEdit(true);
    try {
      const iso = editSchedule ? new Date(editSchedule).toISOString() : undefined;
      await editCampaign(editingCampaign.id, {
        title: editTitle.trim(),
        baseCaption: editCaption.trim(),
        scheduledAt: iso,
      });
      setEditingCampaign(null);
      onNotice("Updated scheduled post details.");
      await onRefresh();
    } catch (err) {
      onError(extractErrorMessage(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveJobEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingJob) return;
    setSavingEdit(true);
    try {
      const res = await editCampaignJob(editingJob.campaign.id, editingJob.job.id, {
        title: editJobTitle.trim() || undefined,
        caption: editJobCaption.trim() || undefined,
      });
      setEditingJob(null);
      onNotice(res.detail || "Updated post on platform.");
      await onRefresh();
    } catch (err) {
      onError(extractErrorMessage(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const requestDeleteCampaign = (c: PublishCampaign) => {
    const hasLive = c.jobs.some(
      (j) => (j.status === "published" || j.status === "scheduled_remote") && j.remotePostId,
    );
    setDeleteTarget({
      scope: hasLive ? "social_post" : "scheduled_post",
      title: hasLive
        ? `Delete campaign "${c.title || c.projectSlug}"?`
        : `Delete scheduled post "${c.title || c.projectSlug}"?`,
      itemName: `${c.title || c.projectSlug} (${c.jobs.length} destination${c.jobs.length === 1 ? "" : "s"})`,
      consequences: hasLive
        ? [
            "Cancels pending jobs and removes supported remote posts via platform APIs.",
            "Recorded in studio/studio.db audit log.",
          ]
        : [
            "Removes this scheduled campaign before it publishes to any platform.",
            "Recorded in studio/studio.db audit log.",
          ],
      safeNotes: ["Your local studio MP4 video file is NOT deleted."],
      onConfirm: async () => {
        await deleteCampaign(c.id);
        onNotice(`Deleted "${c.title || c.projectSlug}".`);
        await onRefresh();
      },
    });
  };

  const requestDeleteJob = (c: PublishCampaign, job: CampaignJob) => {
    const isRemote =
      (job.status === "published" || job.status === "scheduled_remote") &&
      Boolean(job.remotePostId);
    setDeleteTarget({
      scope: isRemote ? "social_post" : "scheduled_post",
      title: isRemote
        ? `Delete post from ${job.destinationName}?`
        : `Remove ${job.destinationName} from schedule?`,
      itemName: `${c.title || c.projectSlug} · ${job.destinationName}`,
      platformLabel: PLATFORM_NAMES[job.platform] ?? job.platform,
      consequences: isRemote
        ? [
            `Calls ${PLATFORM_NAMES[job.platform] ?? job.platform} API to delete this post.`,
            "Other destinations in this campaign are unaffected.",
          ]
        : [
            "Removes this destination from the pending schedule.",
            "Other destinations in this campaign are unaffected.",
          ],
      safeNotes: ["Your local studio MP4 video file is NOT deleted."],
      onConfirm: async () => {
        await deleteCampaignJob(c.id, job.id);
        onNotice(`Removed job for ${job.destinationName}.`);
        await onRefresh();
      },
    });
  };

  const hasFilters = filter !== "all" || search.trim() !== "";

  return (
    <div className="space-y-4">
      <div className="studio-card p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ["all", "All", counts.all],
              ["scheduled", "Scheduled", counts.scheduled],
              ["pending_approval", "Pending", counts.pendingApproval],
              ["published", "Published", counts.published],
              ["failed", "Failed", counts.failed],
            ] as const
          ).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`h-8 px-2.5 rounded-[3px] text-xs font-medium border transition-colors ${
                filter === key
                  ? "bg-[var(--studio-primary)] text-white border-[var(--studio-primary)]"
                  : "bg-white text-[var(--studio-secondary)] border-[var(--studio-border)] hover:bg-[var(--studio-surface-subtle)]"
              }`}
            >
              {label}
              <span
                className={`ml-1.5 font-mono tabular-nums ${
                  filter === key ? "text-white/75" : "text-[var(--studio-muted)]"
                }`}
              >
                {count}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-60">
            <label htmlFor="queue-search" className="sr-only">
              Search queue
            </label>
            <Search className="h-3.5 w-3.5 text-[var(--studio-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="queue-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, video, or account..."
              className="w-full h-8 pl-8 pr-7 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)] placeholder:text-[var(--studio-muted)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--studio-muted)] hover:text-[var(--studio-ink)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={loading}
            className="h-8 inline-flex items-center gap-1.5 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)] disabled:opacity-50 shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {loading && safeCampaigns.length === 0 && remoteItems.length === 0 ? (
        <div className="studio-card overflow-hidden">
          <ListRowsSkeleton
            rows={4}
            label="Loading publishing queue..."
            detail="Campaigns, YouTube & Facebook"
          />
        </div>
      ) : filtered.length === 0 && filteredRemote.length === 0 ? (
        <div className="studio-card p-10 text-center space-y-2">
          <Clock className="h-6 w-6 mx-auto text-[var(--studio-muted)]" />
          <p className="text-sm font-medium text-[var(--studio-ink)]">
            No publishing jobs match this view
          </p>
          <p className="text-xs text-[var(--studio-muted)]">
            {hasFilters
              ? "Clear your active filter or search term to see all scheduled and published items."
              : "Use Guided Publish or 1-Click Bulk Schedule on Overview to queue videos."}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setFilter("all");
                setSearch("");
              }}
              className="mt-2 h-8 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)]"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((c) => {
            const effectiveCampaignStatus =
              c.status === "completed" && isCampaignScheduled(c)
                ? "scheduled_remote"
                : c.status === "completed" && isCampaignPublished(c)
                  ? "published"
                  : c.status;
            const cMeta = statusMeta(effectiveCampaignStatus);
            const isEditableLocal =
              c.status === "pending" || c.approvalStatus === "pending_approval";
            const hasFailed = c.jobs.some((j) => j.status === "failed");

            return (
              <article key={c.id} className="studio-card overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-[var(--studio-ink)] truncate">
                        {c.title || c.projectSlug}
                      </h3>
                      <span
                        className={`text-xs font-medium px-2 py-0.5 rounded-[2px] border ${cMeta.cls}`}
                      >
                        {cMeta.label}
                      </span>
                      {c.approvalStatus === "pending_approval" && (
                        <span className="text-xs font-medium px-2 py-0.5 rounded-[2px] border bg-[var(--studio-warning-bg)] text-[var(--studio-warning-ink)] border-[var(--studio-warning-border)]">
                          Awaiting Approval
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--studio-muted)]">
                      <span className="font-mono">{c.projectSlug}</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Clock className="h-3 w-3" />
                        {formatICT(c.scheduledAt)}
                      </span>
                      <span>
                        {c.jobs.length} destination{c.jobs.length === 1 ? "" : "s"}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {c.approvalStatus === "pending_approval" && (
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => void handleApprove(c)}
                        className="h-7 inline-flex items-center gap-1 px-2.5 rounded-[3px] bg-[var(--studio-success-ink)] hover:bg-[#14532D] text-white text-xs font-medium disabled:opacity-50"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Approve
                      </button>
                    )}
                    {hasFailed && (
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => void handleRetry(c.id)}
                        className="h-7 inline-flex items-center gap-1 px-2.5 rounded-[3px] border border-[var(--studio-warning-border)] bg-[var(--studio-warning-bg)] text-[var(--studio-warning-ink)] text-xs font-medium disabled:opacity-50"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Retry Failed
                      </button>
                    )}
                    {isEditableLocal && (
                      <button
                        type="button"
                        onClick={() => openCampaignEdit(c)}
                        className="h-7 inline-flex items-center gap-1 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-ink)] text-xs font-medium"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => requestDeleteCampaign(c)}
                      className="h-7 w-7 inline-flex items-center justify-center rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-danger-bg)] hover:text-[var(--studio-danger-ink)] hover:border-[var(--studio-danger-border)] text-[var(--studio-muted)]"
                      aria-label="Delete campaign"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-[var(--studio-border)]">
                  {c.jobs.map((job) => {
                    const jMeta = statusMeta(job.status);
                    const caps = getJobCapabilities(job);
                    return (
                      <div
                        key={job.id}
                        className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-[var(--studio-surface-subtle)]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <PlatformIcon platform={job.platform} size={16} />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-[var(--studio-ink)] truncate">
                                {job.destinationName}
                              </span>
                              <span
                                className={`text-xs font-medium px-1.5 py-0.5 rounded-[2px] border ${jMeta.cls}`}
                              >
                                {jMeta.label}
                              </span>
                              {job.status === "publishing" && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--studio-accent)]" />
                              )}
                              {job.status === "published" && (
                                <CheckCircle2 className="h-3.5 w-3.5 text-[var(--studio-success-ink)]" />
                              )}
                            </div>
                            {job.errorMessage &&
                              !(job.status === "published" || job.status === "scheduled_remote") && (
                                <p className="mt-1 text-xs text-[var(--studio-danger-ink)] flex items-start gap-1">
                                  <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                                  <span className="break-words">{job.errorMessage}</span>
                                </p>
                              )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {job.remoteUrl && (
                            <a
                              href={job.remoteUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="h-7 inline-flex items-center gap-1 px-2 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs text-[var(--studio-accent)] font-medium"
                            >
                              View <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                          {job.status === "failed" && (
                            <button
                              type="button"
                              disabled={busyId === job.id}
                              onClick={() => void handleRetry(c.id, job.id)}
                              className="h-7 inline-flex items-center gap-1 px-2 rounded-[3px] border border-[var(--studio-warning-border)] bg-[var(--studio-warning-bg)] text-xs text-[var(--studio-warning-ink)] font-medium disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Retry
                            </button>
                          )}
                          {caps.canRefresh && (
                            <button
                              type="button"
                              disabled={busyId === job.id}
                              onClick={() => void handleRefreshJob(c.id, job)}
                              className="h-7 w-7 inline-flex items-center justify-center rounded-[3px] text-[var(--studio-muted)] hover:text-[var(--studio-accent)] hover:bg-[var(--studio-accent-soft)]"
                              aria-label="Refresh live status"
                            >
                              <RefreshCw
                                className={`h-3.5 w-3.5 ${busyId === job.id ? "animate-spin" : ""}`}
                              />
                            </button>
                          )}
                          {caps.canEditRemote && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingJob({ campaign: c, job });
                                setEditJobTitle(c.title);
                                setEditJobCaption(c.baseCaption);
                              }}
                              className="h-7 w-7 inline-flex items-center justify-center rounded-[3px] text-[var(--studio-muted)] hover:text-[var(--studio-accent)] hover:bg-[var(--studio-accent-soft)]"
                              aria-label="Edit live post"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {caps.canDeleteRemote && (
                            <button
                              type="button"
                              onClick={() => requestDeleteJob(c, job)}
                              className="h-7 w-7 inline-flex items-center justify-center rounded-[3px] text-[var(--studio-muted)] hover:text-[var(--studio-danger-ink)] hover:bg-[var(--studio-danger-bg)]"
                              aria-label="Delete destination post"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </article>
            );
          })}

          {filteredRemote.length > 0 && (
            <section className="studio-card overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--studio-ink)]">
                  Synced Platform Posts ({filteredRemote.length})
                </span>
                <span className="text-xs text-[var(--studio-muted)]">
                  YouTube &amp; Facebook cloud-scheduled / published
                </span>
              </div>
              <div className="divide-y divide-[var(--studio-border)]">
                {filteredRemote.map((item) => {
                  const meta =
                    item.status === "scheduled"
                      ? statusMeta("scheduled_remote")
                      : statusMeta("published");
                  return (
                    <div
                      key={item.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-xs hover:bg-[var(--studio-surface-subtle)]"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {item.thumbnailUrl ? (
                          <img
                            src={item.thumbnailUrl}
                            alt=""
                            className="h-10 w-10 rounded-[2px] object-cover bg-[#18181B] border border-[var(--studio-border)] shrink-0"
                          />
                        ) : (
                          <div className="h-10 w-10 rounded-[2px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] flex items-center justify-center shrink-0">
                            <PlatformIcon platform={item.platform} size={18} />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[var(--studio-ink)] truncate">
                              {item.title}
                            </span>
                            <span
                              className={`text-xs font-medium px-1.5 py-0.5 rounded-[2px] border ${meta.cls}`}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--studio-muted)]">
                            <span className="inline-flex items-center gap-1">
                              <PlatformIcon platform={item.platform} size={13} />
                              {item.accountName}
                            </span>
                            {item.isoTime && (
                              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                <Clock className="h-3 w-3" />
                                {formatICT(item.isoTime)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      {item.externalUrl && (
                        <a
                          href={item.externalUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="h-7 inline-flex items-center gap-1 px-2.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs text-[var(--studio-accent)] font-medium shrink-0"
                        >
                          View <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {editingCampaign && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-campaign-title"
        >
          <form
            onSubmit={(e) => void handleSaveCampaignEdit(e)}
            className="w-full max-w-md bg-[var(--studio-surface)] border border-[var(--studio-border-strong)] rounded-[3px] overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[var(--studio-border)] flex items-center justify-between bg-[var(--studio-surface-subtle)]">
              <h2 id="edit-campaign-title" className="text-xs font-semibold text-[var(--studio-ink)]">
                Edit Scheduled Post
              </h2>
              <button
                type="button"
                onClick={() => setEditingCampaign(null)}
                aria-label="Close modal"
                className="h-7 w-7 flex items-center justify-center rounded-[3px] text-[var(--studio-muted)] hover:bg-[var(--studio-border)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <label className="block">
                <span className="font-medium text-[var(--studio-secondary)]">Title</span>
                <input
                  type="text"
                  maxLength={100}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="mt-1 w-full h-9 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
                />
              </label>
              <label className="block">
                <span className="font-medium text-[var(--studio-secondary)]">Caption</span>
                <textarea
                  rows={4}
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
                />
              </label>
              <label className="block">
                <span className="font-medium text-[var(--studio-secondary)]">
                  Scheduled Time (ICT · Asia/Phnom_Penh)
                </span>
                <input
                  type="datetime-local"
                  value={editSchedule}
                  onChange={(e) => setEditSchedule(e.target.value)}
                  className="mt-1 w-full h-9 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white font-mono text-xs text-[var(--studio-ink)]"
                />
              </label>
            </div>
            <div className="px-4 py-3 border-t border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCampaign(null)}
                className="h-8 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs font-medium text-[var(--studio-ink)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="h-8 px-3.5 rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-hover)] text-white text-xs font-medium disabled:opacity-50"
              >
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {editingJob && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-job-title"
        >
          <form
            onSubmit={(e) => void handleSaveJobEdit(e)}
            className="w-full max-w-md bg-[var(--studio-surface)] border border-[var(--studio-border-strong)] rounded-[3px] overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[var(--studio-border)] flex items-center justify-between bg-[var(--studio-surface-subtle)]">
              <div className="flex items-center gap-2">
                <PlatformIcon platform={editingJob.job.platform} size={16} />
                <h2 id="edit-job-title" className="text-xs font-semibold text-[var(--studio-ink)]">
                  Edit Post on {editingJob.job.destinationName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingJob(null)}
                aria-label="Close modal"
                className="h-7 w-7 flex items-center justify-center rounded-[3px] text-[var(--studio-muted)] hover:bg-[var(--studio-border)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              {editingJob.job.platform === "youtube" && (
                <label className="block">
                  <span className="font-medium text-[var(--studio-secondary)]">
                    YouTube Title
                  </span>
                  <input
                    type="text"
                    maxLength={100}
                    required
                    value={editJobTitle}
                    onChange={(e) => setEditJobTitle(e.target.value)}
                    className="mt-1 w-full h-9 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
                  />
                </label>
              )}
              <label className="block">
                <span className="font-medium text-[var(--studio-secondary)]">
                  Caption / Description
                </span>
                <textarea
                  rows={5}
                  value={editJobCaption}
                  onChange={(e) => setEditJobCaption(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)]"
                />
              </label>
            </div>
            <div className="px-4 py-3 border-t border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingJob(null)}
                className="h-8 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs font-medium text-[var(--studio-ink)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="h-8 px-3.5 rounded-[3px] bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-hover)] text-white text-xs font-medium disabled:opacity-50"
              >
                {savingEdit ? "Updating..." : "Update on Platform"}
              </button>
            </div>
          </form>
        </div>
      )}

      <SafeDeleteModal target={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </div>
  );
};
