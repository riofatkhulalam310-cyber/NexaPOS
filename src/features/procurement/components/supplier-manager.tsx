"use client";

import { useState, useTransition } from "react";
import { Mail, MapPin, Pencil, Phone, Plus, Truck } from "lucide-react";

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
  createSupplierAction,
  updateSupplierAction,
} from "@/features/procurement/actions/procurement.actions";
import type { SupplierWithStats } from "@/features/procurement/services/procurement.service";
import { formatCurrency } from "@/utils/format";

type SupplierManagerProps = {
  suppliers: SupplierWithStats[];
  currency: string;
  canManage: boolean;
};

export function SupplierManager({ suppliers, currency, canManage }: SupplierManagerProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SupplierWithStats | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function openCreate() {
    setEditing(null);
    setCompanyName("");
    setContactName("");
    setPhone("");
    setEmail("");
    setAddress("");
    setNotes("");
    setIsActive(true);
    setFeedback(null);
    setModalOpen(true);
  }

  function openEdit(s: SupplierWithStats) {
    setEditing(s);
    setCompanyName(s.company_name);
    setContactName(s.contact_name ?? "");
    setPhone(s.phone ?? "");
    setEmail(s.email ?? "");
    setAddress(s.address ?? "");
    setNotes(s.notes ?? "");
    setIsActive(s.is_active);
    setFeedback(null);
    setModalOpen(true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const payload = { companyName, contactName, phone, email, address, notes, isActive };
      const res = editing
        ? await updateSupplierAction(editing.id, payload)
        : await createSupplierAction(payload);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setModalOpen(false);
      setFeedback({
        type: "success",
        text: editing ? "Data supplier diperbarui." : "Supplier baru ditambahkan.",
      });
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-white">
            <Truck className="size-6 text-[#1EC1CB]" />
            Supplier Management
          </h1>
          <p className="text-sm text-[#A1A1B5]">
            Kelola direktori pemasok terisolasi per bisnis dan pantau riwayat pembelian (Purchase Orders).
          </p>
        </div>
        {canManage && (
          <Button onClick={openCreate} className="bg-[#1EC1CB] text-[#1C1C28]">
            <Plus className="mr-2 size-4" />
            Tambah Supplier
          </Button>
        )}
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

      {suppliers.length === 0 ? (
        <Card className="glass border-white/12 bg-white/[0.04]">
          <CardContent className="flex flex-col items-center py-14 text-center">
            <Truck className="mb-3 size-10 text-[#1EC1CB]/70" />
            <h3 className="text-base font-medium text-white">Belum ada supplier</h3>
            <p className="mt-1 text-sm text-[#A1A1B5]">
              Tambahkan supplier untuk mulai membuat Purchase Order dan mencatat riwayat biaya beli.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {suppliers.map((s) => (
            <Card key={s.id} className="glass border-white/12 bg-white/[0.05]">
              <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                <div>
                  <CardTitle className="text-base font-semibold text-white">{s.company_name}</CardTitle>
                  <div className="mt-1 flex items-center gap-2">
                    <Badge
                      variant="outline"
                      className={
                        s.is_active
                          ? "border-emerald-500/35 bg-emerald-500/10 text-[10px] text-emerald-300"
                          : "border-rose-500/35 bg-rose-500/10 text-[10px] text-rose-300"
                      }
                    >
                      {s.is_active ? "Aktif" : "Nonaktif"}
                    </Badge>
                    <span className="text-xs text-[#A1A1B5]">{s.po_count} PO</span>
                  </div>
                </div>
                {canManage && (
                  <Button size="icon-sm" variant="ghost" onClick={() => openEdit(s)}>
                    <Pencil className="size-3.5 text-[#A1A1B5]" />
                  </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs text-[#A1A1B5]">
                {s.contact_name && <div className="text-white/90">PIC: {s.contact_name}</div>}
                {s.phone && (
                  <div className="flex items-center gap-1.5">
                    <Phone className="size-3 text-[#1EC1CB]" />
                    <span>{s.phone}</span>
                  </div>
                )}
                {s.email && (
                  <div className="flex items-center gap-1.5">
                    <Mail className="size-3 text-[#1EC1CB]" />
                    <span className="truncate">{s.email}</span>
                  </div>
                )}
                {s.address && (
                  <div className="flex items-center gap-1.5">
                    <MapPin className="size-3 shrink-0 text-[#1EC1CB]" />
                    <span className="truncate">{s.address}</span>
                  </div>
                )}
                <div className="border-t border-white/10 pt-2 text-xs">
                  Total Pembelian:{" "}
                  <strong className="text-[#1EC1CB]">{formatCurrency(s.total_purchased, currency)}</strong>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Supplier" : "Tambah Supplier"}</DialogTitle>
            <DialogDescription className="text-[#A1A1B5]">
              Supplier terhubung dengan Purchase Order dan riwayat pengeluaran bisnis Anda.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nama Perusahaan *</Label>
                <Input required value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="PT Sumber Makmur" className="border-white/15 bg-white/[0.05]" />
              </div>
              <div className="space-y-1.5">
                <Label>Nama Kontak / PIC</Label>
                <Input value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Andi Wijaya" className="border-white/15 bg-white/[0.05]" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>No. Telepon</Label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="08123456789" className="border-white/15 bg-white/[0.05]" />
              </div>
              <div className="space-y-1.5">
                <Label>Email</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="sales@supplier.co.id" className="border-white/15 bg-white/[0.05]" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Alamat</Label>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Jl. Industri No. 5" className="border-white/15 bg-white/[0.05]" />
            </div>
            <div className="space-y-1.5">
              <Label>Catatan</Label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Termin pembayaran / jadwal pengiriman" className="border-white/15 bg-white/[0.05]" />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-white">
              <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="size-4 accent-[#1EC1CB]" />
              Supplier Aktif
            </label>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="bg-[#1EC1CB] text-[#1C1C28]">Simpan</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
