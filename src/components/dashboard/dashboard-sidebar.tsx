"use client";

import { motion } from "framer-motion";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";

import { Logo } from "@/components/layout/logo";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { WorkspaceStatus } from "@/components/layout/workspace-status";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { dashboardNav, filterNavByPermissions } from "@/config/navigation";
import { cn } from "@/lib/utils";
import { getVerticalNavSection } from "@/modules/shared/registry";
import type { BusinessType } from "@/types/database";

export const DASHBOARD_SIDEBAR_WIDTH = 272;
export const DASHBOARD_SIDEBAR_COLLAPSED = 84;

type DashboardSidebarProps = {
  permissions: readonly string[];
  businessName: string;
  businessType: BusinessType;
  roleName: string;
  branchName?: string | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onMobileOpenChange: (open: boolean) => void;
};

/**
 * Reusable Phase 4 Dashboard Sidebar.
 * - Filters navigation items strictly by the user's verified RBAC permissions.
 * - Renders collapsible glass sidebar on desktop (`lg+`) and Sheet drawer on mobile/tablet.
 */
export function DashboardSidebar({
  permissions,
  businessName,
  businessType,
  roleName,
  branchName,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onMobileOpenChange,
}: DashboardSidebarProps) {
  const verticalSection = getVerticalNavSection(businessType);
  const combinedNav = verticalSection
    ? [...dashboardNav.slice(0, 1), verticalSection, ...dashboardNav.slice(1)]
    : dashboardNav;
  const allowedSections = filterNavByPermissions(combinedNav, permissions);

  const footerNode = (
    <WorkspaceStatus businessName={businessName} roleName={roleName} branchName={branchName} />
  );

  return (
    <>
      {/* Desktop glass sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? DASHBOARD_SIDEBAR_COLLAPSED : DASHBOARD_SIDEBAR_WIDTH }}
        transition={{ type: "spring", stiffness: 340, damping: 36 }}
        className="sticky top-0 hidden h-dvh shrink-0 p-3 lg:block"
      >
        <div className="glass flex h-full flex-col overflow-hidden rounded-2xl bg-sidebar">
          <div className={cn("flex h-16 items-center px-4", collapsed ? "justify-center" : "justify-between")}>
            <Logo href="/dashboard" iconOnly={collapsed} />
            {!collapsed && (
              <Button variant="ghost" size="icon-sm" onClick={onToggleCollapse} aria-label="Collapse sidebar">
                <PanelLeftClose className="size-4" />
              </Button>
            )}
          </div>

          <ScrollArea className="flex-1 px-3 py-2">
            <SidebarNav sections={allowedSections} collapsed={collapsed} />
          </ScrollArea>

          <div className="border-t border-sidebar-border p-3">
            {collapsed ? (
              <Button
                variant="ghost"
                size="icon"
                className="mx-auto flex"
                onClick={onToggleCollapse}
                aria-label="Expand sidebar"
              >
                <PanelLeftOpen className="size-4" />
              </Button>
            ) : (
              footerNode
            )}
          </div>
        </div>
      </motion.aside>

      {/* Mobile / Tablet glass drawer */}
      <Sheet open={mobileOpen} onOpenChange={onMobileOpenChange}>
        <SheetContent
          side="left"
          className="glass-strong flex w-[288px] flex-col gap-0 border-r-glass-border bg-[#1C1C28]/95 p-0"
        >
          <SheetHeader className="h-16 justify-center border-b border-sidebar-border px-5">
            <SheetTitle asChild>
              <div>
                <Logo href="/dashboard" />
              </div>
            </SheetTitle>
            <SheetDescription className="sr-only">Navigasi utama dashboard NexaPOS</SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto px-3 py-3 scrollbar-thin">
            <SidebarNav sections={allowedSections} onNavigate={() => onMobileOpenChange(false)} />
          </div>

          <div className="border-t border-sidebar-border p-3">{footerNode}</div>
        </SheetContent>
      </Sheet>
    </>
  );
}
