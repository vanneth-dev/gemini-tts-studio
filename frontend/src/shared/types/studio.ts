export type DashboardSection =
  | "overview"
  | "accounts"
  | "voice"
  | "video"
  | "projects"
  | "publish"
  | "calendar"
  | "automation"
  | "research"
  | "analytics"
  | "logs"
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
  styleId?: string;
  folderPath?: string;
  videoPath?: string;
  hasVideo: boolean;
  videoUrl?: string;
  hasThumbnail: boolean;
  thumbnailUrl?: string;
  hasStoryboard: boolean;
  hasTimings: boolean;
  hasCaptions: boolean;
  hasPost?: boolean;
  sizeBytes: number;
  createdAt?: string;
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
  summary: string;
  bestFor: string;
  speedHint: string;
  exampleTopics: string[];
  exampleProjectSlugs: string[];
}

export const VIDEO_STYLES: VideoStyleOption[] = [
  {
    id: "stickman",
    number: 1,
    name: "Story Stick-Cartoon",
    khmerLabel: "តុក្កតាតួដំបង",
    engine: "render_stickman.py",
    summary: "Minimal hand-drawn stick figures with expressive poses and clean animated props.",
    bestFor: "Funny dev stories, office comedy, quick tech explainers",
    speedHint: "Fast (~20–30s)",
    exampleTopics: [
      "មូលហេតុដែលគេហៅថា Computer Bug ឆ្នាំ 1947",
      "Deploy កូដថ្ងៃសុក្រម៉ោង ៥ ល្ងាច",
      "អ្វីជា Git Rebase vs Merge?",
    ],
    exampleProjectSlugs: ["why-called-computer-bug-1947", "friday-5pm-deploy"],
  },
  {
    id: "2d-story",
    number: 2,
    name: "2D Story / Paper Cutout",
    khmerLabel: "រឿង 2D / បែបក្រដាស",
    engine: "2D Engine",
    summary: "Layered 2D paper-cutout scenes with illustrated characters and bold story cards.",
    bestFor: "Relatable client/dev skits, short narratives, visual analogies",
    speedHint: "Fast (~25–40s)",
    exampleTopics: [
      "ភ្ញៀវសុំកែតែបន្តិចទេ តែដូរទាំងប្រព័ន្ធ",
      "បណ្ដាសា Live Demo មុខភ្ញៀវ",
      "ប្រវត្តិខ្លីរបស់ភាសា Python",
    ],
    exampleProjectSlugs: ["client-just-small-edit-2d", "live-demo-curse-2d"],
  },
  {
    id: "pixar-3d",
    number: 3,
    name: "3D Pixar Story",
    khmerLabel: "រឿង 3D Pixar",
    engine: "SceneKit / Cocoa",
    summary: "Soft-lit 3D stylized characters and environments rendered with cinematic depth.",
    bestFor: "Emotional dev tales, late-night debugging stories, viral 3D reels",
    speedHint: "Medium (~1–2m)",
    exampleTopics: [
      "ម៉ោង ២ យប់ ជួសជុល Bug ១ ចេញ Bug ១០",
      "Merge Conflict មុនម៉ោង Deadline",
      "Password រឹងមាំពេក ចាំខ្លួនឯងអត់បាន",
    ],
    exampleProjectSlugs: [
      "2am-one-bug-ten-bugs-3d",
      "merge-conflict-3d",
      "too-strong-password-3d",
    ],
  },
  {
    id: "coding-tutorial",
    number: 4,
    name: "Coding / UI-UX / AI News",
    khmerLabel: "បង្រៀនកូដ / AI News",
    engine: "Visual Studio",
    summary: "Crisp code blocks, architecture diagrams, and animated UI callouts synced to voice.",
    bestFor: "Backend tutorials, system design, AI news, UI/UX breakdowns",
    speedHint: "Fast (~20–35s)",
    exampleTopics: [
      "Database Connection Pool ដំណើរការយ៉ាងម៉េច?",
      "Redis Caching ជួយឱ្យ API លឿន ១០ ដង",
      "អ្វីទៅជា REST API សម្រាប់អ្នកថ្មី?",
    ],
    exampleProjectSlugs: [
      "database-connection-pool",
      "redis-caching-kh",
      "what-is-api-part-2",
    ],
  },
  {
    id: "camera",
    number: 5,
    name: "Camera / Edit Footage",
    khmerLabel: "វីដេអូកាមេរ៉ា",
    engine: "FFmpeg Pipeline",
    summary: "Real camera footage edited with B-roll overlays, dynamic zooms, and Khmer captions.",
    bestFor: "Talking-head vlogs, tech reviews, student tips, announcements",
    speedHint: "Fast (~15–30s)",
    exampleTopics: [
      "របៀបប្រើ Google AI សម្រាប់សិស្សនិស្សិត 2026",
      "ឧបករណ៍ AI ឥតគិតថ្លៃ ៣ សម្រាប់ Programmer",
      "រៀនកូដ ៣០ នាទីរាល់ថ្ងៃ បានផលអ្វីខ្លះ?",
    ],
    exampleProjectSlugs: ["google-ai-student-kh-2026", "google-ai-student-vertical"],
  },
  {
    id: "gemini-omni",
    number: 6,
    name: "Gemini Omni Video",
    khmerLabel: "វីដេអូ AI ចលនាធម្មជាតិ",
    engine: "Gemini Omni",
    summary: "AI-generated natural motion video clips stitched with Khmer narration and captions.",
    bestFor: "Cinematic B-roll, conceptual visuals, realistic short scenes",
    speedHint: "Cloud AI",
    exampleTopics: [
      "Junior Dev ផឹកកាហ្វេរួចចុច Deploy Production",
      "អនាគតនៃ AI Agent ក្នុងឆ្នាំ 2026",
      "ជីវិតប្រចាំថ្ងៃរបស់ Software Engineer",
    ],
    exampleProjectSlugs: ["junior-dev-coffee-deploy"],
  },
  {
    id: "chibi-story",
    number: 7,
    name: "Chibi Story Stick-Cartoon",
    khmerLabel: "តុក្កតា Chibi 2D",
    engine: "render_chibi_story.py",
    summary: "Cute big-head chibi 2D cartoon characters with lively expressions and speech beats.",
    bestFor: "Lighthearted coding humor, AI loop jokes, beginner-friendly stories",
    speedHint: "Fast (~20–35s)",
    exampleTopics: [
      "Vibe Coding ជាមួយ AI វិលជុំមិនចេះចប់",
      "Copy Code ពី StackOverflow តែអត់ដឹងថាដើរដោយសារអី",
      "Senior vs Junior ពេលឃើញ Error ក្រហម",
    ],
    exampleProjectSlugs: ["vibe-coding-ai-loop-2d"],
  },
  {
    id: "voice-only",
    number: 8,
    name: "Khmer Voice Only + SRT",
    khmerLabel: "តែសំឡេង + SRT",
    engine: "TTS + Align",
    summary: "Studio-quality Khmer TTS voiceover with word-level aligned SRT and VTT subtitles.",
    bestFor: "Podcasts, CapCut/Premiere imports, custom video editing",
    speedHint: "Fast (~10–20s)",
    exampleTopics: [
      "សង្ខេបព័ត៌មាន AI ប្រចាំសប្ដាហ៍",
      "គន្លឹះរៀនភាសា C++ ពីសូន្យ",
      "ការណែនាំអំពី Docker ក្នុង ៦០ វិនាទី",
    ],
    exampleProjectSlugs: [],
  },
  {
    id: "cartoon-3d-world",
    number: 9,
    name: "2D Card-in-3D World",
    khmerLabel: "តុក្កតា 2D ក្នុងពិភព 3D",
    engine: "Three.js + Remotion",
    summary: "Expressive 2D character cards inside a Three.js 3D world rendered in Remotion.",
    bestFor: "Dev comedy, code review skits, standout 2.5D Reels & Shorts",
    speedHint: "Medium (~1–2m)",
    exampleTopics: [
      "កែតែ ១ បន្ទាត់ទេ តែ Server ដាច់ទាំងអស់",
      "Code Review ១០០០ បន្ទាត់ Senior ឆ្លើយ LGTM",
      "Production ដាច់ម៉ោង ១២ យប់ តែ Local ដើរធម្មតា",
    ],
    exampleProjectSlugs: ["fix-one-line-cartoon3d", "lgtm-code-review-3d"],
  },
  {
    id: "moderngl-3d",
    number: 10,
    name: "Stylized 3D ModernGL",
    khmerLabel: "តុក្កតា 3D ModernGL",
    engine: "Python ModernGL",
    summary: "Hardware-accelerated stylized 3D worlds rendered locally via Python ModernGL.",
    bestFor: "Ultra-fast local 3D stories, abstract tech scenes, stylized explainers",
    speedHint: "GPU Fast (<10s)",
    exampleTopics: [
      "ដំណើរ Packet ទិន្នន័យឆ្លងកាត់ Internet",
      "CPU និង GPU ខុសគ្នាយ៉ាងម៉េច?",
      "ហេតុអ្វី Memory Leak ធ្វើឱ្យកម្មវិធីគាំង?",
    ],
    exampleProjectSlugs: [],
  },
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
