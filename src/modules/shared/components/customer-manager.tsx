"use client";

import { useMemo, useState, useTransition } from "react";
import { Mail, MapPin, Pencil, Phone, Plus, Search, Trash2, UserRound, Users } from "lucide-react";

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
  createCustomerAction,
  deleteCustomerAction,
  updateCustomerAction,
} from "@/modules/shared/actions/customers.actions";
import type {
  CustomerOrderSummary,
  CustomerRow,
} from "@/modules/shared/services/customers.service";
import type { CustomerType } from "@/types/database";
import { formatCurrency } from "@/utils/format";

const CUSTOMER_TYPE_LABELS: Record<CustomerType, string> = {
  regular: "Regular",
  vip: "VIP",
  wholesale: "Wholesale",
};

type CustomerManagerProps = {
  customers: CustomerRow[];
  ordersByCustomer: Record<string, CustomerOrderSummary[]>;
  currency: string;
  canManage: boolean;
};

type FormState = {
  name: string;
  phone: string;
  email: string;
  customerType: CustomerType;
  address: string;
  notes: string;
};

const EMPTY_FORM: FormState = {
  name: "",
  phone: "",
  email: "",
  customerType: "regular",
  address: "",
  notes: "",
};

export function CustomerManager({
  customers,
  ordersByCustomer,
  currency,
  canManage,
}: CustomerManagerProps) {
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | CustomerType>("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRow | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<CustomerRow | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      if (typeFilter !== "all" && c.customer_type !== typeFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.phone ?? "").toLowerCase().includes(q) ||
        (c.email ?? "").toLowerCase().includes(q)
      );
    });
  }, [customers, query, typeFilter]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFeedback(null);
    setDialogOpen(true);
  }

  function openEdit(c: CustomerRow) {
    setEditing(c);
    setForm({
      name: c.name,
      phone: c.phone ?? "",
      email: c.email ?? "",
      customerType: c.customer_type,
      address: c.address ?? "",
      notes: c.notes ?? "",
    });
    setFeedback(null);
    setDialogOpen(true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = editing
        ? await updateCustomerAction(editing.id, form)
        : await createCustomerAction(form);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setDialogOpen(false);
      setFeedback({
        type: "success",
        text: editing ? "Data pelanggan diperbarui." : "Pelanggan baru berhasil ditambahkan.",
      });
    });
  }

  function handleDelete(c: CustomerRow) {
    if (!window.confirm(`Hapus pelanggan "${c.name}"? Riwayat order tetap terjaga.`)) return;
    startTransition(async () => {
      const res = await deleteCustomerAction(c.id);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      if (selectedDetail?.id === c.id) setSelectedDetail(null);
      setFeedback({ type: "success", text: `Pelanggan "${c.name}" dihapus.` });
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Customers</h1>
          <p className="text-sm text-[#A1A1B5]">
            Kelola direktori pelanggan lintas vertical, tipe pelanggan, dan riwayat pesanan.
          </p>
        </div>
        {canManage && (
          <Button
            onClick={openCreate}
            className="bg-[#1EC1CB] text-[#1C1C28] hover:bg-[#1EC1CB]/90"
          >
            <Plus className="mr-2 size-4" />
            Tambah Pelanggan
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

      {/* Search & Filter */}
      <Card className="glass border-white/12 bg-white/[0.04]">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#A1A1B5]" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama, nomor telepon, atau email..."
              className="border-white/12 bg-white/[0.05] pl-9 text-white placeholder:text-[#A1A1B5]"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(["all", "regular", "vip", "wholesale"] as const).map((t) => (
              <Button
                key={t}
                type="button"
                size="sm"
                variant={typeFilter === t ? "default" : "ghost"}
                onClick={() => setTypeFilter(t)}
                className={
                  typeFilter === t
                    ? "bg-[#1EC1CB] text-[#1C1C28] hover:bg-[#1EC1CB]/90"
                    : "text-[#A1A1B5] hover:bg-white/10 hover:text-white"
                }
              >
                {t === "all" ? "Semua" : CUSTOMER_TYPE_LABELS[t]}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Customer List */}
      {filtered.length === 0 ? (
        <Card className="glass border-white/12 bg-white/[0.04]">
          <CardContent className="flex flex-col items-center justify-center py-14 text-center">
            <Users className="mb-3 size-10 text-[#1EC1CB]/70" />
            <h3 className="text-base font-medium text-white">Belum ada pelanggan</h3>
            <p className="mt-1 max-w-md text-sm text-[#A1A1B5]">
              {customers.length === 0
                ? "Tambahkan pelanggan pertama untuk mencatat riwayat order dan tipe harga."
                : "Tidak ada pelanggan yang cocok dengan kata kunci pencarian Anda."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((c) => {
            const orderCount = ordersByCustomer[c.id]?.length ?? 0;
            return (
              <Card
                key={c.id}
                className="glass group border-white/12 bg-white/[0.05] transition hover:border-[#1EC1CB]/40"
              >
                <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-3">
                  <div className="min-w-0">
                    <CardTitle className="truncate text-base font-semibold text-white">
                      {c.name}
                    </CardTitle>
                    <div className="mt-1 flex items-center gap-2">
                      <Badge
                        variant="outline"
                        className="border-[#1EC1CB]/30 bg-[#1EC1CB]/10 text-[11px] text-[#1EC1CB]"
                      >
                        {CUSTOMER_TYPE_LABELS[c.customer_type]}
                      </Badge>
                      <span className="text-xs text-[#A1A1B5]">{orderCount} order</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      onClick={() => setSelectedDetail(c)}
                      title="Detail pelanggan"
                      className="text-[#A1A1B5] hover:text-white"
                    >
                      <UserRound className="size-4" />
                    </Button>
                    {canManage && (
                      <>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          onClick={() => openEdit(c)}
                          title="Edit"
                          className="text-[#A1A1B5] hover:text-white"
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          disabled={isPending}
                          onClick={() => handleDelete(c)}
                          title="Hapus"
                          className="text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-1.5 text-xs text-[#A1A1B5]">
                  {c.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="size-3.5 text-[#1EC1CB]" />
                      <span className="truncate text-white/90">{c.phone}</span>
                    </div>
                  )}
                  {c.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="size-3.5 text-[#1EC1CB]" />
                      <span className="truncate">{c.email}</span>
                    </div>
                  )}
                  {c.address && (
                    <div className="flex items-center gap-2">
                      <MapPin className="size-3.5 shrink-0 text-[#1EC1CB]" />
                      <span className="truncate">{c.address}</span>
                    </div>
                  )}
                  {c.notes && (
                    <p className="mt-2 line-clamp-2 rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-[#A1A1B5]">
                      {c.notes}
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Pelanggan" : "Tambah Pelanggan"}</DialogTitle>
            <DialogDescription className="text-[#A1A1B5]">
              Data pelanggan terisolasi khusus untuk bisnis aktif Anda.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cust-name">Nama Pelanggan *</Label>
              <Input
                id="cust-name"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Budi Santoso"
                className="border-white/15 bg-white/[0.05] text-white"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cust-phone">No. Telepon</Label>
                <Input
                  id="cust-phone"
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="08123456789"
                  className="border-white/15 bg-white/[0.05] text-white"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cust-email">Email (opsional)</Label>
                <Input
                  id="cust-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="budi@email.com"
                  className="border-white/15 bg-white/[0.05] text-white"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cust-type">Tipe Pelanggan</Label>
              <select
                id="cust-type"
                value={form.customerType}
                onChange={(e) =>
                  setForm((f) => ({ ...f, customerType: e.target.value as CustomerType }))
                }
                className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white"
              >
                <option value="regular">Regular</option>
                <option value="vip">VIP</option>
                <option value="wholesale">Wholesale</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cust-address">Alamat</Label>
              <Input
                id="cust-address"
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                placeholder="Jl. Merdeka No. 10"
                className="border-white/15 bg-white/[0.05] text-white"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cust-notes">Catatan</Label>
              <Input
                id="cust-notes"
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Preferensi atau catatan layanan"
                className="border-white/15 bg-white/[0.05] text-white"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDialogOpen(false)}
                className="text-[#A1A1B5]"
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={isPending}
                className="bg-[#1EC1CB] text-[#1C1C28] hover:bg-[#1EC1CB]/90"
              >
                {isPending ? "Menyimpan..." : editing ? "Simpan Perubahan" : "Simpan Pelanggan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Customer Detail & Order History Dialog */}
      <Dialog open={!!selectedDetail} onOpenChange={(open) => !open && setSelectedDetail(null)}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-lg">
          {selectedDetail && (
            <>
              <DialogHeader>
                <DialogTitle>{selectedDetail.name}</DialogTitle>
                <DialogDescription className="text-[#A1A1B5]">
                  {CUSTOMER_TYPE_LABELS[selectedDetail.customer_type]} •{" "}
                  {selectedDetail.phone ?? "Tanpa telepon"}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-xs text-[#A1A1B5] space-y-1">
                  <div>Email: {selectedDetail.email ?? "-"}</div>
                  <div>Alamat: {selectedDetail.address ?? "-"}</div>
                  <div>Catatan: {selectedDetail.notes ?? "-"}</div>
                </div>
                <div>
                  <h4 className="mb-2 text-sm font-medium text-white">Riwayat Order</h4>
                  {(ordersByCustomer[selectedDetail.id] ?? []).length === 0 ? (
                    <p className="text-xs text-[#A1A1B5]">Belum ada order tercatat.</p>
                  ) : (
                    <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                      {(ordersByCustomer[selectedDetail.id] ?? []).map((ord) => (
                        <div
                          key={ord.id}
                          className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs"
                        >
                          <div>
                            <div className="font-medium text-white">{ord.order_number}</div>
                            <div className="text-[#A1A1B5]">
                              {ord.order_type} • {ord.status}
                            </div>
                          </div>
                          <div className="font-semibold text-[#1EC1CB]">
                            {formatCurrency(ord.grand_total, currency)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
