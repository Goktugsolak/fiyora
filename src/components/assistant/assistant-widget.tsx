"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { BotIcon, ExpandIcon, SendIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { AssistantTranscript } from "./assistant-transcript";
import { MAX_LENGTH, useAssistantChat } from "./use-assistant-chat";

const PRODUCT_PATH = /^\/products\/([a-z0-9-]+)\/?$/;
const SITE_EXAMPLES = ["siteExample1", "siteExample2", "siteExample3"] as const;

/**
 * Floating assistant (bottom right) on every store page except /assistant. Opened on a product page,
 * it asks about that product right away; the conversation then continues with that product as
 * context. Moving to another product starts a new conversation on the next open.
 */
export function AssistantWidget() {
  const t = useTranslations("assistant.widget");
  const tAssistant = useTranslations("assistant");
  const pathname = usePathname();
  const productSlug = PRODUCT_PATH.exec(pathname)?.[1];
  const [open, setOpen] = useState(false);
  // Kept mounted while the close animation plays.
  const [mounted, setMounted] = useState(false);
  const [opened, setOpened] = useState(false);
  const [input, setInput] = useState("");
  // Product the current conversation is about (null: general site conversation).
  const [contextSlug, setContextSlug] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const scrollToEnd = useCallback(
    () =>
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
      }),
    [],
  );
  const { turns, busy, send, reset } = useAssistantChat({ onSettled: scrollToEnd });

  const close = useCallback(() => {
    setOpen(false);
    // Without motion there is no animationend to wait for.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setMounted(false);
    triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  if (pathname === "/assistant") return null;

  const ask = (text: string) => {
    if (busy || !text.trim()) return;
    setInput("");
    void send(text, { productSlug: contextSlug ?? undefined });
    scrollToEnd();
  };

  const toggle = () => {
    if (open) return close();
    setOpen(true);
    setMounted(true);
    setOpened(true);
    // On a product page, a new product starts a fresh conversation about it.
    if (productSlug && productSlug !== contextSlug) {
      reset();
      setContextSlug(productSlug);
      void send(t("productQuestion"), { productSlug });
    } else if (!productSlug && contextSlug && turns.length === 0) {
      setContextSlug(null);
    }
  };

  return (
    <>
      {mounted ? (
        <section
          role="dialog"
          aria-modal="false"
          aria-labelledby="assistant-widget-title"
          data-state={open ? "open" : "closed"}
          onAnimationEnd={(e) => {
            if (e.target === e.currentTarget && !open) setMounted(false);
          }}
          className={cn(
            "fixed right-4 bottom-20 z-50 flex h-[min(36rem,calc(100dvh-7rem))] w-[min(26rem,calc(100vw-2rem))] origin-bottom-right flex-col overflow-hidden rounded-2xl border bg-background shadow-raised",
            "data-[state=open]:animate-in data-[state=open]:duration-300 data-[state=open]:ease-out data-[state=open]:fade-in-0 data-[state=open]:zoom-in-90 data-[state=open]:slide-in-from-bottom-4",
            "data-[state=closed]:animate-out data-[state=closed]:duration-200 data-[state=closed]:ease-in data-[state=closed]:fade-out-0 data-[state=closed]:fill-mode-forwards data-[state=closed]:zoom-out-95 data-[state=closed]:slide-out-to-bottom-2",
            "motion-reduce:animate-none",
          )}
        >
          <header className="flex items-center gap-2 border-b bg-primary px-4 py-3 text-primary-foreground">
            <BotIcon className="size-5 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <h2 id="assistant-widget-title" className="text-sm font-semibold">
                {t("title")}
              </h2>
              <p className="truncate text-xs opacity-85">
                {contextSlug ? t("productContext") : t("subtitle")}
              </p>
            </div>
            <Button
              asChild
              variant="ghost"
              size="icon-sm"
              className="text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
            >
              <Link href="/assistant" aria-label={t("fullPage")} title={t("fullPage")} onClick={close}>
                <ExpandIcon aria-hidden="true" />
              </Link>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
              aria-label={t("close")}
              onClick={close}
            >
              <XIcon aria-hidden="true" />
            </Button>
          </header>

          <div ref={scrollRef} className="flex-1 overflow-y-auto bg-surface p-3">
            {turns.length === 0 ? (
              <div className="grid gap-3 rounded-xl border bg-card p-3 shadow-card">
                <p className="text-sm">{t("welcome")}</p>
                <div className="flex flex-wrap gap-2">
                  {SITE_EXAMPLES.map((k) => (
                    <Button key={k} variant="outline" size="sm" onClick={() => ask(t(k))} disabled={busy}>
                      {t(k)}
                    </Button>
                  ))}
                </div>
              </div>
            ) : (
              <AssistantTranscript turns={turns} compact />
            )}
          </div>

          <form
            className="flex items-end gap-2 border-t bg-background p-2"
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
          >
            <label htmlFor="assistant-widget-input" className="sr-only">
              {tAssistant("inputLabel")}
            </label>
            <Textarea
              ref={inputRef}
              id="assistant-widget-input"
              rows={1}
              maxLength={MAX_LENGTH}
              value={input}
              placeholder={contextSlug ? t("productPlaceholder") : t("placeholder")}
              className="max-h-28 min-h-0 resize-none border-0 shadow-none focus-visible:ring-0"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  ask(input);
                }
              }}
            />
            <Button
              type="submit"
              size="icon"
              disabled={busy || !input.trim()}
              aria-label={tAssistant("send")}
            >
              <SendIcon aria-hidden="true" />
            </Button>
          </form>
        </section>
      ) : null}

      <Button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={open ? t("close") : productSlug ? t("openProduct") : t("open")}
        title={open ? t("close") : productSlug ? t("openProduct") : t("open")}
        className="fixed right-4 bottom-4 z-50 size-14 rounded-full shadow-raised transition-transform duration-200 hover:scale-105 active:scale-95 motion-reduce:transition-none"
      >
        {/* Soft pulse until the assistant is opened for the first time. */}
        {!opened ? (
          <span
            className="absolute inset-0 animate-ping rounded-full bg-primary/40 [animation-iteration-count:3] motion-reduce:hidden"
            aria-hidden="true"
          />
        ) : null}
        <span className="relative size-6" aria-hidden="true">
          <BotIcon
            className={cn(
              "absolute inset-0 size-6 transition-all duration-300 motion-reduce:transition-none",
              open ? "scale-0 rotate-90 opacity-0" : "scale-100 rotate-0 opacity-100",
            )}
          />
          <XIcon
            className={cn(
              "absolute inset-0 size-6 transition-all duration-300 motion-reduce:transition-none",
              open ? "scale-100 rotate-0 opacity-100" : "scale-0 -rotate-90 opacity-0",
            )}
          />
        </span>
      </Button>
    </>
  );
}
