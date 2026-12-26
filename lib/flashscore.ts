/**
 * Flashscore day-feed fallback for fixtures LiveScore does not carry.
 *
 * The feed is a plain-text `~`/`¬` separated stream of stage headers and
 * matches. Only the server calls it: the browser keeps reading this app's
 * `/api/live-scores` contract, so the same normalised shape works for both
 * sources and no third-party host has to be added to the page's CSP.
 *
 * Everything below the fetch is pure, which is what lets the tests pin the
 * parsing, status mapping and merge rules down.
 */
import type { LiveLeague, LiveMatch, LiveScoresPayload, MatchStatus } from "./livescores.ts";

/** Public day-feed host Flashscore's own pages call. */
export const FLASHSCORE_FEED_BASE = "https://global.flashscore.ninja/2/x/feed";

/**
 * The feed rejects requests without this header (401). It is the constant the
 * site itself sends, not an account credential.
 */
export const FLASHSCORE_FSIGN = "SW9D1eZo";

/** A browser user-agent; the feed also refuses obviously scripted clients. */
export const FLASHSCORE_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

/** The day feed only answers for the current week window. */
export const FLASHSCORE_MAX_DAY_OFFSET = 7;

const MS_PER_DAY = 86_400_000;

function validIsoDate(date: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return false;
  const [, y, m, d] = match;
  const parsed = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return (
    parsed.getUTCFullYear() === Number(y) &&
    parsed.getUTCMonth() === Number(m) - 1 &&
    parsed.getUTCDate() === Number(d)
  );
}

/**
 * How many whole days `date` (`YYYY-MM-DD`) sits from the server's UTC day.
 * Returns null when the date is malformed or outside the feed's window, so the
 * route can skip the upstream call instead of guessing a day offset.
 */
export function flashscoreDayOffset(date: string, now: Date = new Date()): number | null {
  if (!validIsoDate(date)) return null;
  const [y, m, d] = date.split("-").map(Number);
  const target = Date.UTC(y, m - 1, d);
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const offset = Math.round((target - today) / MS_PER_DAY);
  if (Math.abs(offset) > FLASHSCORE_MAX_DAY_OFFSET) return null;
  return offset;
}

/** URL for one UTC day's feed; timezone 0 keeps the day aligned with `date`. */
export function flashscoreFeedUrl(offset: number): string {
  return `${FLASHSCORE_FEED_BASE}/f_1_${offset}_0_en_1`;
}

function parseFields(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of block.split("¬")) {
    const at = part.indexOf("÷");
    if (at <= 0) continue;
    out[part.slice(0, at)] = part.slice(at + 1);
  }
  return out;
}

/** Display-case strings the feed sends in full capitals ("UNITED ARAB EMIRATES"). */
function displayText(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed !== trimmed.toUpperCase()) return trimmed;
  return trimmed
    .toLowerCase()
    .split(/\s+/)
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : word))
    .join(" ");
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0])
    .join("")
    .slice(0, 3)
    .toUpperCase() || "?";
}

function toIsoKickoff(unixSeconds: string | undefined): string | null {
  if (!unixSeconds) return null;
  const parsed = Number(unixSeconds);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  const date = new Date(parsed * 1000);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function scoreValue(value: string | undefined, status: MatchStatus): number | null {
  if (value === undefined || value === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  if (status === "scheduled" || status === "other") return null;
  return parsed;
}

function mapStatus(ab: string | undefined): { status: MatchStatus; label: string } {
  if (ab === "2") return { status: "live", label: "LIVE" };
  if (ab === "3") return { status: "finished", label: "FT" };
  if (ab === "4") return { status: "other", label: "Postponed" };
  if (ab === "5") return { status: "other", label: "Canceled" };
  if (ab === "1") return { status: "scheduled", label: "NS" };
  // Unknown codes stay visible but carry no score, same as LiveScore's "other".
  return { status: ab ? "other" : "scheduled", label: ab ? "—" : "NS" };
}

/**
 * Normalise the feed text into the same contract `/api/live-scores` already
 * returns. Matches with a missing side or kick-off are skipped: a fixture with
 * no timestamp cannot be placed on the day the caller asked for.
 */
export function normalizeFlashscoreFeed(
  raw: string,
  date: string,
  nowMs: number = Date.now()
): LiveScoresPayload {
  const matches: LiveMatch[] = [];
  const leagues: LiveLeague[] = [];
  const seenLeagues = new Set<string>();
  let stage: { id: string; country: string; name: string } | null = null;

  for (const part of String(raw || "").split("~")) {
    const block = part.trim();
    if (!block) continue;
    if (block.startsWith("ZA÷")) {
      const fields = parseFields(block);
      const title = fields.ZA || "";
      const colon = title.indexOf(":");
      const countryRaw = colon >= 0 ? title.slice(0, colon) : fields.ZY || "";
      const nameRaw = colon >= 0 ? title.slice(colon + 1) : title || fields.ZL || "";
      const country = displayText(countryRaw) || displayText(fields.ZY || "");
      const name = displayText(nameRaw) || "Competition";
      const stageId = fields.ZEE || fields.ZC || name;
      stage = { id: `fs-${stageId}`, country, name };
      continue;
    }
    if (!block.startsWith("AA÷") || !stage) continue;
    const fields = parseFields(block);
    const homeName = String(fields.CX || "").trim();
    const awayName = String(fields.AF || "").trim();
    const kickoff = toIsoKickoff(fields.AD);
    if (!homeName || !awayName || !kickoff) continue;

    const { status, label } = mapStatus(fields.AB);
    if (!seenLeagues.has(stage.id)) {
      seenLeagues.add(stage.id);
      leagues.push({
        id: stage.id,
        name: stage.name,
        country: stage.country,
        order: leagues.length,
        badgeUrl: null,
      });
    }
    matches.push({
      id: `fs-${fields.AA || `${stage.id}-${homeName}-${awayName}`}`,
      leagueId: stage.id,
      status,
      statusLabel: label,
      minute: null,
      kickoff,
      home: {
        name: homeName,
        short: initials(homeName),
        color: null,
        logo: null,
        score: scoreValue(fields.AG, status),
      },
      away: {
        name: awayName,
        short: initials(awayName),
        color: null,
        logo: null,
        score: scoreValue(fields.AT, status),
      },
    });
  }

  const usedLeagues = new Set(matches.map((match) => match.leagueId));
  const keptLeagues = leagues
    .filter((league) => usedLeagues.has(league.id))
    .map((league, order) => ({ ...league, order }));

  const statusRank: Record<MatchStatus, number> = { live: 0, finished: 1, scheduled: 2, other: 3 };
  matches.sort((a, b) => {
    if (a.status !== b.status) return statusRank[a.status] - statusRank[b.status];
    const at = a.kickoff ? Date.parse(a.kickoff) : Number.MAX_SAFE_INTEGER;
    const bt = b.kickoff ? Date.parse(b.kickoff) : Number.MAX_SAFE_INTEGER;
    if (at !== bt) return at - bt;
    return a.home.name.localeCompare(b.home.name);
  });

  return { ok: true, date, updatedAt: nowMs, leagues: keptLeagues, matches };
}

function foldTokens(value: string | undefined): string[] {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

const CLUB_STOP_WORDS = new Set([
  "fc",
  "afc",
  "cf",
  "sc",
  "sv",
  "bk",
  "if",
  "fk",
  "sk",
  "ac",
  "club",
  "football",
  "the",
]);

function teamTokens(value: string | undefined): string[] {
  return foldTokens(value).filter(
    (token) => token.length >= 3 && !CLUB_STOP_WORDS.has(token)
  );
}

/**
 * The two feeds abbreviate the same club differently ("Al Nasr" vs "Al-Nasr
 * SC", "Sharjah" vs "Sharjah Cultural Club"). Token-set equality or a subset
 * in either direction recognises those without matching "Manchester United"
 * against "Manchester City": the extra token has to be a real part of the
 * longer name, not a replacement for one.
 */
const FEED_TOKEN_ALIASES: Record<string, string> = {
  utd: "united",
  wed: "wednesday",
};

/** Feed abbreviations/prefixes of one club word ("utd" / "united", "wed" / "wednesday"). */
function feedTokenMatches(a: string, b: string): boolean {
  if (a === b) return true;
  const left = FEED_TOKEN_ALIASES[a] ?? a;
  const right = FEED_TOKEN_ALIASES[b] ?? b;
  if (left === right) return true;
  return left.length >= 3 && right.length >= 3 && (left.startsWith(right) || right.startsWith(left));
}

function teamNamesOverlap(a: string | undefined, b: string | undefined): boolean {
  const left = teamTokens(a);
  const right = teamTokens(b);
  if (left.length === 0 || right.length === 0) return false;
  const [shorter, longer] =
    left.length <= right.length ? [left, right] : [right, left];
  return shorter.every((token) => longer.some((candidate) => feedTokenMatches(token, candidate)));
}

const OVERLAP_KICKOFF_WINDOW_MS = 30 * 60_000;

const ORDINALS: Record<string, string> = {
  first: "1",
  "1st": "1",
  second: "2",
  "2nd": "2",
  third: "3",
  "3rd": "3",
  fourth: "4",
  "4th": "4",
};

function leagueDedupeKey(country: string | undefined, name: string | undefined): string {
  const tokens = [...foldTokens(country), ...foldTokens(name)].map(
    (token) => ORDINALS[token] ?? token
  );
  return Array.from(new Set(tokens)).sort().join(" ");
}

function fixturePairKey(home: string | undefined, away: string | undefined): string {
  const pair = [foldTokens(home).join(" "), foldTokens(away).join(" ")].sort();
  return `${pair[0]}|${pair[1]}`;
}

/**
 * Add only the Flashscore fixtures LiveScore does not already cover.
 *
 * A fallback competition that matches a primary one is mapped onto the primary
 * league id instead of skipped wholesale, so a missing fixture inside a league
 * LiveScore already carries still gets filled. When the two feeds call the
 * same competition by different names, a duplicate fixture proves the
 * correspondence and its league is remapped the same way. Overlapping
 * fixtures are dropped by exact club pair or same-kickoff club overlap so the
 * linker never sees one match twice and reports it as ambiguous.
 */
/**
 * Last-line self-heal for a merged day: drop any fixture the same matchday
 * lists twice under slightly different club spellings, keeping the first copy.
 * Runs on every `/api/live-scores` response so a feed change can never make
 * the UI see the same match twice and call it ambiguous.
 */
export function dedupeLiveScorePayload(payload: LiveScoresPayload): LiveScoresPayload {
  if (!payload || !Array.isArray(payload.matches) || payload.matches.length <= 1) return payload;
  const kept: LiveMatch[] = [];
  for (const match of payload.matches) {
    const kickoffMs = match.kickoff ? Date.parse(match.kickoff) : NaN;
    const duplicate = kept.some((other) => {
      const otherKickoff = other.kickoff ? Date.parse(other.kickoff) : NaN;
      if (Number.isFinite(kickoffMs) && Number.isFinite(otherKickoff)) {
        if (Math.abs(kickoffMs - otherKickoff) > OVERLAP_KICKOFF_WINDOW_MS) return false;
      }
      const sameWay =
        teamNamesOverlap(match.home.name, other.home.name) &&
        teamNamesOverlap(match.away.name, other.away.name);
      const swapped =
        teamNamesOverlap(match.home.name, other.away.name) &&
        teamNamesOverlap(match.away.name, other.home.name);
      return sameWay || swapped;
    });
    if (!duplicate) kept.push(match);
  }
  if (kept.length === payload.matches.length) return payload;
  return { ...payload, matches: kept };
}

export function mergeLiveScorePayloads(
  primary: LiveScoresPayload,
  fallback: LiveScoresPayload
): LiveScoresPayload {
  const primaryLeagueIdByKey = new Map<string, string>();
  for (const league of primary.leagues) {
    const key = leagueDedupeKey(league.country, league.name);
    if (!primaryLeagueIdByKey.has(key)) primaryLeagueIdByKey.set(key, league.id);
  }

  const primaryFixtures = primary.matches.map((match) => ({
    leagueId: match.leagueId,
    kickoffMs: match.kickoff ? Date.parse(match.kickoff) : NaN,
    home: match.home.name,
    away: match.away.name,
  }));
  const primaryPairLeague = new Map<string, string>();
  for (const match of primary.matches) {
    const key = fixturePairKey(match.home.name, match.away.name);
    if (!primaryPairLeague.has(key)) primaryPairLeague.set(key, match.leagueId);
  }

  const findOverlap = (match: LiveMatch): string | null => {
    const kickoffMs = match.kickoff ? Date.parse(match.kickoff) : NaN;
    if (!Number.isFinite(kickoffMs)) return null;
    for (const other of primaryFixtures) {
      if (!Number.isFinite(other.kickoffMs)) continue;
      if (Math.abs(kickoffMs - other.kickoffMs) > OVERLAP_KICKOFF_WINDOW_MS) continue;
      const sameWay =
        teamNamesOverlap(match.home.name, other.home) &&
        teamNamesOverlap(match.away.name, other.away);
      const swapped =
        teamNamesOverlap(match.home.name, other.away) &&
        teamNamesOverlap(match.away.name, other.home);
      if (sameWay || swapped) return other.leagueId;
    }
    return null;
  };

  const fallbackLeagueIdByKey = new Map<string, string>();
  for (const league of fallback.leagues) {
    const primaryId = primaryLeagueIdByKey.get(leagueDedupeKey(league.country, league.name));
    if (primaryId) fallbackLeagueIdByKey.set(league.id, primaryId);
  }
  const inferredLeagueIds = new Map<string, string>();
  const seenPairs = new Set<string>();
  const candidates: Array<{ match: LiveMatch; originalLeagueId: string }> = [];

  for (const match of fallback.matches) {
    const pairKey = fixturePairKey(match.home.name, match.away.name);
    const exactLeagueId = primaryPairLeague.get(pairKey);
    if (exactLeagueId !== undefined) {
      if (!inferredLeagueIds.has(match.leagueId)) {
        inferredLeagueIds.set(match.leagueId, exactLeagueId);
      }
      continue;
    }
    const overlapLeagueId = findOverlap(match);
    if (overlapLeagueId) {
      if (!inferredLeagueIds.has(match.leagueId)) {
        inferredLeagueIds.set(match.leagueId, overlapLeagueId);
      }
      continue;
    }
    if (seenPairs.has(pairKey)) continue;
    seenPairs.add(pairKey);
    candidates.push({ match, originalLeagueId: match.leagueId });
  }
  if (candidates.length === 0) return primary;

  const remappedLeagueIds = new Map(fallbackLeagueIdByKey);
  for (const [fallbackId, primaryId] of inferredLeagueIds) {
    if (!remappedLeagueIds.has(fallbackId)) remappedLeagueIds.set(fallbackId, primaryId);
  }

  const addedMatches = candidates.map(({ match }) => {
    const leagueId = remappedLeagueIds.get(match.leagueId) ?? match.leagueId;
    return leagueId === match.leagueId ? match : { ...match, leagueId };
  });
  const usedOriginalLeagueIds = new Set(
    candidates
      .filter(({ originalLeagueId }) => !remappedLeagueIds.has(originalLeagueId))
      .map(({ originalLeagueId }) => originalLeagueId)
  );
  const addedLeagues = fallback.leagues
    .filter((league) => usedOriginalLeagueIds.has(league.id))
    .map((league, index) => ({ ...league, order: primary.leagues.length + index }));

  const statusRank: Record<MatchStatus, number> = { live: 0, finished: 1, scheduled: 2, other: 3 };
  const matches = [...primary.matches, ...addedMatches].sort((a, b) => {
    if (a.status !== b.status) return statusRank[a.status] - statusRank[b.status];
    const at = a.kickoff ? Date.parse(a.kickoff) : Number.MAX_SAFE_INTEGER;
    const bt = b.kickoff ? Date.parse(b.kickoff) : Number.MAX_SAFE_INTEGER;
    if (at !== bt) return at - bt;
    return a.home.name.localeCompare(b.home.name);
  });

  return {
    ...primary,
    updatedAt: Math.max(primary.updatedAt, fallback.updatedAt),
    leagues: [...primary.leagues, ...addedLeagues],
    matches,
  };
}
