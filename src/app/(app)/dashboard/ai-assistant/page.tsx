import { redirect } from "next/navigation";

import { PERMISSIONS } from "@/config/permissions";
import { AiChatWorkspace } from "@/features/ai/components/ai-chat-workspace";
import { getAiProviderStatus } from "@/features/ai/providers/ai-provider";
import {
  listConversationMessages,
  listUserConversations,
} from "@/features/ai/services/ai.service";
import { requireBusinessContext } from "@/services/tenant.service";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ c?: string }>;
};

export default async function AiAssistantPage({ searchParams }: Props) {
  const { user, tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.AI_USE)) {
    redirect("/dashboard?notice=insufficient_permission");
  }

  const sp = await searchParams;
  const conversations = await listUserConversations(tenant.business.id, user.id);
  const selectedId =
    sp.c && conversations.some((c) => c.id === sp.c) ? sp.c : null;
  const messages = selectedId
    ? await listConversationMessages(tenant.business.id, selectedId)
    : [];

  return (
    <AiChatWorkspace
      key={selectedId ?? "new"}
      businessName={tenant.business.name}
      businessType={tenant.business.business_type}
      branchName={tenant.branch?.name ?? "Semua Cabang"}
      roleName={tenant.role.name}
      conversations={conversations}
      initialConversationId={selectedId}
      initialMessages={messages}
      providerStatus={getAiProviderStatus()}
    />
  );
}
