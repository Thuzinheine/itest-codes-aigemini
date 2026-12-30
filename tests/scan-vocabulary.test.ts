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
