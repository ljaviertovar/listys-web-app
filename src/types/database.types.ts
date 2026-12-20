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
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      base_list_item_aliases: {
        Row: {
          alias_key: string
          base_list_id: string
          base_list_item_id: string
          created_at: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alias_key: string
          base_list_id: string
          base_list_item_id: string
          created_at?: string
          id?: string
          updated_at?: string
        }
        Update: {
          alias_key?: string
          base_list_id?: string
          base_list_item_id?: string
          created_at?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "base_list_item_aliases_base_list_id_fkey"
            columns: ["base_list_id"]
            isOneToOne: false
            referencedRelation: "base_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "base_list_item_aliases_item_fkey"
            columns: ["base_list_item_id", "base_list_id"]
            isOneToOne: false
            referencedRelation: "base_list_items"
            referencedColumns: ["id", "base_list_id"]
          },
        ]
      }
      base_list_item_store_stats: {
        Row: {
          base_list_item_id: string
          created_at: string
          id: string
          last_price: number | null
          last_price_at: string | null
          last_purchased_at: string
          last_quantity: number | null
          last_unit: string | null
          purchase_count: number
          store_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          base_list_item_id: string
          created_at?: string
          id?: string
          last_price?: number | null
          last_price_at?: string | null
          last_purchased_at: string
          last_quantity?: number | null
          last_unit?: string | null
          purchase_count?: number
          store_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          base_list_item_id?: string
          created_at?: string
          id?: string
          last_price?: number | null
          last_price_at?: string | null
          last_purchased_at?: string
          last_quantity?: number | null
          last_unit?: string | null
          purchase_count?: number
          store_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "base_list_item_store_stats_base_list_item_id_fkey"
            columns: ["base_list_item_id"]
            isOneToOne: false
            referencedRelation: "base_list_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "base_list_item_store_stats_store_owner_fkey"
            columns: ["store_id", "user_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      base_list_items: {
        Row: {
          average_price: number | null
          base_list_id: string
          category: string | null
          created_at: string | null
          first_seen_at: string
          id: string
          last_purchased_at: string
          name: string
          needed_at: string | null
          normalized_name: string
          notes: string | null
          purchase_count: number
          quantity: number | null
          sort_order: number | null
          unit: string | null
          updated_at: string | null
          usual_store_id: string | null
          usual_store_source: string
        }
        ComputedFields: never
        Insert: {
          average_price?: number | null
          base_list_id: string
          category?: string | null
          created_at?: string | null
          first_seen_at?: string
          id?: string
          last_purchased_at?: string
          name: string
          needed_at?: string | null
          normalized_name: string
          notes?: string | null
          purchase_count?: number
          quantity?: number | null
          sort_order?: number | null
          unit?: string | null
          updated_at?: string | null
          usual_store_id?: string | null
          usual_store_source?: string
        }
        Update: {
          average_price?: number | null
          base_list_id?: string
          category?: string | null
          created_at?: string | null
          first_seen_at?: string
          id?: string
          last_purchased_at?: string
          name?: string
          needed_at?: string | null
          normalized_name?: string
          notes?: string | null
          purchase_count?: number
          quantity?: number | null
          sort_order?: number | null
          unit?: string | null
          updated_at?: string | null
          usual_store_id?: string | null
          usual_store_source?: string
        }
        Relationships: [
          {
            foreignKeyName: "base_list_items_base_list_id_fkey"
            columns: ["base_list_id"]
            isOneToOne: false
            referencedRelation: "base_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "base_list_items_usual_store_id_fkey"
            columns: ["usual_store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      base_lists: {
        Row: {
          created_at: string | null
          group_id: string
          id: string
          is_default: boolean
          name: string
          notes: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          group_id: string
          id?: string
          is_default?: boolean
          name: string
          notes?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          group_id?: string
          id?: string
          is_default?: boolean
          name?: string
          notes?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "base_lists_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      extraction_attempts: {
        Row: {
          actual_usd: number | null
          attempt_key: string
          budget_period: string | null
          created_at: string
          error_code: string | null
          id: string
          input_tokens: number | null
          mode: string
          output_tokens: number | null
          providers: Json | null
          quota_counted: boolean
          reserved_usd: number
          settled_at: string | null
          status: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          actual_usd?: number | null
          attempt_key: string
          budget_period?: string | null
          created_at?: string
          error_code?: string | null
          id?: string
          input_tokens?: number | null
          mode?: string
          output_tokens?: number | null
          providers?: Json | null
          quota_counted?: boolean
          reserved_usd?: number
          settled_at?: string | null
          status?: string
          ticket_id: string
        }
        Update: {
          actual_usd?: number | null
          attempt_key?: string
          budget_period?: string | null
          created_at?: string
          error_code?: string | null
          id?: string
          input_tokens?: number | null
          mode?: string
          output_tokens?: number | null
          providers?: Json | null
          quota_counted?: boolean
          reserved_usd?: number
          settled_at?: string | null
          status?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "extraction_attempts_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          is_default: boolean
          name: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_default?: boolean
          name: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_default?: boolean
          name?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      list_collaborators: {
        Row: {
          base_list_id: string
          created_at: string
          id: string
          invited_by: string
          joined_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          base_list_id: string
          created_at?: string
          id?: string
          invited_by: string
          joined_at?: string
          role?: string
          user_id: string
        }
        Update: {
          base_list_id?: string
          created_at?: string
          id?: string
          invited_by?: string
          joined_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "list_collaborators_base_list_id_fkey"
            columns: ["base_list_id"]
            isOneToOne: false
            referencedRelation: "base_lists"
            referencedColumns: ["id"]
          },
        ]
      }
      list_invite_links: {
        Row: {
          base_list_id: string
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          is_active: boolean
          max_uses: number | null
          token: string
          use_count: number
        }
        ComputedFields: never
        Insert: {
          base_list_id: string
          created_at?: string
          created_by: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_uses?: number | null
          token: string
          use_count?: number
        }
        Update: {
          base_list_id?: string
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_uses?: number | null
          token?: string
          use_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "list_invite_links_base_list_id_fkey"
            columns: ["base_list_id"]
            isOneToOne: false
            referencedRelation: "base_lists"
            referencedColumns: ["id"]
          },
        ]
      }
      ocr_budget_periods: {
        Row: {
          actual_usd: number
          limit_usd: number
          period_start: string
          reserved_usd: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_usd?: number
          limit_usd: number
          period_start: string
          reserved_usd?: number
          updated_at?: string
        }
        Update: {
          actual_usd?: number
          limit_usd?: number
          period_start?: string
          reserved_usd?: number
          updated_at?: string
        }
        Relationships: []
      }
      ocr_user_usage: {
        Row: {
          tickets_read: number
          usage_date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          tickets_read?: number
          usage_date: string
          user_id: string
        }
        Update: {
          tickets_read?: number
          usage_date?: string
          user_id?: string
        }
        Relationships: []
      }
      shopping_session_items: {
        Row: {
          category: string | null
          checked: boolean | null
          created_at: string | null
          id: string
          is_other_store: boolean
          name: string
          normalized_name: string | null
          notes: string | null
          price: number | null
          quantity: number | null
          shopping_session_id: string
          sort_order: number | null
          unit: string | null
          updated_at: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          checked?: boolean | null
          created_at?: string | null
          id?: string
          is_other_store?: boolean
          name: string
          normalized_name?: string | null
          notes?: string | null
          price?: number | null
          quantity?: number | null
          shopping_session_id: string
          sort_order?: number | null
          unit?: string | null
          updated_at?: string | null
          version?: number
        }
        Update: {
          category?: string | null
          checked?: boolean | null
          created_at?: string | null
          id?: string
          is_other_store?: boolean
          name?: string
          normalized_name?: string | null
          notes?: string | null
          price?: number | null
          quantity?: number | null
          shopping_session_id?: string
          sort_order?: number | null
          unit?: string | null
          updated_at?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "shopping_run_items_shopping_run_id_fkey"
            columns: ["shopping_session_id"]
            isOneToOne: false
            referencedRelation: "shopping_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      shopping_session_participants: {
        Row: {
          id: string
          joined_at: string
          last_active_at: string
          shopping_session_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          joined_at?: string
          last_active_at?: string
          shopping_session_id: string
          status?: string
          user_id: string
        }
        Update: {
          id?: string
          joined_at?: string
          last_active_at?: string
          shopping_session_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopping_session_participants_shopping_session_id_fkey"
            columns: ["shopping_session_id"]
            isOneToOne: false
            referencedRelation: "shopping_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      shopping_sessions: {
        Row: {
          base_list_id: string
          completed_at: string | null
          created_at: string | null
          general_notes: string | null
          id: string
          name: string
          started_at: string | null
          status: Database["public"]["Enums"]["shopping_session_status"] | null
          store_id: string | null
          sync_to_base: boolean | null
          total_amount: number | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          base_list_id: string
          completed_at?: string | null
          created_at?: string | null
          general_notes?: string | null
          id?: string
          name: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["shopping_session_status"] | null
          store_id?: string | null
          sync_to_base?: boolean | null
          total_amount?: number | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          base_list_id?: string
          completed_at?: string | null
          created_at?: string | null
          general_notes?: string | null
          id?: string
          name?: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["shopping_session_status"] | null
          store_id?: string | null
          sync_to_base?: boolean | null
          total_amount?: number | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopping_runs_base_list_id_fkey"
            columns: ["base_list_id"]
            isOneToOne: false
            referencedRelation: "base_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shopping_sessions_store_owner_fkey"
            columns: ["store_id", "user_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      store_aliases: {
        Row: {
          alias_key: string
          created_at: string
          id: string
          store_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alias_key: string
          created_at?: string
          id?: string
          store_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          alias_key?: string
          created_at?: string
          id?: string
          store_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_aliases_store_fkey"
            columns: ["store_id", "user_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      stores: {
        Row: {
          created_at: string
          id: string
          name: string
          normalized_name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          normalized_name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          normalized_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ticket_items: {
        Row: {
          category: string | null
          created_at: string | null
          id: string
          name: string
          normalized_name: string | null
          price: number | null
          quantity: number | null
          shopping_session_item_id: string | null
          ticket_id: string
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string | null
          id?: string
          name: string
          normalized_name?: string | null
          price?: number | null
          quantity?: number | null
          shopping_session_item_id?: string | null
          ticket_id: string
          unit?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string | null
          id?: string
          name?: string
          normalized_name?: string | null
          price?: number | null
          quantity?: number | null
          shopping_session_item_id?: string | null
          ticket_id?: string
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ticket_items_shopping_session_item_id_fkey"
            columns: ["shopping_session_item_id"]
            isOneToOne: false
            referencedRelation: "shopping_session_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ticket_items_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_pages: {
        Row: {
          created_at: string
          id: string
          page_index: number
          role: string | null
          sha256: string
          storage_key: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          page_index: number
          role?: string | null
          sha256: string
          storage_key: string
          ticket_id: string
        }
        Update: {
          created_at?: string
          id?: string
          page_index?: number
          role?: string | null
          sha256?: string
          storage_key?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_pages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      tickets: {
        Row: {
          attached_total_amount: number | null
          base_list_id: string | null
          claimed_until: string | null
          created_at: string | null
          currency: string | null
          extractor_version: string | null
          group_id: string | null
          id: string
          image_path: string
          image_paths: string[] | null
          image_storage: string
          include_in_spending: boolean
          ocr_attempts: number
          ocr_error: string | null
          ocr_status: Database["public"]["Enums"]["ocr_status"] | null
          page_count: number | null
          possible_duplicate_of: string | null
          processed_at: string | null
          purchase_date: string | null
          purchase_date_by_user: boolean
          purchase_date_needs_confirmation: boolean
          review_reason: string | null
          shopping_session_id: string | null
          store_id: string | null
          store_name: string | null
          total_amount: number | null
          total_items: number | null
          uploaded_from_session_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attached_total_amount?: number | null
          base_list_id?: string | null
          claimed_until?: string | null
          created_at?: string | null
          currency?: string | null
          extractor_version?: string | null
          group_id?: string | null
          id?: string
          image_path: string
          image_paths?: string[] | null
          image_storage?: string
          include_in_spending?: boolean
          ocr_attempts?: number
          ocr_error?: string | null
          ocr_status?: Database["public"]["Enums"]["ocr_status"] | null
          page_count?: number | null
          possible_duplicate_of?: string | null
          processed_at?: string | null
          purchase_date?: string | null
          purchase_date_by_user?: boolean
          purchase_date_needs_confirmation?: boolean
          review_reason?: string | null
          shopping_session_id?: string | null
          store_id?: string | null
          store_name?: string | null
          total_amount?: number | null
          total_items?: number | null
          uploaded_from_session_id?: string | null
          user_id: string
        }
        Update: {
          attached_total_amount?: number | null
          base_list_id?: string | null
          claimed_until?: string | null
          created_at?: string | null
          currency?: string | null
          extractor_version?: string | null
          group_id?: string | null
          id?: string
          image_path?: string
          image_paths?: string[] | null
          image_storage?: string
          include_in_spending?: boolean
          ocr_attempts?: number
          ocr_error?: string | null
          ocr_status?: Database["public"]["Enums"]["ocr_status"] | null
          page_count?: number | null
          possible_duplicate_of?: string | null
          processed_at?: string | null
          purchase_date?: string | null
          purchase_date_by_user?: boolean
          purchase_date_needs_confirmation?: boolean
          review_reason?: string | null
          shopping_session_id?: string | null
          store_id?: string | null
          store_name?: string | null
          total_amount?: number | null
          total_items?: number | null
          uploaded_from_session_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tickets_base_list_id_fkey"
            columns: ["base_list_id"]
            isOneToOne: false
            referencedRelation: "base_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_possible_duplicate_of_fkey"
            columns: ["possible_duplicate_of"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_shopping_session_user_fkey"
            columns: ["shopping_session_id", "user_id"]
            isOneToOne: false
            referencedRelation: "shopping_sessions"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "tickets_store_fkey"
            columns: ["store_id", "user_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "tickets_uploaded_from_session_user_fkey"
            columns: ["uploaded_from_session_id", "user_id"]
            isOneToOne: false
            referencedRelation: "shopping_sessions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_session_completion: {
        Args: { p_max_items: number; p_session_id: string }
        Returns: {
          new_count: number
          over_limit_count: number
          skipped_count: number
          touched_item_ids: string[]
          updated_count: number
        }[]
      }
      assign_ticket_store: {
        Args: { p_store_id: string; p_ticket_id: string }
        Returns: {
          attached_total_amount: number | null
          base_list_id: string | null
          claimed_until: string | null
          created_at: string | null
          currency: string | null
          extractor_version: string | null
          group_id: string | null
          id: string
          image_path: string
          image_paths: string[] | null
          image_storage: string
          include_in_spending: boolean
          ocr_attempts: number
          ocr_error: string | null
          ocr_status: Database["public"]["Enums"]["ocr_status"] | null
          page_count: number | null
          possible_duplicate_of: string | null
          processed_at: string | null
          purchase_date: string | null
          purchase_date_by_user: boolean
          purchase_date_needs_confirmation: boolean
          review_reason: string | null
          shopping_session_id: string | null
          store_id: string | null
          store_name: string | null
          total_amount: number | null
          total_items: number | null
          uploaded_from_session_id: string | null
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "tickets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      attach_receipt_to_session:
        | {
            Args: {
              p_added_item_ids?: string[]
              p_links?: Json
              p_max_items?: number
              p_session_id: string
              p_ticket_id: string
              p_total_amount?: number
            }
            Returns: {
              added_count: number
              checked_now_count: number
              completed_now: boolean
              matched_count: number
              over_limit_count: number
              priced_count: number
              replayed: boolean
            }[]
          }
        | {
            Args: {
              p_added_item_ids: string[]
              p_complete_session: boolean
              p_links: Json
              p_max_items: number
              p_session_id: string
              p_ticket_id: string
              p_total_amount: number
            }
            Returns: {
              added_count: number
              checked_now_count: number
              completed_now: boolean
              matched_count: number
              over_limit_count: number
              priced_count: number
              replayed: boolean
            }[]
          }
      claim_ticket_extraction: {
        Args: { p_lease_ms: number; p_ticket_id: string }
        Returns: Json
      }
      complete_shopping_session: {
        Args: {
          p_general_notes?: string
          p_max_items?: number
          p_session_id: string
          p_total_amount?: number
        }
        Returns: {
          new_count: number
          over_limit_count: number
          skipped_count: number
          updated_count: number
        }[]
      }
      complete_ticket_extraction: {
        Args: { p_attempt_key: string; p_payload: Json; p_ticket_id: string }
        Returns: Json
      }
      consume_ocr_user_quota: {
        Args: {
          p_attempt_key: string
          p_daily_limit: number
          p_ticket_id: string
        }
        Returns: boolean
      }
      create_default_pantry: {
        Args: { p_group_name: string; p_list_name: string }
        Returns: Json
      }
      create_shopping_session_item_active: {
        Args: { p_fields: Json; p_session_id: string }
        Returns: {
          category: string | null
          checked: boolean | null
          created_at: string | null
          id: string
          is_other_store: boolean
          name: string
          normalized_name: string | null
          notes: string | null
          price: number | null
          quantity: number | null
          shopping_session_id: string
          sort_order: number | null
          unit: string | null
          updated_at: string | null
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "shopping_session_items"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_store: {
        Args: { p_max_stores: number; p_name: string }
        Returns: {
          created_at: string
          id: string
          name: string
          normalized_name: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "stores"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      current_user_is_list_collaborator: {
        Args: { p_list_id: string }
        Returns: boolean
      }
      current_user_is_session_collaborator: {
        Args: { p_session_id: string }
        Returns: boolean
      }
      current_user_owns_list: { Args: { p_list_id: string }; Returns: boolean }
      delete_shopping_session_item_active: {
        Args: { p_item_id: string }
        Returns: string
      }
      ensure_default_group: { Args: { p_group_name: string }; Returns: string }
      ensure_default_pantry: {
        Args: { p_group_name: string; p_list_name: string }
        Returns: boolean
      }
      get_orphaned_tickets_count: {
        Args: { p_user_id: string }
        Returns: number
      }
      likely_needed_items: {
        Args: { p_limit?: number }
        Returns: {
          base_list_id: string
          base_list_name: string
          days_since: number
          has_history: boolean
          id: string
          interval_days: number
          name: string
          usual_store_id: string
          usual_store_name: string
        }[]
      }
      mark_stuck_tickets_as_failed: {
        Args: Record<PropertyKey, never>
        Returns: {
          ticket_ids: string[]
          updated_count: number
        }[]
      }
      merge_stores: {
        Args: { p_source_id: string; p_target_id: string }
        Returns: {
          created_at: string
          id: string
          name: string
          normalized_name: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "stores"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      merge_ticket_items_to_base_list: {
        Args: {
          p_base_list_id: string
          p_item_ids?: string[]
          p_links?: Json
          p_max_items?: number
          p_ticket_id: string
        }
        Returns: {
          new_count: number
          skipped_count: number
          updated_count: number
        }[]
      }
      normalize_item_name: { Args: { input_text: string }; Returns: string }
      normalize_store_name: { Args: { input_text: string }; Returns: string }
      pause_ticket_for_budget: {
        Args: { p_ticket_id: string }
        Returns: undefined
      }
      receipt_attach_window: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      receipt_suggestion_threshold: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      recompute_usual_store: {
        Args: { p_item_ids: string[] }
        Returns: undefined
      }
      rename_store: {
        Args: { p_name: string; p_store_id: string }
        Returns: {
          created_at: string
          id: string
          name: string
          normalized_name: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "stores"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reserve_ocr_budget: {
        Args: {
          p_attempt_key: string
          p_limit_usd: number
          p_ticket_id: string
          p_worst_case_usd: number
        }
        Returns: boolean
      }
      resolve_store: { Args: { p_raw_name: string }; Returns: string }
      set_item_usual_store: {
        Args: { p_item_id: string; p_store_id?: string }
        Returns: {
          id: string
          usual_store_id: string
          usual_store_source: string
        }[]
      }
      settle_ocr_budget: {
        Args: {
          p_actual_usd: number
          p_attempt_key: string
          p_input_tokens?: number
          p_output_tokens?: number
          p_providers?: Json
          p_ticket_id: string
        }
        Returns: undefined
      }
      spending_summary: {
        Args: { p_from: string; p_to: string }
        Returns: {
          receipts_count: number
          total: number
          trips_count: number
          trips_without_total: number
        }[]
      }
      spending_summary_by_purchase_date: {
        Args: {
          p_from: string
          p_purchase_from: string
          p_purchase_to: string
          p_time_zone: string
          p_to: string
        }
        Returns: {
          first_purchase_date: string
          last_purchase_date: string
          receipts_count: number
          total: number
          trips_count: number
          trips_without_total: number
        }[]
      }
      start_shopping_session: {
        Args: {
          p_base_list_id: string
          p_name: string
          p_only_needed?: boolean
          p_store_id?: string
        }
        Returns: {
          base_list_id: string
          completed_at: string | null
          created_at: string | null
          general_notes: string | null
          id: string
          name: string
          started_at: string | null
          status: Database["public"]["Enums"]["shopping_session_status"] | null
          store_id: string | null
          sync_to_base: boolean | null
          total_amount: number | null
          updated_at: string | null
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "shopping_sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      store_last_visits: {
        Args: Record<PropertyKey, never>
        Returns: {
          at: string
          id: string
          kind: string
          store_id: string
          total_amount: number
        }[]
      }
      sync_shopping_session_to_base_list: {
        Args: { p_max_items?: number; p_session_id: string }
        Returns: {
          new_count: number
          skipped_count: number
          updated_count: number
        }[]
      }
      ticket_item_matches: {
        Args: { p_base_list_id: string; p_ticket_id: string }
        Returns: {
          base_list_item_id: string
          base_list_item_name: string
          match_kind: string
          ticket_item_id: string
        }[]
      }
      ticket_item_suggestions: {
        Args: { p_base_list_id: string; p_ticket_id: string }
        Returns: {
          base_list_item_id: string
          base_list_item_name: string
          ticket_item_id: string
        }[]
      }
      ticket_session_candidates: {
        Args: { p_ticket_id: string }
        Returns: {
          base_list_id: string
          base_list_name: string
          checked_count: number
          completed_at: string
          id: string
          item_count: number
          name: string
          started_at: string
          status: string
          store_id: string
          store_name: string
        }[]
      }
      ticket_session_matches: {
        Args: { p_session_id: string; p_ticket_id: string }
        Returns: {
          checked: boolean
          match_kind: string
          shopping_session_item_id: string
          shopping_session_item_name: string
          ticket_item_id: string
        }[]
      }
      unaccent: { Args: { "": string }; Returns: string }
      update_shopping_session_item_versioned: {
        Args: { p_expected_version: number; p_fields: Json; p_item_id: string }
        Returns: Json
      }
    }
    Enums: {
      ocr_status:
        | "pending"
        | "processing"
        | "completed"
        | "failed"
        | "pending_upload"
        | "queued"
        | "needs_review"
        | "paused_budget"
      shopping_session_status: "active" | "completed"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      ocr_status: [
        "pending",
        "processing",
        "completed",
        "failed",
        "pending_upload",
        "queued",
        "needs_review",
        "paused_budget",
      ],
      shopping_session_status: ["active", "completed"],
    },
  },
} as const
