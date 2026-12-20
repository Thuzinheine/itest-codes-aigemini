import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildLiveTeamFilterSets,
  countLiveMatchesForFilter,
  liveMatchMatchesFilter,
  liveNameKey,
  liveNameTokens,
  liveTeamMatchesKeys,
} from "../src/lib/liveTeamFilter.ts";
import type { LeagueTeamNames } from "../lib/team-names-types.ts";

const registry: LeagueTeamNames[] = [
  {
    league: "England Premier League",
    leagueAliases: [],
    teams: [
      { name: "ဘရန့်ဖို့ဒ်", aliases: ["Brentford", "Brentford FC"] },
      {
        name: "နယူးကာဆယ် ယူနိုက်တက်",
        aliases: ["Newcastle United", "Newcastle", "နယူးကာဆယ်"],
      },
      {
        name: "တော့တင်ဟမ် ဟော့စပါး",
        aliases: ["Tottenham Hotspur", "Tottenham", "Spurs", "စပယ်"],
      },
      { name: "ဖူလ်ဟမ်", aliases: ["Fulham", "Fulham FC", "ဖူဟမ်"] },
    ],
  },
];

describe("live team filter names", () => {
  it("normalises case, punctuation and extra spaces", () => {
    assert.equal(liveNameKey("  AFC  Bournemouth "), "afc bournemouth");
    assert.equal(liveNameKey("Brighton & Hove Albion"), "brighton hove albion");
    assert.equal(liveNameKey("Saint-Étienne"), "saint étienne");
  });

  it("drops club stop words from the matching tokens", () => {
    assert.deepEqual(liveNameTokens("AFC Bournemouth"), ["bournemouth"]);
    assert.deepEqual(liveNameTokens("FC Barcelona"), ["barcelona"]);
    assert.deepEqual(liveNameTokens("Leeds United"), ["leeds", "united"]);
  });
});

describe("buildLiveTeamFilterSets", () => {
  it("expands a scanned Burmese name to the English aliases the live feed uses", () => {
    const sets = buildLiveTeamFilterSets({
      local: [{ homeTeam: "ဘရန့်ဖို့ဒ်", awayTeam: "နယူးကာဆယ်" }],
      online: [{ homeTeam: "ဖူဟမ်", awayTeam: "Tottenham Hotspur" }],
      compared: [{ homeTeam: "Brentford", awayTeam: "ဖူလ်ဟမ်" }],
      registry,
    });

    assert.ok(sets.local.includes("brentford"));
    assert.ok(sets.local.includes("brentford fc"));
    assert.ok(sets.local.includes("newcastle united"));
    assert.ok(sets.online.includes("fulham"));
    assert.ok(sets.online.includes("tottenham hotspur"));
    assert.ok(sets.compared.includes("brentford"));
    assert.ok(sets.compared.includes("fulham"));
    assert.equal(sets.compared.includes("tottenham hotspur"), false);
  });

  it("keeps an unknown name as its own key", () => {
    const sets = buildLiveTeamFilterSets({
      local: [{ homeTeam: "Unknown Club", awayTeam: "" }],
      online: [],
      compared: [],
      registry,
    });
    assert.deepEqual(sets.local, ["unknown club"]);
    assert.deepEqual(sets.online, []);
    assert.deepEqual(sets.compared, []);
  });
});

describe("matching live fixtures", () => {
  it("matches a feed name against a scanned key, including a shorter club name", () => {
    assert.equal(liveTeamMatchesKeys("Brentford", ["brentford"]), true);
    assert.equal(liveTeamMatchesKeys("AFC Bournemouth", ["bournemouth"]), true);
    assert.equal(liveTeamMatchesKeys("Leeds United", ["leeds"]), true);
    assert.equal(liveTeamMatchesKeys("Manchester United", ["manchester city"]), false);
    assert.equal(liveTeamMatchesKeys("Tottenham Hotspur", ["tottenham hotspur"]), true);
    assert.equal(liveTeamMatchesKeys("Arsenal", ["brentford"]), false);
  });

  it("finds a fixture from a registry alias such as Spurs", () => {
    const sets = buildLiveTeamFilterSets({
      local: [],
      online: [{ homeTeam: "Spurs", awayTeam: "" }],
      compared: [],
      registry,
    });
    assert.equal(liveTeamMatchesKeys("Tottenham Hotspur", sets.online), true);
  });

  it("matches a fixture when either side is one of the scanned clubs", () => {
    const fixture = { home: { name: "Fulham" }, away: { name: "Arsenal" } };
    assert.equal(liveMatchMatchesFilter(fixture, ["fulham"]), true);
    assert.equal(liveMatchMatchesFilter(fixture, ["arsenal"]), true);
    assert.equal(liveMatchMatchesFilter(fixture, ["chelsea"]), false);
  });

  it("counts the fixtures on the day that involve a scanned club", () => {
    const matches = [
      { home: { name: "Brentford" }, away: { name: "Newcastle United" } },
      { home: { name: "Arsenal" }, away: { name: "Chelsea" } },
      { home: { name: "Fulham" }, away: { name: "Leeds United" } },
    ];
    assert.equal(countLiveMatchesForFilter(matches, ["brentford", "fulham"]), 2);
    assert.equal(countLiveMatchesForFilter(matches, []), 0);
  });
});
