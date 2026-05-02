"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import type { NotificationRow } from "@/lib/types/database";
import { useDevUser } from "@/contexts/DevUserContext";
import { useSupabaseBrowser } from "@/hooks/useSupabaseBrowser";

export function useNotificationsFeed() {
  const { userId } = useDevUser();
  const supabase = useSupabaseBrowser();
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [, startTransition] = useTransition();

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(20);
    if (!error && data) {
      startTransition(() => setItems(data as NotificationRow[]));
    }
  }, [supabase, userId, startTransition]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!supabase) return;
    const channel = supabase
      .channel(`notif-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void load();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, userId, load]);

  return { items, reload: load, connected: Boolean(supabase) };
}
