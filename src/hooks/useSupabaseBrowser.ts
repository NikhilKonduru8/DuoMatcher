"use client";

import { getBrowserSupabase } from "@/lib/supabase/browserSingleton";

/**
 * Returns the shared Supabase browser client (or null if env is missing).
 * Singleton avoids multiple GoTrueClient instances in one tab.
 */
export function useSupabaseBrowser() {
  return getBrowserSupabase();
}
