/** Fixed demo profile IDs — must match supabase/migrations */
export const DEMO_USER_A_ID = "11111111-1111-4111-8111-111111111101"; // Nikhil (male)
export const DEMO_USER_B_ID = "66666666-6666-4666-8666-666666666606"; // Aisha Patel (female)
export const DEMO_USER_C_ID = "77777777-7777-4777-8777-777777777707"; // Emma Thompson (female)

/** Demo personas should see each other so switching accounts works for the demo */
export function isOtherDemoPersona(_viewerId: string, _candidateId: string): boolean {
  return false;
}

/** Live webcam vs static profile photo is harder than two studio shots; Luxand verify often lands ~0.55–0.85. */
export const VERIFIED_SIMILARITY_THRESHOLD = 0.58;

/** Soft caps per process (demo / cost protection; use Redis in production). */
export const RATE_LIMITS = {
  luxand: { max: 8, windowMs: 60_000 },
  groq: { max: 12, windowMs: 60_000 },
} as const;

export const KNOWLEDGE_GAP_TRIGGER = "KNOWLEDGE_GAP";
