"use client";

import { motion } from "framer-motion";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";

import { Logo } from "@/components/layout/logo";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { NavSection } from "@/config/navigation";
import { cn } from "@/lib/utils";

export const SIDEBAR_WIDTH = 272;
export const SIDEBAR_WIDTH_COLLAPSED = 84;

type SidebarProps = {
  sections: NavSection[];
  collapsed: boolean;
  onToggle: () => void;
  footer?: React.ReactNode;
};

/** Desktop glass sidebar (hidden below `lg`). */
export function Sidebar({ sections, collapsed, onToggle, footer }: SidebarProps) {
  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH }}
      transition={{ type: "spring", stiffness: 320, damping: 34 }}
      className="sticky top-0 hidden h-dvh shrink-0 p-3 lg:block"
    >
      <div className="glass flex h-full flex-col overflow-hidden rounded-2xl bg-sidebar">
        <div className={cn("flex h-16 items-center px-4", collapsed ? "justify-center" : "justify-between")}>
          <Logo href="/dashboard" iconOnly={collapsed} />
          {!collapsed && (
            <Button variant="ghost" size="icon-sm" onClick={onToggle} aria-label="Collapse sidebar">
              <PanelLeftClose />
            </Button>
          )}
        </div>

        <ScrollArea className="flex-1 px-3 py-2">
          <SidebarNav sections={sections} collapsed={collapsed} />
        </ScrollArea>

        <div className="border-t border-sidebar-border p-3">
          {collapsed ? (
            <Button variant="ghost" size="icon" className="mx-auto flex" onClick={onToggle} aria-label="Expand sidebar">
              <PanelLeftOpen />
            </Button>
          ) : (
            footer
          )}
        </div>
      </div>
    </motion.aside>
  );
}
