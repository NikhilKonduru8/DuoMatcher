"use client";

import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import { useCallback, useEffect, useState, useTransition } from "react";
import { DevSwitcher } from "@/components/dev/DevSwitcher";
import { DevToolbar } from "@/components/dev/DevToolbar";
import { BottomNav, type NavTab } from "@/components/nav/BottomNav";
import { MatchesFeed } from "@/components/matches/MatchesFeed";
import { ProfileStack } from "@/components/drop/ProfileStack";
import { ProfileDetail } from "@/components/profile/ProfileDetail";
import { VerificationPortal } from "@/components/verification/VerificationPortal";
import { useDevUser } from "@/contexts/DevUserContext";
import { useSupabaseBrowser } from "@/hooks/useSupabaseBrowser";
import { parseAlgorithmWeights } from "@/lib/algo";
import type { NotificationRow, ProfileRow } from "@/lib/types/database";

type AppStep = "verify" | "drop" | "profile-detail" | "matches" | "my-profile";

interface ProfileNudge {
  id: string;
  from_user_id: string;
  topics: string[];
  created_at: string;
  from_profile?: { full_name: string };
}

export function HomePage() {
  const { userId, switchVersion } = useDevUser();
  const supabase = useSupabaseBrowser();
  const [me, setMe] = useState<ProfileRow | null>(null);
  const [step, setStep] = useState<AppStep>("verify");
  const [selectedProfile, setSelectedProfile] = useState<ProfileRow | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>("home");
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [nudges, setNudges] = useState<ProfileNudge[]>([]);
  const [, startTransition] = useTransition();

  useEffect(() => {
    startTransition(() => {
      setMe(null);
      setStep("verify");
      setSelectedProfile(null);
      setActiveTab("home");
      setNotifications([]);
      setNudges([]);
    });
  }, [userId, switchVersion, startTransition]);

  const loadNotifications = useCallback(async () => {
    if (!supabase) return;
    
    const { data: notifs } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(10);
    
    const { data: nudgeData } = await supabase
      .from("profile_nudges")
      .select("*, from_profile:profiles!profile_nudges_from_user_id_fkey(full_name)")
      .eq("target_profile_id", userId)
      .order("created_at", { ascending: false })
      .limit(10);
    
    startTransition(() => {
      setNotifications((notifs as NotificationRow[]) ?? []);
      setNudges((nudgeData as ProfileNudge[]) ?? []);
    });
  }, [supabase, userId, startTransition]);

  const loadMe = useCallback(async () => {
    if (!supabase) {
      setMe(null);
      return;
    }
    const { data: self } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();

    const meRow = self ? (self as ProfileRow) : null;
    startTransition(() => {
      setMe(meRow);
      if (meRow?.is_verified) {
        setStep((s) => (s === "verify" ? "drop" : s));
        void loadNotifications();
      } else {
        setStep("verify");
        setActiveTab("home");
      }
    });
  }, [supabase, userId, startTransition, loadNotifications]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate persona + gate from Supabase on mount / deps
    void loadMe();
  }, [loadMe]);

  useEffect(() => {
    if (!supabase || !userId) return;
    const channel = supabase
      .channel(`profile-weights-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "profiles",
          filter: `id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as ProfileRow;
          setMe((prev) => (prev ? { ...prev, ...row } : row));
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, userId]);

  const handleVerified = () => {
    setStep("drop");
    setActiveTab("home");
    void loadMe();
  };

  const handleViewProfile = (profile: ProfileRow) => {
    setSelectedProfile(profile);
    setStep("profile-detail");
  };

  const handleBackFromProfile = () => {
    setSelectedProfile(null);
    setStep("drop");
    setActiveTab("home");
  };

  const handleTabChange = (tab: NavTab) => {
    setActiveTab(tab);
    if (tab === "home") {
      if (me?.is_verified) {
        setStep("drop");
        setSelectedProfile(null);
      } else {
        setStep("verify");
        setSelectedProfile(null);
      }
    } else if (tab === "matches") {
      setStep("matches");
      setSelectedProfile(null);
    } else if (tab === "profile") {
      setStep("my-profile");
      setSelectedProfile(null);
    }
  };

  const showNav = step !== "verify";
  const showAlgoToolbar = Boolean(me?.is_verified) && showNav && step !== "profile-detail";
  const liveWeights = parseAlgorithmWeights(me?.algorithm_weights);

  return (
    <div className="flex h-full w-full max-w-md flex-col">
      <div className="flex-1 overflow-hidden">
        <AnimatePresence mode="wait">
          {step === "verify" && (
            <motion.div
              key="verify"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex h-full flex-col"
            >
              <div className="flex flex-1 flex-col items-center justify-center px-6">
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                  className="mb-8 text-center"
                >
                  <p className="text-[10px] font-medium uppercase tracking-[0.3em] text-zinc-500">
                    Duo
                  </p>
                  <h1 className="mt-4 text-3xl font-semibold tracking-tight text-white">
                    Verify your vibe.
                  </h1>
                  <p className="mx-auto mt-4 max-w-xs text-sm leading-relaxed text-zinc-400">
                    A quick face scan confirms you&apos;re real. No bots, no catfish—just
                    genuine people.
                  </p>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 }}
                  className="w-full rounded-3xl border border-zinc-800 bg-zinc-900/50"
                >
                  <VerificationPortal profile={me} onVerified={handleVerified} />
                </motion.div>
              </div>
            </motion.div>
          )}

          {step === "drop" && (
            <motion.div
              key="drop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex h-full flex-col"
            >
              <header className="shrink-0 px-4 py-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-orange-400/80">
                      Duo
                    </p>
                    <h1 className="mt-1 text-xl font-bold text-white">This Week&apos;s Drop</h1>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="text-xs text-zinc-400">3 new matches</span>
                  </div>
                </div>
              </header>
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 pb-2">
                <ProfileStack onViewProfile={handleViewProfile} />
              </div>
            </motion.div>
          )}

          {step === "profile-detail" && selectedProfile && (
            <motion.div
              key="profile-detail"
              initial={{ opacity: 0, x: 50 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -50 }}
              className="h-full"
            >
              <ProfileDetail
                key={selectedProfile.id}
                profile={selectedProfile}
                onBack={handleBackFromProfile}
              />
            </motion.div>
          )}

          {step === "matches" && (
            <motion.div
              key="matches"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex h-full flex-col overflow-hidden"
            >
              <MatchesFeed />
            </motion.div>
          )}

          {step === "my-profile" && (
            <motion.div
              key="my-profile"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex h-full flex-col overflow-y-auto pb-24"
            >
              {me && (
                <>
                  <div className="relative">
                    {me.avatar_url && (
                      <div className="relative aspect-square w-full">
                        <Image
                          src={me.avatar_url}
                          alt=""
                          fill
                          className="object-cover"
                          sizes="450px"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-transparent to-transparent" />
                      </div>
                    )}
                    <div className="absolute bottom-4 left-5 right-5">
                      <h1 className="text-3xl font-bold text-white">{me.full_name}</h1>
                      {me.persona_context?.location && (
                        <div className="mt-2 flex items-center gap-1.5 text-zinc-300">
                          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                          </svg>
                          <span className="text-sm">{String(me.persona_context.location)}</span>
                        </div>
                      )}
                    </div>
                  </div>
                  
                  <div className="p-5 space-y-4">
                    {(notifications.length > 0 || nudges.length > 0) && (
                      <div className="rounded-2xl bg-gradient-to-br from-amber-500/10 to-orange-500/10 border border-amber-500/20 p-4">
                        <div className="flex items-center gap-2 mb-3">
                          <svg className="h-5 w-5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
                          </svg>
                          <h3 className="text-sm font-semibold text-amber-200">
                            Notifications ({notifications.length + nudges.length})
                          </h3>
                        </div>
                        <div className="space-y-2">
                          {nudges.map((nudge) => (
                            <div key={nudge.id} className="rounded-xl bg-zinc-900/80 p-3">
                              <p className="text-sm text-zinc-200">
                                <span className="font-medium text-orange-300">
                                  {nudge.from_profile?.full_name || "Someone"}
                                </span>
                                {" "}wanted to know more about:{" "}
                                <span className="text-amber-300">{nudge.topics.join(", ")}</span>
                              </p>
                              <p className="mt-1 text-xs text-zinc-500">
                                Add more info to your AI Shadow!
                              </p>
                            </div>
                          ))}
                          {notifications.map((notif) => (
                            <div key={notif.id} className="rounded-xl bg-zinc-900/80 p-3">
                              <p className="text-sm text-zinc-200">{notif.message}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    {me.persona_context?.bio && (
                      <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800/50 p-4">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-3">About You</h3>
                        <p className="text-base leading-relaxed text-zinc-200">
                          {String(me.persona_context.bio)}
                        </p>
                      </div>
                    )}
                    
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      className="w-full rounded-xl border border-zinc-700/50 bg-zinc-800/50 py-3.5 text-sm font-medium text-zinc-300 transition hover:bg-zinc-700/50"
                    >
                      Edit Profile
                    </motion.button>
                    
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      className="w-full rounded-xl bg-gradient-to-r from-violet-500 to-purple-500 py-3.5 text-sm font-semibold text-white shadow-lg shadow-violet-500/20"
                    >
                      Train Your AI Shadow
                    </motion.button>
                  </div>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {showAlgoToolbar ? <DevToolbar weights={liveWeights} /> : null}
      {showNav ? <BottomNav active={activeTab} onChange={handleTabChange} /> : null}
      <DevSwitcher />
    </div>
  );
}
