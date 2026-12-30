import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildTeamOverrideId,
  buildTeamOverrideRemap,
  mergeTeamRegistry,
  normalizeTeamOverrideInput,
  parseAliasesInput,
  remapTeamName,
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

  it("folds a duplicate-season override into the existing club instead of adding an extra team", () => {
    const leagues: LeagueTeamNames[] = [
      {
        league: "England Premier League",
        leagueAliases: ["English Premier League"],
        teams: [{ name: "မန်ချက်စတာ ယူနိုက်တက်", aliases: ["Manchester United", "Man Utd"] }],
      },
      {
        league: "England Championship",
        leagueAliases: ["Championship"],
        teams: [{ name: "ဝက်စ်ဟမ်း", aliases: ["West Ham United"] }],
      },
    ];
    const merged = mergeTeamRegistry(leagues, [
      {
        id: "ov_mu",
        ownerId: "u1",
        action: "upsert",
        league: "England Premier League",
        teamName: "မန်ယူ",
        originalName: "",
        aliases: ["Manchester United"],
        updatedAtMs: 100,
      },
      {
        id: "ov_wh",
        ownerId: "u1",
        action: "upsert",
        league: "England Premier League",
        teamName: "ဝက်ဟမ်း",
        originalName: "",
        aliases: ["West Ham United"],
        updatedAtMs: 200,
      },
    ]);
    assert.equal(merged[0].teams.length, 1);
    assert.equal(merged[1].teams.length, 1);
    assert.ok(merged[0].teams[0].aliases.includes("မန်ယူ"));
    assert.ok(!merged[0].teams.some((t) => t.name === "ဝက်ဟမ်း"));
  });
});

describe("buildTeamOverrideRemap", () => {
  const upsert = (
    teamName: string,
    originalName: string,
    aliases: string[] = [],
    updatedAtMs = 100
  ): TeamOverride => ({
    id: `ov_${teamName}`,
    ownerId: "u1",
    action: "upsert",
    league: "England Premier League",
    teamName,
    originalName,
    aliases,
    updatedAtMs,
  });

  it("maps the original spelling and every alias to the new name", () => {
    const remap = buildTeamOverrideRemap([
      upsert("ဟူးစီးတီး", "ဟားလ်စီးတီး", ["Hull City", "Hull"]),
    ]);

    assert.equal(remapTeamName("ဟားလ်စီးတီး", remap), "ဟူးစီးတီး");
    assert.equal(remapTeamName("Hull City", remap), "ဟူးစီးတီး");
    assert.equal(remapTeamName("hull", remap), "ဟူးစီးတီး");
    // The canonical spelling maps to itself, which is harmless.
    assert.equal(remapTeamName("ဟူးစီးတီး", remap), "ဟူးစီးတီး");
  });

  it("leaves clubs the user never mentioned untouched", () => {
    const remap = buildTeamOverrideRemap([upsert("ဟူးစီးတီး", "ဟားလ်စီးတီး")]);
    assert.equal(remapTeamName("ချဲလ်ဆီး", remap), "ချဲလ်ဆီး");
    assert.equal(remapTeamName("Chelsea", remap), "Chelsea");
    assert.equal(remapTeamName("", remap), "");
  });

  it("ignores deletes, because a delete only stops future corrections", () => {
    const remap = buildTeamOverrideRemap([
      {
        id: "ov_del",
        ownerId: "u1",
        action: "delete",
        league: "England Premier League",
        teamName: "ချဲလ်ဆီး",
        originalName: "ချဲလ်စီး",
        aliases: [],
        updatedAtMs: 100,
      },
    ]);
    assert.equal(remap.size, 0);
    assert.equal(remapTeamName("ချဲလ်စီး", remap), "ချဲလ်စီး");
  });

  it("follows a rename chain to its latest target", () => {
    const remap = buildTeamOverrideRemap([
      upsert("အလယ်နာမည်", "ပထမနာမည်", [], 100),
      upsert("နောက်ဆုံးနာမည်", "အလယ်နာမည်", [], 200),
    ]);

    assert.equal(remapTeamName("ပထမနာမည်", remap), "နောက်ဆုံးနာမည်");
    assert.equal(remapTeamName("အလယ်နာမည်", remap), "နောက်ဆုံးနာမည်");
  });

  it("lets the newest edit win when two overrides claim the same spelling", () => {
    const remap = buildTeamOverrideRemap([
      upsert("အဟောင်း", "မူလ", [], 100),
      upsert("အသစ်", "မူလ", [], 200),
    ]);
    assert.equal(remapTeamName("မူလ", remap), "အသစ်");
  });

  it("returns an empty map for no overrides", () => {
    assert.equal(buildTeamOverrideRemap([]).size, 0);
    assert.equal(remapTeamName("Arsenal", new Map()).length, "Arsenal".length);
  });

  it("normalises Myanmar code-point order before matching", () => {
    // "ဒါ်ဘီ" and "ဒါဘီ" differ only by an OCR-stray asat; the registry key
    // normalisation must still recognise them as the same club.
    const remap = buildTeamOverrideRemap([upsert("ဒါဘီ", "ဒါ်ဘီ")]);
    assert.equal(remapTeamName("ဒါ်ဘီ", remap), "ဒါဘီ");
  });
});
