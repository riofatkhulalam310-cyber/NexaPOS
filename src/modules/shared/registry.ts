import {
  Barcode,
  Car,
  ChefHat,
  Layers,
  Scale,
  Scissors,
  Shirt,
  Sliders,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";

import type { NavItem, NavSection } from "@/config/navigation";
import { PERMISSIONS } from "@/config/permissions";
import type { BusinessType } from "@/types/database";

export type VerticalModuleConfig = {
  businessType: BusinessType;
  sectionLabel: string;
  description: string;
  navItems: NavItem[];
};

/**
 * Central Universal Business Vertical Module Registry.
 * Determines which operational modules are active for each `business_type`.
 * Never relies on frontend-only hiding — paired with server-side `requireVerticalAccess`.
 */
export const VERTICAL_MODULE_REGISTRY: Record<BusinessType, VerticalModuleConfig> = {
  food_beverage: {
    businessType: "food_beverage",
    sectionLabel: "Food & Beverage",
    description: "Tables, dine-in & QR orders, and Kitchen Display System",
    navItems: [
      {
        id: "fnb-hub",
        title: "Tables & Orders",
        href: "/dashboard/fnb",
        icon: UtensilsCrossed,
        permission: PERMISSIONS.FNB_ORDERS_VIEW,
      },
      {
        id: "fnb-kitchen",
        title: "Kitchen Display",
        href: "/dashboard/fnb/kitchen",
        icon: ChefHat,
        permission: PERMISSIONS.FNB_KITCHEN_VIEW,
      },
    ],
  },
  retail: {
    businessType: "retail",
    sectionLabel: "Retail Store",
    description: "Product variants, sizes/colors, and barcode lookup",
    navItems: [
      {
        id: "retail-variants",
        title: "Variants & Barcode",
        href: "/dashboard/retail",
        icon: Barcode,
        permission: PERMISSIONS.RETAIL_MANAGE,
      },
    ],
  },
  grocery: {
    businessType: "grocery",
    sectionLabel: "Grocery",
    description: "Multi-unit conversions, weighable items, and bulk prices",
    navItems: [
      {
        id: "grocery-units",
        title: "Units & Conversion",
        href: "/dashboard/grocery",
        icon: Scale,
        permission: PERMISSIONS.GROCERY_MANAGE,
      },
    ],
  },
  laundry: {
    businessType: "laundry",
    sectionLabel: "Laundry",
    description: "Weight-based orders, wash-dry-iron workflow, and tracking",
    navItems: [
      {
        id: "laundry-orders",
        title: "Laundry Orders",
        href: "/dashboard/laundry",
        icon: Shirt,
        permission: PERMISSIONS.LAUNDRY_MANAGE,
      },
    ],
  },
  barbershop: {
    businessType: "barbershop",
    sectionLabel: "Barbershop",
    description: "Barber schedules, services, and conflict-free appointments",
    navItems: [
      {
        id: "barbershop-appointments",
        title: "Appointments",
        href: "/dashboard/barbershop",
        icon: Scissors,
        permission: PERMISSIONS.APPOINTMENTS_VIEW,
      },
    ],
  },
  salon: {
    businessType: "salon",
    sectionLabel: "Salon",
    description: "Stylist bookings, treatments, and service packages",
    navItems: [
      {
        id: "salon-appointments",
        title: "Appointments",
        href: "/dashboard/salon",
        icon: Sparkles,
        permission: PERMISSIONS.APPOINTMENTS_VIEW,
      },
    ],
  },
  automotive: {
    businessType: "automotive",
    sectionLabel: "Automotive",
    description: "Customer vehicles, service orders, spare parts, and mechanics",
    navItems: [
      {
        id: "automotive-service",
        title: "Service Orders",
        href: "/dashboard/automotive",
        icon: Car,
        permission: PERMISSIONS.AUTOMOTIVE_MANAGE,
      },
    ],
  },
  wholesale: {
    businessType: "wholesale",
    sectionLabel: "Wholesale",
    description: "Tiered minimum-quantity pricing and wholesale packages",
    navItems: [
      {
        id: "wholesale-tiers",
        title: "Price Tiers",
        href: "/dashboard/wholesale",
        icon: Layers,
        permission: PERMISSIONS.WHOLESALE_MANAGE,
      },
    ],
  },
  other: {
    businessType: "other",
    sectionLabel: "Custom Modules",
    description: "Flexible custom services and business module settings",
    navItems: [
      {
        id: "other-modules",
        title: "Module Config",
        href: "/dashboard/other",
        icon: Sliders,
        permission: PERMISSIONS.SETTINGS_MANAGE,
      },
    ],
  },
};

export function getVerticalNavSection(businessType: BusinessType): NavSection | null {
  const cfg = VERTICAL_MODULE_REGISTRY[businessType];
  if (!cfg || cfg.navItems.length === 0) return null;
  return {
    label: cfg.sectionLabel,
    items: cfg.navItems,
  };
}
