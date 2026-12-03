/**
 * Whether a results reply means "nobody has answered yet".
 *
 * Its own tiny module with its own tests, because the last two bugs in this
 * project were both a regex reading a phrase the wrong way round. A false
 * negative here wastes $0.50 an hour; a false positive publishes an article
 * about an empty survey.
 */
export function noResponsesYet(text: string): boolean {
  return (
    /\bno responses\b/i.test(text) ||
    /\b0 responses\b/i.test(text) ||
    /\bzero responses\b/i.test(text) ||
    /\bnone (have been )?collected\b/i.test(text) ||
    /\bhas not been distributed\b/i.test(text) ||
    /\bno one has (yet )?(responded|answered)\b/i.test(text) ||
    /\bresponse count (is|of) \*{0,2}0\b/i.test(text)
  );
}

/** A coarse count, for logging and the UI. Null when it cannot be read. */
export function responseCount(text: string): number | null {
  const patterns = [
    /\b(\d+)\s+responses?\s+collected/i,
    /\*\*(\d+)\s+responses?\b/i,
    /\b(\d+)\s+completes?\b/i,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) return Number(m[1]);
  }
  return null;
}
