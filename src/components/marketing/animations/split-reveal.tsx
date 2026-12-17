"use client";

import { motion, useReducedMotion } from "framer-motion";
import * as React from "react";

import { cn } from "@/lib/utils";

type SplitRevealProps = {
  children: React.ReactNode;
  as?: "h2" | "h3" | "p" | "div";
  className?: string;
  innerClassName?: string;
  delay?: number;
};

/**
 * B. SPLIT REVEAL
 * Reveals a heading or statement using an overflow-clipping mask + clipPath wipe
 * as the section enters the viewport. Respects `prefers-reduced-motion`.
 */
export function SplitReveal({
  children,
  as: Tag = "h2",
  className,
  innerClassName,
  delay = 0,
}: SplitRevealProps) {
  const reducedMotion = useReducedMotion();

  if (reducedMotion) {
    return <Tag className={cn(className, innerClassName)}>{children}</Tag>;
  }

  return (
    <Tag className={cn("overflow-hidden py-1", className)}>
      <motion.span
        initial={{ y: "100%", opacity: 0.15, clipPath: "inset(0 0 100% 0)" }}
        whileInView={{ y: "0%", opacity: 1, clipPath: "inset(0 0 0% 0)" }}
        viewport={{ once: true, margin: "-60px" }}
        transition={{
          duration: 0.72,
          delay,
          ease: [0.19, 1, 0.22, 1],
        }}
        className={cn("block will-change-transform", innerClassName)}
      >
        {children}
      </motion.span>
    </Tag>
  );
}
