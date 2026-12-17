"use client";

import { Menu } from "lucide-react";

import { LogoutButton } from "@/components/auth/logout-button";
import { UserChip, type ShellUser } from "@/components/layout/user-chip";
import { Button } from "@/components/ui/button";

type TopbarProps = {
  user: ShellUser | null;
  onOpenMobileNav: () => void;
};

export function Topbar({ user, onOpenMobileNav }: TopbarProps) {
  return (
    <header className="sticky top-0 z-30 px-3 pt-3 lg:pr-3 lg:pl-0">
      <div className="glass flex h-14 items-center gap-3 rounded-2xl bg-[#1C1C28]/40 px-3 sm:px-4">
        <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={onOpenMobileNav} aria-label="Open navigation">
          <Menu />
        </Button>
        <div className="ml-auto flex items-center gap-2">
          <UserChip user={user} />
          {user && <LogoutButton variant="outline" size="sm" className="rounded-xl" />}
        </div>
      </div>
    </header>
  );
}
