"use client";

import { useSyncExternalStore } from "react";

// Comparison list in localStorage (ADR-009): variant ids only, max MAX_COMPARE. Storage may be
// unavailable (private mode, blocked site data) — every access is guarded and the UI still works
// through the /compare?ids=… URL.

import { MAX_COMPARE } from "@/lib/compare";

export { MAX_COMPARE };
const KEY = "smartmarket.compare";
const EVENT = "smartmarket:compare";
const EMPTY: string[] = [];

let cache: { raw: string | null; ids: string[] } = { raw: null, ids: EMPTY };

function read(): string[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return EMPTY;
  }
  if (raw === cache.raw) return cache.ids;
  let ids: string[] = EMPTY;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      ids = parsed.filter((v): v is string => typeof v === "string" && v.length <= 64).slice(0, MAX_COMPARE);
    }
  } catch {
    ids = EMPTY;
  }
  cache = { raw, ids };
  return ids;
}

export function setCompareIds(ids: readonly string[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify([...new Set(ids)].slice(0, MAX_COMPARE)));
  } catch {
    // Storage unavailable: the URL still carries the list.
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(callback: () => void) {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

/** Current list; empty during SSR/hydration so server and client markup match. */
export function useCompareIds(): string[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function compareHref(ids: readonly string[]) {
  return ids.length ? `/compare?ids=${ids.map(encodeURIComponent).join(",")}` : "/compare";
}
