"use client";

import confetti from "canvas-confetti";
import { motion } from "framer-motion";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Webcam from "react-webcam";
import { toast } from "sonner";
import {
  DEMO_USER_A_ID,
  DEMO_USER_B_ID,
  DEMO_USER_C_ID,
  VERIFIED_SIMILARITY_THRESHOLD,
} from "@/lib/constants";
import { useDevUser } from "@/contexts/DevUserContext";
import { useProfileVerificationChannel } from "@/hooks/useProfileVerificationChannel";
import { useSupabaseBrowser } from "@/hooks/useSupabaseBrowser";
import type { ProfileRow, VerificationApiResponse } from "@/lib/types/database";

interface VerificationPortalProps {
  profile: ProfileRow | null;
  onVerified?: () => void;
}

const DEMO_SCAN_MS = 3000;

function isDemoPersonaUser(userId: string): boolean {
  return (
    userId === DEMO_USER_A_ID ||
    userId === DEMO_USER_B_ID ||
    userId === DEMO_USER_C_ID
  );
}

/**
 * Timed mock (no Luxand): Nikhil passes, other demo personas fail.
 * Off by default — set NEXT_PUBLIC_MOCK_FACE_VERIFY=true only for local UI tests without an API key.
 */
function shouldMockDemoFaceVerify(): boolean {
  return (
    typeof process !== "undefined" &&
    process.env.NEXT_PUBLIC_MOCK_FACE_VERIFY === "true"
  );
}

export function VerificationPortal({ profile, onVerified }: VerificationPortalProps) {
  const { userId } = useDevUser();
  const supabase = useSupabaseBrowser();
  const webcamRef = useRef<Webcam | null>(null);
  const [scanning, setScanning] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [localVerified, setLocalVerified] = useState(profile?.is_verified ?? false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [showSkip, setShowSkip] = useState(false);
  const [, startTransition] = useTransition();

  useEffect(() => {
    startTransition(() => {
      setLocalVerified(profile?.is_verified ?? false);
      setFailedAttempts(0);
      setShowSkip(false);
      setStatus(null);
    });
  }, [profile?.id, profile?.is_verified, startTransition]);

  const onRealtimeProfile = useCallback((row: ProfileRow) => {
    setLocalVerified(row.is_verified);
    if (row.is_verified) onVerified?.();
  }, [onVerified]);

  useProfileVerificationChannel(profile?.id === userId ? userId : null, onRealtimeProfile);

  const runScan = async () => {
    if (!profile?.avatar_url || !webcamRef.current) {
      setStatus("We need a profile photo and camera access.");
      return;
    }
    setScanning(true);
    setStatus(null);
    try {
      const shot = webcamRef.current.getScreenshot();
      if (!shot) {
        setStatus("Couldn't read the camera—try again.");
        setShowSkip(true);
        return;
      }

      const demoPersona = isDemoPersonaUser(userId);
      if (demoPersona && shouldMockDemoFaceVerify()) {
        setStatus("Scanning…");
        await new Promise((r) => setTimeout(r, DEMO_SCAN_MS));
        const isNikhil = userId === DEMO_USER_A_ID;
        if (isNikhil) {
          void confetti({
            particleCount: 90,
            spread: 65,
            origin: { y: 0.7 },
            colors: ["#f97316", "#f43f5e", "#ffffff"],
          });
          setStatus("You're verified!");
          if (supabase) {
            const { error } = await supabase
              .from("profiles")
              .update({ is_verified: true })
              .eq("id", userId);
            if (error) console.error(error);
            else {
              setLocalVerified(true);
              onVerified?.();
            }
          }
        } else {
          setStatus(
            "This face doesn't match the profile photo—we can't verify you as this person.",
          );
          setFailedAttempts((f) => f + 1);
          setShowSkip(true);
        }
        return;
      }

      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          captureBase64: shot,
          avatarUrl: profile.avatar_url,
          clientKey: userId,
        }),
      });
      let data: VerificationApiResponse;
      try {
        data = (await res.json()) as VerificationApiResponse;
      } catch {
        setStatus("Something went wrong. Try again in a moment.");
        setFailedAttempts((f) => f + 1);
        setShowSkip(true);
        return;
      }
      if (data.rateLimited) {
        setStatus("Please wait a moment before trying again.");
        return;
      }
      if (!data.ok) {
        setStatus(
          data.error ??
            "We couldn't confirm a match. Try brighter light and face the camera.",
        );
        setFailedAttempts((f) => f + 1);
        setShowSkip(true);
        return;
      }
      if (data.similarityScore >= VERIFIED_SIMILARITY_THRESHOLD) {
        void confetti({
          particleCount: 90,
          spread: 65,
          origin: { y: 0.7 },
          colors: ["#f97316", "#f43f5e", "#ffffff"],
        });
        setStatus("You're verified!");
        if (supabase) {
          const { error } = await supabase
            .from("profiles")
            .update({ is_verified: true })
            .eq("id", userId);
          if (error) console.error(error);
          else {
            setLocalVerified(true);
            onVerified?.();
          }
        }
      } else {
        setStatus("Face doesn't match the profile photo. This ensures you're really you!");
        setFailedAttempts((f) => f + 1);
        if (failedAttempts >= 0) {
          setShowSkip(true);
        }
      }
    } finally {
      setScanning(false);
    }
  };

  const handleSkipForDemo = async () => {
    if (!supabase) return;
    toast.info("Skipping verification for demo purposes...");
    const { error } = await supabase
      .from("profiles")
      .update({ is_verified: true })
      .eq("id", userId);
    if (error) {
      toast.error("Failed to skip verification");
    } else {
      setLocalVerified(true);
      onVerified?.();
    }
  };

  const isSelf = profile?.id === userId;

  if (!profile || !isSelf) {
    return (
      <div className="flex flex-col items-center justify-center px-8 py-12">
        <p className="text-center text-sm text-zinc-500">
          Switch to your own profile to verify.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-6 px-6 py-8">
      <div className="flex items-center gap-4">
        <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full border-2 border-orange-500/30">
          {profile.avatar_url ? (
            <Image
              src={profile.avatar_url}
              alt=""
              fill
              className="object-cover"
              sizes="56px"
            />
          ) : null}
        </div>
        <div className="text-left">
          <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            Your profile photo
          </p>
          <p className="text-sm font-medium text-zinc-200">{profile.full_name}</p>
        </div>
      </div>

      <div
        className={`relative rounded-[2rem] p-[2px] transition-all duration-300 ${
          scanning
            ? "bg-gradient-to-r from-orange-500 to-rose-500 shadow-[0_0_30px_rgba(249,115,22,0.3)]"
            : localVerified
              ? "bg-emerald-500 shadow-[0_0_20px_rgba(16,185,129,0.3)]"
              : "bg-zinc-700"
        }`}
      >
        <div className="overflow-hidden rounded-[1.9rem] bg-zinc-950">
          <div className="verification-scan relative aspect-square w-64">
            <Webcam
              ref={webcamRef}
              audio={false}
              mirrored={false}
              screenshotFormat="image/jpeg"
              className="h-full w-full -scale-x-100 object-cover"
              videoConstraints={{ facingMode: "user", width: 720, height: 720 }}
            />
          </div>
        </div>
      </div>

      <div className="w-full text-center">
        {localVerified ? (
          <div className="flex items-center justify-center gap-2">
            <svg className="h-5 w-5 text-emerald-400" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
            <p className="text-sm font-semibold text-emerald-400">Verified</p>
          </div>
        ) : (
          <p className="text-xs text-zinc-500">Position your face in the frame</p>
        )}
        {status ? (
          <p className={`mt-2 text-sm ${status.includes("verified") || status.includes("Verified") ? "text-emerald-400" : "text-zinc-300"}`}>
            {status}
          </p>
        ) : null}
      </div>

      {!localVerified && (
        <div className="w-full max-w-xs space-y-3">
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            disabled={scanning}
            onClick={() => void runScan()}
            className="w-full rounded-full bg-gradient-to-r from-orange-500 to-rose-500 py-3.5 text-sm font-semibold text-white shadow-lg shadow-orange-500/30 disabled:opacity-50"
          >
            {scanning ? "Scanning…" : "Verify my face"}
          </motion.button>
          
          {showSkip && (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => void handleSkipForDemo()}
              className="w-full rounded-full border border-zinc-700 bg-zinc-800/50 py-3 text-xs font-medium text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-300"
            >
              Skip for demo (verified toggle in ◇ menu)
            </motion.button>
          )}
        </div>
      )}
      
      <p className="max-w-xs text-center text-[10px] text-zinc-600">
        Face verification ensures everyone on Duo is real. Your camera data is never stored.
      </p>
    </div>
  );
}
