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
  /** Myanmar body diff (units) vs local handicap (home/upper) side. */
  bodyGapHomeUnits?: number | null;
  /** Myanmar body diff (units) vs local awayOdds (away/lower) side. */
  bodyGapAwayUnits?: number | null;
  /** The 555mix/online body value used for comparison. */
  bodyOnlineRaw?: string | null;
  /** Body diff on the favored/corresponding side (doc primary). */
  bodyFavGapUnits?: number | null;
  /** Body handicap line difference in goals (လုံး). */
  bodyLineDiff?: number | null;
  /** True when either Body side is marked closed (ပိတ်). */
  isClosedBody?: boolean;
  /** Goal diff (units) vs local over/upper side (G↑). */
  goalGapOverUnits?: number | null;
  /** Goal diff (units) vs local under/lower side (G↓). */
  goalGapUnderUnits?: number | null;
  /** Goal line difference in goals (လုံး). */
  goalLineDiff?: number | null;
  /** True when either Goal side is marked closed (ပိတ်). */
  isClosedGoal?: boolean;
  /** The 555mix/online goal value used for comparison. */
  goalOnlineRaw?: string | null;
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

  // Myanmar zero-water shorthand: "=", "= =", "= -", "1 =", "2 -", "3 +"
  const mmZero = cleaned.match(/^(\d+|=)\s*([+\-=])?$/);
  if (mmZero) {
    const baseGoals = mmZero[1] === "=" ? 0 : Number(mmZero[1]);
    if (Number.isFinite(baseGoals)) {
      return {
        raw: cleaned,
        format: "myanmar",
        baseGoals,
        water: 0,
        score200: Math.round(baseGoals * 200),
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
  goalGapOverUnits: number | null;
  goalGapUnderUnits: number | null;
  goalLineDiff: number | null;
  isClosedGoal: boolean;
  goalOnlineRaw: string | null;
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
 * Parses a Myanmar odds token into level+signed-water for the Myanmar diff rule.
 * "1 +5" -> {level:1,water:+5}, "1 =" / "1 -" -> {level:1,water:0}, "=" -> level 0.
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
  const isDrawLose = m[1] === "=" && (op === "-" || op === "=") && m[3] == null;
  const isBareDash = op === "-" && m[3] == null;
  let water = op === "+" ? pts : op === "-" ? -pts : 0;
  if (isBareDash && !isDrawLose) water = -100; // "3 -" = -100 units (full minus)
  return { level, water, isDrawLose };
}

/**
 * Myanmar odds difference in units (1 chet = 10 units).
 * - Level တူ: |wA - wB|
 * - Level ကျော် (adjacent): distToNext(A) + distToNext(B), =- contributes 0
 * - Non-adjacent: linear position diff
 * Falls back to 200-scale magnitude diff for Asian/decimal formats.
 */
export function myanmarOddsDiffUnits(aRaw?: string | null, bRaw?: string | null): number | null {
  const a = parseMyanmarToken(aRaw);
  const b = parseMyanmarToken(bRaw);
  if (a && b) {
    if (a.level === b.level) {
      return Math.abs(a.water - b.water);
    }
    const levelDiff = Math.abs(a.level - b.level);
    if (levelDiff === 1) {
      if (a.water < 0 || b.water < 0) {
        const pos = (t: MyanmarParsedToken) => t.level * 100 + t.water;
        return Math.abs(pos(a) - pos(b));
      }
      const da = a.isDrawLose ? 0 : 100 - a.water;
      const db = b.isDrawLose ? 0 : 100 - b.water;
      return da + db;
    }
    const pos = (t: MyanmarParsedToken) => t.level * 100 + t.water;
    return Math.abs(pos(a) - pos(b));
  }
  // Fallback: Asian/decimal/mixed formats use the 200-scale magnitude.
  const pa = parseOddsLine(aRaw);
  const pb = parseOddsLine(bRaw);
  if (!pa || !pb) return null;
  return Math.abs(pa.score200 - pb.score200);
}

function pickOnlineBodyRaw(row: Partial<ScannedMatchRow>): string {
  const h = String(row.handicap ?? "").trim();
  const a = String(row.awayOdds ?? "").trim();
  if (row.homeHasArrow && h) return h;
  if (row.awayHasArrow && a) return a;
  if (h) return h;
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

function myanmarWaterMagnitude(raw?: string | null): number | null {
  const t = parseMyanmarToken(raw);
  if (!t) return null;
  return Math.abs(t.water);
}

function myanmarGoalLineNumber(raw?: string | null): number | null {
  const t = parseMyanmarToken(raw);
  if (!t) return null;
  return t.level;
}

/**
 * Magnitude diff per Arzin spec:
 *   |mag(555mix) - mag(Local)|  =>  |20 - 5| = 15 (NOT 5 - (-20) = 25)
 * Uses the water/ပြား magnitude only (sign ignored for the diff, per doc).
 * Line/level difference is handled separately by the caller when needed.
 */
function myanmarMagnitudeDiff(onlineRaw: string, localRaw: string): number | null {
  const o = parseMyanmarToken(onlineRaw);
  const l = parseMyanmarToken(localRaw);
  if (!o || !l) {
    const pa = parseOddsLine(onlineRaw);
    const pb = parseOddsLine(localRaw);
    if (!pa || !pb) return null;
    return Math.abs(pa.score200 - pb.score200);
  }
  return Math.abs(Math.abs(o.water) - Math.abs(l.water));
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

  const localHome = String(localRow.handicap ?? "").trim();
  const localAway = String(localRow.awayOdds ?? "").trim();
  const onlineBody = pickOnlineBodyRaw(onlineRow);

  const localHomeClosed = isClosedOddsToken(localHome);
  const localAwayClosed = isClosedOddsToken(localAway);
  const localBodyClosed = localHomeClosed || localAwayClosed;
  const onlineBodyClosed = isClosedOddsToken(onlineBody);
  const isClosedBody = localBodyClosed || onlineBodyClosed;

  const localFavSide: "home" | "away" | null = localRow.homeHasArrow
    ? "home"
    : localRow.awayHasArrow
    ? "away"
    : null;
  const hasOnlineHome = Boolean(String(onlineRow.handicap ?? "").trim()) && !isClosedOddsToken(onlineRow.handicap);
  const hasOnlineAway = Boolean(String(onlineRow.awayOdds ?? "").trim()) && !isClosedOddsToken(onlineRow.awayOdds);
  const onlineFavSide: "home" | "away" | null = onlineRow.homeHasArrow
    ? "home"
    : onlineRow.awayHasArrow
    ? "away"
    : hasOnlineHome && !hasOnlineAway
    ? "home"
    : hasOnlineAway && !hasOnlineHome
    ? "away"
    : null;
  const isBodySideFlip = Boolean(
    !isClosedBody && localFavSide && onlineFavSide && localFavSide !== onlineFavSide
  );

  const bodyGapHomeUnits =
    onlineBody && localHome && !localHomeClosed && !onlineBodyClosed
      ? myanmarMagnitudeDiff(onlineBody, localHome)
      : null;
  const bodyGapAwayUnits =
    onlineBody && localAway && !localAwayClosed && !onlineBodyClosed
      ? myanmarMagnitudeDiff(onlineBody, localAway)
      : null;

  // Primary Body side: always keep `bodyFavGapUnits` and `primarySide` paired to the
  // SAME team side so notes and badges never mislabel home/away odds.
  let bodyFavGapUnits: number | null = null;
  let primarySide: "home" | "away" | null = null;
  if (onlineFavSide === "home" && bodyGapHomeUnits !== null) {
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

  const onlineBodyLevel = !onlineBodyClosed ? myanmarGoalLineNumber(onlineBody) : null;
  const localBodyLevel =
    primarySide === "away" && !localAwayClosed
      ? myanmarGoalLineNumber(localAway)
      : primarySide === "home" && !localHomeClosed
      ? myanmarGoalLineNumber(localHome)
      : (!localHomeClosed ? myanmarGoalLineNumber(localHome) : null) ??
        (!localAwayClosed ? myanmarGoalLineNumber(localAway) : null);
  const bodyLineDiff =
    onlineBodyLevel !== null && localBodyLevel !== null
      ? Math.abs(localBodyLevel - onlineBodyLevel)
      : null;

  // Keep bodyGapWater aligned with bodyFavGapUnits so UI badges match discrepancy notes.
  const bodyGapWater: number | null = bodyFavGapUnits;
  const bodyAdvantagePct = bodyGapWater !== null ? Math.round(Math.abs(bodyGapWater)) : null;
  const bodyAdvantageSide: "local" | "online" | "even" | "flip" | null = isBodySideFlip
    ? "flip"
    : bodyGapWater === null && (bodyLineDiff === null || bodyLineDiff === 0)
    ? null
    : (bodyGapWater ?? 0) === 0 && (bodyLineDiff ?? 0) === 0
    ? "even"
    : "online";

  const bodyParts: string[] = [];
  if (localBodyClosed && onlineBodyClosed) {
    bodyParts.push(language === "mm" ? "Body နှစ်ဖက်လုံး ပိတ်" : "Body closed on both");
  } else if (localBodyClosed) {
    hasDiscrepancy = true;
    bodyParts.push(
      language === "mm"
        ? `Body Local ပိတ်${onlineBody ? ` (555mix: ${onlineBody})` : ""}`
        : `Body closed on Local${onlineBody ? ` (555mix: ${onlineBody})` : ""}`
    );
  } else if (onlineBodyClosed) {
    hasDiscrepancy = true;
    bodyParts.push(
      language === "mm"
        ? `Body 555mix ပိတ်${localHome || localAway ? ` (Local: ${localHome || localAway})` : ""}`
        : `Body closed on 555mix${localHome || localAway ? ` (Local: ${localHome || localAway})` : ""}`
    );
  } else {
    if (bodyLineDiff !== null && bodyLineDiff !== 0) {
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
          ? `Body ${sideLabel} ${favLocal || "-"} နှင့် ${onlineBody} = ${bodyFavGapUnits} ပြား`
          : `Body ${sideLabel} ${favLocal || "-"} vs ${onlineBody} = ${bodyFavGapUnits} units`
      );
      if (primarySide === "away" && bodyGapHomeUnits !== null && bodyGapHomeUnits !== bodyFavGapUnits) {
        bodyParts.push(
          language === "mm"
            ? `(အပေါ် ${localHome || "-"} နှင့် = ${bodyGapHomeUnits} ပြား)`
            : `(home ${localHome || "-"} = ${bodyGapHomeUnits})`
        );
      } else if (primarySide === "home" && bodyGapAwayUnits !== null && bodyGapAwayUnits !== bodyFavGapUnits) {
        bodyParts.push(
          language === "mm"
            ? `(အောက် ${localAway || "-"} နှင့် = ${bodyGapAwayUnits} ပြား)`
            : `(away ${localAway || "-"} = ${bodyGapAwayUnits})`
        );
      }
    } else {
      if (bodyGapHomeUnits !== null) {
        bodyParts.push(
          language === "mm"
            ? `Body အပေါ် ${localHome || "-"} နှင့် ${onlineBody} = ${bodyGapHomeUnits} ပြား`
            : `Body home ${localHome || "-"} vs ${onlineBody} = ${bodyGapHomeUnits} units`
        );
      }
      if (bodyGapAwayUnits !== null) {
        bodyParts.push(
          language === "mm"
            ? `Body အောက် ${localAway || "-"} နှင့် ${onlineBody} = ${bodyGapAwayUnits} ပြား`
            : `Body away ${localAway || "-"} vs ${onlineBody} = ${bodyGapAwayUnits} units`
        );
      }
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
    if ((bodyFavGapUnits ?? bodyGapHomeUnits ?? 0) >= 15 || (bodyGapAwayUnits ?? 0) >= 15) {
      hasDiscrepancy = true;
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

  // --- Goal (per doc): compare 555mix single goal value vs Local G↑ and G↓ + line diff + closed (ပိတ်)
  const onlineGoal = pickOnlineGoalRaw(onlineRow);
  const localGoalUp = String(localRow.goalLine ?? "").trim();
  const localGoalDown = String(localRow.goalDown ?? "").trim();
  const localGoalUpClosed = isClosedOddsToken(localGoalUp);
  const localGoalDownClosed = isClosedOddsToken(localGoalDown);
  const localGoalClosed = localGoalUpClosed || localGoalDownClosed;
  const onlineGoalClosed = isClosedOddsToken(onlineGoal);
  const isClosedGoal = localGoalClosed || onlineGoalClosed;

  const onlineGoalLevel = !onlineGoalClosed ? myanmarGoalLineNumber(onlineGoal) : null;
  const localGoalLevel =
    (!localGoalUpClosed ? myanmarGoalLineNumber(localGoalUp) : null) ??
    (!localGoalDownClosed ? myanmarGoalLineNumber(localGoalDown) : null);
  const goalLineDiff =
    onlineGoalLevel !== null && localGoalLevel !== null
      ? Math.abs(localGoalLevel - onlineGoalLevel)
      : null;
  const goalGapOverUnits =
    onlineGoal && localGoalUp && !localGoalUpClosed && !onlineGoalClosed
      ? myanmarMagnitudeDiff(onlineGoal, localGoalUp)
      : null;
  const goalGapUnderUnits =
    onlineGoal && localGoalDown && !localGoalDownClosed && !onlineGoalClosed
      ? myanmarMagnitudeDiff(onlineGoal, localGoalDown)
      : null;

  const goalParts: string[] = [];
  if (localGoalClosed && onlineGoalClosed) {
    goalParts.push(language === "mm" ? "Goal နှစ်ဖက်လုံး ပိတ်" : "Goal closed on both");
  } else {
    if (localGoalUpClosed && localGoalDownClosed) {
      hasDiscrepancy = true;
      goalParts.push(
        language === "mm"
          ? `Goal Local ပိတ်${onlineGoal ? ` (555mix: ${onlineGoal})` : ""}`
          : `Goal closed on Local${onlineGoal ? ` (555mix: ${onlineGoal})` : ""}`
      );
    } else if (onlineGoalClosed) {
      hasDiscrepancy = true;
      goalParts.push(
        language === "mm"
          ? `Goal 555mix ပိတ်${localGoalUp || localGoalDown ? ` (Local: ${localGoalUp || localGoalDown})` : ""}`
          : `Goal closed on 555mix${localGoalUp || localGoalDown ? ` (Local: ${localGoalUp || localGoalDown})` : ""}`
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
    if (goalLineDiff !== null && goalLineDiff !== 0) {
      goalParts.push(language === "mm" ? `Goal မျဉ်း ${goalLineDiff} လုံး ကွာ` : `Goal line diff ${goalLineDiff}`);
    }
    if (goalGapOverUnits !== null) {
      goalParts.push(language === "mm" ? `G↑ ${localGoalUp} နှင့် ${onlineGoal} = ${goalGapOverUnits} ပြား` : `G↑ ${localGoalUp} vs ${onlineGoal} = ${goalGapOverUnits}`);
    }
    if (goalGapUnderUnits !== null) {
      goalParts.push(language === "mm" ? `G↓ ${localGoalDown} နှင့် ${onlineGoal} = ${goalGapUnderUnits} ပြား` : `G↓ ${localGoalDown} vs ${onlineGoal} = ${goalGapUnderUnits}`);
    }
    if ((goalGapOverUnits ?? 0) >= 15 || (goalGapUnderUnits ?? 0) >= 15 || (goalLineDiff ?? 0) > 0) {
      hasDiscrepancy = true;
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
    goalGapOverUnits,
    goalGapUnderUnits,
    goalLineDiff,
    isClosedGoal,
    goalOnlineRaw: onlineGoal || null,
    bodyGapWater,
    goalGapWater: goalGapOverUnits ?? goalGapUnderUnits ?? null,
    bodyAdvantageSide,
    bodyAdvantagePct,
    bodyFavSide: localFavSide,
    goalAdvantageSide:
      (goalGapOverUnits ?? goalGapUnderUnits) === null && (goalLineDiff === null || goalLineDiff === 0)
        ? null
        : (goalGapOverUnits ?? 0) === 0 && (goalGapUnderUnits ?? 0) === 0 && (goalLineDiff ?? 0) === 0
        ? "even"
        : "online",
    goalAdvantagePct: goalGapOverUnits ?? goalGapUnderUnits ?? null,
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
      goalGapOverUnits: evalResult.goalGapOverUnits,
      goalGapUnderUnits: evalResult.goalGapUnderUnits,
      goalLineDiff: evalResult.goalLineDiff,
      isClosedGoal: evalResult.isClosedGoal,
      goalOnlineRaw: evalResult.goalOnlineRaw,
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
