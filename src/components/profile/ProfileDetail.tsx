"use client";

import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import { useState } from "react";
import { toast } from "sonner";
import type { ProfileRow } from "@/lib/types/database";
import { AiShadowChat } from "@/components/chat/AiShadowChat";
import { useDevUser } from "@/contexts/DevUserContext";
import { useSupabaseBrowser } from "@/hooks/useSupabaseBrowser";

interface ProfileDetailProps {
  profile: ProfileRow;
  onBack: () => void;
  onSkip?: () => void;
  onLike?: () => void;
}

export function ProfileDetail({ profile, onBack, onSkip, onLike }: ProfileDetailProps) {
  const [showChat, setShowChat] = useState(false);
  const [unansweredTopics, setUnansweredTopics] = useState<string[]>([]);
  const { userId } = useDevUser();
  const supabase = useSupabaseBrowser();

  const handleSkip = async () => {
    if (unansweredTopics.length > 0 && supabase) {
      await supabase.from("profile_nudges").insert({
        target_profile_id: profile.id,
        from_user_id: userId,
        topics: unansweredTopics,
        created_at: new Date().toISOString(),
      });
      toast.info(`${profile.full_name} will be notified to add more info about: ${unansweredTopics.join(", ")}`);
    }
    onSkip?.();
    onBack();
  };

  const handleLike = async () => {
    if (!supabase) return;
    await supabase.from("matches").insert({
      user_id: userId,
      target_id: profile.id,
      status: "liked",
    });
    toast.success(`You liked ${profile.full_name}!`);
    onLike?.();
    onBack();
  };

  const handleUnansweredTopic = (topic: string) => {
    setUnansweredTopics((prev) => 
      prev.includes(topic) ? prev : [...prev, topic]
    );
  };

  const persona = profile.persona_context;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20 }}
      className="flex h-full flex-col bg-zinc-950"
    >
      <header className="relative flex items-center justify-between px-4 py-3 border-b border-zinc-800/50">
        <button
          type="button"
          onClick={onBack}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-900/80 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
          </svg>
        </button>
        
        <h1 className="absolute left-1/2 -translate-x-1/2 text-lg font-semibold text-white">
          {profile.full_name}
        </h1>
        
        <button
          type="button"
          onClick={handleSkip}
          className="flex items-center gap-1.5 rounded-full bg-zinc-900/80 px-3 py-2 text-xs font-medium text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
        >
          Skip
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
          </svg>
        </button>
      </header>

      <div className="flex-1 overflow-y-auto">
        <AnimatePresence mode="wait">
          {!showChat ? (
            <motion.div
              key="info"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col pb-6"
            >
              <div className="relative aspect-[4/5] w-full">
                {profile.avatar_url ? (
                  <Image
                    src={profile.avatar_url}
                    alt=""
                    fill
                    className="object-cover"
                    sizes="450px"
                    priority
                  />
                ) : (
                  <div className="h-full w-full bg-gradient-to-br from-zinc-800 to-zinc-900" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-transparent to-transparent" />
                
                {profile.is_verified && (
                  <div className="absolute top-4 left-4 flex items-center gap-1.5 rounded-full bg-white/20 backdrop-blur-md px-3 py-1.5">
                    <svg className="h-4 w-4 text-emerald-400" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                    </svg>
                    <span className="text-xs font-medium text-white">Verified</span>
                  </div>
                )}
              </div>

              <div className="px-5 -mt-16 relative z-10 pb-36">
                <div className="flex items-end gap-3">
                  <h2 className="text-3xl font-bold text-white">{profile.full_name}</h2>
                  {persona?.age && (
                    <span className="mb-1 text-2xl font-light text-white/80">{String(persona.age)}</span>
                  )}
                </div>
                
                {persona?.location && (
                  <div className="mt-2 flex items-center gap-1.5 text-zinc-400">
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                    </svg>
                    <span className="text-sm">{String(persona.location)}</span>
                  </div>
                )}

                <div className="mt-6 rounded-2xl bg-zinc-900/60 border border-zinc-800/50 p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-3">About</h3>
                  {persona?.bio ? (
                    <p className="text-base leading-relaxed text-zinc-200">
                      {String(persona.bio)}
                    </p>
                  ) : (
                    <p className="text-sm text-zinc-500 italic">No bio yet</p>
                  )}
                </div>

                {persona?.interests && Array.isArray(persona.interests) && persona.interests.length > 0 && (
                  <div className="mt-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-3">Interests</h3>
                    <div className="flex flex-wrap gap-2">
                      {persona.interests.map((interest: string, i: number) => (
                        <span
                          key={i}
                          className="rounded-full bg-gradient-to-r from-orange-500/10 to-rose-500/10 border border-orange-500/20 px-3 py-1.5 text-sm text-orange-200"
                        >
                          {interest}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {persona?.facts && Array.isArray(persona.facts) && persona.facts.length > 0 && (
                  <div className="mt-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-3">Quick Facts</h3>
                    <div className="flex flex-wrap gap-2">
                      {persona.facts.map((fact: string, i: number) => (
                        <span
                          key={i}
                          className="rounded-full bg-zinc-800/80 border border-zinc-700/50 px-3 py-1.5 text-sm text-zinc-300"
                        >
                          {fact}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {persona?.topics && Array.isArray(persona.topics) && persona.topics.length > 0 && (
                  <div className="mt-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-3">Loves talking about</h3>
                    <div className="flex flex-wrap gap-2">
                      {persona.topics.map((topic: string, i: number) => (
                        <span
                          key={i}
                          className="rounded-full bg-violet-500/10 border border-violet-500/20 px-3 py-1.5 text-sm text-violet-200"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-6 rounded-2xl bg-gradient-to-br from-violet-500/10 to-purple-500/10 border border-violet-500/20 p-4">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-500/20">
                      <svg className="h-5 w-5 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a5.969 5.969 0 01-.474-.065 4.48 4.48 0 00.978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z" />
                      </svg>
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-white">Chat with their AI Shadow</h3>
                      <p className="text-xs text-zinc-400">Get to know them before matching</p>
                    </div>
                  </div>
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setShowChat(true)}
                    className="w-full rounded-xl bg-gradient-to-r from-violet-500 to-purple-500 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-500/30"
                  >
                    Start Conversation
                  </motion.button>
                </div>

                <div className="mt-6 flex items-center justify-center gap-4">
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={handleSkip}
                    className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-rose-500/50 bg-zinc-900/80 text-rose-500 shadow-lg shadow-rose-500/20 transition-all hover:bg-rose-500/10 hover:border-rose-500"
                  >
                    <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </motion.button>
                  
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={handleLike}
                    className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 to-rose-500 text-white shadow-lg shadow-orange-500/40 transition-all hover:shadow-orange-500/60"
                  >
                    <svg className="h-7 w-7" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M11.645 20.91l-.007-.003-.022-.012a15.247 15.247 0 01-.383-.218 25.18 25.18 0 01-4.244-3.17C4.688 15.36 2.25 12.174 2.25 8.25 2.25 5.322 4.714 3 7.688 3A5.5 5.5 0 0112 5.052 5.5 5.5 0 0116.313 3c2.973 0 5.437 2.322 5.437 5.25 0 3.925-2.438 7.111-4.739 9.256a25.175 25.175 0 01-4.244 3.17 15.247 15.247 0 01-.383.219l-.022.012-.007.004-.003.001a.752.752 0 01-.704 0l-.003-.001z" />
                    </svg>
                  </motion.button>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="chat"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="flex h-full flex-col"
            >
              <button
                type="button"
                onClick={() => setShowChat(false)}
                className="flex items-center gap-2 border-b border-zinc-800/50 px-4 py-3 text-sm text-zinc-400 transition hover:text-white bg-zinc-900/50"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                </svg>
                Back to profile
              </button>
              <div className="flex-1">
                <AiShadowChat 
                  key={profile.id} 
                  target={profile} 
                  onUnansweredTopic={handleUnansweredTopic}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
