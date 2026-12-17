"use client";

import { ArrowRight, Compass, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";

import { HeroDashboardPreview } from "@/components/marketing/hero-dashboard-preview";
import { PerspectiveGridBg } from "@/components/marketing/scroll/perspective-grid-bg";
import { Button } from "@/components/ui/button";
import { TARGET_BUSINESS_BADGES } from "@/config/marketing";
import { gsap, GSAP_MM, useGSAP } from "@/lib/gsap";

const LINE_1_WORDS = ["One", "Platform."];
const LINE_2_WORDS = ["Every", "Business."];

export function PinnedHeroSection() {
  const sectionRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      // Entry sequence (respects prefers-reduced-motion)
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const intro = gsap.timeline({ defaults: { ease: "power3.out" } });
        intro
          .from(".hero-bg-wrap", { opacity: 0, duration: 0.65 })
          .from(".hero-badge", { opacity: 0, y: 14, duration: 0.45 }, "-=0.35")
          .from(
            ".hero-word",
            {
              opacity: 0,
              y: 26,
              filter: "blur(8px)",
              stagger: 0.08,
              duration: 0.65,
              clearProps: "filter",
            },
            "-=0.25",
          )
          .from(".hero-desc", { opacity: 0, y: 16, duration: 0.5 }, "-=0.35")
          .from(".hero-cta", { opacity: 0, y: 14, duration: 0.45 }, "-=0.3")
          .from(".hero-cat-pill", { opacity: 0, y: 10, stagger: 0.03, duration: 0.35 }, "-=0.25")
          .from(".hero-preview-wrap", { opacity: 0, y: 36, scale: 0.96, duration: 0.7 }, "-=0.3");
      });

      // Desktop pinned scroll storytelling
      mm.add(GSAP_MM.desktop, () => {
        const tl = gsap.timeline({
          defaults: { force3D: true },
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top top",
            end: "+=145%",
            pin: true,
            scrub: 1.4,
            anticipatePin: 1,
            invalidateOnRefresh: true,
          },
        });

        tl.to(".hero-copy-block", { y: -48, opacity: 0.35, scale: 0.96, ease: "none" }, 0)
          .to(".hero-preview-wrap", { y: -72, scale: 1.03, ease: "none" }, 0)
          .to(".pg-grid-plane", { y: -90, scale: 1.12, ease: "none" }, 0)
          .to(".pg-radial-glow", { scale: 1.25, opacity: 1, ease: "none" }, 0)
          .to(".pg-float-a", { y: -60, x: 24, rotation: 18, ease: "none" }, 0)
          .to(".pg-float-b", { y: -40, x: -24, rotation: -20, ease: "none" }, 0);
      });

      // Tablet lighter pinned scroll
      mm.add(GSAP_MM.tablet, () => {
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top top",
            end: "+=85%",
            pin: true,
            scrub: 1,
            anticipatePin: 1,
            invalidateOnRefresh: true,
          },
        });

        tl.to(".hero-copy-block", { y: -24, opacity: 0.55, ease: "none" }, 0)
          .to(".hero-preview-wrap", { y: -36, scale: 1.02, ease: "none" }, 0)
          .to(".pg-grid-plane", { y: -50, ease: "none" }, 0);
      });
    },
    { scope: sectionRef },
  );

  return (
    <section
      ref={sectionRef}
      id="home"
      className="relative flex min-h-[calc(100dvh-4.5rem)] scroll-mt-24 flex-col justify-center overflow-hidden pt-10 pb-16 sm:pt-14 sm:pb-24"
    >
      <div className="hero-bg-wrap">
        <PerspectiveGridBg variant="hero" />
      </div>

      <div className="mx-auto w-full max-w-7xl px-5 sm:px-6">
        <div className="hero-copy-block mx-auto max-w-3xl text-center will-change-transform">
          <div className="hero-badge inline-flex items-center gap-2 rounded-full border border-[#1EC1CB]/30 bg-[#1EC1CB]/10 px-3.5 py-1 text-[11px] font-semibold tracking-widest text-[#7FE6EC]">
            <Sparkles className="size-3.5 text-[#1EC1CB]" />
            UNIVERSAL POS &amp; BUSINESS PLATFORM
          </div>

          <h1 className="mt-6 text-4xl leading-[1.06] font-semibold tracking-tight sm:text-6xl lg:text-7xl">
            <span className="block text-white">
              {LINE_1_WORDS.map((w) => (
                <span key={w} className="hero-word mr-[0.26em] inline-block last:mr-0">
                  {w}
                </span>
              ))}
            </span>
            <span className="mt-1 block">
              {LINE_2_WORDS.map((w) => (
                <span
                  key={w}
                  className="hero-word text-gradient-animated mr-[0.26em] inline-block last:mr-0"
                >
                  {w}
                </span>
              ))}
            </span>
          </h1>

          <p className="hero-desc mx-auto mt-6 max-w-2xl text-base leading-relaxed text-pretty text-[#A1A1B5] sm:text-lg">
            Manage sales, inventory, customers, and business operations in one intelligent platform.
            Built for every business, designed for growth.
          </p>

          <div className="hero-cta mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <Button asChild size="lg" className="h-12 rounded-xl px-7 text-sm font-semibold">
              <Link href="/register">
                Get Started <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="h-12 rounded-xl px-7 text-sm font-medium">
              <a href="#features">
                <Compass className="size-4 text-primary" />
                Explore Features
              </a>
            </Button>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
            {TARGET_BUSINESS_BADGES.map(({ label, icon: Icon }) => (
              <span
                key={label}
                className="hero-cat-pill inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-xs text-[#A1A1B5] transition-colors hover:border-[#1EC1CB]/40 hover:text-white"
              >
                <Icon className="size-3.5 text-[#1EC1CB]" />
                {label}
              </span>
            ))}
          </div>
        </div>

        {/* Scroll-linked Dashboard Preview */}
        <div className="hero-preview-wrap mt-10 will-change-transform">
          <HeroDashboardPreview />
        </div>
      </div>
    </section>
  );
}
