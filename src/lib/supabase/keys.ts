/**
 * Supabase dashboard now ships `sb_publishable_...` and `sb_secret_...` keys.
 * Legacy JWT `anon` / `service_role` keys still work until fully deprecated — we accept both.
 * @see https://supabase.com/docs/guides/getting-started/api-keys
 */

function trim(s: string | undefined): string | undefined {
  return s?.trim() || undefined;
}

/**
 * Supabase JS client expects the project root (Settings → API → Project URL),
 * e.g. https://xyz.supabase.co — not .../rest/v1/.
 */
export function normalizeSupabaseUrl(url: string): string {
  let u = url.trim().replace(/\/+$/, "");
  u = u.replace(/\/rest\/v1\/?$/i, "");
  return u.replace(/\/+$/, "");
}

export function getSupabasePublishableKey(): string | undefined {
  return trim(
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

export function getSupabaseSecretKey(): string | undefined {
  return trim(process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function getSupabaseUrl(): string | undefined {
  const u = trim(process.env.NEXT_PUBLIC_SUPABASE_URL);
  return u ? normalizeSupabaseUrl(u) : undefined;
}

/** Client-side check (NEXT_PUBLIC_* are inlined at build time). */
export function getBrowserSupabaseEnvStatus(): {
  ok: boolean;
  missing: string[];
} {
  const missing: string[] = [];
  if (!getSupabaseUrl()) missing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!getSupabasePublishableKey()) {
    missing.push(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or legacy NEXT_PUBLIC_SUPABASE_ANON_KEY)",
    );
  }
  return { ok: missing.length === 0, missing };
}
