"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { PREFERENCE_REASON_TAGS } from "@/lib/algo";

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

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[200] flex items-end justify-center bg-black/60 p-4 backdrop-blur-md sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !busy && onClose()}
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
                What stood out about {profileName}? This tunes your next Weekly Drop.
              </p>
            </div>
            <div className="max-h-[55vh] space-y-2 overflow-y-auto p-4">
              {PREFERENCE_REASON_TAGS.map((tag) => (
                <button
                  key={tag.id}
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onSubmit(tag.id, "");
                      onClose();
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="flex w-full items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-900/80 px-4 py-3.5 text-left text-sm font-medium text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-800 disabled:opacity-50"
                >
                  {tag.label}
                  <span className="text-zinc-600">→</span>
                </button>
              ))}
            </div>
            <div className="border-t border-zinc-800/80 px-5 py-3">
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="w-full rounded-2xl py-2.5 text-sm text-zinc-500 hover:text-zinc-300"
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
