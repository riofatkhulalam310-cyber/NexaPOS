"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getPublicEnv, isSupabaseConfigured } from "@/lib/env";
import { getSafeRedirectPath, mapAuthError } from "@/lib/supabase/auth-errors";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_BRANCH_COOKIE, ACTIVE_BUSINESS_COOKIE } from "@/services/tenant.service";

export type ActionResult<T = undefined> =
  | { ok: true; message?: string; data?: T }
  | { ok: false; error: string };

const loginSchema = z.object({
  email: z.email("Masukkan alamat email yang valid."),
  password: z.string().min(6, "Kata sandi minimal terdiri dari 6 karakter."),
  next: z.string().optional(),
});

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, "Masukkan nama lengkap minimal 2 karakter.").max(100),
    email: z.email("Masukkan alamat email yang valid."),
    password: z.string().min(8, "Kata sandi minimal terdiri dari 8 karakter.").max(128),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: "Konfirmasi kata sandi tidak cocok.",
    path: ["confirmPassword"],
  });

const forgotSchema = z.object({
  email: z.email("Masukkan alamat email yang valid."),
});

const resetPasswordSchema = z
  .object({
    password: z.string().min(8, "Kata sandi baru minimal 8 karakter.").max(128),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: "Konfirmasi kata sandi tidak cocok.",
    path: ["confirmPassword"],
  });

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Nama lengkap minimal 2 karakter.").max(100),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
});

export async function signInAction(input: {
  email: string;
  password: string;
  next?: string;
}): Promise<ActionResult<{ redirectTo: string }>> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: "Konfigurasi Supabase (.env.local) belum diatur. Tambahkan kredensial Supabase terlebih dahulu.",
    };
  }

  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data masuk tidak valid." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email.trim().toLowerCase(),
    password: parsed.data.password,
  });

  if (error) {
    return { ok: false, error: mapAuthError(error) };
  }

  revalidatePath("/", "layout");
  return {
    ok: true,
    data: { redirectTo: getSafeRedirectPath(parsed.data.next, "/dashboard") },
  };
}

export async function signUpAction(input: {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}): Promise<ActionResult<{ requiresEmailVerification: boolean; redirectTo: string }>> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: "Konfigurasi Supabase (.env.local) belum diatur. Tambahkan kredensial Supabase terlebih dahulu.",
    };
  }

  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data pendaftaran tidak valid." };
  }

  const env = getPublicEnv();
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email.trim().toLowerCase(),
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/onboarding`,
      data: {
        full_name: parsed.data.fullName,
      },
    },
  });

  if (error) {
    return { ok: false, error: mapAuthError(error) };
  }

  // Supabase returns empty identities array if the email already exists (anti-enumeration protection).
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return {
      ok: false,
      error: "Alamat email ini sudah terdaftar. Silakan masuk menggunakan akun Anda.",
    };
  }

  const hasSession = Boolean(data.session);
  revalidatePath("/", "layout");

  return {
    ok: true,
    message: hasSession
      ? "Akun berhasil dibuat. Mengarahkan ke pengaturan bisnis..."
      : "Akun berhasil dibuat. Silakan cek kotak masuk email Anda untuk memverifikasi akun sebelum masuk.",
    data: {
      requiresEmailVerification: !hasSession,
      redirectTo: "/onboarding",
    },
  };
}

export async function forgotPasswordAction(input: { email: string }): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: "Konfigurasi Supabase (.env.local) belum diatur.",
    };
  }

  const parsed = forgotSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Alamat email tidak valid." };
  }

  const env = getPublicEnv();
  const supabase = await createClient();

  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email.trim().toLowerCase(), {
    redirectTo: `${env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/reset-password`,
  });

  if (error) {
    return { ok: false, error: mapAuthError(error) };
  }

  return {
    ok: true,
    message:
      "Jika email tersebut terdaftar di NexaPOS, tautan pemulihan kata sandi telah dikirim ke kotak masuk Anda.",
  };
}

export async function updatePasswordAction(input: {
  password: string;
  confirmPassword: string;
}): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Konfigurasi Supabase (.env.local) belum diatur." };
  }

  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Kata sandi tidak valid." };
  }

  const supabase = await createClient();
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) {
    return {
      ok: false,
      error: "Sesi pemulihan kata sandi tidak ditemukan atau telah kedaluwarsa. Silakan ajukan tautan reset baru.",
    };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return { ok: false, error: mapAuthError(error) };
  }

  revalidatePath("/", "layout");
  return { ok: true, message: "Kata sandi Anda berhasil diperbarui." };
}

export async function updateProfileAction(input: {
  fullName: string;
  phone?: string;
}): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Konfigurasi Supabase (.env.local) belum diatur." };
  }

  const parsed = updateProfileSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data profil tidak valid." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "Sesi Anda telah berakhir. Silakan masuk kembali." };
  }

  const normalizedPhone = parsed.data.phone ? parsed.data.phone.trim() : null;

  const { error: profileError } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      phone: normalizedPhone,
    })
    .eq("id", user.id);

  if (profileError) {
    return { ok: false, error: "Gagal memperbarui profil. Silakan coba kembali." };
  }

  await supabase.auth.updateUser({
    data: { full_name: parsed.data.fullName },
  });

  revalidatePath("/dashboard");
  revalidatePath("/onboarding");
  return { ok: true, message: "Profil berhasil diperbarui." };
}

export async function signOutAction(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }

  const cookieStore = await cookies();
  cookieStore.delete(ACTIVE_BUSINESS_COOKIE);
  cookieStore.delete(ACTIVE_BRANCH_COOKIE);
  revalidatePath("/", "layout");
  redirect("/login");
}
