"use client";

import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Globe,
  ImagePlus,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Save,
  Wallet,
} from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { BUSINESS_TYPES } from "@/config/business-types";
import { CURRENCY_OPTIONS, TIMEZONE_OPTIONS } from "@/config/onboarding";
import { updateBusinessProfileAction, uploadBusinessLogoAction } from "@/features/business/actions";
import { cn } from "@/lib/utils";
import type { BusinessType } from "@/types/database";

type BusinessSettingsFormProps = {
  business: {
    id: string;
    name: string;
    slug: string;
    business_type: BusinessType;
    email: string | null;
    phone: string | null;
    address: string | null;
    currency: string;
    timezone: string;
    logo_url: string | null;
  };
  isOwner: boolean;
};

export function BusinessSettingsForm({ business, isOwner }: BusinessSettingsFormProps) {
  const router = useRouter();
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [name, setName] = React.useState(business.name);
  const [businessType, setBusinessType] = React.useState<BusinessType>(business.business_type);
  const [currency, setCurrency] = React.useState(business.currency);
  const [timezone, setTimezone] = React.useState(business.timezone);
  const [email, setEmail] = React.useState(business.email ?? "");
  const [phone, setPhone] = React.useState(business.phone ?? "");
  const [address, setAddress] = React.useState(business.address ?? "");
  const [logoUrl, setLogoUrl] = React.useState<string | null>(business.logo_url);

  const [saving, setSaving] = React.useState(false);
  const [uploadingLogo, setUploadingLogo] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !isOwner) return;

    setError(null);
    setSuccess(null);
    setUploadingLogo(true);
    try {
      const formData = new FormData();
      formData.append("logo", file);
      const res = await uploadBusinessLogoAction(formData);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (res.data?.logoUrl) setLogoUrl(res.data.logoUrl);
      setSuccess(res.message ?? "Logo bisnis berhasil diunggah.");
      router.refresh();
    } catch {
      setError("Gagal mengunggah logo. Coba lagi.");
    } finally {
      setUploadingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isOwner) return;
    setError(null);
    setSuccess(null);

    if (name.trim().length < 2) {
      setError("Nama bisnis minimal 2 karakter.");
      return;
    }

    setSaving(true);
    try {
      const res = await updateBusinessProfileAction({
        name,
        businessType,
        currency,
        timezone,
        email,
        phone,
        address,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSuccess(res.message ?? "Pengaturan bisnis berhasil disimpan.");
      router.refresh();
    } catch {
      setError("Terjadi kesalahan saat menyimpan pengaturan bisnis.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {!isOwner && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-xs text-amber-100">
          <Lock className="mt-0.5 size-4 shrink-0 text-amber-300" />
          <div>
            <p className="font-semibold text-amber-200">Mode Baca Saja (Khusus Owner)</p>
            <p className="mt-0.5 text-muted-foreground">
              Hanya pemilik bisnis (Owner) yang dapat mengubah profil, kategori, mata uang, atau logo bisnis.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/15 p-3.5 text-xs text-rose-200"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-emerald-400/35 bg-emerald-400/12 p-3.5 text-xs text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-300" />
          <span>{success}</span>
        </div>
      )}

      {/* Logo Upload Card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Logo Bisnis</CardTitle>
          <CardDescription>
            Unggah logo resmi bisnis Anda ke Supabase Storage (PNG, JPG, atau WEBP, maks. 2 MB).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center gap-5">
            <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-2xl border border-glass-border bg-[#1C1C28]/80">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoUrl} alt={`Logo ${business.name}`} className="size-full object-cover" />
              ) : (
                <Building2 className="size-8 text-primary/70" />
              )}
            </div>

            <div className="space-y-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleLogoChange}
                disabled={!isOwner || uploadingLogo}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl"
                disabled={!isOwner || uploadingLogo}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploadingLogo ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Mengunggah...
                  </>
                ) : (
                  <>
                    <ImagePlus className="size-4 text-primary" />
                    {logoUrl ? "Ganti Logo" : "Unggah Logo"}
                  </>
                )}
              </Button>
              <p className="font-mono text-[11px] text-muted-foreground">
                Workspace slug: <span className="text-foreground">{business.slug}</span>
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Business Profile & Configuration Form */}
      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Informasi &amp; Kategori Bisnis</CardTitle>
            <CardDescription>Identitas utama yang tampil pada dashboard dan dokumen operasional.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="settings-biz-name">Nama Bisnis *</Label>
              <div className="relative">
                <Building2 className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="settings-biz-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="pl-10"
                  disabled={!isOwner || saving}
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Kategori Bisnis *</Label>
                <Badge variant="outline" className="border-primary/35 bg-primary/10 text-[10px] text-primary">
                  Menyesuaikan modul dashboard
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {BUSINESS_TYPES.map((cat) => {
                  const Icon = cat.icon;
                  const active = businessType === cat.value;
                  return (
                    <button
                      key={cat.value}
                      type="button"
                      disabled={!isOwner || saving}
                      onClick={() => setBusinessType(cat.value)}
                      className={cn(
                        "flex items-center gap-2.5 rounded-xl border p-3 text-left text-xs font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60",
                        active
                          ? "border-primary bg-primary/15 text-foreground"
                          : "border-glass-border bg-[#1C1C28]/60 text-muted-foreground hover:border-primary/35 hover:text-foreground",
                      )}
                    >
                      <Icon className={cn("size-4 shrink-0", active ? "text-primary" : "text-muted-foreground")} />
                      <span className="truncate">{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Mata Uang, Zona Waktu &amp; Kontak</CardTitle>
            <CardDescription>Pengaturan regional dan informasi kontak resmi bisnis.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="settings-currency">Mata Uang *</Label>
                <div className="relative">
                  <Wallet className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <select
                    id="settings-currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    disabled={!isOwner || saving}
                    className="flex h-11 w-full rounded-xl border border-glass-border bg-[#1C1C28]/90 pr-3.5 pl-10 text-sm text-foreground outline-none focus-visible:border-primary/60 focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:opacity-60"
                  >
                    {CURRENCY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value} className="bg-[#1C1C28] text-foreground">
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="settings-timezone">Zona Waktu *</Label>
                <div className="relative">
                  <Globe className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <select
                    id="settings-timezone"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    disabled={!isOwner || saving}
                    className="flex h-11 w-full rounded-xl border border-glass-border bg-[#1C1C28]/90 pr-3.5 pl-10 text-sm text-foreground outline-none focus-visible:border-primary/60 focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:opacity-60"
                  >
                    {TIMEZONE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value} className="bg-[#1C1C28] text-foreground">
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="settings-email">Email Bisnis</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="settings-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="bisnis@domain.com"
                    className="pl-10"
                    disabled={!isOwner || saving}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="settings-phone">Telepon Bisnis</Label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="settings-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0812-xxxx-xxxx"
                    className="pl-10"
                    disabled={!isOwner || saving}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="settings-address">Alamat Bisnis</Label>
              <div className="relative">
                <MapPin className="pointer-events-none absolute top-3.5 left-3.5 size-4 text-muted-foreground" />
                <Textarea
                  id="settings-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Alamat lengkap kantor atau gerai utama..."
                  className="min-h-20 pl-10"
                  disabled={!isOwner || saving}
                />
              </div>
            </div>

            {isOwner && (
              <div className="flex justify-end pt-2">
                <Button type="submit" size="lg" className="rounded-xl px-6" disabled={saving}>
                  {saving ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Menyimpan Perubahan...
                    </>
                  ) : (
                    <>
                      <Save className="size-4" />
                      Simpan Pengaturan Bisnis
                    </>
                  )}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
