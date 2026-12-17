"use client";

import { ArrowUpRight, CheckCircle2, Globe2, Loader2, Mail, MessageSquare, Send } from "lucide-react";
import * as React from "react";

import { FadeIn } from "@/components/layout/fade-in";
import { DecodeMarker } from "@/components/marketing/animations/decode-marker";
import { SplitReveal } from "@/components/marketing/animations/split-reveal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { siteConfig } from "@/config/site";

export function AboutContactSection() {
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [businessCategory, setBusinessCategory] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [submitted, setSubmitted] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!name.trim() || !email.trim() || !message.trim()) {
      setErrorMsg("Mohon lengkapi nama, alamat email, dan pesan Anda terlebih dahulu.");
      return;
    }

    setSubmitting(true);
    window.setTimeout(() => {
      setSubmitting(false);
      setSubmitted(true);
    }, 450);
  };

  const resetForm = () => {
    setName("");
    setEmail("");
    setBusinessCategory("");
    setMessage("");
    setSubmitted(false);
    setErrorMsg(null);
  };

  const consultationMailto = `mailto:${siteConfig.contact.emailPlaceholder}?subject=${encodeURIComponent(
    siteConfig.contact.consultationSubject,
  )}`;

  return (
    <section id="about" className="relative scroll-mt-24 py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-12">
          {/* ABOUT COLUMN */}
          <div className="space-y-6 lg:col-span-6">
            <DecodeMarker text="ABOUT NEXAPOS" />
            <SplitReveal
              as="h2"
              className="text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl"
            >
              Memberdayakan UMKM dengan teknologi pengelolaan bisnis modern
            </SplitReveal>

            <FadeIn delay={0.08} className="space-y-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
              <p>
                Banyak pelaku UMKM harus berpindah-pindah antara aplikasi kasir sederhana, catatan stok manual, dan
                spreadsheet terpisah untuk memahami kesehatan bisnisnya.
              </p>
              <p>
                <strong className="font-semibold text-foreground">NexaPOS</strong> hadir dengan satu visi jelas:
                menghadirkan platform Point of Sale dan manajemen operasional berstandar modern yang mudah diakses oleh
                berbagai kategori usaha—mulai dari kedai kopi pertama hingga jaringan ritel dan jasa multi-cabang.
              </p>
            </FadeIn>

            {/* Consultation CTA card */}
            <FadeIn delay={0.14}>
              <div className="glass rounded-2xl border border-primary/25 bg-[#252535]/70 p-6">
                <div className="flex items-start gap-3.5">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
                    <MessageSquare className="size-5" />
                  </span>
                  <div className="space-y-2">
                    <h3 className="text-base font-semibold text-foreground">
                      Butuh diskusi kebutuhan operasional bisnis Anda?
                    </h3>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Jadwalkan sesi konsultasi untuk memetakan alur kasir, inventori, maupun struktur cabang yang
                      paling sesuai bagi tim Anda.
                    </p>
                    <div className="pt-1">
                      <Button asChild size="sm" className="rounded-xl">
                        <a href={consultationMailto}>
                          Jadwalkan Konsultasi <ArrowUpRight className="size-4" />
                        </a>
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </FadeIn>

            {/* Contact & Social Placeholders from centralized config */}
            <FadeIn delay={0.18}>
              <div id="contact" className="scroll-mt-24 space-y-3 rounded-2xl border border-glass-border bg-[#1C1C28]/70 p-5">
                <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Kanal Kontak &amp; Media Sosial (Placeholder Konfigurasi)
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <a
                    href={`mailto:${siteConfig.contact.emailPlaceholder}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-glass-border bg-white/[0.04] px-3 py-2 text-foreground transition-colors hover:border-primary/40"
                  >
                    <Mail className="size-3.5 text-primary" />
                    <span className="font-mono">{siteConfig.contact.emailPlaceholder}</span>
                  </a>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
                  {siteConfig.contact.socials.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-xl border border-glass-border bg-white/[0.02] px-3 py-2 text-xs"
                    >
                      <p className="flex items-center gap-1.5 font-medium text-foreground">
                        <Globe2 className="size-3 text-primary" />
                        {s.label}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                        {s.handlePlaceholder}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </FadeIn>
          </div>

          {/* CONTACT FORM UI COLUMN */}
          <div className="lg:col-span-6">
            <FadeIn delay={0.1}>
              <div className="glass-strong rounded-3xl border border-glass-border bg-[#252535]/75 p-6 sm:p-8">
                <div className="space-y-1.5">
                  <h3 className="text-xl font-semibold text-foreground">Kirim Pesan &amp; Pertanyaan</h3>
                  <p className="text-xs text-muted-foreground sm:text-sm">
                    Isi formulir di bawah ini untuk mendiskusikan kebutuhan usaha atau permintaan demo produk.
                  </p>
                </div>

                {submitted ? (
                  <div
                    role="status"
                    className="mt-6 space-y-4 rounded-2xl border border-emerald-400/30 bg-emerald-400/10 p-6 text-center"
                  >
                    <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-emerald-400/20 text-emerald-300">
                      <CheckCircle2 className="size-6" />
                    </span>
                    <div className="space-y-1">
                      <p className="text-base font-semibold text-foreground">Pratinjau Pesan Tersimpan di UI</p>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        Terima kasih, <strong className="text-foreground">{name}</strong>. Formulir ini saat ini
                        berjalan dalam mode antarmuka pratinjau (belum mengirim email ke server backend).
                      </p>
                    </div>
                    <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={resetForm}>
                      Kirim Pesan Lainnya
                    </Button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
                    {errorMsg && (
                      <div
                        role="alert"
                        className="rounded-xl border border-destructive/40 bg-destructive/15 px-3.5 py-2.5 text-xs text-rose-200"
                      >
                        {errorMsg}
                      </div>
                    )}

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="contact-name">Nama Lengkap</Label>
                        <Input
                          id="contact-name"
                          name="name"
                          placeholder="Nama Anda"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="contact-email">Email Bisnis</Label>
                        <Input
                          id="contact-email"
                          name="email"
                          type="email"
                          placeholder="nama@bisnisanda.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="contact-category">Kategori Usaha (Opsional)</Label>
                      <Input
                        id="contact-category"
                        name="businessCategory"
                        placeholder="Contoh: Cafe, Retail, Laundry, Barbershop, Bengkel..."
                        value={businessCategory}
                        onChange={(e) => setBusinessCategory(e.target.value)}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="contact-message">Pesan atau Kebutuhan Operasional</Label>
                      <Textarea
                        id="contact-message"
                        name="message"
                        placeholder="Ceritakan jumlah cabang atau alur operasional yang ingin Anda kelola..."
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        required
                      />
                    </div>

                    <Button type="submit" size="lg" className="w-full rounded-xl" disabled={submitting}>
                      {submitting ? (
                        <>
                          <Loader2 className="size-4 animate-spin" />
                          Memproses...
                        </>
                      ) : (
                        <>
                          <Send className="size-4" />
                          Kirim Pesan
                        </>
                      )}
                    </Button>
                  </form>
                )}
              </div>
            </FadeIn>
          </div>
        </div>
      </div>
    </section>
  );
}
