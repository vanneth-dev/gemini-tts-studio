import React, { useMemo, useState } from "react";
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
        cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
      };
    case "scheduled_remote":
      return {
        label: "Scheduled",
        cls: "bg-blue-50 text-blue-700 border-blue-200",
      };
    case "publishing":
    case "running":
      return {
        label: "Publishing",
        cls: "bg-indigo-50 text-indigo-700 border-indigo-200",
      };
    case "queued":
    case "pending":
      return {
        label: "Queued",
        cls: "bg-slate-100 text-slate-700 border-slate-200",
      };
    case "partial_failed":
      return {
        label: "Partial Failure",
        cls: "bg-amber-50 text-amber-800 border-amber-200",
      };
    case "failed":
      return {
        label: "Failed",
        cls: "bg-red-50 text-red-700 border-red-200",
      };
    case "canceled":
      return {
        label: "Canceled",
        cls: "bg-slate-100 text-slate-500 border-slate-200",
      };
    default:
      return {
        label: status,
        cls: "bg-slate-100 text-slate-700 border-slate-200",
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

  // Edit scheduled campaign modal
  const [editingCampaign, setEditingCampaign] = useState<PublishCampaign | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editCaption, setEditCaption] = useState("");
  const [editSchedule, setEditSchedule] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Edit remote job modal
  const [editingJob, setEditingJob] = useState<{
    campaign: PublishCampaign;
    job: CampaignJob;
  } | null>(null);
  const [editJobTitle, setEditJobTitle] = useState("");
  const [editJobCaption, setEditJobCaption] = useState("");

  const safeCampaigns = useMemo(
    () => (campaigns ?? []).map((c) => ({ ...c, jobs: c.jobs ?? [] })),
    [campaigns],
  );

  // Synced remote YouTube & Facebook items not already linked to a local campaign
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

  const counts = useMemo(() => {
    let scheduled = 0;
    let pendingApproval = 0;
    let published = 0;
    let failed = 0;
    for (const c of safeCampaigns) {
      if (c.status === "canceled") continue;
      if (c.approvalStatus === "pending_approval") pendingApproval++;
      if (c.status === "completed") published++;
      if (c.status === "failed" || c.status === "partial_failed") failed++;
      if (
        c.status === "pending" ||
        c.status === "running" ||
        c.jobs.some((j) => j.status === "queued" || j.status === "scheduled_remote")
      ) {
        scheduled++;
      }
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
      if (filter === "published" && c.status !== "completed") {
        return false;
      }
      if (filter === "failed" && c.status !== "failed" && c.status !== "partial_failed") {
        return false;
      }
      if (
        filter === "scheduled" &&
        c.status !== "pending" &&
        c.status !== "running" &&
        !c.jobs.some((j) => j.status === "queued" || j.status === "scheduled_remote")
      ) {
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

  return (
    <div className="space-y-4">
      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["all", "All", counts.all],
              ["scheduled", "Scheduled", counts.scheduled],
              ["pending_approval", "Pending Approval", counts.pendingApproval],
              ["published", "Published", counts.published],
              ["failed", "Failed", counts.failed],
            ] as const
          ).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                filter === key
                  ? "bg-slate-900 text-white"
                  : "bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              {label}
              <span
                className={`ml-1.5 text-[11px] font-mono ${
                  filter === key ? "text-slate-300" : "text-slate-400"
                }`}
              >
                {count}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-56">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, video, or account..."
              className="w-full pl-8 pr-3 py-1.5 rounded-md border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-500"
            />
          </div>
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 disabled:opacity-50 shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Campaign & Remote Synced Queue List */}
      {loading && safeCampaigns.length === 0 && remoteItems.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
          Loading publishing queue...
        </div>
      ) : filtered.length === 0 && filteredRemote.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-1.5">
          <Clock className="h-6 w-6 mx-auto text-slate-300" />
          <p className="text-sm font-medium text-slate-700">No publishing jobs match this view</p>
          <p className="text-xs text-slate-500">
            Use Guided Publish or 1-Click Bulk Schedule on the Overview page to schedule videos.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((c) => {
            const cMeta = statusMeta(c.status);
            const isEditableLocal =
              c.status === "pending" || c.approvalStatus === "pending_approval";
            const hasFailed = c.jobs.some((j) => j.status === "failed");

            return (
              <div
                key={c.id}
                className="bg-white border border-slate-200 rounded-lg overflow-hidden"
              >
                {/* Campaign Header */}
                <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 truncate">
                        {c.title || c.projectSlug}
                      </h3>
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded border ${cMeta.cls}`}
                      >
                        {cMeta.label}
                      </span>
                      {c.approvalStatus === "pending_approval" && (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded border bg-amber-50 text-amber-800 border-amber-200">
                          Awaiting Approval
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span className="font-mono text-[11px] text-slate-600">
                        {c.projectSlug}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatICT(c.scheduledAt)}
                      </span>
                      <span>
                        {c.jobs.length} destination{c.jobs.length === 1 ? "" : "s"}
                      </span>
                    </div>
                  </div>

                  {/* Campaign-level Actions */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {c.approvalStatus === "pending_approval" && (
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => void handleApprove(c)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium disabled:opacity-50"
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
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-medium disabled:opacity-50"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Retry Failed
                      </button>
                    )}
                    {isEditableLocal && (
                      <button
                        type="button"
                        onClick={() => openCampaignEdit(c)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => requestDeleteCampaign(c)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-slate-500 text-xs"
                      title="Delete campaign"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Per-Destination Jobs */}
                <div className="divide-y divide-slate-100">
                  {c.jobs.map((job) => {
                    const jMeta = statusMeta(job.status);
                    const caps = getJobCapabilities(job);
                    return (
                      <div
                        key={job.id}
                        className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-slate-50/70"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <PlatformIcon platform={job.platform} size={16} />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-slate-800 truncate">
                                {job.destinationName}
                              </span>
                              <span
                                className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${jMeta.cls}`}
                              >
                                {jMeta.label}
                              </span>
                              {job.status === "publishing" && (
                                <Loader2 className="h-3 w-3 animate-spin text-indigo-600" />
                              )}
                              {job.status === "published" && (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              )}
                            </div>
                            {job.errorMessage && (
                              <p className="mt-0.5 text-[11px] text-red-600 flex items-start gap-1">
                                <AlertCircle className="h-3 w-3 shrink-0 mt-0.5" />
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
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[11px] text-blue-600 font-medium"
                            >
                              View <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                          {job.status === "failed" && (
                            <button
                              type="button"
                              disabled={busyId === job.id}
                              onClick={() => void handleRetry(c.id, job.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-amber-200 bg-amber-50 hover:bg-amber-100 text-[11px] text-amber-800 font-medium disabled:opacity-50"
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
                              className="p-1 rounded text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                              title="Check live status from platform API"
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
                              className="p-1 rounded text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                              title="Edit live post on platform"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {caps.canDeleteRemote && (
                            <button
                              type="button"
                              onClick={() => requestDeleteJob(c, job)}
                              className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50"
                              title="Remove / delete destination post"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {filteredRemote.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Synced Platform Posts ({filteredRemote.length})
                </span>
                <span className="text-[11px] text-slate-500">
                  Live on YouTube &amp; Facebook (cloud-scheduled / published)
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {filteredRemote.map((item) => {
                  const meta =
                    item.status === "scheduled"
                      ? statusMeta("scheduled_remote")
                      : statusMeta("published");
                  return (
                    <div
                      key={item.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50/70"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        {item.thumbnailUrl ? (
                          <img
                            src={item.thumbnailUrl}
                            alt=""
                            className="h-10 w-10 rounded object-cover bg-slate-900 shrink-0"
                          />
                        ) : (
                          <div className="h-10 w-10 rounded bg-slate-100 flex items-center justify-center shrink-0">
                            <PlatformIcon platform={item.platform} size={18} />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-slate-900 truncate">
                              {item.title}
                            </span>
                            <span
                              className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${meta.cls}`}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <PlatformIcon platform={item.platform} size={13} />
                              {item.accountName}
                            </span>
                            {item.isoTime && (
                              <span className="inline-flex items-center gap-1 font-mono">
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
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[11px] text-blue-600 font-medium shrink-0"
                        >
                          View <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Edit Scheduled Campaign Modal */}
      {editingCampaign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={(e) => void handleSaveCampaignEdit(e)}
            className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <span className="text-xs font-semibold text-slate-900">
                Edit Scheduled Post
              </span>
              <button
                type="button"
                onClick={() => setEditingCampaign(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <label className="block">
                <span className="font-medium text-slate-700">Title</span>
                <input
                  type="text"
                  maxLength={100}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-md border border-slate-200 focus:outline-none focus:border-blue-500"
                />
              </label>
              <label className="block">
                <span className="font-medium text-slate-700">Caption</span>
                <textarea
                  rows={4}
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-md border border-slate-200 focus:outline-none focus:border-blue-500"
                />
              </label>
              <label className="block">
                <span className="font-medium text-slate-700">
                  Scheduled Time (ICT · Asia/Phnom_Penh)
                </span>
                <input
                  type="datetime-local"
                  value={editSchedule}
                  onChange={(e) => setEditSchedule(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-md border border-slate-200 focus:outline-none focus:border-blue-500"
                />
              </label>
            </div>
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCampaign(null)}
                className="px-3 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-3.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Live Platform Post Modal */}
      {editingJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={(e) => void handleSaveJobEdit(e)}
            className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <PlatformIcon platform={editingJob.job.platform} size={16} />
                <span className="text-xs font-semibold text-slate-900">
                  Edit Post on {editingJob.job.destinationName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEditingJob(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              {editingJob.job.platform === "youtube" && (
                <label className="block">
                  <span className="font-medium text-slate-700">YouTube Title</span>
                  <input
                    type="text"
                    maxLength={100}
                    required
                    value={editJobTitle}
                    onChange={(e) => setEditJobTitle(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-md border border-slate-200 focus:outline-none focus:border-blue-500"
                  />
                </label>
              )}
              <label className="block">
                <span className="font-medium text-slate-700">Caption / Description</span>
                <textarea
                  rows={5}
                  value={editJobCaption}
                  onChange={(e) => setEditJobCaption(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-md border border-slate-200 focus:outline-none focus:border-blue-500"
                />
              </label>
            </div>
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingJob(null)}
                className="px-3 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-3.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50"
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
