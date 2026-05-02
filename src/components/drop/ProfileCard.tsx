"use client";

import { motion } from "framer-motion";
import Image from "next/image";
import type { ProfileRow } from "@/lib/types/database";

interface ProfileCardProps {
  profile: ProfileRow;
  /** Parent decides what “pass” means (e.g. open RLHF reason modal). */
  onPass: () => void;
  /** Parent owns like semantics (insert match, gate on mutual, etc.). */
  onLike: () => void;
  likeDisabled?: boolean;
  likeTitle?: string;
  /** First card above the fold — fixes Next.js LCP hint */
  priority?: boolean;
}

/**
 * Compact profile tile for dashboard-style surfaces: avatar, copy, and pass/like affordances only.
 * Business: keeps presentation isolated so product can wire different discovery flows without duplicating
 * layout; all side effects and policy live in parent hooks (`useDiscoveryPanel`, etc.).
 */
export function ProfileCard({
  profile,
  onPass,
  onLike,
  likeDisabled = false,
  likeTitle,
  priority = false,
}: ProfileCardProps) {
  return (
    <motion.article
      layout
      whileTap={{ scale: 0.985 }}
      className="overflow-hidden rounded-3xl border border-white/10 bg-white/[0.04] shadow-lg backdrop-blur-md"
    >
      <div className="relative aspect-[3/4] w-full overflow-hidden">
        {profile.avatar_url ? (
          <Image
            src={profile.avatar_url}
            alt=""
            fill
            className="object-cover"
            sizes="450px"
            priority={priority}
            loading={priority ? "eager" : "lazy"}
          />
        ) : (
          <div className="h-full w-full bg-zinc-900" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-5">
          <h3 className="text-xl font-semibold tracking-tight text-white">
            {profile.full_name}
          </h3>
          {profile.persona_context?.bio && (
            <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-zinc-200/90">
              {String(profile.persona_context.bio)}
            </p>
          )}
        </div>
      </div>
      <div className="flex gap-2 border-t border-white/5 p-3">
        <button
          type="button"
          onClick={onPass}
          className="flex-1 rounded-2xl border border-white/10 bg-white/5 py-3 text-sm font-medium text-zinc-200 transition hover:bg-white/10"
        >
          Pass
        </button>
        <button
          type="button"
          onClick={onLike}
          disabled={likeDisabled}
          title={likeTitle}
          className="flex-1 rounded-2xl border border-white/10 bg-white/5 py-3 text-sm font-medium text-zinc-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:border-white/5 disabled:bg-white/[0.03] disabled:text-zinc-600"
        >
          Like
        </button>
      </div>
    </motion.article>
  );
}
