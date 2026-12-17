import type { Metadata } from "next";

import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { FadeIn } from "@/components/layout/fade-in";

export const metadata: Metadata = {
  title: "Reset Password",
  description: "Atur ulang kata sandi akun NexaPOS Anda.",
};

export default function ResetPasswordPage() {
  return (
    <FadeIn>
      <ResetPasswordForm />
    </FadeIn>
  );
}
