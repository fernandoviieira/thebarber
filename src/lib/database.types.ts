export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      ai_insights: {
        Row: {
          barbershop_id: string
          created_at: string
          day: string
          insight: string | null
        }
        Insert: {
          barbershop_id: string
          created_at?: string
          day: string
          insight?: string | null
        }
        Update: {
          barbershop_id?: string
          created_at?: string
          day?: string
          insight?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_insights_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      appointments: {
        Row: {
          barber: string
          barber_id: string | null
          barbershop_id: string | null
          created_at: string
          created_by_admin: boolean | null
          customer_name: string
          customer_phone: string
          date: string
          duration: number | null
          gateway_fee: number | null
          id: string
          is_package_redemption: boolean | null
          notified_cancelled_at: string | null
          notified_created_at: string | null
          original_price: number | null
          payment_method: string | null
          price: number
          product_commission: number | null
          reminder_sent_at: string | null
          service: string
          status: string | null
          time: string
          tip_amount: number | null
          user_id: string | null
          venda_id: string | null
          pix_due: number | null
          pix_paid_at: string | null
          pix_reported_at: string | null
          pix_required: boolean
        }
        ComputedFields: never
        Insert: {
          barber: string
          barber_id?: string | null
          barbershop_id?: string | null
          created_at?: string
          created_by_admin?: boolean | null
          customer_name: string
          customer_phone: string
          date: string
          duration?: number | null
          gateway_fee?: number | null
          id?: string
          is_package_redemption?: boolean | null
          notified_cancelled_at?: string | null
          notified_created_at?: string | null
          original_price?: number | null
          payment_method?: string | null
          price: number
          product_commission?: number | null
          reminder_sent_at?: string | null
          service: string
          status?: string | null
          time: string
          tip_amount?: number | null
          user_id?: string | null
          venda_id?: string | null
          pix_due?: number | null
          pix_paid_at?: string | null
          pix_reported_at?: string | null
          pix_required?: boolean
        }
        Update: {
          barber?: string
          barber_id?: string | null
          barbershop_id?: string | null
          created_at?: string
          created_by_admin?: boolean | null
          customer_name?: string
          customer_phone?: string
          date?: string
          duration?: number | null
          gateway_fee?: number | null
          id?: string
          is_package_redemption?: boolean | null
          notified_cancelled_at?: string | null
          notified_created_at?: string | null
          original_price?: number | null
          payment_method?: string | null
          price?: number
          product_commission?: number | null
          reminder_sent_at?: string | null
          service?: string
          status?: string | null
          time?: string
          tip_amount?: number | null
          user_id?: string | null
          venda_id?: string | null
          pix_due?: number | null
          pix_paid_at?: string | null
          pix_reported_at?: string | null
          pix_required?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "appointments_barber_id_fkey"
            columns: ["barber_id"]
            isOneToOne: false
            referencedRelation: "barbers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      barber_advances: {
        Row: {
          amount: number
          barber_id: string
          barbershop_id: string
          created_at: string | null
          date: string
          description: string
          id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          barber_id: string
          barbershop_id: string
          created_at?: string | null
          date?: string
          description: string
          id?: string
        }
        Update: {
          amount?: number
          barber_id?: string
          barbershop_id?: string
          created_at?: string | null
          date?: string
          description?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "barber_advances_barber_id_fkey"
            columns: ["barber_id"]
            isOneToOne: false
            referencedRelation: "barbers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "barber_advances_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      barbers: {
        Row: {
          barbershop_id: string | null
          commission_rate: number | null
          created_at: string
          expenses: number | null
          id: string
          name: string
          photo: string | null
          rating: number | null
          specialties: string[] | null
          work_days: Json | null
        }
        ComputedFields: never
        Insert: {
          barbershop_id?: string | null
          commission_rate?: number | null
          created_at?: string
          expenses?: number | null
          id?: string
          name: string
          photo?: string | null
          rating?: number | null
          specialties?: string[] | null
          work_days?: Json | null
        }
        Update: {
          barbershop_id?: string | null
          commission_rate?: number | null
          created_at?: string
          expenses?: number | null
          id?: string
          name?: string
          photo?: string | null
          rating?: number | null
          specialties?: string[] | null
          work_days?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "barbers_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      barbershop_admins: {
        Row: {
          barbershop_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          barbershop_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          barbershop_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "barbershop_admins_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      barbershop_settings: {
        Row: {
          barbershop_id: string
          closing_time: string | null
          fee_credito: number | null
          fee_debito: number | null
          fee_dinheiro: number | null
          fee_pix: number | null
          is_closed: boolean | null
          min_cancel_hours: number
          opening_time: string | null
          reminder_hours: number
        }
        ComputedFields: never
        Insert: {
          barbershop_id: string
          closing_time?: string | null
          fee_credito?: number | null
          fee_debito?: number | null
          fee_dinheiro?: number | null
          fee_pix?: number | null
          is_closed?: boolean | null
          min_cancel_hours?: number
          opening_time?: string | null
          reminder_hours?: number
        }
        Update: {
          barbershop_id?: string
          closing_time?: string | null
          fee_credito?: number | null
          fee_debito?: number | null
          fee_dinheiro?: number | null
          fee_pix?: number | null
          is_closed?: boolean | null
          min_cancel_hours?: number
          opening_time?: string | null
          reminder_hours?: number
        }
        Relationships: [
          {
            foreignKeyName: "barbershop_settings_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: true
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      barbershops: {
        Row: {
          address: string | null
          current_plan: string | null
          expires_at: string | null
          id: string
          logo_path: string | null
          logo_prompt_dismissed_at: string | null
          pix_city: string | null
          pix_deposit_percent: number
          pix_key: string | null
          pix_mode: string
          pix_name: string | null
          pix_prompt_dismissed_at: string | null
          name: string
          owner_id: string | null
          phone: string | null
          slug: string
          stripe_customer_id: string | null
          subscription_id: string | null
          subscription_status: string | null
          trial_ends_at: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          current_plan?: string | null
          expires_at?: string | null
          id?: string
          logo_path?: string | null
          logo_prompt_dismissed_at?: string | null
          pix_city?: string | null
          pix_deposit_percent?: number
          pix_key?: string | null
          pix_mode?: string
          pix_name?: string | null
          pix_prompt_dismissed_at?: string | null
          name: string
          owner_id?: string | null
          phone?: string | null
          slug: string
          stripe_customer_id?: string | null
          subscription_id?: string | null
          subscription_status?: string | null
          trial_ends_at?: string | null
        }
        Update: {
          address?: string | null
          current_plan?: string | null
          expires_at?: string | null
          id?: string
          logo_path?: string | null
          logo_prompt_dismissed_at?: string | null
          pix_city?: string | null
          pix_deposit_percent?: number
          pix_key?: string | null
          pix_mode?: string
          pix_name?: string | null
          pix_prompt_dismissed_at?: string | null
          name?: string
          owner_id?: string | null
          phone?: string | null
          slug?: string
          stripe_customer_id?: string | null
          subscription_id?: string | null
          subscription_status?: string | null
          trial_ends_at?: string | null
        }
        Relationships: []
      }
      cash_flow: {
        Row: {
          amount: number
          barbershop_id: string | null
          cash_flow_id: string | null
          closed_at: string | null
          created_at: string | null
          description: string | null
          expected_value: number | null
          final_value: number | null
          id: string
          initial_value: number | null
          opened_at: string | null
          payment_method: string | null
          status: string | null
          type: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number
          barbershop_id?: string | null
          cash_flow_id?: string | null
          closed_at?: string | null
          created_at?: string | null
          description?: string | null
          expected_value?: number | null
          final_value?: number | null
          id?: string
          initial_value?: number | null
          opened_at?: string | null
          payment_method?: string | null
          status?: string | null
          type?: string | null
        }
        Update: {
          amount?: number
          barbershop_id?: string | null
          cash_flow_id?: string | null
          closed_at?: string | null
          created_at?: string | null
          description?: string | null
          expected_value?: number | null
          final_value?: number | null
          id?: string
          initial_value?: number | null
          opened_at?: string | null
          payment_method?: string | null
          status?: string | null
          type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cash_flow_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_transactions: {
        Row: {
          amount: number
          barbershop_id: string | null
          cash_flow_id: string | null
          created_at: string | null
          description: string | null
          id: string
          payment_method: string | null
          type: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          barbershop_id?: string | null
          cash_flow_id?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          payment_method?: string | null
          type?: string | null
        }
        Update: {
          amount?: number
          barbershop_id?: string | null
          cash_flow_id?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          payment_method?: string | null
          type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cash_transactions_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_transactions_cash_flow_id_fkey"
            columns: ["cash_flow_id"]
            isOneToOne: false
            referencedRelation: "cash_flow"
            referencedColumns: ["id"]
          },
        ]
      }
      client_errors: {
        Row: {
          context: Json | null
          created_at: string
          id: number
          message: string
          release: string | null
          stack: string | null
          url: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          context?: Json | null
          created_at?: string
          id?: never
          message: string
          release?: string | null
          stack?: string | null
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          context?: Json | null
          created_at?: string
          id?: never
          message?: string
          release?: string | null
          stack?: string | null
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      club_plans: {
        Row: {
          barbershop_id: string | null
          created_at: string | null
          description: string | null
          id: string
          interval: string | null
          is_active: boolean | null
          limit_services: number
          name: string
          price: number
          stripe_price_id: string | null
          stripe_product_id: string | null
        }
        ComputedFields: never
        Insert: {
          barbershop_id?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          interval?: string | null
          is_active?: boolean | null
          limit_services: number
          name: string
          price: number
          stripe_price_id?: string | null
          stripe_product_id?: string | null
        }
        Update: {
          barbershop_id?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          interval?: string | null
          is_active?: boolean | null
          limit_services?: number
          name?: string
          price?: number
          stripe_price_id?: string | null
          stripe_product_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "club_plans_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      club_subscriptions: {
        Row: {
          barbershop_id: string | null
          cancel_at_period_end: boolean | null
          created_at: string | null
          current_period_end: string
          current_period_start: string
          customer_id: string | null
          id: string
          plan_id: string | null
          status: string
          stripe_subscription_id: string | null
        }
        ComputedFields: never
        Insert: {
          barbershop_id?: string | null
          cancel_at_period_end?: boolean | null
          created_at?: string | null
          current_period_end: string
          current_period_start?: string
          customer_id?: string | null
          id?: string
          plan_id?: string | null
          status?: string
          stripe_subscription_id?: string | null
        }
        Update: {
          barbershop_id?: string | null
          cancel_at_period_end?: boolean | null
          created_at?: string | null
          current_period_end?: string
          current_period_start?: string
          customer_id?: string | null
          id?: string
          plan_id?: string | null
          status?: string
          stripe_subscription_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "club_subscriptions_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_subscriptions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "club_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      club_usage_history: {
        Row: {
          appointment_id: string | null
          id: string
          subscription_id: string | null
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          id?: string
          subscription_id?: string | null
          used_at?: string | null
        }
        Update: {
          appointment_id?: string | null
          id?: string
          subscription_id?: string | null
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "club_usage_history_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "club_usage_history_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "club_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_packages: {
        Row: {
          barbershop_id: string | null
          created_at: string | null
          customer_id: string | null
          expires_at: string | null
          id: string
          package_name: string
          price_paid: number | null
          total_credits: number
          used_credits: number | null
        }
        ComputedFields: never
        Insert: {
          barbershop_id?: string | null
          created_at?: string | null
          customer_id?: string | null
          expires_at?: string | null
          id?: string
          package_name: string
          price_paid?: number | null
          total_credits: number
          used_credits?: number | null
        }
        Update: {
          barbershop_id?: string | null
          created_at?: string | null
          customer_id?: string | null
          expires_at?: string | null
          id?: string
          package_name?: string
          price_paid?: number | null
          total_credits?: number
          used_credits?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_packages_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_packages_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          barbershop_id: string | null
          birth_date: string | null
          created_at: string | null
          email: string | null
          id: string
          name: string
          phone: string | null
          total_spent: number | null
        }
        ComputedFields: never
        Insert: {
          barbershop_id?: string | null
          birth_date?: string | null
          created_at?: string | null
          email?: string | null
          id?: string
          name: string
          phone?: string | null
          total_spent?: number | null
        }
        Update: {
          barbershop_id?: string | null
          birth_date?: string | null
          created_at?: string | null
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
          total_spent?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          barbershop_id: string | null
          category: string | null
          created_at: string | null
          date: string | null
          description: string
          id: string
          payment_method: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          barbershop_id?: string | null
          category?: string | null
          created_at?: string | null
          date?: string | null
          description: string
          id?: string
          payment_method?: string | null
        }
        Update: {
          amount?: number
          barbershop_id?: string | null
          category?: string | null
          created_at?: string | null
          date?: string | null
          description?: string
          id?: string
          payment_method?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory: {
        Row: {
          barbershop_id: string | null
          category: string | null
          commission_rate: number | null
          created_at: string | null
          current_stock: number | null
          id: string
          min_stock: number | null
          name: string
          price_cost: number | null
          price_sell: number | null
        }
        ComputedFields: never
        Insert: {
          barbershop_id?: string | null
          category?: string | null
          commission_rate?: number | null
          created_at?: string | null
          current_stock?: number | null
          id?: string
          min_stock?: number | null
          name: string
          price_cost?: number | null
          price_sell?: number | null
        }
        Update: {
          barbershop_id?: string | null
          category?: string | null
          commission_rate?: number | null
          created_at?: string | null
          current_stock?: number | null
          id?: string
          min_stock?: number | null
          name?: string
          price_cost?: number | null
          price_sell?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          barbershop_id: string | null
          full_name: string | null
          id: string
          phone: string | null
          role: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          barbershop_id?: string | null
          full_name?: string | null
          id: string
          phone?: string | null
          role?: string | null
          updated_at?: string | null
        }
        Update: {
          barbershop_id?: string | null
          full_name?: string | null
          id?: string
          phone?: string | null
          role?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      services: {
        Row: {
          barbershop_id: string | null
          created_at: string
          duration: string
          id: string
          name: string
          price: number
        }
        ComputedFields: never
        Insert: {
          barbershop_id?: string | null
          created_at?: string
          duration: string
          id?: string
          name: string
          price: number
        }
        Update: {
          barbershop_id?: string | null
          created_at?: string
          duration?: string
          id?: string
          name?: string
          price?: number
        }
        Relationships: [
          {
            foreignKeyName: "services_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
      waitlist: {
        Row: {
          barber_id: string | null
          barbershop_id: string
          created_at: string
          customer_name: string | null
          customer_phone: string
          date: string
          id: string
          notified_at: string | null
          opening_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          barber_id?: string | null
          barbershop_id: string
          created_at?: string
          customer_name?: string | null
          customer_phone: string
          date: string
          id?: string
          notified_at?: string | null
          opening_at?: string | null
          user_id?: string
        }
        Update: {
          barber_id?: string | null
          barbershop_id?: string
          created_at?: string
          customer_name?: string | null
          customer_phone?: string
          date?: string
          id?: string
          notified_at?: string | null
          opening_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "waitlist_barber_id_fkey"
            columns: ["barber_id"]
            isOneToOne: false
            referencedRelation: "barbers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waitlist_barbershop_id_fkey"
            columns: ["barbershop_id"]
            isOneToOne: false
            referencedRelation: "barbershops"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_manage_shop_logo: { Args: { p_name: string }; Returns: boolean }
      founder_slots_left: { Args: Record<PropertyKey, never>; Returns: number }
      appointment_starts_at: {
        Args: { p_date: string; p_time: string }
        Returns: string
      }
      claim_due_reminders: {
        Args: Record<PropertyKey, never>
        Returns: {
          barber: string
          barbershop_id: string
          customer_name: string
          customer_phone: string
          date: string
          id: string
          service: string
          shop_name: string
          time: string
        }[]
      }
      is_platform_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      platform_client_errors: {
        Args: { p_days?: number }
        Returns: {
          last_seen: string
          message: string
          occurrences: number
          release: string | null
          url: string | null
          users: number
        }[]
      }
      platform_ops_events: {
        Args: { p_days?: number }
        Returns: {
          context: Json | null
          created_at: string
          level: string
          message: string
          source: string
        }[]
      }
      platform_overview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      platform_set_license: {
        Args: { p_barbershop: string; p_expires_at: string; p_plan: string }
        Returns: undefined
      }
      platform_shops: {
        Args: Record<PropertyKey, never>
        Returns: {
          accepts_bookings: boolean
          appointments_30d: number
          barbers: number
          created_at: string | null
          current_plan: string | null
          customers: number
          expires_at: string | null
          id: string
          last_appointment: string | null
          license_state: string
          name: string
          owner_email: string | null
          owner_name: string | null
          phone: string | null
          slug: string
          subscription_status: string | null
          trial_ends_at: string | null
        }[]
      }
      shop_accepts_bookings: {
        Args: { p_barbershop: string }
        Returns: boolean
      }
      claim_whatsapp_notification: {
        Args: { p_appointment_id: string; p_type: string }
        Returns: string
      }
      claim_waitlist_openings: {
        Args: Record<PropertyKey, never>
        Returns: {
          barber_name: string
          customer_name: string
          customer_phone: string
          date: string
          id: string
          shop_name: string
          shop_slug: string
        }[]
      }
      create_appointment_safe: {
        Args: {
          p_barber: string
          p_barber_id: string
          p_barbershop_id: string
          p_created_by_admin?: boolean
          p_customer_name: string
          p_customer_phone: string
          p_date: string
          p_duration?: number
          p_original_price: number
          p_payment_method?: string
          p_price: number
          p_service: string
          p_status: string
          p_time: string
          p_tip_amount?: number
          p_user_id?: string
          p_venda_id?: string
        }
        Returns: Json
      }
      get_busy_slots: {
        Args: { p_barbershop_id: string; p_from?: string }
        Returns: {
          barber: string
          barber_id: string
          date: string
          duration: number
          time: string
        }[]
      }
      get_shop_barbers: {
        Args: { p_barbershop_id: string }
        Returns: {
          id: string
          name: string
          photo: string
          rating: number
          specialties: string[]
          work_days: Json
        }[]
      }
      is_admin_of: {
        Args: { p_barbershop: string; p_user: string }
        Returns: boolean
      }
      is_client_request: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_shop_admin: { Args: { p_barbershop: string }; Returns: boolean }
      join_waitlist: {
        Args: {
          p_barber_id?: string
          p_barbershop_id: string
          p_date: string
          p_phone?: string
        }
        Returns: Json
      }
      log_client_error: {
        Args: {
          p_context?: Json
          p_message: string
          p_release?: string
          p_stack?: string
          p_url?: string
          p_user_agent?: string
        }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
