"use client";

import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import { useDiscovery } from "@/hooks/useDiscovery";
import type { ProfileRow, Gender } from "@/lib/types/database";
import { RejectionModal } from "@/components/drop/RejectionModal";

interface ProfileStackProps {
  onViewProfile?: (profile: ProfileRow) => void;
  viewerGender: Gender;
  viewerProfile: ProfileRow | null;
}

/**
 * Full-screen weekly drop stack: gestures, pass modal, and like control wired from {@link useDiscovery}.
 * Business: this component is intentionally presentational orchestration only—ranking, RLHF persistence,
 * and batching live in the hook so we can reuse or test discovery policy without UI coupling.
 */
export function ProfileStack({
  onViewProfile,
  viewerGender,
  viewerProfile,
}: ProfileStackProps) {
  const {
    supabase,
    loaded,
    profiles,
    currentIndex,
    currentProfile,
    direction,
    modal,
    passSquash,
    calibrating,
    regenerating,
    handlePassButton,
    handleLike,
    handleModalClose,
    handleModalSubmit,
    regenerateDrop,
  } = useDiscovery({ viewerGender, viewerProfile });

  if (!supabase || !loaded) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <div className="h-12 w-12 animate-pulse rounded-full bg-gradient-to-br from-orange-500 to-rose-500" />
      </div>
    );
  }

  if (profiles.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-8 text-center">
        <div className="mb-6 h-20 w-20 rounded-full bg-gradient-to-br from-orange-500/20 to-rose-500/20 flex items-center justify-center">
          <svg className="h-10 w-10 text-orange-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" />
          </svg>
        </div>
        <p className="text-xl font-semibold text-white">No one in your drop yet</p>
        <p className="mt-3 text-sm text-zinc-400">
          {viewerGender === "male"
            ? "Looking for women to match with you..."
            : "Looking for men to match with you..."}
        </p>
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={() => void regenerateDrop()}
          disabled={regenerating}
          className="mt-6 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-orange-500/30 disabled:opacity-50"
        >
          {regenerating ? "Generating..." : "Generate New Drop"}
        </motion.button>
      </div>
    );
  }

  if (currentIndex >= profiles.length) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-8 text-center">
        <div className="mb-6 h-20 w-20 rounded-full bg-gradient-to-br from-emerald-500/20 to-teal-500/20 flex items-center justify-center">
          <svg className="h-10 w-10 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <p className="text-xl font-semibold text-white">That&apos;s everyone!</p>
        <p className="mt-3 text-sm text-zinc-400">
          Your preferences have been tuned. Ready for a new drop?
        </p>
        <p className="mt-2 text-xs text-zinc-500">
          Next batch will be ranked using your updated algorithm weights.
        </p>
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={() => void regenerateDrop()}
          disabled={regenerating}
          className="mt-6 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-orange-500/30 disabled:opacity-50"
        >
          {regenerating ? "Generating..." : "Regenerate Drop"}
        </motion.button>
      </div>
    );
  }

  if (!currentProfile) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <div className="h-12 w-12 animate-pulse rounded-full bg-gradient-to-br from-orange-500 to-rose-500" />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {calibrating ? (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center rounded-3xl bg-zinc-950/90 backdrop-blur-md">
          <div className="h-12 w-12 animate-spin rounded-full border-3 border-zinc-700 border-t-orange-500" />
          <p className="mt-5 text-base font-medium text-white">Calibrating…</p>
          <p className="mt-2 max-w-[240px] text-center text-sm text-zinc-400">
            Updating your match model from that signal.
          </p>
        </div>
      ) : null}

      <div className="relative min-h-0 flex-1 overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={currentProfile.id}
            initial={{ opacity: 0, x: direction * 100 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -100 }}
            transition={{ type: "spring", damping: 25, stiffness: 200 }}
            className="absolute inset-0 flex min-h-0 flex-col"
          >
            <motion.div
              animate={{
                scale: passSquash || modal.open ? 0.92 : 1,
                filter: passSquash || modal.open ? "grayscale(0.8) brightness(0.7)" : "grayscale(0)",
              }}
              transition={{ duration: 0.25 }}
              className="relative min-h-0 flex-1 overflow-hidden rounded-3xl shadow-2xl"
            >
              {currentProfile.avatar_url ? (
                <Image
                  src={currentProfile.avatar_url}
                  alt=""
                  fill
                  className="object-cover"
                  sizes="(max-width: 448px) 100vw, 448px"
                  priority
                  draggable={false}
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-zinc-800 to-zinc-900" />
              )}

              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent" />

              {currentProfile.is_verified && (
                <div className="absolute top-4 left-4 flex items-center gap-1.5 rounded-full bg-white/20 backdrop-blur-md px-3 py-1.5">
                  <svg className="h-4 w-4 text-emerald-400" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                  <span className="text-xs font-medium text-white">Verified</span>
                </div>
              )}

              <button
                type="button"
                onClick={() => onViewProfile?.(currentProfile)}
                className="absolute inset-x-0 bottom-0 p-6 text-left"
              >
                <div className="flex items-end gap-3">
                  <h2 className="text-3xl font-bold text-white drop-shadow-lg">
                    {currentProfile.full_name}
                  </h2>
                  {currentProfile.persona_context?.age && (
                    <span className="mb-1 text-2xl font-light text-white/90">
                      {String(currentProfile.persona_context.age)}
                    </span>
                  )}
                </div>
                {currentProfile.persona_context?.location && (
                  <div className="mt-2 flex items-center gap-1.5 text-white/80">
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                    </svg>
                    <span className="text-sm">{String(currentProfile.persona_context.location)}</span>
                  </div>
                )}
                {currentProfile.persona_context?.bio && (
                  <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-white/80">
                    {String(currentProfile.persona_context.bio)}
                  </p>
                )}
                <p className="mt-4 flex items-center gap-1.5 text-xs font-medium text-white/60">
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12h15m0 0l-6.75-6.75M19.5 12l-6.75 6.75" />
                  </svg>
                  Tap to see full profile
                </p>
              </button>
            </motion.div>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="relative z-[100] mt-3 flex shrink-0 items-center justify-center gap-6 rounded-t-3xl bg-zinc-950/95 px-4 pt-2 pb-3">
        <motion.button
          type="button"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.9 }}
          disabled={calibrating || modal.open}
          onClick={handlePassButton}
          className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-rose-500/50 bg-zinc-900/80 text-rose-500 shadow-lg shadow-rose-500/20 transition-all hover:bg-rose-500/10 hover:border-rose-500 disabled:opacity-40 disabled:hover:scale-100"
        >
          <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </motion.button>

        <motion.button
          type="button"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.9 }}
          disabled={calibrating || modal.open}
          onClick={() => onViewProfile?.(currentProfile)}
          className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-violet-500/50 bg-zinc-900/80 text-violet-400 shadow-lg shadow-violet-500/20 transition-all hover:bg-violet-500/10 hover:border-violet-500 disabled:opacity-40 disabled:hover:scale-100"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a5.969 5.969 0 01-.474-.065 4.48 4.48 0 00.978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z" />
          </svg>
        </motion.button>

        <motion.button
          type="button"
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.9 }}
          disabled={calibrating || modal.open}
          onClick={() => void handleLike()}
          className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-orange-500 to-rose-500 text-white shadow-lg shadow-orange-500/40 transition-all hover:shadow-orange-500/60 disabled:opacity-40 disabled:hover:scale-100"
        >
          <svg className="h-8 w-8" fill="currentColor" viewBox="0 0 24 24">
            <path d="M11.645 20.91l-.007-.003-.022-.012a15.247 15.247 0 01-.383-.218 25.18 25.18 0 01-4.244-3.17C4.688 15.36 2.25 12.174 2.25 8.25 2.25 5.322 4.714 3 7.688 3A5.5 5.5 0 0112 5.052 5.5 5.5 0 0116.313 3c2.973 0 5.437 2.322 5.437 5.25 0 3.925-2.438 7.111-4.739 9.256a25.175 25.175 0 01-4.244 3.17 15.247 15.247 0 01-.383.219l-.022.012-.007.004-.003.001a.752.752 0 01-.704 0l-.003-.001z" />
          </svg>
        </motion.button>
      </div>

      <div className="relative z-[100] flex shrink-0 flex-col items-center gap-3 bg-zinc-950/95 pb-4 pt-1">
        <div className="flex justify-center gap-2">
          {profiles.map((p, i) => (
            <div
              key={p.id}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                i === currentIndex
                  ? "w-8 bg-gradient-to-r from-orange-500 to-rose-500"
                  : i < currentIndex
                    ? "w-4 bg-zinc-600"
                    : "w-4 bg-zinc-800"
              }`}
            />
          ))}
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={() => void regenerateDrop()}
          disabled={regenerating || calibrating}
          className="flex items-center gap-2 rounded-full border border-zinc-700/50 bg-zinc-900/80 px-4 py-2 text-xs font-medium text-zinc-400 transition hover:border-orange-500/30 hover:text-orange-400 disabled:opacity-50"
        >
          <svg className={`h-4 w-4 ${regenerating ? "animate-spin" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
          </svg>
          {regenerating ? "Regenerating..." : "New Batch (Demo)"}
        </motion.button>
      </div>

      <RejectionModal
        open={modal.open && Boolean(modal.target)}
        profileName={modal.target?.full_name ?? ""}
        onClose={handleModalClose}
        onSubmit={handleModalSubmit}
      />
    </div>
  );
}
