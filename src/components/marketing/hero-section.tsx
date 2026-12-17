import { ArrowRight, Compass } from "lucide-react";
import Link from "next/link";

import { FadeIn } from "@/components/layout/fade-in";
import { DecodeMarker } from "@/components/marketing/animations/decode-marker";
import { WordStagger } from "@/components/marketing/animations/word-stagger";
import { HeroDashboardPreview } from "@/components/marketing/hero-dashboard-preview";
import { Button } from "@/components/ui/button";
import { TARGET_BUSINESS_BADGES } from "@/config/marketing";

export function HeroSection() {
  return (
    <section id="home" className="relative scroll-mt-24 pt-10 pb-20 sm:pt-16 sm:pb-28">
      {/* Subtle hero spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -z-10 h-[460px] w-[820px] -translate-x-1/2 rounded-full bg-primary/15 blur-[150px]"
      />

      <div className="mx-auto max-w-7xl px-5 sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          <DecodeMarker text="UNIVERSAL POS & BUSINESS PLATFORM" />

          <WordStagger
            as="h1"
            className="mt-6 text-4xl leading-[1.08] font-semibold tracking-tight sm:text-6xl lg:text-7xl"
            lines={[
              { text: "One Platform.", className: "text-foreground" },
              { text: "Every Business.", className: "text-gradient-brand" },
            ]}
          />

          <FadeIn delay={0.32}>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-pretty text-muted-foreground sm:text-lg">
              Manage sales, inventory, customers, and business operations in one intelligent platform. Built for every
              business, designed for growth.
            </p>
          </FadeIn>

          <FadeIn delay={0.42}>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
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
          </FadeIn>

          {/* Supported business categories strip */}
          <FadeIn delay={0.5}>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-2">
              {TARGET_BUSINESS_BADGES.map(({ label, icon: Icon }) => (
                <span
                  key={label}
                  className="inline-flex items-center gap-1.5 rounded-full border border-glass-border bg-white/[0.03] px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/35 hover:text-foreground"
                >
                  <Icon className="size-3.5 text-primary" />
                  {label}
                </span>
              ))}
            </div>
          </FadeIn>
        </div>

        {/* Interactive POS Dashboard Preview */}
        <FadeIn delay={0.35} y={22}>
          <HeroDashboardPreview />
        </FadeIn>
      </div>
    </section>
  );
}
