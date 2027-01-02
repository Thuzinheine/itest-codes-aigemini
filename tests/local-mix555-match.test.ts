import test from "node:test";
import assert from "node:assert/strict";
import {
  applyApprovedLocalMix555Matches,
  enrichLocalScanWithMix555,
  type LocalMix555RowLike,
} from "../lib/local-mix555-match.ts";
import type { Mix555CatalogLeague } from "../lib/mix555.ts";
import type { TeamNamesRegistry } from "../lib/team-names-types.ts";
import type { TeamOverride } from "../lib/team-overrides.ts";

const makeOverride = (partial: Partial<TeamOverride> & { teamName: string; league: string }): TeamOverride => ({
  id: `ov-${partial.league}-${partial.teamName}`,
  ownerId: "user-1",
  action: "upsert",
  originalName: "",
  aliases: [],
  ...partial,
});

const emptyRegistry: TeamNamesRegistry = {
  schemaVersion: 1,
  updatedAt: "",
  leagues: [],
};

test("precedence: existing user override beats 555mix live and catalog without creating suggestions", () => {
  const rows: LocalMix555RowLike[] = [
    {
      league: "အင်္ဂလန် ပရီးမီးယား",
      time: "9:30 PM",
      homeTeam: "မန်စီး",
      awayTeam: "အာဆင်နယ်",
    },
  ];
  const mix555Rows: LocalMix555RowLike[] = [
    {
      league: "England Premier League",
      leagueEn: "England Premier League",
      time: "9:30 PM",
      homeTeam: "မန်စီးတီး",
      homeTeamEn: "Manchester City",
      awayTeam: "အာဆင်နယ်",
      awayTeamEn: "Arsenal",
    },
  ];
  const userOverrides: TeamOverride[] = [
    makeOverride({
      league: "အင်္ဂလန် ပရီးမီးယား",
      teamName: "မန်စီးတီး (Custom)",
      aliases: ["မန်စီး", "Man City"],
    }),
  ];

  const result = enrichLocalScanWithMix555({
    rows,
    mix555Rows,
    mix555Catalog: [],
    localRegistry: emptyRegistry,
    userOverrides,
  });

  assert.equal(result.stats.keptLocalOverrides, 1);
  assert.equal(result.suggestions.length, 0);
  // Override's English alias is stamped onto homeTeam; awayTeam gets 555mix English.
  assert.equal(result.rows[0].homeTeamEn, "Man City");
  assert.equal(result.rows[0].awayTeamEn, "Arsenal");
  assert.equal(result.rows[0].leagueEn, "England Premier League");
});

test("exact/skeleton match-pair auto-links and stamps English names with zero suggestions", () => {
  const rows: LocalMix555RowLike[] = [
    {
      league: "Spain La Liga",
      time: "11:00 PM",
      homeTeam: "ရီးရဲလ်မက်ဒရစ်",
      awayTeam: "ဘာစီလိုနာ",
    },
  ];
  const mix555Rows: LocalMix555RowLike[] = [
    {
      league: "Spain La Liga",
      leagueEn: "Spain La Liga",
      time: "11:00 PM",
      homeTeam: "ရီးရဲလ်မက်ဒရစ်",
      homeTeamEn: "Real Madrid",
      awayTeam: "ဘာစီလိုနာ",
      awayTeamEn: "Barcelona",
    },
  ];

  const result = enrichLocalScanWithMix555({
    rows,
    mix555Rows,
    mix555Catalog: [],
    localRegistry: emptyRegistry,
    userOverrides: [],
  });

  assert.equal(result.stats.autoLinkedPairs, 1);
  assert.equal(result.stats.autoLinkedTeams, 2);
  assert.equal(result.suggestions.length, 0);
  assert.equal(result.rows[0].homeTeamEn, "Real Madrid");
  assert.equal(result.rows[0].awayTeamEn, "Barcelona");
  assert.equal(result.rows[0].leagueEn, "Spain La Liga");
});

test("unique anchor rescue auto-applies the fixture team for an unambiguous clock-matched row", () => {
  const rows: LocalMix555RowLike[] = [
    {
      league: "England Premier League",
      time: "8:00 PM",
      homeTeam: "လီဗာပူး",
      awayTeam: "ဘရိုက်", // shortened/nickname spelling (OCR noise)
    },
  ];
  const mix555Rows: LocalMix555RowLike[] = [
    {
      league: "England Premier League",
      leagueEn: "England Premier League",
      time: "20:00",
      homeTeam: "လီဗာပူး",
      homeTeamEn: "Liverpool",
      awayTeam: "ဘရိုက်တန်",
      awayTeamEn: "Brighton",
    },
  ];

  const result = enrichLocalScanWithMix555({
    rows,
    mix555Rows,
    mix555Catalog: [],
    localRegistry: emptyRegistry,
    userOverrides: [],
  });

  assert.equal(result.stats.autoLinkedPairs, 1);
  assert.equal(result.stats.autoLinkedTeams, 2);
  // Away side was OCR-garbled but the fixture is unambiguous (time+league+home anchor),
  // so the fixture's team name is applied directly instead of left as garbage.
  assert.equal(result.rows[0].homeTeam, "လီဗာပူး");
  assert.equal(result.rows[0].awayTeam, "ဘရိုက်တန်");
  assert.equal(result.rows[0].homeTeamEn, "Liverpool");
  assert.equal(result.rows[0].awayTeamEn, "Brighton");
  assert.equal(result.suggestions.length, 0);
});

test("ambiguous anchor (same club in two 555mix fixtures) does not guess", () => {
  const rows: LocalMix555RowLike[] = [
    {
      league: "Cup",
      time: "7:00 PM",
      homeTeam: "အာဆင်နယ်",
      awayTeam: "ထူးခြားသစ်", // completely unrelated name
    },
  ];
  const mix555Rows: LocalMix555RowLike[] = [
    {
      league: "Cup A",
      leagueEn: "Cup A",
      time: "7:00 PM",
      homeTeam: "အာဆင်နယ်",
      homeTeamEn: "Arsenal",
      awayTeam: "ဘရန့်ဖို့ဒ်",
      awayTeamEn: "Brentford",
    },
    {
      league: "Cup B",
      leagueEn: "Cup B",
      time: "9:00 PM",
      homeTeam: "အာဆင်နယ်",
      homeTeamEn: "Arsenal",
      awayTeam: "ဖူလ်ဟမ်",
      awayTeamEn: "Fulham",
    },
  ];

  const result = enrichLocalScanWithMix555({
    rows,
    mix555Rows,
    mix555Catalog: [],
    localRegistry: emptyRegistry,
    userOverrides: [],
  });

  assert.equal(result.stats.autoLinkedPairs, 0);
  assert.equal(result.suggestions.length, 0);
  assert.equal(result.rows[0].awayTeamEn, undefined);
});

test("multi-day 555mix catalog auto-links exact matches and suggests close matches within league scope", () => {
  const catalog: Mix555CatalogLeague[] = [
    {
      league: "Italy Serie A",
      engName: "Italy Serie A",
      aliases: ["Serie A"],
      firstSeenAt: 1,
      lastSeenAt: 2,
      teams: [
        {
          name: "ဂျူဗင်တပ်",
          engName: "Juventus",
          aliases: [],
          firstSeenAt: 1,
          lastSeenAt: 2,
          matchCount: 5,
        },
        {
          name: "အင်တာမီလန်",
          engName: "Inter Milan",
          aliases: [],
          firstSeenAt: 1,
          lastSeenAt: 2,
          matchCount: 5,
        },
      ],
    },
  ];
  const localRegistry: TeamNamesRegistry = {
    schemaVersion: 1,
    updatedAt: "",
    leagues: [
      {
        league: "Italy Serie A",
        leagueAliases: [],
        teams: [{ name: "အခြားအသင်း", aliases: [] }],
      },
    ],
  };

  const rows: LocalMix555RowLike[] = [
    {
      league: "Serie A",
      homeTeam: "ဂျူဗင်တပ်", // exact match in catalog
      awayTeam: "အင်တာမီလ", // slight OCR drop -> catalog review suggestion
    },
  ];

  const result = enrichLocalScanWithMix555({
    rows,
    mix555Rows: [],
    mix555Catalog: catalog,
    localRegistry,
    userOverrides: [],
  });

  assert.equal(result.stats.autoLinkedTeams, 1);
  assert.equal(result.rows[0].homeTeamEn, "Juventus");
  assert.equal(result.rows[0].leagueEn, "Italy Serie A");
  assert.equal(result.suggestions.length, 1);
  assert.equal(result.suggestions[0].source, "mix555-catalog");
  assert.equal(result.suggestions[0].canonicalTeam, "အင်တာမီလန်");
  assert.equal(result.suggestions[0].engName, "Inter Milan");
  assert.equal(result.suggestions[0].leagueInLocal, true);
});

test("applyApprovedLocalMix555Matches updates names and English fields without mutating originals", () => {
  const original: LocalMix555RowLike[] = [
    {
      league: "England Premier League",
      homeTeam: "လီဗာပူး",
      awayTeam: "ဘရိုက်",
    },
  ];
  // No clock match and a weak away name keeps this as a suggestion (anchor-only,
  // not both) so we can verify applyApprovedLocalMix555Matches applies it without
  // mutating originals.
  const enriched = enrichLocalScanWithMix555({
    rows: original,
    mix555Rows: [
      {
        league: "England Premier League",
        leagueEn: "England Premier League",
        time: "9:00 PM",
        homeTeam: "လီဗာပူး",
        homeTeamEn: "Liverpool",
        awayTeam: "ဘရိုက်တန်",
        awayTeamEn: "Brighton",
      },
    ],
    mix555Catalog: [],
    localRegistry: emptyRegistry,
    userOverrides: [],
  });

  // With no clock and a partial away name, enrichment may auto-apply (both-match)
  // or emit a suggestion (anchor-only) depending on similarity. Either is safe;
  // the invariant we care about is: originals never mutated, and apply works.
  const applied = applyApprovedLocalMix555Matches(enriched.rows, enriched.suggestions);

  assert.equal(original[0].awayTeam, "ဘရိုက်");
  // Enrichment must not mutate the original input row.
  assert.equal(original[0].homeTeam, "လီဗာပူး");
  // Applied result carries English enrichment.
  assert.equal(applied[0].homeTeamEn, "Liverpool");
  assert.equal(applied[0].leagueEn, "England Premier League");
  // Away name ends up corrected either by auto-apply or by applying suggestions.
  const finalAway = enriched.suggestions.length > 0 ? applied[0].awayTeam : enriched.rows[0].awayTeam;
  assert.equal(finalAway, "ဘရိုက်တန်");
});

test("odds conflict flag covers all four price cells (Body 2 and G↓ too)", () => {
  const fixture: LocalMix555RowLike = {
    league: "England Premier League",
    leagueEn: "England Premier League",
    time: "9:30 PM",
    homeTeam: "လီဗာပူး",
    homeTeamEn: "Liverpool",
    awayTeam: "အာဆင်နယ်",
    awayTeamEn: "Arsenal",
    handicap: "1 -70",
    awayOdds: "1 +50",
    goalLine: "3 -20",
    goalDown: "3 +10",
  };
  const awayBodyRow: LocalMix555RowLike = {
    league: "England Premier League",
    time: "9:30 PM",
    homeTeam: "လီဗာပူး",
    awayTeam: "အာဆင်နယ်",
    handicap: "1 -70",
    awayOdds: "1 +30",
    goalLine: "3 -20",
    goalDown: "3 +10",
  };
  const bodyResult = enrichLocalScanWithMix555({
    rows: [awayBodyRow],
    mix555Rows: [fixture],
    mix555Catalog: [],
    localRegistry: emptyRegistry,
    userOverrides: [],
  });
  assert.equal(bodyResult.rowChecks[0].status, "conflict");
  assert.equal(bodyResult.rowChecks[0].conflictReason, "awayOdds");

  const goalDownRow: LocalMix555RowLike = {
    ...awayBodyRow,
    awayOdds: "1 +50",
    goalDown: "3 -30",
  };
  const goalResult = enrichLocalScanWithMix555({
    rows: [goalDownRow],
    mix555Rows: [fixture],
    mix555Catalog: [],
    localRegistry: emptyRegistry,
    userOverrides: [],
  });
  assert.equal(goalResult.rowChecks[0].status, "conflict");
  assert.equal(goalResult.rowChecks[0].conflictReason, "goalDown");

  const cleanRow: LocalMix555RowLike = {
    ...awayBodyRow,
    awayOdds: "1 +50",
  };
  const cleanResult = enrichLocalScanWithMix555({
    rows: [cleanRow],
    mix555Rows: [fixture],
    mix555Catalog: [],
    localRegistry: emptyRegistry,
    userOverrides: [],
  });
  assert.equal(cleanResult.rowChecks[0].status, "auto");
  assert.equal(cleanResult.rowChecks[0].conflictReason, null);
});

test("cross-league alias collision does not hijack an EPL anchor match (Aston Villa vs Liverpool)", () => {
  const registry: TeamNamesRegistry = {
    schemaVersion: 1,
    updatedAt: "",
    leagues: [
      {
        league: "အင်္ဂလန် ပရီးမီးယားလိဂ်",
        leagueAliases: ["England Premier League", "EPL"],
        teams: [
          { name: "အက်စတွန်ဗီလာ", aliases: ["Aston Villa", "Villa", "ဗီလာ"] },
          { name: "လီဗာပူး", aliases: ["Liverpool"] },
        ],
      },
      {
        league: "အင်္ဂလန် လိဂ်တူး",
        leagueAliases: ["England League Two"],
        teams: [
          { name: "စတီဗန်းနေ့ဘရော့", aliases: ["Stevenage Borough", "စက်ဗင်အေ"] },
        ],
      },
    ],
  };

  const rows: LocalMix555RowLike[] = [
    {
      league: "အင်္ဂလန် ပရီးမီးယားလိဂ်",
      time: "2:45",
      homeTeam: "စက်ဗင်အေ", // bad OCR read of A ဗီလာ; collides with Stevenage alias in another league
      awayTeam: "လီဗာပူး",
    },
  ];
  const mix555Rows: LocalMix555RowLike[] = [
    {
      league: "အင်္ဂလန် ပရီးမီးယားလိဂ်",
      leagueEn: "England Premier League",
      time: "2:45",
      homeTeam: "အက်စတွန်ဗီလာ",
      homeTeamEn: "Aston Villa",
      awayTeam: "လီဗာပူး",
      awayTeamEn: "Liverpool",
    },
  ];

  const result = enrichLocalScanWithMix555({
    rows,
    mix555Rows,
    mix555Catalog: [],
    localRegistry: registry,
    userOverrides: [],
  });

  assert.equal(result.stats.autoLinkedPairs, 1);
  assert.equal(result.rows[0].awayTeam, "လီဗာပူး");
  // Must resolve to Aston Villa (EPL fixture/registry), NOT Stevenage.
  assert.equal(result.rows[0].homeTeam, "အက်စတွန်ဗီလာ");
  assert.equal(result.rows[0].homeTeamEn, "Aston Villa");
  assert.equal(result.rows[0].awayTeamEn, "Liverpool");
  assert.equal(result.rowChecks[0].status, "auto");
});

test("flags wrong-league-team when a League 1 club appears on an EPL row without 555mix", () => {
  const registry: TeamNamesRegistry = {
    schemaVersion: 1,
    updatedAt: "",
    leagues: [
      {
        league: "အင်္ဂလန် ပရီးမီးယားလိဂ်",
        leagueAliases: ["English Premier League", "EPL"],
        teams: [
          { name: "အက်စတွန်ဗီလာ", aliases: ["Aston Villa", "ဗီလာ"] },
          { name: "လီဗာပူး", aliases: ["Liverpool"] },
        ],
      },
      {
        league: "England League 1",
        leagueAliases: ["EFL League One"],
        teams: [
          { name: "စတီဗန်းနေ့ဘရော့", aliases: ["Stevenage Borough", "စက်ဗင်အေ"] },
        ],
      },
    ],
  };

  const result = enrichLocalScanWithMix555({
    rows: [
      {
        league: "English Premier League",
        time: "2:45",
        homeTeam: "စက်ဗင်အေ",
        awayTeam: "လီဗာပူး",
      },
    ],
    mix555Rows: [],
    mix555Catalog: [],
    localRegistry: registry,
    userOverrides: [],
  });

  const issues = result.rowChecks[0].scanIssues ?? [];
  assert.equal(issues.some((i) => i.code === "wrong-league-team" && i.field === "homeTeam"), true);
  assert.equal(issues.some((i) => i.field === "awayTeam"), false);
});

test("recovers Aston Villa from unique EPL Liverpool anchor on 12h clock wrap and ignores noisy nameAltHome", () => {
  const registry: TeamNamesRegistry = {
    schemaVersion: 1,
    updatedAt: "",
    leagues: [
      {
        league: "အင်္ဂလန် ပရီးမီးယားလိဂ်",
        leagueAliases: ["English Premier League", "EPL"],
        teams: [
          { name: "အက်စတွန်ဗီလာ", aliases: ["Aston Villa", "ဗီလာ"] },
          { name: "အဲဗာတန်", aliases: ["Everton"] },
          { name: "လီဗာပူး", aliases: ["Liverpool"] },
        ],
      },
      {
        league: "England League 1",
        leagueAliases: ["EFL League One"],
        teams: [
          { name: "စတီဗန်းနေ့ဘရော့", aliases: ["Stevenage Borough", "စက်ဗင်အေ"] },
        ],
      },
    ],
  };

  const result = enrichLocalScanWithMix555({
    rows: [
      {
        league: "English Premier League",
        time: "2:45",
        homeTeam: "စက်ဗင်အေ",
        awayTeam: "လီဗာပူး",
        nameAltHome: "အဲဗာတန်",
      },
    ],
    mix555Rows: [
      {
        league: "အင်္ဂလန် ပရီးမီးယားလိဂ်",
        leagueEn: "English Premier League",
        time: "14:45",
        homeTeam: "အက်စတွန်ဗီလာ",
        homeTeamEn: "Aston Villa",
        awayTeam: "လီဗာပူး",
        awayTeamEn: "Liverpool",
      },
      {
        league: "အင်္ဂလန် ပရီးမီးယားလိဂ်",
        leagueEn: "English Premier League",
        time: "21:00",
        homeTeam: "အဲဗာတန်",
        homeTeamEn: "Everton",
        awayTeam: "ချဲလ်ဆီး",
        awayTeamEn: "Chelsea",
      },
    ],
    mix555Catalog: [],
    localRegistry: registry,
    userOverrides: [],
  });

  assert.equal(result.rows[0].homeTeam, "အက်စတွန်ဗီလာ");
  assert.equal(result.rows[0].awayTeam, "လီဗာပူး");
  assert.equal(result.rowChecks[0].scanIssues ?? undefined, undefined);
});

test("ignores cross-league user override and flags wrong-league စက်ဗင်အေ on EPL row", () => {
  const registry: TeamNamesRegistry = {
    schemaVersion: 1,
    updatedAt: "",
    leagues: [
      {
        league: "England Premier League",
        leagueAliases: ["English Premier League", "အင်္ဂလန် ပရီးမီးယားလိဂ်"],
        teams: [
          { name: "ဘုန်းမောက်", aliases: ["Bournemouth", "AFC ဘုန်းမောက်"] },
          { name: "ဘရိုက်တန်", aliases: ["Brighton"] },
          { name: "အာဆင်နယ်", aliases: ["Arsenal"] },
          { name: "ချဲလ်ဆီး", aliases: ["Chelsea"] },
          { name: "လီဗာပူး", aliases: ["Liverpool"] },
          { name: "မန်စီးတီး", aliases: ["Manchester City"] },
        ],
      },
      {
        league: "England League 1",
        leagueAliases: ["EFL League One"],
        teams: [
          { name: "စတီဗန်းနေ့ဘရော့", aliases: ["Stevenage Borough", "စက်ဗင်အေ"] },
        ],
      },
    ],
  };

  const result = enrichLocalScanWithMix555({
    rows: [
      {
        league: "England Premier League",
        time: "9:00",
        homeTeam: "ဘုန်းမောက်",
        awayTeam: "စက်ဗင်အေ",
      },
    ],
    mix555Rows: [],
    mix555Catalog: [],
    localRegistry: registry,
    userOverrides: [
      {
        id: "ov_1",
        ownerId: "u1",
        action: "upsert",
        league: "England League 1",
        teamName: "စတီဗန်းနေ့ဘရော့",
        originalName: "စတီဗန်းနေ့ဘရော့",
        aliases: ["Stevenage Borough", "စက်ဗင်အေ"],
      },
    ],
  });

  const issues = result.rowChecks[0].scanIssues ?? [];
  assert.equal(issues.some((i) => i.code === "wrong-league-team" && i.field === "awayTeam"), true);
  assert.equal(issues.some((i) => i.field === "homeTeam"), false);
});

test("flags unknown-league-team on awayTeam စက်ဗင်အေ even when homeTeam matched the catalog (status !== no-match)", () => {
  const registry: TeamNamesRegistry = {
    schemaVersion: 1,
    updatedAt: "",
    leagues: [
      {
        league: "England Premier League",
        leagueAliases: ["English Premier League", "အင်္ဂလန် ပရီးမီးယားလိဂ်"],
        teams: [
          { name: "ဘုန်းမောက်", aliases: ["Bournemouth", "AFC ဘုန်းမောက်"] },
          { name: "ဘရိုက်တန်", aliases: ["Brighton"] },
          { name: "အာဆင်နယ်", aliases: ["Arsenal"] },
          { name: "ချဲလ်ဆီး", aliases: ["Chelsea"] },
          { name: "လီဗာပူး", aliases: ["Liverpool"] },
          { name: "မန်စီးတီး", aliases: ["Manchester City"] },
        ],
      },
    ],
  };

  const result = enrichLocalScanWithMix555({
    rows: [
      {
        league: "England Premier League",
        time: "9:00",
        homeTeam: "ဘုန်းမောက်",
        awayTeam: "စက်ဗင်အေ",
        handicap: "1 -50",
      },
    ],
    mix555Rows: [],
    mix555Catalog: [
      {
        league: "England Premier League",
        engName: "England Premier League",
        aliases: ["English Premier League"],
        firstSeenAt: 0,
        lastSeenAt: 0,
        teams: [
          { name: "ဘုန်းမောက်", engName: "Bournemouth", aliases: ["AFC ဘုန်းမောက်"], firstSeenAt: 0, lastSeenAt: 0, matchCount: 1 },
          { name: "ဘရိုက်တန်", engName: "Brighton", aliases: [], firstSeenAt: 0, lastSeenAt: 0, matchCount: 1 },
        ],
      },
    ],
    localRegistry: registry,
    userOverrides: [],
  });

  assert.equal(result.rowStatuses[0], "auto");
  assert.equal(result.rows[0].awayTeam, "စက်ဗင်အေ");
  const issues = result.rowChecks[0].scanIssues ?? [];
  assert.equal(issues.some((i) => i.code === "unknown-league-team" && i.field === "awayTeam"), true);
  assert.equal(issues.some((i) => i.field === "homeTeam"), false);
});

test("flags Malayalam foreign-script team name (റെඩ්စတား) and duplicate fixture rows", () => {
  const registry: TeamNamesRegistry = {
    schemaVersion: 1,
    updatedAt: "",
    leagues: [
      {
        league: "Portugal Primeira Liga",
        leagueAliases: ["Primeira Liga"],
        teams: [
          { name: "စပို့တင်း လစ္စဘွန်း", aliases: ["Sporting CP", "Sporting Lisbon"] },
          { name: "ဆန်တာကလာရာ", aliases: ["Santa Clara"] },
          { name: "ပေါ်တို", aliases: ["Porto"] },
          { name: "ဘင်ဖီကာ", aliases: ["Benfica"] },
          { name: "ဘရာဂါ", aliases: ["Braga"] },
          { name: "ဗစ်တိုးရီးယား", aliases: ["Vitoria SC"] },
        ],
      },
      {
        league: "Italy Serie A",
        leagueAliases: ["Serie A"],
        teams: [
          { name: "ကယ်လီယာရီ", aliases: ["Cagliari"] },
          { name: "ဂျီနိုအာ", aliases: ["Genoa"] },
          { name: "အင်တာမီလန်", aliases: ["Inter"] },
          { name: "အေစီမီလန်", aliases: ["AC Milan"] },
          { name: "ဂျူဗင်တပ်စ်", aliases: ["Juventus"] },
          { name: "ရိုးမား", aliases: ["Roma"] },
        ],
      },
    ],
  };

  const result = enrichLocalScanWithMix555({
    rows: [
      {
        league: "France Ligue 2",
        time: "2:00",
        homeTeam: "ရိုဒက်ဇ်",
        awayTeam: "റെඩ්စတား",
      },
      {
        league: "Portugal Primeira Liga",
        time: "3:00",
        homeTeam: "စပို့တင်း လစ္စဘွန်း",
        awayTeam: "ဆန်တာကလာရာ",
      },
      {
        league: "Portugal Primeira Liga",
        time: "3:00",
        homeTeam: "စပို့တင်း လစ္စဘွန်း",
        awayTeam: "ဆန်တာကလာရာ",
      },
      {
        league: "Italy Serie A",
        time: "1:30",
        homeTeam: "ကယ်လီယားရို",
        awayTeam: "ဂျီနိုအာ",
      },
    ],
    mix555Rows: [],
    mix555Catalog: [],
    localRegistry: registry,
    userOverrides: [],
  });

  // Row 0: Malayalam foreign script flagged on awayTeam
  const r0Issues = result.rowChecks[0].scanIssues ?? [];
  assert.equal(r0Issues.some((i) => i.code === "foreign-script" && i.field === "awayTeam"), true);
  assert.equal(result.rowStatuses[0], "no-match");

  // Row 2: Duplicate Sporting Lisbon vs Santa Clara flagged
  assert.equal((result.rowChecks[1].scanIssues ?? []).some((i) => i.code === "duplicate-fixture"), false);
  assert.equal((result.rowChecks[2].scanIssues ?? []).some((i) => i.code === "duplicate-fixture"), true);

  // Row 3: Serie A typo ကယ်လီယားရို flagged as unknown-league-team while ဂျီနိုအာ passes
  const r3Issues = result.rowChecks[3].scanIssues ?? [];
  assert.equal(r3Issues.some((i) => i.code === "unknown-league-team" && i.field === "homeTeam"), true);
  assert.equal(r3Issues.some((i) => i.field === "awayTeam"), false);
});

test("replaces unknown OCR home team ဝမ်ပယ် via unique same-league 555mix anchor မန်ယူ even with odds conflict and cross-league fixture", () => {
  const registry: TeamNamesRegistry = {
    schemaVersion: 1,
    updatedAt: "",
    leagues: [
      {
        league: "England Premier League",
        leagueAliases: ["English Premier League", "အင်္ဂလန် ပရီးမီးယားလိဂ်"],
        teams: [
          {
            name: "မန်ချက်စတာ ယူနိုက်တက်",
            aliases: ["Manchester United", "Man Utd", "Man U", "မန်ယူ"],
          },
          {
            name: "ဝူဗာဟမ်တန်",
            aliases: ["Wolverhampton Wanderers", "Wolves", "ဝုဗ်ဗာဟမ်တန်", "ဝုဗ့်"],
          },
          { name: "အာဆင်နယ်", aliases: ["Arsenal"] },
          { name: "လီဗာပူး", aliases: ["Liverpool"] },
        ],
      },
      {
        league: "England FA Cup",
        leagueAliases: ["FA Cup"],
        teams: [
          { name: "မန်ချက်စတာ ယူနိုက်တက်", aliases: ["Manchester United", "Man Utd", "မန်ယူ"] },
          { name: "ကော်ဗင်ထရီ", aliases: ["Coventry"] },
        ],
      },
    ],
  };

  const rows: LocalMix555RowLike[] = [
    {
      league: "England Premier League",
      time: "1:30",
      homeTeam: "ဝမ်ပယ်",
      awayTeam: "မန်ယူ",
      handicap: "1 -50",
    },
  ];

  const result = enrichLocalScanWithMix555({
    rows,
    mix555Rows: [
      {
        league: "England FA Cup",
        leagueEn: "England FA Cup",
        time: "1:30",
        homeTeam: "ကော်ဗင်ထရီ",
        homeTeamEn: "Coventry",
        awayTeam: "မန်ချက်စတာ ယူနိုက်တက်",
        awayTeamEn: "Man Utd",
        handicap: "1 +20",
      },
      {
        league: "England Premier League",
        leagueEn: "England Premier League",
        time: "1:30",
        homeTeam: "ဝူဗာဟမ်တန်",
        homeTeamEn: "Wolves",
        awayTeam: "မန်ချက်စတာ ယူနိုက်တက်",
        awayTeamEn: "Man Utd",
        handicap: "= -20",
      },
    ],
    mix555Catalog: [],
    localRegistry: registry,
    userOverrides: [],
  });

  assert.equal(result.rows[0].homeTeam, "ဝူဗာဟမ်တန်");
  assert.equal(result.rows[0].awayTeam, "မန်ချက်စတာ ယူနိုက်တက်");
  assert.equal(result.rows[0].homeTeamEn, "Wolves");
  assert.equal(result.rows[0].awayTeamEn, "Man Utd");
  // Local printed price must stay untouched.
  assert.equal(result.rows[0].handicap, "1 -50");
  const issues = result.rowChecks[0].scanIssues ?? [];
  assert.equal(issues.some((i) => i.code === "unknown-league-team"), false);
  assert.equal(issues.some((i) => i.code === "wrong-league-team"), false);
});

test("keeps home/away order intact when 555mix fixture is swapped and does not falsely flag 555mix-verified club names", () => {
  const registry: TeamNamesRegistry = {
    schemaVersion: 1,
    updatedAt: "",
    leagues: [
      {
        league: "England Premier League",
        leagueAliases: ["English Premier League"],
        teams: [
          { name: "မန်ချက်စတာ ယူနိုက်တက်", aliases: ["Manchester United", "Man Utd", "မန်ယူ"] },
          { name: "အာဆင်နယ်", aliases: ["Arsenal"] },
          { name: "ချဲလ်ဆီး", aliases: ["Chelsea"] },
          { name: "လီဗာပူး", aliases: ["Liverpool"] },
          { name: "မန်စီးတီး", aliases: ["Manchester City"] },
          { name: "တော့တင်ဟမ်", aliases: ["Tottenham"] },
        ],
      },
    ],
  };

  const rows: LocalMix555RowLike[] = [
    {
      league: "England Premier League",
      time: "2:00",
      homeTeam: "မန်ယူ",
      awayTeam: "ဝမ်ပယ်",
      handicap: "1 -40",
    },
  ];

  const result = enrichLocalScanWithMix555({
    rows,
    mix555Rows: [
      {
        league: "England Premier League",
        leagueEn: "England Premier League",
        time: "2:00",
        // Reversed order compared to Local row
        homeTeam: "ဝုဗ်ဗာဟမ်တန်",
        homeTeamEn: "Wolves",
        awayTeam: "မန်ချက်စတာ ယူနိုက်တက်",
        awayTeamEn: "Man Utd",
        handicap: "= -10",
      },
    ],
    mix555Catalog: [],
    localRegistry: registry,
    userOverrides: [],
  });

  // Home stays Man Utd, Away becomes 555mix's exact authoritative name (Wolves)
  assert.equal(result.rows[0].homeTeam, "မန်ချက်စတာ ယူနိုက်တက်");
  assert.equal(result.rows[0].awayTeam, "ဝုဗ်ဗာဟမ်တန်");
  assert.equal(result.rows[0].homeTeamEn, "Man Utd");
  assert.equal(result.rows[0].awayTeamEn, "Wolves");
  // Local price untouched
  assert.equal(result.rows[0].handicap, "1 -40");
  // Authoritative 555mix API club must NOT be falsely flagged unknown-league-team
  const issues = result.rowChecks[0].scanIssues ?? [];
  assert.equal(issues.some((i) => i.code === "unknown-league-team"), false);
  assert.equal(issues.some((i) => i.code === "wrong-league-team"), false);
});

