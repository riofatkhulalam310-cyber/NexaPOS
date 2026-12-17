"use client";

import { AlertCircle, CheckCircle2, Loader2, Phone, Save, User } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateProfileAction } from "@/features/auth/actions";

type ProfileCardProps = {
  email: string;
  initialFullName: string | null;
  initialPhone: string | null;
};

export function ProfileCard({ email, initialFullName, initialPhone }: ProfileCardProps) {
  const [fullName, setFullName] = React.useState(initialFullName ?? "");
  const [phone, setPhone] = React.useState(initialPhone ?? "");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (fullName.trim().length < 2) {
      setError("Nama lengkap minimal 2 karakter.");
      return;
    }

    setSaving(true);
    try {
      const result = await updateProfileAction({ fullName, phone });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSuccess(result.message ?? "Profil berhasil diperbarui.");
    } catch {
      setError("Gagal memperbarui profil. Coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Profil Pengguna</CardTitle>
        <CardDescription>Lengkapi atau perbarui informasi akun Anda yang tersimpan di Supabase.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/15 p-3 text-xs text-rose-200"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-emerald-400/35 bg-emerald-400/12 p-3 text-xs text-emerald-200"
            >
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-300" />
              <span>{success}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="profile-email">Email</Label>
            <Input id="profile-email" value={email} disabled className="opacity-70" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="profile-fullname">Nama Lengkap</Label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="profile-fullname"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nama lengkap Anda"
                className="pl-10"
                disabled={saving}
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="profile-phone">Nomor Telepon (Opsional)</Label>
            <div className="relative">
              <Phone className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="profile-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0812-xxxx-xxxx"
                className="pl-10"
                disabled={saving}
              />
            </div>
          </div>

          <Button type="submit" size="sm" className="w-full rounded-xl" disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Menyimpan...
              </>
            ) : (
              <>
                <Save className="size-4" />
                Simpan Profil
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
