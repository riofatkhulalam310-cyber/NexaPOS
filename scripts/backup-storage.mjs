#!/usr/bin/env node
/**
 * NexaPOS — Offsite Storage Backup Script (`business-logos` bucket)
 *
 * Uses SUPABASE_SERVICE_ROLE_KEY (server-only) to download all files from
 * Supabase Storage into a timestamped local directory (`backups/storage/YYYY-MM-DD/`),
 * which can then be synced to S3, Cloudflare R2, or GCS.
 *
 * Usage:
 *   npm run backup:storage
 */

import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const idx = line.indexOf("=");
    if (idx > 0 && !line.trim().startsWith("#")) {
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim();
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

loadEnvLocal();

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const bucket = process.env.BACKUP_STORAGE_BUCKET?.trim() || "business-logos";

if (!supabaseUrl || !serviceKey || serviceKey.includes("your-")) {
  console.error("[backup:storage] NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const dateStamp = new Date().toISOString().slice(0, 10);
const outRoot = path.resolve(process.cwd(), "backups", "storage", dateStamp, bucket);
fs.mkdirSync(outRoot, { recursive: true });

async function backupPrefix(prefix = "") {
  const { data, error } = await supabase.storage.from(bucket).list(prefix, { limit: 1000 });
  if (error) throw error;
  let downloaded = 0;

  for (const item of data ?? []) {
    const fullPath = prefix ? `${prefix}/${item.name}` : item.name;
    if (!item.id) {
      downloaded += await backupPrefix(fullPath);
      continue;
    }
    const { data: blob, error: dlErr } = await supabase.storage.from(bucket).download(fullPath);
    if (dlErr || !blob) {
      console.warn(`[backup:storage] Skipped ${fullPath}: ${dlErr?.message ?? "empty"}`);
      continue;
    }
    const dest = path.join(outRoot, fullPath);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, Buffer.from(await blob.arrayBuffer()));
    downloaded += 1;
  }
  return downloaded;
}

backupPrefix()
  .then((count) => {
    console.log(`[backup:storage] Completed: ${count} file(s) backed up from "${bucket}" to ${outRoot}`);
  })
  .catch((err) => {
    console.error("[backup:storage] Failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
