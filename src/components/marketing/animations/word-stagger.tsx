"use client";

import { motion, useReducedMotion } from "framer-motion";
import * as React from "react";

import { cn } from "@/lib/utils";

type WordLine = {
  text: string;
  className?: string;
};

type WordStaggerProps = {
  /** Lines of text so multi-line headlines break cleanly (e.g. "One Platform." / "Every Business."). */
  lines: readonly WordLine[];
  as?: "h1" | "h2" | "h3" | "p";
  className?: string;
  stagger?: number;
  delay?: number;
};

/**
 * A. WORD STAGGER
 * Reveals each word sequentially with a smooth spring/ease curve.
 * Automatically degrades to instant rendering when `prefers-reduced-motion` is enabled.
 */
export function WordStagger({
  lines,
  as: Tag = "h1",
  className,
  stagger = 0.08,
  delay = 0.08,
}: WordStaggerProps) {
  const reducedMotion = useReducedMotion();
  const fullLabel = lines.map((line) => line.text).join(" ");

  if (reducedMotion) {
    return (
      <Tag className={className}>
        {lines.map((line, lineIdx) => (
          <span key={lineIdx} className={cn("block", line.className)}>
            {line.text}
          </span>
        ))}
      </Tag>
    );
  }

  let globalWordIndex = 0;

  return (
    <Tag className={className} aria-label={fullLabel}>
      {lines.map((line, lineIdx) => {
        const words = line.text.trim().split(/\s+/);
        return (
          <span key={lineIdx} className="block" aria-hidden="true">
            {words.map((word, wordIdx) => {
              const currentIndex = globalWordIndex++;
              return (
                <span key={`${lineIdx}-${wordIdx}`} className="inline-block overflow-hidden py-1 align-bottom">
                  <motion.span
                    initial={{ opacity: 0, y: "55%", filter: "blur(6px)" }}
                    animate={{ opacity: 1, y: "0%", filter: "blur(0px)" }}
                    transition={{
                      duration: 0.62,
                      delay: delay + currentIndex * stagger,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className={cn("inline-block will-change-transform", line.className)}
                  >
                    {word}
                    {wordIdx < words.length - 1 ? "\u00A0" : ""}
                  </motion.span>
                </span>
              );
            })}
          </span>
        );
      })}
    </Tag>
  );
}
