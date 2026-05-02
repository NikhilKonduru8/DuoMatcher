"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { useCallback, useEffect, useState, useTransition } from "react";
import { useDevUser } from "@/contexts/DevUserContext";
import { useSupabaseBrowser } from "@/hooks/useSupabaseBrowser";
import type { MatchRow, ProfileRow } from "@/lib/types/database";

interface MatchWithProfile extends MatchRow {
  target_profile?: ProfileRow;
  from_profile?: ProfileRow;
}

export function MatchesFeed() {
  const { userId, switchVersion } = useDevUser();
  const supabase = useSupabaseBrowser();
  const [myLikes, setMyLikes] = useState<MatchWithProfile[]>([]);
  const [likedMe, setLikedMe] = useState<MatchWithProfile[]>([]);
  const [thisWeekProfiles, setThisWeekProfiles] = useState<ProfileRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [, startTransition] = useTransition();

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    
    try {
      const { data: sentMatches } = await supabase
        .from("matches")
        .select("*, target_profile:profiles!matches_target_id_fkey(*)")
        .eq("user_id", userId)
        .in("status", ["liked", "pending", "accepted"]);
      
      const { data: receivedMatches } = await supabase
        .from("matches")
        .select("*, from_profile:profiles!matches_user_id_fkey(*)")
        .eq("target_id", userId)
        .in("status", ["liked", "pending", "accepted"]);
      
      const { data: profiles } = await supabase
        .from("profiles")
        .select("*")
        .neq("id", userId)
        .order("last_drop_at", { ascending: true })
        .limit(10);
      
      startTransition(() => {
        setMyLikes((sentMatches as MatchWithProfile[]) ?? []);
        setLikedMe((receivedMatches as MatchWithProfile[]) ?? []);
        setThisWeekProfiles((profiles as ProfileRow[]) ?? []);
        setLoading(false);
      });
    } catch (err) {
      console.error("Error loading matches:", err);
      setLoading(false);
    }
  }, [supabase, userId, startTransition]);

  useEffect(() => {
    void load();
  }, [load, switchVersion]);

  useEffect(() => {
    if (!supabase) return;
    const channel = supabase
      .channel(`matches-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "matches" },
        () => void load()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, userId, load]);

  if (!supabase || loading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="h-10 w-10 animate-pulse rounded-full bg-gradient-to-br from-orange-500/20 to-rose-500/20" />
      </div>
    );
  }

  const mutuals = myLikes.filter((m) => 
    likedMe.some((l) => l.user_id === m.target_id)
  );

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <header className="shrink-0 px-4 py-4">
        <h2 className="text-xl font-bold text-white">Matches</h2>
        <p className="mt-1 text-sm text-zinc-400">
          Your connections this week
        </p>
      </header>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 pb-4">
        {mutuals.length > 0 && (
          <section>
            <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              Mutual Matches ({mutuals.length})
            </h3>
            <div className="space-y-2">
              {mutuals.map((m) => {
                const profile = m.target_profile;
                if (!profile) return null;
                return (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3"
                  >
                    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full border-2 border-emerald-500/50">
                      {profile.avatar_url ? (
                        <Image src={profile.avatar_url} alt="" fill className="object-cover" sizes="56px" />
                      ) : (
                        <div className="h-full w-full bg-zinc-800" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-white">{profile.full_name}</p>
                      <p className="text-xs text-emerald-400">It&apos;s a match! Start chatting</p>
                    </div>
                    <motion.button
                      whileTap={{ scale: 0.95 }}
                      className="shrink-0 rounded-full bg-emerald-500 px-4 py-2 text-xs font-semibold text-white"
                    >
                      Chat
                    </motion.button>
                  </motion.div>
                );
              })}
            </div>
          </section>
        )}

        {myLikes.length > 0 && (
          <section>
            <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-orange-400">
              <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
                <path d="M11.645 20.91l-.007-.003-.022-.012a15.247 15.247 0 01-.383-.218 25.18 25.18 0 01-4.244-3.17C4.688 15.36 2.25 12.174 2.25 8.25 2.25 5.322 4.714 3 7.688 3A5.5 5.5 0 0112 5.052 5.5 5.5 0 0116.313 3c2.973 0 5.437 2.322 5.437 5.25 0 3.925-2.438 7.111-4.739 9.256a25.175 25.175 0 01-4.244 3.17 15.247 15.247 0 01-.383.219l-.022.012-.007.004-.003.001a.752.752 0 01-.704 0l-.003-.001z" />
              </svg>
              You Liked ({myLikes.length})
            </h3>
            <div className="space-y-2">
              {myLikes.filter((m) => !mutuals.some((mu) => mu.target_id === m.target_id)).map((m) => {
                const profile = m.target_profile;
                if (!profile) return null;
                return (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center gap-3 rounded-2xl border border-orange-500/20 bg-orange-500/5 p-3"
                  >
                    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border border-orange-500/30">
                      {profile.avatar_url ? (
                        <Image src={profile.avatar_url} alt="" fill className="object-cover" sizes="48px" />
                      ) : (
                        <div className="h-full w-full bg-zinc-800" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-white">{profile.full_name}</p>
                      <p className="text-[11px] text-zinc-500">Waiting for them to like back</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-orange-500/20 px-2 py-1 text-[10px] font-medium text-orange-400">
                      Liked
                    </span>
                  </motion.div>
                );
              })}
            </div>
          </section>
        )}

        {likedMe.length > 0 && (
          <section>
            <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-400">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Liked You ({likedMe.length})
            </h3>
            <div className="space-y-2">
              {likedMe.filter((m) => !mutuals.some((mu) => mu.target_id === m.user_id)).map((m) => {
                const profile = m.from_profile;
                if (!profile) return null;
                return (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center gap-3 rounded-2xl border border-rose-500/20 bg-rose-500/5 p-3"
                  >
                    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border border-rose-500/30">
                      {profile.avatar_url ? (
                        <Image src={profile.avatar_url} alt="" fill className="object-cover" sizes="48px" />
                      ) : (
                        <div className="h-full w-full bg-zinc-800" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-white">{profile.full_name}</p>
                      <p className="text-[11px] text-zinc-500">Liked your profile!</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-rose-500/20 px-2 py-1 text-[10px] font-medium text-rose-400">
                      New
                    </span>
                  </motion.div>
                );
              })}
            </div>
          </section>
        )}

        <section>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">
            This Week&apos;s Drop ({thisWeekProfiles.length})
          </h3>
          <div className="space-y-2">
            {thisWeekProfiles.map((p) => {
              const alreadyLiked = myLikes.some((m) => m.target_id === p.id);
              return (
                <div
                  key={p.id}
                  className={`flex items-center gap-3 rounded-2xl border p-3 ${
                    alreadyLiked 
                      ? "border-zinc-800/50 bg-zinc-900/30 opacity-60" 
                      : "border-zinc-800 bg-zinc-900/60"
                  }`}
                >
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border border-zinc-700">
                    {p.avatar_url ? (
                      <Image src={p.avatar_url} alt="" fill className="object-cover" sizes="48px" />
                    ) : (
                      <div className="h-full w-full bg-zinc-800" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-white">{p.full_name}</p>
                    <p className="text-[11px] text-zinc-500">
                      {alreadyLiked ? "You already liked them" : "In your weekly drop"}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-medium uppercase tracking-wide ${
                    alreadyLiked 
                      ? "bg-zinc-800/50 text-zinc-600" 
                      : "bg-zinc-800 text-zinc-400"
                  }`}>
                    {alreadyLiked ? "Liked" : "Dropped"}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {myLikes.length === 0 && likedMe.length === 0 && thisWeekProfiles.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12">
            <div className="h-16 w-16 rounded-full bg-zinc-800/50 flex items-center justify-center mb-4">
              <svg className="h-8 w-8 text-zinc-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" />
              </svg>
            </div>
            <p className="text-sm font-medium text-zinc-400">No matches yet</p>
            <p className="mt-1 text-xs text-zinc-600">Start swiping to find your people!</p>
          </div>
        )}
      </div>
    </div>
  );
}
