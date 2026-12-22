/**
 * Adapter for the public 555mix feed.
 *
 * 555mix publishes today's fixtures as JSON with no auth. The app reads that
 * feed and turns each match into a normal `ScannedMatchRow`, so the 555mix
 * column runs through the same baseline / comparison pipeline as a scanned
 * sheet. Nothing here replaces the OCR path: if the endpoint stops answering,
 * the caller keeps whatever the scan produced.
 *
 * The endpoint lives in exactly one place (`MIX555_ENDPOINT`) so a URL change
 * is a one-line fix.
 */
import type { ScannedMatchRow } from "./scan-utils.ts";

/** Single source of truth for the feed address. */
export const MIX555_ENDPOINT = "https://api.555mix.com/api/collections/last/all";

/** One request per minute. The feed sends no-cache, so this is the only throttle. */
export const MIX555_POLL_INTERVAL_MS = 60_000;

/** Changes kept per fixture. Older ones are dropped so local storage stays small. */
export const MIX555_MAX_CHANGES_PER_MATCH = 20;

/** Myanmar is UTC+06:30 all year, so a fixed offset is exact and testable. */
const MIX555_OFFSET_MINUTES = 6 * 60 + 30;

interface Mix555Team {
  name?: string;
  engName?: string;
  league?: { name?: string; engName?: string };
}

export interface Mix555Match {
  id: number;
  matchId?: number;
  home?: Mix555Team;
  away?: Mix555Team;
  league?: { name?: string; engName?: string };
  startTime?: string;
  closeTime?: string;
  odds?: number;
  price?: number;
  homeUpper?: boolean;
  goalTotal?: number;
  goalTotalPrice?: number;
  bodyGap?: number;
  goalsGap?: number;
  highTax?: boolean;
  status?: number;
  canceled?: boolean;
  finished?: boolean;
  autoUpdate?: boolean;
}

export interface Mix555Payload {
  id?: number;
  date?: string;
  completed?: boolean;
  matches?: Mix555Match[];
}

/** A 555mix row plus the English spelling, kept for the bilingual pairing pass. */
export interface Mix555Row extends ScannedMatchRow {
  mix555Id: number;
  homeTeamEn: string;
  awayTeamEn: string;
  /** `highTax` = ပွဲကြီး (5%), otherwise ပွဲသေး (8%). */
  highTax: boolean;
  startTime: string;
}

/**
 * Formats one 555mix market the way the printed sheet writes it:
 * `"2 -50"`, `"= +15"`, `"3 ="`. Base 0 is the sheet's `"="`, and zero water is
 * the sheet's `"="` after the number, never `"+0"`.
 */
export function formatMix555Line(base?: number, water?: number): string {
  const b = Number.isFinite(base) ? Math.trunc(Number(base)) : 0;
  const w = Number.isFinite(water) ? Math.trunc(Number(water)) : 0;
  const baseText = b === 0 ? "=" : String(b);
  if (w === 0) return baseText === "=" ? "=" : `${baseText} =`;
  return `${baseText} ${w > 0 ? "+" : "-"}${Math.abs(w)}`;
}

/** UTC ISO string → `"6:00 PM"` in Myanmar time. Invalid input gives `""`. */
export function formatMix555Clock(iso?: string): string {
  const raw = String(iso ?? "").trim();
  if (!raw) return "";
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return "";
  const shifted = new Date(ms + MIX555_OFFSET_MINUTES * 60_000);
  let hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const suffix = hour >= 12 ? "PM" : "AM";
  hour = hour % 12;
  if (hour === 0) hour = 12;
  return `${hour}:${String(minute).padStart(2, "0")} ${suffix}`;
}

/** Epoch ms → the same `"6:00 PM"` clock, for change timestamps. */
export function formatMix555ClockFromMs(ms: number): string {
  if (!Number.isFinite(ms)) return "";
  return formatMix555Clock(new Date(ms).toISOString());
}

/** One feed match → one sheet row. Missing markets fall back to `""`. */
export function adaptMix555Match(match: Mix555Match): Mix555Row {
  const upperHome = match.homeUpper !== false;
  return {
    mix555Id: Number(match.id),
    homeTeamEn: String(match.home?.engName ?? "").trim(),
    awayTeamEn: String(match.away?.engName ?? "").trim(),
    highTax: match.highTax !== false,
    startTime: String(match.startTime ?? ""),
    league: String(match.home?.league?.name ?? match.league?.name ?? "").trim(),
    time: formatMix555Clock(match.startTime),
    homeTeam: String(match.home?.name ?? "").trim(),
    awayTeam: String(match.away?.name ?? "").trim(),
    // 555mix sends one Body line; it always sits on the upper side.
    handicap: formatMix555Line(match.odds, match.price),
    homeOdds: "",
    awayOdds: "",
    homeHasArrow: upperHome,
    awayHasArrow: !upperHome,
    arrowPicked: true,
    goalLine: Number.isFinite(match.goalTotal)
      ? formatMix555Line(match.goalTotal, match.goalTotalPrice)
      : "",
    goalDown: "",
    overOdds: "",
    underOdds: "",
    prevHandicap: "",
    prevAwayOdds: "",
    prevGoalLine: "",
    prevGoalDown: "",
  };
}

/**
 * Drops fixtures that are finished, canceled, or were never opened, so the
 * sheet shows only what can still be compared.
 */
export function adaptMix555Matches(matches?: Mix555Match[]): Mix555Row[] {
  const out: Mix555Row[] = [];
  for (const match of matches ?? []) {
    if (!match || typeof match.id !== "number") continue;
    if (match.canceled || match.finished) continue;
    if (match.status !== undefined && match.status !== null && match.status === 0) continue;
    const row = adaptMix555Match(match);
    if (!row.homeTeam && !row.awayTeam) continue;
    out.push(row);
  }
  return out;
}

/** The two priced values a change badge cares about. */
export interface Mix555PriceSignature {
  handicap: string;
  goalLine: string;
}

export function mix555Signature(row: Partial<ScannedMatchRow>): Mix555PriceSignature {
  return {
    handicap: String(row.handicap ?? "").trim(),
    goalLine: String(row.goalLine ?? "").trim(),
  };
}

export interface Mix555Change {
  /** Epoch ms of the poll that first saw the new price. */
  at: number;
  kind: "body" | "goal";
  from: string;
  to: string;
}

export interface Mix555MatchHistory {
  /** Total changes ever seen for this fixture, not capped. */
  count: number;
  /** Epoch ms of the newest change, 0 when it has never moved. */
  lastChangedAt: number;
  /** Newest first, capped at MIX555_MAX_CHANGES_PER_MATCH. */
  changes: Mix555Change[];
  /** The prices the next poll is compared against. */
  last: Mix555PriceSignature;
}

/** Keyed by the feed's numeric match id, stringified. */
export type Mix555History = Record<string, Mix555MatchHistory>;

function historyKey(row: Partial<ScannedMatchRow>): string {
  const id = (row as Partial<Mix555Row>).mix555Id;
  return Number.isFinite(id) ? String(id) : "";
}

/**
 * Compares a fresh poll against the stored prices and appends one change entry
 * per moved market. Pure: the caller owns persistence. Returns the new history
 * plus the ids that moved, so the UI can flash only those rows.
 *
 * A fixture seen for the first time only records its starting price; it is
 * never counted as a change. Fixtures that left the feed keep their history.
 */
export function applyMix555Poll(
  previous: Mix555History | null,
  rows: Array<Partial<ScannedMatchRow>>,
  at: number,
  cap: number = MIX555_MAX_CHANGES_PER_MATCH
): { history: Mix555History; changedIds: string[] } {
  const history: Mix555History = { ...(previous ?? {}) };
  const changedIds: string[] = [];

  for (const row of rows) {
    const key = historyKey(row);
    if (!key) continue;
    const next = mix555Signature(row);
    const bucket = history[key];

    if (!bucket) {
      history[key] = { count: 0, lastChangedAt: 0, changes: [], last: next };
      continue;
    }

    const before = bucket.last ?? next;
    const bodyMoved = before.handicap !== next.handicap;
    const goalMoved = before.goalLine !== next.goalLine;
    if (!bodyMoved && !goalMoved) {
      history[key] = { ...bucket, last: next };
      continue;
    }

    let updated: Mix555MatchHistory = { ...bucket };
    if (bodyMoved) {
      updated = bumpChange(updated, { at, kind: "body", from: before.handicap, to: next.handicap }, cap);
    }
    if (goalMoved) {
      updated = bumpChange(updated, { at, kind: "goal", from: before.goalLine, to: next.goalLine }, cap);
    }
    history[key] = { ...updated, last: next };
    changedIds.push(key);
  }

  return { history, changedIds };
}

function bumpChange(
  bucket: Mix555MatchHistory,
  change: Mix555Change,
  cap: number
): Mix555MatchHistory {
  const limit = Math.max(1, Math.trunc(cap) || 1);
  return {
    ...bucket,
    count: bucket.count + 1,
    lastChangedAt: Math.max(bucket.lastChangedAt, change.at),
    changes: [change, ...bucket.changes].slice(0, limit),
  };
}

/** Badge text input: how many times, and when it last moved. */
export interface Mix555ChangeSummary {
  count: number;
  lastChangedAt: number;
}

export function summarizeMix555Change(
  history: Mix555History | null,
  row: Partial<ScannedMatchRow>
): Mix555ChangeSummary | null {
  const key = historyKey(row);
  if (!key || !history) return null;
  const bucket = history[key];
  if (!bucket || bucket.count === 0) return null;
  return { count: bucket.count, lastChangedAt: bucket.lastChangedAt };
}

/** Trims history to fixtures still in the feed so storage cannot grow forever. */
export function pruneMix555History(
  history: Mix555History | null,
  rows: Array<Partial<ScannedMatchRow>>
): Mix555History {
  const keep = new Set<string>();
  for (const row of rows) {
    const key = historyKey(row);
    if (key) keep.add(key);
  }
  const out: Mix555History = {};
  for (const [key, bucket] of Object.entries(history ?? {})) {
    if (keep.has(key)) out[key] = bucket;
  }
  return out;
}
