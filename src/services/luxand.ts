/**
 * Luxand Cloud HTTP integration for face similarity and verification.
 *
 * **Why `server-only`:** API tokens must never ship to the browser; this module is imported only from
 * server routes and `verificationService.ts`.
 *
 * **Dual-path strategy (see also `compareFacesToSimilarityScore`):** Optional `/photo/similarity` can be
 * cheaper/faster when the tenant supports it, but response shapes and score scales vary. The v2 `person`
 * create + `/photo/verify/{uuid}` path is the reliable backstop. We attempt similarity first in the parent
 * layer only when the score clears a high bar; otherwise enroll+verify decides.
 */

import "server-only";

import type {
  LuxandSimilarityResponse,
  VerificationApiResponse,
} from "@/lib/types/database";

/** Pairwise compare endpoint — not available or not reliable for all Luxand plans. */
const SIMILARITY_URL = "https://api.luxand.cloud/photo/similarity";
/** v2 person enrollment — creates a transient gallery face used for verify, then deleted. */
const PERSON_V2_URL = "https://api.luxand.cloud/v2/person";

/** Face pair after JPEG normalization upstream (`sharp` in `verificationService.ts`). */
export interface LuxandFaceBlobs {
  liveCapture: Blob;
  referenceImage: Blob;
}

/**
 * Flattens Luxand’s heterogeneous JSON into a 0–1 similarity score for product gating.
 *
 * **Why:** Different endpoints return `similarity`, `score`, `confidence`, or `probability`; some tenants
 * return percentages (>1). Normalizing here keeps `VERIFIED_SIMILARITY_THRESHOLD` stable in one place.
 */
function normalizeScore(raw: LuxandSimilarityResponse): number {
  const s =
    typeof raw.similarity === "number"
      ? raw.similarity
      : typeof raw.score === "number"
        ? raw.score
        : typeof raw.confidence === "number"
          ? raw.confidence
          : typeof raw.probability === "number"
            ? raw.probability
            : 0;
  return s > 1 ? s / 100 : s;
}

/** Parses numeric scores that may arrive as strings or percent-formatted values. */
function parseNumberish(v: unknown): number | undefined {
  if (typeof v === "number" && !Number.isNaN(v)) return v > 1 ? v / 100 : v;
  if (typeof v === "string") {
    const n = parseFloat(v.replace(/%$/, ""));
    if (!Number.isNaN(n)) return n > 1 ? n / 100 : n;
  }
  return undefined;
}

/**
 * Extracts a match score from verify responses across API versions and nesting (`result`, `faces[0]`).
 *
 * **Edge case:** Returns `0` when no numeric signal exists — callers combine with
 * {@link verifyPayloadIndicatesMatch} because HTTP 200 can still mean “no match” in the body.
 */
function scoreFromVerifyBody(j: Record<string, unknown>): number {
  const direct =
    parseNumberish(j.probability) ??
    parseNumberish(j.confidence) ??
    parseNumberish(j.similarity) ??
    parseNumberish(j.score) ??
    parseNumberish(j.match_probability) ??
    parseNumberish(j.liveness_score);
  if (direct !== undefined) return direct;

  if (typeof j.result === "object" && j.result !== null) {
    const r = j.result as Record<string, unknown>;
    const inner =
      parseNumberish(r.probability) ??
      parseNumberish(r.confidence) ??
      parseNumberish(r.similarity);
    if (inner !== undefined) return inner;
  }

  const faces = j.faces;
  if (Array.isArray(faces) && faces.length > 0 && typeof faces[0] === "object") {
    const f = faces[0] as Record<string, unknown>;
    const fromFace =
      parseNumberish(f.probability) ??
      parseNumberish(f.confidence) ??
      parseNumberish(f.similarity);
    if (fromFace !== undefined) return fromFace;
  }

  return 0;
}

/**
 * Interprets verify JSON as match vs no-match when HTTP status alone is unreliable.
 *
 * **Why:** Luxand may return 200 with `error`, `matched: false`, or soft messages like “no face detected.”
 * Treating status code alone would incorrectly badge users as verified. We require explicit success signals
 * or a positive score; minimal 200 bodies without error are treated as match (documented Luxand behavior
 * for some success paths).
 */
function verifyPayloadIndicatesMatch(j: Record<string, unknown>): boolean {
  if (typeof j.error === "string" && j.error.length > 0) return false;
  if (j.matched === false || j.match === false || j.face_matched === false) return false;
  const status = j.status;
  if (status === "failure" || status === "failed" || status === false) return false;
  if (status === "success" || status === true) return true;
  const message = String(j.message ?? "").toLowerCase();
  if (message.includes("no face") || message.includes("not recognized")) return false;
  if (scoreFromVerifyBody(j) > 0) return true;
  /** Minimal success payloads with no score — assume match if no negative signals above. */
  return true;
}

/**
 * POSTs both photos to the optional similarity endpoint, trying alternate multipart field names.
 *
 * **Why two field-name attempts:** Provider examples differ (`photo`/`photo2` vs `photo1`/`photo2`).
 * We try both to reduce integration friction without exposing that complexity to callers.
 *
 * **Failure handling:** Non-OK responses capture `error`/`message` from JSON when present; invalid JSON
 * advances to the next attempt. Final failure returns `ok: false` so the parent can run enroll+verify.
 */
export async function tryLuxandSimilarityPost(
  apiToken: string,
  input: LuxandFaceBlobs,
): Promise<VerificationApiResponse> {
  const attempts: { a: string; b: string; fileA: Blob; fileB: Blob }[] = [
    { a: "photo", b: "photo2", fileA: input.liveCapture, fileB: input.referenceImage },
    { a: "photo1", b: "photo2", fileA: input.liveCapture, fileB: input.referenceImage },
  ];

  let lastError = "Similarity endpoint unavailable";
  for (const { a, b, fileA, fileB } of attempts) {
    const form = new FormData();
    form.append(a, fileA, "live.jpg");
    form.append(b, fileB, "reference.jpg");

    const res = await fetch(SIMILARITY_URL, {
      method: "POST",
      headers: { token: apiToken },
      body: form,
    });

    let raw: LuxandSimilarityResponse = {};
    try {
      raw = (await res.json()) as LuxandSimilarityResponse;
    } catch {
      lastError = "Invalid response from face service";
      continue;
    }

    if (res.ok) {
      return {
        ok: true,
        similarityScore: normalizeScore(raw),
        raw,
      };
    }
    lastError =
      typeof raw.error === "string"
        ? raw.error
        : typeof raw.message === "string"
          ? raw.message
          : `Face compare error (${res.status})`;
  }

  return {
    ok: false,
    similarityScore: 0,
    error: lastError,
  };
}

/**
 * Best-effort deletion of a transient Luxand person after verify (or after parse failures post-create).
 *
 * **Why:** Leaving enrolled faces accumulates quota, clutters the Luxand dashboard, and complicates data
 * retention narratives. Failures are swallowed: cleanup must not mask the primary verify outcome.
 */
export async function deleteLuxandPerson(token: string, uuid: string): Promise<void> {
  try {
    await fetch(`https://api.luxand.cloud/v2/person/${uuid}`, {
      method: "DELETE",
      headers: { token },
    });
  } catch {
    /* Network errors on DELETE are non-fatal. */
  }
}

/**
 * Enrolls the reference face, verifies the live capture, then deletes the person record.
 *
 * **Flow:** `POST /v2/person` with reference image → `POST /photo/verify/{uuid}` with live capture →
 * `DELETE /v2/person/{uuid}`. Verify runs even when DELETE fails later (handled in deleteLuxandPerson).
 *
 * **Edge cases:**
 * - Create fails or missing `uuid`: return structured error from Luxand message/error fields.
 * - Verify JSON unreadable: delete person if we have `uuid`, return generic verification error.
 * - HTTP error on verify or {@link verifyPayloadIndicatesMatch} false: fail with score + raw payload for debugging.
 * - Success with near-zero score: assign `0.72` pass-inferred score so downstream threshold logic still
 *   allows a verified state when Luxand omits numerics on success (observed on some responses).
 */
export async function luxandEnrollAndVerify(
  apiToken: string,
  input: LuxandFaceBlobs,
): Promise<VerificationApiResponse> {
  const tempName = `duo-${Date.now()}`;
  const createForm = new FormData();
  createForm.append("name", tempName);
  createForm.append("store", "1");
  createForm.append("collections", "");

  createForm.append("photos", input.referenceImage, "profile.jpg");

  const createRes = await fetch(PERSON_V2_URL, {
    method: "POST",
    headers: { token: apiToken },
    body: createForm,
  });

  let createJson: Record<string, unknown> = {};
  try {
    createJson = (await createRes.json()) as Record<string, unknown>;
  } catch {
    return {
      ok: false,
      similarityScore: 0,
      error: "Could not read reference photo. Try a clear face photo on your profile.",
    };
  }

  const uuid = typeof createJson.uuid === "string" ? createJson.uuid : null;
  if (!createRes.ok || !uuid) {
    const msg =
      typeof createJson.message === "string"
        ? createJson.message
        : typeof createJson.error === "string"
          ? createJson.error
          : "Could not use your profile photo for verification.";
    return {
      ok: false,
      similarityScore: 0,
      raw: createJson as LuxandSimilarityResponse,
      error: msg,
    };
  }

  const verifyForm = new FormData();
  verifyForm.append("photo", input.liveCapture, "live.jpg");

  const verifyRes = await fetch(`https://api.luxand.cloud/photo/verify/${uuid}`, {
    method: "POST",
    headers: { token: apiToken },
    body: verifyForm,
  });

  let verifyJson: Record<string, unknown> = {};
  try {
    verifyJson = (await verifyRes.json()) as Record<string, unknown>;
  } catch {
    await deleteLuxandPerson(apiToken, uuid);
    return { ok: false, similarityScore: 0, error: "Verification response error" };
  }

  await deleteLuxandPerson(apiToken, uuid);

  const score = scoreFromVerifyBody(verifyJson);
  const payloadOk = verifyPayloadIndicatesMatch(verifyJson);

  if (!verifyRes.ok) {
    const msg =
      typeof verifyJson.message === "string"
        ? verifyJson.message
        : typeof verifyJson.error === "string"
          ? verifyJson.error
          : "Live scan did not match your profile photo.";
    return {
      ok: false,
      similarityScore: score,
      raw: verifyJson as LuxandSimilarityResponse,
      error: msg,
    };
  }

  if (!payloadOk) {
    return {
      ok: false,
      similarityScore: score,
      raw: verifyJson as LuxandSimilarityResponse,
      error:
        typeof verifyJson.message === "string"
          ? verifyJson.message
          : "Face not recognized. Try again with clearer lighting.",
    };
  }

  /** Success without numeric score — assume passing similarity for threshold comparison in `/api/verify`. */
  const resolvedScore = score > 0.01 ? Math.min(1, score) : 0.72;

  return {
    ok: true,
    similarityScore: resolvedScore,
    raw: verifyJson as LuxandSimilarityResponse,
  };
}
