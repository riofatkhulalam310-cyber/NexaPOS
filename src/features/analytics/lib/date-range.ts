export type AnalyticsRangePreset =
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "this_week"
  | "last_week"
  | "this_month"
  | "last_month"
  | "this_year"
  | "custom";

export type AnalyticsDateRange = {
  preset: AnalyticsRangePreset;
  from: string;     // YYYY-MM-DD
  to: string;       // YYYY-MM-DD
  prevFrom: string; // YYYY-MM-DD (equal span immediately preceding `from`)
  prevTo: string;   // YYYY-MM-DD
  days: number;
};

export type GrowthMetric = {
  current: number;
  previous: number;
  diff: number;
  percent: number | null; // null when previous === 0 (never divides by zero!)
  trend: "up" | "down" | "flat";
  label: string;
};

export const ANALYTICS_PRESETS: { key: AnalyticsRangePreset; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "7d", label: "Last 7 Days" },
  { key: "30d", label: "Last 30 Days" },
  { key: "this_week", label: "This Week" },
  { key: "last_week", label: "Last Week" },
  { key: "this_month", label: "This Month" },
  { key: "last_month", label: "Last Month" },
  { key: "this_year", label: "This Year" },
];

const VALID_PRESETS = new Set<string>([
  "today",
  "yesterday",
  "7d",
  "30d",
  "this_week",
  "last_week",
  "this_month",
  "last_month",
  "this_year",
  "custom",
]);

function formatUtcDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addUtcDays(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, (m! || 1) - 1, (d! || 1) + deltaDays));
  return formatUtcDate(dt);
}

function diffDaysInclusive(fromStr: string, toStr: string): number {
  const a = Date.parse(`${fromStr}T00:00:00Z`);
  const b = Date.parse(`${toStr}T00:00:00Z`);
  return Math.max(1, Math.round((b - a) / 86_400_000) + 1);
}

export function resolveAnalyticsDateRange(
  presetParam?: string | null,
  fromParam?: string | null,
  toParam?: string | null,
): AnalyticsDateRange {
  const now = new Date();
  const today = formatUtcDate(now);
  const preset = (VALID_PRESETS.has(presetParam ?? "") ? presetParam : "30d") as AnalyticsRangePreset;

  let from = addUtcDays(today, -29);
  let to = today;

  if (preset === "today") {
    from = today;
    to = today;
  } else if (preset === "yesterday") {
    const yest = addUtcDays(today, -1);
    from = yest;
    to = yest;
  } else if (preset === "7d") {
    from = addUtcDays(today, -6);
    to = today;
  } else if (preset === "30d") {
    from = addUtcDays(today, -29);
    to = today;
  } else if (preset === "this_week") {
    const dow = now.getUTCDay(); // 0=Sun..6=Sat
    const mondayOffset = dow === 0 ? -6 : 1 - dow;
    from = addUtcDays(today, mondayOffset);
    to = today;
  } else if (preset === "last_week") {
    const dow = now.getUTCDay();
    const mondayOffset = dow === 0 ? -6 : 1 - dow;
    const thisMonday = addUtcDays(today, mondayOffset);
    from = addUtcDays(thisMonday, -7);
    to = addUtcDays(thisMonday, -1);
  } else if (preset === "this_month") {
    from = formatUtcDate(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)));
    to = today;
  } else if (preset === "last_month") {
    from = formatUtcDate(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)));
    to = formatUtcDate(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)));
  } else if (preset === "this_year") {
    from = `${now.getUTCFullYear()}-01-01`;
    to = today;
  } else if (
    preset === "custom" &&
    fromParam &&
    toParam &&
    /^\d{4}-\d{2}-\d{2}$/.test(fromParam) &&
    /^\d{4}-\d{2}-\d{2}$/.test(toParam)
  ) {
    from = fromParam <= toParam ? fromParam : toParam;
    to = fromParam <= toParam ? toParam : fromParam;
  }

  const days = diffDaysInclusive(from, to);
  const prevTo = addUtcDays(from, -1);
  const prevFrom = addUtcDays(prevTo, -(days - 1));

  return { preset, from, to, prevFrom, prevTo, days };
}

export function computeGrowth(current: number, previous: number): GrowthMetric {
  const diff = current - previous;
  if (previous === 0) {
    if (current === 0) {
      return { current, previous, diff: 0, percent: null, trend: "flat", label: "0% (belum ada data sebelumnya)" };
    }
    return {
      current,
      previous,
      diff,
      percent: null,
      trend: current > 0 ? "up" : "down",
      label: "Baru (periode sebelumnya 0)",
    };
  }
  const percent = Number(((diff / Math.abs(previous)) * 100).toFixed(1));
  const trend = diff > 0 ? "up" : diff < 0 ? "down" : "flat";
  const sign = percent > 0 ? "+" : "";
  return {
    current,
    previous,
    diff,
    percent,
    trend,
    label: `${sign}${percent}% vs periode lalu`,
  };
}
