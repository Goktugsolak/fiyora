"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { BotIcon, SparklesIcon, UserIcon } from "lucide-react";
import { ProductCard } from "@/components/shop/product-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { Understood } from "@/server/normalization/query";
import type { SearchResultCard } from "@/server/services/search";
import type { Notice, Turn } from "./use-assistant-chat";

/** New messages slide up and fade in (no motion with prefers-reduced-motion). */
const ENTER = "animate-in fade-in-0 slide-in-from-bottom-2 duration-300 ease-out motion-reduce:animate-none";

const DOT_DELAYS = ["[animation-delay:0ms]", "[animation-delay:150ms]", "[animation-delay:300ms]"];

/** "Answer is being prepared": three bouncing dots, the label stays readable for screen readers. */
function TypingDots({ label }: { label: string }) {
  return (
    <p role="status" className="flex h-5 items-center gap-1 text-muted-foreground">
      <span className="sr-only">{label}</span>
      {DOT_DELAYS.map((delay) => (
        <span
          key={delay}
          aria-hidden="true"
          className={cn("size-1.5 animate-bounce rounded-full bg-current motion-reduce:animate-none", delay)}
        />
      ))}
    </p>
  );
}

/** Conversation turns. `compact` is the floating widget layout (narrow panel, small product rows). */
export function AssistantTranscript({ turns, compact = false }: { turns: Turn[]; compact?: boolean }) {
  const t = useTranslations("assistant");
  const tSort = useTranslations("shop.search.sort");

  const translateNotice = (n: Notice) => {
    // Keys come from the server event stream; unknown keys fall back to the generic message.
    const key = n.messageKey.replace(/^assistant\./, "");
    const values =
      n.values && typeof n.values.price === "string" && n.values.price
        ? { ...n.values, price: formatMoney(n.values.price) }
        : n.values;
    return t.has(key as Parameters<typeof t>[0])
      ? t(key as Parameters<typeof t>[0], values)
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

  return (
    <ol className={cn("grid", compact ? "gap-3" : "gap-4")} aria-live="polite">
      {turns.map((turn, i) =>
        turn.role === "user" ? (
          <li key={i} className={cn("flex justify-end gap-2", ENTER)}>
            <p className="max-w-[85%] rounded-xl bg-primary px-4 py-2 text-sm whitespace-pre-wrap text-primary-foreground">
              {turn.text}
            </p>
            {compact ? null : (
              <UserIcon className="mt-2 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            )}
          </li>
        ) : (
          <li key={i} className={cn("flex gap-2", ENTER)}>
            {compact ? null : (
              <BotIcon className="mt-2 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            )}
            <div
              className={cn(
                "grid min-w-0 flex-1 gap-3 rounded-xl border bg-card shadow-card",
                compact ? "p-3" : "p-4",
              )}
            >
              {turn.mode ? (
                <Badge variant={turn.mode === "ai" ? "info" : "secondary"} className="w-fit">
                  {turn.mode === "ai" ? <SparklesIcon aria-hidden="true" /> : null}
                  {t(turn.mode === "ai" ? "modeAi" : "modeRules")}
                </Badge>
              ) : null}
              {turn.text ? <p className="text-sm leading-relaxed whitespace-pre-wrap">{turn.text}</p> : null}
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
                compact ? (
                  <CompactProducts products={turn.products} />
                ) : (
                  <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    {turn.products.map((p) => (
                      <li key={p.slug}>
                        <ProductCard product={p} />
                      </li>
                    ))}
                  </ul>
                )
              ) : null}
              {turn.searchHref ? (
                <Button variant="link" asChild className="w-fit px-0">
                  <Link href={turn.searchHref}>{t("openInSearch")}</Link>
                </Button>
              ) : null}
              {turn.pending ? <TypingDots label={t("thinking")} /> : null}
            </div>
          </li>
        ),
      )}
    </ol>
  );
}

function CompactProducts({ products }: { products: SearchResultCard[] }) {
  const t = useTranslations("assistant.widget");
  return (
    <ul className="grid gap-2">
      {products.map((p) => (
        <li key={p.slug}>
          <Link
            href={`/products/${p.slug}`}
            className="flex items-center gap-3 rounded-lg border bg-background p-2 transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={p.image?.url ?? "/placeholders/product.svg"}
              alt=""
              className="size-12 shrink-0 rounded-md bg-surface object-contain p-1"
            />
            <span className="grid min-w-0 gap-0.5">
              <span className="line-clamp-2 text-sm font-medium">{p.name}</span>
              <span className="text-xs text-muted-foreground">
                {p.minPrice ? t("from", { price: formatMoney(p.minPrice) }) : t("noOffer")}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
