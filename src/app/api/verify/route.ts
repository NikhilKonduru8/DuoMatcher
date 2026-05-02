import { NextRequest, NextResponse } from "next/server";
import { RATE_LIMITS } from "@/lib/constants";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  compareFacesToSimilarityScore,
  fetchImageAsBlob,
} from "@/services/verificationService";

export const runtime = "nodejs";

interface VerifyRequestBody {
  /** base64 data URL or raw base64 jpeg */
  captureBase64: string;
  avatarUrl: string;
  /** Stable id for demo rate limiting (e.g. profile id) */
  clientKey: string;
}

/** Parses client data URLs into a Blob for Luxand without trusting arbitrary MIME from the browser. */
function base64ToBlob(data: string): Blob {
  const mimeMatch = data.match(/^data:(image\/[\w+.+-]+);base64,/i);
  const mime = mimeMatch?.[1] ?? "image/jpeg";
  const trimmed = data.replace(/^data:image\/\w+;base64,/i, "");
  const buffer = Buffer.from(trimmed, "base64");
  return new Blob([buffer], { type: mime });
}

/**
 * Resolves stored avatar paths to an absolute URL the server can fetch or map to `/public`.
 * Business: demo profiles use relative paths; verification must load the same bytes a user sees in-app.
 */
function absoluteAvatarUrl(req: NextRequest, avatarUrl: string): string {
  const u = avatarUrl.trim();
  if (/^https?:\/\//i.test(u)) return u;
  const origin = req.nextUrl.origin;
  return u.startsWith("/") ? `${origin}${u}` : `${origin}/${u}`;
}

/**
 * Face-verification API: rate-limits Luxand spend, loads the profile reference image, compares to live capture.
 * Business: proves “this session is the same human as the profile photo” before we show trust badges—
 * critical for anti-catfish positioning and for collecting high-trust engagement downstream.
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
