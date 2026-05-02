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

/** Public input shape for face comparison (same blobs sent to Luxand after JPEG normalization). */
export type CompareFacesInput = LuxandFaceBlobs;

/**
 * Converts arbitrary browser-captured blobs to JPEG because Luxand rejects WebP and many MIME combos.
 * Business: users upload diverse formats; failing fast on Luxand’s parser would tank verification success
 * and support load, so we normalize once server-side.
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
 * Compares a live capture to the on-profile reference via Luxand, preferring similarity when it is strong
 * and falling back to enroll+verify for a trustworthy match signal.
 * Business: Duo charges users with “real person” trust; we dual-path Luxand because similarity availability
 * and score calibration differ by tenant, while the v2 enroll/verify path stays contractually reliable.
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
  // Pairwise similarity API is inconsistent across accounts; only trust a strong score.
  if (similarityAttempt.ok && similarityAttempt.similarityScore >= 0.72) {
    return similarityAttempt;
  }

  return luxandEnrollAndVerify(apiToken, normalized);
}

/**
 * Loads the profile reference image as a Blob for verification.
 * Business: demo avatars live under `/public`; reading from disk avoids localhost loopback fetches from
 * Node that would break verification in dev and CI.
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
