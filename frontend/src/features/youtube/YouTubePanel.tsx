import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  KeyRound,
  RefreshCw,
  Send,
  Trash2,
  Youtube,
} from "lucide-react";
import { APP_CONFIG } from "../../shared/config/configuration";
import {
  extractErrorMessage,
  type StudioProject,
} from "../../shared/types/studio";
import {
  ProjectVideoPicker,
  type VideoPickerSource,
} from "../publish/ProjectVideoPicker";
import {
  deleteYouTubeVideo,
  getYouTubeConfig,
  listYouTubeScheduledVideos,
  scheduleYouTubeVideoFromProject,
  scheduleYouTubeVideoUpload,
  type YouTubeConfigStatus,
  type YouTubeVideoItem,
} from "./api";

interface YouTubePanelProps {
  projects: StudioProject[];
}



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
  if (d.getTime() < Date.now() + 10 * 60 * 1000) {
    d.setDate(d.getDate() + 1);
  }
  return toDateTimeLocalValue(d);
}

function formatIsoTime(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

export const YouTubePanel: React.FC<YouTubePanelProps> = ({ projects }) => {
  const [ytConfig, setYtConfig] = useState<YouTubeConfigStatus | null>(null);
  const [videos, setVideos] = useState<YouTubeVideoItem[]>([]);
  const [loadingVideos, setLoadingVideos] = useState(false);
  const [showOverride, setShowOverride] = useState(false);
  const [overrideToken, setOverrideToken] = useState("");

  const videoProjects = useMemo(() => projects.filter((p) => p.hasVideo), [projects]);
  const [source, setSource] = useState<VideoPickerSource>("project");
  const [selectedSlug, setSelectedSlug] = useState<string>("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);

  const [title, setTitle] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [tagsInput, setTagsInput] = useState<string>("khmer, coding, developer, shorts");
  const [categoryId, setCategoryId] = useState<string>(APP_CONFIG.youtube.defaultCategoryId);
  const [madeForKids, setMadeForKids] = useState<boolean>(false);

  const [publishNow, setPublishNow] = useState<boolean>(false);
  const [privacyStatus, setPrivacyStatus] = useState<"public" | "unlisted" | "private">("public");
  const [scheduleInput, setScheduleInput] = useState<string>(defaultScheduleDate);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastVideoLink, setLastVideoLink] = useState<string | null>(null);

  const activeToken = overrideToken.trim() || undefined;
  const isReady = Boolean(ytConfig?.configured || activeToken);

  useEffect(() => {
    if (!selectedSlug && videoProjects.length > 0) {
      setSelectedSlug(videoProjects[0].slug);
    }
  }, [videoProjects, selectedSlug]);

  // Auto-fill title & description when selecting a studio project
  useEffect(() => {
    if (source !== "project" || !selectedSlug) return;
    const proj = videoProjects.find((p) => p.slug === selectedSlug);
    if (!proj) return;

    const cleanName = proj.name
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
    setTitle((prev) => (prev.trim() ? prev : `${cleanName} #Shorts`));

    if (!proj.hasPost) return;
    let cancelled = false;
    fetch(`${APP_CONFIG.apiBaseUrl}/projects/media/post/${selectedSlug}`)
      .then((r) => (r.ok ? r.text() : ""))
      .then((text) => {
        if (!cancelled && text.trim()) {
          setDescription(text.trim());
          const firstLine = text.trim().split("\n")[0]?.trim() ?? "";
          if (firstLine && firstLine.length <= 100) {
            setTitle(firstLine);
          }
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [source, selectedSlug, videoProjects]);

  const loadConfigAndVideos = useCallback(async () => {
    try {
      const cfg = await getYouTubeConfig();
      setYtConfig(cfg);
      if (cfg.configured || activeToken) {
        setLoadingVideos(true);
        try {
          const list = await listYouTubeScheduledVideos(activeToken);
          setVideos(list);
        } catch {
          // User can click Refresh once OAuth credentials are valid
        } finally {
          setLoadingVideos(false);
        }
      }
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    }
  }, [activeToken]);

  useEffect(() => {
    void loadConfigAndVideos();
  }, [loadConfigAndVideos]);

  const refreshVideos = useCallback(async () => {
    setErrorMsg(null);
    setLoadingVideos(true);
    try {
      const list = await listYouTubeScheduledVideos(activeToken);
      setVideos(list);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setLoadingVideos(false);
    }
  }, [activeToken]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLastVideoLink(null);

    try {
      let publishAtIso: string | undefined;
      if (!publishNow) {
        const parsed = new Date(scheduleInput);
        if (Number.isNaN(parsed.getTime())) {
          throw new Error("Please select a valid schedule date and time.");
        }
        publishAtIso = parsed.toISOString();
      }

      const tags = tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      setSubmitting(true);
      const res =
        source === "project"
          ? await scheduleYouTubeVideoFromProject({
              projectSlug: selectedSlug,
              title: title.trim(),
              description: description.trim(),
              tags,
              categoryId,
              publishAt: publishAtIso,
              publishNow,
              privacyStatus,
              madeForKids,
              accessToken: activeToken,
            })
          : await (async () => {
              if (!uploadFile) {
                throw new Error("Please choose an MP4 video file to upload.");
              }
              return scheduleYouTubeVideoUpload({
                file: uploadFile,
                title: title.trim(),
                description: description.trim(),
                tags,
                categoryId,
                publishAt: publishAtIso,
                publishNow,
                privacyStatus,
                madeForKids,
                accessToken: activeToken,
              });
            })();

      setLastVideoLink(res.shortsUrl || res.watchUrl);
      setSuccessMsg(
        publishNow
          ? `Video uploaded to YouTube (${res.privacyStatus}, ID: ${res.videoId}).`
          : `Video scheduled on YouTube for ${formatIsoTime(res.publishAt)} (ID: ${res.videoId}).`,
      );
      void refreshVideos();
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (videoId: string) => {
    setErrorMsg(null);
    try {
      await deleteYouTubeVideo(videoId, activeToken);
      setVideos((prev) => prev.filter((v) => v.id !== videoId));
      setSuccessMsg(`Deleted video ${videoId} from YouTube.`);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    }
  };



  return (
    <div className="space-y-3">
      {/* Status Header */}
      <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[#14171F] flex items-center gap-2">
            <Youtube className="h-4 w-4 text-[#DC2626]" />
            YouTube Shorts & Videos Auto-Scheduler
            <span className="text-xs font-normal text-[#6B7280]">
              · ផុស & កំណត់ម៉ោង YouTube
            </span>
          </h3>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Upload 9:16 Shorts or videos to YouTube Data API v3 right now — YouTube holds them private and publishes automatically at <code>publishAt</code>.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-1 rounded-[4px] border ${
              isReady
                ? "bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]"
                : "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isReady ? "bg-[#22C55E]" : "bg-[#EF4444]"
              }`}
            />
            {isReady ? "YouTube API Ready" : "Missing .env OAuth Keys"}
          </span>

          <button
            type="button"
            onClick={() => setShowOverride((v) => !v)}
            className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-[4px] border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-[#374151]"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Config & Keys
            {showOverride ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Config Drawer */}
      {showOverride && (
        <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-3.5 space-y-3 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <div className="p-2.5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB]">
              <div className="text-[11px] text-[#6B7280]">YouTube API Base URL (.env)</div>
              <div className="font-mono text-[#14171F] mt-0.5 break-all">
                {ytConfig?.apiBaseUrl ?? APP_CONFIG.youtube.apiBaseUrl}
              </div>
            </div>
            <div className="p-2.5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB]">
              <div className="text-[11px] text-[#6B7280]">Client ID / Secret (.env)</div>
              <div className="font-mono text-[#14171F] mt-0.5">
                {ytConfig?.hasClientId && ytConfig?.hasClientSecret
                  ? "Configured (hidden)"
                  : "Not set in .env"}
              </div>
            </div>
            <div className="p-2.5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB]">
              <div className="text-[11px] text-[#6B7280]">YOUTUBE_REFRESH_TOKEN (.env)</div>
              <div className="font-mono text-[#14171F] mt-0.5">
                {ytConfig?.hasRefreshToken ? "Configured (auto-refresh)" : "Not set in .env"}
              </div>
            </div>
          </div>

          <label className="block pt-1 border-t border-[#E5E7EB]">
            <span className="text-[11px] font-medium text-[#374151]">
              OAuth Bearer Access Token Override (optional — for quick testing, never saved to disk)
            </span>
            <input
              type="password"
              value={overrideToken}
              onChange={(e) => setOverrideToken(e.target.value)}
              placeholder="ya29...."
              className="mt-1 w-full px-2.5 py-1.5 rounded-[4px] border border-[#D1D5DB] text-xs font-mono focus:outline-none focus:border-[#3B82F6]"
            />
          </label>
        </div>
      )}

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
          {lastVideoLink && (
            <a
              href={lastVideoLink}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] bg-white border border-[#86EFAC] text-[#166534] hover:bg-[#DCFCE7] text-[11px] font-medium"
            >
              Open on YouTube
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-[4px] p-3.5 space-y-3"
        >
          {/* Publishing Mode & Schedule Time */}
          <div className="p-2.5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#14171F] flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#DC2626]" />
                Publishing Mode
              </span>
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPublishNow(false)}
                  className={`px-2.5 py-1 rounded-[4px] border ${
                    !publishNow
                      ? "bg-[#DC2626] text-white border-[#DC2626]"
                      : "bg-white text-[#374151] border-[#D1D5DB]"
                  }`}
                >
                  Schedule on YouTube
                </button>
                <button
                  type="button"
                  onClick={() => setPublishNow(true)}
                  className={`px-2.5 py-1 rounded-[4px] border ${
                    publishNow
                      ? "bg-[#DC2626] text-white border-[#DC2626]"
                      : "bg-white text-[#374151] border-[#D1D5DB]"
                  }`}
                >
                  Publish Now
                </button>
              </div>
            </div>

            {!publishNow ? (
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="datetime-local"
                    value={scheduleInput}
                    onChange={(e) => setScheduleInput(e.target.value)}
                    className="px-2.5 py-1.5 rounded-[4px] border border-[#D1D5DB] bg-white text-xs text-[#14171F] focus:outline-none focus:border-[#3B82F6]"
                  />
                  <span className="text-[11px] text-[#6B7280]">
                    Uploads as private and auto-publishes at chosen time
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setScheduleInput(
                        toDateTimeLocalValue(new Date(Date.now() + 15 * 60 * 1000)),
                      )
                    }
                    className="text-[11px] px-2 py-0.5 rounded-[3px] bg-white border border-[#D1D5DB] hover:bg-[#FEF2F2] hover:border-[#FECACA] text-[#374151]"
                  >
                    +15m Test
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleInput(presetDateAt(0, 19, 30))}
                    className="text-[11px] px-2 py-0.5 rounded-[3px] bg-white border border-[#D1D5DB] hover:bg-[#FEF2F2] hover:border-[#FECACA] text-[#374151]"
                  >
                    Peak 7:30 PM
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleInput(presetDateAt(0, 20, 30))}
                    className="text-[11px] px-2 py-0.5 rounded-[3px] bg-white border border-[#D1D5DB] hover:bg-[#FEF2F2] hover:border-[#FECACA] text-[#374151]"
                  >
                    Students 8:30 PM
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleInput(presetDateAt(1, 19, 30))}
                    className="text-[11px] px-2 py-0.5 rounded-[3px] bg-white border border-[#D1D5DB] hover:bg-[#FEF2F2] hover:border-[#FECACA] text-[#374151]"
                  >
                    Tomorrow 7:30 PM
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 pt-1 text-xs">
                <span className="text-[#6B7280]">Visibility:</span>
                {(["public", "unlisted", "private"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPrivacyStatus(mode)}
                    className={`px-2 py-0.5 rounded-[3px] border capitalize ${
                      privacyStatus === mode
                        ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE] font-medium"
                        : "bg-white text-[#4B5563] border-[#D1D5DB]"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            )}
          </div>

          <ProjectVideoPicker
            projects={videoProjects}
            source={source}
            onSourceChange={setSource}
            selectedSlug={selectedSlug}
            onSelectSlug={setSelectedSlug}
            uploadFile={uploadFile}
            onUploadFileChange={setUploadFile}
            accent="red"
            uploadHint="Choose MP4 Video (9:16 ≤ 3 min auto-becomes a YouTube Short)"
          />

          <label className="block">
            <span className="text-xs font-medium text-[#374151]">
              Video Title (max 100 chars)
            </span>
            <input
              type="text"
              maxLength={100}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Redis Caching ជួយឱ្យ API លឿន ១០ ដង #Shorts"
              className="mt-1 w-full px-2.5 py-1.5 rounded-[4px] border border-[#D1D5DB] text-xs text-[#14171F] focus:outline-none focus:border-[#3B82F6]"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[#374151]">
              Description
            </span>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Write your YouTube description, links, and hashtags..."
              className="mt-1 w-full px-2.5 py-2 rounded-[4px] border border-[#D1D5DB] text-xs text-[#14171F] focus:outline-none focus:border-[#3B82F6]"
            />
          </label>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-xs font-medium text-[#374151]">
                Tags (comma-separated)
              </span>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded-[4px] border border-[#D1D5DB] text-xs text-[#14171F] focus:outline-none focus:border-[#3B82F6]"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#374151]">
                Category
              </span>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded-[4px] border border-[#D1D5DB] bg-white text-xs text-[#14171F] focus:outline-none focus:border-[#3B82F6]"
              >
                <option value="28">28 · Science & Technology</option>
                <option value="27">27 · Education</option>
                <option value="23">23 · Comedy</option>
                <option value="24">24 · Entertainment</option>
                <option value="22">22 · People & Blogs</option>
              </select>
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#374151] cursor-pointer">
            <input
              type="checkbox"
              checked={madeForKids}
              onChange={(e) => setMadeForKids(e.target.checked)}
              className="rounded border-[#D1D5DB]"
            />
            Made for Kids (leave unchecked for developer tutorials)
          </label>

          <button
            type="submit"
            disabled={
              submitting ||
              !title.trim() ||
              (source === "project" ? !selectedSlug : !uploadFile)
            }
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[4px] bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-medium disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {submitting
              ? "Uploading to YouTube..."
              : publishNow
                ? "Upload & Publish to YouTube Now"
                : "Upload & Schedule on YouTube"}
          </button>
        </form>

        {/* Live Scheduled & Recent YouTube Videos */}
        <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-[4px] p-3.5 flex flex-col">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2.5 mb-2.5">
            <div>
              <h3 className="text-xs font-semibold text-[#14171F]">
                Channel Uploads & Scheduled ({videos.length})
              </h3>
              <p className="text-[11px] text-[#6B7280]">
                Live from YouTube Data API v3
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refreshVideos()}
              disabled={loadingVideos}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-[11px] text-[#374151] disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${loadingVideos ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>

          {videos.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 text-xs text-[#6B7280]">
              <CalendarClock className="h-7 w-7 text-[#9CA3AF] mb-2" />
              <p className="font-medium text-[#374151]">No YouTube videos loaded</p>
              <p className="text-[11px] mt-1">
                {isReady
                  ? "Upload a Short/Video on the left, or click Refresh to fetch your channel uploads."
                  : "Set YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, and YOUTUBE_REFRESH_TOKEN in .env (or Config & Keys above)."}
              </p>
            </div>
          ) : (
            <div className="space-y-2 overflow-y-auto max-h-[540px] pr-0.5">
              {videos.map((v) => (
                <div
                  key={v.id}
                  className="p-2.5 rounded-[4px] border border-[#E5E7EB] bg-[#F9FAFB] space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`text-[11px] font-medium flex items-center gap-1 ${
                        v.publishAt ? "text-[#DC2626]" : "text-[#4B5563]"
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      {v.publishAt
                        ? `Scheduled: ${formatIsoTime(v.publishAt)}`
                        : `${v.privacyStatus ?? "uploaded"} · ${formatIsoTime(v.publishedAt)}`}
                    </span>
                    <div className="flex items-center gap-1.5">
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
                        onClick={() => void handleDelete(v.id)}
                        title="Delete video from YouTube"
                        className="text-[#9CA3AF] hover:text-[#DC2626] p-0.5"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs font-medium text-[#14171F] line-clamp-2">
                    {v.title}
                  </p>
                  <div className="text-[10px] font-mono text-[#6B7280] truncate">
                    ID: {v.id}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
