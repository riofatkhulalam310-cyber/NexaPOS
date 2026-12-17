import type { LucideIcon } from "lucide-react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type StatCardProps = {
  label: string;
  /** Pre-formatted value. Pass `null` when data is not available yet. */
  value: string | null;
  icon: LucideIcon;
  hint?: string;
  className?: string;
};

export function StatCard({ label, value, icon: Icon, hint, className }: StatCardProps) {
  return (
    <Card className={cn("group relative gap-4 overflow-hidden p-5 transition-colors hover:bg-glass-strong", className)}>
      <div className="pointer-events-none absolute -top-12 -right-12 size-32 rounded-full bg-primary/10 blur-2xl transition-opacity group-hover:opacity-100 sm:opacity-60" />
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{label}</p>
        <span className="grid size-9 place-items-center rounded-xl border border-glass-border bg-white/[0.04] text-primary">
          <Icon className="size-4" />
        </span>
      </div>
      <div className="space-y-1">
        <p className={cn("text-2xl font-semibold tracking-tight tabular-nums", value === null && "text-muted-foreground/60")}>
          {value ?? "—"}
        </p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
    </Card>
  );
}
