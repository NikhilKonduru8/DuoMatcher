"use client";

import { useEffect } from "react";
import type { ProfileRow } from "@/lib/types/database";
import { useSupabaseBrowser } from "@/hooks/useSupabaseBrowser";

export function useProfileVerificationChannel(
  profileId: string | null,
  onUpdate: (row: ProfileRow) => void,
) {
  const supabase = useSupabaseBrowser();

  useEffect(() => {
    if (!supabase || !profileId) return;

    const channel = supabase
      .channel(`profile-${profileId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "profiles",
          filter: `id=eq.${profileId}`,
        },
        (payload) => {
          const next = payload.new as ProfileRow;
          onUpdate(next);
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, profileId, onUpdate]);
}
