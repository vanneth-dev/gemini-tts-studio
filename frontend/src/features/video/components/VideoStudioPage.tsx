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
  { id: "all", label: "ទាំងអស់ (All)" },
  { id: "reels", label: "Reels / Shorts (9A–9H)" },
  { id: "youtube", label: "YouTube វែង (11A–11M)" },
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

  let autoPrompt =
    selectedStyle.code === "11M"
      ? `ប្រើ khmer-video-studio (Style 11M, 16:9, ${duration}, Voice ${voice}) អានសៀវភៅពេញ៖ ${effectiveTopic}`
      : `ប្រើ khmer-video-studio (Style ${selectedStyle.code}: ${selectedStyle.name}, ${format}, ${duration}, Voice ${voice}) អំពី៖ ${effectiveTopic}`;
  if (script.trim().length > 0) {
    autoPrompt = `${autoPrompt}\nScript: ${script.trim()}`;
  }

  const guidedPrompt = `ប្រើ khmer-video-studio (Style ${selectedStyle.code}: ${selectedStyle.name}, ${format})`;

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
    <div className="space-y-3" style={{ fontFamily: "'Kantumruy Pro', 'Inter', sans-serif" }}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-[#14171F]">
            Video Studio · ជ្រើសរើស Style វីដេអូ ({VIDEO_STYLES.length} Styles)
          </h2>
          <p className="text-xs text-[#6B7280] mt-0.5">
            រើស Style (Reels 9A–9H · YouTube វែង 11A–11M · Classic) មើលការពន្យល់ជាភាសាខ្មែរ និងវីដេអូគំរូ រួច Copy Prompt ឬ Run ផ្ទាល់។
          </p>
        </div>
      </div>

      {error && (
        <div className="p-2.5 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
          {error}
        </div>
      )}

      <div className="studio-card p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORY_TABS.map((tab) => {
              const active = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-[4px] border transition-colors ${
                    active
                      ? "bg-[#14171F] text-white border-[#14171F]"
                      : "bg-white text-[#374151] border-[#E5E7EB] hover:bg-[#F9FAFB]"
                  }`}
                >
                  {tab.label}{" "}
                  <span className={active ? "text-[#D1D5DB]" : "text-[#9CA3AF]"}>
                    ({categoryCounts[tab.id]})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-[#9CA3AF] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ស្វែងរក Style (ឧ. 9A, 11M, សៀវភៅ)..."
              className="w-full pl-8 pr-2.5 py-1 text-xs rounded-[4px] border border-[#D8DCE6] bg-white focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 max-h-[340px] overflow-y-auto pr-0.5">
          {filteredStyles.map((style) => {
            const active = style.id === selectedStyleId;
            const styleExamples = examplesByStyleId.get(style.id) ?? [];
            return (
              <button
                key={style.id}
                type="button"
                onClick={() => handleSelectStyle(style)}
                className={`p-2.5 rounded-[4px] border text-left transition-colors relative overflow-hidden ${
                  active
                    ? "bg-[#EFF6FF] border-[#3B82F6]"
                    : "bg-white border-[#E5E7EB] hover:bg-[#F9FAFB]"
                }`}
              >
                <span
                  className="absolute left-0 top-0 bottom-0 w-1"
                  style={{ backgroundColor: style.accentColor }}
                />
                <div className="pl-1.5 space-y-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-[3px] bg-[#14171F] text-white shrink-0">
                        {style.code}
                      </span>
                      <span className="px-1.5 py-0.5 text-[10px] font-medium rounded-[3px] bg-[#F3F4F6] text-[#4B5563] shrink-0">
                        {style.defaultFormat}
                      </span>
                    </div>
                    {styleExamples.length > 0 && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium rounded-[3px] bg-[#ECFDF5] text-[#15803D] border border-[#BBF7D0] shrink-0">
                        <Film className="h-2.5 w-2.5" />
                        គំរូ ({styleExamples.length})
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-semibold text-[#14171F] truncate">
                    {style.khmerLabel}
                  </div>
                  <div className="text-[11px] text-[#6B7280] truncate">{style.name}</div>
                  <p className="text-[11px] text-[#4B5563] line-clamp-2 leading-relaxed">
                    {style.khmerSummary}
                  </p>
                </div>
              </button>
            );
          })}
          {filteredStyles.length === 0 && (
            <div className="col-span-full py-6 text-center text-xs text-[#6B7280]">
              រកមិនឃើញ Style ដែលត្រូវនឹងពាក្យ «{searchQuery}» ទេ។
            </div>
          )}
        </div>
      </div>

      <div className="studio-card p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 space-y-3">
          <div className="pb-2.5 border-b border-[#E5E7EB] space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="px-2 py-0.5 text-[11px] font-semibold rounded-[3px] text-white"
                  style={{ backgroundColor: "#14171F" }}
                >
                  Style {selectedStyle.code}
                </span>
                <h3 className="text-sm font-semibold text-[#14171F]">
                  {selectedStyle.khmerLabel}
                </h3>
                <span className="text-xs text-[#6B7280]">({selectedStyle.name})</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="px-1.5 py-0.5 text-[10px] font-medium rounded-[3px] bg-[#F3F4F6] text-[#374151] border border-[#E5E7EB]">
                  {selectedStyle.defaultFormat}
                </span>
                <span className="px-1.5 py-0.5 text-[10px] font-medium rounded-[3px] bg-[#F3F4F6] text-[#374151] border border-[#E5E7EB]">
                  {selectedStyle.engine}
                </span>
                <span className="px-1.5 py-0.5 text-[10px] font-medium rounded-[3px] bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]">
                  {selectedStyle.speedHint}
                </span>
              </div>
            </div>

            <div className="p-2.5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] space-y-1">
              <div className="text-[11px] font-semibold text-[#374151]">
                ពន្យល់ជាភាសាខ្មែរ
              </div>
              <p className="text-xs text-[#1F2937] leading-relaxed">
                {selectedStyle.khmerSummary}
              </p>
              <p className="text-[11px] text-[#4B5563] pt-0.5">
                <span className="font-semibold text-[#14171F]">ស័ក្តិសមសម្រាប់៖ </span>
                {selectedStyle.khmerBestFor}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#374151]">
              <Sparkles className="h-3.5 w-3.5 text-[#3B82F6]" />
              <span>ប្រធានបទគំរូ (ចុចដើម្បីបំពេញស្វ័យប្រវត្តិ)</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {selectedStyle.exampleTopics.map((exampleTopic) => {
                const isSelectedTopic = topic.trim() === exampleTopic;
                return (
                  <button
                    key={exampleTopic}
                    type="button"
                    onClick={() => setTopic(exampleTopic)}
                    className={`px-2.5 py-1 text-xs rounded-[4px] border text-left transition-colors ${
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
        </div>

        <div className="lg:col-span-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#374151]">
              <Film className="h-3.5 w-3.5 text-[#3B82F6]" />
              <span>វីដេអូគំរូ (Video Example)</span>
            </div>
            {activeExample && (
              <button
                type="button"
                onClick={() => navigate(`/projects/${activeExample.slug}`)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline"
              >
                បើក Project <ArrowRight className="h-3 w-3" />
              </button>
            )}
          </div>

          {activeExample && activeExample.videoUrl ? (
            <div className="space-y-2">
              <div className="rounded-[4px] overflow-hidden border border-[#E5E7EB] bg-[#0F1115]">
                <video
                  key={activeExample.videoUrl}
                  src={activeExample.videoUrl}
                  poster={activeExample.thumbnailUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="w-full max-h-[250px] object-contain bg-[#0F1115]"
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
                            ? "bg-[#EFF6FF] border-[#3B82F6] text-[#1D4ED8] font-medium"
                            : "bg-white border-[#E5E7EB] text-[#4B5563] hover:bg-[#F9FAFB]"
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
            <div className="rounded-[4px] border border-[#E5E7EB] bg-[#0F1115] text-[#F5F7FA] p-3.5 space-y-2.5 min-h-[190px] flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="px-2 py-0.5 text-[10px] font-semibold rounded-[3px] text-[#0F1115]"
                  style={{ backgroundColor: selectedStyle.accentColor }}
                >
                  Style {selectedStyle.code} · {selectedStyle.defaultFormat}
                </span>
                <span className="text-[10px] text-[#9CA3AF]">
                  មិនទាន់មាន MP4 គំរូនៅឡើយទេ
                </span>
              </div>
              <div className="space-y-1">
                <div className="text-xs font-semibold text-white">
                  រូបរាងវីដេអូគំរូ (Visual Look)
                </div>
                <p className="text-xs text-[#D1D5DB] leading-relaxed">
                  {selectedStyle.visualPreviewHint}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyAuto}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[4px] bg-white text-[#14171F] hover:bg-[#F3F4F6] w-full"
              >
                {copiedAuto ? (
                  <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedAuto
                  ? "បាន Copy Prompt រួចរាល់!"
                  : "Copy Prompt ដើម្បីបង្កើតវីដេអូគំរូដំបូង"}
              </button>
            </div>
          )}
        </div>
      </div>

      <form onSubmit={handleStart} className="studio-card p-3 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-[#374151]">
              ប្រធានបទ (Topic — Khmer or English)
            </span>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="ឧ. គេង ៨ ម៉ោង តែនៅតែហត់? ៥ មូលហេតុលាក់កំបាំង"
              className="mt-1 w-full px-2.5 py-1.5 text-xs rounded-[4px] border border-[#D8DCE6] focus:outline-none focus:border-[#3B82F6]"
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
            <span className="text-xs font-medium text-[#374151]">
              Project Slug (optional)
            </span>
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="my-video-slug"
              className="mt-1 w-full px-2.5 py-1.5 text-xs rounded-[4px] border border-[#D8DCE6]"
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
          <span className="text-xs font-medium text-[#374151]">
            Optional Draft Script
          </span>
          <textarea
            rows={2}
            value={script}
            onChange={(e) => setScript(e.target.value)}
            placeholder="ទុកទទេ ដើម្បីឱ្យ Skill សរសេរ Script ភាសាខ្មែរនិយាយធម្មជាតិដោយស្វ័យប្រវត្តិ..."
            className="mt-1 w-full px-2.5 py-1.5 text-xs rounded-[4px] border border-[#D8DCE6]"
          />
        </label>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          <div className="p-2.5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] flex flex-col justify-between gap-2">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-semibold text-[#14171F]">
                  AUTO MODE Prompt (Copy ទៅដាក់ក្នុង Agent)
                </span>
                <button
                  type="button"
                  onClick={handleCopyAuto}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-[4px] border border-[#D8DCE6] bg-white hover:bg-[#F3F4F6] shrink-0"
                >
                  {copiedAuto ? (
                    <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedAuto ? "Copied" : "Copy"}
                </button>
              </div>
              <div className="p-2 rounded-[4px] bg-white border border-[#E5E7EB] text-[11px] font-mono text-[#374151] break-words whitespace-pre-wrap">
                {autoPrompt}
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB] flex flex-col justify-between gap-2">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-semibold text-[#14171F]">
                  Guided Mode Prompt (ឱ្យ AI ជួយណែនាំប្រធានបទមុន)
                </span>
                <button
                  type="button"
                  onClick={handleCopyGuided}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-[4px] border border-[#D8DCE6] bg-white hover:bg-[#F3F4F6] shrink-0"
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
