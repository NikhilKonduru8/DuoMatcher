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
 * Persists a mindful pass as training-adjacent data: rejected `matches` row, `match_feedback` reason
 * (RLHF-style supervised label), `preference_logs` before/after weights, and updated `algorithm_weights`.
 * Business: Duo’s demo promises “your drop learns”; this is the write-path that makes that true—reason
 * tags nudge interpretable pillars so we can later fine-tune rankers from logged human judgments, not
 * only from implicit skips.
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
