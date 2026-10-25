"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { BotIcon, SendIcon, SparklesIcon, UserIcon } from "lucide-react";
import { ProductCard } from "@/components/shop/product-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatMoney } from "@/lib/money";
import type { AssistantEvent } from "@/server/ai/assistant";
import type { Understood } from "@/server/normalization/query";
import type { SearchResultCard } from "@/server/services/search";

type Notice = { messageKey: string; values?: Record<string, string | number> };
type Turn =
  | { role: "user"; text: string }
  | {
      role: "assistant";
      text: string;
      mode: "ai" | "rules" | null;
      understood: Understood[];
      searchHref: string | null;
      products: SearchResultCard[];
      notices: Notice[];
      pending: boolean;
    };

const MAX_LENGTH = 2000;
const EXAMPLES = ["example1", "example2", "example3", "example4"] as const;

export function AssistantChat() {
  const t = useTranslations("assistant");
  const tSort = useTranslations("shop.search.sort");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const translateNotice = (n: Notice) => {
    // Keys come from the server event stream; unknown keys fall back to the generic message.
    const key = n.messageKey.replace(/^assistant\./, "");
    return t.has(key as Parameters<typeof t>[0])
      ? t(key as Parameters<typeof t>[0], n.values)
      : t("errors.internal");
  };

  const chip = (u: Understood) => {
    switch (u.kind) {
      case "category":
      case "brand":
        return u.label;
      case "price":
        return [
          u.min ? t("chips.min", { price: formatMoney(u.min) }) : null,
          u.max ? t("chips.max", { price: formatMoney(u.max) }) : null,
        ]
          .filter(Boolean)
          .join(" · ");
      case "attribute":
        return `${u.label}: ${u.display}`;
      case "sort":
        return tSort(u.sort);
      case "text":
        return t("chips.text", { text: u.text });
    }
  };

  async function send(text: string) {
    const question = text.trim().slice(0, MAX_LENGTH);
    if (!question || busy) return;
    const history = turns
      .map((tn) => ({ role: tn.role, content: tn.text }))
      .filter((m) => m.content.trim())
      .slice(-10);
    const next: Turn[] = [
      ...turns,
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
    ];
    setTurns(next);
    setInput("");
    setBusy(true);

    const update = (fn: (a: Extract<Turn, { role: "assistant" }>) => void) =>
      setTurns((prev) => {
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
        body: JSON.stringify({ messages: [...history, { role: "user", content: question }] }),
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
      setBusy(false);
      requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }));
    }
  }

  return (
    <div className="grid gap-6">
      {turns.length === 0 ? (
        <div className="rounded-xl border bg-card p-4 shadow-card">
          <p className="text-sm font-medium">{t("examplesTitle")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {EXAMPLES.map((k) => (
              <Button key={k} variant="outline" size="sm" onClick={() => send(t(k))} disabled={busy}>
                {t(k)}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      <ol className="grid gap-4" aria-live="polite">
        {turns.map((turn, i) =>
          turn.role === "user" ? (
            <li key={i} className="flex justify-end gap-2">
              <p className="max-w-[85%] rounded-xl bg-primary px-4 py-2 text-sm whitespace-pre-wrap text-primary-foreground">
                {turn.text}
              </p>
              <UserIcon className="mt-2 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </li>
          ) : (
            <li key={i} className="flex gap-2">
              <BotIcon className="mt-2 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="grid min-w-0 flex-1 gap-3 rounded-xl border bg-card p-4 shadow-card">
                {turn.mode ? (
                  <Badge variant={turn.mode === "ai" ? "info" : "secondary"} className="w-fit">
                    {turn.mode === "ai" ? <SparklesIcon aria-hidden="true" /> : null}
                    {t(turn.mode === "ai" ? "modeAi" : "modeRules")}
                  </Badge>
                ) : null}
                {turn.text ? (
                  <p className="text-sm leading-relaxed whitespace-pre-wrap">{turn.text}</p>
                ) : null}
                {turn.understood.length > 0 ? (
                  <div className="grid gap-1.5">
                    <p className="text-xs font-medium text-muted-foreground">{t("understood")}</p>
                    <ul className="flex flex-wrap gap-1.5">
                      {turn.understood.map((u, j) => (
                        <li key={j}>
                          <Badge variant="outline">{chip(u)}</Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {turn.notices.map((n, j) => (
                  <p key={j} className="text-sm text-muted-foreground">
                    {translateNotice(n)}
                  </p>
                ))}
                {turn.products.length > 0 ? (
                  <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    {turn.products.map((p) => (
                      <li key={p.slug}>
                        <ProductCard product={p} />
                      </li>
                    ))}
                  </ul>
                ) : null}
                {turn.searchHref ? (
                  <Button variant="link" asChild className="w-fit px-0">
                    <Link href={turn.searchHref}>{t("openInSearch")}</Link>
                  </Button>
                ) : null}
                {turn.pending ? <p className="text-sm text-muted-foreground">{t("thinking")}</p> : null}
              </div>
            </li>
          ),
        )}
      </ol>
      <div ref={endRef} />

      <form
        className="sticky bottom-4 flex items-end gap-2 rounded-xl border bg-background p-2 shadow-card"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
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
              void send(input);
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
