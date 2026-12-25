import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Check,
  Copy,
  Film,
  Play,
  Search,
  Sparkles,
  Square,
} from "lucide-react";
import {
  VIDEO_STYLES,
  extractErrorMessage,
  type StudioConfig,
  type StudioProject,
  type VideoJob,
  type VideoStyleCategory,
  type VideoStyleOption,
} from "../../../shared/types/studio";
import {
  SearchableSelect,
  type SelectOption,
} from "../../../shared/components/SearchableSelect";
import {
  cancelVideoJob,
  getVideoJob,
  startVideoJob,
} from "../services/videoService";

const FORMAT_OPTIONS: SelectOption[] = [
  { value: "9:16", label: "9:16 Shorts / Reels" },
  { value: "16:9", label: "16:9 YouTube Long" },
];

const DURATION_OPTIONS: SelectOption[] = [
  { value: "15-20s", label: "15–20s Fast Loop" },
  { value: "30-45s", label: "30–45s Punchy Reel" },
  { value: "45-60s", label: "45–60s Standard Reel" },
  { value: "75-90s", label: "75–90s Deep Story" },
  { value: "5-10min", label: "5–10 min YouTube" },
  { value: "20-60min", label: "20–60+ min Full Book" },
];

type CategoryFilter = "all" | VideoStyleCategory;

const CATEGORY_TABS: { id: CategoryFilter; label: string }[] = [
  { id: "all", label: "ទាំងអស់" },
  { id: "reels", label: "Reels (9A–9H)" },
  { id: "youtube", label: "YouTube វែង (11A–11N)" },
  { id: "classic", label: "Classic & Voice" },
];

interface VideoStudioPageProps {
  config: StudioConfig | null;
  projects: StudioProject[];
  onJobDone: () => Promise<void>;
}

function resolveExampleProjects(
  style: VideoStyleOption,
  projects: StudioProject[],
): StudioProject[] {
  const matched: StudioProject[] = [];
  const seen = new Set<string>();

  for (const proj of projects) {
    if (proj.hasVideo && proj.styleId === style.id && !seen.has(proj.slug)) {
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

  for (const slug of style.exampleProjectSlugs) {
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
}

export const VideoStudioPage: React.FC<VideoStudioPageProps> = ({
  config,
  projects,
  onJobDone,
}) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialStyleParam = searchParams.get("style") || "";
  const matchedStyle = VIDEO_STYLES.find(
    (s) =>
      s.id === initialStyleParam ||
      s.code.toLowerCase() === initialStyleParam.toLowerCase(),
  );

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStyleId, setSelectedStyleId] = useState(
    matchedStyle ? matchedStyle.id : VIDEO_STYLES[0].id,
  );
  const [activeExampleSlug, setActiveExampleSlug] = useState<string>("");
  const [topic, setTopic] = useState(() => searchParams.get("topic") || "");
  const [projectName, setProjectName] = useState("");
  const [script, setScript] = useState("");
  const [format, setFormat] = useState<"9:16" | "16:9">(
    matchedStyle ? matchedStyle.defaultFormat : VIDEO_STYLES[0].defaultFormat,
  );
  const [duration, setDuration] = useState(
    matchedStyle ? matchedStyle.defaultDuration : VIDEO_STYLES[0].defaultDuration,
  );
  const [voice, setVoice] = useState(config?.voices[0]?.id ?? "Charon");
  const [model, setModel] = useState(
    config?.models[0]?.id ?? "gemini-3.8-flash-tts",
  );
  const [job, setJob] = useState<VideoJob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedAuto, setCopiedAuto] = useState(false);
  const [copiedGuided, setCopiedGuided] = useState(false);

  const selectedStyle =
    VIDEO_STYLES.find((s) => s.id === selectedStyleId) ?? VIDEO_STYLES[0];

  const hasLocalAgents = (config?.localAgents?.length ?? 0) > 0;

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: VIDEO_STYLES.length,
      reels: 0,
      youtube: 0,
      classic: 0,
    };
    for (const s of VIDEO_STYLES) {
      counts[s.category] += 1;
    }
    return counts;
  }, []);

  const examplesByStyleId = useMemo(() => {
    const map = new Map<string, StudioProject[]>();
    for (const s of VIDEO_STYLES) {
      map.set(s.id, resolveExampleProjects(s, projects));
    }
    return map;
  }, [projects]);

  const filteredStyles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return VIDEO_STYLES.filter((s) => {
      if (categoryFilter !== "all" && s.category !== categoryFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      const haystack = `${s.code} ${s.name} ${s.khmerLabel} ${s.khmerSummary} ${s.khmerBestFor} ${s.engine}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [categoryFilter, searchQuery]);

  const exampleProjects = useMemo<StudioProject[]>(() => {
    return examplesByStyleId.get(selectedStyle.id) ?? [];
  }, [examplesByStyleId, selectedStyle.id]);

  const activeExample = useMemo<StudioProject | null>(() => {
    if (exampleProjects.length === 0) {
      return null;
    }
    const found = exampleProjects.find((p) => p.slug === activeExampleSlug);
    return found ?? exampleProjects[0];
  }, [activeExampleSlug, exampleProjects]);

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

  const handleSelectStyle = (style: VideoStyleOption) => {
    setSelectedStyleId(style.id);
    setFormat(style.defaultFormat);
    setDuration(style.defaultDuration);
    const list = examplesByStyleId.get(style.id) ?? [];
    setActiveExampleSlug(list[0]?.slug ?? "");
  };

  const effectiveTopic =
    topic.trim().length > 0
      ? topic.trim()
      : selectedStyle.exampleTopics[0] ?? "ប្រធានបទរបស់អ្នក";

  let autoPrompt = `ប្រើ khmer-video-studio (Style ${selectedStyle.code}: ${selectedStyle.name}, ${format}, ${duration}, Voice ${voice}) អំពី៖ ${effectiveTopic}`;
  if (selectedStyle.code === "11M") {
    autoPrompt = `ប្រើ khmer-video-studio (Style 11M, 16:9, ${duration}, Voice ${voice}) អានសៀវភៅពេញ៖ ${effectiveTopic}`;
  } else if (selectedStyle.code === "11N") {
    autoPrompt = `ប្រើ khmer-summary-video (${duration}, Voice ${voice}) សង្ខេបសៀវភៅ/ប្រភព៖ ${effectiveTopic}`;
  }
  if (script.trim().length > 0) {
    autoPrompt = `${autoPrompt}\nScript: ${script.trim()}`;
  }

  const guidedPrompt =
    selectedStyle.code === "11N"
      ? `ប្រើ khmer-summary-video`
      : `ប្រើ khmer-video-studio (Style ${selectedStyle.code}: ${selectedStyle.name}, ${format})`;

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
      setError("សូមបញ្ចូលប្រធានបទ ឬ Script ជាមុនសិន។");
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
        visualStyle: `Style ${selectedStyle.code}: ${selectedStyle.name}`,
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
    <div
      className="space-y-3"
      style={{ fontFamily: "'Kantumruy Pro', 'Inter', sans-serif" }}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-[var(--studio-ink)]">
            Video Studio
          </h2>
          <p className="text-xs text-[var(--studio-muted)] mt-0.5">
            ជ្រើសរើស Style ({VIDEO_STYLES.length}) មើលការពន្យល់ខ្មែរ និងវីដេអូគំរូ រួច Copy Prompt ឬ Run។
          </p>
        </div>
      </div>

      {error && (
        <div className="p-2.5 rounded-[3px] bg-[var(--studio-danger-bg)] border border-[var(--studio-danger-border)] text-xs text-[var(--studio-danger-ink)]">
          {error}
        </div>
      )}

      <div className="studio-card p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {CATEGORY_TABS.map((tab) => {
              const active = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-[3px] border transition-colors ${
                    active
                      ? "bg-[var(--studio-primary)] text-white border-[var(--studio-primary)]"
                      : "bg-white text-[var(--studio-secondary)] border-[var(--studio-border)] hover:bg-[var(--studio-surface-subtle)]"
                  }`}
                >
                  {tab.label}{" "}
                  <span className={active ? "opacity-75" : "text-[var(--studio-muted)]"}>
                    {categoryCounts[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-60">
            <Search className="h-3.5 w-3.5 text-[var(--studio-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ស្វែងរក Style (9A, 11N, សៀវភៅ)..."
              className="w-full pl-8 pr-2.5 py-1 text-xs rounded-[3px] border border-[var(--studio-border)] bg-white focus:outline-none focus:border-[var(--studio-primary)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5 max-h-[300px] overflow-y-auto pr-0.5">
          {filteredStyles.map((style) => {
            const active = style.id === selectedStyleId;
            const styleExamples = examplesByStyleId.get(style.id) ?? [];
            return (
              <button
                key={style.id}
                type="button"
                onClick={() => handleSelectStyle(style)}
                className={`p-2 rounded-[3px] border text-left transition-colors ${
                  active
                    ? "bg-[var(--studio-indigo-soft)] border-[var(--studio-primary)]"
                    : "bg-white border-[var(--studio-border)] hover:bg-[var(--studio-surface-subtle)]"
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: style.accentColor }}
                    />
                    <span className="text-[11px] font-semibold text-[var(--studio-ink)]">
                      {style.code}
                    </span>
                    <span className="text-[10px] text-[var(--studio-muted)]">
                      {style.defaultFormat}
                    </span>
                  </div>
                  {styleExamples.length > 0 && (
                    <span className="text-[10px] font-medium text-[var(--studio-success-ink)] shrink-0">
                      ● គំរូ
                    </span>
                  )}
                </div>
                <div className="text-xs font-medium text-[var(--studio-ink)] truncate mt-1">
                  {style.khmerLabel}
                </div>
                <p className="text-[11px] text-[var(--studio-muted)] truncate mt-0.5">
                  {style.name}
                </p>
              </button>
            );
          })}
          {filteredStyles.length === 0 && (
            <div className="col-span-full py-6 text-center text-xs text-[var(--studio-muted)]">
              រកមិនឃើញ Style «{searchQuery}» ទេ។
            </div>
          )}
        </div>
      </div>

      <div className="studio-card p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 space-y-3">
          <div className="space-y-1.5 pb-2.5 border-b border-[var(--studio-border)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 text-[11px] font-semibold rounded-[3px] bg-[var(--studio-indigo-soft)] text-[var(--studio-indigo-ink)] border border-[var(--studio-indigo-border)]">
                  Style {selectedStyle.code}
                </span>
                <h3 className="text-sm font-semibold text-[var(--studio-ink)]">
                  {selectedStyle.khmerLabel}
                </h3>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--studio-muted)]">
                <span>{selectedStyle.defaultFormat}</span>
                <span>·</span>
                <span>{selectedStyle.engine}</span>
                <span>·</span>
                <span>{selectedStyle.speedHint}</span>
              </div>
            </div>

            <p className="text-xs text-[var(--studio-secondary)] leading-relaxed pt-1">
              {selectedStyle.khmerSummary}
            </p>
            <p className="text-[11px] text-[var(--studio-muted)]">
              <span className="font-medium text-[var(--studio-ink)]">
                ស័ក្តិសមសម្រាប់៖{" "}
              </span>
              {selectedStyle.khmerBestFor}
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--studio-secondary)]">
              <Sparkles className="h-3.5 w-3.5 text-[var(--studio-primary)]" />
              <span>ប្រធានបទគំរូ (ចុចដើម្បីបំពេញ)</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {selectedStyle.exampleTopics.map((exampleTopic) => {
                const isSelectedTopic = topic.trim() === exampleTopic;
                return (
                  <button
                    key={exampleTopic}
                    type="button"
                    onClick={() => setTopic(exampleTopic)}
                    className={`px-2.5 py-1 text-xs rounded-[3px] border text-left transition-colors ${
                      isSelectedTopic
                        ? "bg-[var(--studio-indigo-soft)] border-[var(--studio-primary)] text-[var(--studio-indigo-ink)] font-medium"
                        : "bg-[var(--studio-surface-subtle)] border-[var(--studio-border)] text-[var(--studio-secondary)] hover:bg-white"
                    }`}
                  >
                    {exampleTopic}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--studio-secondary)]">
              <Film className="h-3.5 w-3.5 text-[var(--studio-primary)]" />
              <span>វីដេអូគំរូ</span>
            </div>
            {activeExample && (
              <button
                type="button"
                onClick={() => navigate(`/projects/${activeExample.slug}`)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--studio-primary)] hover:underline"
              >
                បើក Project <ArrowRight className="h-3 w-3" />
              </button>
            )}
          </div>

          {activeExample && activeExample.videoUrl ? (
            <div className="space-y-2">
              <div className="rounded-[3px] overflow-hidden border border-[var(--studio-border)] bg-[#0F172A]">
                <video
                  key={activeExample.videoUrl}
                  src={activeExample.videoUrl}
                  poster={activeExample.thumbnailUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="w-full max-h-[240px] object-contain bg-[#0F172A]"
                />
              </div>
              {exampleProjects.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {exampleProjects.map((proj) => {
                    const isCurrent = proj.slug === activeExample.slug;
                    return (
                      <button
                        key={proj.slug}
                        type="button"
                        onClick={() => setActiveExampleSlug(proj.slug)}
                        className={`px-2 py-0.5 text-[11px] rounded-[3px] border transition-colors ${
                          isCurrent
                            ? "bg-[var(--studio-indigo-soft)] border-[var(--studio-primary)] text-[var(--studio-indigo-ink)] font-medium"
                            : "bg-white border-[var(--studio-border)] text-[var(--studio-secondary)] hover:bg-[var(--studio-surface-subtle)]"
                        }`}
                      >
                        {proj.name || proj.slug}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-[3px] border border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] p-3.5 space-y-2.5 min-h-[175px] flex flex-col justify-between">
              <div className="flex items-center justify-between text-[11px] text-[var(--studio-muted)]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--studio-ink)]">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: selectedStyle.accentColor }}
                  />
                  Style {selectedStyle.code} · {selectedStyle.defaultFormat}
                </span>
                <span>មិនទាន់មាន MP4 គំរូ</span>
              </div>
              <p className="text-xs text-[var(--studio-secondary)] leading-relaxed">
                {selectedStyle.visualPreviewHint}
              </p>
              <button
                type="button"
                onClick={handleCopyAuto}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-[var(--studio-ink)] hover:bg-[var(--studio-indigo-soft)] w-full transition-colors"
              >
                {copiedAuto ? (
                  <Check className="h-3.5 w-3.5 text-[var(--studio-success-ink)]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedAuto ? "បាន Copy Prompt!" : "Copy Prompt បង្កើតគំរូដំបូង"}
              </button>
            </div>
          )}
        </div>
      </div>

      <form onSubmit={handleStart} className="studio-card p-3 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-[var(--studio-secondary)]">
              ប្រធានបទ (Topic)
            </span>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="ឧ. សង្ខេបសៀវភៅ The Secret ឬប្រធានបទរបស់អ្នក"
              className="mt-1 w-full px-2.5 py-1.5 text-xs rounded-[3px] border border-[var(--studio-border)] focus:outline-none focus:border-[var(--studio-primary)]"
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
            <span className="text-xs font-medium text-[var(--studio-secondary)]">
              Project Slug (optional)
            </span>
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="my-video-slug"
              className="mt-1 w-full px-2.5 py-1.5 text-xs rounded-[3px] border border-[var(--studio-border)]"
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
          <span className="text-xs font-medium text-[var(--studio-secondary)]">
            Optional Draft Script
          </span>
          <textarea
            rows={2}
            value={script}
            onChange={(e) => setScript(e.target.value)}
            placeholder="ទុកទទេ ដើម្បីឱ្យ Skill សរសេរ Script ភាសាខ្មែរដោយស្វ័យប្រវត្តិ..."
            className="mt-1 w-full px-2.5 py-1.5 text-xs rounded-[3px] border border-[var(--studio-border)]"
          />
        </label>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          <div className="p-2.5 rounded-[3px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--studio-ink)]">
                AUTO MODE Prompt
              </span>
              <button
                type="button"
                onClick={handleCopyAuto}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-[3px] border border-[var(--studio-border)] bg-white text-[var(--studio-secondary)] hover:bg-[var(--studio-indigo-soft)] shrink-0"
              >
                {copiedAuto ? (
                  <Check className="h-3 w-3 text-[var(--studio-success-ink)]" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                {copiedAuto ? "Copied" : "Copy"}
              </button>
            </div>
            <div className="p-2 rounded-[3px] bg-white border border-[var(--studio-border)] text-[11px] font-mono text-[var(--studio-secondary)] break-words whitespace-pre-wrap">
              {autoPrompt}
            </div>
          </div>

          <div className="p-2.5 rounded-[3px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--studio-ink)]">
                Guided Mode Prompt
              </span>
              <button
                type="button"
                onClick={handleCopyGuided}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-[3px] border border-[var(--studio-border)] bg-white text-[var(--studio-secondary)] hover:bg-[var(--studio-indigo-soft)] shrink-0"
              >
                {copiedGuided ? (
                  <Check className="h-3 w-3 text-[var(--studio-success-ink)]" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                {copiedGuided ? "Copied" : "Copy"}
              </button>
            </div>
            <div className="p-2 rounded-[3px] bg-white border border-[var(--studio-border)] text-[11px] font-mono text-[var(--studio-secondary)] break-words">
              {guidedPrompt}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {job?.status === "running" && (
            <button
              type="button"
              onClick={handleCancel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[3px] border border-[var(--studio-danger-border)] text-[var(--studio-danger-ink)] bg-[var(--studio-danger-bg)]"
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
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-[3px] bg-[var(--studio-primary)] text-white hover:bg-[var(--studio-primary-hover)] disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {busy ? "Starting..." : "Run Auto Video Job"}
          </button>
        </div>
      </form>

      {job && (
        <div className="studio-card p-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[var(--studio-ink)]">
              Job #{job.id} · {job.status.toUpperCase()}
            </span>
            <span className="text-[var(--studio-muted)]">{job.projectDir}</span>
          </div>
          {job.error && (
            <div className="text-xs text-[var(--studio-danger-ink)]">
              {job.error}
            </div>
          )}
          <pre className="p-2.5 rounded-[3px] bg-[#0F172A] text-[#E2E8F0] text-xs overflow-auto max-h-60">
            {job.log || "Waiting for output..."}
          </pre>
        </div>
      )}
    </div>
  );
};
