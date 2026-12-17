/**
 * Permission keys. Must stay in sync with the `public.permissions` seed
 * in supabase/migrations. Used for UI gating only — the database (RLS)
 * remains the source of truth for authorization.
 */
export const PERMISSIONS = {
  DASHBOARD_VIEW: "dashboard.view",
  SETTINGS_MANAGE: "settings.manage",
  BRANCHES_MANAGE: "branches.manage",
  ROLES_MANAGE: "roles.manage",
  MEMBERS_MANAGE: "members.manage",
  POS_ACCESS: "pos.access",
  PRODUCTS_VIEW: "products.view",
  PRODUCTS_MANAGE: "products.manage",
  INVENTORY_MANAGE: "inventory.manage",
  INVENTORY_VIEW: "inventory.view",
  INVENTORY_ADJUST: "inventory.adjust",
  INVENTORY_TRANSFER: "inventory.transfer",
  CUSTOMERS_VIEW: "customers.view",
  CUSTOMERS_MANAGE: "customers.manage",
  REPORTS_VIEW: "reports.view",
  FNB_MANAGE: "fnb.manage",
  FNB_ORDERS_VIEW: "fnb.orders_view",
  FNB_ORDERS_MANAGE: "fnb.orders_manage",
  FNB_KITCHEN_VIEW: "fnb.kitchen_view",
  RETAIL_MANAGE: "retail.manage",
  GROCERY_MANAGE: "grocery.manage",
  LAUNDRY_MANAGE: "laundry.manage",
  APPOINTMENTS_VIEW: "appointments.view",
  APPOINTMENTS_MANAGE: "appointments.manage",
  AUTOMOTIVE_MANAGE: "automotive.manage",
  WHOLESALE_MANAGE: "wholesale.manage",
  FINANCE_VIEW: "finance.view",
  FINANCE_INCOME_MANAGE: "finance.income_manage",
  FINANCE_EXPENSES_MANAGE: "finance.expenses_manage",
  FINANCE_REPORTS_VIEW: "finance.reports_view",
  SUPPLIERS_VIEW: "suppliers.view",
  SUPPLIERS_MANAGE: "suppliers.manage",
  PURCHASES_VIEW: "purchases.view",
  PURCHASES_MANAGE: "purchases.manage",
  PURCHASES_APPROVE: "purchases.approve",
  PURCHASES_RECEIVE: "purchases.receive",
  ANALYTICS_VIEW: "analytics.view",
  ANALYTICS_SALES_VIEW: "analytics.sales_view",
  ANALYTICS_PRODUCTS_VIEW: "analytics.products_view",
  ANALYTICS_INVENTORY_VIEW: "analytics.inventory_view",
  ANALYTICS_FINANCIAL_VIEW: "analytics.financial_view",
  ANALYTICS_CUSTOMERS_VIEW: "analytics.customers_view",
  ANALYTICS_BRANCHES_VIEW: "analytics.branches_view",
  ANALYTICS_EXPORT: "analytics.export",
  AI_USE: "ai.use",
  AI_INSIGHTS_VIEW: "ai.insights_view",
  SUBSCRIPTION_VIEW: "subscription.view",
  SUBSCRIPTION_MANAGE: "subscription.manage",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

/** Keys of system roles created by `public.create_business()`. */
export const SYSTEM_ROLES = ["owner", "admin", "manager", "cashier"] as const;
export type SystemRoleKey = (typeof SYSTEM_ROLES)[number];
