"use client";

import { useTranslations } from "next-intl";

/**
 * Translates a dynamic message key (e.g. "validation.required" from a Zod schema, or
 * "errors.lastAdmin" from a server action). Unknown keys fall back to a generic message.
 */
export function useTranslateKey() {
  const t = useTranslations();
  return (key: string | undefined, fallback = "errors.internal"): string => {
    const k = key && t.has(key as never) ? key : fallback;
    return t(k as never);
  };
}
