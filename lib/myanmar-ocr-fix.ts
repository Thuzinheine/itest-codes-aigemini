import type { LeagueTeamNames, TeamNamesRegistry } from "./team-names-types.ts";

const MYANMAR_DIGIT_RE = /[\u1040-\u1049]/g;
const STRIP_ZERO_WIDTH_RE = /[\u200B-\u200D\uFEFF]/g;
const HAS_MYANMAR_RE = /[\u1000-\u109F]/;

/**
 * Lexo-inspired Myanmar Unicode normalization for OCR output.
 * Fixes the exact combining-mark ordering glitches emitted by OCR engines
 * (e.g. `ဖရန့်ဖတ်` U+103A+U+1037 → `ဖရန့်ဖတ်` U+1037+U+103A,
 * `ဒါ်ဘီ` U+102B+U+103A → `ဒါဘီ`, visual `ုိ` → `ို`, duplicate marks).
 */
export function normalizeMyanmarText(raw: unknown): string {
  let s = String(raw ?? "")
    .replace(STRIP_ZERO_WIDTH_RE, "")
    .normalize("NFC");
  if (!s) return "";

  if (!HAS_MYANMAR_RE.test(s)) {
    return s.replace(/\s+/g, " ").trim();
  }

  // 1. Deduplicate consecutive identical Myanmar combining marks.
  s = s.replace(/([\u102B-\u1032\u1036-\u103A\u103B-\u103E])\1+/g, "$1");

  // 2. Fix medial ordering: ya/ra (103B/103C) -> wa (103D) -> ha (103E).
  s = s.replace(/\u103E([\u103B-\u103D])/g, "$1\u103E");
  s = s.replace(/\u103D([\u103B\u103C])/g, "$1\u103D");

  // 3. Fix reversed vowel stacking: u/uu (102F/1030) before i/ii (102D/102E) -> i/ii before u/uu.
  s = s.replace(/([\u102F\u1030])([\u102D\u102E])/g, "$2$1");

  // 4. Fix invalid visual-order leading E vowel (1031) at word start only.
  // Never move 1031 when already preceded by a Myanmar consonant (e.g. လေဆင်း).
  s = s.replace(
    /(^|[^\u1000-\u1021\u103F])\u1031([\u1000-\u1021\u103F][\u103B-\u103E]*)/g,
    "$1$2\u1031"
  );

  // 5. Fix reversed asat (103A) + dot-below (1037) -> standard Unicode dot-below + asat (1037 + 103A).
  // Matches `data/team-names.json` (`ဘရန့်ဖို့ဒ်`) and Unicode Ch. 16.3.
  s = s.replace(/\u103A\u1037/g, "\u1037\u103A");
  // Also handle rare `ံ`/`း` before `့`/`်`.
  s = s.replace(/\u1038(\u1037|\u103A)/g, "$1\u1038");

  // 6. Strip stray asat (103A) directly after tall/short AA (102B/102C) when NOT preceded by E (1031).
  // Fixes OCR artifacts like `ဒါ်ဘီ` -> `ဒါဘီ` while preserving `ဒေါ်`, `ဘော်`, `ဖော်`, `နော်`, `ကော်`.
  s = s.replace(/(?<!\u1031)([\u102B\u102C])\u103A/g, "$1");

  // 7. Re-run dot-below + asat in case step 6 exposed a reversed pair.
  s = s.replace(/\u103A\u1037/g, "\u1037\u103A");

  return s.replace(/\s+/g, " ").trim();
}

/** Converts Myanmar digits (၀-၉) to ASCII digits (0-9) for clocks and odds cells. */
export function normalizeMyanmarDigits(raw: unknown): string {
  return String(raw ?? "").replace(MYANMAR_DIGIT_RE, (ch) =>
    String(ch.charCodeAt(0) - 0x1040)
  );
}

/**
 * `normalizeMyanmarText` runs six Myanmar-specific regex replacements and the
 * live link compares one sheet cell against every spelling of a club on every
 * keystroke, so the same cell is normalised thousands of times. The result is
 * cached on the input string, which is a stable value once a row is rendered.
 */
const SKELETON_CACHE = new Map<string, string>();
const SKELETON_CACHE_MAX = 8000;

export function comparisonSkeleton(raw: string): string {
  const input = String(raw ?? "");
  const cached = SKELETON_CACHE.get(input);
  if (cached !== undefined) return cached;
  const skeleton = buildComparisonSkeleton(input);
  if (SKELETON_CACHE.size >= SKELETON_CACHE_MAX) SKELETON_CACHE.clear();
  SKELETON_CACHE.set(input, skeleton);
  return skeleton;
}

/**
 * Strips common club suffixes and normalizes Myanmar visually-similar marks
 * for comparison against the Team Names registry.
 */
function buildComparisonSkeleton(raw: string): string {
  return normalizeMyanmarText(raw)
    .toLowerCase()
    .replace(/\b(?:fc|afc|sc|cf|ac|bk|fk|sk|rb|rc)\b/g, " ")
    .replace(/[\s\-_.'"()]/g, "")
    .replace(/\u102B/g, "\u102C") // tall AA vs AA
    .replace(/\u103A/g, "") // asat optional in OCR typo comparison (ဖူဟမ် vs ဖူလ်ဟမ်)
    .replace(/\u1037/g, ""); // dot-below optional in OCR typo comparison
}

const CONFUSABLE_GROUPS: string[] = [
  "ဗဘဖပ",
  "ဂဃ",
  "ကခ",
  "စဆဇ",
  "တထဋဌ",
  "ဒဓဍဎ",
  "ငနဏ",
  "ယရ",
  "ဝဂ",
  "လဠ",
  "\u102D\u102E", // i / ii
  "\u102F\u1030", // u / uu
  "\u103B\u103C", // ya / ra medial
  "\u103D\u103E", // wa / ha medial
];

function charSubCost(a: string, b: string): number {
  if (a === b) return 0;
  for (const group of CONFUSABLE_GROUPS) {
    if (group.includes(a) && group.includes(b)) return 0.4;
  }
  return 1;
}

/**
 * Weighted Levenshtein similarity in [0, 1] tuned for Myanmar OCR confusables.
 */
export function myanmarSimilarity(rawA: string, rawB: string): number {
  const a = [...comparisonSkeleton(rawA)];
  const b = [...comparisonSkeleton(rawB)];
  if (a.length === 0 || b.length === 0) return 0;
  if (a.length === b.length && a.every((ch, i) => ch === b[i])) return 1;

  const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0)
  );
  for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const sub = dp[i - 1][j - 1] + charSubCost(a[i - 1], b[j - 1]);
      const del = dp[i - 1][j] + 1;
      const ins = dp[i][j - 1] + 1;
      dp[i][j] = Math.min(sub, del, ins);
    }
  }

  const maxLen = Math.max(a.length, b.length);
  return Math.max(0, 1 - dp[a.length][b.length] / maxLen);
}

const KNOWN_LEAGUE_HINTS: Array<{ pattern: RegExp; canonical: string }> = [
  // Cup, Super Cup, youth, and tier-2 hints MUST come before generic country / tier-1 rules
  // so e.g. "Turkey Cup", "Israel Cup", "UAE U23", or "Thai League 2" never collide with tier-1.
  { pattern: /greece\s*cup|ဂရိ.*ဖလား/i, canonical: "greece cup" },
  { pattern: /israel.*(?:state\s*)?cup|အစ္စရေး.*ဖလား/i, canonical: "israel state cup" },
  { pattern: /hong\s*kong\s*senior\s*(?:challenge\s*)?shield/i, canonical: "hong kong senior shield" },
  { pattern: /saudi(?:\s*arabia)?\s*super\s*cup|ဆော်ဒီ.*စူပါဖလား/i, canonical: "saudi arabia super cup" },
  { pattern: /(?:turkey|turkiye|türkiye)\s*cup|တူရကီ.*ဖလား/i, canonical: "turkey cup" },
  { pattern: /(?:\buae\b|united\s*arab\s*emirates|ယူအေအီး|အာရပ်စော်ဘွား).*u-?23\b/i, canonical: "uae pro league u23" },
  { pattern: /(?:\buae\b|united\s*arab\s*emirates|ယူအေအီး|အာရပ်စော်ဘွား).*(?:division\s*1|div\.?\s*1|first\s*division)/i, canonical: "uae division 1" },
  { pattern: /(?:ထိုင်းလိဂ်|တိုင်းလိဂ်|thai\s*league)\s*[-–]?\s*(?:2|၂)\b/i, canonical: "thailand thai league 2" },
  { pattern: /(?:ဩစတြီးယား|austrian?)\s*.*(?:2\.?\s*liga|\b2\b|၂)|^2\.\s*liga$/i, canonical: "austria 2. liga" },
  { pattern: /စီးရီးဘီ|serie\s*b/i, canonical: "italy serie b" },
  { pattern: /စပိန်.*(?:2|၂)|segunda\s*divisi[oó]n|la\s*liga\s*(?:2|၂)/i, canonical: "spain la liga 2" },
  { pattern: /ဂျာမန်.*ဘွန်ဒက်.*(?:2|၂)|ဘွန်ဒက်.*(?:2|၂)|2\.\s*bundesliga|german(?:y)?\s*bundesliga\s*(?:2|၂)/i, canonical: "germany bundesliga 2" },
  { pattern: /ပေါ်တူဂီ.*(?:2|၂)|liga\s*portugal\s*2|segunda\s*liga/i, canonical: "portugal liga portugal 2" },
  { pattern: /algerian?\s*ligue(?:\s*professionnelle)?\s*(?:1|i)\b|အယ်လ်ဂျီးရီးယား.*လီဂူး/i, canonical: "algeria ligue 1" },
  { pattern: /(?:professional\s*tunisian\s*(?:league|ligue)|tunisia\s*ligue)\s*(?:1|i)\b|တူနီးရှား/i, canonical: "tunisia ligue 1" },
  { pattern: /albania\s*(?:super\s*league|kategoria\s*superiore)|အယ်လ်ဘေးနီးယား/i, canonical: "albania kategoria superiore" },
  { pattern: /bahraini?\s*premier\s*league|ဘာရိန်း.*ပရီးမီးယား/i, canonical: "bahrain premier league" },
  { pattern: /(?:vietnam\s*)?v[\s\-]*league(?:\s*1)?\b|ဗီယက်နမ်/i, canonical: "vietnam v-league" },
  { pattern: /(?:efl\s*league\s*(?:one|1)|english\s*league\s*(?:one|1)|england\s*league\s*(?:one|1)|^league\s*(?:one|1)$|အင်္ဂလန်.*(?:ပထမတန်း|လိဂ်ဝမ်း))/i, canonical: "england league 1" },
  { pattern: /(?:efl\s*league\s*(?:two|2)|english\s*league\s*(?:two|2)|england\s*league\s*(?:two|2)|^league\s*(?:two|2)$|အင်္ဂလန်.*(?:ဒုတိယတန်း|လိဂ်နှစ်))/i, canonical: "england league 2" },
  { pattern: /(?:vanarama\s*national\s*league|english\s*national\s*league|england\s*national\s*league|^national\s*league$|အင်္ဂလန်.*နေရှင်နယ်လိဂ်|^နေရှင်နယ်လိဂ်$)/i, canonical: "england national league" },
  { pattern: /အီဂျစ်(?!.*(?:cup|ဖလား|2|၂|second|women|u\d{2}))|(?:egypt|egyptian)\s*premier\s*league/i, canonical: "egypt premier league" },
  { pattern: /ယူကရိန်း(?!.*(?:cup|ဖလား|first|2|၂|women|u\d{2}))|(?:ukraine|ukrainian)\s*premier\s*league|\bupl\b/i, canonical: "ukraine premier league" },
  { pattern: /ဩစတြီးယား(?!.*(?:2|၂|cup|ဖလား|women|u\d{2}))|austrian?\s*bundesliga/i, canonical: "austria bundesliga" },
  { pattern: /စီးရီးအေ|serie\s*a(?!.*(?:women|u\d{2}|cup))/i, canonical: "italy serie a" },
  { pattern: /လာလီဂါ(?!.*(?:2|၂|cup|women))|(?:spain|spanish)\s*la\s*liga(?!\s*(?:2|၂))|^la\s*liga$/i, canonical: "spain la liga" },
  { pattern: /ဘွန်ဒက်(?!.*(?:2|၂|cup|women|austria|ဩစတြီးယား))|german(?:y)?\s*bundesliga(?!\s*(?:2|၂))|^bundesliga$/i, canonical: "germany bundesliga" },
  { pattern: /ပြင်သစ်.*လီဂူး(?!\s*(?:2|၂))|french\s*ligue\s*1\b|france\s*ligue\s*1\b|^ligue\s*1$/i, canonical: "france ligue 1" },
  { pattern: /ဟော်လန်|အာစတီဗီဇီ|(?:dutch\s*)?eredivisie/i, canonical: "netherlands eredivisie" },
  { pattern: /ပေါ်တူဂီ(?!.*(?:2|၂|cup|ဖလား|women|u\d{2}))|primeira\s*liga|^liga\s*portugal$/i, canonical: "portugal primeira liga" },
  { pattern: /ဘယ်.*ဂျီယံ(?!.*(?:cup|ဖလား|2|၂|women|u\d{2}))|ဘယ်လ်ဂျီယမ်(?!.*(?:cup|ဖလား|2|၂|women|u\d{2}))|(?:belgian|belgium)\s*pro\s*league|jupiler\s*pro\s*league/i, canonical: "belgium pro league" },
  { pattern: /တူရကီ(?!.*(?:cup|ဖလား|1\.|2|၂|women|u\d{2}))|(?:turkish|turkey|turkiye|türkiye)\s*s[uü]per\s*lig|^s[uü]per\s*lig$|^super\s*lig$/i, canonical: "turkey super lig" },
  { pattern: /ဆိုက်ပရပ်(?!.*(?:cup|ဖလား|2|၂|women|u\d{2}))|(?:cypriot|cyprus)\s*(?:first|1\.)\s*division/i, canonical: "cyprus first division" },
  { pattern: /မော်ရိုကို|ဘိုတိုလာ|botola\s*pro(?:\s*1)?/i, canonical: "morocco botola pro" },
  { pattern: /စကော့တလန်(?!.*(?:championship|cup|ဖလား|league\s*[12]|women|u\d{2}))|(?:scotland|scottish)\s*premiership/i, canonical: "scotland premiership" },
  { pattern: /(?:ထိုင်းလိဂ်|တိုင်းလိဂ်|thai\s*league)(?!\s*[-–]?\s*(?:[2-9]|[၂-၉])\b)(?!.*(?:u\d{2}|women|cup|ဖလား))/i, canonical: "thailand thai league 1" },
  { pattern: /(?:\buae\b|united\s*arab\s*emirates|ယူအေအီး|အာရပ်စော်ဘွား)(?!.*(?:cup|ဖလား|u\d{2}|women|youth|division\s*[1-9]|div\.?\s*[1-9])).*(?:pro[\s\-]*league|ပရိုလိဂ်|league)|^(?:uae|ယူအေအီး|အာရပ်စော်ဘွား)$/i, canonical: "uae pro league" },
  { pattern: /အစ္စရေး(?!.*(?:cup|ဖလား|leumit|2|၂|women|u\d{2}))|(?:israeli|israel)\s*(?:premier\s*league|ligat\s*ha'?al)|ligat\s*ha'?al/i, canonical: "israel premier league" },
  { pattern: /အိုမန်(?!.*(?:cup|sultan|ဖလား|2|၂|women|u\d{2}))|oman\s*(?:professional|pro)\s*league/i, canonical: "oman professional league" },
  { pattern: /ဂျော်ဒန်(?!.*(?:cup|ဖလား|2|၂|women|u\d{2}))|jordan\s*(?:pro|premier)\s*league/i, canonical: "jordan pro league" },
  { pattern: /အင်တာကွန်တီနင်တယ်|intercontinental/i, canonical: "fifa intercontinental cup" },
  { pattern: /အင်ဒိုနီးရှား(?!.*(?:2|၂|cup|ဖလား|women|u\d{2}))|(?:indonesian|indonesia)\s*(?:super\s*league|liga\s*1)|liga\s*1\s*indonesia/i, canonical: "indonesia super league" },
  { pattern: /ကိုး?ရီးယား(?!.*(?:2|၂|cup|ဖလား|women|u\d{2}))|(?:south\s*korea\s*)?k\s*league\s*1\b/i, canonical: "south korea k league 1" },
  { pattern: /ဂျပန်(?!.*(?:2|၂|3|၃|cup|ဖလား|women|u\d{2}))|(?:japan\s*)?j1\s*league|j-?league(?!\s*[23])/i, canonical: "japan j1 league" },
  { pattern: /အိန္ဒိယ(?!.*(?:i-?league|cup|ဖလား|2|၂|women|u\d{2}))|(?:indian|india)\s*super\s*league|\bisl\b/i, canonical: "india super league" },
  { pattern: /ပိုလန်(?!.*(?:1\.?\s*liga|2|၂|cup|ဖလား|women|u\d{2}))|(?:polish|poland)?\s*ekstraklasa/i, canonical: "poland ekstraklasa" },
  { pattern: /ဆွစ်ဇာလန်(?!.*(?:challenge|cup|ဖလား|2|၂|women|u\d{2}))|(?:swiss|switzerland)\s*super\s*league/i, canonical: "switzerland super league" },
  { pattern: /(?:အင်္ဂလန်.*ပရီးမီးယားလိဂ်|english\s*premier\s*league|england\s*premier\s*league|\bepl\b)(?!.*(?:u\d{2}|women|cup|\b[2-9]\b))/i, canonical: "england premier league" },
  { pattern: /(?:အင်္ဂလန်.*ချန်ပီယံရှစ်|efl\s*championship|england\s*championship)(?!.*(?:women|cup|u\d{2}))/i, canonical: "england championship" },
  // Generic fallbacks — anchored so they ONLY match bare competition names
  // without another country/tier prefix (never swallow "Wales Premier League",
  // "ဝေလ ပရီးမီးယားလိဂ်", "Premier League 2", "Scottish Championship", etc.).
  { pattern: /^(?:ပရီးမီးယားလိဂ်|premier\s*league)$/i, canonical: "england premier league" },
  { pattern: /^(?:ချန်ပီယံရှစ်|championship)$/i, canonical: "england championship" },
];

export function matchLeagueCanonicalHint(rawLeague: string): string | null {
  const norm = normalizeMyanmarText(rawLeague).toLowerCase();
  if (!norm) return null;
  for (const hint of KNOWN_LEAGUE_HINTS) {
    if (hint.pattern.test(norm)) return hint.canonical;
  }
  return null;
}

const MYANMAR_BASE_RE = /[\u1000-\u1021\u1023-\u102A]/;
const SHORT_CODE_SKIP_WORDS = new Set([
  "fc", "afc", "sc", "cf", "ac", "bk", "fk", "sk", "rb", "rc", "club",
]);

/**
 * Short OCR key for a club: the first consonant of up to three Burmese
 * syllables ("အာဆင်နယ်" -> "အဆန", "ဘရင်းဖို့ဒ်" -> "ဘရဖ", "ဝက်ဖို့ဒ်" -> "ဝဖ").
 *
 * Reading the short key first is far more robust than reading a full long name:
 * a misread leading consonant is caught by the registry lookup instead of
 * silently turning Brentford into Watford. English names fall back to initials.
 */
export function teamShortCode(raw: string): string {
  const text = normalizeMyanmarText(raw);
  if (!text) return "";
  if (!HAS_MYANMAR_RE.test(text)) {
    const words = text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w && !SHORT_CODE_SKIP_WORDS.has(w));
    if (words.length === 0) return "";
    if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
    return words.slice(0, 3).map((w) => w[0]).join("").toUpperCase();
  }
  const chars = [...text];
  const isFinalConsonant = (index: number): boolean => {
    // Skip tone marks between the consonant and its asat: "ဘရန့်" is
    // န + ့ + ်, where န is the final of the "Brent" syllable.
    for (let j = index + 1; j < chars.length; j += 1) {
      const c = chars[j];
      if (c === "\u1037" || c === "\u1038" || c === "\u1036" || c === "\u1032") continue;
      return c === "\u103A";
    }
    return false;
  };
  const out: string[] = [];
  for (let i = 0; i < chars.length && out.length < 3; i += 1) {
    const ch = chars[i];
    if (!MYANMAR_BASE_RE.test(ch)) continue;
    if (isFinalConsonant(i)) continue;
    // Pali/kinzi clusters joined by a virama belong to the same syllable.
    const prev = i > 0 ? chars[i - 1] : "";
    if (prev === "\u1039") continue;
    out.push(ch);
  }
  return out.join("");
}

export function findMatchingLeague<T extends { league: string; leagueAliases?: string[] }>(
  rowLeague: string,
  leagues: T[]
): T | null {
  const norm = normalizeMyanmarText(rowLeague).toLowerCase();
  if (!norm) return null;

  for (const l of leagues) {
    if (normalizeMyanmarText(l.league).toLowerCase() === norm) return l;
    if ((l.leagueAliases ?? []).some((a) => normalizeMyanmarText(a).toLowerCase() === norm)) return l;
  }

  const rowHint = matchLeagueCanonicalHint(norm);
  if (rowHint) {
    const exactHint = leagues.find((l) => {
      const target = normalizeMyanmarText(l.league).toLowerCase();
      return (
        target === rowHint ||
        (l.leagueAliases ?? []).some((a) => normalizeMyanmarText(a).toLowerCase() === rowHint)
      );
    });
    if (exactHint) return exactHint;

    const bidirectionalHint = leagues.find((l) => {
      if (matchLeagueCanonicalHint(l.league) === rowHint) return true;
      return (l.leagueAliases ?? []).some((a) => matchLeagueCanonicalHint(a) === rowHint);
    });
    if (bidirectionalHint) return bidirectionalHint;
  }

  return null;
}

interface CandidateEntry {
  /** Normalized spelling to replace an OCR typo with (may be canonical or alias). */
  spelling: string;
  /** Canonical team name for deduplicating margin checks across aliases of the same club. */
  canonical: string;
  hasMyanmar: boolean;
  /** True for the short OCR key ("အဆန" for Arsenal) rather than a printed name. */
  shortCode?: boolean;
}

function buildCandidates(leagues: LeagueTeamNames[]): CandidateEntry[] {
  const out: CandidateEntry[] = [];
  for (const l of leagues) {
    for (const t of l.teams) {
      const canonical = normalizeMyanmarText(t.name);
      out.push({ spelling: canonical, canonical, hasMyanmar: HAS_MYANMAR_RE.test(canonical) });
      for (const alias of t.aliases) {
        const spelling = normalizeMyanmarText(alias);
        out.push({ spelling, canonical, hasMyanmar: HAS_MYANMAR_RE.test(spelling) });
      }
      const short = teamShortCode(canonical);
      if (short.length >= 2 && short.toLowerCase() !== canonical.toLowerCase()) {
        out.push({
          spelling: short,
          canonical,
          hasMyanmar: HAS_MYANMAR_RE.test(short),
          shortCode: true,
        });
      }
    }
  }
  return out;
}

export interface AutoCorrectionResult {
  name: string;
  corrected: boolean;
  confidence: number;
}

/**
 * Team-name lists used to cross-check a short-code candidate. A short key is
 * never resolved by guessing a lookalike name: ambiguous candidates must be
 * corroborated by the scanned full name or by these Team Names / Local / 555mix
 * lists, otherwise the scanned name is left unchanged.
 */
export interface ShortCodeNameSources {
  teamNames?: string[];
  local?: string[];
  mix555?: string[];
}

interface NameMatcher {
  keys: Set<string>;
  skels: Set<string>;
}

function buildNameMatcher(names: string[] | undefined): NameMatcher | null {
  if (!names || names.length === 0) return null;
  const keys = new Set<string>();
  const skels = new Set<string>();
  for (const raw of names) {
    const text = normalizeMyanmarText(String(raw ?? ""));
    if (!text) continue;
    keys.add(text.toLowerCase());
    const skel = comparisonSkeleton(text);
    if (skel.length >= 2) skels.add(skel);
  }
  return keys.size > 0 ? { keys, skels } : null;
}

function matcherHasSpelling(matcher: NameMatcher, spelling: string): boolean {
  const text = normalizeMyanmarText(spelling);
  if (!text) return false;
  if (matcher.keys.has(text.toLowerCase())) return true;
  const skel = comparisonSkeleton(text);
  return skel.length >= 2 && matcher.skels.has(skel);
}

/**
 * Corrects a single OCR-scanned team name against the Team Names registry.
 * - Already exact matches (after Myanmar Unicode normalization) are left untouched
 *   so short sheet names like "မန်စီးတီး" stay concise.
 * - Only fuzzy OCR typos with high similarity and a clear margin over the
 *   runner-up club are rewritten, preventing false changes to unknown teams.
 */
export function correctTeamNameWithRegistry(
  rawName: string,
  rowLeague: string,
  registry: TeamNamesRegistry | null | undefined,
  shortKey?: string,
  shortSources?: ShortCodeNameSources
): AutoCorrectionResult {
  const normalized = normalizeMyanmarText(rawName);
  if (!registry || registry.leagues.length === 0) {
    return { name: normalized, corrected: false, confidence: 0 };
  }

  const leagueMatch = findMatchingLeague(rowLeague, registry.leagues);
  const scopedLeagues = leagueMatch ? [leagueMatch] : registry.leagues;
  const sourceMatchers = [shortSources?.teamNames, shortSources?.local, shortSources?.mix555]
    .map(buildNameMatcher)
    .filter((m): m is NameMatcher => Boolean(m));

  // Resolve a separately read short key ("အဆန", "ဘရဖ", "ဝဖ"). An exact
  // spelling wins; a combining-mark-only variant is accepted next. When two
  // clubs share the key (e.g. both Manchester clubs start မခစ), the scanned
  // full name and the Team Names / Local / 555mix lists must cross-check one
  // candidate; if they cannot, the key is left unresolved instead of guessed.
  const findShortHits = (key: string, leagues: LeagueTeamNames[]) => {
    const all = buildCandidates(leagues);
    const shortEntries = all.filter((c) => c.shortCode);
    const exact = shortEntries.filter((c) => c.spelling.toLowerCase() === key);
    let hits: CandidateEntry[] = exact;
    if (hits.length === 0) {
      const keySkeleton = comparisonSkeleton(key);
      if (keySkeleton.length >= 2) {
        hits = shortEntries.filter((c) => comparisonSkeleton(c.spelling) === keySkeleton);
      }
    }
    return { hits, all };
  };
  const resolveFromShortHits = (found: {
    hits: CandidateEntry[];
    all: CandidateEntry[];
  }): string | null => {
    const { hits, all } = found;
    const canonicals = Array.from(new Set(hits.map((c) => c.canonical)));
    if (canonicals.length === 0) return null;
    if (canonicals.length === 1) return canonicals[0];
    const spellingsByCanonical = new Map<string, string[]>();
    for (const entry of all) {
      if (entry.shortCode) continue;
      const list = spellingsByCanonical.get(entry.canonical) ?? [];
      list.push(entry.spelling);
      spellingsByCanonical.set(entry.canonical, list);
    }
    const candidates = canonicals.map((canonical) => ({
      canonical,
      spellings: spellingsByCanonical.get(canonical) ?? [canonical],
    }));
    // 1) The scanned full name must strictly match one candidate's known name
    // (exact or combining-mark-only variant).
    if (normalized) {
      const normLower = normalized.toLowerCase();
      const normalizedSkel = comparisonSkeleton(normalized);
      const matched = candidates.filter((c) =>
        c.spellings.some((spelling) => {
          const text = normalizeMyanmarText(spelling);
          if (text.toLowerCase() === normLower) return true;
          const skel = comparisonSkeleton(text);
          return normalizedSkel.length >= 2 && skel === normalizedSkel;
        })
      );
      if (matched.length === 1) return matched[0].canonical;
      if (matched.length > 1) return null;
    }
    // 2) Cross-check against the Team Names / Local / 555mix name lists. Only a
    // unique highest corroboration resolves; a tie stays unresolved.
    if (sourceMatchers.length > 0) {
      const scored = candidates
        .map((c) => ({
          canonical: c.canonical,
          score: sourceMatchers.filter((matcher) =>
            c.spellings.some((spelling) => matcherHasSpelling(matcher, spelling))
          ).length,
        }))
        .sort((a, b) => b.score - a.score);
      if (scored[0].score > scored[1].score) return scored[0].canonical;
    }
    return null;
  };
  const resolveShortKey = (key: string | undefined): string | null => {
    const normKey = normalizeMyanmarText(key).toLowerCase();
    if (!normKey) return null;
    const scopedHits = findShortHits(normKey, scopedLeagues);
    const scoped = resolveFromShortHits(scopedHits);
    if (scoped) return scoped;
    // A hit that stayed ambiguous inside this league is never widened.
    if (scopedHits.hits.length > 0) return null;
    // The league header itself may be misread (e.g. Brentford's Premier League
    // header read as Championship): fall back to the registry-wide short hits.
    if (leagueMatch && registry.leagues.length > 0) {
      return resolveFromShortHits(findShortHits(normKey, registry.leagues));
    }
    return null;
  };
  const shortCanonical = resolveShortKey(shortKey);

  if (!normalized) {
    return shortCanonical
      ? { name: shortCanonical, corrected: true, confidence: 0.95 }
      : { name: "", corrected: false, confidence: 0 };
  }

  const inputSkel = comparisonSkeleton(normalized);
  if (inputSkel.length < 2) {
    return shortCanonical
      ? { name: shortCanonical, corrected: true, confidence: 0.95 }
      : { name: normalized, corrected: false, confidence: 0 };
  }

  const inputIsMyanmar = HAS_MYANMAR_RE.test(normalized);
  const candidates = buildCandidates(scopedLeagues).filter(
    (c) => c.hasMyanmar === inputIsMyanmar
  );

  // 1. Exact match after Myanmar Unicode normalization: keep concise sheet
  // spellings untouched — unless the independently read short key names a
  // different club, which means the full name was a lookalike misread
  // (e.g. ဘရင်းဖို့ဒ် read as ဝက်ဖို့ဒ် while the short key says ဘရဖ).
  const normLower = normalized.toLowerCase();
  const exactFull = candidates.filter(
    (c) => !c.shortCode && c.spelling.toLowerCase() === normLower
  );
  if (exactFull.length > 0) {
    if (shortCanonical && !exactFull.some((c) => c.canonical === shortCanonical)) {
      return { name: shortCanonical, corrected: true, confidence: 0.95 };
    }
    return { name: normalized, corrected: false, confidence: 1 };
  }

  if (shortCanonical) {
    return { name: shortCanonical, corrected: true, confidence: 0.95 };
  }

  // 1b. Short OCR key ("အဆန", "ဘရဖ", "ဝဖ") resolves to the club's canonical
  // full name when it maps to exactly one club in this scope.
  const shortHits = candidates.filter(
    (c) => c.shortCode && c.spelling.toLowerCase() === normLower
  );
  if (shortHits.length > 0) {
    const canonicals = new Set(shortHits.map((c) => c.canonical));
    if (canonicals.size === 1) {
      const canonical = shortHits[0].canonical;
      return { name: canonical, corrected: canonical.toLowerCase() !== normLower, confidence: 1 };
    }
  }

  // 2. Skeleton match (differs only by OCR-dropped/extra asat, dot-below, or tall AA):
  // snap to the registry spelling so strict downstream matching never flags it missing.
  for (const c of candidates) {
    if (!c.shortCode && comparisonSkeleton(c.spelling) === inputSkel) {
      return { name: c.spelling, corrected: true, confidence: 1 };
    }
  }

  // Track best score per canonical club so multiple aliases of the same club
  // don't artificially kill the margin between #1 and #2.
  const bestByClub = new Map<string, { spelling: string; score: number }>();
  for (const c of candidates) {
    if (c.shortCode) continue;
    const score = myanmarSimilarity(normalized, c.spelling);
    const prev = bestByClub.get(c.canonical);
    if (!prev || score > prev.score) {
      bestByClub.set(c.canonical, { spelling: c.spelling, score });
    }
  }

  const ranked = [...bestByClub.entries()]
    .map(([canonical, v]) => ({ canonical, spelling: v.spelling, score: v.score }))
    .sort((a, b) => b.score - a.score);

  if (ranked.length === 0) {
    return { name: normalized, corrected: false, confidence: 0 };
  }

  const top = ranked[0];
  const secondScore = ranked[1]?.score ?? 0;
  const minThreshold = leagueMatch ? 0.68 : 0.85;
  const minMargin = leagueMatch ? 0.12 : 0.15;

  if (top.score >= minThreshold && top.score - secondScore >= minMargin && top.spelling !== normalized) {
    return { name: top.spelling, corrected: true, confidence: Number(top.score.toFixed(3)) };
  }

  return { name: normalized, corrected: false, confidence: Number(top.score.toFixed(3)) };
}

/**
 * Applies Lexo-inspired Myanmar Unicode normalization + safe fuzzy registry
 * auto-correction across all scanned rows in place (returning new row objects).
 */
export function applyRegistryAutoCorrection<
  T extends {
    league: string;
    homeTeam: string;
    awayTeam: string;
    homeShort?: string;
    awayShort?: string;
  }
>(
  rows: T[],
  registry: TeamNamesRegistry | null | undefined,
  shortSources?: ShortCodeNameSources
): { rows: T[]; correctedCount: number } {
  let correctedCount = 0;
  const updated = rows.map((row) => {
    const league = normalizeMyanmarText(row.league);
    const homeFix = correctTeamNameWithRegistry(
      row.homeTeam,
      league,
      registry,
      row.homeShort,
      shortSources
    );
    const awayFix = correctTeamNameWithRegistry(
      row.awayTeam,
      league,
      registry,
      row.awayShort,
      shortSources
    );
    if (homeFix.corrected) correctedCount += 1;
    if (awayFix.corrected) correctedCount += 1;
    return {
      ...row,
      league,
      homeTeam: homeFix.name,
      awayTeam: awayFix.name,
    };
  });
  return { rows: updated, correctedCount };
}

/**
 * Strict, non-destructive name normalization for Local Anchored scans that
 * defer fuzzy matching to the 555mix / Local review gate (`enrichLocalScanWithMix555`).
 *
 * - Normalizes Myanmar Unicode combining-mark order on league & team names.
 * - Snaps ONLY exact or combining-mark-only skeleton matches inside the
 *   matched league (`Team Names > Local Scan` + `555mix API` registry).
 * - NEVER overwrites a printed full team name using a short OCR key (e.g. `ဘရဖ`),
 *   and NEVER fuzzy-substitutes an unfamiliar club from another league.
 */
export function applyStrictLocalNameNormalization<
  T extends {
    league: string;
    homeTeam: string;
    awayTeam: string;
  }
>(
  rows: T[],
  registry: TeamNamesRegistry | null | undefined
): { rows: T[]; correctedCount: number } {
  let correctedCount = 0;

  const snapExactInLeague = (rawName: string, league: string): { name: string; snapped: boolean } => {
    const normalized = normalizeMyanmarText(rawName);
    if (!normalized || !registry || registry.leagues.length === 0) {
      return { name: normalized, snapped: false };
    }
    const matchedLeague = findMatchingLeague(league, registry.leagues);
    if (!matchedLeague) {
      return { name: normalized, snapped: false };
    }
    const normLower = normalized.toLowerCase();
    const inputSkel = comparisonSkeleton(normalized);
    const inputIsMyanmar = HAS_MYANMAR_RE.test(normalized);

    let skeletonHit: string | null = null;
    for (const team of matchedLeague.teams) {
      const canonical = normalizeMyanmarText(team.name);
      const spellings = [canonical, ...(team.aliases ?? []).map((a) => normalizeMyanmarText(a))].filter(Boolean);
      for (const spelling of spellings) {
        if (HAS_MYANMAR_RE.test(spelling) !== inputIsMyanmar) continue;
        if (spelling.toLowerCase() === normLower) {
          return { name: normalized, snapped: false };
        }
        if (
          !skeletonHit &&
          inputSkel.length >= 2 &&
          comparisonSkeleton(spelling) === inputSkel
        ) {
          skeletonHit = spelling;
        }
      }
    }
    if (skeletonHit && skeletonHit !== normalized) {
      return { name: skeletonHit, snapped: true };
    }
    return { name: normalized, snapped: false };
  };

  const updated = rows.map((row) => {
    const league = normalizeMyanmarText(row.league);
    const home = snapExactInLeague(row.homeTeam, league);
    const away = snapExactInLeague(row.awayTeam, league);
    if (home.snapped) correctedCount += 1;
    if (away.snapped) correctedCount += 1;
    return {
      ...row,
      league,
      homeTeam: home.name,
      awayTeam: away.name,
    };
  });

  return { rows: updated, correctedCount };
}
