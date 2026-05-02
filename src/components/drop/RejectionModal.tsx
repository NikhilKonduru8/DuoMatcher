"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";

interface RejectionModalProps {
  open: boolean;
  profileName: string;
  onClose: () => void;
  onSubmit: (reasonTag: string, details: string) => Promise<void>;
}

export function RejectionModal({
  open,
  profileName,
  onClose,
  onSubmit,
}: RejectionModalProps) {
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async () => {
    if (reason.trim().length < 10) {
      setError("Please provide a bit more detail (at least 10 characters)");
      return;
    }
    
    setBusy(true);
    setError("");
    try {
      await onSubmit("custom_feedback", reason.trim());
      setReason("");
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleClose = () => {
    if (!busy) {
      setReason("");
      setError("");
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[200] flex items-end justify-center bg-black/60 p-4 backdrop-blur-md sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleClose}
        >
          <motion.div
            initial={{ y: 32, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            className="w-full max-w-[400px] overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-950/95 shadow-2xl backdrop-blur-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-b border-zinc-800/80 px-5 py-4">
              <h2 className="text-base font-semibold text-white">Mindful pass</h2>
              <p className="mt-1 text-sm text-zinc-400">
                What specifically about {profileName} didn&apos;t feel like a match? This helps improve your future drops.
              </p>
            </div>
            
            <div className="p-4 space-y-4">
              <div>
                <label htmlFor="rejection-reason" className="block text-xs font-medium text-zinc-400 mb-2">
                  Your feedback
                </label>
                <textarea
                  id="rejection-reason"
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    if (error) setError("");
                  }}
                  placeholder={`What made you pass on ${profileName}? Be specific - this tunes your algorithm...`}
                  rows={4}
                  disabled={busy}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900/80 px-4 py-3 text-sm text-white placeholder:text-zinc-600 focus:border-orange-500/50 focus:outline-none focus:ring-1 focus:ring-orange-500/50 disabled:opacity-50 resize-none"
                />
                {error && (
                  <p className="mt-2 text-xs text-rose-400">{error}</p>
                )}
                <p className="mt-2 text-[10px] text-zinc-600">
                  Examples: &quot;Looking for someone more outdoorsy&quot;, &quot;Different lifestyle goals&quot;, &quot;Prefer someone closer to my age&quot;
                </p>
              </div>
              
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                disabled={busy || reason.trim().length < 10}
                onClick={() => void handleSubmit()}
                className="w-full rounded-2xl bg-gradient-to-r from-orange-500 to-rose-500 py-3.5 text-sm font-semibold text-white shadow-lg shadow-orange-500/20 transition disabled:opacity-50"
              >
                {busy ? "Submitting..." : "Submit & Continue"}
              </motion.button>
            </div>
            
            <div className="border-t border-zinc-800/80 px-5 py-3">
              <button
                type="button"
                disabled={busy}
                onClick={handleClose}
                className="w-full rounded-2xl py-2.5 text-sm text-zinc-500 hover:text-zinc-300 disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
