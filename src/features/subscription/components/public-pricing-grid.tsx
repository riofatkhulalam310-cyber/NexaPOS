"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Sparkles, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { PlanWithFeatures } from "@/features/subscription/services/subscription.service";
import { formatCurrency } from "@/utils/format";

export function PublicPricingGrid({ plans }: { plans: PlanWithFeatures[] }) {
  const [cycle, setCycle] = useState<"monthly" | "yearly">("monthly");

  return (
    <div className="space-y-8">
      <div className="flex justify-center">
        <div className="inline-flex rounded-2xl border border-white/15 bg-white/[0.05] p-1 text-sm">
          <button
            type="button"
            onClick={() => setCycle("monthly")}
            className={`rounded-xl px-5 py-2 font-medium transition ${
              cycle === "monthly" ? "bg-[#1EC1CB] text-[#1C1C28]" : "text-[#A1A1B5] hover:text-white"
            }`}
          >
            Bulanan
          </button>
          <button
            type="button"
            onClick={() => setCycle("yearly")}
            className={`rounded-xl px-5 py-2 font-medium transition ${
              cycle === "yearly" ? "bg-[#1EC1CB] text-[#1C1C28]" : "text-[#A1A1B5] hover:text-white"
            }`}
          >
            Tahunan <span className="ml-1 text-xs opacity-80">(Hemat 15%)</span>
          </button>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {plans.map((p) => {
          const price = cycle === "yearly" ? Number(p.yearly_price_idr) : Number(p.monthly_price_idr);
          const isTrial = p.key === "free_trial";
          const href = isTrial
            ? "/register"
            : p.is_custom_price
              ? "/#contact"
              : `/dashboard/subscription?plan=${p.key}&cycle=${cycle}`;

          return (
            <div
              key={p.id}
              className={`flex flex-col justify-between rounded-3xl border p-6 backdrop-blur-xl ${
                p.is_highlighted
                  ? "border-[#1EC1CB]/60 bg-[#1EC1CB]/10 shadow-[0_0_40px_rgba(30,193,203,0.14)]"
                  : "border-white/12 bg-white/[0.04]"
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-white">{p.name}</h2>
                  {p.is_highlighted && (
                    <Badge className="bg-[#1EC1CB] text-[#1C1C28]">
                      <Sparkles className="mr-1 size-3" /> Paling Populer
                    </Badge>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-[#A1A1B5]">{p.tagline}</p>

                <div className="mt-5">
                  {isTrial ? (
                    <div className="text-3xl font-bold text-[#1EC1CB]">
                      Gratis <span className="text-sm font-normal text-[#A1A1B5]">/{p.trial_days} hari</span>
                    </div>
                  ) : p.is_custom_price ? (
                    <div className="text-3xl font-bold text-white">Custom</div>
                  ) : (
                    <div className="text-3xl font-bold text-white">
                      {formatCurrency(price, "IDR")}
                      <span className="text-sm font-normal text-[#A1A1B5]">
                        /{cycle === "yearly" ? "tahun" : "bulan"}
                      </span>
                    </div>
                  )}
                </div>

                <ul className="mt-6 space-y-2.5 border-t border-white/10 pt-5 text-xs">
                  {p.features.slice(0, 8).map((f) => (
                    <li key={f.id} className="flex items-start gap-2">
                      {f.is_enabled ? (
                        <Check className="mt-0.5 size-3.5 shrink-0 text-[#1EC1CB]" />
                      ) : (
                        <X className="mt-0.5 size-3.5 shrink-0 text-white/25" />
                      )}
                      <span className={f.is_enabled ? "text-white/90" : "text-[#A1A1B5]/60 line-through"}>
                        {f.description}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <Button
                asChild
                className={`mt-6 w-full ${
                  p.is_highlighted
                    ? "bg-[#1EC1CB] font-semibold text-[#1C1C28] hover:bg-[#1EC1CB]/90"
                    : "border border-white/15 bg-white/[0.06] text-white hover:bg-white/[0.12]"
                }`}
              >
                <Link href={href}>
                  {isTrial
                    ? "Mulai Free Trial"
                    : p.is_custom_price
                      ? "Konsultasi Enterprise"
                      : `Pilih Paket ${p.name}`}
                </Link>
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
