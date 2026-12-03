/**
 * Turns Flashpoint's markdown results into counts we can measure.
 *
 * We could pay Claude to do this, but a parser is free, deterministic and
 * testable, and the format is stable: an `### Q1 — label` heading followed by a
 * `| Answer | n | % |` table. Everything here is tolerant of missing pieces —
 * a results page that does not parse should degrade to a null yield, never
 * throw, because it arrives at the end of a pipeline that has already spent
 * money.
 */

export interface Option {
  label: string;
  n: number;
  /** Flashpoint marks screener failures as disqualified rather than counting them. */
  disqualified: boolean;
}

export interface Crosstab {
  /** The cohort dimension, e.g. "Age" or "Years investing". */
  dimension: string;
  /** Cohort label -> option label -> count. */
  cells: Map<string, Map<string, number>>;
}

export interface Question {
  id: string;
  label: string;
  options: Option[];
  /** Respondents who answered this question (excludes disqualified). */
  base: number;
  isScreener: boolean;
  isDemographic: boolean;
  crosstabs: Crosstab[];
}

export interface ParsedResults {
  questions: Question[];
  entrants: number | null;
  completes: number | null;
  screenedOut: number | null;
}

/**
 * Questions that ask who someone is, not what they think. They carry no
 * opinion, so their dispersion is meaningless — a panel deliberately spread
 * across five age brackets has maximal "dispersion" on age and it tells us
 * nothing. They are the cohort AXES, not the measurements.
 */
const DEMOGRAPHIC_PATTERNS = [
  /\bage\b/i,
  /\bgender\b/i,
  /\bincome\b/i,
  /\bhousehold\b/i,
  /\beducation\b/i,
  /\bemploy/i,
  /\boccupation\b/i,
  /\bregion\b/i,
  /\bcountry\b/i,
  /\bstate\b/i,
  /how long .*(invest|trading|market)/i,
  /years? (of )?(invest|experience)/i,
  /where do you (mainly |primarily )?get/i,
  /\bnews source\b/i,
  /would you pay/i,
];

export function isDemographicLabel(label: string): boolean {
  return DEMOGRAPHIC_PATTERNS.some((re) => re.test(label));
}

const SCREENER_PATTERNS = [/^s\d/i, /screener/i];

function isScreenerId(id: string, label: string): boolean {
  return SCREENER_PATTERNS.some((re) => re.test(id) || re.test(label));
}

/** Strips markdown emphasis, footnote markers and surrounding whitespace. */
function clean(cell: string): string {
  return cell
    .replace(/\*+/g, "")
    .replace(/`+/g, "")
    .replace(/\\/g, "")
    .trim();
}

/**
 * Reads an integer out of a table cell. Returns null for the em-dash and other
 * placeholders Flashpoint uses where a count does not apply.
 */
function readCount(cell: string): number | null {
  const text = clean(cell);
  if (!text || /^[—–-]+$/.test(text)) return null;
  const m = text.match(/-?\d[\d,]*/);
  if (!m) return null;
  const n = Number(m[0].replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

function splitRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((c) => c.trim());
}

const isTableRow = (line: string) => line.trim().startsWith("|");
const isSeparatorRow = (line: string) =>
  /^\|?[\s:|-]+\|[\s:|-]*$/.test(line.trim()) && line.includes("-");

interface Table {
  header: string[];
  rows: string[][];
}

/** Collects the contiguous markdown table starting at `from`, if there is one. */
function readTable(lines: string[], from: number): { table: Table; next: number } | null {
  let i = from;
  while (i < lines.length && !isTableRow(lines[i])) {
    // A blank line or a new heading ends the search: a table must follow its
    // heading closely, or it belongs to something else.
    if (lines[i].trim().startsWith("#")) return null;
    i += 1;
  }
  if (i >= lines.length) return null;

  const header = splitRow(lines[i]);
  i += 1;
  if (i < lines.length && isSeparatorRow(lines[i])) i += 1;

  const rows: string[][] = [];
  while (i < lines.length && isTableRow(lines[i])) {
    if (!isSeparatorRow(lines[i])) rows.push(splitRow(lines[i]));
    i += 1;
  }
  if (rows.length === 0) return null;
  return { table: { header, rows }, next: i };
}

/** Finds the column holding counts. Falls back to the second column. */
function countColumn(header: string[]): number {
  const idx = header.findIndex((h) => /^n$|count|responses/i.test(clean(h)));
  return idx > 0 ? idx : 1;
}

/**
 * A two-column table is a distribution; anything wider, under a heading that
 * names a cohort dimension, is a crosstab.
 */
function looksLikeCrosstab(header: string[]): boolean {
  if (header.length < 3) return false;
  // A distribution table is Answer | n | %. A crosstab's columns are cohorts.
  const tail = header.slice(1).map(clean);
  const metricish = tail.filter((h) => /^n$|^%$|percent|count/i.test(h)).length;
  return metricish < tail.length - 1;
}

const HEADING = /^#{2,4}\s*(?:\*\*)?\s*([A-Z]?[A-Za-z]*\d+[a-z]?|Screener)\s*(?:\*\*)?\s*[—–:-]?\s*(.*)$/;

/**
 * Parses the readable half of a Flashpoint results reply.
 *
 * Deliberately total: anything it cannot understand is simply left out, and the
 * caller decides whether what remains is enough to score.
 */
export function parseResults(text: string): ParsedResults {
  const lines = text.split("\n");
  const questions: Question[] = [];

  let entrants: number | null = null;
  let completes: number | null = null;
  let screenedOut: number | null = null;

  // The summary line, e.g. "50 total entries — 47 completes, 3 disqualified".
  const totals = text.match(/(\d+)\s*(?:total\s*)?(?:entries|entrants|responses|respondents)/i);
  if (totals) entrants = Number(totals[1]);
  const comp = text.match(/(\d+)\s*completes?\b/i);
  if (comp) completes = Number(comp[1]);
  const dq = text.match(/(\d+)\s*(?:disqualified|screened out|screen-out)/i);
  if (dq) screenedOut = Number(dq[1]);

  let i = 0;
  while (i < lines.length) {
    const heading = lines[i].trim().match(HEADING);
    if (!heading) {
      i += 1;
      continue;
    }

    const id = clean(heading[1]);
    const label = clean(heading[2] ?? "");
    const found = readTable(lines, i + 1);
    if (!found) {
      i += 1;
      continue;
    }

    const { table } = found;
    i = found.next;

    if (looksLikeCrosstab(table.header)) {
      // Attach to the most recent question: Flashpoint emits a crosstab under
      // the question it breaks down.
      const owner = questions[questions.length - 1];
      if (owner) {
        const cells = new Map<string, Map<string, number>>();
        const cohorts = table.header.slice(1).map(clean);
        for (const row of table.rows) {
          const optionLabel = clean(row[0]);
          if (!optionLabel || /^total$/i.test(optionLabel)) continue;
          cohorts.forEach((cohort, c) => {
            const n = readCount(row[c + 1] ?? "");
            if (n === null) return;
            let per = cells.get(cohort);
            if (!per) {
              per = new Map();
              cells.set(cohort, per);
            }
            per.set(optionLabel, n);
          });
        }
        if (cells.size > 1) {
          owner.crosstabs.push({ dimension: label || clean(table.header[0]), cells });
        }
      }
      continue;
    }

    const col = countColumn(table.header);
    const options: Option[] = [];
    for (const row of table.rows) {
      const optionLabel = clean(row[0]);
      if (!optionLabel || /^total$/i.test(optionLabel)) continue;
      const n = readCount(row[col] ?? "");
      if (n === null) continue;
      const rowText = row.join(" ");
      options.push({
        label: optionLabel,
        n,
        disqualified: /disqualif/i.test(rowText),
      });
    }
    if (options.length < 2) continue;

    const base = options
      .filter((o) => !o.disqualified)
      .reduce((sum, o) => sum + o.n, 0);

    questions.push({
      id,
      label,
      options,
      base,
      isScreener: isScreenerId(id, label) || options.some((o) => o.disqualified),
      isDemographic: isDemographicLabel(label),
      crosstabs: [],
    });
  }

  // The screener is the authority on who entered and who was turned away,
  // because it is the only question every entrant saw.
  const screener = questions.find((q) => q.isScreener);
  if (screener) {
    const dqd = screener.options.filter((o) => o.disqualified).reduce((s, o) => s + o.n, 0);
    const kept = screener.base;
    if (entrants === null) entrants = kept + dqd;
    if (screenedOut === null) screenedOut = dqd;
  }

  return { questions, entrants, completes, screenedOut };
}
