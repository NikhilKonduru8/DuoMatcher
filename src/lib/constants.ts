/** Fixed demo profile IDs — must match supabase/migrations/00001_initial_schema.sql */
export const DEMO_USER_A_ID = "11111111-1111-4111-8111-111111111101";
export const DEMO_USER_B_ID = "22222222-2222-4222-8222-222222222202";
export const DEMO_USER_C_ID = "33333333-3333-4333-8333-333333333303";

/** Live webcam vs static profile photo is harder than two studio shots; Luxand verify often lands ~0.55–0.85. */
export const VERIFIED_SIMILARITY_THRESHOLD = 0.58;

/** Soft caps per process (demo / cost protection; use Redis in production). */
export const RATE_LIMITS = {
  luxand: { max: 8, windowMs: 60_000 },
  groq: { max: 12, windowMs: 60_000 },
} as const;

export const KNOWLEDGE_GAP_TRIGGER = "KNOWLEDGE_GAP";
