"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { isOtherDemoPersona } from "@/lib/constants";
import { useDevUser } from "@/contexts/DevUserContext";
import { useSupabaseBrowser } from "@/hooks/useSupabaseBrowser";
import { parseAlgorithmWeights } from "@/lib/algo";
import { oppositeGender } from "@/lib/demoGender";
import { rankDropProfiles } from "@/lib/dropRanking";
import { processFeedback } from "@/lib/preferenceFeedback";
import type { ProfileRow, Gender } from "@/lib/types/database";

const CALIBRATING_MS = 1000;
const PASS_SQUASH_MS = 280;
const DROP_SIZE = 3;

/**
 * Weekly Drop stack: ranked candidates, session bookkeeping, pass/likes, and RLHF-style pass feedback.
 * Business: surfaces a small batch so users make concrete accept/reject decisions; rejects flow through
 * `processFeedback` so reason tags become supervised signals (`match_feedback`, `preference_logs`) that
 * nudge the demo’s algorithm weights—mirroring how production would collect human preference for ranking.
 */
export function useDiscovery({
  viewerGender,
  viewerProfile,
}: {
  viewerGender: Gender;
  viewerProfile: ProfileRow | null;
}) {
  const { userId, switchVersion } = useDevUser();
  const supabase = useSupabaseBrowser();
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [allOppositeGender, setAllOppositeGender] = useState<ProfileRow[]>([]);
  const [sessionSeenIds, setSessionSeenIds] = useState<string[]>([]);
  const weightsRef = useRef(parseAlgorithmWeights(viewerProfile?.algorithm_weights));
  const viewerRef = useRef(viewerProfile);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [modal, setModal] = useState<{ open: boolean; target: ProfileRow | null }>({
    open: false,
    target: null,
  });
  const [loaded, setLoaded] = useState(false);
  const [passSquash, setPassSquash] = useState(false);
  const [calibrating, setCalibrating] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [, startTransition] = useTransition();

  useEffect(() => {
    weightsRef.current = parseAlgorithmWeights(viewerProfile?.algorithm_weights);
    viewerRef.current = viewerProfile;
  }, [viewerProfile?.algorithm_weights, viewerProfile]);

  /**
   * Fetches opposite-gender profiles, excludes prior matches and demo persona pairs, ranks by live weights.
   * Business: “fresh” weekly surface area is simulated by `last_drop_at` ordering plus ranking so the
   * user always sees personas aligned to their current pillar weights, not a static SQL sort.
   */
  const load = useCallback(async () => {
    if (!supabase) {
      setLoaded(false);
      return;
    }

    const targetGender = oppositeGender(viewerGender);

    const { data: existingMatches } = await supabase
      .from("matches")
      .select("target_id")
      .eq("user_id", userId);

    const matchedIds = (existingMatches ?? []).map((m) => m.target_id);

    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("gender", targetGender)
      .neq("id", userId)
      .order("last_drop_at", { ascending: true });

    if (error) {
      startTransition(() => {
        setProfiles([]);
        setAllOppositeGender([]);
        setLoaded(true);
      });
      return;
    }

    const rawList = data as ProfileRow[];
    const eligible = rawList.filter(
      (p) =>
        (p.gender as Gender | null | undefined) === targetGender &&
        p.id !== userId &&
        !isOtherDemoPersona(userId, p.id),
    );

    weightsRef.current = parseAlgorithmWeights(viewerRef.current?.algorithm_weights);
    const rankedAll = rankDropProfiles(
      viewerRef.current,
      eligible,
      weightsRef.current,
    );
    setAllOppositeGender(rankedAll);

    const available = rankedAll.filter((p) => !matchedIds.includes(p.id));
    const slice = available.slice(0, DROP_SIZE);

    startTransition(() => {
      setProfiles(slice);
      setSessionSeenIds([]);
      setCurrentIndex(0);
      setLoaded(true);
    });
  }, [supabase, userId, startTransition, viewerGender]);

  /**
   * Builds a new batch excluding already-seen cards in-session (unless the pool is exhausted).
   * Business: lets reviewers iterate many passes in one demo session while still showing that ranking
   * reacts to updated weights after feedback—not a single frozen trio.
   */
  const regenerateDrop = useCallback(async () => {
    if (!supabase || allOppositeGender.length === 0) return;

    setRegenerating(true);

    const { data: existingMatches } = await supabase
      .from("matches")
      .select("target_id")
      .eq("user_id", userId);

    const matchedIds = (existingMatches ?? []).map((m) => m.target_id);

    const targetGender = oppositeGender(viewerGender);
    const mergedSeen = new Set([
      ...sessionSeenIds,
      ...profiles.map((p) => p.id),
    ]);

    weightsRef.current = parseAlgorithmWeights(viewerRef.current?.algorithm_weights);
    const ranked = rankDropProfiles(
      viewerRef.current,
      allOppositeGender.filter(
        (p) => (p.gender as Gender | null | undefined) === targetGender,
      ),
      weightsRef.current,
    );

    let nextPool = ranked.filter(
      (p) => !matchedIds.includes(p.id) && !mergedSeen.has(p.id),
    );

    let nextSessionSeen = mergedSeen;
    if (nextPool.length < DROP_SIZE) {
      nextPool = ranked.filter((p) => !matchedIds.includes(p.id));
      nextSessionSeen = new Set();
    }

    const newDrop = nextPool.slice(0, DROP_SIZE);

    await new Promise((r) => setTimeout(r, 450));

    startTransition(() => {
      setSessionSeenIds(Array.from(nextSessionSeen));
      setProfiles(newDrop);
      setCurrentIndex(0);
      setRegenerating(false);
    });

    toast.success("Next demo batch ranked using your live algorithm weights.");
  }, [
    supabase,
    userId,
    allOppositeGender,
    sessionSeenIds,
    profiles,
    startTransition,
    viewerGender,
  ]);

  /* eslint-disable react-hooks/set-state-in-effect -- reset stack state then hydrate from Supabase */
  useEffect(() => {
    startTransition(() => {
      setProfiles([]);
      setAllOppositeGender([]);
      setSessionSeenIds([]);
      setCurrentIndex(0);
      setLoaded(false);
      setModal({ open: false, target: null });
      setPassSquash(false);
      setCalibrating(false);
    });
    void load();
  }, [load, switchVersion, startTransition]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const currentProfile = profiles[currentIndex] ?? null;

  /**
   * Brief “calibrating” beat after a like so the UI communicates that downstream weights/ranking may shift.
   * Business: purely experiential in the demo; in prod this might align with async re-rank jobs.
   */
  const advanceAfterPause = useCallback(async () => {
    setCalibrating(true);
    await new Promise((r) => setTimeout(r, CALIBRATING_MS));
    setCalibrating(false);
    setDirection(1);
    setCurrentIndex((i) => i + 1);
  }, []);

  const openPassModal = useCallback(async (target: ProfileRow) => {
    setPassSquash(true);
    await new Promise((r) => setTimeout(r, PASS_SQUASH_MS));
    setModal({ open: true, target });
  }, []);

  const handlePassButton = useCallback(() => {
    if (!currentProfile || calibrating || modal.open) return;
    void openPassModal(currentProfile);
  }, [currentProfile, calibrating, modal.open, openPassModal]);

  /**
   * Records a mutual-interest signal (`matches` liked) without opening the RLHF pass modal.
   * Business: likes are the positive class for future pairing; we persist immediately so the profile
   * leaves the eligible pool and cannot be shown again as “new” in this demo.
   */
  const handleLike = useCallback(async () => {
    if (calibrating || modal.open || !currentProfile || !supabase) return;

    await supabase.from("matches").insert({
      user_id: userId,
      target_id: currentProfile.id,
      status: "liked",
    });

    toast.success(`You liked ${currentProfile.full_name}!`);
    setDirection(1);
    void advanceAfterPause();
  }, [advanceAfterPause, calibrating, modal.open, currentProfile, supabase, userId]);

  const handleModalClose = useCallback(() => {
    setModal({ open: false, target: null });
    setPassSquash(false);
  }, []);

  /**
   * Persists structured pass reasons via `processFeedback` (weights + RLHF tables).
   * Business: explicit reject reasons are weak supervision for ranking—each tag maps to pillar deltas so
   * the product story (“your drop adapts”) stays honest in the demo schema.
   */
  const handleModalSubmit = useCallback(
    async (reasonTag: string, details: string) => {
      if (!supabase || !modal.target) return;
      const target = modal.target;
      const result = await processFeedback(supabase, {
        userId,
        rejectedId: target.id,
        reasonTag,
        details: details || null,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Thanks for the feedback! Your preferences have been updated.");
      setPassSquash(false);
      setModal({ open: false, target: null });
      await advanceAfterPause();
    },
    [advanceAfterPause, modal.target, supabase, userId],
  );

  return {
    supabase,
    loaded,
    profiles,
    currentIndex,
    currentProfile,
    direction,
    modal,
    passSquash,
    calibrating,
    regenerating,
    setDirection,
    handlePassButton,
    handleLike,
    handleModalClose,
    handleModalSubmit,
    regenerateDrop,
  };
}

