import "server-only";

import Groq from "groq-sdk";
import type {
  PersonaContext,
  ShadowLlmStructuredResponse,
} from "@/lib/types/database";

/** Groq: fast 8B for sub-second shadow replies in demos. */
const MODEL = "llama-3.1-8b-instant";

function buildSystemPrompt(persona: PersonaContext, targetName: string): string {
  return `You are the "AI Shadow" of ${targetName} on a dating app. You speak in first person as them, warm and concise (max 3 short sentences per reply).
You may ONLY use facts present in the persona JSON. If the user asks something you cannot answer from that JSON, you must NOT invent.

Respond with a single JSON object (no markdown) of exactly one of:
{"type":"answer","reply":"..."}
{"type":"knowledge_gap","topic":"short topic label","suggestedPromptForUser":"one sentence"}

Persona JSON:
${JSON.stringify(persona)}`;
}

export interface ShadowChatInput {
  targetName: string;
  persona: PersonaContext;
  userMessage: string;
  /** Prior turns for coherence */
  history: { role: "user" | "assistant"; content: string }[];
}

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
    /* fallthrough */
  }

  return {
    type: "answer",
    reply: text,
  };
}
