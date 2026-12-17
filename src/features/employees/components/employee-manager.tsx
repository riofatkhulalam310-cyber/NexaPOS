"use client";

import {
  AlertCircle,
  CheckCircle2,
  Crown,
  Loader2,
  Lock,
  Settings2,
  ShieldCheck,
  Store,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { updateEmployeeAccessAction } from "@/features/employees/actions";
import type { EmployeeRecord, ManagedBranch, RoleWithPermissions } from "@/services/business-management.service";
import type { MemberStatus } from "@/types/database";

type EmployeeManagerProps = {
  employees: readonly EmployeeRecord[];
  roles: readonly RoleWithPermissions[];
  branches: readonly ManagedBranch[];
  currentUserId: string;
  canManage: boolean;
};

function initials(name: string | null, email: string | null): string {
  const src = name?.trim() || email || "?";
  const parts = src.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
}

export function EmployeeManager({
  employees,
  roles,
  branches,
  currentUserId,
  canManage,
}: EmployeeManagerProps) {
  const router = useRouter();
  const assignableRoles = roles.filter((r) => r.key !== "owner");

  const [editing, setEditing] = React.useState<EmployeeRecord | null>(null);
  const [roleId, setRoleId] = React.useState("");
  const [status, setStatus] = React.useState<MemberStatus>("active");
  const [branchIds, setBranchIds] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  const openEditor = (emp: EmployeeRecord) => {
    setEditing(emp);
    setRoleId(emp.roleId);
    setStatus(emp.status);
    setBranchIds(emp.assignedBranchIds);
    setError(null);
  };

  const toggleBranch = (id: string) => {
    setBranchIds((prev) => (prev.includes(id) ? prev.filter((b) => b !== id) : [...prev, id]));
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editing) return;
    setError(null);
    setSuccess(null);

    setSaving(true);
    try {
      const res = await updateEmployeeAccessAction({
        memberId: editing.memberId,
        roleId,
        status,
        branchIds,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setEditing(null);
      setSuccess(res.message ?? "Akses anggota berhasil diperbarui.");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const branchNameMap = React.useMemo(
    () => new Map(branches.map((b) => [b.id, b.name])),
    [branches],
  );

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

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
          <div>
            <CardTitle className="text-base">Daftar Anggota &amp; Karyawan</CardTitle>
            <CardDescription>
              Kelola peran, status keanggotaan, dan cakupan cabang anggota yang terdaftar pada bisnis ini.
            </CardDescription>
          </div>
          <Badge variant="outline" className="border-glass-border bg-white/[0.03] font-mono text-[11px]">
            <Users className="mr-1.5 size-3 text-primary" />
            {employees.length} anggota
          </Badge>
        </CardHeader>

        <CardContent className="space-y-3">
          {employees.map((emp) => {
            const isSelf = emp.userId === currentUserId;
            const editable = canManage && !emp.isOwner && !isSelf;

            const branchSummary =
              emp.assignedBranchIds.length === 0
                ? "Semua Cabang"
                : emp.assignedBranchIds
                    .map((id) => branchNameMap.get(id) ?? "Cabang")
                    .join(", ");

            return (
              <div
                key={emp.memberId}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-glass-border bg-[#1C1C28]/70 p-4"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <Avatar className="size-10">
                    <AvatarFallback className="bg-primary/15 text-xs font-semibold text-primary">
                      {initials(emp.fullName, emp.email)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {emp.fullName ?? "Pengguna NexaPOS"}
                      </p>
                      {isSelf && (
                        <Badge variant="outline" className="border-primary/35 bg-primary/10 text-[10px] text-primary">
                          Anda
                        </Badge>
                      )}
                      {emp.isOwner && (
                        <Badge className="bg-primary/20 text-[10px] text-primary hover:bg-primary/20">
                          <Crown className="mr-1 size-2.5" />
                          Owner
                        </Badge>
                      )}
                    </div>
                    <p className="truncate font-mono text-xs text-muted-foreground">{emp.email ?? "—"}</p>
                    <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <Store className="size-3 text-primary" />
                      <span className="truncate">{branchSummary}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <Badge variant="outline" className="border-glass-border bg-white/[0.04] text-xs">
                    <ShieldCheck className="mr-1 size-3 text-primary" />
                    {emp.roleName}
                  </Badge>

                  <Badge
                    variant="outline"
                    className={
                      emp.status === "active"
                        ? "border-emerald-400/35 bg-emerald-400/10 text-[11px] text-emerald-300 capitalize"
                        : "border-amber-400/35 bg-amber-400/10 text-[11px] text-amber-300 capitalize"
                    }
                  >
                    {emp.status}
                  </Badge>

                  {editable ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-xl"
                      onClick={() => openEditor(emp)}
                    >
                      <Settings2 className="size-3.5" />
                      Kelola Akses
                    </Button>
                  ) : (
                    <span
                      title={
                        emp.isOwner
                          ? "Akses Owner dilindungi sistem"
                          : isSelf
                            ? "Tidak dapat mengubah peran diri sendiri"
                            : "Memerlukan izin members.manage"
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-glass-border bg-white/[0.02] px-2.5 py-1.5 text-[11px] text-muted-foreground"
                    >
                      <Lock className="size-3" />
                      Terlindungi
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Edit Employee Role, Status & Branch Assignment Dialog */}
      <Dialog open={Boolean(editing)} onOpenChange={(next) => !saving && !next && setEditing(null)}>
        {editing && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Kelola Akses · {editing.fullName ?? editing.email}</DialogTitle>
              <DialogDescription>
                Atur peran operasional, status keanggotaan, dan cabang yang dapat diakses oleh anggota ini.
              </DialogDescription>
            </DialogHeader>

            <form id="employee-access-form" onSubmit={handleSave} className="space-y-4 py-1">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="emp-role">Peran (Role)</Label>
                  <select
                    id="emp-role"
                    value={roleId}
                    onChange={(e) => setRoleId(e.target.value)}
                    disabled={saving}
                    className="flex h-11 w-full rounded-xl border border-glass-border bg-[#1C1C28]/90 px-3 text-sm text-foreground outline-none focus-visible:border-primary/60"
                  >
                    {assignableRoles.map((r) => (
                      <option key={r.id} value={r.id} className="bg-[#1C1C28]">
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="emp-status">Status Keanggotaan</Label>
                  <select
                    id="emp-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as MemberStatus)}
                    disabled={saving}
                    className="flex h-11 w-full rounded-xl border border-glass-border bg-[#1C1C28]/90 px-3 text-sm text-foreground outline-none focus-visible:border-primary/60"
                  >
                    <option value="active" className="bg-[#1C1C28]">
                      Active
                    </option>
                    <option value="suspended" className="bg-[#1C1C28]">
                      Suspended
                    </option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Akses Cabang</Label>
                <p className="text-[11px] text-muted-foreground">
                  Kosongkan semua centang untuk memberikan akses ke <strong>seluruh cabang</strong> bisnis.
                </p>
                <div className="max-h-40 space-y-2 overflow-y-auto rounded-xl border border-glass-border bg-[#1C1C28]/70 p-3">
                  {branches.map((branch) => {
                    const checked = branchIds.includes(branch.id);
                    return (
                      <label key={branch.id} className="flex cursor-pointer items-center gap-2.5 text-xs">
                        <Checkbox checked={checked} onCheckedChange={() => toggleBranch(branch.id)} disabled={saving} />
                        <span className="font-medium text-foreground">{branch.name}</span>
                        {branch.code && <span className="font-mono text-[10px] text-muted-foreground">({branch.code})</span>}
                      </label>
                    );
                  })}
                </div>
              </div>
            </form>

            <DialogFooter>
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setEditing(null)} disabled={saving}>
                Batal
              </Button>
              <Button type="submit" form="employee-access-form" className="rounded-xl" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  "Simpan Akses"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
