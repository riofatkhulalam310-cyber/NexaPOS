import "server-only";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

export type PlanWithFeatures = Tables<"subscription_plans"> & {
  features: Tables<"plan_features">[];
};

export type EntitlementFeatureKey =
  | "max_branches"
  | "max_employees"
  | "max_products"
  | "max_monthly_transactions"
  | "analytics_access"
  | "ai_assistant_access"
  | "ai_monthly_quota"
  | "report_export"
  | "advanced_inventory"
  | "procurement_access"
  | "multi_branch_analytics";

export type UsageMetricSnapshot = {
  branches: number;
  employees: number;
  products: number;
  monthlyTransactions: number;
  monthlyAiRequests: number;
};

export type BusinessSubscriptionSummary = {
  subscription: Tables<"business_subscriptions"> | null;
  plan: PlanWithFeatures | null;
  pendingPlan: Tables<"subscription_plans"> | null;
  trialDaysRemaining: number | null;
  isOperationalAccessAllowed: boolean;
  entitlements: Record<string, { is_enabled: boolean; limit_value: number | null; description: string }>;
  usage: UsageMetricSnapshot;
  payments: (Tables<"payment_transactions"> & { plan_name: string })[];
};

export async function listPublicSubscriptionPlans(): Promise<PlanWithFeatures[]> {
  const supabase = await createClient();
  const [{ data: plans }, { data: features }] = await Promise.all([
    supabase
      .from("subscription_plans")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    supabase.from("plan_features").select("*").order("feature_key", { ascending: true }),
  ]);

  const featByPlan = new Map<string, Tables<"plan_features">[]>();
  for (const f of features ?? []) {
    const arr = featByPlan.get(f.plan_id) ?? [];
    arr.push(f);
    featByPlan.set(f.plan_id, arr);
  }

  return (plans ?? []).map((p) => ({
    ...p,
    features: featByPlan.get(p.id) ?? [],
  }));
}

export async function getBusinessSubscriptionSummary(
  businessId: string,
): Promise<BusinessSubscriptionSummary> {
  const supabase = await createClient();

  // Reconcile lifecycle transitions (trial -> expired, active -> past_due -> expired)
  await supabase.rpc("reconcile_business_subscription_status", {
    p_business_id: businessId,
  });

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const monthStartIso = monthStart.toISOString();

  const [subRes, plans, payRes, brCount, empCount, prodCount, txCount, aiCount] =
    await Promise.all([
      supabase
        .from("business_subscriptions")
        .select("*")
        .eq("business_id", businessId)
        .maybeSingle(),
      listPublicSubscriptionPlans(),
      supabase
        .from("payment_transactions")
        .select("*")
        .eq("business_id", businessId)
        .order("created_at", { ascending: false })
        .limit(25),
      supabase
        .from("branches")
        .select("id", { count: "exact", head: true })
        .eq("business_id", businessId)
        .eq("is_active", true),
      supabase
        .from("business_members")
        .select("id", { count: "exact", head: true })
        .eq("business_id", businessId)
        .eq("status", "active"),
      supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("business_id", businessId)
        .eq("is_active", true),
      supabase
        .from("transactions")
        .select("id", { count: "exact", head: true })
        .eq("business_id", businessId)
        .gte("created_at", monthStartIso),
      supabase
        .from("ai_usage_logs")
        .select("id", { count: "exact", head: true })
        .eq("business_id", businessId)
        .in("status", ["success", "unconfigured"])
        .gte("created_at", monthStartIso),
    ]);

  const sub = subRes.data ?? null;
  const planMap = new Map(plans.map((p) => [p.id, p]));
  const activePlan = sub ? (planMap.get(sub.plan_id) ?? null) : null;
  const pendingPlan = sub?.pending_plan_id ? (planMap.get(sub.pending_plan_id) ?? null) : null;

  const entitlements: Record<
    string,
    { is_enabled: boolean; limit_value: number | null; description: string }
  > = {};
  for (const f of activePlan?.features ?? []) {
    entitlements[f.feature_key] = {
      is_enabled: f.is_enabled,
      limit_value: f.limit_value,
      description: f.description,
    };
  }

  let trialDaysRemaining: number | null = null;
  if (sub?.status === "trialing" && sub.trial_ends_at) {
    const diffMs = new Date(sub.trial_ends_at).getTime() - Date.now();
    trialDaysRemaining = Math.max(0, Math.ceil(diffMs / 86_400_000));
  }

  // Operational access policy: allowed in trialing, active, and grace period (past_due);
  // blocked for premium features when expired or cancelled (tenant data is NEVER deleted).
  const isOperationalAccessAllowed = sub
    ? ["trialing", "active", "past_due"].includes(sub.status)
    : false;

  const payments = (payRes.data ?? []).map((tx) => ({
    ...tx,
    plan_name: planMap.get(tx.plan_id)?.name ?? "Subscription",
  }));

  return {
    subscription: sub,
    plan: activePlan,
    pendingPlan,
    trialDaysRemaining,
    isOperationalAccessAllowed,
    entitlements,
    usage: {
      branches: brCount.count ?? 0,
      employees: empCount.count ?? 0,
      products: prodCount.count ?? 0,
      monthlyTransactions: txCount.count ?? 0,
      monthlyAiRequests: aiCount.count ?? 0,
    },
    payments,
  };
}

export type EntitlementCheckResult =
  | { allowed: true; planKey: string; limit: number | null; used?: number }
  | { allowed: false; reason: string; planKey: string };

/**
 * Server-side feature entitlement & quota guard.
 * Always validates against reconciled database subscription status and plan_features.
 */
export async function checkBusinessEntitlement(
  businessId: string,
  featureKey: EntitlementFeatureKey,
): Promise<EntitlementCheckResult> {
  const summary = await getBusinessSubscriptionSummary(businessId);
  const planKey = summary.plan?.key ?? "none";

  if (!summary.subscription || !summary.isOperationalAccessAllowed) {
    return {
      allowed: false,
      planKey,
      reason:
        "Langganan bisnis Anda telah berakhir atau dibatalkan. Data bisnis tetap aman; silakan perbarui paket di menu Subscription untuk melanjutkan fitur ini.",
    };
  }

  const rule = summary.entitlements[featureKey];
  if (!rule || !rule.is_enabled) {
    return {
      allowed: false,
      planKey,
      reason: `Fitur ini tidak termasuk dalam paket ${summary.plan?.name ?? "aktif"}. Silakan upgrade paket di menu Subscription.`,
    };
  }

  if (rule.limit_value !== null) {
    const usageMap: Partial<Record<EntitlementFeatureKey, number>> = {
      max_branches: summary.usage.branches,
      max_employees: summary.usage.employees,
      max_products: summary.usage.products,
      max_monthly_transactions: summary.usage.monthlyTransactions,
      ai_monthly_quota: summary.usage.monthlyAiRequests,
    };
    const used = usageMap[featureKey];
    if (used !== undefined && used >= rule.limit_value) {
      return {
        allowed: false,
        planKey,
        reason: `Batas kuota paket ${summary.plan?.name ?? ""} untuk ${featureKey} (${used}/${rule.limit_value}) telah tercapai. Silakan upgrade paket Anda.`,
      };
    }
    return { allowed: true, planKey, limit: rule.limit_value, used };
  }

  return { allowed: true, planKey, limit: null };
}

/**
 * Strict server-side Platform Administrator verification.
 * Reads directly from `public.platform_admins` (NEVER trusts email or client input).
 */
export async function requirePlatformAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/platform-admin/subscriptions");
  }

  const { data: adminRow } = await supabase
    .from("platform_admins")
    .select("*")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (!adminRow) {
    redirect("/dashboard?notice=platform_admin_only");
  }

  return { user, admin: adminRow };
}

export async function getPlatformAdminBillingOverview() {
  const supabase = await createClient();
  const [plans, subsRes, bizRes, payRes, whRes] = await Promise.all([
    listPublicSubscriptionPlans(),
    supabase
      .from("business_subscriptions")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(100),
    supabase.from("businesses").select("id, name, slug, business_type"),
    supabase
      .from("payment_transactions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("payment_webhook_events")
      .select("*")
      .order("received_at", { ascending: false })
      .limit(50),
  ]);

  const planMap = new Map(plans.map((p) => [p.id, p]));
  const bizMap = new Map((bizRes.data ?? []).map((b) => [b.id, b]));
  const subs = (subsRes.data ?? []).map((s) => ({
    ...s,
    business_name: bizMap.get(s.business_id)?.name ?? s.business_id,
    business_type: bizMap.get(s.business_id)?.business_type ?? "other",
    plan_name: planMap.get(s.plan_id)?.name ?? "Unknown",
    plan_key: planMap.get(s.plan_id)?.key ?? "unknown",
  }));

  const stats = {
    totalTenants: subs.length,
    trialing: subs.filter((s) => s.status === "trialing").length,
    active: subs.filter((s) => s.status === "active").length,
    pastDue: subs.filter((s) => s.status === "past_due").length,
    expiredOrCancelled: subs.filter((s) => s.status === "expired" || s.status === "cancelled").length,
    totalSettledIdr: (payRes.data ?? [])
      .filter((p) => p.status === "settlement" || p.status === "capture")
      .reduce((acc, p) => acc + Number(p.amount_idr), 0),
  };

  return {
    plans,
    subscriptions: subs,
    payments: (payRes.data ?? []).map((p) => ({
      ...p,
      business_name: bizMap.get(p.business_id)?.name ?? p.business_id,
      plan_name: planMap.get(p.plan_id)?.name ?? "Plan",
    })),
    webhooks: whRes.data ?? [],
    stats,
  };
}
