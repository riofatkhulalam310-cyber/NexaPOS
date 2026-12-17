"use client";

import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, Lock, LogIn, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { forgotPasswordAction, signInAction } from "@/features/auth/actions";

const CALLBACK_ERROR_MAP: Record<string, string> = {
  auth_callback_failed: "Sesi verifikasi tidak valid atau telah berakhir. Silakan masuk kembali.",
  link_expired: "Tautan verifikasi atau reset kata sandi telah kedaluwarsa. Silakan ajukan tautan baru.",
  supabase_not_configured: "Konfigurasi Supabase (.env.local) belum diatur pada server.",
};

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") ?? "/dashboard";
  const callbackErrorCode = searchParams.get("error");
  const initialCallbackError = callbackErrorCode ? CALLBACK_ERROR_MAP[callbackErrorCode] ?? null : null;

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [rememberMe, setRememberMe] = React.useState(true);
  const [showPassword, setShowPassword] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(initialCallbackError);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);

  // Forgot password modal state
  const [forgotOpen, setForgotOpen] = React.useState(false);
  const [resetEmail, setResetEmail] = React.useState("");
  const [resetLoading, setResetLoading] = React.useState(false);
  const [resetError, setResetError] = React.useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!email.trim() || !email.includes("@")) {
      setError("Masukkan alamat email yang valid.");
      return;
    }
    if (password.length < 6) {
      setError("Kata sandi minimal terdiri dari 6 karakter.");
      return;
    }

    setLoading(true);
    try {
      const result = await signInAction({ email, password, next: nextPath });
      if (!result.ok) {
        setError(result.error);
        return;
      }

      setSuccessMsg("Berhasil masuk. Mengarahkan ke ruang kerja Anda...");
      router.push(result.data?.redirectTo ?? "/dashboard");
      router.refresh();
    } catch {
      setError("Gagal menghubungi layanan autentikasi. Silakan coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetRequest = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setResetError(null);
    setResetSuccess(null);

    if (!resetEmail.trim() || !resetEmail.includes("@")) {
      setResetError("Masukkan alamat email yang valid.");
      return;
    }

    setResetLoading(true);
    try {
      const result = await forgotPasswordAction({ email: resetEmail });
      if (!result.ok) {
        setResetError(result.error);
        return;
      }
      setResetSuccess(result.message ?? "Tautan reset kata sandi telah dikirim.");
    } catch {
      setResetError("Terjadi kesalahan saat mengirim tautan reset. Coba lagi nanti.");
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="glass-strong rounded-3xl border border-glass-border bg-[#252535]/80 p-6 shadow-2xl sm:p-8">
      <div className="space-y-1.5">
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">Welcome back</h2>
        <p className="text-xs text-muted-foreground sm:text-sm">
          Masuk ke ruang kerja NexaPOS untuk mengelola operasional bisnis Anda.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/15 p-3 text-xs text-rose-200"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-400/35 bg-emerald-400/12 p-3 text-xs text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-300" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="login-email">Email</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="nama@bisnisanda.com"
              className="pl-10"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              required
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="login-password">Password</Label>
          <div className="relative">
            <Lock className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Masukkan kata sandi"
              className="pr-10 pl-10"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            <Checkbox
              id="remember-me"
              checked={rememberMe}
              onCheckedChange={(checked) => setRememberMe(checked === true)}
              disabled={loading}
            />
            <Label htmlFor="remember-me" className="cursor-pointer text-xs font-normal text-muted-foreground">
              Remember me
            </Label>
          </div>

          <button
            type="button"
            onClick={() => {
              setResetEmail(email);
              setResetError(null);
              setResetSuccess(null);
              setForgotOpen(true);
            }}
            className="text-xs font-medium text-primary transition-colors hover:underline"
          >
            Forgot password?
          </button>
        </div>

        <Button type="submit" size="lg" className="mt-2 w-full rounded-xl font-semibold" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Memverifikasi...
            </>
          ) : (
            <>
              <LogIn className="size-4" />
              Login
            </>
          )}
        </Button>
      </form>

      <p className="mt-6 border-t border-glass-border pt-5 text-center text-xs text-muted-foreground">
        Belum memiliki akun NexaPOS?{" "}
        <Link href="/register" className="font-semibold text-primary hover:underline">
          Buat akun sekarang
        </Link>
      </p>

      {/* Forgot Password Dialog */}
      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Kata Sandi</DialogTitle>
            <DialogDescription>
              Masukkan alamat email akun Anda untuk menerima tautan pemulihan kata sandi melalui email.
            </DialogDescription>
          </DialogHeader>

          {resetError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/15 p-3 text-xs text-rose-200"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
              <span>{resetError}</span>
            </div>
          )}

          {resetSuccess ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-emerald-400/35 bg-emerald-400/12 p-4 text-xs leading-relaxed text-emerald-100"
            >
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-300" />
              <div>
                <p className="font-semibold text-emerald-200">Permintaan Terkirim</p>
                <p className="mt-1 text-muted-foreground">{resetSuccess}</p>
              </div>
            </div>
          ) : (
            <form id="forgot-password-form" onSubmit={handleResetRequest} className="space-y-3 py-1" noValidate>
              <div className="space-y-2">
                <Label htmlFor="reset-email">Alamat Email</Label>
                <Input
                  id="reset-email"
                  type="email"
                  placeholder="nama@bisnisanda.com"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  disabled={resetLoading}
                  required
                />
              </div>
            </form>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" className="rounded-xl" onClick={() => setForgotOpen(false)}>
              Tutup
            </Button>
            {!resetSuccess && (
              <Button type="submit" form="forgot-password-form" className="rounded-xl" disabled={resetLoading}>
                {resetLoading ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Mengirim...
                  </>
                ) : (
                  "Kirim Tautan Reset"
                )}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
