import "server-only";

import type {
  LuxandSimilarityResponse,
  VerificationApiResponse,
} from "@/lib/types/database";

/** One-shot similarity (if your Luxand plan exposes it). */
const SIMILARITY_URL = "https://api.luxand.cloud/photo/similarity";
/** Reliable flow: enroll reference face, then verify live capture (documented v2 API). */
const PERSON_V2_URL = "https://api.luxand.cloud/v2/person";

/** JPEG-normalized face pair ready for Luxand HTTP APIs (after sharp conversion upstream). */
export interface LuxandFaceBlobs {
  liveCapture: Blob;
  referenceImage: Blob;
}

/**
 * Maps heterogeneous Luxand JSON fields into a single 0–1 similarity score for product gating.
 * Luxand responses vary by endpoint and plan; we normalize so downstream thresholds stay stable.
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

function parseNumberish(v: unknown): number | undefined {
  if (typeof v === "number" && !Number.isNaN(v)) return v > 1 ? v / 100 : v;
  if (typeof v === "string") {
    const n = parseFloat(v.replace(/%$/, ""));
    if (!Number.isNaN(n)) return n > 1 ? n / 100 : n;
  }
  return undefined;
}

/**
 * Extracts a numeric match score from Luxand verify payloads where field names differ by API version.
 * Used only after HTTP success so we can still gate on score when present.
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
 * Interprets Luxand verify JSON for a boolean match when HTTP status alone is misleading.
 * Luxand sometimes returns HTTP 200 with an error-shaped body; we must not treat that as verified.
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
  // Many Luxand verify responses are minimal on success; HTTP 200 + no error fields → treat as match.
  return true;
}

/**
 * Calls Luxand’s optional pairwise similarity endpoint (two photos in one request).
 * Business: fast path when the account exposes similarity; we only trust high scores because
 * behavior varies by plan, so the enroll+verify flow remains the reliable fallback.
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
 * Deletes a temporary Luxand person record after verify (or on failure) to avoid quota buildup.
 * Business: we only need the enrolled face for a single verify call in this flow; leaving persons
 * behind would pollute the customer’s Luxand collection and complicate GDPR-style deletion stories.
 */
export async function deleteLuxandPerson(token: string, uuid: string): Promise<void> {
  try {
    await fetch(`https://api.luxand.cloud/v2/person/${uuid}`, {
      method: "DELETE",
      headers: { token },
    });
  } catch {
    /* best-effort */
  }
}

/**
 * Enrolls the profile photo as a Luxand person, verifies the live capture against it, then deletes the person.
 * Business: this is the supported liveness-style path when similarity is unavailable or low; it gives
 * a single authoritative match outcome for Duo’s “verified profile” promise.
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

  // When Luxand returns success but omits a numeric score, assume a passing score for gating.
  const resolvedScore = score > 0.01 ? Math.min(1, score) : 0.72;

  return {
    ok: true,
    similarityScore: resolvedScore,
    raw: verifyJson as LuxandSimilarityResponse,
  };
}
