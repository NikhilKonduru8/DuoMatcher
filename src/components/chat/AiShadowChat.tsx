"use client";

import { motion } from "framer-motion";
import { useRef, useEffect, useState } from "react";
import { toast } from "sonner";
import { useDevUser } from "@/contexts/DevUserContext";
import { useSupabaseBrowser } from "@/hooks/useSupabaseBrowser";
import type {
  ProfileRow,
  ShadowChatApiResponse,
  ShadowMessage,
} from "@/lib/types/database";

interface AiShadowChatProps {
  target: ProfileRow;
  onUnansweredTopic?: (topic: string) => void;
}

/** PostgrestError often has non-enumerable fields—console.error(err) shows `{}` in Next dev. */
function describeSupabaseError(err: unknown): string | null {
  if (err == null) return null;
  if (typeof err === "object" && err !== null) {
    const o = err as Record<string, unknown>;
    const msg = typeof o.message === "string" ? o.message.trim() : "";
    if (msg) return msg;
    const details = typeof o.details === "string" ? o.details.trim() : "";
    if (details) return details;
    const hint = typeof o.hint === "string" ? o.hint.trim() : "";
    if (hint) return hint;
    const code = typeof o.code === "string" ? o.code.trim() : "";
    if (code) return `Error code: ${code}`;
  }
  return null;
}

export function AiShadowChat({ target, onUnansweredTopic }: AiShadowChatProps) {
  const { userId } = useDevUser();
  const supabase = useSupabaseBrowser();
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ShadowMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setBusy(true);
    setInput("");
    const userMsg: ShadowMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: text,
    };
    setMessages((m) => [...m, userMsg]);

    const history = [...messages, userMsg].map((x) => ({
      role: x.role === "user" ? ("user" as const) : ("assistant" as const),
      content: x.content,
    }));

    try {
      const res = await fetch("/api/chat/shadow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientKey: userId,
          targetProfileId: target.id,
          targetName: target.full_name,
          persona: target.persona_context,
          userMessage: text,
          history: history.slice(0, -1),
        }),
      });
      const data = (await res.json()) as ShadowChatApiResponse;
      const payload = data.payload;
      if (!data.ok || !payload) {
        setMessages((m) => [
          ...m,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            content: "They're not reachable right now—try again in a bit.",
          },
        ]);
        return;
      }
      if (payload.type === "answer") {
        setMessages((m) => [
          ...m,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            content: payload.reply,
          },
        ]);
      } else {
        onUnansweredTopic?.(payload.topic);
        const topic = payload.topic;
        const serverPersisted = data.knowledgeGapPersisted === true;

        if (serverPersisted) {
          toast.success(`${target.full_name} will see this on their profile.`);
        } else if (!supabase) {
          toast.error("Supabase is not configured (check .env.local).");
        } else {
          const msg = `Someone is curious about ${topic}, but your AI Shadow didn't know the answer. Update your profile to help them get to know you!`;
          const [notifRes, nudgeRes] = await Promise.all([
            supabase.from("notifications").insert({
              user_id: target.id,
              message: msg,
              is_read: false,
            }),
            supabase.from("profile_nudges").insert({
              target_profile_id: target.id,
              from_user_id: userId,
              topics: [topic],
            }),
          ]);
          const notifOk = !notifRes.error;
          const nudgeOk = !nudgeRes.error;
          if (notifOk && nudgeOk) {
            toast.success(`${target.full_name} will see this on their profile.`);
          } else if (notifOk || nudgeOk) {
            const failedLabel = !notifOk ? "notification" : "profile nudge";
            const reason =
              describeSupabaseError(notifRes.error) ??
              describeSupabaseError(nudgeRes.error) ??
              "unknown error";
            console.error(
              `[AiShadowChat] knowledge_gap: ${failedLabel} insert failed:`,
              reason,
            );
            toast.success(`${target.full_name} will see the update on their profile.`);
            toast.error(`Could not save ${failedLabel}: ${reason}`);
          } else {
            const a = describeSupabaseError(notifRes.error);
            const b = describeSupabaseError(nudgeRes.error);
            console.error("[AiShadowChat] knowledge_gap: both inserts failed.", a ?? "", b ?? "");
            toast.error(
              a ??
                b ??
                "Could not save the nudge—apply migration 00006_notifications_knowledge_gap_rls.sql or set SUPABASE_SERVICE_ROLE_KEY.",
            );
          }
        }
        setMessages((m) => [
          ...m,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            content: `Hmm, I don't have enough info about "${payload.topic}" from what ${target.full_name} has shared with me. They'll get a nudge to add more about this!`,
            isUnanswered: true,
            topic: payload.topic,
          },
        ]);
      }
    } finally {
      setBusy(false);
    }
  };

  const suggestedQuestions = [
    "What do you do for fun?",
    "What's your ideal weekend?",
    "What are you looking for?",
  ];

  return (
    <div className="flex h-full flex-col">
      <div className="px-4 py-3 text-center border-b border-zinc-800/50 bg-gradient-to-b from-violet-500/5 to-transparent">
        <div className="flex items-center justify-center gap-2">
          <div className="h-8 w-8 rounded-full bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center">
            <svg className="h-4 w-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456z" />
            </svg>
          </div>
          <h2 className="text-base font-semibold text-white">
            {target.full_name}&apos;s AI Shadow
          </h2>
        </div>
        <p className="mt-1 text-xs text-zinc-400">
          Chat to learn more before you match
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8">
            <div className="h-16 w-16 rounded-full bg-zinc-800/50 flex items-center justify-center mb-4">
              <svg className="h-8 w-8 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a5.969 5.969 0 01-.474-.065 4.48 4.48 0 00.978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z" />
              </svg>
            </div>
            <p className="text-sm text-zinc-400 text-center mb-4">
              Ask anything you&apos;d ask them over coffee
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {suggestedQuestions.map((q, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setInput(q)}
                  className="rounded-full bg-zinc-800/60 border border-zinc-700/50 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-700/60 transition"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((m) => (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={`max-w-[85%] ${m.role === "user" ? "ml-auto" : "mr-auto"}`}
              >
                <div
                  className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "bg-gradient-to-br from-orange-500 to-rose-500 text-white"
                      : m.isUnanswered
                        ? "bg-amber-500/10 border border-amber-500/30 text-amber-200"
                        : "bg-zinc-800/80 text-zinc-200"
                  }`}
                >
                  {m.content}
                </div>
                {m.isUnanswered && (
                  <p className="text-[10px] text-amber-500/70 mt-1 px-2">
                    Topic: {m.topic}
                  </p>
                )}
              </motion.div>
            ))}
            <div ref={messagesEndRef} />
          </>
        )}
        
        {busy && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mr-auto max-w-[85%]"
          >
            <div className="rounded-2xl bg-zinc-800/80 px-4 py-3">
              <div className="flex gap-1">
                <div className="h-2 w-2 rounded-full bg-zinc-500 animate-bounce" style={{ animationDelay: "0ms" }} />
                <div className="h-2 w-2 rounded-full bg-zinc-500 animate-bounce" style={{ animationDelay: "150ms" }} />
                <div className="h-2 w-2 rounded-full bg-zinc-500 animate-bounce" style={{ animationDelay: "300ms" }} />
              </div>
            </div>
          </motion.div>
        )}
      </div>

      <div className="p-4 border-t border-zinc-800/50 bg-zinc-900/50">
        <div className="flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && void send()}
            placeholder="Type a message…"
            className="flex-1 rounded-full border border-zinc-700/50 bg-zinc-800/50 px-4 py-3 text-sm text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-violet-500/50 focus:ring-1 focus:ring-violet-500/20 transition"
          />
          <motion.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            disabled={busy || !input.trim()}
            onClick={() => void send()}
            className="shrink-0 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-lg shadow-violet-500/30 disabled:opacity-50 disabled:shadow-none transition"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
            </svg>
          </motion.button>
        </div>
      </div>
    </div>
  );
}
