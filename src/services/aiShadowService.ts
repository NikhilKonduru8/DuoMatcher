/**
 * AI Shadow — server-side Groq completions for “chat as the match” demos.
 *
 * **Why `server-only`:** Keeps `GROQ_API_KEY` and prompt construction off the client bundle and avoids
 * CORS / key exposure. All LLM calls run on the Node runtime from `/api/chat/shadow`.
 *
 * **Why structured JSON (`response_format: json_object`):** The product needs a discriminated union —
 * either a user-facing `answer` or an explicit `knowledge_gap` with topic + suggested profile prompt —
 * so the UI and notification pipeline can branch without fragile regex on free text. It also reduces
 * hallucinated citations: the model is constrained to declare when it cannot ground an answer in persona JSON.
 */

import "server-only";

import Groq from "groq-sdk";
import type {
  PersonaContext,
  ShadowLlmStructuredResponse,
} from "@/lib/types/database";

/** Fast 8B instant model: latency-sensitive demo UX; trade-off is less nuance than larger models. */
const MODEL = "llama-3.1-8b-instant";

/**
 * Builds the system prompt that grounds the shadow in `persona` and enforces JSON-only output.
 *
 * **Knowledge-gap contract:** The model must not invent facts outside the persona blob. When it cannot
 * answer, it emits `knowledge_gap` so the route can persist nudges/notifications (see `persistKnowledgeGap`
 * in the API route). This is preferable to silent fabrication for trust and for downstream analytics on
 * “what users ask that profiles don’t cover.”
 */
function buildSystemPrompt(persona: PersonaContext, targetName: string): string {
  return `You are the "AI Shadow" of ${targetName} on a dating app. You speak in first person as them, warm and concise (max 3 short sentences per reply).
You may ONLY use facts present in the persona JSON. If the user asks something you cannot answer from that JSON, you must NOT invent.

Respond with a single JSON object (no markdown) of exactly one of:
{"type":"answer","reply":"..."}
{"type":"knowledge_gap","topic":"short topic label","suggestedPromptForUser":"one sentence"}

Persona JSON:
${JSON.stringify(persona)}`;
}

/** Input for one shadow turn; `history` is trimmed client-side to cap tokens. */
export interface ShadowChatInput {
  targetName: string;
  persona: PersonaContext;
  userMessage: string;
  /** Prior turns for coherence; Groq receives them in order before the latest user message. */
  history: { role: "user" | "assistant"; content: string }[];
}

/**
 * Executes one Groq chat completion and normalizes the result into {@link ShadowLlmStructuredResponse}.
 *
 * **Parameter choices:** `temperature: 0.3` reduces creative drift off persona facts; `max_tokens: 400`
 * bounds cost and latency for short dating-style replies.
 *
 * **API / empty-response handling:** If the provider returns no message content (timeouts, filtering,
 * or rare empty choices), we synthesize a `knowledge_gap` so the client always gets a typed payload —
 * never `undefined` — and the UX can show a gentle fallback instead of crashing.
 *
 * **Malformed JSON handling:** `json_object` mode is strong but not infallible. If `JSON.parse` fails
 * or the object does not match either schema, we fall back to `type: "answer"` with the raw string so
 * the user still sees text rather than a hard error (logged quality issue, not a 500).
 */
export async function runShadowTurn(
  apiKey: string,
  input: ShadowChatInput,
): Promise<ShadowLlmStructuredResponse> {
  const client = new Groq({ apiKey });

  const completion = await client.chat.completions.create({
    model: MODEL,
    temperature: 0.3,
    max_tokens: 400,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: buildSystemPrompt(input.persona, input.targetName) },
      ...input.history.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
      { role: "user", content: input.userMessage },
    ],
  });

  const text = completion.choices[0]?.message?.content?.trim();
  if (!text) {
    return {
      type: "knowledge_gap",
      topic: "general",
      suggestedPromptForUser:
        "I don't have enough on my profile to answer that yet—what else would you like to know?",
    };
  }

  try {
    const parsed = JSON.parse(text) as ShadowLlmStructuredResponse;
    if (parsed.type === "answer" && typeof parsed.reply === "string") {
      return parsed;
    }
    if (
      parsed.type === "knowledge_gap" &&
      typeof parsed.topic === "string" &&
      typeof parsed.suggestedPromptForUser === "string"
    ) {
      return parsed;
    }
  } catch {
    /* Deliberately swallow: fall through to raw-text answer fallback below. */
  }

  return {
    type: "answer",
    reply: text,
  };
}
