import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  SafeDeleteModal,
  type SafeDeleteTarget,
} from "../../shared/components/SafeDeleteModal";
import {
  listFacebookScheduledPostsWithMeta,
  type FacebookScheduledPost,
} from "../facebook/api";
import {
  listYouTubeScheduledVideosWithMeta,
  type YouTubeVideoItem,
} from "../youtube/api";
import {
  approveCampaign,
  deleteCampaign,
  listCampaigns,
  PLATFORM_META,
  retryCampaignFailed,
  type PublishCampaign,
} from "./api";

type CalendarEntry =
  | {
      kind: "campaign";
      id: string;
      isoTime: string;
      sortMs: number;
      campaign: PublishCampaign;
    }
  | {
      kind: "youtube";
      id: string;
      isoTime: string;
      sortMs: number;
      isScheduled: boolean;
      video: YouTubeVideoItem;
    }
  | {
      kind: "facebook";
      id: string;
      isoTime: string;
      sortMs: number;
      isScheduled: boolean;
      post: FacebookScheduledPost;
    };

function getPhnomPenhDayKey(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return "Unscheduled";
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Phnom_Penh" });
}

function formatPhnomPenhTime(iso?: string): string {
  if (!iso) return "Immediate";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString("en-US", {
    timeZone: "Asia/Phnom_Penh",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function toTimestampMs(iso?: string): number {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

export const CalendarPage: React.FC = () => {
  const [campaigns, setCampaigns] = useState<PublishCampaign[]>([]);
  const [ytVideos, setYtVideos] = useState<YouTubeVideoItem[]>([]);
  const [fbPosts, setFbPosts] = useState<FacebookScheduledPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"weekly" | "all">("weekly");
  const [deleteTarget, setDeleteTarget] = useState<SafeDeleteTarget | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [campaignList, ytRes, fbRes] = await Promise.all([
        listCampaigns().catch(() => [] as PublishCampaign[]),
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
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Unified timeline: Multi-Platform Hub campaigns + SQLite YouTube videos + SQLite Facebook scheduled posts
  const allEntries = useMemo<CalendarEntry[]>(() => {
    const entries: CalendarEntry[] = [];
    const seenRemoteIds = new Set<string>();

    for (const c of campaigns) {
      const iso = c.scheduledAt || c.createdAt;
      entries.push({
        kind: "campaign",
        id: `cmp:${c.id}`,
        isoTime: iso,
        sortMs: toTimestampMs(iso),
        campaign: c,
      });
      for (const j of c.jobs) {
        if (j.remotePostId) {
          seenRemoteIds.add(`${j.platform}:${j.remotePostId}`);
        }
      }
    }

    for (const v of ytVideos) {
      if (seenRemoteIds.has(`youtube:${v.id}`)) continue;
      const iso = v.publishAt || v.publishedAt || "";
      if (!iso) continue;
      entries.push({
        kind: "youtube",
        id: `yt:${v.id}`,
        isoTime: iso,
        sortMs: toTimestampMs(iso),
        isScheduled: Boolean(v.publishAt),
        video: v,
      });
    }

    for (const p of fbPosts) {
      if (seenRemoteIds.has(`facebook:${p.id}`)) continue;
      const iso = p.scheduled_publish_time
        ? new Date(p.scheduled_publish_time * 1000).toISOString()
        : p.created_time || "";
      if (!iso) continue;
      entries.push({
        kind: "facebook",
        id: `fb:${p.id}`,
        isoTime: iso,
        sortMs: toTimestampMs(iso),
        isScheduled: Boolean(p.scheduled_publish_time),
        post: p,
      });
    }

    return entries.sort((a, b) => b.sortMs - a.sortMs);
  }, [campaigns, ytVideos, fbPosts]);

  // Build 7-day rolling window in Asia/Phnom_Penh
  const weekDays = useMemo(() => {
    const days: Array<{ key: string; label: string }> = [];
    const now = new Date();
    for (let i = 0; i < 7; i++) {
      const d = new Date(now.getTime() + i * 24 * 60 * 60 * 1000);
      const key = d.toLocaleDateString("en-CA", { timeZone: "Asia/Phnom_Penh" });
      const label = d.toLocaleDateString("en-US", {
        timeZone: "Asia/Phnom_Penh",
        weekday: "short",
        month: "short",
        day: "numeric",
      });
      days.push({ key, label: i === 0 ? `Today · ${label}` : label });
    }
    return days;
  }, []);

  const groupedByDay = useMemo(() => {
    const map: Record<string, CalendarEntry[]> = {};
    for (const entry of allEntries) {
      const key = getPhnomPenhDayKey(entry.isoTime);
      if (!map[key]) map[key] = [];
      map[key].push(entry);
    }
    for (const key of Object.keys(map)) {
      map[key].sort((a, b) => a.sortMs - b.sortMs);
    }
    return map;
  }, [allEntries]);

  return (
    <div className="space-y-4">
      <div className="studio-card px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-[#3B82F6]" />
          <div>
            <h1 className="text-sm font-semibold text-[#14171F] leading-tight">
              Publishing Calendar (Asia/Phnom_Penh)
              <span className="ml-1.5 text-xs font-normal text-[#525866]">
                · ប្រតិទិនផុសប្រចាំថ្ងៃ
              </span>
            </h1>
            <p className="text-[11px] text-[#6B7280]">
              Shows scheduled &amp; published posts from Multi-Platform Hub, YouTube, and Facebook (local SQLite DB).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-md border border-[#D8DCE6] p-0.5 bg-[#F9FAFB] text-xs">
            <button
              type="button"
              onClick={() => setViewMode("weekly")}
              className={`px-2.5 py-1 rounded-[3px] font-medium ${
                viewMode === "weekly" ? "bg-white text-[#14171F]" : "text-[#525866]"
              }`}
            >
              7-Day Week
            </button>
            <button
              type="button"
              onClick={() => setViewMode("all")}
              className={`px-2.5 py-1 rounded-[3px] font-medium ${
                viewMode === "all" ? "bg-white text-[#14171F]" : "text-[#525866]"
              }`}
            >
              All History ({allEntries.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#D8DCE6] bg-white text-xs text-[#374151]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {viewMode === "weekly" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {weekDays.map((day) => {
            const items = groupedByDay[day.key] ?? [];
            return (
              <div
                key={day.key}
                className="studio-card p-3 space-y-2 min-h-[180px]"
              >
                <div className="flex items-center justify-between border-b border-[#F3F4F6] pb-1.5">
                  <span className="text-xs font-semibold text-[#14171F]">
                    {day.label}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-[3px] bg-[#F3F4F6] text-[#4B5563]">
                    {items.length} post{items.length === 1 ? "" : "s"}
                  </span>
                </div>

                {items.length === 0 ? (
                  <p className="text-[11px] text-[#9CA3AF] pt-4 text-center">
                    No posts scheduled
                  </p>
                ) : (
                  <div className="space-y-2">
                    {items.map((entry) => {
                      if (entry.kind === "youtube") {
                        const v = entry.video;
                        const meta = PLATFORM_META.youtube;
                        return (
                          <div
                            key={entry.id}
                            className="p-2 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-1 text-[10px] text-[#525866]">
                              <span className="inline-flex items-center gap-1 font-mono">
                                <Clock className="h-3 w-3" />
                                {formatPhnomPenhTime(entry.isoTime)} ICT
                              </span>
                              <span
                                className={`font-medium ${
                                  entry.isScheduled ? "text-[#1D4ED8]" : "text-[#15803D]"
                                }`}
                              >
                                {entry.isScheduled
                                  ? "scheduled"
                                  : v.privacyStatus || "public"}
                              </span>
                            </div>
                            <div className="flex items-start gap-2">
                              {v.thumbnailUrl && (
                                <img
                                  src={v.thumbnailUrl}
                                  alt={v.title}
                                  className="w-10 h-10 rounded-[3px] object-cover shrink-0 border border-[#E5E7EB]"
                                />
                              )}
                              <div className="text-xs font-medium text-[#14171F] line-clamp-2 min-w-0">
                                {v.title}
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-1 pt-0.5">
                              <span
                                className={`inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.5 rounded-[3px] border ${meta.badgeClass}`}
                              >
                                {meta.short}
                                {!entry.isScheduled && (
                                  <CheckCircle2 className="h-2.5 w-2.5 text-[#16A34A]" />
                                )}
                              </span>
                              {v.watchUrl && (
                                <a
                                  href={v.watchUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-0.5 text-[10px] text-[#1D4ED8] hover:underline"
                                >
                                  Watch
                                  <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      }

                      if (entry.kind === "facebook") {
                        const p = entry.post;
                        const meta = PLATFORM_META.facebook;
                        return (
                          <div
                            key={entry.id}
                            className="p-2 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-1 text-[10px] text-[#525866]">
                              <span className="inline-flex items-center gap-1 font-mono">
                                <Clock className="h-3 w-3" />
                                {formatPhnomPenhTime(entry.isoTime)} ICT
                              </span>
                              <span className="font-medium text-[#1D4ED8]">
                                {entry.isScheduled ? "scheduled" : "posted"}
                              </span>
                            </div>
                            <div className="text-xs font-medium text-[#14171F] line-clamp-2">
                              {p.message || `Facebook Post (${p.id})`}
                            </div>
                            <div className="flex items-center justify-between gap-1 pt-0.5">
                              <span
                                className={`inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.5 rounded-[3px] border ${meta.badgeClass}`}
                              >
                                {meta.short}
                              </span>
                              {p.permalink_url && (
                                <a
                                  href={p.permalink_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-0.5 text-[10px] text-[#1D4ED8] hover:underline"
                                >
                                  Open
                                  <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      }

                      const c = entry.campaign;
                      const failed = c.jobs.filter((j) => j.status === "failed").length;
                      return (
                        <div
                          key={entry.id}
                          className="p-2 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-1 text-[10px] text-[#525866]">
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Clock className="h-3 w-3" />
                              {formatPhnomPenhTime(c.scheduledAt)} ICT
                            </span>
                            <span className="font-medium text-[#1D4ED8]">
                              {c.approvalStatus === "pending_approval"
                                ? "Needs Approval"
                                : c.status}
                            </span>
                          </div>
                          <div className="text-xs font-medium text-[#14171F] line-clamp-2">
                            {c.title || c.projectSlug}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {c.jobs.map((j) => {
                              const meta = PLATFORM_META[j.platform] ?? PLATFORM_META.facebook;
                              return (
                                <span
                                  key={j.id}
                                  title={`${j.destinationName}: ${j.status}`}
                                  className={`inline-flex items-center gap-0.5 text-[9px] font-semibold px-1.5 py-0.5 rounded-[3px] border ${meta.badgeClass}`}
                                >
                                  {meta.short}
                                  {j.status === "published" && (
                                    <CheckCircle2 className="h-2.5 w-2.5 text-[#16A34A]" />
                                  )}
                                  {j.status === "failed" && (
                                    <XCircle className="h-2.5 w-2.5 text-[#DC2626]" />
                                  )}
                                </span>
                              );
                            })}
                          </div>
                          <div className="flex items-center gap-1.5 pt-1">
                            {c.approvalStatus === "pending_approval" && (
                              <button
                                type="button"
                                onClick={() => void approveCampaign(c.id).then(load)}
                                className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#15803D] hover:underline"
                              >
                                <ShieldCheck className="h-3 w-3" />
                                Approve
                              </button>
                            )}
                            {failed > 0 && (
                              <button
                                type="button"
                                onClick={() => void retryCampaignFailed(c.id).then(load)}
                                className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#1D4ED8] hover:underline"
                              >
                                <RotateCcw className="h-3 w-3" />
                                Retry {failed}
                              </button>
                            )}
                            {c.status !== "completed" && c.status !== "canceled" && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    scope: "scheduled_post",
                                    title: `Delete scheduled campaign "${c.title || c.projectSlug}"?`,
                                    itemName: `${c.projectSlug} · ${c.jobs.length} destination(s)`,
                                    consequences: [
                                      "Deletes this scheduled campaign before publication so it will not post.",
                                      "Deletion is logged in studio/studio.db.",
                                    ],
                                    safeNotes: [
                                      "Your local studio MP4 video file is NOT deleted.",
                                    ],
                                    onConfirm: async () => {
                                      await deleteCampaign(c.id);
                                      await load();
                                    },
                                  })
                                }
                                className="text-[10px] text-[#6B7280] hover:text-[#DC2626] ml-auto"
                              >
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
            );
          })}
        </div>
      ) : (
        <div className="studio-card divide-y divide-[#E5E7EB]">
          {allEntries.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#6B7280]">
              No scheduled or published posts recorded yet.
            </div>
          ) : (
            allEntries.map((entry) => {
              if (entry.kind === "youtube") {
                const v = entry.video;
                return (
                  <div
                    key={entry.id}
                    className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {v.thumbnailUrl && (
                        <img
                          src={v.thumbnailUrl}
                          alt={v.title}
                          className="w-10 h-10 rounded-[4px] object-cover shrink-0 border border-[#E5E7EB]"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-[#14171F] truncate">
                          {v.title}
                        </div>
                        <div className="text-[11px] text-[#6B7280] font-mono">
                          {getPhnomPenhDayKey(entry.isoTime)} ·{" "}
                          {formatPhnomPenhTime(entry.isoTime)} ICT · YouTube
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-[3px] border ${PLATFORM_META.youtube.badgeClass}`}
                      >
                        YouTube: {entry.isScheduled ? "scheduled" : v.privacyStatus || "public"}
                      </span>
                      {v.watchUrl && (
                        <a
                          href={v.watchUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-[#1D4ED8] hover:underline"
                        >
                          Watch <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              }

              if (entry.kind === "facebook") {
                const p = entry.post;
                return (
                  <div
                    key={entry.id}
                    className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#14171F] truncate">
                        {p.message || `Facebook Post (${p.id})`}
                      </div>
                      <div className="text-[11px] text-[#6B7280] font-mono">
                        {getPhnomPenhDayKey(entry.isoTime)} ·{" "}
                        {formatPhnomPenhTime(entry.isoTime)} ICT · Facebook
                      </div>
                    </div>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-[3px] border ${PLATFORM_META.facebook.badgeClass}`}
                    >
                      Facebook: {entry.isScheduled ? "scheduled" : "posted"}
                    </span>
                  </div>
                );
              }

              const c = entry.campaign;
              return (
                <div
                  key={entry.id}
                  className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#14171F]">
                      {c.title || c.projectSlug}
                    </div>
                    <div className="text-[11px] text-[#6B7280] font-mono">
                      {getPhnomPenhDayKey(c.scheduledAt || c.createdAt)} ·{" "}
                      {formatPhnomPenhTime(c.scheduledAt)} ICT · {c.jobs.length} destination(s)
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {c.jobs.map((j) => (
                      <span
                        key={j.id}
                        className={`text-[10px] px-1.5 py-0.5 rounded-[3px] border ${
                          (PLATFORM_META[j.platform] ?? PLATFORM_META.facebook).badgeClass
                        }`}
                      >
                        {j.destinationName}: {j.status}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
      <SafeDeleteModal target={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </div>
  );
};
