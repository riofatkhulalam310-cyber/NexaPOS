import type { Metadata } from "next";

import { FadeIn } from "@/components/layout/fade-in";
import { PageHeader } from "@/components/layout/page-header";
import { getCategoryProfile } from "@/config/business-categories";
import { PERMISSIONS } from "@/config/permissions";
import { ProductManager } from "@/features/products/components/product-manager";
import { listBusinessProducts } from "@/services/pos.service";
import { requireBusinessContext } from "@/services/tenant.service";

export const metadata: Metadata = { title: "Products" };

export default async function ProductsPage() {
  const { tenant } = await requireBusinessContext();
  const products = await listBusinessProducts(tenant.business.id);
  const category = getCategoryProfile(tenant.business.business_type);
  const canManage = tenant.permissions.includes(PERMISSIONS.PRODUCTS_MANAGE);

  return (
    <div className="space-y-6">
      <FadeIn>
        <PageHeader
          title="Product Catalog"
          description={`Kelola daftar ${category.catalogTerm.toLowerCase()} untuk ${tenant.business.name}.`}
        />
      </FadeIn>

      <FadeIn delay={0.05}>
        <ProductManager
          products={products}
          currency={tenant.business.currency}
          catalogTerm={category.catalogTerm}
          canManage={canManage}
        />
      </FadeIn>
    </div>
  );
}
