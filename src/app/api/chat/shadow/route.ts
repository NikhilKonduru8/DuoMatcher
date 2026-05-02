import { NextRequest, NextResponse } from "next/server";
import { RATE_LIMITS } from "@/lib/constants";
import { checkRateLimit } from "@/lib/rateLimit";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getSupabaseSecretKey } from "@/lib/supabase/keys";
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

    if (payload.type === "knowledge_gap" && getSupabaseSecretKey()) {
      try {
        const admin = createAdminSupabaseClient();
        const msg = `Someone is curious about ${payload.topic}, but your AI Shadow didn't know the answer. Update your profile to help them get to know you!`;
        const { error } = await admin.from("notifications").insert({
          user_id: body.targetProfileId,
          message: msg,
          is_read: false,
        });
        if (error) console.error("notification insert", error);
      } catch (adminErr) {
        console.error("admin client / notification insert", adminErr);
      }
    }

    return NextResponse.json({ ok: true, payload } satisfies ShadowChatApiResponse);
  } catch (e) {
    const message = e instanceof Error ? e.message : "Shadow chat failed";
    return NextResponse.json(
      { ok: false, error: message } satisfies ShadowChatApiResponse,
      { status: 500 },
    );
  }
}
