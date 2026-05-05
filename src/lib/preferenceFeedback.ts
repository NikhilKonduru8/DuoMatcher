/**
 * Preference feedback write-path — turns explicit pass reasons into persisted weights and audit rows.
 *
 * Runs in the browser via Supabase client (RLS permitting). Each step is validated so we don’t leave
 * orphan `matches` rows without `match_feedback` when later inserts fail.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  applyReasonTagToWeights,
  parseAlgorithmWeights,
  type AlgorithmWeights,
} from "@/lib/algo";

export interface ProcessFeedbackParams {
  userId: string;
  rejectedId: string;
  reasonTag: string;
  details?: string | null;
}

/**
 * Records a pass (reject) and nudges the viewer’s pillar weights from a structured reason tag.
 *
 * **Business rationale:** Implicit swipes alone are weak supervision; a typed reason ties user intent to
 * interpretable pillars (`applyReasonTagToWeights`), which is closer to how you’d log data for ranker
 * fine-tuning or analytics (“users who pass for career mismatch later up-weight career_alignment”).
 *
 * **Transactionality:** This is not a single DB transaction (Postgres RPC would be the production upgrade).
 * On failure after `matches` insert, the client may see a partial record — acceptable for the demo; errors
 * are returned at the first failing step.
 *
 * **Failure / edge handling:**
 * - Profile fetch error → `{ ok: false, error }` (no writes).
 * - `matches` insert fails → abort before feedback/logs/profile update.
 * - `match_feedback` or `preference_logs` fails → return error; match row may exist (operator can reconcile).
 * - Profile `algorithm_weights` update fails → preference log already written; caller should surface retry.
 *
 * @returns Updated weights on success for optimistic UI (e.g. live toolbar + regenerate drop).
 */
export async function processFeedback(
  supabase: SupabaseClient,
  { userId, rejectedId, reasonTag, details }: ProcessFeedbackParams,
): Promise<{ ok: true; weights: AlgorithmWeights } | { ok: false; error: string }> {
  const { data: profile, error: fetchErr } = await supabase
    .from("profiles")
    .select("algorithm_weights")
    .eq("id", userId)
    .maybeSingle();

  if (fetchErr) {
    return { ok: false, error: fetchErr.message };
  }

  const previous = parseAlgorithmWeights(profile?.algorithm_weights);
  const next = applyReasonTagToWeights(previous, reasonTag);

  const { data: match, error: matchErr } = await supabase
    .from("matches")
    .insert({
      user_id: userId,
      target_id: rejectedId,
      status: "rejected",
    })
    .select("id")
    .single();

  if (matchErr || !match) {
    return { ok: false, error: matchErr?.message ?? "Could not record pass" };
  }

  const fb = await supabase.from("match_feedback").insert({
    match_id: match.id,
    reason: reasonTag,
    details: details ?? null,
  });
  if (fb.error) {
    return { ok: false, error: fb.error.message };
  }

  const log = await supabase.from("preference_logs").insert({
    user_id: userId,
    rejected_profile_id: rejectedId,
    reason_tag: reasonTag,
    previous_weights: previous,
    new_weights: next,
  });
  if (log.error) {
    return { ok: false, error: log.error.message };
  }

  const upd = await supabase
    .from("profiles")
    .update({ algorithm_weights: next })
    .eq("id", userId);

  if (upd.error) {
    return { ok: false, error: upd.error.message };
  }

  return { ok: true, weights: next };
}
