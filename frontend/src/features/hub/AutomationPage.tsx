import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  getAutomationState,
  listDestinationGroups,
  pauseAutomation,
  resumeAutomation,
  saveAutomationConfig,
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
}> = [
  {
    id: "one_per_day",
    label: "1 Video / Day",
    khmer: "១ វីដេអូ / ថ្ងៃ",
    desc: "Phnom Penh evening prime time (19:30 ICT)",
    times: ["19:30"],
    requireApproval: true,
  },
  {
    id: "two_per_day",
    label: "2 Videos / Day",
    khmer: "២ វីដេអូ / ថ្ងៃ",
    desc: "Lunch break (12:00 ICT) + evening prime (19:30 ICT)",
    times: ["12:00", "19:30"],
    requireApproval: true,
  },
  {
    id: "weekdays_only",
    label: "Weekdays Only",
    khmer: "ច័ន្ទ – សុក្រ",
    desc: "Mon–Fri consistent evening cadence",
    times: ["19:30"],
    requireApproval: true,
  },
  {
    id: "weekends_only",
    label: "Weekends Only",
    khmer: "សៅរ៍ – អាទិត្យ",
    desc: "Saturday & Sunday morning + evening slots",
    times: ["10:30", "19:30"],
    requireApproval: true,
  },
  {
    id: "manual_approval",
    label: "Manual Approval",
    khmer: "ពិនិត្យមុនផុស",
    desc: "Queue all campaigns until approved in Calendar",
    times: ["19:30"],
    requireApproval: true,
  },
  {
    id: "full_auto",
    label: "Full Auto",
    khmer: "ផុសស្វ័យប្រវត្តិពេញលេញ",
    desc: "Publish approved schedules automatically with retries",
    times: ["12:00", "19:30"],
    requireApproval: false,
  },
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
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState<
    "all" | "completed" | "failed" | "research"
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

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3500);
  };

  const applyPreset = (preset: (typeof PRESETS)[number]) => {
    if (!config) return;
    setConfig({
      ...config,
      preset: preset.id,
      times: preset.times,
      requireApproval: preset.requireApproval,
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
      showNotice("Automation policy saved.");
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
          ? "Automation worker resumed."
          : "Automation worker paused.",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update worker state.",
      );
    } finally {
      setToggling(false);
    }
  };

  const filteredRuns = useMemo(() => {
    return runs.filter((r) => {
      if (historyFilter === "completed") return r.status === "completed";
      if (historyFilter === "failed") return r.status !== "completed";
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
            <span>15s Background Worker · Asia/Phnom_Penh (ICT · UTC+7)</span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[#14171F]">
            Automation Policy
            <span className="ml-2 text-sm font-normal text-[#6B7280]">
              ស្វ័យប្រវត្តិកម្មផុសវីដេអូ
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
                Worker State
              </div>
              <div className="mt-1 flex items-center gap-2 text-sm font-semibold">
                <span
                  className={`h-2 w-2 rounded-full ${
                    config.enabled ? "bg-[#16A34A]" : "bg-[#D97706]"
                  }`}
                />
                <span className="text-[#14171F]">
                  {config.enabled ? "Active · Publishing Due Jobs" : "Paused"}
                </span>
              </div>
            </div>
            <div className="p-4">
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
                Active Time Slots (ICT)
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold font-mono text-[#14171F]">
                <Clock className="h-3.5 w-3.5 text-[#2563EB]" />
                {config.times.length > 0 ? config.times.join(" · ") : "Custom"}
              </div>
            </div>
            <div className="p-4">
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
                Approval Gate
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[#14171F]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#2563EB]" />
                {config.requireApproval
                  ? "Manual Approval Required"
                  : "Full Auto Publish"}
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
              <span className="text-[11px] font-mono text-[#6B7280]">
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
                  Background worker runs and AI research logs recorded in SQLite.
                </p>
              </div>

              <div className="inline-flex rounded-md border border-[#E5E7EB] p-0.5 bg-[#F9FAFB] text-[11px]">
                {(["all", "completed", "failed", "research"] as const).map(
                  (f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setHistoryFilter(f)}
                      className={`px-2.5 py-1 rounded capitalize font-medium ${
                        historyFilter === f
                          ? "bg-white text-[#14171F] shadow-2xs"
                          : "text-[#6B7280] hover:text-[#14171F]"
                      }`}
                    >
                      {f}
                    </button>
                  ),
                )}
              </div>
            </div>

            {filteredRuns.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6B7280]">
                No automation runs match this filter yet.
              </div>
            ) : (
              <div className="divide-y divide-[#F3F4F6]">
                {filteredRuns.slice(0, 20).map((run) => {
                  const ok = run.status === "completed";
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
    </div>
  );
};
