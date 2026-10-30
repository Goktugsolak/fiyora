"use client";

import { useCallback, useRef, useState } from "react";
import type { AssistantEvent } from "@/server/ai/assistant";
import type { Understood } from "@/server/normalization/query";
import type { SearchResultCard } from "@/server/services/search";

// Conversation state + NDJSON streaming for /api/assistant, shared by the assistant page and the
// floating widget. Conversations live only in memory (nothing is stored on the server).

export type Notice = { messageKey: string; values?: Record<string, string | number> };
export type AssistantTurn = {
  role: "assistant";
  text: string;
  mode: "ai" | "rules" | null;
  understood: Understood[];
  searchHref: string | null;
  products: SearchResultCard[];
  notices: Notice[];
  pending: boolean;
};
export type Turn = { role: "user"; text: string } | AssistantTurn;

export const MAX_LENGTH = 2000;

export function useAssistantChat({ onSettled }: { onSettled?: () => void } = {}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  // Mirrors `turns` for building the request history without stale closures.
  const turnsRef = useRef<Turn[]>([]);
  const busyRef = useRef(false);

  const commit = useCallback((next: Turn[] | ((prev: Turn[]) => Turn[])) => {
    setTurns((prev) => {
      const value = typeof next === "function" ? next(prev) : next;
      turnsRef.current = value;
      return value;
    });
  }, []);

  const reset = useCallback(() => commit([]), [commit]);

  const send = useCallback(
    async (text: string, opts: { productSlug?: string } = {}) => {
      const question = text.trim().slice(0, MAX_LENGTH);
      if (!question || busyRef.current) return;
      const history = turnsRef.current
        .map((tn) => ({ role: tn.role, content: tn.text }))
        .filter((m) => m.content.trim())
        .slice(-10);
      commit((prev) => [
        ...prev,
        { role: "user", text: question },
        {
          role: "assistant",
          text: "",
          mode: null,
          understood: [],
          searchHref: null,
          products: [],
          notices: [],
          pending: true,
        },
      ]);
      busyRef.current = true;
      setBusy(true);

      const update = (fn: (a: AssistantTurn) => void) =>
        commit((prev) => {
          const copy = [...prev];
          const last = copy.at(-1);
          if (last?.role !== "assistant") return prev;
          const a = { ...last, notices: [...last.notices], products: [...last.products] };
          fn(a);
          copy[copy.length - 1] = a;
          return copy;
        });

      try {
        const res = await fetch("/api/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: [...history, { role: "user", content: question }],
            ...(opts.productSlug ? { productSlug: opts.productSlug } : {}),
          }),
        });
        if (!res.ok || !res.body) {
          const key = res.status === 429 ? "errors.rateLimited" : "errors.internal";
          update((a) => a.notices.push({ messageKey: key }));
          return;
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.trim()) continue;
            const e = JSON.parse(line) as AssistantEvent;
            update((a) => {
              switch (e.type) {
                case "mode":
                  a.mode = e.mode;
                  break;
                case "text_delta":
                  a.text += e.delta;
                  break;
                case "text":
                  a.text = e.text;
                  break;
                case "understood":
                  a.understood = e.items;
                  a.searchHref = e.searchHref;
                  break;
                case "products":
                  a.products = e.items;
                  break;
                case "notice":
                  a.notices.push({ messageKey: e.messageKey, values: e.values });
                  break;
                case "done":
                  a.pending = false;
                  break;
              }
            });
          }
        }
      } catch {
        update((a) => a.notices.push({ messageKey: "errors.internal" }));
      } finally {
        update((a) => {
          a.pending = false;
        });
        busyRef.current = false;
        setBusy(false);
        onSettled?.();
      }
    },
    [commit, onSettled],
  );

  return { turns, busy, send, reset };
}
