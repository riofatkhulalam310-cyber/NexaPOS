"use client";

import { cn } from "@/lib/utils";

type PerspectiveGridBgProps = {
  className?: string;
  variant?: "hero" | "cta";
};

/**
 * GPU-friendly perspective digital grid floor + radial glow + subtle floating geometry.
 * Designed to be scrubbed smoothly by parent GSAP ScrollTrigger timelines via class hooks:
 *   .pg-grid-plane, .pg-radial-glow, .pg-float-a, .pg-float-b
 */
export function PerspectiveGridBg({ className, variant = "hero" }: PerspectiveGridBgProps) {
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 -z-10 overflow-hidden", className)}
    >
      {/* Deep navy radial atmosphere */}
      <div
        className="pg-radial-glow absolute -top-24 left-1/2 h-[540px] w-[980px] -translate-x-1/2 rounded-full opacity-75"
        style={{
          background:
            variant === "hero"
              ? "radial-gradient(ellipse at center, rgba(30,193,203,0.22) 0%, rgba(30,193,203,0.06) 42%, rgba(28,28,40,0) 74%)"
              : "radial-gradient(ellipse at center, rgba(30,193,203,0.28) 0%, rgba(37,37,53,0.12) 48%, rgba(28,28,40,0) 76%)",
        }}
      />

      {/* Horizon light line */}
      <div
        className="absolute inset-x-0 top-[46%] h-px opacity-45"
        style={{
          background:
            "linear-gradient(90deg, rgba(30,193,203,0) 0%, rgba(30,193,203,0.45) 50%, rgba(30,193,203,0) 100%)",
        }}
      />

      {/* 3D Perspective grid floor */}
      <div
        className="absolute inset-x-0 bottom-0 h-[62%] overflow-hidden"
        style={{
          perspective: "680px",
          maskImage: "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.9) 35%, rgba(0,0,0,0.15) 100%)",
          WebkitMaskImage:
            "linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.9) 35%, rgba(0,0,0,0.15) 100%)",
        }}
      >
        <div
          className="pg-grid-plane absolute -inset-x-[25%] -top-[10%] h-[180%] origin-top will-change-transform"
          style={{
            transform: "rotateX(62deg) translateY(0px)",
            backgroundImage:
              "linear-gradient(to right, rgba(30,193,203,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(30,193,203,0.16) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
          }}
        />
      </div>

      {/* Lightweight geometric floating elements (desktop/tablet only) */}
      <div className="pg-float-a absolute top-[18%] left-[8%] hidden size-20 rounded-2xl border border-[#1EC1CB]/20 bg-[#1EC1CB]/[0.04] backdrop-blur-xs md:block" />
      <div className="pg-float-b absolute top-[26%] right-[9%] hidden size-14 rotate-12 rounded-xl border border-white/12 bg-white/[0.03] md:block" />

      {/* Subtle static-positioned micro particles */}
      <div className="pg-float-a absolute top-[24%] left-[22%] hidden size-1.5 rounded-full bg-[#1EC1CB]/70 sm:block" />
      <div className="pg-float-b absolute top-[34%] right-[24%] hidden size-2 rounded-full bg-[#7FE6EC]/50 sm:block" />
      <div className="pg-float-a absolute top-[14%] right-[35%] hidden size-1.5 rounded-full bg-white/40 sm:block" />
    </div>
  );
}
