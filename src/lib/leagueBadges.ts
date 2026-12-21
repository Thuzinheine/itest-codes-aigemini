/**
 * League badges for the Team Names page.
 *
 * Where a badge comes from
 * -----------------------
 * LiveScore's public CDN splits artwork into `images/team/medium` (club
 * crests) and `images/competition/medium` (competition badges). The day feed
 * names the file for every stage it returns (`badgeUrl`), and that same file
 * answers 200 to a plain browser request — the Live column already relies on
 * the crest half of this host, so the badge half needs no new permission.
 *
 * Why a table instead of a live lookup
 * -----------------------------------
 * The registry is a list of competitions, most of which have no fixture on
 * the day the page is open. Asking the feed "what is the badge for Italy
 * Serie B" returns nothing in July. So the file names are captured once, here,
 * keyed by `country|competition` in folded form. A league renamed in the
 * registry still finds its badge through the alias map below, and a league
 * that is genuinely unknown still renders — see `leagueMonogram`.
 *
 * Adding a competition
 * --------------------
 * Nothing to do. Any label whose folded `country competition` key exists in
 * this table resolves automatically, which is the whole point: adding a league
 * to the registry must not require touching this file. Only a competition that
 * is missing here needs a new row, and there is a test that says how.
 *
 * Generated from 660 days of the public feed (240 keys → 232 rows
 * after folding and dropping season labels); every file was verified to answer
 * 200 with an image content-type before being written down.
 */

/** Host that serves competition badges. */
export const LEAGUE_BADGE_BASE = "https://storage.lsmedia1.com/images/competition/medium";

/**
 * `country|competition` → badge file name.
 *
 * Text rather than an object literal so the whole table costs one string in
 * the bundle and one `split` at load, instead of 232 property
 * lookups a minifier cannot fold.
 */
const TABLE = `
africa cup of nations 2025|3rd place play off=afcon-morocco-25.png
africa cup of nations 2025|final=afcon-morocco-25.png
africa cup of nations 2025|group a=afcon-morocco-25.png
africa cup of nations 2025|group b=afcon-morocco-25.png
africa cup of nations 2025|group c=afcon-morocco-25.png
africa cup of nations 2025|group d=afcon-morocco-25.png
africa cup of nations 2025|group e=afcon-morocco-25.png
africa cup of nations 2025|group f=afcon-morocco-25.png
africa cup of nations 2025|quarter finals=afcon-morocco-25.png
africa cup of nations 2025|round of 16=afcon-morocco-25.png
africa cup of nations 2025|semi finals=afcon-morocco-25.png
africa cup of nations qualification|preliminary qualification=caf-confederation-2024.png
africa cup of nations qualification|qualification=caf-confederation-2024.png
africa|caf champions league=caf-champions-league.png
argentina|copa argentina=2023-argentina-cup.png
argentina|primera division=2023-argentina-primera-division.png
armenia|premier league=2023-armenia-premier-league.png
asia|afc champions league elite=afc-champions-league-elite.png
asia|champions league=afc-champions-league-elite.png
australia|a league=2023-australia-a-league.png
australia|a league women=australian-a-league-women-2024.png
austria|2 liga=2023-austria-2liga.png
austria|bundesliga=2023-austria-bundesliga.png
belgium|belgian cup=croky-cup-2024.png
belgium|belgian pro league=2023-belgian-pro-league.png
belgium|belgian pro league playoff=2023-belgian-pro-league.png
belgium|belgium pro league=2023-belgian-pro-league.png
belgium|challenger pro league=2024-belgium-challenger.png
brazil|serie a=2023-brazil-serie-a.png
brazil|serie b=2023-brazil-serie-b.png
champions league|final=2023-champions-league.png
champions league|knockout round play offs=2023-champions-league.png
champions league|league stage=2023-champions-league.png
champions league|qualification=2023-champions-league.png
champions league|quarter finals=2023-champions-league.png
champions league|round of 16=2023-champions-league.png
champions league|semi finals=2023-champions-league.png
chile|primera division=2023-chile-primera-division.png
china|super league=2023-china-super-league.png
colombia|primera a=2023-colombia-primera-a.png
concacaf|leagues cup=leagues-cup-2025.png
conference league|final=2023-europa-league-1.png
conference league|knockout round play offs=2023-europa-league-1.png
conference league|league stage=2023-europa-league-1.png
conference league|qualification=2023-europa-league-1.png
conference league|quarter finals=2023-europa-league-1.png
conference league|round of 16=2023-europa-league-1.png
conference league|semi finals=2023-europa-league-1.png
copa libertadores|final=2024-copa-libertadores.png
copa libertadores|group a=2024-copa-libertadores.png
copa libertadores|group b=2024-copa-libertadores.png
copa libertadores|group c=2024-copa-libertadores.png
copa libertadores|group d=2024-copa-libertadores.png
copa libertadores|group e=2024-copa-libertadores.png
copa libertadores|group f=2024-copa-libertadores.png
copa libertadores|group g=2024-copa-libertadores.png
copa libertadores|group h=2024-copa-libertadores.png
copa libertadores|qualification 2026=2024-copa-libertadores.png
copa libertadores|quarter finals=2024-copa-libertadores.png
copa libertadores|round of 16=2024-copa-libertadores.png
copa libertadores|semi finals=2024-copa-libertadores.png
copa sudamericana|final=2024-copa-sudamericana.png
copa sudamericana|group a=2024-copa-sudamericana.png
copa sudamericana|group b=2024-copa-sudamericana.png
copa sudamericana|group c=2024-copa-sudamericana.png
copa sudamericana|group d=2024-copa-sudamericana.png
copa sudamericana|group e=2024-copa-sudamericana.png
copa sudamericana|group f=2024-copa-sudamericana.png
copa sudamericana|group g=2024-copa-sudamericana.png
copa sudamericana|group h=2024-copa-sudamericana.png
copa sudamericana|knockout round playoffs=2024-copa-sudamericana.png
copa sudamericana|qualification=2024-copa-sudamericana.png
copa sudamericana|quarter finals=2024-copa-sudamericana.png
copa sudamericana|round of 16=2024-copa-sudamericana.png
copa sudamericana|semi finals=2024-copa-sudamericana.png
cyprus|1st division=2023-cyprus-1st-div.png
czech republic|1st league=2023-czech-1st-league.png
denmark|superliga=2023-denmark-superliga.png
ecuador|serie a=2023-ecuador-serie-a.png
ecuador|serie b=2023-ecuador-serie-b.png
england|baller league uk=baller-league-uk.png
england|championship=england-championship.png
england|community shield=community-shield-2024.png
england|efl cup=2023-england-efl-cup.png
england|efl trophy=2023-efl-trophy.png
england|efl trophy north=2023-efl-trophy.png
england|efl trophy south=2023-efl-trophy.png
england|fa cup=2023-england-fa-cup.png
england|fa women s super league=2023-fa-womens-super-league.png
england|isthmian league=2023-england-isthmian-league.png
england|isthmian league premier division=2023-england-isthmian-league.png
england|league 1=england-league-1.png
england|league 2=england-league-2.png
england|national league=national-league-2025.png
england|northern premier league=england-northern-premier-league.png
england|premier league=premier-league-2024.png
england|premier league international cup=premier-league-2024.png
england|premier league u18=premier-league-2024.png
england|women s fa cup 1st round=2023-england-fa-cup-women.png
england|women s fa cup 2nd round=2023-england-fa-cup-women.png
england|women s fa cup 3rd round=2023-england-fa-cup-women.png
estonia|esiliiga=2023-estonia-esiliiga.png
estonia|meistriliiga=2023-estonia-meistriliiga.png
europa league|final=europa-league-2024.png
europa league|knockout round play offs=europa-league-2024.png
europa league|league stage=europa-league-2024.png
europa league|qualification=2023-europa-league.png
europa league|quarter finals=europa-league-2024.png
europa league|round of 16=europa-league-2024.png
europa league|semi finals=europa-league-2024.png
finland|veikkausliiga=2023-finland-veikkausliiga.png
france|coupe de france=2023-coupe-de-france.png
france|ligue 1=2023-ligue-1.png
france|ligue 2=ligue-2-2025.png
france|ligue 3=2026-ligue-3.png
france|premiere ligue femenine=premiere-ligue-femenine.png
france|trophee des champions=2023-trophee-des-champions.png
france|women s coupe de france=2023-french-coupe-de-france-women.png
france|women s division 1=2023-french-div-1-women.png
germany|2 bundesliga=2023-germany-2-bundesliga.png
germany|3 liga=2023-germany-3-liga.png
germany|bundesliga=2023-bundesliga.png
germany|dfb cup=2023-germany-dfb-cup.png
germany|dfl super cup=2023-germany-super-cup.png
germany|frauen bundesliga=germany-womens-bundesliga.png
germany|oberliga=2023-oberliga-bayern-north.png
germany|regionalliga bayern=2023-regionalliga-bayern.png
germany|regionalliga nord=2023-regionalliga-nord.png
germany|regionalliga nordost=2023-regionalliga-nordost.png
germany|regionalliga sudwest=2023-regionalliga-sudwest.png
germany|regionalliga west=2023-regionalliga-west.png
greece|super league=2023-greece-super-league.png
india|super league=indian-super-league.png
indonesia|super league=indonesia-super-league-2026.png
international|asean championship=asean-championship.png
international|asian cup=2027-asian-cup.png
international|final stage=womens-u20-world-cup.png
international|group a=womens-u20-world-cup.png
international|group b=womens-u20-world-cup.png
international|group c=womens-u20-world-cup.png
international|group d=womens-u20-world-cup.png
international|group e=womens-u20-world-cup.png
international|group f=womens-u20-world-cup.png
international|maurice revello tournament=maurice-revello-tournament.jpg
international|uefa super cup=2023-uefa-super-cup.png
iran|persian gulf pro league=2023-persian-gulf-league.jpg
iraq|iraq stars league=2023-iraq-stars-league.png
italy|coppa italia=coppa-italia.png
italy|serie a=2023-italy-serie-a.png
italy|serie b=2023-italy-serie-b.png
italy|serie c=2023-italy-serie-c.png
italy|serie d=2023-serie-d.png
italy|women s serie a=serie-a-women.png
japan|j1 league=2023-japan-j1-league.png
latvia|virsliga=latvia-virsliga.png
malaysia|super league=malaysian-super-league.png
malta|malta premier=2024-malta-premier.png
mexico|liga mx=2023-mexico-liga-mx.png
netherlands|eerste divisie=2023-eerste-divisie.png
netherlands|eredivisie=2023-eredivisie.png
netherlands|johan cruyff shield=2023-dutch-johan-cruyff-cup.png
netherlands|knvb beker=2023-knvb-beker.png
nigeria|npfl=2023-nigeria-pfl.png
norway|eliteserien=2023-norwegian-eliteserien.png
paraguay|division profesional=2024-paraguay-division-de-honor.png
peru|liga 1=primera-division.png
poland|ekstraklasa=2023-poland-ekstraklasa.png
poland|i liga=2023-poland-i-liga.png
portugal|campeonato de portugal=2023-campeonato-de-portugal.png
portugal|league cup=portugal-league-cup.png
portugal|liga 3=2023-portugal-liga-3.png
portugal|liga portugal 2=2023-liga-portugal-2.png
portugal|portugal cup=2023-portugal-cup.png
portugal|primeira liga=2023-primeira-liga.png
portugal|super cup=2023-portugal-super-cup.png
portugal|u23 liga revelacao=2023-u23-liga-revelacao.png
portugal|women s campeonato nacional=2023-womens-campeonato-nacional.png
republic of korea|k league 1=2023-korea-k-league-1.png
romania|liga 1=2023-romania-liga-i.png
saudi arabia|king s cup=saudi-kings-cup-2024.png
saudi arabia|saudi professional league=2023-saudi-arabia-pro-league.png
scotland|championship=2023-scottish-championship.png
scotland|premiership=scotland-premiership.png
singapore|premier league=singapore-premier-league.png
slovakia|super liga=2023-slovakia-super-liga.png
slovenia|prva liga=2023-slovenia-prva-liga.png
south africa|premiership=south-african-premiership.png
spain|copa del rey=2023-copa-del-rey.png
spain|laliga=2023-spain-laliga.png
spain|laliga 2=2023-spain-laliga-2.png
spain|liga f=liga-f.png
spain|primera division rfef=2023-spain-primera-div-rfef.png
spain|segunda division rfef=2023-spain-segunda-div-rfef.png
sweden|allsvenskan=2023-sweden-allsvenskan.png
sweden|superettan=2023-sweden-superettan.png
sweden|svenska cupen=2023-svenska-cup.png
switzerland|challenge league=2024-swiss-challenge-league.png
switzerland|super league=2023-switzerland-super-league.png
turkiye|1st lig=2023-turkiye-1st-lig.png
turkiye|2nd lig=2023-turkiye-2nd-lig.png
turkiye|super lig=2024-turkish-super-lig.png
turkiye|turkiye cup=2023-turkiye-cup.png
uefa nations league|league a=uefa-nations-league-2024.png
uefa nations league|league b=uefa-nations-league-2024.png
uefa nations league|league c=uefa-nations-league-2024.png
uefa nations league|league d=uefa-nations-league-2024.png
uefa women s champions league|final stage=2024-womens-champions-league.png
uefa women s champions league|qualification=2024-womens-champions-league.png
ukraine|premier league=2023-ukraine-premier-league.png
uruguay|primera division=2023-uruguay-primera-division.png
usa|mls=2023-usa-mls.png
women s world cup qualification|uefa qualification=womens-world-cup-2027.png
world cup 2026|final=world-cup-ls-logo.png
world cup 2026|group a=world-cup-ls-logo.png
world cup 2026|group b=world-cup-ls-logo.png
world cup 2026|group c=world-cup-ls-logo.png
world cup 2026|group d=world-cup-ls-logo.png
world cup 2026|group e=world-cup-ls-logo.png
world cup 2026|group f=world-cup-ls-logo.png
world cup 2026|group g=world-cup-ls-logo.png
world cup 2026|group h=world-cup-ls-logo.png
world cup 2026|group i=world-cup-ls-logo.png
world cup 2026|group j=world-cup-ls-logo.png
world cup 2026|group k=world-cup-ls-logo.png
world cup 2026|group l=world-cup-ls-logo.png
world cup 2026|qf=world-cup-ls-logo.png
world cup 2026|r16=world-cup-ls-logo.png
world cup 2026|r32=world-cup-ls-logo.png
world cup 2026|sf=world-cup-ls-logo.png
world cup 2026|third place play off=world-cup-ls-logo.png
world cup qualification|world cup qualification uefa 2nd round=world-cup-ls-logo.png
world cup qualification|world cup qualifiers=world-cup-ls-logo.png
`;

/** Registry spellings that differ from the feed's own wording. */
const LABEL_ALIASES: Record<string, string> = {
  // "La Liga" is how the sheet writes it; the feed writes "LaLiga".
  "spain|la liga": "spain|laliga",
  "spain|la liga 2": "spain|laliga 2",
  // The sheet says "Turkey"; the feed says "Turkiye" and "Süper Lig".
  "turkey|super lig": "turkiye|super lig",
  // The sheet writes "Bundesliga 2"; the feed writes "2. Bundesliga".
  "germany|bundesliga 2": "germany|2 bundesliga",
  // Ordinal spelled out in the registry, numeric in the feed.
  "cyprus|first division": "cyprus|1st division",
  // The sheet says "South Korea"; the feed says "Republic of Korea".
  "south korea|k league 1": "republic of korea|k league 1",
  // Short form of the Belgian top flight.
  "belgium|pro league": "belgium|belgian pro league",
};

/** Folded comparison key: no case, no accents, no punctuation. */
export function leagueBadgeKey(label: string): string {
  return String(label || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

let index: Map<string, string> | null = null;

function badgeIndex(): Map<string, string> {
  if (index) return index;
  const map = new Map<string, string>();
  for (const line of TABLE.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const at = trimmed.indexOf("=");
    if (at <= 0) continue;
    map.set(trimmed.slice(0, at), trimmed.slice(at + 1));
  }
  index = map;
  return map;
}

/**
 * Badge URL for a registry league label, or null when the competition has no
 * artwork. `label` is the full sheet header ("Italy Serie A"); the country
 * prefix is part of the key because "Super League" alone is five competitions.
 */
export function resolveLeagueBadge(label: string): string | null {
  // `leagueBadgeKey` collapses everything to spaces, so "country|rest" is
  // rebuilt by trying every prefix split: country names are one to three
  // words, and the loop stops as soon as one of them has artwork.
  const words = leagueBadgeKey(label).split(" ").filter(Boolean);
  if (words.length < 2) return null;
  const map = badgeIndex();
  for (let cut = 1; cut < words.length; cut += 1) {
    const candidate = `${words.slice(0, cut).join(" ")}|${words.slice(cut).join(" ")}`;
    const file = map.get(LABEL_ALIASES[candidate] ?? candidate);
    if (file) return `${LEAGUE_BADGE_BASE}/${file}`;
  }
  return null;
}

/** The badge's file name without the host, for tests and debugging. */
export function resolveLeagueBadgeFile(label: string): string | null {
  const url = resolveLeagueBadge(label);
  return url ? url.slice(url.lastIndexOf("/") + 1) : null;
}

/**
 * Two-letter mark for a competition with no artwork.
 *
 * The Team Names page must never show an empty slot where a badge should be,
 * so an unknown league — including one the user typed a minute ago — gets a
 * monogram built from its own name.
 *
 *   - A code that carries its own number wins outright: "J1 League" is "J1".
 *   - Otherwise the last two meaningful words are used. That drops the
 *     country prefix without needing a list of countries, and it keeps
 *     "England Premier League" ("PL") apart from "England Championship"
 *     ("CH") — which prefix-first initials would not do.
 *   - Filler words ("del", "de", "the") are skipped, so "Copa del Rey" is
 *     "CR" rather than "CD".
 *   - One remaining word keeps its first two letters ("Bundesliga" → "BU"),
 *     because a single letter in a badge slot reads as a typo.
 */
const FILLER_WORDS = /^(the|of|de|del|du|da|dos|das|der|la|le|les|el|los|las|van|von)$/;

/**
 * Country prefixes, taken from the badge table itself rather than typed out
 * again. Every row is `country|competition`, so the left column is already the
 * list of countries this app has artwork for — one source of truth, and a
 * country added by the next crawl is recognised automatically.
 */
let countryIndex: Set<string> | null = null;

function countryPrefixes(): Set<string> {
  if (countryIndex) return countryIndex;
  const set = new Set<string>();
  for (const line of TABLE.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const at = trimmed.indexOf("=");
    const key = at > 0 ? trimmed.slice(0, at) : trimmed;
    const bar = key.indexOf("|");
    if (bar > 0) set.add(key.slice(0, bar));
  }
  countryIndex = set;
  return set;
}

export function leagueMonogram(label: string): string {
  const words = leagueBadgeKey(label).split(" ").filter(Boolean);
  if (words.length === 0) return "?";

  // "j1", "u21", "k3": the number is the part that distinguishes the league.
  const numbered = words.find((word) => /^[a-z]{1,3}\d{1,2}$/.test(word));
  if (numbered) return numbered.toUpperCase();

  // "K League 1" splits into "k", "league", "1" — the number still belongs
  // with the letter that precedes the word "league", so "K1" beats "L1".
  const last = words[words.length - 1];
  if (/^\d{1,2}$/.test(last)) {
    const letter = words.slice(0, -1).reverse().find((word) => /^[a-z]{1,3}$/.test(word));
    if (letter) return `${letter.toUpperCase()}${last}`;
  }

  // The country is the first word(s); it says nothing about which league this
  // is, so it goes before initials are picked. Leaving it in made
  // "England Championship" read "EC" instead of "CH".
  const countries = countryPrefixes();
  let body = words;
  for (let cut = Math.min(3, words.length - 1); cut >= 1; cut -= 1) {
    if (countries.has(words.slice(0, cut).join(" "))) {
      body = words.slice(cut);
      break;
    }
  }

  const meaningful = body.filter((word) => !FILLER_WORDS.test(word));
  const pool = meaningful.length ? meaningful : body;
  const tail = pool.slice(-2);
  const letters = tail.map((word) => word.replace(/[^a-z0-9]/g, "")[0] || "").join("");
  if (letters.length >= 2) return letters.toUpperCase();
  return (pool[pool.length - 1] || "?").slice(0, 2).toUpperCase();
}
