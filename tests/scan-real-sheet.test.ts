import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  linkScannedFixtures,
  type LiveFixtureLike,
  type LiveLeagueLike,
  type ScannedFixtureLike,
  type ScannedLeagueLike,
} from "../src/lib/liveFixtureLink.ts";

/**
 * A frozen copy of one real sheet.
 *
 * Every other linking test builds a handful of rows by hand, which cannot show
 * whether a change helps the sheets the reader actually scans. This file is the
 * 42 rows an OCR pass produced from the printed sheet on 2026-12-20 together
 * with the fixtures the feed served that day, so the linker is measured rather
 * than argued about.
 *
 * The counts below are a floor, not a target: a future change that links *more*
 * rows is welcome (the assertions name the rows that must keep working), but a
 * change that silently drops one of them fails here first.
 */
const snapshot = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests", "fixtures", "scan-real-sheet.json"), "utf8")
) as {
  rows: ScannedFixtureLike[];
  leagues: LiveLeagueLike[];
  fixtures: LiveFixtureLike[];
  expectedHits: { row: number; home: string; away: string }[];
};

const registry = (() => {
  const raw = JSON.parse(
    readFileSync(path.resolve(process.cwd(), "data", "team-names.json"), "utf8")
  ) as { leagues: { league: string; leagueAliases?: string[]; teams: { name: string; aliases?: string[] }[] }[] };
  return raw.leagues.map<ScannedLeagueLike>((group) => ({
    league: group.league,
    leagueAliases: group.leagueAliases ?? [],
    teams: group.teams.map((team) => ({ name: team.name, aliases: team.aliases ?? [] })),
  }));
})();

const link = () =>
  linkScannedFixtures({
    rows: snapshot.rows,
    registry,
    fixtures: snapshot.fixtures,
    leagues: snapshot.leagues,
  });

describe("the real 42-row sheet", () => {
  it("still places every row it used to place on the same fixture", () => {
    const { hits } = link();
    const placed = new Map(
      [...hits.entries()].map(([index, hit]) => [index, `${hit.fixture.home.name}|${hit.fixture.away.name}`])
    );
    const lost = snapshot.expectedHits.filter(
      (expected) => placed.get(expected.row) !== `${expected.home}|${expected.away}`
    );
    assert.deepEqual(lost, [], `rows that moved or were lost: ${JSON.stringify(lost)}`);
  });

  it("keeps the three rows that have no fixture in a dash, not a guess", () => {
    // Brighton v Everton was not played in the two days the feed covers, so the
    // sheet's "ဘရိုက်တန် v အဲဗာတန်" is a real fixture on another day. The other
    // two are misreads the linker must refuse rather than approximate:
    //   "ဗီလာရ excelencia v လီဗာတောက်" — a name the registry cannot place,
    //   "ထက္ချင်ဇင် v ကိုင်တရိုဂျက်"   — no Belgian pair sits near either spelling.
    const { hits, reasons } = link();
    for (const row of [0, 12, 36]) {
      assert.equal(hits.has(row), false, `row ${row} must stay unlinked`);
      assert.ok(reasons.has(row), `row ${row} must say why it has no score`);
    }
  });

  it("never gives one fixture to two rows", () => {
    const { hits } = link();
    const ids = [...hits.values()].map((hit) => hit.fixture.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  it("keeps the Swiss rows linkable now that the group exists", () => {
    // Switzerland was missing from the registry entirely, so all six Swiss rows
    // of the sheet ended in a dash. The group was added on the strength of this
    // sheet; three of its rows are printed here.
    const { hits } = link();
    const swiss = [27, 28, 29].filter((row) => hits.has(row));
    assert.deepEqual(swiss, [27, 28, 29]);
  });
});
