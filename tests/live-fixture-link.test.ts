import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildLiveLeagueIndex,
  buildLiveTeamNameIndex,
  describeLiveFixture,
  isNonSeniorFixture,
  leaguesConflict,
  leaguesLikelySame,
  linkScannedFixtures,
  resolveRowLeague,
  type LiveFixtureLike,
  type ScannedLeagueLike,
} from "../src/lib/liveFixtureLink.ts";
import { buildMix555Catalog, mix555CatalogToRegistry } from "../lib/mix555.ts";

const registry: ScannedLeagueLike[] = [
  {
    league: "England Premier League",
    leagueAliases: ["အင်္ဂလန် ပရီးမီးယားလိဂ်"],
    teams: [
      { name: "ဘရိုက်တန်", aliases: ["Brighton & Hove Albion", "Brighton"] },
      { name: "အစ်ပွစ်ချ်", aliases: ["Ipswich Town", "Ipswich"] },
      { name: "အာဆင်နယ်", aliases: ["Arsenal"] },
      { name: "မန်ချက်စတာ ယူနိုက်တက်", aliases: ["Manchester United", "Man Utd"] },
      { name: "ဘရန့်ဖို့ဒ်", aliases: ["Brentford", "Brentford FC"] },
      { name: "နယူးကာဆယ် ယူနိုက်တက်", aliases: ["Newcastle United"] },
    ],
  },
  {
    league: "Italy Serie A",
    leagueAliases: ["အီတလီ စီးရီးအေ"],
    teams: [
      { name: "တိုရီနို", aliases: ["Torino"] },
      { name: "ကယ်ဂလီယာရီ", aliases: ["Cagliari"] },
    ],
  },
];

const leagues = [
  { id: "epl", name: "Premier League", country: "England" },
  { id: "seriea", name: "Serie A", country: "Italy" },
  { id: "epl2", name: "Premier League 2", country: "England" },
];

const fixture = (over: Partial<LiveFixtureLike> = {}): LiveFixtureLike => ({
  id: "1",
  leagueId: "epl",
  status: "finished",
  statusLabel: "FT",
  minute: null,
  kickoff: "2026-12-20T12:00:00.000Z",
  home: { name: "Brighton & Hove Albion", score: 1 },
  away: { name: "Ipswich Town", score: 0 },
  ...over,
});

describe("isNonSeniorFixture", () => {
  it("rejects youth, women's and reserve sides", () => {
    assert.equal(isNonSeniorFixture(fixture({ home: { name: "Fulham U18", score: 1 } })), true);
    assert.equal(isNonSeniorFixture(fixture({ home: { name: "Brighton W", score: 1 } })), true);
    assert.equal(isNonSeniorFixture(fixture({ away: { name: "Hoffenheim II", score: 0 } })), true);
    assert.equal(isNonSeniorFixture(fixture({ home: { name: "Chelsea Academy", score: 1 } })), true);
  });

  it("keeps the senior fixture", () => {
    assert.equal(isNonSeniorFixture(fixture()), false);
  });
});

describe("buildLiveTeamNameIndex", () => {
  it("finds a club by its Burmese name and by its English alias", () => {
    const index = buildLiveTeamNameIndex(registry);
    const byBurmese = index.get("ဘရိုက်တန်");
    const byEnglish = index.get("brighton hove albion");
    assert.equal(byBurmese?.english.includes("Brighton & Hove Albion"), true);
    assert.equal(byEnglish?.burmese, "ဘရိုက်တန်");
  });

  it("ignores a team that has no English spelling to match the feed on", () => {
    const index = buildLiveTeamNameIndex([
      { league: "Test", teams: [{ name: "လက်ဖက်", aliases: [] }] },
    ]);
    assert.equal(index.size, 0);
  });
});

describe("linkScannedFixtures", () => {
  it("links a Burmese row to its English live fixture", () => {
    const { hits } = linkScannedFixtures({
      rows: [{ league: "အင်္ဂလန် ပရီးမီးယားလိဂ်", homeTeam: "ဘရိုက်တန်", awayTeam: "အစ်ပွစ်ချ်" }],
      registry,
      fixtures: [fixture()],
      leagues,
    });
    assert.equal(hits.get(0)?.fixture.home.name, "Brighton & Hove Albion");
    assert.equal(hits.get(0)?.confidence, "exact");
  });

  it("does not link a senior row to its U18 fixture on the same day", () => {
    const { hits } = linkScannedFixtures({
      rows: [{ league: "အင်္ဂလန် ပရီးမီးယားလိဂ်", homeTeam: "ဘရန့်ဖို့ဒ်", awayTeam: "နယူးကာဆယ် ယူနိုက်တက်" }],
      registry,
      fixtures: [
        fixture({ id: "2", leagueId: "epl2", home: { name: "Brentford U18", score: 4 }, away: { name: "Crystal Palace U18", score: 1 } }),
        fixture({ id: "3", home: { name: "Brentford", score: 1 }, away: { name: "Newcastle United", score: 4 } }),
      ],
      leagues,
    });
    assert.equal(hits.get(0)?.fixture.id, "3");
  });

  it("matches U21 and Women fixtures only to rows in the same category", () => {
    const { hits, reasons, reasonMeta } = linkScannedFixtures({
      rows: [
        {
          league: "England Premier League U21",
          homeTeam: "Arsenal U21",
          homeTeamEn: "Arsenal U21",
          awayTeam: "Chelsea U21",
          awayTeamEn: "Chelsea U21",
        },
        {
          league: "England Women's Super League",
          homeTeam: "Arsenal Women",
          homeTeamEn: "Arsenal Women",
          awayTeam: "Chelsea Women",
          awayTeamEn: "Chelsea Women",
        },
        {
          league: "England Premier League",
          homeTeam: "Arsenal",
          homeTeamEn: "Arsenal",
          awayTeam: "Chelsea",
          awayTeamEn: "Chelsea",
        },
      ],
      registry: [],
      fixtures: [
        fixture({
          id: "u21",
          leagueId: "epl2",
          home: { name: "Arsenal U21", score: 2 },
          away: { name: "Chelsea U21", score: 1 },
        }),
        fixture({
          id: "w",
          leagueId: "epl2",
          home: { name: "Arsenal W", score: 1 },
          away: { name: "Chelsea W", score: 0 },
        }),
      ],
      leagues,
    });
    assert.equal(hits.get(0)?.fixture.id, "u21");
    assert.equal(hits.get(1)?.fixture.id, "w");
    // Senior row must NEVER match U21 or Women fixtures.
    assert.equal(hits.has(2), false);
    assert.equal(reasons.get(2), "no-fixture");
    assert.equal(reasonMeta?.get(2), "missing");
  });

  it("matches women's W-League rows against A-League Women feed fixtures", () => {
    assert.equal(leaguesLikelySame("Australia W-League", "Australia A-League Women"), true);
    assert.equal(leaguesConflict("Australia W-League", "Australia A-League Women"), false);

    const { hits, reasons } = linkScannedFixtures({
      rows: [
        {
          league: "Australia W-League",
          homeTeam: "WSဝမ်ဒါးရား (w)",
          homeTeamEn: "WS Wanderers (w)",
          awayTeam: "ကမ်ဘာရာUtd (w)",
          awayTeamEn: "Canberra United (w)",
          startTime: "2026-12-28T06:00:00Z",
          time: "12:30 PM",
        },
      ],
      registry: [],
      fixtures: [
        fixture({
          id: "1884874",
          leagueId: "aleague-w",
          kickoff: "2026-12-28T06:00:00.000Z",
          home: { name: "Western Sydney Wanderers FC W", score: null },
          away: { name: "Canberra United FC W", score: null },
        }),
      ],
      leagues: [{ id: "aleague-w", name: "A-League Women", country: "Australia" }],
    });

    assert.equal(reasons.get(0), undefined);
    assert.equal(hits.get(0)?.fixture.id, "1884874");
  });

  it("recovers slightly different English spellings via kickoff-time anchoring (Pass 1.5)", () => {
    const { hits, timeMatched } = linkScannedFixtures({
      rows: [
        {
          league: "Saudi Pro League",
          leagueEn: "Saudi Pro League",
          homeTeam: "Al-Hilal",
          homeTeamEn: "Al-Hilal",
          awayTeam: "Al-Ettifaq",
          awayTeamEn: "Al-Ettifaq",
          startTime: "2026-12-26T17:00:00Z",
        },
      ],
      registry: [],
      fixtures: [
        fixture({
          id: "saudi-1",
          leagueId: "saudi",
          kickoff: "2026-12-26T17:00:00Z",
          home: { name: "Al Hilal SFC", score: 3 },
          away: { name: "Al Ettifaq Club", score: 1 },
        }),
      ],
      leagues: [{ id: "saudi", name: "Saudi Professional League", country: "Saudi Arabia" }],
    });
    assert.equal(hits.get(0)?.fixture.id, "saudi-1");
    assert.equal(timeMatched?.has(0) || hits.get(0)?.confidence === "exact" || hits.get(0)?.confidence === "alias", true);
  });

  it("tags future unmatched rows as upcoming and youth unmatched rows as non-senior", () => {
    const farFuture = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const { reasonMeta } = linkScannedFixtures({
      rows: [
        {
          league: "Small Friendly",
          homeTeam: "Alpha FC",
          homeTeamEn: "Alpha FC",
          awayTeam: "Beta FC",
          awayTeamEn: "Beta FC",
          startTime: farFuture,
        },
        {
          league: "England U19 League",
          homeTeam: "Gamma U19",
          homeTeamEn: "Gamma U19",
          awayTeam: "Delta U19",
          awayTeamEn: "Delta U19",
        },
      ],
      registry: [],
      fixtures: [],
      leagues: [],
    });
    assert.equal(reasonMeta?.get(0), "upcoming");
    assert.equal(reasonMeta?.get(1), "non-senior");
  });

  it("skips a fixture whose competition disagrees with the row's league", () => {
    const { hits } = linkScannedFixtures({
      rows: [{ league: "အီတလီ စီးရီးအေ", homeTeam: "တိုရီနို", awayTeam: "ကယ်ဂလီယာရီ" }],
      registry,
      fixtures: [
        fixture({ id: "9", leagueId: "epl", home: { name: "Torino", score: 0 }, away: { name: "Cagliari", score: 0 } }),
      ],
      leagues,
    });
    assert.equal(hits.size, 0);
  });

  it("links an OCR-mangled league spelling when only one fixture carries the clubs", () => {
    const { hits } = linkScannedFixtures({
      // The sheet misread Italy as "အော်တလံ စီးရီးအေ"; no registry alias says
      // that, so the league may rank but never veto.
      rows: [{ league: "အော်တလံ စီးရီးအေ", homeTeam: "တိုရီနို", awayTeam: "ကယ်ဂလီယာရီ" }],
      registry,
      fixtures: [
        fixture({ id: "9", leagueId: "seriea", home: { name: "Torino", score: 2 }, away: { name: "Cagliari", score: 1 } }),
      ],
      leagues,
    });
    assert.equal(hits.get(0)?.fixture.id, "9");
  });

  it("recovers a league name OCR grazed on one syllable", () => {
    const index = buildLiveLeagueIndex(registry);
    assert.deepEqual(resolveRowLeague("အီတလီ စီးရီးအေ", index), {
      signature: "italy serie a",
      confident: true,
    });

    const grazed = resolveRowLeague("အော်တလံ စီးရီးအေ", index);
    assert.equal(grazed.signature, "italy serie a");
    // Guessed, so it may rank two fixtures but must never veto one.
    assert.equal(grazed.confident, false);
  });

  it("treats two spellings of one competition as the same league", () => {
    assert.equal(leaguesLikelySame("Spain La Liga 2", "Spain LaLiga 2"), true);
    assert.equal(leaguesLikelySame("Germany Bundesliga 2", "Germany 2. Bundesliga"), true);
    assert.equal(leaguesLikelySame("Turkey Super Lig", "Turkiye Süper Lig"), true);
    assert.equal(leaguesLikelySame("England Championship", "England Championship"), true);
  });

  it("forgives a nationality the feed spells out", () => {
    assert.equal(leaguesLikelySame("Belgium Pro League", "Belgium Belgian Pro League"), true);
    assert.equal(leaguesLikelySame("Netherlands Eredivisie", "Netherlands Dutch Eredivisie"), true);
    // A word that is not a nationality marks a different competition.
    assert.equal(leaguesLikelySame("England Championship", "England Championship North"), false);
    assert.equal(leaguesLikelySame("Netherlands Eredivisie", "Netherlands Women's Eredivisie"), false);
  });

  it("never merges two divisions of one competition", () => {
    assert.equal(leaguesLikelySame("Spain La Liga", "Spain LaLiga 2"), false);
    assert.equal(leaguesLikelySame("Germany Bundesliga", "Germany 2. Bundesliga"), false);
    assert.equal(leaguesLikelySame("England Premier League", "England Premier League 2"), false);
  });

  it("does not invent a league it has no business knowing", () => {
    const index = buildLiveLeagueIndex(registry);
    const unknown = resolveRowLeague("ဘရာဇီး ပထမတန်း", index);
    assert.equal(unknown.confident, false);
  });

  it("resolves the league spellings the real sheet prints and the ones it misreads", () => {
    // Three headers on the printed sheet come out damaged in a repeatable way.
    // Both the correct spelling and the damage are kept in the registry, so a
    // sheet read today and a sheet read before the prompt was tightened still
    // land on the same competition.
    const index = buildLiveLeagueIndex([
      {
        league: "Spain La Liga 2",
        leagueAliases: ["စပိန် လာလီဂါ - ၂", "စပိန် လာလီဂါ - 2"],
        teams: [],
      },
      {
        league: "Switzerland Super League",
        leagueAliases: ["ဆွစ်ဇာလန် စူပါလိဂ်", "ဆွစ်ဇာလန် စူပါလီဂ်"],
        teams: [],
      },
      {
        league: "Belgium Pro League",
        leagueAliases: ["ဘယ်လ်ဂျီယမ်လိဂ်", "ဘယ်လ်ဂျီယမ်လစ်ဂ်"],
        teams: [],
      },
    ]);
    for (const spelling of [
      "စပိန် လာလီဂါ - ၂",
      "စပိန် လာလီဂါ - 2",
      "ဆွစ်ဇာလန် စူပါလိဂ်",
      "ဆွစ်ဇာလန် စူပါလီဂ်",
      "ဘယ်လ်ဂျီယမ်လိဂ်",
      "ဘယ်လ်ဂျီယမ်လစ်ဂ်",
    ]) {
      const resolved = resolveRowLeague(spelling, index);
      assert.ok(resolved.signature, `${spelling} must resolve`);
      assert.notEqual(resolved.signature, spelling, `${spelling} must not stay unresolved`);
    }

    // "လိဂ်" (asat ga) and "လီဂ်" (long ii) are the same competition, never two.
    assert.equal(
      resolveRowLeague("ဆွစ်ဇာလန် စူပါလိဂ်", index).signature,
      resolveRowLeague("ဆွစ်ဇာလန် စူပါလီဂ်", index).signature
    );
    // A division number stays attached: the first division is not the second.
    assert.equal(resolveRowLeague("စပိန် လာလီဂါ - ၂", index).signature, "spain la liga 2");
  });

  it("refuses the fixture whose competition the registry contradicts", () => {
    const { hits } = linkScannedFixtures({
      rows: [{ league: "စင်နီ လာလီဂါ", homeTeam: "တိုရီနို", awayTeam: "ကယ်ဂလီယာရီ" }],
      registry,
      fixtures: [
        fixture({ id: "a", leagueId: "epl", home: { name: "Torino", score: 0 }, away: { name: "Cagliari", score: 0 } }),
        fixture({ id: "b", leagueId: "seriea", home: { name: "Torino", score: 3 }, away: { name: "Cagliari", score: 1 } }),
      ],
      leagues,
    });
    // Both clubs belong to Italy Serie A in the registry, so the Premier League
    // pairing is a different competition and is refused; the surviving fixture
    // is then unambiguous.
    assert.equal(hits.get(0)?.fixture.id, "b");
  });

  it("reports rows whose clubs are not in the registry", () => {
    const { hits, unresolved, reasons } = linkScannedFixtures({
      rows: [{ league: "အင်္ဂလန် ပရီးမီးယားလိဂ်", homeTeam: "အစ်ဝှစ်", awayTeam: "မန်ယူ" }],
      registry,
      fixtures: [fixture()],
      leagues,
    });
    assert.equal(hits.size, 0);
    assert.deepEqual(unresolved, [0]);
    assert.equal(reasons.get(0), "registry");
  });

  it("tells a known club with no fixture apart from an unknown club", () => {
    const { hits, unresolved, reasons } = linkScannedFixtures({
      rows: [
        { league: "အင်္ဂလန် ပရီးမီးယားလိဂ်", homeTeam: "အာဆင်နယ်", awayTeam: "မန်ချက်စတာ ယူနိုက်တက်" },
      ],
      registry,
      fixtures: [fixture()],
      leagues,
    });
    assert.equal(hits.size, 0);
    assert.deepEqual(unresolved, []);
    // Both clubs are known, so this row is teachable neither by a rename nor by
    // an alias — the feed simply had no such match.
    assert.equal(reasons.get(0), "no-fixture");
  });

  it("explains an equally good pair as ambiguous", () => {
    const { reasons } = linkScannedFixtures({
      rows: [{ league: "အင်္ဂလန် ပရီးမီးယားလိဂ်", homeTeam: "ဘရိုက်တန်", awayTeam: "အစ်ပွစ်ချ်" }],
      registry,
      fixtures: [fixture({ id: "a" }), fixture({ id: "b" })],
      leagues,
    });
    assert.equal(reasons.get(0), "ambiguous");
  });

  it("recovers a mangled club when the other club plays only once", () => {
    const { hits } = linkScannedFixtures({
      // "ဘာစီလိုနာ" is not spelled in the registry test data; the opponent is.
      rows: [{ league: "အင်္ဂလန် ပရီးမီးယားလိဂ်", homeTeam: "အာဆင်နယ်", awayTeam: "ဝူဗာဟမ်တန်" }],
      registry,
      fixtures: [
        fixture({ id: "4", home: { name: "Arsenal", score: 2 }, away: { name: "Manchester United", score: 1 } }),
        fixture({ id: "5", home: { name: "Brighton & Hove Albion", score: 0 }, away: { name: "Ipswich Town", score: 2 } }),
      ],
      leagues,
    });
    // Arsenal appears in exactly one Premier League fixture, so the opponent is
    // settled by the calendar rather than by the unreadable spelling.
    assert.equal(hits.get(0)?.fixture.id, "4");
    assert.equal(hits.get(0)?.confidence, "guess");
  });

  it("keeps the dash when the known club appears more than once", () => {
    const { hits, reasons } = linkScannedFixtures({
      rows: [{ league: "အင်္ဂလန် ပရီးမီးယားလိဂ်", homeTeam: "အာဆင်နယ်", awayTeam: "ဝူဗာဟမ်တန်" }],
      registry,
      fixtures: [
        fixture({ id: "4", home: { name: "Arsenal", score: 2 }, away: { name: "Manchester United", score: 1 } }),
        fixture({ id: "5", home: { name: "Arsenal", score: null }, away: { name: "Ipswich Town", score: 2 } }),
      ],
      leagues,
    });
    // Two possible opponents: the rescue pass must not gamble on either.
    assert.equal(hits.size, 0);
    assert.equal(reasons.get(0), "registry");
  });

  it("links both clubs when only one is an exact registry name", () => {
    const { hits } = linkScannedFixtures({
      rows: [{ league: "အင်္ဂလန် ပရီးမီးယားလိဂ်", homeTeam: "အာဆင်နယ်", awayTeam: "မန်ချက်စတာ ယူနိုက်တက်" }],
      registry,
      fixtures: [
        fixture({ id: "4", home: { name: "Arsenal", score: 2 }, away: { name: "Manchester United", score: 1 } }),
      ],
      leagues,
    });
    assert.equal(hits.get(0)?.fixture.id, "4");
  });

  it("leaves an ambiguous pair unlinked instead of picking one", () => {
    const { hits } = linkScannedFixtures({
      rows: [{ league: "အင်္ဂလန် ပရီးမီးယားလိဂ်", homeTeam: "ဘရိုက်တန်", awayTeam: "အစ်ပွစ်ချ်" }],
      registry,
      fixtures: [
        fixture({ id: "a" }),
        fixture({ id: "b" }),
      ],
      leagues,
    });
    assert.equal(hits.size, 0);
  });

  it("explains a row that prints one club twice as a misread", () => {
    const { hits, reasons } = linkScannedFixtures({
      rows: [{ league: "အင်္ဂလန် ပရီးမီးယားလိဂ်", homeTeam: "ဘရိုက်တန်", awayTeam: "ဘရိုက်တန်" }],
      registry,
      fixtures: [fixture()],
      leagues,
    });
    assert.equal(hits.size, 0);
    // A club cannot play itself, so the dash must blame the sheet, not the feed.
    assert.equal(reasons.get(0), "duplicate");
  });

  it("does not treat LiveScore and Flashscore spellings of one fixture as ambiguous", () => {
    const { hits, reasons } = linkScannedFixtures({
      rows: [{ league: "အင်္ဂလန် ပရီးမီးယားလိဂ်", homeTeam: "ဘရိုက်တန်", awayTeam: "အစ်ပွစ်ချ်" }],
      registry,
      fixtures: [
        fixture({
          id: "ls",
          home: { name: "Brighton & Hove Albion", score: 1 },
          away: { name: "Ipswich Town", score: 0 },
        }),
        fixture({
          id: "fs",
          home: { name: "Brighton", score: 1 },
          away: { name: "Ipswich", score: 0 },
        }),
      ],
      leagues,
    });
    assert.equal(reasons.get(0), undefined);
    assert.equal(hits.get(0)?.fixture.id, "ls");
  });

  it("dedupes two feeds printing the same match with one identical club at the same kick-off", () => {
    const portugalRegistry: ScannedLeagueLike[] = [
      {
        league: "Portugal Liga Portugal 2",
        teams: [
          { name: "AFS", aliases: ["AVS", "AVS Futebol SAD", "AFS Vila das Aves"] },
          { name: "ပေါ်တို B", aliases: ["FC Porto B", "Porto B"] },
        ],
      },
    ];
    const { hits, reasons } = linkScannedFixtures({
      rows: [
        {
          league: "Liga Portugal 2",
          homeTeam: "AVS ဖူတီဘော",
          homeTeamEn: "AVS Futebol SAD",
          awayTeam: "ပေါ်တိုB",
          awayTeamEn: "Porto B",
          startTime: "2026-12-27T14:00:00Z",
        },
      ],
      registry: portugalRegistry,
      fixtures: [
        fixture({
          id: "ls",
          leagueId: "pt2",
          kickoff: "2026-12-27T14:00:00.000Z",
          home: { name: "AVS Futebol SAD", score: 2 },
          away: { name: "FC Porto B", score: 3 },
        }),
        fixture({
          id: "fs",
          leagueId: "pt2",
          kickoff: "2026-12-27T14:00:00.000Z",
          home: { name: "AFS", score: 2 },
          away: { name: "FC Porto B", score: 3 },
        }),
      ],
      leagues: [{ id: "pt2", name: "Liga Portugal 2", country: "Portugal" }],
    });
    assert.equal(reasons.get(0), undefined);
    assert.equal(hits.get(0)?.fixture.id, "ls");
  });

  it("links when one feed omits the directional half of a competition name", () => {
    const afcRegistry: ScannedLeagueLike[] = [
      {
        league: "AFC Champions League Elite",
        teams: [
          { name: "Al-နက်ဆာ", aliases: ["Al-Nassr"] },
          { name: "Al-ဝါဆယ်", aliases: ["Al-Wasl"] },
        ],
      },
    ];
    assert.equal(leaguesConflict("AFC Champions League Elite", "Asia AFC Champions League Elite: West"), false);
    assert.equal(leaguesConflict("AFC Champions League Elite: West", "Asia AFC Champions League Elite: East"), true);
    const { hits, reasons } = linkScannedFixtures({
      rows: [
        {
          league: "AFC Champions League Elite",
          homeTeam: "Al-နက်ဆာ",
          homeTeamEn: "Al-Nassr",
          awayTeam: "Al-ဝါဆယ်",
          awayTeamEn: "Al-Wasl",
          startTime: "2026-12-27T16:00:00Z",
        },
      ],
      registry: afcRegistry,
      fixtures: [
        fixture({
          id: "acl",
          leagueId: "acl",
          kickoff: "2026-12-27T16:00:00.000Z",
          home: { name: "Al Nassr", score: 1 },
          away: { name: "Al-Wasl", score: 2 },
        }),
      ],
      leagues: [{ id: "acl", name: "AFC Champions League Elite: West", country: "Asia" }],
    });
    assert.equal(reasons.get(0), undefined);
    assert.equal(hits.get(0)?.fixture.id, "acl");
  });

  it("keeps both spellings when the Burmese cell and English companion point at different clubs", () => {
    const { hits } = linkScannedFixtures({
      rows: [
        {
          league: "အင်္ဂလန် ပရီးမီးယားလိဂ်",
          homeTeam: "ဘရိုက်တန်",
          awayTeam: "အာဆင်နယ်",
          awayTeamEn: "Ipswich Town",
        },
      ],
      registry,
      fixtures: [fixture()],
      leagues,
    });
    assert.equal(hits.get(0)?.fixture.away.name, "Ipswich Town");
  });

  it("borrows English names from a same-clock bilingual companion for a blank Local row", () => {
    const { hits, reasons } = linkScannedFixtures({
      rows: [
        {
          league: "အင်္ဂလန် ပရီးမီးယားလိဂ်",
          homeTeam: "ဘရိုက်တန်",
          awayTeam: "အစ်ပွစ်ချ်",
          time: "7:00",
        },
      ],
      registry: [],
      fixtures: [fixture({ kickoff: "2026-12-26T12:30:00.000Z" })],
      leagues,
      companions: [
        {
          league: "England Premier League",
          homeTeam: "ဘရိုက်တန်",
          homeTeamEn: "Brighton & Hove Albion",
          awayTeam: "အစ်ပွစ်ချ်",
          awayTeamEn: "Ipswich Town",
          startTime: "2026-12-26T12:30:00.000Z",
          time: "7:00 PM",
        },
      ],
    });
    assert.equal(reasons.get(0), undefined);
    assert.equal(hits.get(0)?.fixture.home.name, "Brighton & Hove Albion");
  });

  it("borrows from a same-clock companion and reports the learned pair", () => {
    const { hits, bridged } = linkScannedFixtures({
      rows: [
        {
          league: "အင်္ဂလန် ပရီးမီးယားလိဂ်",
          homeTeam: "ဘရိုက်တန်",
          awayTeam: "အစ်ပွစ်ချ်",
          time: "7:30",
        },
      ],
      registry: [],
      fixtures: [fixture({ kickoff: "2026-12-26T12:30:00.000Z" })],
      leagues,
      companions: [
        {
          league: "England Premier League",
          homeTeam: "ဘရိုက်တန်",
          homeTeamEn: "Brighton & Hove Albion",
          awayTeam: "အစ်ပွစ်ချ်",
          awayTeamEn: "Ipswich Town",
          startTime: "2026-12-26T12:30:00.000Z",
          time: "7:00 PM",
        },
      ],
    });
    assert.equal(hits.size, 1);
    assert.equal(bridged?.get(0)?.homeTeamEn, "Brighton & Hove Albion");
    assert.equal(bridged?.get(0)?.awayTeamEn, "Ipswich Town");
  });

  it("does not borrow from a companion at another kick-off clock", () => {
    const { hits, reasons } = linkScannedFixtures({
      rows: [
        {
          league: "အင်္ဂလန် ပရီးမီးယားလိဂ်",
          homeTeam: "ဘရိုက်တန်",
          awayTeam: "အစ်ပွစ်ချ်",
          time: "9:30",
        },
      ],
      registry: [],
      fixtures: [fixture({ kickoff: "2026-12-26T12:30:00.000Z" })],
      leagues,
      companions: [
        {
          league: "England Premier League",
          homeTeam: "ဘရိုက်တန်",
          homeTeamEn: "Brighton & Hove Albion",
          awayTeam: "အစ်ပွစ်ချ်",
          awayTeamEn: "Ipswich Town",
          startTime: "2026-12-26T12:30:00.000Z",
          time: "7:00 PM",
        },
      ],
    });
    assert.equal(hits.size, 0);
    assert.equal(reasons.get(0), "registry");
  });

  it("does not treat Italy Serie B as a reserve league", () => {
    const serieBRegistry: ScannedLeagueLike[] = [
      {
        league: "Italy Serie B",
        leagueAliases: ["Serie B"],
        teams: [
          { name: "Avellino", aliases: ["US Avellino"] },
          { name: "Juve Stabia", aliases: ["SS Juve Stabia"] },
        ],
      },
    ];
    const { hits } = linkScannedFixtures({
      rows: [
        {
          league: "Italy Serie B",
          homeTeam: "Avellino",
          awayTeam: "Juve Stabia",
          startTime: "2026-12-26T16:15:00Z",
        },
      ],
      registry: serieBRegistry,
      fixtures: [
        fixture({
          id: "serie-b",
          leagueId: "serie-b",
          home: { name: "Avellino", score: null },
          away: { name: "Juve Stabia", score: null },
        }),
      ],
      leagues: [{ id: "serie-b", name: "Serie B", country: "Italy" }],
    });
    assert.equal(hits.get(0)?.fixture.id, "serie-b");
  });

  it("treats Welsh Premier League and Wales JD Cymru Premier as the same competition", () => {
    assert.equal(leaguesLikelySame("Welsh Premier League", "Wales JD Cymru Premier"), true);
    assert.equal(leaguesConflict("Welsh Premier League", "Wales JD Cymru Premier"), false);
  });

  it("links acronyms such as TNS to The New Saints", () => {
    const welshRegistry: ScannedLeagueLike[] = [
      {
        league: "Welsh Premier League",
        leagueAliases: ["Wales JD Cymru Premier"],
        teams: [
          { name: "Connahs Quay Nomads FC", aliases: ["Connah's Quay"] },
          { name: "The New Saints", aliases: ["TNS"] },
        ],
      },
    ];
    const { hits } = linkScannedFixtures({
      rows: [
        {
          league: "Welsh Premier League",
          homeTeam: "Connahs Quay Nomads FC",
          homeTeamEn: "Connahs Quay Nomads FC",
          awayTeam: "The New Saints",
          awayTeamEn: "The New Saints",
          startTime: "2026-12-26T14:30:00Z",
        },
      ],
      registry: welshRegistry,
      fixtures: [
        fixture({
          id: "cymru",
          leagueId: "cymru",
          home: { name: "Connah's Quay", score: null },
          away: { name: "TNS", score: null },
        }),
      ],
      leagues: [{ id: "cymru", name: "JD Cymru Premier", country: "Wales" }],
    });
    assert.equal(hits.get(0)?.fixture.id, "cymru");
  });

  it("rescues a Standard Liege row whose learned alias shadows the richer registry spelling", () => {
    const belgianRegistry: ScannedLeagueLike[] = [
      {
        league: "Belgium Pro League",
        leagueAliases: ["Belgian Pro League", "ဘယ်လ်ဂျီယံလိဂ်"],
        teams: [
          { name: "စတန်းဒက် လိဒ်", aliases: ["Standard Liege"] },
          { name: "စိန့်ဂဲလွိုက်", aliases: ["Saint Gilloise", "Union St.Gilloise"] },
        ],
      },
      {
        league: "",
        teams: [{ name: "ယူနီယံစိန့်", aliases: ["Saint Gilloise"] }],
      },
    ];
    const { hits, bridged } = linkScannedFixtures({
      rows: [
        {
          league: "ဘယ်လ်ဂျီယံလိဂ်",
          homeTeam: "စတန်းဒက် လိဒ်",
          homeTeamEn: "Standard Liege",
          awayTeam: "ယူနီယံစိန့်",
          time: "2:15",
        },
      ],
      registry: belgianRegistry,
      fixtures: [
        fixture({
          id: "short",
          leagueId: "bel",
          kickoff: "2026-12-26T19:45:00.000Z",
          home: { name: "St. Liege", score: null },
          away: { name: "Royale Union SG", score: null },
        }),
        fixture({
          id: "full",
          leagueId: "bel",
          kickoff: "2026-12-26T19:45:00.000Z",
          home: { name: "Standard Liege", score: null },
          away: { name: "Union St.Gilloise", score: null },
        }),
      ],
      leagues: [{ id: "bel", name: "Belgian Pro League", country: "Belgium" }],
      companions: [
        {
          league: "Belgian Pro League",
          homeTeam: "စတန်းဒက်လီဂီ",
          homeTeamEn: "Standard Liege",
          awayTeam: "စိန့်ဂဲလွိုက်",
          awayTeamEn: "Saint Gilloise",
          startTime: "2026-12-26T19:45:00Z",
          time: "2:15 AM",
        },
      ],
    });
    assert.equal(hits.get(0)?.fixture.id, "full");
    assert.equal(bridged?.get(0)?.awayTeamEn, "Saint Gilloise");
  });

  it("links a renamed/placeholder opponent when the other club, league and kick-off match", () => {
    const belgianRegistry: ScannedLeagueLike[] = [
      {
        league: "Belgium Pro League",
        leagueAliases: ["Belgian Pro League"],
        teams: [
          { name: "LaLouviere", aliases: ["LaLouviere"] },
          { name: "Red Star Waasland", aliases: ["Red Star Waasland"] },
        ],
      },
    ];
    const { hits } = linkScannedFixtures({
      rows: [
        {
          league: "Belgian Pro League",
          homeTeam: "LaLouviere",
          homeTeamEn: "LaLouviere",
          awayTeam: "Red Star Waasland",
          awayTeamEn: "Red Star Waasland",
          startTime: "2026-12-26T19:45:00Z",
        },
      ],
      registry: belgianRegistry,
      fixtures: [
        fixture({
          id: "bel",
          leagueId: "bel",
          kickoff: "2026-12-26T19:45:00.000Z",
          home: { name: "Raal La Louviere", score: null },
          away: { name: "SK Beveren", score: null },
        }),
      ],
      leagues: [{ id: "bel", name: "Belgian Pro League", country: "Belgium" }],
    });
    assert.equal(hits.get(0)?.fixture.id, "bel");
  });
});

describe("linkScannedFixtures — both clubs misread", () => {
  // Mirrors the real sheet: the printed names are recognizable but neither is
  // the registry spelling, and the competition lists exactly one fixture that
  // fits both at once.
  const championship: ScannedLeagueLike[] = [
    {
      league: "England Championship",
      leagueAliases: ["အင်္ဂလန် ချန်ပီယံရှစ်"],
      teams: [
        { name: "Bristol ဘရစ္စတိုး", aliases: ["Bristol City", "Bristol", "ဘရစ္စတိုး စီးတီး"] },
        { name: "Cardiff ကာဒစ်ဖ်", aliases: ["Cardiff City", "Cardiff", "ကာဒစ်ဖ် စီးတီး", "ကာဒစ်"] },
        { name: "Birmingham ဘာမင်ဂမ်", aliases: ["Birmingham City"] },
      ],
    },
  ];
  const championshipLeagues = [{ id: "cha", name: "Championship", country: "England" }];
  const championshipFixtures: LiveFixtureLike[] = [
    {
      id: "bristol-cardiff",
      leagueId: "cha",
      status: "finished",
      statusLabel: "FT",
      minute: null,
      kickoff: "2026-12-20T12:00:00.000Z",
      home: { name: "Bristol City", score: 1 },
      away: { name: "Cardiff City", score: 4 },
    },
    {
      id: "birmingham-westham",
      leagueId: "cha",
      status: "finished",
      statusLabel: "FT",
      minute: null,
      kickoff: "2026-12-20T12:30:00.000Z",
      home: { name: "Birmingham City", score: 0 },
      away: { name: "West Ham United", score: 2 },
    },
  ];

  it("pairs the row when both spellings point at one fixture", () => {
    const { hits } = linkScannedFixtures({
      rows: [
        { league: "အင်္ဂလန် ချန်ပီယံရှစ်", homeTeam: "ဘရွတ်တိုင်တီး", awayTeam: "ကားဘက်" },
      ],
      registry: championship,
      fixtures: championshipFixtures,
      leagues: championshipLeagues,
    });
    assert.equal(hits.get(0)?.fixture.id, "bristol-cardiff");
    assert.equal(hits.get(0)?.confidence, "guess");
  });

  it("refuses a pair the registry files in another competition", () => {
    const { hits } = linkScannedFixtures({
      rows: [
        { league: "အင်္ဂလန် ချန်ပီယံရှစ်", homeTeam: "ဘရွတ်တိုင်တီး", awayTeam: "ကားဘက်" },
      ],
      registry: championship,
      fixtures: [championshipFixtures[0]],
      // The same fixture labelled as a different division: the registry says both
      // clubs belong to the Championship, so this cannot be their match.
      leagues: [{ id: "cha", name: "Premier League", country: "England" }],
    });
    assert.equal(hits.size, 0);
  });
});

describe("describeLiveFixture", () => {
  it("prints the score while live and the state label", () => {
    const out = describeLiveFixture(
      fixture({ status: "live", statusLabel: "63'", home: { name: "A", score: 2 }, away: { name: "B", score: 1 } }),
      "mm"
    );
    assert.equal(out.score, "2 - 1");
    assert.equal(out.state, "63'");
    assert.equal(out.tone, "live");
    assert.equal(out.winner, null);
  });

  it("prints the final score once finished", () => {
    const out = describeLiveFixture(fixture({ status: "finished" }), "en");
    assert.equal(out.score, "1 - 0");
    assert.equal(out.state, "FT");
    assert.equal(out.tone, "done");
    assert.equal(out.winner, "home");
  });

  it("names a finished match in Burmese with the whole phrase, not the bare ပြီ", () => {
    // "ပြီး" alone is a grammatical particle, not a state. On a results column
    // it left the reader guessing whether the match was finished, and it read
    // as a truncated word. The label now says what the row is.
    const out = describeLiveFixture(fixture({ status: "finished" }), "mm");
    assert.equal(out.state, "ပွဲပြီးရလဒ်");
    assert.notEqual(out.state, "ပြီ");
    assert.notEqual(out.state, "ပြီး");
  });

  it("names the away winner and a draw", () => {
    const away = describeLiveFixture(
      fixture({
        status: "finished",
        home: { name: "A", score: 0 },
        away: { name: "B", score: 2 },
      }),
      "en"
    );
    assert.equal(away.winner, "away");
    const draw = describeLiveFixture(
      fixture({
        status: "finished",
        home: { name: "A", score: 1 },
        away: { name: "B", score: 1 },
      }),
      "en"
    );
    assert.equal(draw.winner, "draw");
  });

  it("shows a kick-off clock before play starts", () => {
    const out = describeLiveFixture(
      fixture({ status: "scheduled", home: { name: "A", score: null }, away: { name: "B", score: null } }),
      "en"
    );
    assert.equal(out.tone, "wait");
    assert.equal(out.state, "NS");
    assert.match(out.score, /^\d{1,2}:\d{2} (AM|PM)$/);
    assert.equal(out.clock, out.score);
  });

  it("says nothing when there is no fixture", () => {
    assert.deepEqual(describeLiveFixture(null, "mm"), {
      score: "",
      state: "",
      tone: "other",
      clock: "",
      winner: null,
    });
  });

  it("links bilingual 555mix rows using homeTeamEn/awayTeamEn even when absent from Local registry", () => {
    const res = linkScannedFixtures({
      rows: [
        {
          league: "ဂရိ စူပါလိဂ်",
          leagueEn: "Greece Super League A",
          homeTeam: "အိုလံပီယာကို့",
          homeTeamEn: "Olympiakos",
          awayTeam: "AEKအေသင်",
          awayTeamEn: "AEK Athens",
        },
      ],
      registry: [],
      fixtures: [
        fixture({
          id: "gr-1",
          leagueId: "greece-sl",
          status: "live",
          home: { name: "Olympiakos", score: 2 },
          away: { name: "AEK Athens", score: 1 },
        }),
      ],
      leagues: [{ id: "greece-sl", name: "Super League", country: "Greece" }],
    });
    assert.equal(res.hits.get(0)?.fixture.id, "gr-1");
    assert.equal(res.reasons.size, 0);
  });

  it("links a 555mix row once the registry carries the live feed's league name", () => {
    // 555mix prints "UAE Pro-League"; LiveScores prints "United Arab Emirates
    // Pro League". Both clubs match exactly, so the old league veto must not
    // leave the row without a score.
    const res = linkScannedFixtures({
      rows: [
        {
          league: "UAE Pro-League",
          homeTeam: "ဟက်တာ",
          homeTeamEn: "Hatta",
          awayTeam: "ယူနိုက်တက်ဒူဘိုင်း",
          awayTeamEn: "United FC",
        },
      ],
      registry: [
        {
          league: "United Arab Emirates Pro League",
          leagueAliases: ["UAE Pro-League"],
          teams: [
            { name: "ဟက်တာ", aliases: ["Hatta"] },
            { name: "ယူနိုက်တက်ဒူဘိုင်း", aliases: ["United FC"] },
          ],
        },
      ],
      fixtures: [
        fixture({
          id: "uae-1",
          leagueId: "uae",
          home: { name: "Hatta", score: 1 },
          away: { name: "United FC", score: 0 },
        }),
      ],
      leagues: [{ id: "uae", name: "Pro League", country: "United Arab Emirates" }],
    });
    assert.equal(res.hits.get(0)?.fixture.id, "uae-1");
    assert.equal(res.reasons.size, 0);
  });

  it("does not double a country the live league name already starts with", () => {
    // LiveScores sends country "Turkiye" and name "Turkiye Cup: Qualification";
    // concatenating both made "turkiye turkiye cup qualification", which never
    // matched the registry's "Turkiye Cup: Qualification".
    const res = linkScannedFixtures({
      rows: [
        {
          league: "Turkey Cup",
          homeTeam: "ကီဆိုင်ရိုရမ်ဂူကူ",
          homeTeamEn: "Keciorengucu",
          awayTeam: "ကော့ကဲလီစပေါ",
          awayTeamEn: "Kocaelispor",
        },
      ],
      registry: [
        {
          league: "Turkiye Cup: Qualification",
          leagueAliases: ["Turkey Cup"],
          teams: [
            { name: "ကီဆိုင်ရိုရမ်ဂူကူ", aliases: ["Keciorengucu"] },
            { name: "ကော့ကဲလီစပေါ", aliases: ["Kocaelispor"] },
          ],
        },
      ],
      fixtures: [
        fixture({
          id: "tr-1",
          leagueId: "trcup",
          home: { name: "Keciorengucu", score: null },
          away: { name: "Kocaelispor", score: null },
        }),
      ],
      leagues: [{ id: "trcup", name: "Turkiye Cup: Qualification", country: "Turkiye" }],
    });
    assert.equal(res.hits.get(0)?.fixture.id, "tr-1");
    assert.equal(res.reasons.size, 0);
  });
});

describe("U23 fixture linking", () => {
  const u23Registry: ScannedLeagueLike[] = [
    {
      league: "United Arab Emirates Pro League U23",
      leagueAliases: ["United Arab Emirates U23"],
      teams: [
        { name: "Al Wasl U23", aliases: [] },
        { name: "Ajman SCC U23", aliases: ["Ajman U23"] },
        { name: "Baniyas SC U23", aliases: ["Bani Yas U23"] },
        { name: "Al Ittihad Kalba U23", aliases: ["Ittihad Kalba U23"] },
        { name: "Dubai United U23", aliases: ["United FC U23"] },
        { name: "Hatta Club U23", aliases: ["Hatta U23"] },
      ],
    },
  ];
  const u23Leagues = [
    { id: "fs-u23", name: "Pro League U23", country: "United Arab Emirates" },
  ];

  it("links a U23 555mix row to its Flashscore fixture, including aliases", () => {
    const res = linkScannedFixtures({
      rows: [
        {
          league: "United Arab Emirates U23",
          homeTeam: "Baniyas SC U23",
          homeTeamEn: "Baniyas SC U23",
          awayTeam: "Al Ittihad Kalba U23",
          awayTeamEn: "Al Ittihad Kalba U23",
        },
      ],
      registry: u23Registry,
      fixtures: [
        fixture({
          id: "fs-u23-1",
          leagueId: "fs-u23",
          status: "scheduled",
          statusLabel: "NS",
          home: { name: "Bani Yas U23", score: null },
          away: { name: "Ittihad Kalba U23", score: null },
        }),
      ],
      leagues: u23Leagues,
    });
    assert.equal(res.hits.get(0)?.fixture.id, "fs-u23-1");
    assert.equal(res.reasons.size, 0);
  });

  it("does not link a senior row to a U23 fixture with the same club prefix", () => {
    const res = linkScannedFixtures({
      rows: [
        {
          league: "United Arab Emirates Pro League",
          homeTeam: "Al Wasl",
          homeTeamEn: "Al Wasl",
          awayTeam: "Ajman SCC",
          awayTeamEn: "Ajman SCC",
        },
      ],
      registry: [
        {
          league: "United Arab Emirates Pro League",
          teams: [
            { name: "Al Wasl", aliases: [] },
            { name: "Ajman SCC", aliases: ["Ajman"] },
          ],
        },
      ],
      fixtures: [
        fixture({
          id: "fs-u23-2",
          leagueId: "fs-u23",
          status: "scheduled",
          statusLabel: "NS",
          home: { name: "Al Wasl U23", score: null },
          away: { name: "Ajman U23", score: null },
        }),
      ],
      leagues: u23Leagues,
    });
    assert.equal(res.hits.size, 0);
  });

  it("does not link a U23 row to a senior fixture without the U23 marker", () => {
    const res = linkScannedFixtures({
      rows: [
        {
          league: "United Arab Emirates U23",
          homeTeam: "Al Wasl U23",
          homeTeamEn: "Al Wasl U23",
          awayTeam: "Ajman SCC U23",
          awayTeamEn: "Ajman SCC U23",
        },
      ],
      registry: u23Registry,
      fixtures: [
        fixture({
          id: "fs-u23-3",
          leagueId: "fs-u23",
          status: "scheduled",
          statusLabel: "NS",
          home: { name: "Al Wasl", score: null },
          away: { name: "Ajman", score: null },
        }),
      ],
      leagues: u23Leagues,
    });
    assert.equal(res.hits.size, 0);
  });
});

describe("555mix registry aliases bridge Flashscore/LiveScore spellings", () => {
  const rawEntry = (
    id: number,
    league: string,
    home: string,
    away: string
  ) => ({
    raw: {
      id,
      league: { name: league },
      home: { name: home, engName: home },
      away: { name: away, engName: away },
    },
    firstSeenAt: 1000,
  });
  const entries = [
    rawEntry(1, "Hong Kong Senior Challenge Shield", "Tai Po FC", "Eastern FC"),
    rawEntry(2, "Israel Cup", "Hapoel Jerusalem", "Hapoel Haifa"),
    rawEntry(3, "V.League 1", "Cong An Ha Noi", "TDTT Bac Ninh"),
    rawEntry(4, "UAE Division 1 Group A", "Emirates Club", "Dubba Al-Husun"),
    rawEntry(5, "UAE Division 1 Group A", "Al Arabi(UAE)", "Forte Virtus"),
    rawEntry(6, "Bahraini Premier League", "Al-Ittifaq", "A Ali CSC"),
    rawEntry(7, "Oman Sultan Cup", "Al-Nasr(OMA)", "Fnjaa"),
    rawEntry(8, "Algerian Ligue Professionnelle 1", "USM Alger", "MC Alger"),
  ];
  const catalog = buildMix555Catalog(entries).leagues;
  const registry = mix555CatalogToRegistry(catalog, {});
  const rows = entries.map((entry) => ({
    league: entry.raw.league.name,
    leagueEn: entry.raw.league.name,
    homeTeam: entry.raw.home.name,
    homeTeamEn: entry.raw.home.engName,
    awayTeam: entry.raw.away.name,
    awayTeamEn: entry.raw.away.engName,
  }));
  const dayLeagues = [
    { id: "hk", name: "Senior Shield", country: "Hong Kong" },
    { id: "il", name: "State Cup", country: "Israel" },
    { id: "vn", name: "V-League", country: "Vietnam" },
    { id: "ae1", name: "Division 1", country: "United Arab Emirates" },
    { id: "bh", name: "Premier League", country: "Bahrain" },
    { id: "om", name: "Sultan Cup", country: "Oman" },
    { id: "dz", name: "Ligue 1", country: "Algeria" },
  ];
  const dayFixtures = [
    { id: "hk-1", leagueId: "hk", home: "Tai Po", away: "Eastern AA" },
    { id: "il-1", leagueId: "il", home: "Hapoel Jerusalem", away: "Hapoel Haifa" },
    { id: "vn-1", leagueId: "vn", home: "Cong An Ha Noi", away: "Bac Ninh" },
    { id: "ae1-1", leagueId: "ae1", home: "Emirates Club", away: "Dibba Al Hisn" },
    { id: "ae1-2", leagueId: "ae1", home: "Al Arabi", away: "Forte Virtus" },
    { id: "bh-1", leagueId: "bh", home: "Al Ittifaq BHR", away: "Ali CSC" },
    { id: "om-1", leagueId: "om", home: "Al Nasr", away: "Fanja SC" },
    { id: "dz-1", leagueId: "dz", home: "USM Alger", away: "MC Alger" },
  ].map((item) =>
    fixture({
      id: item.id,
      leagueId: item.leagueId,
      status: "scheduled",
      statusLabel: "NS",
      home: { name: item.home, score: null },
      away: { name: item.away, score: null },
    })
  );

  it("keeps the displayed 555mix league and club names untouched", () => {
    const hk = catalog.find((l) => l.league === "Hong Kong Senior Challenge Shield");
    assert.ok(hk);
    assert.equal(hk.teams.find((t) => t.engName === "Tai Po FC")?.engName, "Tai Po FC");
  });

  it("links all eight rows that Flashscore fallback fills", () => {
    const res = linkScannedFixtures({
      rows,
      registry,
      fixtures: dayFixtures,
      leagues: dayLeagues,
    });
    assert.equal(res.reasons.size, 0);
    assert.equal(res.hits.size, rows.length);
    assert.deepEqual(
      rows.map((_, index) => res.hits.get(index)?.fixture.id),
      dayFixtures.map((item) => item.id)
    );
  });

  /**
   * The test above still leans on the curated name maps inside
   * `mix555CatalogToRegistry`. Those maps only cover leagues and clubs someone
   * already noticed, so a new competition arrives unlinkable until a person
   * edits a file. This test strips that help away: the registry is built from
   * the feed's own raw spellings, with no aliases and no canonical names, and
   * every row must still reach its fixture on fuzzy matching alone.
   */
  it("links the same rows with no curated names or aliases at all", () => {
    const rawRegistry = entries.map((entry) => ({
      league: entry.raw.league.name,
      leagueAliases: [] as string[],
      teams: [
        { name: entry.raw.home.name, aliases: [] as string[] },
        { name: entry.raw.away.name, aliases: [] as string[] },
      ],
    }));
    const res = linkScannedFixtures({
      rows,
      registry: rawRegistry,
      fixtures: dayFixtures,
      leagues: dayLeagues,
    });
    assert.deepEqual(
      rows.map((_, index) => res.hits.get(index)?.fixture.id),
      dayFixtures.map((item) => item.id)
    );
    assert.equal(res.reasons.size, 0);
  });
});
