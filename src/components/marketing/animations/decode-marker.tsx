"use client";

import { useInView, useReducedMotion } from "framer-motion";
import * as React from "react";

import { cn } from "@/lib/utils";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789//::++";

type DecodeMarkerProps = {
  text: string;
  className?: string;
  /**Show pulsing accent indicator dot next to the marker. */
  withDot?: boolean;
  durationMs?: number;
};

/**
 * C. DECODE MARKER
 * Cypher/character-decoding eyebrow tag that resolves character-by-character
 * into the final label once visible. Screen readers always read the clean final text.
 */
export function DecodeMarker({
  text,
  className,
  withDot = true,
  durationMs = 680,
}: DecodeMarkerProps) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const isInView = useInView(ref, { once: true, margin: "-40px" });
  const reducedMotion = useReducedMotion();
  const [display, setDisplay] = React.useState(text);
  const hasAnimated = React.useRef(false);

  React.useEffect(() => {
    if (!isInView || reducedMotion || hasAnimated.current) {
      setDisplay(text);
      return;
    }

    hasAnimated.current = true;
    const totalChars = text.length;
    const start = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / durationMs);
      const lockedCount = Math.floor(progress * totalChars);

      if (progress >= 1) {
        setDisplay(text);
        return;
      }

      let next = "";
      for (let i = 0; i < totalChars; i++) {
        const targetChar = text[i] ?? "";
        if (targetChar === " " || targetChar === "·" || targetChar === "•" || targetChar === "&") {
          next += targetChar;
        } else if (i < lockedCount) {
          next += targetChar;
        } else {
          const glyphIndex = (i * 7 + Math.floor(elapsed / 38)) % GLYPHS.length;
          next += GLYPHS[glyphIndex];
        }
      }

      setDisplay(next);
      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [durationMs, isInView, reducedMotion, text]);

  return (
    <span
      ref={ref}
      aria-label={text}
      className={cn(
        "glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 font-mono text-[11px] font-medium tracking-[0.14em] text-primary uppercase",
        className,
      )}
    >
      {withDot && (
        <span
          aria-hidden="true"
          className="size-1.5 shrink-0 rounded-full bg-primary shadow-[0_0_10px_2px] shadow-primary/70"
        />
      )}
      <span aria-hidden="true" className="tabular-nums">
        {display}
      </span>
    </span>
  );
}
