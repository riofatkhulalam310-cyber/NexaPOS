import { Sparkles, Zap } from "lucide-react";

import { FadeIn } from "@/components/layout/fade-in";
import { DecodeMarker } from "@/components/marketing/animations/decode-marker";
import { SplitReveal } from "@/components/marketing/animations/split-reveal";
import { Badge } from "@/components/ui/badge";
import { CORE_FEATURES, type FeatureItem } from "@/config/marketing";
import { cn } from "@/lib/utils";

function FeatureVisualSnippet({ id }: { id: FeatureItem["id"] }) {
  if (id === "smart-pos") {
    return (
      <div className="mt-5 grid gap-2 rounded-xl border border-glass-border bg-[#1C1C28]/75 p-3.5 sm:grid-cols-3">
        <div className="rounded-lg bg-[#252535] p-2.5">
          <p className="text-[10px] text-muted-foreground">Kecepatan Input</p>
          <p className="mt-0.5 font-mono text-xs font-semibold text-primary">Barcode &amp; Touch</p>
        </div>
        <div className="rounded-lg bg-[#252535] p-2.5">
          <p className="text-[10px] text-muted-foreground">Metode Bayar</p>
          <p className="mt-0.5 font-mono text-xs font-semibold text-foreground">QRIS · Kartu · Tunai</p>
        </div>
        <div className="rounded-lg bg-[#252535] p-2.5">
          <p className="text-[10px] text-muted-foreground">Struk Digital</p>
          <p className="mt-0.5 font-mono text-xs font-semibold text-emerald-300">Instan &amp; Rapi</p>
        </div>
      </div>
    );
  }

  if (id === "ai-assistant") {
    return (
      <div className="mt-5 rounded-xl border border-primary/25 bg-[#1C1C28]/80 p-3.5">
        <div className="flex items-center gap-2 text-xs font-medium text-primary">
          <Sparkles className="size-3.5" />
          <span>Contoh Ringkasan Insight Operasional</span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          &ldquo;Penjualan kategori minuman dingin meningkat 24% pada pukul 14.00–17.00. Disarankan menyiapkan stok
          bahan susu &amp; es batu tambahan sebelum shift siang.&rdquo;
        </p>
      </div>
    );
  }

  return null;
}

export function FeaturesSection() {
  return (
    <section id="features" className="relative scroll-mt-24 py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          <DecodeMarker text="CORE CAPABILITIES" />
          <SplitReveal
            as="h2"
            className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl"
          >
            Delapan pilar operasional dalam satu platform cerdas
          </SplitReveal>
          <p className="mt-4 text-base text-muted-foreground sm:text-lg">
            Mulai dari kasir garis depan hingga laporan keuangan multi-cabang, seluruh modul dirancang saling terhubung
            secara mulus.
          </p>
        </div>

        {/* Modern Bento Grid (8 features across 4 columns on lg: 2 featured span-2 + 6 span-1 = 10 cells / 4 cols? Wait: 2*2 + 6*1 = 10 -> on 3 cols: 2*2 + 6*1 = 10; let's make a clean 12-col grid where rows fill evenly!) */}
        {/* Math check for 12-col grid:
            Row 1: Smart POS (col-span-6) + Inventory (col-span-3) + Customers (col-span-3) = 12
            Row 2: Employees (col-span-4) + Financial (col-span-4) + Analytics (col-span-4) = 12
            Row 3: Multi-Branch (col-span-5) + AI Business Assistant (col-span-7) = 12
            Every single row totals 12 columns cleanly! */}
        <div className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-12">
          {CORE_FEATURES.map((feature, index) => {
            const Icon = feature.icon;
            const colSpanClass =
              feature.id === "smart-pos"
                ? "lg:col-span-6"
                : feature.id === "inventory" || feature.id === "customers"
                  ? "lg:col-span-3"
                  : feature.id === "employees" || feature.id === "financial" || feature.id === "analytics"
                    ? "lg:col-span-4"
                    : feature.id === "multi-branch"
                      ? "lg:col-span-5"
                      : "lg:col-span-7";

            return (
              <FadeIn key={feature.id} delay={0.04 * index} className={cn("flex", colSpanClass)}>
                <article className="glass group relative flex w-full flex-col justify-between overflow-hidden rounded-2xl border border-glass-border bg-[#252535]/55 p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:bg-[#252535]/85">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-16 -right-16 size-40 rounded-full bg-primary/10 opacity-0 blur-3xl transition-opacity duration-300 group-hover:opacity-100"
                  />

                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="grid size-11 place-items-center rounded-xl border border-primary/25 bg-primary/12 text-primary transition-transform duration-300 group-hover:scale-105">
                        <Icon className="size-5" />
                      </span>
                      <Badge
                        variant="outline"
                        className="border-glass-border bg-white/[0.04] font-mono text-[10px] text-muted-foreground"
                      >
                        <Zap className="mr-1 size-2.5 text-primary" />
                        {feature.accentTag}
                      </Badge>
                    </div>

                    <h3 className="mt-5 text-lg font-semibold tracking-tight text-foreground">{feature.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{feature.description}</p>
                  </div>

                  <FeatureVisualSnippet id={feature.id} />
                </article>
              </FadeIn>
            );
          })}
        </div>
      </div>
    </section>
  );
}
