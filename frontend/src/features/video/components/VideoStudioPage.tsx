import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Check, Copy, Film, Play, Sparkles, Square } from "lucide-react";
import {
  VIDEO_STYLES,
  extractErrorMessage,
  type StudioConfig,
  type StudioProject,
  type VideoJob,
} from "../../../shared/types/studio";
import {
  SearchableSelect,
  type SelectOption,
} from "../../../shared/components/SearchableSelect";
import { cancelVideoJob, getVideoJob, startVideoJob } from "../services/videoService";

const FORMAT_OPTIONS: SelectOption[] = [
  { value: "9:16", label: "9:16 Shorts / Reels" },
  { value: "16:9", label: "16:9 YouTube" },
];

const DURATION_OPTIONS: SelectOption[] = [
  { value: "15-20s", label: "15–20s Fast Test" },
  { value: "45-60s", label: "45–60s Standard Reel" },
  { value: "75-90s", label: "75–90s Deep Story" },
  { value: "2-3min", label: "2–3 min YouTube" },
];

interface VideoStudioPageProps {
  config: StudioConfig | null;
  projects: StudioProject[];
  onJobDone: () => Promise<void>;
}

export const VideoStudioPage: React.FC<VideoStudioPageProps> = ({
  config,
  projects,
  onJobDone,
}) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialStyle = searchParams.get("style") || "";
  const matchedStyle = VIDEO_STYLES.find((s) => s.id === initialStyle);

  const [selectedStyleId, setSelectedStyleId] = useState(
    matchedStyle ? matchedStyle.id : "cartoon-3d-world",
  );
  const [topic, setTopic] = useState(() => searchParams.get("topic") || "");
  const [projectName, setProjectName] = useState("");
  const [script, setScript] = useState("");
  const [format, setFormat] = useState<"9:16" | "16:9">("9:16");
  const [duration, setDuration] = useState("45-60s");
  const [voice, setVoice] = useState(config?.voices[0]?.id ?? "Charon");
  const [model, setModel] = useState(config?.models[0]?.id ?? "gemini-3.8-flash-tts");
  const [job, setJob] = useState<VideoJob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedAuto, setCopiedAuto] = useState(false);
  const [copiedGuided, setCopiedGuided] = useState(false);

  const selectedStyle =
    VIDEO_STYLES.find((s) => s.id === selectedStyleId) ?? VIDEO_STYLES[8];

  const hasLocalAgents = (config?.localAgents?.length ?? 0) > 0;

  const voiceOptions = useMemo<SelectOption[]>(() => {
    return (config?.voices ?? []).map((v) => ({
      value: v.id,
      label: v.label,
      description: v.description,
    }));
  }, [config?.voices]);

  const modelOptions = useMemo<SelectOption[]>(() => {
    return (config?.models ?? []).map((m) => ({
      value: m.id,
      label: m.label,
      description: m.description,
    }));
  }, [config?.models]);

  const exampleProjects = useMemo<StudioProject[]>(() => {
    const matched: StudioProject[] = [];
    const seen = new Set<string>();

    for (const proj of projects) {
      if (proj.hasVideo && proj.styleId === selectedStyle.id && !seen.has(proj.slug)) {
        seen.add(proj.slug);
        matched.push(proj);
        if (matched.length >= 6) {
          return matched;
        }
      }
    }

    const bySlug = new Map<string, StudioProject>();
    for (const proj of projects) {
      if (proj.hasVideo) {
        bySlug.set(proj.slug, proj);
      }
    }

    for (const slug of selectedStyle.exampleProjectSlugs) {
      if (seen.has(slug)) {
        continue;
      }
      const found = bySlug.get(slug);
      if (found) {
        seen.add(slug);
        matched.push(found);
        if (matched.length >= 6) {
          return matched;
        }
      }
    }

    return matched;
  }, [projects, selectedStyle.exampleProjectSlugs, selectedStyle.id]);

  const effectiveTopic =
    topic.trim().length > 0
      ? topic.trim()
      : selectedStyle.exampleTopics[0] ?? "your Khmer topic here";

  let autoPrompt = `Use khmer-reel-video-studio in AUTO MODE, Style ${selectedStyle.number} (${selectedStyle.name}). Topic: ${effectiveTopic} (${duration}, ${format}, Voice ${voice}).`;
  if (script.trim().length > 0) {
    autoPrompt = `${autoPrompt} Script: ${script.trim()}`;
  }

  const guidedPrompt = `Use khmer-reel-video-studio, Style ${selectedStyle.number} (${selectedStyle.name}).`;

  useEffect(() => {
    if (!job || job.status !== "running") {
      return;
    }
    const timer = window.setInterval(async () => {
      try {
        const updated = await getVideoJob(job.id);
        setJob(updated);
        if (updated.status !== "running") {
          window.clearInterval(timer);
          await onJobDone();
        }
      } catch {
        window.clearInterval(timer);
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [job, onJobDone]);

  const handleStart = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!topic.trim() && !script.trim()) {
      setError("Enter a topic or Khmer script first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await startVideoJob({
        voiceStyle: config?.stylePresets[0]?.prompt ?? "",
        topic: topic.trim(),
        script: script.trim(),
        sourceBaseName: "",
        format,
        duration,
        visualStyle: `Style ${selectedStyle.number}: ${selectedStyle.name}`,
        theme: "clean",
        voice,
        model,
        agent: config?.defaultLocalAgent ?? "",
        projectName: projectName.trim(),
      });
      setJob(created);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!job) {
      return;
    }
    try {
      await cancelVideoJob(job.id);
      const updated = await getVideoJob(job.id);
      setJob(updated);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleCopyAuto = async () => {
    try {
      await navigator.clipboard.writeText(autoPrompt);
      setCopiedAuto(true);
      window.setTimeout(() => setCopiedAuto(false), 1800);
    } catch {
      setError("Clipboard copy blocked by browser.");
    }
  };

  const handleCopyGuided = async () => {
    try {
      await navigator.clipboard.writeText(guidedPrompt);
      setCopiedGuided(true);
      window.setTimeout(() => setCopiedGuided(false), 1800);
    } catch {
      setError("Clipboard copy blocked by browser.");
    }
  };

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-base font-semibold tracking-tight">Video Studio (10 Styles)</h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Pick any style, inspect real example videos, click an example topic, and copy or run a ready-made prompt.
        </p>
      </div>

      {error && (
        <div className="p-2.5 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
          {error}
        </div>
      )}

      <div className="studio-card p-3">
        <div className="text-xs font-semibold text-[#374151] mb-2">1. Choose Video Style</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          {VIDEO_STYLES.map((style) => {
            const active = style.id === selectedStyleId;
            return (
              <button
                key={style.id}
                type="button"
                onClick={() => setSelectedStyleId(style.id)}
                className={`p-2 rounded-[4px] border text-left transition-colors ${
                  active
                    ? "bg-[#EFF6FF] border-[#3B82F6]"
                    : "bg-white border-[#E5E7EB] hover:bg-[#F9FAFB]"
                }`}
              >
                <div className="flex items-center justify-between text-[10px] text-[#6B7280]">
                  <span>Style {style.number}</span>
                  <span className="truncate max-w-[110px]">{style.engine}</span>
                </div>
                <div className="text-xs font-semibold text-[#14171F] mt-0.5 truncate">
                  {style.name}
                </div>
                <div className="text-[11px] text-[#6B7280] truncate">{style.khmerLabel}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="studio-card p-3 space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2 pb-2 border-b border-[#E5E7EB]">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-[3px] bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]">
                Style #{selectedStyle.number}
              </span>
              <h3 className="text-sm font-semibold text-[#14171F]">{selectedStyle.name}</h3>
              <span className="text-xs text-[#6B7280]">{selectedStyle.khmerLabel}</span>
            </div>
            <p className="text-xs text-[#374151] mt-1">{selectedStyle.summary}</p>
            <p className="text-[11px] text-[#6B7280] mt-0.5">
              <span className="font-medium text-[#374151]">Best for:</span> {selectedStyle.bestFor}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="px-1.5 py-0.5 text-[10px] font-medium rounded-[3px] bg-[#F3F4F6] text-[#374151] border border-[#E5E7EB]">
              {selectedStyle.engine}
            </span>
            <span className="px-1.5 py-0.5 text-[10px] font-medium rounded-[3px] bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]">
              {selectedStyle.speedHint}
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#374151]">
            <Sparkles className="h-3.5 w-3.5 text-[#3B82F6]" />
            <span>Example Topics (Click to Fill)</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {selectedStyle.exampleTopics.map((exampleTopic) => {
              const isSelectedTopic = topic.trim() === exampleTopic;
              return (
                <button
                  key={exampleTopic}
                  type="button"
                  onClick={() => setTopic(exampleTopic)}
                  className={`px-2 py-1 text-xs rounded-[4px] border text-left transition-colors ${
                    isSelectedTopic
                      ? "bg-[#EFF6FF] border-[#3B82F6] text-[#1D4ED8] font-medium"
                      : "bg-[#F9FAFB] border-[#E5E7EB] text-[#374151] hover:bg-[#F3F4F6]"
                  }`}
                >
                  {exampleTopic}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-[#374151]">Real Example Videos</div>
          {exampleProjects.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {exampleProjects.map((proj) => (
                <button
                  key={proj.slug}
                  type="button"
                  onClick={() => navigate(`/projects/${proj.slug}`)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-[4px] border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] transition-colors"
                >
                  <Film className="h-3.5 w-3.5 shrink-0" />
                  <span>{proj.slug}</span>
                  <span className="inline-flex items-center gap-0.5 text-[11px] text-[#2563EB] ml-0.5">
                    Watch Example <ArrowRight className="h-3 w-3" />
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-[4px] px-2.5 py-1.5">
              No rendered example yet — copy the prompt below to create your first one.
            </p>
          )}
        </div>
      </div>

      <form
        onSubmit={handleStart}
        className="studio-card p-3 space-y-2.5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-[#374151]">Topic (Khmer or English)</span>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="ឧ. កែតែ ១ បន្ទាត់ទេ តែ Server ដាច់ទាំងអស់"
              className="mt-1 w-full px-2.5 py-1.5 text-xs rounded-md border border-[#D8DCE6] focus:outline-none focus:border-[#3B82F6]"
            />
          </label>

          <SearchableSelect
            label="Format"
            options={FORMAT_OPTIONS}
            value={format}
            onChange={(val) => setFormat(val as "9:16" | "16:9")}
            searchPlaceholder="Search format..."
          />

          <SearchableSelect
            label="Duration"
            options={DURATION_OPTIONS}
            value={duration}
            onChange={setDuration}
            searchPlaceholder="Search duration..."
          />

          <label className="block">
            <span className="text-xs font-medium text-[#374151]">Project Slug (optional)</span>
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="my-video-slug"
              className="mt-1 w-full px-2.5 py-1.5 text-xs rounded-md border border-[#D8DCE6]"
            />
          </label>

          <SearchableSelect
            label="Voice"
            options={voiceOptions}
            value={voice}
            onChange={setVoice}
            searchPlaceholder="Search voices..."
          />

          <SearchableSelect
            label="TTS Model"
            options={modelOptions}
            value={model}
            onChange={setModel}
            searchPlaceholder="Search models..."
            className="sm:col-span-2"
          />
        </div>

        <label className="block">
          <span className="text-xs font-medium text-[#374151]">Optional Draft Script</span>
          <textarea
            rows={2}
            value={script}
            onChange={(e) => setScript(e.target.value)}
            placeholder="Leave empty to let the skill write the spoken Khmer script automatically..."
            className="mt-1 w-full px-2.5 py-1.5 text-xs rounded-md border border-[#D8DCE6]"
          />
        </label>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          <div className="p-2.5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] flex flex-col justify-between gap-2">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-semibold text-[#14171F]">
                  AUTO MODE Prompt (Zero Manual Steps)
                </span>
                <button
                  type="button"
                  onClick={handleCopyAuto}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-[#D8DCE6] bg-white hover:bg-[#F3F4F6] shrink-0"
                >
                  {copiedAuto ? (
                    <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedAuto ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="p-2 rounded-[4px] bg-white border border-[#E5E7EB] text-[11px] font-mono text-[#374151] break-words">
                {autoPrompt}
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] flex flex-col justify-between gap-2">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-semibold text-[#14171F]">
                  Guided Mode Prompt (Let AI Suggest Topics First)
                </span>
                <button
                  type="button"
                  onClick={handleCopyGuided}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-[#D8DCE6] bg-white hover:bg-[#F3F4F6] shrink-0"
                >
                  {copiedGuided ? (
                    <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedGuided ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="p-2 rounded-[4px] bg-white border border-[#E5E7EB] text-[11px] font-mono text-[#374151] break-words">
                {guidedPrompt}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {job?.status === "running" && (
            <button
              type="button"
              onClick={handleCancel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[4px] border border-[#FCA5A5] text-[#DC2626] bg-[#FEF2F2]"
            >
              <Square className="h-3.5 w-3.5" /> Cancel Job
            </button>
          )}
          <button
            type="submit"
            disabled={busy || !hasLocalAgents}
            title={
              hasLocalAgents
                ? "Run via local studio agent"
                : "No local agent registered on :8787 — copy AUTO MODE prompt instead"
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-[4px] bg-[#3B82F6] text-white hover:bg-[#2563EB] disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {busy ? "Starting..." : "Run Auto Video Job"}
          </button>
        </div>
      </form>

      {job && (
        <div className="studio-card p-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold">
              Job #{job.id} · {job.status.toUpperCase()}
            </span>
            <span className="text-[#6B7280]">{job.projectDir}</span>
          </div>
          {job.error && (
            <div className="text-xs text-[#DC2626]">{job.error}</div>
          )}
          <pre className="p-2.5 rounded-[4px] bg-[#0F1115] text-[#E5E7EB] text-xs overflow-auto max-h-60">
            {job.log || "Waiting for output..."}
          </pre>
        </div>
      )}
    </div>
  );
};
