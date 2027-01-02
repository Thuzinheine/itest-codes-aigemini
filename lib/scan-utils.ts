/**
 * Pure scanning, parsing, and normalization helpers shared between the server
 * routes and automated unit tests.
 */
import { normalizeMyanmarDigits, normalizeMyanmarText } from "./myanmar-ocr-fix.ts";

export type LocalScanEngine = "anchored" | "legacy";

export function resolveLocalScanEngine(value?: unknown): LocalScanEngine {
  return String(value ?? "").trim().toLowerCase() === "legacy" ? "legacy" : "anchored";
}

export type ScanIssueCode =
  | "missing-team"
  | "missing-time"
  | "missing-body-line"
  | "invalid-price"
  | "invalid-prev-price"
  | "base-mismatch"
  | "price-gap"
  | "wrong-league-team"
  | "unknown-league-team"
  | "foreign-script"
  | "duplicate-fixture";

export interface ScanRowIssue {
  code: ScanIssueCode;
  /** Which cell(s) the issue belongs to, e.g. "handicap/awayOdds". */
  field: string;
  detail: string;
}

/**
 * Per-row validation flags produced by `validateScannedRow`. They never mutate
 * a row; they are surfaced in `scanDebug` and as review-UI badges so a human
 * can see which cells deserve a second look.
 */
export interface ScannedRowIssue extends ScanRowIssue {}

export interface ScannedMatchRow {
  league: string;
  time: string;
  homeTeam: string;
  awayTeam: string;
  handicap: string;
  homeOdds: string;
  awayOdds: string;
  homeHasArrow: boolean;
  awayHasArrow: boolean;
  arrowPicked: boolean;
  goalLine: string;
  goalDown: string;
  overOdds: string;
  underOdds: string;
  /** Short OCR keys read independently from the two team-name cells. */
  homeShort?: string;
  awayShort?: string;
  prevHandicap: string;
  prevAwayOdds: string;
  prevGoalLine: string;
  prevGoalDown: string;
  /** Validation flags for cells that look missing or internally inconsistent. */
  scanIssues?: ScanRowIssue[];
  nameCheck?: "ok" | "diff" | "unchecked";
  nameAltHome?: string;
  nameAltAway?: string;
  consensusCheck?: "ok" | "diff" | "unchecked";
  consensusDiffFields?: string[];
}

export function parseApiKeys(input?: string | string[]): string[] {
  const rawList = Array.isArray(input) ? input : [String(input ?? "")];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const chunk of rawList) {
    for (const part of String(chunk ?? "").split(/[\r\n,;]+/)) {
      const key = part.trim();
      if (!key || key === "MY_GEMINI_API_KEY" || seen.has(key)) continue;
      seen.add(key);
      out.push(key);
    }
  }
  return out;
}

export function parseModelList(input?: string, fallback = ""): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of String(input ?? "").split(/[\r\n,]+/)) {
    const model = part.trim();
    if (!model || seen.has(model)) continue;
    seen.add(model);
    out.push(model);
  }
  if (out.length === 0 && fallback.trim()) {
    out.push(fallback.trim());
  }
  return out;
}

function tryParseJson(candidate: string): { ok: true; value: any } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(candidate) };
  } catch {
    return { ok: false };
  }
}

function extractOutermostJsonSlice(text: string): string | null {
  const objStart = text.indexOf("{");
  const arrStart = text.indexOf("[");
  if (objStart === -1 && arrStart === -1) return null;
  const isArrayFirst = arrStart !== -1 && (objStart === -1 || arrStart < objStart);
  const start = isArrayFirst ? arrStart : objStart;
  const end = isArrayFirst ? text.lastIndexOf("]") : text.lastIndexOf("}");
  if (end <= start) return null;
  return text.slice(start, end + 1);
}

function recoverTruncatedJson(text: string): any | null {
  const keyMatch = text.match(/"(scannedMatches|teams|clubs|roster|names|pairs)"\s*:\s*\[/);
  const arrayStart = keyMatch ? (keyMatch.index ?? 0) + keyMatch[0].length - 1 : text.indexOf("[");
  if (arrayStart === -1) return null;

  const objects: any[] = [];
  let inString = false;
  let escaped = false;
  let depth = 0;
  let objStart = -1;

  for (let i = arrayStart + 1; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{") {
      if (depth === 0) objStart = i;
      depth += 1;
    } else if (ch === "}") {
      if (depth > 0) {
        depth -= 1;
        if (depth === 0 && objStart !== -1) {
          const parsedObj = tryParseJson(text.slice(objStart, i + 1));
          if (parsedObj.ok && parsedObj.value && typeof parsedObj.value === "object") {
            objects.push(parsedObj.value);
          }
          objStart = -1;
        }
      }
    } else if (ch === "]" && depth === 0) {
      break;
    }
  }

  if (objects.length === 0) return null;
  if (keyMatch) {
    return { [keyMatch[1]]: objects };
  }
  return objects;
}

export function parseJsonStrict(rawText: string, contextLabel: string) {
  const raw = String(rawText ?? "").trim();
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();

  const direct = tryParseJson(cleaned);
  if (direct.ok) return direct.value;

  const fenceMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    const fenced = tryParseJson(fenceMatch[1].trim());
    if (fenced.ok) return fenced.value;
  }

  const sliced = extractOutermostJsonSlice(fenceMatch?.[1]?.trim() || cleaned);
  if (sliced) {
    const slicedAttempt = tryParseJson(sliced);
    if (slicedAttempt.ok) return slicedAttempt.value;
  }

  const recovered = recoverTruncatedJson(fenceMatch?.[1] || cleaned);
  if (recovered !== null) return recovered;

  throw new Error(`AI response format invalid during ${contextLabel}. Please try scanning again.`);
}

/**
 * Normalizes a Burmese odds token to the sheet's printed spacing without
 * changing its meaning: "1-50" → "1 -50", "=+40" → "= +40", "2-" → "2 -",
 * "3=" → "3 =", "=-" → "= -". Decimal / Asian-handicap forms ("-0.5",
 * "0/0.5", "2.5/3") are left untouched.
 */
const FULLWIDTH_SIGN_MAP: Record<string, string> = {
  "\uFF0B": "+",
  "\uFF0D": "-",
  "\uFF1D": "=",
  "\uFF0E": ".",
  "\u2212": "-",
  "\u2012": "-",
  "\u2013": "-",
  "\u2014": "-",
};

/**
 * Folds full-width digits/signs and Unicode dashes into sheet notation.
 *
 * `normalizeMyanmarDigits` covers Myanmar digits (U+1040–U+1049) only. Some
 * scanners emit full-width ASCII ("２＋６５"), which compares unequal to
 * "2 +65" and silently drops the odds cell, so both are folded here.
 */
function foldWidthCharacters(raw: string): string {
  return raw
    .replace(/[\uFF10-\uFF19]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/[\uFF0B\uFF0D\uFF1D\uFF0E\u2212\u2012\u2013\u2014]/g, (ch) => FULLWIDTH_SIGN_MAP[ch] || ch);
}

export function normalizeOddsToken(raw: string): string {
  const value = foldWidthCharacters(normalizeMyanmarDigits(raw)).replace(/\s+/g, " ").trim();
  if (!value) return "";
  const zeroWater = value.match(/^(\d+|=)\s*([+\-=])$/);
  if (zeroWater) return `${zeroWater[1]} ${zeroWater[2]}`;
  const withWater = value.match(/^(\d+|=)\s*([+\-=])\s*(\d+)$/);
  if (withWater) return `${withWater[1]} ${withWater[2]}${withWater[3]}`;
  return value;
}

const BURMESE_RANGE = /[\u1000-\u109F]/;
const WEEKDAY_TOKEN = /\b(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;

/**
 * A weekday is never part of a team name on these sheets, but the model has
 * been seen appending one to a Burmese name ("ရှက်ဖီး Wed") when the cell next
 * to it is empty. Strip a trailing weekday token, but only from a name that
 * actually contains Burmese script — English-only names are left alone.
 */
export function stripStrayWeekday(raw: string): string {
  const value = String(raw ?? "").trim();
  if (!value || !BURMESE_RANGE.test(value)) return value;
  if (!WEEKDAY_TOKEN.test(value)) return value;
  const stripped = value.replace(new RegExp(`[\\s,/-]*${WEEKDAY_TOKEN.source}\\s*$`, "i"), "").trim();
  return stripped || value;
}

/**
 * The four cells the sheet can update after ~5:30pm. Each has a matching
 * `prev*` slot that holds the struck-through (old) price.
 */
export const PRICE_FIELDS = ["handicap", "awayOdds", "goalLine", "goalDown"] as const;
export type PriceField = (typeof PRICE_FIELDS)[number];

export const PREV_PRICE_FIELD: Record<
  PriceField,
  "prevHandicap" | "prevAwayOdds" | "prevGoalLine" | "prevGoalDown"
> = {
  handicap: "prevHandicap",
  awayOdds: "prevAwayOdds",
  goalLine: "prevGoalLine",
  goalDown: "prevGoalDown",
};

/**
 * Identity of a fixture across two different scans of the same sheet. The clock
 * is deliberately left out: an updated sheet often prints a corrected kick-off
 * time, and that must not stop the price comparison from matching.
 */
export function baselineRowKey(row: Partial<ScannedMatchRow>): string {
  const league = teamNameKey(row.league ?? "");
  const home = teamNameKey(row.homeTeam ?? "");
  const away = teamNameKey(row.awayTeam ?? "");
  if (!home && !away) return "";
  return `${league}::${home}::${away}`;
}

/**
 * Copies the current prices into the `prev*` slots so the list can be compared
 * against them later. The result is meant to be stored as the baseline, not
 * rendered: once the prices are the same on both sides there is nothing to show.
 */
export function snapshotBaselineRows(rows: ScannedMatchRow[]): ScannedMatchRow[] {
  return rows.map((row) => {
    const stamped: ScannedMatchRow = { ...row };
    for (const field of PRICE_FIELDS) {
      stamped[PREV_PRICE_FIELD[field]] = String(row[field] ?? "");
    }
    return stamped;
  });
}

/**
 * Re-attaches a saved baseline to freshly scanned rows by matching league +
 * teams. A price the sheet itself marked (the OCR read a struck-through value)
 * wins, because that markup is newer than the saved baseline. Only a real
 * difference is written, so an unchanged row stays clean.
 */
export function applyBaselineToScan<T extends Partial<ScannedMatchRow>>(
  baseline: Partial<ScannedMatchRow>[] | null | undefined,
  rows: T[]
): T[] {
  if (!baseline || baseline.length === 0) return rows;
  const byKey = new Map<string, Partial<ScannedMatchRow>>();
  for (const row of baseline) {
    const key = baselineRowKey(row);
    if (key && !byKey.has(key)) byKey.set(key, row);
  }
  return rows.map((row) => {
    const base = byKey.get(baselineRowKey(row));
    if (!base) return row;
    const next: T = { ...row };
    for (const field of PRICE_FIELDS) {
      const prevField = PREV_PRICE_FIELD[field];
      const sheetMarked = String((row as Partial<ScannedMatchRow>)[prevField] ?? "").trim();
      if (sheetMarked) continue;
      const before = String(base[field] ?? "").trim();
      const after = String(row[field] ?? "").trim();
      (next as Partial<ScannedMatchRow>)[prevField] = before && before !== after ? before : "";
    }
    return next;
  });
}

/** Comparison key for a team name: NFC, no zero-width chars, single spaces. */
export function teamNameKey(raw: string): string {
  return String(raw ?? "")
    .normalize("NFC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Strips Burmese labels and dates from online clock strings, keeping clock only. */
export function cleanClockOnly(raw: unknown): string {
  const value = String(raw ?? "").trim();
  if (!value) return "";
  const withoutLabel = value.replace(/^[^:\d]*:\s*/, "").trim() || value;
  const clock = withoutLabel.replace(/\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}/g, " ").replace(/\s+/g, " ").trim();
  return clock || withoutLabel;
}

/** Base goals of a Burmese odds token: "=" → 0, "2 +65" → 2, else null. */
function parsedOddsBase(token: string): number | null {
  const match = String(token ?? "").match(/^(=|\d{1,2})(?:\s|[+\-=]|$)/);
  if (!match) return null;
  if (match[1] === "=") return 0;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

const ASIAN_DECIMAL_RE = /^[+-]?\d+(?:\.\d+)?(?:\s*\/\s*[+-]?\d+(?:\.\d+)?)?$/;

const CLOSED_LINE_RE = /^ပိတ်$/;

/** True when a cell prints the Burmese closed-market marker ("ပိတ်"). */
export function isClosedOddsToken(raw: string): boolean {
  return CLOSED_LINE_RE.test(normalizeMyanmarText(String(raw ?? "")).trim());
}

/** True when a normalized price cell holds a readable sheet, closed ("ပိတ်"), or Asian token. */
export function isValidOddsToken(raw: string): boolean {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return false;
  if (isClosedOddsToken(trimmed)) return true;
  const value = normalizeOddsToken(trimmed);
  if (!value) return false;
  if (/^(?:=|\d{1,2}) [+\-=]\d{0,3}$/.test(value)) return true;
  return ASIAN_DECIMAL_RE.test(value);
}

/**
 * 200-point score for a price cell, matching `lib/odds-math.ts`:
 * upper-side tokens (Body 1 / G ↑) are `base*200 - water`, lower-side tokens
 * (Body 2 / G ↓) are `base*200 + water`. Returns null for non-sheet formats.
 */
function oddsTokenScore(raw: string, side: "upper" | "lower"): number | null {
  if (isClosedOddsToken(raw)) return null;
  const value = normalizeOddsToken(raw);
  if (!value) return null;
  const mm = value.match(/^(=|\d{1,2})\s+([+\-=])\s*(\d{0,3})$/);
  if (mm) {
    const base = mm[1] === "=" ? 0 : Number(mm[1]);
    const pts = mm[3] ? Number(mm[3]) : 0;
    const water = mm[2] === "+" ? pts : mm[2] === "-" ? -pts : 0;
    return side === "upper" ? base * 200 - water : base * 200 + water;
  }
  const asian = value.match(/^([+-]?\d+(?:\.\d+)?)(?:\s*\/\s*([+-]?\d+(?:\.\d+)?))?$/);
  if (asian) {
    const a = Math.abs(Number(asian[1]));
    const b = asian[2] ? Math.abs(Number(asian[2])) : a;
    if (Number.isFinite(a) && Number.isFinite(b)) return Math.round(((a + b) / 2) * 200);
  }
  return null;
}

/**
 * True when a Myanmar cell is printed as a bare sign ("2 -", "4 -", "3 =")
 * whose omitted water may stand for ±100 when paired with ±70..±90 on the same
 * base line (e.g. "2 -" vs "2 +80" on Oman/Thai sheets, "4 +80" vs "4 -").
 */
function isBareMyanmarSign(raw: string): { base: number; sign: "+" | "-" | "=" } | null {
  const value = normalizeOddsToken(raw);
  const mm = value.match(/^(=|\d{1,2})\s+([+\-=])$/);
  if (!mm) return null;
  return {
    base: mm[1] === "=" ? 0 : Number(mm[1]),
    sign: mm[2] as "+" | "-" | "=",
  };
}

function oddsTokenBase(raw: string): number | null {
  if (isClosedOddsToken(raw)) return null;
  const value = normalizeOddsToken(raw);
  const mm = value.match(/^(=|\d{1,2})\s/);
  if (!mm) return null;
  return mm[1] === "=" ? 0 : Number(mm[1]);
}

/**
 * Computes the smallest plausible 200-point pair spread between upper (Body 1 / G ↑)
 * and lower (Body 2 / G ↓), accounting for the Burmese sheet shorthand where a bare
 * "base -" / "base +" beside a ±70..±90 partner represents "base -100" / "base +100".
 */
export function localPairSpread(upperRaw: string, lowerRaw: string): number | null {
  if (isClosedOddsToken(upperRaw) || isClosedOddsToken(lowerRaw)) return null;
  const upScore = oddsTokenScore(upperRaw, "upper");
  const downScore = oddsTokenScore(lowerRaw, "lower");
  if (upScore === null || downScore === null) return null;
  let best = Math.abs(upScore - downScore);
  const upBare = isBareMyanmarSign(upperRaw);
  const downBare = isBareMyanmarSign(lowerRaw);
  const upBase = oddsTokenBase(upperRaw);
  const downBase = oddsTokenBase(lowerRaw);
  if (upBase !== null && downBase !== null && upBase === downBase) {
    if (upBare && upBare.sign !== "=") {
      const altUp = upBare.sign === "-" ? upBare.base * 200 + 100 : upBare.base * 200 - 100;
      best = Math.min(best, Math.abs(altUp - downScore));
    }
    if (downBare && downBare.sign !== "=") {
      const altDown = downBare.sign === "-" ? downBare.base * 200 - 100 : downBare.base * 200 + 100;
      best = Math.min(best, Math.abs(upScore - altDown));
    }
  }
  return best;
}

/**
 * Detects non-Myanmar, non-Latin script characters (e.g. Malayalam `റെඩ්`,
 * Tamil, Telugu, Kannada, Devanagari, Bengali, Thai, Lao, Khmer, CJK, Arabic,
 * Cyrillic) that OCR can accidentally hallucinate on Burmese odds sheets.
 * Allows Myanmar (`U+1000–U+109F`, Extended-A/B), Latin (`Basic/Ext`), digits,
 * standard punctuation, and arrows.
 */
const FOREIGN_SCRIPT_RE =
  /[\u0400-\u0BFF\u0C00-\u0FFF\u1100-\u1DFF\u1F00-\u1FFF\u2E80-\u9FFF\uA000-\uA9DF\uAA80-\uD7FF\uF900-\uFAFF]/;

export function hasForeignScript(value: unknown): boolean {
  const s = String(value ?? "");
  return s.length > 0 && FOREIGN_SCRIPT_RE.test(s);
}

/**
 * Flags missing or internally inconsistent cells on a normalized row. Purely
 * advisory: it never changes a price, it only tells a human (or the review UI)
 * which cells are worth a second look.
 */
export function validateScannedRow(
  row: Partial<ScannedMatchRow>,
  sheetType: "local" | "online"
): ScanRowIssue[] {
  const issues: ScanRowIssue[] = [];
  const league = String(row.league ?? "").trim();
  const home = String(row.homeTeam ?? "").trim();
  const away = String(row.awayTeam ?? "").trim();
  if (!home || !away) {
    issues.push({
      code: "missing-team",
      field: !home && !away ? "team" : !home ? "homeTeam" : "awayTeam",
      detail: `missing ${!home && !away ? "team names" : !home ? "home team" : "away team"}`,
    });
  }
  for (const [field, value] of [
    ["league", league],
    ["homeTeam", home],
    ["awayTeam", away],
  ] as const) {
    if (value && hasForeignScript(value)) {
      issues.push({
        code: "foreign-script",
        field,
        detail: `invalid non-Myanmar/Latin script in "${value}"`,
      });
    }
  }
  if (!String(row.time ?? "").trim()) {
    issues.push({ code: "missing-time", field: "time", detail: "missing match time" });
  }

  const priceFields: PriceField[] =
    sheetType === "local" ? [...PRICE_FIELDS] : ["handicap", "awayOdds", "goalLine"];
  for (const field of priceFields) {
    const current = String((row as Partial<ScannedMatchRow>)[field] ?? "").trim();
    const prev = String((row as Partial<ScannedMatchRow>)[PREV_PRICE_FIELD[field]] ?? "").trim();
    if (current && !isValidOddsToken(current)) {
      issues.push({ code: "invalid-price", field, detail: `unreadable price "${current}"` });
    }
    if (prev && !isValidOddsToken(prev)) {
      issues.push({ code: "invalid-prev-price", field: PREV_PRICE_FIELD[field], detail: `unreadable old price "${prev}"` });
    }
  }

  if (sheetType === "local") {
    for (const field of ["handicap", "awayOdds"] as const) {
      if (!String(row[field] ?? "").trim()) {
        issues.push({ code: "missing-body-line", field, detail: `${field} cell is empty` });
      }
    }

    const pairs: Array<{ upper: PriceField; lower: PriceField; label: string }> = [
      { upper: "handicap", lower: "awayOdds", label: "body" },
      { upper: "goalLine", lower: "goalDown", label: "goal" },
    ];
    for (const pair of pairs) {
      const up = String(row[pair.upper] ?? "").trim();
      const down = String(row[pair.lower] ?? "").trim();
      if (!up || !down) continue;
      const upBase = oddsTokenBase(up);
      const downBase = oddsTokenBase(down);
      if (upBase !== null && downBase !== null && Math.abs(upBase - downBase) >= 2) {
        issues.push({
          code: "base-mismatch",
          field: `${pair.upper}/${pair.lower}`,
          detail: `${pair.label} bases differ (${upBase} vs ${downBase})`,
        });
        continue;
      }
      const spread = localPairSpread(up, down);
      if (spread !== null && spread > 80) {
        issues.push({
          code: "price-gap",
          field: `${pair.upper}/${pair.lower}`,
          detail: `${pair.label} prices are ${spread} points apart`,
        });
      }
    }
  }

  return issues;
}

/**
 * When OCR drops one cell of a local row, the neighbouring value slides into
 * the wrong column (G ↑ into Body 1, or G ↓ into Body 2). The base-goal number
 * is the tell: a slid value matches the base of the opposite line, not the
 * base of its own market partner. These guards move the value back.
 */
function repairLocalOddsColumns(cells: {
  handicap: string;
  awayOdds: string;
  goalLine: string;
  goalDown: string;
  prevHandicap: string;
  prevAwayOdds: string;
  prevGoalLine: string;
  prevGoalDown: string;
}): {
  handicap: string;
  awayOdds: string;
  goalLine: string;
  goalDown: string;
  prevHandicap: string;
  prevAwayOdds: string;
  prevGoalLine: string;
  prevGoalDown: string;
} {
  let { handicap, awayOdds, goalLine, goalDown } = cells;
  let { prevHandicap, prevAwayOdds, prevGoalLine, prevGoalDown } = cells;

  // Body 1 dropped → G ↑ slid into handicap.
  if (!goalLine && handicap && awayOdds && goalDown) {
    const hBase = parsedOddsBase(handicap);
    const aBase = parsedOddsBase(awayOdds);
    const gdBase = parsedOddsBase(goalDown);
    if (
      hBase !== null &&
      aBase !== null &&
      gdBase !== null &&
      Math.abs(hBase - aBase) >= 2 &&
      Math.abs(hBase - gdBase) <= 1
    ) {
      goalLine = handicap;
      prevGoalLine = prevHandicap;
      handicap = "";
      prevHandicap = "";
    }
  }

  // Body 2 dropped → G ↓ slid into awayOdds. Only move it when the two Body
  // bases differ by at least two goals: Body lines can legitimately differ by
  // one, so a smaller gap is not proof of a missing cell.
  if (goalLine && awayOdds && !goalDown && handicap) {
    const gBase = parsedOddsBase(goalLine);
    const aBase = parsedOddsBase(awayOdds);
    const hBase = parsedOddsBase(handicap);
    if (
      gBase !== null &&
      aBase !== null &&
      hBase !== null &&
      gBase === aBase &&
      Math.abs(hBase - aBase) >= 2
    ) {
      goalDown = awayOdds;
      prevGoalDown = prevAwayOdds;
      awayOdds = "";
      prevAwayOdds = "";
    }
  }

  return { handicap, awayOdds, goalLine, goalDown, prevHandicap, prevAwayOdds, prevGoalLine, prevGoalDown };
}

/**
 * Splits one model-reported price cell into current + struck-through old price.
 * Explicit `prev*` output wins; otherwise a combined cell ("~~2 -90~~ 3 -70",
 * "2 -90 3 -70") is split left(old)-to-right(new) by `splitPricePair`.
 */
function splitLocalPrice(
  raw: string,
  explicitPrev: unknown
): { current: string; prev: string } {
  const value = String(raw ?? "").trim();
  const explicit = normalizeOddsToken(String(explicitPrev ?? "").replace(/~~/g, " ").trim());
  if (!value) return { current: "", prev: explicit };
  const pair = splitPricePair(value);
  const cleaned = cleanPipeCell(value);
  // Keep an unreadable cell verbatim so `validateScannedRow` can flag it for
  // review instead of silently dropping what the model reported.
  const current = pair.current || cleaned;
  return { current, prev: explicit || pair.prev };
}

/**
 * Normalizes every scanned row into the exact 7-column table schema and carries
 * forward printed league headers when a row omits it.
 */
export function normalizeScannedMatches(
  rows: unknown,
  sheetType: "local" | "online"
): ScannedMatchRow[] {
  if (!Array.isArray(rows)) return [];
  let lastLeague = "";

  return rows.map((r: any) => {
    let handicap = String(r?.handicap ?? "").trim();
    let awayOdds = String(r?.awayOdds ?? "").trim();
    let goalLine = String(r?.goalLine ?? "").trim();
    let goalDown = String(r?.goalDown ?? "").trim();
    let overOdds = String(r?.overOdds ?? "").trim();
    let underOdds = String(r?.underOdds ?? "").trim();
    let prevHandicap = "";
    let prevAwayOdds = "";
    let prevGoalLine = "";
    let prevGoalDown = "";
    let homeHasArrow = r?.homeHasArrow === true || r?.homeHasArrow === "true";
    let awayHasArrow = r?.awayHasArrow === true || r?.awayHasArrow === "true";
    const rawTime = normalizeMyanmarDigits(r?.time);
    const time = sheetType === "online" ? cleanClockOnly(rawTime) : rawTime.trim();

    if (sheetType === "online") {
      if (awayHasArrow && !awayOdds && handicap) {
        awayOdds = handicap;
        handicap = "";
      } else if (homeHasArrow && !handicap && awayOdds) {
        handicap = awayOdds;
        awayOdds = "";
      }

      if (handicap && !awayOdds) {
        homeHasArrow = true;
        awayHasArrow = false;
      } else if (awayOdds && !handicap) {
        homeHasArrow = false;
        awayHasArrow = true;
      }

      if (!goalLine && overOdds) {
        goalLine = overOdds;
      }
      handicap = normalizeOddsToken(handicap);
      awayOdds = normalizeOddsToken(awayOdds);
      goalLine = normalizeOddsToken(goalLine);
      overOdds = goalLine;
      underOdds = "";
      goalDown = "";
    } else {
      overOdds = "";
      underOdds = "";
      if (awayHasArrow) {
        homeHasArrow = false;
      }
      const body = splitLocalPrice(handicap, r?.prevHandicap);
      const awayBody = splitLocalPrice(awayOdds, r?.prevAwayOdds);
      const goal = splitLocalPrice(goalLine, r?.prevGoalLine);
      const awayGoal = splitLocalPrice(goalDown, r?.prevGoalDown);
      handicap = body.current;
      awayOdds = awayBody.current;
      goalLine = goal.current;
      goalDown = awayGoal.current;
      const repaired = repairLocalOddsColumns({
        handicap,
        awayOdds,
        goalLine,
        goalDown,
        prevHandicap: body.prev,
        prevAwayOdds: awayBody.prev,
        prevGoalLine: goal.prev,
        prevGoalDown: awayGoal.prev,
      });
      handicap = repaired.handicap;
      awayOdds = repaired.awayOdds;
      goalLine = repaired.goalLine;
      goalDown = repaired.goalDown;
      prevHandicap = repaired.prevHandicap === "ပိတ်" ? "" : repaired.prevHandicap;
      prevAwayOdds = repaired.prevAwayOdds === "ပိတ်" ? "" : repaired.prevAwayOdds;
      prevGoalLine = repaired.prevGoalLine === "ပိတ်" ? "" : repaired.prevGoalLine;
      prevGoalDown = repaired.prevGoalDown === "ပိတ်" ? "" : repaired.prevGoalDown;
    }

    const arrowPicked = homeHasArrow || awayHasArrow;
    const rowLeague = normalizeMyanmarText(r?.league);
    if (rowLeague) lastLeague = rowLeague;

    const row: ScannedMatchRow = {
      league: rowLeague || lastLeague,
      time,
      homeTeam: normalizeMyanmarText(stripStrayWeekday(String(r?.homeTeam ?? "").trim())),
      awayTeam: normalizeMyanmarText(stripStrayWeekday(String(r?.awayTeam ?? "").trim())),
      homeShort: normalizeMyanmarText(String(r?.homeShort ?? "").trim()),
      awayShort: normalizeMyanmarText(String(r?.awayShort ?? "").trim()),
      handicap,
      homeOdds: String(r?.homeOdds ?? "").trim(),
      awayOdds,
      homeHasArrow,
      awayHasArrow,
      arrowPicked,
      goalLine,
      goalDown,
      overOdds,
      underOdds,
      prevHandicap: sheetType === "local" ? prevHandicap : String(r?.prevHandicap ?? "").trim(),
      prevAwayOdds: sheetType === "local" ? prevAwayOdds : String(r?.prevAwayOdds ?? "").trim(),
      prevGoalLine: sheetType === "local" ? prevGoalLine : String(r?.prevGoalLine ?? "").trim(),
      prevGoalDown: sheetType === "local" ? prevGoalDown : String(r?.prevGoalDown ?? "").trim(),
    };
    const issues = validateScannedRow(row, sheetType);
    if (issues.length) row.scanIssues = issues;
    return row;
  });
}

const PIPE_BLANK_RE = /^\(?\s*(?:blank|empty|n\/a|none|[-—–])\s*\)?$/i;
const PIPE_ARROW_RE = /[↑▲^⇧⬆]/g;
// Accepts "8.30 PM", "၆:၀၀ နာရီ", and Burmese meridiem tags like "5:30ညနေ".
const PIPE_TIME_RE =
  /^\(?\s*\d{1,2}\s*[:.]\s*\d{2}(?:\s*(?:am|pm|နာရီ|ညနေ|မနက်|နေ့လည်|ည))?\s*\)?$/i;
const PIPE_ODDS_RE = /^(?:=|\d{1,2})\s*(?:[+\-=]\s*(?:\d{1,3}|=)?)$|^=$|^ပိတ်$/;
const PIPE_DATE_LINE_RE = /^\s*\(?\s*\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\s*\)?/;

function cleanPipeCell(raw: string): string {
  const val = foldWidthCharacters(normalizeMyanmarDigits(String(raw ?? "")))
    .replace(/\s+/g, " ")
    .trim();
  if (!val || PIPE_BLANK_RE.test(val)) return "";
  return val;
}

function stripArrowAndFlag(raw: string): { text: string; hasArrow: boolean } {
  const hasArrow = PIPE_ARROW_RE.test(raw);
  PIPE_ARROW_RE.lastIndex = 0;
  const text = raw.replace(PIPE_ARROW_RE, "").replace(/\s+/g, " ").trim();
  return { text, hasArrow };
}

function looksLikeHeaderLine(cells: string[]): boolean {
  const joined = cells.join(" ").toLowerCase();
  if (/^g\s*[↑↓]?\b/.test(joined) && /\bbody\b/.test(joined)) return true;
  if (cells.length === 1 && PIPE_DATE_LINE_RE.test(cells[0])) return true;
  return false;
}

/**
 * Odds tokens inside one cell. A cell can hold two of them once the sheet has
 * been updated after ~5:30pm: the struck-through (old) price and the new one.
 */
const PIPE_ODDS_TOKEN_RE = /(=|\d{1,2})\s*([+\-=])(?:\s*(\d{1,3}|=))?/g;
const PIPE_STRIKE_RE = /~~\s*([^~]+?)\s*~~/;

function oddsTokensIn(text: string): string[] {
  const tokens: string[] = [];
  PIPE_ODDS_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = PIPE_ODDS_TOKEN_RE.exec(text)) !== null) {
    const value = normalizeOddsToken(`${match[1]} ${match[2]}${match[3] ?? ""}`);
    if (value) tokens.push(value);
    if (match[0].length === 0) PIPE_ODDS_TOKEN_RE.lastIndex += 1;
  }
  return tokens;
}

/** True when a cell holds one price, two prices, a closed ("ပိတ်") marker, or a struck-out price. */
function isPriceCell(text: string): boolean {
  if (!text) return false;
  if (isClosedOddsToken(text) || /ပိတ်/.test(text)) return true;
  if (PIPE_ODDS_RE.test(text)) return true;
  if (PIPE_STRIKE_RE.test(text)) return true;
  return oddsTokensIn(text).length >= 2;
}

/**
 * Splits one price cell into the current price and the struck-through one.
 *
 * The printed sheet marks an updated price by crossing out the old value and
 * writing the new one beside it, so a cell with two prices reads left (old) →
 * right (new). Step 1 OCR is also told to keep the crossing as `~~old~~ new`,
 * which is handled before the position rule so a markdown strike always wins.
 * Closed lines ("~~2 -80~~ ပိတ်" / "2 -80 X ပိတ်") keep "ပိတ်" as current.
 */
export function splitPricePair(raw: string): { current: string; prev: string } {
  const value = cleanPipeCell(String(raw ?? ""));
  if (!value) return { current: "", prev: "" };

  const strike = value.match(PIPE_STRIKE_RE);
  const struckPrev = strike ? normalizeOddsToken(strike[1]) : "";
  const remaining = strike ? value.replace(strike[0], " ").trim() : value;
  const closed = /ပိတ်/.test(remaining);
  const cleanedRemaining = remaining.replace(/ပိတ်/g, " ").replace(/\b[x×]\b/gi, " ").trim();
  const tokens = oddsTokensIn(cleanedRemaining);

  if (closed) {
    return {
      current: "ပိတ်",
      prev: struckPrev || tokens[0] || "",
    };
  }
  if (struckPrev) {
    return { current: tokens.length ? tokens[tokens.length - 1] : "", prev: struckPrev };
  }
  if (tokens.length >= 2) {
    return { current: tokens[tokens.length - 1], prev: tokens[0] };
  }
  return { current: tokens[0] ?? "", prev: "" };
}

/**
 * Deterministically parses Step 1 plain-text OCR pipe lines into normalized
 * match rows in <1ms without making a second slow LLM JSON-generation call.
 * Uses the central match-time cell as an anchor for local sheets so blank
 * G↑/G↓ cells or extra narrow arrow columns never shift odds columns.
 */
export function parseOcrPipeText(
  rawText: string,
  sheetType: "local" | "online"
): ScannedMatchRow[] {
  const cleaned = String(rawText ?? "")
    .replace(/^```[a-z]*\s*/i, "")
    .replace(/\s*```\s*$/, "")
    .replace(/\r/g, "");
  if (!cleaned.trim()) return [];

  const lines = cleaned.split("\n").map((l) => l.trim()).filter(Boolean);
  let currentLeague = "";
  let currentTime = "";
  const drafts: Array<Record<string, any>> = [];

  if (sheetType === "local") {
    for (const line of lines) {
      const leagueMatch = line.match(/^\[?\s*league\s*\]?\s*[:\-]?\s*(.+)$/i);
      if (leagueMatch) {
        currentLeague = leagueMatch[1].trim();
        continue;
      }

      if (!line.includes("|")) {
        const plain = line.replace(PIPE_ARROW_RE, "").trim();
        if (plain && !PIPE_DATE_LINE_RE.test(plain) && !/^g\s*[↑↓]/i.test(plain) && plain.length <= 80) {
          currentLeague = plain;
        }
        continue;
      }

      const cells = line.split("|").map(cleanPipeCell);
      if (looksLikeHeaderLine(cells)) continue;

      // Locate the central time cell (anchor between left/home and right/away).
      const timeIdx = cells.findIndex((c, idx) => idx >= 1 && idx <= cells.length - 2 && PIPE_TIME_RE.test(c));
      if (timeIdx === -1) continue;

      const time = cells[timeIdx];
      const leftCells = cells.slice(0, timeIdx);
      const rightCells = cells.slice(timeIdx + 1);

      let homeHasArrow = false;
      let awayHasArrow = false;
      let homeTeam = "";
      let awayTeam = "";
      let handicap = "";
      let awayOdds = "";
      let goalLine = "";
      let goalDown = "";
      let prevHandicap = "";
      let prevAwayOdds = "";
      let prevGoalLine = "";
      let prevGoalDown = "";

      // Parse LEFT side: [G↑?, Body1, arrow?, HomeTeam] (trailing blanks ignored).
      const leftNonEmpty: string[] = [];
      for (let i = 0; i < leftCells.length; i += 1) {
        const c = leftCells[i];
        if (!c) continue;
        const { text, hasArrow } = stripArrowAndFlag(c);
        if (hasArrow) homeHasArrow = true;
        if (text) leftNonEmpty.push(text);
      }
      if (leftNonEmpty.length === 0) continue;
      // Home team is the rightmost non-price cell on the left side.
      homeTeam = leftNonEmpty.pop() || "";
      const leftPrices = leftNonEmpty.filter((t) => isPriceCell(t));
      if (leftPrices.length >= 2) {
        const body = splitPricePair(leftPrices[leftPrices.length - 1]);
        const goal = splitPricePair(leftPrices[leftPrices.length - 2]);
        handicap = body.current;
        prevHandicap = body.prev;
        goalLine = goal.current;
        prevGoalLine = goal.prev;
      } else if (leftPrices.length === 1) {
        const only = splitPricePair(leftPrices[0]);
        // When only one number is left of Home, check whether column 0 was blank
        // (i.e. blank G↑, Body1 filled) — Body1 is always present on local sheets.
        if (leftCells.length >= 3 && leftCells[0] && !leftCells[1] && isPriceCell(stripArrowAndFlag(leftCells[0]).text)) {
          goalLine = only.current;
          prevGoalLine = only.prev;
        } else {
          handicap = only.current;
          prevHandicap = only.prev;
        }
      }

      // Parse RIGHT side: [AwayTeam, arrow?, Body2, G↓?] (leading blanks ignored).
      const rightNonEmpty: string[] = [];
      for (let i = 0; i < rightCells.length; i += 1) {
        const c = rightCells[i];
        if (!c) continue;
        const { text, hasArrow } = stripArrowAndFlag(c);
        if (hasArrow) awayHasArrow = true;
        if (text) rightNonEmpty.push(text);
      }
      if (rightNonEmpty.length === 0) continue;
      awayTeam = rightNonEmpty.shift() || "";
      const rightPrices = rightNonEmpty.filter((t) => isPriceCell(t));
      if (rightPrices.length >= 2) {
        const body = splitPricePair(rightPrices[0]);
        const goal = splitPricePair(rightPrices[1]);
        awayOdds = body.current;
        prevAwayOdds = body.prev;
        goalDown = goal.current;
        prevGoalDown = goal.prev;
      } else if (rightPrices.length === 1) {
        const only = splitPricePair(rightPrices[0]);
        awayOdds = only.current;
        prevAwayOdds = only.prev;
      }

      if (!homeTeam || !awayTeam || isPriceCell(homeTeam) || isPriceCell(awayTeam)) {
        continue;
      }

      // Mathematical Burmese-sheet guard: if Body1 (e.g. "= -") was dropped by OCR
      // and G↑ slid into handicap (e.g. "3 =" with awayOdds "= +80" and goalDown "3 -20"),
      // move it back to goalLine where it belongs. The struck-through partner moves
      // with it so the old price stays on its own market.
      if (!goalLine && handicap && awayOdds && goalDown) {
        const baseOf = (tok: string): number | null => {
          const m = tok.match(/^(=|\d{1,2})(?:\s|[+\-=]|$)/);
          if (!m) return null;
          return m[1] === "=" ? 0 : Number(m[1]);
        };
        const hBase = baseOf(handicap);
        const aBase = baseOf(awayOdds);
        const gdBase = baseOf(goalDown);
        if (
          hBase !== null &&
          aBase !== null &&
          gdBase !== null &&
          Math.abs(hBase - aBase) >= 2 &&
          Math.abs(hBase - gdBase) <= 1
        ) {
          goalLine = handicap;
          prevGoalLine = prevHandicap;
          handicap = "";
          prevHandicap = "";
        }
      }

      drafts.push({
        league: currentLeague,
        time,
        homeTeam,
        awayTeam,
        handicap,
        awayOdds,
        homeHasArrow,
        awayHasArrow,
        goalLine,
        goalDown,
        prevHandicap,
        prevAwayOdds,
        prevGoalLine,
        prevGoalDown,
      });
    }
  } else {
    for (const line of lines) {
      const leagueMatch = line.match(/^\[?\s*league\s*\]?\s*[:\-]?\s*(.+)$/i);
      if (leagueMatch) {
        currentLeague = leagueMatch[1].trim();
        continue;
      }
      const timeMatch = line.match(/^\[?\s*time\s*\]?\s*[:\-]?\s*(.+)$/i);
      if (timeMatch) {
        currentTime = cleanClockOnly(timeMatch[1].trim());
        continue;
      }
      if (!line.includes("|")) {
        if (/ပွဲချိန်/.test(line)) {
          currentTime = cleanClockOnly(line);
        } else if (line.length <= 80 && !/^(over|under)$/i.test(line)) {
          currentLeague = line;
        }
        continue;
      }

      const cells = line.split("|").map(cleanPipeCell);
      if (cells.length >= 2 && /^over$/i.test(cells[0])) {
        const last = drafts[drafts.length - 1];
        if (last) {
          const val = cells.slice(1).find((c) => c && !/^under$/i.test(c)) || "";
          if (val) {
            last.goalLine = val;
            last.overOdds = val;
          }
        }
        continue;
      }

      if (cells.length >= 3) {
        const homeTeam = cells[0] || "";
        const middle = cells[1] || "";
        const awayTeam = cells[2] || "";
        const farRight = cells[3] || "";
        if (!homeTeam || !awayTeam || /^over$/i.test(homeTeam) || /^under$/i.test(awayTeam)) {
          continue;
        }
        const hasMiddle = Boolean(middle && PIPE_ODDS_RE.test(middle));
        const hasRight = Boolean(farRight && PIPE_ODDS_RE.test(farRight));
        drafts.push({
          league: currentLeague,
          time: currentTime,
          homeTeam,
          awayTeam,
          handicap: hasMiddle ? middle : "",
          awayOdds: !hasMiddle && hasRight ? farRight : hasRight ? farRight : "",
          homeHasArrow: hasMiddle && !hasRight,
          awayHasArrow: hasRight && !hasMiddle,
          goalLine: "",
          goalDown: "",
          overOdds: "",
          underOdds: "",
        });
      }
    }
  }

  return normalizeScannedMatches(drafts, sheetType);
}

