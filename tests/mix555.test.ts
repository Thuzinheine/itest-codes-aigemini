import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MIX555_ENDPOINT,
  MIX555_MAX_CHANGES_PER_MATCH,
  adaptMix555Match,
  adaptMix555Matches,
  applyMix555Poll,
  formatMix555Clock,
  formatMix555Line,
  mix555Signature,
  pruneMix555History,
  summarizeMix555Change,
  type Mix555History,
  type Mix555Match,
  type Mix555Row,
} from "../lib/mix555.ts";

function match(over: Partial<Mix555Match> = {}): Mix555Match {
  return {
    id: 1001,
    home: { name: "ကာစင်ပါစာ", engName: "Kasimpasa", league: { name: "Turkey Cup" } },
    away: { name: "ယေရှီယုတ် B", engName: "Yeni Malatyaspor" },
    startTime: "2026-12-22T13:30:00Z",
    odds: 2,
    price: -50,
    homeUpper: true,
    goalTotal: 4,
    goalTotalPrice: 95,
    highTax: true,
    status: 1,
    ...over,
  };
}

function row(over: Partial<Mix555Row> = {}): Mix555Row {
  return { ...adaptMix555Match(match()), ...over };
}

describe("formatMix555Line", () => {
  it("writes a positive water as +N", () => {
    assert.equal(formatMix555Line(2, 65), "2 +65");
  });

  it("writes a negative water as -N", () => {
    assert.equal(formatMix555Line(2, -50), "2 -50");
  });

  it("writes base zero as =", () => {
    assert.equal(formatMix555Line(0, -15), "= -15");
  });

  it("writes zero water on a whole line as 'N ='", () => {
    assert.equal(formatMix555Line(3, 0), "3 =");
  });

  it("writes zero water on a level line as a lone =", () => {
    assert.equal(formatMix555Line(0, 0), "=");
  });

  it("treats a missing market as zero rather than NaN", () => {
    assert.equal(formatMix555Line(undefined, undefined), "=");
  });
});

describe("formatMix555Clock", () => {
  it("converts UTC to Myanmar time (UTC+6:30)", () => {
    // 13:30 UTC -> 20:00 MMT
    assert.equal(formatMix555Clock("2026-12-22T13:30:00Z"), "8:00 PM");
  });

  it("crosses midnight correctly", () => {
    // 18:00 UTC -> 00:30 MMT next day
    assert.equal(formatMix555Clock("2026-12-22T18:00:00Z"), "12:30 AM");
  });

  it("keeps a two-digit minute", () => {
    assert.equal(formatMix555Clock("2026-12-22T05:15:00Z"), "11:45 AM");
  });

  it("returns empty for junk input", () => {
    assert.equal(formatMix555Clock("not a date"), "");
    assert.equal(formatMix555Clock(""), "");
    assert.equal(formatMix555Clock(undefined), "");
  });
});

describe("adaptMix555Match", () => {
  it("pins the endpoint to one constant", () => {
    assert.equal(MIX555_ENDPOINT, "https://api.555mix.com/api/collections/last/all");
  });

  it("carries the Body price into the sheet's handicap cell", () => {
    const out = adaptMix555Match(match());
    assert.equal(out.handicap, "2 -50");
    assert.equal(out.homeOdds, "");
    assert.equal(out.awayOdds, "");
  });

  it("carries the goal market into goalLine", () => {
    const out = adaptMix555Match(match());
    assert.equal(out.goalLine, "4 +95");
    assert.equal(out.goalDown, "");
  });

  it("marks the upper side from homeUpper", () => {
    assert.equal(adaptMix555Match(match()).homeHasArrow, true);
    assert.equal(adaptMix555Match(match({ homeUpper: false })).awayHasArrow, true);
    assert.equal(adaptMix555Match(match({ homeUpper: false })).homeHasArrow, false);
  });

  it("keeps the English names for the bilingual pairing pass", () => {
    const out = adaptMix555Match(match());
    assert.equal(out.homeTeamEn, "Kasimpasa");
    assert.equal(out.awayTeamEn, "Yeni Malatyaspor");
  });

  it("falls back to the match-level league when the team has none", () => {
    const out = adaptMix555Match(
      match({
        home: { name: "A", engName: "A" },
        away: { name: "B", engName: "B" },
        league: { name: "Liga Next Gen U23" },
      })
    );
    assert.equal(out.league, "Liga Next Gen U23");
  });

  it("records the tax tier", () => {
    assert.equal(adaptMix555Match(match({ highTax: true })).highTax, true);
    assert.equal(adaptMix555Match(match({ highTax: false })).highTax, false);
  });

  it("leaves the struck-through slots empty", () => {
    const out = adaptMix555Match(match());
    assert.equal(out.prevHandicap, "");
    assert.equal(out.prevGoalLine, "");
  });
});

describe("adaptMix555Matches", () => {
  it("keeps live fixtures only", () => {
    const out = adaptMix555Matches([
      match({ id: 1 }),
      match({ id: 2, finished: true }),
      match({ id: 3, canceled: true }),
      match({ id: 4, status: 0 }),
      match({ id: 5 }),
    ]);
    assert.deepEqual(
      out.map((r) => r.mix555Id),
      [1, 5]
    );
  });

  it("drops an entry with no id", () => {
    const out = adaptMix555Matches([{ id: undefined as unknown as number }]);
    assert.equal(out.length, 0);
  });

  it("survives a missing matches array", () => {
    assert.deepEqual(adaptMix555Matches(undefined), []);
  });
});

describe("applyMix555Poll", () => {
  it("does not count the first sighting as a change", () => {
    const { history, changedIds } = applyMix555Poll(null, [row()], 1000);
    assert.equal(changedIds.length, 0);
    assert.equal(history["1001"].count, 0);
    assert.equal(history["1001"].last.handicap, "2 -50");
  });

  it("counts a Body move once", () => {
    const first = applyMix555Poll(null, [row()], 1000);
    const second = applyMix555Poll(first.history, [row({ handicap: "2 -65" })], 2000);
    assert.deepEqual(second.changedIds, ["1001"]);
    assert.equal(second.history["1001"].count, 1);
    assert.equal(second.history["1001"].lastChangedAt, 2000);
    assert.equal(second.history["1001"].changes[0].kind, "body");
    assert.equal(second.history["1001"].changes[0].from, "2 -50");
    assert.equal(second.history["1001"].changes[0].to, "2 -65");
  });

  it("counts a Goal move separately when both move", () => {
    const first = applyMix555Poll(null, [row()], 1000);
    const second = applyMix555Poll(
      first.history,
      [row({ handicap: "2 -65", goalLine: "4 +80" })],
      2000
    );
    assert.equal(second.history["1001"].count, 2);
    assert.deepEqual(
      second.history["1001"].changes.map((c) => c.kind),
      ["goal", "body"]
    );
  });

  it("ignores an unchanged poll", () => {
    const first = applyMix555Poll(null, [row()], 1000);
    const second = applyMix555Poll(first.history, [row()], 2000);
    assert.equal(second.changedIds.length, 0);
    assert.equal(second.history["1001"].count, 0);
  });

  it("caps the stored changes but keeps the total count", () => {
    let history: Mix555History | null = applyMix555Poll(null, [row()], 0).history;
    for (let i = 1; i <= MIX555_MAX_CHANGES_PER_MATCH + 5; i++) {
      history = applyMix555Poll(history, [row({ handicap: `2 -${i}` })], i * 1000).history;
    }
    assert.equal(history["1001"].count, MIX555_MAX_CHANGES_PER_MATCH + 5);
    assert.equal(history["1001"].changes.length, MIX555_MAX_CHANGES_PER_MATCH);
  });

  it("keeps history for a fixture that left the feed", () => {
    const first = applyMix555Poll(null, [row()], 1000);
    const moved = applyMix555Poll(first.history, [row({ handicap: "2 -70" })], 2000);
    const empty = applyMix555Poll(moved.history, [], 3000);
    assert.equal(empty.history["1001"].count, 1);
  });

  it("tracks two fixtures independently", () => {
    const a = row({ mix555Id: 1 });
    const b = row({ mix555Id: 2 });
    const first = applyMix555Poll(null, [a, b], 1000);
    const second = applyMix555Poll(
      first.history,
      [{ ...a, handicap: "2 -90" }, b],
      2000
    );
    assert.deepEqual(second.changedIds, ["1"]);
    assert.equal(second.history["1"].count, 1);
    assert.equal(second.history["2"].count, 0);
  });
});

describe("summarizeMix555Change", () => {
  it("returns null before anything moves", () => {
    const { history } = applyMix555Poll(null, [row()], 1000);
    assert.equal(summarizeMix555Change(history, row()), null);
  });

  it("returns the count and newest timestamp after a move", () => {
    const first = applyMix555Poll(null, [row()], 1000);
    const second = applyMix555Poll(first.history, [row({ handicap: "2 -60" })], 5000);
    assert.deepEqual(summarizeMix555Change(second.history, row()), {
      count: 1,
      lastChangedAt: 5000,
    });
  });

  it("returns null when the row has no feed id", () => {
    const { history } = applyMix555Poll(null, [row()], 1000);
    const stray = { ...row(), mix555Id: undefined as unknown as number };
    assert.equal(summarizeMix555Change(history, stray), null);
  });
});

describe("pruneMix555History", () => {
  it("drops fixtures no longer in the feed", () => {
    const first = applyMix555Poll(null, [row({ mix555Id: 1 }), row({ mix555Id: 2 })], 1000);
    const pruned = pruneMix555History(first.history, [row({ mix555Id: 1 })]);
    assert.deepEqual(Object.keys(pruned), ["1"]);
  });

  it("handles an empty history", () => {
    assert.deepEqual(pruneMix555History(null, [row()]), {});
  });
});

describe("mix555Signature", () => {
  it("reads only the two priced cells", () => {
    assert.deepEqual(mix555Signature(row({ handicap: "1 +20", goalLine: "3 -10" })), {
      handicap: "1 +20",
      goalLine: "3 -10",
    });
  });

  it("trims whitespace so a padded value is not a false change", () => {
    assert.equal(mix555Signature({ handicap: "  2 -50 " }).handicap, "2 -50");
  });
});
