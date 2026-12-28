export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: { Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json }; Returns: Json };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      agent_configs: {
        Row: {
          agent: string;
          model: string;
          practice_model: string | null;
          provider: string;
          rules: string[];
          rules_md: string;
          context_md: string;
          temperature: number;
          tone: string;
          turn_length: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          agent: string;
          model: string;
          practice_model?: string | null;
          provider?: string;
          rules?: string[];
          rules_md?: string;
          context_md?: string;
          temperature?: number;
          tone?: string;
          turn_length?: string;
          updated_at?: string;
        };
        Update: {
          agent?: string;
          model?: string;
          practice_model?: string | null;
          provider?: string;
          rules?: string[];
          rules_md?: string;
          context_md?: string;
          temperature?: number;
          tone?: string;
          turn_length?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      ai_services: {
        Row: {
          fallback: string | null;
          purpose: string;
          service: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          fallback?: string | null;
          purpose: string;
          service: string;
          updated_at?: string;
        };
        Update: {
          fallback?: string | null;
          purpose?: string;
          service?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      api_tokens: {
        Row: {
          created_at: string;
          id: string;
          last_used_at: string | null;
          name: string;
          prefix: string;
          profile_id: string;
          revoked_at: string | null;
          scope: string;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          last_used_at?: string | null;
          name: string;
          prefix: string;
          profile_id: string;
          revoked_at?: string | null;
          scope?: string;
          token_hash: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          last_used_at?: string | null;
          name?: string;
          prefix?: string;
          profile_id?: string;
          revoked_at?: string | null;
          scope?: string;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "api_tokens_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      applications: {
        Row: {
          candidate_id: string;
          created_at: string;
          cv_id: string | null;
          fit_band: string | null;
          fit_score: number | null;
          id: string;
          job_id: string;
          screening: NonNullable<Json>;
          status: Database["public"]["Enums"]["application_status"];
        };
        ComputedFields: never;
        Insert: {
          candidate_id: string;
          created_at?: string;
          cv_id?: string | null;
          fit_band?: string | null;
          fit_score?: number | null;
          id?: string;
          job_id: string;
          screening?: NonNullable<Json>;
          status?: Database["public"]["Enums"]["application_status"];
        };
        Update: {
          candidate_id?: string;
          created_at?: string;
          cv_id?: string | null;
          fit_band?: string | null;
          fit_score?: number | null;
          id?: string;
          job_id?: string;
          screening?: NonNullable<Json>;
          status?: Database["public"]["Enums"]["application_status"];
        };
        Relationships: [
          {
            foreignKeyName: "applications_candidate_id_fkey";
            columns: ["candidate_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "applications_cv_id_fkey";
            columns: ["cv_id"];
            isOneToOne: false;
            referencedRelation: "cvs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "applications_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_log: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          detail: NonNullable<Json>;
          id: number;
          target: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          detail?: NonNullable<Json>;
          id?: never;
          target?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          detail?: NonNullable<Json>;
          id?: never;
          target?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      bookings: {
        Row: {
          application_id: string;
          created_at: string;
          external_id: string | null;
          id: string;
          meeting_url: string | null;
          provider: string;
          starts_at: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          application_id: string;
          created_at?: string;
          external_id?: string | null;
          id?: string;
          meeting_url?: string | null;
          provider?: string;
          starts_at?: string | null;
          status?: string;
        };
        Update: {
          application_id?: string;
          created_at?: string;
          external_id?: string | null;
          id?: string;
          meeting_url?: string | null;
          provider?: string;
          starts_at?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "bookings_application_id_fkey";
            columns: ["application_id"];
            isOneToOne: false;
            referencedRelation: "applications";
            referencedColumns: ["id"];
          },
        ];
      };
      company_profiles: {
        Row: {
          created_at: string;
          key: string;
          name: string;
          profile: NonNullable<Json>;
          sources: string[];
          website: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          key: string;
          name: string;
          profile: NonNullable<Json>;
          sources?: string[];
          website?: string | null;
        };
        Update: {
          created_at?: string;
          key?: string;
          name?: string;
          profile?: NonNullable<Json>;
          sources?: string[];
          website?: string | null;
        };
        Relationships: [];
      };
      cv_reviews: {
        Row: {
          band: string | null;
          candidate_id: string;
          created_at: string;
          cv_id: string;
          id: string;
          job_id: string | null;
          points_spent: number;
          result: NonNullable<Json>;
          score: number | null;
        };
        ComputedFields: never;
        Insert: {
          band?: string | null;
          candidate_id: string;
          created_at?: string;
          cv_id: string;
          id?: string;
          job_id?: string | null;
          points_spent?: number;
          result?: NonNullable<Json>;
          score?: number | null;
        };
        Update: {
          band?: string | null;
          candidate_id?: string;
          created_at?: string;
          cv_id?: string;
          id?: string;
          job_id?: string | null;
          points_spent?: number;
          result?: NonNullable<Json>;
          score?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "cv_reviews_candidate_id_fkey";
            columns: ["candidate_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cv_reviews_cv_id_fkey";
            columns: ["cv_id"];
            isOneToOne: false;
            referencedRelation: "cvs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cv_reviews_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
        ];
      };
      cvs: {
        Row: {
          created_at: string;
          file_name: string;
          file_path: string;
          id: string;
          is_default: boolean;
          owner_id: string;
          text: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          file_name: string;
          file_path: string;
          id?: string;
          is_default?: boolean;
          owner_id: string;
          text?: string | null;
        };
        Update: {
          created_at?: string;
          file_name?: string;
          file_path?: string;
          id?: string;
          is_default?: boolean;
          owner_id?: string;
          text?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "cvs_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      demo_leads: {
        Row: {
          company: string;
          company_size: string | null;
          created_at: string;
          email: string;
          id: string;
          ip_hash: string | null;
          job_title: string | null;
          name: string;
          notes: string | null;
          org_id: string | null;
          phone: string | null;
          preferred_at: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          company: string;
          company_size?: string | null;
          created_at?: string;
          email: string;
          id?: string;
          ip_hash?: string | null;
          job_title?: string | null;
          name: string;
          notes?: string | null;
          org_id?: string | null;
          phone?: string | null;
          preferred_at?: string | null;
          status?: string;
        };
        Update: {
          company?: string;
          company_size?: string | null;
          created_at?: string;
          email?: string;
          id?: string;
          ip_hash?: string | null;
          job_title?: string | null;
          name?: string;
          notes?: string | null;
          org_id?: string | null;
          phone?: string | null;
          preferred_at?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "demo_leads_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      download_logs: {
        Row: {
          created_at: string;
          id: number;
          kind: string;
          options: NonNullable<Json>;
          report_id: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: never;
          kind: string;
          options?: NonNullable<Json>;
          report_id: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          id?: never;
          kind?: string;
          options?: NonNullable<Json>;
          report_id?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "download_logs_report_id_fkey";
            columns: ["report_id"];
            isOneToOne: false;
            referencedRelation: "reports";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "download_logs_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      evaluations: {
        Row: {
          created_at: string;
          evidence: NonNullable<Json>;
          feedback: string | null;
          id: string;
          phase_position: number;
          rubric_level: number | null;
          score: number;
          session_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          evidence?: NonNullable<Json>;
          feedback?: string | null;
          id?: string;
          phase_position: number;
          rubric_level?: number | null;
          score: number;
          session_id: string;
        };
        Update: {
          created_at?: string;
          evidence?: NonNullable<Json>;
          feedback?: string | null;
          id?: string;
          phase_position?: number;
          rubric_level?: number | null;
          score?: number;
          session_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "evaluations_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "interview_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      external_listings: {
        Row: {
          company: string;
          dedupe_key: string;
          description_text: string | null;
          excerpt: string;
          expires_at: string | null;
          external_id: string;
          fetched_at: string;
          id: string;
          location: string | null;
          posted_at: string | null;
          remote: boolean;
          source: string;
          tags: string[];
          title: string;
          url: string;
        };
        ComputedFields: never;
        Insert: {
          company?: string;
          dedupe_key?: string;
          description_text?: string | null;
          excerpt?: string;
          expires_at?: string | null;
          external_id: string;
          fetched_at?: string;
          id?: string;
          location?: string | null;
          posted_at?: string | null;
          remote?: boolean;
          source: string;
          tags?: string[];
          title: string;
          url: string;
        };
        Update: {
          company?: string;
          dedupe_key?: string;
          description_text?: string | null;
          excerpt?: string;
          expires_at?: string | null;
          external_id?: string;
          fetched_at?: string;
          id?: string;
          location?: string | null;
          posted_at?: string | null;
          remote?: boolean;
          source?: string;
          tags?: string[];
          title?: string;
          url?: string;
        };
        Relationships: [];
      };
      integrations: {
        Row: {
          category: string;
          config: NonNullable<Json>;
          id: string;
          is_active: boolean;
          monthly_budget_usd: number | null;
          name: string;
          secret_ciphertext: string | null;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category: string;
          config?: NonNullable<Json>;
          id: string;
          is_active?: boolean;
          monthly_budget_usd?: number | null;
          name: string;
          secret_ciphertext?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          category?: string;
          config?: NonNullable<Json>;
          id?: string;
          is_active?: boolean;
          monthly_budget_usd?: number | null;
          name?: string;
          secret_ciphertext?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      interview_sessions: {
        Row: {
          application_id: string | null;
          candidate_id: string;
          created_at: string;
          current_phase: number;
          ended_at: string | null;
          id: string;
          job_id: string;
          kind: Database["public"]["Enums"]["session_kind"];
          language: string;
          phase_state: NonNullable<Json>;
          points_spent: number;
          proctoring_verified_at: string | null;
          sponsored: boolean;
          started_at: string | null;
          status: Database["public"]["Enums"]["session_status"];
          tts_calls: number;
        };
        ComputedFields: never;
        Insert: {
          application_id?: string | null;
          candidate_id: string;
          created_at?: string;
          current_phase?: number;
          ended_at?: string | null;
          id?: string;
          job_id: string;
          kind: Database["public"]["Enums"]["session_kind"];
          language?: string;
          phase_state?: NonNullable<Json>;
          points_spent?: number;
          proctoring_verified_at?: string | null;
          sponsored?: boolean;
          started_at?: string | null;
          status?: Database["public"]["Enums"]["session_status"];
          tts_calls?: number;
        };
        Update: {
          application_id?: string | null;
          candidate_id?: string;
          created_at?: string;
          current_phase?: number;
          ended_at?: string | null;
          id?: string;
          job_id?: string;
          kind?: Database["public"]["Enums"]["session_kind"];
          language?: string;
          phase_state?: NonNullable<Json>;
          points_spent?: number;
          proctoring_verified_at?: string | null;
          sponsored?: boolean;
          started_at?: string | null;
          status?: Database["public"]["Enums"]["session_status"];
          tts_calls?: number;
        };
        Relationships: [
          {
            foreignKeyName: "interview_sessions_application_id_fkey";
            columns: ["application_id"];
            isOneToOne: false;
            referencedRelation: "applications";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "interview_sessions_candidate_id_fkey";
            columns: ["candidate_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "interview_sessions_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
        ];
      };
      job_source_state: {
        Row: {
          last_count: number;
          last_error: string | null;
          last_ok_at: string | null;
          last_run_at: string | null;
          locked_until: string | null;
          source: string;
        };
        ComputedFields: never;
        Insert: {
          last_count?: number;
          last_error?: string | null;
          last_ok_at?: string | null;
          last_run_at?: string | null;
          locked_until?: string | null;
          source: string;
        };
        Update: {
          last_count?: number;
          last_error?: string | null;
          last_ok_at?: string | null;
          last_run_at?: string | null;
          locked_until?: string | null;
          source?: string;
        };
        Relationships: [];
      };
      jobs: {
        Row: {
          closes_at: string | null;
          company_about: string | null;
          company_brief: string | null;
          company_industry: string | null;
          company_name: string | null;
          company_website: string | null;
          created_at: string;
          created_by: string | null;
          description_md: string | null;
          domain: string;
          employment_type: string | null;
          id: string;
          interview_languages: string[];
          jd_brief: string | null;
          jd_file_path: string | null;
          key_terms: string[];
          listing_id: string | null;
          location: string | null;
          must_haves: string[];
          must_verify: string[];
          nice_to_haves: string[];
          opens_at: string;
          org_id: string;
          owner_id: string | null;
          persona: string | null;
          practice_enabled: boolean;
          published_at: string | null;
          red_flags: string[];
          salary: string | null;
          seniority: string | null;
          shortlist_threshold: number;
          source: string;
          source_name: string | null;
          source_url: string | null;
          status: Database["public"]["Enums"]["job_status"];
          summary: string | null;
          title: string;
          work_mode: string;
        };
        ComputedFields: never;
        Insert: {
          closes_at?: string | null;
          company_about?: string | null;
          company_brief?: string | null;
          company_industry?: string | null;
          company_name?: string | null;
          company_website?: string | null;
          created_at?: string;
          created_by?: string | null;
          description_md?: string | null;
          domain?: string;
          employment_type?: string | null;
          id?: string;
          interview_languages?: string[];
          jd_brief?: string | null;
          jd_file_path?: string | null;
          key_terms?: string[];
          listing_id?: string | null;
          location?: string | null;
          must_haves?: string[];
          must_verify?: string[];
          nice_to_haves?: string[];
          opens_at?: string;
          org_id: string;
          owner_id?: string | null;
          persona?: string | null;
          practice_enabled?: boolean;
          published_at?: string | null;
          red_flags?: string[];
          salary?: string | null;
          seniority?: string | null;
          shortlist_threshold?: number;
          source?: string;
          source_name?: string | null;
          source_url?: string | null;
          status?: Database["public"]["Enums"]["job_status"];
          summary?: string | null;
          title: string;
          work_mode?: string;
        };
        Update: {
          closes_at?: string | null;
          company_about?: string | null;
          company_brief?: string | null;
          company_industry?: string | null;
          company_name?: string | null;
          company_website?: string | null;
          created_at?: string;
          created_by?: string | null;
          description_md?: string | null;
          domain?: string;
          employment_type?: string | null;
          id?: string;
          interview_languages?: string[];
          jd_brief?: string | null;
          jd_file_path?: string | null;
          key_terms?: string[];
          listing_id?: string | null;
          location?: string | null;
          must_haves?: string[];
          must_verify?: string[];
          nice_to_haves?: string[];
          opens_at?: string;
          org_id?: string;
          owner_id?: string | null;
          persona?: string | null;
          practice_enabled?: boolean;
          published_at?: string | null;
          red_flags?: string[];
          salary?: string | null;
          seniority?: string | null;
          shortlist_threshold?: number;
          source?: string;
          source_name?: string | null;
          source_url?: string | null;
          status?: Database["public"]["Enums"]["job_status"];
          summary?: string | null;
          title?: string;
          work_mode?: string;
        };
        Relationships: [
          {
            foreignKeyName: "jobs_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "jobs_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "external_listings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "jobs_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "jobs_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      oauth_clients: {
        Row: {
          client_uri: string | null;
          created_at: string;
          id: string;
          logo_uri: string | null;
          name: string;
          redirect_uris: string[];
          refreshed_at: string;
          secret_hash: string | null;
        };
        ComputedFields: never;
        Insert: {
          client_uri?: string | null;
          created_at?: string;
          id: string;
          logo_uri?: string | null;
          name: string;
          redirect_uris: string[];
          refreshed_at?: string;
          secret_hash?: string | null;
        };
        Update: {
          client_uri?: string | null;
          created_at?: string;
          id?: string;
          logo_uri?: string | null;
          name?: string;
          redirect_uris?: string[];
          refreshed_at?: string;
          secret_hash?: string | null;
        };
        Relationships: [];
      };
      oauth_codes: {
        Row: {
          client_id: string;
          code_challenge: string;
          code_hash: string;
          expires_at: string;
          profile_id: string;
          redirect_uri: string;
          resource: string;
          scope: string;
          used_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          client_id: string;
          code_challenge: string;
          code_hash: string;
          expires_at: string;
          profile_id: string;
          redirect_uri: string;
          resource: string;
          scope: string;
          used_at?: string | null;
        };
        Update: {
          client_id?: string;
          code_challenge?: string;
          code_hash?: string;
          expires_at?: string;
          profile_id?: string;
          redirect_uri?: string;
          resource?: string;
          scope?: string;
          used_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "oauth_codes_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "oauth_clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "oauth_codes_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      oauth_grants: {
        Row: {
          access_expires_at: string | null;
          access_hash: string | null;
          client_id: string;
          created_at: string;
          id: string;
          last_used_at: string | null;
          profile_id: string;
          refresh_expires_at: string | null;
          refresh_hash: string | null;
          resource: string;
          revoked_at: string | null;
          scope: string;
        };
        ComputedFields: never;
        Insert: {
          access_expires_at?: string | null;
          access_hash?: string | null;
          client_id: string;
          created_at?: string;
          id?: string;
          last_used_at?: string | null;
          profile_id: string;
          refresh_expires_at?: string | null;
          refresh_hash?: string | null;
          resource: string;
          revoked_at?: string | null;
          scope: string;
        };
        Update: {
          access_expires_at?: string | null;
          access_hash?: string | null;
          client_id?: string;
          created_at?: string;
          id?: string;
          last_used_at?: string | null;
          profile_id?: string;
          refresh_expires_at?: string | null;
          refresh_hash?: string | null;
          resource?: string;
          revoked_at?: string | null;
          scope?: string;
        };
        Relationships: [
          {
            foreignKeyName: "oauth_grants_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "oauth_clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "oauth_grants_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      org_connections: {
        Row: {
          account_email: string | null;
          config: NonNullable<Json>;
          connected_at: string;
          kind: string;
          org_id: string;
          provider: string;
          secret_ciphertext: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_email?: string | null;
          config?: NonNullable<Json>;
          connected_at?: string;
          kind: string;
          org_id: string;
          provider: string;
          secret_ciphertext?: string | null;
        };
        Update: {
          account_email?: string | null;
          config?: NonNullable<Json>;
          connected_at?: string;
          kind?: string;
          org_id?: string;
          provider?: string;
          secret_ciphertext?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "org_connections_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      org_invites: {
        Row: {
          accepted_at: string | null;
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
          org_id: string;
          pre_approved: boolean;
          role: Database["public"]["Enums"]["member_role"];
          token: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          created_at?: string;
          email: string;
          expires_at?: string;
          id?: string;
          org_id: string;
          pre_approved?: boolean;
          role?: Database["public"]["Enums"]["member_role"];
          token?: string;
        };
        Update: {
          accepted_at?: string | null;
          created_at?: string;
          email?: string;
          expires_at?: string;
          id?: string;
          org_id?: string;
          pre_approved?: boolean;
          role?: Database["public"]["Enums"]["member_role"];
          token?: string;
        };
        Relationships: [
          {
            foreignKeyName: "org_invites_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      org_members: {
        Row: {
          created_at: string;
          org_id: string;
          role: Database["public"]["Enums"]["member_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          org_id: string;
          role?: Database["public"]["Enums"]["member_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          org_id?: string;
          role?: Database["public"]["Enums"]["member_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "org_members_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "org_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      organizations: {
        Row: {
          about: string | null;
          approved_at: string | null;
          approved_by: string | null;
          cost_alert_usd: number | null;
          country: string | null;
          created_at: string;
          created_by: string | null;
          data_retention_days: number;
          defaults: NonNullable<Json>;
          id: string;
          industry: string | null;
          info_request: string | null;
          is_system: boolean;
          name: string;
          plan_id: string | null;
          registration_no: string | null;
          reject_reason: string | null;
          size: string | null;
          source: string;
          status: Database["public"]["Enums"]["org_status"];
          trial_ends_at: string | null;
          website: string | null;
        };
        ComputedFields: never;
        Insert: {
          about?: string | null;
          approved_at?: string | null;
          approved_by?: string | null;
          cost_alert_usd?: number | null;
          country?: string | null;
          created_at?: string;
          created_by?: string | null;
          data_retention_days?: number;
          defaults?: NonNullable<Json>;
          id?: string;
          industry?: string | null;
          info_request?: string | null;
          is_system?: boolean;
          name: string;
          plan_id?: string | null;
          registration_no?: string | null;
          reject_reason?: string | null;
          size?: string | null;
          source?: string;
          status?: Database["public"]["Enums"]["org_status"];
          trial_ends_at?: string | null;
          website?: string | null;
        };
        Update: {
          about?: string | null;
          approved_at?: string | null;
          approved_by?: string | null;
          cost_alert_usd?: number | null;
          country?: string | null;
          created_at?: string;
          created_by?: string | null;
          data_retention_days?: number;
          defaults?: NonNullable<Json>;
          id?: string;
          industry?: string | null;
          info_request?: string | null;
          is_system?: boolean;
          name?: string;
          plan_id?: string | null;
          registration_no?: string | null;
          reject_reason?: string | null;
          size?: string | null;
          source?: string;
          status?: Database["public"]["Enums"]["org_status"];
          trial_ends_at?: string | null;
          website?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "organizations_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organizations_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organizations_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
        ];
      };
      payments: {
        Row: {
          amount_cents: number;
          created_at: string;
          currency: string;
          id: string;
          pack_id: string | null;
          paid_at: string | null;
          points: number;
          provider: string;
          raw: Json | null;
          reference: string;
          status: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          created_at?: string;
          currency: string;
          id?: string;
          pack_id?: string | null;
          paid_at?: string | null;
          points: number;
          provider: string;
          raw?: Json | null;
          reference: string;
          status?: string;
          user_id: string;
        };
        Update: {
          amount_cents?: number;
          created_at?: string;
          currency?: string;
          id?: string;
          pack_id?: string | null;
          paid_at?: string | null;
          points?: number;
          provider?: string;
          raw?: Json | null;
          reference?: string;
          status?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payments_pack_id_fkey";
            columns: ["pack_id"];
            isOneToOne: false;
            referencedRelation: "point_packs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      phases: {
        Row: {
          competency: string;
          duration_sec: number;
          follow_ups: number;
          id: string;
          job_id: string;
          kind: Database["public"]["Enums"]["phase_kind"];
          live_level: Database["public"]["Enums"]["level"];
          name: string;
          position: number;
          question_count: number;
          rubric: NonNullable<Json>;
          video_brief: string | null;
          video_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          competency: string;
          duration_sec?: number;
          follow_ups?: number;
          id?: string;
          job_id: string;
          kind?: Database["public"]["Enums"]["phase_kind"];
          live_level?: Database["public"]["Enums"]["level"];
          name: string;
          position: number;
          question_count?: number;
          rubric?: NonNullable<Json>;
          video_brief?: string | null;
          video_url?: string | null;
        };
        Update: {
          competency?: string;
          duration_sec?: number;
          follow_ups?: number;
          id?: string;
          job_id?: string;
          kind?: Database["public"]["Enums"]["phase_kind"];
          live_level?: Database["public"]["Enums"]["level"];
          name?: string;
          position?: number;
          question_count?: number;
          rubric?: NonNullable<Json>;
          video_brief?: string | null;
          video_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "phases_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
        ];
      };
      phone_verifications: {
        Row: {
          attempts: number;
          code_hash: string;
          created_at: string;
          expires_at: string;
          id: string;
          phone: string;
          user_id: string;
          verified_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          code_hash: string;
          created_at?: string;
          expires_at: string;
          id?: string;
          phone: string;
          user_id: string;
          verified_at?: string | null;
        };
        Update: {
          attempts?: number;
          code_hash?: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          phone?: string;
          user_id?: string;
          verified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "phone_verifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      plans: {
        Row: {
          currency: string;
          features: string[];
          id: string;
          is_popular: boolean;
          is_public: boolean;
          limits: NonNullable<Json>;
          name: string;
          price_annual_cents: number | null;
          price_monthly_cents: number | null;
          slug: string;
          sort: number;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          currency?: string;
          features?: string[];
          id?: string;
          is_popular?: boolean;
          is_public?: boolean;
          limits?: NonNullable<Json>;
          name: string;
          price_annual_cents?: number | null;
          price_monthly_cents?: number | null;
          slug: string;
          sort?: number;
          status?: string;
          updated_at?: string;
        };
        Update: {
          currency?: string;
          features?: string[];
          id?: string;
          is_popular?: boolean;
          is_public?: boolean;
          limits?: NonNullable<Json>;
          name?: string;
          price_annual_cents?: number | null;
          price_monthly_cents?: number | null;
          slug?: string;
          sort?: number;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      platform_settings: {
        Row: {
          key: string;
          updated_at: string;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          key: string;
          updated_at?: string;
          value: NonNullable<Json>;
        };
        Update: {
          key?: string;
          updated_at?: string;
          value?: NonNullable<Json>;
        };
        Relationships: [];
      };
      point_packs: {
        Row: {
          best_value: boolean;
          currency: string;
          id: string;
          live: boolean;
          name: string;
          points: number;
          price_cents: number;
          sort: number;
        };
        ComputedFields: never;
        Insert: {
          best_value?: boolean;
          currency?: string;
          id?: string;
          live?: boolean;
          name: string;
          points: number;
          price_cents: number;
          sort?: number;
        };
        Update: {
          best_value?: boolean;
          currency?: string;
          id?: string;
          live?: boolean;
          name?: string;
          points?: number;
          price_cents?: number;
          sort?: number;
        };
        Relationships: [];
      };
      point_rates: {
        Row: {
          action: string;
          points: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          points: number;
          updated_at?: string;
        };
        Update: {
          action?: string;
          points?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      points_ledger: {
        Row: {
          bucket: string;
          created_at: string;
          delta: number;
          id: number;
          reason: string;
          ref_id: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          bucket?: string;
          created_at?: string;
          delta: number;
          id?: never;
          reason: string;
          ref_id?: string | null;
          user_id: string;
        };
        Update: {
          bucket?: string;
          created_at?: string;
          delta?: number;
          id?: never;
          reason?: string;
          ref_id?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "points_ledger_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      proctor_events: {
        Row: {
          at: string;
          detail: NonNullable<Json>;
          id: number;
          kind: string;
          session_id: string;
        };
        ComputedFields: never;
        Insert: {
          at?: string;
          detail?: NonNullable<Json>;
          id?: never;
          kind: string;
          session_id: string;
        };
        Update: {
          at?: string;
          detail?: NonNullable<Json>;
          id?: never;
          kind?: string;
          session_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "proctor_events_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "interview_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          created_at: string;
          email: string;
          email_verified_at: string | null;
          full_name: string | null;
          headline: string | null;
          id: string;
          location: string | null;
          phone: string | null;
          phone_verified_at: string | null;
          role: Database["public"]["Enums"]["user_role"];
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          created_at?: string;
          email: string;
          email_verified_at?: string | null;
          full_name?: string | null;
          headline?: string | null;
          id: string;
          location?: string | null;
          phone?: string | null;
          phone_verified_at?: string | null;
          role?: Database["public"]["Enums"]["user_role"];
        };
        Update: {
          avatar_url?: string | null;
          created_at?: string;
          email?: string;
          email_verified_at?: string | null;
          full_name?: string | null;
          headline?: string | null;
          id?: string;
          location?: string | null;
          phone?: string | null;
          phone_verified_at?: string | null;
          role?: Database["public"]["Enums"]["user_role"];
        };
        Relationships: [];
      };
      report_shares: {
        Row: {
          created_at: string;
          created_by: string | null;
          expires_at: string;
          id: string;
          note: string | null;
          report_id: string;
          revoked_at: string | null;
          token: string;
          view_count: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          expires_at: string;
          id?: string;
          note?: string | null;
          report_id: string;
          revoked_at?: string | null;
          token?: string;
          view_count?: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          expires_at?: string;
          id?: string;
          note?: string | null;
          report_id?: string;
          revoked_at?: string | null;
          token?: string;
          view_count?: number;
        };
        Relationships: [
          {
            foreignKeyName: "report_shares_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "report_shares_report_id_fkey";
            columns: ["report_id"];
            isOneToOne: false;
            referencedRelation: "reports";
            referencedColumns: ["id"];
          },
        ];
      };
      reports: {
        Row: {
          band: string;
          created_at: string;
          details: NonNullable<Json>;
          id: string;
          integrity: NonNullable<Json>;
          next_steps: string | null;
          overall_score: number;
          phase_summaries: NonNullable<Json>;
          recommendation: string | null;
          risks: string[];
          session_id: string;
          strengths: string[];
          summary: string | null;
        };
        ComputedFields: never;
        Insert: {
          band: string;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: string;
          integrity?: NonNullable<Json>;
          next_steps?: string | null;
          overall_score: number;
          phase_summaries?: NonNullable<Json>;
          recommendation?: string | null;
          risks?: string[];
          session_id: string;
          strengths?: string[];
          summary?: string | null;
        };
        Update: {
          band?: string;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: string;
          integrity?: NonNullable<Json>;
          next_steps?: string | null;
          overall_score?: number;
          phase_summaries?: NonNullable<Json>;
          recommendation?: string | null;
          risks?: string[];
          session_id?: string;
          strengths?: string[];
          summary?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "reports_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: true;
            referencedRelation: "interview_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      session_summaries: {
        Row: {
          phase_position: number;
          session_id: string;
          summary: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          phase_position: number;
          session_id: string;
          summary: string;
          updated_at?: string;
        };
        Update: {
          phase_position?: number;
          session_id?: string;
          summary?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "session_summaries_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "interview_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      session_turns: {
        Row: {
          content: string;
          created_at: string;
          id: number;
          meta: NonNullable<Json>;
          phase_position: number;
          role: string;
          session_id: string;
        };
        ComputedFields: never;
        Insert: {
          content: string;
          created_at?: string;
          id?: never;
          meta?: NonNullable<Json>;
          phase_position: number;
          role: string;
          session_id: string;
        };
        Update: {
          content?: string;
          created_at?: string;
          id?: never;
          meta?: NonNullable<Json>;
          phase_position?: number;
          role?: string;
          session_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "session_turns_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "interview_sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      usage_events: {
        Row: {
          cost_usd: number;
          created_at: string;
          id: number;
          model: string | null;
          org_id: string | null;
          provider: string;
          purpose: string | null;
          service: string;
          session_id: string | null;
          units: NonNullable<Json>;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          cost_usd?: number;
          created_at?: string;
          id?: never;
          model?: string | null;
          org_id?: string | null;
          provider: string;
          purpose?: string | null;
          service: string;
          session_id?: string | null;
          units?: NonNullable<Json>;
          user_id?: string | null;
        };
        Update: {
          cost_usd?: number;
          created_at?: string;
          id?: never;
          model?: string | null;
          org_id?: string | null;
          provider?: string;
          purpose?: string | null;
          service?: string;
          session_id?: string | null;
          units?: NonNullable<Json>;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "usage_events_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "usage_events_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "interview_sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "usage_events_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      point_balances: {
        Row: {
          balance: number;
          free_balance: number;
          purchased_balance: number;
          user_id: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "points_ledger_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      bump_tts_calls: { Args: { p_max: number; p_session: string }; Returns: boolean };
      claim_job_source: { Args: { p_lock_seconds: number; p_min_seconds: number; p_source: string }; Returns: boolean };
      credit_payment: { Args: { p_raw: Json; p_reference: string }; Returns: boolean };
      purge_candidate_data: {
        Args: { p_ahead_days?: number; p_dry_run?: boolean; p_org?: string };
        Returns: { applications: number; interviews: number; org_id: string }[];
      };
      grant_welcome_points: { Args: { p_amount: number; p_user: string }; Returns: boolean };
      spend_points: { Args: { p_amount: number; p_reason: string; p_ref: string; p_user: string }; Returns: number };
      spend_today_usd: { Args: Record<PropertyKey, never>; Returns: number };
    };
    Enums: {
      application_status: "applied" | "screened" | "shortlisted" | "invited" | "interviewed" | "rejected" | "hired";
      job_status: "draft" | "open" | "closed";
      level: "foundation" | "intermediate" | "advanced" | "expert";
      member_role: "owner" | "admin" | "recruiter" | "hiring_manager";
      org_status: "pending" | "approved" | "rejected" | "info_requested";
      phase_kind: "conversation" | "mcq" | "video";
      session_kind: "practice" | "live";
      session_status: "ready" | "in_progress" | "paused" | "completed" | "abandoned";
      user_role: "candidate" | "employer" | "platform_admin";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] & DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      application_status: ["applied", "screened", "shortlisted", "invited", "interviewed", "rejected", "hired"],
      job_status: ["draft", "open", "closed"],
      level: ["foundation", "intermediate", "advanced", "expert"],
      member_role: ["owner", "admin", "recruiter", "hiring_manager"],
      org_status: ["pending", "approved", "rejected", "info_requested"],
      phase_kind: ["conversation", "mcq", "video"],
      session_kind: ["practice", "live"],
      session_status: ["ready", "in_progress", "paused", "completed", "abandoned"],
      user_role: ["candidate", "employer", "platform_admin"],
    },
  },
} as const;
