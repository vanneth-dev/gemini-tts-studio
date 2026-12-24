import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Clapperboard,
  Clock,
  Loader2,
  OctagonAlert,
  Pause,
  Play,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Terminal,
  XCircle,
} from "lucide-react";
import {
  emergencyStopAutomation,
  getAutoGenStatus,
  getAutomationState,
  listDestinationGroups,
  pauseAutomation,
  resumeAutomation,
  runAutoGenNow,
  saveAutomationConfig,
  type AutoGenLiveState,
  type AutomationConfig,
  type AutomationRun,
  type DestinationGroup,
} from "./api";

const PRESETS: Array<{
  id: AutomationConfig["preset"];
  label: string;
  khmer: string;
  desc: string;
  times: string[];
  requireApproval: boolean;
  dailyTarget: number;
}> = [
  {
    id: "one_per_day",
    label: "1 Video / Day",
    khmer: "១ វីដេអូ / ថ្ងៃ",
    desc: "Phnom Penh evening prime time (19:30 ICT)",
    times: ["19:30"],
    requireApproval: true,
    dailyTarget: 1,
  },
  {
    id: "two_per_day",
    label: "2 Videos / Day",
    khmer: "២ វីដេអូ / ថ្ងៃ",
    desc: "Lunch break (12:00 ICT) + evening prime (19:30 ICT)",
    times: ["12:00", "19:30"],
    requireApproval: true,
    dailyTarget: 2,
  },
  {
    id: "weekdays_only",
    label: "Weekdays Only",
    khmer: "ច័ន្ទ – សុក្រ",
    desc: "Mon–Fri consistent evening cadence",
    times: ["19:30"],
    requireApproval: true,
    dailyTarget: 1,
  },
  {
    id: "weekends_only",
    label: "Weekends Only",
    khmer: "សៅរ៍ – អាទិត្យ",
    desc: "Saturday & Sunday morning + evening slots",
    times: ["10:30", "19:30"],
    requireApproval: true,
    dailyTarget: 2,
  },
  {
    id: "manual_approval",
    label: "Manual Approval",
    khmer: "ពិនិត្យមុនផុស",
    desc: "Queue all campaigns until approved in Calendar",
    times: ["19:30"],
    requireApproval: true,
    dailyTarget: 1,
  },
  {
    id: "full_auto",
    label: "Full Auto",
    khmer: "ផុសស្វ័យប្រវត្តិពេញលេញ",
    desc: "Publish approved schedules automatically with retries",
    times: ["12:00", "19:30"],
    requireApproval: false,
    dailyTarget: 2,
  },
];

const AUTO_GEN_STYLES = [
  { id: "AI recommendation", label: "AI Recommendation (Best for Topic)" },
  { id: "stickman", label: "#1 Story Stick-Cartoon" },
  { id: "2d-story", label: "#2 2D Story / Paper Cutout" },
  { id: "pixar-3d", label: "#3 3D Pixar Story" },
  { id: "coding-tutorial", label: "#4 Coding / UI-UX / AI News" },
  { id: "chibi-story", label: "#7 Chibi Story 2D" },
  { id: "cartoon-3d-world", label: "#9 2D Card-in-3D World" },
];

function formatICT(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    timeZone: "Asia/Phnom_Penh",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const AutomationPage: React.FC = () => {
  const navigate = useNavigate();
  const [config, setConfig] = useState<AutomationConfig | null>(null);
  const [runs, setRuns] = useState<AutomationRun[]>([]);
  const [groups, setGroups] = useState<DestinationGroup[]>([]);
  const [live, setLive] = useState<AutoGenLiveState | null>(null);
  const [jobLog, setJobLog] = useState("");
  const [showLog, setShowLog] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [triggering, setTriggering] = useState(false);
  const [stoppingEmergency, setStoppingEmergency] = useState(false);
  const [confirmEmergencyStop, setConfirmEmergencyStop] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState<
    "all" | "auto_video" | "completed" | "failed" | "research"
  >("all");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [state, groupList] = await Promise.all([
        getAutomationState(),
        listDestinationGroups(),
      ]);
      setConfig(state.config);
      setRuns(state.runs ?? []);
      setGroups(groupList);
      setLive(state.autoGenLive ?? null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load automation state.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Poll live auto-gen status while running
  useEffect(() => {
    if (!live?.running) return;
    const id = window.setInterval(async () => {
      try {
        const res = await getAutoGenStatus();
        setLive(res.live);
        setJobLog(res.jobLog);
        if (!res.live.running) {
          void load();
        }
      } catch {
        // Ignore transient poll error
      }
    }, 4000);
    return () => window.clearInterval(id);
  }, [live?.running, load]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 4000);
  };

  const applyPreset = (preset: (typeof PRESETS)[number]) => {
    if (!config) return;
    setConfig({
      ...config,
      preset: preset.id,
      times: preset.times,
      requireApproval: preset.requireApproval,
      autoGenDailyTarget: preset.dailyTarget,
      timezone: "Asia/Phnom_Penh",
    });
  };

  const handleSave = async () => {
    if (!config) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await saveAutomationConfig(config);
      setConfig(saved);
      showNotice("Automation & Auto-Video worker policy saved.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save automation policy.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async () => {
    if (!config) return;
    setToggling(true);
    setError(null);
    try {
      const updated = config.enabled
        ? await pauseAutomation()
        : await resumeAutomation();
      setConfig(updated);
      showNotice(
        updated.enabled
          ? "Background worker resumed."
          : "Background worker paused.",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update worker state.",
      );
    } finally {
      setToggling(false);
    }
  };

  const handleRunAutoGenNow = async () => {
    if (!config || triggering || live?.running) return;
    setTriggering(true);
    setError(null);
    try {
      const res = await runAutoGenNow({
        niche: config.autoGenNiche,
        style: config.autoGenStyle,
      });
      setLive(res.live);
      setShowLog(true);
      showNotice("Auto-Video Worker started: Research → Render MP4 → Schedule.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not start auto video generation.",
      );
    } finally {
      setTriggering(false);
    }
  };

  const handleEmergencyStop = async () => {
    setStoppingEmergency(true);
    setError(null);
    try {
      const res = await emergencyStopAutomation();
      setConfig(res.config);
      setConfirmEmergencyStop(false);
      showNotice(res.detail);
      void load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Emergency stop request failed.",
      );
    } finally {
      setStoppingEmergency(false);
    }
  };

  const filteredRuns = useMemo(() => {
    return runs.filter((r) => {
      if (historyFilter === "auto_video") return r.runType === "auto_video_gen";
      if (historyFilter === "completed") {
        return r.status === "completed" || r.status === "ok";
      }
      if (historyFilter === "failed") {
        return r.status !== "completed" && r.status !== "ok";
      }
      if (historyFilter === "research") {
        return r.runType.toLowerCase().includes("research");
      }
      return true;
    });
  }, [runs, historyFilter]);

  return (
    <div className="space-y-6">
      {/* Header & Worker Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#E5E7EB] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#5B6270]">
            <Bot className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>15s Background Worker · Auto-Gen Video &amp; Publishing (ICT)</span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[#14171F]">
            Automation &amp; Worker
            <span className="ml-2 text-sm font-normal text-[#6B7280]">
              ស្វ័យប្រវត្តិកម្មបង្កើត &amp; ផុសវីដេអូ
            </span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate("/research")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-xs font-medium text-[#14171F]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
            AI Research
            <ArrowRight className="h-3 w-3 text-[#6B7280]" />
          </button>

          {config && (
            <button
              type="button"
              disabled={toggling}
              onClick={() => void handleToggleEnabled()}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors disabled:opacity-50 ${
                config.enabled
                  ? "bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEE2E2]"
                  : "bg-[#16A34A] text-white hover:bg-[#15803D]"
              }`}
            >
              {config.enabled ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  Pause Worker
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  Resume Worker
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setConfirmEmergencyStop(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold transition-colors"
            title="Immediately halt all automated jobs and video generation"
          >
            <OctagonAlert className="h-3.5 w-3.5" />
            Emergency Stop
          </button>

          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="p-2 rounded-md border border-[#E5E7EB] bg-white hover:bg-[#F3F4F6] text-[#4B5563]"
            title="Refresh"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Feedback */}
      {error && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Live Auto-Gen Progress Banner */}
      {live && (live.running || live.step === "done" || live.step === "error") && (
        <section
          className={`rounded-lg border px-4 py-3.5 space-y-2.5 ${
            live.running
              ? "bg-[#EFF6FF] border-[#BFDBFE]"
              : live.step === "error"
                ? "bg-[#FEF2F2] border-[#FECACA]"
                : "bg-[#F0FDF4] border-[#BBF7D0]"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 text-xs">
              {live.running ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#2563EB] shrink-0" />
              ) : live.step === "error" ? (
                <XCircle className="h-4 w-4 text-[#DC2626] shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0" />
              )}
              <div>
                <span className="font-semibold text-[#14171F] capitalize">
                  Auto-Video Worker: {live.step || "running"}
                </span>
                {live.topic && (
                  <span className="ml-2 text-[#374151]">· {live.topic}</span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px]">
              {live.projectSlug && (
                <button
                  type="button"
                  onClick={() => navigate(`/projects/${live.projectSlug}`)}
                  className="font-mono text-[#1D4ED8] hover:underline"
                >
                  {live.projectSlug}
                </button>
              )}
              {jobLog && (
                <button
                  type="button"
                  onClick={() => setShowLog((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#D1D5DB] bg-white text-[#374151]"
                >
                  <Terminal className="h-3 w-3" />
                  {showLog ? "Hide Log" : "View Log"}
                </button>
              )}
            </div>
          </div>

          {live.lastError && (
            <div className="text-xs text-[#991B1B]">{live.lastError}</div>
          )}

          {showLog && jobLog && (
            <pre className="p-3 rounded-md bg-[#14171F] text-[#E5E7EB] text-[11px] font-mono max-h-48 overflow-auto whitespace-pre-wrap">
              {jobLog}
            </pre>
          )}
        </section>
      )}

      {loading || !config ? (
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-10 flex items-center justify-center gap-2 text-xs text-[#6B7280]">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading automation configuration...
        </div>
      ) : (
        <>
          {/* Live Status Summary Bar */}
          <section className="bg-white border border-[#E5E7EB] rounded-lg grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E7EB]">
            <div className="p-4">
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
                Background Worker
              </div>
              <div className="mt-1 flex items-center gap-2 text-sm font-semibold">
                <span
                  className={`h-2 w-2 rounded-full ${
                    config.enabled ? "bg-[#16A34A]" : "bg-[#D97706]"
                  }`}
                />
                <span className="text-[#14171F]">
                  {config.enabled ? "Active · 15s Loop" : "Paused"}
                </span>
              </div>
            </div>
            <div className="p-4">
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
                Auto-Generate Video
              </div>
              <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-[#14171F]">
                <Clapperboard className="h-3.5 w-3.5 text-[#2563EB]" />
                {config.autoGenEnabled
                  ? `Enabled · ${config.autoGenDailyTarget || 1}/day`
                  : "Manual Only"}
              </div>
            </div>
            <div className="p-4">
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
                Approval &amp; ICT Slots
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[#14171F]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#2563EB]" />
                <span>
                  {config.requireApproval ? "Manual Approval" : "Full Auto"} ·{" "}
                  <span className="font-mono text-xs text-[#5B6270]">
                    {config.times.join(", ")}
                  </span>
                </span>
              </div>
            </div>
          </section>

          {/* Auto-Generate Video Worker Pipeline Settings */}
          <section className="bg-white border border-[#E5E7EB] rounded-lg overflow-hidden">
            <div className="px-4 py-3.5 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Clapperboard className="h-4 w-4 text-[#2563EB]" />
                  <h2 className="text-sm font-semibold text-[#14171F]">
                    Auto-Generate Video Worker
                  </h2>
                </div>
                <p className="text-[11px] text-[#6B7280]">
                  Automatically researches a fresh Cambodia topic, renders an MP4 via your local studio agent, and queues it into the next ICT slot.
                </p>
              </div>

              <button
                type="button"
                disabled={triggering || Boolean(live?.running)}
                onClick={() => void handleRunAutoGenNow()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
              >
                {triggering || live?.running ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {live?.running ? "Generating Video..." : "Run Auto-Gen Now"}
              </button>
            </div>

            <div className="p-4 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F3F4F6]">
                <label className="inline-flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(config.autoGenEnabled)}
                    onChange={(e) =>
                      setConfig({ ...config, autoGenEnabled: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-[#D1D5DB]"
                  />
                  <span>
                    <strong className="text-[#14171F]">
                      Enable daily autonomous video generation
                    </strong>
                    <span className="block text-[11px] text-[#6B7280]">
                      Runs automatically when Background Worker is Active (respects weekday/weekend preset).
                    </span>
                  </span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer text-[#374151]">
                  <input
                    type="checkbox"
                    checked={Boolean(config.autoGenScheduleAfter)}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        autoGenScheduleAfter: e.target.checked,
                      })
                    }
                    className="rounded border-[#D1D5DB]"
                  />
                  <span>Auto-schedule rendered MP4 to next ICT slot</span>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <label className="md:col-span-6 block space-y-1">
                  <span className="text-[11px] font-medium text-[#374151]">
                    Cambodia Topic Niche
                  </span>
                  <input
                    type="text"
                    value={config.autoGenNiche || ""}
                    onChange={(e) =>
                      setConfig({ ...config, autoGenNiche: e.target.value })
                    }
                    placeholder="e.g. Khmer tech, AI tools, coding comedy & digital safety"
                    className="w-full px-3 py-2 rounded-md border border-[#D1D5DB] focus:outline-none focus:border-[#2563EB]"
                  />
                </label>

                <label className="md:col-span-3 block space-y-1">
                  <span className="text-[11px] font-medium text-[#374151]">
                    Visual Style
                  </span>
                  <select
                    value={config.autoGenStyle || "AI recommendation"}
                    onChange={(e) =>
                      setConfig({ ...config, autoGenStyle: e.target.value })
                    }
                    className="w-full px-2.5 py-2 rounded-md border border-[#D1D5DB] bg-white focus:outline-none focus:border-[#2563EB]"
                  >
                    {AUTO_GEN_STYLES.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="md:col-span-3 block space-y-1">
                  <span className="text-[11px] font-medium text-[#374151]">
                    Videos / Day &amp; Format
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={config.autoGenDailyTarget || 1}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          autoGenDailyTarget: Number(e.target.value),
                        })
                      }
                      className="px-2 py-2 rounded-md border border-[#D1D5DB] bg-white focus:outline-none focus:border-[#2563EB]"
                    >
                      <option value={1}>1 / day</option>
                      <option value={2}>2 / day</option>
                    </select>
                    <select
                      value={config.autoGenFormat || "9:16"}
                      onChange={(e) =>
                        setConfig({ ...config, autoGenFormat: e.target.value })
                      }
                      className="px-2 py-2 rounded-md border border-[#D1D5DB] bg-white focus:outline-none focus:border-[#2563EB]"
                    >
                      <option value="9:16">9:16 Reel</option>
                      <option value="16:9">16:9 Wide</option>
                    </select>
                  </div>
                </label>
              </div>
            </div>
          </section>

          {/* Cambodia Posting Presets Matrix */}
          <section className="bg-white border border-[#E5E7EB] rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#14171F]">
                  Cambodia Posting Presets
                </h2>
                <p className="text-[11px] text-[#6B7280]">
                  Select a schedule rhythm aligned with Phnom Penh peak engagement hours.
                </p>
              </div>
              <span className="text-[11px] font-mono text-[#6B7280] inline-flex items-center gap-1">
                <Clock className="h-3 w-3" />
                Asia/Phnom_Penh
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-[#E5E7EB]">
              {PRESETS.map((preset) => {
                const active = config.preset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className={`p-4 text-left transition-colors flex flex-col justify-between gap-2 ${
                      active
                        ? "bg-[#F8FAFF] ring-1 ring-inset ring-[#2563EB]"
                        : "bg-white hover:bg-[#FAFAF8]"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#14171F]">
                          {preset.label}
                        </span>
                        {active && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1D4ED8]">
                            <Check className="h-3 w-3" />
                            Selected
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#5B6270]">
                        {preset.khmer}
                      </div>
                      <p className="text-[11px] text-[#6B7280] leading-snug pt-0.5">
                        {preset.desc}
                      </p>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#374151] pt-1">
                      <span>{preset.times.join(" / ")} ICT</span>
                      <span className="text-[10px] font-sans text-[#6B7280]">
                        {preset.requireApproval ? "Approval" : "Auto"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Policy Controls Bar */}
            <div className="px-4 py-3.5 border-t border-[#E5E7EB] bg-[#FAFAF8] flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-2 text-[#14171F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.requireApproval}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        requireApproval: e.target.checked,
                      })
                    }
                    className="rounded border-[#D1D5DB]"
                  />
                  <span>Require manual approval before publishing</span>
                </label>

                <label className="inline-flex items-center gap-2">
                  <span className="text-[#5B6270]">Default Group:</span>
                  <select
                    value={config.defaultGroupId}
                    onChange={(e) =>
                      setConfig({ ...config, defaultGroupId: e.target.value })
                    }
                    className="px-2.5 py-1.5 rounded-md border border-[#D1D5DB] bg-white text-xs text-[#14171F] focus:outline-none focus:border-[#2563EB]"
                  >
                    <option value="">All Enabled Accounts</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.destinationIds.length})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-[#14171F] hover:bg-[#272B36] text-white text-xs font-semibold disabled:opacity-50 shrink-0"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                {saving ? "Saving..." : "Save Policy"}
              </button>
            </div>
          </section>

          {/* Execution History */}
          <section className="bg-white border border-[#E5E7EB] rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#14171F]">
                  Execution History
                </h2>
                <p className="text-[11px] text-[#6B7280]">
                  Auto-video runs, worker actions, and AI research logs recorded in SQLite.
                </p>
              </div>

              <div className="inline-flex rounded-md border border-[#E5E7EB] p-0.5 bg-[#F9FAFB] text-[11px]">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "auto_video", label: "Auto Video" },
                    { id: "research", label: "Research" },
                    { id: "completed", label: "Success" },
                    { id: "failed", label: "Failed" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setHistoryFilter(f.id)}
                    className={`px-2.5 py-1 rounded font-medium ${
                      historyFilter === f.id
                        ? "bg-white text-[#14171F] shadow-2xs"
                        : "text-[#6B7280] hover:text-[#14171F]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredRuns.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6B7280]">
                No automation runs match this filter yet.
              </div>
            ) : (
              <div className="divide-y divide-[#F3F4F6]">
                {filteredRuns.slice(0, 20).map((run) => {
                  const ok = run.status === "completed" || run.status === "ok";
                  return (
                    <div
                      key={run.id}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-[#FAFAF8]"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-[#F3F4F6] text-[#374151]">
                            {run.runType}
                          </span>
                          <span className="font-medium text-[#14171F] truncate">
                            {run.topic || run.campaignId || "Scheduled run"}
                          </span>
                          {run.projectSlug && (
                            <button
                              type="button"
                              onClick={() =>
                                navigate(`/projects/${run.projectSlug}`)
                              }
                              className="text-[11px] font-mono text-[#2563EB] hover:underline shrink-0"
                            >
                              {run.projectSlug}
                            </button>
                          )}
                        </div>
                        {run.errorMessage && (
                          <div className="text-[11px] text-[#B91C1C]">
                            {run.errorMessage}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-[11px] font-mono text-[#6B7280]">
                          {formatICT(run.startedAt)} ICT
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium ${
                            ok
                              ? "bg-[#F0FDF4] text-[#15803D]"
                              : "bg-[#FEF2F2] text-[#B91C1C]"
                          }`}
                        >
                          {ok ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <XCircle className="h-3 w-3" />
                          )}
                          {run.status}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {/* Emergency Stop Confirmation Modal */}
      {confirmEmergencyStop && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="emergency-stop-title"
        >
          <div className="w-full max-w-md rounded-[3px] bg-white border border-[var(--studio-border)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#FECACA] bg-[#FEF2F2] flex items-center gap-2.5">
              <OctagonAlert className="h-5 w-5 text-[#DC2626] shrink-0" />
              <div>
                <h3
                  id="emergency-stop-title"
                  className="text-sm font-semibold text-[#991B1B]"
                >
                  Trigger Emergency Stop?
                </h3>
                <p className="text-[11px] text-[#B91C1C]">
                  បញ្ឈប់ស្វ័យប្រវត្តិកម្មទាំងអស់ជាបន្ទាន់
                </p>
              </div>
            </div>

            <div className="px-5 py-4 space-y-2.5 text-xs text-[#374151]">
              <p>This will immediately:</p>
              <ul className="list-disc pl-5 space-y-1 text-[#4B5563]">
                <li>Pause the 15s background publishing worker.</li>
                <li>Disable daily autonomous video generation.</li>
                <li>Cancel any currently running local video generation job.</li>
                <li>Enforce manual approval for all future scheduled posts.</li>
              </ul>
              <p className="text-[11px] text-[#6B7280] pt-1">
                Already published posts and saved projects will not be deleted.
              </p>
            </div>

            <div className="px-5 py-3 bg-[#F9FAFB] border-t border-[#E5E7EB] flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={stoppingEmergency}
                onClick={() => setConfirmEmergencyStop(false)}
                className="px-3.5 py-1.5 rounded-md border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] text-xs font-medium text-[#374151] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={stoppingEmergency}
                onClick={() => void handleEmergencyStop()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold disabled:opacity-50"
              >
                {stoppingEmergency ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <OctagonAlert className="h-3.5 w-3.5" />
                )}
                {stoppingEmergency ? "Stopping..." : "Confirm Emergency Stop"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
