// "Did you mean" for catalog search: corrects folded query tokens to the closest catalog word.
// Pure and deterministic; the lexicon (folded word → product count) is built by the search service.

/** Optimal string alignment distance: Levenshtein plus adjacent transpositions ("tabelt" → "tablet"). */
export function osaDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, (_, i) =>
    Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, d[i - 2]![j - 2]! + 1);
      }
      d[i]![j] = v;
    }
  }
  return d[a.length]![b.length]!;
}

/** Tokens shorter than this, or containing digits ("16", "s23"), are never corrected. */
const MIN_CORRECTABLE = 3;

function maxDistance(token: string): number {
  return token.length <= 4 ? 1 : 2;
}

function bestCandidate(token: string, lexicon: ReadonlyMap<string, number>): string | null {
  const limit = maxDistance(token);
  let best: { word: string; dist: number; lenDiff: number; freq: number } | null = null;
  for (const [word, freq] of lexicon) {
    if (Math.abs(word.length - token.length) > limit + 3) continue;
    // A typo in the first letters of a longer word ("vitamn" ~ "vitamini") is matched on the prefix too.
    const dist = Math.min(
      osaDistance(token, word),
      word.length > token.length ? osaDistance(token, word.slice(0, token.length)) : Infinity,
    );
    if (dist > limit) continue;
    const lenDiff = Math.abs(word.length - token.length);
    if (
      !best ||
      dist < best.dist ||
      (dist === best.dist && lenDiff < best.lenDiff) ||
      (dist === best.dist && lenDiff === best.lenDiff && freq > best.freq)
    ) {
      best = { word, dist, lenDiff, freq };
    }
  }
  return best?.word ?? null;
}

/**
 * Returns the corrected tokens, or null when nothing needed (or could get) a correction. A token is
 * kept when some catalog word starts with it, because the prefix search already matches it.
 */
export function correctTokens(
  tokens: readonly string[],
  lexicon: ReadonlyMap<string, number>,
): string[] | null {
  const words = [...lexicon.keys()];
  let changed = false;
  const out = tokens.map((token) => {
    if (token.length < MIN_CORRECTABLE || /\d/.test(token)) return token;
    if (words.some((w) => w.startsWith(token))) return token;
    const candidate = bestCandidate(token, lexicon);
    if (!candidate) return token;
    changed = true;
    return candidate;
  });
  return changed ? out : null;
}
