/**
 * AI Shadow HTTP API — Groq-backed chat with structured responses and knowledge-gap side effects.
 *
 * **Rate limiting:** Uses in-memory `checkRateLimit` keyed by `clientKey` (demo user id) or IP — soft cap
 * to protect Groq spend in public demos (see `RATE_LIMITS.groq` in `constants.ts`).
 *
 * **503 vs 500:** Missing `GROQ_API_KEY` is configuration, not an application bug — 503 signals deploy/env issue.
 * Provider errors bubble as 500 from the catch block after `runShadowTurn` throws.
 */

import { NextRequest, NextResponse } from "next/server";
import { RATE_LIMITS } from "@/lib/constants";
import { checkRateLimit } from "@/lib/rateLimit";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { PersonaContext, ShadowChatApiResponse } from "@/lib/types/database";
import { runShadowTurn } from "@/services/aiShadowService";

export const runtime = "nodejs";

interface ShadowRequestBody {
  clientKey: string;
  targetProfileId: string;
  targetName: string;
  persona: PersonaContext;
  userMessage: string;
  history: { role: "user" | "assistant"; content: string }[];
}

/**
 * Persists a knowledge gap so the *target* profile owner can enrich their persona, not just the chatter.
 *
 * **Why admin client:** Inserts may need to bypass RLS for cross-user notifications/nudges in the demo schema.
 *
 * **Failure handling:** Missing admin credentials (no service key) returns `false` — the API still returns
 * `ok: true` with the LLM payload; `knowledgeGapPersisted` tells the UI whether nudge creation succeeded.
 * DB partial failure (notification vs nudge) is logged; both should succeed for a consistent inbox.
 */
async function persistKnowledgeGap(
  targetProfileId: string,
  fromUserId: string,
  topic: string,
): Promise<boolean> {
  let admin: ReturnType<typeof createAdminSupabaseClient>;
  try {
    admin = createAdminSupabaseClient();
  } catch {
    return false;
  }
  const message = `Someone is curious about ${topic}, but your AI Shadow didn't know the answer. Update your profile to help them get to know you!`;
  const [notif, nudge] = await Promise.all([
    admin.from("notifications").insert({
      user_id: targetProfileId,
      message,
      is_read: false,
    }),
    admin.from("profile_nudges").insert({
      target_profile_id: targetProfileId,
      from_user_id: fromUserId,
      topics: [topic],
    }),
  ]);
  if (notif.error || nudge.error) {
    console.error(
      "[shadow] knowledge_gap persist:",
      notif.error?.message ?? notif.error,
      nudge.error?.message ?? nudge.error,
    );
    return false;
  }
  return true;
}

/**
 * POST /api/chat/shadow — validates body, rate-limits, runs `runShadowTurn`, optionally persists gaps.
 *
 * **Knowledge gap path:** When `payload.type === "knowledge_gap"`, we fan out to notifications + nudges
 * in parallel for latency; failures are non-blocking for the chat response itself.
 */
export async function POST(req: NextRequest) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: "GROQ_API_KEY not configured" } satisfies ShadowChatApiResponse,
      { status: 503 },
    );
  }

  let body: ShadowRequestBody;
  try {
    body = (await req.json()) as ShadowRequestBody;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON" } satisfies ShadowChatApiResponse,
      { status: 400 },
    );
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const rateKey = `groq:${body.clientKey || ip}`;
  if (!checkRateLimit(rateKey, RATE_LIMITS.groq.max, RATE_LIMITS.groq.windowMs)) {
    return NextResponse.json(
      {
        ok: false,
        error: "Soft rate limit: max Groq calls per minute exceeded",
        rateLimited: true,
      } satisfies ShadowChatApiResponse,
      { status: 429 },
    );
  }

  try {
    const payload = await runShadowTurn(apiKey, {
      targetName: body.targetName,
      persona: body.persona,
      userMessage: body.userMessage,
      history: body.history,
    });

    let knowledgeGapPersisted = false;
    if (payload.type === "knowledge_gap") {
      knowledgeGapPersisted = await persistKnowledgeGap(
        body.targetProfileId,
        body.clientKey,
        payload.topic,
      );
    }

    return NextResponse.json({
      ok: true,
      payload,
      knowledgeGapPersisted,
    } satisfies ShadowChatApiResponse);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Shadow chat failed";
    return NextResponse.json(
      { ok: false, error: message } satisfies ShadowChatApiResponse,
      { status: 500 },
    );
  }
}
