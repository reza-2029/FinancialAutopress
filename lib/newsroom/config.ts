/** The three fixed recipients every autonomous survey goes to. */
export const RECIPIENTS: string[] = (
  process.env.NEWSROOM_RECIPIENTS ??
  "tarittra29@amherst.edu,siradukunda29@amherst.edu,wmaube29@amherst.edu"
)
  .split(/[\s,;]+/)
  .map((e) => e.trim())
  .filter(Boolean);

function num(name: string, fallback: number): number {
  const raw = process.env[name];
  const parsed = raw === undefined ? NaN : Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Don't ask for results until people have had a chance to answer. */
export const MIN_WAIT_MINUTES = num("NEWSROOM_MIN_WAIT_MINUTES", 10);

/** Each attempt is $0.50. Give up rather than bill forever on a dead survey. */
export const MAX_RESULTS_ATTEMPTS = num("NEWSROOM_MAX_RESULTS_ATTEMPTS", 6);

/** Hard ceiling on stories commissioned per pipeline run. */
export const MAX_STORIES_PER_RUN = num("NEWSROOM_MAX_STORIES_PER_RUN", 1);
