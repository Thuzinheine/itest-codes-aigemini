import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildAliasSaveInput,
  MAX_SUGGESTIONS,
  rankTeamSuggestions,
  resolveNameStatus,
  type NameFieldGroup,
} from "../lib/team-name-suggest.ts";

/**
 * The ranking exists so a mistyped name is one click from the registry's
 * spelling. These cases pin the three things that make it usable: it stays
 * inside the row's league, it puts the nearest spelling first, and it does not
 * offer a page of unrelated clubs.
 */
const groups: NameFieldGroup[] = [
  {
    league: "England Premier League",
    leagueAliases: ["EPL", "Premier League"],
    teams: [
      { name: "လိဒ်", aliases: ["Leeds", "Leeds United"] },
      { name: "လီဗာပူး", aliases: ["Liverpool"] },
      { name: "မန်စီးတီး", aliases: ["Manchester City", "Man City"] },
      { name: "ချယ်လ်ဆီး", aliases: ["Chelsea"] },
    ],
  },
  {
    league: "Italy Serie A",
    leagueAliases: ["Serie A"],
    teams: [
      { name: "လာဇီယို", aliases: ["Lazio"] },
      { name: "ရိုးမား", aliases: ["Roma"] },
    ],
  },
];

describe("rankTeamSuggestions", () => {
  it("offers a near-miss spelling that the registry already stores", () => {
    // The sheet prints "လီဒ်"; the registry stores "လိဒ်". This is the exact
    // case measured on the real scan, so it must rank first.
    const ranked = rankTeamSuggestions("လီဒ်", groups, "England Premier League");
    assert.ok(ranked.length > 0, "expected at least one suggestion");
    assert.equal(ranked[0].team.name, "လိဒ်");
  });

  it("ranks an exact match above a similar one", () => {
    const ranked = rankTeamSuggestions("လိဒ်", groups, "England Premier League");
    assert.equal(ranked[0].team.name, "လိဒ်");
    assert.equal(ranked[0].via, "exact");
  });

  it("keeps suggestions inside the row's league", () => {
    const ranked = rankTeamSuggestions("လ", groups, "Italy Serie A");
    const names = ranked.map((r) => r.team.name);
    assert.ok(names.includes("လာဇီယို"), "expected the Serie A club");
    assert.ok(!names.includes("လိဒ်"), "an English club must not appear for Serie A");
  });

  it("accepts a league alias as the scope", () => {
    const ranked = rankTeamSuggestions("လ", groups, "EPL");
    const names = ranked.map((r) => r.team.name);
    assert.ok(names.includes("လိဒ်"), "expected the Premier League club");
  });

  it("falls back to the whole registry when the league is unknown", () => {
    const ranked = rankTeamSuggestions("လိဒ်", groups, "");
    assert.ok(ranked.some((r) => r.team.name === "လိဒ်"));
  });

  it("matches against aliases, not only canonical names", () => {
    // Typing the English name must still find the Burmese entry.
    const ranked = rankTeamSuggestions("Leeds", groups, "England Premier League");
    assert.ok(ranked.some((r) => r.team.name === "လိဒ်"));
  });

  it("browses the league when the field is empty", () => {
    const ranked = rankTeamSuggestions("   ", groups, "England Premier League");
    assert.equal(ranked.length, groups[0].teams.length);
    assert.ok(ranked.every((r) => r.via === "browse"));
  });

  it("never returns more than the display cap", () => {
    const many: NameFieldGroup[] = [
      {
        league: "Big League",
        teams: Array.from({ length: 40 }, (_, i) => ({
          name: `အသင်း${i}`,
          aliases: [],
        })),
      },
    ];
    assert.ok(rankTeamSuggestions("အသင်း", many, "Big League").length <= MAX_SUGGESTIONS);
  });

  it("returns nothing for a name nothing resembles", () => {
    assert.equal(rankTeamSuggestions("zzzzz", groups, "Italy Serie A").length, 0);
  });
});

describe("resolveNameStatus", () => {
  it("reports a stored canonical name as known", () => {
    assert.equal(resolveNameStatus("လိဒ်", groups, "England Premier League"), "known");
  });

  it("reports a stored alias as known", () => {
    assert.equal(resolveNameStatus("Leeds", groups, "England Premier League"), "known");
  });

  it("reports the sheet's short misspelling as unknown", () => {
    // This is the whole point of the dot: "လီဒ်" looks right and does not match.
    assert.equal(resolveNameStatus("လီဒ်", groups, "England Premier League"), "unknown");
  });

  it("treats an empty cell as empty, not unknown", () => {
    assert.equal(resolveNameStatus("  ", groups, "England Premier League"), "empty");
  });

  it("does not accept a name that belongs to another league", () => {
    assert.equal(resolveNameStatus("လာဇီယို", groups, "England Premier League"), "unknown");
  });
});

describe("buildAliasSaveInput", () => {
  it("keeps the scanned spelling first and carries existing aliases forward", () => {
    // Saving must never drop what the registry already accepted: an override
    // replaces the entry wholesale, so omitted aliases would be lost.
    const out = buildAliasSaveInput("လီဒ်", {
      name: "လိဒ်စ် ယူနိုက်တက်",
      aliases: ["Leeds", "Leeds United"],
    });
    assert.ok("aliases" in out);
    assert.deepEqual(out.aliases, ["လီဒ်", "Leeds", "Leeds United"]);
  });

  it("never repeats the canonical name as an alias", () => {
    const out = buildAliasSaveInput("လီဒ်", {
      name: "လိဒ်စ် ယူနိုက်တက်",
      aliases: ["လိဒ်စ် ယူနိုက်တက်", "Leeds"],
    });
    assert.ok("aliases" in out);
    assert.ok(!out.aliases.includes("လိဒ်စ် ယူနိုက်တက်"));
  });

  it("refuses to save the name as its own alias", () => {
    const out = buildAliasSaveInput("လိဒ်စ် ယူနိုက်တက်", { name: "လိဒ်စ် ယူနိုက်တက်" });
    assert.deepEqual(out, { error: "same-name" });
  });

  it("refuses an empty scanned name", () => {
    assert.deepEqual(buildAliasSaveInput("   ", { name: "လိဒ်" }), { error: "empty" });
  });

  it("collapses whitespace so a pasted name still matches", () => {
    const out = buildAliasSaveInput("  လီဒ်   ", { name: "လိဒ်စ် ယူနိုက်တက်", aliases: [] });
    assert.ok("aliases" in out);
    assert.deepEqual(out.aliases, ["လီဒ်"]);
  });
});
