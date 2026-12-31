import test from "node:test";
import assert from "node:assert/strict";
import {
  buildVocabularyPrompt,
  mergeVocabularyIntoRegistry,
  normalizeScanVocabulary,
} from "../lib/scan-vocabulary.ts";
import type { TeamNamesRegistry } from "../lib/team-names-types.ts";

const registry: TeamNamesRegistry = {
  schemaVersion: 1,
  updatedAt: "2026-12-30",
  leagues: [
    {
      league: "England Premier League",
      leagueAliases: ["English Premier League"],
      teams: [{ name: "အာဆင်နယ်", aliases: ["Arsenal"] }],
    },
  ],
};

test("normalizes and dedupes scan vocabulary entries", () => {
  const out = normalizeScanVocabulary([
    { league: "English Premier League", name: "အာဆင်နယ်", engName: "Arsenal" },
    { league: "English Premier League", name: "အာဆင်နယ်", engName: "Arsenal" },
    { league: "", name: "", engName: "" },
    "bogus",
  ]);
  assert.equal(out.length, 1);
  assert.equal(out[0].name, "အာဆင်နယ်");
});

test("keeps the source of each vocabulary entry for short-code cross-checking", () => {
  const out = normalizeScanVocabulary([
    { league: "English Premier League", name: "ဘရန့်ဖို့ဒ်", engName: "Brentford", source: "local" },
    { league: "English Premier League", name: "ဘရန့်ဖို့ဒ်", engName: "Brentford", source: "mix555" },
    { league: "English Premier League", name: "Brentford", engName: "", source: "unknown" },
  ]);
  assert.equal(out.length, 3);
  assert.equal(out[0].source, "local");
  assert.equal(out[1].source, "mix555");
  assert.equal(out[2].source, undefined);
});

test("prompt lists known clubs with their short OCR keys", () => {
  const prompt = buildVocabularyPrompt(registry.leagues);
  assert.match(prompt, /အာဆင်နယ် \(အဆန\)/);
  assert.match(prompt, /SHORT-CODE RULE/);
});

test("merges client vocabulary teams into the correction registry", () => {
  const merged = mergeVocabularyIntoRegistry(registry, [
    { league: "English Premier League", name: "ဘရန်းဖို့ဒ်", engName: "Brentford" },
  ]);
  const epl = merged.leagues.find((l) => l.league === "England Premier League")!;
  assert.ok(epl.teams.some((t) => t.name === "ဘရန်းဖို့ဒ်"));
  assert.equal(registry.leagues[0].teams.length, 1, "input registry must not be mutated");
});

test("preserves and merges team aliases and leagueAliases for Local Scan checks", () => {
  const entries = normalizeScanVocabulary([
    {
      league: "EPL",
      name: "အက်စတွန်ဗီလာ",
      engName: "Aston Villa",
      aliases: ["ဗီလာ", "Villa", "ဗီလာ"],
      leagueAliases: ["English Premier League", "အင်္ဂလန် ပရီးမီးယားလိဂ်"],
      source: "local",
    },
  ]);
  assert.deepEqual(entries[0].aliases, ["ဗီလာ", "Villa"]);
  assert.deepEqual(entries[0].leagueAliases, ["English Premier League", "အင်္ဂလန် ပရီးမီးယားလိဂ်"]);

  const merged = mergeVocabularyIntoRegistry(registry, entries);
  const epl = merged.leagues.find((l) => l.league === "England Premier League")!;
  assert.ok(epl.leagueAliases.includes("အင်္ဂလန် ပရီးမီးယားလိဂ်"));
  const villa = epl.teams.find((t) => t.name === "အက်စတွန်ဗီလာ")!;
  assert.ok(villa);
  assert.ok(villa.aliases.includes("ဗီလာ"));
  assert.ok(villa.aliases.includes("Villa"));
});
