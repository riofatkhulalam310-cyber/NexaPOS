"use client";

import { ArrowRight, LogIn } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";

import { PerspectiveGridBg } from "@/components/marketing/scroll/perspective-grid-bg";
import { Button } from "@/components/ui/button";
import { gsap, GSAP_MM, useGSAP } from "@/lib/gsap";

export function FinalCtaSection() {
  const sectionRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const tl = gsap.timeline({
          defaults: { force3D: true },
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 80%",
            end: "bottom 80%",
            scrub: 1.3,
          },
        });

        tl.from(".cta-headline", { opacity: 0, y: 34, duration: 0.4 }, 0)
          .from(".cta-desc", { opacity: 0, y: 22, duration: 0.35 }, 0.12)
          .from(".cta-actions", { opacity: 0, scale: 0.92, y: 18, duration: 0.4 }, 0.22)
          .to(".pg-grid-plane", { y: -70, scale: 1.08, ease: "none" }, 0)
          .to(".pg-radial-glow", { scale: 1.2, opacity: 1, ease: "none" }, 0);
      });

      mm.add(GSAP_MM.reduced, () => {
        gsap.set([".cta-headline", ".cta-desc", ".cta-actions"], { opacity: 1, y: 0, scale: 1 });
      });
    },
    { scope: sectionRef },
  );

  return (
    <section
      ref={sectionRef}
      className="relative flex min-h-[78dvh] flex-col items-center justify-center overflow-hidden py-24"
    >
      <PerspectiveGridBg variant="cta" />

      <div className="mx-auto max-w-4xl px-5 text-center sm:px-6">
        <span className="inline-block rounded-full border border-[#1EC1CB]/35 bg-[#1EC1CB]/10 px-4 py-1 text-[11px] font-semibold tracking-widest text-[#7FE6EC] uppercase">
          Ready to Scale Your Business
        </span>

        <h2 className="cta-headline mt-6 text-4xl font-semibold tracking-tight text-white sm:text-6xl lg:text-7xl">
          One Platform.{" "}
          <span className="text-gradient-animated block sm:inline">Endless Possibilities.</span>
        </h2>

        <p className="cta-desc mx-auto mt-6 max-w-2xl text-base leading-relaxed text-[#A1A1B5] sm:text-lg">
          Mulai kelola kasir, inventori, keuangan, pengadaan, dan analitik bisnis UMKM Anda dalam satu ekosistem multi-tenant yang aman.
        </p>

        <div className="cta-actions mt-9 flex flex-wrap items-center justify-center gap-4">
          <Button asChild size="lg" className="h-12 rounded-xl px-8 text-sm font-semibold">
            <Link href="/register">
              Get Started Free <ArrowRight className="size-4" />
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg" className="h-12 rounded-xl px-7 text-sm font-medium">
            <Link href="/login">
              <LogIn className="size-4 text-[#1EC1CB]" />
              Login to Workspace
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
