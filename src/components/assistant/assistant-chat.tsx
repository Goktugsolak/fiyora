"use client";

import { useCallback, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { SendIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AssistantTranscript } from "./assistant-transcript";
import { MAX_LENGTH, useAssistantChat } from "./use-assistant-chat";

const EXAMPLES = ["example1", "example2", "example3", "example4"] as const;

/** Full-page assistant (/assistant). */
export function AssistantChat() {
  const t = useTranslations("assistant");
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const scrollToEnd = useCallback(
    () => requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" })),
    [],
  );
  const { turns, busy, send } = useAssistantChat({ onSettled: scrollToEnd });

  const submit = (text: string) => {
    if (busy || !text.trim()) return;
    setInput("");
    void send(text);
  };

  return (
    <div className="grid gap-6">
      {turns.length === 0 ? (
        <div className="rounded-xl border bg-card p-4 shadow-card">
          <p className="text-sm font-medium">{t("examplesTitle")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {EXAMPLES.map((k) => (
              <Button key={k} variant="outline" size="sm" onClick={() => submit(t(k))} disabled={busy}>
                {t(k)}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      <AssistantTranscript turns={turns} />
      <div ref={endRef} />

      <form
        className="sticky bottom-4 flex items-end gap-2 rounded-xl border bg-background p-2 shadow-card"
        onSubmit={(e) => {
          e.preventDefault();
          submit(input);
        }}
      >
        <label htmlFor="assistant-input" className="sr-only">
          {t("inputLabel")}
        </label>
        <Textarea
          id="assistant-input"
          rows={2}
          maxLength={MAX_LENGTH}
          value={input}
          placeholder={t("placeholder")}
          className="min-h-0 resize-none border-0 shadow-none focus-visible:ring-0"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit(input);
            }
          }}
        />
        <Button type="submit" size="icon" disabled={busy || !input.trim()} aria-label={t("send")}>
          <SendIcon aria-hidden="true" />
        </Button>
      </form>
    </div>
  );
}
