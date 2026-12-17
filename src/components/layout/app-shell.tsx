"use client";

import { useState } from "react";

import { AppBackground } from "@/components/layout/app-background";
import { MobileSidebar } from "@/components/layout/mobile-sidebar";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import type { ShellUser } from "@/components/layout/user-chip";
import { dashboardNav, type NavSection } from "@/config/navigation";
import { useMediaQuery } from "@/hooks/use-media-query";

type AppShellProps = {
  /**
   * Navigation sections. Defaults to the dashboard nav. Nav items contain
   * icon components, so this prop can only be passed from Client Components.
   */
  navigation?: NavSection[];
  user: ShellUser | null;
  sidebarFooter?: React.ReactNode;
  children: React.ReactNode;
};

/** Authenticated application frame: glass sidebar + top bar + content area. */
export function AppShell({ navigation = dashboardNav, user, sidebarFooter, children }: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const isDesktop = useMediaQuery("(min-width: 1024px)");

  // The off-canvas nav is never shown on desktop, even if it was left open.
  const mobileNavOpen = mobileOpen && !isDesktop;

  return (
    <div className="relative flex min-h-dvh">
      <AppBackground />
      <Sidebar
        sections={navigation}
        collapsed={collapsed}
        onToggle={() => setCollapsed((v) => !v)}
        footer={sidebarFooter}
      />
      <MobileSidebar sections={navigation} open={mobileNavOpen} onOpenChange={setMobileOpen} footer={sidebarFooter} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar user={user} onOpenMobileNav={() => setMobileOpen(true)} />
        <main className="flex-1 px-3 py-6 sm:px-6 lg:pr-6 lg:pl-3">
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
