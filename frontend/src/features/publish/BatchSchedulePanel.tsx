import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  XCircle,
} from "lucide-react";
import { APP_CONFIG } from "../../shared/config/configuration";
import {
  extractErrorMessage,
  formatBytes,
  type StudioProject,
} from "../../shared/types/studio";
import {
  scheduleFacebookReelFromProject,
  type FacebookCredentialOverride,
} from "../facebook/api";
import {
  getMMOUnscheduled,
  type MMOUnscheduledProject,
} from "../hub/api";
import { scheduleYouTubeVideoFromProject } from "../youtube/api";
import { formatCaptionForPlatform, parsePostTxt } from "./parsePostTxt";

export interface BatchScheduleItem {
  slug: string;
  project: StudioProject;
  title: string;
  tags: string;
  caption: string;
  useThumbnail: boolean;
  scheduleDateTime: string; // YYYY-MM-DDTHH:mm
  status: "pending" | "uploading" | "done" | "error";
  resultNote?: string;
}

interface BatchSchedulePanelProps {
  platform: "facebook" | "youtube";
  projects: StudioProject[];
  fbOverride?: FacebookCredentialOverride;
  ytTokenOverride?: string;
  onBatchFinished: () => void;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function defaultStartDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1); // Start tomorrow by default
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
  const dt = new Date(y || 2026, (m || 1) - 1, (d || 1) + dayOffset, hh || 19, mm || 30, 0, 0);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}T${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`;
}

export const BatchSchedulePanel: React.FC<BatchSchedulePanelProps> = ({
  platform,
  projects,
  fbOverride,
  ytTokenOverride,
  onBatchFinished,
}) => {
  const [seriesFilter, setSeriesFilter] = useState<string>("all");
  const [startDate, setStartDate] = useState<string>(defaultStartDate);
  const [postTime, setPostTime] = useState<string>("19:30");
  const [postTime2, setPostTime2] = useState<string>("19:30");
  const [dayGap, setDayGap] = useState<number>(1);
  const [items, setItems] = useState<BatchScheduleItem[]>([]);
  const [running, setRunning] = useState(false);
  const [mmoVideos, setMmoVideos] = useState<MMOUnscheduledProject[]>([]);
  const [showSkipped, setShowSkipped] = useState(false);
  const [syncingPosted, setSyncingPosted] = useState(false);

  const loadPostedStatus = useCallback(async () => {
    setSyncingPosted(true);
    try {
      const res = await getMMOUnscheduled();
      setMmoVideos(res.allVideos ?? res.projects ?? []);
    } catch {
      // Keep existing list if unavailable
    } finally {
      setSyncingPosted(false);
    }
  }, []);

  useEffect(() => {
    void loadPostedStatus();
  }, [loadPostedStatus]);

  const postedInfoBySlug = useMemo(() => {
    const map = new Map<string, MMOUnscheduledProject>();
    for (const v of mmoVideos) {
      map.set(v.slug, v);
    }
    return map;
  }, [mmoVideos]);

  const isPostedOnPlatform = useCallback(
    (slug: string, targetPlatform: "facebook" | "youtube"): boolean => {
      const info = postedInfoBySlug.get(slug);
      if (!info?.postedPlatforms || info.postedPlatforms.length === 0) {
        return false;
      }
      return info.postedPlatforms.some(
        (p) => p.toLowerCase() === targetPlatform.toLowerCase(),
      );
    },
    [postedInfoBySlug],
  );

  const { readyAllProjects, skippedAllProjects } = useMemo(() => {
    const ready: StudioProject[] = [];
    const skipped: Array<{
      project: StudioProject;
      status: string;
      platforms: string[];
    }> = [];
    for (const p of projects) {
      if (isPostedOnPlatform(p.slug, platform)) {
        const info = postedInfoBySlug.get(p.slug);
        skipped.push({
          project: p,
          status: info?.postedStatus || "posted",
          platforms: info?.postedPlatforms ?? [platform],
        });
      } else {
        ready.push(p);
      }
    }
    return { readyAllProjects: ready, skippedAllProjects: skipped };
  }, [projects, platform, isPostedOnPlatform, postedInfoBySlug]);

  useEffect(() => {
    setItems((prev) => {
      const filtered = prev.filter(
        (item) =>
          item.status === "done" || !isPostedOnPlatform(item.slug, platform),
      );
      if (filtered.length === prev.length) return prev;
      return filtered.map((item, idx) => ({
        ...item,
        scheduleDateTime: computeDayDateTime(
          startDate,
          postTime,
          idx,
          dayGap,
          postTime2,
        ),
      }));
    });
  }, [platform, isPostedOnPlatform, startDate, postTime, dayGap, postTime2]);

  const seriesList = useMemo(() => {
    const set = new Set<string>();
    readyAllProjects.forEach((p) => {
      if (p.series) set.add(p.series);
    });
    return Array.from(set).sort();
  }, [readyAllProjects]);

  useEffect(() => {
    if (seriesFilter !== "all" && !seriesList.includes(seriesFilter)) {
      setSeriesFilter("all");
    }
  }, [seriesFilter, seriesList]);

  const filteredProjects = useMemo(() => {
    if (seriesFilter === "all") return readyAllProjects;
    return readyAllProjects.filter((p) => p.series === seriesFilter);
  }, [readyAllProjects, seriesFilter]);

  const recalcDates = (
    list: BatchScheduleItem[],
    nextStart = startDate,
    nextTime = postTime,
    nextGap = dayGap,
    nextTime2 = postTime2,
  ): BatchScheduleItem[] => {
    return list.map((item, idx) => ({
      ...item,
      scheduleDateTime: computeDayDateTime(nextStart, nextTime, idx, nextGap, nextTime2),
    }));
  };

  const addProjectsToBatch = async (toAdd: StudioProject[]) => {
    const existing = new Set(items.map((i) => i.slug));
    const fresh = toAdd.filter((p) => !existing.has(p.slug));
    if (fresh.length === 0) return;

    const loaded = await Promise.all(
      fresh.map(async (proj) => {
        let rawPost = "";
        if (proj.hasPost) {
          try {
            const res = await fetch(`${APP_CONFIG.apiBaseUrl}/projects/media/post/${proj.slug}`);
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
          tags: parsed.tags,
          caption: formatCaptionForPlatform(parsed.caption, platform),
          useThumbnail: proj.hasThumbnail,
          scheduleDateTime: "",
          status: "pending" as const,
        };
      }),
    );

    setItems((prev) => recalcDates([...prev, ...loaded]));
  };

  const handleApplyScheduleRule = (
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
    setItems((prev) => recalcDates(prev, nextStart, resolvedTime1, nextGap, resolvedTime2));
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return recalcDates(copy);
    });
  };

  const removeItem = (slug: string) => {
    setItems((prev) => recalcDates(prev.filter((i) => i.slug !== slug)));
  };

  const updateItem = (slug: string, patch: Partial<BatchScheduleItem>) => {
    setItems((prev) => prev.map((i) => (i.slug === slug ? { ...i, ...patch } : i)));
  };

  const handleRunBatch = async () => {
    if (items.length === 0 || running) return;
    setRunning(true);

    for (const item of items) {
      if (item.status === "done") continue;

      if (isPostedOnPlatform(item.slug, platform)) {
        updateItem(item.slug, {
          status: "done",
          resultNote: `Skipped (already posted on ${platform === "youtube" ? "YouTube" : "Facebook"})`,
        });
        continue;
      }

      updateItem(item.slug, { status: "uploading", resultNote: "Uploading..." });

      try {
        const dt = new Date(item.scheduleDateTime);
        if (Number.isNaN(dt.getTime())) {
          throw new Error("Invalid schedule date/time");
        }

        if (platform === "facebook") {
          const unixSec = Math.floor(dt.getTime() / 1000);
          const res = await scheduleFacebookReelFromProject({
            projectSlug: item.slug,
            description: item.caption.trim() || item.title.trim(),
            scheduledPublishTime: unixSec,
            publishNow: false,
            useThumbnail: item.useThumbnail,
            ...fbOverride,
          });
          const thumbInfo = res.thumbnailUploaded
            ? " · Cover ✓"
            : res.thumbnailWarning
              ? " · Cover skipped"
              : "";
          updateItem(item.slug, {
            status: "done",
            resultNote: `Scheduled (ID: ${res.videoId})${thumbInfo}`,
          });
        } else {
          const tags = item.tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean);
          const res = await scheduleYouTubeVideoFromProject({
            projectSlug: item.slug,
            title: item.title.trim() || item.project.name,
            description: item.caption.trim(),
            tags,
            categoryId: APP_CONFIG.youtube.defaultCategoryId,
            publishAt: dt.toISOString(),
            publishNow: false,
            useThumbnail: item.useThumbnail,
            accessToken: ytTokenOverride,
          });
          const thumbInfo = res.thumbnailUploaded
            ? " · Thumb ✓"
            : res.thumbnailWarning
              ? " · Thumb skipped"
              : "";
          updateItem(item.slug, {
            status: "done",
            resultNote: `Scheduled (${res.videoId})${thumbInfo}`,
          });
        }
      } catch (err) {
        updateItem(item.slug, {
          status: "error",
          resultNote: extractErrorMessage(err),
        });
      }
    }

    setRunning(false);
    await loadPostedStatus();
    onBatchFinished();
  };

  const pendingCount = items.filter((i) => i.status !== "done").length;
  const platformLabel = platform === "youtube" ? "YouTube" : "Facebook";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
      {/* LEFT: Project Picker Pool */}
      <div className="lg:col-span-5 studio-card p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2">
          <div>
            <h2 className="text-xs font-semibold text-[#14171F]">
              1. Pick Videos ({filteredProjects.length} ready)
            </h2>
            <p className="text-[11px] text-[#6B7280]">
              Auto-skips videos already posted on {platformLabel}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void loadPostedStatus()}
              disabled={syncingPosted}
              title="Refresh posted status"
              className="p-1 rounded-[4px] border border-[#D1D5DB] bg-white text-[#525866] hover:bg-[#F3F4F6] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3 w-3 ${syncingPosted ? "animate-spin" : ""}`}
              />
            </button>
            <button
              type="button"
              onClick={() => void addProjectsToBatch(filteredProjects)}
              disabled={filteredProjects.length === 0}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] text-[11px] font-medium disabled:opacity-50"
            >
              <Plus className="h-3 w-3" />
              Add All Shown
            </button>
          </div>
        </div>

        {seriesList.length > 0 && (
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setSeriesFilter("all")}
              className={`text-[11px] px-2 py-0.5 rounded-[3px] border ${
                seriesFilter === "all"
                  ? "bg-[#14171F] text-white border-[#14171F]"
                  : "bg-white text-[#525866] border-[#D1D5DB]"
              }`}
            >
              All ({readyAllProjects.length})
            </button>
            {seriesList.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSeriesFilter(s)}
                className={`text-[11px] px-2 py-0.5 rounded-[3px] border ${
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

        {filteredProjects.length === 0 ? (
          <div className="p-5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] text-center text-xs text-[#6B7280]">
            All rendered videos are already scheduled or posted on {platformLabel}.
          </div>
        ) : (
          <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-0.5">
            {filteredProjects.map((p) => {
              const addedIndex = items.findIndex((i) => i.slug === p.slug);
              const isAdded = addedIndex >= 0;
              const info = postedInfoBySlug.get(p.slug);
              const otherPosted = (info?.postedPlatforms ?? []).filter(
                (pl) => pl.toLowerCase() !== platform,
              );
              return (
                <button
                  key={p.slug}
                  type="button"
                  onClick={() =>
                    isAdded ? removeItem(p.slug) : void addProjectsToBatch([p])
                  }
                  className={`w-full flex items-center gap-2.5 p-2 rounded-[4px] border text-left transition-colors ${
                    isAdded
                      ? "bg-[#EFF6FF] border-[#BFDBFE]"
                      : "bg-[#F9FAFB] border-[#E5E7EB] hover:border-[#9CA3AF]"
                  }`}
                >
                  {p.hasThumbnail && p.thumbnailUrl ? (
                    <img
                      src={p.thumbnailUrl}
                      alt={p.slug}
                      className="h-12 w-7 object-cover rounded-[3px] bg-[#0F1115] shrink-0 border border-[#D1D5DB]"
                    />
                  ) : (
                    <div className="h-12 w-7 rounded-[3px] bg-[#0F1115] shrink-0 flex items-center justify-center text-[#9CA3AF]">
                      <ImageIcon className="h-3.5 w-3.5" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-[#14171F] truncate">
                      {p.slug}
                    </div>
                    <div className="text-[11px] text-[#6B7280] flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span className="font-mono">{formatBytes(p.sizeBytes)}</span>
                      {p.hasPost && <span className="text-[#15803D]">· post.txt</span>}
                      {p.hasThumbnail && <span className="text-[#1D4ED8]">· thumb</span>}
                      {otherPosted.length > 0 && (
                        <span className="px-1 py-0.5 rounded-[2px] bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] text-[10px] font-medium leading-none">
                          Posted: {otherPosted.join(", ")}
                        </span>
                      )}
                    </div>
                  </div>

                  {isAdded ? (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-[3px] bg-[#1D4ED8] text-white shrink-0">
                      {dayGap === 0
                        ? `Day ${Math.floor(addedIndex / 2) + 1} · ${(addedIndex % 2) + 1}/2`
                        : `Day ${addedIndex + 1}`}
                    </span>
                  ) : (
                    <Plus className="h-3.5 w-3.5 text-[#6B7280] shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {skippedAllProjects.length > 0 && (
          <div className="pt-1 space-y-1.5 border-t border-[#F3F4F6]">
            <button
              type="button"
              onClick={() => setShowSkipped((v) => !v)}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#15803D] hover:underline"
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              {skippedAllProjects.length} already posted on {platformLabel} (auto-skipped)
              <span className="text-[#6B7280] font-normal">
                {showSkipped ? "· Hide" : "· View"}
              </span>
            </button>

            {showSkipped && (
              <div className="max-h-40 overflow-y-auto rounded-[4px] border border-[#BBF7D0] bg-[#F0FDF4] divide-y divide-[#DCFCE7]">
                {skippedAllProjects.map(({ project, status, platforms }) => (
                  <div
                    key={project.slug}
                    className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="inline-flex items-center gap-1.5 text-[#166534] truncate">
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      <span className="truncate font-medium">
                        {project.name || project.slug}
                      </span>
                    </span>
                    <span className="shrink-0 px-1.5 py-0.5 rounded-[2px] bg-white border border-[#BBF7D0] text-[10px] font-medium text-[#166534] capitalize">
                      {status} · {platforms.join(", ")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* RIGHT: Day 1, Day 2, Day 3... Schedule Builder */}
      <div className="lg:col-span-7 studio-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2.5">
          <div>
            <h2 className="text-xs font-semibold text-[#14171F] flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4 text-[#3B82F6]" />
              2. Multi-Day Schedule ({items.length} posts · different dates)
            </h2>
            <p className="text-[11px] text-[#6B7280]">
              Auto-assigns Day 1, Day 2, Day 3... so each post publishes on its own day.
            </p>
          </div>

          <button
            type="button"
            disabled={running || pendingCount === 0}
            onClick={() => void handleRunBatch()}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-white text-xs font-semibold disabled:opacity-50 ${
              platform === "youtube"
                ? "bg-[#DC2626] hover:bg-[#B91C1C]"
                : "bg-[#3B82F6] hover:bg-[#2563EB]"
            }`}
          >
            {running ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            {running
              ? "Scheduling..."
              : `Schedule All ${pendingCount} on ${platformLabel}`}
          </button>
        </div>

        {/* Auto-Date Generator Controls */}
        <div className="p-2.5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <label className="block">
            <span className="text-[11px] font-medium text-[#374151]">Day 1 Start Date</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => handleApplyScheduleRule(e.target.value, postTime, dayGap)}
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
                  onChange={(e) => handleApplyScheduleRule(startDate, e.target.value, dayGap, postTime2)}
                  className="w-full px-1.5 py-1 rounded-md border border-[#D8DCE6] bg-white text-xs"
                  title="Slot 1 (e.g. 12:00 Lunch)"
                />
                <input
                  type="time"
                  value={postTime2}
                  onChange={(e) => handleApplyScheduleRule(startDate, postTime, dayGap, e.target.value)}
                  className="w-full px-1.5 py-1 rounded-md border border-[#D8DCE6] bg-white text-xs"
                  title="Slot 2 (e.g. 19:30 Evening)"
                />
              </div>
            ) : (
              <div className="mt-1 flex items-center gap-1">
                <input
                  type="time"
                  value={postTime}
                  onChange={(e) => handleApplyScheduleRule(startDate, e.target.value, dayGap)}
                  className="w-full px-2 py-1 rounded-md border border-[#D8DCE6] bg-white text-xs"
                />
                <button
                  type="button"
                  onClick={() => handleApplyScheduleRule(startDate, "19:30", dayGap)}
                  className="px-1.5 py-1 rounded-[3px] border border-[#D1D5DB] bg-white text-[10px] hover:border-[#3B82F6]"
                  title="Phnom Penh Peak 7:30 PM"
                >
                  19:30
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyScheduleRule(startDate, "20:30", dayGap)}
                  className="px-1.5 py-1 rounded-[3px] border border-[#D1D5DB] bg-white text-[10px] hover:border-[#3B82F6]"
                  title="Students Peak 8:30 PM"
                >
                  20:30
                </button>
              </div>
            )}
          </label>
          <label className="block">
            <span className="text-[11px] font-medium text-[#374151]">Spacing</span>
            <select
              value={dayGap}
              onChange={(e) => handleApplyScheduleRule(startDate, postTime, Number(e.target.value))}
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

        {/* Queued Days List */}
        {items.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#6B7280] border border-dashed border-[#D1D5DB] rounded-[4px]">
            Select 2 or more projects on the left to build your Day 1, Day 2, Day 3 schedule.
          </div>
        ) : (
          <div className="space-y-2 max-h-[460px] overflow-y-auto pr-0.5">
            {items.map((item, idx) => (
              <div
                key={item.slug}
                className="p-2.5 rounded-[4px] border border-[#E5E7EB] bg-[#F9FAFB] space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-2 py-0.5 rounded-[3px] bg-[#14171F] text-white text-[11px] font-semibold shrink-0">
                      {dayGap === 0
                        ? `Day ${Math.floor(idx / 2) + 1} · ${(idx % 2) + 1}/2`
                        : `Day ${idx + 1}`}
                    </span>
                    <span className="text-xs font-medium text-[#14171F] truncate">
                      {item.slug}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <div className="flex items-center gap-1 text-[11px]">
                      <Clock className="h-3 w-3 text-[#6B7280]" />
                      <input
                        type="datetime-local"
                        value={item.scheduleDateTime}
                        disabled={running || item.status === "done"}
                        onChange={(e) =>
                          updateItem(item.slug, { scheduleDateTime: e.target.value })
                        }
                        className="px-1.5 py-0.5 rounded-[3px] border border-[#D1D5DB] bg-white text-[11px]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => moveItem(idx, -1)}
                      disabled={idx === 0 || running}
                      className="p-0.5 text-[#6B7280] hover:text-[#14171F] disabled:opacity-30"
                      title="Move earlier"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveItem(idx, 1)}
                      disabled={idx === items.length - 1 || running}
                      className="p-0.5 text-[#6B7280] hover:text-[#14171F] disabled:opacity-30"
                      title="Move later"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItem(item.slug)}
                      disabled={running}
                      className="p-0.5 text-[#9CA3AF] hover:text-[#DC2626] disabled:opacity-30"
                      title="Remove from batch"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Inline Title / Caption + Thumbnail checkbox */}
                <div className="flex items-start gap-2.5">
                  {item.project.hasThumbnail && item.project.thumbnailUrl && (
                    <img
                      src={item.project.thumbnailUrl}
                      alt={item.slug}
                      className="h-14 w-8 object-cover rounded-[3px] bg-[#0F1115] border border-[#D1D5DB] shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    {platform === "youtube" && (
                      <input
                        type="text"
                        maxLength={100}
                        value={item.title}
                        disabled={running || item.status === "done"}
                        onChange={(e) => updateItem(item.slug, { title: e.target.value })}
                        placeholder="YouTube title..."
                        className="w-full px-2 py-1 rounded-[3px] border border-[#D1D5DB] bg-white text-xs"
                      />
                    )}
                    <textarea
                      rows={2}
                      value={item.caption}
                      disabled={running || item.status === "done"}
                      onChange={(e) => updateItem(item.slug, { caption: e.target.value })}
                      placeholder="Caption..."
                      className="w-full px-2 py-1 rounded-[3px] border border-[#D1D5DB] bg-white text-xs"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <label className="inline-flex items-center gap-1.5 text-[#374151] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.useThumbnail}
                          disabled={!item.project.hasThumbnail || running || item.status === "done"}
                          onChange={(e) =>
                            updateItem(item.slug, { useThumbnail: e.target.checked })
                          }
                        />
                        {item.project.hasThumbnail
                          ? "Attach output/thumbnail.png"
                          : "No thumbnail.png in project"}
                      </label>

                      {item.status === "uploading" && (
                        <span className="inline-flex items-center gap-1 text-[#1D4ED8] font-medium">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          Uploading...
                        </span>
                      )}
                      {item.status === "done" && (
                        <span className="inline-flex items-center gap-1 text-[#15803D] font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {item.resultNote}
                        </span>
                      )}
                      {item.status === "error" && (
                        <span className="inline-flex items-center gap-1 text-[#DC2626] font-medium">
                          <XCircle className="h-3.5 w-3.5" />
                          {item.resultNote}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
