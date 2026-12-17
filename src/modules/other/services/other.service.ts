import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

export type ModuleSettingRow = Tables<"business_module_settings">;
export type CustomServiceRow = Tables<"business_services">;

export async function getOtherWorkspaceData(businessId: string): Promise<{
  moduleSettings: ModuleSettingRow[];
  services: CustomServiceRow[];
}> {
  const supabase = await createClient();
  const [{ data: settingsData }, { data: svcData }] = await Promise.all([
    supabase
      .from("business_module_settings")
      .select("*")
      .eq("business_id", businessId)
      .order("module_key", { ascending: true }),
    supabase
      .from("business_services")
      .select("*")
      .eq("business_id", businessId)
      .order("name", { ascending: true }),
  ]);

  return {
    moduleSettings: settingsData ?? [],
    services: (svcData ?? []).map((s) => ({ ...s, price: Number(s.price) })),
  };
}
