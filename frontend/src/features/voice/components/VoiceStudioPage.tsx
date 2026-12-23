import React, { useState } from "react";
import { Download, Play, Trash2, Volume2 } from "lucide-react";
import {
  extractErrorMessage,
  type AudioFileItem,
  type StudioConfig,
} from "../../../shared/types/studio";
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

  const handleDelete = async (baseName: string) => {
    const confirmed = window.confirm(`Delete audio take "${baseName}"?`);
    if (!confirmed) {
      return;
    }
    try {
      await deleteAudioFile(baseName);
      if (playingFile && playingFile.startsWith(baseName)) {
        setPlayingFile(null);
      }
      await onFilesChanged();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Voice Studio (Khmer TTS)</h2>
        <p className="text-sm text-[#6B7280] mt-0.5">
          Generate single-take dry Khmer narration and manage audio files.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-[4px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-2 bg-white border border-[#E5E7EB] rounded-[4px] p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block">
              <span className="text-xs font-medium text-[#374151]">File Name</span>
              <input
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm rounded-[4px] border border-[#D1D5DB] focus:outline-none focus:border-[#3B82F6]"
                placeholder="my_khmer_take"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#374151]">TTS Model</span>
              <select
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm rounded-[4px] border border-[#D1D5DB] bg-white focus:outline-none focus:border-[#3B82F6]"
              >
                {(config?.models ?? []).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#374151]">Voice</span>
              <select
                value={voice}
                onChange={(e) => setVoice(e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm rounded-[4px] border border-[#D1D5DB] bg-white focus:outline-none focus:border-[#3B82F6]"
              >
                {(config?.voices ?? []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#374151]">Speed ({speed.toFixed(2)}x)</span>
              <input
                type="range"
                min={0.8}
                max={1.2}
                step={0.05}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="mt-3 w-full accent-[#3B82F6]"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-[#374151]">Style Preset</span>
            <select
              value={presetId}
              onChange={(e) => handlePresetChange(e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm rounded-[4px] border border-[#D1D5DB] bg-white focus:outline-none focus:border-[#3B82F6]"
            >
              {(config?.stylePresets ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-[#374151]">
              Spoken Khmer Script (ភាសានិយាយ)
            </span>
            <textarea
              rows={5}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="សរសេរអត្ថបទខ្មែរនៅទីនេះ..."
              className="mt-1 w-full px-3 py-2 text-sm rounded-[4px] border border-[#D1D5DB] focus:outline-none focus:border-[#3B82F6]"
            />
          </label>

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-[#6B7280]">
              {text.trim().length} chars · Dry 1.0x single take recommended
            </span>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-medium rounded-[4px] bg-[#3B82F6] text-white hover:bg-[#2563EB] disabled:opacity-60"
            >
              {busy ? "Generating..." : "Generate Voiceover"}
            </button>
          </div>

          {lastResult && (
            <div className="p-3 rounded-[4px] bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] space-y-2">
              <div className="font-medium">
                Generated {lastResult.baseName} ({lastResult.durationSec.toFixed(2)}s · {lastResult.voice})
              </div>
              <audio
                controls
                src={`/api/audio/${encodeURIComponent(lastResult.mp3File || lastResult.wavFile)}`}
                className="w-full h-9"
              />
            </div>
          )}
        </form>

        <div className="bg-white border border-[#E5E7EB] rounded-[4px] p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold">Audio Library</h3>
            <span className="text-xs text-[#6B7280]">{files.length} takes</span>
          </div>

          {playingFile && (
            <div className="mb-3 p-2.5 rounded-[4px] bg-[#F9FAFB] border border-[#E5E7EB]">
              <div className="text-xs font-medium truncate mb-1.5 flex items-center gap-1.5">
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
            <p className="text-xs text-[#6B7280] py-8 text-center">
              No saved audio takes yet.
            </p>
          ) : (
            <div className="divide-y divide-[#F3F4F6] overflow-y-auto max-h-[420px]">
              {files.map((item) => {
                const audioName = item.mp3File ?? item.wavFile ?? "";
                return (
                  <div
                    key={item.baseName}
                    className="py-2.5 flex items-center justify-between gap-2"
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
                            className="p-1.5 rounded-[4px] border border-[#E5E7EB] hover:bg-[#F3F4F6]"
                          >
                            <Play className="h-3.5 w-3.5" />
                          </button>
                          <a
                            href={`/api/audio/${encodeURIComponent(audioName)}`}
                            download
                            title="Download"
                            className="p-1.5 rounded-[4px] border border-[#E5E7EB] hover:bg-[#F3F4F6]"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </a>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(item.baseName)}
                        title="Delete"
                        className="p-1.5 rounded-[4px] border border-[#E5E7EB] text-[#DC2626] hover:bg-[#FEF2F2]"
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
    </div>
  );
};
