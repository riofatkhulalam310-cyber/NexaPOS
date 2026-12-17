export type SelectOption = {
  value: string;
  label: string;
  hint?: string;
};

export const CURRENCY_OPTIONS: readonly SelectOption[] = [
  { value: "IDR", label: "IDR — Indonesian Rupiah (Rp)", hint: "Default untuk UMKM Indonesia" },
  { value: "SGD", label: "SGD — Singapore Dollar (S$)" },
  { value: "MYR", label: "MYR — Malaysian Ringgit (RM)" },
  { value: "USD", label: "USD — US Dollar ($)" },
  { value: "EUR", label: "EUR — Euro (€)" },
] as const;

export const TIMEZONE_OPTIONS: readonly SelectOption[] = [
  { value: "Asia/Jakarta", label: "WIB — Asia/Jakarta (UTC+7)" },
  { value: "Asia/Makassar", label: "WITA — Asia/Makassar (UTC+8)" },
  { value: "Asia/Jayapura", label: "WIT — Asia/Jayapura (UTC+9)" },
  { value: "Asia/Singapore", label: "SGT — Asia/Singapore (UTC+8)" },
  { value: "UTC", label: "UTC — Coordinated Universal Time" },
] as const;

export const ONBOARDING_STEPS = [
  { id: 1, key: "welcome", title: "Welcome" },
  { id: 2, key: "business", title: "Business Info" },
  { id: 3, key: "config", title: "Configuration" },
  { id: 4, key: "confirm", title: "Confirmation" },
] as const;
