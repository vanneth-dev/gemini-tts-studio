import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  Loader2,
  Mic,
  Play,
  Trash2,
  Volume2,
  XCircle,
} from "lucide-react";
import {
  extractErrorMessage,
  type AudioFileItem,
  type StudioConfig,
} from "../../../shared/types/studio";
import {
  SearchableSelect,
  type SelectOption,
} from "../../../shared/components/SearchableSelect";
import {
  SafeDeleteModal,
  type SafeDeleteTarget,
} from "../../../shared/components/SafeDeleteModal";
import {
  deleteAudioFile,
  generateVoice,
  type GenerateVoiceResult,
} from "../services/voiceService";

interface VoiceStudioPageProps {
  config: StudioConfig | null;
  files: AudioFileItem[];
  onFilesChanged: () => Promise<void>;
}

export const VoiceStudioPage: React.FC<VoiceStudioPageProps> = ({
  config,
  files,
  onFilesChanged,
}) => {
  const defaultModel = config?.models[0]?.id ?? "gemini-3.8-flash-tts";
  const defaultVoice = config?.voices[0]?.id ?? "km-KH-PisethNeural";
  const defaultPreset = config?.stylePresets[0]?.id ?? "charon-first-take";

  const [filename, setFilename] = useState("khmer_reel_take1");
  const [model, setModel] = useState(defaultModel);
  const [voice, setVoice] = useState(defaultVoice);
  const [presetId, setPresetId] = useState(defaultPreset);
  const [customStyle, setCustomStyle] = useState(config?.stylePresets[0]?.prompt ?? "");
  const [speed, setSpeed] = useState(1.0);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<GenerateVoiceResult | null>(null);
  const [playingFile, setPlayingFile] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SafeDeleteTarget | null>(null);

  const modelOptions = useMemo<SelectOption[]>(() => {
    return (config?.models ?? []).map((m) => ({
      value: m.id,
      label: m.label,
      description: m.description,
    }));
  }, [config?.models]);

  const voiceOptions = useMemo<SelectOption[]>(() => {
    return (config?.voices ?? []).map((v) => ({
      value: v.id,
      label: v.label,
      description: v.description,
    }));
  }, [config?.voices]);

  const presetOptions = useMemo<SelectOption[]>(() => {
    return (config?.stylePresets ?? []).map((p) => ({
      value: p.id,
      label: p.name,
      description: p.engine,
    }));
  }, [config?.stylePresets]);

  const handlePresetChange = (nextId: string) => {
    setPresetId(nextId);
    const found = config?.stylePresets.find((p) => p.id === nextId);
    if (found) {
      setCustomStyle(found.prompt);
    }
  };

  const handleGenerate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!text.trim()) {
      setError("Please enter Khmer or English script text first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await generateVoice({
        filename: filename.trim() || "khmer_voice",
        model,
        voice,
        style: customStyle,
        text: text.trim(),
        speed,
        enableSfx: false,
        sfxLevel: "off",
      });
      setLastResult(result);
      await onFilesChanged();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = (baseName: string) => {
    setDeleteTarget({
      scope: "local_video",
      title: `Permanently delete local audio take "${baseName}"?`,
      itemName: `${baseName} (.mp3 / .wav / .srt / .vtt)`,
      consequences: [
        "Permanently deletes this local audio file and its aligned subtitle files from disk.",
        "Deleted local files cannot be undone from the studio UI.",
      ],
      safeNotes: [
        "Already-published social media posts are NOT affected.",
      ],
      onConfirm: async () => {
        await deleteAudioFile(baseName);
        if (playingFile && playingFile.startsWith(baseName)) {
          setPlayingFile(null);
        }
        await onFilesChanged();
      },
    });
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-[3px] bg-[#FFF1F2] border border-[#FECDD3] flex items-center justify-center shrink-0 mt-0.5">
            <Mic className="h-4.5 w-4.5 text-[#E11D48]" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--studio-ink)]">
              Voice Studio (Khmer TTS)
            </h1>
            <p className="text-[13px] text-[var(--studio-muted)] mt-0.5">
              Synthesize single-take dry Khmer narration and manage saved voiceover takes.
            </p>
          </div>
        </div>

        <span className="px-2.5 py-1 rounded-[3px] bg-white border border-[var(--studio-border)] text-xs font-medium text-[var(--studio-secondary)] tabular-nums self-start sm:self-auto">
          {files.length} saved takes
        </span>
      </header>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 rounded-[3px] bg-[var(--studio-danger-bg)] border border-[var(--studio-danger-border)] text-xs text-[var(--studio-danger-ink)] flex items-center gap-2"
        >
          <XCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-7 studio-card overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--studio-secondary)]">
              Narration Generator
            </h2>
            <span className="text-[11px] text-[var(--studio-muted)]">
              Dry 1.0x single take recommended
            </span>
          </div>

          <div className="p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
                  File Name
                </span>
                <input
                  type="text"
                  value={filename}
                  onChange={(e) => setFilename(e.target.value)}
                  className="mt-1 w-full h-8 px-2.5 text-xs rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-[var(--studio-ink)] font-mono"
                  placeholder="my_khmer_take"
                />
              </label>

              <SearchableSelect
                label="TTS Model"
                options={modelOptions}
                value={model}
                onChange={setModel}
                searchPlaceholder="Search models..."
              />

              <SearchableSelect
                label="Voice"
                options={voiceOptions}
                value={voice}
                onChange={setVoice}
                searchPlaceholder="Search voices..."
              />

              <label className="block">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
                    Playback Speed
                  </span>
                  <span className="text-xs font-mono font-semibold text-[var(--studio-primary)] tabular-nums">
                    {speed.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={1.2}
                  step={0.05}
                  value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                  className="mt-2.5 w-full accent-[var(--studio-primary)]"
                />
              </label>
            </div>

            <SearchableSelect
              label="Style Preset"
              options={presetOptions}
              value={presetId}
              onChange={handlePresetChange}
              searchPlaceholder="Search style presets..."
            />

            <label className="block">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--studio-muted)]">
                  Spoken Khmer Script (ភាសានិយាយ)
                </span>
                <span className="text-[11px] font-mono text-[var(--studio-muted)] tabular-nums">
                  {text.trim().length} chars
                </span>
              </div>
              <textarea
                rows={6}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="សរសេរអត្ថបទខ្មែរនៅទីនេះ..."
                className="w-full p-3 text-xs rounded-[3px] border border-[var(--studio-border-strong)] bg-white text-[var(--studio-ink)] leading-relaxed placeholder:text-[var(--studio-muted)]"
              />
            </label>

            <div className="flex items-center justify-end pt-1">
              <button
                type="submit"
                disabled={busy}
                className="h-9 inline-flex items-center gap-1.5 px-4 text-xs font-medium rounded-[3px] bg-[var(--studio-primary)] hover:bg-[var(--studio-primary-hover)] text-white disabled:opacity-60 transition-colors"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Mic className="h-3.5 w-3.5" />
                    Generate Voiceover
                  </>
                )}
              </button>
            </div>

            {lastResult && (
              <div className="p-3 rounded-[3px] bg-[var(--studio-success-bg)] border border-[var(--studio-success-border)] text-xs text-[var(--studio-success-ink)] space-y-2">
                <div className="font-medium flex items-center gap-1.5 tabular-nums">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Generated {lastResult.baseName} ({lastResult.durationSec.toFixed(2)}s · {lastResult.voice})
                </div>
                <audio
                  controls
                  src={`/api/audio/${encodeURIComponent(lastResult.mp3File || lastResult.wavFile)}`}
                  className="w-full h-8"
                />
              </div>
            )}
          </div>
        </form>

        <aside className="lg:col-span-5 studio-card overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-[var(--studio-border)] bg-[var(--studio-surface-subtle)] flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--studio-secondary)]">
              Audio Library
            </h2>
            <span className="text-[11px] font-mono text-[var(--studio-muted)] tabular-nums">
              {files.length} takes
            </span>
          </div>

          {playingFile && (
            <div className="p-3 border-b border-[var(--studio-border)] bg-[var(--studio-indigo-soft)]/50 space-y-2">
              <div className="text-xs font-medium text-[var(--studio-indigo-ink)] truncate flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#E11D48] shrink-0" />
                <Volume2 className="h-3.5 w-3.5 text-[var(--studio-primary)] shrink-0" />
                <span className="truncate font-mono">{playingFile}</span>
              </div>
              <audio
                controls
                autoPlay
                src={`/api/audio/${encodeURIComponent(playingFile)}`}
                className="w-full h-8"
              />
            </div>
          )}

          {files.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-xs font-medium text-[var(--studio-ink)]">
                No saved audio takes yet
              </p>
              <p className="text-xs text-[var(--studio-muted)] mt-1">
                Generate a Khmer voiceover on the left to build your audio library.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--studio-border)] overflow-y-auto max-h-[calc(100vh-260px)]">
              {files.map((item) => {
                const audioName = item.mp3File ?? item.wavFile ?? "";
                const isPlaying = Boolean(audioName && playingFile === audioName);
                return (
                  <div
                    key={item.baseName}
                    className={`px-4 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                      isPlaying
                        ? "bg-[var(--studio-indigo-soft)]/60"
                        : "hover:bg-[var(--studio-surface-subtle)]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--studio-ink)] truncate">
                        {item.baseName}
                      </div>
                      <div className="mt-1 flex items-center gap-1">
                        {item.mp3File && (
                          <span className="px-1.5 py-0.5 text-[10px] font-mono rounded-[2px] bg-[var(--studio-indigo-soft)] text-[var(--studio-indigo-ink)]">
                            MP3
                          </span>
                        )}
                        {item.wavFile && (
                          <span className="px-1.5 py-0.5 text-[10px] font-mono rounded-[2px] bg-[var(--studio-surface-subtle)] border border-[var(--studio-border)] text-[var(--studio-secondary)]">
                            WAV
                          </span>
                        )}
                        {item.srtFile && (
                          <span className="px-1.5 py-0.5 text-[10px] font-mono rounded-[2px] bg-[var(--studio-warning-bg)] text-[var(--studio-warning-ink)]">
                            SRT
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {audioName && (
                        <>
                          <button
                            type="button"
                            onClick={() => setPlayingFile(audioName)}
                            title="Play"
                            className="p-1.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-indigo-soft)] hover:text-[var(--studio-indigo-ink)] text-[var(--studio-secondary)] transition-colors"
                          >
                            <Play className="h-3.5 w-3.5" />
                          </button>
                          <a
                            href={`/api/audio/${encodeURIComponent(audioName)}`}
                            download
                            title="Download"
                            className="p-1.5 rounded-[3px] border border-[var(--studio-border-strong)] bg-white hover:bg-[var(--studio-surface-subtle)] text-[var(--studio-secondary)] transition-colors"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </a>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(item.baseName)}
                        title="Delete"
                        className="p-1.5 rounded-[3px] border border-[var(--studio-border)] bg-white text-[var(--studio-muted)] hover:bg-[var(--studio-danger-bg)] hover:text-[var(--studio-danger-ink)] hover:border-[var(--studio-danger-border)] transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>

      <SafeDeleteModal target={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </div>
  );
};
