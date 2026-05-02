import "server-only";

import fs from "fs/promises";
import path from "path";
import sharp from "sharp";

import type {
  LuxandSimilarityResponse,
  VerificationApiResponse,
} from "@/lib/types/database";

/** One-shot similarity (if your Luxand plan exposes it). */
const SIMILARITY_URL = "https://api.luxand.cloud/photo/similarity";
/** Reliable flow: enroll reference face, then verify live capture (documented v2 API). */
const PERSON_V2_URL = "https://api.luxand.cloud/v2/person";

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

/** Luxand sometimes returns HTTP 200 with a failure payload. */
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

export interface CompareFacesInput {
  liveCapture: Blob;
  referenceImage: Blob;
}

/**
 * Luxand rejects WebP and many odd MIME/extension combos. Normalize to JPEG bytes before any API call.
 */
async function toLuxandJpegBlob(blob: Blob): Promise<Blob> {
  const input = Buffer.from(await blob.arrayBuffer());
  if (input.length === 0) {
    throw new Error("Empty image");
  }
  const out = await sharp(input)
    .rotate()
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();
  return new Blob([new Uint8Array(out)], { type: "image/jpeg" });
}

export async function compareFacesToSimilarityScore(
  apiToken: string,
  input: CompareFacesInput,
): Promise<VerificationApiResponse> {
  let liveCapture: Blob;
  let referenceImage: Blob;
  try {
    liveCapture = await toLuxandJpegBlob(input.liveCapture);
    referenceImage = await toLuxandJpegBlob(input.referenceImage);
  } catch {
    return {
      ok: false,
      similarityScore: 0,
      error:
        "We couldn’t read the camera or profile photo. Try again, or use a JPG/PNG profile picture.",
    };
  }

  const normalized: CompareFacesInput = { liveCapture, referenceImage };

  const similarityAttempt = await trySimilarityPost(apiToken, normalized);
  // Pairwise similarity API is inconsistent across accounts; only trust a strong score.
  if (similarityAttempt.ok && similarityAttempt.similarityScore >= 0.72) {
    return similarityAttempt;
  }

  return luxandEnrollAndVerify(apiToken, normalized);
}

async function trySimilarityPost(
  apiToken: string,
  input: CompareFacesInput,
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

async function luxandEnrollAndVerify(
  apiToken: string,
  input: CompareFacesInput,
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

async function deleteLuxandPerson(token: string, uuid: string): Promise<void> {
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
 * Load reference image for Luxand. Prefer reading from /public on disk so we never rely on
 * the server HTTP-fetching itself (localhost loopback often fails in Node).
 */
export async function fetchImageAsBlob(url: string): Promise<Blob> {
  try {
    const u = new URL(url);
    const pathname = u.pathname.replace(/^\/+/, "");
    if (pathname && !pathname.includes("..")) {
      const publicRoot = path.resolve(process.cwd(), "public");
      const candidate = path.resolve(publicRoot, pathname);
      if (candidate.startsWith(publicRoot)) {
        const buf = await fs.readFile(candidate);
        const ext = path.extname(candidate).toLowerCase();
        const type =
          ext === ".png"
            ? "image/png"
            : ext === ".webp"
              ? "image/webp"
              : "image/jpeg";
        return new Blob([buf], { type });
      }
    }
  } catch {
    /* fall through to fetch */
  }

  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Could not load your profile photo (${res.status})`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const type = res.headers.get("content-type") || "image/jpeg";
  return new Blob([buf], { type });
}
