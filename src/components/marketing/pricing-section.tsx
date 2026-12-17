"use client";

import { ArrowRight, Check, Sparkles } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { FadeIn } from "@/components/layout/fade-in";
import { DecodeMarker } from "@/components/marketing/animations/decode-marker";
import { SplitReveal } from "@/components/marketing/animations/split-reveal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  PRICING_PLANS,
  YEARLY_SAVINGS_LABEL,
  type BillingCycle,
} from "@/config/pricing";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/utils/format";

export function PricingSection() {
  const [cycle, setCycle] = React.useState<BillingCycle>("monthly");

  return (
    <section id="pricing" className="relative scroll-mt-24 py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          <DecodeMarker text="TRANSPARENT PRICING" />
          <SplitReveal
            as="h2"
            className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl"
          >
            Investasi terjangkau untuk setiap skala pertumbuhan bisnis
          </SplitReveal>
          <p className="mt-4 text-base text-muted-foreground sm:text-lg">
            Pilih paket sesuai kebutuhan operasional Anda saat ini, dan tingkatkan kapan saja seiring bertambahnya
            cabang maupun tim.
          </p>

          {/* Monthly / Yearly Toggle */}
          <div className="mt-8 inline-flex items-center gap-1 rounded-2xl border border-glass-border bg-[#252535]/85 p-1.5">
            <button
              type="button"
              onClick={() => setCycle("monthly")}
              aria-pressed={cycle === "monthly"}
              className={cn(
                "rounded-xl px-4 py-2 text-xs font-semibold transition-all sm:text-sm",
                cycle === "monthly"
                  ? "bg-primary text-primary-foreground shadow-glow"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setCycle("yearly")}
              aria-pressed={cycle === "yearly"}
              className={cn(
                "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all sm:text-sm",
                cycle === "yearly"
                  ? "bg-primary text-primary-foreground shadow-glow"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span>Yearly</span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                  cycle === "yearly"
                    ? "bg-black/25 text-white"
                    : "bg-primary/15 text-primary",
                )}
              >
                {YEARLY_SAVINGS_LABEL}
              </span>
            </button>
          </div>
        </div>

        {/* 4 Subscription Cards */}
        <div className="mt-14 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          {PRICING_PLANS.map((plan, idx) => {
            const displayPrice =
              cycle === "monthly" ? plan.monthlyPriceIdr : plan.yearlyMonthlyEquivalentIdr;

            return (
              <FadeIn key={plan.id} delay={0.05 * idx} className="flex">
                <article
                  className={cn(
                    "relative flex w-full flex-col justify-between rounded-2xl p-6 transition-all duration-300",
                    plan.highlighted
                      ? "glass-strong border-2 border-primary/70 bg-gradient-to-b from-primary/[0.14] via-[#252535]/90 to-[#1C1C28]/95 shadow-[0_0_50px_-14px_rgba(30,193,203,0.45)] xl:-translate-y-2"
                      : "glass border border-glass-border bg-[#252535]/55 hover:-translate-y-1 hover:border-primary/35",
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-mono text-sm font-bold tracking-[0.14em] text-foreground">
                        {plan.name}
                      </h3>
                      {plan.badge && (
                        <Badge className="bg-primary text-primary-foreground">
                          <Sparkles className="mr-1 size-3" />
                          {plan.badge}
                        </Badge>
                      )}
                    </div>

                    <div className="mt-5 flex items-baseline gap-1.5">
                      <span className="font-mono text-3xl font-semibold tracking-tight text-foreground">
                        {formatCurrency(displayPrice)}
                      </span>
                      <span className="text-xs text-muted-foreground">/ bulan</span>
                    </div>

                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {cycle === "yearly"
                        ? `Ditagihkan tahunan (${formatCurrency(displayPrice * 12)}/tahun)`
                        : "Tagihan fleksibel per bulan"}
                    </p>

                    <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                      {plan.tagline}
                    </p>

                    <ul className="mt-6 space-y-2.5 border-t border-glass-border pt-5">
                      {plan.capabilities.map((cap) => (
                        <li key={cap} className="flex items-start gap-2.5 text-xs text-foreground/90">
                          <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
                            <Check className="size-2.5 stroke-[3]" />
                          </span>
                          <span>{cap}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-8">
                    <Button
                      asChild
                      variant={plan.highlighted ? "default" : "outline"}
                      className="w-full rounded-xl"
                    >
                      <Link href={`/register?plan=${plan.id}&billing=${cycle}`}>
                        {plan.ctaLabel} <ArrowRight className="size-4" />
                      </Link>
                    </Button>
                  </div>
                </article>
              </FadeIn>
            );
          })}
        </div>

        <p className="mt-8 text-center text-xs text-muted-foreground">
          Rincian kuota &amp; parameter teknis setiap paket dikelola melalui konfigurasi terpusat dan dapat disesuaikan
          seiring rilis modul produksi. Belum ada pemotongan pembayaran pada tahap pratinjau ini.
        </p>
      </div>
    </section>
  );
}
