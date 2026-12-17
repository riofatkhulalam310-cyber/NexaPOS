import type { PaymentMethod, PaymentStatus } from "@/types/database";

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash (Tunai)",
  qris_manual: "QRIS (Manual)",
  manual_transfer: "Transfer Bank (Manual)",
  card_manual: "Kartu Debit/Kredit (Manual)",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  paid: "Lunas (Paid)",
  pending: "Menunggu (Pending)",
  voided: "Dibatalkan (Voided)",
};

export const PAYMENT_METHOD_OPTIONS: readonly { value: PaymentMethod; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "qris_manual", label: "QRIS Manual" },
  { value: "manual_transfer", label: "Transfer Manual" },
  { value: "card_manual", label: "Card Manual" },
] as const;
