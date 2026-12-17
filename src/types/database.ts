/**
 * Database types for the NexaPOS Supabase schema.
 *
 * Mirrors:
 *   - supabase/migrations/20261216000000_multi_tenant_foundation.sql
 *   - supabase/migrations/20261216000001_auth_onboarding_schema.sql
 *
 * Once your Supabase project is linked, you may regenerate with:
 *   npx supabase gen types typescript --project-id <ref> --schema public > src/types/database.ts
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Timestamps = { created_at: string; updated_at: string };

export type BusinessType =
  | "food_beverage"
  | "retail"
  | "grocery"
  | "laundry"
  | "barbershop"
  | "salon"
  | "automotive"
  | "wholesale"
  | "other";

export type MemberStatus = "invited" | "active" | "suspended";
export type PaymentMethod = "cash" | "manual_transfer" | "qris_manual" | "card_manual";
export type PaymentStatus = "paid" | "pending" | "voided";
export type StockMovementType =
  | "opening"
  | "purchase"
  | "sale"
  | "adjustment_in"
  | "adjustment_out"
  | "transfer_in"
  | "transfer_out"
  | "return_in";
export type StockTransferStatus = "pending" | "completed" | "cancelled";
export type AppointmentStatus = "pending" | "confirmed" | "in_progress" | "completed" | "cancelled" | "no_show";
export type FnbTableStatus = "available" | "occupied" | "reserved" | "cleaning";
export type CustomerType = "regular" | "vip" | "wholesale";
export type FinanceCategoryType = "income" | "expense";
export type FinancialTxType = "income" | "expense";
export type PurchaseOrderStatus =
  | "draft"
  | "pending"
  | "approved"
  | "ordered"
  | "partially_received"
  | "received"
  | "cancelled";
export type SubscriptionStatus = "trialing" | "active" | "pending" | "past_due" | "cancelled" | "expired";
export type SubscriptionBillingCycle = "trial" | "monthly" | "yearly";
export type PaymentTxStatus = "pending" | "settlement" | "capture" | "deny" | "cancel" | "expire" | "failure" | "refund";

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string | null;
          email: string | null;
          avatar_url: string | null;
          phone: string | null;
        } & Timestamps;
        Insert: {
          id: string;
          full_name?: string | null;
          email?: string | null;
          avatar_url?: string | null;
          phone?: string | null;
        };
        Update: {
          full_name?: string | null;
          email?: string | null;
          avatar_url?: string | null;
          phone?: string | null;
        };
        Relationships: [];
      };
      businesses: {
        Row: {
          id: string;
          name: string;
          slug: string;
          business_type: BusinessType;
          email: string | null;
          phone: string | null;
          address: string | null;
          owner_id: string;
          currency: string;
          timezone: string;
          logo_url: string | null;
        } & Timestamps;
        Insert: {
          id?: string;
          name: string;
          slug: string;
          business_type?: BusinessType;
          email?: string | null;
          phone?: string | null;
          address?: string | null;
          owner_id: string;
          currency?: string;
          timezone?: string;
          logo_url?: string | null;
        };
        Update: {
          name?: string;
          slug?: string;
          business_type?: BusinessType;
          email?: string | null;
          phone?: string | null;
          address?: string | null;
          currency?: string;
          timezone?: string;
          logo_url?: string | null;
        };
        Relationships: [];
      };
      business_settings: {
        Row: {
          id: string;
          business_id: string;
          settings: Json;
        } & Timestamps;
        Insert: {
          id?: string;
          business_id: string;
          settings?: Json;
        };
        Update: {
          settings?: Json;
        };
        Relationships: [
          {
            foreignKeyName: "business_settings_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: true;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      branches: {
        Row: {
          id: string;
          business_id: string;
          name: string;
          code: string | null;
          address: string | null;
          phone: string | null;
          is_active: boolean;
          is_main: boolean;
        } & Timestamps;
        Insert: {
          id?: string;
          business_id: string;
          name: string;
          code?: string | null;
          address?: string | null;
          phone?: string | null;
          is_active?: boolean;
          is_main?: boolean;
        };
        Update: {
          name?: string;
          code?: string | null;
          address?: string | null;
          phone?: string | null;
          is_active?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "branches_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      permissions: {
        Row: { key: string; module: string; description: string | null };
        Insert: { key: string; module: string; description?: string | null };
        Update: { module?: string; description?: string | null };
        Relationships: [];
      };
      roles: {
        Row: {
          id: string;
          business_id: string;
          key: string;
          name: string;
          description: string | null;
          is_system: boolean;
        } & Timestamps;
        Insert: {
          id?: string;
          business_id: string;
          key: string;
          name: string;
          description?: string | null;
          is_system?: boolean;
        };
        Update: { name?: string; description?: string | null };
        Relationships: [
          {
            foreignKeyName: "roles_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      role_permissions: {
        Row: { role_id: string; permission_key: string };
        Insert: { role_id: string; permission_key: string };
        Update: { role_id?: string; permission_key?: string };
        Relationships: [
          {
            foreignKeyName: "role_permissions_role_id_fkey";
            columns: ["role_id"];
            isOneToOne: false;
            referencedRelation: "roles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "role_permissions_permission_key_fkey";
            columns: ["permission_key"];
            isOneToOne: false;
            referencedRelation: "permissions";
            referencedColumns: ["key"];
          },
        ];
      };
      business_members: {
        Row: {
          id: string;
          business_id: string;
          user_id: string;
          role_id: string;
          role: string;
          status: MemberStatus;
        } & Timestamps;
        Insert: {
          id?: string;
          business_id: string;
          user_id: string;
          role_id: string;
          role?: string;
          status?: MemberStatus;
        };
        Update: { role_id?: string; status?: MemberStatus };
        Relationships: [
          {
            foreignKeyName: "business_members_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "business_members_business_id_role_id_fkey";
            columns: ["business_id", "role_id"];
            isOneToOne: false;
            referencedRelation: "roles";
            referencedColumns: ["business_id", "id"];
          },
        ];
      };
      member_branches: {
        Row: { business_id: string; member_id: string; branch_id: string };
        Insert: { business_id: string; member_id: string; branch_id: string };
        Update: { branch_id?: string };
        Relationships: [
          {
            foreignKeyName: "member_branches_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
        ];
      };
      products: {
        Row: {
          id: string;
          business_id: string;
          name: string;
          sku: string | null;
          barcode: string | null;
          category: string;
          selling_price: number;
          image_url: string | null;
          is_active: boolean;
          metadata: Json;
        } & Timestamps;
        Insert: {
          id?: string;
          business_id: string;
          name: string;
          sku?: string | null;
          barcode?: string | null;
          category?: string;
          selling_price: number;
          image_url?: string | null;
          is_active?: boolean;
          metadata?: Json;
        };
        Update: {
          name?: string;
          sku?: string | null;
          barcode?: string | null;
          category?: string;
          selling_price?: number;
          image_url?: string | null;
          is_active?: boolean;
          metadata?: Json;
        };
        Relationships: [
          {
            foreignKeyName: "products_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      transactions: {
        Row: {
          id: string;
          business_id: string;
          branch_id: string;
          cashier_id: string;
          cashier_name_snapshot: string;
          transaction_number: string;
          idempotency_key: string;
          subtotal: number;
          discount_amount: number;
          grand_total: number;
          amount_tendered: number | null;
          change_amount: number | null;
          payment_method: PaymentMethod;
          payment_status: PaymentStatus;
          notes: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          branch_id: string;
          cashier_id: string;
          cashier_name_snapshot: string;
          transaction_number: string;
          idempotency_key: string;
          subtotal: number;
          discount_amount?: number;
          grand_total: number;
          amount_tendered?: number | null;
          change_amount?: number | null;
          payment_method?: PaymentMethod;
          payment_status?: PaymentStatus;
          notes?: string | null;
          metadata?: Json;
        };
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "transactions_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
        ];
      };
      transaction_items: {
        Row: {
          id: string;
          business_id: string;
          transaction_id: string;
          product_id: string | null;
          product_name_snapshot: string;
          price_snapshot: number;
          quantity: number;
          subtotal: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          transaction_id: string;
          product_id?: string | null;
          product_name_snapshot: string;
          price_snapshot: number;
          quantity: number;
          subtotal: number;
        };
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "transaction_items_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: false;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
        ];
      };
      product_inventory: {
        Row: {
          id: string;
          business_id: string;
          branch_id: string;
          product_id: string;
          stock_quantity: number;
          minimum_stock: number;
          allow_negative_stock: boolean;
        } & Timestamps;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "product_inventory_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_inventory_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_movements: {
        Row: {
          id: string;
          business_id: string;
          branch_id: string;
          product_id: string;
          movement_type: StockMovementType;
          quantity: number;
          stock_before: number;
          stock_after: number;
          reference_type: string;
          reference_id: string | null;
          notes: string | null;
          performed_by: string;
          idempotency_key: string | null;
          created_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "stock_movements_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_transfers: {
        Row: {
          id: string;
          business_id: string;
          source_branch_id: string;
          destination_branch_id: string;
          transfer_number: string;
          status: StockTransferStatus;
          notes: string | null;
          created_by: string;
          confirmed_by: string | null;
          created_at: string;
          completed_at: string | null;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "stock_transfers_source_branch_id_fkey";
            columns: ["source_branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_transfers_destination_branch_id_fkey";
            columns: ["destination_branch_id"];
            isOneToOne: false;
            referencedRelation: "branches";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_transfer_items: {
        Row: {
          id: string;
          business_id: string;
          transfer_id: string;
          product_id: string;
          product_name_snapshot: string;
          quantity: number;
          created_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "stock_transfer_items_transfer_id_fkey";
            columns: ["transfer_id"];
            isOneToOne: false;
            referencedRelation: "stock_transfers";
            referencedColumns: ["id"];
          },
        ];
      };
      business_module_settings: {
        Row: {
          id: string;
          business_id: string;
          module_key: string;
          is_enabled: boolean;
          configuration: Json;
        } & Timestamps;
        Insert: {
          id?: string;
          business_id: string;
          module_key: string;
          is_enabled?: boolean;
          configuration?: Json;
        };
        Update: { is_enabled?: boolean; configuration?: Json };
        Relationships: [];
      };
      customers: {
        Row: {
          id: string;
          business_id: string;
          name: string;
          phone: string | null;
          email: string | null;
          customer_type: CustomerType;
          address: string | null;
          notes: string | null;
        } & Timestamps;
        Insert: {
          id?: string;
          business_id: string;
          name: string;
          phone?: string | null;
          email?: string | null;
          customer_type?: CustomerType;
          address?: string | null;
          notes?: string | null;
        };
        Update: {
          name?: string;
          phone?: string | null;
          email?: string | null;
          customer_type?: CustomerType;
          address?: string | null;
          notes?: string | null;
        };
        Relationships: [];
      };
      business_services: {
        Row: {
          id: string;
          business_id: string;
          name: string;
          description: string | null;
          duration_minutes: number | null;
          price: number;
          unit: string;
          is_active: boolean;
          metadata: Json;
        } & Timestamps;
        Insert: {
          id?: string;
          business_id: string;
          name: string;
          description?: string | null;
          duration_minutes?: number | null;
          price: number;
          unit?: string;
          is_active?: boolean;
          metadata?: Json;
        };
        Update: {
          name?: string;
          description?: string | null;
          duration_minutes?: number | null;
          price?: number;
          unit?: string;
          is_active?: boolean;
          metadata?: Json;
        };
        Relationships: [];
      };
      appointments: {
        Row: {
          id: string;
          business_id: string;
          branch_id: string;
          customer_id: string | null;
          customer_name: string;
          customer_phone: string | null;
          service_id: string;
          staff_member_id: string;
          appointment_date: string;
          start_time: string;
          end_time: string;
          status: AppointmentStatus;
          notes: string | null;
        } & Timestamps;
        Insert: {
          id?: string;
          business_id: string;
          branch_id: string;
          customer_id?: string | null;
          customer_name: string;
          customer_phone?: string | null;
          service_id: string;
          staff_member_id: string;
          appointment_date: string;
          start_time: string;
          end_time: string;
          status?: AppointmentStatus;
          notes?: string | null;
        };
        Update: {
          customer_id?: string | null;
          customer_name?: string;
          customer_phone?: string | null;
          service_id?: string;
          staff_member_id?: string;
          appointment_date?: string;
          start_time?: string;
          end_time?: string;
          status?: AppointmentStatus;
          notes?: string | null;
        };
        Relationships: [];
      };
      fnb_tables: {
        Row: {
          id: string;
          business_id: string;
          branch_id: string;
          table_number: string;
          area: string;
          capacity: number;
          status: FnbTableStatus;
          qr_token: string;
          is_active: boolean;
        } & Timestamps;
        Insert: {
          id?: string;
          business_id: string;
          branch_id: string;
          table_number: string;
          area?: string;
          capacity?: number;
          status?: FnbTableStatus;
          is_active?: boolean;
        };
        Update: {
          table_number?: string;
          area?: string;
          capacity?: number;
          status?: FnbTableStatus;
          is_active?: boolean;
        };
        Relationships: [];
      };
      business_orders: {
        Row: {
          id: string;
          business_id: string;
          branch_id: string;
          order_number: string;
          idempotency_key: string | null;
          customer_id: string | null;
          table_id: string | null;
          pos_transaction_id: string | null;
          order_type: string;
          status: string;
          subtotal: number;
          discount_amount: number;
          grand_total: number;
          notes: string | null;
          metadata: Json;
          created_by: string | null;
        } & Timestamps;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "business_orders_table_id_fkey";
            columns: ["table_id"];
            isOneToOne: false;
            referencedRelation: "fnb_tables";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "business_orders_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
        ];
      };
      business_order_items: {
        Row: {
          id: string;
          business_id: string;
          order_id: string;
          service_id: string | null;
          product_id: string | null;
          item_name_snapshot: string;
          quantity: number;
          unit_price: number;
          subtotal: number;
          metadata: Json;
          created_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "business_order_items_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "business_orders";
            referencedColumns: ["id"];
          },
        ];
      };
      business_order_status_logs: {
        Row: {
          id: string;
          business_id: string;
          order_id: string;
          from_status: string | null;
          to_status: string;
          changed_by: string | null;
          notes: string | null;
          created_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      product_variants: {
        Row: {
          id: string;
          business_id: string;
          product_id: string;
          sku: string | null;
          barcode: string | null;
          size: string | null;
          color: string | null;
          model: string | null;
          selling_price_override: number | null;
          is_active: boolean;
        } & Timestamps;
        Insert: {
          id?: string;
          business_id: string;
          product_id: string;
          sku?: string | null;
          barcode?: string | null;
          size?: string | null;
          color?: string | null;
          model?: string | null;
          selling_price_override?: number | null;
          is_active?: boolean;
        };
        Update: {
          sku?: string | null;
          barcode?: string | null;
          size?: string | null;
          color?: string | null;
          model?: string | null;
          selling_price_override?: number | null;
          is_active?: boolean;
        };
        Relationships: [];
      };
      product_units: {
        Row: {
          id: string;
          business_id: string;
          product_id: string;
          unit_name: string;
          conversion_factor: number;
          unit_price: number;
          wholesale_price: number | null;
          is_weighable: boolean;
        } & Timestamps;
        Insert: {
          id?: string;
          business_id: string;
          product_id: string;
          unit_name: string;
          conversion_factor?: number;
          unit_price: number;
          wholesale_price?: number | null;
          is_weighable?: boolean;
        };
        Update: {
          unit_name?: string;
          conversion_factor?: number;
          unit_price?: number;
          wholesale_price?: number | null;
          is_weighable?: boolean;
        };
        Relationships: [];
      };
      wholesale_price_tiers: {
        Row: {
          id: string;
          business_id: string;
          product_id: string;
          min_quantity: number;
          unit_price: number;
          customer_type: CustomerType;
          package_name: string | null;
        } & Timestamps;
        Insert: {
          id?: string;
          business_id: string;
          product_id: string;
          min_quantity: number;
          unit_price: number;
          customer_type?: CustomerType;
          package_name?: string | null;
        };
        Update: {
          min_quantity?: number;
          unit_price?: number;
          customer_type?: CustomerType;
          package_name?: string | null;
        };
        Relationships: [];
      };
      customer_vehicles: {
        Row: {
          id: string;
          business_id: string;
          customer_id: string | null;
          plate_number: string;
          brand: string;
          model: string;
          year: number | null;
          notes: string | null;
        } & Timestamps;
        Insert: {
          id?: string;
          business_id: string;
          customer_id?: string | null;
          plate_number: string;
          brand: string;
          model: string;
          year?: number | null;
          notes?: string | null;
        };
        Update: {
          customer_id?: string | null;
          plate_number?: string;
          brand?: string;
          model?: string;
          year?: number | null;
          notes?: string | null;
        };
        Relationships: [];
      };
      finance_categories: {
        Row: {
          id: string;
          business_id: string;
          name: string;
          type: FinanceCategoryType;
          color: string;
          icon: string;
          is_active: boolean;
          is_system: boolean;
        } & Timestamps;
        Insert: {
          id?: string;
          business_id: string;
          name: string;
          type: FinanceCategoryType;
          color?: string;
          icon?: string;
          is_active?: boolean;
          is_system?: boolean;
        };
        Update: {
          name?: string;
          color?: string;
          icon?: string;
          is_active?: boolean;
        };
        Relationships: [];
      };
      suppliers: {
        Row: {
          id: string;
          business_id: string;
          company_name: string;
          contact_name: string | null;
          phone: string | null;
          email: string | null;
          address: string | null;
          notes: string | null;
          is_active: boolean;
        } & Timestamps;
        Insert: {
          id?: string;
          business_id: string;
          company_name: string;
          contact_name?: string | null;
          phone?: string | null;
          email?: string | null;
          address?: string | null;
          notes?: string | null;
          is_active?: boolean;
        };
        Update: {
          company_name?: string;
          contact_name?: string | null;
          phone?: string | null;
          email?: string | null;
          address?: string | null;
          notes?: string | null;
          is_active?: boolean;
        };
        Relationships: [];
      };
      financial_transactions: {
        Row: {
          id: string;
          business_id: string;
          branch_id: string;
          category_id: string | null;
          tx_type: FinancialTxType;
          amount: number;
          tx_date: string;
          payment_method: PaymentMethod;
          reference_type: string;
          reference_id: string | null;
          supplier_id: string | null;
          notes: string | null;
          attachment_url: string | null;
          idempotency_key: string | null;
          is_voided: boolean;
          created_by: string;
        } & Timestamps;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      financial_audit_logs: {
        Row: {
          id: string;
          business_id: string;
          financial_transaction_id: string;
          action: string;
          performed_by: string;
          old_values: Json | null;
          new_values: Json | null;
          notes: string | null;
          created_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      purchase_orders: {
        Row: {
          id: string;
          business_id: string;
          branch_id: string;
          supplier_id: string;
          po_number: string;
          status: PurchaseOrderStatus;
          subtotal: number;
          discount_amount: number;
          additional_cost: number;
          grand_total: number;
          notes: string | null;
          idempotency_key: string | null;
          created_by: string;
          approved_by: string | null;
          approved_at: string | null;
          ordered_at: string | null;
          received_at: string | null;
        } & Timestamps;
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      purchase_order_items: {
        Row: {
          id: string;
          business_id: string;
          purchase_order_id: string;
          product_id: string;
          product_name_snapshot: string;
          sku_snapshot: string | null;
          quantity_ordered: number;
          quantity_received: number;
          unit_cost: number;
          subtotal: number;
          created_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      purchase_receipts: {
        Row: {
          id: string;
          business_id: string;
          branch_id: string;
          purchase_order_id: string;
          receipt_number: string;
          received_by: string;
          received_at: string;
          notes: string | null;
          idempotency_key: string;
          created_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      purchase_receipt_items: {
        Row: {
          id: string;
          business_id: string;
          receipt_id: string;
          purchase_order_item_id: string;
          product_id: string;
          quantity_received: number;
          quantity_damaged: number;
          unit_cost_snapshot: number;
          notes: string | null;
          created_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      product_cost_history: {
        Row: {
          id: string;
          business_id: string;
          branch_id: string;
          product_id: string;
          supplier_id: string | null;
          purchase_order_id: string | null;
          receipt_id: string | null;
          unit_cost: number;
          quantity: number;
          purchased_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      ai_conversations: {
        Row: {
          id: string;
          business_id: string;
          user_id: string;
          title: string;
        } & Timestamps;
        Insert: {
          id?: string;
          business_id: string;
          user_id: string;
          title: string;
        };
        Update: {
          title?: string;
        };
        Relationships: [];
      };
      ai_messages: {
        Row: {
          id: string;
          business_id: string;
          conversation_id: string;
          user_id: string;
          role: "user" | "assistant" | "system";
          content: string;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          conversation_id: string;
          user_id: string;
          role: "user" | "assistant" | "system";
          content: string;
          metadata?: Json;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      ai_usage_logs: {
        Row: {
          id: string;
          business_id: string;
          user_id: string;
          provider: string;
          model: string;
          prompt_tokens: number;
          completion_tokens: number;
          total_tokens: number;
          status: "success" | "error" | "rate_limited" | "unconfigured";
          error_code: string | null;
          latency_ms: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          business_id: string;
          user_id: string;
          provider: string;
          model: string;
          prompt_tokens?: number;
          completion_tokens?: number;
          total_tokens?: number;
          status: "success" | "error" | "rate_limited" | "unconfigured";
          error_code?: string | null;
          latency_ms?: number;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      ai_business_knowledge: {
        Row: {
          id: string;
          business_id: string;
          title: string;
          content: string;
          category: string;
          is_active: boolean;
          created_by: string;
        } & Timestamps;
        Insert: {
          id?: string;
          business_id: string;
          title: string;
          content: string;
          category?: string;
          is_active?: boolean;
          created_by: string;
        };
        Update: {
          title?: string;
          content?: string;
          category?: string;
          is_active?: boolean;
        };
        Relationships: [];
      };
      platform_admins: {
        Row: {
          user_id: string;
          role: "super_admin" | "billing_admin";
          is_active: boolean;
          notes: string | null;
          granted_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      subscription_plans: {
        Row: {
          id: string;
          key: string;
          name: string;
          tagline: string;
          monthly_price_idr: number;
          yearly_price_idr: number;
          trial_days: number;
          grace_period_days: number;
          is_custom_price: boolean;
          is_active: boolean;
          is_highlighted: boolean;
          sort_order: number;
        } & Timestamps;
        Insert: {
          id?: string;
          key: string;
          name: string;
          tagline?: string;
          monthly_price_idr?: number;
          yearly_price_idr?: number;
          trial_days?: number;
          grace_period_days?: number;
          is_custom_price?: boolean;
          is_active?: boolean;
          is_highlighted?: boolean;
          sort_order?: number;
        };
        Update: {
          name?: string;
          tagline?: string;
          monthly_price_idr?: number;
          yearly_price_idr?: number;
          trial_days?: number;
          grace_period_days?: number;
          is_custom_price?: boolean;
          is_active?: boolean;
          is_highlighted?: boolean;
          sort_order?: number;
        };
        Relationships: [];
      };
      plan_features: {
        Row: {
          id: string;
          plan_id: string;
          feature_key: string;
          is_enabled: boolean;
          limit_value: number | null;
          description: string;
        } & Timestamps;
        Insert: {
          id?: string;
          plan_id: string;
          feature_key: string;
          is_enabled?: boolean;
          limit_value?: number | null;
          description?: string;
        };
        Update: {
          is_enabled?: boolean;
          limit_value?: number | null;
          description?: string;
        };
        Relationships: [
          {
            foreignKeyName: "plan_features_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "subscription_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      business_subscriptions: {
        Row: {
          id: string;
          business_id: string;
          plan_id: string;
          billing_cycle: SubscriptionBillingCycle;
          status: SubscriptionStatus;
          current_period_start: string;
          current_period_end: string;
          trial_ends_at: string | null;
          grace_period_ends_at: string | null;
          cancel_at_period_end: boolean;
          cancelled_at: string | null;
          pending_plan_id: string | null;
          pending_billing_cycle: "monthly" | "yearly" | null;
        } & Timestamps;
        Insert: Record<string, never>;
        Update: {
          plan_id?: string;
          billing_cycle?: SubscriptionBillingCycle;
          status?: SubscriptionStatus;
          current_period_end?: string;
          cancel_at_period_end?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "business_subscriptions_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: true;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "business_subscriptions_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "subscription_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      subscription_usage: {
        Row: {
          id: string;
          business_id: string;
          period_key: string;
          metric_key: string;
          usage_count: number;
          updated_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      payment_transactions: {
        Row: {
          id: string;
          business_id: string;
          subscription_id: string;
          plan_id: string;
          billing_cycle: "monthly" | "yearly";
          order_id: string;
          idempotency_key: string;
          gateway: string;
          amount_idr: number;
          currency: string;
          status: PaymentTxStatus;
          payment_type: string | null;
          snap_token: string | null;
          snap_redirect_url: string | null;
          gateway_transaction_id: string | null;
          gateway_status_code: string | null;
          paid_at: string | null;
          expired_at: string | null;
          created_by: string;
          metadata: Json;
        } & Timestamps;
        Insert: Record<string, never>;
        Update: {
          snap_token?: string | null;
          snap_redirect_url?: string | null;
          metadata?: Json;
        };
        Relationships: [];
      };
      payment_webhook_events: {
        Row: {
          id: string;
          gateway: string;
          event_key: string;
          order_id: string;
          transaction_status: string;
          gross_amount: number | null;
          signature_valid: boolean;
          processed: boolean;
          processing_result: string | null;
          payload: Json;
          received_at: string;
          processed_at: string | null;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      subscription_reconciliation_logs: {
        Row: {
          id: string;
          triggered_by: string;
          correlation_id: string | null;
          trials_expired: number;
          moved_to_past_due: number;
          downgrades_applied: number;
          cancellations_applied: number;
          grace_expired: number;
          status: "success" | "error";
          error_message: string | null;
          executed_at: string;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      create_business: {
        Args: {
          p_name: string;
          p_slug: string;
          p_business_type?: BusinessType;
          p_email?: string | null;
          p_phone?: string | null;
          p_address?: string | null;
          p_currency?: string;
          p_timezone?: string;
          p_logo_url?: string | null;
          p_settings?: Json;
        };
        Returns: string;
      };
      create_pos_transaction: {
        Args: {
          p_business_id: string;
          p_branch_id: string;
          p_items: Json;
          p_discount_amount?: number;
          p_payment_method?: PaymentMethod;
          p_payment_status?: PaymentStatus;
          p_amount_tendered?: number | null;
          p_idempotency_key?: string | null;
          p_notes?: string | null;
          p_metadata?: Json;
        };
        Returns: string;
      };
      adjust_product_stock: {
        Args: {
          p_business_id: string;
          p_branch_id: string;
          p_product_id: string;
          p_mode: string;
          p_quantity: number;
          p_notes: string;
          p_idempotency_key: string;
          p_minimum_stock?: number | null;
          p_allow_negative_stock?: boolean | null;
        };
        Returns: string;
      };
      create_stock_transfer: {
        Args: {
          p_business_id: string;
          p_source_branch_id: string;
          p_destination_branch_id: string;
          p_items: Json;
          p_notes?: string | null;
        };
        Returns: string;
      };
      complete_stock_transfer: {
        Args: { p_business_id: string; p_transfer_id: string };
        Returns: string;
      };
      cancel_stock_transfer: {
        Args: { p_business_id: string; p_transfer_id: string };
        Returns: string;
      };
      create_business_order: {
        Args: {
          p_business_id: string;
          p_branch_id: string;
          p_order_type: string;
          p_items: Json;
          p_customer_id?: string | null;
          p_table_id?: string | null;
          p_discount_amount?: number;
          p_notes?: string | null;
          p_metadata?: Json;
          p_idempotency_key?: string | null;
        };
        Returns: string;
      };
      update_business_order_status: {
        Args: {
          p_business_id: string;
          p_order_id: string;
          p_new_status: string;
          p_notes?: string | null;
        };
        Returns: string;
      };
      get_public_qr_menu: {
        Args: { p_qr_token: string };
        Returns: Json;
      };
      submit_qr_table_order: {
        Args: {
          p_qr_token: string;
          p_items: Json;
          p_customer_name?: string | null;
          p_notes?: string | null;
          p_idempotency_key?: string | null;
        };
        Returns: Json;
      };
      resolve_wholesale_unit_price: {
        Args: {
          p_business_id: string;
          p_product_id: string;
          p_quantity: number;
          p_customer_type?: CustomerType;
        };
        Returns: number;
      };
      convert_grocery_unit_quantity: {
        Args: {
          p_business_id: string;
          p_product_id: string;
          p_unit_name: string;
          p_quantity: number;
        };
        Returns: Json;
      };
      create_financial_transaction: {
        Args: {
          p_business_id: string;
          p_branch_id: string;
          p_tx_type: FinancialTxType;
          p_amount: number;
          p_tx_date?: string;
          p_payment_method?: PaymentMethod;
          p_category_id?: string | null;
          p_supplier_id?: string | null;
          p_reference_type?: string;
          p_reference_id?: string | null;
          p_notes?: string | null;
          p_attachment_url?: string | null;
          p_idempotency_key?: string | null;
        };
        Returns: string;
      };
      void_financial_transaction: {
        Args: {
          p_business_id: string;
          p_tx_id: string;
          p_reason: string;
        };
        Returns: string;
      };
      create_purchase_order: {
        Args: {
          p_business_id: string;
          p_branch_id: string;
          p_supplier_id: string;
          p_items: Json;
          p_discount_amount?: number;
          p_additional_cost?: number;
          p_status?: PurchaseOrderStatus;
          p_notes?: string | null;
          p_idempotency_key?: string | null;
        };
        Returns: string;
      };
      approve_purchase_order: {
        Args: { p_business_id: string; p_purchase_order_id: string };
        Returns: string;
      };
      receive_purchase_order: {
        Args: {
          p_business_id: string;
          p_purchase_order_id: string;
          p_items: Json;
          p_idempotency_key: string;
          p_notes?: string | null;
        };
        Returns: string;
      };
      cancel_purchase_order: {
        Args: { p_business_id: string; p_purchase_order_id: string };
        Returns: string;
      };
      get_analytics_sales_summary: {
        Args: {
          p_business_id: string;
          p_branch_id?: string | null;
          p_from?: string;
          p_to?: string;
          p_payment_method?: PaymentMethod | null;
        };
        Returns: Json;
      };
      get_analytics_product_performance: {
        Args: {
          p_business_id: string;
          p_branch_id?: string | null;
          p_from?: string;
          p_to?: string;
        };
        Returns: Json;
      };
      get_analytics_branch_comparison: {
        Args: {
          p_business_id: string;
          p_from?: string;
          p_to?: string;
        };
        Returns: Json;
      };
      reconcile_business_subscription_status: {
        Args: { p_business_id: string };
        Returns: string;
      };
      create_subscription_payment_tx: {
        Args: {
          p_business_id: string;
          p_plan_key: string;
          p_billing_cycle: "monthly" | "yearly";
          p_idempotency_key: string;
        };
        Returns: Json;
      };
      process_midtrans_webhook_event: {
        Args: {
          p_event_key: string;
          p_order_id: string;
          p_transaction_status: string;
          p_fraud_status: string | null;
          p_gross_amount: number;
          p_payment_type: string | null;
          p_gateway_tx_id: string | null;
          p_status_code: string | null;
          p_signature_valid: boolean;
          p_payload: Json;
        };
        Returns: Json;
      };
      cancel_business_subscription: {
        Args: { p_business_id: string; p_immediate?: boolean };
        Returns: Json;
      };
      schedule_subscription_downgrade: {
        Args: {
          p_business_id: string;
          p_plan_key: string;
          p_billing_cycle?: "monthly" | "yearly";
        };
        Returns: Json;
      };
      reconcile_all_subscriptions: {
        Args: {
          p_triggered_by?: string;
          p_correlation_id?: string | null;
        };
        Returns: Json;
      };
    };
    Enums: {
      business_type: BusinessType;
      member_status: MemberStatus;
      payment_method: PaymentMethod;
      payment_status: PaymentStatus;
      stock_movement_type: StockMovementType;
      stock_transfer_status: StockTransferStatus;
      appointment_status: AppointmentStatus;
      fnb_table_status: FnbTableStatus;
      customer_type: CustomerType;
      finance_category_type: FinanceCategoryType;
      financial_tx_type: FinancialTxType;
      purchase_order_status: PurchaseOrderStatus;
    };
    CompositeTypes: { [_ in never]: never };
  };
};

type PublicSchema = Database["public"];

/** Row type helper: `Tables<"businesses">` */
export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"];
