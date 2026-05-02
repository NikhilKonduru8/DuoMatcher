"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useDevUser, type DemoUser } from "@/contexts/DevUserContext";
import { useSupabaseBrowser } from "@/hooks/useSupabaseBrowser";
import { DEMO_USER_A_ID, DEMO_USER_B_ID, DEMO_USER_C_ID } from "@/lib/constants";

const userIds: Record<DemoUser, string> = {
  USER_A: DEMO_USER_A_ID,
  USER_B: DEMO_USER_B_ID,
  USER_C: DEMO_USER_C_ID,
};

/** Discrete demo control — tap the corner glyph to switch personas for recordings. */
export function DevSwitcher() {
  const { activeUser, setActiveUser, userId } = useDevUser();
  const supabase = useSupabaseBrowser();
  const [open, setOpen] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [resetting, setResetting] = useState(false);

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

  const resetDemoData = useCallback(async () => {
    if (!supabase) return;
    setResetting(true);
    try {
      const allUserIds = Object.values(userIds);
      
      await supabase.from("match_feedback").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      await supabase.from("matches").delete().in("user_id", allUserIds);
      await supabase.from("notifications").delete().in("user_id", allUserIds);
      await supabase.from("profile_nudges").delete().in("target_profile_id", allUserIds);
      
      for (const uid of allUserIds) {
        await supabase
          .from("profiles")
          .update({ is_verified: false })
          .eq("id", uid);
      }
      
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
      <div className="fixed bottom-3 left-3 z-[100]">
        <button
          type="button"
          aria-label="User switcher"
          onClick={() => setOpen((o) => !o)}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-zinc-950/80 text-zinc-300 shadow-lg backdrop-blur-md transition hover:border-white/20 hover:text-white"
        >
          <span className="text-sm font-bold leading-none">
            {activeUser === "USER_A" ? "N" : activeUser === "USER_B" ? "J" : "S"}
          </span>
        </button>
      </div>
      
      <div className="fixed bottom-3 right-3 z-[100] flex flex-col items-end gap-2">
        <AnimatePresence>
          {open ? (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ type: "spring", damping: 26, stiffness: 320 }}
              className="rounded-2xl border border-white/10 bg-zinc-950/95 p-3 shadow-xl backdrop-blur-xl w-56"
            >
              <p className="px-1 pb-2 text-[9px] font-medium uppercase tracking-widest text-zinc-500">
                Demo Controls
              </p>
              
              <div className="space-y-1 mb-3">
                <p className="px-1 text-[8px] font-medium uppercase tracking-wider text-zinc-600">
                  Switch Profile
                </p>
                {(["USER_A", "USER_B", "USER_C"] as const).map((key) => {
                  const label = key === "USER_A" ? "Nikhil" : key === "USER_B" ? "Jordan" : "Sam";
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setActiveUser(key);
                        setOpen(false);
                        window.location.reload();
                      }}
                      className={`w-full rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
                        activeUser === key
                          ? "bg-orange-500/20 text-orange-400 border border-orange-500/30"
                          : "text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              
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
          aria-label="Demo controls"
          onClick={() => setOpen((o) => !o)}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-zinc-950/80 text-zinc-500 shadow-lg backdrop-blur-md transition hover:border-white/20 hover:text-white"
        >
          <span className="text-sm font-semibold leading-none">◇</span>
        </button>
      </div>
    </>
  );
}
