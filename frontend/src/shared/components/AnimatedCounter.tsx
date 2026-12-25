import React, { useEffect, useRef, useState } from "react";

interface AnimatedCounterProps {
  value: number;
  durationMs?: number;
  suffix?: string;
  className?: string;
  ready?: boolean;
}

export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  durationMs = 650,
  suffix = "",
  className,
  ready = true,
}) => {
  const [display, setDisplay] = useState(0);
  const fromRef = useRef(0);

  useEffect(() => {
    if (!ready) {
      fromRef.current = 0;
      setDisplay(0);
      return;
    }

    const target = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (reducedMotion || durationMs <= 0) {
      fromRef.current = target;
      setDisplay(target);
      return;
    }

    const startVal = fromRef.current;
    const delta = target - startVal;
    if (delta === 0) {
      setDisplay(target);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const progress = Math.min((now - startTime) / durationMs, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(startVal + delta * eased);
      setDisplay(next);

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        fromRef.current = target;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs, ready]);

  return (
    <span className={className ? `tabular-nums ${className}` : "tabular-nums"}>
      {display.toLocaleString()}
      {suffix}
    </span>
  );
};
