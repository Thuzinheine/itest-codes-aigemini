/**
 * Adapter for the 555mix feed.
 *
 * The upstream feed URL is intentionally NOT hardcoded in this shared module
 * so it never ships inside client bundles or public worker source. Instead,
 * the server and Cloudflare Worker read it from D1 (`mix555_meta` under
 * `MIX555_ENDPOINT_META_KEY`) or an optional server-only environment variable.
 */
import type { ScannedMatchRow } from "./scan-utils.ts";
import { parseOddsLine } from "./odds-math.ts";

/** D1 `mix555_meta` key storing the admin-configured 555mix feed URL. */
export const MIX555_ENDPOINT_META_KEY = "mix555_endpoint_url";

function isBlockedPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return true;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    return true;
  }
  // IPv6 loopback / unique-local / link-local / IPv4-mapped addresses.
  if (host.includes(":")) {
    if (host === "::" || host === "::1" || host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) {
      return true;
    }
    if (host.includes(".")) return true;
    return false;
  }
  // Numeric / octal / hex single-integer hostnames (e.g. 2130706433, 0x7f000001).
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) return true;
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map((n) => Number(n));
    if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
  }
  return false;
}

/** Validates an admin-configured 555mix upstream URL (HTTPS + public host only). */
export function validateMix555EndpointUrl(
  raw: unknown
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) {
    return { ok: false, error: "URL cannot be empty." };
  }
  if (trimmed.length > 500 || /[\s\u0000-\u001f\u007f]/.test(trimmed)) {
    return { ok: false, error: "URL must be a single valid line (max 500 characters)." };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Enter a valid https:// URL." };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, error: "Only https:// URLs are allowed." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "Embedded credentials are not allowed in the URL." };
  }
  if (isBlockedPrivateHostname(parsed.hostname)) {
    return { ok: false, error: "Private or local addresses are not allowed." };
  }
  return { ok: true, url: parsed.toString() };
}

/** Produces a masked display preview for the admin UI without exposing the full path. */
export function maskMix555EndpointUrl(raw: string): string {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname;
    const maskedHost =
      host.length <= 6
        ? `${host.slice(0, 2)}***`
        : `${host.slice(0, 4)}***${host.slice(host.lastIndexOf("."))}`;
    const segs = parsed.pathname.split("/").filter(Boolean);
    const tail = segs.length > 0 ? `/${segs[segs.length - 1]}` : "";
    return `${parsed.protocol}//${maskedHost}${segs.length > 1 ? "/..." : ""}${tail}`;
  } catch {
    return "***";
  }
}

/** Poll every 15s while the tab is visible so odds-move alerts arrive quickly (server caches for 10s). */
export const MIX555_POLL_INTERVAL_MS = 15_000;

/** Changes kept per fixture. Older ones are dropped so local storage stays small. */
export const MIX555_MAX_CHANGES_PER_MATCH = 20;

/** Myanmar is UTC+06:30 all year, so a fixed offset is exact and testable. */
const MIX555_OFFSET_MINUTES = 6 * 60 + 30;

/** `YYYY-MM-DD` of an instant in Myanmar time, or `""` for an unusable value. */
export function myanmarDayStamp(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "";
  const shifted = new Date(ms + MIX555_OFFSET_MINUTES * 60_000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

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
  leagueEn: string;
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
  // 555mix sends a single Body line and it belongs to the Upper team (the side
  // carrying the ↑), not to the home column. Printing it in Body 1 always put
  // the price under the wrong team whenever the away side was Upper. The line
  // therefore lands in Body 1 when home is Upper and in Body 2 when away is.
  const body = formatMix555Line(match.odds, match.price);
  return {
    mix555Id: Number(match.id),
    homeTeamEn: String(match.home?.engName ?? "").trim(),
    awayTeamEn: String(match.away?.engName ?? "").trim(),
    highTax: match.highTax !== false,
    startTime: String(match.startTime ?? ""),
    // The competition, not the club's domestic league. 555mix sends three
    // league objects per fixture and they disagree very often — Olympiakos vs
    // AEK arrives with home.league "UEFA Champions League" while the fixture
    // is actually "Greece Super League A". Only `match.league` describes the
    // match itself, so it is read first and the team's own league is kept as a
    // last resort for a payload that omits it.
    league: String(match.league?.name ?? match.home?.league?.name ?? "").trim(),
    leagueEn: String(match.league?.engName ?? match.home?.league?.engName ?? "").trim(),
    time: formatMix555Clock(match.startTime),
    homeTeam: String(match.home?.name ?? "").trim(),
    awayTeam: String(match.away?.name ?? "").trim(),
    handicap: upperHome ? body : "",
    homeOdds: "",
    awayOdds: upperHome ? "" : body,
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

/**
 * Parses raw 555mix match records back from D1 `mix555_matches.raw_json`
 * values (or an already-parsed snapshot array) into a deduplicated, stable
 * list. Every slate keeps all fixtures ever seen, including ones the live
 * feed later drops after they finish.
 */
export function parseMix555RawMatches(entries: unknown): Mix555Match[] {
  const source = Array.isArray(entries) ? entries : [entries];
  const byId = new Map<number, Mix555Match>();
  const visit = (value: unknown, depth: number): void => {
    if (depth > 4 || value == null) return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
      return;
    }
    if (typeof value === "string") {
      const text = value.trim();
      if (!text) return;
      try {
        visit(JSON.parse(text), depth + 1);
      } catch {
        // Ignore a malformed snapshot row instead of failing the whole slate.
      }
      return;
    }
    if (typeof value !== "object") return;
    const rec = value as Record<string, unknown>;
    if ("raw_json" in rec) {
      visit(rec.raw_json, depth + 1);
      return;
    }
    const id = Number(rec.id);
    if (!Number.isFinite(id) || id <= 0) return;
    byId.set(Math.trunc(id), { ...(rec as unknown as Mix555Match), id: Math.trunc(id) });
  };
  for (const entry of source) visit(entry, 0);
  return [...byId.values()].sort((a, b) => {
    const aTime = String(a.startTime ?? "").trim();
    const bTime = String(b.startTime ?? "").trim();
    return aTime.localeCompare(bTime) || Number(a.id) - Number(b.id);
  });
}

/** The two priced values a change badge cares about. */
export interface Mix555PriceSignature {
  handicap: string;
  goalLine: string;
}

export function mix555Signature(row: Partial<ScannedMatchRow>): Mix555PriceSignature {
  // The feed's single Body line lives in Body 1 or Body 2 depending on which
  // side is Upper, so the signature reads whichever cell holds it. Reading only
  // `handicap` would report a change every time the Upper side flipped.
  const body = String(row.handicap ?? "").trim() || String(row.awayOdds ?? "").trim();
  return {
    handicap: body,
    goalLine: String(row.goalLine ?? "").trim(),
  };
}

export interface Mix555Opening {
  handicap: string;
  goalLine: string;
  homeUpper: boolean;
  /** Epoch ms when this fixture's opening price was first locked. */
  recordedAt: number;
}

export interface Mix555Change {
  /** Epoch ms of the poll that first saw the new price. */
  at: number;
  kind: "body" | "goal" | "side";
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
  /** Locked opening odds recorded the first time the fixture appeared. Never overwritten. */
  opening?: Mix555Opening;
  /** The prices the next poll is compared against. */
  last: Mix555PriceSignature & { homeUpper?: boolean };
}

/** Keyed by the feed's numeric match id, stringified. */
export type Mix555History = Record<string, Mix555MatchHistory>;

/** Response payload returned by the shared Cloudflare Worker `/api/mix555/snapshot`. */
export interface Mix555SnapshotPayload {
  collectionId: number | null;
  date: string;
  updatedAt: number;
  matches: Mix555Match[];
  history: Mix555History;
}

/** Strips trailing slashes and rejects non-http(s) URLs. */
export function normalizeMix555SyncBase(raw: unknown): string {
  const trimmed = String(raw ?? "").trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
    return trimmed;
  } catch {
    return "";
  }
}

/** Stable numeric slate key for grouping a day's 555mix collection. */
export function resolveMix555SlateId(
  payload: Mix555Payload | null | undefined,
  fallbackNowMs: number = Date.now()
): number {
  const rawId = Number(payload?.id);
  if (Number.isFinite(rawId) && rawId > 0) return Math.trunc(rawId);
  const dateStr = String(payload?.date ?? "").trim();
  const parsedMs = dateStr ? Date.parse(dateStr) : NaN;
  const baseMs = Number.isFinite(parsedMs) ? parsedMs : fallbackNowMs;
  const shifted = new Date(baseMs + MIX555_OFFSET_MINUTES * 60_000);
  const y = shifted.getUTCFullYear();
  const m = shifted.getUTCMonth() + 1;
  const d = shifted.getUTCDate();
  return y * 10000 + m * 100 + d;
}

function rowHomeUpper(row: Partial<ScannedMatchRow>): boolean | undefined {
  if (typeof row.homeHasArrow === "boolean") return row.homeHasArrow;
  if (typeof row.awayHasArrow === "boolean") return !row.awayHasArrow;
  return undefined;
}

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
    const nextUpper = rowHomeUpper(row);
    const nextState =
      typeof nextUpper === "boolean" ? { ...next, homeUpper: nextUpper } : next;
    const bucket = history[key];

    if (!bucket) {
      history[key] = {
        count: 0,
        lastChangedAt: 0,
        changes: [],
        opening: {
          handicap: next.handicap,
          goalLine: next.goalLine,
          homeUpper: nextUpper !== false,
          recordedAt: at,
        },
        last: nextState,
      };
      continue;
    }

    const before = bucket.last ?? nextState;
    // Never overwrite an existing opening price; backfill once only for legacy localStorage records.
    const opening: Mix555Opening = bucket.opening ?? {
      handicap: before.handicap,
      goalLine: before.goalLine,
      homeUpper: typeof before.homeUpper === "boolean" ? before.homeUpper : nextUpper !== false,
      recordedAt: bucket.lastChangedAt > 0 ? bucket.lastChangedAt : at,
    };
    const bodyMoved = before.handicap !== next.handicap;
    const goalMoved = before.goalLine !== next.goalLine;
    const sideMoved =
      typeof before.homeUpper === "boolean" &&
      typeof nextUpper === "boolean" &&
      before.homeUpper !== nextUpper;

    if (!bodyMoved && !goalMoved && !sideMoved) {
      history[key] = { ...bucket, opening, last: nextState };
      continue;
    }

    let updated: Mix555MatchHistory = { ...bucket, opening };
    if (bodyMoved) {
      updated = bumpChange(updated, { at, kind: "body", from: before.handicap, to: next.handicap }, cap);
    }
    if (goalMoved) {
      updated = bumpChange(updated, { at, kind: "goal", from: before.goalLine, to: next.goalLine }, cap);
    }
    if (sideMoved) {
      updated = bumpChange(
        updated,
        { at, kind: "side", from: before.homeUpper ? "home" : "away", to: nextUpper ? "home" : "away" },
        cap
      );
    }
    history[key] = { ...updated, last: nextState };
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

export type Mix555MoveDirection = "up" | "down" | "flat";

/**
 * Compares two Myanmar/Asian odds tokens for the 555mix move indicator using
 * the signed printed value (`baseGoals * 200 + water`, where `+15` is higher
 * than `+5` and `+5` is higher than `-5`).
 *
 * Examples from the live sheet:
 *   - `2 +10` → `2 +5`  ⇒ `"down"` (red ▼)
 *   - `2 +15` → `2 +5`  ⇒ `"down"` (red ▼)
 *   - `2 -5`  → `2 +15` ⇒ `"up"`   (green ▲)
 *   - `2 +10` → `2 -5`  ⇒ `"down"` (red ▼)
 *
 * Note: This differs intentionally from `parseOddsLine().score200` (which
 * subtracts water for Local-vs-Online handicap-advantage math).
 */
export function mix555MoveDirection(from: string, to: string): Mix555MoveDirection {
  const a = parseOddsLine(from);
  const b = parseOddsLine(to);
  if (!a || !b) return "flat";
  const signedValue = (p: typeof a) =>
    p.format === "myanmar" ? Math.round(p.baseGoals * 200 + p.water) : p.score200;
  const av = signedValue(a);
  const bv = signedValue(b);
  if (bv > av) return "up";
  if (bv < av) return "down";
  return "flat";
}

export interface Mix555MarketMove {
  kind: "body" | "goal";
  from: string;
  to: string;
  at: number;
  count: number;
  direction: Mix555MoveDirection;
}

export interface Mix555RowMoves {
  body: Mix555MarketMove | null;
  goal: Mix555MarketMove | null;
  sideCount: number;
  lastChangedAt: number;
  totalCount: number;
}

/**
 * Separates a fixture's recorded moves into Body and Goal markets with each
 * market's latest step, direction (`up`/`down`/`flat`), and count.
 */
export function summarizeMix555Moves(
  history: Mix555History | null,
  row: Partial<ScannedMatchRow>
): Mix555RowMoves | null {
  const key = historyKey(row);
  if (!key || !history) return null;
  const bucket = history[key];
  if (!bucket || bucket.count === 0) return null;

  let body: Mix555MarketMove | null = null;
  let goal: Mix555MarketMove | null = null;
  let sideCount = 0;

  // `bucket.changes` is stored newest-first, so the first hit per market is
  // the most recent change.
  for (const ch of bucket.changes ?? []) {
    if (ch.kind === "body") {
      if (!body) {
        body = {
          kind: "body",
          from: ch.from,
          to: ch.to,
          at: ch.at,
          count: 1,
          direction: mix555MoveDirection(ch.from, ch.to),
        };
      } else {
        body.count += 1;
      }
    } else if (ch.kind === "goal") {
      if (!goal) {
        goal = {
          kind: "goal",
          from: ch.from,
          to: ch.to,
          at: ch.at,
          count: 1,
          direction: mix555MoveDirection(ch.from, ch.to),
        };
      } else {
        goal.count += 1;
      }
    } else if (ch.kind === "side") {
      sideCount += 1;
    }
  }

  return {
    body,
    goal,
    sideCount,
    lastChangedAt: bucket.lastChangedAt,
    totalCount: bucket.count,
  };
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

/* ------------------------------------------------------------------ *
 * Ordering
 * ------------------------------------------------------------------ */

/**
 * 555mix's own site prints the headline fixtures first, whatever their
 * kick-off. That order is not in the JSON — the feed is chronological, and the
 * priority endpoints (`live`, `hot`, `?sort=priority`) all answer 401 — so the
 * same idea is rebuilt here from the league name alone.
 *
 * Only the league *name* is available: the feed's league object carries no
 * country. That is why a bare "Premier League" cannot be trusted — Egypt,
 * Belarus and Kazakhstan each run one — so every entry below is spelled out in
 * full, and anything unrecognised falls to the bottom band.
 */
const TIER_TOP_GROUPS: Array<{
  rank: number;
  names: string[];
  exclude?: RegExp;
}> = [
  // 1. England Premier League
  {
    rank: 1,
    names: [
      "england premier league",
      "english premier league",
      "epl",
      "အင်္ဂလန် ပရီးမီးယားလိဂ်",
      "အင်္ဂလန် ပရီးမီးယား",
      "အင်္ဂလန်ပရီးမီးယားလိဂ်",
      "အင်္ဂလန်ပရီးမီးယား",
    ],
    exclude: /\b(2|u18|u19|u20|u21|u23|youth|reserve|reserves|cup|shield|southern|northern|isthmian|central|east|west)\b|(?:၂|ယူ|လူငယ်|ဖလား)/i,
  },
  // 2. Spain La Liga
  {
    rank: 2,
    names: [
      "spain laliga",
      "spain la liga",
      "spanish laliga",
      "spanish la liga",
      "spain primera division",
      "spain primera liga",
      "laliga",
      "la liga",
      "စပိန် လာလီဂါ",
      "စပိန်လာလီဂါ",
      "လာလီဂါ",
    ],
    exclude: /\b(2|ii|b|smartbank|hypermotion|adelante|segunda|youth|u19|u21|u23|reserve|reserves)\b|(?:၂)/i,
  },
  // 3. Italy Serie A
  {
    rank: 3,
    names: [
      "italian serie a",
      "italy serie a",
      "serie a tim",
      "အီတလီ စီးရီးအေ",
      "အီတလီစီးရီးအေ",
    ],
    exclude: /\b(a2|2|b|c|d|primavera|u19|u20|u21|u23|youth|reserve|reserves|brazil|ecuador)\b|(?:၂|a၂)/i,
  },
  // 4. Germany Bundesliga
  {
    rank: 4,
    names: [
      "germany bundesliga 1",
      "german bundesliga 1",
      "germany 1 bundesliga",
      "1 bundesliga",
      "germany bundesliga",
      "german bundesliga",
      "ဂျာမန် ဘွန်ဒက်လီဂါ ၁",
      "ဂျာမနီ ဘွန်ဒက်လီဂါ ၁",
      "ဂျာမန် ဘွန်ဒက်လီဂါ 1",
      "ဂျာမနီ ဘွန်ဒက်လီဂါ 1",
      "ဂျာမန် ဘွန်ဒက်လီဂါ",
      "ဂျာမနီ ဘွန်ဒက်လီဂါ",
      "ဂျာမန်ဘွန်ဒက်လီဂါ",
      "ဂျာမနီဘွန်ဒက်လီဂါ",
    ],
    exclude: /\b(2|3|ii|iii|u17|u19|u20|u21|u23|youth|reserve|reserves|austria|austrian)\b|(?:၂|၃|ယူ|လူငယ်)/i,
  },
  // 5. France Ligue 1
  {
    rank: 5,
    names: [
      "france ligue 1",
      "french ligue 1",
      "ligue 1",
      "ပြင်သစ် လီဂူ ၁",
      "ပြင်သစ် လီဂူ 1",
      "ပြင်သစ် လိဂ် ၁",
      "ပြင်သစ် လိဂ် 1",
      "ပြင်သစ် လီဂူ",
      "ပြင်သစ်လီဂူ",
    ],
    exclude: /\b(2|b|national|u19|u20|u21|u23|youth|reserve|reserves|morocco|tunisia|algeria|ivory|senegal)\b|(?:၂|ယူ|လူငယ်)/i,
  },
  // 6. UEFA Champions League
  {
    rank: 6,
    names: [
      "uefa champions league",
      "champions league",
      "ယူအီးအက်ဖ်အေ ချန်ပီယံလိဂ်",
      "ချန်ပီယံလိဂ်",
    ],
    exclude: /\b(afc|caf|concacaf|ofc|asia|asian|africa|african|arab|youth|u19|u21|women|woman|futsal)\b|(?:အာရှ|အာဖရိက|လူငယ်|အမျိုးသမီး)/i,
  },
  // 7. UEFA Europa League
  {
    rank: 7,
    names: [
      "uefa europa league",
      "europa league",
      "ယူအီးအက်ဖ်အေ ယူရိုပါလိဂ်",
      "ယူရိုပါလိဂ်",
      "ယူရိုပလိဂ်",
      "ယူရိုပ်လိဂ်",
    ],
    exclude: /\b(conference|youth|u19|u21|women|woman)\b|(?:ကွန်ဖရင့်|လူငယ်|အမျိုးသမီး)/i,
  },
  // 8. England FA Cup
  {
    rank: 8,
    names: [
      "england fa cup",
      "english fa cup",
      "fa cup",
      "အင်္ဂလန် fa cup",
      "အင်္ဂလန် အက်ဖ်အေဖလား",
      "အင်္ဂလန် အက်ဖ်အေ ဖလား",
      "အက်ဖ်အေဖလား",
      "အက်ဖ်အေ ဖလား",
    ],
    exclude: /\b(korea|korean|thai|thailand|myanmar|china|chinese|japan|japanese|singapore|malaysia|hong kong|ghana|nigeria|egypt|india|indonesia|vietnam|scotland|scottish|wales|welsh|ireland|irish|u18|u19|u21|youth|women|woman|trophy|vase)\b|(?:ကိုရီးယား|ထိုင်း|မြန်မာ|တရုတ်|ဂျပန်|အမျိုးသမီး|လူငယ်)/i,
  },
  // 9. England EFL / Carabao / League Cup & Community Shield
  {
    rank: 9,
    names: [
      "england efl cup",
      "english efl cup",
      "efl cup",
      "england carabao cup",
      "english carabao cup",
      "carabao cup",
      "england league cup",
      "english league cup",
      "england fa community shield",
      "england community shield",
      "fa community shield",
      "community shield",
      "အင်္ဂလန် လိဂ်ဖလား",
      "အင်္ဂလန် လိဂ် ဖလား",
      "အင်္ဂလန် ကာရာဘောင်းဖလား",
      "အင်္ဂလန် ကာရာဘောင်း",
      "ကာရာဘောင်းဖလား",
      "ကာရာဘောင်း",
      "အင်္ဂလန် efl ဖလား",
      "အင်္ဂလန် ကွန်မြူနတီဒိုင်း",
      "ကွန်မြူနတီဒိုင်း",
    ],
    exclude: /\b(scotland|scottish|wales|welsh|ireland|irish|japan|japanese|thai|thailand|korea|women|woman|youth|u19|u21|u23|trophy)\b/i,
  },
  // 10. UEFA Conference League
  {
    rank: 10,
    names: [
      "uefa conference league",
      "uefa europa conference league",
      "europa conference league",
      "conference league",
      "ယူရိုပါ ကွန်ဖရင့်လိဂ်",
      "ကွန်ဖရင့်လိဂ်",
    ],
    exclude: /\b(youth|u19|u21|women|woman)\b|(?:လူငယ်|အမျိုးသမီး)/i,
  },
  // 11. Other Big-5 Domestic Cups & Super Cups
  {
    rank: 11,
    names: [
      "uefa super cup",
      "spain copa del rey",
      "copa del rey",
      "spain super cup",
      "supercopa de espana",
      "spain supercopa",
      "italy coppa italia",
      "italian coppa italia",
      "coppa italia",
      "copa italia",
      "super coppa italiana",
      "supercoppa italiana",
      "italy super cup",
      "germany dfb pokal",
      "german dfb pokal",
      "dfb pokal",
      "germany super cup",
      "dfl supercup",
      "france coupe de france",
      "french coupe de france",
      "coupe de france",
      "france super cup",
      "trophee des champions",
      "စပိန် ဘုရင့်ဖလား",
      "စပိန် ကိုပါဒယ်ရေး",
      "အီတလီ ကိုပါအီတာလီယာ",
      "အီတလီ ဖလား",
      "ဂျာမန် dfb ဖလား",
      "ဂျာမနီ dfb ဖလား",
      "ပြင်သစ် ဖလား",
    ],
    exclude: /\b(women|woman|youth|u19|u20|u21|u23|primavera|b)\b|(?:အမျိုးသမီး|လူငယ်)/i,
  },
  // 12. Major International Tournaments
  {
    rank: 12,
    names: [
      "fifa world cup",
      "uefa euro",
      "uefa european championship",
      "copa america",
      "uefa nations league",
      "ကမ္ဘာ့ဖလား",
      "ယူရိုဖလား",
    ],
    exclude: /\b(u17|u19|u20|u21|u23|women|woman|youth|futsal|beach)\b|(?:အမျိုးသမီး|လူငယ်|ဖူဆယ်)/i,
  },
];

const TIER_SECOND: Array<{ names: string[] }> = [
  { names: ["england championship", "english championship", "အင်္ဂလန် ချန်ပီယံရှစ်", "အင်္ဂလန်ချန်ပီယံရှစ်"] },
  { names: ["netherlands eredivisie", "dutch eredivisie", "eredivisie", "နယ်သာလန် အီရီဒီဗီစီ", "ဟော်လန်"] },
  { names: ["portugal primera liga", "portugal primeira liga", "liga portugal", "primeira liga", "ပေါ်တူဂီ ပရီမီယာလီဂါ"] },
  { names: ["turkey super lig", "turkiye super lig", "türkiye süper lig", "တူရကီ စူပါလိဂ်"] },
  { names: ["italian serie b", "italy serie b", "အီတလီ စီးရီးဘီ"] },
  { names: ["spain laliga 2", "spain la liga 2", "spain segunda division", "စပိန် လာလီဂါ ၂", "စပိန် လာလီဂါ 2"] },
  { names: ["germany 2 bundesliga", "germany bundesliga 2", "german 2 bundesliga", "ဂျာမန် ဘွန်ဒက်လီဂါ ၂", "ဂျာမနီ ဘွန်ဒက်လီဂါ ၂", "ဂျာမန် ဘွန်ဒက်လီဂါ 2", "ဂျာမနီ ဘွန်ဒက်လီဂါ 2"] },
  { names: ["france ligue 2", "french ligue 2", "ပြင်သစ် လီဂူ ၂", "ပြင်သစ် လီဂူ 2"] },
  { names: ["belgium pro league", "belgium first division a", "ဘယ်လ်ဂျီယံ"] },
  { names: ["scotland premiership", "scottish premiership", "စကော့တလန် ပရီးမီးယား"] },
  { names: ["greece super league", "greece super league a", "ဂရိ စူပါလိဂ်"] },
  { names: ["switzerland super league", "swiss super league", "ဆွစ်ဇာလန်"] },
  { names: ["austria bundesliga", "austrian bundesliga", "ဩစတြီးယား"] },
  { names: ["denmark superliga", "ဒိန်းမတ်"] },
  { names: ["sweden allsvenskan", "ဆွီဒင်"] },
  { names: ["norway eliteserien", "နော်ဝေ"] },
  { names: ["poland ekstraklasa", "ပိုလန်"] },
  { names: ["russia premier league", "russian premier league", "ရုရှား ပရီးမီးယား"] },
  { names: ["ukraine premier league", "ယူကရိန်း"] },
  { names: ["saudi professional league", "saudi pro league", "ဆော်ဒီ"] },
  { names: ["usa mls", "mls", "major league soccer"] },
  { names: ["brazil serie a", "brazilian serie a", "ဘရာဇီး စီးရီးအေ"] },
  { names: ["argentina liga profesional", "argentina primera division", "အာဂျင်တီးနား"] },
  { names: ["mexico liga mx", "မက္ကဆီကို"] },
  { names: ["japan j1 league", "japan j league", "ဂျပန် ဂျေလိဂ် ၁", "ဂျပန် j1"] },
  { names: ["south korea k league 1", "korea k league 1", "တောင်ကိုရီးယား k လိဂ် ၁"] },
  { names: ["china super league", "chinese super league", "တရုတ် စူပါလိဂ်"] },
  { names: ["australia a league", "australian a league", "ဩစတြေးလျ a လိဂ်"] },
];

/** Lowercase, drop bracket notes, collapse punctuation runs. */
export function normalizeMix555League(value: string): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/[._\-–—/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchesLeagueName(key: string, candidate: string): boolean {
  return key === candidate || key.startsWith(`${candidate} `);
}

function singleMix555LeagueRank(leagueName: string): number {
  const key = normalizeMix555League(leagueName);
  if (!key) return 200;

  for (const group of TIER_TOP_GROUPS) {
    if (group.exclude && group.exclude.test(key)) continue;
    if (group.names.some((name) => matchesLeagueName(key, normalizeMix555League(name)))) {
      return group.rank;
    }
  }

  for (let i = 0; i < TIER_SECOND.length; i += 1) {
    if (TIER_SECOND[i].names.some((name) => matchesLeagueName(key, normalizeMix555League(name)))) {
      return 100 + i;
    }
  }

  return 200;
}

/**
 * Fine-grained priority rank for headline sorting.
 *
 * Lower is more prominent:
 *  - 1..12: Big 5 European leagues, Champions/Europa/Conference League,
 *           England domestic cups, other Big-5 cups, major internationals.
 *  - 100..129: Strong second band (Championship, Eredivisie, Primeira Liga,
 *              Big-5 second divisions, Saudi Pro, MLS, J1, etc.).
 *  - 200: Everything else.
 *
 * Accepts an optional secondary name (e.g. `leagueEn` alongside Burmese
 * `league`) and returns the best matching rank.
 */
export function mix555LeagueRank(leagueName: string, secondaryLeagueName?: string): number {
  const primary = singleMix555LeagueRank(leagueName);
  if (!secondaryLeagueName) return primary;
  const secondary = singleMix555LeagueRank(secondaryLeagueName);
  return Math.min(primary, secondary);
}

/**
 * How prominently a 555mix competition should be listed.
 *
 * 0 is the headline set a reader opens the sheet for, 1 is the strong second
 * band, 2 is everything else.
 */
export function mix555LeagueTier(leagueName: string, secondaryLeagueName?: string): 0 | 1 | 2 {
  const rank = mix555LeagueRank(leagueName, secondaryLeagueName);
  if (rank < 100) return 0;
  if (rank < 200) return 1;
  return 2;
}

/** How the 555mix column is ordered. */
export type Mix555Order = "default" | "time" | "headline";

export const MIX555_DEFAULT_ORDER: Mix555Order = "default";

export function isMix555Order(value: unknown): value is Mix555Order {
  return value === "default" || value === "time" || value === "headline";
}

/** Epoch ms of a fixture's kick-off, or `NaN` when the feed sent nothing usable. */
function kickoffMs(row: Partial<ScannedMatchRow>): number {
  const raw = String((row as { startTime?: string }).startTime ?? "").trim();
  if (!raw) return NaN;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : NaN;
}

/**
 * The row's position in the 555mix feed's own response.
 *
 * `pullMix555` stamps `mix555FeedIndex` before sorting so raw API order
 * survives the column's sort switch. Rows saved before the stamp existed fall
 * back to their current position.
 */
function mix555FeedOrder(row: Partial<ScannedMatchRow>, position: number): number {
  const raw = (row as { mix555FeedIndex?: unknown }).mix555FeedIndex;
  return typeof raw === "number" && Number.isFinite(raw) && raw >= 0 ? Math.trunc(raw) : position;
}

/**
 * Reorders the 555mix column without adding, dropping or copying a row.
 *
 * `default` is the feed's own API order (restored from the feed stamp when the
 * list had been sorted by `time`/`headline`).
 * `time` keeps earliest kick-off first.
 * `headline` lifts the famous competitions to the top in marquee order
 * (England Premier League → Spain La Liga → Italy Serie A → Germany Bundesliga
 * → France Ligue 1 → UEFA Champions/Europa League → England domestic cups →
 * Conference League → other Big-5 cups → Tier 1 → Tier 2), checking both
 * `leagueEn` and `league` so Burmese feed names always rank properly.
 */
export function orderMix555Rows<T extends Partial<ScannedMatchRow>>(
  rows: T[],
  order: Mix555Order
): T[] {
  if (order === "default") {
    // Untouched when no row carries a feed stamp; otherwise the API order comes
    // back, so switching from `time`/`headline` never leaves the old sort behind.
    return rows
      .map((row, index) => ({ row, index, feed: mix555FeedOrder(row, index) }))
      .sort((a, b) => a.feed - b.feed || a.index - b.index)
      .map((entry) => entry.row);
  }
  const decorated = rows.map((row, index) => ({
    row,
    index,
    feed: mix555FeedOrder(row, index),
    rank:
      order === "headline"
        ? mix555LeagueRank(
            String((row as { leagueEn?: string }).leagueEn ?? ""),
            String(row.league ?? "")
          )
        : 0,
    kickoff: kickoffMs(row),
  }));
  decorated.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    const aOk = Number.isFinite(a.kickoff);
    const bOk = Number.isFinite(b.kickoff);
    // A row the feed sent without a start time sorts last instead of first.
    if (aOk && bOk && a.kickoff !== b.kickoff) return a.kickoff - b.kickoff;
    if (aOk !== bOk) return aOk ? -1 : 1;
    // Fixtures at the same minute keep the feed's own order, so a poll never
    // shuffles two rows that are still equal.
    return a.feed - b.feed || a.index - b.index;
  });
  return decorated.map((entry) => entry.row);
}

/** How many fixtures the Dashboard 555mix box lists when nothing is live. */
export const MIX555_HIGHLIGHT_LIMIT = 4;
/** The live list gets one extra slot so a score can lead the box. */
export const MIX555_HIGHLIGHT_LIVE_LIMIT = 4;

/** The fields the Dashboard 555mix box ranks a candidate fixture by. */
export interface Mix555HighlightCandidate {
  isLive: boolean;
  /** Famous clubs in the tie: 0, 1 or 2. */
  bigScore: number;
  /** `mix555LeagueRank` of the fixture's competition (`< 100` = famous league). */
  leagueRank: number;
  /** Position in the 555mix API response; lower came first in the feed. */
  feedOrder: number;
}

/** A headline league or a famous club makes a fixture famous for the box. */
export function isFamousMix555Highlight(
  candidate: Pick<Mix555HighlightCandidate, "bigScore" | "leagueRank">
): boolean {
  return candidate.leagueRank < 100 || candidate.bigScore > 0;
}

/**
 * Picks and orders the Dashboard 555mix box rows.
 *
 * - When any fixture is live, only live fixtures are eligible and the box has
 *   room for `MIX555_HIGHLIGHT_LIVE_LIMIT`; otherwise all fixtures are eligible
 *   with `MIX555_HIGHLIGHT_LIMIT` slots.
 * - Famous fixtures (headline league or famous club) are placed first in
 *   marquee order: league rank, then famous clubs, then feed order. Remaining
 *   slots are filled with the rest in raw 555mix API order.
 * - When the eligible pool has no famous fixture at all, the whole list keeps
 *   the raw 555mix API order — never kick-off time or a previous column sort.
 */
export function pickMix555Highlights<T extends Mix555HighlightCandidate>(
  candidates: T[]
): { items: T[]; liveCount: number } {
  const liveCount = candidates.filter((candidate) => candidate.isLive).length;
  const liveOnly = liveCount > 0;
  const pool = liveOnly ? candidates.filter((candidate) => candidate.isLive) : candidates;
  const famous = pool.filter((candidate) => isFamousMix555Highlight(candidate));
  const byFeedOrder = (a: T, b: T) => a.feedOrder - b.feedOrder;
  let selected: T[];
  if (famous.length > 0) {
    const rest = pool
      .filter((candidate) => !isFamousMix555Highlight(candidate))
      .sort(byFeedOrder);
    const head = [...famous].sort((a, b) => {
      if (a.leagueRank !== b.leagueRank) return a.leagueRank - b.leagueRank;
      if (a.bigScore !== b.bigScore) return b.bigScore - a.bigScore;
      return byFeedOrder(a, b);
    });
    selected = [...head, ...rest];
  } else {
    selected = [...pool].sort(byFeedOrder);
  }
  return {
    items: selected.slice(0, liveOnly ? MIX555_HIGHLIGHT_LIVE_LIMIT : MIX555_HIGHLIGHT_LIMIT),
    liveCount,
  };
}

/* -------------------------------------------------------------------------- *
 * 555mix API League / Team Catalog
 *
 * 555mix sends both Burmese (`name`) and English (`engName`) names on every
 * match. Collecting them into a separate catalog lets the Team Names page keep
 * the OCR/Local registry untouched while automatically discovering new leagues
 * and clubs arriving from 555mix each day.
 * -------------------------------------------------------------------------- */

export interface Mix555CatalogTeam {
  /** Canonical Burmese name (or English fallback if Burmese is empty). */
  name: string;
  /** English name from 555mix API (`engName`). */
  engName: string;
  /** Extra spelling variants seen across polls/dates (excluding name/engName). */
  aliases: string[];
  firstSeenAt: number;
  lastSeenAt: number;
  matchCount: number;
}

export interface Mix555CatalogLeague {
  /** Canonical league name (`match.league.name`). */
  league: string;
  /** English league name (`match.league.engName`). */
  engName: string;
  aliases: string[];
  firstSeenAt: number;
  lastSeenAt: number;
  teams: Mix555CatalogTeam[];
}

export interface Mix555CatalogPayload {
  updatedAt: number;
  totalMatchesScanned: number;
  leagues: Mix555CatalogLeague[];
}

export interface Mix555CatalogSourceEntry {
  raw: Mix555Match;
  firstSeenAt?: number;
  lastSeenAt?: number;
  /** Per-club first sightings, when a source knows them (local fallback cache). */
  homeFirstSeenAt?: number;
  awayFirstSeenAt?: number;
}

/** User-added custom aliases for 555mix teams, keyed by `mix555TeamAliasKey`. */
export type Mix555CustomAliasMap = Record<string, string[]>;

function normalizeCatalogKey(value: string): string {
  return String(value ?? "")
    .normalize("NFKC")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .toLowerCase()
    // "F.C." becomes "fc" so the club designator can be removed as one token.
    .replace(/\b([a-z])\.(?=[a-z]\.|[^a-z]|$)/g, "$1")
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[.\-_/,()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Club designators that do not distinguish one club from another. */
const CATALOG_CLUB_DESIGNATORS = new Set([
  "fc", "afc", "cf", "sc", "sv", "bk", "if", "fk", "sk", "ac", "club", "football",
]);

/**
 * Identity key for a club, tolerant of the spelling noise two feeds introduce:
 * punctuation, accents, and a leading/trailing FC / AFC / CF.
 * "Arsenal F.C." and "Arsenal FC" collapse to the same key.
 */
function catalogTeamKey(name: string, engName = ""): string {
  const tokens = normalizeCatalogKey(engName || name).split(" ").filter(Boolean);
  while (tokens.length > 1 && CATALOG_CLUB_DESIGNATORS.has(tokens[tokens.length - 1])) tokens.pop();
  while (tokens.length > 1 && CATALOG_CLUB_DESIGNATORS.has(tokens[0])) tokens.shift();
  return tokens.join(" ");
}

/** Stable lookup key for attaching user-added aliases to a 555mix catalog team. */
export function mix555TeamAliasKey(_league: string, name: string, engName = ""): string {
  // Deliberately team-only: a league rename in the feed must not orphan an
  // alias the reader typed once. The league argument stays for call-site
  // compatibility and future scoped overrides.
  return catalogTeamKey(name, engName);
}

/** Key used to remember the first day this device saw a club in the feed. */
export function mix555TeamSeenKey(league: string, name: string, engName = ""): string {
  const leagueKey = normalizeCatalogKey(league);
  const teamKey = catalogTeamKey(name, engName);
  if (!teamKey) return "";
  return `${leagueKey}::${teamKey}`;
}

/**
 * Rekeys legacy `league::team` alias entries onto the current team-only key.
 * Additive and idempotent, so running it on an already-migrated map is safe.
 */
export function migrateMix555CustomAliases(raw: unknown): Mix555CustomAliasMap {
  const out: Mix555CustomAliasMap = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [rawKey, rawAliases] of Object.entries(raw as Record<string, unknown>)) {
    if (!Array.isArray(rawAliases)) continue;
    const legacyTeam = String(rawKey).includes("::")
      ? String(rawKey).slice(String(rawKey).lastIndexOf("::") + 2)
      : String(rawKey);
    const key = catalogTeamKey(legacyTeam);
    if (!key) continue;
    for (const candidate of rawAliases) {
      const clean = String(candidate ?? "").trim();
      if (!clean) continue;
      const list = out[key] ?? [];
      if (!list.some((item) => item.toLowerCase() === clean.toLowerCase())) list.push(clean);
      out[key] = list;
    }
  }
  return out;
}

function pushUniqueAlias(list: string[], candidate: string, excludeKeys: Set<string>): void {
  const clean = String(candidate ?? "").trim();
  if (!clean) return;
  const key = normalizeCatalogKey(clean);
  if (!key || excludeKeys.has(key)) return;
  if (list.some((item) => normalizeCatalogKey(item) === key)) return;
  list.push(clean);
}

/**
 * Aggregates raw 555mix match rows (e.g. from Cloudflare D1 `mix555_matches`)
 * into a deduplicated, bilingual league → team catalog.
 */
export function buildMix555Catalog(
  entries: Mix555CatalogSourceEntry[],
  updatedAtMs: number = Date.now()
): Mix555CatalogPayload {
  type TeamAcc = {
    name: string;
    engName: string;
    aliases: string[];
    firstSeenAt: number;
    lastSeenAt: number;
    matchCount: number;
  };
  type LeagueAcc = {
    league: string;
    engName: string;
    aliases: string[];
    firstSeenAt: number;
    lastSeenAt: number;
    teams: Map<string, TeamAcc>;
  };

  const leagueMap = new Map<string, LeagueAcc>();
  let scanned = 0;

  for (const entry of entries ?? []) {
    const match = entry?.raw;
    if (!match || typeof match !== "object") continue;
    const rawLeague = String(match.league?.name ?? match.home?.league?.name ?? "").trim();
    const rawLeagueEn = String(match.league?.engName ?? match.home?.league?.engName ?? "").trim();
    const leagueLabel = rawLeague || rawLeagueEn;
    if (!leagueLabel) continue;

    const leagueKey = normalizeCatalogKey(rawLeagueEn || rawLeague);
    const seenFirst =
      Number.isFinite(entry.firstSeenAt) && Number(entry.firstSeenAt) > 0
        ? Number(entry.firstSeenAt)
        : updatedAtMs;
    const seenLast =
      Number.isFinite(entry.lastSeenAt) && Number(entry.lastSeenAt) > 0
        ? Number(entry.lastSeenAt)
        : seenFirst;

    let leagueAcc = leagueMap.get(leagueKey);
    if (!leagueAcc) {
      leagueAcc = {
        league: leagueLabel,
        engName: rawLeagueEn,
        aliases: [],
        firstSeenAt: seenFirst,
        lastSeenAt: seenLast,
        teams: new Map(),
      };
      leagueMap.set(leagueKey, leagueAcc);
    } else {
      leagueAcc.firstSeenAt = Math.min(leagueAcc.firstSeenAt, seenFirst);
      leagueAcc.lastSeenAt = Math.max(leagueAcc.lastSeenAt, seenLast);
      if (!leagueAcc.engName && rawLeagueEn) leagueAcc.engName = rawLeagueEn;
      const excl = new Set([normalizeCatalogKey(leagueAcc.league), normalizeCatalogKey(leagueAcc.engName)]);
      pushUniqueAlias(leagueAcc.aliases, rawLeague, excl);
      pushUniqueAlias(leagueAcc.aliases, rawLeagueEn, excl);
    }

    const sides = [match.home, match.away];
    let addedSide = false;
    for (const side of sides) {
      const mmName = String(side?.name ?? "").trim();
      const enName = String(side?.engName ?? "").trim();
      const primary = mmName || enName;
      if (!primary) continue;
      addedSide = true;

      const sideSeen = side === match.home ? entry.homeFirstSeenAt : entry.awayFirstSeenAt;
      const teamFirst =
        Number.isFinite(sideSeen) && Number(sideSeen) > 0 ? Number(sideSeen) : seenFirst;
      const teamKey = catalogTeamKey(mmName, enName);
      const existing = leagueAcc.teams.get(teamKey);
      if (!existing) {
        leagueAcc.teams.set(teamKey, {
          name: primary,
          engName: enName,
          aliases: [],
          firstSeenAt: teamFirst,
          lastSeenAt: seenLast,
          matchCount: 1,
        });
      } else {
        existing.firstSeenAt = Math.min(existing.firstSeenAt, teamFirst);
        existing.lastSeenAt = Math.max(existing.lastSeenAt, seenLast);
        existing.matchCount += 1;
        if (!existing.engName && enName) existing.engName = enName;
        if (existing.name === existing.engName && mmName && mmName !== enName) {
          const oldName = existing.name;
          existing.name = mmName;
          const excl = new Set([normalizeCatalogKey(existing.name), normalizeCatalogKey(existing.engName)]);
          pushUniqueAlias(existing.aliases, oldName, excl);
        }
        const excl = new Set([normalizeCatalogKey(existing.name), normalizeCatalogKey(existing.engName)]);
        pushUniqueAlias(existing.aliases, mmName, excl);
        pushUniqueAlias(existing.aliases, enName, excl);
      }
    }
    if (addedSide) scanned += 1;
  }

  const leagues: Mix555CatalogLeague[] = Array.from(leagueMap.values())
    .map((l) => ({
      league: l.league,
      engName: l.engName,
      aliases: l.aliases,
      firstSeenAt: l.firstSeenAt,
      lastSeenAt: l.lastSeenAt,
      teams: Array.from(l.teams.values()).sort((a, b) =>
        (a.engName || a.name).localeCompare(b.engName || b.name)
      ),
    }))
    .sort((a, b) => {
      const tierDiff = mix555LeagueTier(a.engName || a.league) - mix555LeagueTier(b.engName || b.league);
      if (tierDiff !== 0) return tierDiff;
      return (a.engName || a.league).localeCompare(b.engName || b.league);
    });

  return {
    updatedAt: updatedAtMs,
    totalMatchesScanned: scanned,
    leagues,
  };
}

/**
 * Merges two 555mix catalogs (e.g. D1 cloud catalog + live browser rows)
 * without duplicating leagues or clubs.
 */
export function mergeMix555Catalogs(
  base: Mix555CatalogLeague[],
  extra: Mix555CatalogLeague[]
): Mix555CatalogLeague[] {
  const leagueMap = new Map<string, Mix555CatalogLeague>();
  const mergeLeague = (incoming: Mix555CatalogLeague, isExtra: boolean) => {
    const key = normalizeCatalogKey(incoming.engName || incoming.league);
    if (!key) return;
    let target = leagueMap.get(key);
    if (!target) {
      target = {
        league: incoming.league,
        engName: incoming.engName,
        aliases: [...(incoming.aliases ?? [])],
        firstSeenAt: incoming.firstSeenAt || 0,
        lastSeenAt: incoming.lastSeenAt || 0,
        teams: incoming.teams.map((t) => ({ ...t, aliases: [...(t.aliases ?? [])] })),
      };
      leagueMap.set(key, target);
      return;
    }
    if (incoming.firstSeenAt > 0) {
      target.firstSeenAt =
        target.firstSeenAt > 0 ? Math.min(target.firstSeenAt, incoming.firstSeenAt) : incoming.firstSeenAt;
    }
    target.lastSeenAt = Math.max(target.lastSeenAt, incoming.lastSeenAt || 0);
    if (!target.engName && incoming.engName) target.engName = incoming.engName;
    const leagueExcl = new Set([normalizeCatalogKey(target.league), normalizeCatalogKey(target.engName)]);
    pushUniqueAlias(target.aliases, incoming.league, leagueExcl);
    pushUniqueAlias(target.aliases, incoming.engName, leagueExcl);
    for (const a of incoming.aliases ?? []) pushUniqueAlias(target.aliases, a, leagueExcl);

    const teamMap = new Map<string, Mix555CatalogTeam>();
    for (const t of target.teams) teamMap.set(catalogTeamKey(t.name, t.engName), t);
    for (const t of incoming.teams ?? []) {
      const tk = catalogTeamKey(t.name, t.engName);
      if (!tk) continue;
      const existing = teamMap.get(tk);
      if (!existing) {
        teamMap.set(tk, { ...t, aliases: [...(t.aliases ?? [])] });
      } else {
        if (t.firstSeenAt > 0) {
          existing.firstSeenAt =
            existing.firstSeenAt > 0 ? Math.min(existing.firstSeenAt, t.firstSeenAt) : t.firstSeenAt;
        }
        existing.lastSeenAt = Math.max(existing.lastSeenAt, t.lastSeenAt || 0);
        if (!isExtra) existing.matchCount = Math.max(existing.matchCount, t.matchCount || 0);
        if (!existing.engName && t.engName) existing.engName = t.engName;
        const excl = new Set([normalizeCatalogKey(existing.name), normalizeCatalogKey(existing.engName)]);
        pushUniqueAlias(existing.aliases, t.name, excl);
        pushUniqueAlias(existing.aliases, t.engName, excl);
        for (const a of t.aliases ?? []) pushUniqueAlias(existing.aliases, a, excl);
      }
    }
    target.teams = Array.from(teamMap.values()).sort((a, b) =>
      (a.engName || a.name).localeCompare(b.engName || b.name)
    );
  };

  for (const l of base ?? []) mergeLeague(l, false);
  for (const l of extra ?? []) mergeLeague(l, true);

  return Array.from(leagueMap.values()).sort((a, b) => {
    const tierDiff = mix555LeagueTier(a.engName || a.league) - mix555LeagueTier(b.engName || b.league);
    if (tierDiff !== 0) return tierDiff;
    return (a.engName || a.league).localeCompare(b.engName || b.league);
  });
}

/**
 * 555mix and LiveScores print the same competition under different names.
 *
 * The linker refuses a fixture whose competition the registry contradicts, so
 * a 555mix league the live feed calls something else left the whole column
 * without scores even when both clubs matched exactly: "UAE Pro-League" vs
 * "United Arab Emirates Pro League", "Greece Cup" vs "Greece Cup Final Stage".
 *
 * Keyed by `normalizeCatalogKey(555mix league name)`, valued with the name the
 * live feed prints. The 555mix spelling still shows on screen — this table is
 * only fed into the link registry, never into a row.
 */
const MIX555_LIVE_LEAGUE_NAMES: Record<string, string> = {
  "uae pro league": "United Arab Emirates Pro League",
  "united arab emirates u23": "United Arab Emirates Pro League U23",
  "uae division 1 group a": "United Arab Emirates Division 1",
  "hong kong senior challenge shield": "Hong Kong Senior Shield",
  "israel cup": "Israel State Cup",
  "v league 1": "Vietnam V-League",
  "bahraini premier league": "Bahrain Premier League",
  "algerian ligue professionnelle 1": "Algeria Ligue 1",
  "albania super league": "Albania Kategoria Superiore",
  "thai league 1": "Thailand Thai League",
  "professional tunisian league 1": "Tunisia Ligue I",
  "jordan premier league": "Jordan Pro League",
  "botola pro 1": "Morocco Botola Pro",
  "liga portugal 2": "Portugal Liga Portugal 2",
  "greece cup": "Greece Cup Final Stage",
  "saudi super cup": "Saudi Arabia Super Cup",
  "turkey cup": "Turkiye Cup: Qualification",
};

/** The live feed's spelling of a 555mix league, or `""` when they already agree. */
export function mix555LiveLeagueName(leagueName: string): string {
  return MIX555_LIVE_LEAGUE_NAMES[normalizeCatalogKey(leagueName)] ?? "";
}

/**
 * 555mix and LiveScores print a few of the same clubs under different names.
 *
 * These are feeding the link registry only, never a displayed row, so the
 * sheet stays exactly as 555mix sends it. Keyed by the 555mix spelling (the
 * English `engName`, falling back to the Burmese name), valued with the name
 * LiveScores prints.
 */
const MIX555_LIVE_TEAM_NAMES: Record<string, string> = {
  "khor fakkan": "Khorfakkan",
  "sebat genclikspor": "Sebat Genclik Spor",
  sifakesi: "CS Sfaxien",
  "ks dinamo tirana": "FC Dinamo City",
  "raja club athletic": "Raja Casablanca",
  // Flashscore/LiveScore spellings seen on real slates (link registry only).
  "tai po fc": "Tai Po",
  "eastern fc": "Eastern AA",
  "tdtt bac ninh": "Bac Ninh",
  "dubba al husun": "Dibba Al Hisn",
  "al arabi uae": "Al Arabi",
  "a ali csc": "Ali CSC",
  fnjaa: "Fanja SC",
  // Flashscore's short handles for the UAE Pro League U23 sides.
  "ajman scc u23": "Ajman U23",
  "baniyas sc u23": "Bani Yas U23",
  "al ittihad kalba u23": "Ittihad Kalba U23",
  "dubai united u23": "United FC U23",
  "hatta club u23": "Hatta U23",
};

/** The live feed's spelling of a 555mix club, or `""` when they already agree. */
export function mix555LiveTeamName(teamName: string): string {
  return MIX555_LIVE_TEAM_NAMES[normalizeCatalogKey(teamName)] ?? "";
}

/**
 * Converts the 555mix catalog (plus user-added aliases) into the standard
 * `league -> teams` registry shape consumed by `linkScannedFixtures`.
 */
export function mix555CatalogToRegistry(
  leagues: Mix555CatalogLeague[],
  customAliases: Mix555CustomAliasMap = {}
): Array<{
  league: string;
  leagueAliases: string[];
  teams: Array<{ name: string; aliases: string[] }>;
}> {
  return (leagues ?? []).map((l) => {
    // The registry exists for linking, so its league name must be one the live
    // feed also uses. When the two feeds disagree, translate it here and keep
    // the 555mix spelling as an alias so the row still resolves confidently.
    const liveLeague = mix555LiveLeagueName(l.league) || mix555LiveLeagueName(l.engName);
    const canonicalLeague = liveLeague || l.league;
    const leagueExcl = new Set([normalizeCatalogKey(canonicalLeague)]);
    const leagueAliases: string[] = [];
    if (liveLeague) pushUniqueAlias(leagueAliases, l.league, leagueExcl);
    if (l.engName) pushUniqueAlias(leagueAliases, l.engName, leagueExcl);
    for (const a of l.aliases ?? []) pushUniqueAlias(leagueAliases, a, leagueExcl);

    const teams = (l.teams ?? []).map((t) => {
      const excl = new Set([normalizeCatalogKey(t.name)]);
      const aliases: string[] = [];
      if (t.engName) pushUniqueAlias(aliases, t.engName, excl);
      const liveName = mix555LiveTeamName(t.engName) || mix555LiveTeamName(t.name);
      if (liveName) pushUniqueAlias(aliases, liveName, excl);
      for (const a of t.aliases ?? []) pushUniqueAlias(aliases, a, excl);
      const custom =
        customAliases[mix555TeamAliasKey(l.league, t.name, t.engName)] ??
        customAliases[mix555TeamAliasKey(l.engName || l.league, t.name, t.engName)] ??
        [];
      for (const a of custom) pushUniqueAlias(aliases, a, excl);
      return { name: t.name, aliases };
    });

    return {
      league: canonicalLeague,
      leagueAliases,
      teams,
    };
  });
}

/** Counts leagues and teams whose first sighting falls on `nowMs`'s Myanmar day. */
export function countMix555NewToday(
  leagues: Mix555CatalogLeague[],
  nowMs: number = Date.now()
): { newLeagues: number; newTeams: number } {
  const today = myanmarDayStamp(nowMs);
  if (!today) return { newLeagues: 0, newTeams: 0 };
  let newLeagues = 0;
  let newTeams = 0;
  for (const league of leagues ?? []) {
    if (myanmarDayStamp(league.firstSeenAt) === today) newLeagues += 1;
    for (const team of league.teams ?? []) {
      if (myanmarDayStamp(team.firstSeenAt) === today) newTeams += 1;
    }
  }
  return { newLeagues, newTeams };
}

/** One archived daily slate stored in D1 (`mix555_slates`). */
export interface Mix555SlateSummary {
  collectionId: number;
  slateDate: string;
  firstSeenAt: number;
  lastSeenAt: number;
  matchCount: number;
}

/** `YYYY-MM-DD` extracted from a plain day or an ISO feed timestamp. */
function mix555SlateDay(raw: unknown): string {
  const text = String(raw ?? "").trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/.exec(text);
  if (!m) return "";
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== mo - 1 ||
    dt.getUTCDate() !== d
  ) {
    return "";
  }
  return `${m[1]}-${m[2]}-${m[3]}`;
}

/**
 * Normalizes the `/api/mix555/slates` payload from either the Cloudflare Worker
 * or the Express proxy, sorting newest first and dropping malformed entries.
 */
export function normalizeMix555Slates(raw: unknown): Mix555SlateSummary[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { slates?: unknown[] }).slates)
    ? (raw as { slates: unknown[] }).slates
    : [];
  const byId = new Map<number, Mix555SlateSummary>();
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const id = Number(rec.collectionId ?? rec.collection_id);
    if (!Number.isFinite(id) || id <= 0) continue;
    const collectionId = Math.trunc(id);
    const slateDate = mix555SlateDay(rec.slateDate ?? rec.slate_date);
    const firstSeenAt = Number(rec.firstSeenAt ?? rec.first_seen_at) || 0;
    const lastSeenAt = Number(rec.lastSeenAt ?? rec.last_seen_at) || 0;
    const matchCount = Math.max(0, Math.trunc(Number(rec.matchCount ?? rec.match_count) || 0));
    byId.set(collectionId, { collectionId, slateDate, firstSeenAt, lastSeenAt, matchCount });
  }
  return [...byId.values()].sort(
    (a, b) => b.lastSeenAt - a.lastSeenAt || b.collectionId - a.collectionId
  );
}

/**
 * Returns the YYYY-MM-DD date of an archived slate plus the following day so
 * fixtures kicking off past midnight still match their FT scores.
 */
export function mix555ArchiveScoreDates(slateDate: string): string[] {
  const day = mix555SlateDay(slateDate);
  if (!day) return [];
  const [y, mo, d] = day.split("-").map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  const next = new Date(dt.getTime() + 86_400_000);
  const fmt = (x: Date) =>
    `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, "0")}-${String(
      x.getUTCDate()
    ).padStart(2, "0")}`;
  return [fmt(dt), fmt(next)];
}

/** One in-app odds-change notification generated from a live 555mix poll. */
export interface Mix555NoticeItem {
  id: string;
  matchId: string;
  homeTeam: string;
  awayTeam: string;
  league: string;
  kind: "body" | "goal" | "side";
  from: string;
  to: string;
  at: number;
  direction: Mix555MoveDirection;
  read: boolean;
}

export function mix555NoticeId(
  matchId: string,
  kind: "body" | "goal" | "side",
  at: number,
  from: string,
  to: string
): string {
  return `${matchId}:${kind}:${at}:${from}->${to}`;
}

/**
 * Compares `prevHistory` against `nextHistory` and returns newly recorded price
 * or side changes enriched with fixture labels from `rows`, newest first.
 */
export function detectNewMix555Notices(
  prevHistory: Mix555History | null | undefined,
  nextHistory: Mix555History | null | undefined,
  rows: ReadonlyArray<Partial<ScannedMatchRow & { mix555Id?: number }>>,
  seenIds: ReadonlySet<string> = new Set()
): Mix555NoticeItem[] {
  if (!nextHistory) return [];
  const prev = prevHistory ?? {};
  const rowById = new Map<string, Partial<ScannedMatchRow & { mix555Id?: number }>>();
  for (const r of rows ?? []) {
    if (Number.isFinite(r.mix555Id)) rowById.set(String(r.mix555Id), r);
  }

  const out: Mix555NoticeItem[] = [];
  for (const [matchId, bucket] of Object.entries(nextHistory)) {
    const changes = bucket?.changes ?? [];
    if (changes.length === 0) continue;
    const prevKeys = new Set(
      (prev[matchId]?.changes ?? []).map((c) => mix555NoticeId(matchId, c.kind, c.at, c.from, c.to))
    );
    const row = rowById.get(matchId);
    const homeTeam = String(row?.homeTeam ?? "").trim() || "—";
    const awayTeam = String(row?.awayTeam ?? "").trim() || "—";
    const league = String(row?.league ?? "").trim();

    for (const ch of changes) {
      const id = mix555NoticeId(matchId, ch.kind, ch.at, ch.from, ch.to);
      if (prevKeys.has(id) || seenIds.has(id)) continue;
      out.push({
        id,
        matchId,
        homeTeam,
        awayTeam,
        league,
        kind: ch.kind,
        from: ch.from,
        to: ch.to,
        at: ch.at,
        direction: ch.kind === "side" ? "flat" : mix555MoveDirection(ch.from, ch.to),
        read: false,
      });
    }
  }
  return out.sort((a, b) => b.at - a.at);
}

