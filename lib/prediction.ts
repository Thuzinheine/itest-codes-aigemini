/**
 * Market-implied probability helpers (Phase 1).
 *
 * Fast, local-only estimates from odds/water already in scanned rows.
 * These are market percentages, not guaranteed match outcomes.
 */

export type MarketSide = "home" | "away" | "over" | "under";

export interface ImpliedProbResult {
  homePct: number;
  awayPct: number;
  overroundPct: number;
  /** normalized home pct 0-100 */
  homeFairPct: number;
  awayFairPct: number;
  source: "water" | "decimal" | "unknown";
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function parseWater(raw: unknown): number | null {
  const s = String(raw ?? "").trim();
  if (!s || s === "-" || s === "=") return 0;
  // handle "+50", "-35", "50"
  const m = s.match(/^([+-])?\s*(\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const sign = m[1] === "-" ? -1 : 1;
  const num = Number(m[2]);
  if (!Number.isFinite(num)) return null;
  return sign * num;
}

/**
 * Convert Myanmar water percent to decimal odds equivalent.
 * Assumption (common Myanmar market display):
 *  - water 0    => 2.00
 *  - water -50  => 1.50 (win 50 per 100 risk equivalent)
 *  - water +50  => 2.50
 * This is a fast market estimate, not a bookmaker settlement engine.
 */
export function waterToDecimalOdds(water: number): number {
  const w = clamp(Math.round(water), -95, 150);
  return 1 + (100 + w) / 100;
}

export function decimalToImpliedProb(decimalOdds: number): number | null {
  if (!Number.isFinite(decimalOdds) || decimalOdds <= 1.01) return null;
  return 1 / decimalOdds;
}

export function impliedFromWaterPair(
  homeWaterRaw: unknown,
  awayWaterRaw: unknown
): ImpliedProbResult | null {
  const h = parseWater(homeWaterRaw);
  const a = parseWater(awayWaterRaw);
  if (h === null || a === null) return null;
  // If both are exactly 0 and raw was empty, caller should skip; but parseWater returns 0 for "=".
  const hDec = waterToDecimalOdds(h);
  const aDec = waterToDecimalOdds(a);
  const hP = decimalToImpliedProb(hDec);
  const aP = decimalToImpliedProb(aDec);
  if (hP === null || aP === null) return null;
  const total = hP + aP;
  if (total <= 0) return null;
  const homeFair = (hP / total) * 100;
  const awayFair = (aP / total) * 100;
  return {
    homePct: round1(hP * 100),
    awayPct: round1(aP * 100),
    overroundPct: round1((total - 1) * 100),
    homeFairPct: round1(homeFair),
    awayFairPct: round1(awayFair),
    source: "water",
  };
}

export function impliedFromOverUnder(
  overRaw: unknown,
  underRaw: unknown
): ImpliedProbResult | null {
  // Reuse same water math; map over->home slot, under->away slot.
  const r = impliedFromWaterPair(overRaw, underRaw);
  if (!r) return null;
  return r;
}

export function formatPct(n: number): string {
  if (!Number.isFinite(n)) return "-";
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function formatFairPair(homeFairPct: number, awayFairPct: number): string {
  return `${formatPct(homeFairPct)}% - ${formatPct(awayFairPct)}%`;
}
