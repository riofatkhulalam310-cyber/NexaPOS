"use client";

import { Check, ChevronsUpDown, Loader2, MapPin, Store } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { switchActiveBranchAction } from "@/features/dashboard/actions";
import { cn } from "@/lib/utils";
import type { BranchSummary } from "@/types/tenant";

type BranchSwitcherProps = {
  activeBranchId: string | null;
  branches: readonly BranchSummary[];
  className?: string;
};

export function BranchSwitcher({ activeBranchId, branches, className }: BranchSwitcherProps) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);

  const active = branches.find((b) => b.id === activeBranchId) ?? branches[0] ?? null;

  const handleSelect = (branchId: string) => {
    if (branchId === activeBranchId) return;
    setError(null);
    startTransition(async () => {
      const res = await switchActiveBranchAction(branchId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.refresh();
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={pending || branches.length === 0}
          aria-label="Pilih cabang aktif"
          className={cn(
            "glass flex h-9 max-w-[180px] items-center gap-2 rounded-xl border border-glass-border bg-white/[0.04] px-2.5 text-left text-xs transition-colors outline-none hover:border-primary/40 hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 sm:max-w-[200px]",
            className,
          )}
        >
          {pending ? (
            <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" />
          ) : (
            <Store className="size-3.5 shrink-0 text-primary" />
          )}
          <span className="min-w-0 flex-1 truncate font-medium text-foreground">
            {active?.name ?? "Belum ada cabang"}
          </span>
          <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel>Cabang Aktif ({branches.length})</DropdownMenuLabel>
        {error && <p className="px-2.5 pb-1.5 text-[11px] text-rose-300">{error}</p>}

        {branches.length === 0 ? (
          <p className="px-2.5 py-2 text-xs text-muted-foreground">Belum ada cabang aktif pada bisnis ini.</p>
        ) : (
          branches.map((branch) => {
            const isCurrent = branch.id === active?.id;
            return (
              <DropdownMenuItem
                key={branch.id}
                onSelect={() => handleSelect(branch.id)}
                disabled={pending}
                className="flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-foreground">
                    {branch.name}
                    {branch.is_main ? (
                      <span className="ml-1.5 rounded bg-primary/15 px-1 py-0.5 font-mono text-[9px] text-primary">
                        MAIN
                      </span>
                    ) : branch.code ? (
                      <span className="ml-1.5 font-mono text-[10px] text-muted-foreground">({branch.code})</span>
                    ) : null}
                  </p>
                  {branch.address && (
                    <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-muted-foreground">
                      <MapPin className="size-3 shrink-0" />
                      <span className="truncate">{branch.address}</span>
                    </p>
                  )}
                </div>
                {isCurrent && <Check className="mt-0.5 size-4 shrink-0 text-primary" />}
              </DropdownMenuItem>
            );
          })
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
