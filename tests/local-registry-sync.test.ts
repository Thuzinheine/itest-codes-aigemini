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

test("adds standalone 555mix leagues only when they have a real roster", () => {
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
  const skipped = mergeLocalRegistryWithMix555(local, tiny);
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
