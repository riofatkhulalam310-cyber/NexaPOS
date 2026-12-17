import { ArrowLeft, Building2, ShieldCheck, Sparkles } from "lucide-react";
import Link from "next/link";

import { AppBackground } from "@/components/layout/app-background";
import { Logo } from "@/components/layout/logo";
import { siteConfig } from "@/config/site";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-clip">
      <AppBackground />

      {/* Minimal top bar */}
      <header className="mx-auto flex h-20 w-full max-w-7xl items-center justify-between px-5 sm:px-6">
        <Logo href="/" />
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl border border-glass-border bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
        >
          <ArrowLeft className="size-3.5 text-primary" />
          Kembali ke Beranda
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-5 py-8 sm:px-6 sm:py-12">
        <div className="grid w-full items-center gap-10 lg:grid-cols-12">
          {/* Brand showcase column (Desktop) */}
          <div className="hidden space-y-6 lg:col-span-6 lg:block lg:pr-6">
            <span className="glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 font-mono text-[11px] tracking-[0.14em] text-primary uppercase">
              <span className="size-1.5 rounded-full bg-primary" />
              NexaPOS Workspace
            </span>
            <h1 className="text-4xl leading-tight font-semibold tracking-tight">
              <span className="block text-foreground">One Platform.</span>
              <span className="text-gradient-brand block">Every Business.</span>
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
              {siteConfig.description}
            </p>

            <div className="space-y-3 pt-2">
              {[
                {
                  icon: Building2,
                  title: "Multi-Tenant SaaS Workspace",
                  desc: "Data produk, transaksi, dan pengaturan terisolasi penuh untuk setiap bisnis.",
                },
                {
                  icon: ShieldCheck,
                  title: "Kontrol Peran & Cabang",
                  desc: "Kelola akses Owner, Admin, Manager, hingga Cashier di seluruh lokasi usaha.",
                },
                {
                  icon: Sparkles,
                  title: "Siap untuk Berbagai Kategori UMKM",
                  desc: "Kuliner, ritel, laundry, barbershop, salon, bengkel, hingga grosir.",
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="glass flex items-start gap-3.5 rounded-2xl border border-glass-border bg-[#252535]/60 p-4"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary">
                      <Icon className="size-4" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-foreground">{item.title}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{item.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Auth Card Column */}
          <div className="mx-auto w-full max-w-md lg:col-span-6">{children}</div>
        </div>
      </main>
    </div>
  );
}
