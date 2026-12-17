"use client";

import { ChevronDown, Loader2, LogOut, ShieldCheck, User } from "lucide-react";
import * as React from "react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOutAction } from "@/features/auth/actions";

type UserProfileMenuProps = {
  user: {
    email: string;
    fullName: string | null;
  };
  roleName: string;
};

function getInitials(fullName: string | null, email: string): string {
  const source = fullName?.trim() || email;
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
}

export function UserProfileMenu({ user, roleName }: UserProfileMenuProps) {
  const [logoutOpen, setLogoutOpen] = React.useState(false);
  const [pending, startTransition] = React.useTransition();

  const handleLogout = () => {
    startTransition(async () => {
      await signOutAction();
    });
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Menu profil pengguna"
            className="glass flex h-9 items-center gap-2 rounded-xl border border-glass-border bg-white/[0.04] py-1 pr-2.5 pl-1.5 text-left transition-colors outline-none hover:border-primary/40 hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Avatar className="size-6">
              <AvatarFallback className="bg-primary/20 text-[10px] font-semibold text-primary">
                {getInitials(user.fullName, user.email)}
              </AvatarFallback>
            </Avatar>
            <span className="hidden max-w-[130px] truncate text-xs font-medium text-foreground md:block">
              {user.fullName ?? user.email}
            </span>
            <ChevronDown className="size-3.5 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="font-normal normal-case">
            <div className="space-y-1">
              <p className="truncate text-sm font-semibold text-foreground">{user.fullName ?? "Pengguna NexaPOS"}</p>
              <p className="truncate font-mono text-[11px] text-muted-foreground">{user.email}</p>
              <Badge variant="outline" className="mt-1 border-primary/35 bg-primary/10 text-[10px] text-primary">
                <ShieldCheck className="mr-1 size-3" />
                {roleName}
              </Badge>
            </div>
          </DropdownMenuLabel>

          <DropdownMenuSeparator />

          <DropdownMenuItem asChild>
            <a href="#profile-settings" className="text-xs">
              <User className="size-4 text-primary" />
              <span>Profil Pengguna</span>
            </a>
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            variant="destructive"
            onSelect={() => setLogoutOpen(true)}
            className="text-xs font-medium"
          >
            <LogOut className="size-4" />
            <span>Logout</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={logoutOpen} onOpenChange={(next) => !pending && setLogoutOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Keluar dari NexaPOS?</DialogTitle>
            <DialogDescription>
              Sesi login Anda pada perangkat ini akan diakhiri dan Anda perlu masuk kembali untuk mengakses ruang kerja
              bisnis.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="rounded-xl"
              onClick={() => setLogoutOpen(false)}
              disabled={pending}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="rounded-xl"
              onClick={handleLogout}
              disabled={pending}
            >
              {pending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Keluar...
                </>
              ) : (
                <>
                  <LogOut className="size-4" />
                  Ya, Logout
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
