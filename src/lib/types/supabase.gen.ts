import type {
  MatchFeedbackRow,
  MatchRow,
  NotificationRow,
  ProfileRow,
} from "@/lib/types/database";

/** Narrow Supabase typings for interview readability (full codegen optional). */
export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: Omit<ProfileRow, "id"> & { id?: string };
        Update: Partial<ProfileRow>;
        Relationships: [];
      };
      matches: {
        Row: MatchRow;
        Insert: Omit<MatchRow, "id" | "created_at"> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<MatchRow>;
        Relationships: [];
      };
      match_feedback: {
        Row: MatchFeedbackRow;
        Insert: Omit<MatchFeedbackRow, "id" | "created_at"> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<MatchFeedbackRow>;
        Relationships: [];
      };
      notifications: {
        Row: NotificationRow;
        Insert: Omit<NotificationRow, "id" | "created_at"> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<NotificationRow>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
