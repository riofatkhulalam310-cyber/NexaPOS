import Link from "next/link";

import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

type LogoProps = {
  href?: string;
  /** Hide the wordmark (e.g. collapsed sidebar). */
  iconOnly?: boolean;
  className?: string;
};

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#5FE3EA] to-primary shadow-glow",
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" className="size-5 text-primary-foreground" fill="currentColor">
        <path d="M5 19V5h2.6l8.2 9.3V5H19v14h-2.6L8.2 9.7V19z" />
      </svg>
    </span>
  );
}

export function Logo({ href = "/", iconOnly = false, className }: LogoProps) {
  return (
    <Link
      href={href}
      className={cn("flex items-center gap-2.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
      aria-label={siteConfig.name}
    >
      <LogoMark />
      {!iconOnly && (
        <span className="text-lg font-semibold tracking-tight">
          Nexa<span className="text-primary">POS</span>
        </span>
      )}
    </Link>
  );
}
