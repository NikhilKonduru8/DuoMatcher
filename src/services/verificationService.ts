/**
 * Face verification orchestration — bridges browser captures and Luxand HTTP APIs.
 *
 * **Why `server-only`:** Holds no secrets in the client, runs `sharp` on the server (native bindings),
 * and centralizes normalization so `/api/verify` stays the single entry point for rate limiting and auditing.
 *
 * **Why Sharp for normalization:** Luxand’s parsers are picky (WebP and exotic EXIF/MIME combinations often fail).
 * One server-side decode → JPEG pass maximizes acceptance across user devices and avoids repeated support
 * tickets for “camera works but verify fails.” `rotate()` applies EXIF orientation before encode so faces
 * aren’t sideways relative to the enrolled reference.
 */

import "server-only";

import fs from "fs/promises";
import path from "path";
import sharp from "sharp";

import type { VerificationApiResponse } from "@/lib/types/database";
import {
  luxandEnrollAndVerify,
  tryLuxandSimilarityPost,
  type LuxandFaceBlobs,
} from "@/services/luxand";

/** Public input shape for face comparison (blobs are JPEG-normalized before Luxand). */
export type CompareFacesInput = LuxandFaceBlobs;

/**
 * Converts arbitrary image bytes to a JPEG `Blob` suitable for Luxand multipart uploads.
 *
 * **Edge cases:** Empty buffer throws → caught by {@link compareFacesToSimilarityScore} and surfaced as a
 * user-safe error. Sharp failures (corrupt image) follow the same path.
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

/**
 * Dual-path Luxand verification: pairwise similarity first, then enroll + verify.
 *
 * **Engineering rationale:** Tenants differ in which Luxand endpoints are enabled and how similarity scores
 * calibrate (0–1 vs 0–100, aggressive vs conservative). A single endpoint would yield flaky pass rates.
 * We try similarity when it returns a **high** confidence (`>= 0.72`) to save a round trip and person
 * creation; otherwise we fall back to the v2 person + `/photo/verify` flow, which is the more consistent
 * contract for “same face as profile photo.”
 *
 * **Failure handling:** Normalization errors return `ok: false` with a actionable copy; Luxand errors are
 * delegated to `tryLuxandSimilarityPost` / `luxandEnrollAndVerify` (see `luxand.ts` for HTTP vs body-level failures).
 */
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

  const normalized: LuxandFaceBlobs = { liveCapture, referenceImage };

  const similarityAttempt = await tryLuxandSimilarityPost(apiToken, normalized);
  /** Low or failed similarity is not terminal — enroll+verify may still pass. */
  if (similarityAttempt.ok && similarityAttempt.similarityScore >= 0.72) {
    return similarityAttempt;
  }

  return luxandEnrollAndVerify(apiToken, normalized);
}

/**
 * Resolves a profile photo URL to a `Blob` for comparison.
 *
 * **Why filesystem first for `/public` paths:** In local dev, `fetch(origin + path)` from the same Node
 * process can loop or misbehave depending on host binding; reading `public/` directly is deterministic and
 * faster (no HTTP). **Security:** Path traversal is rejected (`..`); resolved path must stay under `public/`.
 *
 * **Fallback:** Remote or non-local URLs use `fetch` with `cache: "no-store"` so verification always sees
 * the current avatar, not a stale intermediary cache.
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
    /* Invalid URL or non-filesystem URL — use HTTP below. */
  }

  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Could not load your profile photo (${res.status})`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const type = res.headers.get("content-type") || "image/jpeg";
  return new Blob([buf], { type });
}
