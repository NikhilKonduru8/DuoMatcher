"use client";

import { motion } from "framer-motion";
import { useCallback, useEffect, useState, useTransition } from "react";
import { useDevUser } from "@/contexts/DevUserContext";
import { useSupabaseBrowser } from "@/hooks/useSupabaseBrowser";
import type { ProfileRow } from "@/lib/types/database";
import { ProfileCard } from "@/components/drop/ProfileCard";
import { RejectionModal } from "@/components/drop/RejectionModal";
import { GlassPanel } from "@/components/ui/GlassPanel";

/**
 * match_feedback rows support future ranking improvements; not shown in product UI.
 */
export function WeeklyDropDashboard() {
  const { userId } = useDevUser();
  const supabase = useSupabaseBrowser();
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [modal, setModal] = useState<{ open: boolean; target: ProfileRow | null }>(
    { open: false, target: null },
  );
  const [listLoaded, setListLoaded] = useState(false);
  const [, startTransition] = useTransition();

  const load = useCallback(async () => {
    if (!supabase) {
      setListLoaded(false);
      return;
    }
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .neq("id", userId)
      .order("last_drop_at", { ascending: true })
      .limit(10);

    if (error) {
      startTransition(() => {
        setProfiles([]);
        setListLoaded(true);
      });
      return;
    }

    const slice = (data as ProfileRow[]).slice(0, 3);
    startTransition(() => {
      setProfiles(slice);
      setListLoaded(true);
    });
  }, [supabase, userId, startTransition]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mount fetch; updates use startTransition inside load
    void load();
  }, [load]);

  const submitPass = async (target: ProfileRow, reason: string, details: string) => {
    if (!supabase) return;
    const { data: match, error: mErr } = await supabase
      .from("matches")
      .insert({
        user_id: userId,
        target_id: target.id,
        status: "rejected",
      })
      .select("id")
      .single();
    if (mErr || !match) return;
    await supabase.from("match_feedback").insert({
      match_id: match.id,
      reason,
      details: details || null,
    });
    void load();
  };

  return (
    <GlassPanel className="overflow-hidden p-1">
      <div className="px-4 pb-3 pt-4 text-center">
        <h2 className="text-sm font-medium text-zinc-300">Your drop</h2>
        <p className="mt-1 text-xs text-zinc-500">Tap a card to pass with a quick note</p>
      </div>

      {!supabase ? (
        <div className="px-4 pb-6 pt-2 text-center">
          <div className="mx-auto h-8 w-8 animate-pulse rounded-full bg-white/10" />
          <p className="mt-3 text-xs text-zinc-500">Getting things ready…</p>
        </div>
      ) : !listLoaded ? (
        <div className="flex flex-col items-center px-4 pb-8 pt-4">
          <div className="h-32 w-full max-w-[200px] animate-pulse rounded-3xl bg-white/5" />
          <p className="mt-4 text-xs text-zinc-500">Loading this week&apos;s picks…</p>
        </div>
      ) : profiles.length === 0 ? (
        <div className="px-4 pb-8 pt-2 text-center">
          <p className="text-sm text-zinc-400">No one in your drop yet.</p>
          <p className="mt-2 text-xs text-zinc-600">
            Check back soon—or ask your host to seed demo profiles.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4 px-2 pb-4">
          {profiles.map((p, i) => (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 * i, duration: 0.45 }}
            >
              <ProfileCard
                profile={p}
                priority={i === 0}
                onPass={() => setModal({ open: true, target: p })}
              />
            </motion.div>
          ))}
        </div>
      )}

      <RejectionModal
        open={modal.open && Boolean(modal.target)}
        profileName={modal.target?.full_name ?? ""}
        onClose={() => setModal({ open: false, target: null })}
        onSubmit={async (reason, details) => {
          if (modal.target) await submitPass(modal.target, reason, details);
        }}
      />
    </GlassPanel>
  );
}
