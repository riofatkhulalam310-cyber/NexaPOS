"use client";

import { useState, useTransition } from "react";
import { Plus, Sliders } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  createCustomServiceAction,
  upsertModuleSettingAction,
} from "@/modules/other/actions/other.actions";
import type {
  CustomServiceRow,
  ModuleSettingRow,
} from "@/modules/other/services/other.service";
import { formatCurrency } from "@/utils/format";

const OPTIONAL_MODULES = [
  { key: "custom_services", label: "Custom Services Catalog", notes: "Katalog layanan fleksibel" },
  { key: "custom_orders", label: "Custom Order Metadata", notes: "Order dengan catatan & metadata khusus" },
  { key: "member_loyalty", label: "Customer Directory & Notes", notes: "Catatan preferensi pelanggan" },
];

type OtherWorkspaceProps = {
  moduleSettings: ModuleSettingRow[];
  services: CustomServiceRow[];
  currency: string;
};

export function OtherWorkspace({ moduleSettings, services, currency }: OtherWorkspaceProps) {
  const [svcOpen, setSvcOpen] = useState(false);
  const [svcName, setSvcName] = useState("");
  const [svcPrice, setSvcPrice] = useState("");
  const [svcUnit, setSvcUnit] = useState("service");
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const settingMap = new Map(moduleSettings.map((m) => [m.module_key, m]));

  function handleToggleModule(key: string, label: string, notes: string, nextEnabled: boolean) {
    setFeedback(null);
    startTransition(async () => {
      const res = await upsertModuleSettingAction({
        moduleKey: key,
        isEnabled: nextEnabled,
        label,
        notes,
      });
      if (!res.ok) setFeedback({ type: "error", text: res.error });
      else setFeedback({ type: "success", text: `Modul "${label}" diperbarui.` });
    });
  }

  function handleCreateService(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createCustomServiceAction({
        name: svcName,
        price: Number(svcPrice),
        unit: svcUnit,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setSvcOpen(false);
      setSvcName("");
      setSvcPrice("");
      setFeedback({ type: "success", text: "Layanan kustom berhasil ditambahkan." });
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-white">
            <Sliders className="size-6 text-[#1EC1CB]" />
            Custom Modules &amp; Services
          </h1>
          <p className="text-sm text-[#A1A1B5]">
            Konfigurasi modul fleksibel (tervalidasi skema JSONB di server) dan layanan kustom bisnis Anda.
          </p>
        </div>
        <Button onClick={() => setSvcOpen(true)} className="bg-[#1EC1CB] text-[#1C1C28]">
          <Plus className="mr-2 size-4" />
          Tambah Layanan Kustom
        </Button>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "border-rose-500/30 bg-rose-500/10 text-rose-200"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Module Toggles */}
      <div className="grid gap-4 md:grid-cols-3">
        {OPTIONAL_MODULES.map((mod) => {
          const saved = settingMap.get(mod.key);
          const enabled = saved ? saved.is_enabled : true;
          return (
            <Card key={mod.key} className="glass border-white/12 bg-white/[0.05]">
              <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                <div>
                  <CardTitle className="text-sm font-semibold text-white">{mod.label}</CardTitle>
                  <p className="mt-1 text-xs text-[#A1A1B5]">{mod.notes}</p>
                </div>
                <Badge
                  variant="outline"
                  className={
                    enabled
                      ? "border-emerald-500/35 bg-emerald-500/10 text-[10px] text-emerald-300"
                      : "border-white/15 text-[10px] text-[#A1A1B5]"
                  }
                >
                  {enabled ? "Aktif" : "Nonaktif"}
                </Badge>
              </CardHeader>
              <CardContent>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => handleToggleModule(mod.key, mod.label, mod.notes, !enabled)}
                  className="w-full border-white/15 bg-white/[0.04] text-xs text-white hover:bg-white/10"
                >
                  {enabled ? "Nonaktifkan Modul" : "Aktifkan Modul"}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Custom Services */}
      <Card className="glass border-white/12 bg-white/[0.04]">
        <CardHeader>
          <CardTitle className="text-base text-white">Layanan Kustom ({services.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {services.length === 0 ? (
            <p className="text-sm text-[#A1A1B5]">Belum ada layanan kustom terdaftar.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((s) => (
                <div key={s.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <div className="font-medium text-white">{s.name}</div>
                  <div className="mt-1 text-sm font-semibold text-[#1EC1CB]">
                    {formatCurrency(s.price, currency)} / {s.unit}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={svcOpen} onOpenChange={setSvcOpen}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Layanan Kustom</DialogTitle>
            <DialogDescription className="text-[#A1A1B5]">Layanan fleksibel untuk bisnis kategori Other.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateService} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Nama Layanan *</Label>
              <Input required value={svcName} onChange={(e) => setSvcName(e.target.value)} placeholder="Konsultasi / Jasa Kustom" className="border-white/15 bg-white/[0.05]" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Harga *</Label>
                <Input type="number" min={0} required value={svcPrice} onChange={(e) => setSvcPrice(e.target.value)} placeholder="75000" className="border-white/15 bg-white/[0.05]" />
              </div>
              <div className="space-y-1.5">
                <Label>Satuan</Label>
                <Input required value={svcUnit} onChange={(e) => setSvcUnit(e.target.value)} placeholder="jam / sesi / unit" className="border-white/15 bg-white/[0.05]" />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setSvcOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="bg-[#1EC1CB] text-[#1C1C28]">Simpan</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
