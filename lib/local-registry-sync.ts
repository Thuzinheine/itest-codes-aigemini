/**
 * Keeps the Local (Scan / OCR) team registry in step with the 555mix catalog.
 *
 * For every 555mix league already present locally, missing 555mix clubs are
 * added and every 555mix Burmese/English spelling is folded into the matching
 * local team's aliases. Standalone 555mix leagues with a real roster (>= 6
 * clubs seen) are appended as new Local leagues. Everything is pure and
 * deterministic so it can run on every 555mix catalog refresh.
 */
import type { LeagueTeamNames } from "./team-names-types.ts";
import {
  mix555LiveLeagueName,
  mix555TeamAliasKey,
  type Mix555CatalogLeague,
  type Mix555CustomAliasMap,
} from "./mix555.ts";
import {
  comparisonSkeleton,
  findMatchingLeague,
  normalizeMyanmarText,
} from "./myanmar-ocr-fix.ts";

const MIN_NEW_LEAGUE_TEAMS = 2;

export interface Mix555SyncStats {
  addedLeagues: number;
  addedTeams: number;
  addedAliases: number;
  addedLeagueAliases: number;
  mergedDuplicateLeagues: number;
  addedTeamNames: Array<{ league: string; name: string }>;
  addedAliasNames: Array<{ league: string; team: string; alias: string }>;
}

export interface LocalRegistrySyncResult {
  leagues: LeagueTeamNames[];
  stats: Mix555SyncStats;
}

function normKey(raw: string): string {
  return normalizeMyanmarText(raw).toLowerCase().replace(/\s+/g, " ").trim();
}

function isAsciiName(raw: string): boolean {
  return /[a-z]/i.test(raw) && !/[\u1000-\u109F]/.test(raw);
}

function teamMatchesAny(
  team: { name: string; aliases: string[] },
  keys: Set<string>,
  skeletons: Set<string>
): boolean {
  for (const value of [team.name, ...team.aliases]) {
    if (!value) continue;
    if (keys.has(normKey(value))) return true;
    const skel = comparisonSkeleton(value);
    if (skel.length >= 2 && skeletons.has(skel)) return true;
  }
  return false;
}

function pushAlias(
  target: { name: string; aliases: string[] },
  league: { teams: Array<{ name: string; aliases: string[] }> },
  candidate: string,
  stats?: Mix555SyncStats,
  leagueName?: string
): boolean {
  const value = normalizeMyanmarText(candidate);
  if (!value) return false;
  const valueKey = normKey(value);
  if (valueKey === normKey(target.name)) return false;
  if (target.aliases.some((a) => normKey(a) === valueKey)) return false;
  // Never create an alias that collides with another club in the same league.
  const collides = league.teams.some(
    (t) =>
      t !== target &&
      [t.name, ...t.aliases].some((v) => normKey(v) === valueKey)
  );
  if (collides) return false;
  target.aliases.push(value);
  if (stats) {
    stats.addedAliases += 1;
    if (leagueName && stats.addedAliasNames.length < 60) {
      stats.addedAliasNames.push({ league: leagueName, team: target.name, alias: value });
    }
  }
  return true;
}

function addLeagueAliasIfUnique(
  group: LeagueTeamNames,
  allLeagues: LeagueTeamNames[],
  candidate: string
): boolean {
  const value = normalizeMyanmarText(candidate);
  if (!value) return false;
  const key = normKey(value);
  if (key === normKey(group.league)) return false;
  if ((group.leagueAliases ?? []).some((a) => normKey(a) === key)) return false;
  if (allLeagues.some((lg) => lg !== group && normKey(lg.league) === key)) return false;
  group.leagueAliases = group.leagueAliases ?? [];
  group.leagueAliases.push(value);
  return true;
}

/**
 * Merges duplicate Local leagues that resolve to the same competition (e.g. a
 * 2-team "Thailand Thai League" override alongside a 16-team "Thai League 1").
 * The larger roster wins as canonical so no clubs or aliases are dropped.
 */
function consolidateLocalLeagues(rawLeagues: LeagueTeamNames[]): {
  leagues: LeagueTeamNames[];
  mergedCount: number;
} {
  const result: LeagueTeamNames[] = [];
  let mergedCount = 0;

  const mergeInto = (target: LeagueTeamNames, source: LeagueTeamNames) => {
    for (const candidate of [source.league, ...(source.leagueAliases ?? [])]) {
      addLeagueAliasIfUnique(target, result, candidate);
    }
    for (const team of source.teams) {
      const keys = new Set<string>();
      const skeletons = new Set<string>();
      for (const value of [team.name, ...team.aliases]) {
        if (!value) continue;
        keys.add(normKey(value));
        const skel = comparisonSkeleton(value);
        if (skel.length >= 2) skeletons.add(skel);
      }
      const existing = target.teams.find((t) => teamMatchesAny(t, keys, skeletons));
      if (existing) {
        pushAlias(existing, target, team.name);
        for (const alias of team.aliases) pushAlias(existing, target, alias);
      } else {
        const cloned = { name: normalizeMyanmarText(team.name) || team.name, aliases: [] as string[] };
        target.teams.push(cloned);
        for (const alias of team.aliases) pushAlias(cloned, target, alias);
      }
    }
  };

  for (const raw of rawLeagues) {
    const incoming: LeagueTeamNames = {
      league: raw.league,
      leagueAliases: [...(raw.leagueAliases ?? [])],
      teams: raw.teams.map((t) => ({ name: t.name, aliases: [...t.aliases] })),
    };
    let match = findMatchingLeague(incoming.league, result);
    if (!match) {
      for (const alias of incoming.leagueAliases ?? []) {
        match = findMatchingLeague(alias, result);
        if (match) break;
      }
    }
    if (!match) {
      result.push(incoming);
      continue;
    }
    mergedCount += 1;
    // Keep whichever side already has more clubs as the canonical header.
    if (incoming.teams.length > match.teams.length) {
      const idx = result.indexOf(match);
      result[idx] = incoming;
      mergeInto(incoming, match);
    } else {
      mergeInto(match, incoming);
    }
  }

  return { leagues: result, mergedCount };
}

function collectCatalogLeagueCandidates(catalogLeague: Mix555CatalogLeague): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (raw: string | undefined) => {
    const value = normalizeMyanmarText(raw ?? "");
    if (!value) return;
    const key = normKey(value);
    if (seen.has(key)) return;
    seen.add(key);
    out.push(value);
  };
  push(catalogLeague.league);
  push(catalogLeague.engName);
  push(mix555LiveLeagueName(catalogLeague.league));
  push(mix555LiveLeagueName(catalogLeague.engName));
  for (const alias of catalogLeague.aliases ?? []) push(alias);
  return out;
}

export function mergeLocalRegistryWithMix555(
  localLeagues: LeagueTeamNames[],
  catalogLeagues: Mix555CatalogLeague[],
  customAliases: Mix555CustomAliasMap = {},
  options: { minNewLeagueTeams?: number } = {}
): LocalRegistrySyncResult {
  const minNewLeagueTeams = Math.max(1, options.minNewLeagueTeams ?? MIN_NEW_LEAGUE_TEAMS);
  const consolidated = consolidateLocalLeagues(localLeagues);
  const leagues = consolidated.leagues;
  const stats: Mix555SyncStats = {
    addedLeagues: 0,
    addedTeams: 0,
    addedAliases: 0,
    addedLeagueAliases: 0,
    mergedDuplicateLeagues: consolidated.mergedCount,
    addedTeamNames: [],
    addedAliasNames: [],
  };
  if (!catalogLeagues || catalogLeagues.length === 0) return { leagues, stats };

  for (const catalogLeague of catalogLeagues) {
    const teams = catalogLeague.teams ?? [];
    if (teams.length === 0) continue;
    const leagueCandidates = collectCatalogLeagueCandidates(catalogLeague);
    let group: LeagueTeamNames | null = null;
    for (const candidate of leagueCandidates) {
      group = findMatchingLeague(candidate, leagues);
      if (group) break;
    }
    if (!group) {
      if (teams.length < minNewLeagueTeams) continue;
      const leagueAliases: string[] = [];
      const leagueKeys = new Set(leagues.map((lg) => normKey(lg.league)));
      const addLeagueAlias = (alias: string) => {
        const value = normalizeMyanmarText(alias);
        if (!value) return;
        const key = normKey(value);
        if (key === normKey(catalogLeague.league) || leagueKeys.has(key)) return;
        if (leagueAliases.some((a) => normKey(a) === key)) return;
        leagueAliases.push(value);
        leagueKeys.add(key);
        stats.addedLeagueAliases += 1;
      };
      for (const candidate of leagueCandidates) addLeagueAlias(candidate);
      group = { league: normalizeMyanmarText(catalogLeague.league), leagueAliases, teams: [] };
      leagues.push(group);
      stats.addedLeagues += 1;
    } else {
      for (const candidate of leagueCandidates) {
        if (addLeagueAliasIfUnique(group, leagues, candidate)) {
          stats.addedLeagueAliases += 1;
        }
      }
    }

    for (const catalogTeam of teams) {
      const keys = new Set<string>();
      const skeletons = new Set<string>();
      for (const value of [catalogTeam.name, catalogTeam.engName, ...(catalogTeam.aliases ?? [])]) {
        if (!value) continue;
        keys.add(normKey(value));
        const skel = comparisonSkeleton(value);
        if (skel.length >= 2) skeletons.add(skel);
      }
      const customList = [
        ...(customAliases[mix555TeamAliasKey(catalogLeague.league, catalogTeam.name, catalogTeam.engName)] ?? []),
        ...(customAliases[mix555TeamAliasKey(catalogLeague.engName || catalogLeague.league, catalogTeam.name, catalogTeam.engName)] ?? []),
      ];
      const existing = group.teams.find((t) => teamMatchesAny(t, keys, skeletons));
      if (existing) {
        pushAlias(existing, group, catalogTeam.name, stats, group.league);
        pushAlias(existing, group, catalogTeam.engName, stats, group.league);
        for (const alias of catalogTeam.aliases ?? []) {
          pushAlias(existing, group, alias, stats, group.league);
        }
        for (const alias of customList) {
          pushAlias(existing, group, alias, stats, group.league);
        }
        continue;
      }
      const canonical = normalizeMyanmarText(catalogTeam.name) || normalizeMyanmarText(catalogTeam.engName);
      if (!canonical) continue;
      const newTeam = { name: canonical, aliases: [] as string[] };
      group.teams.push(newTeam);
      stats.addedTeams += 1;
      if (stats.addedTeamNames.length < 80) {
        stats.addedTeamNames.push({ league: group.league, name: canonical });
      }
      pushAlias(newTeam, group, catalogTeam.engName, stats, group.league);
      for (const alias of catalogTeam.aliases ?? []) {
        pushAlias(newTeam, group, alias, stats, group.league);
      }
      for (const alias of customList) {
        pushAlias(newTeam, group, alias, stats, group.league);
      }
    }
  }

  return { leagues, stats };
}

/** True when a team has an English alias, used by Team Names UI summaries. */
export function teamHasEnglishAlias(team: { aliases: string[] }): boolean {
  return team.aliases.some(isAsciiName);
}
