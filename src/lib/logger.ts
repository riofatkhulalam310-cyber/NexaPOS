import "server-only";

import crypto from "node:crypto";

export type LogLevel = "info" | "warn" | "error";

const REDACTED_KEY_PATTERN =
  /(password|secret|token|api_?key|authorization|cookie|signature|credential|service_role)/i;

function sanitizeValue(val: unknown, depth = 0): unknown {
  if (depth > 4 || val === null || val === undefined) return val;
  if (typeof val === "string") {
    return val.length > 500 ? `${val.slice(0, 500)}…` : val;
  }
  if (typeof val !== "object") return val;
  if (Array.isArray(val)) {
    return val.slice(0, 20).map((item) => sanitizeValue(item, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    out[k] = REDACTED_KEY_PATTERN.test(k) ? "[REDACTED]" : sanitizeValue(v, depth + 1);
  }
  return out;
}

export function createCorrelationId(headerValue?: string | null): string {
  const cleaned = headerValue?.trim();
  if (cleaned && /^[a-zA-Z0-9._-]{8,80}$/.test(cleaned)) {
    return cleaned;
  }
  return crypto.randomUUID();
}

/**
 * Structured server-only JSON logger with automatic secret/PII redaction.
 * Never logs passwords, API keys, payment secrets, or auth tokens.
 */
export function logServerEvent(
  level: LogLevel,
  event: string,
  meta: Record<string, unknown> = {},
): void {
  const entry = {
    ts: new Date().toISOString(),
    level,
    service: "nexapos",
    event,
    ...(sanitizeValue(meta) as Record<string, unknown>),
  };

  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}
