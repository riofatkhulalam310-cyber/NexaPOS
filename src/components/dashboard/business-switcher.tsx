"use client";

import { Building2, Check, ChevronsUpDown, Loader2, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { switchActiveBusinessAction } from "@/features/onboarding/actions";
import { cn } from "@/lib/utils";

export type SwitcherBusinessItem = {
  id: string;
  name: string;
  slug: string;
  roleName: string;
};

type BusinessSwitcherProps = {
  activeBusinessId: string;
  businesses: readonly SwitcherBusinessItem[];
  className?: string;
};

export function BusinessSwitcher({ activeBusinessId, businesses, className }: BusinessSwitcherProps) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);

  const active = businesses.find((b) => b.id === activeBusinessId) ?? businesses[0];

  const handleSelect = (businessId: string) => {
    if (businessId === activeBusinessId) return;
    setError(null);
    startTransition(async () => {
      const res = await switchActiveBusinessAction(businessId);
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
          disabled={pending}
          aria-label="Pilih bisnis aktif"
          className={cn(
            "glass flex h-9 max-w-[210px] items-center gap-2 rounded-xl border border-glass-border bg-white/[0.04] px-2.5 text-left text-xs transition-colors outline-none hover:border-primary/40 hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-ring sm:max-w-[240px]",
            className,
          )}
        >
          <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary">
            {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Building2 className="size-3.5" />}
          </span>
          <span className="min-w-0 flex-1 truncate font-medium text-foreground">
            {active?.name ?? "Workspace"}
          </span>
          <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Bisnis Anda ({businesses.length})</DropdownMenuLabel>
        {error && <p className="px-2.5 pb-1.5 text-[11px] text-rose-300">{error}</p>}

        {businesses.map((biz) => {
          const isCurrent = biz.id === activeBusinessId;
          return (
            <DropdownMenuItem
              key={biz.id}
              onSelect={() => handleSelect(biz.id)}
              disabled={pending}
              className="flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-foreground">{biz.name}</p>
                <p className="truncate text-[11px] text-muted-foreground">{biz.roleName}</p>
              </div>
              {isCurrent && <Check className="size-4 shrink-0 text-primary" />}
            </DropdownMenuItem>
          );
        })}

        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/onboarding?new=1" className="text-xs font-medium text-primary">
            <Plus className="size-4 text-primary" />
            <span>Tambah Bisnis Baru</span>
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
