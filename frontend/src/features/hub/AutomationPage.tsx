import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bot,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Wand2,
} from "lucide-react";
import { extractErrorMessage } from "../../shared/types/studio";
import {
  getAutomationState,
  listDestinationGroups,
  pauseAutomation,
  researchCambodiaTopics,
  resumeAutomation,
  saveAutomationConfig,
  type AutomationConfig,
  type AutomationRun,
  type DestinationGroup,
  type ResearchTopicIdea,
} from "./api";

const CAMBODIA_PRESETS: Array<{
  id: AutomationConfig["preset"];
  title: string;
  khmer: string;
  desc: string;
  defaultTimes: string[];
}> = [
  {
    id: "one_per_day",
    title: "1 Video / Day",
    khmer: "១ វីដេអូ / ថ្ងៃ",
    desc: "Phnom Penh evening peak at 7:30 PM ICT",
    defaultTimes: ["19:30"],
  },
  {
    id: "two_per_day",
    title: "2 Videos / Day",
    khmer: "២ វីដេអូ / ថ្ងៃ",
    desc: "Lunch break (12:00 PM) + Evening peak (7:30 PM ICT)",
    defaultTimes: ["12:00", "19:30"],
  },
  {
    id: "weekdays_only",
    title: "Weekdays Only",
    khmer: "ច័ន្ទ – សុក្រ",
    desc: "Mon–Fri at 7:30 PM ICT for students & office workers",
    defaultTimes: ["19:30"],
  },
  {
    id: "weekends_only",
    title: "Weekends Only",
    khmer: "សៅរ៍ – អាទិត្យ",
    desc: "Sat–Sun at 11:00 AM & 8:00 PM ICT",
    defaultTimes: ["11:00", "20:00"],
  },
  {
    id: "manual_approval",
    title: "Manual Approval Mode",
    khmer: "ពិនិត្យមុនផុស",
    desc: "AI prepares & queues posts; nothing publishes until you approve",
    defaultTimes: ["19:30"],
  },
  {
    id: "full_auto",
    title: "Full Auto Publishing",
    khmer: "ផុសស្វ័យប្រវត្តិ ១០០%",
    desc: "Authorized automatic publishing across your selected destination group",
    defaultTimes: ["19:30"],
  },
];

export const AutomationPage: React.FC = () => {
  const navigate = useNavigate();
  const [config, setConfig] = useState<AutomationConfig>({
    preset: "one_per_day",
    enabled: false,
    requireApproval: true,
    timezone: "Asia/Phnom_Penh",
    times: ["19:30"],
    defaultGroupId: "",
    defaultDestinationIds: [],
  });
  const [runs, setRuns] = useState<AutomationRun[]>([]);
  const [groups, setGroups] = useState<DestinationGroup[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // Autonomous Cambodia Topic Research Agent
  const [niche, setNiche] = useState(
    "Tech, AI Tools, Coding Comedy & Digital Skills in Phnom Penh, Cambodia",
  );
  const [researching, setResearching] = useState(false);
  const [ideas, setIdeas] = useState<ResearchTopicIdea[]>([]);
  const [researchSource, setResearchSource] = useState<string>("");

  const load = useCallback(async () => {
    try {
      const [state, g] = await Promise.all([
        getAutomationState(),
        listDestinationGroups(),
      ]);
      setConfig(state.config);
      setRuns(state.runs);
      setGroups(g);
    } catch (err) {
      setErrMsg(extractErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const applyPreset = async (preset: (typeof CAMBODIA_PRESETS)[number]) => {
    setSaving(true);
    setErrMsg(null);
    setMsg(null);
    const next: AutomationConfig = {
      ...config,
      preset: preset.id,
      times: preset.defaultTimes,
      requireApproval:
        preset.id === "full_auto"
          ? false
          : preset.id === "manual_approval"
            ? true
            : config.requireApproval,
      enabled: preset.id === "full_auto" ? true : config.enabled,
    };
    try {
      const saved = await saveAutomationConfig(next);
      setConfig(saved);
      setMsg(`Applied Cambodia preset: ${preset.title} (Asia/Phnom_Penh).`);
      void load();
    } catch (err) {
      setErrMsg(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRunning = async () => {
    setSaving(true);
    try {
      const saved = config.enabled
        ? await pauseAutomation()
        : await resumeAutomation();
      setConfig(saved);
      setMsg(saved.enabled ? "Automation resumed." : "Automation paused.");
      void load();
    } catch (err) {
      setErrMsg(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDetails = async () => {
    setSaving(true);
    try {
      const saved = await saveAutomationConfig(config);
      setConfig(saved);
      setMsg("Saved automation settings.");
      void load();
    } catch (err) {
      setErrMsg(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleRunResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setResearching(true);
    setErrMsg(null);
    try {
      const res = await researchCambodiaTopics(niche);
      setIdeas(res.ideas);
      setResearchSource(res.source);
      void load();
    } catch (err) {
      setErrMsg(extractErrorMessage(err));
    } finally {
      setResearching(false);
    }
  };

  return (
    <div className="space-y-3 max-w-6xl">
      {/* Header + Pause / Resume */}
      <div className="bg-white border border-[#E5E7EB] rounded-[4px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-[#3B82F6]" />
          <div>
            <h1 className="text-sm font-semibold text-[#14171F] leading-tight">
              Cambodia Automation & AI Topic Research
              <span className="ml-1.5 text-xs font-normal text-[#525866]">
                · ប្រព័ន្ធស្វ័យប្រវត្តិ (Asia/Phnom_Penh)
              </span>
            </h1>
            <p className="text-[11px] text-[#6B7280]">
              1-click posting presets, approval policy, and autonomous Khmer content topic research.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleToggleRunning()}
          disabled={saving}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-xs font-semibold text-white ${
            config.enabled
              ? "bg-[#D97706] hover:bg-[#B45309]"
              : "bg-[#16A34A] hover:bg-[#15803D]"
          }`}
        >
          {config.enabled ? (
            <>
              <Pause className="h-3.5 w-3.5" /> Pause Automation
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5" /> Resume Automation
            </>
          )}
        </button>
      </div>

      {errMsg && (
        <div className="p-2.5 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
          {errMsg}
        </div>
      )}
      {msg && (
        <div className="p-2.5 rounded-[4px] bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {msg}
        </div>
      )}

      {/* 6 One-Click Cambodia Presets */}
      <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-[#14171F]">
            One-Click Cambodia Posting Presets (ICT · UTC+7)
          </h2>
          <span
            className={`text-[11px] font-medium px-2 py-0.5 rounded-[3px] ${
              config.enabled
                ? "bg-[#F0FDF4] text-[#15803D]"
                : "bg-[#F3F4F6] text-[#4B5563]"
            }`}
          >
            Status: {config.enabled ? "ACTIVE" : "PAUSED"} ·{" "}
            {config.requireApproval ? "Manual Approval Required" : "Auto-Publish Authorized"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {CAMBODIA_PRESETS.map((p) => {
            const active = config.preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                disabled={saving}
                onClick={() => void applyPreset(p)}
                className={`text-left p-3 rounded-[4px] border transition-colors ${
                  active
                    ? "bg-[#EFF6FF] border-[#3B82F6]"
                    : "bg-[#F9FAFB] border-[#E5E7EB] hover:bg-white"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-[#14171F]">{p.title}</span>
                  <span className="text-[10px] text-[#525866]">{p.khmer}</span>
                </div>
                <p className="text-[11px] text-[#6B7280] mt-1">{p.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Fine-tune approval & default destination group */}
        <div className="pt-2 border-t border-[#F3F4F6] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-[#374151] cursor-pointer">
              <input
                type="checkbox"
                checked={config.requireApproval}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, requireApproval: e.target.checked }))
                }
              />
              Require manual approval before publishing
            </label>

            <label className="inline-flex items-center gap-1.5 text-[#374151]">
              <span>Default Group:</span>
              <select
                value={config.defaultGroupId}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, defaultGroupId: e.target.value }))
                }
                className="px-2 py-1 rounded-[4px] border border-[#D1D5DB] bg-white text-xs"
              >
                <option value="">All Enabled Destinations</option>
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
            onClick={() => void handleSaveDetails()}
            disabled={saving}
            className="px-3 py-1 rounded-[4px] bg-[#14171F] text-white text-xs font-medium"
          >
            Save Policy
          </button>
        </div>
      </div>

      {/* Autonomous AI Cambodia Topic Research */}
      <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#3B82F6]" />
            <div>
              <h2 className="text-xs font-semibold text-[#14171F]">
                AI Cambodia Topic Research Agent
                <span className="ml-1.5 font-normal text-[#6B7280]">
                  · ស្វែងរកប្រធានបទល្បីៗនៅកម្ពុជា
                </span>
              </h2>
              <p className="text-[11px] text-[#6B7280]">
                Generates Khmer-first hooks, optimal Phnom Penh slots, and sends directly to Video Studio.
              </p>
            </div>
          </div>
          {researchSource && (
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-[3px] bg-[#F3F4F6] text-[#4B5563]">
              Engine: {researchSource}
            </span>
          )}
        </div>

        <form onSubmit={(e) => void handleRunResearch(e)} className="flex flex-wrap gap-2">
          <input
            type="text"
            value={niche}
            onChange={(e) => setNiche(e.target.value)}
            placeholder="Cambodia niche (e.g. Tech, AI, Coding, Business, Study Tips)..."
            className="flex-1 min-w-[240px] px-2.5 py-1.5 rounded-[4px] border border-[#D1D5DB] text-xs"
          />
          <button
            type="submit"
            disabled={researching}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[4px] bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-medium disabled:opacity-50"
          >
            {researching ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Search className="h-3.5 w-3.5" />
            )}
            {researching ? "Researching..." : "Research Cambodia Topics"}
          </button>
        </form>

        {ideas.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {ideas.map((idea, idx) => (
              <div
                key={idx}
                className="p-3 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-[3px] bg-[#EFF6FF] text-[#1D4ED8]">
                    {idea.category}
                  </span>
                  <span className="text-[10px] font-mono text-[#525866]">
                    {idea.recommendedSlot} · {idea.suggestedStyle}
                  </span>
                </div>
                <h3 className="text-xs font-semibold text-[#14171F]">
                  {idea.titleKhmer}
                </h3>
                <p className="text-[11px] text-[#374151]">
                  <strong>Hook:</strong> {idea.hookKhmer}
                </p>
                <p className="text-[11px] text-[#6B7280]">{idea.whyCambodia}</p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      navigate("/video", {
                        state: {
                          prefillTopic: `${idea.titleKhmer}\nHook: ${idea.hookKhmer}`,
                          prefillStyle: idea.suggestedStyle,
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-white border border-[#BFDBFE] text-[#1D4ED8] hover:bg-[#EFF6FF] text-[11px] font-medium"
                  >
                    <Wand2 className="h-3 w-3" />
                    Send to Video Studio
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Execution History */}
      <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-3.5 space-y-2">
        <h2 className="text-xs font-semibold text-[#14171F]">
          Automation Execution History ({runs.length})
        </h2>
        {runs.length === 0 ? (
          <p className="text-xs text-[#6B7280] py-4 text-center">
            No automation runs logged yet.
          </p>
        ) : (
          <div className="divide-y divide-[#F3F4F6] max-h-[260px] overflow-y-auto">
            {runs.map((r) => (
              <div
                key={r.id}
                className="py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-[3px] bg-[#F3F4F6] text-[#374151] mr-2">
                    {r.runType}
                  </span>
                  <span className="text-[#14171F]">{r.topic}</span>
                </div>
                <span className="text-[10px] font-mono text-[#6B7280] shrink-0 inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {new Date(r.startedAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
