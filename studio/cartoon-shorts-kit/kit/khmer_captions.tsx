import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import type { MouthShape } from "./character/skeleton";
import { MOUTHS, talk, type Word } from "./character/motion";

export interface TimingWord {
  text?: string;
  word?: string;
  startSec: number;
  endSec: number;
}

export interface TimingCaption {
  startSec: number;
  endSec: number;
  text: string;
  words?: TimingWord[];
}

export interface StudioTimings {
  fps: number;
  durationSec: number;
  totalFrames?: number;
  captions: TimingCaption[];
}

/** Convert studio timings.json word spans to cartoon-shorts-kit Word[] frames. */
export function timingsToTalkWords(timings: StudioTimings): Word[] {
  const fps = timings.fps || 30;
  const out: Word[] = [];
  for (const cap of timings.captions ?? []) {
    for (const w of cap.words ?? []) {
      const label = (w.text ?? w.word ?? "").trim();
      if (!label) continue;
      const f0 = Math.ceil(w.startSec * fps);
      const f1 = Math.max(f0 + 1, Math.ceil(w.endSec * fps));
      out.push({ t: label, f0, f1 });
    }
  }
  return out;
}

const KHMER_RE = /[\u1780-\u17FF]/;
const KHMER_A = /[\u17B6\u17C6\u17C7]/; // ា ំ ះ
const KHMER_O = /[\u17BB\u17BC\u17BD\u17C4\u17C5]/; // ុ ូ ួ ោ ៅ
const KHMER_I = /[\u17B7\u17B8\u17B9\u17BA\u17C1\u17C2\u17C3]/; // ិ ី ឹ ឺ េ ែ ៃ
const KHMER_M = /[\u1794\u1795\u1796\u1797\u1798]/; // ប ផ ព ភ ម

function khmerMouthShape(token: string, phase: number): string {
  if (phase < 0.2 && KHMER_M.test(token)) return "M";
  if (KHMER_O.test(token)) return phase < 0.55 ? "O" : "U";
  if (KHMER_A.test(token)) return "A";
  if (KHMER_I.test(token)) return phase < 0.5 ? "I" : "E";
  return phase < 0.5 ? "A" : "E";
}

/** Khmer + Latin lip-sync using timings.json Word[] frames; mouth stays closed during pauses. */
export function talkKhmer(
  f: number,
  words: Word[]
): { shape: string; mouth: MouthShape; talking: boolean } {
  for (const w of words) {
    if (f < w.f0 || f >= w.f1) continue;
    if (!KHMER_RE.test(w.t)) {
      return talk(f, [w]);
    }
    const span = Math.max(1, w.f1 - w.f0);
    const phase = (f - w.f0) / span;
    const shape = khmerMouthShape(w.t, phase);
    return { shape, mouth: MOUTHS[shape] ?? MOUTHS.A, talking: true };
  }
  return { shape: "closed", mouth: MOUTHS.closed, talking: false };
}

export interface KhmerCaptionsProps {
  timings: StudioTimings;
  bottomPx?: number;
  fontSize?: number;
}

/** Karaoke Khmer captions matching style-sheet.md (Kantumruy Pro, safe zone y: 1320..1480, #FACC15 active). */
export const KhmerCaptions: React.FC<KhmerCaptionsProps> = ({
  timings,
  bottomPx = 460,
  fontSize = 56,
}) => {
  const frame = useCurrentFrame();
  const fps = timings.fps || 30;
  const t = frame / fps;

  const activeCaption = (timings.captions ?? []).find(
    (c) => t >= c.startSec && t < c.endSec
  );
  if (!activeCaption) return null;

  const words = activeCaption.words ?? [];

  return (
    <AbsoluteFill
      style={{
        justifyContent: "flex-end",
        alignItems: "center",
        paddingBottom: bottomPx,
        paddingLeft: 72,
        paddingRight: 150,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          maxWidth: 858,
          backgroundColor: "rgba(15, 17, 21, 0.72)",
          borderRadius: 4,
          padding: "12px 24px",
          textAlign: "center",
          fontFamily: "'Kantumruy Pro', 'Inter', sans-serif",
          fontWeight: 700,
          fontSize,
          lineHeight: 1.45,
          color: "#FFFFFF",
          boxShadow: "0 4px 16px rgba(0, 0, 0, 0.28)",
        }}
      >
        {words.length > 0
          ? words.map((w, idx) => {
              const label = w.text ?? w.word ?? "";
              const isActive = t >= w.startSec && t < w.endSec;
              return (
                <span
                  key={`${idx}-${w.startSec}`}
                  style={{
                    color: isActive ? "#FACC15" : "#FFFFFF",
                    transition: "color 60ms linear",
                  }}
                >
                  {label}
                  {idx < words.length - 1 ? " " : ""}
                </span>
              );
            })
          : activeCaption.text}
      </div>
    </AbsoluteFill>
  );
};
