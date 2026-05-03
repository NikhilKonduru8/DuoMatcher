import type { AlgorithmWeights } from "@/lib/algo";
import { DEFAULT_ALGORITHM_WEIGHTS, parseAlgorithmWeights } from "@/lib/algo";
import {
  DEMO_USER_A_ID,
  DEMO_USER_B_ID,
  DEMO_USER_C_ID,
} from "@/lib/constants";
import type { PersonaContext, ProfileRow } from "@/lib/types/database";

/** Nikhil, Aisha, Emma — same accounts as the bottom-left persona switcher. */
const DEMO_PERSONA_IDS = new Set([
  DEMO_USER_A_ID,
  DEMO_USER_B_ID,
  DEMO_USER_C_ID,
]);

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

function metroBucket(text: string): string | null {
  const t = text.toLowerCase();
  for (const m of SF_METROS) {
    if (t.includes(m)) return "bay";
  }
  return null;
}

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
 * Orders weekly-drop candidates by a weighted blend of proximity, interests, career tokens, and “vibe”.
 * Business: surfaces who to show first given the viewer’s current pillar weights (`algorithm_weights`);
 * deterministic id tie-break keeps screenshots and QA reproducible while still reflecting live feedback.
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
  // Switchable demo personas appear first so matches are people you can jump to via ◇ / N
  decorated.sort((a, b) => {
    if (a.isDemo !== b.isDemo) return a.isDemo ? -1 : 1;
    if (b.s !== a.s) return b.s - a.s;
    return a.c.id.localeCompare(b.c.id);
  });
  return decorated.map((d) => d.c);
}
