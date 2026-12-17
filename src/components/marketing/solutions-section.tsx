"use client";

import { ArrowRight, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { FadeIn } from "@/components/layout/fade-in";
import { DecodeMarker } from "@/components/marketing/animations/decode-marker";
import { SplitReveal } from "@/components/marketing/animations/split-reveal";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BUSINESS_SOLUTIONS, type BusinessSolution, type SolutionVisualId } from "@/config/marketing";

/** Distinct mini UI widget tailored to each business vertical. */
function CategoryVisualHeader({ id, accentFrom, accentTo }: { id: SolutionVisualId; accentFrom: string; accentTo: string }) {
  return (
    <div
      className="relative overflow-hidden rounded-xl border border-glass-border bg-[#1C1C28]/85 p-3.5"
      style={{
        backgroundImage: `radial-gradient(120% 120% at 100% 0%, ${accentFrom}22 0%, ${accentTo}08 55%, transparent 100%)`,
      }}
    >
      {id === "food_beverage" && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="space-y-1">
            <span className="inline-block rounded-md bg-cyan-400/15 px-2 py-0.5 font-mono text-[10px] text-cyan-300">
              Meja 04 · Dine-In
            </span>
            <p className="font-medium text-foreground">2x Kopi Susu · 1x Croissant</p>
          </div>
          <span className="rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 font-mono text-[10px] text-emerald-300">
            Sent to Kitchen
          </span>
        </div>
      )}

      {id === "retail_grocery" && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="space-y-1">
            <span className="inline-block rounded-md bg-emerald-400/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
              SKU-88412 · Barcode
            </span>
            <p className="font-medium text-foreground">Organic Oat Milk 1L</p>
          </div>
          <div className="text-right font-mono">
            <p className="text-xs font-semibold text-primary">Stok: 86 pcs</p>
            <p className="text-[10px] text-muted-foreground">Min. 20 pcs</p>
          </div>
        </div>
      )}

      {id === "laundry" && (
        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] text-indigo-300">#LDR-908 · 4.5 Kg</span>
            <span className="rounded-md bg-indigo-400/15 px-2 py-0.5 text-[10px] text-indigo-200">Siap Ambil</span>
          </div>
          <div className="grid grid-cols-3 gap-1">
            <span className="h-1.5 rounded-full bg-indigo-400" />
            <span className="h-1.5 rounded-full bg-indigo-400" />
            <span className="h-1.5 rounded-full bg-primary" />
          </div>
        </div>
      )}

      {id === "barbershop_salon" && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <div>
            <span className="inline-block rounded-md bg-fuchsia-400/15 px-2 py-0.5 font-mono text-[10px] text-fuchsia-300">
              Stylist: Raka · 45m
            </span>
            <p className="mt-1 font-medium text-foreground">Signature Cut + Hair Tonic</p>
          </div>
          <span className="font-mono text-xs font-semibold text-fuchsia-200">Rp95.000</span>
        </div>
      )}

      {id === "automotive" && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <div>
            <span className="inline-block rounded-md bg-amber-400/15 px-2 py-0.5 font-mono text-[10px] text-amber-300">
              WO-312 · B 4821 KXZ
            </span>
            <p className="mt-1 font-medium text-foreground">Servis Berkala + Oli Sintetis</p>
          </div>
          <span className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-2 py-1 font-mono text-[10px] text-amber-200">
            Bay #02
          </span>
        </div>
      )}

      {id === "wholesale" && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <div>
            <span className="inline-block rounded-md bg-teal-400/15 px-2 py-0.5 font-mono text-[10px] text-teal-300">
              Tier Grosir &ge; 50 Box
            </span>
            <p className="mt-1 font-medium text-foreground">Harga Unit Otomatis -14%</p>
          </div>
          <span className="font-mono text-[11px] font-semibold text-primary">Gudang Utama</span>
        </div>
      )}
    </div>
  );
}

export function SolutionsSection() {
  const [selected, setSelected] = React.useState<BusinessSolution | null>(null);

  return (
    <section id="solutions" className="relative scroll-mt-24 py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          <DecodeMarker text="INDUSTRY SOLUTIONS" />
          <SplitReveal
            as="h2"
            className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl"
          >
            Dirancang fleksibel mengikuti karakter setiap jenis usaha
          </SplitReveal>
          <p className="mt-4 text-base text-muted-foreground sm:text-lg">
            Setiap industri memiliki alur kerja unik. NexaPOS beradaptasi mulai dari kuliner, ritel, jasa perawatan,
            bengkel, hingga distribusi grosir.
          </p>
        </div>

        <div className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {BUSINESS_SOLUTIONS.map((solution, idx) => {
            const Icon = solution.icon;
            return (
              <FadeIn key={solution.id} delay={0.05 * idx} className="flex">
                <article className="glass group flex w-full flex-col justify-between rounded-2xl border border-glass-border bg-[#252535]/60 p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:bg-[#252535]/90">
                  <div className="space-y-4">
                    {/* Distinct visual preview per business vertical */}
                    <CategoryVisualHeader
                      id={solution.id}
                      accentFrom={solution.accentFrom}
                      accentTo={solution.accentTo}
                    />

                    <div className="flex items-start gap-3 pt-1">
                      <span
                        className="grid size-10 shrink-0 place-items-center rounded-xl border border-glass-border"
                        style={{
                          backgroundColor: `${solution.accentFrom}1A`,
                          color: solution.accentFrom,
                        }}
                      >
                        <Icon className="size-5" />
                      </span>
                      <div>
                        <h3 className="text-lg font-semibold text-foreground">{solution.category}</h3>
                        <p className="text-xs text-muted-foreground">{solution.targets}</p>
                      </div>
                    </div>

                    <p className="text-sm leading-relaxed text-muted-foreground">{solution.description}</p>

                    <ul className="space-y-2 border-t border-glass-border pt-4">
                      {solution.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2 text-xs text-foreground/90">
                          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" />
                          <span>{feat.trim()}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full justify-between rounded-xl group-hover:border-primary/40"
                      onClick={() => setSelected(solution)}
                    >
                      <span>Learn More</span>
                      <ArrowRight className="size-4 text-primary transition-transform group-hover:translate-x-0.5" />
                    </Button>
                  </div>
                </article>
              </FadeIn>
            );
          })}
        </div>
      </div>

      {/* Solution Detail Dialog so "Learn More" is genuinely interactive and informative */}
      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        {selected && (
          <DialogContent>
            <DialogHeader>
              <div className="mb-2 inline-flex w-fit items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                <span>Solusi NexaPOS</span>
              </div>
              <DialogTitle className="text-xl">{selected.category}</DialogTitle>
              <DialogDescription>{selected.targets}</DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <p className="text-sm leading-relaxed text-foreground/90">{selected.description}</p>
              <div className="rounded-xl border border-glass-border bg-[#1C1C28]/80 p-4">
                <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Kapabilitas Utama Kategori Ini
                </p>
                <ul className="mt-3 space-y-2.5">
                  {selected.features.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm text-foreground">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                      <span>{item.trim()}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="text-xs text-muted-foreground">{selected.workflowNote}</p>
            </div>

            <DialogFooter>
              <Button variant="outline" className="rounded-xl" onClick={() => setSelected(null)}>
                Tutup
              </Button>
              <Button asChild className="rounded-xl">
                <Link href="/register">
                  Mulai dengan {selected.category} <ArrowRight className="size-4" />
                </Link>
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}
