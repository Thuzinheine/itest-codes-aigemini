import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildDeterministicComparison,
  evaluateOddsPair,
  matchRowsDeterministically,
  myanmarOddsDiffUnits,
  parseGoalUnderOverEquivalent,
  parseMyanmarToken,
  parseOddsLine,
  payoutPctFromPos200,
} from "../lib/odds-math.ts";
import type { LeagueTeamNames } from "../lib/team-names-types.ts";

describe("parseOddsLine & parseMyanmarToken", () => {
  it("maps Myanmar handicap notation onto a continuous 200-pt-per-goal scale", () => {
    assert.equal(parseOddsLine("=")?.score200, 0);
    assert.equal(parseOddsLine("= -50")?.score200, 50);
    assert.equal(parseOddsLine("= -")?.score200, 100);
    assert.equal(parseOddsLine("1 +100")?.score200, 100);
    assert.equal(parseOddsLine("1 +50")?.score200, 150);
    assert.equal(parseOddsLine("1 =")?.score200, 200);
    assert.equal(parseOddsLine("1 -50")?.score200, 250);
    assert.equal(parseOddsLine("2 +65")?.score200, 335);
    assert.equal(parseOddsLine("2 -100")?.score200, 500);
    assert.equal(parseOddsLine("3 +100")?.score200, 500);
    assert.equal(parseOddsLine("3 -20")?.score200, 620);
    assert.equal(parseOddsLine("3 -")?.score200, 700);
  });

  it("parses bare minus (= - and 3 -) as full -100 ပြား", () => {
    assert.equal(parseMyanmarToken("= -")?.water, -100);
    assert.equal(parseMyanmarToken("3 -")?.water, -100);
    assert.equal(parseMyanmarToken("= =")?.water, 0);
    assert.equal(parseMyanmarToken("= -0")?.water, 0);
    assert.equal(myanmarOddsDiffUnits("= -", "= -95"), 5);
  });

  it("matches equivalent Asian Handicap and split-goal notations", () => {
    assert.equal(parseOddsLine("-0.75")?.score200, parseOddsLine("1 +50")?.score200);
    assert.equal(parseOddsLine("0/0.5")?.score200, parseOddsLine("= -50")?.score200);
    assert.equal(parseOddsLine("2.5/3")?.score200, parseOddsLine("3 +50")?.score200);
  });

  it("converts Goal Under (G ↓) into Over-equivalent scale", () => {
    assert.equal(parseGoalUnderOverEquivalent("3 +30")?.score200, 630);
    assert.equal(parseGoalUnderOverEquivalent("3 -80")?.score200, 520);
    assert.equal(parseGoalUnderOverEquivalent("3 -")?.score200, 500);
  });

  it("clamps per-outcome payout % strictly within [-100, +100]", () => {
    assert.equal(payoutPctFromPos200(220, 0), -100);
    assert.equal(payoutPctFromPos200(220, 1), -20);
    assert.equal(payoutPctFromPos200(220, 2), 100);
    assert.equal(payoutPctFromPos200(220, 4), 100); // never +200% or +300%
    assert.equal(payoutPctFromPos200(500, 2), -100);
    assert.equal(payoutPctFromPos200(500, 3), 100);
  });
});

describe("evaluateOddsPair (continuous Myanmar payout math)", () => {
  it("computes true signed diff across = (1 -20 vs 1 +5 => 25 ပြား, 1 +50 vs 1 -50 => 100 ပြား)", () => {
    const r1 = evaluateOddsPair(
      { handicap: "1 -20", awayOdds: "1 =", homeHasArrow: true, awayHasArrow: false },
      { handicap: "1 +5", awayOdds: "", homeHasArrow: true, awayHasArrow: false },
      "mm"
    );
    assert.equal(r1.bodyFavGapUnits, 25);
    assert.equal(r1.bodyGapAwayUnits, 5);
    assert.equal(r1.bodyOutsideLocalSpread, true);
    assert.equal(r1.bodyOutsideUnits, 5);
    assert.equal(r1.hasDiscrepancy, true);
    const bodyOutcome = r1.outcomeRows.find((o) => o.market === "body");
    assert.equal(bodyOutcome?.localPct, -20);
    assert.equal(bodyOutcome?.onlinePct, 5);
    assert.equal(bodyOutcome?.diffPct, 25);

    const r2 = evaluateOddsPair(
      { handicap: "1 +50", awayOdds: "", homeHasArrow: true, awayHasArrow: false },
      { handicap: "1 -50", awayOdds: "", homeHasArrow: true, awayHasArrow: false },
      "mm"
    );
    assert.equal(r2.bodyFavGapUnits, 100);
    assert.equal(r2.hasDiscrepancy, true);
  });

  it("crosses the half-goal seam seamlessly (G↑ 3+80 / G↓ 3- vs 2-95 => 25 / 5 ပြား, line diff 0)", () => {
    const res = evaluateOddsPair(
      {
        handicap: "1 =",
        awayOdds: "1 -20",
        homeHasArrow: false,
        awayHasArrow: true,
        goalLine: "3 +80",
        goalDown: "3 -",
      },
      { handicap: "", awayOdds: "1 +5", homeHasArrow: false, awayHasArrow: true, goalLine: "2 -95", goalDown: "" },
      "mm"
    );
    assert.equal(res.bodyFavGapUnits, 25);
    assert.equal(res.bodyGapHomeUnits, 5);
    assert.equal(res.goalGapOverUnits, 25);
    assert.equal(res.goalGapUnderUnits, 5);
    assert.equal(res.goalLineDiff, 0);
    assert.equal(res.goalOutsideLocalSpread, true);
    assert.equal(res.goalOutsideUnits, 5);
    assert.equal(res.goalGapWater, 25);

    const gRows = res.outcomeRows.filter((o) => o.market === "goal");
    assert.equal(gRows.length, 2);
    assert.deepEqual(
      gRows.map((g) => ({ local: g.localPct, online: g.onlinePct, diff: g.diffPct })),
      [
        { local: -100, online: -95, diff: 5 },
        { local: 80, online: 100, diff: 20 },
      ]
    );
  });

  it("reports whole-goal line diff only when continuous gap >= 200 ပြား (3 = vs 2 =)", () => {
    const res = evaluateOddsPair(
      { handicap: "1 =", awayOdds: "1 -20", homeHasArrow: true, awayHasArrow: false, goalLine: "3 =", goalDown: "" },
      { handicap: "2 =", awayOdds: "", homeHasArrow: true, awayHasArrow: false, goalLine: "2 =", goalDown: "" },
      "mm"
    );
    assert.equal(res.bodyFavGapUnits, 200);
    assert.equal(res.bodyLineDiff, 1);
    assert.equal(res.goalGapOverUnits, 200);
    assert.equal(res.goalLineDiff, 1);
    assert.equal(res.hasDiscrepancy, true);
  });

  it("computes true signed gap on arrow-side flip (Local ↑Home = -20 vs 555mix ↑Away = -20 => 40 ပြား)", () => {
    const res = evaluateOddsPair(
      { handicap: "= -20", awayOdds: "= =", homeHasArrow: true, awayHasArrow: false },
      { handicap: "", awayOdds: "= -20", homeHasArrow: false, awayHasArrow: true },
      "mm"
    );
    assert.equal(res.bodyAdvantageSide, "flip");
    assert.equal(res.bodyFavGapUnits, 40);
    assert.equal(res.hasDiscrepancy, true);
    assert.match(res.discrepancyNote, /↑ ဘက်ပြောင်းနေ/);
    const drawRow = res.outcomeRows.find((o) => o.market === "body");
    assert.equal(drawRow?.localPct, -20);
    assert.equal(drawRow?.onlinePct, 20);
    assert.equal(drawRow?.diffPct, 40);
  });

  it("equates Asian -0.75 with Myanmar 1 +50", () => {
    const res = evaluateOddsPair(
      { handicap: "1 +50", awayOdds: "1 -70", homeHasArrow: true, awayHasArrow: false },
      { handicap: "-0.75", awayOdds: "", homeHasArrow: true, awayHasArrow: false },
      "en"
    );
    assert.equal(res.bodyGapHomeUnits, 0);
    assert.equal(res.goalGapWater, null);
  });

  it("handles full and partial closed (ပိတ်) lines accurately", () => {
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

    const partialClosed = evaluateOddsPair(
      { handicap: "1 =", awayOdds: "1 -20", homeHasArrow: true, goalLine: "3 +80", goalDown: "ပိတ်" },
      { handicap: "1 =", awayOdds: "", homeHasArrow: true, goalLine: "ပိတ်" },
      "mm"
    );
    assert.equal(partialClosed.isClosedGoal, true);
    assert.match(partialClosed.discrepancyNote, /Goal 555mix ပိတ် \(Local: 3 \+80\)/);
    assert.doesNotMatch(partialClosed.discrepancyNote, /Goal နှစ်ဖက်လုံး ပိတ်/);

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
