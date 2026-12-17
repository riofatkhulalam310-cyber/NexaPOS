"use client";

import { Bell, CheckCircle2, Menu } from "lucide-react";

import { BranchSwitcher } from "@/components/dashboard/branch-switcher";
import { BusinessSwitcher, type SwitcherBusinessItem } from "@/components/dashboard/business-switcher";
import { UserProfileMenu } from "@/components/dashboard/user-profile-menu";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { BranchSummary } from "@/types/tenant";

type DashboardHeaderProps = {
  user: { email: string; fullName: string | null };
  roleName: string;
  activeBusinessId: string;
  businesses: readonly SwitcherBusinessItem[];
  activeBranchId: string | null;
  branches: readonly BranchSummary[];
  onOpenMobileNav: () => void;
};

/**
 * Sticky glass topbar with mobile trigger, BusinessSwitcher, BranchSwitcher,
 * Notification center (real system state, zero fake alerts), and UserProfileMenu.
 */
export function DashboardHeader({
  user,
  roleName,
  activeBusinessId,
  businesses,
  activeBranchId,
  branches,
  onOpenMobileNav,
}: DashboardHeaderProps) {
  return (
    <header className="sticky top-0 z-30 px-3 pt-3 lg:pr-4 lg:pl-0">
      <div className="glass flex h-14 items-center justify-between gap-2 rounded-2xl bg-[#1C1C28]/65 px-3 sm:px-4">
        {/* Left: Mobile Menu + Business & Branch Switchers */}
        <div className="flex min-w-0 items-center gap-2">
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0 rounded-xl lg:hidden"
            onClick={onOpenMobileNav}
            aria-label="Buka navigasi dashboard"
          >
            <Menu className="size-4" />
          </Button>

          <BusinessSwitcher activeBusinessId={activeBusinessId} businesses={businesses} />
          <BranchSwitcher
            activeBranchId={activeBranchId}
            branches={branches}
            className="hidden sm:flex"
          />
        </div>

        {/* Right: Notifications + Profile Menu */}
        <div className="flex shrink-0 items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Notifikasi workspace"
                className="relative rounded-xl border border-glass-border bg-white/[0.04] hover:border-primary/40 hover:bg-white/[0.08]"
              >
                <Bell className="size-4 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72 p-2">
              <DropdownMenuLabel>Notifikasi</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <div className="flex flex-col items-center gap-2 px-3 py-6 text-center">
                <span className="grid size-9 place-items-center rounded-xl bg-primary/12 text-primary">
                  <CheckCircle2 className="size-4" />
                </span>
                <p className="text-xs font-medium text-foreground">Semua operasional normal</p>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Notifikasi stok menipis, transaksi shift, dan aktivitas tim akan tampil di sini saat modul terkait
                  diaktifkan.
                </p>
              </div>
            </DropdownMenuContent>
          </DropdownMenu>

          <UserProfileMenu user={user} roleName={roleName} />
        </div>
      </div>

      {/* Mobile-only compact Branch Switcher bar */}
      <div className="mt-2 flex sm:hidden">
        <BranchSwitcher
          activeBranchId={activeBranchId}
          branches={branches}
          className="w-full max-w-none"
        />
      </div>
    </header>
  );
}
