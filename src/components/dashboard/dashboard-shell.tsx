"use client";

import { useState } from "react";

import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";
import type { SwitcherBusinessItem } from "@/components/dashboard/business-switcher";
import { AppBackground } from "@/components/layout/app-background";
import { useMediaQuery } from "@/hooks/use-media-query";
import type { BusinessType } from "@/types/database";
import type { BranchSummary } from "@/types/tenant";

type DashboardShellProps = {
  user: { email: string; fullName: string | null };
  roleName: string;
  permissions: readonly string[];
  activeBusinessId: string;
  activeBusinessName: string;
  activeBusinessType: BusinessType;
  businesses: readonly SwitcherBusinessItem[];
  activeBranchId: string | null;
  activeBranchName?: string | null;
  branches: readonly BranchSummary[];
  children: React.ReactNode;
};

/**
 * Production Phase 4 Dashboard Shell.
 * Combines responsive glass sidebar, sticky header with Business/Branch switchers,
 * and a clean max-width content container.
 */
export function DashboardShell({
  user,
  roleName,
  permissions,
  activeBusinessId,
  activeBusinessName,
  activeBusinessType,
  businesses,
  activeBranchId,
  activeBranchName,
  branches,
  children,
}: DashboardShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const mobileNavOpen = mobileOpen && !isDesktop;

  return (
    <div className="relative flex min-h-dvh overflow-x-clip">
      <AppBackground />

      <DashboardSidebar
        permissions={permissions}
        businessName={activeBusinessName}
        businessType={activeBusinessType}
        roleName={roleName}
        branchName={activeBranchName}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((v) => !v)}
        mobileOpen={mobileNavOpen}
        onMobileOpenChange={setMobileOpen}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardHeader
          user={user}
          roleName={roleName}
          activeBusinessId={activeBusinessId}
          businesses={businesses}
          activeBranchId={activeBranchId}
          branches={branches}
          onOpenMobileNav={() => setMobileOpen(true)}
        />

        <main className="flex-1 px-3 py-6 sm:px-6 lg:pr-6 lg:pl-3">
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
