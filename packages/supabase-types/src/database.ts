export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      ab_tests: {
        Row: {
          created_by: string | null;
          demo_id: string;
          ended_at: string | null;
          goal: string;
          history: NonNullable<Json>;
          hotspot_id: string | null;
          id: string;
          kept: string | null;
          label_b: string;
          split_b: number;
          started_at: string;
          status: string;
          step_id: string;
          variant_b: NonNullable<Json>;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_by?: string | null;
          demo_id: string;
          ended_at?: string | null;
          goal?: string;
          history?: NonNullable<Json>;
          hotspot_id?: string | null;
          id?: string;
          kept?: string | null;
          label_b?: string;
          split_b?: number;
          started_at?: string;
          status?: string;
          step_id: string;
          variant_b?: NonNullable<Json>;
          workspace_id: string;
        };
        Update: {
          created_by?: string | null;
          demo_id?: string;
          ended_at?: string | null;
          goal?: string;
          history?: NonNullable<Json>;
          hotspot_id?: string | null;
          id?: string;
          kept?: string | null;
          label_b?: string;
          split_b?: number;
          started_at?: string;
          status?: string;
          step_id?: string;
          variant_b?: NonNullable<Json>;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'ab_tests_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ab_tests_hotspot_id_fkey';
            columns: ['hotspot_id'];
            isOneToOne: false;
            referencedRelation: 'hotspots';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ab_tests_step_id_fkey';
            columns: ['step_id'];
            isOneToOne: false;
            referencedRelation: 'steps';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ab_tests_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      access_email_sends: {
        Row: {
          client_key: string | null;
          demo_id: string | null;
          email_hash: string;
          id: number;
          kind: string;
          sent_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_key?: string | null;
          demo_id?: string | null;
          email_hash: string;
          id?: never;
          kind: string;
          sent_at?: string;
          workspace_id: string;
        };
        Update: {
          client_key?: string | null;
          demo_id?: string | null;
          email_hash?: string;
          id?: never;
          kind?: string;
          sent_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'access_email_sends_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'access_email_sends_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      agent_files: {
        Row: {
          content: string;
          created_at: string;
          demo_id: string;
          expires_at: string;
          id: string;
          kind: string;
          masked: number;
          name: string;
          pages: number | null;
          size: number;
          user_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          content?: string;
          created_at?: string;
          demo_id: string;
          expires_at?: string;
          id?: string;
          kind: string;
          masked?: number;
          name: string;
          pages?: number | null;
          size: number;
          user_id: string;
          workspace_id: string;
        };
        Update: {
          content?: string;
          created_at?: string;
          demo_id?: string;
          expires_at?: string;
          id?: string;
          kind?: string;
          masked?: number;
          name?: string;
          pages?: number | null;
          size?: number;
          user_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'agent_files_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'agent_files_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      agent_zone_policy: {
        Row: {
          level: string;
          updated_at: string;
          updated_by: string | null;
          zone: string;
        };
        ComputedFields: never;
        Insert: {
          level: string;
          updated_at?: string;
          updated_by?: string | null;
          zone: string;
        };
        Update: {
          level?: string;
          updated_at?: string;
          updated_by?: string | null;
          zone?: string;
        };
        Relationships: [];
      };
      ai_agent_runs: {
        Row: {
          created_at: string;
          demo_id: string;
          ended_at: string | null;
          id: string;
          level: string;
          mode: string;
          status: string;
          turns_max: number;
          turns_used: number;
          user_id: string;
          weight: number;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          demo_id: string;
          ended_at?: string | null;
          id?: string;
          level: string;
          mode: string;
          status?: string;
          turns_max: number;
          turns_used?: number;
          user_id: string;
          weight: number;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          demo_id?: string;
          ended_at?: string | null;
          id?: string;
          level?: string;
          mode?: string;
          status?: string;
          turns_max?: number;
          turns_used?: number;
          user_id?: string;
          weight?: number;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'ai_agent_runs_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ai_agent_runs_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      ai_assistant_models: {
        Row: {
          model: string;
          position: number;
          proposed: boolean;
          proposed_at: string | null;
          tag: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          model: string;
          position: number;
          proposed?: boolean;
          proposed_at?: string | null;
          tag?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          model?: string;
          position?: number;
          proposed?: boolean;
          proposed_at?: string | null;
          tag?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      ai_auto_rules: {
        Row: {
          model: string;
          rule: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          model: string;
          rule: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          model?: string;
          rule?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      ai_custom_models: {
        Row: {
          id: string;
          provider_id: string;
          upstream: string;
        };
        ComputedFields: never;
        Insert: {
          id: string;
          provider_id: string;
          upstream: string;
        };
        Update: {
          id?: string;
          provider_id?: string;
          upstream?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'ai_custom_models_provider_id_fkey';
            columns: ['provider_id'];
            isOneToOne: false;
            referencedRelation: 'ai_custom_providers';
            referencedColumns: ['id'];
          },
        ];
      };
      ai_custom_providers: {
        Row: {
          added_at: string;
          added_by: string | null;
          base_url: string;
          id: string;
          key_last4: string | null;
          last_test_at: string | null;
          last_test_error: string | null;
          last_test_ms: number | null;
          last_test_ok: boolean | null;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          added_at?: string;
          added_by?: string | null;
          base_url: string;
          id?: string;
          key_last4?: string | null;
          last_test_at?: string | null;
          last_test_error?: string | null;
          last_test_ms?: number | null;
          last_test_ok?: boolean | null;
          name: string;
        };
        Update: {
          added_at?: string;
          added_by?: string | null;
          base_url?: string;
          id?: string;
          key_last4?: string | null;
          last_test_at?: string | null;
          last_test_error?: string | null;
          last_test_ms?: number | null;
          last_test_ok?: boolean | null;
          name?: string;
        };
        Relationships: [];
      };
      ai_cut: {
        Row: {
          feature: string;
          since: string;
        };
        ComputedFields: never;
        Insert: {
          feature: string;
          since?: string;
        };
        Update: {
          feature?: string;
          since?: string;
        };
        Relationships: [];
      };
      ai_function_models: {
        Row: {
          fn: string;
          model: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          fn: string;
          model: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          fn?: string;
          model?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      ai_providers: {
        Row: {
          added_at: string | null;
          added_by: string | null;
          last_test_at: string | null;
          last_test_error: string | null;
          last_test_ms: number | null;
          last_test_ok: boolean | null;
          provider: string;
        };
        ComputedFields: never;
        Insert: {
          added_at?: string | null;
          added_by?: string | null;
          last_test_at?: string | null;
          last_test_error?: string | null;
          last_test_ms?: number | null;
          last_test_ok?: boolean | null;
          provider: string;
        };
        Update: {
          added_at?: string | null;
          added_by?: string | null;
          last_test_at?: string | null;
          last_test_error?: string | null;
          last_test_ms?: number | null;
          last_test_ok?: boolean | null;
          provider?: string;
        };
        Relationships: [];
      };
      ai_rate: {
        Row: {
          bucket: string;
          hits: number;
          minute: string;
        };
        ComputedFields: never;
        Insert: {
          bucket: string;
          hits?: number;
          minute: string;
        };
        Update: {
          bucket?: string;
          hits?: number;
          minute?: string;
        };
        Relationships: [];
      };
      ai_usage: {
        Row: {
          day: string;
          input_tokens: number;
          output_tokens: number;
          requests: number;
          stt_seconds: number;
          tts_seconds: number;
          user_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          day: string;
          input_tokens?: number;
          output_tokens?: number;
          requests?: number;
          stt_seconds?: number;
          tts_seconds?: number;
          user_id: string;
          workspace_id: string;
        };
        Update: {
          day?: string;
          input_tokens?: number;
          output_tokens?: number;
          requests?: number;
          stt_seconds?: number;
          tts_seconds?: number;
          user_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'ai_usage_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      alerts: {
        Row: {
          active: boolean;
          channels: string[];
          checked_at: string;
          created_at: string;
          created_by: string | null;
          demo_id: string | null;
          digest_at: string | null;
          frequency: string;
          id: string;
          last_fired_at: string | null;
          last_state: boolean;
          path_id: string | null;
          pending: number;
          segment_id: string | null;
          threshold: number | null;
          trigger: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          channels?: string[];
          checked_at?: string;
          created_at?: string;
          created_by?: string | null;
          demo_id?: string | null;
          digest_at?: string | null;
          frequency?: string;
          id?: string;
          last_fired_at?: string | null;
          last_state?: boolean;
          path_id?: string | null;
          pending?: number;
          segment_id?: string | null;
          threshold?: number | null;
          trigger: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          active?: boolean;
          channels?: string[];
          checked_at?: string;
          created_at?: string;
          created_by?: string | null;
          demo_id?: string | null;
          digest_at?: string | null;
          frequency?: string;
          id?: string;
          last_fired_at?: string | null;
          last_state?: boolean;
          path_id?: string | null;
          pending?: number;
          segment_id?: string | null;
          threshold?: number | null;
          trigger?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'alerts_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'alerts_path_id_fkey';
            columns: ['path_id'];
            isOneToOne: false;
            referencedRelation: 'paths';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'alerts_segment_id_fkey';
            columns: ['segment_id'];
            isOneToOne: false;
            referencedRelation: 'segments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'alerts_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      api_keys: {
        Row: {
          created_at: string;
          created_by: string | null;
          expires_at: string | null;
          id: string;
          key_hash: string;
          last_used_at: string | null;
          last4: string;
          name: string;
          revoked_at: string | null;
          scopes: string[];
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          expires_at?: string | null;
          id?: string;
          key_hash: string;
          last_used_at?: string | null;
          last4: string;
          name: string;
          revoked_at?: string | null;
          scopes: string[];
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          expires_at?: string | null;
          id?: string;
          key_hash?: string;
          last_used_at?: string | null;
          last4?: string;
          name?: string;
          revoked_at?: string | null;
          scopes?: string[];
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'api_keys_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      audit_log: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          id: string;
          meta: NonNullable<Json>;
          target_ref: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          id?: string;
          meta?: NonNullable<Json>;
          target_ref?: string | null;
          workspace_id: string;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          id?: string;
          meta?: NonNullable<Json>;
          target_ref?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'audit_log_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      builtin_styles: {
        Row: {
          key: string;
          sort: number;
          tokens: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          sort: number;
          tokens: NonNullable<Json>;
        };
        Update: {
          key?: string;
          sort?: number;
          tokens?: NonNullable<Json>;
        };
        Relationships: [];
      };
      center_access_attempts: {
        Row: {
          client_key: string;
          failures: number;
          locked_until: string | null;
          updated_at: string;
          window_start: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          client_key: string;
          failures?: number;
          locked_until?: string | null;
          updated_at?: string;
          window_start?: string;
          workspace_id: string;
        };
        Update: {
          client_key?: string;
          failures?: number;
          locked_until?: string | null;
          updated_at?: string;
          window_start?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'center_access_attempts_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      center_access_grants: {
        Row: {
          created_at: string;
          expires_at: string;
          token_hash: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at?: string;
          token_hash: string;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string;
          token_hash?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'center_access_grants_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      chapters: {
        Row: {
          demo_id: string;
          id: string;
          position: number;
          title: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          demo_id: string;
          id?: string;
          position?: number;
          title?: string;
          workspace_id: string;
        };
        Update: {
          demo_id?: string;
          id?: string;
          position?: number;
          title?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'chapters_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chapters_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      console_audit: {
        Row: {
          action: string;
          actor_id: string | null;
          at: string;
          id: number;
          new_value: string | null;
          object_id: string;
          object_label: string;
          object_type: string;
          old_value: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          at?: string;
          id?: never;
          new_value?: string | null;
          object_id?: string;
          object_label?: string;
          object_type?: string;
          old_value?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          at?: string;
          id?: never;
          new_value?: string | null;
          object_id?: string;
          object_label?: string;
          object_type?: string;
          old_value?: string | null;
        };
        Relationships: [];
      };
      dataset_row_attempts: {
        Row: {
          calls: number;
          client_key: string;
          demo_id: string;
          misses: number;
          window_start: string;
        };
        ComputedFields: never;
        Insert: {
          calls?: number;
          client_key: string;
          demo_id: string;
          misses?: number;
          window_start?: string;
        };
        Update: {
          calls?: number;
          client_key?: string;
          demo_id?: string;
          misses?: number;
          window_start?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'dataset_row_attempts_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
        ];
      };
      demo_access: {
        Row: {
          ask_email: boolean;
          demo_id: string;
          domains: string[];
          expires_at: string | null;
          locked_by_rules: boolean;
          mode: string;
          password_changed_at: string | null;
          password_hash: string | null;
          updated_at: string;
          updated_by: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          ask_email?: boolean;
          demo_id: string;
          domains?: string[];
          expires_at?: string | null;
          locked_by_rules?: boolean;
          mode?: string;
          password_changed_at?: string | null;
          password_hash?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          workspace_id: string;
        };
        Update: {
          ask_email?: boolean;
          demo_id?: string;
          domains?: string[];
          expires_at?: string | null;
          locked_by_rules?: boolean;
          mode?: string;
          password_changed_at?: string | null;
          password_hash?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'demo_access_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: true;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'demo_access_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      demo_access_attempts: {
        Row: {
          client_key: string;
          demo_id: string;
          failures: number;
          locked_until: string | null;
          updated_at: string;
          window_start: string;
        };
        ComputedFields: never;
        Insert: {
          client_key: string;
          demo_id: string;
          failures?: number;
          locked_until?: string | null;
          updated_at?: string;
          window_start?: string;
        };
        Update: {
          client_key?: string;
          demo_id?: string;
          failures?: number;
          locked_until?: string | null;
          updated_at?: string;
          window_start?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'demo_access_attempts_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
        ];
      };
      demo_access_grants: {
        Row: {
          created_at: string;
          demo_id: string;
          email: string | null;
          expires_at: string;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          demo_id: string;
          email?: string | null;
          expires_at?: string;
          token_hash: string;
        };
        Update: {
          created_at?: string;
          demo_id?: string;
          email?: string | null;
          expires_at?: string;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'demo_access_grants_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
        ];
      };
      demo_access_invites: {
        Row: {
          demo_id: string;
          email: string;
          invited_at: string;
          invited_by: string | null;
          last_sent_at: string | null;
          message: string | null;
          opened_at: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          demo_id: string;
          email: string;
          invited_at?: string;
          invited_by?: string | null;
          last_sent_at?: string | null;
          message?: string | null;
          opened_at?: string | null;
          workspace_id: string;
        };
        Update: {
          demo_id?: string;
          email?: string;
          invited_at?: string;
          invited_by?: string | null;
          last_sent_at?: string | null;
          message?: string | null;
          opened_at?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'demo_access_invites_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'demo_access_invites_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      demo_addresses: {
        Row: {
          address: string;
          created_at: string;
          demo_id: string;
          retired_at: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          address: string;
          created_at?: string;
          demo_id: string;
          retired_at?: string | null;
          workspace_id: string;
        };
        Update: {
          address?: string;
          created_at?: string;
          demo_id?: string;
          retired_at?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'demo_addresses_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'demo_addresses_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      demo_agent_log: {
        Row: {
          after: Json | null;
          at: string;
          before: Json | null;
          confirm_label: string | null;
          demo_id: string;
          id: number;
          restore_ref: Json | null;
          restored_at: string | null;
          restored_by: string | null;
          run_id: string | null;
          summary_key: string;
          summary_params: NonNullable<Json>;
          tool: string;
          user_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          after?: Json | null;
          at?: string;
          before?: Json | null;
          confirm_label?: string | null;
          demo_id: string;
          id?: never;
          restore_ref?: Json | null;
          restored_at?: string | null;
          restored_by?: string | null;
          run_id?: string | null;
          summary_key: string;
          summary_params?: NonNullable<Json>;
          tool: string;
          user_id: string;
          workspace_id: string;
        };
        Update: {
          after?: Json | null;
          at?: string;
          before?: Json | null;
          confirm_label?: string | null;
          demo_id?: string;
          id?: never;
          restore_ref?: Json | null;
          restored_at?: string | null;
          restored_by?: string | null;
          run_id?: string | null;
          summary_key?: string;
          summary_params?: NonNullable<Json>;
          tool?: string;
          user_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'demo_agent_log_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'demo_agent_log_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      demo_datasets: {
        Row: {
          bindings: NonNullable<Json>;
          columns: NonNullable<Json>;
          created_at: string;
          created_by: string | null;
          demo_id: string;
          id: string;
          link_column: string | null;
          name: string;
          row_mode: string;
          rows: NonNullable<Json>;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          bindings?: NonNullable<Json>;
          columns: NonNullable<Json>;
          created_at?: string;
          created_by?: string | null;
          demo_id: string;
          id?: string;
          link_column?: string | null;
          name: string;
          row_mode?: string;
          rows?: NonNullable<Json>;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          bindings?: NonNullable<Json>;
          columns?: NonNullable<Json>;
          created_at?: string;
          created_by?: string | null;
          demo_id?: string;
          id?: string;
          link_column?: string | null;
          name?: string;
          row_mode?: string;
          rows?: NonNullable<Json>;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'demo_datasets_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: true;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'demo_datasets_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      demo_pages: {
        Row: {
          cta_label: string | null;
          cta_url: string | null;
          demo_id: string;
          description: string;
          enabled: boolean;
          indexable: boolean;
          related: boolean;
          style: string;
          title: string;
          updated_at: string;
          updated_by: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          cta_label?: string | null;
          cta_url?: string | null;
          demo_id: string;
          description?: string;
          enabled?: boolean;
          indexable?: boolean;
          related?: boolean;
          style?: string;
          title?: string;
          updated_at?: string;
          updated_by?: string | null;
          workspace_id: string;
        };
        Update: {
          cta_label?: string | null;
          cta_url?: string | null;
          demo_id?: string;
          description?: string;
          enabled?: boolean;
          indexable?: boolean;
          related?: boolean;
          style?: string;
          title?: string;
          updated_at?: string;
          updated_by?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'demo_pages_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: true;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'demo_pages_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      demo_tags: {
        Row: {
          created_at: string;
          demo_id: string;
          tag_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          demo_id: string;
          tag_id: string;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          demo_id?: string;
          tag_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'demo_tags_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'demo_tags_tag_id_fkey';
            columns: ['tag_id'];
            isOneToOne: false;
            referencedRelation: 'tags';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'demo_tags_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      demo_templates: {
        Row: {
          builtin_key: string | null;
          category: string;
          created_at: string;
          created_by: string | null;
          description: string;
          icon: string;
          id: string;
          name: string;
          structure: NonNullable<Json>;
          updated_at: string;
          with_captures: boolean;
          workspace_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          builtin_key?: string | null;
          category: string;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          icon?: string;
          id?: string;
          name: string;
          structure: NonNullable<Json>;
          updated_at?: string;
          with_captures?: boolean;
          workspace_id?: string | null;
        };
        Update: {
          builtin_key?: string | null;
          category?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          icon?: string;
          id?: string;
          name?: string;
          structure?: NonNullable<Json>;
          updated_at?: string;
          with_captures?: boolean;
          workspace_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'demo_templates_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      demo_versions: {
        Row: {
          access_mode: string | null;
          dataset_rows: Json | null;
          demo_id: string;
          id: string;
          manifest: NonNullable<Json>;
          number: number;
          public_ack: Json | null;
          published_at: string;
          published_by: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          access_mode?: string | null;
          dataset_rows?: Json | null;
          demo_id: string;
          id?: string;
          manifest: NonNullable<Json>;
          number: number;
          public_ack?: Json | null;
          published_at?: string;
          published_by?: string | null;
          workspace_id: string;
        };
        Update: {
          access_mode?: string | null;
          dataset_rows?: Json | null;
          demo_id?: string;
          id?: string;
          manifest?: NonNullable<Json>;
          number?: number;
          public_ack?: Json | null;
          published_at?: string;
          published_by?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'demo_versions_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'demo_versions_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      demos: {
        Row: {
          cover_path: string | null;
          created_at: string;
          created_by: string | null;
          current_version_id: string | null;
          deleted_at: string | null;
          device: string;
          folder_id: string | null;
          id: string;
          kind: string;
          presenter_notes: string;
          sandbox: Json | null;
          settings: NonNullable<Json>;
          status: Database['public']['Enums']['demo_status'];
          theme_id: string | null;
          title: string;
          updated_at: string;
          viewport: Json | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          cover_path?: string | null;
          created_at?: string;
          created_by?: string | null;
          current_version_id?: string | null;
          deleted_at?: string | null;
          device?: string;
          folder_id?: string | null;
          id?: string;
          kind?: string;
          presenter_notes?: string;
          sandbox?: Json | null;
          settings?: NonNullable<Json>;
          status?: Database['public']['Enums']['demo_status'];
          theme_id?: string | null;
          title?: string;
          updated_at?: string;
          viewport?: Json | null;
          workspace_id: string;
        };
        Update: {
          cover_path?: string | null;
          created_at?: string;
          created_by?: string | null;
          current_version_id?: string | null;
          deleted_at?: string | null;
          device?: string;
          folder_id?: string | null;
          id?: string;
          kind?: string;
          presenter_notes?: string;
          sandbox?: Json | null;
          settings?: NonNullable<Json>;
          status?: Database['public']['Enums']['demo_status'];
          theme_id?: string | null;
          title?: string;
          updated_at?: string;
          viewport?: Json | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'demos_current_version_fk';
            columns: ['current_version_id'];
            isOneToOne: false;
            referencedRelation: 'demo_versions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'demos_folder_id_fkey';
            columns: ['folder_id'];
            isOneToOne: false;
            referencedRelation: 'folders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'demos_theme_id_fkey';
            columns: ['theme_id'];
            isOneToOne: false;
            referencedRelation: 'themes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'demos_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      diffusions: {
        Row: {
          created_by: string | null;
          demo_id: string;
          first_at: string;
          id: string;
          kind: string;
          label: string;
          last_at: string;
          settings: NonNullable<Json>;
          uses: number;
          version_id: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_by?: string | null;
          demo_id: string;
          first_at?: string;
          id?: string;
          kind: string;
          label: string;
          last_at?: string;
          settings?: NonNullable<Json>;
          uses?: number;
          version_id?: string | null;
          workspace_id: string;
        };
        Update: {
          created_by?: string | null;
          demo_id?: string;
          first_at?: string;
          id?: string;
          kind?: string;
          label?: string;
          last_at?: string;
          settings?: NonNullable<Json>;
          uses?: number;
          version_id?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'diffusions_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'diffusions_version_id_fkey';
            columns: ['version_id'];
            isOneToOne: false;
            referencedRelation: 'demo_versions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'diffusions_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      events: {
        Row: {
          browser: string | null;
          channel: string | null;
          country: string | null;
          demo_id: string;
          device: string | null;
          embed_origin: string | null;
          hotspot_id: string | null;
          id: number;
          lang: string | null;
          link_id: string | null;
          occurred_at: string;
          os: string | null;
          props: NonNullable<Json>;
          referrer_host: string | null;
          session_id: string;
          step_id: string | null;
          step_index: number | null;
          type: string;
          version_id: string | null;
          visitor_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          browser?: string | null;
          channel?: string | null;
          country?: string | null;
          demo_id: string;
          device?: string | null;
          embed_origin?: string | null;
          hotspot_id?: string | null;
          id?: never;
          lang?: string | null;
          link_id?: string | null;
          occurred_at?: string;
          os?: string | null;
          props?: NonNullable<Json>;
          referrer_host?: string | null;
          session_id: string;
          step_id?: string | null;
          step_index?: number | null;
          type: string;
          version_id?: string | null;
          visitor_id: string;
          workspace_id: string;
        };
        Update: {
          browser?: string | null;
          channel?: string | null;
          country?: string | null;
          demo_id?: string;
          device?: string | null;
          embed_origin?: string | null;
          hotspot_id?: string | null;
          id?: never;
          lang?: string | null;
          link_id?: string | null;
          occurred_at?: string;
          os?: string | null;
          props?: NonNullable<Json>;
          referrer_host?: string | null;
          session_id?: string;
          step_id?: string | null;
          step_index?: number | null;
          type?: string;
          version_id?: string | null;
          visitor_id?: string;
          workspace_id?: string;
        };
        Relationships: [];
      };
      events_2026_12: {
        Row: {
          browser: string | null;
          channel: string | null;
          country: string | null;
          demo_id: string;
          device: string | null;
          embed_origin: string | null;
          hotspot_id: string | null;
          id: number;
          lang: string | null;
          link_id: string | null;
          occurred_at: string;
          os: string | null;
          props: NonNullable<Json>;
          referrer_host: string | null;
          session_id: string;
          step_id: string | null;
          step_index: number | null;
          type: string;
          version_id: string | null;
          visitor_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          browser?: string | null;
          channel?: string | null;
          country?: string | null;
          demo_id: string;
          device?: string | null;
          embed_origin?: string | null;
          hotspot_id?: string | null;
          id?: never;
          lang?: string | null;
          link_id?: string | null;
          occurred_at?: string;
          os?: string | null;
          props?: NonNullable<Json>;
          referrer_host?: string | null;
          session_id: string;
          step_id?: string | null;
          step_index?: number | null;
          type: string;
          version_id?: string | null;
          visitor_id: string;
          workspace_id: string;
        };
        Update: {
          browser?: string | null;
          channel?: string | null;
          country?: string | null;
          demo_id?: string;
          device?: string | null;
          embed_origin?: string | null;
          hotspot_id?: string | null;
          id?: never;
          lang?: string | null;
          link_id?: string | null;
          occurred_at?: string;
          os?: string | null;
          props?: NonNullable<Json>;
          referrer_host?: string | null;
          session_id?: string;
          step_id?: string | null;
          step_index?: number | null;
          type?: string;
          version_id?: string | null;
          visitor_id?: string;
          workspace_id?: string;
        };
        Relationships: [];
      };
      events_2027_01: {
        Row: {
          browser: string | null;
          channel: string | null;
          country: string | null;
          demo_id: string;
          device: string | null;
          embed_origin: string | null;
          hotspot_id: string | null;
          id: number;
          lang: string | null;
          link_id: string | null;
          occurred_at: string;
          os: string | null;
          props: NonNullable<Json>;
          referrer_host: string | null;
          session_id: string;
          step_id: string | null;
          step_index: number | null;
          type: string;
          version_id: string | null;
          visitor_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          browser?: string | null;
          channel?: string | null;
          country?: string | null;
          demo_id: string;
          device?: string | null;
          embed_origin?: string | null;
          hotspot_id?: string | null;
          id?: never;
          lang?: string | null;
          link_id?: string | null;
          occurred_at?: string;
          os?: string | null;
          props?: NonNullable<Json>;
          referrer_host?: string | null;
          session_id: string;
          step_id?: string | null;
          step_index?: number | null;
          type: string;
          version_id?: string | null;
          visitor_id: string;
          workspace_id: string;
        };
        Update: {
          browser?: string | null;
          channel?: string | null;
          country?: string | null;
          demo_id?: string;
          device?: string | null;
          embed_origin?: string | null;
          hotspot_id?: string | null;
          id?: never;
          lang?: string | null;
          link_id?: string | null;
          occurred_at?: string;
          os?: string | null;
          props?: NonNullable<Json>;
          referrer_host?: string | null;
          session_id?: string;
          step_id?: string | null;
          step_index?: number | null;
          type?: string;
          version_id?: string | null;
          visitor_id?: string;
          workspace_id?: string;
        };
        Relationships: [];
      };
      events_2027_02: {
        Row: {
          browser: string | null;
          channel: string | null;
          country: string | null;
          demo_id: string;
          device: string | null;
          embed_origin: string | null;
          hotspot_id: string | null;
          id: number;
          lang: string | null;
          link_id: string | null;
          occurred_at: string;
          os: string | null;
          props: NonNullable<Json>;
          referrer_host: string | null;
          session_id: string;
          step_id: string | null;
          step_index: number | null;
          type: string;
          version_id: string | null;
          visitor_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          browser?: string | null;
          channel?: string | null;
          country?: string | null;
          demo_id: string;
          device?: string | null;
          embed_origin?: string | null;
          hotspot_id?: string | null;
          id?: never;
          lang?: string | null;
          link_id?: string | null;
          occurred_at?: string;
          os?: string | null;
          props?: NonNullable<Json>;
          referrer_host?: string | null;
          session_id: string;
          step_id?: string | null;
          step_index?: number | null;
          type: string;
          version_id?: string | null;
          visitor_id: string;
          workspace_id: string;
        };
        Update: {
          browser?: string | null;
          channel?: string | null;
          country?: string | null;
          demo_id?: string;
          device?: string | null;
          embed_origin?: string | null;
          hotspot_id?: string | null;
          id?: never;
          lang?: string | null;
          link_id?: string | null;
          occurred_at?: string;
          os?: string | null;
          props?: NonNullable<Json>;
          referrer_host?: string | null;
          session_id?: string;
          step_id?: string | null;
          step_index?: number | null;
          type?: string;
          version_id?: string | null;
          visitor_id?: string;
          workspace_id?: string;
        };
        Relationships: [];
      };
      events_default: {
        Row: {
          browser: string | null;
          channel: string | null;
          country: string | null;
          demo_id: string;
          device: string | null;
          embed_origin: string | null;
          hotspot_id: string | null;
          id: number;
          lang: string | null;
          link_id: string | null;
          occurred_at: string;
          os: string | null;
          props: NonNullable<Json>;
          referrer_host: string | null;
          session_id: string;
          step_id: string | null;
          step_index: number | null;
          type: string;
          version_id: string | null;
          visitor_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          browser?: string | null;
          channel?: string | null;
          country?: string | null;
          demo_id: string;
          device?: string | null;
          embed_origin?: string | null;
          hotspot_id?: string | null;
          id?: never;
          lang?: string | null;
          link_id?: string | null;
          occurred_at?: string;
          os?: string | null;
          props?: NonNullable<Json>;
          referrer_host?: string | null;
          session_id: string;
          step_id?: string | null;
          step_index?: number | null;
          type: string;
          version_id?: string | null;
          visitor_id: string;
          workspace_id: string;
        };
        Update: {
          browser?: string | null;
          channel?: string | null;
          country?: string | null;
          demo_id?: string;
          device?: string | null;
          embed_origin?: string | null;
          hotspot_id?: string | null;
          id?: never;
          lang?: string | null;
          link_id?: string | null;
          occurred_at?: string;
          os?: string | null;
          props?: NonNullable<Json>;
          referrer_host?: string | null;
          session_id?: string;
          step_id?: string | null;
          step_index?: number | null;
          type?: string;
          version_id?: string | null;
          visitor_id?: string;
          workspace_id?: string;
        };
        Relationships: [];
      };
      export_log: {
        Row: {
          actor_id: string | null;
          api_key_id: string | null;
          created_at: string;
          demo_id: string | null;
          demo_title: string | null;
          format: string;
          id: string;
          origin: string;
          reason: string | null;
          result: string;
          size_bytes: number | null;
          version_id: string | null;
          version_number: number | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          api_key_id?: string | null;
          created_at?: string;
          demo_id?: string | null;
          demo_title?: string | null;
          format: string;
          id?: string;
          origin?: string;
          reason?: string | null;
          result?: string;
          size_bytes?: number | null;
          version_id?: string | null;
          version_number?: number | null;
          workspace_id: string;
        };
        Update: {
          actor_id?: string | null;
          api_key_id?: string | null;
          created_at?: string;
          demo_id?: string | null;
          demo_title?: string | null;
          format?: string;
          id?: string;
          origin?: string;
          reason?: string | null;
          result?: string;
          size_bytes?: number | null;
          version_id?: string | null;
          version_number?: number | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'export_log_api_key_id_fkey';
            columns: ['api_key_id'];
            isOneToOne: false;
            referencedRelation: 'api_keys';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'export_log_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'export_log_version_id_fkey';
            columns: ['version_id'];
            isOneToOne: false;
            referencedRelation: 'demo_versions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'export_log_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      extension_connects: {
        Row: {
          code_digest: string | null;
          created_at: string;
          id: number;
          user_id: string;
        };
        Insert: {
          code_digest?: string | null;
          created_at?: string;
          id?: never;
          user_id: string;
        };
        Update: {
          code_digest?: string | null;
          created_at?: string;
          id?: never;
          user_id?: string;
        };
        Relationships: [];
      };
      folder_members: {
        Row: {
          created_at: string;
          folder_id: string;
          user_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          folder_id: string;
          user_id: string;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          folder_id?: string;
          user_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'folder_members_folder_id_fkey';
            columns: ['folder_id'];
            isOneToOne: false;
            referencedRelation: 'folders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'folder_members_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      folders: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          parent_id: string | null;
          restricted: boolean;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          parent_id?: string | null;
          restricted?: boolean;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          parent_id?: string | null;
          restricted?: boolean;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'folders_parent_id_fkey';
            columns: ['parent_id'];
            isOneToOne: false;
            referencedRelation: 'folders';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'folders_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      forms: {
        Row: {
          consent_text: string;
          created_at: string;
          demo_id: string | null;
          description: string;
          fields: NonNullable<Json>;
          id: string;
          skippable: boolean;
          submit_label: string;
          title: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          consent_text?: string;
          created_at?: string;
          demo_id?: string | null;
          description?: string;
          fields?: NonNullable<Json>;
          id?: string;
          skippable?: boolean;
          submit_label?: string;
          title?: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          consent_text?: string;
          created_at?: string;
          demo_id?: string | null;
          description?: string;
          fields?: NonNullable<Json>;
          id?: string;
          skippable?: boolean;
          submit_label?: string;
          title?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'forms_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'forms_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      glossary_terms: {
        Row: {
          created_at: string;
          created_by: string | null;
          definition: string;
          forms: string[];
          id: string;
          old_term: string | null;
          term: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          definition: string;
          forms?: string[];
          id?: string;
          old_term?: string | null;
          term: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          definition?: string;
          forms?: string[];
          id?: string;
          old_term?: string | null;
          term?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'glossary_terms_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      help_articles: {
        Row: {
          slug: string;
        };
        ComputedFields: never;
        Insert: {
          slug: string;
        };
        Update: {
          slug?: string;
        };
        Relationships: [];
      };
      help_feedback: {
        Row: {
          article: string;
          no: number;
          updated_at: string;
          yes: number;
        };
        ComputedFields: never;
        Insert: {
          article: string;
          no?: number;
          updated_at?: string;
          yes?: number;
        };
        Update: {
          article?: string;
          no?: number;
          updated_at?: string;
          yes?: number;
        };
        Relationships: [];
      };
      help_feedback_entries: {
        Row: {
          article: string;
          author_id: string | null;
          backlog_item_id: string | null;
          comment: string | null;
          comment_at: string | null;
          comment_status: string | null;
          created_at: string;
          helpful: boolean;
          id: string;
          is_current: boolean;
          page: string;
          workspace_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          article: string;
          author_id?: string | null;
          backlog_item_id?: string | null;
          comment?: string | null;
          comment_at?: string | null;
          comment_status?: string | null;
          created_at?: string;
          helpful: boolean;
          id?: string;
          is_current?: boolean;
          page?: string;
          workspace_id?: string | null;
        };
        Update: {
          article?: string;
          author_id?: string | null;
          backlog_item_id?: string | null;
          comment?: string | null;
          comment_at?: string | null;
          comment_status?: string | null;
          created_at?: string;
          helpful?: boolean;
          id?: string;
          is_current?: boolean;
          page?: string;
          workspace_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'help_feedback_entries_article_fkey';
            columns: ['article'];
            isOneToOne: false;
            referencedRelation: 'help_articles';
            referencedColumns: ['slug'];
          },
          {
            foreignKeyName: 'help_feedback_entries_backlog_item_id_fkey';
            columns: ['backlog_item_id'];
            isOneToOne: false;
            referencedRelation: 'improvement_items';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'help_feedback_entries_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      hotspot_trash: {
        Row: {
          deleted_at: string;
          deleted_by: string | null;
          demo_id: string;
          id: string;
          items: NonNullable<Json>;
          restored_at: string | null;
          restored_by: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          deleted_at?: string;
          deleted_by?: string | null;
          demo_id: string;
          id?: string;
          items: NonNullable<Json>;
          restored_at?: string | null;
          restored_by?: string | null;
          workspace_id: string;
        };
        Update: {
          deleted_at?: string;
          deleted_by?: string | null;
          demo_id?: string;
          id?: string;
          items?: NonNullable<Json>;
          restored_at?: string | null;
          restored_by?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'hotspot_trash_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'hotspot_trash_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      hotspots: {
        Row: {
          action: NonNullable<Json>;
          body: string;
          created_at: string;
          cta: Json | null;
          demo_id: string;
          h: number;
          id: string;
          placement: string;
          position: number;
          pulse: boolean;
          sel: string | null;
          step_id: string;
          style: string;
          title: string;
          updated_at: string;
          w: number;
          workspace_id: string;
          x: number;
          y: number;
        };
        ComputedFields: never;
        Insert: {
          action?: NonNullable<Json>;
          body?: string;
          created_at?: string;
          cta?: Json | null;
          demo_id: string;
          h?: number;
          id?: string;
          placement?: string;
          position?: number;
          pulse?: boolean;
          sel?: string | null;
          step_id: string;
          style?: string;
          title?: string;
          updated_at?: string;
          w?: number;
          workspace_id: string;
          x: number;
          y: number;
        };
        Update: {
          action?: NonNullable<Json>;
          body?: string;
          created_at?: string;
          cta?: Json | null;
          demo_id?: string;
          h?: number;
          id?: string;
          placement?: string;
          position?: number;
          pulse?: boolean;
          sel?: string | null;
          step_id?: string;
          style?: string;
          title?: string;
          updated_at?: string;
          w?: number;
          workspace_id?: string;
          x?: number;
          y?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'hotspots_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'hotspots_step_id_fkey';
            columns: ['step_id'];
            isOneToOne: false;
            referencedRelation: 'steps';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'hotspots_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      html_page_security: {
        Row: {
          created_at: string;
          path: string;
          security: NonNullable<Json>;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          path: string;
          security: NonNullable<Json>;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          path?: string;
          security?: NonNullable<Json>;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'html_page_security_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      improvement_history: {
        Row: {
          actor_id: string | null;
          at: string;
          id: number;
          item_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          at?: string;
          id?: never;
          item_id: string;
          status: string;
        };
        Update: {
          actor_id?: string | null;
          at?: string;
          id?: never;
          item_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'improvement_history_item_id_fkey';
            columns: ['item_id'];
            isOneToOne: false;
            referencedRelation: 'improvement_items';
            referencedColumns: ['id'];
          },
        ];
      };
      improvement_items: {
        Row: {
          announced_at: string | null;
          article: string | null;
          created_at: string;
          created_by: string | null;
          description: string;
          github_url: string | null;
          id: string;
          note: string;
          priority: string;
          reject_reason: string | null;
          status: string;
          title: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          announced_at?: string | null;
          article?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          github_url?: string | null;
          id?: string;
          note?: string;
          priority?: string;
          reject_reason?: string | null;
          status?: string;
          title: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          announced_at?: string | null;
          article?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          github_url?: string | null;
          id?: string;
          note?: string;
          priority?: string;
          reject_reason?: string | null;
          status?: string;
          title?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'improvement_items_article_fkey';
            columns: ['article'];
            isOneToOne: false;
            referencedRelation: 'help_articles';
            referencedColumns: ['slug'];
          },
        ];
      };
      invitation_requests: {
        Row: {
          created_at: string;
          email: string;
          handled_at: string | null;
          id: string;
          ip: string | null;
          token: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email: string;
          handled_at?: string | null;
          id?: string;
          ip?: string | null;
          token: string;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          handled_at?: string | null;
          id?: string;
          ip?: string | null;
          token?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'invitation_requests_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      invitation_tombstones: {
        Row: {
          at: string;
          email: string;
          invited_by: string | null;
          reason: string;
          role: Database['public']['Enums']['workspace_role'] | null;
          token: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          at?: string;
          email: string;
          invited_by?: string | null;
          reason: string;
          role?: Database['public']['Enums']['workspace_role'] | null;
          token: string;
          workspace_id: string;
        };
        Update: {
          at?: string;
          email?: string;
          invited_by?: string | null;
          reason?: string;
          role?: Database['public']['Enums']['workspace_role'] | null;
          token?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'invitation_tombstones_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      invitations: {
        Row: {
          accepted_at: string | null;
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
          invited_by: string | null;
          resent_at: string | null;
          role: Database['public']['Enums']['workspace_role'];
          send_error: string | null;
          sent_at: string | null;
          token: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          created_at?: string;
          email: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          resent_at?: string | null;
          role?: Database['public']['Enums']['workspace_role'];
          send_error?: string | null;
          sent_at?: string | null;
          token?: string;
          workspace_id: string;
        };
        Update: {
          accepted_at?: string | null;
          created_at?: string;
          email?: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          resent_at?: string | null;
          role?: Database['public']['Enums']['workspace_role'];
          send_error?: string | null;
          sent_at?: string | null;
          token?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'invitations_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      leads: {
        Row: {
          consent: boolean;
          created_at: string;
          demo_id: string | null;
          email: string;
          fields: NonNullable<Json>;
          id: string;
          link_id: string | null;
          version_id: string | null;
          visitor_id: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          consent?: boolean;
          created_at?: string;
          demo_id?: string | null;
          email: string;
          fields?: NonNullable<Json>;
          id?: string;
          link_id?: string | null;
          version_id?: string | null;
          visitor_id?: string | null;
          workspace_id: string;
        };
        Update: {
          consent?: boolean;
          created_at?: string;
          demo_id?: string | null;
          email?: string;
          fields?: NonNullable<Json>;
          id?: string;
          link_id?: string | null;
          version_id?: string | null;
          visitor_id?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'leads_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leads_link_id_fkey';
            columns: ['link_id'];
            isOneToOne: false;
            referencedRelation: 'share_links';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leads_version_id_fkey';
            columns: ['version_id'];
            isOneToOne: false;
            referencedRelation: 'demo_versions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leads_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      learn_progress: {
        Row: {
          done_at: string;
          module: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          done_at?: string;
          module: string;
          user_id?: string;
        };
        Update: {
          done_at?: string;
          module?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      learner_certificates: {
        Row: {
          id: number;
          issued_at: string;
          learner_id: string;
          path_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: never;
          issued_at?: string;
          learner_id: string;
          path_id: string;
          workspace_id: string;
        };
        Update: {
          id?: never;
          issued_at?: string;
          learner_id?: string;
          path_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'learner_certificates_learner_id_fkey';
            columns: ['learner_id'];
            isOneToOne: false;
            referencedRelation: 'learners';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'learner_certificates_path_id_fkey';
            columns: ['path_id'];
            isOneToOne: false;
            referencedRelation: 'paths';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'learner_certificates_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      learner_overrides: {
        Row: {
          demo_id: string;
          extra_attempts: number;
          learner_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          demo_id: string;
          extra_attempts?: number;
          learner_id: string;
          workspace_id: string;
        };
        Update: {
          demo_id?: string;
          extra_attempts?: number;
          learner_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'learner_overrides_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'learner_overrides_learner_id_fkey';
            columns: ['learner_id'];
            isOneToOne: false;
            referencedRelation: 'learners';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'learner_overrides_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      learner_reminders: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          learner_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          learner_id: string;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          learner_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'learner_reminders_learner_id_fkey';
            columns: ['learner_id'];
            isOneToOne: false;
            referencedRelation: 'learners';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'learner_reminders_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      learner_visitors: {
        Row: {
          created_at: string;
          learner_id: string;
          visitor_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          learner_id: string;
          visitor_id: string;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          learner_id?: string;
          visitor_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'learner_visitors_learner_id_fkey';
            columns: ['learner_id'];
            isOneToOne: false;
            referencedRelation: 'learners';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'learner_visitors_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      learners: {
        Row: {
          created_at: string;
          email: string | null;
          full_name: string;
          id: string;
          last_seen_at: string;
          share_link_id: string | null;
          source: string;
          structure_id: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email?: string | null;
          full_name?: string;
          id?: string;
          last_seen_at?: string;
          share_link_id?: string | null;
          source: string;
          structure_id?: string | null;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          full_name?: string;
          id?: string;
          last_seen_at?: string;
          share_link_id?: string | null;
          source?: string;
          structure_id?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'learners_share_link_id_fkey';
            columns: ['share_link_id'];
            isOneToOne: true;
            referencedRelation: 'share_links';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'learners_structure_id_fkey';
            columns: ['structure_id'];
            isOneToOne: false;
            referencedRelation: 'structures';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'learners_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      media_files: {
        Row: {
          created_at: string;
          created_by: string | null;
          height: number | null;
          id: string;
          kind: string;
          mime: string;
          name: string;
          path: string;
          size_bytes: number;
          width: number | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          height?: number | null;
          id?: string;
          kind: string;
          mime: string;
          name: string;
          path: string;
          size_bytes?: number;
          width?: number | null;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          height?: number | null;
          id?: string;
          kind?: string;
          mime?: string;
          name?: string;
          path?: string;
          size_bytes?: number;
          width?: number | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'media_files_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      members: {
        Row: {
          created_at: string;
          role: Database['public']['Enums']['workspace_role'];
          user_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          role?: Database['public']['Enums']['workspace_role'];
          user_id: string;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          role?: Database['public']['Enums']['workspace_role'];
          user_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'members_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      news_seen: {
        Row: {
          last_seen_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          last_seen_at?: string;
          user_id: string;
        };
        Update: {
          last_seen_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      notification_mutes: {
        Row: {
          created_at: string;
          demo_id: string;
          user_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          demo_id: string;
          user_id?: string;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          demo_id?: string;
          user_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notification_mutes_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notification_mutes_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      notification_settings: {
        Row: {
          alert_email_cleared_at: string | null;
          email: boolean;
          email_frequency: string;
          email_prefs: NonNullable<Json>;
          prefs: NonNullable<Json>;
          timezone: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          alert_email_cleared_at?: string | null;
          email?: boolean;
          email_frequency?: string;
          email_prefs?: NonNullable<Json>;
          prefs?: NonNullable<Json>;
          timezone?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          alert_email_cleared_at?: string | null;
          email?: boolean;
          email_frequency?: string;
          email_prefs?: NonNullable<Json>;
          prefs?: NonNullable<Json>;
          timezone?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          actor_id: string | null;
          alert_id: string | null;
          comment_id: string | null;
          created_at: string;
          data: NonNullable<Json>;
          demo_id: string | null;
          email_forced: boolean;
          emailed_at: string | null;
          id: string;
          kind: string;
          read_at: string | null;
          step_id: string | null;
          user_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          alert_id?: string | null;
          comment_id?: string | null;
          created_at?: string;
          data?: NonNullable<Json>;
          demo_id?: string | null;
          email_forced?: boolean;
          emailed_at?: string | null;
          id?: string;
          kind: string;
          read_at?: string | null;
          step_id?: string | null;
          user_id: string;
          workspace_id: string;
        };
        Update: {
          actor_id?: string | null;
          alert_id?: string | null;
          comment_id?: string | null;
          created_at?: string;
          data?: NonNullable<Json>;
          demo_id?: string | null;
          email_forced?: boolean;
          emailed_at?: string | null;
          id?: string;
          kind?: string;
          read_at?: string | null;
          step_id?: string | null;
          user_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_alert_id_fkey';
            columns: ['alert_id'];
            isOneToOne: false;
            referencedRelation: 'alerts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_comment_id_fkey';
            columns: ['comment_id'];
            isOneToOne: false;
            referencedRelation: 'step_comments';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_step_id_fkey';
            columns: ['step_id'];
            isOneToOne: false;
            referencedRelation: 'steps';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      onboarding_done: {
        Row: {
          done_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          done_at?: string;
          workspace_id: string;
        };
        Update: {
          done_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'onboarding_done_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: true;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      onboarding_prefs: {
        Row: {
          hidden_at: string | null;
          user_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          hidden_at?: string | null;
          user_id?: string;
          workspace_id: string;
        };
        Update: {
          hidden_at?: string | null;
          user_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'onboarding_prefs_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      path_modules: {
        Row: {
          demo_id: string;
          path_id: string;
          position: number;
          required: boolean;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          demo_id: string;
          path_id: string;
          position?: number;
          required?: boolean;
          workspace_id: string;
        };
        Update: {
          demo_id?: string;
          path_id?: string;
          position?: number;
          required?: boolean;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'path_modules_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'path_modules_path_id_fkey';
            columns: ['path_id'];
            isOneToOne: false;
            referencedRelation: 'paths';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'path_modules_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      paths: {
        Row: {
          created_at: string;
          description: string;
          goal: number;
          id: string;
          ordered: boolean;
          title: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string;
          goal?: number;
          id?: string;
          ordered?: boolean;
          title?: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          goal?: number;
          id?: string;
          ordered?: boolean;
          title?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'paths_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      plans: {
        Row: {
          code: string;
          limits: NonNullable<Json>;
          name: string;
          sort: number;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          limits?: NonNullable<Json>;
          name: string;
          sort?: number;
        };
        Update: {
          code?: string;
          limits?: NonNullable<Json>;
          name?: string;
          sort?: number;
        };
        Relationships: [];
      };
      platform_admins: {
        Row: {
          added_at: string;
          added_by: string | null;
          role: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          added_at?: string;
          added_by?: string | null;
          role?: string;
          user_id: string;
        };
        Update: {
          added_at?: string;
          added_by?: string | null;
          role?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      present_remotes: {
        Row: {
          channel_key: string;
          code_expires_at: string | null;
          code_hash: string | null;
          created_at: string;
          demo_id: string;
          ended_at: string | null;
          expires_at: string;
          failures: number;
          id: string;
          owner: string;
          paired_at: string | null;
          token_hash: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          channel_key: string;
          code_expires_at?: string | null;
          code_hash?: string | null;
          created_at?: string;
          demo_id: string;
          ended_at?: string | null;
          expires_at?: string;
          failures?: number;
          id?: string;
          owner: string;
          paired_at?: string | null;
          token_hash?: string | null;
          workspace_id: string;
        };
        Update: {
          channel_key?: string;
          code_expires_at?: string | null;
          code_hash?: string | null;
          created_at?: string;
          demo_id?: string;
          ended_at?: string | null;
          expires_at?: string;
          failures?: number;
          id?: string;
          owner?: string;
          paired_at?: string | null;
          token_hash?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'present_remotes_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'present_remotes_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      present_reports: {
        Row: {
          created_at: string;
          demo_id: string;
          duration_s: number;
          id: string;
          mode: string | null;
          notes_changed: number;
          owner: string;
          started_at: string;
          steps: NonNullable<Json>;
          target_min: number | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          demo_id: string;
          duration_s: number;
          id?: string;
          mode?: string | null;
          notes_changed?: number;
          owner?: string;
          started_at: string;
          steps?: NonNullable<Json>;
          target_min?: number | null;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          demo_id?: string;
          duration_s?: number;
          id?: string;
          mode?: string | null;
          notes_changed?: number;
          owner?: string;
          started_at?: string;
          steps?: NonNullable<Json>;
          target_min?: number | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'present_reports_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'present_reports_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      product_news: {
        Row: {
          article: string | null;
          body: string;
          created_at: string;
          created_by: string | null;
          id: string;
          item_id: string | null;
          published_at: string | null;
          state: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          article?: string | null;
          body: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          item_id?: string | null;
          published_at?: string | null;
          state?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          article?: string | null;
          body?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          item_id?: string | null;
          published_at?: string | null;
          state?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'product_news_article_fkey';
            columns: ['article'];
            isOneToOne: false;
            referencedRelation: 'help_articles';
            referencedColumns: ['slug'];
          },
          {
            foreignKeyName: 'product_news_item_id_fkey';
            columns: ['item_id'];
            isOneToOne: false;
            referencedRelation: 'improvement_items';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_path: string | null;
          avatar_url: string | null;
          created_at: string;
          extension_last_capture_at: string | null;
          extension_last_demo: string | null;
          extension_seen_at: string | null;
          extension_version: string | null;
          full_name: string;
          id: string;
          locale: string;
          prefs: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_path?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          extension_last_capture_at?: string | null;
          extension_last_demo?: string | null;
          extension_seen_at?: string | null;
          extension_version?: string | null;
          full_name?: string;
          id: string;
          locale?: string;
          prefs?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          avatar_path?: string | null;
          avatar_url?: string | null;
          created_at?: string;
          extension_last_capture_at?: string | null;
          extension_last_demo?: string | null;
          extension_seen_at?: string | null;
          extension_version?: string | null;
          full_name?: string;
          id?: string;
          locale?: string;
          prefs?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'profiles_extension_last_demo_fkey';
            columns: ['extension_last_demo'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
        ];
      };
      quiz_attempts: {
        Row: {
          answers: NonNullable<Json>;
          correct: number;
          created_at: string;
          demo_id: string;
          id: string;
          link_id: string | null;
          passed: boolean;
          score: number;
          session_id: string | null;
          total: number;
          version_id: string;
          visitor_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          answers: NonNullable<Json>;
          correct: number;
          created_at?: string;
          demo_id: string;
          id?: string;
          link_id?: string | null;
          passed: boolean;
          score: number;
          session_id?: string | null;
          total: number;
          version_id: string;
          visitor_id: string;
          workspace_id: string;
        };
        Update: {
          answers?: NonNullable<Json>;
          correct?: number;
          created_at?: string;
          demo_id?: string;
          id?: string;
          link_id?: string | null;
          passed?: boolean;
          score?: number;
          session_id?: string | null;
          total?: number;
          version_id?: string;
          visitor_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'quiz_attempts_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'quiz_attempts_link_id_fkey';
            columns: ['link_id'];
            isOneToOne: false;
            referencedRelation: 'share_links';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'quiz_attempts_version_id_fkey';
            columns: ['version_id'];
            isOneToOne: false;
            referencedRelation: 'demo_versions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'quiz_attempts_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      quiz_questions: {
        Row: {
          answers: NonNullable<Json>;
          created_at: string;
          demo_id: string;
          explanation: string;
          id: string;
          points: number;
          position: number;
          prompt: string;
          step_id: string | null;
          type: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          answers?: NonNullable<Json>;
          created_at?: string;
          demo_id: string;
          explanation?: string;
          id?: string;
          points?: number;
          position?: number;
          prompt?: string;
          step_id?: string | null;
          type?: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          answers?: NonNullable<Json>;
          created_at?: string;
          demo_id?: string;
          explanation?: string;
          id?: string;
          points?: number;
          position?: number;
          prompt?: string;
          step_id?: string | null;
          type?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'quiz_questions_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'quiz_questions_step_id_fkey';
            columns: ['step_id'];
            isOneToOne: false;
            referencedRelation: 'steps';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'quiz_questions_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      quiz_trash: {
        Row: {
          deleted_at: string;
          deleted_by: string | null;
          demo_id: string;
          id: string;
          items: NonNullable<Json>;
          kind: string;
          restored_at: string | null;
          restored_by: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          deleted_at?: string;
          deleted_by?: string | null;
          demo_id: string;
          id?: string;
          items: NonNullable<Json>;
          kind: string;
          restored_at?: string | null;
          restored_by?: string | null;
          workspace_id: string;
        };
        Update: {
          deleted_at?: string;
          deleted_by?: string | null;
          demo_id?: string;
          id?: string;
          items?: NonNullable<Json>;
          kind?: string;
          restored_at?: string | null;
          restored_by?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'quiz_trash_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'quiz_trash_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      segments: {
        Row: {
          conditions: NonNullable<Json>;
          created_at: string;
          created_by: string | null;
          id: string;
          match: string;
          name: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          conditions: NonNullable<Json>;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          match?: string;
          name: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          conditions?: NonNullable<Json>;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          match?: string;
          name?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'segments_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      share_links: {
        Row: {
          cohort: string;
          created_at: string;
          created_by: string | null;
          cta_label: string | null;
          cta_url: string | null;
          dataset_row: number | null;
          demo_id: string;
          expires_at: string | null;
          id: string;
          is_active: boolean;
          name: string;
          page_code: string | null;
          page_enabled: boolean;
          page_message: string;
          page_title: string;
          signed_by: string | null;
          token: string;
          variables: NonNullable<Json>;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          cohort?: string;
          created_at?: string;
          created_by?: string | null;
          cta_label?: string | null;
          cta_url?: string | null;
          dataset_row?: number | null;
          demo_id: string;
          expires_at?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          page_code?: string | null;
          page_enabled?: boolean;
          page_message?: string;
          page_title?: string;
          signed_by?: string | null;
          token?: string;
          variables?: NonNullable<Json>;
          workspace_id: string;
        };
        Update: {
          cohort?: string;
          created_at?: string;
          created_by?: string | null;
          cta_label?: string | null;
          cta_url?: string | null;
          dataset_row?: number | null;
          demo_id?: string;
          expires_at?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          page_code?: string | null;
          page_enabled?: boolean;
          page_message?: string;
          page_title?: string;
          signed_by?: string | null;
          token?: string;
          variables?: NonNullable<Json>;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'share_links_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'share_links_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      share_rules: {
        Row: {
          exports_allowed: boolean;
          max_link_days: number | null;
          modes: string[];
          publish_role: string;
          updated_at: string;
          updated_by: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          exports_allowed?: boolean;
          max_link_days?: number | null;
          modes?: string[];
          publish_role?: string;
          updated_at?: string;
          updated_by?: string | null;
          workspace_id: string;
        };
        Update: {
          exports_allowed?: boolean;
          max_link_days?: number | null;
          modes?: string[];
          publish_role?: string;
          updated_at?: string;
          updated_by?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'share_rules_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: true;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      step_comments: {
        Row: {
          author_id: string | null;
          body: string;
          created_at: string;
          demo_id: string;
          id: string;
          resolved_at: string | null;
          resolved_by: string | null;
          step_id: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          body: string;
          created_at?: string;
          demo_id: string;
          id?: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
          step_id: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          author_id?: string | null;
          body?: string;
          created_at?: string;
          demo_id?: string;
          id?: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
          step_id?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'step_comments_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'step_comments_step_id_fkey';
            columns: ['step_id'];
            isOneToOne: false;
            referencedRelation: 'steps';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'step_comments_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      steps: {
        Row: {
          alt_text: string | null;
          before_blurs: NonNullable<Json>;
          before_image_height: number | null;
          before_image_path: string | null;
          before_image_width: number | null;
          blurs: NonNullable<Json>;
          body: string;
          chapter_id: string | null;
          created_at: string;
          cta: Json | null;
          deleted_at: string | null;
          deleted_by: string | null;
          demo_id: string;
          element_meta: NonNullable<Json>;
          gate_form_id: string | null;
          html_live_path: string | null;
          html_meta: NonNullable<Json>;
          html_ops: NonNullable<Json>;
          html_path: string | null;
          id: string;
          image_height: number | null;
          image_path: string | null;
          image_width: number | null;
          kind: Database['public']['Enums']['step_kind'];
          options: NonNullable<Json>;
          original: Json | null;
          page_title: string | null;
          page_url: string | null;
          position: number;
          presenter_notes: string;
          snapshot_path: string | null;
          title: string;
          to_capture: boolean;
          updated_at: string;
          video: NonNullable<Json>;
          video_duration_ms: number | null;
          video_path: string | null;
          voice_autoplay: boolean;
          voice_duration_ms: number | null;
          voice_path: string | null;
          voice_transcript: string | null;
          webcam_path: string | null;
          workspace_id: string;
          zoom: Json | null;
        };
        ComputedFields: never;
        Insert: {
          alt_text?: string | null;
          before_blurs?: NonNullable<Json>;
          before_image_height?: number | null;
          before_image_path?: string | null;
          before_image_width?: number | null;
          blurs?: NonNullable<Json>;
          body?: string;
          chapter_id?: string | null;
          created_at?: string;
          cta?: Json | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          demo_id: string;
          element_meta?: NonNullable<Json>;
          gate_form_id?: string | null;
          html_live_path?: string | null;
          html_meta?: NonNullable<Json>;
          html_ops?: NonNullable<Json>;
          html_path?: string | null;
          id?: string;
          image_height?: number | null;
          image_path?: string | null;
          image_width?: number | null;
          kind?: Database['public']['Enums']['step_kind'];
          options?: NonNullable<Json>;
          original?: Json | null;
          page_title?: string | null;
          page_url?: string | null;
          position?: number;
          presenter_notes?: string;
          snapshot_path?: string | null;
          title?: string;
          to_capture?: boolean;
          updated_at?: string;
          video?: NonNullable<Json>;
          video_duration_ms?: number | null;
          video_path?: string | null;
          voice_autoplay?: boolean;
          voice_duration_ms?: number | null;
          voice_path?: string | null;
          voice_transcript?: string | null;
          webcam_path?: string | null;
          workspace_id: string;
          zoom?: Json | null;
        };
        Update: {
          alt_text?: string | null;
          before_blurs?: NonNullable<Json>;
          before_image_height?: number | null;
          before_image_path?: string | null;
          before_image_width?: number | null;
          blurs?: NonNullable<Json>;
          body?: string;
          chapter_id?: string | null;
          created_at?: string;
          cta?: Json | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          demo_id?: string;
          element_meta?: NonNullable<Json>;
          gate_form_id?: string | null;
          html_live_path?: string | null;
          html_meta?: NonNullable<Json>;
          html_ops?: NonNullable<Json>;
          html_path?: string | null;
          id?: string;
          image_height?: number | null;
          image_path?: string | null;
          image_width?: number | null;
          kind?: Database['public']['Enums']['step_kind'];
          options?: NonNullable<Json>;
          original?: Json | null;
          page_title?: string | null;
          page_url?: string | null;
          position?: number;
          presenter_notes?: string;
          snapshot_path?: string | null;
          title?: string;
          to_capture?: boolean;
          updated_at?: string;
          video?: NonNullable<Json>;
          video_duration_ms?: number | null;
          video_path?: string | null;
          voice_autoplay?: boolean;
          voice_duration_ms?: number | null;
          voice_path?: string | null;
          voice_transcript?: string | null;
          webcam_path?: string | null;
          workspace_id?: string;
          zoom?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: 'steps_chapter_id_fkey';
            columns: ['chapter_id'];
            isOneToOne: false;
            referencedRelation: 'chapters';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'steps_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'steps_gate_form_id_fkey';
            columns: ['gate_form_id'];
            isOneToOne: false;
            referencedRelation: 'forms';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'steps_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      storage_orphans: {
        Row: {
          bucket: string;
          created_at: string;
          id: number;
          path: string;
        };
        ComputedFields: never;
        Insert: {
          bucket: string;
          created_at?: string;
          id?: never;
          path: string;
        };
        Update: {
          bucket?: string;
          created_at?: string;
          id?: never;
          path?: string;
        };
        Relationships: [];
      };
      structures: {
        Row: {
          created_at: string;
          domains: string[];
          id: string;
          name: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          domains?: string[];
          id?: string;
          name: string;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          domains?: string[];
          id?: string;
          name?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'structures_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      subscriptions: {
        Row: {
          current_period_end: string | null;
          plan_code: string;
          provider: string | null;
          provider_ref: string | null;
          status: string;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          current_period_end?: string | null;
          plan_code: string;
          provider?: string | null;
          provider_ref?: string | null;
          status?: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          current_period_end?: string | null;
          plan_code?: string;
          provider?: string | null;
          provider_ref?: string | null;
          status?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'subscriptions_plan_code_fkey';
            columns: ['plan_code'];
            isOneToOne: false;
            referencedRelation: 'plans';
            referencedColumns: ['code'];
          },
          {
            foreignKeyName: 'subscriptions_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: true;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      survey_text_answers: {
        Row: {
          attempt_id: string;
          body: string;
          created_at: string;
          demo_id: string;
          id: string;
          question_id: string;
          visitor_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempt_id: string;
          body: string;
          created_at?: string;
          demo_id: string;
          id?: string;
          question_id: string;
          visitor_id: string;
          workspace_id: string;
        };
        Update: {
          attempt_id?: string;
          body?: string;
          created_at?: string;
          demo_id?: string;
          id?: string;
          question_id?: string;
          visitor_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'survey_text_answers_attempt_id_fkey';
            columns: ['attempt_id'];
            isOneToOne: false;
            referencedRelation: 'quiz_attempts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'survey_text_answers_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'survey_text_answers_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      tags: {
        Row: {
          color: string;
          created_at: string;
          id: string;
          name: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          color?: string;
          created_at?: string;
          id?: string;
          name: string;
          workspace_id: string;
        };
        Update: {
          color?: string;
          created_at?: string;
          id?: string;
          name?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'tags_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      themes: {
        Row: {
          builtin_key: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          is_default: boolean;
          name: string;
          tokens: NonNullable<Json>;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          builtin_key?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_default?: boolean;
          name?: string;
          tokens?: NonNullable<Json>;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          builtin_key?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_default?: boolean;
          name?: string;
          tokens?: NonNullable<Json>;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'themes_builtin_key_fkey';
            columns: ['builtin_key'];
            isOneToOne: false;
            referencedRelation: 'builtin_styles';
            referencedColumns: ['key'];
          },
          {
            foreignKeyName: 'themes_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      training_centers: {
        Row: {
          access_mode: string;
          catalog_notice: boolean;
          draft: NonNullable<Json>;
          password_changed_at: string | null;
          password_hash: string | null;
          path_first_published: NonNullable<Json>;
          public_page: NonNullable<Json>;
          public_page_enabled: boolean;
          published: Json | null;
          published_at: string | null;
          slug: string;
          updated_at: string;
          updated_by: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          access_mode?: string;
          catalog_notice?: boolean;
          draft?: NonNullable<Json>;
          password_changed_at?: string | null;
          password_hash?: string | null;
          path_first_published?: NonNullable<Json>;
          public_page?: NonNullable<Json>;
          public_page_enabled?: boolean;
          published?: Json | null;
          published_at?: string | null;
          slug: string;
          updated_at?: string;
          updated_by?: string | null;
          workspace_id: string;
        };
        Update: {
          access_mode?: string;
          catalog_notice?: boolean;
          draft?: NonNullable<Json>;
          password_changed_at?: string | null;
          password_hash?: string | null;
          path_first_published?: NonNullable<Json>;
          public_page?: NonNullable<Json>;
          public_page_enabled?: boolean;
          published?: Json | null;
          published_at?: string | null;
          slug?: string;
          updated_at?: string;
          updated_by?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'training_centers_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: true;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      variables: {
        Row: {
          default_value: string;
          description: string;
          example: string;
          id: string;
          key: string;
          label: string;
          value: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          default_value?: string;
          description?: string;
          example?: string;
          id?: string;
          key: string;
          label?: string;
          value?: string | null;
          workspace_id: string;
        };
        Update: {
          default_value?: string;
          description?: string;
          example?: string;
          id?: string;
          key?: string;
          label?: string;
          value?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'variables_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      voice_orphan_candidates: {
        Row: {
          path: string;
          seen_at: string;
        };
        ComputedFields: never;
        Insert: {
          path: string;
          seen_at?: string;
        };
        Update: {
          path?: string;
          seen_at?: string;
        };
        Relationships: [];
      };
      voice_trash: {
        Row: {
          deleted_at: string;
          deleted_by: string | null;
          demo_id: string;
          id: string;
          reason: string;
          restored_at: string | null;
          restored_by: string | null;
          step_id: string;
          voice_autoplay: boolean | null;
          voice_duration_ms: number | null;
          voice_options: NonNullable<Json>;
          voice_path: string;
          voice_transcript: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          deleted_at?: string;
          deleted_by?: string | null;
          demo_id: string;
          id?: string;
          reason: string;
          restored_at?: string | null;
          restored_by?: string | null;
          step_id: string;
          voice_autoplay?: boolean | null;
          voice_duration_ms?: number | null;
          voice_options?: NonNullable<Json>;
          voice_path: string;
          voice_transcript?: string | null;
          workspace_id: string;
        };
        Update: {
          deleted_at?: string;
          deleted_by?: string | null;
          demo_id?: string;
          id?: string;
          reason?: string;
          restored_at?: string | null;
          restored_by?: string | null;
          step_id?: string;
          voice_autoplay?: boolean | null;
          voice_duration_ms?: number | null;
          voice_options?: NonNullable<Json>;
          voice_path?: string;
          voice_transcript?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'voice_trash_demo_id_fkey';
            columns: ['demo_id'];
            isOneToOne: false;
            referencedRelation: 'demos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'voice_trash_step_id_fkey';
            columns: ['step_id'];
            isOneToOne: false;
            referencedRelation: 'steps';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'voice_trash_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      webhook_deliveries: {
        Row: {
          attempt: number;
          created_at: string;
          duration_ms: number | null;
          error: string | null;
          event_id: string;
          event_type: string;
          finished_at: string | null;
          id: string;
          next_attempt_at: string;
          payload: NonNullable<Json>;
          replay_of: string | null;
          response_body: string | null;
          response_status: number | null;
          status: string;
          webhook_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempt?: number;
          created_at?: string;
          duration_ms?: number | null;
          error?: string | null;
          event_id: string;
          event_type: string;
          finished_at?: string | null;
          id?: string;
          next_attempt_at?: string;
          payload: NonNullable<Json>;
          replay_of?: string | null;
          response_body?: string | null;
          response_status?: number | null;
          status?: string;
          webhook_id: string;
          workspace_id: string;
        };
        Update: {
          attempt?: number;
          created_at?: string;
          duration_ms?: number | null;
          error?: string | null;
          event_id?: string;
          event_type?: string;
          finished_at?: string | null;
          id?: string;
          next_attempt_at?: string;
          payload?: NonNullable<Json>;
          replay_of?: string | null;
          response_body?: string | null;
          response_status?: number | null;
          status?: string;
          webhook_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'webhook_deliveries_replay_of_fkey';
            columns: ['replay_of'];
            isOneToOne: false;
            referencedRelation: 'webhook_deliveries';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'webhook_deliveries_webhook_id_fkey';
            columns: ['webhook_id'];
            isOneToOne: false;
            referencedRelation: 'webhooks';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'webhook_deliveries_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      webhooks: {
        Row: {
          created_at: string;
          created_by: string | null;
          events: string[];
          failures: number;
          id: string;
          name: string;
          secret_hint: string;
          state: string;
          updated_at: string;
          url: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          events: string[];
          failures?: number;
          id?: string;
          name?: string;
          secret_hint?: string;
          state?: string;
          updated_at?: string;
          url: string;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          events?: string[];
          failures?: number;
          id?: string;
          name?: string;
          secret_hint?: string;
          state?: string;
          updated_at?: string;
          url?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'webhooks_workspace_id_fkey';
            columns: ['workspace_id'];
            isOneToOne: false;
            referencedRelation: 'workspaces';
            referencedColumns: ['id'];
          },
        ];
      };
      workspaces: {
        Row: {
          brand_accent: string | null;
          brand_primary: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          logo_path: string | null;
          name: string;
          plan_code: string;
          public_links_enabled: boolean;
          settings: NonNullable<Json>;
          slug: string;
          updated_at: string;
          visit_gap_minutes: number;
          visit_measure: boolean;
        };
        ComputedFields: never;
        Insert: {
          brand_accent?: string | null;
          brand_primary?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          logo_path?: string | null;
          name: string;
          plan_code?: string;
          public_links_enabled?: boolean;
          settings?: NonNullable<Json>;
          slug: string;
          updated_at?: string;
          visit_gap_minutes?: number;
          visit_measure?: boolean;
        };
        Update: {
          brand_accent?: string | null;
          brand_primary?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          logo_path?: string | null;
          name?: string;
          plan_code?: string;
          public_links_enabled?: boolean;
          settings?: NonNullable<Json>;
          slug?: string;
          updated_at?: string;
          visit_gap_minutes?: number;
          visit_measure?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'workspaces_plan_code_fkey';
            columns: ['plan_code'];
            isOneToOne: false;
            referencedRelation: 'plans';
            referencedColumns: ['code'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      ab_end: { Args: { p_keep?: string; p_test: string }; Returns: undefined };
      ab_results: { Args: { p_goal?: string; p_test: string }; Returns: Json };
      ab_start: { Args: { p_hotspot: string; p_label?: string }; Returns: string };
      ab_update: {
        Args: { p_b?: Json; p_goal?: string; p_label?: string; p_split?: number; p_test: string };
        Returns: undefined;
      };
      accept_invitation: { Args: { p_token: string }; Returns: string };
      access_account_of: { Args: { p_email: string }; Returns: Json };
      access_email_allowed: { Args: { p_demo: string; p_email: string }; Returns: boolean };
      access_email_reserve: {
        Args: { p_client?: string; p_demo: string; p_email: string; p_kind: string; p_user?: string };
        Returns: Json;
      };
      access_link_check: { Args: { p_demo: string; p_email: string; p_user: string }; Returns: Json };
      account_deletion_check: { Args: Record<PropertyKey, never>; Returns: Json };
      add_demo_invites:
        | { Args: { p_demo: string; p_emails: string[] }; Returns: string[] }
        | { Args: { p_demo: string; p_emails: string[]; p_message: string }; Returns: string[] };
      agent_files_purge: { Args: Record<PropertyKey, never>; Returns: number };
      agent_zone_levels: { Args: Record<PropertyKey, never>; Returns: Json };
      agent_zone_max: { Args: { p_zone: string }; Returns: string };
      ai_assistant_set: {
        Args: { p_actor: string; p_label?: string; p_models: Json; p_new?: string; p_old?: string };
        Returns: undefined;
      };
      ai_auto_rule_set: {
        Args: {
          p_actor: string;
          p_label?: string;
          p_model: string;
          p_new?: string;
          p_old?: string;
          p_rule: string;
        };
        Returns: Json;
      };
      ai_commit: {
        Args: {
          p_input: number;
          p_output: number;
          p_refund?: boolean;
          p_stt_seconds?: number;
          p_tts_seconds?: number;
          p_user: string;
          p_ws: string;
        };
        Returns: undefined;
      };
      ai_config: { Args: { p_ws: string }; Returns: Json };
      ai_custom_key_read: { Args: { p_id: string }; Returns: string };
      ai_custom_save: {
        Args: {
          p_actor: string;
          p_id: string;
          p_key: string;
          p_models: string[];
          p_ms: number;
          p_name: string;
          p_url: string;
        };
        Returns: Json;
      };
      ai_custom_tested: {
        Args: { p_actor: string; p_cause: string; p_id: string; p_ms: number; p_ok: boolean };
        Returns: undefined;
      };
      ai_enabled: { Args: { p_ws: string }; Returns: boolean };
      ai_features: { Args: Record<PropertyKey, never>; Returns: string[] };
      ai_key_read: { Args: { p_provider: string }; Returns: string };
      ai_key_save: {
        Args: { p_actor: string; p_key: string; p_ms: number; p_provider: string };
        Returns: Json;
      };
      ai_key_tested: {
        Args: { p_actor: string; p_cause: string; p_ms: number; p_ok: boolean; p_provider: string };
        Returns: undefined;
      };
      ai_rate_hit: { Args: { p_bucket: string; p_limit: number }; Returns: undefined };
      ai_reserve: {
        Args: { p_audio_seconds?: number; p_feature: string; p_user: string; p_ws: string };
        Returns: Json;
      };
      ai_reserve_run: {
        Args: { p_demo: string; p_level: string; p_mode: string; p_user: string; p_ws: string };
        Returns: Json;
      };
      ai_run_end: {
        Args: { p_refund?: boolean; p_run: string; p_status: string; p_user: string };
        Returns: undefined;
      };
      ai_run_turn: { Args: { p_run: string; p_user: string }; Returns: Json };
      ai_set_cut: { Args: { p_features: string[] }; Returns: undefined };
      ai_set_function_model: {
        Args: {
          p_actor: string;
          p_fn: string;
          p_label?: string;
          p_model: string;
          p_new?: string;
          p_old?: string;
        };
        Returns: Json;
      };
      ai_status: { Args: { p_ws: string }; Returns: Json };
      alerts_tick: { Args: Record<PropertyKey, never>; Returns: number };
      analytics_series: {
        Args: {
          p_demo?: string;
          p_from: string;
          p_segment?: Json;
          p_source?: string;
          p_to?: string;
          p_workspace: string;
        };
        Returns: Json;
      };
      answer_invitation: { Args: { p_accept: boolean; p_invitation: string }; Returns: string };
      api_demo_leads: {
        Args: {
          p_before?: string;
          p_before_id?: string;
          p_demo: string;
          p_limit?: number;
          p_workspace: string;
        };
        Returns: Json;
      };
      api_demo_stats: { Args: { p_days?: number; p_demo: string; p_workspace: string }; Returns: Json };
      api_demos: { Args: { p_workspace: string }; Returns: Json };
      api_key_use: { Args: { p_hash: string }; Returns: Json };
      center_catalog_demos: { Args: { p_conf: Json; p_ws: string }; Returns: Json };
      center_demos: { Args: { p_ws: string }; Returns: Json };
      center_draft_valid:
        { Args: { d: Json }; Returns: boolean } | { Args: { d: Json; p_ws: string }; Returns: boolean };
      center_open: {
        Args: {
          p_client?: string;
          p_grant?: string;
          p_link_token?: string;
          p_password?: string;
          p_slug: string;
          p_visitor?: string;
        };
        Returns: Json;
      };
      center_open_centre: {
        Args: {
          p_client?: string;
          p_grant?: string;
          p_link_token?: string;
          p_password?: string;
          p_slug: string;
          p_visitor?: string;
        };
        Returns: Json;
      };
      center_payload: { Args: { p_link_token: string; p_visitor: string; p_ws: string }; Returns: Json };
      center_payload_base: { Args: { p_link_token: string; p_visitor: string; p_ws: string }; Returns: Json };
      center_public_demo: { Args: { p_demo: string; p_ws: string }; Returns: boolean };
      center_resolved_sections: { Args: { p_conf: Json; p_learner: string; p_ws: string }; Returns: Json };
      center_section_modules: { Args: { p_learner: string; p_sec: Json; p_ws: string }; Returns: Json };
      center_slug_available: { Args: { p_slug: string; p_ws: string }; Returns: boolean };
      center_slug_reserved: { Args: { s: string }; Returns: boolean };
      center_visible_paths: {
        Args: { p_conf: Json; p_ws: string };
        Returns: {
          ord: number;
          path_id: string;
        }[];
      };
      choice_results:
        | { Args: { p_demo: string; p_from?: string; p_to?: string }; Returns: Json }
        | { Args: { p_demo: string; p_from?: string; p_source: string; p_to?: string }; Returns: Json }
        | {
            Args: { p_demo: string; p_from?: string; p_segment: Json; p_source: string; p_to?: string };
            Returns: Json;
          };
      console_add_owner: { Args: { p_email: string; p_role: string }; Returns: string };
      console_agent_zones: { Args: Record<PropertyKey, never>; Returns: Json };
      console_articles: { Args: { p_days?: number; p_workspace?: string }; Returns: Json };
      console_audit_list: { Args: { p_limit?: number }; Returns: Json };
      console_comments: {
        Args: { p_article?: string; p_days?: number; p_workspace?: string };
        Returns: Json;
      };
      console_create_item: {
        Args: {
          p_article?: string;
          p_comments?: string[];
          p_github_url?: string;
          p_priority?: string;
          p_title: string;
        };
        Returns: string;
      };
      console_delete_comment: { Args: { p_comment: string }; Returns: undefined };
      console_item: { Args: { p_id: string }; Returns: Json };
      console_items: { Args: Record<PropertyKey, never>; Returns: Json };
      console_link_comments: { Args: { p_comments: string[]; p_item: string }; Returns: number };
      console_log_event: { Args: { p_action: string; p_label?: string }; Returns: undefined };
      console_me: { Args: Record<PropertyKey, never>; Returns: string };
      console_news: { Args: Record<PropertyKey, never>; Returns: Json };
      console_overview: { Args: { p_days?: number }; Returns: Json };
      console_remove_owner: { Args: { p_user: string }; Returns: undefined };
      console_save_news: {
        Args: {
          p_article: string;
          p_body: string;
          p_id: string;
          p_item: string;
          p_publish: boolean;
          p_title: string;
        };
        Returns: string;
      };
      console_set_agent_zone: { Args: { p_level: string; p_zone: string }; Returns: Json };
      console_set_comments: { Args: { p_comments: string[]; p_status: string }; Returns: undefined };
      console_set_owner_role: { Args: { p_role: string; p_user: string }; Returns: undefined };
      console_team: { Args: Record<PropertyKey, never>; Returns: Json };
      console_update_item: { Args: { p_id: string; p_patch: Json }; Returns: undefined };
      console_withdraw_news: { Args: { p_id: string }; Returns: undefined };
      console_workspaces: { Args: Record<PropertyKey, never>; Returns: Json };
      create_api_key: {
        Args: { p_expires_days?: number; p_name: string; p_scopes: string[]; p_workspace: string };
        Returns: Json;
      };
      create_demo_from_template: {
        Args: { p_folder?: string; p_template: string; p_ws: string };
        Returns: string;
      };
      create_workspace: {
        Args: { p_name: string; p_slug?: string };
        Returns: {
          brand_accent: string | null;
          brand_primary: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          logo_path: string | null;
          name: string;
          plan_code: string;
          public_links_enabled: boolean;
          settings: NonNullable<Json>;
          slug: string;
          updated_at: string;
          visit_gap_minutes: number;
          visit_measure: boolean;
        };
        SetofOptions: {
          from: '*';
          to: 'workspaces';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      dashboard_home: { Args: { p_ws: string }; Returns: Json };
      dataset_cell_personal: { Args: { c: string }; Returns: boolean };
      dataset_ok: { Args: { binds: Json; cols: Json; rws: Json }; Returns: boolean };
      dataset_row: {
        Args: { p_demo: string; p_grant?: string; p_link?: string; p_value?: string };
        Returns: Json;
      };
      default_style_impact: { Args: { p_ws: string }; Returns: number };
      delete_my_account: {
        Args: { p_email: string; p_orphans?: Json; p_password?: string };
        Returns: undefined;
      };
      demo_analytics: { Args: { p_demo: string; p_from?: string; p_to?: string }; Returns: Json };
      demo_embed_views: { Args: { p_demo: string }; Returns: Json };
      demo_gate: {
        Args: { p_client?: string; p_demo: string; p_email?: string; p_grant?: string; p_password?: string };
        Returns: Json;
      };
      demo_step_counts: { Args: { p_ws: string }; Returns: Json };
      demo_text: { Args: { p_demo: string }; Returns: string };
      demo_versions_list: {
        Args: { p_demo: string };
        Returns: {
          access_mode: string;
          id: string;
          number: number;
          online: boolean;
          published_at: string;
          published_by: string;
          restorable: boolean;
          steps: number;
        }[];
      };
      demo_versions_same: { Args: { p_demo: string }; Returns: string[] };
      demo_visible: { Args: { p_demo: string }; Returns: boolean };
      demo_visible_to: { Args: { p_demo: string; p_user: string }; Returns: boolean };
      demo_workspace: { Args: { p_demo: string }; Returns: string };
      demos_bulk: { Args: { p_action: string; p_folder?: string; p_ids: string[] }; Returns: Json };
      demos_crop_to_republish: {
        Args: { p_demo?: string; p_ws: string };
        Returns: {
          demo_id: string;
          steps: number;
          title: string;
        }[];
      };
      demos_data_to_update: {
        Args: { p_demo?: string; p_ws: string };
        Returns: {
          demo_id: string;
          title: string;
        }[];
      };
      demos_to_review: {
        Args: { p_demo?: string; p_ws: string };
        Returns: {
          crops: number;
          demo_id: string;
          masks: boolean;
          online: boolean;
          title: string;
          videos: string[];
        }[];
      };
      demos_status_restore: { Args: { p_items: Json }; Returns: Json };
      digest_claim: { Args: { p_limit?: number }; Returns: Json };
      digest_undo: { Args: { p_ids: string[]; p_previous: string; p_user: string }; Returns: undefined };
      dismiss_catalog_notice: { Args: { p_ws: string }; Returns: undefined };
      duplicate_demo: { Args: { p_demo: string }; Returns: string };
      editor_load: { Args: { p_demo: string }; Returns: Json };
      email_budget_release: { Args: Record<PropertyKey, never>; Returns: undefined };
      email_budget_take: { Args: Record<PropertyKey, never>; Returns: boolean };
      email_budget_today: { Args: { p_workspace: string }; Returns: Json };
      email_digest_tick: { Args: Record<PropertyKey, never>; Returns: undefined };
      email_unsubscribe: { Args: { p_token: string }; Returns: boolean };
      enqueue_webhook_event: {
        Args: { p_data: Json; p_only?: string; p_type: string; p_ws: string };
        Returns: number;
      };
      ensure_events_partitions: { Args: { months_ahead?: number }; Returns: undefined };
      erase_learner: { Args: { p_confirm: string; p_learner: string }; Returns: undefined };
      export_begin: { Args: { p_demo: string; p_format: string }; Returns: Json };
      export_failed: { Args: { p_id: string }; Returns: boolean };
      export_log_actors: { Args: { p_ws: string }; Returns: Json };
      export_log_csv: { Args: { p_ws: string }; Returns: string };
      export_log_page: {
        Args: {
          p_actor?: string;
          p_days: number;
          p_format?: string;
          p_limit?: number;
          p_offset?: number;
          p_result?: string;
          p_search?: string;
          p_ws: string;
        };
        Returns: Json;
      };
      export_my_data: { Args: Record<PropertyKey, never>; Returns: Json };
      extension_connect_issued: { Args: { p_digest: string; p_user: string }; Returns: boolean };
      extension_connect_reserve: { Args: { p_ttl: number; p_user: string }; Returns: string };
      extension_report: { Args: { p_demo?: string; p_version: string }; Returns: undefined };
      extension_seen: { Args: Record<PropertyKey, never>; Returns: undefined };
      finalize_publication: { Args: { p_version: string }; Returns: undefined };
      folder_hidden_count: { Args: { p_folder: string }; Returns: number };
      folder_visible: { Args: { p_folder: string; p_ws: string }; Returns: boolean };
      get_invitation: {
        Args: { p_token: string };
        Returns: {
          accepted: boolean;
          email: string;
          expired: boolean;
          role: Database['public']['Enums']['workspace_role'];
          workspace_name: string;
        }[];
      };
      glossary_fold: { Args: { p: string }; Returns: string };
      glossary_forms_ok: { Args: { p: string[] }; Returns: boolean };
      glossary_import: { Args: { p_replace?: boolean; p_rows: Json; p_ws: string }; Returns: Json };
      glossary_in_text: { Args: { p_forms: string[]; p_term: string; p_text: string }; Returns: boolean };
      glossary_set_underline: { Args: { p_on: boolean; p_ws: string }; Returns: undefined };
      glossary_usage: { Args: { p_ws: string }; Returns: Json };
      grant_quiz_attempt: { Args: { p_demo: string; p_learner: string }; Returns: number };
      has_role: {
        Args: { min_role: Database['public']['Enums']['workspace_role']; ws: string };
        Returns: boolean;
      };
      help_comment: { Args: { p_entry: string; p_text: string }; Returns: undefined };
      help_vote: {
        Args: { p_article: string; p_helpful: boolean; p_page: string; p_workspace: string };
        Returns: string;
      };
      html_capture_allows: { Args: { p_host: string; p_ws: string }; Returns: string };
      html_capture_config: { Args: { p_ws: string }; Returns: Json };
      html_capture_domain_ok: { Args: { p: string }; Returns: boolean };
      html_capture_host_in: { Args: { p_domains: string[]; p_host: string }; Returns: boolean };
      html_chart_ok: { Args: { v: Json }; Returns: boolean };
      html_link_key: { Args: { u: string }; Returns: string };
      html_live_meta_ok: { Args: { v: Json }; Returns: boolean };
      html_meta_ok: { Args: { v: Json }; Returns: boolean };
      html_ops_ok: { Args: { v: Json }; Returns: boolean };
      html_security_ok: { Args: { v: Json }; Returns: boolean };
      html_style_ok: { Args: { v: Json }; Returns: boolean };
      html_url_host: { Args: { p_url: string }; Returns: string };
      invitation_requests_pending: {
        Args: { p_workspace: string };
        Returns: {
          email: string;
          requested_at: string;
        }[];
      };
      invitation_status: { Args: { p_token: string }; Returns: Json };
      invite_quota: { Args: { p_workspace: string }; Returns: Json };
      invite_send_failed: { Args: { p_invitation: string; p_reason: string }; Returns: undefined };
      invite_send_reserve: { Args: { p_invitation: string; p_user: string }; Returns: Json };
      invite_send_undo: { Args: { p_invitation: string }; Returns: undefined };
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_platform_owner: { Args: Record<PropertyKey, never>; Returns: boolean };
      issue_certificate: { Args: { p_link_token: string; p_path: string }; Returns: Json };
      learner_attach_visitor: {
        Args: { p_from_link: boolean; p_learner: string; p_visitor: string; p_ws: string };
        Returns: undefined;
      };
      learner_detail: { Args: { p_learner: string }; Returns: Json };
      learner_erase_data: { Args: { p_learner: string }; Returns: undefined };
      learner_modules: {
        Args: { p_ws: string };
        Returns: {
          attempts_max: number;
          attempts_used: number;
          best_score: number;
          completed: boolean;
          demo_id: string;
          has_quiz: boolean;
          last_activity: string;
          learner_id: string;
          passed: boolean;
          status: string;
          steps_seen: number;
          total_steps: number;
        }[];
      };
      learner_resume: { Args: { p_demo: string; p_link_token: string }; Returns: Json };
      learner_structure_for: { Args: { p_email: string; p_ws: string }; Returns: string };
      learners_progress: { Args: { p_workspace: string }; Returns: Json };
      limit_reached: { Args: { current_count: number; key: string; ws: string }; Returns: boolean };
      list_members: {
        Args: { p_workspace: string };
        Returns: {
          created_at: string;
          email: string;
          full_name: string;
          role: Database['public']['Enums']['workspace_role'];
          user_id: string;
        }[];
      };
      list_product_news: { Args: Record<PropertyKey, never>; Returns: Json };
      live_demo: { Args: { p_demo: string }; Returns: Json };
      live_space: { Args: { p_demo?: string; p_workspace: string }; Returns: Json };
      live_steps: {
        Args: Record<PropertyKey, never>;
        Returns: {
          alt_text: string | null;
          before_blurs: NonNullable<Json>;
          before_image_height: number | null;
          before_image_path: string | null;
          before_image_width: number | null;
          blurs: NonNullable<Json>;
          body: string;
          chapter_id: string | null;
          created_at: string;
          cta: Json | null;
          deleted_at: string | null;
          deleted_by: string | null;
          demo_id: string;
          element_meta: NonNullable<Json>;
          gate_form_id: string | null;
          html_live_path: string | null;
          html_meta: NonNullable<Json>;
          html_ops: NonNullable<Json>;
          html_path: string | null;
          id: string;
          image_height: number | null;
          image_path: string | null;
          image_width: number | null;
          kind: Database['public']['Enums']['step_kind'];
          options: NonNullable<Json>;
          original: Json | null;
          page_title: string | null;
          page_url: string | null;
          position: number;
          presenter_notes: string;
          snapshot_path: string | null;
          title: string;
          to_capture: boolean;
          updated_at: string;
          video: NonNullable<Json>;
          video_duration_ms: number | null;
          video_path: string | null;
          voice_autoplay: boolean;
          voice_duration_ms: number | null;
          voice_path: string | null;
          voice_transcript: string | null;
          webcam_path: string | null;
          workspace_id: string;
          zoom: Json | null;
        }[];
        SetofOptions: {
          from: '*';
          to: 'steps';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      live_visits: { Args: { p_demo: string }; Returns: Json };
      lock_events_partition: { Args: { p_table: unknown }; Returns: undefined };
      log_learners_export: {
        Args: { p_columns: string[]; p_rows: number; p_workspace: string };
        Returns: undefined;
      };
      mail_domain_ok: { Args: { p: string }; Returns: boolean };
      mail_domains_ok: { Args: { p: string[] }; Returns: boolean };
      mark_notifications_read: { Args: { p_ids?: string[] }; Returns: number };
      media_file_demos: { Args: { p_id: string }; Returns: Json };
      media_usage: { Args: { p_ws: string }; Returns: Json };
      media_used: { Args: { p_ws: string }; Returns: number };
      merge_tags: { Args: { p_from: string; p_to: string }; Returns: number };
      my_help_vote: { Args: { p_article: string; p_workspace: string }; Returns: Json };
      my_hidden_demos: { Args: Record<PropertyKey, never>; Returns: string[] };
      my_hidden_folders: { Args: Record<PropertyKey, never>; Returns: string[] };
      my_invitations: {
        Args: Record<PropertyKey, never>;
        Returns: {
          expires_at: string;
          id: string;
          inviter_name: string;
          workspace_name: string;
        }[];
      };
      my_mail_is_public: { Args: Record<PropertyKey, never>; Returns: boolean };
      my_role: { Args: { ws: string }; Returns: Database['public']['Enums']['workspace_role'] };
      name_initials: { Args: { p: string }; Returns: string };
      news_mark_seen: { Args: Record<PropertyKey, never>; Returns: undefined };
      news_unseen_count: { Args: Record<PropertyKey, never>; Returns: number };
      notification_prefs_valid: { Args: { p: Json }; Returns: boolean };
      notification_wanted: { Args: { p_kind: string; p_user: string }; Returns: boolean };
      open_comments: {
        Args: { p_ws: string };
        Returns: {
          comment_id: string;
          demo_id: string;
          open: number;
          step_id: string;
        }[];
      };
      orphan_videos: {
        Args: { p_limit?: number };
        Returns: {
          name: string;
        }[];
      };
      path_uuid: { Args: { idx: number; path: string }; Returns: string };
      personal_page: { Args: { p_code: string; p_demo: string }; Returns: Json };
      plan_limit: { Args: { key: string; ws: string }; Returns: Json };
      presence_topic_allowed: { Args: { p_topic: string }; Returns: boolean };
      present_remote_end: { Args: { p_id: string }; Returns: undefined };
      present_remote_new_code: { Args: { p_id: string }; Returns: Json };
      present_remote_pair: { Args: { p_code: string; p_id: string }; Returns: Json };
      present_remote_start: { Args: { p_demo: string }; Returns: Json };
      present_remote_state: { Args: { p_token: string }; Returns: Json };
      present_remote_status: { Args: { p_id: string }; Returns: Json };
      present_report_steps_ok: { Args: { p: Json }; Returns: boolean };
      profile_prefs_ok: { Args: { v: Json }; Returns: boolean };
      public_page: { Args: { p_demo: string }; Returns: Json };
      public_page_demo: { Args: { p_demo: string }; Returns: Json };
      public_page_demos: { Args: { p_page: Json; p_ws: string }; Returns: Json };
      public_page_info: { Args: { p_ws: string }; Returns: Json };
      public_page_valid: { Args: { p: Json }; Returns: boolean };
      publish_center: { Args: { p_ws: string }; Returns: string };
      publish_demo: { Args: { p_ack?: Json; p_demo: string }; Returns: Json };
      publish_rules_check: { Args: { p_ws: string }; Returns: undefined };
      purge_access_email: { Args: Record<PropertyKey, never>; Returns: Json };
      purge_agent_trash: { Args: Record<PropertyKey, never>; Returns: number };
      purge_center_access: { Args: Record<PropertyKey, never>; Returns: undefined };
      purge_console: { Args: Record<PropertyKey, never>; Returns: undefined };
      purge_deleted_steps: { Args: Record<PropertyKey, never>; Returns: number };
      purge_demo_access: { Args: Record<PropertyKey, never>; Returns: undefined };
      purge_kept_drafts: { Args: Record<PropertyKey, never>; Returns: number };
      purge_learners: { Args: Record<PropertyKey, never>; Returns: number };
      purge_old_events: { Args: Record<PropertyKey, never>; Returns: number };
      purge_present: { Args: Record<PropertyKey, never>; Returns: undefined };
      purge_webhook_deliveries: { Args: Record<PropertyKey, never>; Returns: number };
      quiz_stats: { Args: { p_demo: string }; Returns: Json };
      r119_migrate_public_page: { Args: { p_ws: string }; Returns: string };
      random_code62: { Args: { n: number }; Returns: string };
      recent_auth: { Args: { p_seconds?: number }; Returns: boolean };
      record_diffusion: {
        Args: { p_demo: string; p_kind: string; p_label: string; p_settings?: Json };
        Returns: string;
      };
      record_reminders: { Args: { p_learners: string[] }; Returns: string[] };
      remove_demo_invite: { Args: { p_demo: string; p_email: string }; Returns: undefined };
      rename_api_key: { Args: { p_id: string; p_name: string }; Returns: undefined };
      rename_media_file: { Args: { p_id: string; p_name: string }; Returns: undefined };
      request_invitation: { Args: { p_token: string }; Returns: Json };
      resend_invitation: { Args: { p_token: string }; Returns: Json };
      resolve_demo_address: { Args: { p_address: string }; Returns: string };
      resolve_share_link: { Args: { p_token: string }; Returns: Json };
      restore_agent_action: { Args: { p_log: number; p_replace?: boolean }; Returns: Json };
      restore_draft: { Args: { p_kept: string }; Returns: Json };
      restore_original_sizes: { Args: { p_demo: string }; Returns: number };
      restore_step: { Args: { p_step: string }; Returns: boolean };
      restore_steps: { Args: { p_demo: string; p_steps: string[] }; Returns: number };
      restore_version: { Args: { p_version: string }; Returns: Json };
      revoke_api_key: { Args: { p_id: string }; Returns: undefined };
      sandbox_live_allowed: { Args: { p_ws: string }; Returns: boolean };
      sandbox_ok: { Args: { v: Json }; Returns: boolean };
      save_center_draft: { Args: { p_draft: Json; p_slug: string; p_ws: string }; Returns: undefined };
      save_demo_as_template: {
        Args: {
          p_ack?: boolean;
          p_category: string;
          p_demo: string;
          p_description: string;
          p_name: string;
          p_with_captures: boolean;
        };
        Returns: string;
      };
      save_public_page: {
        Args: { p_enabled: boolean; p_page: Json; p_replace?: boolean; p_slug: string; p_ws: string };
        Returns: undefined;
      };
      segment_conditions_ok: { Args: { p: Json }; Returns: boolean };
      segment_count:
        | {
            Args: {
              p_demo: string;
              p_from: string;
              p_segment: Json;
              p_source: string;
              p_to?: string;
              p_workspace: string;
            };
            Returns: Json;
          }
        | { Args: { p_from: string; p_segment: Json; p_to?: string; p_workspace: string }; Returns: Json };
      session_visits: { Args: { p_sessions: string[]; p_workspace: string }; Returns: Json };
      set_ai_models: { Args: { p_models: string[]; p_ws: string }; Returns: Json };
      set_ai_settings: {
        Args: {
          p_enabled: boolean;
          p_features?: Json;
          p_monthly_requests?: number;
          p_user_daily_requests?: number;
          p_ws: string;
        };
        Returns: Json;
      };
      set_center_access: { Args: { p_mode: string; p_ws: string }; Returns: undefined };
      set_center_password: { Args: { p_password: string; p_ws: string }; Returns: undefined };
      set_comment_resolved: { Args: { p_comment: string; p_resolved: boolean }; Returns: undefined };
      set_default_style: { Args: { p_builtin?: string; p_theme?: string; p_ws: string }; Returns: undefined };
      set_demo_access: {
        Args: { p_ask_email: boolean; p_demo: string; p_expires_at: string; p_mode: string };
        Returns: undefined;
      };
      set_demo_address: { Args: { p_demo: string; p_label: string }; Returns: string };
      set_demo_domains: { Args: { p_demo: string; p_domains: string[] }; Returns: string[] };
      set_demo_password: { Args: { p_demo: string; p_password: string }; Returns: undefined };
      set_folder_access: {
        Args: { p_folder: string; p_restricted: boolean; p_users?: string[] };
        Returns: undefined;
      };
      set_html_capture: { Args: { p_domains?: string[]; p_mode: string; p_ws: string }; Returns: Json };
      set_invitation_role: {
        Args: { p_invitation: string; p_role: Database['public']['Enums']['workspace_role'] };
        Returns: undefined;
      };
      set_media_kind: { Args: { p_id: string; p_kind: string }; Returns: undefined };
      set_public_page_demo: { Args: { p_demo: string; p_shown: boolean }; Returns: Json };
      set_sandbox_live: { Args: { p_on: boolean; p_ws: string }; Returns: boolean };
      set_share_rules: {
        Args: {
          p_exports: boolean;
          p_fix?: boolean;
          p_max_days: number;
          p_modes: string[];
          p_publish_role: string;
          p_ws: string;
        };
        Returns: Json;
      };
      share_rules_conflicts: {
        Args: { p_max_days: number; p_modes: string[]; p_ws: string };
        Returns: {
          demo_id: string;
          has_password: boolean;
          kind: string;
          link_id: string;
          mode: string;
          title: string;
        }[];
      };
      share_rules_of: {
        Args: { p_ws: string };
        Returns: {
          exports_allowed: boolean;
          max_link_days: number | null;
          modes: string[];
          publish_role: string;
          updated_at: string;
          updated_by: string | null;
          workspace_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'share_rules';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      share_rules_preview: { Args: { p_max_days: number; p_modes: string[]; p_ws: string }; Returns: Json };
      shares_workspace: { Args: { p_other: string }; Returns: boolean };
      slack_claim_due: { Args: { p_limit?: number }; Returns: Json };
      slack_claim_test: { Args: { p_id: number; p_user: string }; Returns: Json };
      slack_dispatch_tick: { Args: Record<PropertyKey, never>; Returns: undefined };
      slack_record_result: { Args: { p_id: number; p_ok: boolean }; Returns: undefined };
      slack_webhook_alerts: { Args: { p_on: boolean; p_ws: string }; Returns: undefined };
      slack_webhook_connected: { Args: { p_ws: string }; Returns: boolean };
      slack_webhook_info: { Args: { p_ws: string }; Returns: Json };
      slack_webhook_remove: { Args: { p_ws: string }; Returns: undefined };
      slack_webhook_set: { Args: { p_url: string; p_ws: string }; Returns: undefined };
      slack_webhook_test: { Args: { p_ws: string }; Returns: number };
      soft_delete_steps: { Args: { p_steps: string[] }; Returns: number };
      step_capture_options_ok: { Args: { o: Json; ws: string }; Returns: boolean };
      step_original_ok: { Args: { v: Json }; Returns: boolean };
      storage_orphans_claim: {
        Args: { p_limit?: number };
        Returns: {
          bucket: string;
          id: number;
          path: string;
        }[];
      };
      storage_orphans_done: { Args: { p_ids: number[] }; Returns: number };
      storage_orphans_tick: { Args: Record<PropertyKey, never>; Returns: undefined };
      structure_overview: { Args: { p_path: string }; Returns: Json };
      submit_lead: {
        Args: {
          p_consent?: boolean;
          p_demo: string;
          p_email: string;
          p_fields?: Json;
          p_link_token?: string;
          p_version: string;
          p_visitor?: string;
        };
        Returns: string;
      };
      submit_quiz_attempt: { Args: { p_batch: Json }; Returns: Json };
      survey_overview: {
        Args: { p_from?: string; p_to?: string; p_workspace: string };
        Returns: {
          demo_id: string;
          items: number;
          responses: number;
        }[];
      };
      survey_results:
        | { Args: { p_demo: string; p_from?: string; p_to?: string }; Returns: Json }
        | { Args: { p_demo: string; p_from?: string; p_source: string; p_to?: string }; Returns: Json }
        | {
            Args: { p_demo: string; p_from?: string; p_segment: Json; p_source: string; p_to?: string };
            Returns: Json;
          };
      survey_texts: { Args: { p_demo: string; p_limit?: number; p_question?: string }; Returns: Json };
      template_set_images: { Args: { p_map: Json; p_template: string }; Returns: undefined };
      track_events: { Args: { p_batch: Json }; Returns: number };
      transfer_ownership: { Args: { p_user: string; p_workspace: string }; Returns: undefined };
      trash_hotspots: { Args: { p_demo: string; p_ids: string[] }; Returns: string };
      trash_questions: { Args: { p_demo: string; p_ids: string[]; p_whole_quiz?: boolean }; Returns: string };
      trash_steps: { Args: { p_demo: string; p_steps: string[] }; Returns: Json };
      trash_voice: { Args: { p_reason: string; p_step: string }; Returns: string };
      unpublish_center: { Args: { p_ws: string }; Returns: undefined };
      unpublish_demo: { Args: { p_demo: string }; Returns: undefined };
      variable_usage: {
        Args: { p_key: string; p_ws: string };
        Returns: {
          demo_id: string;
          hidden: number;
          title: string;
          uses: number;
        }[];
      };
      video_options_ok: { Args: { v: Json }; Returns: boolean };
      videos_purge_tick: { Args: Record<PropertyKey, never>; Returns: undefined };
      voice_orphans_scan: { Args: Record<PropertyKey, never>; Returns: number };
      voice_pub_path: { Args: { p_path: string }; Returns: string };
      webhook_claim_due: {
        Args: { p_limit?: number };
        Returns: {
          attempt: number;
          body: string;
          event_id: string;
          event_type: string;
          id: string;
          secrets: string[];
          url: string;
        }[];
      };
      webhook_claim_one: {
        Args: { p_delivery: string; p_user: string };
        Returns: {
          attempt: number;
          body: string;
          event_id: string;
          event_type: string;
          id: string;
          secrets: string[];
          url: string;
        }[];
      };
      webhook_create: {
        Args: { p_events: string[]; p_name?: string; p_url: string; p_ws: string };
        Returns: Json;
      };
      webhook_event_types: { Args: Record<PropertyKey, never>; Returns: string[] };
      webhook_record_result: {
        Args: { p_body: string; p_duration: number; p_error: string; p_id: string; p_status: number };
        Returns: string;
      };
      webhook_replay: { Args: { p_delivery: string }; Returns: string };
      webhook_rotate_secret: { Args: { p_id: string }; Returns: string };
      webhook_send_test: { Args: { p_id: string }; Returns: string };
      webhook_set_state: { Args: { p_id: string; p_state: string }; Returns: undefined };
      webhook_url_ok: { Args: { p_url: string }; Returns: boolean };
      webhooks_dispatch_tick: { Args: Record<PropertyKey, never>; Returns: undefined };
      workspace_analytics: {
        Args: {
          p_demo?: string;
          p_from: string;
          p_segment?: Json;
          p_source?: string;
          p_to?: string;
          p_workspace: string;
        };
        Returns: Json;
      };
      workspace_delete_summary: { Args: { p_workspace: string }; Returns: Json };
      workspace_kpis: { Args: { p_from: string; p_to?: string; p_workspace: string }; Returns: Json };
      workspace_leads: {
        Args: {
          p_demo?: string;
          p_from: string;
          p_limit?: number;
          p_offset?: number;
          p_segment?: Json;
          p_to?: string;
          p_workspace: string;
        };
        Returns: Json;
      };
      workspace_leads_search: {
        Args: {
          p_demo?: string;
          p_from: string;
          p_limit?: number;
          p_offset?: number;
          p_search: string;
          p_segment?: Json;
          p_to?: string;
          p_workspace: string;
        };
        Returns: Json;
      };
      workspace_onboarding: { Args: { p_ws: string }; Returns: Json };
      workspace_overview: {
        Args: { p_days?: number; p_workspace: string };
        Returns: {
          completions: number;
          demo_id: string;
          leads: number;
          views: number;
          visitors: number;
        }[];
      };
      workspace_returning: {
        Args: {
          p_demo?: string;
          p_from: string;
          p_segment?: Json;
          p_source?: string;
          p_to?: string;
          p_workspace: string;
        };
        Returns: Json;
      };
      workspace_sessions: {
        Args: {
          p_demo?: string;
          p_from: string;
          p_limit?: number;
          p_offset?: number;
          p_segment?: Json;
          p_source?: string;
          p_to?: string;
          p_workspace: string;
        };
        Returns: Json;
      };
      workspace_usage: { Args: { p_workspace: string }; Returns: Json };
    };
    Enums: {
      demo_status: 'draft' | 'published' | 'archived';
      step_kind: 'image' | 'text' | 'html' | 'before_after' | 'video';
      workspace_role: 'viewer' | 'editor' | 'admin' | 'owner';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema['Tables'] & DefaultSchema['Views']) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      demo_status: ['draft', 'published', 'archived'],
      step_kind: ['image', 'text', 'html', 'before_after', 'video'],
      workspace_role: ['viewer', 'editor', 'admin', 'owner'],
    },
  },
} as const;
