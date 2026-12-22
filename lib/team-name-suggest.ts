/**
 * Ranking for the team-name suggestion list.
 *
 * Kept out of the component so it can be tested without a DOM. The Scan Result
 * table lets a name be retyped, but nothing there says whether the spelling
 * will resolve: the sheet prints `လီဒ်` while the registry stores `လိဒ်`.
 * Measured on one real 47-row scan, 25 of 51 unrecognised name cells were one
 * step away from a real team, and fixing exactly those lifts usable Comparison
 * rows from 10 to 25 — but only if the right spelling is within reach.
 */
import { comparisonSkeleton, findMatchingLeague, myanmarSimilarity } from "./myanmar-ocr-fix.ts";

export type NameFieldTeam = { name: string; aliases: string[] };
export type NameFieldGroup = { league: string; leagueAliases?: string[]; teams: NameFieldTeam[] };

export type Suggestion = {
  team: NameFieldTeam;
  /** Why this team is offered — decides both order and the badge. */
  via: "exact" | "prefix" | "similar" | "browse";
  score: number;
};

export const MAX_SUGGESTIONS = 6;
/** Below this the list is noise: unrelated clubs share too many glyph pairs. */
export const MIN_SCORE = 0.45;

function normalizeKey(raw: string): string {
  return (raw || "")
    .normalize("NFC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase();
}

/**
 * Membership sets for one scope — a single league group, or the whole registry.
 *
 * The scan table renders one name field per club, so a 47-row sheet mounts 94
 * of them. Every keystroke re-renders all of them, and each one used to walk
 * the entire registry looking for its own spelling: measured at 27 ms per
 * keystroke with the league known and 64 ms when it was not, because an
 * unknown league falls back to all 464 teams. Both numbers grow linearly with
 * the registry, which is the wrong shape for a list that is meant to reach
 * thousands of clubs.
 *
 * Sets answer the same question in constant time, so the cost stops depending
 * on how many teams exist.
 */
type TeamLookup = {
  /** Normalised canonical names and aliases. */
  exact: Set<string>;
  /** `comparisonSkeleton` of the same strings, for near-miss spellings. */
  skeleton: Set<string>;
};

type RegistryLookup = {
  /** Every group combined — the fallback when a row's league is unknown. */
  all: TeamLookup;
  /** One lookup per group object, so a scoped check touches only its league. */
  perGroup: Map<NameFieldGroup, TeamLookup>;
};

function addToLookup(lookup: TeamLookup, team: NameFieldTeam): void {
  const nameKey = normalizeKey(team.name);
  if (nameKey) lookup.exact.add(nameKey);
  const nameSkel = comparisonSkeleton(team.name);
  if (nameSkel.length >= 2) lookup.skeleton.add(nameSkel);
  for (const alias of team.aliases || []) {
    const aliasKey = normalizeKey(alias);
    if (aliasKey) lookup.exact.add(aliasKey);
    const aliasSkel = comparisonSkeleton(alias);
    if (aliasSkel.length >= 2) lookup.skeleton.add(aliasSkel);
  }
}

/**
 * Cached by the identity of the groups array. `App` holds the merged registry in
 * a `useMemo`, so the same array survives every keystroke and the index is built
 * once per registry change instead of once per render.
 */
const lookupCache = new WeakMap<NameFieldGroup[], RegistryLookup>();

function getLookup(groups: NameFieldGroup[]): RegistryLookup {
  const cached = lookupCache.get(groups);
  if (cached) return cached;

  const all: TeamLookup = { exact: new Set(), skeleton: new Set() };
  const perGroup = new Map<NameFieldGroup, TeamLookup>();
  for (const group of groups) {
    const lookup: TeamLookup = { exact: new Set(), skeleton: new Set() };
    for (const team of group.teams) {
      addToLookup(lookup, team);
      addToLookup(all, team);
    }
    perGroup.set(group, lookup);
  }
  const built: RegistryLookup = { all, perGroup };
  lookupCache.set(groups, built);
  return built;
}

/**
 * `findMatchingLeague` is fuzzy (it tolerates a misspelled or abbreviated
 * league header), so it is not something a plain map can replace. Its answer is
 * cached per league label instead: the label of a row does not change while the
 * user is typing a club name.
 */
const leagueCache = new WeakMap<NameFieldGroup[], Map<string, NameFieldGroup | null>>();

function resolveLeagueGroup(groups: NameFieldGroup[], league: string): NameFieldGroup | null {
  let byLabel = leagueCache.get(groups);
  if (!byLabel) {
    byLabel = new Map();
    leagueCache.set(groups, byLabel);
  }
  const key = normalizeKey(league);
  const cached = byLabel.get(key);
  if (cached !== undefined) return cached;
  const found = findMatchingLeague(league, groups) ?? null;
  byLabel.set(key, found);
  return found;
}

/** The teams a row's league limits the search to, or the whole registry. */
function candidateGroups(groups: NameFieldGroup[], league: string): NameFieldGroup[] {
  const scoped = resolveLeagueGroup(groups, league);
  if (scoped) return [scoped];
  // An unknown league header must not silently hide every team.
  return groups;
}

export function rankTeamSuggestions(
  query: string,
  groups: NameFieldGroup[],
  league: string
): Suggestion[] {
  const q = normalizeKey(query);
  const pool = candidateGroups(groups, league);

  // Empty field = browse. The sheet prints short names and the registry stores
  // long ones, so a user with a garbled cell often has nothing to type from —
  // showing the league's own teams is what makes the fix reachable at all.
  if (!q) {
    return pool
      .flatMap((group) => group.teams)
      .slice(0, MAX_SUGGESTIONS)
      .map((team) => ({ team, via: "browse" as const, score: 0 }));
  }

  const cacheKey = `${league}\u0000${q}`;
  const hit = suggestionCache.get(groups)?.get(cacheKey);
  if (hit) return hit;

  const seen = new Set<string>();
  const out: Suggestion[] = [];

  for (const group of pool) {
    for (const team of group.teams) {
      const nameKey = normalizeKey(team.name);
      if (!nameKey || seen.has(nameKey)) continue;

      let via: Suggestion["via"] = "similar";
      let score = 0;

      if (nameKey === q) {
        via = "exact";
        score = 1;
      } else if (nameKey.startsWith(q)) {
        via = "prefix";
        score = 0.95 - Math.min(0.2, (nameKey.length - q.length) * 0.02);
      } else {
        // Sheets print short names ("လီဒ်") while the registry stores the full
        // club name ("လိဒ်စ် ယူနိုက်တက်"), so comparing only the whole string
        // scores a real hit as a miss. Compare against each word of the name
        // too and keep the best.
        const qSkel = comparisonSkeleton(query);
        score = myanmarSimilarity(qSkel, comparisonSkeleton(team.name));
        for (const word of team.name.split(/\s+/)) {
          const wordScore = myanmarSimilarity(qSkel, comparisonSkeleton(word));
          if (wordScore > score) score = wordScore;
        }
        for (const alias of team.aliases || []) {
          const aliasScore = myanmarSimilarity(qSkel, comparisonSkeleton(alias));
          if (aliasScore > score) score = aliasScore;
        }
        if (score < MIN_SCORE) continue;
      }

      seen.add(nameKey);
      out.push({ team, via, score });
    }
  }

  const rank = { exact: 0, prefix: 1, similar: 2, browse: 3 };
  out.sort(
    (a, b) => rank[a.via] - rank[b.via] || b.score - a.score || a.team.name.localeCompare(b.team.name)
  );
  const result = out.slice(0, MAX_SUGGESTIONS);

  // One panel is open at a time, so a small map is enough. Keyed by the groups
  // array identity: a registry edit produces a new array and every stale answer
  // dies with it. Bounded because each keystroke of a search is a new key.
  let store = suggestionCache.get(groups);
  if (!store) {
    store = new Map();
    suggestionCache.set(groups, store);
  }
  if (store.size >= SUGGESTION_CACHE_MAX) store.clear();
  store.set(`${league}\u0000${q}`, result);
  return result;
}

const suggestionCache = new WeakMap<NameFieldGroup[], Map<string, Suggestion[]>>();
const SUGGESTION_CACHE_MAX = 200;

/**
 * Whether a spelling is already one the registry stores for this league.
 * Drives the dot beside the input: known / unknown / empty.
 *
 * Set lookups rather than a walk: this runs once per field per keystroke (94
 * times on a 47-row sheet), so its shape matters more than its readability.
 */
export function resolveNameStatus(
  name: string,
  groups: NameFieldGroup[],
  league: string
): "known" | "unknown" | "empty" {
  const key = normalizeKey(name);
  if (!key) return "empty";

  const registry = getLookup(groups);
  const scopedGroup = resolveLeagueGroup(groups, league);
  const lookup = scopedGroup ? registry.perGroup.get(scopedGroup) ?? registry.all : registry.all;

  if (lookup.exact.has(key)) return "known";
  const skel = comparisonSkeleton(name);
  if (skel.length >= 2 && lookup.skeleton.has(skel)) return "known";
  return "unknown";
}

/**
 * Builds the alias list for saving a scanned spelling against a registry team.
 *
 * `mergeTeamRegistry` replaces an overridden entry outright, so the existing
 * aliases have to be carried forward or a save would silently drop every
 * spelling the group already knew. The team's own canonical name is excluded
 * (it is stored separately), and the canonical word of the saved team is kept,
 * which is the one that teaches the next scan that `လီဒ်` means `လိဒ်စ် ယူနိုက်တက်`.
 */
export function buildAliasSaveInput(
  rawName: string,
  target: { name: string; aliases?: string[] }
): { aliases: string[] } | { error: "same-name" | "empty" } {
  const scanned = (rawName || "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (!scanned) return { error: "empty" };
  if (normalizeKey(scanned) === normalizeKey(target.name)) return { error: "same-name" };

  const seen = new Set<string>([normalizeKey(target.name)]);
  const aliases: string[] = [];
  // The scanned spelling goes first so the registry list reads as "what we
  // learned last", then the spellings it already accepted.
  for (const candidate of [scanned, ...(target.aliases || [])]) {
    const key = normalizeKey(candidate);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    aliases.push(candidate.normalize("NFC").replace(/\s+/g, " ").trim());
  }
  return { aliases };
}
