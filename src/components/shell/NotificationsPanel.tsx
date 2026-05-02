"use client";

import { motion } from "framer-motion";
import { useNotificationsFeed } from "@/hooks/useNotificationsFeed";
import { GlassPanel } from "@/components/ui/GlassPanel";

export function NotificationsPanel() {
  const { items, connected } = useNotificationsFeed();

  return (
    <GlassPanel className="p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium text-zinc-300">For you</h2>
        <span
          className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-emerald-400" : "bg-zinc-600"}`}
          title={connected ? "Connected" : "Waiting"}
        />
      </div>
      <ul className="mt-4 max-h-40 space-y-2 overflow-y-auto">
        {items.length === 0 ? (
          <li className="rounded-2xl border border-dashed border-white/10 py-8 text-center text-xs text-zinc-500">
            Nothing new—you&apos;re all caught up.
          </li>
        ) : (
          items.map((n) => (
            <motion.li
              key={n.id}
              layout
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-2xl border border-white/5 bg-black/25 px-3 py-2.5 text-xs leading-relaxed text-zinc-300"
            >
              {n.message}
            </motion.li>
          ))
        )}
      </ul>
    </GlassPanel>
  );
}
