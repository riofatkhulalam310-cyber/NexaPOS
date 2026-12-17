import {
  Car,
  Coffee,
  Package,
  Scissors,
  ShoppingBasket,
  Shirt,
  Sparkles,
  Store,
  Warehouse,
  type LucideIcon,
} from "lucide-react";

import type { BusinessType } from "@/types/database";

export type BusinessTypeOption = {
  value: BusinessType;
  label: string;
  icon: LucideIcon;
};

/** Supported business verticals. Must stay in sync with the `business_type` enum. */
export const BUSINESS_TYPES: readonly BusinessTypeOption[] = [
  { value: "food_beverage", label: "Food & Beverage", icon: Coffee },
  { value: "retail", label: "Retail", icon: Store },
  { value: "grocery", label: "Grocery", icon: ShoppingBasket },
  { value: "laundry", label: "Laundry", icon: Shirt },
  { value: "barbershop", label: "Barbershop", icon: Scissors },
  { value: "salon", label: "Salon", icon: Sparkles },
  { value: "automotive", label: "Automotive", icon: Car },
  { value: "wholesale", label: "Wholesale", icon: Warehouse },
  { value: "other", label: "Other Businesses", icon: Package },
] as const;
