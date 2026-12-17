"use client";

import { Logo } from "@/components/layout/logo";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { NavSection } from "@/config/navigation";

type MobileSidebarProps = {
  sections: NavSection[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  footer?: React.ReactNode;
};

/** Off-canvas navigation for screens below `lg`. */
export function MobileSidebar({ sections, open, onOpenChange, footer }: MobileSidebarProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" className="glass-strong w-[288px] gap-0 border-r-glass-border bg-[#1C1C28]/80 p-0">
        <SheetHeader className="h-16 justify-center px-5">
          <SheetTitle asChild>
            <div>
              <Logo href="/dashboard" />
            </div>
          </SheetTitle>
          <SheetDescription className="sr-only">Main navigation</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-3 py-2 scrollbar-thin">
          <SidebarNav sections={sections} onNavigate={() => onOpenChange(false)} />
        </div>
        {footer && <div className="border-t border-sidebar-border p-3">{footer}</div>}
      </SheetContent>
    </Sheet>
  );
}
