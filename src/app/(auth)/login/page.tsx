import type { Metadata } from "next";
import { Suspense } from "react";

import { LoginForm } from "@/components/auth/login-form";
import { FadeIn } from "@/components/layout/fade-in";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Login",
  description: "Masuk ke akun NexaPOS Anda untuk mengelola penjualan, stok, pelanggan, dan operasional bisnis.",
};

export default function LoginPage() {
  return (
    <FadeIn>
      <Suspense fallback={<Skeleton className="h-[440px] w-full rounded-3xl bg-white/[0.06]" />}>
        <LoginForm />
      </Suspense>
    </FadeIn>
  );
}
