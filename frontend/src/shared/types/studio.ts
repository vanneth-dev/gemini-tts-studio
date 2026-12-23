export type DashboardSection =
  | "overview"
  | "voice"
  | "video"
  | "projects"
  | "memory";

export interface ModelOption {
  id: string;
  label: string;
  description: string;
}

export interface VoiceOption {
  id: string;
  label: string;
  description: string;
}

export interface StylePreset {
  id: string;
  name: string;
  prompt: string;
  engine?: string;
}

export interface LocalAgentOption {
  id: string;
  label: string;
}

export interface StudioConfig {
  keyCount: number;
  outputDir: string;
  defaultLocalAgent: string;
  localAgents: LocalAgentOption[] | null;
  models: ModelOption[];
  voices: VoiceOption[];
  stylePresets: StylePreset[];
}

export interface AudioFileItem {
  baseName: string;
  mp3File?: string;
  wavFile?: string;
  srtFile?: string;
  vttFile?: string;
  sizeBytes?: number;
  updatedAt?: string;
}

export interface StudioProject {
  slug: string;
  name: string;
  series: string;
  hasVideo: boolean;
  videoUrl?: string;
  hasThumbnail: boolean;
  thumbnailUrl?: string;
  hasStoryboard: boolean;
  hasTimings: boolean;
  hasCaptions: boolean;
  sizeBytes: number;
  updatedAt: string;
}

export interface LearnedRule {
  id: string;
  category: string;
  rule: string;
  enabled: boolean;
  source: string;
  createdAt: string;
}

export interface StudioMemory {
  autoApply: boolean;
  learnedRules: LearnedRule[];
}

export interface VideoJob {
  id: string;
  status: "running" | "done" | "error" | "canceled";
  agent: string;
  projectDir: string;
  videoFile?: string;
  log: string;
  error?: string;
  startedAt: string;
  finishedAt?: string;
}

export interface VideoStyleOption {
  id: string;
  number: number;
  name: string;
  khmerLabel: string;
  engine: string;
}

export const VIDEO_STYLES: VideoStyleOption[] = [
  { id: "stickman", number: 1, name: "Story Stick-Cartoon", khmerLabel: "តុក្កតាតួដំបង", engine: "render_stickman.py" },
  { id: "2d-story", number: 2, name: "2D Story / Paper Cutout", khmerLabel: "រឿង 2D / បែបក្រដាស", engine: "2D Engine" },
  { id: "pixar-3d", number: 3, name: "3D Pixar Story", khmerLabel: "រឿង 3D Pixar", engine: "SceneKit / Cocoa" },
  { id: "coding-tutorial", number: 4, name: "Coding / UI-UX / AI News", khmerLabel: "បង្រៀនកូដ / AI News", engine: "Visual Studio" },
  { id: "camera", number: 5, name: "Camera / Edit Footage", khmerLabel: "វីដេអូកាមេរ៉ា", engine: "FFmpeg Pipeline" },
  { id: "gemini-omni", number: 6, name: "Gemini Omni Video", khmerLabel: "វីដេអូ AI ចលនាធម្មជាតិ", engine: "Gemini Omni" },
  { id: "chibi-story", number: 7, name: "Chibi Story Stick-Cartoon", khmerLabel: "តុក្កតា Chibi 2D", engine: "render_chibi_story.py" },
  { id: "voice-only", number: 8, name: "Khmer Voice Only + SRT", khmerLabel: "តែសំឡេង + SRT", engine: "TTS + Align" },
  { id: "cartoon-3d-world", number: 9, name: "2D Card-in-3D World", khmerLabel: "តុក្កតា 2D ក្នុងពិភព 3D", engine: "Three.js + Remotion" },
  { id: "moderngl-3d", number: 10, name: "Stylized 3D ModernGL", khmerLabel: "តុក្កតា 3D ModernGL", engine: "Python ModernGL" },
];

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) {
    return "0 B";
  }
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

export function extractErrorMessage(err: unknown): string {
  if (typeof err === "object" && err !== null && "response" in err) {
    const resp = (err as { response?: { data?: { error?: string } } }).response;
    if (resp?.data?.error) {
      return resp.data.error;
    }
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Request failed";
}
