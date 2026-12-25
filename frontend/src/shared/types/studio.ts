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

export type VideoStyleCategory = "reels" | "youtube" | "classic";

export interface VideoStyleOption {
  id: string;
  number: number;
  code: string;
  category: VideoStyleCategory;
  defaultFormat: "9:16" | "16:9";
  defaultDuration: string;
  accentColor: string;
  name: string;
  khmerLabel: string;
  engine: string;
  summary: string;
  khmerSummary: string;
  bestFor: string;
  khmerBestFor: string;
  visualPreviewHint: string;
  speedHint: string;
  exampleTopics: string[];
  exampleProjectSlugs: string[];
}

export const VIDEO_STYLES: VideoStyleOption[] = [
  {
    id: "reel-9a-sitcom",
    number: 9,
    code: "9A",
    category: "reels",
    defaultFormat: "9:16",
    defaultDuration: "45-60s",
    accentColor: "#FACC15",
    name: "2D Character Sitcom + Vector UI",
    khmerLabel: "តុក្កតា 2D កំប្លែង + Bot AI (San Tin)",
    engine: "Tier 0 Local 2D Rig",
    summary: "Cozy 2D room with expressive cartoon character swaps, error popups, and cute AI bot cards.",
    khmerSummary:
      "តុក្កតា 2D ក្នុងបន្ទប់ធ្វើការ/ដេក មានការប្ដូរទឹកមុខកំប្លែងរហ័ស (ភ្នែកក្រហម, ភ័យ !!, 💢, អំពូល 💡, វ៉ែនតាខ្មៅ 🕶️) លាយ Popup Error ❌ និងកាត Bot AI (ChatGPT, Claude, Gemini) ដោយមិនញ័ររូប និងចំណាយ $0។",
    bestFor: "Dev comedy, AI vs human skits, office & student life",
    khmerBestFor: "រឿងកំប្លែង Developer, ឈុត AI ប្រកែកគ្នា, ជីវិតសិស្ស និងអ្នកធ្វើការ",
    visualPreviewHint: "បន្ទប់កុំព្យូទ័រពេលយប់ · Zoom ៣ ជំហាន · Popup Error ❌ · កាត Bot ChatGPT/Claude/Gemini",
    speedHint: "Tier 0 ($0)",
    exampleTopics: [
      "Developer ខ្ជិល ប្រើ ChatGPT, Claude និង Gemini ឱ្យធ្វើការជំនួស",
      "រក Bug ១ ម៉ោង តាមពិតភ្លេច Semicolon តែមួយ",
      "ពេល Senior ប្រាប់ថា កូដនេះដើរលើម៉ាស៊ីនខ្ញុំតើ",
    ],
    exampleProjectSlugs: ["dev-comedy/it-guy-at-home", "dev-comedy/six-hours"],
  },
  {
    id: "reel-9b-ghibli",
    number: 9,
    code: "9B",
    category: "reels",
    defaultFormat: "9:16",
    defaultDuration: "45-60s",
    accentColor: "#22C55E",
    name: "Ghibli / Anime Contrast",
    khmerLabel: "គំនូរ Anime បែប Studio Ghibli",
    engine: "Anime Image / I2V",
    summary: "Soft painterly Studio Ghibli lighting turning everyday moments into nostalgic cinema.",
    khmerSummary:
      "រូបគំនូរ Anime ពន្លឺកក់ក្ដៅបែប Studio Ghibli បំប្លែងរឿងធម្មតាប្រចាំថ្ងៃនៅភ្នំពេញ ឱ្យមើលទៅស្អាតដូចភាពយន្ត និងទាក់ទាញអារម្មណ៍អ្នកមើល។",
    bestFor: "Life advice, nostalgia, Phnom Penh moments, relatable struggles",
    khmerBestFor: "ពាក្យលើកទឹកចិត្ត, អនុស្សាវរីយ៍, ជីវិតប្រចាំថ្ងៃនៅភ្នំពេញ",
    visualPreviewHint: "ពន្លឺថ្ងៃលិចកក់ក្ដៅ · ផ្ទៃមេឃពពក Ghibli · ចលនាយឺតៗស្ងប់អារម្មណ៍",
    speedHint: "Fast (~30s)",
    exampleTopics: [
      "ពេលនឿយហត់ពីការងារ ឈប់បន្តិចក៏មិនមែនជាការចុះចាញ់ដែរ",
      "ភ្លៀងល្ងាចនៅភ្នំពេញ និងគំនិត ៣ យ៉ាងដែលគួរគិត",
      "ហេតុអ្វីមនុស្សធំមិនសូវនិយាយពេលហត់?",
    ],
    exampleProjectSlugs: [],
  },
  {
    id: "reel-9c-claymation",
    number: 9,
    code: "9C",
    category: "reels",
    defaultFormat: "9:16",
    defaultDuration: "30-45s",
    accentColor: "#F97316",
    name: "Claymation / Stop-Motion",
    khmerLabel: "តុក្កតាដីឥដ្ឋ Stop-Motion",
    engine: "Clay I2V / 24fps",
    summary: "Tactile handmade clay stop-motion look with warm studio lighting and playful charm.",
    khmerSummary:
      "រូបតុក្កតាដីឥដ្ឋធ្វើដោយដៃ មានស្នាមម្រាមដៃស្រាលៗ និងចលនា 24fps មើលទៅគួរឱ្យស្រឡាញ់ ប្លែកភ្នែក និងកំប្លែង។",
    bestFor: "Funny micro-stories, cute animal POV, cozy twists",
    khmerBestFor: "រឿងខ្លីកំប្លែង, តុក្កតាសត្វគួរឱ្យស្រឡាញ់, រឿងអប់រំខ្លីៗ",
    visualPreviewHint: "តុក្កតាដីឥដ្ឋពន្លឺស្ទូឌីយោ · ចលនា Stop-Motion 24fps",
    speedHint: "Cloud AI",
    exampleTopics: [
      "ឆ្មាខ្ជិលសម្លឹងមើលម្ចាស់ធ្វើការម៉ោង ២ យប់",
      "កាហ្វេ ១ កែវ មុនពេលប្រជុំថ្ងៃច័ន្ទ",
      "រឿងខ្លី ៣០ វិនាទី អំពីការចែករំលែក",
    ],
    exampleProjectSlugs: [],
  },
  {
    id: "reel-9d-pixar-twist",
    number: 9,
    code: "9D",
    category: "reels",
    defaultFormat: "9:16",
    defaultDuration: "45-60s",
    accentColor: "#3B82F6",
    name: "Pixar 3D Twist Mini-Movie",
    khmerLabel: "រឿងខ្លី 3D Pixar មានចំណុចភ្ញាក់ផ្អើល",
    engine: "Pixar 3D / Keyframes",
    summary: "Expressive big-eyed 3D characters with warm lighting and a punchy 3-second twist ending.",
    khmerSummary:
      "តុក្កតា 3D ភ្នែកធំៗ ពន្លឺស្អាតដូចកុន Pixar រៀបចំសាច់រឿងខ្លី ៣៥–៥៥ វិនាទី ដែលមានចំណុចភ្ញាក់ផ្អើល ឬមេរៀនចាក់ដោតនៅចុងក្រោយ។",
    bestFor: "Moral twists, family stories, heartwarming shorts",
    khmerBestFor: "រឿងអប់រំខ្លីៗ, រឿងគ្រួសារ, មិត្តភាព និងចំណុចភ្ញាក់ផ្អើលចុងក្រោយ",
    visualPreviewHint: "តួអង្គ 3D ភ្នែកធំ · ពន្លឺ Rim Light កក់ក្ដៅ · ឈុតបញ្ចប់ភ្ញាក់ផ្អើល",
    speedHint: "Medium (~1–2m)",
    exampleTopics: [
      "ប៉ាខ្ញុំមិនដែលប្រាប់ថាហត់ទេ តែស្បែកជើងគាត់ប្រាប់ការពិត",
      "Password រឹងមាំពេក ចាំខ្លួនឯងអត់បាន",
      "មិត្តភក្ដិដែលជួយអ្នកស្ងាត់ៗ ពេលអ្នកធ្លាក់ខ្លួន",
    ],
    exampleProjectSlugs: ["dev-comedy/too-strong-password-3d"],
  },
  {
    id: "reel-9e-facts-whatif",
    number: 9,
    code: "9E",
    category: "reels",
    defaultFormat: "9:16",
    defaultDuration: "30-45s",
    accentColor: "#06B6D4",
    name: "Mind-Bending Facts & What-If",
    khmerLabel: "ចំណេះដឹងប្លែកៗ និង «ចុះបើ...»",
    engine: "Sim Visuals + Pills",
    summary: "Instant 0–2s curiosity hook with surreal science visuals and crisp stat callouts.",
    khmerSummary:
      "វីដេអូខ្លីចាប់អារម្មណ៍តាំងពីវិនាទីទី ១ ដោយបង្ហាញចំណេះដឹងវិទ្យាសាស្ត្រប្លែកៗ ឬសាកល្បងសំណួរ «ចុះបើ...» ជាមួយលេខស្ថិតិច្បាស់ៗ។",
    bestFor: "Science facts, What-If scenarios, space & nature trivia",
    khmerBestFor: "ចំណេះដឹងវិទ្យាសាស្ត្រ, ភពផែនដី, អវកាស និងសំណួរ «ចុះបើ...»",
    visualPreviewHint: "Hook ២ វិនាទីដំបូង · រូប 3D វិទ្យាសាស្ត្រ · កាតលេខស្ថិតិច្បាស់ៗ",
    speedHint: "Fast (~30s)",
    exampleTopics: [
      "ចុះបើផែនដីឈប់វិលតែ ១ វិនាទី តើមានអ្វីកើតឡើង?",
      "ហេតុអ្វីខួរក្បាលយើងភ្លេចឈ្មោះមនុស្សលឿនជាងមុខ?",
      "ការពិត ៣ យ៉ាងអំពីមហាសមុទ្រ ដែលអ្នកមិនធ្លាប់ដឹង",
    ],
    exampleProjectSlugs: [],
  },
  {
    id: "reel-9f-stoic-psych",
    number: 9,
    code: "9F",
    category: "reels",
    defaultFormat: "9:16",
    defaultDuration: "30-45s",
    accentColor: "#DC2626",
    name: "Stoic & Dark Psychology",
    khmerLabel: "ចិត្តវិទ្យា និងគំនិតរឹងមាំ (Noir)",
    engine: "Graphic Novel / Drift",
    summary: "High-contrast dark graphic-novel visuals paired with calm, sharp psychological insights.",
    khmerSummary:
      "គំនូរងងឹតបែប Graphic Novel / Noir លាយសំឡេងស្ងប់ស្ងាត់មុតស្រួច ពន្យល់ពីចិត្តវិទ្យាមនុស្ស វិន័យខ្លួនឯង និងវិធីទប់ទល់នឹងសម្ពាធជីវិត។",
    bestFor: "Psychology, stoicism, discipline, breaking bad habits",
    khmerBestFor: "ចិត្តវិទ្យាមនុស្ស, វិន័យខ្លួនឯង, ការគ្រប់គ្រងអារម្មណ៍",
    visualPreviewHint: "គំនូរងងឹត Contrast ខ្ពស់ · ពន្លឺគែមពណ៌មាស/ក្រហម · សំឡេងស្ងប់មុត",
    speedHint: "Fast (~25s)",
    exampleTopics: [
      "វិធី ៣ យ៉ាងដឹងថាអ្នកណាម្នាក់កំពុងកុហកអ្នកតាមចិត្តវិទ្យា",
      "ហេតុអ្វីអ្នកគួរឈប់ពន្យល់ខ្លួនឯងប្រាប់មនុស្សគ្រប់គ្នា",
      "ទម្លាប់ម៉ោង ២ យប់ដែលកំពុងបំផ្លាញការផ្ដោតអារម្មណ៍របស់អ្នក",
    ],
    exampleProjectSlugs: [],
  },
  {
    id: "reel-9g-ai-bite",
    number: 9,
    code: "9G",
    category: "reels",
    defaultFormat: "9:16",
    defaultDuration: "30-45s",
    accentColor: "#6366F1",
    name: "30s AI Tool / Tech Bite",
    khmerLabel: "ណែនាំ AI Tool និងគន្លឹះកូដ ៣០ វិនាទី",
    engine: "Tier 0 Local UI",
    summary: "Crisp dark UI zoom, before/after split, and animated cursor highlights.",
    khmerSummary:
      "បង្ហាញអេក្រង់ UI ពិត Zoom ចំចំណុចសំខាន់ៗ ប្រៀបធៀបមុន និងក្រោយ ដើម្បីណែនាំ AI Tool ថ្មីៗ ឬគន្លឹះសរសេរកូដរហ័ស ($0)។",
    bestFor: "New AI tools, coding shortcuts, productivity hacks",
    khmerBestFor: "ណែនាំ AI Tool ឥតគិតថ្លៃ, គន្លឹះ VS Code/Git, តិចនិកការងារលឿន",
    visualPreviewHint: "ផ្ទៃ Dark UI #0F1115 · Zoom ចំប៊ូតុង · Highlight តាមសំឡេង",
    speedHint: "Tier 0 ($0)",
    exampleTopics: [
      "GitHub Student Pack ឥតគិតថ្លៃអ្វីខ្លះសម្រាប់និស្សិត IT?",
      "៣ Shortcut ក្នុង VS Code ដែលជួយសរសេរកូដលឿនជាងមុន ២ ដង",
      "AI Tool ឥតគិតថ្លៃ ១ ដែលជួយធ្វើស្លាយក្នុង ២ នាទី",
    ],
    exampleProjectSlugs: ["dev-tools/github-student-pack", "c++/part-1-before-learning-code"],
  },
  {
    id: "reel-9h-meme-loop",
    number: 9,
    code: "9H",
    category: "reels",
    defaultFormat: "9:16",
    defaultDuration: "15-20s",
    accentColor: "#EC4899",
    name: "Absurdist Hybrid Meme Loop",
    khmerLabel: "វីដេអូកំប្លែងខ្លី Loop វិលជុំ",
    engine: "Short I2V + SFX",
    summary: "Snappy 15–30s surreal visual gag engineered to loop seamlessly for high replay rate.",
    khmerSummary:
      "វីដេអូកំប្លែងខ្លីៗ ១៥–៣០ វិនាទី មានឈុតប្លែកៗ និងសំឡេង SFX ទាន់ចិត្ត រៀបចំឱ្យចប់ភ្ជាប់ដើមវិញរលូន (Loop) ឱ្យគេមើលម្ដងហើយម្ដងទៀត។",
    bestFor: "Viral comedy, meme skits, quick relatable jokes",
    khmerBestFor: "វីដេអូកំប្លែងខ្លីៗ, Trend Meme, រឿងសើចប្រចាំថ្ងៃ",
    visualPreviewHint: "១៥–២៥ វិនាទី · កាត់លឿន · ចុងភ្ជាប់ដើមវិលជុំ (Seamless Loop)",
    speedHint: "Fast (~20s)",
    exampleTopics: [
      "មិត្តភក្ដិប្រាប់ថា ៥ នាទីទៀតដល់ តែទើបងើបពីគេង",
      "ថ្ងៃនេះញ៉ាំអី? សំណួរដែលពិបាកឆ្លើយជាងគណិតវិទ្យា",
      "ពេលមេសួរថា Project រួចនៅ?",
    ],
    exampleProjectSlugs: [
      "real-life-comedy/five-minutes-away",
      "real-life-comedy/what-to-eat-genz",
    ],
  },
  {
    id: "yt-11a-anime-doc",
    number: 11,
    code: "11A",
    category: "youtube",
    defaultFormat: "16:9",
    defaultDuration: "5-10min",
    accentColor: "#FACC15",
    name: "Cinematic Anime Documentary",
    khmerLabel: "ឯកសារ Anime ចិត្តវិទ្យា និងអភិវឌ្ឍខ្លួន",
    engine: "Image + Ken Burns",
    summary: "Atmospheric Shinkai/Ghibli-inspired 16:9 documentary with Khmer chapter cards and callout pills.",
    khmerSummary:
      "វីដេអូ YouTube វែង 16:9 បែបគំនូរ Anime ស្អាតៗ មានចលនា Ken Burns យឺតៗ កាតជំពូកពណ៌មាស និងសំឡេងស្ងប់ស្ងាត់ ស័ក្តិសមបំផុតសម្រាប់វីដេអូអភិវឌ្ឍខ្លួន។",
    bestFor: "Psychology, self-improvement, habits, life lessons",
    khmerBestFor: "ចិត្តវិទ្យា, ការអភិវឌ្ឍខ្លួន, ទម្លាប់ល្អ, សុខភាពផ្លូវចិត្ត",
    visualPreviewHint: "16:9 Anime ពន្លឺមាស · កាតជំពូកជ្រុងឆ្វេង · គ្មានអក្សរពេញអេក្រង់ + .srt",
    speedHint: "Fast (~1–2m)",
    exampleTopics: [
      "គេង ៨ ម៉ោង តែនៅតែហត់? ៥ មូលហេតុលាក់កំបាំង និង ៤ ជំហានស្ដារថាមពល",
      "ហេតុអ្វីអ្នកដឹងថាគួរធ្វើ តែនៅតែពន្យារពេល? (Procrastination)",
      "ទម្លាប់តូចៗ ៥ យ៉ាងដែលប្ដូរជីវិតអ្នកក្នុង ៩០ ថ្ងៃ",
    ],
    exampleProjectSlugs: ["youtube-daily/why-youre-always-tired-khmer"],
  },
  {
    id: "yt-11b-vector-explainer",
    number: 11,
    code: "11B",
    category: "youtube",
    defaultFormat: "16:9",
    defaultDuration: "5-10min",
    accentColor: "#14B8A6",
    name: "Flat Vector Explainer (Kurzgesagt)",
    khmerLabel: "គំនូរ Vector ពន្យល់វិទ្យាសាស្ត្រ",
    engine: "Vector / SVG + Image",
    summary: "Bold colorful 2D geometric illustrations on deep navy for science, health, and economics.",
    khmerSummary:
      "គំនូរ Vector 2D ពណ៌ស្រស់ស្អាតលើផ្ទៃខៀវចាស់ បែប Kurzgesagt ជួយពន្យល់ប្រធានបទពិបាកៗ (ខួរក្បាល, សុខភាព, សេដ្ឋកិច្ច) ឱ្យងាយយល់ភ្លាមៗ។",
    bestFor: "Science, brain & health, economics, big questions",
    khmerBestFor: "វិទ្យាសាស្ត្រ, ខួរក្បាល និងសុខភាព, សេដ្ឋកិច្ច និងលុយកាក់",
    visualPreviewHint: "ផ្ទៃខៀវចាស់ #0B1020 · គំនូរ Vector ពណ៌បៃតង-ទឹកក្រូច-មាស",
    speedHint: "Fast (~1–2m)",
    exampleTopics: [
      "តើដូប៉ាមីន (Dopamine) បញ្ជាខួរក្បាលអ្នកយ៉ាងម៉េច?",
      "អតិផរណា (Inflation) ជាអ្វី? ហេតុអ្វីលុយកាន់តែថោកទៅៗ?",
      "តើមានអ្វីកើតឡើងក្នុងខ្លួនអ្នកពេលអ្នកឈប់ញ៉ាំស្ករ ៣០ ថ្ងៃ?",
    ],
    exampleProjectSlugs: [],
  },
  {
    id: "yt-11c-whiteboard",
    number: 11,
    code: "11C",
    category: "youtube",
    defaultFormat: "16:9",
    defaultDuration: "5-10min",
    accentColor: "#2563EB",
    name: "Minimalist Whiteboard / Sketch",
    khmerLabel: "គំនូរគូសលើក្រដាសស (Whiteboard)",
    engine: "Tier 0 Local SVG",
    summary: "Warm off-white paper canvas with charcoal ink sketches and yellow/blue highlighter accents.",
    khmerSummary:
      "ផ្ទៃក្រដាសពណ៌សកក់ក្ដៅ គូសរូបខ្មៅដៃស្អាតៗ លាយហាយឡាយពណ៌លឿង និងខៀវ ងាយស្រួលមើល មិនឈឺភ្នែក សម្រាប់បង្រៀន និងសង្ខេបគំនិត។",
    bestFor: "Productivity, study systems, book summaries, personal finance",
    khmerBestFor: "វិធីរៀនឆ្លាតវៃ, គ្រប់គ្រងហិរញ្ញវត្ថុ, ផែនការជីវិត និងការងារ",
    visualPreviewHint: "ក្រដាសពណ៌ #F7F5EF · គំនូរទឹកខ្មៅ · ហាយឡាយពណ៌លឿង-ខៀវ",
    speedHint: "Tier 0 ($0)",
    exampleTopics: [
      "វិធីចាត់ចែងប្រាក់ខែ ៥០/៣០/២០ សម្រាប់អ្នកទើបចូលធ្វើការ",
      "បច្ចេកទេសរៀន Feynman Technique ដើម្បីចាំមេរៀនបានយូរ",
      "របៀបរៀបចំកាលវិភាគ ១ ថ្ងៃឱ្យធ្វើការបានច្រើនដោយមិនហត់",
    ],
    exampleProjectSlugs: [],
  },
  {
    id: "yt-11d-dark-editorial",
    number: 11,
    code: "11D",
    category: "youtube",
    defaultFormat: "16:9",
    defaultDuration: "5-10min",
    accentColor: "#3B82F6",
    name: "Dark Editorial / Vox Case Study",
    khmerLabel: "វិភាគអាជីវកម្ម និងក្រាហ្វិកទិន្នន័យ",
    engine: "Tier 0 HyperFrames",
    summary: "Dark charcoal editorial grid with layered cutouts, stat counters, timelines, and quote cards.",
    khmerSummary:
      "ផ្ទៃងងឹតបែបសារព័ត៌មាន Vox មានក្រាហ្វិកទិន្នន័យ តារាងប្រៀបធៀប និង Timeline សម្រាប់វិភាគអាជីវកម្ម ក្រុមហ៊ុនធំៗ និងឧស្សាហកម្មបច្ចេកវិទ្យា។",
    bestFor: "Business case studies, corporate downfalls, tech industry",
    khmerBestFor: "វិភាគក្រុមហ៊ុនធំៗ, មូលហេតុជោគជ័យ/ដួលរលំ, ទីផ្សារបច្ចេកវិទ្យា",
    visualPreviewHint: "ផ្ទៃក្រឡា #0F1115 · កាតកាសែត/ទិន្នន័យ · កាត់រហ័ស 220ms",
    speedHint: "Tier 0 ($0)",
    exampleTopics: [
      "ហេតុអ្វី Nokia ធ្លាប់គ្រប់គ្រងពិភពលោក តែចុងក្រោយបាត់មុខ?",
      "យុទ្ធសាស្ត្រដែលធ្វើឱ្យ NVIDIA ក្លាយជាក្រុមហ៊ុន AI លេខ ១",
      "មេរៀនអាជីវកម្ម ៥ យ៉ាងពីការកើនឡើងរបស់ Grab នៅអាស៊ីអាគ្នេយ៍",
    ],
    exampleProjectSlugs: [],
  },
  {
    id: "yt-11e-lofi-night",
    number: 11,
    code: "11E",
    category: "youtube",
    defaultFormat: "16:9",
    defaultDuration: "5-10min",
    accentColor: "#F59E0B",
    name: "Cozy Lo-Fi Night Talk",
    khmerLabel: "ជជែកពេលយប់បែប Lo-Fi កក់ក្ដៅ",
    engine: "Image + Slow Drift",
    summary: "Warm desk lamp, rain on Phnom Penh window, steaming coffee, ultra-calm pacing.",
    khmerSummary:
      "បន្ទប់ភ្លើងលឿងកក់ក្ដៅ មានភ្លៀងធ្លាក់តាមបង្អួច និងកាហ្វេក្ដៅៗ ជាមួយសំឡេងនិយាយស្រទន់យឺតៗ សម្រាប់ស្ដាប់ពេលយប់ ឬមុនចូលគេង។",
    bestFor: "Mental health, stoicism, sleep & rest, late-night reflections",
    khmerBestFor: "ការសម្រាកផ្លូវចិត្ត, ទស្សនវិជ្ជា Stoic, ជជែកពេលយប់មុនគេង",
    visualPreviewHint: "ភ្លើងតុពណ៌ទឹកក្រូច · ភ្លៀងលើកញ្ចក់ · ភ្លេង Rhodes ស្រទន់",
    speedHint: "Fast (~1m)",
    exampleTopics: [
      "សម្រាប់អ្នកដែលកំពុងនឿយហត់នឹងជីវិតក្នុងវ័យ ២០–៣០ ឆ្នាំ",
      "សិល្បៈនៃការនៅម្នាក់ឯងដោយមិនមានអារម្មណ៍ឯកា",
      "ឈប់ប្រៀបធៀបជីវិតខ្លួនឯងជាមួយអ្នកដទៃលើបណ្ដាញសង្គម",
    ],
    exampleProjectSlugs: [],
  },
  {
    id: "yt-11f-neotech-ai",
    number: 11,
    code: "11F",
    category: "youtube",
    defaultFormat: "16:9",
    defaultDuration: "5-10min",
    accentColor: "#06B6D4",
    name: "Neo-Tech / AI Workflow Teardown",
    khmerLabel: "បច្ចេកវិទ្យាអនាគត និង AI Architecture",
    engine: "Tier 0 UI / Diagrams",
    summary: "Sleek dark glass UI, holographic 3D architecture diagrams, cyan & indigo accents.",
    khmerSummary:
      "រចនាប័ទ្មបច្ចេកវិទ្យាទំនើប ផ្ទៃកញ្ចក់ងងឹត និងដ្យាក្រាមប្រព័ន្ធពណ៌ខៀវភ្លឺ សម្រាប់ពន្យល់ AI Workflow, System Design និងបង្រៀនសរសេរកូដស៊ីជម្រៅ។",
    bestFor: "AI workflows, coding deep dives, system design, future tech",
    khmerBestFor: "បង្រៀន AI Automation, System Design, Backend & Architecture",
    visualPreviewHint: "ផ្ទៃ Dark Glass · ដ្យាក្រាម Cyan/Indigo · Highlight តាមសំឡេង",
    speedHint: "Tier 0 ($0)",
    exampleTopics: [
      "របៀបបង្កើត AI Agent ធ្វើការស្វ័យប្រវត្តិពីសូន្យ",
      "ស្ថាបត្យកម្ម Backend ដែលអាចទ្រាំទ្រអ្នកប្រើ ១ លាននាក់",
      "MCP និង AI Coding Workflow ឆ្នាំ 2026 សម្រាប់ Developer",
    ],
    exampleProjectSlugs: [],
  },
  {
    id: "yt-11g-3d-diorama",
    number: 11,
    code: "11G",
    category: "youtube",
    defaultFormat: "16:9",
    defaultDuration: "5-10min",
    accentColor: "#F97316",
    name: "3D Isometric Diorama / Clay",
    khmerLabel: "បន្ទប់ 3D ខ្នាតតូច (Isometric Diorama)",
    engine: "3D Image / Blender",
    summary: "Stylized miniature 3D rooms and desks with soft studio bounce light and warm pastels.",
    khmerSummary:
      "បន្ទប់ 3D ខ្នាតតូចស្អាតៗ ដូចរបស់លេង Clay/Pixar ពន្លឺភ្លឺស្រស់ថ្លា ស័ក្តិសមសម្រាប់និទានរឿងការងារ Startup និងដំបូន្មានជីវិតប្រចាំថ្ងៃ។",
    bestFor: "Career stories, startup journeys, everyday life advice",
    khmerBestFor: "រឿងការងារ, ដំណើរ Startup, ដំបូន្មានជីវិតប្រចាំថ្ងៃ",
    visualPreviewHint: "បន្ទប់ 3D Isometric ខ្នាតតូច · ពន្លឺ Pastel ទន់ភ្លន់",
    speedHint: "Fast (~1–2m)",
    exampleTopics: [
      "ដំណើរពី Junior Developer ទៅ Senior ក្នុងរយៈពេល ៣ ឆ្នាំ",
      "កំហុស ៥ យ៉ាងរបស់អ្នកចាប់ផ្ដើម Freelance ដំបូង",
      "របៀបរៀបចំបរិយាកាសធ្វើការឱ្យចង់ធ្វើការរាល់ថ្ងៃ",
    ],
    exampleProjectSlugs: [],
  },
  {
    id: "yt-11h-noir-mystery",
    number: 11,
    code: "11H",
    category: "youtube",
    defaultFormat: "16:9",
    defaultDuration: "5-10min",
    accentColor: "#DC2626",
    name: "Noir Mystery & Dark Psychology",
    khmerLabel: "អាថ៌កំបាំង និងចិត្តវិទ្យាងងឹត (Noir)",
    engine: "Image + Ken Burns",
    summary: "High-contrast chiaroscuro shadows, rain-slicked streets, and crimson evidence overlays.",
    khmerSummary:
      "ពន្លឺងងឹតបែបរឿងស៊ើបអង្កេត (Noir) លាយពណ៌ក្រហមដិត សម្រាប់និយាយពីចិត្តវិទ្យាងងឹត វិភាគល្បិចបោកប្រាស់អនឡាញ ឬរឿងពិតអាថ៌កំបាំង។",
    bestFor: "Dark psychology, scam breakdowns, mysteries, true stories",
    khmerBestFor: "ចិត្តវិទ្យាងងឹត, វិភាគល្បិចបោកប្រាស់, រឿងស៊ើបអង្កេតពិត",
    visualPreviewHint: "ស្រមោលងងឹត Chiaroscuro · របារពណ៌ក្រហម #DC2626 · ភ្លេងតានតឹងស្រាល",
    speedHint: "Fast (~1–2m)",
    exampleTopics: [
      "ល្បិចចិត្តវិទ្យា ៥ យ៉ាងដែលក្រុមបោកប្រាស់អនឡាញប្រើលើជនរងគ្រោះ",
      "Dark Psychology: របៀបការពារខ្លួនពីការបង្គាប់បញ្ជាអារម្មណ៍",
      "រឿងពិតអាថ៌កំបាំងបំផុតក្នុងប្រវត្តិសាស្ត្រសន្តិសុខអ៊ីនធឺណិត",
    ],
    exampleProjectSlugs: [],
  },
  {
    id: "yt-11i-2d-sitcom",
    number: 11,
    code: "11I",
    category: "youtube",
    defaultFormat: "16:9",
    defaultDuration: "5-10min",
    accentColor: "#FACC15",
    name: "2D Character Sitcom Episode",
    khmerLabel: "រឿងតុក្កតា 2D Developer វែង (San Tin)",
    engine: "Tier 0 Local 2D Rig",
    summary: "Full 5–10 min 16:9 animated sitcom episode with bold 2D character, vector popups, and AI bot dialogue.",
    khmerSummary:
      "សាច់រឿងកំប្លែង 2D វែង (៥–១០ នាទី) ដូចរឿង San Tin — មានតួអង្គ Developer ប្ដូរទឹកមុខកំប្លែង ឈុតជួប Bug ឈុតប្រជុំជាមួយ Bot AI និងអក្សរខ្មែររត់ខាងក្រោម ($0)។",
    bestFor: "Dev comedy series, AI vs human episodes, tech storytelling",
    khmerBestFor: "ស៊េរីកំប្លែង Developer, ឈុត AI ឈ្លោះគ្នា, រឿងតុក្កតាបច្ចេកវិទ្យា",
    visualPreviewHint: "16:9 បន្ទប់ដេកពេលយប់ · តួអង្គ 2D · កាត ChatGPT/Claude/Gemini + អក្សរខ្មែរ",
    speedHint: "Tier 0 ($0)",
    exampleTopics: [
      "Part 1: Developer ខ្ជិល តែចង់ក្លាយជាសេដ្ឋីដោយប្រើ AI ៣ ក្បាល",
      "Part 2: ពេល AI ទាំង ៣ ចាប់ផ្ដើមឈ្លោះគ្នាពេល Fix Bug",
      "ថ្ងៃដំបូងរបស់ Junior Dev ក្នុងក្រុមហ៊ុនធំ",
    ],
    exampleProjectSlugs: ["dev-comedy/lgtm-code-review-3d", "dev-comedy/it-guy-at-home"],
  },
  {
    id: "yt-11j-history-doc",
    number: 11,
    code: "11J",
    category: "youtube",
    defaultFormat: "16:9",
    defaultDuration: "5-10min",
    accentColor: "#D97706",
    name: "Historical & Map Documentary",
    khmerLabel: "ឯកសារប្រវត្តិសាស្ត្រ និងផែនទី",
    engine: "Maps + Ken Burns",
    summary: "Animated historical maps, warm parchment tones, and 3D-styled reconstructions.",
    khmerSummary:
      "ប្រើផែនទីមានចលនា ពណ៌ក្រដាសបុរាណ និងរូបភាពស្ថាបត្យកម្មប្រវត្តិសាស្ត្រ សម្រាប់និទានរឿងអរិយធម៌បុរាណ ប្រវត្តិសាស្ត្រខ្មែរ និងភូមិសាស្ត្រនយោបាយ។",
    bestFor: "History, ancient logistics, lost civilizations, geopolitics",
    khmerBestFor: "ប្រវត្តិសាស្ត្រខ្មែរ និងពិភពលោក, អរិយធម៌បុរាណ, ភូមិសាស្ត្រ",
    visualPreviewHint: "ផែនទីមានចលនា · ពណ៌មាសចាស់ #D97706 · តន្ត្រីឯកសារ",
    speedHint: "Fast (~1–2m)",
    exampleTopics: [
      "ប្រព័ន្ធធារាសាស្ត្រដ៏អស្ចារ្យរបស់អាណាចក្រអង្គរដំណើរការយ៉ាងម៉េច?",
      "ផ្លូវជំនួញសូត្របុរាណដែលប្ដូរប្រវត្តិសាស្ត្រពិភពលោក",
      "ប្រវត្តិកំណើតអ៊ីនធឺណិតពីឆ្នាំ 1969 ដល់សព្វថ្ងៃ",
    ],
    exampleProjectSlugs: [],
  },
  {
    id: "yt-11k-dark-fantasy",
    number: 11,
    code: "11K",
    category: "youtube",
    defaultFormat: "16:9",
    defaultDuration: "5-10min",
    accentColor: "#EAB308",
    name: "Dark Fantasy / Graphic Novel",
    khmerLabel: "គំនូរសៀវភៅកំប្លែង និងទស្សនវិជ្ជា",
    engine: "Comic Panels / I2V",
    summary: "Ink-heavy graphic novel panels with dramatic shadows and burnt gold rim light.",
    khmerSummary:
      "គំនូរសៀវភៅ Comic ងងឹតមានថាមពល ពន្លឺមាសឆេះដិតៗ ស័ក្តិសមសម្រាប់និទានទស្សនវិជ្ជាជ្រៅៗ រឿងព្រេងនិទាន និងសាច់រឿងបំផុសគំនិត។",
    bestFor: "Philosophy lore, deep fiction, mythology, mindset epics",
    khmerBestFor: "ទស្សនវិជ្ជា, រឿងព្រេងនិទាន, សាច់រឿងវីរភាព និងគំនិតជ្រៅៗ",
    visualPreviewHint: "បន្ទះគំនូរ Comic · ស្រមោលដិត · ពន្លឺមាស #EAB308",
    speedHint: "Fast (~1–2m)",
    exampleTopics: [
      "មេរៀនជីវិត ៧ យ៉ាងពីទស្សនវិជ្ជាសង្គ្រាម Sun Tzu",
      "រឿងនិទានអំពីអ្នកចម្បាំងដែលឈ្នះចិត្តខ្លួនឯង",
      "ហេតុអ្វីភាពលំបាកបង្កើតមនុស្សរឹងមាំ?",
    ],
    exampleProjectSlugs: [],
  },
  {
    id: "yt-11l-whatif-sim",
    number: 11,
    code: "11L",
    category: "youtube",
    defaultFormat: "16:9",
    defaultDuration: "5-10min",
    accentColor: "#38BDF8",
    name: "What-If Science Simulation",
    khmerLabel: "វីដេអូសាកល្បងវិទ្យាសាស្ត្រ «ចុះបើ...»",
    engine: "3D Sim + Counters",
    summary: "Stylized 3D scientific simulations with split-screen comparisons and live scale counters.",
    khmerSummary:
      "រូបភាព 3D សាកល្បងវិទ្យាសាស្ត្រ និងប្រៀបធៀបមុន-ក្រោយ ជាមួយលេខរាប់ច្បាស់ៗ សម្រាប់បកស្រាយសំណួរ «ចុះបើរឿងនេះកើតឡើងមែន?»។",
    bestFor: "What-If scenarios, physics/Earth sims, tech stress tests",
    khmerBestFor: "សំណួរ «ចុះបើ...», វិទ្យាសាស្ត្រផែនដី, បច្ចេកវិទ្យា និងអវកាស",
    visualPreviewHint: "រូប 3D Simulation · ប្រៀបធៀបឆ្វេង-ស្ដាំ · កុងទ័រលេខ",
    speedHint: "Medium (~2m)",
    exampleTopics: [
      "ចុះបើអ៊ីនធឺណិតលើពិភពលោកដាច់ទាំងអស់ ៣០ ថ្ងៃ?",
      "ចុះបើមនុស្សអាចរស់បាន ៥០០ ឆ្នាំ តើសង្គមនឹងប្រែជាយ៉ាងណា?",
      "ចុះបើទឹកសមុទ្រស្រកចុះ ១០០ ម៉ែត្រ?",
    ],
    exampleProjectSlugs: [],
  },
  {
    id: "yt-11m-full-book",
    number: 11,
    code: "11M",
    category: "youtube",
    defaultFormat: "16:9",
    defaultDuration: "20-60min",
    accentColor: "#D97706",
    name: "Full Book Reading / Audiobook",
    khmerLabel: "អានសៀវភៅពេញ (មិនមែនសង្ខេប)",
    engine: "Chunked Audiobook",
    summary: "Full verbatim chapter-by-chapter Khmer book reading (20–120m+) with calm desk visuals and soft ambient audio.",
    khmerSummary:
      "អានសៀវភៅពេញគ្រប់ជំពូក គ្រប់សាច់រឿង និងឧទាហរណ៍ (មិនកាត់សង្ខេប) ជាមួយបរិយាកាសតុអានសៀវភៅកក់ក្ដៅ សំឡេងខ្មែរស្ងប់ស្ងាត់ និងជំពូក YouTube ច្បាស់លាស់ (២០–១២០+ នាទី)។",
    bestFor: "Full book readings, chapter-by-chapter Khmer audiobooks",
    khmerBestFor: "អានសៀវភៅពេញ, Audiobook ភាសាខ្មែរ, ស្ដាប់វែងមុនគេង ឬពេលធ្វើដំណើរ",
    visualPreviewHint: "តុឈើ + សៀវភៅបើក + ចង្កៀងលឿង · អានពេញមិនសង្ខេប · ២០–១២០+ នាទី",
    speedHint: "Long-Form Chunked",
    exampleTopics: [
      "អានសៀវភៅពេញ៖ អាថ៌កំបាំងច្បាប់ទាក់ទាញ (The Secret)",
      "អានសៀវភៅពេញ៖ Atomic Habits ជំពូកទី ១–៣",
      "អានសៀវភៅពេញ៖ The Psychology of Money (ភាគ ១)",
    ],
    exampleProjectSlugs: [],
  },
  {
    id: "yt-11n-book-summary",
    number: 11,
    code: "11N",
    category: "youtube",
    defaultFormat: "16:9",
    defaultDuration: "5-10min",
    accentColor: "#10B981",
    name: "Summary Video (Book, NotebookLM, Web & PDF)",
    khmerLabel: "សង្ខេបសៀវភៅ, Link NotebookLM / Gemini ឬ Web",
    engine: "Image + Ken Burns",
    summary: "Structured 8–15 min Khmer summary video from any book, NotebookLM/Gemini link, web article, PDF, or podcast.",
    khmerSummary:
      "សង្ខេបសៀវភៅ, Link NotebookLM / Gemini, វេបសាយ (Web), PDF អត្ថបទ ឬ Podcast ចែកជា ៥–៧ ជំពូកច្បាស់លាស់ មានចំណុចអនុវត្តជាក់ស្ដែង រូបភាព Anime ស្អាតៗ និងបញ្ជាក់ប្រភពដើមត្រឹមត្រូវ។",
    bestFor: "Books, NotebookLM/Gemini links, web articles, PDFs, research papers & podcasts",
    khmerBestFor: "សង្ខេបសៀវភៅ, Link NotebookLM / Gemini, Web, PDF, អត្ថបទ និង Podcast",
    visualPreviewHint: "16:9 រូបតំណាងគោលការណ៍ស្នូល · កាតជំពូក ១–៥ · បញ្ជាក់ប្រភពដើមក្នុង post.txt",
    speedHint: "Fast (~1–2m)",
    exampleTopics: [
      "សង្ខេបសៀវភៅ៖ Atomic Habits — វិធីបង្កើតទម្លាប់ល្អ ១% រាល់ថ្ងៃ",
      "សង្ខេបពី NotebookLM / Gemini Link៖ [បិទភ្ជាប់ Link ឬឯកសារនៅទីនេះ]",
      "សង្ខេបពី Web / PDF៖ ចិត្តវិទ្យានៃលុយ (The Psychology of Money)",
    ],
    exampleProjectSlugs: ["youtube-daily/the-secret-law-of-attraction-khmer"],
  },
  {
    id: "stickman",
    number: 1,
    code: "1",
    category: "classic",
    defaultFormat: "9:16",
    defaultDuration: "45-60s",
    accentColor: "#64748B",
    name: "Story Stick-Cartoon / Chibi",
    khmerLabel: "តុក្កតាតួដំបង និង Chibi 2D",
    engine: "render_stickman / chibi",
    summary: "Minimal hand-drawn stick figures or cute Chibi 2D characters with expressive poses and props.",
    khmerSummary:
      "តុក្កតាតួដំបង ឬតុក្កតា Chibi ក្បាលធំៗគួរឱ្យស្រឡាញ់ មានចលនាដៃជើង និងប្រអប់សារកំប្លែង រហ័ស និងច្បាស់ល្អ។",
    bestFor: "Funny dev stories, office comedy, quick tech explainers",
    khmerBestFor: "រឿងកំប្លែងខ្លីៗ, ប្រវត្តិបច្ចេកវិទ្យា, ពន្យល់គំនិតងាយៗ",
    visualPreviewHint: "តុក្កតា Stickman / Chibi 2D · ប្រអប់ពាក្យសម្ដី · Render លឿន",
    speedHint: "Fast (~20–30s)",
    exampleTopics: [
      "មូលហេតុដែលគេហៅថា Computer Bug ឆ្នាំ 1947",
      "Deploy កូដថ្ងៃសុក្រម៉ោង ៥ ល្ងាច",
      "Vibe Coding ជាមួយ AI វិលជុំមិនចេះចប់",
    ],
    exampleProjectSlugs: ["dev-comedy/six-hours"],
  },
  {
    id: "pixar-3d",
    number: 3,
    code: "3",
    category: "classic",
    defaultFormat: "9:16",
    defaultDuration: "45-60s",
    accentColor: "#8B5CF6",
    name: "3D Pixar / ModernGL / 2D-in-3D",
    khmerLabel: "តុក្កតា 3D Local (Pixar / Remotion)",
    engine: "SceneKit / Three.js / ModernGL",
    summary: "Local 3D stylized characters and 2D-in-3D cartoon worlds rendered directly on your Mac.",
    khmerSummary:
      "បង្កើតតុក្កតា 3D ឬតុក្កតា 2D ក្នុងពិភព 3D ផ្ទាល់លើម៉ាស៊ីន Mac (SceneKit, Three.js + Remotion ឬ ModernGL) ស្អាត និងមិនអស់ថ្លៃ Cloud API។",
    bestFor: "Late-night dev tales, code review comedy, standout 3D reels",
    khmerBestFor: "រឿងកំប្លែង 3D, Code Review, ឈុត Debug ម៉ោង ២ យប់",
    visualPreviewHint: "ពិភព 3D Local · តួអង្គស្អាតដូចកុន · Render លើ Mac ផ្ទាល់",
    speedHint: "Medium (~1–2m)",
    exampleTopics: [
      "Code Review ១០០០ បន្ទាត់ Senior ឆ្លើយ LGTM",
      "Password រឹងមាំពេក ចាំខ្លួនឯងអត់បាន",
      "កែតែ ១ បន្ទាត់ទេ តែ Server ដាច់ទាំងអស់",
    ],
    exampleProjectSlugs: [
      "dev-comedy/lgtm-code-review-3d",
      "dev-comedy/too-strong-password-3d",
    ],
  },
  {
    id: "coding-tutorial",
    number: 5,
    code: "5",
    category: "classic",
    defaultFormat: "9:16",
    defaultDuration: "45-60s",
    accentColor: "#0EA5E9",
    name: "Coding / UI-UX / AI News",
    khmerLabel: "បង្រៀនសរសេរកូដ និងបច្ចេកវិទ្យា",
    engine: "Visual Studio (scene.m)",
    summary: "Crisp code blocks, architecture diagrams, and animated UI callouts synced to voice.",
    khmerSummary:
      "បង្ហាញប្រអប់កូដច្បាស់ៗ ដ្យាក្រាមប្រព័ន្ធ និងចំណុច Highlight តាមសំឡេងនិយាយ សម្រាប់បង្រៀន C++, Go, React, Backend និងព័ត៌មាន AI។",
    bestFor: "Coding series, backend tutorials, system design, AI news",
    khmerBestFor: "មេរៀនសរសេរកូដ (C++, Python, Web), ព័ត៌មាន AI និង UI/UX",
    visualPreviewHint: "ប្រអប់កូដ + Terminal ច្បាស់ · ដ្យាក្រាមមានចលនា · សំឡេងខ្មែរច្បាស់",
    speedHint: "Fast (~20–35s)",
    exampleTopics: [
      "មុនរៀនសរសេរកូដ ត្រូវដឹងអ្វីខ្លះ?",
      "Pointer និង Memory ក្នុង C++ ងាយយល់បំផុត",
      "Redis Caching ជួយឱ្យ API លឿន ១០ ដង",
    ],
    exampleProjectSlugs: [
      "c++/part-1-before-learning-code",
      "c++/part-11-pointers-memory",
      "dev-tools/github-student-pack",
    ],
  },
  {
    id: "camera",
    number: 4,
    code: "4",
    category: "classic",
    defaultFormat: "9:16",
    defaultDuration: "45-60s",
    accentColor: "#10B981",
    name: "Camera / Edit Real Footage",
    khmerLabel: "កាត់តវីដេអូថតផ្ទាល់ (Camera)",
    engine: "FFmpeg Pipeline",
    summary: "Edit your own camera recordings with B-roll overlays, dynamic zooms, and Khmer captions.",
    khmerSummary:
      "កាត់តវីដេអូដែលអ្នកថតផ្ទាល់ (រក្សាសំឡេងដើមរបស់អ្នក) ដោយបន្ថែម Zoom, B-roll និងអក្សររត់ខ្មែរ Karaoke ស្អាតៗ។",
    bestFor: "Talking-head vlogs, tech reviews, student tips, announcements",
    khmerBestFor: "Vlog និយាយផ្ទាល់មុខកាមេរ៉ា, Review ផលិតផល, គន្លឹះសិស្សនិស្សិត",
    visualPreviewHint: "វីដេអូថតផ្ទាល់ · រក្សាសំឡេងដើម · បន្ថែមអក្សររត់ខ្មែរ Karaoke",
    speedHint: "Fast (~15–30s)",
    exampleTopics: [
      "របៀបប្រើ Google AI សម្រាប់សិស្សនិស្សិត 2026",
      "ឧបករណ៍ AI ឥតគិតថ្លៃ ៣ សម្រាប់ Programmer",
      "រៀនកូដ ៣០ នាទីរាល់ថ្ងៃ បានផលអ្វីខ្លះ?",
    ],
    exampleProjectSlugs: [],
  },
  {
    id: "gemini-omni",
    number: 6,
    code: "6",
    category: "classic",
    defaultFormat: "9:16",
    defaultDuration: "45-60s",
    accentColor: "#A855F7",
    name: "Gemini Omni / AI Cinema",
    khmerLabel: "វីដេអូ AI ចលនាធម្មជាតិ",
    engine: "Gemini Omni / Veo",
    summary: "AI-generated natural motion video clips stitched with Khmer narration and captions.",
    khmerSummary:
      "ប្រើ AI Video (Gemini Omni / Veo) បង្កើតឈុតមានចលនាដៃជើង និងរូបវន្តដូចពិតៗ ផ្គុំជាមួយសំឡេងនិយាយខ្មែរ និងអក្សររត់។",
    bestFor: "Cinematic B-roll, realistic hands/physics, conceptual scenes",
    khmerBestFor: "ឈុតភាពយន្ត AI ពិតៗ, ចលនាទឹក/ភ្លើង, វីដេអូផ្សព្វផ្សាយ",
    visualPreviewHint: "វីដេអូ AI ចលនាធម្មជាតិ · ពន្លឺភាពយន្ត · កាត់តភ្ជាប់សំឡេងខ្មែរ",
    speedHint: "Cloud AI",
    exampleTopics: [
      "Junior Dev ផឹកកាហ្វេរួចចុច Deploy Production",
      "អនាគតនៃ AI Agent ក្នុងឆ្នាំ 2026",
      "ជីវិតប្រចាំថ្ងៃរបស់ Software Engineer នៅភ្នំពេញ",
    ],
    exampleProjectSlugs: [],
  },
  {
    id: "voice-only",
    number: 10,
    code: "10",
    category: "classic",
    defaultFormat: "9:16",
    defaultDuration: "45-60s",
    accentColor: "#475569",
    name: "Khmer Voice Only + SRT",
    khmerLabel: "បង្កើតតែសំឡេងខ្មែរ + SRT",
    engine: "TTS + Align",
    summary: "Studio-quality Phnom Penh Khmer TTS voiceover with word-level aligned SRT subtitles.",
    khmerSummary:
      "បង្កើតតែសំឡេងនិយាយភាសាខ្មែរធម្មជាតិ (Charon) រួមជាមួយឯកសារអក្សររត់ .srt ដើម្បីយកទៅកាត់តបន្តក្នុង CapCut ឬ Premiere។",
    bestFor: "Podcasts, CapCut/Premiere imports, custom video editing",
    khmerBestFor: "Podcast, យកសំឡេងទៅកាត់តក្នុង CapCut/Premiere ដោយខ្លួនឯង",
    visualPreviewHint: "ឯកសារសំឡេង WAV/MP3 (-16 LUFS) + captions.srt ត្រូវចង្វាក់",
    speedHint: "Fast (~10–20s)",
    exampleTopics: [
      "សង្ខេបព័ត៌មាន AI ប្រចាំសប្ដាហ៍",
      "គន្លឹះរៀនភាសា C++ ពីសូន្យ",
      "ការណែនាំអំពី Docker ក្នុង ៦០ វិនាទី",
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
