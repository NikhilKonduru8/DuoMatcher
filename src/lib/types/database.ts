export type MatchStatus = "pending" | "accepted" | "rejected" | "liked";

/** Four-pillar demo weights; stored as JSONB on `profiles`. */
export type AlgorithmWeightsRow = {
  physical_proximity: number;
  shared_interests: number;
  career_alignment: number;
  lifestyle_vibe: number;
};

export type Gender = "male" | "female";

export interface ProfileRow {
  id: string;
  full_name: string;
  avatar_url: string | null;
  is_verified: boolean;
  gender?: Gender | null;
  persona_context: PersonaContext;
  last_drop_at: string | null;
  algorithm_weights?: AlgorithmWeightsRow | null;
}

/** Structured persona for AI Shadow; JSONB in DB for flexibility as prompts evolve. */
export interface PersonaContext {
  bio?: string;
  age?: number;
  location?: string;
  facts?: string[];
  topics?: string[];
  interests?: string[];
  [key: string]: unknown;
}

export interface MatchRow {
  id: string;
  user_id: string;
  target_id: string;
  status: MatchStatus;
  created_at: string;
}

export interface MatchFeedbackRow {
  id: string;
  match_id: string;
  reason: string;
  details: string | null;
  created_at: string;
}

export interface NotificationRow {
  id: string;
  user_id: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface LuxandSimilarityResponse {
  status?: string;
  similarity?: number;
  score?: number;
  confidence?: number;
  probability?: number;
  error?: string;
  message?: string;
  [key: string]: unknown;
}

export interface VerificationApiResponse {
  ok: boolean;
  similarityScore: number;
  raw?: LuxandSimilarityResponse;
  error?: string;
  rateLimited?: boolean;
}

export type ShadowChatRole = "user" | "assistant" | "system";

export interface ShadowMessage {
  id: string;
  role: ShadowChatRole;
  content: string;
  isUnanswered?: boolean;
  topic?: string;
}

export interface ShadowLlmAnswerPayload {
  type: "answer";
  reply: string;
}

export interface ShadowLlmKnowledgeGapPayload {
  type: "knowledge_gap";
  topic: string;
  suggestedPromptForUser: string;
}

export type ShadowLlmStructuredResponse =
  | ShadowLlmAnswerPayload
  | ShadowLlmKnowledgeGapPayload;

export interface ShadowChatApiResponse {
  ok: boolean;
  payload?: ShadowLlmStructuredResponse;
  error?: string;
  rateLimited?: boolean;
  /** When true, knowledge-gap DB rows were written server-side (service role); client should not insert again. */
  knowledgeGapPersisted?: boolean;
}

export type KnowledgeGapTrigger = "KNOWLEDGE_GAP";
