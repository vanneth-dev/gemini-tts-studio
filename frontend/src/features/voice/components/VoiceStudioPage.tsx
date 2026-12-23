import React, { useMemo, useState } from "react";
import { Download, Play, Trash2, Volume2 } from "lucide-react";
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
    <div className="space-y-3">
      <div>
        <h2 className="text-base font-semibold tracking-tight">Voice Studio (Khmer TTS)</h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Generate single-take dry Khmer narration and manage audio files.
        </p>
      </div>

      {error && (
        <div className="p-2.5 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-2 bg-white border border-[#E5E7EB] rounded-[4px] p-3 space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-xs font-medium text-[#374151]">File Name</span>
              <input
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 text-xs rounded-[4px] border border-[#D1D5DB] focus:outline-none focus:border-[#3B82F6]"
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
              <span className="text-xs font-medium text-[#374151]">Speed ({speed.toFixed(2)}x)</span>
              <input
                type="range"
                min={0.8}
                max={1.2}
                step={0.05}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="mt-2.5 w-full accent-[#3B82F6]"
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
            <span className="text-xs font-medium text-[#374151]">
              Spoken Khmer Script (ភាសានិយាយ)
            </span>
            <textarea
              rows={5}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="សរសេរអត្ថបទខ្មែរនៅទីនេះ..."
              className="mt-1 w-full px-2.5 py-1.5 text-xs rounded-[4px] border border-[#D1D5DB] focus:outline-none focus:border-[#3B82F6]"
            />
          </label>

          <div className="flex items-center justify-between pt-0.5">
            <span className="text-[11px] text-[#6B7280]">
              {text.trim().length} chars · Dry 1.0x single take recommended
            </span>
            <button
              type="submit"
              disabled={busy}
              className="px-3.5 py-1.5 text-xs font-medium rounded-[4px] bg-[#3B82F6] text-white hover:bg-[#2563EB] disabled:opacity-60"
            >
              {busy ? "Generating..." : "Generate Voiceover"}
            </button>
          </div>

          {lastResult && (
            <div className="p-2.5 rounded-[4px] bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] space-y-1.5">
              <div className="font-medium">
                Generated {lastResult.baseName} ({lastResult.durationSec.toFixed(2)}s · {lastResult.voice})
              </div>
              <audio
                controls
                src={`/api/audio/${encodeURIComponent(lastResult.mp3File || lastResult.wavFile)}`}
                className="w-full h-8"
              />
            </div>
          )}
        </form>

        <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-3 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-semibold">Audio Library</h3>
            <span className="text-[11px] text-[#6B7280]">{files.length} takes</span>
          </div>

          {playingFile && (
            <div className="mb-2 p-2 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB]">
              <div className="text-xs font-medium truncate mb-1 flex items-center gap-1.5">
                <Volume2 className="h-3.5 w-3.5 text-[#3B82F6]" />
                {playingFile}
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
            <p className="text-xs text-[#6B7280] py-6 text-center">
              No saved audio takes yet.
            </p>
          ) : (
            <div className="divide-y divide-[#F3F4F6] overflow-y-auto max-h-[calc(100vh-200px)]">
              {files.map((item) => {
                const audioName = item.mp3File ?? item.wavFile ?? "";
                return (
                  <div
                    key={item.baseName}
                    className="py-1.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">{item.baseName}</div>
                      <div className="text-[11px] text-[#6B7280]">
                        {item.mp3File ? "MP3" : ""}
                        {item.wavFile ? " · WAV" : ""}
                        {item.srtFile ? " · SRT" : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {audioName && (
                        <>
                          <button
                            type="button"
                            onClick={() => setPlayingFile(audioName)}
                            title="Play"
                            className="p-1 rounded-[4px] border border-[#E5E7EB] hover:bg-[#F3F4F6]"
                          >
                            <Play className="h-3.5 w-3.5" />
                          </button>
                          <a
                            href={`/api/audio/${encodeURIComponent(audioName)}`}
                            download
                            title="Download"
                            className="p-1 rounded-[4px] border border-[#E5E7EB] hover:bg-[#F3F4F6]"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </a>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(item.baseName)}
                        title="Delete"
                        className="p-1 rounded-[4px] border border-[#E5E7EB] text-[#DC2626] hover:bg-[#FEF2F2]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      <SafeDeleteModal target={deleteTarget} onClose={() => setDeleteTarget(null)} />
    </div>
  );
};
