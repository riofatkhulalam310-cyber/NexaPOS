"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Globe,
  ImageIcon,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Sparkles,
  User,
  Wallet,
} from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { BUSINESS_TYPES } from "@/config/business-types";
import { CURRENCY_OPTIONS, ONBOARDING_STEPS, TIMEZONE_OPTIONS } from "@/config/onboarding";
import { completeOnboardingAction } from "@/features/onboarding/actions";
import { cn } from "@/lib/utils";
import type { BusinessType } from "@/types/database";
import { slugify } from "@/utils/format";

type OnboardingDraft = {
  step: number;
  ownerFullName: string;
  name: string;
  businessType: BusinessType;
  email: string;
  phone: string;
  address: string;
  currency: string;
  timezone: string;
  logoUrl: string;
};

type OnboardingWizardProps = {
  userId: string;
  userEmail: string;
  initialFullName: string | null;
};

export function OnboardingWizard({ userId, userEmail, initialFullName }: OnboardingWizardProps) {
  const router = useRouter();
  const storageKey = `nexapos_onboarding_draft_${userId}`;

  const defaultDraft: OnboardingDraft = React.useMemo(
    () => ({
      step: 1,
      ownerFullName: initialFullName ?? "",
      name: "",
      businessType: "food_beverage",
      email: userEmail,
      phone: "",
      address: "",
      currency: "IDR",
      timezone: "Asia/Jakarta",
      logoUrl: "",
    }),
    [initialFullName, userEmail],
  );

  const [draftOverride, setDraftOverride] = React.useState<OnboardingDraft | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);

  // Read saved non-sensitive draft via useSyncExternalStore (hydration-safe, no setState-in-effect).
  const savedRaw = React.useSyncExternalStore(
    (onStoreChange) => {
      window.addEventListener("storage", onStoreChange);
      return () => window.removeEventListener("storage", onStoreChange);
    },
    () => {
      try {
        return window.sessionStorage.getItem(storageKey);
      } catch {
        return null;
      }
    },
    () => null,
  );

  const savedDraft = React.useMemo<OnboardingDraft | null>(() => {
    if (!savedRaw) return null;
    try {
      const parsed = JSON.parse(savedRaw) as Partial<OnboardingDraft>;
      return {
        ...defaultDraft,
        ...parsed,
        step: typeof parsed.step === "number" && parsed.step >= 1 && parsed.step <= 4 ? parsed.step : 1,
      };
    } catch {
      return null;
    }
  }, [defaultDraft, savedRaw]);

  const draft = draftOverride ?? savedDraft ?? defaultDraft;
  const hasResumedDraft =
    draftOverride === null && savedDraft !== null && (savedDraft.step > 1 || savedDraft.name.trim().length > 0);

  const persistDraft = React.useCallback(
    (next: OnboardingDraft) => {
      setDraftOverride(next);
      try {
        window.sessionStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore storage write errors in restricted environments.
      }
    },
    [storageKey],
  );

  const updateField = <K extends keyof OnboardingDraft>(key: K, value: OnboardingDraft[K]) => {
    setError(null);
    persistDraft({ ...draft, [key]: value });
  };

  const validateStep = (step: number): string | null => {
    if (step === 1) {
      if (draft.ownerFullName.trim().length < 2) {
        return "Mohon lengkapi nama lengkap Anda (minimal 2 karakter) sebelum melanjutkan.";
      }
    }
    if (step === 2) {
      if (draft.name.trim().length < 2) {
        return "Masukkan nama bisnis minimal 2 karakter.";
      }
      if (draft.email.trim() && !draft.email.includes("@")) {
        return "Format email bisnis tidak valid.";
      }
    }
    if (step === 3) {
      if (!draft.currency || draft.currency.length !== 3) {
        return "Pilih mata uang operasional bisnis.";
      }
      if (!draft.timezone) {
        return "Pilih zona waktu bisnis.";
      }
      if (draft.logoUrl.trim()) {
        try {
          const parsedUrl = new URL(draft.logoUrl.trim());
          if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
            return "URL logo harus diawali dengan https:// atau http://.";
          }
        } catch {
          return "Format URL logo tidak valid.";
        }
      }
    }
    return null;
  };

  const handleNext = () => {
    const validationErr = validateStep(draft.step);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError(null);
    persistDraft({ ...draft, step: Math.min(4, draft.step + 1) });
  };

  const handleBack = () => {
    setError(null);
    persistDraft({ ...draft, step: Math.max(1, draft.step - 1) });
  };

  const handleComplete = async () => {
    setError(null);
    setSuccessMsg(null);

    for (const s of [1, 2, 3]) {
      const err = validateStep(s);
      if (err) {
        setError(err);
        persistDraft({ ...draft, step: s });
        return;
      }
    }

    setSubmitting(true);
    try {
      const result = await completeOnboardingAction({
        ownerFullName: draft.ownerFullName,
        name: draft.name,
        businessType: draft.businessType,
        email: draft.email,
        phone: draft.phone,
        address: draft.address,
        currency: draft.currency,
        timezone: draft.timezone,
        logoUrl: draft.logoUrl,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      try {
        window.sessionStorage.removeItem(storageKey);
      } catch {
        // Ignore
      }

      setSuccessMsg(result.message ?? "Bisnis berhasil dibuat!");
      router.push(result.data?.redirectTo ?? "/dashboard");
      router.refresh();
    } catch {
      setError("Gagal menyimpan bisnis. Silakan coba kembali.");
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCategory = BUSINESS_TYPES.find((b) => b.value === draft.businessType);
  const generatedSlug = slugify(draft.name);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      {/* Stepper indicator */}
      <nav aria-label="Onboarding progress" className="glass rounded-2xl border border-glass-border bg-[#252535]/60 p-4">
        <ol className="grid grid-cols-4 gap-2">
          {ONBOARDING_STEPS.map((s) => {
            const isCompleted = draft.step > s.id;
            const isCurrent = draft.step === s.id;
            return (
              <li key={s.id} className="flex flex-col items-center gap-1.5 text-center sm:flex-row sm:text-left">
                <span
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold transition-all",
                    isCompleted
                      ? "bg-emerald-400/20 text-emerald-300 ring-1 ring-emerald-400/40"
                      : isCurrent
                        ? "bg-primary text-primary-foreground shadow-glow"
                        : "bg-white/[0.06] text-muted-foreground",
                  )}
                >
                  {isCompleted ? <Check className="size-3.5" /> : s.id}
                </span>
                <span
                  className={cn(
                    "truncate text-[11px] font-medium sm:text-xs",
                    isCurrent ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {s.title}
                </span>
              </li>
            );
          })}
        </ol>
      </nav>

      {hasResumedDraft && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-xs text-foreground">
          <span>Melanjutkan draf pengaturan bisnis Anda sebelumnya.</span>
          <button
            type="button"
            onClick={() => {
              persistDraft(defaultDraft);
              try {
                window.sessionStorage.removeItem(storageKey);
              } catch {
                // ignore
              }
            }}
            className="font-medium text-primary hover:underline"
          >
            Mulai ulang
          </button>
        </div>
      )}

      {/* Main Wizard Card */}
      <div className="glass-strong rounded-3xl border border-glass-border bg-[#252535]/80 p-6 shadow-2xl sm:p-8">
        {error && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/15 p-3.5 text-xs text-rose-200"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="mb-6 flex items-start gap-2.5 rounded-xl border border-emerald-400/35 bg-emerald-400/12 p-3.5 text-xs text-emerald-200"
          >
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-300" />
            <span>{successMsg}</span>
          </div>
        )}

        <AnimatePresence mode="wait">
          <motion.div
            key={draft.step}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
          >
            {/* STEP 1 — WELCOME */}
            {draft.step === 1 && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <Badge variant="outline" className="border-primary/40 bg-primary/12 text-primary">
                    <Sparkles className="mr-1 size-3" />
                    Step 1 of 4
                  </Badge>
                  <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                    Let&apos;s Set Up Your Business
                  </h1>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Siapkan ruang kerja multi-tenant bisnis Anda dalam hitungan menit. Setiap data produk, cabang, dan
                    transaksi akan tersimpan terisolasi khusus untuk bisnis Anda.
                  </p>
                </div>

                <div className="space-y-4 rounded-2xl border border-glass-border bg-[#1C1C28]/70 p-5">
                  <div className="space-y-2">
                    <Label htmlFor="owner-fullname">Nama Lengkap Pemilik (Profil Anda)</Label>
                    <div className="relative">
                      <User className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="owner-fullname"
                        placeholder="Contoh: Budi Santoso"
                        className="pl-10"
                        value={draft.ownerFullName}
                        onChange={(e) => updateField("ownerFullName", e.target.value)}
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Akun terdaftar: <span className="font-mono text-foreground/80">{userEmail}</span>
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2 — BUSINESS INFORMATION */}
            {draft.step === 2 && (
              <div className="space-y-6">
                <div className="space-y-1.5">
                  <Badge variant="outline" className="border-primary/40 bg-primary/12 text-primary">
                    Step 2 of 4 · Business Information
                  </Badge>
                  <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Informasi Dasar Bisnis</h2>
                  <p className="text-xs text-muted-foreground sm:text-sm">
                    Masukkan identitas dan pilih kategori usaha yang paling sesuai.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="biz-name">Business Name *</Label>
                    <div className="relative">
                      <Building2 className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="biz-name"
                        placeholder="Contoh: Kopi Ruang Teduh"
                        className="pl-10"
                        value={draft.name}
                        onChange={(e) => updateField("name", e.target.value)}
                      />
                    </div>
                    {generatedSlug && (
                      <p className="font-mono text-[11px] text-muted-foreground">
                        Workspace ID: <span className="text-primary">{generatedSlug}</span>
                      </p>
                    )}
                  </div>

                  {/* Business Category Grid (9 centralized categories) */}
                  <div className="space-y-2">
                    <Label>Business Category *</Label>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {BUSINESS_TYPES.map((cat) => {
                        const Icon = cat.icon;
                        const active = draft.businessType === cat.value;
                        return (
                          <button
                            key={cat.value}
                            type="button"
                            onClick={() => updateField("businessType", cat.value)}
                            className={cn(
                              "flex items-center gap-2.5 rounded-xl border p-3 text-left text-xs font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              active
                                ? "border-primary bg-primary/15 text-foreground shadow-[0_0_20px_-6px_rgba(30,193,203,0.45)]"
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

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="biz-email">Business Email</Label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          id="biz-email"
                          type="email"
                          placeholder="bisnis@domain.com"
                          className="pl-10"
                          value={draft.email}
                          onChange={(e) => updateField("email", e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="biz-phone">Business Phone</Label>
                      <div className="relative">
                        <Phone className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          id="biz-phone"
                          type="tel"
                          placeholder="0812-xxxx-xxxx"
                          className="pl-10"
                          value={draft.phone}
                          onChange={(e) => updateField("phone", e.target.value)}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="biz-address">Business Address</Label>
                    <div className="relative">
                      <MapPin className="pointer-events-none absolute top-3.5 left-3.5 size-4 text-muted-foreground" />
                      <Textarea
                        id="biz-address"
                        placeholder="Alamat lengkap gerai utama Anda..."
                        className="min-h-20 pl-10"
                        value={draft.address}
                        onChange={(e) => updateField("address", e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3 — BUSINESS CONFIGURATION */}
            {draft.step === 3 && (
              <div className="space-y-6">
                <div className="space-y-1.5">
                  <Badge variant="outline" className="border-primary/40 bg-primary/12 text-primary">
                    Step 3 of 4 · Business Configuration
                  </Badge>
                  <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Konfigurasi Operasional</h2>
                  <p className="text-xs text-muted-foreground sm:text-sm">
                    Atur mata uang, zona waktu, serta logo opsional untuk identitas bisnis Anda.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="biz-currency">Currency *</Label>
                    <div className="relative">
                      <Wallet className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                      <select
                        id="biz-currency"
                        value={draft.currency}
                        onChange={(e) => updateField("currency", e.target.value)}
                        className="flex h-11 w-full rounded-xl border border-glass-border bg-[#1C1C28]/90 pr-3.5 pl-10 text-sm text-foreground outline-none focus-visible:border-primary/60 focus-visible:ring-[3px] focus-visible:ring-ring/40"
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
                    <Label htmlFor="biz-timezone">Timezone *</Label>
                    <div className="relative">
                      <Globe className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                      <select
                        id="biz-timezone"
                        value={draft.timezone}
                        onChange={(e) => updateField("timezone", e.target.value)}
                        className="flex h-11 w-full rounded-xl border border-glass-border bg-[#1C1C28]/90 pr-3.5 pl-10 text-sm text-foreground outline-none focus-visible:border-primary/60 focus-visible:ring-[3px] focus-visible:ring-ring/40"
                      >
                        {TIMEZONE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value} className="bg-[#1C1C28] text-foreground">
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="biz-logo">Business Logo URL (Opsional)</Label>
                    <div className="relative">
                      <ImageIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="biz-logo"
                        type="url"
                        placeholder="https://example.com/logo.png"
                        className="pl-10"
                        value={draft.logoUrl}
                        onChange={(e) => updateField("logoUrl", e.target.value)}
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Kosongkan jika belum memiliki logo — Anda dapat menambahkannya kapan saja di pengaturan bisnis.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4 — CONFIRMATION */}
            {draft.step === 4 && (
              <div className="space-y-6">
                <div className="space-y-1.5">
                  <Badge variant="outline" className="border-primary/40 bg-primary/12 text-primary">
                    Step 4 of 4 · Confirmation
                  </Badge>
                  <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Konfirmasi Pengaturan Bisnis</h2>
                  <p className="text-xs text-muted-foreground sm:text-sm">
                    Periksa kembali ringkasan informasi berikut sebelum ruang kerja bisnis Anda dibuat di database.
                  </p>
                </div>

                <dl className="grid gap-3 rounded-2xl border border-glass-border bg-[#1C1C28]/80 p-5 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-[11px] text-muted-foreground">Nama Pemilik</dt>
                    <dd className="mt-0.5 font-medium text-foreground">{draft.ownerFullName}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted-foreground">Nama Bisnis</dt>
                    <dd className="mt-0.5 font-semibold text-primary">{draft.name}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted-foreground">Kategori Bisnis</dt>
                    <dd className="mt-0.5 font-medium text-foreground">{selectedCategory?.label ?? draft.businessType}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted-foreground">Mata Uang &amp; Zona Waktu</dt>
                    <dd className="mt-0.5 font-mono text-xs text-foreground">
                      {draft.currency} · {draft.timezone}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted-foreground">Email Bisnis</dt>
                    <dd className="mt-0.5 text-xs text-foreground">{draft.email || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted-foreground">Telepon Bisnis</dt>
                    <dd className="mt-0.5 text-xs text-foreground">{draft.phone || "—"}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[11px] text-muted-foreground">Alamat Bisnis</dt>
                    <dd className="mt-0.5 text-xs text-foreground">{draft.address || "—"}</dd>
                  </div>
                </dl>

                <p className="text-xs text-muted-foreground">
                  Sistem akan secara otomatis membuat cabang utama (<strong>Main Branch</strong>), peran default (
                  <strong>Owner, Admin, Manager, Cashier</strong>), serta konfigurasi awal untuk bisnis Anda.
                </p>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Footer Controls */}
        <div className="mt-8 flex items-center justify-between gap-3 border-t border-glass-border pt-6">
          {draft.step > 1 ? (
            <Button type="button" variant="outline" className="rounded-xl" onClick={handleBack} disabled={submitting}>
              <ArrowLeft className="size-4" />
              Kembali
            </Button>
          ) : (
            <div />
          )}

          {draft.step < 4 ? (
            <Button type="button" size="lg" className="rounded-xl px-6" onClick={handleNext}>
              Lanjutkan
              <ArrowRight className="size-4" />
            </Button>
          ) : (
            <Button
              type="button"
              size="lg"
              className="rounded-xl px-6 font-semibold"
              onClick={handleComplete}
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Menyimpan Bisnis...
                </>
              ) : (
                <>
                  <CheckCircle2 className="size-4" />
                  Buat Ruang Kerja Bisnis
                </>
              )}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
