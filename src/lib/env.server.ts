import "server-only";

import { z } from "zod";

/**
 * Server-only secrets. Importing this module from a Client Component
 * fails the build thanks to `server-only`.
 */
const serverEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function getServerEnv(): ServerEnv {
  const parsed = serverEnvSchema.safeParse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  });

  if (!parsed.success) {
    throw new Error(
      "[NexaPOS] SUPABASE_SERVICE_ROLE_KEY is not set. Add it to .env.local (server only).",
    );
  }

  return parsed.data;
}
