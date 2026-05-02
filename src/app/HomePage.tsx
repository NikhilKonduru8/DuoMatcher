"use client";

import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import { useCallback, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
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
import { resolveDemoViewerGender } from "@/lib/demoGender";
import type { NotificationRow, ProfileRow, PersonaContext } from "@/lib/types/database";

type AppStep = "verify" | "drop" | "profile-detail" | "matches" | "my-profile" | "add-info";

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
  const [selectedNudge, setSelectedNudge] = useState<ProfileNudge | null>(null);
  const [addInfoText, setAddInfoText] = useState("");
  const [savingInfo, setSavingInfo] = useState(false);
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
    // Update local state immediately to avoid race condition with database read
    setMe((prev) => (prev ? { ...prev, is_verified: true } : prev));
    setStep("drop");
    setActiveTab("home");
    void loadNotifications();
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

  const handleAddInfoToNudge = (nudge: ProfileNudge) => {
    setSelectedNudge(nudge);
    setAddInfoText("");
    setStep("add-info");
  };

  const handleSaveInfo = async () => {
    if (!supabase || !me || !selectedNudge || !addInfoText.trim()) return;
    
    setSavingInfo(true);
    try {
      const currentContext = me.persona_context || {};
      const currentTopics = (currentContext.topics as string[]) || [];
      const newTopics = [...new Set([...currentTopics, ...selectedNudge.topics])];
      
      const currentFacts = (currentContext.facts as string[]) || [];
      const newFacts = [...currentFacts, addInfoText.trim()];
      
      const updatedContext: PersonaContext = {
        ...currentContext,
        topics: newTopics,
        facts: newFacts,
      };
      
      await supabase
        .from("profiles")
        .update({ persona_context: updatedContext })
        .eq("id", userId);
      
      await supabase
        .from("profile_nudges")
        .delete()
        .eq("id", selectedNudge.id);
      
      setNudges((prev) => prev.filter((n) => n.id !== selectedNudge.id));
      setMe((prev) => prev ? { ...prev, persona_context: updatedContext } : prev);
      
      toast.success("Info added to your AI Shadow!");
      setSelectedNudge(null);
      setAddInfoText("");
      setStep("my-profile");
    } catch (err) {
      console.error("Error saving info:", err);
      toast.error("Failed to save info");
    } finally {
      setSavingInfo(false);
    }
  };

  const handleDismissNudge = async (nudge: ProfileNudge) => {
    if (!supabase) return;
    
    try {
      await supabase
        .from("profile_nudges")
        .delete()
        .eq("id", nudge.id);
      
      setNudges((prev) => prev.filter((n) => n.id !== nudge.id));
      toast.success("Notification dismissed");
    } catch (err) {
      console.error("Error dismissing nudge:", err);
    }
  };

  const handleDismissNotification = async (notif: NotificationRow) => {
    if (!supabase) return;
    
    try {
      await supabase
        .from("notifications")
        .delete()
        .eq("id", notif.id);
      
      setNotifications((prev) => prev.filter((n) => n.id !== notif.id));
    } catch (err) {
      console.error("Error dismissing notification:", err);
    }
  };

  const showNav = step !== "verify";
  const showAlgoToolbar = Boolean(me?.is_verified) && showNav && step !== "profile-detail";
  const liveWeights = parseAlgorithmWeights(me?.algorithm_weights);
  const viewerGender = resolveDemoViewerGender(userId, me?.gender);
  const dropBottomPad = showAlgoToolbar ? "pb-[12.5rem]" : "pb-28";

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
              <header className="shrink-0 px-4 pb-3 pt-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-orange-400/80">
                      Duo
                    </p>
                    <h1 className="mt-1 truncate text-xl font-bold text-white">
                      This Week&apos;s Drop
                    </h1>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <div className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                    <span className="text-xs text-zinc-400">3 curated picks</span>
                  </div>
                </div>
              </header>
              <div
                className={`flex min-h-0 flex-1 flex-col overflow-hidden px-4 pt-1 ${dropBottomPad}`}
              >
                <ProfileStack
                  onViewProfile={handleViewProfile}
                  viewerGender={viewerGender}
                  viewerProfile={me}
                />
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
              className={`flex h-full flex-col overflow-hidden ${dropBottomPad}`}
            >
              <MatchesFeed viewerGender={viewerGender} />
            </motion.div>
          )}

          {step === "add-info" && selectedNudge && (
            <motion.div
              key="add-info"
              initial={{ opacity: 0, x: 50 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -50 }}
              className="flex h-full flex-col"
            >
              <header className="flex items-center gap-3 px-4 py-4 border-b border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedNudge(null);
                    setStep("my-profile");
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-800/60 text-zinc-400 hover:text-white"
                >
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                  </svg>
                </button>
                <div>
                  <h1 className="text-lg font-bold text-white">Add Info to AI Shadow</h1>
                  <p className="text-xs text-zinc-400">
                    {selectedNudge.from_profile?.full_name || "Someone"} asked about this
                  </p>
                </div>
              </header>
              
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                <div className="rounded-2xl bg-amber-500/10 border border-amber-500/20 p-4">
                  <p className="text-sm text-amber-200">
                    Topic: <span className="font-semibold">{selectedNudge.topics.join(", ")}</span>
                  </p>
                  <p className="mt-2 text-xs text-amber-300/70">
                    Share something about this topic so your AI Shadow can answer similar questions in the future.
                  </p>
                </div>
                
                <div>
                  <label htmlFor="add-info-text" className="block text-xs font-medium text-zinc-400 mb-2">
                    Your response
                  </label>
                  <textarea
                    id="add-info-text"
                    value={addInfoText}
                    onChange={(e) => setAddInfoText(e.target.value)}
                    placeholder={`Tell your AI Shadow about ${selectedNudge.topics.join(", ")}...`}
                    rows={6}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900/80 px-4 py-3 text-sm text-white placeholder:text-zinc-600 focus:border-orange-500/50 focus:outline-none focus:ring-1 focus:ring-orange-500/50 resize-none"
                  />
                  <p className="mt-2 text-[10px] text-zinc-600">
                    Example: &quot;I love hiking on weekends, especially in Marin. My favorite trails are...&quot;
                  </p>
                </div>
              </div>
              
              <div className="p-5 border-t border-zinc-800 space-y-3">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  disabled={savingInfo || addInfoText.trim().length < 10}
                  onClick={() => void handleSaveInfo()}
                  className="w-full rounded-xl bg-gradient-to-r from-orange-500 to-rose-500 py-3.5 text-sm font-semibold text-white shadow-lg shadow-orange-500/20 disabled:opacity-50"
                >
                  {savingInfo ? "Saving..." : "Save to AI Shadow"}
                </motion.button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedNudge(null);
                    setStep("my-profile");
                  }}
                  className="w-full rounded-xl py-2.5 text-sm text-zinc-500 hover:text-zinc-300"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          )}

          {step === "my-profile" && (
            <motion.div
              key="my-profile"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className={`flex h-full flex-col overflow-y-auto ${showAlgoToolbar ? "pb-[12.5rem]" : "pb-28"}`}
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
                        <div className="space-y-3">
                          {nudges.map((nudge) => (
                            <div key={nudge.id} className="rounded-xl bg-zinc-900/80 p-3">
                              <p className="text-sm text-zinc-200">
                                <span className="font-medium text-orange-300">
                                  {nudge.from_profile?.full_name || "Someone"}
                                </span>
                                {" "}wanted to know more about:{" "}
                                <span className="text-amber-300">{nudge.topics.join(", ")}</span>
                              </p>
                              <div className="mt-3 flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleAddInfoToNudge(nudge)}
                                  className="flex-1 rounded-lg bg-gradient-to-r from-orange-500 to-rose-500 px-3 py-2 text-xs font-semibold text-white"
                                >
                                  Add Info
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDismissNudge(nudge)}
                                  className="rounded-lg border border-zinc-700 bg-zinc-800/50 px-3 py-2 text-xs font-medium text-zinc-400 hover:text-zinc-200"
                                >
                                  Ignore
                                </button>
                              </div>
                            </div>
                          ))}
                          {notifications.map((notif) => (
                            <div key={notif.id} className="rounded-xl bg-zinc-900/80 p-3">
                              <p className="text-sm text-zinc-200">{notif.message}</p>
                              <button
                                type="button"
                                onClick={() => void handleDismissNotification(notif)}
                                className="mt-2 text-xs text-zinc-500 hover:text-zinc-300"
                              >
                                Dismiss
                              </button>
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
