/**
 * Weekly Drop ranking — deterministic, weighted blend of heuristic subscores from `persona_context`.
 *
 * **Why heuristics vs ML:** The take-home optimizes for inspectable behavior: reviewers can trace why A
 * ranks above B from JSON fields and pillar weights. Production would swap `scoreCandidate` for a model
 * score while keeping the same weight vector interface.
 *
 * **Demo personas first:** Switchable accounts (Nikhil, Aisha, Emma) sort before all other candidates at
 * equal business logic so the persona switcher and swipe deck stay aligned for demos.
 */

import type { AlgorithmWeights } from "@/lib/algo";
import { DEFAULT_ALGORITHM_WEIGHTS, parseAlgorithmWeights } from "@/lib/algo";
import {
  DEMO_USER_A_ID,
  DEMO_USER_B_ID,
  DEMO_USER_C_ID,
} from "@/lib/constants";
import type { PersonaContext, ProfileRow } from "@/lib/types/database";

/** Same UUIDs as the dev persona switcher — surfaced first in the drop. */
const DEMO_PERSONA_IDS = new Set([
  DEMO_USER_A_ID,
  DEMO_USER_B_ID,
  DEMO_USER_C_ID,
]);

/** Bay Area metro strings for lightweight proximity bucketing (demo seed data is SF-skewed). */
const SF_METROS = [
  "san francisco",
  "sf",
  "oakland",
  "berkeley",
  "bay area",
  "silicon valley",
  "santa cruz",
  "marin",
];

/** Stemmed keyword lists for career alignment — broad enough for seed bios; not exhaustive for production. */
const CAREER_TOKENS = [
  "engineer",
  "engineering",
  "design",
  "designer",
  "founder",
  "startup",
  "product",
  "research",
  "scientist",
  "doctor",
  "physician",
  "lawyer",
  "finance",
  "invest",
  "venture",
  "marketing",
  "dj",
  "music",
  "producer",
];

/**
 * Concatenates persona fields into a single lowercase haystack for token and substring scoring.
 *
 * **Edge case:** Missing `persona_context` yields `""`; downstream scorers use neutral defaults so empty
 * profiles don’t explode ranking.
 */
function haystack(ctx: PersonaContext | undefined): string {
  if (!ctx) return "";
  const parts = [
    ctx.bio,
    ...(Array.isArray(ctx.topics) ? ctx.topics : []),
    ...(Array.isArray(ctx.interests) ? ctx.interests : []),
    ...(Array.isArray(ctx.facts) ? ctx.facts : []),
    ctx.location != null ? String(ctx.location) : "",
  ];
  return parts.filter(Boolean).join(" ").toLowerCase();
}

/** Maps free text to a coarse metro bucket; `null` if no SF signal (weak proximity match). */
function metroBucket(text: string): string | null {
  const t = text.toLowerCase();
  for (const m of SF_METROS) {
    if (t.includes(m)) return "bay";
  }
  return null;
}

/**
 * Proximity subscore from shared metro hints.
 *
 * **Tie-break philosophy:** Same bucket → 1.0; both have text but different buckets → partial overlap
 * check on raw metro tokens; sparse data → 0.5 so the pillar doesn’t dominate unfairly.
 */
function proximityScore(viewerText: string, candidateText: string): number {
  const vb = metroBucket(viewerText);
  const cb = metroBucket(candidateText);
  if (vb && cb && vb === cb) return 1;
  if (viewerText && candidateText) {
    const overlap = SF_METROS.some(
      (m) => viewerText.includes(m) && candidateText.includes(m),
    );
    return overlap ? 0.85 : 0.35;
  }
  return 0.5;
}

/**
 * Interest overlap via exact string match on topics + interests arrays (case-normalized).
 *
 * **Sparse profiles:** If either side has no tags, returns a middling score (0.45) so we don’t punish
 * incomplete onboarding with a zero.
 */
function tokenOverlapScore(viewerCtx: PersonaContext | undefined, candCtx: PersonaContext | undefined): number {
  const pick = (ctx?: PersonaContext) =>
    [
      ...(Array.isArray(ctx?.topics) ? ctx!.topics : []),
      ...(Array.isArray(ctx?.interests) ? ctx!.interests : []),
    ]
      .map((s) => String(s).trim().toLowerCase())
      .filter(Boolean);

  const vf = pick(viewerCtx);
  const cf = pick(candCtx);
  if (vf.length === 0 || cf.length === 0) return 0.45;
  const set = new Set(cf);
  let hits = 0;
  for (const x of vf) if (set.has(x)) hits++;
  const jacc =
    hits /
    Math.max(1, new Set([...vf, ...cf]).size);
  return Math.min(1, 0.25 + jacc * 2);
}

/**
 * Career alignment from overlapping keyword stems in the haystack.
 *
 * **Sparse:** Missing tokens on either side → 0.45, same rationale as interests.
 */
function careerScore(viewerText: string, candidateText: string): number {
  const tags = (text: string) =>
    CAREER_TOKENS.filter((tok) => text.includes(tok));
  const vt = tags(viewerText);
  const ct = tags(candidateText);
  if (!vt.length || !ct.length) return 0.45;
  const set = new Set(ct);
  let hits = 0;
  for (const x of vt) if (set.has(x)) hits++;
  return Math.min(1, 0.3 + (hits / Math.max(vt.length, ct.length)) * 0.9);
}

/**
 * “Vibe” from structured `facts` exact overlap; falls back to long-token overlap in haystack if facts empty.
 *
 * **Why two paths:** Seed data mixes rich `facts` with simpler bios; fallback keeps signal when facts are absent.
 */
function vibeScore(viewerCtx: PersonaContext | undefined, candCtx: PersonaContext | undefined): number {
  const facts = (ctx?: PersonaContext) =>
    (Array.isArray(ctx?.facts) ? ctx!.facts : []).map((s) =>
      String(s).trim().toLowerCase(),
    );
  const vf = facts(viewerCtx);
  const cf = facts(candCtx);
  if (!vf.length || !cf.length) {
    const vt = haystack(viewerCtx);
    const ct = haystack(candCtx);
    const overlap =
      vt.split(/\s+/).filter((w) => w.length > 4 && ct.includes(w)).length;
    return Math.min(1, 0.35 + overlap * 0.07);
  }
  const set = new Set(cf);
  let hits = 0;
  for (const x of vf) if (set.has(x)) hits++;
  return Math.min(1, 0.35 + hits / Math.max(vf.length, cf.length));
}

/**
 * Weighted linear combination of subscores — interpretable and O(1) per candidate.
 *
 * **Performance:** No I/O; safe to call for every card in the drop on each regenerate. Dominated by sort
 * in {@link rankDropProfiles} for large pools.
 */
function scoreCandidate(
  viewer: ProfileRow | null,
  candidate: ProfileRow,
  weights: AlgorithmWeights,
): number {
  const w = weights;
  const vCtx = viewer?.persona_context;
  const cCtx = candidate.persona_context;
  const vt = haystack(vCtx);
  const ct = haystack(cCtx);

  const p = proximityScore(vt, ct);
  const i = tokenOverlapScore(vCtx, cCtx);
  const c = careerScore(vt, ct);
  const v = vibeScore(vCtx, cCtx);

  return (
    w.physical_proximity * p +
    w.shared_interests * i +
    w.career_alignment * c +
    w.lifestyle_vibe * v
  );
}

/**
 * Sorts candidates by demo flag, then descending score, then `id` for stable ordering.
 *
 * **Weight resolution:** Prefers `viewer.algorithm_weights` when present; otherwise parses `weightsRaw` or
 * defaults. Ensures the drop reflects live DB state after `processFeedback` updates.
 *
 * **Determinism:** Lexicographic id tie-break makes screenshots and QA reproducible when two profiles
 * share the same float score.
 */
export function rankDropProfiles(
  viewer: ProfileRow | null,
  candidates: ProfileRow[],
  weightsRaw: unknown,
): ProfileRow[] {
  const weights = viewer?.algorithm_weights
    ? parseAlgorithmWeights(viewer.algorithm_weights)
    : parseAlgorithmWeights(weightsRaw ?? DEFAULT_ALGORITHM_WEIGHTS);

  const decorated = candidates.map((c) => ({
    c,
    s: scoreCandidate(viewer, c, weights),
    isDemo: DEMO_PERSONA_IDS.has(c.id),
  }));
  decorated.sort((a, b) => {
    if (a.isDemo !== b.isDemo) return a.isDemo ? -1 : 1;
    if (b.s !== a.s) return b.s - a.s;
    return a.c.id.localeCompare(b.c.id);
  });
  return decorated.map((d) => d.c);
}
