import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildTeamOverrideId,
  mergeTeamRegistry,
  normalizeTeamOverrideInput,
  parseAliasesInput,
  type TeamOverride,
} from "../lib/team-overrides.ts";
import type { LeagueTeamNames } from "../lib/team-names-types.ts";

describe("team-overrides", () => {
  const base: LeagueTeamNames[] = [
    {
      league: "England Premier League",
      leagueAliases: ["EPL", "အင်္ဂလန် ပရီးမီးယားလိဂ်"],
      teams: [
        { name: "အာဆင်နယ်", aliases: ["Arsenal"] },
        { name: "ချဲလ်ဆီး", aliases: ["Chelsea"] },
      ],
    },
  ];

  it("builds stable Firestore-safe IDs", () => {
    const id1 = buildTeamOverrideId("England Premier League", "အာဆင်နယ်");
    const id2 = buildTeamOverrideId("england premier league", "အာဆင်နယ်");
    assert.equal(id1, id2);
    assert.match(id1, /^[a-zA-Z0-9_-]{1,128}$/);
  });

  it("parses and deduplicates aliases without repeating team name", () => {
    assert.deepEqual(
      parseAliasesInput("Arsenal, arsenal; Gunners\n အာဆင်နယ် ", "အာဆင်နယ်"),
      ["Arsenal", "Gunners"]
    );
  });

  it("supports adding to existing league by alias, adding new league, renaming, and deleting", () => {
    const overrides: TeamOverride[] = [
      {
        id: "ov_1",
        ownerId: "u1",
        action: "upsert",
        league: "အင်္ဂလန် ပရီးမီးယားလိဂ်",
        teamName: "အသင်းအသစ်",
        originalName: "",
        aliases: ["New FC"],
        updatedAtMs: 100,
      },
      {
        id: "ov_2",
        ownerId: "u1",
        action: "upsert",
        league: "England Premier League",
        teamName: "အာဆင်နယ် FC",
        originalName: "အာဆင်နယ်",
        aliases: ["Arsenal", "Gunners"],
        updatedAtMs: 200,
      },
      {
        id: "ov_3",
        ownerId: "u1",
        action: "delete",
        league: "England Premier League",
        teamName: "ချဲလ်ဆီး",
        originalName: "",
        aliases: [],
        updatedAtMs: 300,
      },
      {
        id: "ov_4",
        ownerId: "u1",
        action: "upsert",
        league: "Myanmar National League",
        teamName: "ရန်ကုန် ယူနိုက်တက်",
        originalName: "",
        aliases: ["Yangon United"],
        updatedAtMs: 400,
      },
    ];

    const merged = mergeTeamRegistry(base, overrides);
    assert.equal(merged.length, 2);
    assert.deepEqual(
      merged[0].teams.map((t) => t.name),
      ["အာဆင်နယ် FC", "အသင်းအသစ်"]
    );
    assert.deepEqual(merged[0].teams[0].aliases, ["Arsenal", "Gunners"]);
    assert.equal(merged[1].league, "Myanmar National League");
    assert.equal(merged[1].teams[0].name, "ရန်ကုန် ယူနိုက်တက်");
  });

  it("validates required league and team names", () => {
    assert.equal(
      normalizeTeamOverrideInput({ action: "upsert", league: " ", teamName: "A" }).ok,
      false
    );
    assert.equal(
      normalizeTeamOverrideInput({ action: "upsert", league: "EPL", teamName: "" }).ok,
      false
    );
  });

  it("merges overrides with hinted Myanmar league variants into canonical leagues", () => {
    const withGermany: LeagueTeamNames[] = [
      ...base,
      {
        league: "Germany Bundesliga",
        leagueAliases: ["Bundesliga", "ဂျာမန် ဘွန်ဒက်လီဂါ"],
        teams: [{ name: "ဘိုင်ယန် မြူးနစ်", aliases: ["Bayern"] }],
      },
      {
        league: "Germany Bundesliga 2",
        leagueAliases: ["2. Bundesliga", "ဂျာမန် ဘွန်ဒက်လီဂါ - ၂"],
        teams: [{ name: "ဘိုချမ်", aliases: ["Bochum"] }],
      },
    ];
    const merged = mergeTeamRegistry(withGermany, [
      {
        id: "ov_g1",
        ownerId: "u1",
        action: "upsert",
        league: "ဂျာမနီ ဘွန်ဒက်လီဂါ - ၁",
        teamName: "ဒေ်မန်",
        originalName: "",
        aliases: [],
        updatedAtMs: 100,
      },
      {
        id: "ov_g2",
        ownerId: "u1",
        action: "upsert",
        league: "ဂျာမနီ ဘွန်ဒက်လီဂါ - ၂",
        teamName: "မစ့်ဖေါ်လီ",
        originalName: "",
        aliases: [],
        updatedAtMs: 200,
      },
    ]);
    assert.equal(merged.length, 3);
    assert.equal(merged[1].league, "Germany Bundesliga");
    assert.deepEqual(
      merged[1].teams.map((t) => t.name),
      ["ဘိုင်ယန် မြူးနစ်", "ဒေ်မန်"]
    );
    assert.equal(merged[2].league, "Germany Bundesliga 2");
    assert.deepEqual(
      merged[2].teams.map((t) => t.name),
      ["ဘိုချမ်", "မစ့်ဖေါ်လီ"]
    );
  });

  it("keeps the English aliases when a rename sends none", () => {
    const leagues: LeagueTeamNames[] = [
      {
        league: "Germany Bundesliga",
        leagueAliases: ["ဂျာမနီ ဘွန်ဒက်လီဂါ - 1"],
        teams: [{ name: "RB လစ်ဇီ", aliases: ["RB Leipzig", "Leipzig"] }],
      },
    ];
    const merged = mergeTeamRegistry(leagues, [
      {
        id: "ov_r1",
        ownerId: "u1",
        action: "upsert",
        league: "ဂျာမနီ ဘွန်ဒက်လီဂါ - 1",
        teamName: "RB လစ်ဇီ",
        originalName: "",
        aliases: [],
        updatedAtMs: 100,
      },
    ]);
    // The live feed only answers in English, so a rename that drops the Latin
    // aliases would make the club permanently unlinkable.
    assert.deepEqual(merged[0].teams[0].aliases, ["RB Leipzig", "Leipzig"]);
  });

  it("replaces the aliases when the override supplies its own", () => {
    const leagues: LeagueTeamNames[] = [
      {
        league: "England Premier League",
        leagueAliases: ["အင်္ဂလန် ပရီးမီးယားလိဂ်"],
        teams: [{ name: "ဟားလ်စီးတီး", aliases: ["Hull City"] }],
      },
    ];
    const merged = mergeTeamRegistry(leagues, [
      {
        id: "ov_h1",
        ownerId: "u1",
        action: "upsert",
        league: "အင်္ဂလန် ပရီးမီးယားလိဂ်",
        teamName: "ဟူးစီးတီး",
        originalName: "ဟားလ်စီးတီး",
        aliases: ["Hull City", "Hull"],
        updatedAtMs: 100,
      },
    ]);
    assert.equal(merged[0].teams[0].name, "ဟူးစီးတီး");
    assert.deepEqual(merged[0].teams[0].aliases, ["Hull City", "Hull"]);
  });
});
