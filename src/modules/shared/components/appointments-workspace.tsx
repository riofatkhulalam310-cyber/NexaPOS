"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Calendar, Clock, ExternalLink, Plus, Scissors, Sparkles } from "lucide-react";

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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  createAppointmentAction,
  createAppointmentServiceAction,
  updateAppointmentStatusAction,
} from "@/modules/shared/actions/appointments.actions";
import type {
  AppointmentServiceRow,
  AppointmentView,
  StaffMemberOption,
} from "@/modules/shared/services/appointments.service";
import type { AppointmentStatus } from "@/types/database";
import { formatCurrency } from "@/utils/format";

type AppointmentsWorkspaceProps = {
  vertical: "barbershop" | "salon";
  services: AppointmentServiceRow[];
  staff: StaffMemberOption[];
  appointments: AppointmentView[];
  currency: string;
  branchName: string;
  canManage: boolean;
};

export function AppointmentsWorkspace({
  vertical,
  services,
  staff,
  appointments,
  currency,
  branchName,
  canManage,
}: AppointmentsWorkspaceProps) {
  const isBarbershop = vertical === "barbershop";
  const staffLabel = isBarbershop ? "Barber" : "Stylist";
  const title = isBarbershop ? "Barbershop — Appointments & Services" : "Salon — Appointments & Treatments";

  const [svcOpen, setSvcOpen] = useState(false);
  const [apptOpen, setApptOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  // Service form
  const [svcName, setSvcName] = useState("");
  const [svcDuration, setSvcDuration] = useState("45");
  const [svcPrice, setSvcPrice] = useState("");

  // Appointment form
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [serviceId, setServiceId] = useState(services[0]?.id ?? "");
  const [staffMemberId, setStaffMemberId] = useState(staff[0]?.id ?? "");
  const [appointmentDate, setAppointmentDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("10:45");
  const [notes, setNotes] = useState("");

  function handleCreateService(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createAppointmentServiceAction({
        name: svcName,
        durationMinutes: Number(svcDuration),
        price: Number(svcPrice),
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setSvcOpen(false);
      setSvcName("");
      setSvcPrice("");
      setFeedback({ type: "success", text: "Layanan baru berhasil ditambahkan." });
    });
  }

  function handleCreateAppointment(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createAppointmentAction({
        customerName,
        customerPhone,
        serviceId,
        staffMemberId,
        appointmentDate,
        startTime,
        endTime,
        notes,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setApptOpen(false);
      setCustomerName("");
      setCustomerPhone("");
      setNotes("");
      setFeedback({ type: "success", text: "Booking appointment berhasil dijadwalkan." });
    });
  }

  function handleStatus(id: string, status: AppointmentStatus) {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateAppointmentStatusAction(id, status);
      if (!res.ok) setFeedback({ type: "error", text: res.error });
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-white">
            {isBarbershop ? <Scissors className="size-6 text-[#1EC1CB]" /> : <Sparkles className="size-6 text-[#1EC1CB]" />}
            {title}
          </h1>
          <p className="text-sm text-[#A1A1B5]">
            Cabang {branchName} • Penjadwalan {staffLabel.toLowerCase()} dengan proteksi anti double-booking di PostgreSQL.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="border-white/15 bg-white/[0.04] text-white">
            <Link href="/dashboard/pos">
              <ExternalLink className="mr-2 size-4 text-[#1EC1CB]" />
              POS Checkout
            </Link>
          </Button>
          {canManage && (
            <>
              <Button
                variant="outline"
                onClick={() => setSvcOpen(true)}
                className="border-[#1EC1CB]/40 bg-[#1EC1CB]/10 text-[#1EC1CB]"
              >
                <Plus className="mr-2 size-4" />
                Tambah Layanan
              </Button>
              <Button
                onClick={() => setApptOpen(true)}
                disabled={services.length === 0 || staff.length === 0}
                className="bg-[#1EC1CB] text-[#1C1C28]"
              >
                <Plus className="mr-2 size-4" />
                Buat Booking
              </Button>
            </>
          )}
        </div>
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

      <Tabs defaultValue="appointments" className="space-y-4">
        <TabsList className="border border-white/12 bg-white/[0.05]">
          <TabsTrigger value="appointments">Jadwal Booking ({appointments.length})</TabsTrigger>
          <TabsTrigger value="services">Daftar Layanan ({services.length})</TabsTrigger>
          <TabsTrigger value="staff">Daftar {staffLabel} ({staff.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="appointments">
          {appointments.length === 0 ? (
            <Card className="glass border-white/12 bg-white/[0.04]">
              <CardContent className="flex flex-col items-center py-14 text-center">
                <Calendar className="mb-3 size-10 text-[#1EC1CB]/70" />
                <h3 className="text-base font-medium text-white">Belum ada jadwal booking</h3>
                <p className="mt-1 text-sm text-[#A1A1B5]">
                  Tambahkan layanan lalu jadwalkan booking pelanggan bersama {staffLabel.toLowerCase()} Anda.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {appointments.map((a) => (
                <Card key={a.id} className="glass border-white/12 bg-white/[0.05]">
                  <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                    <div>
                      <CardTitle className="text-base font-semibold text-white">{a.customer_name}</CardTitle>
                      <p className="text-xs text-[#A1A1B5]">
                        {a.service_name} · {staffLabel}: {a.staff_name}
                      </p>
                    </div>
                    <Badge variant="outline" className="border-[#1EC1CB]/40 bg-[#1EC1CB]/10 uppercase text-[10px] text-[#1EC1CB]">
                      {a.status}
                    </Badge>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs text-[#A1A1B5]">
                    <div className="flex items-center gap-3 text-white/90">
                      <span className="flex items-center gap-1">
                        <Calendar className="size-3.5 text-[#1EC1CB]" />
                        {a.appointment_date}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="size-3.5 text-[#1EC1CB]" />
                        {a.start_time} – {a.end_time}
                      </span>
                    </div>
                    {a.notes && <div className="rounded-lg bg-white/[0.04] px-2.5 py-1.5">{a.notes}</div>}
                    <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
                      <span className="text-sm font-semibold text-[#1EC1CB]">
                        {formatCurrency(a.service_price, currency)}
                      </span>
                      {canManage && a.status !== "completed" && a.status !== "cancelled" && (
                        <div className="flex gap-1.5">
                          {a.status === "confirmed" && (
                            <Button
                              size="xs"
                              disabled={isPending}
                              onClick={() => handleStatus(a.id, "in_progress")}
                              className="h-7 bg-sky-500/20 px-2.5 text-xs text-sky-200"
                            >
                              Mulai
                            </Button>
                          )}
                          <Button
                            size="xs"
                            disabled={isPending}
                            onClick={() => handleStatus(a.id, "completed")}
                            className="h-7 bg-[#1EC1CB] px-2.5 text-xs text-[#1C1C28]"
                          >
                            Selesai
                          </Button>
                          <Button
                            size="xs"
                            variant="ghost"
                            disabled={isPending}
                            onClick={() => handleStatus(a.id, "cancelled")}
                            className="h-7 px-2 text-xs text-rose-400"
                          >
                            Batal
                          </Button>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="services">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((s) => (
              <Card key={s.id} className="glass border-white/12 bg-white/[0.05]">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base text-white">{s.name}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 text-xs text-[#A1A1B5]">
                  <div>Durasi: {s.duration_minutes ?? 30} menit</div>
                  <div className="text-sm font-semibold text-[#1EC1CB]">
                    {formatCurrency(s.price, currency)}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="staff">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {staff.map((st) => (
              <Card key={st.id} className="glass border-white/12 bg-white/[0.05]">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base text-white">{st.name}</CardTitle>
                  <p className="text-xs uppercase text-[#1EC1CB]">{st.role}</p>
                </CardHeader>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* Add Service Dialog */}
      <Dialog open={svcOpen} onOpenChange={setSvcOpen}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Layanan {isBarbershop ? "Barbershop" : "Salon"}</DialogTitle>
            <DialogDescription className="text-[#A1A1B5]">
              Layanan akan tersedia untuk penjadwalan booking.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateService} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Nama Layanan *</Label>
              <Input required value={svcName} onChange={(e) => setSvcName(e.target.value)} placeholder={isBarbershop ? "Gentleman Haircut + Wash" : "Hair Spa & Blow Dry"} className="border-white/15 bg-white/[0.05]" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Durasi (menit) *</Label>
                <Input type="number" min={5} max={480} required value={svcDuration} onChange={(e) => setSvcDuration(e.target.value)} className="border-white/15 bg-white/[0.05]" />
              </div>
              <div className="space-y-1.5">
                <Label>Harga *</Label>
                <Input type="number" min={0} required value={svcPrice} onChange={(e) => setSvcPrice(e.target.value)} placeholder="50000" className="border-white/15 bg-white/[0.05]" />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setSvcOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="bg-[#1EC1CB] text-[#1C1C28]">Simpan</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create Booking Dialog */}
      <Dialog open={apptOpen} onOpenChange={setApptOpen}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Buat Booking Baru</DialogTitle>
            <DialogDescription className="text-[#A1A1B5]">
              Database otomatis menolak jadwal yang bentrok pada {staffLabel.toLowerCase()} yang sama.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateAppointment} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nama Pelanggan *</Label>
                <Input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Raka Pratama" className="border-white/15 bg-white/[0.05]" />
              </div>
              <div className="space-y-1.5">
                <Label>No. Telepon</Label>
                <Input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="08123456789" className="border-white/15 bg-white/[0.05]" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Layanan *</Label>
                <select required value={serviceId} onChange={(e) => setServiceId(e.target.value)} className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white">
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({formatCurrency(s.price, currency)})</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>{staffLabel} *</Label>
                <select required value={staffMemberId} onChange={(e) => setStaffMemberId(e.target.value)} className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white">
                  {staff.map((st) => (
                    <option key={st.id} value={st.id}>{st.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Tanggal *</Label>
                <Input type="date" required value={appointmentDate} onChange={(e) => setAppointmentDate(e.target.value)} className="border-white/15 bg-white/[0.05]" />
              </div>
              <div className="space-y-1.5">
                <Label>Mulai *</Label>
                <Input type="time" required value={startTime} onChange={(e) => setStartTime(e.target.value)} className="border-white/15 bg-white/[0.05]" />
              </div>
              <div className="space-y-1.5">
                <Label>Selesai *</Label>
                <Input type="time" required value={endTime} onChange={(e) => setEndTime(e.target.value)} className="border-white/15 bg-white/[0.05]" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Catatan</Label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Permintaan gaya potongan / treatment" className="border-white/15 bg-white/[0.05]" />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setApptOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="bg-[#1EC1CB] text-[#1C1C28]">Simpan Booking</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
