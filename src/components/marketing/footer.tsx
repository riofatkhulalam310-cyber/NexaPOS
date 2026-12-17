import { Mail } from "lucide-react";
import Link from "next/link";

import { Logo } from "@/components/layout/logo";
import { BUSINESS_SOLUTIONS } from "@/config/marketing";
import { siteConfig } from "@/config/site";

const PRODUCT_LINKS = [
  { label: "Features", href: "/#features" },
  { label: "Interactive Showcase", href: "/#showcase" },
  { label: "Pricing Plans", href: "/#pricing" },
  { label: "Dashboard Preview", href: "/dashboard" },
] as const;

const COMPANY_LINKS = [
  { label: "About NexaPOS", href: "/#about" },
  { label: "Platform Security", href: "/#trust" },
  { label: "Contact & Consultation", href: "/#contact" },
  { label: "Login", href: "/login" },
  { label: "Create Account", href: "/register" },
] as const;

export function MarketingFooter() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="relative border-t border-glass-border bg-[#171722]/80 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-5 pt-16 pb-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand column */}
          <div className="space-y-4 lg:col-span-4">
            <Logo href="/#home" />
            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
              Universal POS &amp; Business Management SaaS Platform yang dirancang membantu UMKM mengelola transaksi,
              inventori, pelanggan, dan cabang secara modern dalam satu ekosistem terpadu.
            </p>
            <div className="inline-flex items-center gap-2 rounded-xl border border-glass-border bg-white/[0.04] px-3.5 py-2 text-xs text-muted-foreground">
              <Mail className="size-3.5 text-primary" />
              <span>Email (konfigurasi):</span>
              <a
                href={`mailto:${siteConfig.contact.emailPlaceholder}`}
                className="font-mono text-foreground transition-colors hover:text-primary"
              >
                {siteConfig.contact.emailPlaceholder}
              </a>
            </div>
          </div>

          {/* Product links */}
          <div className="space-y-3.5 lg:col-span-2 lg:col-start-6">
            <h3 className="text-xs font-semibold tracking-[0.14em] text-foreground uppercase">Product</h3>
            <ul className="space-y-2.5 text-sm text-muted-foreground">
              {PRODUCT_LINKS.map((item) => (
                <li key={item.label}>
                  <Link href={item.href} className="transition-colors hover:text-primary">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Solutions links */}
          <div className="space-y-3.5 lg:col-span-3">
            <h3 className="text-xs font-semibold tracking-[0.14em] text-foreground uppercase">Solutions</h3>
            <ul className="space-y-2.5 text-sm text-muted-foreground">
              {BUSINESS_SOLUTIONS.map((solution) => (
                <li key={solution.id}>
                  <Link href="/#solutions" className="transition-colors hover:text-primary">
                    {solution.category}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Company & Contact */}
          <div className="space-y-3.5 lg:col-span-2">
            <h3 className="text-xs font-semibold tracking-[0.14em] text-foreground uppercase">Company</h3>
            <ul className="space-y-2.5 text-sm text-muted-foreground">
              {COMPANY_LINKS.map((item) => (
                <li key={item.label}>
                  <Link href={item.href} className="transition-colors hover:text-primary">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-glass-border pt-8 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <p>
            &copy; {currentYear} {siteConfig.name}. All rights reserved. &ldquo;{siteConfig.tagline}&rdquo;
          </p>
          <div className="flex flex-wrap items-center gap-4">
            {siteConfig.contact.socials.map((social) => (
              <a
                key={social.id}
                href="#contact"
                className="transition-colors hover:text-primary"
                title={`${social.label}: ${social.handlePlaceholder}`}
              >
                {social.label}
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
