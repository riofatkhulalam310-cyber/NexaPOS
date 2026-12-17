/**
 * Maps Supabase Auth and PostgreSQL errors to clean, user-friendly messages.
 * Never exposes internal database details, stack traces, or schema names to users.
 */
export function mapAuthError(error: { message?: string; code?: string } | null | undefined): string {
  if (!error) return "Terjadi kesalahan. Silakan coba kembali.";

  const code = (error.code ?? "").toLowerCase();
  const msg = (error.message ?? "").toLowerCase();

  if (code === "invalid_credentials" || msg.includes("invalid login credentials")) {
    return "Email atau kata sandi tidak sesuai. Periksa kembali data masuk Anda.";
  }
  if (code === "email_not_confirmed" || msg.includes("email not confirmed")) {
    return "Email Anda belum terverifikasi. Silakan cek kotak masuk email untuk konfirmasi akun.";
  }
  if (code === "user_already_exists" || msg.includes("already registered") || msg.includes("already exists")) {
    return "Alamat email ini sudah terdaftar. Silakan masuk menggunakan akun Anda.";
  }
  if (code === "weak_password" || msg.includes("password should be at least")) {
    return "Kata sandi terlalu lemah. Gunakan minimal 8 karakter dengan kombinasi huruf dan angka.";
  }
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || msg.includes("rate limit")) {
    return "Terlalu banyak percobaan dalam waktu singkat. Mohon tunggu beberapa menit lalu coba lagi.";
  }
  if (code === "same_password" || msg.includes("different from the old password")) {
    return "Kata sandi baru harus berbeda dari kata sandi sebelumnya.";
  }
  if (code === "otp_expired" || msg.includes("expired") || msg.includes("invalid token")) {
    return "Tautan verifikasi atau reset kata sandi telah kedaluwarsa. Silakan ajukan tautan baru.";
  }
  if (msg.includes("fetch failed") || msg.includes("network")) {
    return "Tidak dapat terhubung ke layanan autentikasi. Periksa koneksi internet Anda.";
  }

  return "Permintaan tidak dapat diproses saat ini. Silakan coba beberapa saat lagi.";
}

export function mapDatabaseError(error: { code?: string; message?: string } | null | undefined): string {
  if (!error) return "Terjadi kesalahan saat menyimpan data.";

  const code = error.code ?? "";
  const msg = (error.message ?? "").toLowerCase();

  if (code === "23505" || msg.includes("duplicate key")) {
    return "Nama atau alamat bisnis (slug) sudah digunakan. Silakan gunakan nama yang sedikit berbeda.";
  }
  if (code === "42501" || msg.includes("permission denied") || msg.includes("row-level security")) {
    return "Anda tidak memiliki izin untuk melakukan tindakan ini.";
  }
  if (code === "23514" || msg.includes("check constraint")) {
    return "Format data yang dimasukkan tidak memenuhi ketentuan. Mohon periksa kembali formulir Anda.";
  }

  return "Gagal menyimpan data bisnis. Silakan coba kembali.";
}

/** Ensures a redirect path is a safe internal relative path (prevents open redirects). */
export function getSafeRedirectPath(candidate: string | null | undefined, fallback = "/dashboard"): string {
  if (!candidate) return fallback;
  if (!candidate.startsWith("/") || candidate.startsWith("//") || candidate.startsWith("/\\")) {
    return fallback;
  }
  return candidate;
}
