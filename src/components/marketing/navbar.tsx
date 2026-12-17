"use client";

import { motion } from "framer-motion";
import { ArrowRight, Menu } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { MARKETING_NAV } from "@/config/marketing";
import { cn } from "@/lib/utils";

export function MarketingNavbar() {
  const [activeId, setActiveId] = React.useState<string>("home");
  const [scrolled, setScrolled] = React.useState<boolean>(false);
  const [mobileOpen, setMobileOpen] = React.useState<boolean>(false);

  React.useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 18);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  React.useEffect(() => {
    const sections = MARKETING_NAV.map((item) => document.getElementById(item.id)).filter(
      (el): el is HTMLElement => Boolean(el),
    );
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      {
        rootMargin: "-25% 0px -55% 0px",
        threshold: [0.1, 0.35, 0.6],
      },
    );

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  return (
    <header className="sticky top-0 z-40 w-full px-4 pt-3 sm:px-6">
      <div
        className={cn(
          "mx-auto flex h-16 max-w-7xl items-center justify-between rounded-2xl px-4 transition-all duration-300 sm:px-6",
          scrolled
            ? "glass-strong bg-[#1C1C28]/80 shadow-[0_16px_48px_-16px_rgba(0,0,0,0.75)]"
            : "glass bg-white/[0.04]",
        )}
      >
        <Logo href="/#home" />

        {/* Desktop navigation */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
          {MARKETING_NAV.map((item) => {
            const isActive = activeId === item.id;
            return (
              <a
                key={item.id}
                href={item.href}
                onClick={() => setActiveId(item.id)}
                aria-current={isActive ? "location" : undefined}
                className={cn(
                  "relative rounded-xl px-3.5 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="marketing-nav-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className="absolute inset-0 -z-10 rounded-xl border border-primary/30 bg-primary/12 shadow-[0_0_20px_-6px_rgba(30,193,203,0.5)]"
                  />
                )}
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Desktop CTA actions */}
        <div className="hidden items-center gap-2.5 md:flex">
          <Button asChild variant="ghost" size="sm" className="rounded-xl text-muted-foreground hover:text-foreground">
            <Link href="/login">Login</Link>
          </Button>
          <Button asChild size="sm" className="rounded-xl px-4">
            <Link href="/register">
              Get Started <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </div>

        {/* Mobile menu button */}
        <Button
          variant="ghost"
          size="icon-sm"
          className="rounded-xl md:hidden"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
        >
          <Menu className="size-5" />
        </Button>
      </div>

      {/* Responsive Mobile Drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="right"
          className="glass-strong flex w-[300px] flex-col justify-between border-l-glass-border bg-[#1C1C28]/95 p-6 sm:w-[340px]"
        >
          <div className="space-y-8">
            <SheetHeader className="p-0 text-left">
              <SheetTitle asChild>
                <div>
                  <Logo href="/#home" />
                </div>
              </SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground">
                One Platform. Every Business.
              </SheetDescription>
            </SheetHeader>

            <nav aria-label="Mobile navigation" className="flex flex-col gap-1.5">
              {MARKETING_NAV.map((item) => {
                const isActive = activeId === item.id;
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    onClick={() => {
                      setActiveId(item.id);
                      setMobileOpen(false);
                    }}
                    className={cn(
                      "flex items-center justify-between rounded-xl px-4 py-3 text-sm font-medium transition-all",
                      isActive
                        ? "border border-primary/30 bg-primary/15 text-foreground"
                        : "text-muted-foreground hover:bg-white/[0.05] hover:text-foreground",
                    )}
                  >
                    <span>{item.label}</span>
                    {isActive && <span className="size-1.5 rounded-full bg-primary" />}
                  </a>
                );
              })}
            </nav>
          </div>

          <div className="flex flex-col gap-2.5 border-t border-glass-border pt-5">
            <Button asChild variant="outline" className="w-full rounded-xl" onClick={() => setMobileOpen(false)}>
              <Link href="/login">Login</Link>
            </Button>
            <Button asChild className="w-full rounded-xl" onClick={() => setMobileOpen(false)}>
              <Link href="/register">
                Get Started <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}
