import React, { useEffect, useState } from "react";
import { Check, Copy, Play, Square } from "lucide-react";
import {
  VIDEO_STYLES,
  extractErrorMessage,
  type StudioConfig,
  type VideoJob,
} from "../../../shared/types/studio";
import { cancelVideoJob, getVideoJob, startVideoJob } from "../services/videoService";

interface VideoStudioPageProps {
  config: StudioConfig | null;
  onJobDone: () => Promise<void>;
}

export const VideoStudioPage: React.FC<VideoStudioPageProps> = ({
  config,
  onJobDone,
}) => {
  const [selectedStyleId, setSelectedStyleId] = useState("cartoon-3d-world");
  const [topic, setTopic] = useState("");
  const [projectName, setProjectName] = useState("");
  const [script, setScript] = useState("");
  const [format, setFormat] = useState<"9:16" | "16:9">("9:16");
  const [duration, setDuration] = useState("45-60s");
  const [voice, setVoice] = useState(config?.voices[0]?.id ?? "Charon");
  const [model, setModel] = useState(config?.models[0]?.id ?? "gemini-3.8-flash-tts");
  const [job, setJob] = useState<VideoJob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const selectedStyle =
    VIDEO_STYLES.find((s) => s.id === selectedStyleId) ?? VIDEO_STYLES[8];

  const hasLocalAgents = (config?.localAgents?.length ?? 0) > 0;

  const autoPrompt = `Use khmer-reel-video-studio in AUTO MODE, Style ${selectedStyle.number} (${selectedStyle.name}). Topic: ${
    topic.trim() || "your Khmer topic here"
  } (${duration}, ${format}, Voice ${voice}).`;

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

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(autoPrompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Clipboard copy blocked by browser.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Video Studio (10 Styles)</h2>
        <p className="text-sm text-[#6B7280] mt-0.5">
          Pick any style (including Style 9 Three.js + Remotion and Style 10 ModernGL 3D) and launch auto production.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
          {error}
        </div>
      )}

      <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-4">
        <div className="text-xs font-semibold text-[#374151] mb-3">1. Choose Video Style</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {VIDEO_STYLES.map((style) => {
            const active = style.id === selectedStyleId;
            return (
              <button
                key={style.id}
                type="button"
                onClick={() => setSelectedStyleId(style.id)}
                className={`p-3 rounded-[4px] border text-left transition-colors ${
                  active
                    ? "bg-[#EFF6FF] border-[#3B82F6]"
                    : "bg-white border-[#E5E7EB] hover:bg-[#F9FAFB]"
                }`}
              >
                <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
                  <span>Style {style.number}</span>
                  <span className="truncate max-w-[110px]">{style.engine}</span>
                </div>
                <div className="text-xs font-semibold text-[#14171F] mt-1">{style.name}</div>
                <div className="text-[11px] text-[#6B7280] mt-0.5">{style.khmerLabel}</div>
              </button>
            );
          })}
        </div>
      </div>

      <form
        onSubmit={handleStart}
        className="bg-white border border-[#E5E7EB] rounded-[4px] p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-[#374151]">Topic (Khmer or English)</span>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="ឧ. កែតែ ១ បន្ទាត់ទេ តែ Server ដាច់ទាំងអស់"
              className="mt-1 w-full px-3 py-2 text-sm rounded-[4px] border border-[#D1D5DB] focus:outline-none focus:border-[#3B82F6]"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[#374151]">Format</span>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as "9:16" | "16:9")}
              className="mt-1 w-full px-3 py-2 text-sm rounded-[4px] border border-[#D1D5DB] bg-white"
            >
              <option value="9:16">9:16 Shorts / Reels</option>
              <option value="16:9">16:9 YouTube</option>
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[#374151]">Duration</span>
            <select
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm rounded-[4px] border border-[#D1D5DB] bg-white"
            >
              <option value="15-20s">15–20s Fast Test</option>
              <option value="45-60s">45–60s Standard Reel</option>
              <option value="75-90s">75–90s Deep Story</option>
              <option value="2-3min">2–3 min YouTube</option>
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[#374151]">Project Slug (optional)</span>
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="my-video-slug"
              className="mt-1 w-full px-3 py-2 text-sm rounded-[4px] border border-[#D1D5DB]"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[#374151]">Voice</span>
            <select
              value={voice}
              onChange={(e) => setVoice(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm rounded-[4px] border border-[#D1D5DB] bg-white"
            >
              {(config?.voices ?? []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-[#374151]">TTS Model</span>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm rounded-[4px] border border-[#D1D5DB] bg-white"
            >
              {(config?.models ?? []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block">
          <span className="text-xs font-medium text-[#374151]">Optional Draft Script</span>
          <textarea
            rows={3}
            value={script}
            onChange={(e) => setScript(e.target.value)}
            placeholder="Leave empty to let the skill write the spoken Khmer script automatically..."
            className="mt-1 w-full px-3 py-2 text-sm rounded-[4px] border border-[#D1D5DB]"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={handleCopyPrompt}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-[4px] border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#16A34A]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied AUTO Prompt" : "Copy AUTO MODE Prompt"}
          </button>

          <div className="flex items-center gap-2">
            {job?.status === "running" && (
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-[4px] border border-[#FCA5A5] text-[#DC2626] bg-[#FEF2F2]"
              >
                <Square className="h-3.5 w-3.5" /> Cancel Job
              </button>
            )}
            <button
              type="submit"
              disabled={busy || !hasLocalAgents}
              title={hasLocalAgents ? "Run via local studio agent" : "No local agent registered on :8787 — copy AUTO MODE prompt instead"}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-[4px] bg-[#3B82F6] text-white hover:bg-[#2563EB] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {busy ? "Starting..." : "Run Auto Video Job"}
            </button>
          </div>
        </div>

        <div className="p-3 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] text-xs font-mono text-[#374151] break-words">
          {autoPrompt}
        </div>
      </form>

      {job && (
        <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold">
              Job #{job.id} · {job.status.toUpperCase()}
            </span>
            <span className="text-[#6B7280]">{job.projectDir}</span>
          </div>
          {job.error && (
            <div className="text-xs text-[#DC2626]">{job.error}</div>
          )}
          <pre className="p-3 rounded-[4px] bg-[#0F1115] text-[#E5E7EB] text-xs overflow-auto max-h-64">
            {job.log || "Waiting for output..."}
          </pre>
        </div>
      )}
    </div>
  );
};
