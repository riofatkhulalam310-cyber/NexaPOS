import type { Metadata } from "next";

import { FadeIn } from "@/components/layout/fade-in";
import { PageHeader } from "@/components/layout/page-header";
import { TransactionHistory } from "@/features/transactions/components/transaction-history";
import { listBusinessTransactions } from "@/services/pos.service";
import { requireBusinessContext } from "@/services/tenant.service";

export const metadata: Metadata = { title: "Transactions" };

export default async function TransactionsPage() {
  const { tenant } = await requireBusinessContext();
  const transactions = await listBusinessTransactions(tenant.business.id, {
    branchId: tenant.branch?.id ?? null,
    limit: 100,
  });

  return (
    <div className="space-y-6">
      <FadeIn>
        <PageHeader
          title="Transaction History"
          description={`Riwayat penjualan untuk ${tenant.business.name}${tenant.branch ? ` · ${tenant.branch.name}` : ""}.`}
        />
      </FadeIn>

      <FadeIn delay={0.05}>
        <TransactionHistory
          transactions={transactions}
          businessName={tenant.business.name}
          businessAddress={tenant.business.address}
          currency={tenant.business.currency}
        />
      </FadeIn>
    </div>
  );
}
