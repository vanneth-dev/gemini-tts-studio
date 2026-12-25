import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Film,
  FileText,
  KeyRound,
  RefreshCw,
  Send,
  Trash2,
} from "lucide-react";
import { APP_CONFIG } from "../../shared/config/configuration";
import {
  extractErrorMessage,
  type StudioProject,
} from "../../shared/types/studio";
import {
  formatCaptionForPlatform,
  parsePostTxt,
  stripLeadingTitle,
} from "../publish";
import {
  ProjectVideoPicker,
  type VideoPickerSource,
} from "../publish/ProjectVideoPicker";
import {
  deleteFacebookScheduledPost,
  getFacebookConfig,
  getFacebookReelStatus,
  listFacebookScheduledPosts,
  scheduleFacebookFeedPost,
  scheduleFacebookReelFromProject,
  scheduleFacebookReelUpload,
  type FacebookConfigStatus,
  type FacebookCredentialOverride,
  type FacebookScheduledPost,
} from "./api";

interface FacebookPageProps {
  projects: StudioProject[];
}

type ComposerTab = "reel" | "feed";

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

export const FacebookPage: React.FC<FacebookPageProps> = ({ projects }) => {
  const [fbConfig, setFbConfig] = useState<FacebookConfigStatus | null>(null);
  const [scheduledPosts, setScheduledPosts] = useState<FacebookScheduledPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [showOverride, setShowOverride] = useState(false);
  const [overridePageId, setOverridePageId] = useState(APP_CONFIG.facebook.defaultPageId);
  const [overrideToken, setOverrideToken] = useState("");

  const [tab, setTab] = useState<ComposerTab>("reel");
  const [publishNow, setPublishNow] = useState(false);
  const [scheduleInput, setScheduleInput] = useState<string>(defaultScheduleDate);

  // Reel form state
  const videoProjects = useMemo(() => projects.filter((p) => p.hasVideo), [projects]);
  const [reelSource, setReelSource] = useState<VideoPickerSource>("project");
  const [selectedSlug, setSelectedSlug] = useState<string>("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [reelCaption, setReelCaption] = useState<string>("");

  // Feed post form state
  const [feedMessage, setFeedMessage] = useState<string>("");
  const [feedLink, setFeedLink] = useState<string>("");

  // Feedback state
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastVideoId, setLastVideoId] = useState<string | null>(null);
  const [reelStatusJson, setReelStatusJson] = useState<string | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);

  const activeOverride = useMemo<FacebookCredentialOverride | undefined>(() => {
    const pageId = overridePageId.trim();
    const accessToken = overrideToken.trim();
    if (!pageId && !accessToken) return undefined;
    return { pageId: pageId || undefined, accessToken: accessToken || undefined };
  }, [overridePageId, overrideToken]);

  const isReady = Boolean(
    fbConfig?.configured || (overridePageId.trim() && overrideToken.trim()),
  );

  useEffect(() => {
    if (!selectedSlug && videoProjects.length > 0) {
      setSelectedSlug(videoProjects[0].slug);
    }
  }, [videoProjects, selectedSlug]);

  // Auto-load caption from project's post.txt when selecting a studio project
  useEffect(() => {
    if (reelSource !== "project" || !selectedSlug) return;
    const proj = videoProjects.find((p) => p.slug === selectedSlug);
    if (!proj?.hasPost) return;

    let cancelled = false;
    fetch(`${APP_CONFIG.apiBaseUrl}/projects/media/post/${selectedSlug}`)
      .then((r) => (r.ok ? r.text() : ""))
      .then((text) => {
        if (!cancelled && text.trim()) {
          const parsed = parsePostTxt(text, selectedSlug);
          const cleaned = stripLeadingTitle(
            formatCaptionForPlatform(parsed.caption, "facebook"),
            parsed.title,
          );
          setReelCaption(cleaned);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [reelSource, selectedSlug, videoProjects]);

  const loadConfigAndPosts = useCallback(async () => {
    try {
      const cfg = await getFacebookConfig();
      setFbConfig(cfg);
      if (cfg.configured || (overridePageId.trim() && overrideToken.trim())) {
        setLoadingPosts(true);
        try {
          const posts = await listFacebookScheduledPosts(activeOverride);
          setScheduledPosts(posts);
        } catch {
          // Non-fatal: user can refresh once token is valid
        } finally {
          setLoadingPosts(false);
        }
      }
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    }
  }, [activeOverride, overridePageId, overrideToken]);

  useEffect(() => {
    void loadConfigAndPosts();
  }, [loadConfigAndPosts]);

  const refreshScheduledPosts = useCallback(async () => {
    setErrorMsg(null);
    setLoadingPosts(true);
    try {
      const posts = await listFacebookScheduledPosts(activeOverride);
      setScheduledPosts(posts);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setLoadingPosts(false);
    }
  }, [activeOverride]);

  const computeUnixTimestamp = (): number | null => {
    if (publishNow) return null;
    const parsed = new Date(scheduleInput);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error("Please select a valid schedule date and time.");
    }
    return Math.floor(parsed.getTime() / 1000);
  };

  const handleScheduleReel = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setReelStatusJson(null);

    try {
      const scheduledPublishTime = computeUnixTimestamp() ?? undefined;
      setSubmitting(true);

      const res =
        reelSource === "project"
          ? await scheduleFacebookReelFromProject({
              projectSlug: selectedSlug,
              description: reelCaption.trim(),
              scheduledPublishTime,
              publishNow,
              ...activeOverride,
            })
          : await (async () => {
              if (!uploadFile) {
                throw new Error("Please choose an MP4 video file to upload.");
              }
              return scheduleFacebookReelUpload({
                file: uploadFile,
                description: reelCaption.trim(),
                scheduledPublishTime,
                publishNow,
                override: activeOverride,
              });
            })();

      setLastVideoId(res.videoId);
      const kindLabel = res.publishType === "video" ? "Facebook Video" : "Reel";
      setSuccessMsg(
        res.videoState === "PUBLISHED"
          ? `${kindLabel} sent to Facebook for immediate publishing (Video ID: ${res.videoId}).`
          : `${kindLabel} scheduled on Facebook for ${formatUnixTime(res.scheduledPublishTime)} (Video ID: ${res.videoId}).`,
      );
      void refreshScheduledPosts();
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleScheduleFeed = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const scheduledPublishTime = computeUnixTimestamp() ?? undefined;
      setSubmitting(true);

      const res = await scheduleFacebookFeedPost({
        message: feedMessage.trim(),
        link: feedLink.trim() || undefined,
        scheduledPublishTime,
        publishNow,
        ...activeOverride,
      });

      setSuccessMsg(
        res.published
          ? `Feed post published on Facebook (Post ID: ${res.postId}).`
          : `Feed post scheduled on Facebook for ${formatUnixTime(res.scheduledPublishTime)} (Post ID: ${res.postId}).`,
      );
      setFeedMessage("");
      setFeedLink("");
      void refreshScheduledPosts();
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckReelStatus = async () => {
    if (!lastVideoId) return;
    setCheckingStatus(true);
    setErrorMsg(null);
    try {
      const res = await getFacebookReelStatus(lastVideoId, activeOverride);
      setReelStatusJson(JSON.stringify(res.status, null, 2));
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    } finally {
      setCheckingStatus(false);
    }
  };

  const handleDeleteScheduled = async (postId: string) => {
    setErrorMsg(null);
    try {
      await deleteFacebookScheduledPost(postId, activeOverride);
      setScheduledPosts((prev) => prev.filter((p) => p.id !== postId));
      setSuccessMsg(`Deleted scheduled post ${postId} from Facebook.`);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    }
  };



  return (
    <div className="space-y-3 max-w-6xl">
      {/* Header */}
      <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#14171F] flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-[#1D4ED8]" />
            Facebook Pages Auto-Scheduler
            <span className="text-xs font-normal text-[#6B7280]">
              · ផុស & កំណត់ម៉ោង Facebook Page
            </span>
          </h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Send posts or 9:16 Reels to Meta Graph API right now — Facebook holds and publishes them automatically on schedule.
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
            {isReady ? "Graph API Ready" : "Missing .env Page ID / Token"}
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

      {/* Config & Credential Override Drawer */}
      {showOverride && (
        <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-3.5 space-y-3 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <div className="p-2.5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB]">
              <div className="text-[11px] text-[#6B7280]">Graph Base URL (.env)</div>
              <div className="font-mono text-[#14171F] mt-0.5 break-all">
                {fbConfig?.graphBaseUrl ?? APP_CONFIG.facebook.graphBaseUrl}/
                {fbConfig?.graphApiVersion ?? APP_CONFIG.facebook.graphApiVersion}
              </div>
            </div>
            <div className="p-2.5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB]">
              <div className="text-[11px] text-[#6B7280]">FACEBOOK_PAGE_ID (.env)</div>
              <div className="font-mono text-[#14171F] mt-0.5">
                {fbConfig?.pageId || "Not set in .env"}
              </div>
            </div>
            <div className="p-2.5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB]">
              <div className="text-[11px] text-[#6B7280]">FACEBOOK_PAGE_ACCESS_TOKEN (.env)</div>
              <div className="font-mono text-[#14171F] mt-0.5">
                {fbConfig?.hasAccessToken ? "Configured (hidden)" : "Not set in .env"}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1 border-t border-[#E5E7EB]">
            <label className="block">
              <span className="text-[11px] font-medium text-[#374151]">
                Page ID Override (optional — overrides .env)
              </span>
              <input
                type="text"
                value={overridePageId}
                onChange={(e) => setOverridePageId(e.target.value)}
                placeholder="e.g. 123456789012345"
                className="mt-1 w-full px-2.5 py-1.5 rounded-[4px] border border-[#D1D5DB] text-xs font-mono focus:outline-none focus:border-[#3B82F6]"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-[#374151]">
                Page Access Token Override (optional — never saved to disk)
              </span>
              <input
                type="password"
                value={overrideToken}
                onChange={(e) => setOverrideToken(e.target.value)}
                placeholder="EAAG..."
                className="mt-1 w-full px-2.5 py-1.5 rounded-[4px] border border-[#D1D5DB] text-xs font-mono focus:outline-none focus:border-[#3B82F6]"
              />
            </label>
          </div>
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
          {lastVideoId && (
            <button
              type="button"
              onClick={() => void handleCheckReelStatus()}
              disabled={checkingStatus}
              className="px-2 py-1 rounded-[4px] bg-white border border-[#86EFAC] text-[#166534] hover:bg-[#DCFCE7] text-[11px] font-medium"
            >
              {checkingStatus ? "Checking..." : "Check Reel Processing Status"}
            </button>
          )}
        </div>
      )}
      {reelStatusJson && (
        <pre className="p-2.5 rounded-[4px] bg-[#0F1115] text-[#F5F7FA] text-[11px] font-mono overflow-x-auto">
          {reelStatusJson}
        </pre>
      )}

      {/* Main 2-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Composer Card */}
        <div className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-[4px] p-3.5 space-y-3">
          {/* Mode Tabs */}
          <div className="flex items-center gap-1.5 border-b border-[#E5E7EB] pb-2.5">
            <button
              type="button"
              onClick={() => setTab("reel")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-xs font-medium transition-colors ${
                tab === "reel"
                  ? "bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]"
                  : "text-[#4B5563] hover:bg-[#F3F4F6] border border-transparent"
              }`}
            >
              <Film className="h-3.5 w-3.5" />
              Schedule Reel (9:16 MP4)
            </button>
            <button
              type="button"
              onClick={() => setTab("feed")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-xs font-medium transition-colors ${
                tab === "feed"
                  ? "bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]"
                  : "text-[#4B5563] hover:bg-[#F3F4F6] border border-transparent"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Schedule Feed Post
            </button>
          </div>

          {/* Shared Schedule Time Controls */}
          <div className="p-2.5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#14171F] flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#3B82F6]" />
                Publishing Mode
              </span>
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPublishNow(false)}
                  className={`px-2.5 py-1 rounded-[4px] border ${
                    !publishNow
                      ? "bg-[#1D4ED8] text-white border-[#1D4ED8]"
                      : "bg-white text-[#374151] border-[#D1D5DB]"
                  }`}
                >
                  Schedule on Facebook
                </button>
                <button
                  type="button"
                  onClick={() => setPublishNow(true)}
                  className={`px-2.5 py-1 rounded-[4px] border ${
                    publishNow
                      ? "bg-[#1D4ED8] text-white border-[#1D4ED8]"
                      : "bg-white text-[#374151] border-[#D1D5DB]"
                  }`}
                >
                  Publish Now
                </button>
              </div>
            </div>

            {!publishNow && (
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="datetime-local"
                    value={scheduleInput}
                    onChange={(e) => setScheduleInput(e.target.value)}
                    className="px-2.5 py-1.5 rounded-[4px] border border-[#D1D5DB] bg-white text-xs text-[#14171F] focus:outline-none focus:border-[#3B82F6]"
                  />
                  <span className="text-[11px] text-[#6B7280]">
                    Window: {APP_CONFIG.facebook.limits.minLeadMinutes} min –{" "}
                    {tab === "reel"
                      ? `${APP_CONFIG.facebook.limits.reelsMaxDays} days`
                      : `${APP_CONFIG.facebook.limits.feedMaxDays} days`}
                  </span>
                </div>

                {/* Phnom Penh quick peak-time buttons */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setScheduleInput(
                        toDateTimeLocalValue(new Date(Date.now() + 15 * 60 * 1000)),
                      )
                    }
                    className="text-[11px] px-2 py-0.5 rounded-[3px] bg-white border border-[#D1D5DB] hover:bg-[#EFF6FF] hover:border-[#BFDBFE] text-[#374151]"
                  >
                    +15m Test
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleInput(presetDateAt(0, 19, 30))}
                    className="text-[11px] px-2 py-0.5 rounded-[3px] bg-white border border-[#D1D5DB] hover:bg-[#EFF6FF] hover:border-[#BFDBFE] text-[#374151]"
                  >
                    Peak 7:30 PM
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleInput(presetDateAt(0, 20, 30))}
                    className="text-[11px] px-2 py-0.5 rounded-[3px] bg-white border border-[#D1D5DB] hover:bg-[#EFF6FF] hover:border-[#BFDBFE] text-[#374151]"
                  >
                    Students 8:30 PM
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleInput(presetDateAt(1, 19, 30))}
                    className="text-[11px] px-2 py-0.5 rounded-[3px] bg-white border border-[#D1D5DB] hover:bg-[#EFF6FF] hover:border-[#BFDBFE] text-[#374151]"
                  >
                    Tomorrow 7:30 PM
                  </button>
                </div>
              </div>
            )}
          </div>

          {tab === "reel" ? (
            <form onSubmit={(e) => void handleScheduleReel(e)} className="space-y-3">
              <ProjectVideoPicker
                projects={videoProjects}
                source={reelSource}
                onSourceChange={setReelSource}
                selectedSlug={selectedSlug}
                onSelectSlug={setSelectedSlug}
                uploadFile={uploadFile}
                onUploadFileChange={setUploadFile}
                accent="blue"
                uploadHint="Choose 9:16 MP4 Video (3–90 seconds)"
              />

              <label className="block">
                <span className="text-xs font-medium text-[#374151]">
                  Reel Caption / Description
                </span>
                <textarea
                  rows={5}
                  value={reelCaption}
                  onChange={(e) => setReelCaption(e.target.value)}
                  placeholder="Write your Khmer / English caption and hashtags..."
                  className="mt-1 w-full px-2.5 py-2 rounded-[4px] border border-[#D1D5DB] text-xs text-[#14171F] focus:outline-none focus:border-[#3B82F6]"
                />
              </label>

              <button
                type="submit"
                disabled={
                  submitting ||
                  (reelSource === "project" ? !selectedSlug : !uploadFile)
                }
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-medium disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {submitting
                  ? "Uploading to Facebook..."
                  : publishNow
                    ? "Upload & Publish Reel Now"
                    : "Upload & Schedule Reel on Facebook"}
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleScheduleFeed(e)} className="space-y-3">
              <label className="block">
                <span className="text-xs font-medium text-[#374151]">
                  Post Message
                </span>
                <textarea
                  rows={6}
                  value={feedMessage}
                  onChange={(e) => setFeedMessage(e.target.value)}
                  placeholder="Write your Facebook Page post..."
                  className="mt-1 w-full px-2.5 py-2 rounded-[4px] border border-[#D1D5DB] text-xs text-[#14171F] focus:outline-none focus:border-[#3B82F6]"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[#374151]">
                  Optional Link URL
                </span>
                <input
                  type="url"
                  value={feedLink}
                  onChange={(e) => setFeedLink(e.target.value)}
                  placeholder="https://..."
                  className="mt-1 w-full px-2.5 py-1.5 rounded-[4px] border border-[#D1D5DB] text-xs text-[#14171F] focus:outline-none focus:border-[#3B82F6]"
                />
              </label>

              <button
                type="submit"
                disabled={submitting || (!feedMessage.trim() && !feedLink.trim())}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[4px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-medium disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {submitting
                  ? "Sending to Facebook..."
                  : publishNow
                    ? "Publish Post Now"
                    : "Schedule Post on Facebook"}
              </button>
            </form>
          )}
        </div>

        {/* Live Scheduled Posts Queue */}
        <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-[4px] p-3.5 flex flex-col">
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2.5 mb-2.5">
            <div>
              <h3 className="text-xs font-semibold text-[#14171F]">
                Scheduled on Facebook ({scheduledPosts.length})
              </h3>
              <p className="text-[11px] text-[#6B7280]">
                Live from Meta Graph API · <code>/scheduled_posts</code>
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refreshScheduledPosts()}
              disabled={loadingPosts}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-[11px] text-[#374151] disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${loadingPosts ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>

          {scheduledPosts.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 text-xs text-[#6B7280]">
              <CalendarClock className="h-7 w-7 text-[#9CA3AF] mb-2" />
              <p className="font-medium text-[#374151]">No scheduled posts loaded</p>
              <p className="text-[11px] mt-1">
                {isReady
                  ? "Schedule a post or Reel on the left, or click Refresh to fetch from your Page."
                  : "Set FACEBOOK_PAGE_ID and FACEBOOK_PAGE_ACCESS_TOKEN in .env (or Config & Keys above) to connect."}
              </p>
            </div>
          ) : (
            <div className="space-y-2 overflow-y-auto max-h-[520px] pr-0.5">
              {scheduledPosts.map((post) => (
                <div
                  key={post.id}
                  className="p-2.5 rounded-[4px] border border-[#E5E7EB] bg-[#F9FAFB] space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#1D4ED8] flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {formatUnixTime(post.scheduled_publish_time)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDeleteScheduled(post.id)}
                      title="Cancel & delete scheduled post"
                      className="text-[#9CA3AF] hover:text-[#DC2626] p-0.5"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-[#14171F] whitespace-pre-wrap line-clamp-4">
                    {post.message || "(No text caption)"}
                  </p>
                  <div className="text-[10px] font-mono text-[#6B7280] truncate">
                    ID: {post.id}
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
