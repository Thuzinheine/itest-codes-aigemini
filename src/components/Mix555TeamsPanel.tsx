import React, { startTransition, useDeferredValue, useMemo, useState } from "react";
import {
  ArrowDownAZ,
  Check,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Link2,
  List,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  mix555LiveLeagueName,
  mix555TeamAliasKey,
  type Mix555CatalogLeague,
  type Mix555CatalogTeam,
  type Mix555CustomAliasMap,
} from "../../lib/mix555.ts";
import {
  isNonSeniorFixture,
  leaguesLikelySame,
  type LiveFixtureLike,
  type LiveLeagueLike,
} from "../lib/liveFixtureLink";
import { liveNameKey, liveTeamMatchesKeys } from "../lib/liveTeamFilter";
import { LeagueBadge } from "./LeagueBadge";
import {
  resolveLeagueBadgeFile,
  resolveLeagueCountryFlag,
  sanitizeLeagueBadgeFile,
} from "../lib/leagueBadges";

const MM_OFFSET_MS = (6 * 60 + 30) * 60_000;

function myanmarDayStamp(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "";
  const shifted = new Date(ms + MM_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatMyanmarDate(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "—";
  const shifted = new Date(ms + MM_OFFSET_MS);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[shifted.getUTCMonth()]} ${shifted.getUTCDate()}`;
}

function formatClock(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "—";
  const shifted = new Date(ms + MM_OFFSET_MS);
  let hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const suffix = hour >= 12 ? "PM" : "AM";
  hour = hour % 12;
  if (hour === 0) hour = 12;
  return `${hour}:${String(minute).padStart(2, "0")} ${suffix}`;
}

export interface Mix555TeamsPanelProps {
  leagues: Mix555CatalogLeague[];
  source: "cloud" | "local" | null;
  updatedAt: number;
  loading: boolean;
  error: string | null;
  customAliases: Mix555CustomAliasMap;
  liveMatches?: LiveFixtureLike[];
  liveLeagues?: Array<LiveLeagueLike & { badgeUrl?: string | null }>;
  isLight: boolean;
  language: "mm" | "en";
  viewMode: "list" | "grid";
  onChangeViewMode: (next: "list" | "grid") => void;
  sortMode: "default" | "az";
  onChangeSortMode: (next: "default" | "az") => void;
  onRefresh: () => void;
  onAddAlias: (aliasKey: string, alias: string) => void;
  onRemoveAlias: (aliasKey: string, alias: string) => void;
  findLeagueBadgeFile: (league: string) => string | null;
}

interface LiveLinkStatus {
  linked: boolean;
  matchedName: string;
  suggestions: string[];
}

interface LiveNameIndex {
  byKey: Map<string, string>;
  byCompact: Map<string, string>;
  byToken: Map<string, string[]>;
  byPrefix3: Map<string, string[]>;
  byInitials: Map<string, string[]>;
  byConsonant: Map<string, string[]>;
  size: number;
}

const EMPTY_LIVE_INDEX: LiveNameIndex = {
  byKey: new Map(),
  byCompact: new Map(),
  byToken: new Map(),
  byPrefix3: new Map(),
  byInitials: new Map(),
  byConsonant: new Map(),
  size: 0,
};

function pushIndexEntry(map: Map<string, string[]>, key: string, value: string): void {
  if (!key) return;
  const list = map.get(key);
  if (list) {
    if (!list.includes(value)) list.push(value);
  } else {
    map.set(key, [value]);
  }
}

function tokenConsonantKey(token: string): string {
  const skel = token.replace(/[aeiouy]/g, "");
  return skel.length >= 3 ? skel : "";
}

function buildLiveNameIndex(liveMatches: LiveFixtureLike[]): LiveNameIndex {
  if (!liveMatches || liveMatches.length === 0) return EMPTY_LIVE_INDEX;
  const byKey = new Map<string, string>();
  const byCompact = new Map<string, string>();
  const byToken = new Map<string, string[]>();
  const byPrefix3 = new Map<string, string[]>();
  const byInitials = new Map<string, string[]>();
  const byConsonant = new Map<string, string[]>();

  for (const fixture of liveMatches) {
    if (!fixture || isNonSeniorFixture(fixture)) continue;
    for (const rawName of [fixture.home?.name, fixture.away?.name]) {
      const name = String(rawName ?? "").trim();
      if (!name) continue;
      const key = liveNameKey(name);
      if (!key || byKey.has(key)) continue;
      byKey.set(key, name);

      const compact = key.replace(/\s+/g, "");
      if (compact && !byCompact.has(compact)) byCompact.set(compact, name);

      const words = key.split(" ").filter(Boolean);
      if (words.length >= 2) {
        const initials = words.map((w) => w[0]).join("");
        if (initials.length >= 3 && initials.length <= 5) {
          pushIndexEntry(byInitials, initials, key);
        }
      }

      for (const word of words) {
        if (word.length < 3) continue;
        pushIndexEntry(byToken, word, key);
        pushIndexEntry(byPrefix3, word.slice(0, 3), key);
        const cons = tokenConsonantKey(word);
        if (cons) pushIndexEntry(byConsonant, cons, key);
      }
    }
  }

  return {
    byKey,
    byCompact,
    byToken,
    byPrefix3,
    byInitials,
    byConsonant,
    size: byKey.size,
  };
}

function findMatchedLiveName(
  spellings: string[],
  liveIndex: LiveNameIndex
): { key: string; name: string } | null {
  if (liveIndex.size === 0 || spellings.length === 0) return null;

  const spellingKeys = new Set<string>();
  for (const spelling of spellings) {
    const key = liveNameKey(spelling);
    if (!key) continue;
    // Fast path 1: exact normalized match (O(1))
    const exact = liveIndex.byKey.get(key);
    if (exact) return { key, name: exact };
    // Fast path 2: space-stripped match (O(1))
    const compact = key.replace(/\s+/g, "");
    const compactHit = liveIndex.byCompact.get(compact);
    if (compactHit) {
      return { key: liveNameKey(compactHit), name: compactHit };
    }
    spellingKeys.add(key);
  }

  if (spellingKeys.size === 0) return null;

  // Candidate narrowing via inverted indexes (usually 0–10 candidates instead of 500+)
  const candidates = new Set<string>();
  for (const key of spellingKeys) {
    const compact = key.replace(/\s+/g, "");
    if (compact.length >= 3 && compact.length <= 5) {
      const initHits = liveIndex.byInitials.get(compact);
      if (initHits) {
        for (const h of initHits) candidates.add(h);
      }
    }
    const words = key.split(" ");
    for (const word of words) {
      if (word.length < 3) continue;
      const tokHits = liveIndex.byToken.get(word);
      if (tokHits) {
        for (const h of tokHits) candidates.add(h);
      }
      const prefHits = liveIndex.byPrefix3.get(word.slice(0, 3));
      if (prefHits) {
        for (const h of prefHits) candidates.add(h);
      }
      const cons = tokenConsonantKey(word);
      if (cons) {
        const consHits = liveIndex.byConsonant.get(cons);
        if (consHits) {
          for (const h of consHits) candidates.add(h);
        }
      }
    }
  }

  for (const candKey of candidates) {
    const liveName = liveIndex.byKey.get(candKey);
    if (!liveName) continue;
    if (liveTeamMatchesKeys(liveName, spellingKeys)) {
      return { key: candKey, name: liveName };
    }
  }
  return null;
}

function suggestionScore(candidate: string, spellings: string[]): number {
  const candidateKey = liveNameKey(candidate);
  const candidateCompact = candidateKey.replace(/\s+/g, "");
  if (!candidateCompact) return 0;
  const candidateTokens = candidateKey.split(" ");
  let best = 0;
  for (const spelling of spellings) {
    const key = liveNameKey(spelling);
    const compact = key.replace(/\s+/g, "");
    if (!compact) continue;
    if (compact === candidateCompact) return 100;
    if (compact.startsWith(candidateCompact) || candidateCompact.startsWith(compact)) best = Math.max(best, 85);
    for (const token of key.split(" ")) {
      if (token.length >= 4 && candidateTokens.some((t) => t.includes(token) || token.includes(t))) {
        best = Math.max(best, 65);
      }
    }
  }
  return best;
}

function findSuggestionsInIndex(
  spellings: string[],
  liveIndex: LiveNameIndex,
  claimedLiveKeys: Set<string>
): string[] {
  if (liveIndex.size === 0 || spellings.length === 0) return [];
  const candidateKeys = new Set<string>();
  for (const spelling of spellings) {
    const key = liveNameKey(spelling);
    if (!key) continue;
    for (const word of key.split(" ")) {
      if (word.length < 3) continue;
      const tokHits = liveIndex.byToken.get(word);
      if (tokHits) {
        for (const h of tokHits) candidateKeys.add(h);
      }
      const prefHits = liveIndex.byPrefix3.get(word.slice(0, 3));
      if (prefHits) {
        for (const h of prefHits) candidateKeys.add(h);
      }
    }
  }
  if (candidateKeys.size === 0) return [];
  const scored: Array<{ name: string; score: number }> = [];
  for (const candKey of candidateKeys) {
    if (claimedLiveKeys.has(candKey)) continue;
    const name = liveIndex.byKey.get(candKey);
    if (!name) continue;
    const score = suggestionScore(name, spellings);
    if (score > 0) scored.push({ name, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, 3)
    .map((item) => item.name);
}

const DEFAULT_TEAM_RENDER_LIMIT = 80;

const LATIN_START_RE = /^[A-Za-z0-9]/;
function compareAzLabel(rawA: string, rawB: string): number {
  const a = String(rawA ?? "").trim();
  const b = String(rawB ?? "").trim();
  const aLatin = LATIN_START_RE.test(a);
  const bLatin = LATIN_START_RE.test(b);
  if (aLatin !== bLatin) return aLatin ? -1 : 1;
  return a.localeCompare(b, ["en", "my"], { sensitivity: "base", numeric: true });
}

const EMPTY_LIVE_MATCHES: LiveFixtureLike[] = [];
const EMPTY_LIVE_LEAGUES: Array<LiveLeagueLike & { badgeUrl?: string | null }> = [];

export function Mix555TeamsPanel({
  leagues,
  source,
  updatedAt,
  loading,
  error,
  customAliases,
  liveMatches = EMPTY_LIVE_MATCHES,
  liveLeagues = EMPTY_LIVE_LEAGUES,
  isLight,
  language,
  viewMode,
  onChangeViewMode,
  sortMode,
  onChangeSortMode,
  onRefresh,
  onAddAlias,
  onRemoveAlias,
  findLeagueBadgeFile,
}: Mix555TeamsPanelProps) {
  const [activeLeagueKey, setActiveLeagueKey] = useState("");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [newOnly, setNewOnly] = useState(false);
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [draftAlias, setDraftAlias] = useState("");
  const [renderLimit, setRenderLimit] = useState(DEFAULT_TEAM_RENDER_LIMIT);

  const todayStamp = useMemo(() => myanmarDayStamp(Date.now()), []);
  const isNewToday = (ts: number) => Boolean(ts > 0 && myanmarDayStamp(ts) === todayStamp);

  const summary = useMemo(() => {
    let totalTeams = 0;
    let newLeagues = 0;
    let newTeams = 0;
    for (const l of leagues) {
      if (isNewToday(l.firstSeenAt)) newLeagues += 1;
      totalTeams += l.teams.length;
      for (const t of l.teams) {
        if (isNewToday(t.firstSeenAt)) newTeams += 1;
      }
    }
    return {
      totalLeagues: leagues.length,
      totalTeams,
      newLeagues,
      newTeams,
    };
  }, [leagues, todayStamp]);

  const queryText = deferredSearch.trim().toLowerCase();

  const teamMatches = (league: Mix555CatalogLeague, team: Mix555CatalogTeam): boolean => {
    if (newOnly && !isNewToday(team.firstSeenAt)) return false;
    if (!queryText) return true;
    const key = mix555TeamAliasKey(league.league, team.name, team.engName);
    const keyAlt = mix555TeamAliasKey(league.engName || league.league, team.name, team.engName);
    const userAliases = customAliases[key] ?? customAliases[keyAlt] ?? [];
    const haystack = [
      team.name,
      team.engName,
      league.league,
      league.engName,
      ...(team.aliases ?? []),
      ...userAliases,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(queryText);
  };

  const filteredGroups = useMemo(() => {
    const out: Array<{
      key: string;
      league: Mix555CatalogLeague;
      leagueMatched: boolean;
      teams: Mix555CatalogTeam[];
      newCount: number;
    }> = [];
    for (const league of leagues) {
      const key = (league.engName || league.league).toLowerCase();
      if (activeLeagueKey && key !== activeLeagueKey) continue;
      const leagueHaystack = `${league.league} ${league.engName} ${(league.aliases ?? []).join(" ")}`.toLowerCase();
      const leagueMatched = Boolean(queryText && leagueHaystack.includes(queryText));
      const matchedTeams = league.teams.filter((t) => {
        if (newOnly && !isNewToday(t.firstSeenAt)) return false;
        if (!queryText) return true;
        if (leagueMatched) return true;
        return teamMatches(league, t);
      });
      if (matchedTeams.length === 0) continue;
      const newCount = matchedTeams.filter((t) => isNewToday(t.firstSeenAt)).length;
      const orderedTeams =
        sortMode === "az"
          ? [...matchedTeams].sort((a, b) => compareAzLabel(a.engName || a.name, b.engName || b.name))
          : matchedTeams;
      out.push({ key, league, leagueMatched, teams: orderedTeams, newCount });
    }
    if (sortMode === "az") {
      out.sort((a, b) =>
        compareAzLabel(a.league.engName || a.league.league, b.league.engName || b.league.league)
      );
    }
    return out;
  }, [leagues, activeLeagueKey, queryText, newOnly, customAliases, todayStamp, sortMode]);

  const activeLeague = useMemo(
    () => leagues.find((l) => (l.engName || l.league).toLowerCase() === activeLeagueKey) ?? null,
    [leagues, activeLeagueKey]
  );

  const searchHitCount = useMemo(
    () => filteredGroups.reduce((sum, g) => sum + g.teams.length, 0),
    [filteredGroups]
  );

  const userAliasesFor = (league: Mix555CatalogLeague, team: Mix555CatalogTeam): string[] => {
    const key = mix555TeamAliasKey(league.league, team.name, team.engName);
    const altKey = mix555TeamAliasKey(league.engName || league.league, team.name, team.engName);
    return customAliases[key] ?? customAliases[altKey] ?? [];
  };

  /**
   * Resolve the best competition badge/flag for each 555mix catalog league:
   *  1. Live feed badgeUrl matched by league name/alias/mix555LiveLeagueName
   *  2. Live feed badgeUrl inferred from today's fixtures featuring this league's clubs
   *  3. Static competition artwork table (with mix555LiveLeagueName translation)
   *  4. Country flag fallback (using the best translated label)
   */
  const leagueBadgeInfoMap = useMemo(() => {
    const map = new Map<string, { label: string; file: string | null }>();
    const liveLeagueById = new Map<string, LiveLeagueLike & { badgeUrl?: string | null }>();
    const liveLeagueByKey = new Map<string, { full: string; file: string | null }>();
    const liveLeagueEntries: Array<{ full: string; file: string | null }> = [];
    for (const liveLg of liveLeagues ?? []) {
      if (liveLg?.id) liveLeagueById.set(liveLg.id, liveLg);
      const full = `${liveLg?.country ?? ""} ${liveLg?.name ?? ""}`.trim();
      if (!full) continue;
      const entry = { full, file: sanitizeLeagueBadgeFile(liveLg?.badgeUrl) };
      liveLeagueEntries.push(entry);
      const fk = liveNameKey(full);
      if (fk && !liveLeagueByKey.has(fk)) liveLeagueByKey.set(fk, entry);
      const nk = liveNameKey(String(liveLg?.name ?? ""));
      if (nk && !liveLeagueByKey.has(nk)) liveLeagueByKey.set(nk, entry);
    }

    // Index senior live fixture leagueIds by normalized club name so even
    // differently-named 555mix leagues pick up the real LiveScores badge.
    const clubToLeagueIds = new Map<string, string[]>();
    if ((liveMatches?.length ?? 0) > 0 && liveLeagueById.size > 0) {
      for (const fixture of liveMatches ?? []) {
        if (!fixture || isNonSeniorFixture(fixture) || !fixture.leagueId) continue;
        for (const rawName of [fixture.home?.name, fixture.away?.name]) {
          const k = liveNameKey(String(rawName ?? ""));
          if (!k) continue;
          const list = clubToLeagueIds.get(k);
          if (list) {
            if (!list.includes(fixture.leagueId)) list.push(fixture.leagueId);
          } else {
            clubToLeagueIds.set(k, [fixture.leagueId]);
          }
        }
      }
    }

    const badgeLookupCache = new Map<string, string | null>();
    const cachedFindBadge = (label: string): string | null => {
      if (badgeLookupCache.has(label)) return badgeLookupCache.get(label) ?? null;
      const found = findLeagueBadgeFile(label);
      badgeLookupCache.set(label, found);
      return found;
    };

    for (const league of leagues) {
      const key = (league.engName || league.league).toLowerCase();
      const seen = new Set<string>();
      const candidates: string[] = [];
      const push = (val: string | undefined) => {
        const clean = String(val ?? "").trim();
        if (!clean) return;
        const lower = clean.toLowerCase();
        if (seen.has(lower)) return;
        seen.add(lower);
        candidates.push(clean);
      };

      push(mix555LiveLeagueName(league.engName || ""));
      push(mix555LiveLeagueName(league.league));
      push(league.engName);
      push(league.league);
      for (const alias of league.aliases ?? []) push(alias);

      let matchedFile: string | null = null;
      let matchedLabel = "";

      // 1a. Fast static table lookup before hitting live fuzzy scan
      for (const cand of candidates) {
        const direct = liveLeagueByKey.get(liveNameKey(cand));
        if (direct?.file) {
          matchedFile = direct.file;
          matchedLabel = direct.full;
          break;
        }
      }

      // 1b. Static competition artwork table (O(1) map lookup)
      if (!matchedFile) {
        for (const cand of candidates) {
          const staticFile = resolveLeagueBadgeFile(cand);
          if (staticFile) {
            matchedFile = staticFile;
            matchedLabel = cand;
            break;
          }
        }
      }

      // 1c. Live feed badge (or cached live badge) via findLeagueBadgeFile
      if (!matchedFile) {
        for (const cand of candidates) {
          const found = cachedFindBadge(cand);
          if (found) {
            matchedFile = found;
            matchedLabel = cand;
            break;
          }
        }
      }

      // 1d. Direct liveLeagues fuzzy match only if still unresolved
      if (!matchedFile && liveLeagueEntries.length > 0) {
        for (const entry of liveLeagueEntries) {
          if (candidates.some((cand) => leaguesLikelySame(cand, entry.full))) {
            matchedLabel = entry.full;
            matchedFile = entry.file;
            if (matchedFile) break;
          }
        }
      }

      // 2. Infer LiveScores league from this catalog league's clubs
      if (!matchedFile && clubToLeagueIds.size > 0) {
        const counts = new Map<string, number>();
        for (const team of league.teams) {
          const spellings = [
            team.engName,
            team.name,
            ...(team.aliases ?? []),
            ...userAliasesFor(league, team),
          ];
          for (const raw of spellings) {
            const k = liveNameKey(String(raw ?? ""));
            if (!k) continue;
            const lids = clubToLeagueIds.get(k);
            if (!lids) continue;
            for (const lid of lids) {
              counts.set(lid, (counts.get(lid) ?? 0) + 1);
            }
          }
        }
        let bestId = "";
        let bestCount = 0;
        for (const [lid, count] of counts.entries()) {
          if (count > bestCount) {
            bestId = lid;
            bestCount = count;
          }
        }
        if (bestId) {
          const liveLg = liveLeagueById.get(bestId);
          if (liveLg) {
            const full = `${liveLg.country ?? ""} ${liveLg.name ?? ""}`.trim();
            if (full && !matchedLabel) matchedLabel = full;
            matchedFile = sanitizeLeagueBadgeFile(liveLg.badgeUrl) || (full ? findLeagueBadgeFile(full) : null);
          }
        }
      }

      // 3 & 4. Static competition artwork or country flag fallback
      if (!matchedFile) {
        for (const cand of candidates) {
          const staticFile = resolveLeagueBadgeFile(cand);
          if (staticFile) {
            matchedFile = staticFile;
            if (!matchedLabel) matchedLabel = cand;
            break;
          }
        }
      }
      if (!matchedLabel) {
        for (const cand of candidates) {
          if (resolveLeagueCountryFlag(cand)) {
            matchedLabel = cand;
            break;
          }
        }
      }

      map.set(key, {
        label: matchedLabel || league.engName || league.league,
        file: matchedFile,
      });
    }
    return map;
  }, [leagues, liveLeagues, liveMatches, customAliases, findLeagueBadgeFile]);

  const resolveBadgeInfo = (league: Mix555CatalogLeague): { label: string; file: string | null } => {
    const key = (league.engName || league.league).toLowerCase();
    return (
      leagueBadgeInfoMap.get(key) ?? {
        label: league.engName || league.league,
        file: findLeagueBadgeFile(league.engName || "") || findLeagueBadgeFile(league.league),
      }
    );
  };

  /** Indexed senior club names appearing in today's LiveScores fixtures. */
  const liveIndex = useMemo(() => buildLiveNameIndex(liveMatches), [liveMatches]);

  const spellingsFor = (league: Mix555CatalogLeague, team: Mix555CatalogTeam): string[] =>
    [team.name, team.engName, ...(team.aliases ?? []), ...userAliasesFor(league, team)]
      .map((value) => String(value ?? "").trim())
      .filter(Boolean);

  const needsTeamRows = Boolean(activeLeague || queryText || newOnly);

  /**
   * Live names already claimed by at least one catalog club.
   * Computed lazily only when team rows are actually visible (never on the
   * initial league browser screen) and backed by the O(1) inverted index.
   */
  const claimedLiveKeys = useMemo(() => {
    const claimed = new Set<string>();
    if (!needsTeamRows || liveIndex.size === 0) return claimed;
    for (const league of leagues) {
      for (const team of league.teams) {
        const aliasKey = mix555TeamAliasKey(league.league, team.name, team.engName);
        const altKey = mix555TeamAliasKey(league.engName || league.league, team.name, team.engName);
        const userAliases = customAliases[aliasKey] ?? customAliases[altKey] ?? [];
        const spellings = [team.name, team.engName, ...(team.aliases ?? []), ...userAliases]
          .map((value) => String(value ?? "").trim())
          .filter(Boolean);
        const hit = findMatchedLiveName(spellings, liveIndex);
        if (hit) claimed.add(hit.key);
      }
    }
    return claimed;
  }, [needsTeamRows, leagues, customAliases, liveIndex]);

  const linkStatusFor = (league: Mix555CatalogLeague, team: Mix555CatalogTeam): LiveLinkStatus => {
    if (liveIndex.size === 0) {
      return { linked: false, matchedName: "", suggestions: [] };
    }
    const spellings = spellingsFor(league, team);
    const hit = findMatchedLiveName(spellings, liveIndex);
    if (hit) {
      return { linked: true, matchedName: hit.name, suggestions: [] };
    }
    const suggestions = findSuggestionsInIndex(spellings, liveIndex, claimedLiveKeys);
    return { linked: false, matchedName: "", suggestions };
  };

  const commitAlias = (aliasKey: string) => {
    const clean = draftAlias.trim();
    if (!clean) return;
    onAddAlias(aliasKey, clean);
    setDraftAlias("");
    setAddingKey(null);
  };

  const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const inkSecondary = isLight ? "text-[#48484a]" : "text-[#c7c7cc]";
  const inkMuted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const hairline = isLight ? "border-black/[0.06]" : "border-white/[0.07]";
  const divideLine = isLight ? "divide-black/[0.055]" : "divide-white/[0.065]";
  const tonalPill = isLight
    ? "bg-black/[0.05] text-[#1c1c1e] hover:bg-black/[0.09]"
    : "bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.14]";
  const primaryPill = isLight
    ? "bg-[#111113] text-white hover:bg-[#2c2c2e]"
    : "bg-[#f5f5f7] text-[#111113] hover:bg-white";
  const tileSurface = isLight
    ? "bg-black/[0.026] hover:bg-black/[0.048] border-black/[0.05]"
    : "bg-white/[0.038] hover:bg-white/[0.065] border-white/[0.06]";
  const rowHover = isLight ? "hover:bg-black/[0.035]" : "hover:bg-white/[0.05]";

  const renderTeamRow = (league: Mix555CatalogLeague, team: Mix555CatalogTeam, index: number) => {
    const aliasKey = mix555TeamAliasKey(league.league, team.name, team.engName);
    const altKey = mix555TeamAliasKey(league.engName || league.league, team.name, team.engName);
    const userAliases = customAliases[aliasKey] ?? customAliases[altKey] ?? [];
    const seenNew = isNewToday(team.firstSeenAt);
    const isAdding = addingKey === aliasKey;
    const linkStatus = linkStatusFor(league, team);
    const matchedDiffers =
      linkStatus.linked &&
      Boolean(linkStatus.matchedName) &&
      liveNameKey(linkStatus.matchedName) !== liveNameKey(team.engName || team.name);

    return (
      <div
        key={`${aliasKey}-${index}`}
        className={`cv-auto rounded-2xl border px-3.5 py-3 transition-colors duration-150 ${tileSurface} ${
          viewMode === "grid" ? "flex flex-col gap-2" : "flex flex-wrap items-center justify-between gap-x-4 gap-y-2"
        }`}
      >
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className={`font-semibold text-[14px] leading-[1.55] break-words ${inkPrimary}`}>
              {team.name}
            </span>
            {seenNew && (
              <span className={`text-[11px] font-medium leading-[1.4] ${inkMuted}`}>
                · {language === "mm" ? "အသစ်" : "New"}
              </span>
            )}
            {liveIndex.size === 0 ? (
              <span className={`inline-flex items-center gap-1 text-[11px] font-medium leading-[1.4] ${inkMuted}`}>
                <span aria-hidden="true">·</span>
                <span>{language === "mm" ? "Live မရသေး" : "No live data"}</span>
              </span>
            ) : linkStatus.linked ? (
              <span
                title={
                  language === "mm"
                    ? `LiveScores နာမည်: ${linkStatus.matchedName}`
                    : `Matched LiveScores name: ${linkStatus.matchedName}`
                }
                className={`inline-flex items-center gap-1 text-[11.5px] font-medium leading-[1.4] ${
                  isLight ? "text-[#10B981]" : "text-[#10B981]"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${isLight ? "bg-[#10B981]" : "bg-[#10B981]"}`} aria-hidden="true" />
                <span>{language === "mm" ? "ချိတ်မိပြီး" : "Linked"}</span>
              </span>
            ) : (
              <span
                title={
                  language === "mm"
                    ? "LiveScores ရဲ့ ဒီနေ့ပွဲစဉ်ထဲမှာ ဒီအသင်းနာမည် မတွေ့သေးပါ — Alias ထည့်ပြီး ချိတ်နိုင်ပါတယ်"
                    : "Not found in the loaded LiveScores fixtures yet — add an alias to link it"
                }
                className={`inline-flex items-center gap-1 text-[11.5px] font-medium leading-[1.4] ${inkMuted}`}
              >
                <Link2 className="w-3 h-3 shrink-0 opacity-70" />
                <span>{language === "mm" ? "မချိတ်ရသေး" : "Unlinked"}</span>
              </span>
            )}
          </div>
          <div className={`flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[12px] leading-[1.6] ${inkSecondary}`}>
            <span>{team.engName || (language === "mm" ? "English မရှိသေး" : "No English name")}</span>
            <span aria-hidden="true" className={inkMuted}>·</span>
            <span className={`font-mono text-[11.5px] tabular-nums ${inkMuted}`}>
              {formatMyanmarDate(team.firstSeenAt)} · {team.matchCount}{" "}
              {language === "mm" ? "ပွဲ" : team.matchCount === 1 ? "match" : "matches"}
            </span>
            {matchedDiffers && (
              <>
                <span aria-hidden="true" className={inkMuted}>·</span>
                <span className={`text-[11.5px] ${inkMuted}`}>
                  LiveScores: {linkStatus.matchedName}
                </span>
              </>
            )}
            {liveIndex.size > 0 && !linkStatus.linked && (
              <>
                <span aria-hidden="true" className={inkMuted}>·</span>
                <span className={`text-[11.5px] ${inkMuted}`}>
                  {language === "mm" ? "ဒီနေ့ပွဲစဉ်မှာ မတွေ့ပါ" : "Not in today's live list"}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!linkStatus.linked &&
            liveIndex.size > 0 &&
            linkStatus.suggestions.map((suggestion) => (
              <button
                key={`suggest-${suggestion}`}
                type="button"
                onClick={() => onAddAlias(aliasKey, suggestion)}
                title={
                  language === "mm"
                    ? `${suggestion} ကို LiveScores alias အဖြစ် ချိတ်ရန်`
                    : `Link this club to LiveScores name "${suggestion}"`
                }
                className={`inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium leading-[1.4] transition-colors ${tonalPill}`}
              >
                <Link2 className="w-3 h-3 shrink-0 opacity-70" />
                <span>{suggestion}</span>
              </button>
            ))}
          {(team.aliases ?? []).map((alias) => (
            <span
              key={`auto-${alias}`}
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] leading-[1.45] ${
                isLight ? "bg-black/[0.04] text-[#48484a]" : "bg-white/[0.06] text-[#c7c7cc]"
              }`}
            >
              {alias}
            </span>
          ))}
          {userAliases.map((alias) => (
            <span
              key={`usr-${alias}`}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium leading-[1.45] ${
                isLight ? "bg-black/[0.055] text-[#1c1c1e]" : "bg-white/[0.09] text-[#f5f5f7]"
              }`}
            >
              <span>{alias}</span>
              <button
                type="button"
                aria-label={language === "mm" ? `${alias} ဖယ်ရန်` : `Remove ${alias}`}
                onClick={() => onRemoveAlias(aliasKey, alias)}
                className="opacity-60 hover:opacity-100 transition"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
          {isAdding ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitAlias(aliasKey);
              }}
              className="inline-flex items-center gap-1"
            >
              <input
                type="text"
                autoFocus
                value={draftAlias}
                onChange={(e) => setDraftAlias(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setAddingKey(null);
                    setDraftAlias("");
                  }
                }}
                placeholder={language === "mm" ? "Alias ထည့်ရန်…" : "Add alias…"}
                maxLength={80}
                className={`h-9 sm:h-8 w-full max-w-[180px] sm:w-32 rounded-full border px-3 text-[12.5px] sm:text-[12px] leading-[1.45] focus:outline-none focus:ring-2 ${
                  isLight
                    ? "bg-black/[0.03] border-black/[0.1] text-[#111113] focus:ring-black/[0.12]"
                    : "bg-white/[0.06] border-white/[0.12] text-[#f5f5f7] focus:ring-white/[0.18]"
                }`}
              />
              <button
                type="submit"
                className={`h-8 rounded-full px-3 text-[11.5px] font-semibold transition-opacity ${primaryPill}`}
              >
                {language === "mm" ? "သိမ်း" : "Add"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddingKey(null);
                  setDraftAlias("");
                }}
                className={`h-8 w-8 inline-flex items-center justify-center rounded-full transition-colors ${tonalPill}`}
              >
                <X className="w-3 h-3" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setAddingKey(aliasKey);
                setDraftAlias("");
              }}
              className={`inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium leading-[1.4] transition-colors ${tonalPill}`}
            >
              <Plus className="w-3 h-3 shrink-0" />
              <span>Alias</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Status & Summary Card */}
      <div className="liquid-glass-card rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[12.5px] leading-[1.55]">
              <span className={`font-semibold ${inkPrimary}`}>
                {source === "cloud"
                  ? language === "mm"
                    ? "Cloudflare D1 · အလိုအလျောက်စုဆောင်း"
                    : "Cloudflare D1 · Auto-collected"
                  : "Live Feed (Local)"}
              </span>
              <span aria-hidden="true" className={inkMuted}>·</span>
              <span className={`font-mono tabular-nums ${inkSecondary}`}>
                {summary.totalLeagues}L · {summary.totalTeams}T
              </span>
              {summary.newTeams > 0 && (
                <>
                  <span aria-hidden="true" className={inkMuted}>·</span>
                  <span className={`font-mono text-[12px] tabular-nums ${inkSecondary}`}>
                    {language === "mm" ? `ဒီနေ့ +${summary.newTeams}` : `+${summary.newTeams} today`}
                  </span>
                </>
              )}
              {updatedAt > 0 && (
                <>
                  <span aria-hidden="true" className={inkMuted}>·</span>
                  <span className={`font-mono text-[12px] tabular-nums ${inkMuted}`}>
                    {language === "mm" ? "Updated" : "Updated"} {formatClock(updatedAt)}
                  </span>
                </>
              )}
            </div>
            <p className={`text-[12.5px] leading-[1.65] ${inkMuted}`}>
              {language === "mm"
                ? "555mix API ကနေ နေ့တိုင်း ဝင်လာတဲ့ မြန်မာ/အင်္ဂလိပ် နာမည်တွေကို ဒီမှာ သီးသန့်စုထားပါတယ်။ Live / Result ချိတ်တဲ့အခါ ဒီ English နာမည်နဲ့ Alias တွေကို တိုက်ရိုက်သုံးပါတယ်။"
                : "Bilingual names arriving from 555mix API are collected here separately from your Local registry and used directly to link Live / Result scores."}
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium leading-[1.45] whitespace-nowrap transition-colors disabled:opacity-50 ${tonalPill}`}
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? "animate-spin" : ""}`} />
            <span>
              {loading
                ? language === "mm"
                  ? "ဆွဲယူနေသည်…"
                  : "Refreshing…"
                : language === "mm"
                ? "ပြန်ဆွဲယူ"
                : "Refresh"}
            </span>
          </button>
        </div>

        {error && (
          <p className={`rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-[1.6] ${isLight ? "bg-[#ff9f0a]/[0.1] text-[#9a5200]" : "bg-[#ff9f0a]/[0.14] text-[#ffd60a]"}`}>
            {error}
          </p>
        )}
      </div>

      {/* Search + New Only + Liquid Glass View Toggle */}
      <div className="flex flex-wrap items-center gap-2.5">
        <label
          className={`liquid-glass-card flex h-11 min-w-[160px] w-full sm:w-auto flex-1 items-center gap-2.5 rounded-full border border-transparent px-4 transition-colors duration-150 focus-within:ring-2 ${
            isLight ? "focus-within:ring-black/[0.1]" : "focus-within:ring-white/[0.18]"
          }`}
        >
          <Search className={`h-4 w-4 shrink-0 ${inkMuted}`} strokeWidth={2.2} />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setRenderLimit(DEFAULT_TEAM_RENDER_LIMIT);
            }}
            placeholder={
              language === "mm"
                ? "555mix လိဂ် (သို့) အသင်း (မြန်မာ/English) ရှာရန်…"
                : "Search 555mix league or team (MM/EN)…"
            }
            className={`h-full w-full min-w-0 bg-transparent text-[13.5px] leading-[1.5] outline-none placeholder:opacity-60 ${inkPrimary}`}
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setRenderLimit(DEFAULT_TEAM_RENDER_LIMIT);
              }}
              aria-label={language === "mm" ? "ရှာဖွေမှု ရှင်းရန်" : "Clear search"}
              className={`-mr-1.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${tonalPill}`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </label>

        <button
          type="button"
          onClick={() => {
            setNewOnly((prev) => !prev);
            setRenderLimit(DEFAULT_TEAM_RENDER_LIMIT);
          }}
          className={`inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold leading-[1.45] whitespace-nowrap transition-all ${
            newOnly ? "liquid-active-item" : tonalPill
          }`}
        >
          <span>{language === "mm" ? `ဒီနေ့ အသစ် (${summary.newTeams})` : `New today (${summary.newTeams})`}</span>
        </button>

        {queryText && (
          <span className={`text-[12.5px] font-mono tabular-nums ${inkMuted}`}>
            {searchHitCount} {language === "mm" ? "ခု" : "found"}
          </span>
        )}

        <div
          className={`inline-flex items-center rounded-full p-1 ${isLight ? "bg-black/[0.045]" : "bg-white/[0.06]"}`}
          role="group"
          aria-label={language === "mm" ? "စီရန် အစီအစဉ်" : "Sort order"}
        >
          <button
            type="button"
            onClick={() => onChangeSortMode("default")}
            title={language === "mm" ? "မူလအစီအစဉ်" : "Default order"}
            aria-pressed={sortMode === "default"}
            className={`flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold leading-[1.45] whitespace-nowrap transition-all ${
              sortMode === "default" ? "liquid-active-item" : inkSecondary
            }`}
          >
            <span>{language === "mm" ? "မူလ" : "Default"}</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeSortMode("az")}
            title={language === "mm" ? "A–Z အစဉ်လိုက်" : "Sort A–Z"}
            aria-pressed={sortMode === "az"}
            className={`flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold leading-[1.45] whitespace-nowrap transition-all ${
              sortMode === "az" ? "liquid-active-item" : inkSecondary
            }`}
          >
            <ArrowDownAZ className="w-3.5 h-3.5 shrink-0" />
            <span>A–Z</span>
          </button>
        </div>

        <div className={`inline-flex items-center rounded-full p-1 ${isLight ? "bg-black/[0.045]" : "bg-white/[0.06]"}`}>
          <button
            type="button"
            onClick={() => onChangeViewMode("list")}
            className={`flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold leading-[1.45] transition-all ${
              viewMode === "list" ? "liquid-active-item" : inkSecondary
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>{language === "mm" ? "စာရင်း" : "List"}</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode("grid")}
            className={`flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold leading-[1.45] transition-all ${
              viewMode === "grid" ? "liquid-active-item" : inkSecondary
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>{language === "mm" ? "ဇယားကွက်" : "Grid"}</span>
          </button>
        </div>
      </div>

      {/* League Browser / Search Results / Open League */}
      {!activeLeague && !queryText && !newOnly ? (
        <div className="liquid-glass-card rounded-2xl p-3 sm:p-4">
          {leagues.length === 0 ? (
            <p className={`py-10 text-center text-[13.5px] leading-[1.6] ${inkMuted}`}>
              {loading
                ? language === "mm"
                  ? "555mix စာရင်းကို ဆွဲယူနေပါသည်…"
                  : "Loading 555mix leagues & teams…"
                : language === "mm"
                ? "555mix API ကနေ အသင်းစာရင်း မရသေးပါ။"
                : "No 555mix teams collected yet."}
            </p>
          ) : (
            <div
              className={
                viewMode === "grid"
                  ? "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2"
                  : `divide-y ${divideLine}`
              }
            >
              {filteredGroups.map(({ key, league, teams, newCount }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setRenderLimit(DEFAULT_TEAM_RENDER_LIMIT);
                    startTransition(() => setActiveLeagueKey(key));
                  }}
                  className={`cv-auto flex items-center justify-between transition-all duration-150 ${
                    viewMode === "grid"
                      ? `flex-col items-center justify-center gap-2 rounded-2xl border px-3 py-4 text-center h-full hover:scale-[1.01] ${tileSurface}`
                      : `w-full rounded-xl px-3 py-3 ${rowHover}`
                  }`}
                >
                  <span
                    className={`flex items-center gap-3 ${
                      viewMode === "grid" ? "flex-col gap-2" : "min-w-0"
                    }`}
                  >
                    {(() => {
                      const badge = resolveBadgeInfo(league);
                      return (
                        <LeagueBadge
                          league={badge.label}
                          file={badge.file}
                          size={viewMode === "grid" ? 30 : 22}
                          isLight={isLight}
                        />
                      );
                    })()}
                    <span className={`min-w-0 ${viewMode === "grid" ? "text-center" : "text-left"}`}>
                      <span
                        className={`block text-[14px] font-semibold leading-[1.55] ${inkPrimary} ${
                          viewMode === "grid" ? "break-words" : "truncate"
                        }`}
                      >
                        {league.league}
                      </span>
                      {league.engName && league.engName !== league.league && (
                        <span className={`block text-[11.5px] font-normal leading-[1.45] truncate ${inkMuted}`}>
                          {league.engName}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    {newCount > 0 && (
                      <span className={`font-mono text-[11.5px] tabular-nums ${inkSecondary}`}>
                        +{newCount}
                      </span>
                    )}
                    <span className={`text-[12.5px] font-mono tabular-nums ${inkMuted}`}>
                      {teams.length}
                    </span>
                    {viewMode === "list" && <ChevronRight className={`w-4 h-4 ${inkMuted} opacity-70`} />}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : !activeLeague ? (
        <div className="space-y-4">
          {filteredGroups.length === 0 ? (
            <div className={`liquid-glass-card rounded-2xl py-12 text-center text-[13.5px] leading-[1.6] ${inkMuted}`}>
              {newOnly
                ? language === "mm"
                  ? "ဒီနေ့ အသစ်တိုးလာတဲ့ အသင်း မရှိသေးပါ။"
                  : "No newly discovered teams today."
                : language === "mm"
                ? `"${search}" နှင့် ကိုက်ညီသော 555mix အသင်း မတွေ့ပါ။`
                : `No 555mix team matches "${search}".`}
            </div>
          ) : (() => {
            let remaining = renderLimit;
            let hiddenTotal = 0;
            const visibleGroups: typeof filteredGroups = [];
            for (const g of filteredGroups) {
              if (remaining <= 0) {
                hiddenTotal += g.teams.length;
                continue;
              }
              const slice = g.teams.slice(0, remaining);
              hiddenTotal += g.teams.length - slice.length;
              remaining -= slice.length;
              visibleGroups.push({ ...g, teams: slice });
            }
            return (
              <>
                {visibleGroups.map(({ key, league, teams }) => (
                  <div key={key} className="cv-auto liquid-glass-card rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {(() => {
                          const badge = resolveBadgeInfo(league);
                          return (
                            <LeagueBadge
                              league={badge.label}
                              file={badge.file}
                              size={22}
                              isLight={isLight}
                            />
                          );
                        })()}
                        <div className="min-w-0">
                          <span className={`block truncate text-[14.5px] font-semibold leading-[1.5] ${inkPrimary}`}>
                            {league.league}
                          </span>
                          {league.engName && league.engName !== league.league && (
                            <span className={`block truncate text-[11.5px] leading-[1.45] ${inkMuted}`}>
                              {league.engName}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setRenderLimit(DEFAULT_TEAM_RENDER_LIMIT);
                          startTransition(() => setActiveLeagueKey(key));
                        }}
                        className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[12px] font-medium leading-[1.4] transition-colors ${tonalPill}`}
                      >
                        <span>{language === "mm" ? "အားလုံး ဖွင့်" : "Open all"}</span>
                        <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                      </button>
                    </div>
                    <div
                      className={
                        viewMode === "grid"
                          ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2"
                          : "space-y-2"
                      }
                    >
                      {teams.map((team, idx) => renderTeamRow(league, team, idx))}
                    </div>
                  </div>
                ))}
                {hiddenTotal > 0 && (
                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      onClick={() => setRenderLimit((prev) => prev + DEFAULT_TEAM_RENDER_LIMIT)}
                      className={`inline-flex h-9 items-center gap-2 rounded-full px-5 text-[12.5px] font-semibold transition-colors ${tonalPill}`}
                    >
                      {language === "mm"
                        ? `နောက်ထပ် ပြရန် (${hiddenTotal} သင်း ကျန်)`
                        : `Show more (${hiddenTotal} more)`}
                    </button>
                  </div>
                )}
              </>
            );
          })()}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="liquid-glass-card rounded-2xl flex flex-wrap items-center justify-between gap-2.5 px-4 py-3">
            <div className="flex flex-wrap items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setActiveLeagueKey("")}
                className={`inline-flex h-9 items-center gap-1 rounded-full px-3 text-[12.5px] font-medium leading-[1.45] transition-colors ${tonalPill}`}
              >
                <ChevronLeft className="w-4 h-4 shrink-0" />
                <span>{language === "mm" ? "League များ" : "Leagues"}</span>
              </button>
              <span className={`flex items-center gap-2 text-[15px] font-bold leading-[1.5] min-w-0 ${inkPrimary}`}>
                {(() => {
                  const badge = resolveBadgeInfo(activeLeague);
                  return (
                    <LeagueBadge
                      league={badge.label}
                      file={badge.file}
                      size={22}
                      isLight={isLight}
                    />
                  );
                })()}
                <span className="truncate">{activeLeague.league}</span>
              </span>
              {activeLeague.engName && activeLeague.engName !== activeLeague.league && (
                <span className={`text-[12.5px] ${inkMuted}`}>
                  ({activeLeague.engName})
                </span>
              )}
              <span className={`text-[12.5px] font-mono tabular-nums ${inkMuted}`}>
                · {activeLeague.teams.length} {language === "mm" ? "သင်း" : "teams"}
              </span>
            </div>
          </div>

          <div className="liquid-glass-card rounded-2xl p-4 sm:p-5 space-y-3.5">
            <p className={`text-[12.5px] leading-[1.65] ${inkMuted}`}>
              {language === "mm"
                ? "LiveScores မှာ နာမည်တူတဲ့အသင်းကို ချိတ်မိပြီး ပြပါတယ်။ မချိတ်ရသေးတဲ့အသင်းအတွက် အကြံပြု LiveScores နာမည်ကို နှိပ်လိုက်ရင် Alias သိမ်းပြီး ချိတ်ပေးပါတယ်။ ဒါမှမဟုတ် + Alias နှိပ်ပြီး ကိုယ်တိုင်ထည့်နိုင်ပါတယ်။"
                : "Linked clubs show the matched LiveScores name. For unlinked clubs, tap a suggested name to save it as an alias and link it, or use + Alias to add one yourself."}
            </p>
            {(filteredGroups[0]?.teams ?? []).length === 0 ? (
              <p className={`py-8 text-center text-[13.5px] leading-[1.6] ${inkMuted}`}>
                {language === "mm" ? "ကိုက်ညီသော အသင်း မတွေ့ပါ။" : "No matching teams in this league."}
              </p>
            ) : (
              <div
                className={
                  viewMode === "grid"
                    ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2"
                    : "space-y-2"
                }
              >
                {(filteredGroups[0]?.teams ?? []).map((team, idx) =>
                  renderTeamRow(activeLeague, team, idx)
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
