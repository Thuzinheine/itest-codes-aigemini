import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { loadRegistry } from "../lib/team-names.ts";
import {
  applyRegistryAutoCorrection,
  applyStrictLocalNameNormalization,
  correctTeamNameWithRegistry,
  findMatchingLeague,
  normalizeMyanmarDigits,
  normalizeMyanmarText,
  teamShortCode,
} from "../lib/myanmar-ocr-fix.ts";

describe("normalizeMyanmarText", () => {
  it("reorders reversed asat + dot-below (U+103A U+1037) to standard Unicode order (U+1037 U+103A)", () => {
    // Exact broken sequences observed in the user's real CSV export:
    assert.equal(normalizeMyanmarText("\u1016\u101B\u1014\u103A\u1037\u1016\u1010\u103A"), "ဖရန့်ဖတ်");
    assert.equal(normalizeMyanmarText("\u1019\u102D\u1014\u103A\u1037"), "မိန့်");
    assert.equal(normalizeMyanmarText("\u1018\u1014\u103A\u1037\u101C\u1031"), "ဘန့်လေ");
    // Must match canonical data/team-names.json code-point order!
    assert.equal(
      normalizeMyanmarText("ဘရန်\u103A\u1037ဖို့ဒ်"),
      "ဘရန့်ဖို့ဒ်"
    );
  });

  it("strips stray asat after AA/tall-AA (ဒါ်ဘီ -> ဒါဘီ) without breaking ေ+ါ် words", () => {
    assert.equal(normalizeMyanmarText("ဒ\u102B\u103Aဘီ"), "ဒါဘီ");
    assert.equal(normalizeMyanmarText("ဒေါ်"), "ဒေါ်");
    assert.equal(normalizeMyanmarText("ဖော်ကျူနာ"), "ဖော်ကျူနာ");
    assert.equal(normalizeMyanmarText("နော်တင်ဟမ်"), "နော်တင်ဟမ်");
  });

  it("normalizes stacked vowels, duplicate marks, and leading visual E", () => {
    assert.equal(normalizeMyanmarText("က\u102F\u102D"), "ကို");
    assert.equal(normalizeMyanmarText("မ\u103A\u103A"), "မ်");
    assert.equal(normalizeMyanmarText("\u1031လ"), "လေ");
    // Must NOT move valid ေ from လ in လေဆင်း!
    assert.equal(normalizeMyanmarText("လေဆင်း"), "လေဆင်း");
  });

  it("converts Myanmar digits to ASCII digits", () => {
    assert.equal(normalizeMyanmarDigits("၃ -၁၀"), "3 -10");
    assert.equal(normalizeMyanmarDigits("၉:၃၀"), "9:30");
  });
});

describe("correctTeamNameWithRegistry", () => {
  const registry = loadRegistry().registry;

  it("keeps exact canonical names and declared short aliases concise", () => {
    const city = correctTeamNameWithRegistry("မန်စီးတီး", "အင်္ဂလန် ပရီးမီးယားလိဂ်", registry);
    assert.equal(city.name, "မန်စီးတီး");
    assert.equal(city.corrected, false);

    const pool = correctTeamNameWithRegistry("လီဗာပူး", "အင်္ဂလန် ပရီးမီးယားလိဂ်", registry);
    assert.equal(pool.name, "လီဗာပူး");
    assert.equal(pool.corrected, false);
  });

  it("auto-corrects genuine Burmese OCR typos inside the matched league", () => {
    const brentAlias = correctTeamNameWithRegistry("ဘာရင်းဖို့ဒ်", "အင်္ဂလန် ပရီးမီးယားလိဂ်", registry);
    assert.equal(brentAlias.name, "ဘရင်းဖို့ဒ်");
    assert.equal(brentAlias.corrected, true);

    const brentCanonical = correctTeamNameWithRegistry("ဘရန့်ဖို့", "အင်္ဂလန် ပရီးမီးယားလိဂ်", registry);
    assert.equal(brentCanonical.name, "ဘရန့်ဖို့ဒ်");
    assert.equal(brentCanonical.corrected, true);

    const newcastle = correctTeamNameWithRegistry("နူးကပ်ဆယ်", "အင်္ဂလန် ပရီးမီးယားလိဂ်", registry);
    assert.equal(newcastle.name, "နယူးကာဆယ်");
    assert.equal(newcastle.corrected, true);

    const wolves = correctTeamNameWithRegistry("ဝုစာဟမ်တန်", "အင်္ဂလန် ချန်ပီယံရှစ်", registry);
    assert.equal(wolves.name, "ဝူဗာဟမ်တန်");
    assert.equal(wolves.corrected, true);
  });

  it("does not corrupt unknown lower-league or foreign clubs", () => {
    const rows = [
      { league: "ဂျာမန် ဘွန်ဒက်လီဂါ - ၁", homeTeam: "ဖရန်\u103A\u1037ဖတ်", awayTeam: "RB လစ်ဇီ" },
      { league: "အင်္ဂလန် ချန်ပီယံရှစ်", homeTeam: "ဒ\u102B\u103Aဘီ", awayTeam: "QPR" },
    ];
    const result = applyRegistryAutoCorrection(rows, registry);
    assert.equal(result.rows[0].homeTeam, "ဖရန့်ဖတ်");
    assert.equal(result.rows[0].awayTeam, "RB လစ်ဇီ");
    assert.equal(result.rows[1].homeTeam, "ဒါဘီ");
    assert.equal(result.rows[1].awayTeam, "QPR");
    assert.equal(result.correctedCount, 0);
  });

  it("snaps combining-mark-only variants and resolves Germany Bundesliga 1/2 Myanmar headers", () => {
    const coventry = correctTeamNameWithRegistry("ကိုဗင့်ထရီ", "အင်္ဂလန် ပရီးမီးယားလိဂ်", registry);
    assert.equal(coventry.name, "ကိုဗင်ထရီ");
    assert.equal(coventry.corrected, true);

    const watford = correctTeamNameWithRegistry("ဝတ့်ဖို့ဒ်", "အင်္ဂလန် ချန်ပီယံရှစ်", registry);
    assert.equal(watford.name, "ဝတ်ဖို့ဒ်");
    assert.equal(watford.corrected, true);

    const burnley = correctTeamNameWithRegistry("ဘန့်လေ", "အင်္ဂလန် ချန်ပီယံရှစ်", registry);
    assert.equal(burnley.name, "ဘန်လေ");
    assert.equal(burnley.corrected, true);

    const ger1 = correctTeamNameWithRegistry("မာဒီဘတ်", "ဂျာမနီ ဘွန်ဒက်လီဂါ - ၂", registry);
    assert.equal(ger1.name, "မာဒီဘတ်");

    const ger2 = correctTeamNameWithRegistry("ကာဇူဟီ", "ဂျာမနီ ဘွန်ဒက်လီဂါ - ၂", registry);
    assert.equal(ger2.name, "ကာဇူဟီ");

    const gerTop = correctTeamNameWithRegistry("မိန့်", "ဂျာမနီ ဘွန်ဒက်လီဂါ - ၁", registry);
    assert.equal(gerTop.name, "မိန့်");
  });

  it("builds short OCR keys and resolves them to the full canonical club", () => {
    assert.equal(teamShortCode("အာဆင်နယ်"), "အဆန");
    assert.equal(teamShortCode("ဘရန့်ဖို့ဒ်"), "ဘရဖ");
    assert.equal(teamShortCode("ဝက်ဖို့ဒ်"), "ဝဖ");

    const arsenal = correctTeamNameWithRegistry("အဆန", "England Premier League", registry);
    assert.equal(arsenal.name, "အာဆင်နယ်");
    assert.equal(arsenal.corrected, true);

    const brentford = correctTeamNameWithRegistry("ဘရဖ", "England Premier League", registry);
    assert.equal(brentford.name, "ဘရန့်ဖို့ဒ်");
    assert.equal(brentford.corrected, true);

    // Watford lives in the Championship, so the short key must resolve there
    // and never be confused with Brentford in the Premier League.
    const watford = correctTeamNameWithRegistry("ဝဖ", "England Championship", registry);
    assert.equal(watford.name, "ဝတ်ဖို့ဒ်");
    assert.equal(watford.corrected, true);

    // A separately read short key rescues a garbled full name …
    const rescued = correctTeamNameWithRegistry("ဘရန်း", "England Premier League", registry, "ဘရဖ");
    assert.equal(rescued.name, "ဘရန့်ဖို့ဒ်");
    assert.equal(rescued.corrected, true);

    // … and overrides a lookalike full name that resolved to another club.
    const lookalike = correctTeamNameWithRegistry("အာဆင်နယ်", "England Premier League", registry, "ဘရဖ");
    assert.equal(lookalike.name, "ဘရန့်ဖို့ဒ်");
    assert.equal(lookalike.corrected, true);
  });

  it("trusts the short key even when the league header or full name points to a lookalike club", () => {
    const allRegistryNames = (registry?.leagues ?? []).flatMap((lg) =>
      lg.teams.flatMap((t) => [t.name, ...t.aliases])
    );
    // Watford's canonical full name printed in a misread Championship header,
    // while the short key says Brentford (ဘရဖ). ဘရဖ is shared globally with
    // Bradford City, so the three name lists must corroborate Brentford
    // (it appears in 555mix) instead of guessing from name similarity.
    const lookalike = correctTeamNameWithRegistry(
      "ဝတ်ဖို့ဒ်",
      "England Championship",
      registry,
      "ဘရဖ",
      {
        teamNames: allRegistryNames,
        local: allRegistryNames,
        mix555: ["Brentford", "Arsenal"],
      }
    );
    assert.equal(lookalike.name, "ဘရန့်ဖို့ဒ်");
    assert.equal(lookalike.corrected, true);

    // Without corroborating Local/555mix evidence the ambiguous short key is
    // not guessed — the exact scanned name is kept.
    const noEvidence = correctTeamNameWithRegistry(
      "ဝတ်ဖို့ဒ်",
      "England Championship",
      registry,
      "ဘရဖ",
      { teamNames: allRegistryNames }
    );
    assert.equal(noEvidence.name, "ဝတ်ဖို့ဒ်");
    assert.equal(noEvidence.corrected, false);

    // The league header itself was misread as Premier League; ဝဖ is unique to
    // Watford across the whole registry, so global fallback still resolves it.
    const watford = correctTeamNameWithRegistry(
      "ဘရန်း",
      "England Premier League",
      registry,
      "ဝဖ"
    );
    assert.equal(watford.name, "ဝတ်ဖို့ဒ်");
    assert.equal(watford.corrected, true);

    // A short key shared by two clubs (both Manchester clubs = မခစ) must not
    // rewrite an exact full name.
    const city = correctTeamNameWithRegistry(
      "မန်ချက်စတာ စီးတီး",
      "England Premier League",
      registry,
      "မခစ"
    );
    assert.equal(city.name, "မန်ချက်စတာ စီးတီး");
    assert.equal(city.corrected, false);

    // An ambiguous short key must not override an unrelated exact full name.
    const ambiguous = correctTeamNameWithRegistry(
      "အာဆင်နယ်",
      "England Premier League",
      registry,
      "မခစ"
    );
    assert.equal(ambiguous.name, "အာဆင်နယ်");
    assert.equal(ambiguous.corrected, false);
  });

  it("prefers the separately read short key through applyRegistryAutoCorrection", () => {
    const fixed = applyRegistryAutoCorrection(
      [
        {
          league: "England Premier League",
          homeTeam: "ဘရန်း",
          awayTeam: "ချယ်လ်ဆီး",
          homeShort: "ဘရဖ",
          awayShort: "",
        },
      ],
      registry
    );
    assert.equal(fixed.rows[0].homeTeam, "ဘရန့်ဖို့ဒ်");
    assert.equal(fixed.rows[0].awayTeam, "ချဲလ်ဆီး");
  });

  it("rewrites a Brentford/Watford lookalike row from its short keys", () => {
    const fixed = applyRegistryAutoCorrection(
      [
        {
          league: "England Premier League",
          homeTeam: "ဝက်ဖို့ဒ်",
          awayTeam: "အာဆင်နယ်",
          homeShort: "ဘရဖ",
          awayShort: "အဆန",
        },
      ],
      registry
    );
    assert.equal(fixed.rows[0].homeTeam, "ဘရန့်ဖို့ဒ်");
    assert.equal(fixed.rows[0].awayTeam, "အာဆင်နယ်");
    assert.equal(fixed.correctedCount, 1);
  });
});

describe("applyStrictLocalNameNormalization", () => {
  const registry = loadRegistry().registry;

  it("never overwrites unfamiliar clubs with Brentford even when homeShort is ဘရဖ", () => {
    const res = applyStrictLocalNameNormalization(
      [
        {
          league: "ထိုင်းလိဂ် - 1",
          homeTeam: "ဘူရီရမ်",
          awayTeam: "ပါသမ်း Utd",
          homeShort: "ဘရဖ",
        } as any,
        {
          league: "စကော့တလန် ပရီးမီးယားလိဂ်",
          homeTeam: "ဒန်ဒီး Utd",
          awayTeam: "ဆဲတစ်",
          homeShort: "ဘရဖ",
        } as any,
        {
          league: "မော်ရိုကိုဘိုတိုလာပရို",
          homeTeam: "ဝိုင်ဒက်",
          awayTeam: "FAR",
        },
      ],
      registry
    );
    assert.equal(res.rows[0].homeTeam, "ဘူရီရမ်");
    assert.equal(res.rows[1].homeTeam, "ဒန်ဒီး Utd");
    assert.equal(res.rows[2].homeTeam, "ဝိုင်ဒက်");
    assert.equal(res.correctedCount, 0);
  });

  it("still snaps combining-mark-only variants inside a matched league and fixes Unicode order", () => {
    const res = applyStrictLocalNameNormalization(
      [
        {
          league: "အင်္ဂလန် ပရီးမီးယားလိဂ်",
          homeTeam: "ကိုဗင့်ထရီ",
          awayTeam: "ဘရန့်ဖို့ဒ်",
        },
      ],
      registry
    );
    assert.equal(res.rows[0].homeTeam, "ကိုဗင်ထရီ");
    assert.equal(res.rows[0].awayTeam, "ဘရန့်ဖို့ဒ်");
  });

  it("matches Scotland, Thailand, UAE, Israel, Oman, and Jordan league headers", () => {
    const leagues = [
      { league: "Scotland Premiership" },
      { league: "Thailand Thai League 1" },
      { league: "UAE Pro League" },
      { league: "Israel Premier League" },
      { league: "Oman Professional League" },
      { league: "Jordan Pro League" },
    ];
    assert.equal(findMatchingLeague("စကော့တလန် ပရီးမီးယားလိဂ်", leagues)?.league, "Scotland Premiership");
    assert.equal(findMatchingLeague("ထိုင်းလိဂ် - 1", leagues)?.league, "Thailand Thai League 1");
    assert.equal(findMatchingLeague("တိုင်းလိဂ် - 1", leagues)?.league, "Thailand Thai League 1");
    assert.equal(findMatchingLeague("UAE ပရိုလိဂ်", leagues)?.league, "UAE Pro League");
    assert.equal(findMatchingLeague("အစ္စရေးပရီးမီးယားလိဂ်", leagues)?.league, "Israel Premier League");
    assert.equal(findMatchingLeague("အိုမန် ပရော်ဖက်ရှင်နယ်လိဂ်", leagues)?.league, "Oman Professional League");
    assert.equal(findMatchingLeague("ဂျော်ဒန် ပရိုလိဂ်", leagues)?.league, "Jordan Pro League");
  });

  it("matches Local, 555mix, and LiveScores league names bidirectionally without tier/cup collisions", () => {
    const positivePairs: Array<[string, string]> = [
      ["Thai League 1", "Thailand Thai League"],
      ["Thai League 1", "Thailand Thai League 1"],
      ["Thai League 1", "ထိုင်းလိဂ် - 1"],
      ["Thai League 1", "ထိုင်းလိဂ်"],
      ["UAE Pro-League", "United Arab Emirates Pro League"],
      ["United Arab Emirates U23", "United Arab Emirates Pro League U23"],
      ["UAE Division 1 Group A", "United Arab Emirates Division 1"],
      ["Bahraini Premier League", "Bahrain Premier League"],
      ["Algerian Ligue Professionnelle 1", "Algeria Ligue 1"],
      ["Albania Super League", "Albania Kategoria Superiore"],
      ["Professional Tunisian League 1", "Tunisia Ligue I"],
      ["V League 1", "Vietnam V-League"],
      ["Greece Cup", "Greece Cup Final Stage"],
      ["Israel Cup", "Israel State Cup"],
      ["Hong Kong Senior Challenge Shield", "Hong Kong Senior Shield"],
      ["Saudi Super Cup", "Saudi Arabia Super Cup"],
      ["Turkey Cup", "Turkiye Cup: Qualification"],
      ["League One", "England League 1"],
      ["League Two", "England League 2"],
      ["Belgian Pro League", "Belgium Pro League"],
      ["Cypriot First Division", "Cyprus First Division"],
      ["Indian Super League", "India Super League"],
      ["Ukrainian Premier League", "Ukraine Premier League"],
      ["Swiss Super League", "Switzerland Super League"],
      ["Vanarama National League", "England National League"],
      ["English Premier League", "England Premier League"],
      ["Championship", "England Championship"],
      ["Jordan Premier League", "Jordan Pro League"],
      ["Botola Pro 1", "Morocco Botola Pro"],
      ["Liga Portugal 2", "Portugal Liga Portugal 2"],
      ["Spanish La Liga", "Spain La Liga"],
      ["German Bundesliga", "Germany Bundesliga"],
      ["French Ligue 1", "France Ligue 1"],
      ["Dutch Eredivisie", "Netherlands Eredivisie"],
      ["Turkish Super Lig", "Turkey Super Lig"],
      ["Italian Serie A", "Italy Serie A"],
      ["Italian Serie B", "Italy Serie B"],
      ["Egyptian Premier League", "Egypt Premier League"],
      ["Austrian Bundesliga", "Austria Bundesliga"],
      ["Indonesian Liga 1", "Indonesia Super League"],
    ];

    for (const [a, b] of positivePairs) {
      assert.equal(findMatchingLeague(a, [{ league: b }])?.league, b, `Expected "${a}" -> "${b}"`);
      assert.equal(findMatchingLeague(b, [{ league: a }])?.league, a, `Expected "${b}" -> "${a}"`);
    }

    const negativePairs: Array<[string, string]> = [
      ["Thai League 2", "Thailand Thai League 1"],
      ["Thai League 2", "Thai League 1"],
      ["Thailand Thai League Cup", "Thailand Thai League"],
      ["UAE U23", "UAE Pro-League"],
      ["UAE Division 1 Group A", "UAE Pro-League"],
      ["England League 1", "England League 2"],
      ["Wales Premier League", "England Premier League"],
      ["Turkey Cup", "Turkey Super Lig"],
      ["Israel Cup", "Israel Premier League"],
      ["Spain La Liga 2", "Spain La Liga"],
      ["Germany Bundesliga 2", "Germany Bundesliga"],
      ["Portugal Liga Portugal 2", "Portugal Primeira Liga"],
      ["Austria 2. Liga", "Austria Bundesliga"],
      ["Italy Serie B", "Italy Serie A"],
      ["Algeria Ligue 1", "France Ligue 1"],
      ["Tunisia Ligue I", "France Ligue 1"],
    ];

    for (const [a, b] of negativePairs) {
      assert.equal(findMatchingLeague(a, [{ league: b }]), null, `Expected "${a}" NOT to match "${b}"`);
      assert.equal(findMatchingLeague(b, [{ league: a }]), null, `Expected "${b}" NOT to match "${a}"`);
    }
  });
});
