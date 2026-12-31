import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildDeterministicComparison,
  evaluateOddsPair,
  matchRowsDeterministically,
  parseGoalUnderOverEquivalent,
  parseOddsLine,
} from "../lib/odds-math.ts";
import type { LeagueTeamNames } from "../lib/team-names-types.ts";

describe("parseOddsLine", () => {
  it("maps Myanmar handicap notation onto a continuous 200-pt-per-goal scale", () => {
    assert.equal(parseOddsLine("=")?.score200, 0);
    assert.equal(parseOddsLine("= -50")?.score200, 50);
    assert.equal(parseOddsLine("1 +50")?.score200, 150);
    assert.equal(parseOddsLine("1 =")?.score200, 200);
    assert.equal(parseOddsLine("1 -50")?.score200, 250);
    assert.equal(parseOddsLine("2 +65")?.score200, 335);
    assert.equal(parseOddsLine("3 -20")?.score200, 620);
    assert.equal(parseOddsLine("3 -")?.score200, 600);
  });

  it("matches equivalent Asian Handicap and split-goal notations", () => {
    assert.equal(parseOddsLine("-0.75")?.score200, parseOddsLine("1 +50")?.score200);
    assert.equal(parseOddsLine("0/0.5")?.score200, parseOddsLine("= -50")?.score200);
    assert.equal(parseOddsLine("2.5/3")?.score200, parseOddsLine("3 +50")?.score200);
  });

  it("converts Goal Under (G ↓) into Over-equivalent scale", () => {
    assert.equal(parseGoalUnderOverEquivalent("3 +30")?.score200, 630);
    assert.equal(parseGoalUnderOverEquivalent("3 -80")?.score200, 520);
  });
});

describe("evaluateOddsPair (Myanmar body diff)", () => {
  it("computes per-side body diff per doc (1+5 vs 1= / 1-20 => 5 / 15 magnitude)", () => {
    const res = evaluateOddsPair(
      {
        handicap: "1 =",
        awayOdds: "1 -20",
        homeHasArrow: false,
        awayHasArrow: true,
      },
      {
        handicap: "1 +5",
        awayOdds: "",
        homeHasArrow: true,
        awayHasArrow: false,
      },
      "mm"
    );
    assert.equal(res.bodyGapHomeUnits, 5);
    assert.equal(res.bodyGapAwayUnits, 15);
    assert.equal(res.bodyFavGapUnits, 5);
  });

  it("computes same-level same-side diff (1+50 vs 1+30 => 20)", () => {
    const res = evaluateOddsPair(
      { handicap: "1 +30", awayOdds: "", homeHasArrow: true, awayHasArrow: false },
      { handicap: "1 +50", awayOdds: "", homeHasArrow: true, awayHasArrow: false },
      "en"
    );
    assert.equal(res.bodyGapHomeUnits, 20);
  });

  it("computes same-level opposite-sign magnitude diff (1+5 vs 1-20 => 15 per doc)", () => {
    const res = evaluateOddsPair(
      { handicap: "1 -20", awayOdds: "", homeHasArrow: true, awayHasArrow: false },
      { handicap: "1 +5", awayOdds: "", homeHasArrow: true, awayHasArrow: false },
      "en"
    );
    assert.equal(res.bodyGapHomeUnits, 15);
  });

  it("computes goal diff per doc (G↑ 3+80 vs 2-95 => 15, G↓ 3- vs 2-95 => 5, line diff 1)", () => {
    const res = evaluateOddsPair(
      { handicap: "1 =", awayOdds: "1 -20", homeHasArrow: false, awayHasArrow: true, goalLine: "3 +80", goalDown: "3 -" },
      { handicap: "", awayOdds: "1 +5", homeHasArrow: false, awayHasArrow: true, goalLine: "2 -95", goalDown: "" },
      "mm"
    );
    assert.equal(res.bodyFavGapUnits, 15);
    assert.equal(res.goalGapOverUnits, 15);
    assert.equal(res.goalGapUnderUnits, 5);
    assert.equal(res.goalLineDiff, 1);
  });

  it("wraps cross-sign diff that exceeds 100 units (Arzin: 1-50/1+30 vs 1+70 => 20/40)", () => {
    const res = evaluateOddsPair(
      { handicap: "1 -50", awayOdds: "1 +30", homeHasArrow: false, awayHasArrow: true },
      { handicap: "", awayOdds: "1 +70", homeHasArrow: false, awayHasArrow: true },
      "mm"
    );
    assert.equal(res.bodyGapHomeUnits, 20);
    assert.equal(res.bodyGapAwayUnits, 40);
  });

  it("equates Asian -0.75 with Myanmar 1 +50 (fallback)", () => {
    const res = evaluateOddsPair(
      { handicap: "1 +50", awayOdds: "1 -70", homeHasArrow: true, awayHasArrow: false },
      { handicap: "-0.75", awayOdds: "", homeHasArrow: true, awayHasArrow: false },
      "en"
    );
    assert.equal(res.bodyGapHomeUnits, 0);
    assert.equal(res.goalGapWater, null);
  });

  it("flags Body handicap line mismatch even when water magnitude diff is 0", () => {
    const res = evaluateOddsPair(
      { handicap: "1 -20", awayOdds: "1 =", homeHasArrow: true, awayHasArrow: false },
      { handicap: "2 -20", awayOdds: "", homeHasArrow: true, awayHasArrow: false },
      "mm"
    );
    assert.equal(res.bodyLineDiff, 1);
    assert.equal(res.bodyFavGapUnits, 0);
    assert.equal(res.bodyGapWater, 0);
    assert.equal(res.hasDiscrepancy, true);
    assert.equal(res.bodyAdvantageSide, "online");
    assert.match(res.discrepancyNote, /Body မျဉ်း 1 လုံး ကွာ/);
  });

  it("detects arrow-side flip without mislabeling home/away values and aligns bodyGapWater", () => {
    const res = evaluateOddsPair(
      { handicap: "1 =", awayOdds: "1 -20", homeHasArrow: false, awayHasArrow: true },
      { handicap: "1 +5", awayOdds: "", homeHasArrow: true, awayHasArrow: false },
      "mm"
    );
    assert.equal(res.bodyFavGapUnits, 5);
    assert.equal(res.bodyGapWater, 5);
    assert.equal(res.bodyAdvantageSide, "flip");
    assert.equal(res.hasDiscrepancy, true);
    assert.match(res.discrepancyNote, /Body အပေါ် 1 = နှင့် 1 \+5 = 5 ပြား/);
    assert.match(res.discrepancyNote, /↑ ဘက်ပြောင်းနေ/);
    assert.doesNotMatch(res.discrepancyNote, /အောက် 1 -20 နှင့် 1 \+5 = 5 ပြား/);
  });

  it("flags closed (ပိတ်) Body and Goal lines explicitly", () => {
    const openVsClosed = evaluateOddsPair(
      { handicap: "ပိတ်", awayOdds: "ပိတ်", goalLine: "ပိတ်", goalDown: "ပိတ်" },
      { handicap: "1 +5", awayOdds: "", homeHasArrow: true, goalLine: "2 -95" },
      "mm"
    );
    assert.equal(openVsClosed.isClosedBody, true);
    assert.equal(openVsClosed.isClosedGoal, true);
    assert.equal(openVsClosed.hasDiscrepancy, true);
    assert.match(openVsClosed.discrepancyNote, /Body Local ပိတ်/);
    assert.match(openVsClosed.discrepancyNote, /Goal Local ပိတ်/);

    const bothClosed = evaluateOddsPair(
      { handicap: "ပိတ်", awayOdds: "ပိတ်", goalLine: "ပိတ်", goalDown: "ပိတ်" },
      { handicap: "ပိတ်", goalLine: "ပိတ်" },
      "mm"
    );
    assert.equal(bothClosed.isClosedBody, true);
    assert.equal(bothClosed.isClosedGoal, true);
    assert.equal(bothClosed.hasDiscrepancy, false);
  });
});

describe("matchRowsDeterministically & buildDeterministicComparison", () => {
  const leagues: LeagueTeamNames[] = [
    {
      league: "English Premier League",
      leagueAliases: ["EPL"],
      teams: [
        { name: "Arsenal", aliases: ["အာဆင်နယ်"] },
        { name: "Liverpool", aliases: ["လီဗာပူး"] },
      ],
    },
  ];

  it("matches exact, registry-alias, and leaves unknown rows unmatched", () => {
    const localRows = [
      {
        time: "8:30 PM",
        homeTeam: "အာဆင်နယ်",
        awayTeam: "လီဗာပူး",
        handicap: "1 -50",
        awayOdds: "1 +30",
        homeHasArrow: true,
        awayHasArrow: false,
        goalLine: "3 -20",
        goalDown: "3 =",
      },
      {
        time: "10:00 PM",
        homeTeam: "Unknown FC",
        awayTeam: "Mystery Utd",
        handicap: "= -40",
        awayOdds: "= +20",
        homeHasArrow: true,
        awayHasArrow: false,
        goalLine: "2 -50",
        goalDown: "2 +30",
      },
    ];
    const onlineRows = [
      {
        time: "8:30 PM",
        homeTeam: "Arsenal",
        awayTeam: "Liverpool",
        handicap: "1 -20",
        awayOdds: "",
        homeHasArrow: true,
        awayHasArrow: false,
        goalLine: "3 -20",
        goalDown: "",
      },
    ];

    const plan = matchRowsDeterministically(localRows, onlineRows, leagues);
    assert.equal(plan.matched.get(0)?.onlineIndex, 0);
    assert.equal(plan.matched.get(0)?.method, "registry");
    assert.deepEqual(plan.unmatchedLocalIndices, [1]);

    const result = buildDeterministicComparison(localRows, onlineRows, plan.matched, "en");
    assert.equal(result.stats.totalLocal, 2);
    assert.equal(result.stats.matched, 1);
    assert.equal(result.stats.unmatched, 1);
    assert.equal(result.stats.discrepant, 1);
    assert.equal(result.matches[0].status, "MATCHED");
    assert.equal(result.matches[0].hasDiscrepancy, true);
    assert.equal(result.matches[0].bodyGapHomeUnits, 30);
    assert.equal(result.matches[0].bodyGapAwayUnits, 10);
    assert.equal(result.matches[0].bodyGapWater, 30);
    assert.equal(result.matches[1].status, "UNMATCHED_ONLINE");
    assert.equal(result.matches[1].hasDiscrepancy, false);
  });
});
