"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { NavItem, NavSection } from "@/config/navigation";
import { cn } from "@/lib/utils";

type SidebarNavProps = {
  sections: NavSection[];
  collapsed?: boolean;
  onNavigate?: () => void;
};

function isActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") {
    return pathname === "/dashboard";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({
  item,
  active,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;

  const content = (
    <>
      {active && (
        <motion.span
          layoutId="sidebar-active"
          className="absolute inset-0 rounded-xl border border-primary/25 bg-gradient-to-r from-primary/20 to-primary/5"
          transition={{ type: "spring", stiffness: 420, damping: 34 }}
        />
      )}
      <Icon className={cn("relative size-[18px] shrink-0", active ? "text-primary" : "text-muted-foreground group-hover:text-foreground")} />
      {!collapsed && (
        <>
          <span className="relative truncate">{item.title}</span>
          {item.comingSoon && (
            <Badge variant="outline" className="relative ml-auto border-glass-border px-1.5 py-0 text-[10px] text-muted-foreground">
              Soon
            </Badge>
          )}
        </>
      )}
    </>
  );

  const className = cn(
    "group relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors",
    collapsed && "justify-center px-0",
    active ? "text-foreground" : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-foreground",
    item.comingSoon && "cursor-not-allowed opacity-60 hover:bg-transparent",
  );

  const node = item.comingSoon ? (
    <span className={className} aria-disabled="true">
      {content}
    </span>
  ) : (
    <Link href={item.href} className={className} aria-current={active ? "page" : undefined} onClick={onNavigate}>
      {content}
    </Link>
  );

  if (!collapsed) return node;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{node}</TooltipTrigger>
      <TooltipContent side="right">
        {item.title}
        {item.comingSoon ? " (soon)" : ""}
      </TooltipContent>
    </Tooltip>
  );
}

export function SidebarNav({ sections, collapsed = false, onNavigate }: SidebarNavProps) {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-6" aria-label="Main navigation">
      {sections.map((section) => (
        <div key={section.label} className="flex flex-col gap-1">
          {collapsed ? (
            <div className="mx-auto mb-1 h-px w-6 bg-sidebar-border" />
          ) : (
            <p className="mb-1 px-3 text-[11px] font-semibold tracking-[0.12em] text-muted-foreground/70 uppercase">
              {section.label}
            </p>
          )}
          {section.items.map((item) => (
            <NavLink
              key={item.href}
              item={item}
              active={isActive(pathname, item.href)}
              collapsed={collapsed}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      ))}
    </nav>
  );
}
