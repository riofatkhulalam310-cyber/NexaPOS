import { Building2, Plus, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { FadeIn } from "@/components/layout/fade-in";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCategoryProfile } from "@/config/business-categories";
import { BusinessSettingsForm } from "@/features/business/components/business-settings-form";
import { requireBusinessContext } from "@/services/tenant.service";

export const metadata: Metadata = { title: "Business Settings" };

export default async function SettingsPage() {
  const { tenant, memberships } = await requireBusinessContext();

  return (
    <div className="space-y-6">
      <FadeIn>
        <PageHeader
          title="Business Settings"
          description="Kelola profil bisnis, logo, kategori usaha, mata uang, zona waktu, serta daftar bisnis dalam akun Anda."
          actions={
            <Button asChild variant="outline" size="sm" className="rounded-xl">
              <Link href="/onboarding?new=1">
                <Plus className="size-4" />
                Buat Bisnis Baru
              </Link>
            </Button>
          }
        />
      </FadeIn>

      <div className="grid gap-6 lg:grid-cols-12">
        <FadeIn delay={0.05} className="lg:col-span-8">
          <BusinessSettingsForm business={tenant.business} isOwner={tenant.isOwner} />
        </FadeIn>

        {/* Multi-Business Summary Column */}
        <FadeIn delay={0.1} className="space-y-4 lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Bisnis dalam Akun Anda</CardTitle>
              <CardDescription>
                Satu akun dapat mengelola banyak bisnis secara terisolasi. Gunakan Business Switcher di header untuk
                berpindah.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {memberships.map((m) => {
                const isActive = m.business.id === tenant.business.id;
                const cat = getCategoryProfile(m.business.business_type);
                return (
                  <div
                    key={m.business.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-glass-border bg-[#1C1C28]/70 p-3"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary">
                        <Building2 className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-foreground">{m.business.name}</p>
                        <p className="text-[11px] text-muted-foreground">{cat.label}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {isActive && (
                        <Badge className="bg-primary text-[10px] text-primary-foreground">Aktif</Badge>
                      )}
                      <Badge variant="outline" className="border-glass-border text-[10px] text-muted-foreground">
                        <ShieldCheck className="mr-1 size-2.5 text-emerald-300" />
                        {m.role.name}
                      </Badge>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </FadeIn>
      </div>
    </div>
  );
}
