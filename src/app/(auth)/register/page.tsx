import type { Metadata } from "next";
import { Suspense } from "react";

import { RegisterForm } from "@/components/auth/register-form";
import { FadeIn } from "@/components/layout/fade-in";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Create Account",
  description: "Daftarkan akun NexaPOS baru — One Platform. Every Business.",
};

export default function RegisterPage() {
  return (
    <FadeIn>
      <Suspense fallback={<Skeleton className="h-[520px] w-full rounded-3xl bg-white/[0.06]" />}>
        <RegisterForm />
      </Suspense>
    </FadeIn>
  );
}
