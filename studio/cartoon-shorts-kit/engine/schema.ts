import type { StudioTimings } from "../kit/khmer_captions";

export type WorldKind = "office" | "cafe" | "park" | "deck" | "stage";
export type TimeOfDay = "afternoon" | "dawn" | "night";
export type HatKind = "none" | "bandana" | "straw" | "tricorn";
export type ShirtStyle = "plain" | "striped" | "jacket";
export type PoseKind =
  | "idle"
  | "talk"
  | "point"
  | "wave"
  | "panic"
  | "shrug"
  | "think"
  | "celebrate"
  | "salute"
  | "sit";
export type ExpressionKind =
  | "neutral"
  | "happy"
  | "smile"
  | "laugh"
  | "surprised"
  | "shocked"
  | "angry"
  | "sad"
  | "smug"
  | "worried";
export type CameraPreset =
  | "wide"
  | "medium"
  | "closeup"
  | "low"
  | "high"
  | "push_in";
export type PropKind =
  | "desk"
  | "laptop"
  | "coffee"
  | "server"
  | "barrel"
  | "crate"
  | "table"
  | "chair"
  | "tree"
  | "lamp";

export interface CastSpec {
  id: string;
  shirt: string;
  shirtStyle?: ShirtStyle;
  accent?: string;
  hat?: HatKind;
  hatColor?: string;
  hairColor?: string;
  skin?: string;
  width?: number;
  size?: number;
  mustache?: boolean;
}

export interface PropSpec {
  type: PropKind;
  pos: [number, number];
  y?: number;
  rotY?: number;
  color?: string;
  scale?: number;
}

export interface SceneCameraSpec {
  preset?: CameraPreset;
  focus?: [number, number];
  pos?: [number, number, number];
  endPos?: [number, number, number];
  target?: [number, number, number];
  endTarget?: [number, number, number];
  fov?: number;
  endFov?: number;
  roll?: number;
}

export interface SceneCharSpec {
  id: string;
  pos: [number, number];
  endPos?: [number, number];
  facing?: number | "camera";
  pose?: PoseKind;
  expression?: ExpressionKind;
  talking?: boolean;
}

export interface SceneSpec {
  id?: string;
  startSec: number;
  endSec: number;
  timeOfDay?: TimeOfDay;
  camera?: SceneCameraSpec;
  characters: SceneCharSpec[];
}

export interface CartoonStoryboard {
  title?: string;
  aspect?: "9:16" | "16:9";
  fps?: number;
  world?: WorldKind;
  timeOfDay?: TimeOfDay;
  cast: CastSpec[];
  props?: PropSpec[];
  scenes: SceneSpec[];
}

export type CartoonShortProps = {
  storyboard: CartoonStoryboard;
  timings?: StudioTimings | null;
  captions?: boolean;
  skeleton?: boolean;
};

export const D_SCALE = 0.5;
export const m2D = (m: number) => m / D_SCALE;

export const DEFAULT_STORYBOARD: CartoonStoryboard = {
  title: "Dev Quick Fix",
  aspect: "9:16",
  fps: 30,
  world: "office",
  timeOfDay: "afternoon",
  cast: [
    {
      id: "dev",
      shirt: "#2F62C9",
      shirtStyle: "jacket",
      accent: "#F2B92E",
      hat: "none",
      hairColor: "#241E1C",
    },
    {
      id: "friend",
      shirt: "#E54826",
      shirtStyle: "striped",
      hat: "bandana",
      hatColor: "#F5B72A",
    },
  ],
  props: [
    { type: "desk", pos: [0, -1.1] },
    { type: "laptop", pos: [0, -1.05], y: 0.78 },
    { type: "coffee", pos: [0.55, -0.95], y: 0.78 },
    { type: "server", pos: [-1.8, -1.6] },
  ],
  scenes: [
    {
      id: "hook",
      startSec: 0,
      endSec: 4,
      camera: { preset: "push_in", focus: [0, 0] },
      characters: [
        { id: "dev", pos: [-0.65, 0.2], pose: "point", expression: "smug", talking: true },
        { id: "friend", pos: [0.75, 0.3], pose: "think", expression: "worried", talking: false },
      ],
    },
  ],
};
