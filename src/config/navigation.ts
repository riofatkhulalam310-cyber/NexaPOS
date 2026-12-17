import {
  BarChart3,
  Boxes,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  Package,
  Receipt,
  Settings,
  ShoppingCart,
  Sparkles,
  Store,
  Truck,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { PERMISSIONS, type PermissionKey } from "@/config/permissions";

export type NavItem = {
  id: string;
  title: string;
  href: string;
  icon: LucideIcon;
  /**
   * Required RBAC permission to see this module in the sidebar.
   * Omit for modules visible to every active member of the business (e.g. Overview).
   */
  permission?: PermissionKey;
  /** Module not built yet — rendered cleanly as a disabled placeholder with a badge. */
  comingSoon?: boolean;
};

export type NavSection = {
  label: string;
  items: NavItem[];
};

export const dashboardNav: NavSection[] = [
  {
    label: "Workspace",
    items: [
      { id: "overview", title: "Overview", href: "/dashboard", icon: LayoutDashboard },
      { id: "pos", title: "Point of Sale", href: "/dashboard/pos", icon: ShoppingCart, permission: PERMISSIONS.POS_ACCESS },
      { id: "transactions", title: "Transactions", href: "/dashboard/transactions", icon: Receipt, permission: PERMISSIONS.POS_ACCESS },
    ],
  },
  {
    label: "Catalog & Procurement",
    items: [
      { id: "products", title: "Products", href: "/dashboard/products", icon: Package, permission: PERMISSIONS.PRODUCTS_VIEW },
      { id: "inventory", title: "Inventory", href: "/dashboard/inventory", icon: Boxes, permission: PERMISSIONS.INVENTORY_VIEW },
      { id: "suppliers", title: "Suppliers", href: "/dashboard/suppliers", icon: Truck, permission: PERMISSIONS.SUPPLIERS_VIEW },
      { id: "purchases", title: "Purchase Orders", href: "/dashboard/purchases", icon: ClipboardList, permission: PERMISSIONS.PURCHASES_VIEW },
    ],
  },
  {
    label: "People & Finance",
    items: [
      { id: "customers", title: "Customers", href: "/dashboard/customers", icon: Users, permission: PERMISSIONS.CUSTOMERS_VIEW },
      { id: "employees", title: "Employees", href: "/dashboard/employees", icon: UserCog, permission: PERMISSIONS.MEMBERS_MANAGE },
      { id: "finance", title: "Finance", href: "/dashboard/finance", icon: Wallet, permission: PERMISSIONS.FINANCE_VIEW },
      { id: "analytics", title: "Analytics", href: "/dashboard/analytics", icon: BarChart3, permission: PERMISSIONS.ANALYTICS_VIEW },
      { id: "ai-assistant", title: "AI Assistant", href: "/dashboard/ai-assistant", icon: Sparkles, permission: PERMISSIONS.AI_USE },
    ],
  },
  {
    label: "System",
    items: [
      { id: "branches", title: "Branches", href: "/dashboard/branches", icon: Store, permission: PERMISSIONS.BRANCHES_MANAGE },
      { id: "subscription", title: "Subscription", href: "/dashboard/subscription", icon: CreditCard, permission: PERMISSIONS.SUBSCRIPTION_VIEW },
      { id: "settings", title: "Settings", href: "/dashboard/settings", icon: Settings, permission: PERMISSIONS.SETTINGS_MANAGE },
    ],
  },
];

/**
 * Filters navigation sections by the authenticated user's verified database permissions.
 * Empty sections after filtering are automatically omitted.
 */
export function filterNavByPermissions(
  sections: readonly NavSection[],
  permissions: readonly string[],
): NavSection[] {
  return sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => !item.permission || permissions.includes(item.permission)),
    }))
    .filter((section) => section.items.length > 0);
}
