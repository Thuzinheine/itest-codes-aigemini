import test from "node:test";
import assert from "node:assert/strict";

import {
  detectMatchEventAlerts,
  resolveGoalScoreDisplay,
  type FixtureSnapshot,
  type TrackedFixtureEntry,
} from "../src/lib/matchAlerts.ts";

function makeTracked(status: string, homeScore: number | null, awayScore: number | null): Map<string, TrackedFixtureEntry> {
  return new Map([
    [
      "fx-1",
      {
        fixture: {
          id: "fx-1",
          leagueId: "lg-1",
          status,
          statusLabel: status === "live" ? "45'" : status.toUpperCase(),
          minute: status === "live" ? 45 : null,
          kickoff: null,
          home: { name: "Home FC", score: homeScore },
          away: { name: "Away FC", score: awayScore },
        },
        homeTeam: "Home FC",
        awayTeam: "Away FC",
        league: "Test League",
        source: "mix555",
      },
    ],
  ]);
}

test("detectMatchEventAlerts seeds silently when previous live score was null instead of faking 0-0 -> 2-2", () => {
  const prev = new Map<string, FixtureSnapshot>([
    ["fx-1", { status: "live", homeScore: null, awayScore: null }],
  ]);
  const res = detectMatchEventAlerts({
    prevSnapshots: prev,
    tracked: makeTracked("live", 2, 2),
    seenIds: new Set(),
    now: 1000,
  });
  assert.equal(res.alerts.length, 0);
  assert.deepEqual(res.nextSnapshots.get("fx-1"), { status: "live", homeScore: 2, awayScore: 2 });
});

test("detectMatchEventAlerts brackets only single-side goal and omits brackets when both sides jump", () => {
  const prevZero = new Map<string, FixtureSnapshot>([
    ["fx-1", { status: "live", homeScore: 0, awayScore: 0 }],
  ]);

  const homeGoal = detectMatchEventAlerts({
    prevSnapshots: prevZero,
    tracked: makeTracked("live", 1, 0),
    seenIds: new Set(),
    now: 1000,
  });
  assert.equal(homeGoal.alerts.length, 1);
  assert.equal(homeGoal.alerts[0].scorerSide, "home");
  assert.equal(homeGoal.alerts[0].to, "[1] - 0");

  const awayGoal = detectMatchEventAlerts({
    prevSnapshots: prevZero,
    tracked: makeTracked("live", 0, 1),
    seenIds: new Set(),
    now: 1000,
  });
  assert.equal(awayGoal.alerts.length, 1);
  assert.equal(awayGoal.alerts[0].scorerSide, "away");
  assert.equal(awayGoal.alerts[0].to, "0 - [1]");

  const bothJump = detectMatchEventAlerts({
    prevSnapshots: prevZero,
    tracked: makeTracked("live", 2, 2),
    seenIds: new Set(),
    now: 1000,
  });
  assert.equal(bothJump.alerts.length, 1);
  assert.equal(bothJump.alerts[0].scorerSide, "both");
  assert.equal(bothJump.alerts[0].to, "2 - 2");
});

test("resolveGoalScoreDisplay strips legacy double brackets and identifies single vs multi-side vs correction", () => {
  const legacyBoth = resolveGoalScoreDisplay({
    from: "0 - 0",
    to: "[2] - [2]",
    scorerSide: "both",
  });
  assert.equal(legacyBoth.isMultiSide, true);
  assert.equal(legacyBoth.homeScored, false);
  assert.equal(legacyBoth.awayScored, false);
  assert.equal(legacyBoth.cleanFrom, "0 - 0");
  assert.equal(legacyBoth.cleanTo, "2 - 2");
  assert.equal(legacyBoth.homeDelta, 2);
  assert.equal(legacyBoth.awayDelta, 2);

  const singleHome = resolveGoalScoreDisplay({
    from: "1 - 1",
    to: "[2] - 1",
    scorerSide: "home",
  });
  assert.equal(singleHome.homeScored, true);
  assert.equal(singleHome.awayScored, false);
  assert.equal(singleHome.homeTo, 2);
  assert.equal(singleHome.awayTo, 1);

  const correction = resolveGoalScoreDisplay({
    from: "1 - 0",
    to: "0 - 0",
    scorerSide: null,
  });
  assert.equal(correction.isScoreCorrection, true);
  assert.equal(correction.homeScored, false);
  assert.equal(correction.awayScored, false);
});
