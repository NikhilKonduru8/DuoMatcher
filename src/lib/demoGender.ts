import {
  DEMO_USER_A_ID,
  DEMO_USER_B_ID,
  DEMO_USER_C_ID,
} from "@/lib/constants";
import type { Gender } from "@/lib/types/database";

function normalizeGender(raw: string | null | undefined): Gender | null {
  const g = raw?.trim().toLowerCase();
  if (g === "male" || g === "female") return g;
  return null;
}

/**
 * Canonical demo mapping so showcase personas never drift when DB gender is missing/wrong.
 * USER_A (Nikhil) → male; USER_B (Aisha Patel) & USER_C (Emma Thompson) → female.
 */
export function resolveDemoViewerGender(
  userId: string,
  profileGender?: string | null,
): Gender {
  if (userId === DEMO_USER_A_ID) return "male";
  if (userId === DEMO_USER_B_ID || userId === DEMO_USER_C_ID) return "female";
  return normalizeGender(profileGender) ?? "male";
}

export function oppositeGender(g: Gender): Gender {
  return g === "male" ? "female" : "male";
}
