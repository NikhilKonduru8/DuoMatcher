import { createClient } from "@supabase/supabase-js";
import type { NotificationRow } from "@/lib/types/database";
import { getSupabaseSecretKey, getSupabaseUrl } from "@/lib/supabase/keys";

/**
 * Secret / service_role client — server / API routes only.
 * Bypasses RLS; use narrowly (notifications insert, etc.).
 *
 * Note: If `sb_secret_...` inserts fail with 401, use the legacy **service_role** JWT
 * from Dashboard → API Keys → “Legacy” tab until your stack fully supports secret keys.
 *
 * Note: We use an untyped client here because Supabase v2 + a hand-rolled Database
 * shape can infer `never` for inserts in some TS versions; rows stay strict at boundaries.
 */
export function createAdminSupabaseClient() {
  const url = getSupabaseUrl();
  const key = getSupabaseSecretKey();
  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY (or legacy SUPABASE_SERVICE_ROLE_KEY)",
    );
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export type NotificationInsert = Pick<NotificationRow, "user_id" | "message" | "is_read">;
