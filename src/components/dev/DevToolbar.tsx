"use client";

import { motion } from "framer-motion";
import { PILLAR_KEYS, WEIGHT_SUM_TARGET, type AlgorithmWeights } from "@/lib/algo";

const LABELS: Record<(typeof PILLAR_KEYS)[number], string> = {
  physical_proximity: "Proximity",
  shared_interests: "Interests",
  career_alignment: "Career",
  lifestyle_vibe: "Vibe",
};

interface DevToolbarProps {
  weights: AlgorithmWeights;
}

export function DevToolbar({ weights }: DevToolbarProps) {
  return (
    <div className="pointer-events-none fixed bottom-[5.25rem] left-1/2 z-[90] w-[min(100vw-1rem,28rem)] -translate-x-1/2 px-3">
      <div className="pointer-events-auto rounded-2xl border border-zinc-800/90 bg-zinc-950/95 px-3 py-2.5 shadow-xl backdrop-blur-md">
        <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-zinc-500">
          Live algorithm
        </p>
        <div className="mt-2 space-y-2">
          {PILLAR_KEYS.map((key) => {
            const v = weights[key];
            const pct = Math.round((v / WEIGHT_SUM_TARGET) * 100);
            return (
              <div key={key} className="flex items-center gap-2">
                <span className="w-20 shrink-0 text-[10px] text-zinc-400">{LABELS[key]}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-800">
                  <motion.div
                    className="h-full rounded-full bg-zinc-200"
                    initial={false}
                    animate={{ width: `${pct}%` }}
                    transition={{ type: "spring", damping: 22, stiffness: 220 }}
                  />
                </div>
                <span className="w-8 shrink-0 text-right text-[10px] tabular-nums text-zinc-500">
                  {v.toFixed(2)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
