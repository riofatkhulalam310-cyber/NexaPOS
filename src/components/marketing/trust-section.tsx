import { CheckCircle2, Database, KeyRound, Shield } from "lucide-react";

import { FadeIn } from "@/components/layout/fade-in";
import { DecodeMarker } from "@/components/marketing/animations/decode-marker";
import { SplitReveal } from "@/components/marketing/animations/split-reveal";
import { TRUST_PILLARS } from "@/config/marketing";

export function TrustSection() {
  return (
    <section id="trust" className="relative scroll-mt-24 py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-6">
        <div className="glass-strong relative overflow-hidden rounded-3xl border border-glass-border bg-[#252535]/65 p-6 sm:p-10 lg:p-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-primary/15 blur-3xl"
          />

          <div className="grid items-center gap-10 lg:grid-cols-12">
            {/* Left narrative */}
            <div className="space-y-5 lg:col-span-5">
              <DecodeMarker text="ARCHITECTURE & TRUST" />
              <SplitReveal
                as="h2"
                className="text-3xl font-semibold tracking-tight sm:text-4xl"
              >
                Keamanan kelas enterprise untuk ketenangan operasional UMKM
              </SplitReveal>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Kami tidak membangun sistem yang mencampur data antar usaha. Sejak fondasi awal, NexaPOS dirancang
                dengan pemisahan identitas bisnis (tenant) yang ketat dan kontrol akses berlapis.
              </p>

              {/* Architecture Assurance Strip (factual, zero fake testimonials) */}
              <div className="space-y-2.5 rounded-2xl border border-glass-border bg-[#1C1C28]/80 p-4">
                <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                  Standar Fondasi Keamanan NexaPOS
                </p>
                <ul className="space-y-2 text-xs text-foreground/90">
                  <li className="flex items-center gap-2">
                    <Database className="size-3.5 text-primary" />
                    <span>PostgreSQL Row-Level Security (RLS) per bisnis</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <KeyRound className="size-3.5 text-primary" />
                    <span>Pemisahan izin Owner, Admin, Manager, &amp; Cashier</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Shield className="size-3.5 text-primary" />
                    <span>Validasi sesi server-side &amp; HTTP Security Headers</span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Right 4 advantage cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
              {TRUST_PILLARS.map((pillar, idx) => {
                const Icon = pillar.icon;
                return (
                  <FadeIn key={pillar.id} delay={0.06 * idx} className="flex">
                    <div className="flex w-full flex-col justify-between rounded-2xl border border-glass-border bg-[#1C1C28]/75 p-5 transition-colors hover:border-primary/35">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="grid size-10 place-items-center rounded-xl bg-primary/12 text-primary">
                            <Icon className="size-5" />
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full border border-glass-border bg-white/[0.03] px-2.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            <CheckCircle2 className="size-3 text-primary" />
                            {pillar.detail}
                          </span>
                        </div>
                        <h3 className="mt-4 text-base font-semibold text-foreground">{pillar.title}</h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                          {pillar.description}
                        </p>
                      </div>
                    </div>
                  </FadeIn>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
