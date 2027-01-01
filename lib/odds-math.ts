/**
 * Deterministic Myanmar & Asian Handicap Odds Math Engine.
 *
 * Converts traditional Burmese odds notation ("=", "1 -50", "2 +65", "3 -",
 * "3 =", "G ↑ / G ↓") and Asian Handicap / decimal lines ("-0.75", "0/0.5",
 * "2.5/3") onto a single comparable 200-point-per-goal scale:
 *   - 1 full goal = 200 water points (because 100% water = 0.5 goal step:
 *     "= -50" = 0.25, "= -100 / 1 +100" = 0.50, "1 +50" = 0.75, "1 =" = 1.00).
 *   - All discrepancy flags, water gaps, and bilingual analysis notes are
 *     computed deterministically in code with zero LLM math hallucination.
 */

import type { LeagueTeamNames } from "./team-names-types.ts";
import { registryKey } from "./team-names-types.ts";
import { teamNameKey, type ScannedMatchRow } from "./scan-utils.ts";

export interface ParsedOddsValue {
  raw: string;
  format: "myanmar" | "asian";
  baseGoals: number;
  water: number;
  /** Magnitude in 200-points-per-goal units (1 goal = 200, 10% water = 10). */
  score200: number;
  /** Sign from Asian Handicap if explicit ("-0.75" -> -1, "+0.5" -> +1), else 1. */
  sign: 1 | -1;
}

export interface OddsComparisonDetail {
  handicap: string;
  homeOdds: string;
  awayOdds: string;
  goalLine: string;
  goalDown: string;
  overOdds: string;
  underOdds: string;
}

export interface OutcomePayoutRow {
  market: "body" | "goal";
  label: string;
  /** Local primary side payout % strictly clamped to [-100, +100]. */
  localPct: number | null;
  /** Local secondary side (G↓ or lower Body, same perspective) payout % in [-100, +100]. */
  localAltPct?: number | null;
  /** Online / 555mix payout % strictly clamped to [-100, +100]. */
  onlinePct: number | null;
  /** Payout difference between Local primary and Online on this outcome. */
  diffPct: number | null;
  /** Which side perspective is shown ("home" | "away" | "over"). */
  perspective?: "home" | "away" | "over";
}

export interface MatchComparisonItem {
  id: string;
  time: string;
  homeTeam: string;
  awayTeam: string;
  local: OddsComparisonDetail;
  online: OddsComparisonDetail;
  status: "MATCHED" | "UNMATCHED_ONLINE";
  hasDiscrepancy: boolean;
  discrepancyNote: string;
  /** Continuous Myanmar body diff (ပြား) vs local home side. */
  bodyGapHomeUnits?: number | null;
  /** Continuous Myanmar body diff (ပြား) vs local away side. */
  bodyGapAwayUnits?: number | null;
  /** The 555mix/online body value used for comparison. */
  bodyOnlineRaw?: string | null;
  /** Primary Body diff (ပြား) on the corresponding/favored side (or full flip diff). */
  bodyFavGapUnits?: number | null;
  /** True whole-goal Body line difference (≥ 200 ပြား = 1 လုံး). */
  bodyLineDiff?: number | null;
  /** True when either Body side is marked closed (ပိတ်). */
  isClosedBody?: boolean;
  /** True when 555mix Body falls outside Local's 2-sided spread. */
  bodyOutsideLocalSpread?: boolean;
  /** How many ပြား 555mix Body sits outside Local's spread (0 if inside). */
  bodyOutsideUnits?: number | null;
  /** Continuous Goal diff (ပြား) vs local G↑ (Over). */
  goalGapOverUnits?: number | null;
  /** Continuous Goal diff (ပြား) vs local G↓ (Under converted to Over-equivalent). */
  goalGapUnderUnits?: number | null;
  /** True whole-goal line difference (≥ 200 ပြား = 1 လုံး). */
  goalLineDiff?: number | null;
  /** True when either Goal side is marked closed (ပိတ်). */
  isClosedGoal?: boolean;
  /** True when 555mix Goal falls outside Local's G↑/G↓ spread. */
  goalOutsideLocalSpread?: boolean;
  /** How many ပြား 555mix Goal sits outside Local's spread (0 if inside). */
  goalOutsideUnits?: number | null;
  /** The 555mix/online goal value used for comparison. */
  goalOnlineRaw?: string | null;
  /** Exact per-outcome payout % comparison rows (each payout in -100%..+100%). */
  outcomeRows?: OutcomePayoutRow[];
  /** Legacy fields (kept for compatibility). */
  bodyGapWater?: number | null;
  goalGapWater?: number | null;
  bodyAdvantageSide?: "local" | "online" | "even" | "flip" | null;
  bodyAdvantagePct?: number | null;
  bodyFavSide?: "home" | "away" | "level" | null;
  goalAdvantageSide?: "local" | "online" | "even" | null;
  goalAdvantagePct?: number | null;
  matchMethod?: "exact" | "registry" | "fuzzy" | "ai" | "unmatched";
}

export interface ComparisonSummaryOutput {
  summary: string;
  matches: MatchComparisonItem[];
  stats: {
    totalLocal: number;
    matched: number;
    unmatched: number;
    discrepant: number;
    aiMatchedCount: number;
  };
}

/**
 * Parses a Myanmar odds token ("=", "= -50", "1 -70", "2 +65", "3 -", "3 =")
 * or an Asian/decimal handicap ("-0.75", "0/0.5", "2.5/3", "2.75").
 */
export function parseOddsLine(raw?: string | null): ParsedOddsValue | null {
  const cleaned = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!cleaned) return null;

  // Asian split line e.g. "0/0.5", "-0.5/1", "2.5/3"
  const splitMatch = cleaned.match(/^([+-]?\d+(?:\.\d+)?)\s*\/\s*([+-]?\d+(?:\.\d+)?)$/);
  if (splitMatch) {
    const a = Number(splitMatch[1]);
    const b = Number(splitMatch[2]);
    if (Number.isFinite(a) && Number.isFinite(b)) {
      const sign: 1 | -1 = a < 0 || cleaned.startsWith("-") ? -1 : 1;
      const magA = Math.abs(a);
      const magB = Math.abs(b);
      const avg = (magA + magB) / 2;
      return {
        raw: cleaned,
        format: "asian",
        baseGoals: avg,
        water: 0,
        score200: Math.round(avg * 200),
        sign,
      };
    }
  }

  // Myanmar zero-water or bare-dash shorthand: "=", "= =", "= -", "1 =", "2 -", "3 -"
  // Note: bare "-" means full minus (-100 ပြား), e.g. "= -" = 0.50 (100), "3 -" = 3.50 (700).
  const mmZero = cleaned.match(/^(\d+|=)\s*([+\-=])?$/);
  if (mmZero) {
    const baseGoals = mmZero[1] === "=" ? 0 : Number(mmZero[1]);
    const op = mmZero[2] ?? "";
    if (Number.isFinite(baseGoals)) {
      const water = op === "-" ? -100 : 0;
      return {
        raw: cleaned,
        format: "myanmar",
        baseGoals,
        water,
        score200: Math.round(baseGoals * 200 - water),
        sign: 1,
      };
    }
  }

  // Myanmar standard notation: "1 -50", "2 +65", "= -65", "= +40", "3 -20"
  const mmStd = cleaned.match(/^(\d+|=)\s*([+\-=])\s*(\d+)$/);
  if (mmStd) {
    const baseGoals = mmStd[1] === "=" ? 0 : Number(mmStd[1]);
    const op = mmStd[2];
    const pts = Number(mmStd[3]);
    if (Number.isFinite(baseGoals) && Number.isFinite(pts)) {
      const water = op === "+" ? pts : op === "-" ? -pts : 0;
      return {
        raw: cleaned,
        format: "myanmar",
        baseGoals,
        water,
        score200: Math.round(baseGoals * 200 - water),
        sign: 1,
      };
    }
  }

  // Decimal Asian line e.g. "-0.75", "+1.25", "2.75"
  const decMatch = cleaned.match(/^([+-]?\d+(?:\.\d+)?)$/);
  if (decMatch) {
    const num = Number(decMatch[1]);
    if (Number.isFinite(num)) {
      const sign: 1 | -1 = num < 0 ? -1 : 1;
      const mag = Math.abs(num);
      return {
        raw: cleaned,
        format: "asian",
        baseGoals: mag,
        water: 0,
        score200: Math.round(mag * 200),
        sign,
      };
    }
  }

  return null;
}

/**
 * Converts Local `G ↓` (Goal Under) into Over-equivalent 200-pt scale so it
 * can be compared directly with `G ↑` and Online `G`:
 *   "3 +30" (Under wins +30% at 3) → Over-equivalent 630 (3 -30 fair)
 *   "3 -80" (Under loses 80% at 3) → Over-equivalent 520 (3 +80 fair)
 */
export function parseGoalUnderOverEquivalent(raw?: string | null): ParsedOddsValue | null {
  const parsed = parseOddsLine(raw);
  if (!parsed) return null;
  if (parsed.format !== "myanmar") return parsed;
  return {
    ...parsed,
    score200: Math.round(parsed.baseGoals * 200 + parsed.water),
  };
}

export interface BodyPosition {
  upperSide: "home" | "away" | "level";
  /** Home-perspective signed score200: + means Home gives goals, - means Away gives goals. */
  upperSigned200: number | null;
  /** Secondary (lower-side) Home-perspective signed score200 if Local sheet provides both Body 1 & Body 2. */
  lowerSigned200: number | null;
  upperRaw: string;
}

/** Extracts Home-perspective signed Body line(s) from a 7-column scanned row. */
export function extractBodyPosition(row: Partial<ScannedMatchRow>): BodyPosition {
  const homeBody = String(row.handicap ?? "").trim();
  const awayBody = String(row.awayOdds ?? "").trim();
  const homeArrow = row.homeHasArrow === true;
  const awayArrow = row.awayHasArrow === true;

  let upperSide: "home" | "away" | "level" = "level";
  if (awayArrow && !homeArrow) upperSide = "away";
  else if (homeArrow && !awayArrow) upperSide = "home";
  else if (homeBody && !awayBody) upperSide = "home";
  else if (awayBody && !homeBody) upperSide = "away";

  const pHome = parseOddsLine(homeBody);
  const pAway = parseOddsLine(awayBody);

  if (upperSide === "home") {
    const upperSigned200 = pHome ? pHome.score200 : null;
    // Lower side is Away: "+water" on lower means easier for Away = tighter Home line?
    // On Local: Home "1 -70" (270), Away "1 +50" -> lower line is 1*200 + 50 = 250.
    const lowerSigned200 = pAway
      ? pAway.format === "myanmar"
        ? Math.round(pAway.baseGoals * 200 + pAway.water)
        : pAway.score200
      : null;
    return { upperSide, upperSigned200, lowerSigned200, upperRaw: homeBody };
  }

  if (upperSide === "away") {
    const upperSigned200 = pAway ? -pAway.score200 : null;
    const lowerSigned200 = pHome
      ? pHome.format === "myanmar"
        ? -Math.round(pHome.baseGoals * 200 + pHome.water)
        : -pHome.score200
      : null;
    return { upperSide, upperSigned200, lowerSigned200, upperRaw: awayBody };
  }

  // Level ball ("= -10" / "= -10"): upperSide = "level", score ~ 0..small
  const levelParsed = pHome ?? pAway;
  const upperSigned200 = levelParsed
    ? levelParsed.format === "asian"
      ? levelParsed.sign * levelParsed.score200
      : levelParsed.score200 === 0
      ? 0
      : levelParsed.score200
    : null;
  return { upperSide: "level", upperSigned200, lowerSigned200: null, upperRaw: homeBody || awayBody };
}

export interface GoalPosition {
  over200: number | null;
  underEquiv200: number | null;
}

export function extractGoalPosition(row: Partial<ScannedMatchRow>): GoalPosition {
  const gUp = parseOddsLine(row.goalLine || row.overOdds);
  const gDown = parseGoalUnderOverEquivalent(row.goalDown || row.underOdds);
  return {
    over200: gUp ? gUp.score200 : null,
    underEquiv200: gDown ? gDown.score200 : null,
  };
}

// Myanmar method: 1 chet = 10 units, 1 level = 100 units. Normal pair margin = 20 units (2 chet).
// Flag when gap >= 15 units (1.5 chet) and outside spread, or >= 25 units (2.5 chet) absolute.
const DISCREPANCY_THRESHOLD_WATER = 15;

/**
 * Myanmar odds gap in "ချက်" (1 chet = 10 units = 10 water points).
 * Standard pair margin = 20 units = 2 chet.
 * Examples: 40 units = 4 chet, 20 units = 2 chet.
 */
function formatWaterGap(points: number, language: "mm" | "en" = "mm"): string {
  const abs = Math.abs(points);
  const chet = abs / 10;
  const s = Number.isInteger(chet) ? String(chet) : chet.toFixed(2).replace(/\.?0+$/, "");
  return language === "mm" ? `${s} ချက်` : `${s} chet`;
}

export interface PairEvaluation {
  hasDiscrepancy: boolean;
  bodyGapHomeUnits: number | null;
  bodyGapAwayUnits: number | null;
  bodyOnlineRaw: string | null;
  bodyFavGapUnits: number | null;
  bodyLineDiff: number | null;
  isClosedBody: boolean;
  bodyOutsideLocalSpread: boolean;
  bodyOutsideUnits: number | null;
  goalGapOverUnits: number | null;
  goalGapUnderUnits: number | null;
  goalLineDiff: number | null;
  isClosedGoal: boolean;
  goalOutsideLocalSpread: boolean;
  goalOutsideUnits: number | null;
  goalOnlineRaw: string | null;
  outcomeRows: OutcomePayoutRow[];
  bodyGapWater: number | null;
  goalGapWater: number | null;
  bodyAdvantageSide: "local" | "online" | "even" | "flip" | null;
  bodyAdvantagePct: number | null;
  bodyFavSide: "home" | "away" | "level" | null;
  goalAdvantageSide: "local" | "online" | "even" | null;
  goalAdvantagePct: number | null;
  discrepancyNote: string;
}

/**
 * Evaluates Body + Goal Line differences between a Local baseline row and an
 * Online direct-odds row. Deterministic and exact.
 */
interface MyanmarParsedToken {
  level: number;
  water: number; // signed: +30, -50, 0
  isDrawLose: boolean; // "=-" special base
}

/**
 * Parses a Myanmar odds token into level+signed-water.
 * "1 +5" -> {level:1,water:+5}, "1 =" -> {level:1,water:0},
 * "3 -" / "= -" -> {level:3/0,water:-100}, "= -0" -> {level:0,water:0}.
 */
export function parseMyanmarToken(raw?: string | null): MyanmarParsedToken | null {
  const cleaned = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!cleaned) return null;
  const m = cleaned.match(/^(\d+|=)\s*([+\-=])?\s*(\d+)?$/);
  if (!m) return null;
  const level = m[1] === "=" ? 0 : Number(m[1]);
  if (!Number.isFinite(level)) return null;
  const op = m[2] ?? "";
  const pts = m[3] != null ? Number(m[3]) : 0;
  if (!Number.isFinite(pts)) return null;
  const isBareDash = op === "-" && m[3] == null;
  const isDrawPush = m[1] === "=" && (op === "" || op === "=") && m[3] == null;
  let water = op === "+" ? pts : op === "-" ? -pts : 0;
  if (isBareDash) water = -100; // "3 -" and "= -" both represent full minus (-100 ပြား)
  if (water === 0) water = 0; // avoid -0
  return { level, water, isDrawLose: isDrawPush };
}

/**
 * Continuous Myanmar odds difference in ပြား on the 200-pt-per-goal scale.
 * Seam rule: "2 -100" ("2 -") === "3 +100" === 500 (2.50 goals).
 * Works cleanly for both Myanmar and Asian/decimal lines.
 */
export function myanmarOddsDiffUnits(aRaw?: string | null, bRaw?: string | null): number | null {
  const pa = parseOddsLine(aRaw);
  const pb = parseOddsLine(bRaw);
  if (!pa || !pb) return null;
  return Math.abs(pa.score200 - pb.score200);
}

/**
 * Returns the true payout percentage strictly clamped to [-100, +100] at an
 * integer outcome `k` (total goals for Goal market, or goal margin for Body).
 *
 * Example:
 * - pos200 = 220 ("1 -20"): k=0 -> -100%, k=1 -> -20%, k=2 -> +100%
 * - pos200 = 195 ("1 +5"):  k=0 -> -100%, k=1 -> +5%,  k=2 -> +100%
 * - pos200 = 500 ("2 -100" / "3 +100"): k=2 -> -100%, k=3 -> +100%
 */
export function payoutPctFromPos200(pos200: number, k: number): number {
  const level = Math.round(pos200 / 200);
  const rawWater = Math.round(level * 200 - pos200);
  const water = Math.max(-100, Math.min(100, rawWater)) || 0;
  if (k > level) return 100;
  if (k < level) return -100;
  return water;
}

function formatOutcomeLabel(market: "body" | "goal", k: number, language: "mm" | "en"): string {
  if (market === "goal") {
    return language === "mm" ? `${k} ဂိုး` : `${k} goals`;
  }
  if (k === 0) return language === "mm" ? "သရေ" : "Draw";
  if (k > 0) return language === "mm" ? `+${k} ဂိုးကွာ` : `+${k} goal${k > 1 ? "s" : ""}`;
  return language === "mm" ? `${k} ဂိုးကွာ` : `${k} goal${Math.abs(k) > 1 ? "s" : ""}`;
}

function buildOutcomePayoutRows(params: {
  market: "body" | "goal";
  localPos200: number | null;
  localAltPos200?: number | null;
  onlinePos200: number | null;
  perspective: "home" | "away" | "over";
  language: "mm" | "en";
}): OutcomePayoutRow[] {
  const { market, localPos200, localAltPos200 = null, onlinePos200, perspective, language } = params;
  if (localPos200 === null || onlinePos200 === null) return [];

  const minPos = Math.min(localPos200, onlinePos200, localAltPos200 ?? localPos200);
  const maxPos = Math.max(localPos200, onlinePos200, localAltPos200 ?? localPos200);
  const startK = Math.max(market === "goal" ? 0 : -6, Math.floor(minPos / 200) - 1);
  const endK = Math.min(market === "goal" ? 12 : 6, Math.ceil(maxPos / 200) + 1);

  const candidates: Array<OutcomePayoutRow & { sortWeight: number }> = [];
  for (let k = startK; k <= endK; k++) {
    const localPct = payoutPctFromPos200(localPos200, k);
    const onlinePct = payoutPctFromPos200(onlinePos200, k);
    const localAltPct = localAltPos200 !== null ? payoutPctFromPos200(localAltPos200, k) : null;
    const diffPct = Math.abs(onlinePct - localPct);
    const altDiff = localAltPct !== null ? Math.abs(onlinePct - localAltPct) : 0;
    const sortWeight = Math.max(diffPct, altDiff);
    if (sortWeight === 0) continue;
    candidates.push({
      market,
      label: formatOutcomeLabel(market, k, language),
      localPct,
      localAltPct,
      onlinePct,
      diffPct,
      perspective,
      sortWeight,
    });
  }

  return candidates.slice(0, 3).map(({ sortWeight: _w, ...row }) => row);
}

function pickOnlineBodyRaw(row: Partial<ScannedMatchRow>): string {
  const h = String(row.handicap ?? "").trim();
  const ho = String(row.homeOdds ?? "").trim();
  const a = String(row.awayOdds ?? "").trim();
  if (row.homeHasArrow && (h || ho)) return h || ho;
  if (row.awayHasArrow && a) return a;
  if (h) return h;
  if (ho) return ho;
  if (a) return a;
  return "";
}

function pickOnlineGoalRaw(row: Partial<ScannedMatchRow>): string {
  const g = String(row.goalLine ?? "").trim();
  const o = String(row.overOdds ?? "").trim();
  if (g) return g;
  if (o) return o;
  return "";
}

function parseBodyLowerEquivalent(raw?: string | null): number | null {
  const parsed = parseOddsLine(raw);
  if (!parsed) return null;
  if (parsed.format !== "myanmar") return parsed.score200;
  return Math.round(parsed.baseGoals * 200 + parsed.water);
}

function isClosedOddsToken(raw?: string | null): boolean {
  const s = String(raw ?? "").trim();
  if (!s) return false;
  return s.includes("ပိတ်") || /^(?:closed|close|suspended|void)$/i.test(s);
}

/**
 * Body + Goal comparison per Arzin spec.
 * Body: 555mix single value vs Local corresponding side + handicap line diff + arrow-flip & closed (ပိတ်) flags.
 * Goal: 555mix single value vs Local G↑ (goalLine) and G↓ (goalDown) + line diff + closed (ပိတ်) flags.
 */
export function evaluateOddsPair(
  localRow: Partial<ScannedMatchRow>,
  onlineRow: Partial<ScannedMatchRow>,
  language: "mm" | "en" = "mm"
): PairEvaluation {
  const notes: string[] = [];
  let hasDiscrepancy = false;
  const outcomeRows: OutcomePayoutRow[] = [];

  const localHome = String(localRow.handicap ?? "").trim();
  const localAway = String(localRow.awayOdds ?? "").trim();
  const onlineBody = pickOnlineBodyRaw(onlineRow);

  const localHomeClosed = isClosedOddsToken(localHome);
  const localAwayClosed = isClosedOddsToken(localAway);
  const hasAnyLocalBody = Boolean(localHome || localAway);
  const localAllBodyClosed = hasAnyLocalBody && (!localHome || localHomeClosed) && (!localAway || localAwayClosed);
  const localPartialBodyClosed = (localHomeClosed || localAwayClosed) && !localAllBodyClosed;
  const onlineBodyClosed = isClosedOddsToken(onlineBody);
  const isClosedBody = localAllBodyClosed || localPartialBodyClosed || onlineBodyClosed;

  const localFavSide: "home" | "away" | null = localRow.homeHasArrow && !localRow.awayHasArrow
    ? "home"
    : localRow.awayHasArrow && !localRow.homeHasArrow
    ? "away"
    : localHome && !localHomeClosed && (!localAway || localAwayClosed)
    ? "home"
    : localAway && !localAwayClosed && (!localHome || localHomeClosed)
    ? "away"
    : null;

  const hasOnlineHome =
    Boolean(String(onlineRow.handicap ?? onlineRow.homeOdds ?? "").trim()) &&
    !isClosedOddsToken(onlineRow.handicap || onlineRow.homeOdds);
  const hasOnlineAway =
    Boolean(String(onlineRow.awayOdds ?? "").trim()) && !isClosedOddsToken(onlineRow.awayOdds);
  const onlineFavSide: "home" | "away" | null = onlineRow.homeHasArrow && !onlineRow.awayHasArrow
    ? "home"
    : onlineRow.awayHasArrow && !onlineRow.homeHasArrow
    ? "away"
    : hasOnlineHome && !hasOnlineAway
    ? "home"
    : hasOnlineAway && !hasOnlineHome
    ? "away"
    : null;

  const isBodySideFlip = Boolean(
    !localAllBodyClosed &&
      !onlineBodyClosed &&
      localFavSide &&
      onlineFavSide &&
      localFavSide !== onlineFavSide
  );

  // Convert Body lines onto a continuous 200-pt-per-goal Home-perspective axis:
  //   positive = Home gives goals / pays lower water; negative = Away gives goals.
  const onlineParsed = !onlineBodyClosed && onlineBody ? parseOddsLine(onlineBody) : null;
  let onlineSigned200: number | null = null;
  if (onlineParsed) {
    if (onlineFavSide === "away") onlineSigned200 = -onlineParsed.score200;
    else if (onlineFavSide === "home") onlineSigned200 = onlineParsed.score200;
    else if (onlineParsed.format === "asian") onlineSigned200 = onlineParsed.sign * onlineParsed.score200;
    else if (localFavSide === "away") onlineSigned200 = -onlineParsed.score200;
    else onlineSigned200 = onlineParsed.score200;
  }

  let localHomeSigned200: number | null = null;
  let localAwaySigned200: number | null = null;
  if (localFavSide === "away") {
    const awayParsed = localAway && !localAwayClosed ? parseOddsLine(localAway) : null;
    localAwaySigned200 = awayParsed ? -awayParsed.score200 : null;
    const homeLower = localHome && !localHomeClosed ? parseBodyLowerEquivalent(localHome) : null;
    localHomeSigned200 = homeLower !== null ? -homeLower : null;
  } else {
    const homeParsed = localHome && !localHomeClosed ? parseOddsLine(localHome) : null;
    localHomeSigned200 = homeParsed ? homeParsed.score200 : null;
    const awayLower = localAway && !localAwayClosed ? parseBodyLowerEquivalent(localAway) : null;
    localAwaySigned200 = awayLower !== null ? awayLower : null;
  }

  const bodyGapHomeUnits =
    onlineSigned200 !== null && localHomeSigned200 !== null
      ? Math.abs(onlineSigned200 - localHomeSigned200)
      : null;
  const bodyGapAwayUnits =
    onlineSigned200 !== null && localAwaySigned200 !== null
      ? Math.abs(onlineSigned200 - localAwaySigned200)
      : null;

  let bodyFavGapUnits: number | null = null;
  let primarySide: "home" | "away" | null = null;
  if (isBodySideFlip) {
    // On a side flip, compare each book's favored (↑) line in Home perspective so
    // Local ↑Home (= -20) vs 555mix ↑Away (= -20) yields 40 ပြား (not 0).
    if (localFavSide === "home" && bodyGapHomeUnits !== null) {
      bodyFavGapUnits = bodyGapHomeUnits;
      primarySide = "home";
    } else if (localFavSide === "away" && bodyGapAwayUnits !== null) {
      bodyFavGapUnits = bodyGapAwayUnits;
      primarySide = "away";
    } else if (bodyGapHomeUnits !== null) {
      bodyFavGapUnits = bodyGapHomeUnits;
      primarySide = "home";
    } else if (bodyGapAwayUnits !== null) {
      bodyFavGapUnits = bodyGapAwayUnits;
      primarySide = "away";
    }
  } else if (onlineFavSide === "home" && bodyGapHomeUnits !== null) {
    bodyFavGapUnits = bodyGapHomeUnits;
    primarySide = "home";
  } else if (onlineFavSide === "away" && bodyGapAwayUnits !== null) {
    bodyFavGapUnits = bodyGapAwayUnits;
    primarySide = "away";
  } else if (localFavSide === "home" && bodyGapHomeUnits !== null) {
    bodyFavGapUnits = bodyGapHomeUnits;
    primarySide = "home";
  } else if (localFavSide === "away" && bodyGapAwayUnits !== null) {
    bodyFavGapUnits = bodyGapAwayUnits;
    primarySide = "away";
  } else if (bodyGapAwayUnits !== null) {
    bodyFavGapUnits = bodyGapAwayUnits;
    primarySide = "away";
  } else if (bodyGapHomeUnits !== null) {
    bodyFavGapUnits = bodyGapHomeUnits;
    primarySide = "home";
  }

  let bodyOutsideLocalSpread = false;
  let bodyOutsideUnits: number | null = null;
  if (onlineSigned200 !== null && localHomeSigned200 !== null && localAwaySigned200 !== null) {
    const low = Math.min(localHomeSigned200, localAwaySigned200);
    const high = Math.max(localHomeSigned200, localAwaySigned200);
    if (onlineSigned200 < low) {
      bodyOutsideLocalSpread = true;
      bodyOutsideUnits = low - onlineSigned200;
    } else if (onlineSigned200 > high) {
      bodyOutsideLocalSpread = true;
      bodyOutsideUnits = onlineSigned200 - high;
    }
  }

  const bodyLineDiff = bodyFavGapUnits !== null ? Math.floor(bodyFavGapUnits / 200) : null;
  const bodyGapWater: number | null = bodyFavGapUnits;
  const bodyAdvantagePct = bodyGapWater !== null ? Math.round(Math.abs(bodyGapWater)) : null;
  const bodyAdvantageSide: "local" | "online" | "even" | "flip" | null = isBodySideFlip
    ? "flip"
    : bodyGapWater === null && (bodyLineDiff === null || bodyLineDiff === 0)
    ? null
    : bodyGapWater === 0
    ? "even"
    : "online";

  // Build Body outcome payout breakdown (capped strictly in [-100, +100]%).
  if (onlineSigned200 !== null && primarySide) {
    if (isBodySideFlip) {
      const localPos = localFavSide === "away" ? localAwaySigned200 : localHomeSigned200;
      const localAlt = localFavSide === "away" ? localHomeSigned200 : localAwaySigned200;
      outcomeRows.push(
        ...buildOutcomePayoutRows({
          market: "body",
          localPos200: localPos,
          localAltPos200: localAlt,
          onlinePos200: onlineSigned200,
          perspective: "home",
          language,
        })
      );
    } else if (primarySide === "away") {
      outcomeRows.push(
        ...buildOutcomePayoutRows({
          market: "body",
          localPos200: localAwaySigned200 !== null ? -localAwaySigned200 : null,
          localAltPos200: localHomeSigned200 !== null ? -localHomeSigned200 : null,
          onlinePos200: -onlineSigned200,
          perspective: "away",
          language,
        })
      );
    } else {
      outcomeRows.push(
        ...buildOutcomePayoutRows({
          market: "body",
          localPos200: localHomeSigned200,
          localAltPos200: localAwaySigned200,
          onlinePos200: onlineSigned200,
          perspective: "home",
          language,
        })
      );
    }
  }

  const bodyParts: string[] = [];
  if (localAllBodyClosed && onlineBodyClosed) {
    bodyParts.push(language === "mm" ? "Body နှစ်ဖက်လုံး ပိတ်" : "Body closed on both");
  } else {
    if (localAllBodyClosed) {
      hasDiscrepancy = true;
      bodyParts.push(
        language === "mm"
          ? `Body Local ပိတ်${onlineBody ? ` (555mix: ${onlineBody})` : ""}`
          : `Body closed on Local${onlineBody ? ` (555mix: ${onlineBody})` : ""}`
      );
    } else if (onlineBodyClosed) {
      hasDiscrepancy = true;
      const openLocal = !localHomeClosed && localHome ? localHome : !localAwayClosed && localAway ? localAway : "";
      bodyParts.push(
        language === "mm"
          ? `Body 555mix ပိတ်${openLocal ? ` (Local: ${openLocal})` : ""}`
          : `Body closed on 555mix${openLocal ? ` (Local: ${openLocal})` : ""}`
      );
    } else {
      if (localHomeClosed) {
        hasDiscrepancy = true;
        bodyParts.push(language === "mm" ? "Body အိမ် ပိတ်" : "Body home closed");
      }
      if (localAwayClosed) {
        hasDiscrepancy = true;
        bodyParts.push(language === "mm" ? "Body အဝေး ပိတ်" : "Body away closed");
      }
    }

    if (!localAllBodyClosed && !onlineBodyClosed) {
      if (bodyLineDiff !== null && bodyLineDiff > 0) {
        hasDiscrepancy = true;
        bodyParts.push(
          language === "mm"
            ? `Body မျဉ်း ${bodyLineDiff} လုံး ကွာ`
            : `Body line diff ${bodyLineDiff}`
        );
      }
      if (bodyFavGapUnits !== null && primarySide) {
        const favLocal = primarySide === "away" ? localAway : localHome;
        const sideLabel =
          primarySide === "away"
            ? language === "mm" ? "အောက်" : "away"
            : language === "mm" ? "အပေါ်" : "home";
        bodyParts.push(
          language === "mm"
            ? `Body ${sideLabel} ${favLocal || "-"} ↔ ${onlineBody} = ${bodyFavGapUnits} ပြား`
            : `Body ${sideLabel} ${favLocal || "-"} vs ${onlineBody} = ${bodyFavGapUnits} units`
        );
        if (primarySide === "away" && bodyGapHomeUnits !== null && bodyGapHomeUnits !== bodyFavGapUnits) {
          bodyParts.push(
            language === "mm"
              ? `(အိမ် ${localHome || "-"} ↔ ${bodyGapHomeUnits} ပြား)`
              : `(home ${localHome || "-"} = ${bodyGapHomeUnits})`
          );
        } else if (primarySide === "home" && bodyGapAwayUnits !== null && bodyGapAwayUnits !== bodyFavGapUnits) {
          bodyParts.push(
            language === "mm"
              ? `(အဝေး ${localAway || "-"} ↔ ${bodyGapAwayUnits} ပြား)`
              : `(away ${localAway || "-"} = ${bodyGapAwayUnits})`
          );
        }
      }
      if (bodyOutsideLocalSpread && bodyOutsideUnits !== null && bodyOutsideUnits > 0) {
        bodyParts.push(
          language === "mm"
            ? `Local ပြားကြားအပြင် ${bodyOutsideUnits} ပြား`
            : `${bodyOutsideUnits}u outside Local spread`
        );
      }
      if (isBodySideFlip) {
        hasDiscrepancy = true;
        const lSide = localFavSide === "home" ? (language === "mm" ? "အိမ်" : "home") : (language === "mm" ? "အဝေး" : "away");
        const oSide = onlineFavSide === "home" ? (language === "mm" ? "အိမ်" : "home") : (language === "mm" ? "အဝေး" : "away");
        bodyParts.push(
          language === "mm"
            ? `↑ ဘက်ပြောင်းနေ (Local: ${lSide}, 555mix: ${oSide})`
            : `↑ favorite flip (Local: ${lSide}, 555mix: ${oSide})`
        );
      }
      if ((bodyFavGapUnits ?? 0) >= DISCREPANCY_THRESHOLD_WATER) {
        hasDiscrepancy = true;
      }
    }
  }
  if (bodyParts.length > 0) {
    notes.push(bodyParts.join(" | "));
  } else if (localHome || localAway || onlineBody) {
    notes.push(
      language === "mm"
        ? `Body ဂဏန်းမပြည့်စုံ (${localHome || localAway || "-"} vs ${onlineBody || "-"})`
        : `Body partial (${localHome || localAway || "-"} vs ${onlineBody || "-"})`
    );
  }

  // --- Goal: continuous 200-pt Over-equivalent comparison (2 -100 === 3 +100 === 2.50 goals) ---
  const onlineGoal = pickOnlineGoalRaw(onlineRow);
  const localGoalUp = String(localRow.goalLine ?? "").trim();
  const localGoalDown = String(localRow.goalDown ?? "").trim();
  const localGoalUpClosed = isClosedOddsToken(localGoalUp);
  const localGoalDownClosed = isClosedOddsToken(localGoalDown);
  const hasAnyLocalGoal = Boolean(localGoalUp || localGoalDown);
  const localAllGoalClosed =
    hasAnyLocalGoal && (!localGoalUp || localGoalUpClosed) && (!localGoalDown || localGoalDownClosed);
  const localPartialGoalClosed = (localGoalUpClosed || localGoalDownClosed) && !localAllGoalClosed;
  const onlineGoalClosed = isClosedOddsToken(onlineGoal);
  const isClosedGoal = localAllGoalClosed || localPartialGoalClosed || onlineGoalClosed;

  const onlineOverParsed = !onlineGoalClosed && onlineGoal ? parseOddsLine(onlineGoal) : null;
  const onlineOver200 = onlineOverParsed ? onlineOverParsed.score200 : null;
  const localOverParsed = !localGoalUpClosed && localGoalUp ? parseOddsLine(localGoalUp) : null;
  const localOver200 = localOverParsed ? localOverParsed.score200 : null;
  const localUnderParsed =
    !localGoalDownClosed && localGoalDown ? parseGoalUnderOverEquivalent(localGoalDown) : null;
  const localUnderOver200 = localUnderParsed ? localUnderParsed.score200 : null;

  const goalGapOverUnits =
    onlineOver200 !== null && localOver200 !== null ? Math.abs(onlineOver200 - localOver200) : null;
  const goalGapUnderUnits =
    onlineOver200 !== null && localUnderOver200 !== null
      ? Math.abs(onlineOver200 - localUnderOver200)
      : null;

  let goalOutsideLocalSpread = false;
  let goalOutsideUnits: number | null = null;
  if (onlineOver200 !== null && localOver200 !== null && localUnderOver200 !== null) {
    const low = Math.min(localOver200, localUnderOver200);
    const high = Math.max(localOver200, localUnderOver200);
    if (onlineOver200 < low) {
      goalOutsideLocalSpread = true;
      goalOutsideUnits = low - onlineOver200;
    } else if (onlineOver200 > high) {
      goalOutsideLocalSpread = true;
      goalOutsideUnits = onlineOver200 - high;
    }
  }

  const primaryGoalGap = goalGapOverUnits ?? goalGapUnderUnits;
  const maxGoalGap =
    goalGapOverUnits !== null || goalGapUnderUnits !== null
      ? Math.max(goalGapOverUnits ?? 0, goalGapUnderUnits ?? 0)
      : null;
  const goalLineDiff = primaryGoalGap !== null ? Math.floor(primaryGoalGap / 200) : null;

  if (onlineOver200 !== null && (localOver200 !== null || localUnderOver200 !== null)) {
    outcomeRows.push(
      ...buildOutcomePayoutRows({
        market: "goal",
        localPos200: localOver200 ?? localUnderOver200,
        localAltPos200: localOver200 !== null ? localUnderOver200 : null,
        onlinePos200: onlineOver200,
        perspective: "over",
        language,
      })
    );
  }

  const goalParts: string[] = [];
  if (localAllGoalClosed && onlineGoalClosed) {
    goalParts.push(language === "mm" ? "Goal နှစ်ဖက်လုံး ပိတ်" : "Goal closed on both");
  } else {
    if (localAllGoalClosed) {
      hasDiscrepancy = true;
      goalParts.push(
        language === "mm"
          ? `Goal Local ပိတ်${onlineGoal ? ` (555mix: ${onlineGoal})` : ""}`
          : `Goal closed on Local${onlineGoal ? ` (555mix: ${onlineGoal})` : ""}`
      );
    } else if (onlineGoalClosed) {
      hasDiscrepancy = true;
      const openLocal = !localGoalUpClosed && localGoalUp ? localGoalUp : !localGoalDownClosed && localGoalDown ? localGoalDown : "";
      goalParts.push(
        language === "mm"
          ? `Goal 555mix ပိတ်${openLocal ? ` (Local: ${openLocal})` : ""}`
          : `Goal closed on 555mix${openLocal ? ` (Local: ${openLocal})` : ""}`
      );
    } else {
      if (localGoalUpClosed) {
        hasDiscrepancy = true;
        goalParts.push(language === "mm" ? "G↑ ပိတ်" : "G↑ closed");
      }
      if (localGoalDownClosed) {
        hasDiscrepancy = true;
        goalParts.push(language === "mm" ? "G↓ ပိတ်" : "G↓ closed");
      }
    }

    if (!localAllGoalClosed && !onlineGoalClosed) {
      if (goalLineDiff !== null && goalLineDiff > 0) {
        hasDiscrepancy = true;
        goalParts.push(
          language === "mm"
            ? `Goal မျဉ်း ${goalLineDiff} လုံး ကွာ`
            : `Goal line diff ${goalLineDiff}`
        );
      }
      if (goalGapOverUnits !== null) {
        goalParts.push(
          language === "mm"
            ? `G↑ ${localGoalUp} ↔ ${onlineGoal} = ${goalGapOverUnits} ပြား`
            : `G↑ ${localGoalUp} vs ${onlineGoal} = ${goalGapOverUnits}u`
        );
      }
      if (goalGapUnderUnits !== null) {
        goalParts.push(
          language === "mm"
            ? `G↓ ${localGoalDown} ↔ ${onlineGoal} = ${goalGapUnderUnits} ပြား`
            : `G↓ ${localGoalDown} vs ${onlineGoal} = ${goalGapUnderUnits}u`
        );
      }
      if (goalOutsideLocalSpread && goalOutsideUnits !== null && goalOutsideUnits > 0) {
        goalParts.push(
          language === "mm"
            ? `Local ပြားကြားအပြင် ${goalOutsideUnits} ပြား`
            : `${goalOutsideUnits}u outside Local spread`
        );
      }
      if ((maxGoalGap ?? 0) >= DISCREPANCY_THRESHOLD_WATER || (goalLineDiff ?? 0) > 0) {
        hasDiscrepancy = true;
      }
    }
  }
  if (goalParts.length > 0) {
    notes.push(goalParts.join(" | "));
  }

  return {
    hasDiscrepancy,
    bodyGapHomeUnits,
    bodyGapAwayUnits,
    bodyOnlineRaw: onlineBody || null,
    bodyFavGapUnits,
    bodyLineDiff,
    isClosedBody,
    bodyOutsideLocalSpread,
    bodyOutsideUnits,
    goalGapOverUnits,
    goalGapUnderUnits,
    goalLineDiff,
    isClosedGoal,
    goalOutsideLocalSpread,
    goalOutsideUnits,
    goalOnlineRaw: onlineGoal || null,
    outcomeRows,
    bodyGapWater,
    goalGapWater: maxGoalGap,
    bodyAdvantageSide,
    bodyAdvantagePct,
    bodyFavSide: localFavSide,
    goalAdvantageSide:
      maxGoalGap === null && (goalLineDiff === null || goalLineDiff === 0)
        ? null
        : (maxGoalGap ?? 0) === 0 && (goalLineDiff ?? 0) === 0
        ? "even"
        : "online",
    goalAdvantagePct: maxGoalGap,
    discrepancyNote: notes.join(" | "),
  };
}

/** Builds a lookup map from any known alias/canonical team spelling to its canonical registry key. */
export function buildTeamAliasIndex(leagues: LeagueTeamNames[]): Map<string, string> {
  const index = new Map<string, string>();
  for (const group of leagues) {
    for (const team of group.teams) {
      const canonical = registryKey(team.name);
      if (!canonical) continue;
      index.set(canonical, canonical);
      for (const alias of team.aliases || []) {
        const ak = registryKey(alias);
        if (ak && !index.has(ak)) index.set(ak, canonical);
      }
    }
  }
  return index;
}

function similarityScore(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) {
    return Math.min(a.length, b.length) / Math.max(a.length, b.length);
  }
  // Bigram Dice coefficient (works cleanly for both Burmese syllables & Latin)
  const bigrams = (s: string) => {
    const out = new Map<string, number>();
    for (let i = 0; i < s.length - 1; i++) {
      const g = s.slice(i, i + 2);
      out.set(g, (out.get(g) || 0) + 1);
    }
    return out;
  };
  if (a.length < 2 || b.length < 2) return 0;
  const ba = bigrams(a);
  const bb = bigrams(b);
  let overlap = 0;
  for (const [g, countA] of ba) {
    overlap += Math.min(countA, bb.get(g) || 0);
  }
  return (2 * overlap) / (a.length - 1 + (b.length - 1));
}

export interface DeterministicMatchPlan {
  /** localIndex -> { onlineIndex, method } */
  matched: Map<number, { onlineIndex: number; method: "exact" | "registry" | "fuzzy" }>;
  unmatchedLocalIndices: number[];
  unmatchedOnlineIndices: number[];
}

export function matchRowsDeterministically(
  localRows: Array<Partial<ScannedMatchRow>>,
  onlineRows: Array<Partial<ScannedMatchRow>>,
  leagues: LeagueTeamNames[] = []
): DeterministicMatchPlan {
  const aliasIndex = buildTeamAliasIndex(leagues);
  const canon = (name?: string) => {
    const k = teamNameKey(name || "");
    return aliasIndex.get(k) || k;
  };

  const matched = new Map<number, { onlineIndex: number; method: "exact" | "registry" | "fuzzy" }>();
  const usedOnline = new Set<number>();

  // Pass 1: exact normalized string match
  for (let li = 0; li < localRows.length; li++) {
    const lHome = teamNameKey(localRows[li].homeTeam || "");
    const lAway = teamNameKey(localRows[li].awayTeam || "");
    if (!lHome || !lAway) continue;
    for (let oi = 0; oi < onlineRows.length; oi++) {
      if (usedOnline.has(oi)) continue;
      if (
        teamNameKey(onlineRows[oi].homeTeam || "") === lHome &&
        teamNameKey(onlineRows[oi].awayTeam || "") === lAway
      ) {
        matched.set(li, { onlineIndex: oi, method: "exact" });
        usedOnline.add(oi);
        break;
      }
    }
  }

  // Pass 2: canonical team registry alias match
  for (let li = 0; li < localRows.length; li++) {
    if (matched.has(li)) continue;
    const lHome = canon(localRows[li].homeTeam);
    const lAway = canon(localRows[li].awayTeam);
    if (!lHome || !lAway) continue;
    for (let oi = 0; oi < onlineRows.length; oi++) {
      if (usedOnline.has(oi)) continue;
      if (canon(onlineRows[oi].homeTeam) === lHome && canon(onlineRows[oi].awayTeam) === lAway) {
        matched.set(li, { onlineIndex: oi, method: "registry" });
        usedOnline.add(oi);
        break;
      }
    }
  }

  // Pass 3: high-confidence fuzzy match within the same script/spelling drift
  for (let li = 0; li < localRows.length; li++) {
    if (matched.has(li)) continue;
    const lHome = canon(localRows[li].homeTeam);
    const lAway = canon(localRows[li].awayTeam);
    if (!lHome || !lAway) continue;

    let bestOi = -1;
    let bestScore = 0;
    for (let oi = 0; oi < onlineRows.length; oi++) {
      if (usedOnline.has(oi)) continue;
      const sHome = similarityScore(lHome, canon(onlineRows[oi].homeTeam));
      const sAway = similarityScore(lAway, canon(onlineRows[oi].awayTeam));
      if (sHome >= 0.65 && sAway >= 0.65) {
        const avg = (sHome + sAway) / 2;
        if (avg > bestScore) {
          bestScore = avg;
          bestOi = oi;
        }
      }
    }
    if (bestOi >= 0) {
      matched.set(li, { onlineIndex: bestOi, method: "fuzzy" });
      usedOnline.add(bestOi);
    }
  }

  const unmatchedLocalIndices: number[] = [];
  for (let li = 0; li < localRows.length; li++) {
    if (!matched.has(li)) unmatchedLocalIndices.push(li);
  }
  const unmatchedOnlineIndices: number[] = [];
  for (let oi = 0; oi < onlineRows.length; oi++) {
    if (!usedOnline.has(oi)) unmatchedOnlineIndices.push(oi);
  }

  return { matched, unmatchedLocalIndices, unmatchedOnlineIndices };
}

function toOddsDetail(row?: Partial<ScannedMatchRow>): OddsComparisonDetail {
  return {
    handicap: String(row?.handicap ?? ""),
    homeOdds: String(row?.homeOdds || row?.handicap || ""),
    awayOdds: String(row?.awayOdds ?? ""),
    goalLine: String(row?.goalLine ?? ""),
    goalDown: String(row?.goalDown ?? ""),
    overOdds: String(row?.overOdds ?? ""),
    underOdds: String(row?.underOdds ?? ""),
  };
}

export function buildDeterministicComparison(
  localRows: Array<Partial<ScannedMatchRow>>,
  onlineRows: Array<Partial<ScannedMatchRow>>,
  finalMatches: Map<number, { onlineIndex: number; method: "exact" | "registry" | "fuzzy" | "ai" }>,
  language: "mm" | "en" = "mm"
): ComparisonSummaryOutput {
  let matchedCount = 0;
  let unmatchedCount = 0;
  let discrepantCount = 0;
  let aiMatchedCount = 0;

  const matches: MatchComparisonItem[] = localRows.map((localRow, idx) => {
    const link = finalMatches.get(idx);
    if (!link) {
      unmatchedCount++;
      return {
        id: String(idx + 1),
        time: String(localRow.time ?? ""),
        homeTeam: String(localRow.homeTeam ?? ""),
        awayTeam: String(localRow.awayTeam ?? ""),
        local: toOddsDetail(localRow),
        online: {
          handicap: "",
          homeOdds: "",
          awayOdds: "",
          goalLine: "",
          goalDown: "",
          overOdds: "",
          underOdds: "",
        },
        status: "UNMATCHED_ONLINE",
        hasDiscrepancy: false,
        discrepancyNote:
          language === "mm"
            ? "Online ဇယားတွင် ဤပွဲစဉ် မတွေ့ပါ"
            : "Match not found in Online sheet",
        bodyGapWater: null,
        goalGapWater: null,
        bodyAdvantageSide: null,
        bodyAdvantagePct: null,
        bodyFavSide: null,
        goalAdvantageSide: null,
        goalAdvantagePct: null,
        matchMethod: "unmatched",
      };
    }

    matchedCount++;
    if (link.method === "ai") aiMatchedCount++;
    const onlineRow = onlineRows[link.onlineIndex];
    const evalResult = evaluateOddsPair(localRow, onlineRow, language);
    if (evalResult.hasDiscrepancy) discrepantCount++;

    return {
      id: String(idx + 1),
      time: String(localRow.time || onlineRow.time || ""),
      homeTeam: String(localRow.homeTeam ?? ""),
      awayTeam: String(localRow.awayTeam ?? ""),
      local: toOddsDetail(localRow),
      online: toOddsDetail(onlineRow),
      status: "MATCHED",
      hasDiscrepancy: evalResult.hasDiscrepancy,
      discrepancyNote: evalResult.discrepancyNote,
      bodyGapHomeUnits: evalResult.bodyGapHomeUnits,
      bodyGapAwayUnits: evalResult.bodyGapAwayUnits,
      bodyOnlineRaw: evalResult.bodyOnlineRaw,
      bodyFavGapUnits: evalResult.bodyFavGapUnits,
      bodyLineDiff: evalResult.bodyLineDiff,
      isClosedBody: evalResult.isClosedBody,
      bodyOutsideLocalSpread: evalResult.bodyOutsideLocalSpread,
      bodyOutsideUnits: evalResult.bodyOutsideUnits,
      goalGapOverUnits: evalResult.goalGapOverUnits,
      goalGapUnderUnits: evalResult.goalGapUnderUnits,
      goalLineDiff: evalResult.goalLineDiff,
      isClosedGoal: evalResult.isClosedGoal,
      goalOutsideLocalSpread: evalResult.goalOutsideLocalSpread,
      goalOutsideUnits: evalResult.goalOutsideUnits,
      goalOnlineRaw: evalResult.goalOnlineRaw,
      outcomeRows: evalResult.outcomeRows,
      bodyGapWater: evalResult.bodyGapWater,
      goalGapWater: evalResult.goalGapWater,
      bodyAdvantageSide: evalResult.bodyAdvantageSide,
      bodyAdvantagePct: evalResult.bodyAdvantagePct,
      bodyFavSide: evalResult.bodyFavSide,
      goalAdvantageSide: evalResult.goalAdvantageSide,
      goalAdvantagePct: evalResult.goalAdvantagePct,
      matchMethod: link.method,
    };
  });

  const summary =
    language === "mm"
      ? `စုစုပေါင်း ${localRows.length} ပွဲအနက် ${matchedCount} ပွဲ တွဲမိပြီး ကြေးဟနေသောပွဲ ${discrepantCount} ပွဲ တွေ့ရှိပါသည်${unmatchedCount > 0 ? ` (Online တွင် မတွေ့သောပွဲ ${unmatchedCount} ပွဲ)` : ""}။`
      : `Matched ${matchedCount} of ${localRows.length} local matches: ${discrepantCount} discrepant, ${matchedCount - discrepantCount} aligned${unmatchedCount > 0 ? `, ${unmatchedCount} unmatched in Online` : ""}.`;

  return {
    summary,
    matches,
    stats: {
      totalLocal: localRows.length,
      matched: matchedCount,
      unmatched: unmatchedCount,
      discrepant: discrepantCount,
      aiMatchedCount,
    },
  };
}
