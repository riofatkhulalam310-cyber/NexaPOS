"use client";

import {
  AlertCircle,
  CheckCircle2,
  Crown,
  Edit3,
  Loader2,
  MapPin,
  Phone,
  Plus,
  Power,
  Store,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Textarea } from "@/components/ui/textarea";
import {
  createBranchAction,
  deleteBranchAction,
  toggleBranchStatusAction,
  updateBranchAction,
} from "@/features/branches/actions";
import { switchActiveBranchAction } from "@/features/dashboard/actions";
import type { ManagedBranch } from "@/services/business-management.service";

type BranchManagerProps = {
  branches: readonly ManagedBranch[];
  activeBranchId: string | null;
  canManage: boolean;
};

export function BranchManager({ branches, activeBranchId, canManage }: BranchManagerProps) {
  const router = useRouter();

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ManagedBranch | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<ManagedBranch | null>(null);

  const [name, setName] = React.useState("");
  const [code, setCode] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [address, setAddress] = React.useState("");

  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setCode("");
    setPhone("");
    setAddress("");
    setError(null);
    setFormOpen(true);
  };

  const openEdit = (branch: ManagedBranch) => {
    setEditing(branch);
    setName(branch.name);
    setCode(branch.code ?? "");
    setPhone(branch.phone ?? "");
    setAddress(branch.address ?? "");
    setError(null);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!name.trim()) {
      setError("Nama cabang wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      const payload = { name, code, phone, address };
      const res = editing ? await updateBranchAction(editing.id, payload) : await createBranchAction(payload);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setFormOpen(false);
      setSuccess(res.message ?? "Cabang berhasil disimpan.");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (branch: ManagedBranch) => {
    setError(null);
    setSuccess(null);
    setBusyId(branch.id);
    try {
      const res = await toggleBranchStatusAction(branch.id, !branch.is_active);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSuccess(res.message ?? "Status cabang diperbarui.");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleSelectActive = async (branchId: string) => {
    setError(null);
    setBusyId(branchId);
    try {
      const res = await switchActiveBranchAction(branchId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSuccess("Cabang aktif berhasil diganti.");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setError(null);
    setSuccess(null);
    setBusyId(deleteTarget.id);
    try {
      const res = await deleteBranchAction(deleteTarget.id);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setDeleteTarget(null);
      setSuccess(res.message ?? "Cabang berhasil dihapus.");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Total <strong className="text-foreground">{branches.length}</strong> cabang terdaftar (
          {branches.filter((b) => b.is_active).length} aktif).
        </p>
        {canManage && (
          <Button type="button" size="sm" className="rounded-xl" onClick={openCreate}>
            <Plus className="size-4" />
            Tambah Cabang
          </Button>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {branches.map((branch) => {
          const isCurrent = branch.id === activeBranchId;
          const isBusy = busyId === branch.id;

          return (
            <Card key={branch.id} className={isCurrent ? "border-primary/45" : undefined}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary">
                      <Store className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <CardTitle className="text-base">{branch.name}</CardTitle>
                        {branch.is_main && (
                          <Badge className="bg-primary/20 text-[10px] text-primary hover:bg-primary/20">
                            <Crown className="mr-1 size-2.5" />
                            Main Branch
                          </Badge>
                        )}
                      </div>
                      <CardDescription className="mt-0.5 font-mono text-[11px]">
                        Kode: {branch.code ?? "—"}
                      </CardDescription>
                    </div>
                  </div>

                  <Badge
                    variant="outline"
                    className={
                      branch.is_active
                        ? "border-emerald-400/35 bg-emerald-400/10 text-[10px] text-emerald-300"
                        : "border-glass-border bg-white/[0.03] text-[10px] text-muted-foreground"
                    }
                  >
                    {branch.is_active ? "Aktif" : "Nonaktif"}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="space-y-1.5 text-xs text-muted-foreground">
                  <p className="flex items-start gap-2">
                    <MapPin className="mt-0.5 size-3.5 shrink-0 text-primary" />
                    <span>{branch.address || "Alamat belum diisi"}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Phone className="size-3.5 shrink-0 text-primary" />
                    <span>{branch.phone || "Nomor telepon belum diisi"}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-glass-border pt-3.5">
                  {branch.is_active && !isCurrent && (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      className="rounded-lg"
                      disabled={isBusy}
                      onClick={() => handleSelectActive(branch.id)}
                    >
                      Pilih di Header
                    </Button>
                  )}
                  {isCurrent && (
                    <Badge variant="outline" className="border-primary/40 bg-primary/10 text-[10px] text-primary">
                      Cabang Terpilih
                    </Badge>
                  )}

                  {canManage && (
                    <div className="ml-auto flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Edit ${branch.name}`}
                        disabled={isBusy}
                        onClick={() => openEdit(branch)}
                      >
                        <Edit3 className="size-3.5" />
                      </Button>

                      {!branch.is_main && (
                        <>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label={branch.is_active ? `Nonaktifkan ${branch.name}` : `Aktifkan ${branch.name}`}
                            disabled={isBusy}
                            onClick={() => handleToggleStatus(branch)}
                          >
                            {isBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Power className="size-3.5" />}
                          </Button>

                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            className="text-rose-300 hover:bg-destructive/15 hover:text-rose-200"
                            aria-label={`Hapus ${branch.name}`}
                            disabled={isBusy}
                            onClick={() => setDeleteTarget(branch)}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Add / Edit Branch Dialog */}
      <Dialog open={formOpen} onOpenChange={(next) => !saving && setFormOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Cabang" : "Tambah Cabang Baru"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Perbarui detail lokasi atau kontak cabang bisnis Anda."
                : "Tambahkan outlet atau cabang baru di bawah bisnis aktif Anda."}
            </DialogDescription>
          </DialogHeader>

          <form id="branch-form" onSubmit={handleSave} className="space-y-4 py-1" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="branch-name">Nama Cabang *</Label>
              <Input
                id="branch-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Cabang Kemang"
                disabled={saving}
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="branch-code">Kode Cabang (Opsional)</Label>
                <Input
                  id="branch-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Contoh: KMG-01"
                  disabled={saving}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="branch-phone">Telepon Cabang</Label>
                <Input
                  id="branch-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0812-xxxx-xxxx"
                  disabled={saving}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="branch-address">Alamat Cabang</Label>
              <Textarea
                id="branch-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Alamat lengkap cabang..."
                className="min-h-20"
                disabled={saving}
              />
            </div>
          </form>

          <DialogFooter>
            <Button type="button" variant="outline" className="rounded-xl" onClick={() => setFormOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" form="branch-form" className="rounded-xl" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Menyimpan...
                </>
              ) : editing ? (
                "Simpan Perubahan"
              ) : (
                "Buat Cabang"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(next) => !next && setDeleteTarget(null)}>
        {deleteTarget && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Hapus Cabang &ldquo;{deleteTarget.name}&rdquo;?</DialogTitle>
              <DialogDescription>
                Tindakan ini akan menghapus cabang dari bisnis Anda secara permanen. Cabang utama (Main Branch) tidak
                pernah dapat dihapus.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setDeleteTarget(null)}>
                Batal
              </Button>
              <Button
                type="button"
                variant="destructive"
                className="rounded-xl"
                disabled={busyId === deleteTarget.id}
                onClick={handleDelete}
              >
                {busyId === deleteTarget.id ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Menghapus...
                  </>
                ) : (
                  "Ya, Hapus Cabang"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
