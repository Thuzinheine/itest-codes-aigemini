/**
 * Pure matching engine that checks freshly scanned Local OCR rows against:
 *   1. Existing Local user overrides (highest priority — never overwritten)
 *   2. Today's 555mix live fixtures (match-pair linking using both clubs + clock)
 *   3. Multi-day 555mix API catalog (bilingual Burmese/English leagues & clubs)
 *   4. Base Local registry (`data/team-names.json`)
 *
 * High-confidence matches (exact, skeleton, or unique pair anchor) auto-link
 * and stamp `homeTeamEn` / `awayTeamEn` / `leagueEn` straight onto the row so
 * Live / Result and Compare work immediately. Near-matches with differing
 * spellings are returned as review suggestions instead of being saved blindly,
 * keeping OCR typos out of the user's alias registry.
 */
import {
  comparisonSkeleton,
  findMatchingLeague,
  myanmarSimilarity,
  normalizeMyanmarDigits,
  normalizeMyanmarText,
} from "./myanmar-ocr-fix.ts";
import type { Mix555CatalogLeague } from "./mix555.ts";
import type { TeamNamesRegistry } from "./team-names-types.ts";
import type { TeamOverride } from "./team-overrides.ts";
import { hasForeignScript, type ScanRowIssue } from "./scan-utils.ts";

export interface LocalMix555RowLike {
  league?: string;
  time?: string;
  startTime?: string;
  homeTeam: string;
  awayTeam: string;
  homeShort?: string;
  awayShort?: string;
  nameAltHome?: string;
  nameAltAway?: string;
  homeTeamEn?: string;
  awayTeamEn?: string;
  leagueEn?: string;
  mix555Id?: number;
  handicap?: string;
  awayOdds?: string;
  overUnder?: string;
  goalLine?: string;
  goalDown?: string;
}

export interface LocalMix555RowCheck {
  rowIndex: number;
  status: LocalMix555RowStatus;
  conflictReason: LocalMix555ConflictReason | null;
  /** Per-cell validation flags carried over from the scan pipeline. */
  scanIssues?: ScanRowIssue[];
  nameCheck?: "ok" | "diff" | "unchecked";
  nameAltHome?: string;
  nameAltAway?: string;
  consensusCheck?: "ok" | "diff" | "unchecked";
  consensusDiffFields?: string[];
  scanned: {
    league: string;
    time: string;
    homeTeam: string;
    awayTeam: string;
    handicap: string;
    awayOdds: string;
    goalLine: string;
    goalDown: string;
    prevHandicap?: string;
    prevAwayOdds?: string;
    prevGoalLine?: string;
    prevGoalDown?: string;
  };
  match: {
    league: string;
    leagueEn: string;
    time: string;
    homeTeam: string;
    homeTeamEn: string;
    awayTeam: string;
    awayTeamEn: string;
    handicap: string;
    awayOdds: string;
    goalLine: string;
    goalDown: string;
  } | null;
  fixtureRowIndex: number | null;
}

export interface LocalMix555ReviewItem {
  id: string;
  rowIndices: Array<{ rowIndex: number; side: "home" | "away" }>;
  scannedName: string;
  scannedLeague: string;
  canonicalTeam: string;
  engName: string;
  canonicalLeague: string;
  leagueEn: string;
  source: "mix555-pair" | "mix555-catalog";
  confidence: number;
  leagueInLocal: boolean;
  selected: boolean;
}

export type LocalMix555RowStatus = "auto" | "review" | "no-match" | "conflict";
export type LocalMix555ConflictReason = "handicap" | "awayOdds" | "goal" | "goalDown";

export interface LocalMix555MatchResult<T extends LocalMix555RowLike> {
  rows: T[];
  suggestions: LocalMix555ReviewItem[];
  rowStatuses: LocalMix555RowStatus[];
  rowChecks: LocalMix555RowCheck[];
  stats: {
    totalRows: number;
    autoLinkedPairs: number;
    autoLinkedTeams: number;
    pendingReviews: number;
    keptLocalOverrides: number;
    noMatchRows: number;
    oddsConflicts: number;
  };
}

export interface LocalMix555RegistryLike {
  leagues: Array<{
    league: string;
    leagueAliases?: string[];
    teams: Array<{ name: string; aliases?: string[] }>;
  }>;
}

export interface LocalMix555MatchInput<T extends LocalMix555RowLike> {
  rows: T[];
  mix555Rows: LocalMix555RowLike[];
  mix555Catalog: Mix555CatalogLeague[];
  localRegistry: LocalMix555RegistryLike | TeamNamesRegistry | null | undefined;
  userOverrides: TeamOverride[];
}

function normKey(value: string | undefined): string {
  return normalizeMyanmarText(String(value ?? "")).toLowerCase();
}

function parseClockInfo(value: string | undefined): { key: string; hour: number; minute: string; explicitPeriod: boolean } | null {
  const raw = normalizeMyanmarDigits(String(value ?? ""))
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");
  const m = /^(\d{1,2})[:.](\d{2})(?:\s*(AM|PM))?/.exec(raw);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = m[2];
  if (!Number.isFinite(hour) || hour < 0 || hour > 24) return null;
  const isPm = m[3] === "PM" || /(?:ညနေ|နေ့လည်|နေ့လယ်|ည)/.test(raw);
  const isAm = m[3] === "AM" || /(?:မနက်|နံနက်)/.test(raw);
  const explicitPeriod = isPm || isAm;
  if (isPm && hour < 12) hour += 12;
  if (isAm && hour === 12) hour = 0;
  if (hour === 24) hour = 0;
  return { key: `${String(hour).padStart(2, "0")}:${minute}`, hour, minute, explicitPeriod };
}

function clockKey(value: string | undefined): string {
  return parseClockInfo(value)?.key ?? "";
}

function clocksEquivalent(a: string | undefined, b: string | undefined): boolean {
  const ca = parseClockInfo(a);
  const cb = parseClockInfo(b);
  if (!ca || !cb) return false;
  if (ca.key === cb.key) return true;
  // Bare printed sheet times (e.g. "12:30" or "2:45") lack AM/PM and may be
  // 12 hours offset from 24-hour API clocks ("00:30" or "14:45").
  if ((!ca.explicitPeriod || !cb.explicitPeriod) && ca.minute === cb.minute) {
    return ca.hour % 12 === cb.hour % 12;
  }
  return false;
}

/**
 * Returns the first DIFFERENT league in the registry where `name` matches an
 * existing club or alias (exact or skeleton). Used both to flag cross-league
 * OCR mix-ups (e.g. `စက်ဗင်အေ` from League 1 appearing on an EPL row) and to
 * stop manual 555mix picks from teaching another club's name as an alias.
 */
export function findTeamInOtherLeague(
  registry: LocalMix555RegistryLike | TeamNamesRegistry | null | undefined,
  rowLeague: string,
  name: string
): { league: string; team: string } | null {
  if (!registry || !registry.leagues.length || !name) return null;
  const norm = normKey(name);
  const skel = comparisonSkeleton(normalizeMyanmarText(name));
  if (!norm && skel.length < 2) return null;
  const matchedLeague = findMatchingLeague(rowLeague, registry.leagues);
  const matchedKey = matchedLeague ? normKey(matchedLeague.league) : "";

  for (const lg of registry.leagues) {
    if (matchedKey && normKey(lg.league) === matchedKey) continue;
    for (const team of lg.teams ?? []) {
      const all = [team.name, ...(team.aliases ?? [])];
      for (const s of all) {
        const sn = normKey(s);
        const ss = comparisonSkeleton(normalizeMyanmarText(s));
        if ((norm && sn === norm) || (skel.length >= 2 && ss === skel)) {
          return { league: lg.league, team: team.name };
        }
      }
    }
  }
  return null;
}

function normalizeOddsLine(value: string | undefined): string {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) return "";
  return raw
    .replace(/[()]/g, "")
    .replace(/\s+/g, "")
    .replace(/[−–—]/g, "-")
    .replace(/ေ/g, ".")
    .replace(/\+$/g, "");
}

function oddsConflictReason(
  row: LocalMix555RowLike,
  fixture: LocalMix555RowLike
): LocalMix555ConflictReason | null {
  const rh = normalizeOddsLine(row.handicap);
  const fh = normalizeOddsLine(fixture.handicap);
  if (rh && fh && rh !== fh) return "handicap";
  const ra = normalizeOddsLine(row.awayOdds);
  const fa = normalizeOddsLine(fixture.awayOdds);
  if (ra && fa && ra !== fa) return "awayOdds";
  const rg = normalizeOddsLine(row.goalLine ?? row.overUnder);
  const fg = normalizeOddsLine(fixture.goalLine ?? fixture.overUnder);
  if (rg && fg && rg !== fg) return "goal";
  const rd = normalizeOddsLine(row.goalDown);
  const fd = normalizeOddsLine(fixture.goalDown);
  if (rd && fd && rd !== fd) return "goalDown";
  return null;
}

function nameMatchScore(scanned: string, candidateMm: string, candidateEn: string): number {
  const s = normalizeMyanmarText(scanned);
  if (!s) return 0;
  const sLower = s.toLowerCase();
  const sSkel = comparisonSkeleton(s);
  let best = 0;

  for (const cand of [candidateMm, candidateEn]) {
    const c = normalizeMyanmarText(cand);
    if (!c) continue;
    if (c.toLowerCase() === sLower) return 1;
    const cSkel = comparisonSkeleton(c);
    if (sSkel.length >= 2 && sSkel === cSkel) best = Math.max(best, 0.96);
    best = Math.max(best, myanmarSimilarity(s, c));
  }
  return best;
}

function isExactOrSkeleton(scanned: string, candidates: string[]): boolean {
  const s = normalizeMyanmarText(scanned);
  if (!s) return false;
  const sLower = s.toLowerCase();
  const sSkel = comparisonSkeleton(s);
  for (const raw of candidates) {
    const c = normalizeMyanmarText(raw);
    if (!c) continue;
    if (c.toLowerCase() === sLower) return true;
    const cSkel = comparisonSkeleton(c);
    if (sSkel.length >= 2 && sSkel === cSkel) return true;
  }
  return false;
}

function shortCodeKey(value: string | undefined): string {
  return normalizeMyanmarText(String(value ?? ""))
    .toLowerCase()
    .replace(/[^\u1000-\u100A\u100E-\u101A\u101C-\u102Aa-z0-9]/g, "");
}

function shortCodeMatches(short: string | undefined, candidates: string[]): boolean {
  const key = shortCodeKey(short);
  if (key.length < 2) return false;
  return candidates.some((candidate) => {
    const full = shortCodeKey(candidate);
    if (full.length <= key.length) return false;
    let at = 0;
    for (const char of full) {
      if (char === key[at]) at += 1;
      if (at === key.length) return true;
    }
    return false;
  });
}

interface OverrideIndexEntry {
  override: TeamOverride;
  englishAlias: string;
}

const ASCII_RE = /[a-zA-Z]{2,}/;

function overrideBelongsToLeague(
  ov: TeamOverride,
  rowLeague: string,
  localRegistry: LocalMix555RegistryLike | TeamNamesRegistry | null | undefined
): boolean {
  const rowLg = normKey(rowLeague);
  if (!rowLg) return true;
  const ovLg = normKey(ov.league);
  if (!ovLg) return false;
  if (ovLg === rowLg) return true;
  const leagues = localRegistry?.leagues ?? [];
  if (leagues.length > 0) {
    const matchedRow = findMatchingLeague(rowLeague, leagues);
    const matchedOv = findMatchingLeague(ov.league, leagues);
    if (matchedRow) {
      return Boolean(matchedOv && normKey(matchedOv.league) === normKey(matchedRow.league));
    }
  }
  return false;
}

function buildUserOverrideIndex(overrides: TeamOverride[]): Map<string, OverrideIndexEntry[]> {
  const index = new Map<string, OverrideIndexEntry[]>();
  const push = (key: string, entry: OverrideIndexEntry) => {
    const list = index.get(key);
    if (list) list.push(entry);
    else index.set(key, [entry]);
  };
  for (const ov of overrides ?? []) {
    if (!ov || ov.action !== "upsert") continue;
    const aliases = Array.isArray(ov.aliases) ? ov.aliases : [];
    const englishAlias = aliases.find((a) => ASCII_RE.test(a) && !/[\u1000-\u109F]/.test(a)) ?? "";
    const entry: OverrideIndexEntry = { override: ov, englishAlias };
    for (const raw of [ov.teamName, ov.originalName, ...aliases]) {
      const k = normKey(raw);
      if (k) push(k, entry);
      const skel = comparisonSkeleton(normalizeMyanmarText(raw));
      if (skel.length >= 2) push(`skel:${skel}`, entry);
    }
  }
  return index;
}

function findUserOverride(
  index: Map<string, OverrideIndexEntry[]>,
  name: string,
  rowLeague?: string,
  localRegistry?: LocalMix555RegistryLike | TeamNamesRegistry | null
): OverrideIndexEntry | null {
  const pick = (entries: OverrideIndexEntry[] | undefined): OverrideIndexEntry | null => {
    if (!entries || entries.length === 0) return null;
    if (!rowLeague) return entries[0];
    const rowMatched =
      localRegistry && localRegistry.leagues.length > 0
        ? findMatchingLeague(rowLeague, localRegistry.leagues)
        : null;
    const scoped = entries.find((e) =>
      overrideBelongsToLeague(e.override, rowLeague, localRegistry)
    );
    if (scoped) return scoped;
    // When the row's league is a known league in Team Names, NEVER accept a
    // user override saved under a different league (prevents cross-league
    // aliases like Stevenage/League 1 from hijacking an EPL row).
    if (rowMatched) return null;
    return entries[0];
  };
  const norm = normKey(name);
  if (norm) {
    const hit = pick(index.get(norm));
    if (hit) return hit;
  }
  const skel = comparisonSkeleton(normalizeMyanmarText(name));
  if (skel.length >= 2) {
    const hit = pick(index.get(`skel:${skel}`));
    if (hit) return hit;
  }
  return null;
}

function findLooseLocalLeague(
  league: string,
  registry: LocalMix555RegistryLike | TeamNamesRegistry | null | undefined
): ReturnType<typeof findMatchingLeague> {
  const exact = findMatchingLeague(league, registry?.leagues ?? []);
  if (exact) return exact;
  let best: ReturnType<typeof findMatchingLeague> = null;
  let bestScore = 0.68;
  for (const group of registry?.leagues ?? []) {
    const score = Math.max(
      myanmarSimilarity(league, group.league),
      ...(group.leagueAliases ?? []).map((alias) => myanmarSimilarity(league, alias))
    );
    if (score >= bestScore) {
      best = group;
      bestScore = score;
    }
  }
  return best;
}

function isKnownInLocalRegistry(
  registry: LocalMix555RegistryLike | TeamNamesRegistry | null | undefined,
  league: string,
  name: string
): { known: boolean; englishAlias: string } {
  if (!registry || !registry.leagues.length || !name) {
    return { known: false, englishAlias: "" };
  }
  const norm = normKey(name);
  const skel = comparisonSkeleton(normalizeMyanmarText(name));
  const matchedLeague = findMatchingLeague(league, registry.leagues);
  const scope = matchedLeague ? [matchedLeague] : registry.leagues;

  for (const lg of scope) {
    for (const team of lg.teams ?? []) {
      const all = [team.name, ...(team.aliases ?? [])];
      for (const s of all) {
        const sn = normKey(s);
        const ss = comparisonSkeleton(normalizeMyanmarText(s));
        if ((norm && sn === norm) || (skel.length >= 2 && ss === skel)) {
          const en =
            all.find((a) => ASCII_RE.test(a) && !/[\u1000-\u109F]/.test(a)) ?? "";
          return { known: true, englishAlias: en };
        }
      }
    }
  }
  return { known: false, englishAlias: "" };
}

/**
 * Expands a scanned team name using ONLY the matched league's aliases in
 * Team Names (e.g. `မန်ယူ` → `မန်ချက်စတာ ယူနိုက်တက်`, `Manchester United`) so
 * short local spellings match authoritative 555mix API fixtures reliably
 * without ever pulling aliases from another league.
 */
function expandSpellingsInLeague(
  rawName: string,
  rowLeague: string,
  registry: LocalMix555RegistryLike | TeamNamesRegistry | null | undefined
): string[] {
  const clean = normalizeMyanmarText(rawName);
  if (!clean) return [];
  const out = new Set<string>([clean]);
  if (!registry || !registry.leagues.length) return [clean];
  const matchedLeague = findMatchingLeague(rowLeague, registry.leagues);
  if (!matchedLeague) return [clean];
  const norm = normKey(clean);
  const skel = comparisonSkeleton(clean);
  for (const team of matchedLeague.teams ?? []) {
    const all = [team.name, ...(team.aliases ?? [])];
    const hit = all.some((s) => {
      const sn = normKey(s);
      const ss = comparisonSkeleton(normalizeMyanmarText(s));
      return (norm && sn === norm) || (skel.length >= 2 && ss === skel);
    });
    if (hit) {
      for (const s of all) {
        const t = normalizeMyanmarText(s);
        if (t) out.add(t);
      }
    }
  }
  return Array.from(out);
}

interface LocalTeamResolution {
  league: string;
  name: string;
  englishAlias: string;
}

/**
 * Resolves a 555mix/scanned club to the Local registry's canonical team when
 * one is already known, so approved aliases attach to that existing team
 * instead of adding a second spelling of the same club to the league.
 */
function resolveLocalTeam(
  registry: LocalMix555RegistryLike | TeamNamesRegistry | null | undefined,
  candidates: string[],
  preferredLeague?: string
): LocalTeamResolution | null {
  if (!registry || !registry.leagues.length) return null;
  const cleaned = candidates.map((c) => String(c ?? "").trim()).filter(Boolean);
  if (!cleaned.length) return null;
  const preferred = preferredLeague
    ? findMatchingLeague(preferredLeague, registry.leagues)
    : null;
  // When a preferred league is known, stay inside it to avoid cross-league
  // alias collisions (e.g. "စက်ဗင်အေ" is a Stevenage alias in another league
  // but can appear as bad OCR on an EPL row). Fall back to all leagues only
  // when no preferred league was identified.
  const orderedLeagues = preferred ? [preferred] : registry.leagues;

  // League-first: prefer a match in the preferred (row's) league over a
  // cross-league alias collision. Within a league, earlier candidates (scanned name) still win.
  for (const lg of orderedLeagues) {
    for (const raw of cleaned) {
      const norm = normKey(raw);
      const skel = comparisonSkeleton(normalizeMyanmarText(raw));
      if (!norm && skel.length < 2) continue;
      for (const team of lg.teams ?? []) {
        const all = [team.name, ...(team.aliases ?? [])];
        for (const s of all) {
          const sn = normKey(s);
          const ss = comparisonSkeleton(normalizeMyanmarText(s));
          if ((norm && sn === norm) || (skel.length >= 2 && ss === skel)) {
            const en =
              all.find((a) => ASCII_RE.test(a) && !/[\u1000-\u109F]/.test(a)) ?? "";
            return { league: lg.league, name: team.name, englishAlias: en };
          }
        }
      }
    }
  }
  return null;
}

function buildSuggestionId(canonicalLeague: string, canonicalTeam: string, scannedName: string): string {
  return `${normKey(canonicalLeague)}::${normKey(canonicalTeam)}::${normKey(scannedName)}`;
}

/**
 * Checks every scanned Local row against user overrides, today's 555mix live
 * fixtures (match-pair), the multi-day 555mix catalog, and Local base registry.
 */
export function enrichLocalScanWithMix555<T extends LocalMix555RowLike>(
  input: LocalMix555MatchInput<T>
): LocalMix555MatchResult<T> {
  const { rows, mix555Rows, mix555Catalog, localRegistry, userOverrides } = input;
  const overrideIndex = buildUserOverrideIndex(userOverrides);
  const localLeagues = localRegistry?.leagues ?? [];

  const updatedRows: T[] = rows.map((r) => ({ ...r }));
  const suggestionMap = new Map<string, LocalMix555ReviewItem>();

  let autoLinkedPairs = 0;
  let autoLinkedTeams = 0;
  let keptLocalOverrides = 0;

  const pushSuggestion = (item: Omit<LocalMix555ReviewItem, "id" | "rowIndices" | "selected"> & {
    rowIndex: number;
    side: "home" | "away";
    autoSelect: boolean;
  }) => {
    const id = buildSuggestionId(item.canonicalLeague, item.canonicalTeam, item.scannedName);
    const existing = suggestionMap.get(id);
    if (existing) {
      if (
        !existing.rowIndices.some(
          (ref) => ref.rowIndex === item.rowIndex && ref.side === item.side
        )
      ) {
        existing.rowIndices.push({ rowIndex: item.rowIndex, side: item.side });
      }
      if (item.confidence > existing.confidence) {
        existing.confidence = item.confidence;
        existing.source = item.source;
      }
      if (item.autoSelect) existing.selected = true;
      return;
    }
    suggestionMap.set(id, {
      id,
      rowIndices: [{ rowIndex: item.rowIndex, side: item.side }],
      scannedName: item.scannedName,
      scannedLeague: item.scannedLeague,
      canonicalTeam: item.canonicalTeam,
      engName: item.engName,
      canonicalLeague: item.canonicalLeague,
      leagueEn: item.leagueEn,
      source: item.source,
      confidence: Number(item.confidence.toFixed(3)),
      leagueInLocal: item.leagueInLocal,
      selected: item.autoSelect,
    });
  };

  // Build flat catalog lookup for Step 3 fallback.
  const catalogEntries = (mix555Catalog ?? []).map((lg) => ({
    league: lg.league,
    engName: lg.engName,
    leagueAliases: [lg.engName, ...(lg.aliases ?? [])].filter(Boolean),
    teams: lg.teams ?? [],
  }));

  const rowStatuses: LocalMix555RowStatus[] = updatedRows.map(() => "no-match");
  const rowMatched: boolean[] = updatedRows.map(() => false);
  const rowConflict: boolean[] = updatedRows.map(() => false);
  const rowConflictReasons: Array<LocalMix555ConflictReason | null> = updatedRows.map(() => null);
  const rowMatchInfo: Array<LocalMix555RowCheck["match"] | null> = updatedRows.map(() => null);
  const rowFixtureIndex: Array<number | null> = updatedRows.map(() => null);

  updatedRows.forEach((row, rowIndex) => {
    const scannedLeague = normalizeMyanmarText(row.league);
    const scannedHome = normalizeMyanmarText(row.homeTeam);
    const scannedAway = normalizeMyanmarText(row.awayTeam);
    // Expand short aliases strictly inside the row's matched league (e.g.
    // `မန်ယူ` → `မန်ချက်စတာ ယူနိုက်တက်` / `Manchester United`) so 555mix
    // API fixtures match accurately. Never feed disagreeing second-read guesses
    // (`nameAltHome`/`nameAltAway`) into matching.
    const homeSpellings = expandSpellingsInLeague(scannedHome, scannedLeague, localRegistry);
    const awaySpellings = expandSpellingsInLeague(scannedAway, scannedLeague, localRegistry);
    const rowClock = clockKey(row.time);
    const scannedLocalLeague = findLooseLocalLeague(scannedLeague, localRegistry);
    const scannedBaseLeague = findLooseLocalLeague(
      scannedLeague.replace(/\s*(?:မြောက်|တောင်)\s*$/, ""),
      localRegistry
    );
    const scannedDirection = /မြောက်\s*$/.test(scannedLeague)
      ? "north"
      : /တောင်\s*$/.test(scannedLeague)
        ? "south"
        : "";

    const homeOverride = findUserOverride(overrideIndex, scannedHome, scannedLeague, localRegistry);
    const awayOverride = findUserOverride(overrideIndex, scannedAway, scannedLeague, localRegistry);
    if (homeOverride) {
      keptLocalOverrides += 1;
      rowMatched[rowIndex] = true;
      if (!row.homeTeamEn && homeOverride.englishAlias) {
        row.homeTeamEn = homeOverride.englishAlias;
      }
    }
    if (awayOverride) {
      keptLocalOverrides += 1;
      rowMatched[rowIndex] = true;
      if (!row.awayTeamEn && awayOverride.englishAlias) {
        row.awayTeamEn = awayOverride.englishAlias;
      }
    }

    let homeDone = Boolean(homeOverride);
    let awayDone = Boolean(awayOverride);

    // ?? Step 2: Today's 555mix live fixtures (Match-Pair linking) ??????????
    if (mix555Rows.length > 0 && (scannedHome || scannedAway)) {
      type ScoredFixture = {
        fixture: LocalMix555RowLike;
        fixtureIndex: number;
        hs: number;
        as: number;
        clockMatch: boolean;
        leagueMatch: boolean;
        exactLeagueMatch: boolean;
        shortLeagueMatch: boolean;
        swapped: boolean;
        homeShortMatch: boolean;
        awayShortMatch: boolean;
      };
      type Candidate = {
        fixture: LocalMix555RowLike;
        fixtureIndex: number;
        homeScore: number;
        awayScore: number;
        totalScore: number;
        clockMatch: boolean;
        leagueMatch: boolean;
        pairType: "both" | "anchor-home" | "anchor-away";
        swapped: boolean;
        uniqueSameLeagueAnchor: boolean;
      };

      // Pass 1: score every fixture and compute order-independent anchor counts.
      const scored: ScoredFixture[] = [];
      let homeAnchorCount = 0;
      let awayAnchorCount = 0;
      let sameLeagueHomeAnchorCount = 0;
      let sameLeagueAwayAnchorCount = 0;
      let sameLeagueClockHomeAnchorCount = 0;
      let sameLeagueClockAwayAnchorCount = 0;
      let homeShortAnchorCount = 0;
      let awayShortAnchorCount = 0;

      for (let fixtureIndex = 0; fixtureIndex < mix555Rows.length; fixtureIndex += 1) {
        const fixture = mix555Rows[fixtureIndex];
        const normalHomeScore = Math.max(
          ...homeSpellings.map((name) => nameMatchScore(name, fixture.homeTeam, fixture.homeTeamEn ?? "")),
          0
        );
        const normalAwayScore = Math.max(
          ...awaySpellings.map((name) => nameMatchScore(name, fixture.awayTeam, fixture.awayTeamEn ?? "")),
          0
        );
        const clockMatch = Boolean(rowClock && clocksEquivalent(row.time, fixture.time));
        const reversedHomeScore = Math.max(
          ...homeSpellings.map((name) => nameMatchScore(name, fixture.awayTeam, fixture.awayTeamEn ?? "")),
          0
        );
        const reversedAwayScore = Math.max(
          ...awaySpellings.map((name) => nameMatchScore(name, fixture.homeTeam, fixture.homeTeamEn ?? "")),
          0
        );
        const swapped =
          clockMatch && reversedHomeScore + reversedAwayScore > normalHomeScore + normalAwayScore;
        const hs = swapped ? reversedHomeScore : normalHomeScore;
        const as = swapped ? reversedAwayScore : normalAwayScore;
        const fixtureLocalLeague = findMatchingLeague(
          fixture.league || fixture.leagueEn || "",
          localLeagues
        );
        const shortLeagueMatch = Boolean(
          scannedLeague &&
            (isExactOrSkeleton(scannedLeague, [fixture.league ?? "", fixture.leagueEn ?? ""]) ||
              isExactOrSkeleton(scannedLeague, [fixtureLocalLeague?.league ?? ""]) ||
              (scannedLocalLeague &&
                normalizeMyanmarText(fixture.league || fixture.leagueEn || "")
                  .startsWith(`${normalizeMyanmarText(scannedLocalLeague.league)} `)) ||
              (scannedBaseLeague &&
                normalizeMyanmarText(fixture.league || fixture.leagueEn || "")
                  .startsWith(`${normalizeMyanmarText(scannedBaseLeague.league)} `) &&
                (!scannedDirection ||
                  normalizeMyanmarText(fixture.league || fixture.leagueEn || "").endsWith(scannedDirection))))
        );
        const exactLeagueMatch = Boolean(
          scannedLeague &&
            (isExactOrSkeleton(scannedLeague, [fixture.league ?? "", fixture.leagueEn ?? ""]) ||
              isExactOrSkeleton(scannedLeague, [fixtureLocalLeague?.league ?? ""]) ||
              (scannedLocalLeague &&
                fixtureLocalLeague &&
                normKey(scannedLocalLeague.league) === normKey(fixtureLocalLeague.league)))
        );
        const leagueMatch = Boolean(
          shortLeagueMatch ||
            exactLeagueMatch ||
            (scannedLeague &&
              (myanmarSimilarity(scannedLeague, fixture.league ?? "") >= 0.72 ||
                (fixture.leagueEn
                  ? myanmarSimilarity(scannedLeague, fixture.leagueEn) >= 0.72
                  : false)))
        );
        const homeShortMatch = swapped
          ? shortCodeMatches(row.homeShort, [fixture.awayTeam, fixture.awayTeamEn ?? ""])
          : shortCodeMatches(row.homeShort, [fixture.homeTeam, fixture.homeTeamEn ?? ""]);
        const awayShortMatch = swapped
          ? shortCodeMatches(row.awayShort, [fixture.homeTeam, fixture.homeTeamEn ?? ""])
          : shortCodeMatches(row.awayShort, [fixture.awayTeam, fixture.awayTeamEn ?? ""]);
        if (clockMatch && shortLeagueMatch) {
          if (homeShortMatch) homeShortAnchorCount += 1;
          if (awayShortMatch) awayShortAnchorCount += 1;
        }
        if (hs >= 0.96) {
          homeAnchorCount += 1;
          if (leagueMatch) {
            sameLeagueHomeAnchorCount += 1;
            if (clockMatch) sameLeagueClockHomeAnchorCount += 1;
          }
        }
        if (as >= 0.96) {
          awayAnchorCount += 1;
          if (leagueMatch) {
            sameLeagueAwayAnchorCount += 1;
            if (clockMatch) sameLeagueClockAwayAnchorCount += 1;
          }
        }
        scored.push({
          fixture,
          fixtureIndex,
          hs,
          as,
          clockMatch,
          leagueMatch,
          exactLeagueMatch,
          shortLeagueMatch,
          swapped,
          homeShortMatch,
          awayShortMatch,
        });
      }

      // Pass 2: select valid candidates using complete, order-independent counts.
      const candidates: Candidate[] = [];
      for (const s of scored) {
        let pairType: Candidate["pairType"] | null = null;
        let uniqueSameLeagueAnchor = false;
        if (s.hs >= 0.7 && s.as >= 0.7) {
          pairType = "both";
        } else if (
          s.hs >= 0.96 &&
          s.leagueMatch &&
          (sameLeagueHomeAnchorCount === 1 ||
            (s.exactLeagueMatch && s.clockMatch && sameLeagueClockHomeAnchorCount === 1))
        ) {
          pairType = "anchor-home";
          uniqueSameLeagueAnchor = true;
        } else if (
          s.as >= 0.96 &&
          s.leagueMatch &&
          (sameLeagueAwayAnchorCount === 1 ||
            (s.exactLeagueMatch && s.clockMatch && sameLeagueClockAwayAnchorCount === 1))
        ) {
          pairType = "anchor-away";
          uniqueSameLeagueAnchor = true;
        } else if (
          s.hs >= 0.96 &&
          (s.as >= 0.35 || (s.clockMatch && homeAnchorCount === 1) || (s.leagueMatch && homeAnchorCount === 1))
        ) {
          pairType = "anchor-home";
        } else if (
          s.as >= 0.96 &&
          (s.hs >= 0.35 || (s.clockMatch && awayAnchorCount === 1) || (s.leagueMatch && awayAnchorCount === 1))
        ) {
          pairType = "anchor-away";
        } else if (s.clockMatch && s.shortLeagueMatch && s.homeShortMatch && s.awayShortMatch && homeShortAnchorCount === 1 && awayShortAnchorCount === 1) {
          pairType = "both";
        } else if (s.clockMatch && s.shortLeagueMatch && s.homeShortMatch && homeShortAnchorCount === 1) {
          pairType = "anchor-home";
        } else if (s.clockMatch && s.shortLeagueMatch && s.awayShortMatch && awayShortAnchorCount === 1) {
          pairType = "anchor-away";
        }
        if (!pairType) continue;

        const totalScore = s.hs + s.as + (s.clockMatch ? 0.15 : 0) + (s.leagueMatch ? 0.1 : 0);
        candidates.push({
          fixture: s.fixture,
          fixtureIndex: s.fixtureIndex,
          homeScore: s.hs,
          awayScore: s.as,
          totalScore,
          clockMatch: s.clockMatch,
          leagueMatch: s.leagueMatch,
          pairType,
          swapped: s.swapped,
          uniqueSameLeagueAnchor,
        });
      }

      const valid = candidates.filter((c) => {
        if (c.pairType === "both") return true;
        if (c.uniqueSameLeagueAnchor) return true;
        if (c.pairType === "anchor-home") return homeAnchorCount === 1 || homeShortAnchorCount === 1;
        if (c.pairType === "anchor-away") return awayAnchorCount === 1 || awayShortAnchorCount === 1;
        return false;
      });

      valid.sort((a, b) => b.totalScore - a.totalScore);
      const best = valid[0];
      const runnerUp = valid[1];
      const unambiguous =
        best && (!runnerUp || best.totalScore - runnerUp.totalScore >= 0.15);

      if (best && unambiguous) {
        const fx = best.fixture;
        autoLinkedPairs += 1;
        rowMatched[rowIndex] = true;

        const fxLeagueEn = String(fx.leagueEn ?? "").trim();
        const fxLeagueMm = String(fx.league ?? "").trim();
        const localLeagueForFx =
          findMatchingLeague(fxLeagueMm || fxLeagueEn || scannedLeague, localLeagues) ??
          findMatchingLeague(scannedLeague, localLeagues);
        const canonicalLeagueName = localLeagueForFx?.league || fxLeagueMm || scannedLeague;
        const leagueInLocal = Boolean(localLeagueForFx);
        if (fxLeagueEn && !row.leagueEn) row.leagueEn = fxLeagueEn;
        if (canonicalLeagueName) row.league = canonicalLeagueName;

        const conflict = oddsConflictReason(row, fx);
        if (conflict) {
          rowConflict[rowIndex] = true;
          rowConflictReasons[rowIndex] = conflict;
        }
        rowMatchInfo[rowIndex] = {
          league: String(fx.league ?? ""),
          leagueEn: String(fx.leagueEn ?? ""),
          time: String(fx.time ?? ""),
          homeTeam: String((best.swapped ? fx.awayTeam : fx.homeTeam) ?? ""),
          homeTeamEn: String((best.swapped ? fx.awayTeamEn : fx.homeTeamEn) ?? ""),
          awayTeam: String((best.swapped ? fx.homeTeam : fx.awayTeam) ?? ""),
          awayTeamEn: String((best.swapped ? fx.homeTeamEn : fx.awayTeamEn) ?? ""),
          handicap: String(fx.handicap ?? ""),
          awayOdds: String(fx.awayOdds ?? ""),
          goalLine: String(fx.goalLine ?? ""),
          goalDown: String(fx.goalDown ?? ""),
        };
        rowFixtureIndex[rowIndex] = best.fixtureIndex;

        const fxHome = String((best.swapped ? fx.awayTeam : fx.homeTeam) ?? "").trim();
        const fxHomeEn = String((best.swapped ? fx.awayTeamEn : fx.homeTeamEn) ?? "").trim();
        const fxAway = String((best.swapped ? fx.homeTeam : fx.awayTeam) ?? "").trim();
        const fxAwayEn = String((best.swapped ? fx.homeTeamEn : fx.awayTeamEn) ?? "").trim();

        if (!homeDone) {
          const localTeam = resolveLocalTeam(
            localRegistry,
            [scannedHome, fxHome, fxHomeEn],
            canonicalLeagueName
          );
          const homeExact = isExactOrSkeleton(scannedHome, [fxHome, fxHomeEn]);
          const localHit = isKnownInLocalRegistry(localRegistry, scannedLeague, scannedHome);
          if (fxHomeEn && !row.homeTeamEn) row.homeTeamEn = fxHomeEn;
          const autoMatched = homeExact || localHit.known || Boolean(localTeam);
          if (autoMatched) {
            homeDone = true;
            autoLinkedTeams += 1;
            if (localTeam?.name) row.homeTeam = localTeam.name;
            else if (fxHome && homeExact) row.homeTeam = fxHome;
            if (!row.homeTeamEn) row.homeTeamEn = localHit.englishAlias || localTeam?.englishAlias || "";
          } else if (scannedHome && fxHome) {
            // Trust the authoritative 555mix API fixture name when both sides
            // matched OR when a unique same-league anchor links the match and
            // the OCR side is unknown/garbage (even if odds moved slightly).
            const homeCorroborated =
              best.homeScore >= 0.28 ||
              shortCodeMatches(row.homeShort, [fxHome, fxHomeEn]);
            const scannedHomeIsUnknown = !isKnownInLocalRegistry(
              localRegistry,
              canonicalLeagueName,
              scannedHome
            ).known;
            const fixtureTrusted =
              Boolean(fxHome) &&
              (best.pairType === "both" ||
                (best.uniqueSameLeagueAnchor && scannedHomeIsUnknown) ||
                (!conflict && best.clockMatch && best.leagueMatch && homeCorroborated));
            if (fixtureTrusted) {
              homeDone = true;
              autoLinkedTeams += 1;
              const resolved = resolveLocalTeam(localRegistry, [fxHome, fxHomeEn], canonicalLeagueName);
              row.homeTeam = resolved?.name || fxHome;
              if (!row.homeTeamEn) row.homeTeamEn = fxHomeEn || resolved?.englishAlias || "";
            } else {
              homeDone = true;
              pushSuggestion({
                rowIndex,
                side: "home",
                scannedName: scannedHome,
                scannedLeague,
                canonicalTeam: localTeam?.name || fxHome,
                engName: fxHomeEn || localTeam?.englishAlias || "",
                canonicalLeague: localTeam?.league || canonicalLeagueName,
                leagueEn: fxLeagueEn,
                source: "mix555-pair",
                confidence: best.homeScore,
                leagueInLocal,
                autoSelect: (best.pairType === "both" || best.clockMatch) && !conflict,
              });
            }
          }
        }

        if (!awayDone) {
          const localTeam = resolveLocalTeam(
            localRegistry,
            [scannedAway, fxAway, fxAwayEn],
            canonicalLeagueName
          );
          const awayExact = isExactOrSkeleton(scannedAway, [fxAway, fxAwayEn]);
          const localHit = isKnownInLocalRegistry(localRegistry, scannedLeague, scannedAway);
          if (fxAwayEn && !row.awayTeamEn) row.awayTeamEn = fxAwayEn;
          const autoMatched = awayExact || localHit.known || Boolean(localTeam);
          if (autoMatched) {
            awayDone = true;
            autoLinkedTeams += 1;
            if (localTeam?.name) row.awayTeam = localTeam.name;
            else if (fxAway && awayExact) row.awayTeam = fxAway;
            if (!row.awayTeamEn) row.awayTeamEn = localHit.englishAlias || localTeam?.englishAlias || "";
          } else if (scannedAway && fxAway) {
            const awayCorroborated =
              best.awayScore >= 0.28 ||
              shortCodeMatches(row.awayShort, [fxAway, fxAwayEn]);
            const scannedAwayIsUnknown = !isKnownInLocalRegistry(
              localRegistry,
              canonicalLeagueName,
              scannedAway
            ).known;
            const fixtureTrusted =
              Boolean(fxAway) &&
              (best.pairType === "both" ||
                (best.uniqueSameLeagueAnchor && scannedAwayIsUnknown) ||
                (!conflict && best.clockMatch && best.leagueMatch && awayCorroborated));
            if (fixtureTrusted) {
              awayDone = true;
              autoLinkedTeams += 1;
              const resolved = resolveLocalTeam(localRegistry, [fxAway, fxAwayEn], canonicalLeagueName);
              row.awayTeam = resolved?.name || fxAway;
              if (!row.awayTeamEn) row.awayTeamEn = fxAwayEn || resolved?.englishAlias || "";
            } else {
              awayDone = true;
              pushSuggestion({
                rowIndex,
                side: "away",
                scannedName: scannedAway,
                scannedLeague,
                canonicalTeam: localTeam?.name || fxAway,
                engName: fxAwayEn || localTeam?.englishAlias || "",
                canonicalLeague: localTeam?.league || canonicalLeagueName,
                leagueEn: fxLeagueEn,
                source: "mix555-pair",
                confidence: best.awayScore,
                leagueInLocal,
                autoSelect: (best.pairType === "both" || best.clockMatch) && !conflict,
              });
            }
          }
        }
      }
    }

    const checkCatalogSide = (side: "home" | "away", scanned: string) => {
      if (!scanned || catalogEntries.length === 0) return;
      const localHit = isKnownInLocalRegistry(localRegistry, scannedLeague, scanned);
      if (localHit.known) {
        rowMatched[rowIndex] = true;
        if (side === "home" && !row.homeTeamEn && localHit.englishAlias) {
          row.homeTeamEn = localHit.englishAlias;
        }
        if (side === "away" && !row.awayTeamEn && localHit.englishAlias) {
          row.awayTeamEn = localHit.englishAlias;
        }
        return;
      }

      const matchedLeague = findMatchingLeague(scannedLeague, catalogEntries);
      const scope = matchedLeague ? [matchedLeague] : catalogEntries;

      let bestTeam: {
        league: string;
        leagueEn: string;
        name: string;
        engName: string;
        aliases: string[];
        score: number;
      } | null = null;
      let runnerUpScore = 0;

      for (const lg of scope) {
        for (const team of lg.teams) {
          const score = Math.max(
            nameMatchScore(scanned, team.name, team.engName),
            ...(team.aliases ?? []).map((a) => nameMatchScore(scanned, a, ""))
          );
          if (!bestTeam || score > bestTeam.score) {
            runnerUpScore = bestTeam ? bestTeam.score : 0;
            bestTeam = {
              league: lg.league,
              leagueEn: lg.engName,
              name: team.name,
              engName: team.engName,
              aliases: team.aliases ?? [],
              score,
            };
          } else if (score > runnerUpScore) {
            runnerUpScore = score;
          }
        }
      }

      if (!bestTeam) return;
      const localLeague = findMatchingLeague(
        bestTeam.league || bestTeam.leagueEn || scannedLeague,
        localLeagues
      );
      const localTeam = resolveLocalTeam(
        localRegistry,
        [scanned, bestTeam.name, bestTeam.engName, ...bestTeam.aliases],
        localLeague?.league || bestTeam.league || scannedLeague
      );
      const canonicalLeagueName =
        localTeam?.league || localLeague?.league || bestTeam.league || bestTeam.leagueEn || scannedLeague;
      const exactOrSkel = isExactOrSkeleton(scanned, [
        bestTeam.name,
        bestTeam.engName,
        ...bestTeam.aliases,
        ...(localTeam ? [localTeam.name] : []),
      ]);

      if (exactOrSkel) {
        autoLinkedTeams += 1;
        rowMatched[rowIndex] = true;
        const canonicalName = localTeam?.name || bestTeam.name;
        if (side === "home") {
          if (canonicalName) row.homeTeam = canonicalName;
          if ((bestTeam.engName || localTeam?.englishAlias) && !row.homeTeamEn) {
            row.homeTeamEn = bestTeam.engName || localTeam?.englishAlias || "";
          }
        }
        if (side === "away") {
          if (canonicalName) row.awayTeam = canonicalName;
          if ((bestTeam.engName || localTeam?.englishAlias) && !row.awayTeamEn) {
            row.awayTeamEn = bestTeam.engName || localTeam?.englishAlias || "";
          }
        }
        if (bestTeam.leagueEn && !row.leagueEn) row.leagueEn = bestTeam.leagueEn;
        if (localTeam?.league) row.league = localTeam.league;
        else if (localLeague?.league) row.league = localLeague.league;
        else if (bestTeam.league && matchedLeague) row.league = bestTeam.league;
        return;
      }

      const minThreshold = matchedLeague ? 0.68 : 0.85;
      const minMargin = matchedLeague ? 0.12 : 0.15;
      if (bestTeam.score >= minThreshold && bestTeam.score - runnerUpScore >= minMargin) {
        rowMatched[rowIndex] = true;
        const leagueInLocal = Boolean(localLeague || localTeam);
        pushSuggestion({
          rowIndex,
          side,
          scannedName: scanned,
          scannedLeague,
          canonicalTeam: localTeam?.name || bestTeam.name,
          engName: bestTeam.engName || localTeam?.englishAlias || "",
          canonicalLeague: canonicalLeagueName,
          leagueEn: bestTeam.leagueEn,
          source: "mix555-catalog",
          confidence: bestTeam.score,
          leagueInLocal,
          autoSelect: bestTeam.score >= 0.82,
        });
      }
    };

    if (!homeDone) checkCatalogSide("home", scannedHome);
    if (!awayDone) checkCatalogSide("away", scannedAway);
  });

  const suggestions = Array.from(suggestionMap.values()).sort((a, b) => {
    if (a.source !== b.source) return a.source === "mix555-pair" ? -1 : 1;
    return b.confidence - a.confidence;
  });

  const rowHasSuggestion = new Set<number>();
  for (const s of suggestions) {
    for (const ref of s.rowIndices) rowHasSuggestion.add(ref.rowIndex);
  }
  for (let i = 0; i < updatedRows.length; i++) {
    if (rowConflict[i]) rowStatuses[i] = "conflict";
    else if (rowHasSuggestion.has(i)) rowStatuses[i] = "review";
    else if (rowMatched[i]) rowStatuses[i] = "auto";
    else rowStatuses[i] = "no-match";
  }
  const oddsConflicts = rowConflict.filter(Boolean).length;
  const noMatchRows = rowStatuses.filter((s) => s === "no-match").length;
  const seenFixtureKey = new Map<string, number>();
  const rowChecks: LocalMix555RowCheck[] = updatedRows.map((row, rowIndex) => {
    // Re-evaluate foreign-script against the FINAL resolved names: clear a
    // stale flag if 555mix replaced Malayalam/Thai/Khmer OCR with a clean name,
    // and flag any remaining non-Myanmar/Latin text.
    const baseIssues: ScanRowIssue[] = (
      Array.isArray((row as any).scanIssues)
        ? ((row as any).scanIssues as ScanRowIssue[])
        : []
    ).filter((issue) => issue.code !== "foreign-script" && issue.code !== "duplicate-fixture");

    for (const [field, value] of [
      ["league", row.league],
      ["homeTeam", row.homeTeam],
      ["awayTeam", row.awayTeam],
    ] as const) {
      if (value && hasForeignScript(value)) {
        baseIssues.push({
          code: "foreign-script",
          field,
          detail: `invalid non-Myanmar/Latin script in "${value}"`,
        });
      }
    }

    // Strict league-membership integrity check: whenever the row's league is
    // known in Team Names, verify BOTH final team names belong to that league
    // (regardless of whether the other side matched or a partial 555mix link
    // existed). Flag clubs belonging to another league (`wrong-league-team`)
    // and unrecognized clubs inside full leagues (`unknown-league-team`).
    const matchedLeague = findMatchingLeague(String(row.league ?? ""), localLeagues);
    if (matchedLeague && !rowMatchInfo[rowIndex] && row.league !== matchedLeague.league) {
      row.league = matchedLeague.league;
    }
    if (matchedLeague) {
      const apiMatch = rowMatchInfo[rowIndex];
      const checkSide = (field: "homeTeam" | "awayTeam", rawName: string) => {
        const name = normalizeMyanmarText(rawName);
        if (!name) return;
        if (findUserOverride(overrideIndex, name, matchedLeague.league, localRegistry)) return;
        if (isKnownInLocalRegistry(localRegistry, matchedLeague.league, name).known) return;
        // 555mix Odds Sheet is API-fed and authoritative for team names; if the
        // final name already matches the linked 555mix fixture on this side, do
        // not falsely reject it just because the local registry lacks a spelling.
        if (apiMatch) {
          const apiTeam = field === "homeTeam" ? apiMatch.homeTeam : apiMatch.awayTeam;
          const apiTeamEn = field === "homeTeam" ? apiMatch.homeTeamEn : apiMatch.awayTeamEn;
          if (isExactOrSkeleton(name, [apiTeam, apiTeamEn])) return;
        }
        const alreadyFlagged = baseIssues.some(
          (issue) =>
            issue.field === field &&
            (issue.code === "wrong-league-team" || issue.code === "unknown-league-team")
        );
        if (alreadyFlagged) return;
        const otherHit = findTeamInOtherLeague(localRegistry, matchedLeague.league, name);
        if (otherHit) {
          baseIssues.push({
            code: "wrong-league-team",
            field,
            detail: `${name} (${otherHit.league})`,
          });
        } else if ((matchedLeague.teams?.length ?? 0) >= 6) {
          baseIssues.push({
            code: "unknown-league-team",
            field,
            detail: `${name} (${matchedLeague.league})`,
          });
        }
      };
      checkSide("homeTeam", row.homeTeam);
      checkSide("awayTeam", row.awayTeam);
    }

    // Duplicate-fixture detection after canonical names have been applied.
    const hk = comparisonSkeleton(normalizeMyanmarText(row.homeTeam));
    const ak = comparisonSkeleton(normalizeMyanmarText(row.awayTeam));
    if (hk.length >= 2 && ak.length >= 2) {
      const pairKey = hk < ak ? `${hk}::${ak}` : `${ak}::${hk}`;
      const firstIdx = seenFixtureKey.get(pairKey);
      if (firstIdx !== undefined) {
        baseIssues.push({
          code: "duplicate-fixture",
          field: "team",
          detail: `duplicate of row #${firstIdx + 1} (${row.homeTeam} vs ${row.awayTeam})`,
        });
      } else {
        seenFixtureKey.set(pairKey, rowIndex);
      }
    }

    if (baseIssues.length > 0) {
      (row as any).scanIssues = baseIssues;
    } else {
      delete (row as any).scanIssues;
    }

    return {
    rowIndex,
    status: rowStatuses[rowIndex],
    conflictReason: rowConflictReasons[rowIndex],
    ...(baseIssues.length > 0 ? { scanIssues: baseIssues } : {}),
    ...((row as any).nameCheck
      ? { nameCheck: (row as any).nameCheck as "ok" | "diff" | "unchecked" }
      : {}),
    ...((row as any).nameAltHome ? { nameAltHome: String((row as any).nameAltHome) } : {}),
    ...((row as any).nameAltAway ? { nameAltAway: String((row as any).nameAltAway) } : {}),
    ...((row as any).consensusCheck
      ? { consensusCheck: (row as any).consensusCheck as "ok" | "diff" | "unchecked" }
      : {}),
    ...(Array.isArray((row as any).consensusDiffFields) &&
    (row as any).consensusDiffFields.length > 0
      ? { consensusDiffFields: ((row as any).consensusDiffFields as unknown[]).map(String) }
      : {}),
    scanned: {
      league: String(row.league ?? ""),
      time: String(row.time ?? ""),
      homeTeam: String(row.homeTeam ?? ""),
      awayTeam: String(row.awayTeam ?? ""),
      handicap: String(row.handicap ?? ""),
      awayOdds: String(row.awayOdds ?? ""),
      goalLine: String(row.goalLine ?? ""),
      goalDown: String(row.goalDown ?? ""),
      prevHandicap: String((row as any).prevHandicap ?? ""),
      prevAwayOdds: String((row as any).prevAwayOdds ?? ""),
      prevGoalLine: String((row as any).prevGoalLine ?? ""),
      prevGoalDown: String((row as any).prevGoalDown ?? ""),
    },
    match: rowMatchInfo[rowIndex],
    fixtureRowIndex: rowFixtureIndex[rowIndex],
  };
  });

  return {
    rows: updatedRows,
    suggestions,
    rowStatuses,
    rowChecks,
    stats: {
      totalRows: updatedRows.length,
      autoLinkedPairs,
      autoLinkedTeams,
      pendingReviews: suggestions.length,
      keptLocalOverrides,
      noMatchRows,
      oddsConflicts,
    },
  };
}

/**
 * Applies user-approved review suggestions onto a list of scanned rows,
 * updating the displayed team name to the canonical 555mix Burmese name and
 * attaching English names (`homeTeamEn` / `awayTeamEn` / `leagueEn`).
 */
export function applyApprovedLocalMix555Matches<T extends LocalMix555RowLike>(
  rows: T[],
  approved: LocalMix555ReviewItem[]
): T[] {
  if (!approved.length) return rows;
  const next = rows.map((r) => ({ ...r }));
  for (const item of approved) {
    for (const ref of item.rowIndices) {
      const target = next[ref.rowIndex];
      if (!target) continue;
      if (ref.side === "home") {
        if (item.canonicalTeam) target.homeTeam = item.canonicalTeam;
        if (item.engName) target.homeTeamEn = item.engName;
      } else {
        if (item.canonicalTeam) target.awayTeam = item.canonicalTeam;
        if (item.engName) target.awayTeamEn = item.engName;
      }
      if (item.canonicalLeague) target.league = item.canonicalLeague;
      if (item.leagueEn && !target.leagueEn) target.leagueEn = item.leagueEn;
    }
  }
  return next;
}
