import { cn } from "@/lib/utils";

/**
 * Decorative ambient background: soft brand-colored glows + subtle grid.
 * Purely visual; ignored by assistive tech.
 */
export function AppBackground({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none fixed inset-0 -z-10 overflow-hidden", className)}>
      <div className="absolute -top-40 -left-32 size-[520px] rounded-full bg-primary/20 blur-[140px]" />
      <div className="absolute top-1/3 -right-40 size-[480px] rounded-full bg-[#7c8cff]/15 blur-[150px]" />
      <div className="absolute -bottom-48 left-1/3 size-[420px] rounded-full bg-primary/10 blur-[130px]" />
      <div
        className="absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,1) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
          maskImage: "radial-gradient(ellipse at center, black 30%, transparent 75%)",
        }}
      />
    </div>
  );
}
