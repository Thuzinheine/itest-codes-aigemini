import test from "node:test";
import assert from "node:assert/strict";
import { mergeLocalRegistryWithMix555 } from "../lib/local-registry-sync.ts";
import type { Mix555CatalogLeague } from "../lib/mix555.ts";
import type { LeagueTeamNames } from "../lib/team-names-types.ts";

const local: LeagueTeamNames[] = [
  {
    league: "England Premier League",
    leagueAliases: ["English Premier League", "EPL"],
    teams: [{ name: "အာဆင်နယ်", aliases: ["Arsenal"] }],
  },
];

test("folds 555mix names and aliases into the matching Local league and team", () => {
  const catalog: Mix555CatalogLeague[] = [
    {
      league: "English Premier League",
      engName: "English Premier League",
      aliases: [],
      firstSeenAt: 0,
      lastSeenAt: 0,
      teams: [
        { name: "အာဆင်နယ်", engName: "Arsenal", aliases: [], firstSeenAt: 0, lastSeenAt: 0, matchCount: 1 },
        { name: "ဘရန်းဖို့ဒ်", engName: "Brentford", aliases: [], firstSeenAt: 0, lastSeenAt: 0, matchCount: 1 },
      ],
    },
  ];
  const result = mergeLocalRegistryWithMix555(local, catalog);
  const epl = result.leagues.find((l) => l.league === "England Premier League")!;
  assert.equal(epl.teams.length, 2);
  assert.ok(epl.teams[0].aliases.includes("Arsenal"));
  assert.ok(epl.teams.some((t) => t.name === "ဘရန်းဖို့ဒ်"));
  assert.equal(result.stats.addedTeams, 1);
  assert.equal(result.leagues.length, 1);
});

test("auto-folds new 555mix leagues with 2+ clubs and respects minNewLeagueTeams option", () => {
  const tiny: Mix555CatalogLeague[] = [
    {
      league: "Oman Sultan Cup",
      engName: "Oman Sultan Cup",
      aliases: [],
      firstSeenAt: 0,
      lastSeenAt: 0,
      teams: [
        { name: "A", engName: "A", aliases: [], firstSeenAt: 0, lastSeenAt: 0, matchCount: 1 },
        { name: "B", engName: "B", aliases: [], firstSeenAt: 0, lastSeenAt: 0, matchCount: 1 },
      ],
    },
  ];
  const merged = mergeLocalRegistryWithMix555(local, tiny);
  assert.equal(merged.leagues.length, 2);
  assert.equal(merged.stats.addedLeagues, 1);
  assert.equal(merged.stats.addedTeams, 2);

  const skipped = mergeLocalRegistryWithMix555(local, tiny, {}, { minNewLeagueTeams: 6 });
  assert.equal(skipped.leagues.length, 1);
  assert.equal(skipped.stats.addedLeagues, 0);

  const full: Mix555CatalogLeague[] = [
    {
      league: "Thai League 1",
      engName: "Thai League 1",
      aliases: [],
      firstSeenAt: 0,
      lastSeenAt: 0,
      teams: Array.from({ length: 6 }, (_, i) => ({
        name: `ทีม ${i}`,
        engName: `Team ${i}`,
        aliases: [],
        firstSeenAt: 0,
        lastSeenAt: 0,
        matchCount: 1,
      })),
    },
  ];
  const added = mergeLocalRegistryWithMix555(local, full);
  assert.equal(added.leagues.length, 2);
  assert.equal(added.stats.addedLeagues, 1);
  assert.equal(added.stats.addedTeams, 6);
});

test("folds 555mix custom aliases into the matching Local team", () => {
  const catalog: Mix555CatalogLeague[] = [
    {
      league: "English Premier League",
      engName: "English Premier League",
      aliases: [],
      firstSeenAt: 0,
      lastSeenAt: 0,
      teams: [
        { name: "အာဆင်နယ်", engName: "Arsenal", aliases: [], firstSeenAt: 0, lastSeenAt: 0, matchCount: 1 },
      ],
    },
  ];
  const result = mergeLocalRegistryWithMix555(local, catalog, {
    "arsenal": ["Gunners MM", "အာဆင်"],
  });
  const epl = result.leagues.find((l) => l.league === "England Premier League")!;
  assert.ok(epl.teams[0].aliases.includes("Gunners MM"));
  assert.ok(epl.teams[0].aliases.includes("အာဆင်"));
});

test("merges 16-team 555mix Thai League 1 into 2-team Local Thailand Thai League without splitting", () => {
  const localThai: LeagueTeamNames[] = [
    {
      league: "Thailand Thai League",
      leagueAliases: [],
      teams: [
        { name: "Buriram United", aliases: [] },
        { name: "Bangkok United", aliases: [] },
      ],
    },
  ];
  const mix555Thai: Mix555CatalogLeague[] = [
    {
      league: "Thai League 1",
      engName: "Thai League 1",
      aliases: [],
      firstSeenAt: 0,
      lastSeenAt: 0,
      teams: Array.from({ length: 16 }, (_, i) => ({
        name: i === 0 ? "ဘူရီရမ်" : i === 1 ? "ဘန်ကောက်" : `ထိုင်းအသင်း ${i}`,
        engName: i === 0 ? "Buriram United" : i === 1 ? "Bangkok United" : `Thai Club ${i}`,
        aliases: [],
        firstSeenAt: 0,
        lastSeenAt: 0,
        matchCount: 3,
      })),
    },
  ];
  const result = mergeLocalRegistryWithMix555(localThai, mix555Thai);
  assert.equal(result.leagues.length, 1);
  assert.equal(result.leagues[0].teams.length, 16);
  assert.equal(result.stats.addedLeagues, 0);
  assert.equal(result.stats.addedTeams, 14);
  assert.ok(result.leagues[0].leagueAliases?.includes("Thai League 1"));
  assert.ok(result.leagues[0].teams[0].aliases.includes("ဘူရီရမ်"));
});

test("consolidates pre-existing duplicate Local leagues keeping the larger roster as canonical", () => {
  const duplicated: LeagueTeamNames[] = [
    {
      league: "Thailand Thai League",
      leagueAliases: [],
      teams: [
        { name: "Buriram United", aliases: ["ဘူရီရမ်"] },
        { name: "Port FC", aliases: [] },
      ],
    },
    {
      league: "Thai League 1",
      leagueAliases: [],
      teams: Array.from({ length: 16 }, (_, i) => ({
        name: i === 0 ? "ဘူရီရမ်" : `Thai Team ${i}`,
        engName: i === 0 ? "Buriram United" : `Thai Team ${i}`,
        aliases: i === 0 ? ["Buriram United"] : [],
      })).map((t) => ({ name: t.name, aliases: t.aliases })),
    },
  ];
  const result = mergeLocalRegistryWithMix555(duplicated, []);
  assert.equal(result.leagues.length, 1);
  assert.equal(result.leagues[0].league, "Thai League 1");
  assert.equal(result.leagues[0].teams.length, 17);
  assert.equal(result.stats.mergedDuplicateLeagues, 1);
  assert.ok(result.leagues[0].leagueAliases?.includes("Thailand Thai League"));
});

