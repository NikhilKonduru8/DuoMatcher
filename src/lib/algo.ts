/**
 * Matching “pillars” for the demo RLHF narrative.
 * Weights are kept on a simplex-style scale: all four sum to {@link WEIGHT_SUM_TARGET}.
 */

export const WEIGHT_SUM_TARGET = 2.0;

export const PILLAR_KEYS = [
  "physical_proximity",
  "shared_interests",
  "career_alignment",
  "lifestyle_vibe",
] as const;

export type AlgorithmPillar = (typeof PILLAR_KEYS)[number];

export type AlgorithmWeights = Record<AlgorithmPillar, number>;

export const DEFAULT_ALGORITHM_WEIGHTS: AlgorithmWeights = {
  physical_proximity: 0.5,
  shared_interests: 0.5,
  career_alignment: 0.5,
  lifestyle_vibe: 0.5,
};

/** High-signal tags shown in the pass modal; map to pillar boosts. */
export const PREFERENCE_REASON_TAGS = [
  { id: "life_stage", label: "Life stage mismatch" },
  { id: "career_path", label: "Career path alignment" },
  { id: "energy_vibe", label: "Different energy / vibe" },
  { id: "niche_interests", label: "Niche interests" },
  { id: "proximity_lifestyle", label: "Location & lifestyle" },
] as const;

export type PreferenceReasonTagId = (typeof PREFERENCE_REASON_TAGS)[number]["id"];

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

function clampPillars(w: AlgorithmWeights, min = 0.08, max = 0.92): AlgorithmWeights {
  const out = { ...w };
  for (const k of PILLAR_KEYS) {
    out[k] = Math.min(max, Math.max(min, out[k]));
  }
  return out;
}

/** Renormalize so the four pillars sum to {@link WEIGHT_SUM_TARGET}. */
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
 * Apply a pass reason tag: boost mapped pillars, clamp, then renormalize to sum 2.0.
 * Pure function — safe to unit test and to explain in a technical walkthrough.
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

export function preferenceTagLabel(reasonTag: string): string {
  const row = PREFERENCE_REASON_TAGS.find((t) => t.id === reasonTag);
  return row?.label ?? reasonTag;
}
