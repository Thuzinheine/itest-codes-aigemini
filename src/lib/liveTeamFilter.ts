/**
 * Live-score team filters for the odds sheets the user has scanned.
 *
 * Live Scores names clubs in English while the scanned sheets print them in
 * Burmese. A scanned name is expanded through the team-name registry (its
 * Burmese name plus every English alias) before a fixture is compared with it,
 * so "ဘရန့်ဖို့ဒ်" finds "Brentford" and "နယူးကာဆယ်" finds
 * "Newcastle United".
 */
export type LiveTeamFilterId = "all" | "local" | "online" | "compared";

/**
 * Only the parts of the registry this module reads. The browser copy of
 * `LeagueTeamNames` leaves `leagueAliases` optional, so the filter takes a
 * looser shape that both the app and the shared registry types satisfy.
 */
export interface FilterRegistryTeam {
  name?: string;
  aliases?: string[];
}

export interface FilterRegistryLeague {
  league?: string;
  leagueAliases?: string[];
  teams?: FilterRegistryTeam[];
}

export interface LiveTeamFilterSets {
  local: string[];
  online: string[];
  compared: string[];
}

export interface ScannedTeamRow {
  homeTeam?: string;
  awayTeam?: string;
}

export interface FilterableLiveMatch {
  home: { name?: string };
  away: { name?: string };
}

/** Words that never identify a club on their own. */
const CLUB_STOP_WORDS = new Set([
  "fc",
  "afc",
  "cf",
  "sc",
  "csc",
  "sv",
  "bk",
  "if",
  "fk",
  "sk",
  "ac",
  "club",
  "football",
  "the",
  // Country/region qualifiers 555mix and the live feeds put around a club
  // ("Al Arabi(UAE)", "Al Ittifaq BHR", "Al-Nasr(OMA)"). They help a human
  // tell two clubs apart but are not part of the club's playing name.
  "uae",
  "ksa",
  "bhr",
  "oma",
]);

/**
 * `liveNameKey` normalises a string five regex passes deep, and the live link
 * calls it from inside a loop over every fixture for every row. The same club
 * name is normalised thousands of times per keystroke, so the result is cached
 * on identity of the input string: club names are stable string values, and the
 * cache is bounded so a stream of typed characters cannot grow it forever.
 */
const NAME_KEY_CACHE = new Map<string, string>();
const NAME_KEY_CACHE_MAX = 5000;

/** Lower-case comparison key: no zero-width chars, punctuation or extra spaces. */
export function liveNameKey(raw?: string): string {
  const input = String(raw ?? "");
  if (!input) return "";
  const cached = NAME_KEY_CACHE.get(input);
  if (cached !== undefined) return cached;
  const key = input
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[.&'’\-_/,()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (NAME_KEY_CACHE.size >= NAME_KEY_CACHE_MAX) NAME_KEY_CACHE.clear();
  NAME_KEY_CACHE.set(input, key);
  return key;
}

const NAME_TOKENS_CACHE = new Map<string, string[]>();

/** Meaningful words of a club name: FC/AFC and 1–2 letter words dropped. */
export function liveNameTokens(raw?: string): string[] {
  const input = String(raw ?? "");
  const cached = NAME_TOKENS_CACHE.get(input);
  if (cached) return cached;
  const tokens = liveNameKey(input)
    .split(" ")
    .filter((token) => token.length >= 3 && !CLUB_STOP_WORDS.has(token));
  if (NAME_TOKENS_CACHE.size >= NAME_KEY_CACHE_MAX) NAME_TOKENS_CACHE.clear();
  NAME_TOKENS_CACHE.set(input, tokens);
  return tokens;
}

/** Consonant skeleton of a Burmese name (combining marks removed). */
function skeleton(raw?: string): string {
  return liveNameKey(raw)
    .replace(/[\u102B-\u103E\u1036\u1037]/g, "")
    .replace(/\s+/g, "");
}

/** 1 = same skeleton, 0 = nothing in common (Levenshtein on the skeleton). */
function similarity(a: string, b: string): number {
  const x = skeleton(a);
  const y = skeleton(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  const longer = Math.max(x.length, y.length);
  if (Math.min(x.length, y.length) / longer < 0.55) return 0;
  const prev = new Array<number>(y.length + 1);
  const curr = new Array<number>(y.length + 1);
  for (let j = 0; j <= y.length; j += 1) prev[j] = j;
  for (let i = 1; i <= x.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= y.length; j += 1) {
      const cost = x[i - 1] === y[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= y.length; j += 1) prev[j] = curr[j];
  }
  return 1 - prev[y.length] / longer;
}

/**
 * Every spelling of the registry club that owns `raw`: its canonical name and
 * all aliases. Falls back to the closest consonant-skeleton match (>= 0.78 and
 * 0.05 ahead of the runner-up) for a misread scanned name.
 */
const REGISTRY_ENTRIES_CACHE = new WeakMap<FilterRegistryLeague[], Map<string, string[]>>();
const REGISTRY_ENTRIES_CACHE_MAX = 2000;

function registryEntriesFor(raw: string, registry: FilterRegistryLeague[]): string[] {
  const key = liveNameKey(raw);
  if (!key) return [];
  // The Live Scores screen rebuilds its filter sets whenever a scanned row is
  // committed, and this walks every registry club with a DP similarity each
  // time. The answer only depends on the registry and the spelling, so it is
  // kept per registry instance.
  let byName = REGISTRY_ENTRIES_CACHE.get(registry);
  if (!byName) {
    byName = new Map();
    REGISTRY_ENTRIES_CACHE.set(registry, byName);
  }
  const cached = byName.get(key);
  if (cached) return cached;

  let best: string[] = [];
  let bestScore = 0;
  let secondScore = 0;
  for (const group of registry) {
    for (const team of group?.teams ?? []) {
      if (!team || typeof team.name !== "string") continue;
      const names = [
        team.name,
        ...(Array.isArray(team.aliases) ? team.aliases.map(String) : []),
      ].filter(Boolean);
      if (names.some((name) => liveNameKey(name) === key)) {
        if (byName.size >= REGISTRY_ENTRIES_CACHE_MAX) byName.clear();
        byName.set(key, names);
        return names;
      }
      let score = 0;
      for (const name of names) {
        const value = similarity(raw, name);
        if (value > score) score = value;
      }
      if (score > bestScore) {
        secondScore = bestScore;
        bestScore = score;
        best = names;
      } else if (score > secondScore) {
        secondScore = score;
      }
    }
  }
  const result = bestScore >= 0.78 && bestScore - secondScore >= 0.05 ? best : [];
  if (byName.size >= REGISTRY_ENTRIES_CACHE_MAX) byName.clear();
  byName.set(key, result);
  return result;
}

/**
 * Builds the filter keys from the clubs in the local scan, the online scan and
 * the comparison result (or the latest saved comparison). Each key is what the
 * live feed calls the club.
 */
export function buildLiveTeamFilterSets(input: {
  local: ScannedTeamRow[];
  online: ScannedTeamRow[];
  compared: ScannedTeamRow[];
  registry: FilterRegistryLeague[];
}): LiveTeamFilterSets {
  const registry = Array.isArray(input.registry) ? input.registry : [];
  const build = (rows: ScannedTeamRow[]) => {
    const keys = new Set<string>();
    for (const row of Array.isArray(rows) ? rows : []) {
      for (const raw of [row?.homeTeam, row?.awayTeam]) {
        const name = String(raw ?? "").trim();
        if (!name) continue;
        const key = liveNameKey(name);
        if (key) keys.add(key);
        for (const entry of registryEntriesFor(name, registry)) {
          const entryKey = liveNameKey(entry);
          if (entryKey) keys.add(entryKey);
        }
      }
    }
    return [...keys];
  };
  return {
    local: build(input.local),
    online: build(input.online),
    compared: build(input.compared),
  };
}

/** Two equal-length-or-shorter spellings of a transliterated club word. */
function editDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  let previous = Array.from({ length: cols }, (_, i) => i);
  for (let i = 1; i < rows; i += 1) {
    const current = [i];
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
    }
    previous = current;
  }
  return previous[cols - 1];
}

/**
 * Whether two meaningful words name the same club side.
 *
 * Exact equality is the common case. The fallbacks cover two things that
 * happen every week without meaning a different club: Arabic/Asian
 * transliterations differ mostly in vowels ("Dubba" / "Dibba", "Husun" /
 * "Hisn", "Fnjaa" / "Fanja"), and a feed drops or adds one Latin letter
 * ("Al-Qalah" / "Al Qalah" is handled by the key before this runs).
 * The consonant skeleton is only trusted when it has three letters, so tiny
 * names like "Ali" / "Aali" cannot collapse into each other.
 */
const CLUB_WORD_ALIASES: Record<string, string> = {
  utd: "united",
  wed: "wednesday",
};

function clubWordsMatch(a: string, b: string): boolean {
  if (a === b) return true;
  const left = CLUB_WORD_ALIASES[a] ?? a;
  const right = CLUB_WORD_ALIASES[b] ?? b;
  if (left === right) return true;
  if (left.length < 3 || right.length < 3) return false;
  // Feed abbreviations: "Burton" / "Burton Albion", "Sheffield Wed" / "Wednesday".
  if (left.startsWith(right) || right.startsWith(left)) return true;
  const skeletonA = left.replace(/[aeiouy]/g, "");
  const skeletonB = right.replace(/[aeiouy]/g, "");
  if (skeletonA.length >= 3 && skeletonA === skeletonB) return true;
  const longest = Math.max(left.length, right.length);
  if (Math.min(left.length, right.length) >= 4 && 1 - editDistance(left, right) / longest >= 0.78) {
    return true;
  }
  return false;
}

/**
 * Every word of the shorter name must occur in the longer one, allowing a
 * transliterated variant for each word. A one-word name still has to match the
 * whole meaningful part of the longer name, never just one of several words.
 */
function clubTokensMatch(shorter: string[], longer: string[]): boolean {
  if (shorter.length === 0 || longer.length === 0) return false;
  if (shorter.length > longer.length) return false;
  return shorter.every((token) => longer.some((candidate) => clubWordsMatch(token, candidate)));
}

/** True when `teamName` is one of the clubs named by `keys`. */
export function liveTeamMatchesKeys(
  teamName: string | undefined,
  keys: string[] | Set<string>
): boolean {
  const key = liveNameKey(teamName);
  if (!key) return false;
  const set = keys instanceof Set ? keys : new Set(keys);
  if (set.size === 0) return false;
  if (set.has(key)) return true;
  const compact = key.replace(/\s+/g, "");
  if (compact.length >= 3 && compact.length <= 5) {
    for (const candidate of set) {
      const words = liveNameKey(candidate).split(" ").filter(Boolean);
      if (words.length >= 2 && words.map((word) => word[0]).join("") === compact) {
        return true;
      }
    }
  }
  const tokens = liveNameTokens(teamName);
  if (tokens.length === 0) return false;
  for (const candidate of set) {
    const candidateTokens = liveNameTokens(candidate);
    if (candidateTokens.length === 0) continue;
    const [shorter, longer] =
      tokens.length <= candidateTokens.length ? [tokens, candidateTokens] : [candidateTokens, tokens];
    // "Leeds" finds "Leeds United"; a 1–2 letter word is already dropped by
    // `liveNameTokens`, so the remaining words are distinctive enough to check.
    if (clubTokensMatch(shorter, longer)) return true;
  }
  return false;
}

export function liveMatchMatchesFilter(
  match: FilterableLiveMatch,
  keys: string[] | Set<string>
): boolean {
  return (
    liveTeamMatchesKeys(match?.home?.name, keys) || liveTeamMatchesKeys(match?.away?.name, keys)
  );
}

export function countLiveMatchesForFilter(
  matches: FilterableLiveMatch[],
  keys: string[] | Set<string>
): number {
  let count = 0;
  for (const match of Array.isArray(matches) ? matches : []) {
    if (liveMatchMatchesFilter(match, keys)) count += 1;
  }
  return count;
}
