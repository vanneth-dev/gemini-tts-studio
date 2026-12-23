import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Layers,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Star,
  XCircle,
} from "lucide-react";
import { APP_CONFIG } from "../../shared/config/configuration";
import {
  SearchableSelect,
  type SelectOption,
} from "../../shared/components/SearchableSelect";
import {
  extractErrorMessage,
  formatBytes,
  type StudioProject,
} from "../../shared/types/studio";
import { parsePostTxt } from "../publish/parsePostTxt";
import {
  approveCampaign,
  cancelCampaign,
  createCampaign,
  listCampaigns,
  listDestinationGroups,
  listDestinations,
  PLATFORM_META,
  retryCampaignFailed,
  type DestinationGroup,
  type PlatformOverride,
  type PublishCampaign,
  type SocialDestination,
  type SocialPlatform,
} from "./api";

interface MultiPublishPanelProps {
  projects: StudioProject[];
}

function defaultCambodiaSchedule(): string {
  const d = new Date(Date.now() + 30 * 60 * 1000);
  d.setSeconds(0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const MultiPublishPanel: React.FC<MultiPublishPanelProps> = ({ projects }) => {
  const videoProjects = useMemo(() => projects.filter((p) => p.hasVideo), [projects]);
  const [destinations, setDestinations] = useState<SocialDestination[]>([]);
  const [groups, setGroups] = useState<DestinationGroup[]>([]);
  const [campaigns, setCampaigns] = useState<PublishCampaign[]>([]);

  const [selectedSlug, setSelectedSlug] = useState("");
  const [title, setTitle] = useState("");
  const [baseCaption, setBaseCaption] = useState("");
  const [firstComment, setFirstComment] = useState("");
  const [useThumbnail, setUseThumbnail] = useState(true);
  const [selectedDestIds, setSelectedDestIds] = useState<string[]>([]);
  const [overrides, setOverrides] = useState<Record<string, PlatformOverride>>({});
  const [activeOverrideTab, setActiveOverrideTab] = useState<SocialPlatform>("facebook");

  const [publishNow, setPublishNow] = useState(true);
  const [scheduleInput, setScheduleInput] = useState(defaultCambodiaSchedule);
  const [requireApproval, setRequireApproval] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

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

  // Auto-fill from 1-option post.txt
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
    if (!selectedSlug) {
      setErrorMsg("Select a rendered project MP4.");
      return;
    }
    if (selectedDestIds.length === 0) {
      setErrorMsg("Select at least one publishing destination.");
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
  };

  const handleRetryFailed = async (campaignId: string, jobId?: string) => {
    try {
      const res = await retryCampaignFailed(campaignId, jobId);
      setSuccessMsg(`Retrying ${res.retried} failed job(s) without duplicating published posts.`);
      setTimeout(() => void loadData(), 2000);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
      {/* LEFT: Multi-Destination Campaign Composer */}
      <form onSubmit={(e) => void handleLaunch(e)} className="lg:col-span-7 space-y-3">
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

        {/* 1. Video Selection */}
        <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-3.5 space-y-2.5">
          <div className="text-xs font-semibold text-[#14171F]">
            1. Select Video Project
            <span className="ml-1 font-normal text-[#6B7280]">· វីដេអូ ១ ផុសច្រើនផេកព្រមគ្នា</span>
          </div>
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
        </div>

        {/* 2. Multi-Account / Multi-Page Destination Picker */}
        <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#14171F]">
              2. Select Publishing Destinations ({selectedDestIds.length}/{enabledDests.length})
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedDestIds(enabledDests.map((d) => d.id))}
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
                  {g.isFavorite && <Star className="h-2.5 w-2.5 text-[#F59E0B] fill-[#F59E0B]" />}
                  {g.name} ({g.destinationIds.length})
                </button>
              ))}
            </div>
          )}

          {enabledDests.length === 0 ? (
            <div className="p-3 rounded-[4px] bg-[#FEFCE8] border border-[#FEF08A] text-xs text-[#854D0E]">
              No enabled destinations yet. Open <strong>Accounts</strong> in the sidebar to connect Facebook Pages, YouTube Channels, Telegram Channels, TikTok, or Instagram accounts.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {enabledDests.map((d) => {
                const checked = selectedDestIds.includes(d.id);
                const meta = PLATFORM_META[d.platform] ?? PLATFORM_META.facebook;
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

        {/* 3. Base Caption + Per-Platform Overrides */}
        <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-3.5 space-y-2.5">
          <div className="text-xs font-semibold text-[#14171F]">
            3. Caption & Per-Platform Customization
          </div>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Video Title (auto-filled from post.txt)"
            className="w-full px-2.5 py-1.5 rounded-[4px] border border-[#D1D5DB] text-xs"
          />
          <textarea
            rows={4}
            value={baseCaption}
            onChange={(e) => setBaseCaption(e.target.value)}
            placeholder="Default Khmer / English caption shared across all selected destinations..."
            className="w-full px-2.5 py-1.5 rounded-[4px] border border-[#D1D5DB] text-xs leading-relaxed"
          />
          <input
            type="text"
            value={firstComment}
            onChange={(e) => setFirstComment(e.target.value)}
            placeholder="Optional first comment (Facebook & YouTube)"
            className="w-full px-2.5 py-1.5 rounded-[4px] border border-[#D1D5DB] text-xs"
          />

          {selectedPlatforms.length > 0 && (
            <div className="pt-2 border-t border-[#F3F4F6] space-y-2">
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
                    updateOverride(activeOverrideTab, { hashtags: e.target.value })
                  }
                  placeholder={`Extra hashtags for ${PLATFORM_META[activeOverrideTab].label} (e.g. #khmertech #cambodia)`}
                  className="w-full px-2 py-1 rounded-[4px] border border-[#D1D5DB] bg-white text-xs"
                />
                <textarea
                  rows={2}
                  value={overrides[activeOverrideTab]?.caption ?? ""}
                  onChange={(e) =>
                    updateOverride(activeOverrideTab, { caption: e.target.value })
                  }
                  placeholder={`Optional custom caption override for ${PLATFORM_META[activeOverrideTab].label} (leave blank to use default)`}
                  className="w-full px-2 py-1 rounded-[4px] border border-[#D1D5DB] bg-white text-xs"
                />
              </div>
            </div>
          )}
        </div>

        {/* 4. Schedule, Approval & Launch */}
        <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-[4px] border border-[#D1D5DB] p-0.5 bg-[#F9FAFB] text-xs">
              <button
                type="button"
                onClick={() => setPublishNow(true)}
                className={`px-2.5 py-1 rounded-[3px] font-medium ${
                  publishNow ? "bg-white text-[#14171F] shadow-xs" : "text-[#525866]"
                }`}
              >
                Publish Now
              </button>
              <button
                type="button"
                onClick={() => setPublishNow(false)}
                className={`px-2.5 py-1 rounded-[3px] font-medium ${
                  !publishNow ? "bg-white text-[#1D4ED8] shadow-xs" : "text-[#525866]"
                }`}
              >
                Schedule (Phnom Penh)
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

          {!publishNow && (
            <input
              type="datetime-local"
              value={scheduleInput}
              onChange={(e) => setScheduleInput(e.target.value)}
              className="px-2.5 py-1.5 rounded-[4px] border border-[#D1D5DB] text-xs"
            />
          )}

          <button
            type="submit"
            disabled={submitting || selectedDestIds.length === 0 || !selectedSlug}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[4px] bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-semibold disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {submitting
              ? "Dispatching Campaign..."
              : requireApproval
                ? `Queue for Approval (${selectedDestIds.length} destinations)`
                : publishNow
                  ? `Publish Simultaneously to ${selectedDestIds.length} Destination(s)`
                  : `Schedule Across ${selectedDestIds.length} Destination(s)`}
          </button>
        </div>
      </form>

      {/* RIGHT: Independent Per-Destination Status Monitor */}
      <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-[4px] p-3.5 space-y-3">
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
            className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border border-[#D1D5DB] text-[11px] text-[#374151]"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {campaigns.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#6B7280]">
            No multi-platform campaigns yet. Select destinations on the left and publish!
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-0.5">
            {campaigns.map((c) => {
              const failedCount = c.jobs.filter((j) => j.status === "failed").length;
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
                            : c.status === "failed" || c.status === "partial_failed"
                              ? "bg-[#FEF2F2] text-[#B91C1C]"
                              : "bg-[#EFF6FF] text-[#1D4ED8]"
                      }`}
                    >
                      {c.approvalStatus === "pending_approval"
                        ? "Pending Approval"
                        : c.status}
                    </span>
                  </div>

                  {/* Independent Job Rows */}
                  <div className="space-y-1">
                    {c.jobs.map((j) => {
                      const meta = PLATFORM_META[j.platform] ?? PLATFORM_META.facebook;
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
                            {j.status === "published" || j.status === "scheduled_remote" ? (
                              <span className="inline-flex items-center gap-0.5 text-[#15803D] font-medium">
                                <CheckCircle2 className="h-3 w-3" />
                                {j.status === "scheduled_remote" ? "Scheduled" : "Published"}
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
                                className="text-[#3B82F6] hover:underline"
                              >
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                            {j.status === "failed" && (
                              <button
                                type="button"
                                onClick={() => void handleRetryFailed(c.id, j.id)}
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

                  {/* Action bar for approval / retry failed / cancel */}
                  <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                    {c.approvalStatus === "pending_approval" && (
                      <button
                        type="button"
                        onClick={() => void approveCampaign(c.id).then(loadData)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[3px] bg-[#16A34A] text-white text-[11px] font-medium"
                      >
                        <ShieldAlert className="h-3 w-3" />
                        Approve & Release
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
                    {c.status !== "completed" && c.status !== "canceled" && (
                      <button
                        type="button"
                        onClick={() => void cancelCampaign(c.id).then(loadData)}
                        className="px-2 py-1 rounded-[3px] text-[11px] text-[#6B7280] hover:text-[#DC2626]"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
