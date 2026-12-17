import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { PERMISSIONS } from "@/config/permissions";
import {
  buildGroundedFactualReply,
  fetchTenantKnowledgeContext,
  planBusinessQuery,
  runBusinessQueryTools,
} from "@/features/ai/engine/query-engine";
import {
  generateAiBusinessReply,
  getAiProviderStatus,
} from "@/features/ai/providers/ai-provider";
import { checkBusinessEntitlement } from "@/features/subscription/services/subscription.service";
import { createClient } from "@/lib/supabase/server";
import { requireBusinessContext } from "@/services/tenant.service";

const MAX_MESSAGE_LENGTH = 1500;

const chatRequestSchema = z.object({
  conversationId: z.string().uuid().optional().nullable(),
  message: z
    .string()
    .trim()
    .min(1, "Pertanyaan tidak boleh kosong")
    .max(MAX_MESSAGE_LENGTH, `Pesan maksimal ${MAX_MESSAGE_LENGTH} karakter`),
});

export async function POST(request: NextRequest) {
  const startedAt = Date.now();
  const { user, tenant } = await requireBusinessContext();

  if (!tenant.permissions.includes(PERMISSIONS.AI_USE)) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin (ai.use) untuk menggunakan AI Business Assistant." },
      { status: 403 },
    );
  }

  // Server-side SaaS subscription entitlement & monthly AI quota enforcement
  const [aiAccess, aiQuota] = await Promise.all([
    checkBusinessEntitlement(tenant.business.id, "ai_assistant_access"),
    checkBusinessEntitlement(tenant.business.id, "ai_monthly_quota"),
  ]);
  if (!aiAccess.allowed) {
    return NextResponse.json({ error: aiAccess.reason }, { status: 402 });
  }
  if (!aiQuota.allowed) {
    return NextResponse.json({ error: aiQuota.reason }, { status: 402 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Permintaan tidak valid." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const businessId = tenant.business.id;
  const providerCfg = getAiProviderStatus();

  // DB-backed per-user AND per-tenant hourly rate limits
  const userRateLimit = Math.max(5, Number(process.env.AI_RATE_LIMIT_PER_HOUR || 30));
  const tenantRateLimit = Math.max(userRateLimit, Number(process.env.AI_TENANT_RATE_LIMIT_PER_HOUR || 150));
  const oneHourAgo = new Date(Date.now() - 3_600_000).toISOString();

  const [{ count: userRecentCount }, { count: tenantRecentCount }] = await Promise.all([
    supabase
      .from("ai_usage_logs")
      .select("id", { count: "exact", head: true })
      .eq("business_id", businessId)
      .eq("user_id", user.id)
      .gte("created_at", oneHourAgo),
    supabase
      .from("ai_usage_logs")
      .select("id", { count: "exact", head: true })
      .eq("business_id", businessId)
      .gte("created_at", oneHourAgo),
  ]);

  if ((userRecentCount ?? 0) >= userRateLimit || (tenantRecentCount ?? 0) >= tenantRateLimit) {
    const isTenantCap = (tenantRecentCount ?? 0) >= tenantRateLimit;
    await supabase.from("ai_usage_logs").insert({
      business_id: businessId,
      user_id: user.id,
      provider: providerCfg.provider,
      model: providerCfg.model,
      status: "rate_limited",
      error_code: isTenantCap ? "TENANT_RATE_LIMIT_EXCEEDED" : "USER_RATE_LIMIT_EXCEEDED",
      latency_ms: Date.now() - startedAt,
    });
    return NextResponse.json(
      {
        error: isTenantCap
          ? `Kuota AI bisnis (${tenantRateLimit} permintaan/jam) tercapai. Coba lagi nanti.`
          : `Batas penggunaan AI (${userRateLimit} permintaan/jam) tercapai. Coba lagi nanti.`,
      },
      { status: 429 },
    );
  }

  // Ensure or create conversation strictly owned by current user + business
  let conversationId = parsed.data.conversationId ?? null;
  if (conversationId) {
    const { data: existing } = await supabase
      .from("ai_conversations")
      .select("id")
      .eq("id", conversationId)
      .eq("business_id", businessId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!existing) {
      return NextResponse.json({ error: "Percakapan tidak ditemukan." }, { status: 404 });
    }
  } else {
    const title = parsed.data.message.slice(0, 80);
    const { data: created, error: convErr } = await supabase
      .from("ai_conversations")
      .insert({
        business_id: businessId,
        user_id: user.id,
        title,
      })
      .select("id")
      .single();
    if (convErr || !created) {
      return NextResponse.json({ error: "Gagal membuat percakapan baru." }, { status: 500 });
    }
    conversationId = created.id;
  }

  // Load limited prior context (max 6 messages)
  const { data: priorRows } = await supabase
    .from("ai_messages")
    .select("role, content")
    .eq("conversation_id", conversationId)
    .eq("business_id", businessId)
    .order("created_at", { ascending: false })
    .limit(6);

  const history = (priorRows ?? [])
    .reverse()
    .filter((m): m is { role: "user" | "assistant"; content: string } => m.role === "user" || m.role === "assistant");

  // Persist user message
  await supabase.from("ai_messages").insert({
    business_id: businessId,
    conversation_id: conversationId,
    user_id: user.id,
    role: "user",
    content: parsed.data.message,
  });

  // Plan & guard against write actions or SQL injection attempts
  const plan = planBusinessQuery(parsed.data.message);
  if (plan.isWriteAttempt || plan.isSqlInjectionAttempt) {
    const refusal =
      "Maaf, NexaPOS AI Business Assistant beroperasi dalam mode **Read-Only** dan hanya dapat membaca ringkasan bisnis Anda melalui fungsi tervalidasi. Saya tidak dapat menghapus/mengubah data, memodifikasi harga/stok, atau mengeksekusi query SQL bebas.";

    const { data: savedRefusal } = await supabase
      .from("ai_messages")
      .insert({
        business_id: businessId,
        conversation_id: conversationId,
        user_id: user.id,
        role: "assistant",
        content: refusal,
        metadata: { guarded: true, reason: plan.isSqlInjectionAttempt ? "sql_blocked" : "write_blocked" },
      })
      .select("*")
      .single();

    return NextResponse.json({
      conversationId,
      message: savedRefusal,
      providerStatus: providerCfg,
    });
  }

  // Execute ONLY allowlisted read-only business tools + tenant knowledge retrieval
  const [toolResults, knowledgeSnippets] = await Promise.all([
    runBusinessQueryTools(plan, tenant),
    fetchTenantKnowledgeContext(businessId),
  ]);

  const factualFallback = buildGroundedFactualReply(tenant, plan.range, toolResults);

  const aiReply = await generateAiBusinessReply({
    question: parsed.data.message,
    history,
    tenant,
    range: plan.range,
    toolResults,
    knowledgeSnippets,
    factualFallback,
  });

  const metadata = {
    period: { from: plan.range.from, to: plan.range.to, preset: plan.range.preset },
    tools: toolResults.map((r) => ({ tool: r.tool, status: r.status })),
    provider: aiReply.provider,
    model: aiReply.model,
  };

  const [{ data: savedAssistant }] = await Promise.all([
    supabase
      .from("ai_messages")
      .insert({
        business_id: businessId,
        conversation_id: conversationId,
        user_id: user.id,
        role: "assistant",
        content: aiReply.content,
        metadata,
      })
      .select("*")
      .single(),
    supabase.from("ai_usage_logs").insert({
      business_id: businessId,
      user_id: user.id,
      provider: aiReply.provider,
      model: aiReply.model,
      prompt_tokens: aiReply.promptTokens,
      completion_tokens: aiReply.completionTokens,
      total_tokens: aiReply.totalTokens,
      status: aiReply.status,
      error_code: aiReply.errorCode ?? null,
      latency_ms: Date.now() - startedAt,
    }),
  ]);

  return NextResponse.json({
    conversationId,
    message: savedAssistant,
    providerStatus: providerCfg,
  });
}
