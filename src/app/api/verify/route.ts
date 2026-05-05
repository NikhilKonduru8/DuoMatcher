/**
 * Face verification API — live webcam capture vs on-profile reference, backed by Luxand.
 *
 * **Why Node runtime:** `verificationService` uses `sharp` (native) and filesystem reads for `/public` avatars;
 * Edge would not support that toolchain.
 *
 * **Rate limiting:** In-memory key `luxand:${clientKey}` (or IP) caps spend on Luxand in open demos.
 *
 * **Status codes:** 503 for missing `LUXAND_API_KEY`; 429 for rate limit; 502 when Luxand returns a logical
 * non-match (`result.ok === false`) so clients can distinguish infra errors (500) from “face didn’t match.”
 */

import { NextRequest, NextResponse } from "next/server";
import { RATE_LIMITS } from "@/lib/constants";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  compareFacesToSimilarityScore,
  fetchImageAsBlob,
} from "@/services/verificationService";

export const runtime = "nodejs";

interface VerifyRequestBody {
  /** Data URL or raw base64; normalized server-side to JPEG via Sharp before Luxand. */
  captureBase64: string;
  /** Relative app path or absolute URL for the profile photo. */
  avatarUrl: string;
  /** Demo user id (or stable key) for per-user rate limits — avoids one IP starving others in QA. */
  clientKey: string;
}

/**
 * Decodes base64 capture into a `Blob` for `compareFacesToSimilarityScore`.
 *
 * **Security / robustness:** MIME is taken from a data-URL prefix when present; otherwise defaults to JPEG.
 * We do not execute or store the image beyond this request lifecycle.
 */
function base64ToBlob(data: string): Blob {
  const mimeMatch = data.match(/^data:(image\/[\w+.+-]+);base64,/i);
  const mime = mimeMatch?.[1] ?? "image/jpeg";
  const trimmed = data.replace(/^data:image\/\w+;base64,/i, "");
  const buffer = Buffer.from(trimmed, "base64");
  return new Blob([buffer], { type: mime });
}

/**
 * Builds a URL the server can pass to `fetchImageAsBlob` (which optimizes same-origin paths via `public/`).
 *
 * **Why:** Client sends relative paths (`/avatars/...`); Node needs an absolute URL for the fetch fallback
 * or consistent resolution with `new URL` in `fetchImageAsBlob`.
 */
function absoluteAvatarUrl(req: NextRequest, avatarUrl: string): string {
  const u = avatarUrl.trim();
  if (/^https?:\/\//i.test(u)) return u;
  const origin = req.nextUrl.origin;
  return u.startsWith("/") ? `${origin}${u}` : `${origin}/${u}`;
}

/**
 * POST /api/verify — validates env and body, rate-limits, runs dual-path Luxand comparison.
 *
 * **Downstream:** `compareFacesToSimilarityScore` performs Sharp normalization then `tryLuxandSimilarityPost`
 * + `luxandEnrollAndVerify` (see `verificationService.ts` / `luxand.ts`).
 *
 * **Unhandled errors:** Reference image load failures (missing file, bad URL) surface as 500 with message;
 * Luxand business failures return 502 with `similarityScore` and provider error text when available.
 */
export async function POST(req: NextRequest) {
  const token = process.env.LUXAND_API_KEY;
  if (!token) {
    return NextResponse.json(
      { ok: false, error: "LUXAND_API_KEY not configured", similarityScore: 0 },
      { status: 503 },
    );
  }

  let body: VerifyRequestBody;
  try {
    body = (await req.json()) as VerifyRequestBody;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON", similarityScore: 0 },
      { status: 400 },
    );
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const rateKey = `luxand:${body.clientKey || ip}`;
  if (!checkRateLimit(rateKey, RATE_LIMITS.luxand.max, RATE_LIMITS.luxand.windowMs)) {
    return NextResponse.json(
      {
        ok: false,
        error: "Soft rate limit: max Luxand calls per minute exceeded",
        similarityScore: 0,
        rateLimited: true,
      },
      { status: 429 },
    );
  }

  try {
    const liveCapture = base64ToBlob(body.captureBase64);
    const refUrl = absoluteAvatarUrl(req, body.avatarUrl);
    const referenceImage = await fetchImageAsBlob(refUrl);
    const result = await compareFacesToSimilarityScore(token, {
      liveCapture,
      referenceImage,
    });
    return NextResponse.json(result, { status: result.ok ? 200 : 502 });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Verification failed";
    return NextResponse.json(
      { ok: false, error: message, similarityScore: 0 },
      { status: 500 },
    );
  }
}
