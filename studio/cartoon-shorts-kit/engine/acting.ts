import { local, DIM, type Face, type Pose3, type V3 } from "../kit/character/skeleton";
import type { Style3 } from "../kit/character/build";
import { blinkAt, mix, mix3, stepWalk, type Word } from "../kit/character/motion";
import { talkKhmer } from "../kit/khmer_captions";
import {
  m2D,
  type CastSpec,
  type ExpressionKind,
  type PoseKind,
  type SceneCharSpec,
} from "./schema";

const dl = (turn: number, right: number, up: number, front: number): V3 =>
  local([0, 0, 0], turn, right, up, front);

const FREE_TOE = 0.45;
const FREE_TOE_LIFT = DIM.foot * Math.sin(FREE_TOE);

export function castToStyle(c: CastSpec): Style3 {
  const skin = c.skin ?? "#FFF3E3";
  const accent = c.accent ?? "#F2B92E";
  const style: Style3 = {
    stripeA: c.shirt,
    stripeB: "#F7F0E8",
    bandana: c.hatColor ?? "#F5B72A",
    dots: "#FFF6E2",
    skin,
    skinShade: [0.86, 0.83, 0.94],
    width: c.width ?? 1.0,
    size: c.size ?? 1.0,
    hat:
      c.hat === "straw"
        ? { t: "straw", color: c.hatColor ?? "#E8C674", band: accent }
        : c.hat === "tricorn"
        ? { t: "tricorn", color: c.hatColor ?? "#22306B", trim: accent }
        : c.hat === "bandana"
        ? undefined
        : null,
  };

  if (c.shirtStyle === "plain") {
    style.clothes = [{ t: "plain", color: c.shirt }];
  } else if (c.shirtStyle === "jacket") {
    style.clothes = [
      { t: "plain", color: c.shirt },
      { t: "open", s0: 0.46, s1: 1.28, a0: 0.1, a1: 0.28, inner: "#F8EEDF" },
      { t: "band", s0: 0.28, s1: 0.44, color: accent },
    ];
  }

  if (c.hairColor) {
    style.hair = { color: c.hairColor, theta: 0.78, spikes: 6, amp: 0.08 };
  }
  if (c.mustache) {
    style.mark = { t: "mustache" };
  }
  return style;
}

export function expressionToFace(expr: ExpressionKind = "neutral"): Face {
  switch (expr) {
    case "happy":
    case "smile":
      return { eyes: "O", mouth: "smile", eyesY: 0.02 };
    case "laugh":
      return {
        eyes: "arc",
        mouth: "laugh",
        mouthOpen: 0.85,
        brows: { ang: 0.14, height: 0.05 },
        eyesY: 0.02,
      };
    case "surprised":
    case "shocked":
      return {
        eyes: "O",
        mouth: "o",
        mouthOpen: 0.9,
        brows: { ang: 0.18, height: 0.08 },
        eyesY: 0.01,
      };
    case "angry":
      return {
        eyes: "moon",
        lid: 0.48,
        mouth: "teeth",
        mouthTilt: -0.1,
        brows: { ang: -0.26, height: -0.02 },
        eyesY: 0.035,
      };
    case "sad":
    case "worried":
      return {
        eyes: "O",
        mouth: "wavy",
        brows: { ang: 0.22, height: 0.03 },
        eyesY: 0.03,
      };
    case "smug":
      return {
        eyes: "moon",
        lid: 0.42,
        mouth: "smirk",
        mouthTilt: 0.12,
        brows: { ang: -0.1, height: 0.02 },
        eyesY: 0.03,
      };
    default:
      return { eyes: "O", mouth: "line", eyesY: 0.02 };
  }
}

function poseHands(
  pose: PoseKind,
  f: number,
  talking: boolean
): {
  handR: V3;
  handL: V3;
  lean: [number, number];
  headTilt: number;
} {
  const bob = Math.sin(f * 0.16) * 0.04;
  switch (pose) {
    case "point":
      return {
        handR: [0.92, 1.28 + bob, 0.55],
        handL: [-0.48, 0.34, 0.12],
        lean: [0.02, 0.05],
        headTilt: -0.04,
      };
    case "wave":
      return {
        handR: [0.7 + Math.sin(f * 0.45) * 0.22, 1.72, 0.25],
        handL: [-0.48, 0.34, 0.12],
        lean: [-0.03, 0.02],
        headTilt: 0.08,
      };
    case "panic":
      return {
        handR: [0.68 + Math.sin(f * 0.6) * 0.12, 1.78, 0.25],
        handL: [-0.68 - Math.sin(f * 0.6) * 0.12, 1.78, 0.25],
        lean: [0, -0.08],
        headTilt: Math.sin(f * 0.5) * 0.1,
      };
    case "shrug":
      return {
        handR: [0.78, 1.05, 0.25],
        handL: [-0.78, 1.05, 0.25],
        lean: [0, -0.02],
        headTilt: 0.1,
      };
    case "think":
      return {
        handR: [0.22, 1.15, 0.42],
        handL: [-0.46, 0.32, 0.12],
        lean: [0.03, 0.03],
        headTilt: -0.1,
      };
    case "celebrate":
      return {
        handR: [0.78, 1.85 + Math.abs(Math.sin(f * 0.35)) * 0.14, 0.2],
        handL: [-0.78, 1.85 + Math.abs(Math.cos(f * 0.35)) * 0.14, 0.2],
        lean: [0, -0.04],
        headTilt: 0.05,
      };
    case "salute":
      return {
        handR: [0.32, 1.76, 0.34],
        handL: [-0.48, 0.32, 0.12],
        lean: [0, 0.02],
        headTilt: 0,
      };
    case "talk": {
      const g = talking ? Math.sin(f * 0.32) * 0.18 : bob;
      return {
        handR: [0.58, 0.72 + g, 0.34],
        handL: [-0.52, 0.56 - g * 0.6, 0.26],
        lean: [0, 0.03],
        headTilt: talking ? Math.sin(f * 0.18) * 0.05 : 0,
      };
    }
    default:
      return {
        handR: [0.5, 0.34 + bob, 0.14],
        handL: [-0.5, 0.34 - bob, 0.14],
        lean: [0, 0],
        headTilt: 0,
      };
  }
}

export function solveSceneCharPose(
  sc: SceneCharSpec,
  f: number,
  sceneStartF: number,
  sceneEndF: number,
  camPosD: V3,
  talkWords: Word[],
  charIdx: number
): Pose3 {
  const fromD: [number, number] = [m2D(sc.pos[0]), m2D(sc.pos[1])];
  const toD: [number, number] = sc.endPos
    ? [m2D(sc.endPos[0]), m2D(sc.endPos[1])]
    : fromD;

  const dist = Math.hypot(toD[0] - fromD[0], toD[1] - fromD[1]);
  const isWalking = dist > 0.15;

  const lookCam = Math.atan2(camPosD[0] - toD[0], camPosD[2] - toD[1]);
  const targetTurn =
    sc.facing === undefined || sc.facing === "camera" ? lookCam : sc.facing;

  const baseFace = expressionToFace(sc.expression ?? "neutral");
  const blinkFrames = [24 + charIdx * 19, 108 + charIdx * 23, 205 + charIdx * 17, 295 + charIdx * 13];
  let face: Face = { ...baseFace, blink: blinkAt(f % 360, blinkFrames) };

  let isSpeakingNow = false;
  if (sc.talking && talkWords.length > 0) {
    const sp = talkKhmer(f, talkWords);
    if (sp.talking) {
      face = { ...face, mouth: "talk", talk: sp.mouth };
      isSpeakingNow = true;
    }
  }

  const poseKind = sc.pose ?? (sc.talking ? "talk" : "idle");
  const h = poseHands(poseKind, f, isSpeakingNow);

  if (isWalking) {
    const heading = Math.atan2(toD[0] - fromD[0], toD[1] - fromD[1]);
    const steps = Math.max(2, Math.round(dist / 1.1));
    const stride = Math.max(0.4, (dist - 0.07) / Math.max(1, steps - 1));
    const w = stepWalk(
      {
        f0: sceneStartF,
        origin: fromD,
        heading,
        L: stride,
        width: 0.17,
        steps,
        height: 1.21,
        drop: 0.12,
      },
      f
    );
    const walkEnd = sceneStartF + Math.ceil(steps * 10.6);
    const turn =
      f >= walkEnd
        ? targetTurn
        : mix(heading, targetTurn, Math.max(0, (f - (walkEnd - 8)) / 8));
    const sw = 0.28 * w.forwardR;
    const handR = local(w.hips, turn, 0.5, 0.32, 0.12 - sw);
    const handL = local(w.hips, turn, -0.5, 0.32, 0.12 + sw);
    return {
      hips: w.hips,
      turn,
      lean: [0, 0.04 * w.env],
      head: { tilt: h.headTilt, dy: isSpeakingNow ? 0.014 * Math.sin(f * 0.85) : 0 },
      footR: w.footR,
      footL: w.footL,
      handR,
      handL,
      elbowPoleR: dl(turn, 1, -0.3, -0.4),
      elbowPoleL: dl(turn, -1, -0.3, -0.4),
      kneePoleR: dl(turn, 0.2, 0, 1),
      kneePoleL: dl(turn, -0.2, 0, 1),
      face,
    };
  }

  const g = targetTurn;
  const breath = Math.sin(f * 0.08 + charIdx) * 0.015;
  const sitDrop = poseKind === "sit" ? 0.32 : 0;
  const hips = local([fromD[0], 1.21 - sitDrop + breath, fromD[1]], g, 0.08, 0, 0);
  const floor: V3 = [fromD[0], 0.034, fromD[1]];
  const footR = { p: local(floor, g, 0.28, 0, 0), heading: g - 0.5 };
  const footL = {
    p: local(floor, g, -0.34, FREE_TOE_LIFT, 0.18),
    heading: g + 0.5,
    toe: FREE_TOE,
  };

  return {
    hips,
    turn: g,
    lean: h.lean,
    head: {
      tilt: h.headTilt,
      dy: isSpeakingNow ? 0.016 * Math.sin(f * 0.9) : 0,
    },
    footR,
    footL,
    kneePoleR: dl(g, 0.8, 0, 0.45),
    kneePoleL: dl(g, -0.25, 0, 1),
    handR: local(hips, g, ...h.handR),
    handL: local(hips, g, ...h.handL),
    elbowPoleR: dl(g, 1, -0.25, -0.35),
    elbowPoleL: dl(g, -1, -0.25, -0.35),
    face,
  };
}
