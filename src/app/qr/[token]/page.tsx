import { QrCode } from "lucide-react";

import { QrOrderClient } from "@/modules/food-beverage/components/qr-order-client";
import { getPublicQrMenu } from "@/modules/food-beverage/services/fnb.service";

export const dynamic = "force-dynamic";

type QrPageProps = {
  params: Promise<{ token: string }>;
};

export default async function PublicQrOrderPage({ params }: QrPageProps) {
  const { token } = await params;
  const menu = await getPublicQrMenu(token);

  if (!menu) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#1C1C28] px-4 text-center text-white">
        <div className="glass max-w-md rounded-3xl border border-white/12 bg-white/[0.05] p-8">
          <QrCode className="mx-auto mb-4 size-12 text-[#1EC1CB]/70" />
          <h1 className="text-xl font-semibold">Meja QR Tidak Ditemukan</h1>
          <p className="mt-2 text-sm text-[#A1A1B5]">
            Kode QR ini tidak valid atau meja sedang tidak aktif. Silakan hubungi staf kasir.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#1C1C28] text-white">
      <QrOrderClient qrToken={token} menu={menu} />
    </div>
  );
}
