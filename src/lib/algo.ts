/**
 * Four-pillar algorithm weights for Weekly Drop ranking and RLHF-style feedback.
 *
 * Weights live on `profiles.algorithm_weights` (JSONB) and are consumed by `dropRanking.ts` and
 * `useDiscovery.ts`. The sum is held near {@link WEIGHT_SUM_TARGET} so scores remain comparable across
 * sessions while still allowing interpretable “importance of proximity vs interests” narratives in demos.
 */

/** Target sum for normalized pillar weights (simplex-style; keeps dot-product scores in a stable range). */
export const WEIGHT_SUM_TARGET = 2.0;

/** Ordered keys persisted in JSONB and used by scoring — order matters for logging, not for math. */
export const PILLAR_KEYS = [
  "physical_proximity",
  "shared_interests",
  "career_alignment",
  "lifestyle_vibe",
] as const;

export type AlgorithmPillar = (typeof PILLAR_KEYS)[number];

export type AlgorithmWeights = Record<AlgorithmPillar, number>;

/** Seed weights for new profiles or corrupt DB rows — equal pillars before any user feedback. */
export const DEFAULT_ALGORITHM_WEIGHTS: AlgorithmWeights = {
  physical_proximity: 0.5,
  shared_interests: 0.5,
  career_alignment: 0.5,
  lifestyle_vibe: 0.5,
};

/** Pass-modal tags; each maps to pillar deltas in {@link applyReasonTagToWeights}. */
export const PREFERENCE_REASON_TAGS = [
  { id: "life_stage", label: "Life stage mismatch" },
  { id: "career_path", label: "Career path alignment" },
  { id: "energy_vibe", label: "Different energy / vibe" },
  { id: "niche_interests", label: "Niche interests" },
  { id: "proximity_lifestyle", label: "Location & lifestyle" },
] as const;

export type PreferenceReasonTagId = (typeof PREFERENCE_REASON_TAGS)[number]["id"];

/** Interpretable boosts per reason tag — nudges weights toward pillars the user signaled mattered in a pass. */
const TAG_BOOSTS: Record<
  string,
  Partial<Record<AlgorithmPillar, number>>
> = {
  life_stage: { lifestyle_vibe: 0.14, physical_proximity: 0.06 },
  career_path: { career_alignment: 0.18 },
  energy_vibe: { lifestyle_vibe: 0.18 },
  niche_interests: { shared_interests: 0.18 },
  proximity_lifestyle: { physical_proximity: 0.12, lifestyle_vibe: 0.06 },
};

/**
 * Clamps each pillar to `[min, max]` to avoid degenerate weights (e.g. a single pillar at 1.0) that would
 * collapse ranking diversity in the demo.
 */
function clampPillars(w: AlgorithmWeights, min = 0.08, max = 0.92): AlgorithmWeights {
  const out = { ...w };
  for (const k of PILLAR_KEYS) {
    out[k] = Math.min(max, Math.max(min, out[k]));
  }
  return out;
}

/**
 * Rescales weights so pillars sum to {@link WEIGHT_SUM_TARGET}, with clamping and a second normalization pass.
 *
 * **Edge case:** Zero or negative total mass after clamp → fall back to {@link DEFAULT_ALGORITHM_WEIGHTS}
 * so we never divide by zero or persist invalid vectors.
 */
export function normalizeWeightsToSum(w: AlgorithmWeights): AlgorithmWeights {
  const sum = PILLAR_KEYS.reduce((acc, k) => acc + w[k], 0);
  if (sum <= 0) return { ...DEFAULT_ALGORITHM_WEIGHTS };
  let v = PILLAR_KEYS.reduce((acc, k) => {
    acc[k] = (w[k] / sum) * WEIGHT_SUM_TARGET;
    return acc;
  }, {} as AlgorithmWeights);
  v = clampPillars(v, 0.08, 0.92);
  const sum2 = PILLAR_KEYS.reduce((acc, k) => acc + v[k], 0);
  if (sum2 <= 0) return { ...DEFAULT_ALGORITHM_WEIGHTS };
  const factor2 = WEIGHT_SUM_TARGET / sum2;
  return PILLAR_KEYS.reduce((acc, k) => {
    acc[k] = v[k] * factor2;
    return acc;
  }, {} as AlgorithmWeights);
}

/**
 * Parses JSONB from Supabase into a valid {@link AlgorithmWeights}, filling missing keys from defaults.
 *
 * **Edge case:** Non-object or null `raw` → defaults. Non-numeric or NaN fields are ignored per key so
 * partial migrations or manual DB edits don’t poison the whole vector.
 */
export function parseAlgorithmWeights(raw: unknown): AlgorithmWeights {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_ALGORITHM_WEIGHTS };
  const o = raw as Record<string, unknown>;
  const next = { ...DEFAULT_ALGORITHM_WEIGHTS };
  for (const k of PILLAR_KEYS) {
    const v = o[k];
    if (typeof v === "number" && !Number.isNaN(v)) next[k] = v;
  }
  return normalizeWeightsToSum(next);
}

/**
 * Applies a pass-reason tag: pillar boosts from {@link TAG_BOOSTS}, then renormalize.
 *
 * **Unknown tags:** Small default bump to `lifestyle_vibe` so every pass still moves weights slightly —
 * better UX than a no-op when copy diverges from `PREFERENCE_REASON_TAGS`.
 *
 * Pure function — safe for tests and for replaying preference logs.
 */
export function applyReasonTagToWeights(
  current: AlgorithmWeights,
  reasonTag: string,
): AlgorithmWeights {
  const base = normalizeWeightsToSum({ ...current });
  const boosts = TAG_BOOSTS[reasonTag] ?? { lifestyle_vibe: 0.1 };
  const bumped = { ...base };
  for (const [key, delta] of Object.entries(boosts)) {
    const k = key as AlgorithmPillar;
    if (typeof delta === "number" && PILLAR_KEYS.includes(k)) {
      bumped[k] += delta;
    }
  }
  return normalizeWeightsToSum(bumped);
}

/** Resolves a tag id to UI label for modals and logs. */
export function preferenceTagLabel(reasonTag: string): string {
  const row = PREFERENCE_REASON_TAGS.find((t) => t.id === reasonTag);
  return row?.label ?? reasonTag;
}
