import { publicApi } from "../../../shared/lib/api/clients";
import type { AudioFileItem } from "../../../shared/types/studio";

export interface GenerateVoicePayload {
  filename: string;
  model: string;
  voice: string;
  style: string;
  text: string;
  speed: number;
  enableSfx: boolean;
  sfxLevel: string;
}

export interface GenerateVoiceResult {
  ok: boolean;
  baseName: string;
  mp3File: string;
  wavFile: string;
  srtFile?: string;
  durationSec: number;
  modelUsed: string;
  voice: string;
}

export async function listAudioFiles(): Promise<AudioFileItem[]> {
  const res = await publicApi.get<{ files: AudioFileItem[] }>("/files");
  return res.data.files ?? [];
}

export async function generateVoice(
  payload: GenerateVoicePayload
): Promise<GenerateVoiceResult> {
  const res = await publicApi.post<GenerateVoiceResult>("/generate", payload);
  return res.data;
}

export async function deleteAudioFile(baseName: string): Promise<void> {
  await publicApi.delete(`/files/${encodeURIComponent(baseName)}`);
}
