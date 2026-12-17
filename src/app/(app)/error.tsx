"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="glass-strong mx-auto my-12 flex max-w-md flex-col items-center gap-4 rounded-3xl border border-glass-border bg-[#252535]/85 p-8 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-destructive/15 text-destructive ring-1 ring-destructive/30">
        <AlertTriangle className="size-6" />
      </span>
      <div className="space-y-1.5">
        <h2 className="text-lg font-semibold text-foreground">Terjadi Kendala Memuat Dashboard</h2>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Koneksi ke ruang kerja bisnis Anda sementara terganggu. Silakan muat ulang tampilan ini.
        </p>
      </div>
      <Button type="button" onClick={reset} className="mt-2 rounded-xl">
        <RefreshCw className="size-4" />
        Coba Lagi
      </Button>
    </div>
  );
}
