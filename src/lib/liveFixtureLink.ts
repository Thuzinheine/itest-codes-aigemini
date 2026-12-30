/**
 * Links a scanned odds row to its live fixture.
 *
 * The scanned sheet prints Burmese short names ("ဘရိုက်တန်", "အာဆင်နယ်") while
 * the live feed prints English club names ("Brighton & Hove Albion", "Arsenal").
 * The only bridge between the two is the team-name registry, which already
 * stores both spellings, so a row is linked through the registry rather than by
 * guessing from the Burmese text.
 *
 * The feed also carries youth, women's and reserve sides under very similar
 * names — "Brentford U18", "Brighton W", "Hoffenheim II" — and those sit on the
 * same day as the senior fixture. Without an explicit filter, "Brentford" would
 * happily link to "Brentford U18 4-1 Crystal Palace U18", so the reserve and
 * women's sides are rejected before any name comparison runs.
 */
import { liveNameKey, liveNameTokens, liveTeamMatchesKeys } from "./liveTeamFilter";
import { myanmarSimilarity } from "../../lib/myanmar-ocr-fix.ts";

export interface ScannedFixtureLike {
  league?: string;
  leagueEn?: string;
  homeTeam?: string;
  homeTeamEn?: string;
  awayTeam?: string;
  awayTeamEn?: string;
  startTime?: string;
  /** Sheet clock, e.g. "9:30" or "9:30 PM". */
  time?: string;
}

export interface LiveTeamLike {
  name: string;
  score: number | null;
}

export interface LiveFixtureLike {
  id: string;
  leagueId: string;
  status: string;
  statusLabel: string;
  minute: number | null;
  kickoff: string | null;
  home: LiveTeamLike;
  away: LiveTeamLike;
}

export interface LiveLeagueLike {
  id: string;
  name: string;
  country?: string;
}

export interface ScannedLeagueLike {
  league: string;
  leagueAliases?: string[];
  teams: Array<{ name: string; aliases?: string[] }>;
}

/**
 * A live fixture matched to one scanned row. `confidence` says how the pair was
 * established, so the UI can stay quiet when the link is only probable.
 */
export interface LiveFixtureHit<T extends LiveFixtureLike = LiveFixtureLike> {
  fixture: T;
  confidence: "exact" | "alias" | "guess";
}

/**
 * Names that mean "not the senior side". Checked as whole words so a club whose
 * real name ends in a single letter is not accidentally dropped.
 */
const NON_SENIOR_PATTERNS: RegExp[] = [
  /\bU-?\d{2}\b/i, // U18, U-21
  /\bU\d{2}\b/i,
  /\bwomen\b/i,
  /\bwomens\b/i,
  /\bacademy\b/i,
  /\breserves?\b/i,
  /\byouth\b/i,
  /\bprimavera\b/i,
  /\bjuvenil\b/i,
  /\bfemenino\b/i,
  /\bfeminine\b/i,
  /\bfrauen\b/i,
  /\bwomen's\b/i,
  /\sW$/i, // the feed's own shorthand for a women's side
  /\sII$/i, // reserve side
  /\sB$/i, // reserve side
];

/** True when the feed entry is a youth, women's or reserve side. */
export function isNonSeniorFixture(fixture: LiveFixtureLike): boolean {
  for (const name of [fixture?.home?.name, fixture?.away?.name]) {
    const value = String(name ?? "").trim();
    if (!value) continue;
    if (NON_SENIOR_PATTERNS.some((pattern) => pattern.test(value))) return true;
  }
  return false;
}

const AGE_GROUP_PATTERN = /\bU-?(\d{2})\b/i;
const WOMEN_PATTERN = /\b(women|womens|women's|ladies|femenino|feminine|frauen|femininas|femminile|damer)\b|\sW$|\(W\)|\bW[\s-]+League\b/i;
const RESERVE_PATTERN = /\b(academy|reserves?|youth|primavera|juvenil)\b|\sII$/i;
const BURMESE_WOMEN_PATTERN = /အမျိုးသမီး/;
const BURMESE_RESERVE_PATTERN = /အရန်|လူငယ်/;
const BURMESE_AGE_PATTERN = /ယူ\s*-?\s*([0-9၀-၉]{2})/;

function burmeseDigitsToAscii(raw: string): string {
  return raw.replace(/[၀-၉]/g, (ch) => String(ch.charCodeAt(0) - 0x1040));
}

/** The age group a club name / competition carries, e.g. "u21", or "" for senior. */
function ageGroupOfText(value: string | undefined): string {
  const text = String(value ?? "");
  const match = AGE_GROUP_PATTERN.exec(text);
  if (match) return `u${match[1]}`;
  const mmMatch = BURMESE_AGE_PATTERN.exec(text);
  if (mmMatch) return `u${burmeseDigitsToAscii(mmMatch[1])}`;
  return "";
}

/** Strict category key so senior, youth, women's and reserve sides never cross-match. */
function categoryOfTexts(texts: Array<string | undefined>): string {
  let age = "";
  let women = false;
  let reserve = false;
  for (const raw of texts) {
    const text = String(raw ?? "").trim();
    if (!text) continue;
    if (!age) age = ageGroupOfText(text);
    if (WOMEN_PATTERN.test(text) || BURMESE_WOMEN_PATTERN.test(text)) women = true;
    const strippedAge = text.replace(/\bU-?\d{2}\b/gi, " ");
    if (RESERVE_PATTERN.test(strippedAge) || BURMESE_RESERVE_PATTERN.test(strippedAge)) reserve = true;
  }
  const parts: string[] = [];
  if (age) parts.push(age);
  if (women) parts.push("w");
  if (reserve && !age) parts.push("r");
  return parts.join("|");
}

function fixtureCategory(fixture: LiveFixtureLike, league?: LiveLeagueLike): string {
  const clubCat = categoryOfTexts([fixture?.home?.name, fixture?.away?.name]);
  if (clubCat) return clubCat;
  // Never invent an age-group marker from the league name alone (matches existing U23 safety rule).
  if (league && (WOMEN_PATTERN.test(league.name) || BURMESE_WOMEN_PATTERN.test(league.name))) {
    return "w";
  }
  return "";
}

function rowCategory(
  row: ScannedFixtureLike,
  home: TeamNameIndex,
  away: TeamNameIndex
): string {
  return categoryOfTexts([
    row.homeTeam,
    row.awayTeam,
    row.homeTeamEn,
    row.awayTeamEn,
    row.league,
    row.leagueEn,
    ...home.english,
    ...away.english,
    home.league,
    away.league,
  ]);
}

/** Parse ISO kickoff timestamp to epoch ms, or NaN if missing/invalid. */
function parseKickoffMs(raw: string | null | undefined): number {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return NaN;
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : NaN;
}

/**
 * A row's kick-off as minutes since midnight in Myanmar time, where the sheet
 * and the 555mix feed both print it. Local rows only carry a 12-hour clock
 * without AM/PM ("9:30", "2:15"), so hours 6–11 are read as evening; rows with
 * a full timestamp use the absolute time instead.
 */
function parseExplicitClockPeriod(raw: string): "AM" | "PM" | null {
  const s = String(raw ?? "").trim();
  if (/\bPM\b/i.test(s) || /(?:ညနေ|နေ့လည်|နေ့လယ်|ည)/.test(s)) return "PM";
  if (/\bAM\b/i.test(s) || /(?:မနက်|နံနက်)/.test(s)) return "AM";
  return null;
}

function rowClockMinutes(row: ScannedFixtureLike): number | null {
  const startMs = parseKickoffMs(row.startTime);
  if (Number.isFinite(startMs)) {
    const myanmar = new Date(startMs + 6.5 * 60 * 60_000);
    return myanmar.getUTCHours() * 60 + myanmar.getUTCMinutes();
  }
  const rawTime = String(row.time ?? "").trim();
  const match = /^(\d{1,2}):(\d{2})/.exec(rawTime);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isFinite(hour) || !Number.isFinite(minute) || minute > 59 || hour > 23) return null;
  const period = parseExplicitClockPeriod(rawTime);
  if (period === "AM") {
    if (hour === 12) hour = 0;
  } else if (period === "PM") {
    if (hour !== 12) hour += 12;
  } else if (hour >= 6 && hour < 12) {
    hour += 12;
  }
  return hour * 60 + minute;
}

const TIME_ANCHOR_WINDOW_MS = 90 * 60_000;
const SWAP_ANCHOR_WINDOW_MS = 3 * 60 * 60_000;
const UPCOMING_FUTURE_MS = 2 * 60 * 60_000;

/** Registry spelling → every name the live feed might use for that club. */
export interface TeamNameIndex {
  /** Registry canonical name, e.g. "ဘရိုက်တန်". */
  burmese: string;
  /** English names the feed may print, e.g. "Brighton & Hove Albion". */
  english: string[];
  /**
   * Every non-Latin spelling the registry stores for the club. Used only to
   * measure how close an unreadable sheet cell sits to a known club; the Latin
   * spellings are what the feed is matched against.
   */
  spellings: string[];
  /** Registry league, e.g. "England Premier League". */
  league: string;
  /**
   * True when two different registry clubs claim the same spelling — usually
   * short forms such as "ယူနိုက်တက်". Such an entry can still link by name, but
   * its league may not be used to refuse a fixture, because nobody can say
   * which of the two clubs the sheet meant.
   */
  ambiguous?: boolean;
}

/**
 * Builds a lookup from any spelling the registry knows (Burmese or English) to
 * the club's English names, which is what the live feed answers with.
 */
export function buildLiveTeamNameIndex(
  registry: ScannedLeagueLike[]
): Map<string, TeamNameIndex> {
  // The app rebuilds this index on every keystroke because the scanned list is
  // part of the memo's dependencies, while the registry itself almost never
  // changes. Keying the result on the registry array's identity turns that into
  // a lookup, and the registry is replaced wholesale when the user teaches a new
  // spelling, so a stale cache cannot outlive its input.
  const shared = Array.isArray(registry) ? registry : [];
  const cached = TEAM_NAME_INDEX_CACHE.get(shared);
  if (cached) return cached;

  const index = new Map<string, TeamNameIndex>();
  for (const group of shared) {
    for (const team of group?.teams ?? []) {
      const name = String(team?.name ?? "").trim();
      if (!name) continue;
      const aliases = Array.isArray(team?.aliases) ? team.aliases.map(String) : [];
      const english = [name, ...aliases].filter((value) => /[a-z]/i.test(value));
      if (english.length === 0) continue;
      const spellings = [name, ...aliases].filter((value) => value && !/[a-z]/i.test(value));
      const entry: TeamNameIndex = {
        burmese: name,
        english,
        spellings,
        league: String(group?.league ?? ""),
      };
      for (const spelling of [name, ...aliases]) {
        const key = liveNameKey(spelling);
        if (!key) continue;
        // First writer wins: the registry is ordered best-first, and a later
        // duplicate spelling must not steal a club from its correct owner. The
        // loser is recorded as ambiguity rather than dropped, so a shared short
        // name can never be used as proof of a league.
        const held = index.get(key);
        if (held) {
          held.ambiguous = true;
          entry.ambiguous = true;
          continue;
        }
        index.set(key, entry);
      }
    }
  }
  TEAM_NAME_INDEX_CACHE.set(shared, index);
  return index;
}

const TEAM_NAME_INDEX_CACHE = new WeakMap<ScannedLeagueLike[], Map<string, TeamNameIndex>>();

/**
 * Competition names spell a division two ways — "First Division" and
 * "1st Division", "Second" and "2" — so both are folded to the same digit
 * before anything is compared.
 */
const ORDINAL_TOKENS: Record<string, string> = {
  first: "1",
  "1st": "1",
  second: "2",
  "2nd": "2",
  third: "3",
  "3rd": "3",
  fourth: "4",
  "4th": "4",
  // League-name equivalences between the two feeds: Wales is listed as
  // "JD Cymru Premier" by LiveScore and "Welsh Premier League" by 555mix.
  welsh: "wales",
  cymru: "league",
};

/** Common aliases that name the same league qualifier. */
const LEAGUE_QUALIFIER_ALIASES: Record<string, string> = {
  w: "women",
  womens: "women",
  woman: "women",
  ladies: "women",
  girls: "women",
};

/** Sponsor prefixes that are not part of a competition's identity. */
const LEAGUE_SPONSOR_TOKENS = new Set(["jd"]);

/**
 * League signature the feed and the registry share. The feed splits a
 * competition into `country` + `name` ("England" + "Premier League") while the
 * registry writes one string ("England Premier League"), so both sides are
 * keyed as country-then-competition.
 */
function leagueSignature(text?: string): string {
  const tokens = liveNameKey(String(text ?? "").replace(/\b(and|&)\b/gi, " "))
    .split(" ")
    .filter((token) => token && !LEAGUE_SPONSOR_TOKENS.has(token))
    .map((token) => ORDINAL_TOKENS[token] ?? token)
    .map((token) => LEAGUE_QUALIFIER_ALIASES[token] ?? token);
  // "A-League" is a brand prefix; keeping "a" makes "A-League Women" and
  // "W-League" look different after W->women normalization.
  const filtered = tokens.includes("league") ? tokens.filter((token) => token !== "a") : tokens;
  return filtered.join(" ");
}

function liveLeagueSignature(league?: LiveLeagueLike): string {
  if (!league) return "";
  const country = String(league.country ?? "").trim();
  const name = String(league.name ?? "").trim();
  // Some competitions already carry their country in the name — the feed
  // labels the Turkish cup "Turkiye / Turkiye Cup: Qualification". Repeating
  // the country in the signature stopped it matching the same competition
  // written once ("Turkiye Cup: Qualification"), so it is folded away.
  const countryKey = liveNameKey(country);
  const combined =
    countryKey && liveNameKey(name).startsWith(`${countryKey} `)
      ? name
      : `${country} ${name}`;
  return leagueSignature(combined);
}

/** The division numbers a signature carries, e.g. "germany bundesliga 2" → "2". */
function divisionTokens(signature: string): string {
  return signature
    .split(" ")
    .filter((token) => /^\d+$/.test(token))
    .sort()
    .join(",");
}

/**
 * Whether two competition signatures name the same competition.
 *
 * The registry and the feed are written by different people, so the same league
 * arrives with a different spacing ("LaLiga 2" / "La Liga 2"), a different word
 * order ("2. Bundesliga" / "Bundesliga 2") or a different country spelling
 * ("Turkiye" / "Turkey"). Equality therefore means "recognisably one league",
 * not "identical string".
 *
 * A division number, however, is binding: "La Liga" and "La Liga 2" are two
 * competitions, and no amount of string similarity may merge them.
 */
export function leaguesLikelySame(a?: string, b?: string): boolean {
  const left = leagueSignature(a);
  const right = leagueSignature(b);
  if (!left || !right) return false;
  if (left === right) return true;

  // The link asks this once per fixture per row, and the two signatures are the
  // same handful of competitions every time, so the answers are cached.
  const cacheKey = left < right ? `${left}\u0000${right}` : `${right}\u0000${left}`;
  const cached = LEAGUE_SAME_CACHE.get(cacheKey);
  if (cached !== undefined) return cached;
  const verdict = leaguesLikelySameUncached(left, right);
  if (LEAGUE_SAME_CACHE.size >= LEAGUE_SAME_CACHE_MAX) LEAGUE_SAME_CACHE.clear();
  LEAGUE_SAME_CACHE.set(cacheKey, verdict);
  return verdict;
}

const LEAGUE_SAME_CACHE = new Map<string, boolean>();
const LEAGUE_SAME_CACHE_MAX = 20000;

function leaguesLikelySameUncached(left: string, right: string): boolean {
  if (left.replace(/ /g, "") === right.replace(/ /g, "")) return true;
  const sorted = (value: string) => value.split(" ").sort().join(" ");
  if (sorted(left) === sorted(right)) return true;
  if (leaguesConflict(left, right)) return false;
  if (nameSimilarity(left, right) >= 0.82) return true;
  // One side sometimes prefixes the country as an adjective as well: the
  // registry files "Belgium Pro League" while the feed says "Belgian Pro
  // League". A single extra word may only be forgiven when that word is a
  // nationality, because any other extra word ("North", "Women", "Play-off")
  // marks a different competition.
  return differsByOneDemonym(left, right);
}

/** Nationality adjectives that merely repeat a competition's country. */
const DEMONYMS = new Set([
  "albanian", "algerian", "american", "argentine", "argentinian", "australian",
  "austrian", "azerbaijani", "belgian", "bosnian", "brazilian", "bulgarian",
  "chinese", "croatian", "cypriot", "czech", "danish", "dutch", "egyptian",
  "english", "estonian", "finnish", "french", "german", "greek", "hungarian",
  "icelandic", "indian", "indonesian", "iranian", "irish", "israeli", "italian",
  "japanese", "korean", "latvian", "lithuanian", "mexican", "moldovan",
  "moroccan", "nigerian", "norwegian", "polish", "portuguese", "romanian",
  "russian", "scottish", "serbian", "slovak", "slovenian", "spanish", "swedish",
  "swiss", "tunisian", "turkish", "ukrainian", "uruguayan", "welsh",
]);

function differsByOneDemonym(left: string, right: string): boolean {
  const a = left.split(" ");
  const b = right.split(" ");
  if (Math.abs(a.length - b.length) !== 1) return false;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  const extra = long.filter((token) => !short.includes(token));
  return extra.length === 1 && DEMONYMS.has(extra[0]);
}

/**
 * Competition-kind words, folded to one class each so that "Lig" / "Ligue" /
 * "League" are the same kind while a cup and a league never merge.
 */
const KIND_CLASSES: Record<string, string> = {
  cup: "cup",
  cups: "cup",
  copa: "cup",
  coupe: "cup",
  pokal: "cup",
  taca: "cup",
  trophy: "cup",
  shield: "cup",
  league: "league",
  ligue: "league",
  liga: "league",
  lig: "league",
  serie: "league",
  championship: "championship",
  premier: "premier",
};

/** Words that scope a competition to part of a country or to one stage. */
const COMPETITION_QUALIFIERS = new Set([
  "north", "south", "east", "west", "central", "northern", "southern",
  "eastern", "western", "ladies", "women", "womens", "girls", "youth",
  "reserve", "reserves", "junior", "juniors",
]);

/**
 * Directional scopes ("AFC Champions League Elite: West") are sometimes
 * omitted by one feed while still naming the same competition. Two *different*
 * directions still conflict, and every other qualifier (women/youth/reserve)
 * remains strictly binding.
 */
const DIRECTIONAL_QUALIFIERS = new Set([
  "north", "south", "east", "west", "central", "northern", "southern",
  "eastern", "western",
]);

function kindClasses(signature: string): Set<string> {
  const out = new Set<string>();
  for (const token of signature.split(" ")) {
    const exact = KIND_CLASSES[token];
    if (exact) {
      out.add(exact);
      continue;
    }
    // Feeds glue the kind onto the country ("Spain LaLiga", "CopaDelRey"
    // styles), so a long kind word inside a longer token still counts.
    for (const [word, kind] of Object.entries(KIND_CLASSES)) {
      if (word.length >= 4 && token.includes(word)) out.add(kind);
    }
  }
  return out;
}

/**
 * Whether two competition names cannot possibly be the same competition.
 *
 * `leaguesLikelySame` answers "are these recognisably one league"; this answers
 * the stricter question a *veto* needs. The registry and the feed write the same
 * competition in unrelated ways — "Israel Cup" / "Israel State Cup",
 * "V.League 1" / "Vietnam V-League", "Algerian Ligue Professionnelle 1" /
 * "Algeria Ligue 1" — and vetoing those on wording alone threw away fixtures
 * whose two clubs both matched exactly. So only a structural difference vetoes:
 * a different division number, a senior side against a women's/youth/reserve
 * side, a directional qualifier, or a different kind of competition.
 */
export function leaguesConflict(a?: string, b?: string): boolean {
  const left = leagueSignature(a);
  const right = leagueSignature(b);
  if (!left || !right) return false;
  if (left === right) return false;
  const leftDivision = divisionTokens(left);
  const rightDivision = divisionTokens(right);
  if (leftDivision !== rightDivision) {
    // A lone "1" is how the top tier is written in some countries ("V.League 1",
    // "Ligue 1"), and the live feeds often drop it ("V-League"). Only that exact
    // shape is forgiven: "La Liga" against "La Liga 2" is still two divisions,
    // because the number that differs there is not the top tier's.
    const loneTopTier =
      (leftDivision === "" && rightDivision === "1") ||
      (leftDivision === "1" && rightDivision === "");
    if (!loneTopTier) return true;
  }

  const aTokens = new Set(left.split(" ").filter(Boolean));
  const bTokens = new Set(right.split(" ").filter(Boolean));

  // "North" / "Women's" / "Reserve" on only one side marks another competition.
  for (const token of COMPETITION_QUALIFIERS) {
    if (DIRECTIONAL_QUALIFIERS.has(token)) continue;
    if (aTokens.has(token) !== bTokens.has(token)) return true;
  }
  // A direction present on both sides must be the same one; a lone side
  // omitting "West"/"East" is wording, not a different competition.
  const aDirs = Array.from(DIRECTIONAL_QUALIFIERS).filter((token) => aTokens.has(token));
  const bDirs = Array.from(DIRECTIONAL_QUALIFIERS).filter((token) => bTokens.has(token));
  if (
    aDirs.length > 0 &&
    bDirs.length > 0 &&
    (aDirs.length !== bDirs.length || aDirs.some((token) => !bTokens.has(token)))
  ) {
    return true;
  }

  // A cup is never a league, and a championship is never a premier division.
  const aKinds = kindClasses(left);
  const bKinds = kindClasses(right);
  for (const kind of aKinds) if (!bKinds.has(kind)) return true;
  for (const kind of bKinds) if (!aKinds.has(kind)) return true;
  return false;
}

/**
 * How close two competition names are, 0 to 1.
 *
 * OCR does not usually lose a league completely: it swaps a syllable and keeps
 * the shape ("အော်တလံ စီးရီးအေ" for "အီတလီ စီးရီးအေ", "စင်နီ လာလီဂါ" for
 * "စပိန် လာလီဂါ"). Comparing the two words-as-written catches that, where an
 * exact string compare throws the fixture away.
 */
function nameSimilarity(a: string, b: string): number {
  const left = liveNameKey(a);
  const right = liveNameKey(b);
  if (!left || !right) return 0;
  if (left === right) return 1;
  const distance = editDistance(left, right);
  const longest = Math.max(left.length, right.length);
  return longest === 0 ? 0 : Math.max(0, 1 - distance / longest);
}

/** Plain Levenshtein over code units; league names are short, so this is cheap. */
function editDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  let previous = Array.from({ length: cols }, (_, i) => i);
  for (let i = 1; i < rows; i++) {
    const current = [i];
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
    }
    previous = current;
  }
  return previous[cols - 1];
}

/**
 * A row's league as the feed would write it.
 *
 * An exact registry alias is an exact answer. When OCR only grazed a syllable
 * ("စင်နီ လာလီဂါ" for "စပိန် လာလီဂါ") the closest known spelling is offered,
 * but only as a hint: a guessed league ranks two fixtures and never vetoes one,
 * because "စပိန် လာလီ - 2" is one syllable from the first division as well.
 */
export function resolveRowLeague(
  rowLeague: string | undefined,
  leagueIndex: Map<string, string>
): { signature: string; confident: boolean } {
  const raw = String(rowLeague ?? "").trim();
  if (!raw) return { signature: "", confident: false };

  const key = liveNameKey(raw);
  const exact = leagueIndex.get(key);
  if (exact) return { signature: exact, confident: true };

  // Compare against every spelling the registry stores — including the Burmese
  // ones — so a grazed syllable still lands on the right competition. Comparing
  // against the English signatures alone would fail across scripts.
  //
  // A trailing division number is decisive: the sheet's "စပိန် လာလီ - 2" is
  // one syllable from the first division but the "2" makes it La Liga 2, and a
  // hint that names the wrong division is worse than no hint at all.
  const wantedDivision = divisionTokens(liveNameKey(raw));
  let bestSignature = "";
  let bestScore = 0;
  for (const [spelling, signature] of leagueIndex) {
    if (!signature) continue;
    if (wantedDivision && divisionTokens(spelling) !== wantedDivision) continue;
    const score = nameSimilarity(key, spelling);
    if (score > bestScore) {
      bestScore = score;
      bestSignature = signature;
    }
  }
  if (bestSignature && bestScore >= 0.7) return { signature: bestSignature, confident: false };

  return { signature: leagueSignature(raw), confident: false };
}

/**
 * The sheet names a competition in Burmese ("အီတလီ စီးရီးအေ") while the feed
 * answers in English ("Italy" + "Serie A"). The registry already holds both, so
 * every alias — including the English league name — is mapped back to one
 * English signature before the two sides are compared.
 */
export function buildLiveLeagueIndex(registry: ScannedLeagueLike[]): Map<string, string> {
  const shared = Array.isArray(registry) ? registry : [];
  const cached = LEAGUE_INDEX_CACHE.get(shared);
  if (cached) return cached;

  const index = new Map<string, string>();
  for (const group of shared) {
    const canonical = String(group?.league ?? "").trim();
    if (!canonical) continue;
    const signature = leagueSignature(canonical);
    for (const spelling of [canonical, ...(group?.leagueAliases ?? [])]) {
      const key = liveNameKey(String(spelling ?? ""));
      if (key && !index.has(key)) index.set(key, signature);
    }
  }
  LEAGUE_INDEX_CACHE.set(shared, index);
  return index;
}

const LEAGUE_INDEX_CACHE = new WeakMap<ScannedLeagueLike[], Map<string, string>>();

/**
 * Ranks how well one live name matches a club's known spellings.
 * 3 = the feed prints a registry spelling exactly, 2 = only some words match,
 * 0 = unrelated.
 */
function nameScore(liveName: string | undefined, names: string[]): number {
  if (!liveName || names.length === 0) return 0;
  const key = liveNameKey(liveName);
  if (!key) return 0;
  if (names.some((name) => liveNameKey(name) === key)) return 3;
  if (liveTeamMatchesKeys(liveName, names)) return 2;
  return 0;
}

/**
 * One day's fixtures, prepared once so a row no longer has to look at all of
 * them.
 *
 * The link runs on every keystroke while a name is being edited, and the three
 * passes below used to walk the whole day for each row: `liveLeagueSignature`
 * and `liveNameKey` were re-derived per fixture per row, and every fixture was
 * name-compared even when the league alone ruled it out. On a 500-fixture
 * matchday that is 1500 string normalisations per row before any comparison
 * happens. Here each fixture is normalised once and bucketed by its clubs'
 * names and by its competition, so a row only visits fixtures that can still
 * qualify.
 */
interface FixtureIndex<T extends LiveFixtureLike> {
  /** Fixtures of the day, non-senior sides already removed. */
  senior: T[];
  /** Fixture → its clubs' name keys, tokens and competition signature. */
  meta: Map<T, FixtureMeta>;
  /** Normalised full name → fixtures whose home or away club carries that key. */
  byKey: Map<string, T[]>;
  /** First meaningful word of a club name → fixtures, for the case where the
   *  feed prints a shorter name than the registry ("Brighton" vs "Brighton &
   *  Hove Albion"). */
  byFirstToken: Map<string, T[]>;
  /** Any meaningful word of a club name → fixtures, for the opposite case. */
  byToken: Map<string, T[]>;
  /** Competition signature → fixtures in that competition. */
  byLeagueKey: Map<string, T[]>;
  /** The distinct competition signatures of the day, so a fuzzy league match
   *  costs a handful of comparisons instead of one per fixture. */
  leagueKeys: string[];
}

interface FixtureMeta {
  leagueKey: string;
  ageGroup: string;
  kickoffMs: number;
}

const FIXTURE_INDEX_CACHE = new WeakMap<object, { leagues: unknown; index: unknown }>();

const CLUB_TOKEN_ABBREVIATIONS: Record<string, string> = {
  utd: "united",
  wed: "wednesday",
};

function dedupeTokensMatch(a: string, b: string): boolean {
  if (a === b) return true;
  const left = CLUB_TOKEN_ABBREVIATIONS[a] ?? a;
  const right = CLUB_TOKEN_ABBREVIATIONS[b] ?? b;
  if (left === right) return true;
  return left.length >= 3 && right.length >= 3 && (left.startsWith(right) || right.startsWith(left));
}

/**
 * Whether two feed spellings name the same club.
 *
 * LiveScore and Flashscore fill the same day, and they abbreviate clubs
 * differently ("Sheffield United" / "Sheffield Utd", "Sheffield Wednesday" /
 * "Sheffield Wed"). Without this the same real fixture appears twice and the
 * linker reports the row as ambiguous instead of showing the score.
 */
function sameClubForDedupe(a: string | undefined, b: string | undefined): boolean {
  const left = String(a ?? "");
  const right = String(b ?? "");
  if (!left || !right) return false;
  if (liveNameKey(left) === liveNameKey(right)) return true;
  if (liveTeamMatchesKeys(left, [right])) return true;
  if (nameSimilarity(left, right) >= 0.8) return true;
  const lt = liveNameTokens(left);
  const rt = liveNameTokens(right);
  if (lt.length === 0 || rt.length === 0) return false;
  if (lt.length === rt.length) {
    const used = new Set<number>();
    for (const token of lt) {
      let found = false;
      for (let i = 0; i < rt.length; i += 1) {
        if (used.has(i)) continue;
        if (!dedupeTokensMatch(token, rt[i])) continue;
        used.add(i);
        found = true;
        break;
      }
      if (!found) return false;
    }
    return true;
  }
  // Shorter feed name against a fuller one: "West Brom" / "West Bromwich Albion".
  const [shorter, longer] = lt.length < rt.length ? [lt, rt] : [rt, lt];
  return shorter.every((token) => longer.some((candidate) => dedupeTokensMatch(token, candidate)));
}

const DEDUPE_KICKOFF_WINDOW_MS = 15 * 60_000;

function fixturesShareWord(a: string | undefined, b: string | undefined): boolean {
  const left = new Set(liveNameTokens(a));
  if (left.size === 0) return false;
  for (const token of liveNameTokens(b)) {
    if (left.has(token)) return true;
  }
  return false;
}

function pushTo<T>(map: Map<string, T[]>, key: string, value: T): void {
  if (!key) return;
  const bucket = map.get(key);
  if (bucket) bucket.push(value);
  else map.set(key, [value]);
}

function buildFixtureIndex<T extends LiveFixtureLike>(
  fixtures: T[],
  leagues: LiveLeagueLike[]
): FixtureIndex<T> {
  const shared = Array.isArray(fixtures) ? fixtures : [];
  const leagueList = Array.isArray(leagues) ? leagues : [];
  const cached = FIXTURE_INDEX_CACHE.get(shared);
  if (cached && cached.leagues === leagueList) return cached.index as FixtureIndex<T>;

  const leagueById = new Map<string, LiveLeagueLike>();
  for (const league of leagueList) leagueById.set(league.id, league);

  // Keep every fixture tagged with its strict category (senior/U19/U21/U23/W/R)
  // so matching categories link cleanly while senior rows never cross-match.
  // The two upstream feeds can both carry the same match with slightly different
  // spellings, so the first copy (LiveScore) is kept and later duplicates are
  // dropped before scoring.
  const senior: T[] = [];
  const meta = new Map<T, FixtureMeta>();
  const byKey = new Map<string, T[]>();
  const byFirstToken = new Map<string, T[]>();
  const byToken = new Map<string, T[]>();
  const byLeagueKey = new Map<string, T[]>();
  const accepted: Array<{ fixture: T; meta: FixtureMeta }> = [];

  // When two feeds list the same match, keep the fuller spelling ("Standard
  // Liege v Union St.Gilloise" over "St. Liege v Royale Union SG") by visiting
  // longer club names first. Stable sort keeps the original order on ties.
  const nameWeight = (fixture: T): number =>
    liveNameKey(fixture.home?.name).length + liveNameKey(fixture.away?.name).length;
  const ordered = [...shared].sort((a, b) => nameWeight(b) - nameWeight(a));

  for (const fixture of ordered) {
    const league = leagueById.get(fixture.leagueId);
    const leagueKey = liveLeagueSignature(league);
    const fixtureMeta: FixtureMeta = {
      leagueKey,
      ageGroup: fixtureCategory(fixture, league),
      kickoffMs: parseKickoffMs(fixture.kickoff),
    };
    const duplicate = accepted.some(({ fixture: other, meta: otherMeta }) => {
      if (otherMeta.leagueKey !== leagueKey || otherMeta.ageGroup !== fixtureMeta.ageGroup) {
        return false;
      }
      if (
        Number.isFinite(fixtureMeta.kickoffMs) &&
        Number.isFinite(otherMeta.kickoffMs) &&
        Math.abs(fixtureMeta.kickoffMs - otherMeta.kickoffMs) > DEDUPE_KICKOFF_WINDOW_MS
      ) {
        return false;
      }
      // An exact repeat (same two spellings) is how tests and rare feeds
      // represent two equally likely fixtures; keep it for the ambiguity check.
      // Cross-feed duplicates spell at least one club differently.
      const homeExact = liveNameKey(fixture.home?.name) === liveNameKey(other.home?.name);
      const awayExact = liveNameKey(fixture.away?.name) === liveNameKey(other.away?.name);
      if (homeExact && awayExact) return false;
      // One identical club plus a shared word for the other club in the same
      // competition at the same kick-off is the same match under two spellings
      // ("MAT Tetouan" / "Moghreb Tetouan" both against "FAR Rabat").
      if (homeExact || awayExact) {
        return homeExact
          ? fixturesShareWord(fixture.away?.name, other.away?.name)
          : fixturesShareWord(fixture.home?.name, other.home?.name);
      }
      const direct =
        sameClubForDedupe(fixture.home?.name, other.home?.name) &&
        sameClubForDedupe(fixture.away?.name, other.away?.name);
      const swapped =
        sameClubForDedupe(fixture.home?.name, other.away?.name) &&
        sameClubForDedupe(fixture.away?.name, other.home?.name);
      return direct || swapped;
    });
    if (duplicate) continue;
    accepted.push({ fixture, meta: fixtureMeta });
    senior.push(fixture);
    meta.set(fixture, fixtureMeta);
    pushTo(byLeagueKey, leagueKey, fixture);

    for (const side of [fixture.home?.name, fixture.away?.name]) {
      const name = String(side ?? "");
      if (!name) continue;
      pushTo(byKey, liveNameKey(name), fixture);
      const tokens = liveNameTokens(name);
      if (tokens.length === 0) continue;
      pushTo(byFirstToken, tokens[0], fixture);
      for (const token of tokens) pushTo(byToken, token, fixture);
    }
  }

  const index: FixtureIndex<T> = {
    senior,
    meta,
    byKey,
    byFirstToken,
    byToken,
    byLeagueKey,
    leagueKeys: Array.from(byLeagueKey.keys()),
  };
  FIXTURE_INDEX_CACHE.set(shared, { leagues: leagueList, index });
  return index;
}

/**
 * Every fixture that could still match one side of a row.
 *
 * `nameScore` credits a club either by its exact normalised name or by a word
 * match in either direction, so the candidates are the union of three postings:
 * the whole-name bucket, the bucket of the rarest word the registry spelling
 * insists on (the feed name must contain all of them), and the buckets of every
 * word in the spelling (for when the feed prints a shorter name). On a typical
 * matchday that leaves a handful of fixtures out of hundreds.
 */
function candidateFixturesFor<T extends LiveFixtureLike>(
  index: FixtureIndex<T>,
  names: string[]
): Set<T> {
  const out = new Set<T>();
  for (const raw of names) {
    const name = String(raw ?? "");
    if (!name) continue;
    const key = liveNameKey(name);
    for (const fixture of index.byKey.get(key) ?? []) out.add(fixture);

    const tokens = liveNameTokens(name);
    if (tokens.length === 0) continue;
    // A word-level match requires every word of the shorter name to appear in
    // the longer one, and words shorter than four letters never count, so a
    // spelling that carries one cannot match by words at all.
    const usable = tokens.filter((token) => token.length >= 4);
    if (usable.length === tokens.length) {
      let rarest: T[] | undefined;
      for (const token of usable) {
        const bucket = index.byToken.get(token);
        if (!bucket) continue;
        if (!rarest || bucket.length < rarest.length) rarest = bucket;
      }
      for (const fixture of rarest ?? []) out.add(fixture);
    }
    for (const token of tokens) {
      for (const fixture of index.byFirstToken.get(token) ?? []) out.add(fixture);
    }
  }
  return out;
}

/**
 * Fixtures whose competition the row can plausibly belong to.
 *
 * `leaguesLikelySame` forgives spelling, word order and demonyms, so the row's
 * signature is compared against the day's distinct competitions — a few dozen —
 * rather than against every fixture. Empty when neither signature names a
 * competition the day contains.
 */
function fixturesInLeagues<T extends LiveFixtureLike>(
  index: FixtureIndex<T>,
  signatures: string[]
): T[] {
  const wanted = signatures.filter(Boolean);
  if (wanted.length === 0) return [];
  const out: T[] = [];
  const seen = new Set<T>();
  for (const leagueKey of index.leagueKeys) {
    if (!wanted.some((signature) => leaguesLikelySame(signature, leagueKey))) continue;
    for (const fixture of index.byLeagueKey.get(leagueKey) ?? []) {
      if (seen.has(fixture)) continue;
      seen.add(fixture);
      out.push(fixture);
    }
  }
  return out;
}

export interface LinkOptions<T extends LiveFixtureLike> {
  rows: ScannedFixtureLike[];
  registry: ScannedLeagueLike[];
  /** Fixtures of the day the reader is looking at, already normalised. */
  fixtures: T[];
  /** Leagues of those fixtures, so a country can be checked. */
  leagues?: LiveLeagueLike[];
  /**
   * Optional bilingual rows (the 555mix tab) that already carry English club
   * names. Used only to rescue `registry` rows whose own English fields are
   * blank: a same-clock companion with clearly similar club names lends its
   * English spelling for the match, leaving the displayed row untouched.
   */
  companions?: ScannedFixtureLike[];
}

export interface LinkResult<T extends LiveFixtureLike = LiveFixtureLike> {
  /** Scanned row index → the live fixture that belongs to it. */
  hits: Map<number, LiveFixtureHit<T>>;
  /** Scanned row indices whose clubs are not in the registry at all. */
  unresolved: number[];
  /**
   * Why a row was left without a score, so a dash can explain itself:
   * `registry` = a club name the registry does not know yet,
   * `no-fixture` = both clubs known but no senior fixture carried them today,
   * `ambiguous` = the feed offered more than one equally good pairing,
   * `duplicate` = the row prints the same club on both sides, which no fixture
   * can be, so the sheet has to be corrected before a score can be shown.
   */
  reasons: Map<number, "registry" | "no-fixture" | "ambiguous" | "duplicate">;
  /** Optional finer reason for `no-fixture` rows so the UI can explain honestly. */
  reasonMeta?: Map<number, "upcoming" | "non-senior" | "missing">;
  /** Rows whose home/away matched via kickoff-time anchoring (not exact alias). */
  timeMatched?: Set<number>;
  /** Rows rescued by borrowing a bilingual companion's English club names. */
  bridged?: Map<number, { homeTeamEn: string; awayTeamEn: string }>;
}

/**
 * Pairs every scanned row with at most one live fixture.
 *
 * A pair is only accepted when both clubs match and the league agrees, either
 * because the row's own spelling already equals the feed's league or because
 * the registry knows that competition's English name. When two fixtures score
 * the same the row is left unlinked rather than guessed — a wrong score next to
 * the right odds is worse than no score at all.
 */
export function linkScannedFixtures<T extends LiveFixtureLike>(
  options: LinkOptions<T>
): LinkResult<T> {
  const { rows, registry, fixtures } = options;
  const leagueIndex = buildLiveLeagueIndex(registry);

  const nameIndex = buildLiveTeamNameIndex(registry);
  const fixtureIndex = buildFixtureIndex(
    Array.isArray(fixtures) ? fixtures : [],
    options.leagues ?? []
  );
  const senior = fixtureIndex.senior;

  /**
   * The row's league is resolved once per distinct spelling, not once per row:
   * `resolveRowLeague` falls back to comparing against every registry spelling,
   * which on a misread league is the most expensive part of a keystroke.
   */
  const rowLeagueCache = new Map<string, ReturnType<typeof resolveRowLeague>>();
  const resolveLeagueOnce = (raw?: string) => {
    const key = String(raw ?? "").trim();
    const cached = rowLeagueCache.get(key);
    if (cached) return cached;
    const resolved = resolveRowLeague(raw, leagueIndex);
    rowLeagueCache.set(key, resolved);
    return resolved;
  };

  const resolveSide = (burmese?: string, english?: string): TeamNameIndex | undefined => {
    const byPrimary = nameIndex.get(liveNameKey(burmese));
    const en = String(english ?? "").trim();
    const byEn = en ? nameIndex.get(liveNameKey(en)) : undefined;
    if (byPrimary && byEn && byPrimary !== byEn) {
      // The sheet's Burmese cell and its English companion point at two
      // different registry clubs (e.g. an OCR misread "Wrexham" written against
      // a Burmese name the registry knows as West Ham). Keep both sets of
      // spellings and let the fixture decide which club was meant, instead of
      // throwing the row away because the Burmese lookup won first.
      return {
        burmese: byPrimary.burmese || en,
        english: Array.from(new Set([...byPrimary.english, ...byEn.english])),
        spellings: Array.from(new Set([...byPrimary.spellings, ...byEn.spellings])),
        league: byPrimary.league === byEn.league ? byPrimary.league : "",
        ambiguous: true,
      };
    }
    if (byPrimary) {
      if (!en || !liveNameKey(en)) return byPrimary;
      const extraKey = liveNameKey(en);
      if (byPrimary.english.some((name) => liveNameKey(name) === extraKey)) return byPrimary;
      // The companion English name is not in the registry (or resolves to no
      // entry) but the fixture may still print it verbatim. Keep both.
      return {
        ...byPrimary,
        english: [...byPrimary.english, en],
        ambiguous: true,
      };
    }
    if (byEn) return byEn;
    if (!en) return undefined;
    // Synthetic entry from a bilingual feed (e.g. 555mix API `engName`).
    // Keep `league` empty so a minor wording mismatch between feeds never
    // vetoes an exact English club pairing.
    return {
      burmese: String(burmese ?? en).trim() || en,
      english: [en],
      spellings: burmese ? [burmese] : [],
      league: "",
    };
  };

  const resolveRowLeagueBest = (row: ScannedFixtureLike) => {
    const primary = resolveLeagueOnce(row.league);
    if (primary.confident || !row.leagueEn) return primary;
    const secondary = resolveLeagueOnce(row.leagueEn);
    if (secondary.confident) return secondary;
    if (secondary.signature && !primary.signature) return secondary;
    return primary;
  };

  const hits = new Map<number, LiveFixtureHit<T>>();
  const unresolved: number[] = [];
  const reasons: Map<number, "registry" | "no-fixture" | "ambiguous" | "duplicate"> = new Map();

  rows.forEach((row, index) => {
    const home = resolveSide(row.homeTeam, row.homeTeamEn);
    const away = resolveSide(row.awayTeam, row.awayTeamEn);
    if (!home || !away) {
      unresolved.push(index);
      reasons.set(index, "registry");
      return;
    }
    // One club cannot play itself. A row that prints the same name twice is a
    // misread of one of the two cells, and saying so is more useful than
    // claiming the feed has no such fixture.
    if (!home.ambiguous && home === away) {
      unresolved.push(index);
      reasons.set(index, "duplicate");
      return;
    }
    // The sheet's league, translated to the feed's English signature. A registry
    // alias is trusted outright. An OCR-grazed spelling is pulled back to the
    // nearest known competition but is never allowed to veto, because
    // "အော်တလံ စီးရီးအေ" (Italy) looks nothing like its true name to a string
    // compare while the two clubs are unambiguous. A guess also earns no bonus:
    // it must not be the reason a near-tie is decided in favour of one fixture.
    const resolved = resolveRowLeagueBest(row);
    const rowLeague = resolved.signature;
    const rowAge = rowCategory(row, home, away);
    const rowKickoffMs = parseKickoffMs(row.startTime);
    const printedHomeKeys = [row.homeTeamEn, row.homeTeam]
      .map((value) => liveNameKey(String(value ?? "")))
      .filter(Boolean);
    const printedAwayKeys = [row.awayTeamEn, row.awayTeam]
      .map((value) => liveNameKey(String(value ?? "")))
      .filter(Boolean);

    let best: { fixture: T; score: number } | null = null;
    let runnerUp = 0;

    const candidateSet = candidateFixturesFor(fixtureIndex, home.english);
    if (candidateSet.size === 0) {
      for (const fixture of candidateFixturesFor(fixtureIndex, away.english)) candidateSet.add(fixture);
    }
    const candidates = candidateSet.size > 0 ? Array.from(candidateSet) : senior;

    for (const fixture of candidates) {
      const meta = fixtureIndex.meta.get(fixture);
      if ((meta?.ageGroup ?? "") !== rowAge) continue;
      let homeScore = nameScore(fixture.home?.name, home.english);
      let awayScore = nameScore(fixture.away?.name, away.english);
      // Allow swapped home/away only when kickoff timestamps agree (neutral venue / cup).
      const withinSwapWindow =
        Number.isFinite(rowKickoffMs) &&
        Number.isFinite(meta?.kickoffMs ?? NaN) &&
        Math.abs(rowKickoffMs - (meta?.kickoffMs ?? 0)) <= SWAP_ANCHOR_WINDOW_MS;
      if ((!homeScore || !awayScore) && withinSwapWindow) {
        const revHome = nameScore(fixture.away?.name, home.english);
        const revAway = nameScore(fixture.home?.name, away.english);
        if (revHome && revAway) {
          homeScore = revHome;
          awayScore = revAway;
        }
      }
      if (!homeScore || !awayScore) continue;

      const leagueKey = meta?.leagueKey ?? "";
      const leagueAgrees =
        resolved.confident && !!rowLeague && !!leagueKey && leaguesLikelySame(rowLeague, leagueKey);
      const sameRegistryLeague =
        !!home.league &&
        !!away.league &&
        home.league === away.league &&
        !home.ambiguous &&
        !away.ambiguous;
      const registryDisagrees =
        sameRegistryLeague && !!leagueKey && leaguesConflict(home.league, leagueKey);
      if (registryDisagrees) continue;

      const kickoffBonus =
        Number.isFinite(rowKickoffMs) &&
        Number.isFinite(meta?.kickoffMs ?? NaN) &&
        Math.abs(rowKickoffMs - (meta?.kickoffMs ?? 0)) <= TIME_ANCHOR_WINDOW_MS
          ? 2
          : 0;
      // When two feeds list the same fixture under different club spellings and
      // both map to registry aliases (e.g. "AVS Futebol SAD" / "AFS"), the
      // spelling the row itself prints is the better match, not a tie.
      const printedBonus =
        (printedHomeKeys.includes(liveNameKey(fixture.home?.name)) ? 2 : 0) +
        (printedAwayKeys.includes(liveNameKey(fixture.away?.name)) ? 2 : 0);
      const score =
        homeScore * 10 + awayScore * 10 + (leagueAgrees ? 5 : 0) + kickoffBonus + printedBonus;
      if (!best || score > best.score) {
        runnerUp = best ? best.score : 0;
        best = { fixture, score };
      } else if (score > runnerUp) {
        runnerUp = sumSafe(runnerUp, score);
      }
    }

    if (!best) {
      reasons.set(index, "no-fixture");
      return;
    }
    if (best.score <= runnerUp) {
      reasons.set(index, "ambiguous");
      return;
    }

    const fixture = best.fixture;
    const exact =
      liveNameKey(fixture.home.name) === liveNameKey(home.english[0]) &&
      liveNameKey(fixture.away.name) === liveNameKey(away.english[0]);
    hits.set(index, { fixture, confidence: exact ? "exact" : "alias" });
  });

  /**
   * Second pass for the rows the exact pass could not place.
   *
   * OCR usually mangles one club of a pair, not both, and a club plays at most
   * once per competition per matchday. So when one side is known exactly and the
   * competition lists exactly one fixture containing that club, the opponent is
   * determined by the calendar rather than by a letter-by-letter match: the sheet
   * says "မန်စီးတီး v ဟူးစ်တီး" and the feed's only Manchester City match that
   * day is "Manchester City 2-1 Hull City", so the right-hand club can only be
   * Hull City.
   *
   * The rule refuses everything else. Two candidate fixtures, or a competition
   * the row cannot be pinned to, still end in a dash: a wrongly paired score is
   * worse than no score, and this pass must never become a plausible-looking
   * guess.
   */
  rows.forEach((row, index) => {
    if (reasons.get(index) !== "registry") return;
    const home = resolveSide(row.homeTeam, row.homeTeamEn);
    const away = resolveSide(row.awayTeam, row.awayTeamEn);
    // Both unknown means nothing to anchor on, and both known means the exact
    // pass already had its chance.
    if (!!home === !!away) return;

    const known = home ?? away;
    if (!known) return;
    const rowLeague = resolveRowLeagueBest(row).signature;
    const rowAge = rowCategory(row, home ?? known, away ?? known);
    /**
     * The anchor only has to *contain* the known club, so only the fixtures
     * carrying one of its registry spellings can qualify — the day's other
     * fixtures cannot be this row's match. The score still runs, because a
     * token-level match is not an exact one.
     */
    const anchored = candidateFixturesFor<T>(fixtureIndex, known.english);

    const candidates: T[] = [];
    for (const fixture of anchored) {
      const meta = fixtureIndex.meta.get(fixture);
      if ((meta?.ageGroup ?? "") !== rowAge) continue;
      const leagueKey = meta?.leagueKey ?? "";
      const sameRow = leaguesLikelySame(rowLeague, leagueKey);
      const sameClub = leaguesLikelySame(known.league, leagueKey);
      // Wording differences are forgiven: this pass anchors on one club and lets
      // the calendar name the opponent, so a competition written differently by
      // the registry ("Israel Cup" / "State Cup") must not hide the only fixture
      // that club plays that day.
      const merelyDifferent =
        !leaguesConflict(rowLeague, leagueKey) && !leaguesConflict(known.league, leagueKey);
      if (!sameRow && !sameClub && !merelyDifferent) continue;
      const side = home ? fixture.home?.name : fixture.away?.name;
      // Exact or partial token credit both count here: the anchor only has to be
      // recognisable, because the uniqueness of the fixture does the real work.
      if (nameScore(side, known.english) >= 2) candidates.push(fixture);
    }
    if (candidates.length !== 1) return;

    hits.set(index, { fixture: candidates[0], confidence: "guess" });
    reasons.delete(index);
    const at = unresolved.indexOf(index);
    if (at >= 0) unresolved.splice(at, 1);
  });

  /**
   * Third pass for the rows where *both* clubs were misread.
   *
   * The anchor pass needs one club to be correct, and the exact pass needs both,
   * so a row such as "ဘရွတ်တိုင်တီး v ကားဘက်" (Bristol City v Cardiff City) fell
   * through both even though both clubs exist in the registry and the sheet's
   * competition lists exactly one fixture that fits both spellings.
   *
   * A wrong score is worse than a dash, so the bar is deliberately high and
   * every condition below must hold:
   *   • both clubs of the candidate fixture are in the registry (so similarity
   *     is being measured against a real club, not against an empty set);
   *   • when the registry files both clubs in one league, the fixture must sit in
   *     that same competition — a pair that the registry places elsewhere can
   *     never be the sheet's match;
   *   • each side is at least recognizable on its own — one good side can never
   *     drag an unrelated opponent in — and the two together clear a floor;
   *   • the pair beats the runner-up by a clear margin, and the plain fixture
   *     must not already be claimed by another row.
   *
   * An exact spelling on either side is treated as a fact: when the sheet says a
   * club the registry knows verbatim, a candidate that swaps in a different club
   * is rejected outright. That is what keeps "အယ်ဗာကာ v ကာဆာ" — where "အယ်ဗာ
   * ကာ" is exactly Alverca — from being reported as Arouca v Casa Pia just
   * because two vowels happen to line up.
   */
  const PAIR_MIN_SIDE = 0.35;
  const PAIR_MIN_SUM = 0.85;
  const PAIR_MIN_MARGIN = 0.3;

  const englishIndex = new Map<string, TeamNameIndex>();
  for (const entry of nameIndex.values()) {
    for (const name of entry.english) {
      const key = liveNameKey(name);
      if (key && !englishIndex.has(key)) englishIndex.set(key, entry);
    }
  }
  const claimed = new Set<string>(Array.from(hits.values()).map((hit) => hit.fixture.id));
  const closest = (raw: string | undefined, club: TeamNameIndex): number => {
    const value = String(raw ?? "").trim();
    if (!value || club.spellings.length === 0) return 0;
    let best = 0;
    for (const spelling of club.spellings) {
      const score = myanmarSimilarity(value, spelling);
      if (score > best) best = score;
    }
    return best;
  };

  rows.forEach((row, rowIndex) => {
    if (reasons.get(rowIndex) !== "registry") return;
    // A row that prints the same club twice is a misread, not a fixture.
    if (liveNameKey(row.homeTeam) === liveNameKey(row.awayTeam)) return;
    const rowLeague = resolveLeagueOnce(row.league).signature;
    if (!rowLeague) return;

    const anchorHome = nameIndex.get(liveNameKey(row.homeTeam));
    const anchorAway = nameIndex.get(liveNameKey(row.awayTeam));
    const emptyTeam: TeamNameIndex = {
      burmese: "",
      english: [],
      spellings: [],
      league: "",
    };
    const rowAge = rowCategory(row, anchorHome ?? emptyTeam, anchorAway ?? emptyTeam);

    let best: { fixture: T; sum: number } | null = null;
    let runnerUp = 0;

    // Only the row's own competition can qualify — the condition below used to
    // reject every other fixture one by one, so the pool is gathered once.
    for (const fixture of fixturesInLeagues<T>(fixtureIndex, [rowLeague])) {
      if (claimed.has(fixture.id)) continue;
      const meta = fixtureIndex.meta.get(fixture);
      const leagueKey = meta?.leagueKey ?? "";
      if (!leagueKey) continue;
      if ((meta?.ageGroup ?? "") !== rowAge) continue;

      const homeClub = englishIndex.get(liveNameKey(fixture.home?.name));
      const awayClub = englishIndex.get(liveNameKey(fixture.away?.name));
      if (!homeClub || !awayClub) continue;
      if (anchorHome && homeClub !== anchorHome) continue;
      if (anchorAway && awayClub !== anchorAway) continue;

      // The registry already knows which competition these two clubs share.
      // When it names one for both, a fixture from another division is a
      // different match between names that merely look similar — but a mere
      // wording difference ("Algerian Ligue Professionnelle 1" / "Algeria Ligue
      // 1") is not, so only a structural conflict refuses the pair here.
      if (
        homeClub.league &&
        homeClub.league === awayClub.league &&
        !homeClub.ambiguous &&
        !awayClub.ambiguous &&
        leaguesConflict(homeClub.league, leagueKey)
      ) {
        continue;
      }

      const homeScore = closest(row.homeTeam, homeClub);
      const awayScore = closest(row.awayTeam, awayClub);
      if (homeScore < PAIR_MIN_SIDE || awayScore < PAIR_MIN_SIDE) continue;

      const sum = homeScore + awayScore;
      if (sum < PAIR_MIN_SUM) continue;
      if (!best || sum > best.sum) {
        runnerUp = best ? best.sum : 0;
        best = { fixture, sum };
      } else if (sum > runnerUp) {
        runnerUp = sum;
      }
    }

    if (!best || best.sum - runnerUp < PAIR_MIN_MARGIN) return;

    hits.set(rowIndex, { fixture: best.fixture, confidence: "guess" });
    claimed.add(best.fixture.id);
    reasons.delete(rowIndex);
    const at = unresolved.indexOf(rowIndex);
    if (at >= 0) unresolved.splice(at, 1);
  });

  /**
   * Fourth pass (kickoff-time anchored) for bilingual feeds like 555mix whose
   * English club name differs slightly from LiveScore / Flashscore.
   *
   * Because both feeds carry exact UTC kick-off timestamps, matching within
   * ±90 minutes with the same category (senior/U21/Women/etc.) and a non-
   * conflicting competition safely resolves minor spelling gaps ("Al-Hilal" vs
   * "Al Hilal SFC", "Man Utd" vs "Manchester United", neutral-venue swaps)
   * without risking wrong-match pairings.
   */
  const timeMatched = new Set<number>();
  const englishSideSim = (feedName: string | undefined, names: string[]): number => {
    const clean = String(feedName ?? "").trim();
    if (!clean) return 0;
    let best = 0;
    for (const candidate of names) {
      const s = nameSimilarity(clean, candidate);
      if (s > best) best = s;
    }
    return best;
  };

  rows.forEach((row, index) => {
    const reason = reasons.get(index);
    if (reason !== "no-fixture" && reason !== "registry") return;
    const rowKickoffMs = parseKickoffMs(row.startTime);
    if (!Number.isFinite(rowKickoffMs)) return;

    const home = resolveSide(row.homeTeam, row.homeTeamEn);
    const away = resolveSide(row.awayTeam, row.awayTeamEn);
    const homeNames = home?.english ?? (row.homeTeamEn ? [row.homeTeamEn] : []);
    const awayNames = away?.english ?? (row.awayTeamEn ? [row.awayTeamEn] : []);
    if (homeNames.length === 0 && awayNames.length === 0) return;

    const emptyTeam: TeamNameIndex = { burmese: "", english: [], spellings: [], league: "" };
    const rowAge = rowCategory(row, home ?? emptyTeam, away ?? emptyTeam);
    const resolved = resolveRowLeagueBest(row);
    const rowLeague = resolved.signature;

    let best: { fixture: T; total: number } | null = null;
    let runnerUp = 0;

    for (const fixture of senior) {
      if (claimed.has(fixture.id)) continue;
      const meta = fixtureIndex.meta.get(fixture);
      if (!meta || meta.ageGroup !== rowAge) continue;
      if (!Number.isFinite(meta.kickoffMs)) continue;
      if (Math.abs(rowKickoffMs - meta.kickoffMs) > TIME_ANCHOR_WINDOW_MS) continue;

      const leagueKey = meta.leagueKey;
      const sameRegistryLeague =
        !!home?.league &&
        !!away?.league &&
        home.league === away.league &&
        !home.ambiguous &&
        !away.ambiguous;
      if (sameRegistryLeague && leagueKey && leaguesConflict(home!.league, leagueKey)) {
        continue;
      }
      if (resolved.confident && rowLeague && leagueKey && leaguesConflict(rowLeague, leagueKey)) {
        continue;
      }

      const hSim = englishSideSim(fixture.home?.name, homeNames);
      const aSim = englishSideSim(fixture.away?.name, awayNames);
      const hTok = nameScore(fixture.home?.name, homeNames);
      const aTok = nameScore(fixture.away?.name, awayNames);
      const normStrong =
        (hTok >= 2 || hSim >= 0.85) && (aTok >= 1 || aSim >= 0.45)
          ? true
          : (aTok >= 2 || aSim >= 0.85) && (hTok >= 1 || hSim >= 0.45);
      const normBothSoft = hSim >= 0.52 && aSim >= 0.52 && hSim + aSim >= 1.35;

      const rHSim = englishSideSim(fixture.away?.name, homeNames);
      const rASim = englishSideSim(fixture.home?.name, awayNames);
      const rHTok = nameScore(fixture.away?.name, homeNames);
      const rATok = nameScore(fixture.home?.name, awayNames);
      const revStrong =
        (rHTok >= 2 || rHSim >= 0.85) && (rATok >= 1 || rASim >= 0.45)
          ? true
          : (rATok >= 2 || rASim >= 0.85) && (rHTok >= 1 || rHSim >= 0.45);
      const revBothSoft = rHSim >= 0.52 && rASim >= 0.52 && rHSim + rASim >= 1.35;

      // A shared distinctive word on both sides plus an agreeing league and
      // the exact same kick-off is enough for old/abbreviated feed names
      // ("Maghrib Association Tetouan" / "MAT Tetouan", "FAR Forces Armee
      // Royales" / "FAR Rabat"). Never when the kick-offs differ, so a team
      // playing at another time can never be grabbed by this rule.
      const sameKickoff =
        Number.isFinite(rowKickoffMs) &&
        Number.isFinite(meta.kickoffMs) &&
        Math.abs(rowKickoffMs - meta.kickoffMs) <= 5 * 60_000;
      const sharesToken = (feedName: string | undefined, names: string[]): boolean => {
        const feedTokens = new Set(liveNameTokens(feedName));
        if (feedTokens.size === 0) return false;
        for (const name of names) {
          for (const token of liveNameTokens(name)) {
            if (feedTokens.has(token)) return true;
          }
        }
        return false;
      };
      const tokenAnchor =
        sameKickoff &&
        resolved.confident &&
        !!rowLeague &&
        !!leagueKey &&
        leaguesLikelySame(rowLeague, leagueKey) &&
        sharesToken(fixture.home?.name, homeNames) &&
        sharesToken(fixture.away?.name, awayNames);
      const reverseTokenAnchor =
        sameKickoff &&
        resolved.confident &&
        !!rowLeague &&
        !!leagueKey &&
        leaguesLikelySame(rowLeague, leagueKey) &&
        sharesToken(fixture.away?.name, homeNames) &&
        sharesToken(fixture.home?.name, awayNames);

      const leagueAgreesForAnchor =
        sameKickoff &&
        resolved.confident &&
        !!rowLeague &&
        !!leagueKey &&
        leaguesLikelySame(rowLeague, leagueKey);
      // One unequivocal club at the exact kick-off in the same competition is
      // enough when the other feed prints a renamed/placeholder opponent
      // ("LaLouviere v Red Star Waasland" vs "Raal La Louviere v SK Beveren").
      const oneSideAnchor =
        leagueAgreesForAnchor &&
        (hTok >= 2 || hSim >= 0.85 || aTok >= 2 || aSim >= 0.85);
      const reverseOneSideAnchor =
        leagueAgreesForAnchor &&
        (rHTok >= 2 || rHSim >= 0.85 || rATok >= 2 || rASim >= 0.85);

      const normalOk = normStrong || normBothSoft || tokenAnchor || oneSideAnchor;
      const revOk = revStrong || revBothSoft || reverseTokenAnchor || reverseOneSideAnchor;
      if (!normalOk && !revOk) continue;

      const leagueBonus =
        resolved.confident && rowLeague && leagueKey && leaguesLikelySame(rowLeague, leagueKey)
          ? 0.25
          : 0;
      const normalScore = normalOk
        ? hSim + aSim + (hTok + aTok) * 0.1 + leagueBonus + (tokenAnchor ? 0.5 : 0)
        : 0;
      const revScore = revOk
        ? rHSim + rASim + (rHTok + rATok) * 0.1 + leagueBonus + (reverseTokenAnchor ? 0.5 : 0)
        : 0;
      const total = Math.max(normalScore, revScore);

      if (!best || total > best.total) {
        runnerUp = best ? best.total : 0;
        best = { fixture, total };
      } else if (total > runnerUp) {
        runnerUp = total;
      }
    }

    if (!best || best.total - runnerUp < 0.15) return;

    hits.set(index, { fixture: best.fixture, confidence: "guess" });
    claimed.add(best.fixture.id);
    timeMatched.add(index);
    reasons.delete(index);
    const at = unresolved.indexOf(index);
    if (at >= 0) unresolved.splice(at, 1);
  });

  /**
   * Fifth pass: borrow English names from a bilingual same-clock companion.
   *
   * A Local row is sometimes read without its English club names ("3န်ဒ်ဒီး"
   * stays blank while the 555mix tab already prints "Dundee FC" for the very
   * same 9:30 fixture). When both sides of a same-clock 555mix row are clearly
   * similar to the Local pair — or one side matches and the competition agrees
   * — its English spelling is used for linking only. The Local row itself is
   * never rewritten.
   */
  const companions = Array.isArray(options.companions) ? options.companions : [];
  const bridged = new Map<number, { homeTeamEn: string; awayTeamEn: string }>();
  if (companions.length > 0) {
    const companionMeta = companions
      .map((row) => ({
        row,
        clock: rowClockMinutes(row),
      }))
      .filter((entry) => entry.clock !== null) as Array<{ row: ScannedFixtureLike; clock: number }>;
    const COMPANION_CLOCK_TOLERANCE_MIN = 30;

    rows.forEach((row, index) => {
      const currentReason = reasons.get(index);
      const missingEnglish =
        !String(row.homeTeamEn ?? "").trim() || !String(row.awayTeamEn ?? "").trim();
      // Registry failures are the usual case. A no-fixture row can also be
      // rescued when the companion carries a better canonical English spelling.
      if (currentReason !== "registry" && currentReason !== "no-fixture") {
        return;
      }
      const clock = rowClockMinutes(row);
      const rowHasExplicitPeriod =
        Number.isFinite(parseKickoffMs(row.startTime)) ||
        parseExplicitClockPeriod(String(row.time ?? "")) !== null;
      const rowResolved = resolveRowLeagueBest(row);
      let best: { row: ScannedFixtureLike; total: number; sameClock: boolean } | null = null;
      let runnerUp = 0;

      for (const entry of companionMeta) {
        const rawDiff = clock === null ? 999 : Math.abs(entry.clock - clock);
        const dayWrapDiff = clock === null ? 999 : Math.min(rawDiff, 1440 - rawDiff);
        // Local sheets often print "12:30" (meaning 00:30) or "5:30" without
        // AM/PM, so allow a 12-hour flip when the Local row has no explicit period.
        const clockDiff =
          clock === null
            ? 999
            : rowHasExplicitPeriod
            ? dayWrapDiff
            : Math.min(dayWrapDiff, Math.abs(rawDiff - 720), Math.abs(1440 - rawDiff - 720));
        const withinClockWindow = clock !== null && clockDiff <= COMPANION_CLOCK_TOLERANCE_MIN;
        if (clock !== null && !withinClockWindow) continue;
        const sameClock = clock !== null && clockDiff === 0;
        const companion = entry.row;
        const homeSim = Math.max(
          myanmarSimilarity(String(row.homeTeam ?? ""), String(companion.homeTeam ?? "")),
          row.homeTeamEn && companion.homeTeamEn
            ? nameSimilarity(row.homeTeamEn, companion.homeTeamEn)
            : 0
        );
        const awaySim = Math.max(
          myanmarSimilarity(String(row.awayTeam ?? ""), String(companion.awayTeam ?? "")),
          row.awayTeamEn && companion.awayTeamEn
            ? nameSimilarity(row.awayTeamEn, companion.awayTeamEn)
            : 0
        );
        const companionResolved = resolveRowLeagueBest(companion);
        const leagueAgrees =
          rowResolved.confident &&
          companionResolved.confident &&
          !!rowResolved.signature &&
          leaguesLikelySame(rowResolved.signature, companionResolved.signature);
        const total = homeSim + awaySim;
        let accepted = false;
        if (sameClock) {
          const bothSimilar = total >= 0.85 && Math.min(homeSim, awaySim) >= 0.35;
          const leagueBacked =
            leagueAgrees &&
            total >= 0.85 &&
            Math.max(homeSim, awaySim) >= 0.6 &&
            Math.min(homeSim, awaySim) >= 0.15;
          accepted = bothSimilar || leagueBacked;
        } else if (clock === null) {
          // No local clock: require a strong name pair (or strong pair + league).
          const strongerNames = total >= 1.2 && Math.min(homeSim, awaySim) >= 0.55;
          const leagueBacked =
            leagueAgrees && total >= 1.0 && Math.min(homeSim, awaySim) >= 0.4;
          accepted = strongerNames || leagueBacked;
        } else {
          // A clock that differs slightly needs both a strong name pair (or
          // an agreeing league) before the companion can lend its English.
          const strongerNames = total >= 1.0 && Math.min(homeSim, awaySim) >= 0.45;
          const leagueBacked =
            leagueAgrees && total >= 0.85 && Math.min(homeSim, awaySim) >= 0.2;
          accepted = strongerNames || leagueBacked;
        }
        if (!accepted) continue;
        // Prefer same-clock matches slightly when names tie across fixtures.
        const rankScore = total + (sameClock ? 0.12 : withinClockWindow ? 0.06 : 0) + (leagueAgrees ? 0.08 : 0);
        if (!best || rankScore > best.total) {
          runnerUp = best ? best.total : 0;
          best = { row: companion, total: rankScore, sameClock };
        } else if (rankScore > runnerUp) {
          runnerUp = rankScore;
        }
      }
      if (!best || best.total - runnerUp < 0.15) return;
      const companion = best.row;
      const companionHomeEn = String(companion.homeTeamEn || companion.homeTeam || "").trim();
      const companionAwayEn = String(companion.awayTeamEn || companion.awayTeam || "").trim();
      const attempts: ScannedFixtureLike[] = [
        {
          ...row,
          homeTeamEn: row.homeTeamEn || companionHomeEn,
          awayTeamEn: row.awayTeamEn || companionAwayEn,
          leagueEn: row.leagueEn || companion.leagueEn,
          startTime: row.startTime || companion.startTime,
        },
      ];
      if (
        (row.homeTeamEn && companionHomeEn && liveNameKey(row.homeTeamEn) !== liveNameKey(companionHomeEn)) ||
        (row.awayTeamEn && companionAwayEn && liveNameKey(row.awayTeamEn) !== liveNameKey(companionAwayEn)) ||
        (row.startTime && companion.startTime && row.startTime !== companion.startTime)
      ) {
        attempts.push({
          ...row,
          homeTeamEn: companionHomeEn || row.homeTeamEn,
          awayTeamEn: companionAwayEn || row.awayTeamEn,
          leagueEn: companion.leagueEn || row.leagueEn,
          startTime: companion.startTime || row.startTime,
        });
      }
      let hit: LiveFixtureHit<T> | undefined;
      for (const enriched of attempts) {
        const retry = linkScannedFixtures<T>({
          rows: [enriched],
          registry,
          fixtures,
          leagues: options.leagues,
        });
        hit = retry.hits.get(0);
        if (hit) break;
      }
      if (!hit) return;
      hits.set(index, hit);
      bridged.set(index, {
        homeTeamEn: companionHomeEn,
        awayTeamEn: companionAwayEn,
      });
      reasons.delete(index);
      const at = unresolved.indexOf(index);
      if (at >= 0) unresolved.splice(at, 1);
    });
  }

  // Classify why remaining `no-fixture` rows didn't appear in the fetched days.
  const reasonMeta = new Map<number, "upcoming" | "non-senior" | "missing">();
  const nowMs = Date.now();
  reasons.forEach((reason, index) => {
    if (reason !== "no-fixture") return;
    const row = rows[index];
    if (!row) return;
    const home = resolveSide(row.homeTeam, row.homeTeamEn);
    const away = resolveSide(row.awayTeam, row.awayTeamEn);
    const emptyTeam: TeamNameIndex = { burmese: "", english: [], spellings: [], league: "" };
    const cat = rowCategory(row, home ?? emptyTeam, away ?? emptyTeam);
    if (cat) {
      reasonMeta.set(index, "non-senior");
      return;
    }
    const ms = parseKickoffMs(row.startTime);
    if (Number.isFinite(ms) && ms > nowMs + UPCOMING_FUTURE_MS) {
      reasonMeta.set(index, "upcoming");
      return;
    }
    reasonMeta.set(index, "missing");
  });

  return { hits, unresolved, reasons, reasonMeta, timeMatched, bridged };
}

function sumSafe(current: number, next: number): number {
  return next > current ? next : current;
}

/**
 * What to print in the Live column: the score once play has started, the
 * kick-off clock before it, and a short state word otherwise.
 *
 * `clock` and `winner` are extras the UI needs but the score line itself does
 * not: a fixture that has not kicked off reads better as "vs · 7:00 PM" than as
 * a clock in the score's place, and a finished match can dim the side that lost.
 */
export function describeLiveFixture(
  fixture: LiveFixtureLike | null | undefined,
  language: "mm" | "en"
): {
  score: string;
  state: string;
  tone: "live" | "done" | "wait" | "other";
  clock: string;
  winner: "home" | "away" | "draw" | null;
} {
  if (!fixture) {
    return { score: "", state: "", tone: "other", clock: "", winner: null };
  }
  const home = fixture.home?.score;
  const away = fixture.away?.score;
  const hasScore = typeof home === "number" && typeof away === "number";
  const score = hasScore ? `${home} - ${away}` : "";
  const clock = kickoffClock(fixture.kickoff);

  const winner: "home" | "away" | "draw" | null =
    fixture.status === "finished" && hasScore
      ? home > away
        ? "home"
        : away > home
        ? "away"
        : "draw"
      : null;

  if (fixture.status === "live") {
    return {
      score: score || "0 - 0",
      state: fixture.statusLabel || "LIVE",
      tone: "live",
      clock,
      winner: null,
    };
  }
  if (fixture.status === "finished") {
    return {
      score: score || "-",
      state: language === "mm" ? "ပွဲပြီးရလဒ်" : "FT",
      tone: "done",
      clock,
      winner,
    };
  }
  if (fixture.status === "scheduled") {
    return {
      score: score || clock,
      state: language === "mm" ? "မစ" : "NS",
      tone: "wait",
      clock,
      winner: null,
    };
  }
  return {
    score: score || "",
    state: fixture.statusLabel || "",
    tone: "other",
    clock,
    winner: null,
  };
}

/** `2026-12-20T19:00:00Z` → "7:00 PM" in the reader's own clock. */
function kickoffClock(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const suffix = hours >= 12 ? "PM" : "AM";
  const hour12 = hours % 12 || 12;
  return `${hour12}:${minutes} ${suffix}`;
}
