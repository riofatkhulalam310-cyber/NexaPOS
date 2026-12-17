"use client";

import { Loader2, LogOut } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { signOutAction } from "@/features/auth/actions";

type LogoutButtonProps = {
  variant?: "ghost" | "outline" | "destructive";
  size?: "sm" | "default" | "icon-sm";
  className?: string;
};

export function LogoutButton({ variant = "ghost", size = "sm", className }: LogoutButtonProps) {
  const [open, setOpen] = React.useState(false);
  const [pending, startTransition] = React.useTransition();

  const handleConfirm = () => {
    startTransition(async () => {
      await signOutAction();
    });
  };

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        className={className}
        onClick={() => setOpen(true)}
        aria-label="Logout"
      >
        <LogOut className="size-4" />
        {size !== "icon-sm" && <span>Logout</span>}
      </Button>

      <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Keluar dari NexaPOS?</DialogTitle>
            <DialogDescription>
              Sesi login Anda pada perangkat ini akan diakhiri dan Anda harus masuk kembali untuk mengakses dashboard
              bisnis.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" className="rounded-xl" onClick={() => setOpen(false)} disabled={pending}>
              Batal
            </Button>
            <Button type="button" variant="destructive" className="rounded-xl" onClick={handleConfirm} disabled={pending}>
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
