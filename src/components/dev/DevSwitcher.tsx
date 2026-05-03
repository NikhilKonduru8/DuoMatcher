"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { DEFAULT_ALGORITHM_WEIGHTS, normalizeWeightsToSum } from "@/lib/algo";
import { useDevUser } from "@/contexts/DevUserContext";
import { useSupabaseBrowser } from "@/hooks/useSupabaseBrowser";

/** Discrete demo control — bottom-left = switch persona; bottom-right = tools. */
export function DevSwitcher() {
  const { activeUser, setActiveUser, userId } = useDevUser();
  const supabase = useSupabaseBrowser();
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [weightsResetting, setWeightsResetting] = useState(false);

  const closeAll = useCallback(() => {
    setProfileMenuOpen(false);
    setToolsMenuOpen(false);
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const load = async () => {
      const { data } = await supabase
        .from("profiles")
        .select("is_verified")
        .eq("id", userId)
        .maybeSingle();
      setIsVerified(data?.is_verified ?? false);
    };
    void load();
  }, [supabase, userId]);

  const toggleVerified = useCallback(async () => {
    if (!supabase) return;
    const newVal = !isVerified;
    const { error } = await supabase
      .from("profiles")
      .update({ is_verified: newVal })
      .eq("id", userId);
    if (error) {
      toast.error("Failed to update verification status");
    } else {
      setIsVerified(newVal);
      toast.success(newVal ? "Profile marked as verified" : "Verification reset - will show face scan");
      window.location.reload();
    }
  }, [supabase, userId, isVerified]);

  const resetAlgorithmWeights = useCallback(async () => {
    if (!supabase) return;
    setWeightsResetting(true);
    try {
      const next = normalizeWeightsToSum({ ...DEFAULT_ALGORITHM_WEIGHTS });
      const { error } = await supabase
        .from("profiles")
        .update({ algorithm_weights: next })
        .eq("id", userId);
      if (error) {
        toast.error("Failed to reset algorithm weights");
      } else {
        toast.success("Live algorithm reset — all pillars back to 0.50");
        closeAll();
      }
    } finally {
      setWeightsResetting(false);
    }
  }, [supabase, userId, closeAll]);

  const resetDemoData = useCallback(async () => {
    if (!supabase) return;
    setResetting(true);
    try {
      await supabase.from("match_feedback").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      await supabase.from("matches").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      await supabase.from("notifications").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      await supabase.from("profile_nudges").delete().neq("id", "00000000-0000-0000-0000-000000000000");

      await supabase
        .from("profiles")
        .update({ is_verified: false })
        .neq("id", "00000000-0000-0000-0000-000000000000");

      toast.success("Demo data reset! All matches, notifications, and verifications cleared.");
      window.location.reload();
    } catch (err) {
      console.error("Reset error:", err);
      toast.error("Failed to reset demo data");
    } finally {
      setResetting(false);
    }
  }, [supabase]);

  return (
    <>
      <div className="fixed bottom-3 left-3 z-[160] flex flex-col items-start gap-2">
        <AnimatePresence>
          {profileMenuOpen ? (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ type: "spring", damping: 26, stiffness: 320 }}
              className="w-56 rounded-2xl border border-white/10 bg-zinc-950/98 p-3 shadow-xl backdrop-blur-xl"
            >
              <p className="px-1 pb-2 text-[9px] font-medium uppercase tracking-widest text-zinc-500">
                Switch demo persona
              </p>
              <p className="mb-2 px-1 text-[10px] leading-snug text-zinc-500">
                Nikhil (male) sees women. Aisha &amp; Emma (female) see men.
              </p>
              <div className="space-y-1">
                {(["USER_A", "USER_B", "USER_C"] as const).map((key) => {
                  const label = key === "USER_A" ? "Nikhil" : key === "USER_B" ? "Aisha" : "Emma";
                  const sub =
                    key === "USER_A" ? "Male · sees women" : "Female · sees men";
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setActiveUser(key);
                        closeAll();
                        window.location.reload();
                      }}
                      className={`w-full rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition ${
                        activeUser === key
                          ? "border-orange-500/40 bg-orange-500/20 text-orange-300"
                          : "border-transparent text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
                      }`}
                    >
                      <span className="block text-zinc-100">{label}</span>
                      <span className="mt-0.5 block text-[10px] font-normal text-zinc-500">{sub}</span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
        <button
          type="button"
          aria-label="Switch demo persona"
          onClick={() => {
            setToolsMenuOpen(false);
            setProfileMenuOpen((o) => !o);
          }}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-zinc-950/90 text-zinc-300 shadow-lg backdrop-blur-md transition hover:border-white/20 hover:text-white"
        >
          <span className="text-sm font-bold leading-none">
            {activeUser === "USER_A" ? "N" : activeUser === "USER_B" ? "A" : "E"}
          </span>
        </button>
      </div>

      <div className="fixed bottom-3 right-3 z-[160] flex flex-col items-end gap-2">
        <AnimatePresence>
          {toolsMenuOpen ? (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ type: "spring", damping: 26, stiffness: 320 }}
              className="w-56 rounded-2xl border border-white/10 bg-zinc-950/98 p-3 shadow-xl backdrop-blur-xl"
            >
              <p className="px-1 pb-2 text-[9px] font-medium uppercase tracking-widest text-zinc-500">
                Demo tools
              </p>
              <div className="border-t border-zinc-800 pt-3 space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[10px] text-zinc-400">Face Verified</span>
                  <button
                    type="button"
                    onClick={() => void toggleVerified()}
                    className={`relative h-5 w-9 rounded-full transition-colors ${
                      isVerified ? "bg-emerald-500" : "bg-zinc-700"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                        isVerified ? "left-[18px]" : "left-0.5"
                      }`}
                    />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void resetAlgorithmWeights()}
                  disabled={weightsResetting}
                  className="w-full rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-300 transition hover:bg-amber-500/20 disabled:opacity-50"
                >
                  {weightsResetting ? "Resetting…" : "Reset algorithm weights"}
                </button>

                <button
                  type="button"
                  onClick={() => void resetDemoData()}
                  disabled={resetting}
                  className="w-full rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-400 transition hover:bg-rose-500/20 disabled:opacity-50"
                >
                  {resetting ? "Resetting..." : "Reset All Demo Data"}
                </button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
        <button
          type="button"
          aria-label="Demo tools"
          onClick={() => {
            setProfileMenuOpen(false);
            setToolsMenuOpen((o) => !o);
          }}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-zinc-950/90 text-zinc-500 shadow-lg backdrop-blur-md transition hover:border-white/20 hover:text-white"
        >
          <span className="text-sm font-semibold leading-none">◇</span>
        </button>
      </div>
    </>
  );
}
