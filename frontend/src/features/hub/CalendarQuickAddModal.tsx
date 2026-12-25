import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Loader2,
  Play,
  Search,
  X,
} from "lucide-react";
import { APP_CONFIG } from "../../shared/config/configuration";
import { PlatformIcon } from "../../shared/components/PlatformIcon";
import {
  extractErrorMessage,
  formatBytes,
  type StudioProject,
} from "../../shared/types/studio";
import { parsePostTxt } from "../publish/parsePostTxt";
import {
  createCampaign,
  listDestinations,
  type SocialDestination,
} from "./api";
import { PlaylistPicker } from "./PlaylistPicker";

interface CalendarQuickAddModalProps {
  open: boolean;
  dateKey: string;
  projects: StudioProject[];
  onClose: () => void;
  onScheduled: (message: string) => void;
}

const STORAGE_DESTS_KEY = "studio_publish_selected_dests_v2";

function isDestSelectable(d: SocialDestination): boolean {
  return d.enabled && d.status !== "needs_reconnect" && d.status !== "error";
}

function destStatusDot(d: SocialDestination): string {
  if (!d.enabled) return "bg-[#94A3B8]";
  if (d.status === "connected") return "bg-[#059669]";
  if (d.status === "unverified") return "bg-[#D97706]";
  return "bg-[#E11D48]";
}

const ICT_TZ = "Asia/Phnom_Penh";

function getTodayICTKey(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: ICT_TZ });
}

function getSmartScheduleDefault(requestedDate: string): { date: string; time: string } {
  const today = getTodayICTKey();
  const safeDate = requestedDate >= today ? requestedDate : today;
  if (safeDate > today) {
    return { date: safeDate, time: "19:30" };
  }
  const minFuture = Date.now() + 15 * 60 * 1000;
  for (const slot of ["12:00", "19:30", "20:30"]) {
    const slotMs = new Date(`${safeDate}T${slot}:00+07:00`).getTime();
    if (slotMs >= minFuture) {
      return { date: safeDate, time: slot };
    }
  }
  const soon = new Date(Date.now() + 30 * 60 * 1000);
  const soonDate = soon.toLocaleDateString("en-CA", { timeZone: ICT_TZ });
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ICT_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(soon);
  const hh = parts.find((p) => p.type === "hour")?.value ?? "12";
  const mm = parts.find((p) => p.type === "minute")?.value ?? "00";
  if (soonDate > today) {
    return { date: soonDate, time: "12:00" };
  }
  return { date: safeDate, time: `${hh}:${mm}` };
}

function formatDateLabel(dateKey: string): string {
  const d = new Date(`${dateKey}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateKey;
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export const CalendarQuickAddModal: React.FC<CalendarQuickAddModalProps> = ({
  open,
  dateKey,
  projects,
  onClose,
  onScheduled,
}) => {
  const videoProjects = useMemo(
    () => projects.filter((p) => p.hasVideo),
    [projects],
  );

  const [destinations, setDestinations] = useState<SocialDestination[]>([]);
  const [loadingDests, setLoadingDests] = useState(false);
  const [selectedDestIds, setSelectedDestIds] = useState<string[]>([]);

  const [videoSearch, setVideoSearch] = useState("");
  const [selectedSlug, setSelectedSlug] = useState("");
  const [useThumbnail, setUseThumbnail] = useState(true);

  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [firstComment, setFirstComment] = useState("");
  const [youtubePlaylistId, setYoutubePlaylistId] = useState("");
  const [scheduleDate, setScheduleDate] = useState(dateKey);
  const [scheduleTime, setScheduleTime] = useState("19:30");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const smart = getSmartScheduleDefault(dateKey);
    setScheduleDate(smart.date);
    setScheduleTime(smart.time);
    setYoutubePlaylistId("");
    setErrorMsg(null);
    setVideoSearch("");
    if (!selectedSlug && videoProjects.length > 0) {
      setSelectedSlug(videoProjects[0].slug);
    }
  }, [open, dateKey, videoProjects, selectedSlug]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoadingDests(true);
    listDestinations()
      .then((dests) => {
        if (cancelled) return;
        setDestinations(dests);
        setSelectedDestIds((prev) => {
          if (prev.length > 0) return prev;
          const readyIds = new Set(dests.filter(isDestSelectable).map((d) => d.id));
          try {
            const raw = localStorage.getItem(STORAGE_DESTS_KEY);
            if (raw) {
              const parsed = JSON.parse(raw) as string[];
              const valid = parsed.filter((id) => readyIds.has(id));
              if (valid.length > 0) return valid;
            }
          } catch {
            return dests
              .filter((d) => d.enabled && d.status === "connected")
              .map((d) => d.id);
          }
          return dests
            .filter((d) => d.enabled && d.status === "connected")
            .map((d) => d.id);
        });
      })
      .catch((err) => {
        if (!cancelled) setErrorMsg(extractErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoadingDests(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const selectedProject = useMemo(
    () => videoProjects.find((p) => p.slug === selectedSlug) ?? null,
    [videoProjects, selectedSlug],
  );

  useEffect(() => {
    if (!open || !selectedSlug || !selectedProject) return;
    setUseThumbnail(selectedProject.hasThumbnail);

    if (!selectedProject.hasPost) {
      const parsed = parsePostTxt("", selectedProject.name);
      setTitle(parsed.title);
      setCaption("");
      setFirstComment("");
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
  }, [open, selectedSlug, selectedProject]);

  const filteredVideos = useMemo(() => {
    const q = videoSearch.trim().toLowerCase();
    if (!q) return videoProjects;
    return videoProjects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        (p.series || "").toLowerCase().includes(q),
    );
  }, [videoProjects, videoSearch]);

  if (!open) return null;

  const toggleDest = (id: string) => {
    setSelectedDestIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedSlug) {
      setErrorMsg("Please select a video.");
      return;
    }
    if (selectedDestIds.length === 0) {
      setErrorMsg("Please select at least one destination account.");
      return;
    }
    if (!title.trim()) {
      setErrorMsg("Please enter a title.");
      return;
    }
    if (!caption.trim()) {
      setErrorMsg("Please enter a caption.");
      return;
    }
    if (!scheduleDate || !scheduleTime) {
      setErrorMsg("Please select a date and time.");
      return;
    }

    const scheduledIso = new Date(`${scheduleDate}T${scheduleTime}:00+07:00`);
    if (Number.isNaN(scheduledIso.getTime())) {
      setErrorMsg("Invalid schedule date or time.");
      return;
    }
    if (scheduledIso.getTime() < Date.now() + 2 * 60 * 1000) {
      setErrorMsg("Scheduled time must be at least 2 minutes in the future (ICT).");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createCampaign({
        projectSlug: selectedSlug,
        title: title.trim(),
        baseCaption: caption.trim(),
        firstComment: firstComment.trim() || undefined,
        useThumbnail,
        destinationIds: selectedDestIds,
        platformOverrides: youtubePlaylistId
          ? { youtube: { playlistId: youtubePlaylistId } }
          : undefined,
        scheduledAt: scheduledIso.toISOString(),
        publishNow: false,
      });
      try {
        localStorage.setItem(STORAGE_DESTS_KEY, JSON.stringify(selectedDestIds));
      } catch {
        void 0;
      }
      onScheduled(
        `Scheduled "${created.title}" for ${scheduleDate} ${scheduleTime} ICT (${created.jobs.length} destination${created.jobs.length === 1 ? "" : "s"}).`,
      );
      onClose();
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="calendar-quick-add-title"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] studio-card flex flex-col overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <CalendarClock className="h-4 w-4 text-[var(--studio-primary)] shrink-0" />
            <h3
              id="calendar-quick-add-title"
              className="text-sm font-semibold text-[var(--studio-ink)] truncate"
            >
              Add Post — {formatDateLabel(scheduleDate)}
            </h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to={`/publish?date=${scheduleDate}&time=${scheduleTime}`}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--studio-primary)] hover:underline"
            >
              Full Composer
              <ExternalLink className="h-3 w-3" />
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1 rounded-[2px] text-[var(--studio-muted)] hover:text-[var(--studio-ink)] hover:bg-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {errorMsg && (
            <div
              role="alert"
              className="px-3 py-2.5 rounded-[3px] bg-[var(--studio-danger-bg)] border border-[var(--studio-danger-border)] text-[var(--studio-danger-ink)] flex items-start gap-2 font-medium"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="font-medium text-[var(--studio-secondary)]">
                Date (ICT)
              </span>
              <input
                type="date"
                required
                min={getTodayICTKey()}
                value={scheduleDate}
                onChange={(e) => setScheduleDate(e.target.value)}
                className="w-full h-9 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white font-mono text-[var(--studio-ink)]"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-medium text-[var(--studio-secondary)]">
                Time (ICT)
              </span>
              <input
                type="time"
                required
                value={scheduleTime}
                onChange={(e) => setScheduleTime(e.target.value)}
                className="w-full h-9 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white font-mono text-[var(--studio-ink)]"
              />
            </label>

            <div className="space-y-1">
              <span className="font-medium text-[var(--studio-secondary)] block">
                Quick Time
              </span>
              <div className="flex items-center gap-1.5 h-9">
                {[
                  { label: "12:00", val: "12:00" },
                  { label: "19:30", val: "19:30" },
                  { label: "20:30", val: "20:30" },
                ].map((slot) => {
                  const slotPast =
                    scheduleDate === getTodayICTKey() &&
                    new Date(`${scheduleDate}T${slot.val}:00+07:00`).getTime() <
                      Date.now() + 2 * 60 * 1000;
                  return (
                    <button
                      key={slot.val}
                      type="button"
                      disabled={slotPast}
                      onClick={() => setScheduleTime(slot.val)}
                      className={`flex-1 h-9 rounded-[3px] border font-mono text-[11px] font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                        scheduleTime === slot.val
                          ? "bg-[var(--studio-indigo-soft)] border-[var(--studio-primary)] text-[var(--studio-indigo-ink)]"
                          : "bg-white border-[var(--studio-border-strong)] text-[var(--studio-secondary)] hover:bg-[var(--studio-surface-subtle)]"
                      }`}
                    >
                      {slot.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-[var(--studio-secondary)] inline-flex items-center gap-1.5">
                <Film className="h-3.5 w-3.5 text-[#7C3AED]" />
                Select Video ({filteredVideos.length})
              </span>
              {selectedProject && (
                <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--studio-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useThumbnail}
                    disabled={!selectedProject.hasThumbnail}
                    onChange={(e) => setUseThumbnail(e.target.checked)}
                    className="rounded-[2px] border-[var(--studio-border-strong)]"
                  />
                  <ImageIcon className="h-3 w-3 text-[var(--studio-muted)]" />
                  Cover thumbnail
                </label>
              )}
            </div>

            {videoProjects.length === 0 ? (
              <div className="p-4 rounded-[3px] border border-dashed border-[var(--studio-border-strong)] text-center text-[var(--studio-muted)]">
                No rendered MP4 videos found yet.
              </div>
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-[var(--studio-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={videoSearch}
                    onChange={(e) => setVideoSearch(e.target.value)}
                    placeholder="Search video project..."
                    className="w-full h-8 pl-8 pr-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-xs text-[var(--studio-ink)] placeholder:text-[var(--studio-muted)]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-1">
                  {filteredVideos.map((proj) => {
                    const active = proj.slug === selectedSlug;
                    return (
                      <button
                        key={proj.slug}
                        type="button"
                        onClick={() => setSelectedSlug(proj.slug)}
                        className={`flex items-center gap-2 p-2 rounded-[3px] border text-left transition-colors ${
                          active
                            ? "border-[var(--studio-primary)] bg-[var(--studio-indigo-soft)]"
                            : "border-[var(--studio-border)] bg-white hover:bg-[var(--studio-surface-subtle)]"
                        }`}
                      >
                        <div className="h-10 w-7 rounded-[2px] bg-[#0F172A] overflow-hidden shrink-0 flex items-center justify-center">
                          {proj.hasThumbnail && proj.thumbnailUrl ? (
                            <img
                              src={proj.thumbnailUrl}
                              alt={proj.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Play className="h-3 w-3 text-[#94A3B8]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-[var(--studio-ink)] truncate">
                            {proj.name}
                          </div>
                          <div className="text-[10px] font-mono text-[var(--studio-muted)] tabular-nums">
                            {formatBytes(proj.sizeBytes)}
                          </div>
                        </div>
                        {active && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[var(--studio-primary)] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-[var(--studio-secondary)]">
                Destinations ({selectedDestIds.length} selected)
              </span>
              {destinations.length > 0 && (
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedDestIds(
                        destinations.filter(isDestSelectable).map((d) => d.id),
                      )
                    }
                    className="text-[var(--studio-primary)] hover:underline font-medium"
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDestIds([])}
                    className="text-[var(--studio-muted)] hover:underline"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            {loadingDests ? (
              <div className="py-3 text-[var(--studio-muted)] flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Loading accounts...
              </div>
            ) : destinations.length === 0 ? (
              <div className="p-3 rounded-[3px] border border-dashed border-[var(--studio-border-strong)] flex items-center justify-between text-[var(--studio-muted)]">
                <span>No social accounts connected yet.</span>
                <Link
                  to="/accounts"
                  className="text-[var(--studio-primary)] font-medium hover:underline"
                >
                  Connect Account
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {destinations.map((dest) => {
                  const selectable = isDestSelectable(dest);
                  const checked = selectedDestIds.includes(dest.id);
                  return (
                    <label
                      key={dest.id}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-[3px] border transition-colors ${
                        !selectable
                          ? "border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] opacity-60 cursor-not-allowed"
                          : checked
                            ? "border-[var(--studio-primary)] bg-[var(--studio-indigo-soft)] cursor-pointer"
                            : "border-[var(--studio-border)] bg-white hover:bg-[var(--studio-surface-subtle)] cursor-pointer"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!selectable}
                        onChange={() => {
                          if (selectable) toggleDest(dest.id);
                        }}
                        className="h-3.5 w-3.5 rounded-[2px] border-[var(--studio-border-strong)] shrink-0"
                      />
                      <PlatformIcon platform={dest.platform} size={14} />
                      <span className="font-medium text-[var(--studio-ink)] truncate flex-1">
                        {dest.name}
                      </span>
                      <span
                        className={`h-1.5 w-1.5 rounded-full shrink-0 ${destStatusDot(dest)}`}
                      />
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <PlaylistPicker
            hasYouTube={destinations.some(
              (d) => selectedDestIds.includes(d.id) && d.platform === "youtube",
            )}
            hasFacebook={destinations.some(
              (d) => selectedDestIds.includes(d.id) && d.platform === "facebook",
            )}
            youtubePlaylistId={youtubePlaylistId}
            onYouTubePlaylistChange={setYoutubePlaylistId}
          />

          <div className="space-y-2.5">
            <label className="block space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-medium text-[var(--studio-secondary)]">Title</span>
                <span className="font-mono text-[10px] text-[var(--studio-muted)] tabular-nums">
                  {title.length} / 100
                </span>
              </div>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Video title..."
                className="w-full h-9 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-[var(--studio-ink)]"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-medium text-[var(--studio-secondary)]">Caption</span>
                <span className="font-mono text-[10px] text-[var(--studio-muted)] tabular-nums">
                  {caption.length} chars
                </span>
              </div>
              <textarea
                rows={3}
                required
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Write caption..."
                className="w-full px-3 py-2 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-[var(--studio-ink)] leading-relaxed"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-medium text-[var(--studio-secondary)]">
                First Comment{" "}
                <span className="font-normal text-[var(--studio-muted)]">(optional)</span>
              </span>
              <input
                type="text"
                value={firstComment}
                onChange={(e) => setFirstComment(e.target.value)}
                placeholder="Optional first comment..."
                className="w-full h-9 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-[var(--studio-ink)]"
              />
            </label>
          </div>
        </div>

        <div className="px-4 py-3 border-t border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-xs font-medium text-[var(--studio-ink)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !selectedSlug || selectedDestIds.length === 0}
            className="h-8 inline-flex items-center gap-1.5 px-4 rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white text-xs font-medium disabled:opacity-45 transition-colors"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Schedule Post ({selectedDestIds.length})
          </button>
        </div>
      </form>
    </div>
  );
};
