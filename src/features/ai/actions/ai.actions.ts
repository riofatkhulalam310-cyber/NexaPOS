"use server";

import { revalidatePath } from "next/cache";

import { PERMISSIONS } from "@/config/permissions";
import { createClient } from "@/lib/supabase/server";
import { requireBusinessContext } from "@/services/tenant.service";

export async function deleteAiConversationAction(
  conversationId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { user, tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.AI_USE)) {
    return { ok: false, error: "Akses AI tidak diizinkan." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("ai_conversations")
    .delete()
    .eq("id", conversationId)
    .eq("business_id", tenant.business.id)
    .eq("user_id", user.id);

  if (error) return { ok: false, error: "Gagal menghapus percakapan." };

  revalidatePath("/dashboard/ai-assistant");
  return { ok: true };
}
