import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MIX555_ENDPOINT_META_KEY,
  MIX555_HIGHLIGHT_LIMIT,
  maskMix555EndpointUrl,
  validateMix555EndpointUrl,
  MIX555_HIGHLIGHT_LIVE_LIMIT,
  MIX555_MAX_CHANGES_PER_MATCH,
  MIX555_DEFAULT_ORDER,
  adaptMix555Match,
  adaptMix555Matches,
  applyMix555Poll,
  buildMix555Catalog,
  countMix555NewToday,
  formatMix555Clock,
  formatMix555Line,
  isFamousMix555Highlight,
  isMix555Order,
  mergeMix555Catalogs,
  migrateMix555CustomAliases,
  mix555CatalogToRegistry,
  mix555LeagueTier,
  mix555Signature,
  mix555TeamAliasKey,
  mix555TeamSeenKey,
  myanmarDayStamp,
  normalizeMix555League,
  normalizeMix555SyncBase,
  orderMix555Rows,
  pickMix555Highlights,
  pruneMix555History,
  resolveMix555SlateId,
  mix555MoveDirection,
  summarizeMix555Change,
  summarizeMix555Moves,
  detectNewMix555Notices,
  mix555ArchiveScoreDates,
  normalizeMix555Slates,
  parseMix555RawMatches,
  type Mix555History,
  type Mix555HighlightCandidate,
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
  it("stores the upstream URL under one D1 meta key and validates HTTPS public URLs", () => {
    assert.equal(MIX555_ENDPOINT_META_KEY, "mix555_endpoint_url");
    assert.equal(validateMix555EndpointUrl("https://feeds.example.com/api/last/all").ok, true);
    assert.equal(validateMix555EndpointUrl("http://feeds.example.com/api/last/all").ok, false);
    assert.equal(validateMix555EndpointUrl("https://localhost/internal").ok, false);
    assert.equal(validateMix555EndpointUrl("https://127.0.0.1/internal").ok, false);
    assert.equal(validateMix555EndpointUrl("https://169.254.169.254/latest/meta-data").ok, false);
    assert.equal(validateMix555EndpointUrl("https://192.168.1.5/feed").ok, false);
    assert.equal(validateMix555EndpointUrl("https://user:pass@feeds.example.com/feed").ok, false);
    assert.match(maskMix555EndpointUrl("https://feeds.example.com/api/collections/last/all"), /^https:\/\/feed\*\*\*\.com\/\.\.\.\/all$/);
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

  it("takes the competition from the match, not the club's domestic league", () => {
    // The real payload for Olympiakos vs AEK: home.league is the club's
    // European competition, match.league is what the fixture is played in.
    const out = adaptMix555Match(
      match({
        home: {
          name: "အိုလံပီယာကို",
          engName: "Olympiakos Piraeus",
          league: { name: "UEFA Champions League" },
        },
        away: {
          name: "AEKအေသင်",
          engName: "AEK Athens",
          league: { name: "Greece National A" },
        },
        league: { name: "Greece Super League A" },
      })
    );
    assert.equal(out.league, "Greece Super League A");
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

  it("locks the opening odds on first sighting and never overwrites it", () => {
    const first = applyMix555Poll(null, [row()], 1000);
    assert.deepEqual(first.history["1001"].opening, {
      handicap: "2 -50",
      goalLine: "4 +95",
      homeUpper: true,
      recordedAt: 1000,
    });
    const second = applyMix555Poll(
      first.history,
      [row({ handicap: "2 -80", goalLine: "3 +90", homeHasArrow: false, awayHasArrow: true })],
      2000
    );
    assert.deepEqual(second.history["1001"].opening, {
      handicap: "2 -50",
      goalLine: "4 +95",
      homeUpper: true,
      recordedAt: 1000,
    });
    const third = applyMix555Poll(
      second.history,
      [row({ handicap: "2 -90", goalLine: "3 +80", homeHasArrow: false, awayHasArrow: true })],
      3000
    );
    assert.equal(third.history["1001"].opening?.recordedAt, 1000);
    assert.equal(third.history["1001"].opening?.handicap, "2 -50");
  });

  it("records a side flip when the Upper team swaps", () => {
    const first = applyMix555Poll(null, [row()], 1000);
    const second = applyMix555Poll(
      first.history,
      [row({ handicap: "", awayOdds: "2 -50", homeHasArrow: false, awayHasArrow: true })],
      2000
    );
    assert.equal(second.history["1001"].count, 1);
    assert.equal(second.history["1001"].changes[0].kind, "side");
    assert.equal(second.history["1001"].changes[0].from, "home");
    assert.equal(second.history["1001"].changes[0].to, "away");
  });

  it("backfills opening once for legacy history records missing it", () => {
    const legacy: Mix555History = {
      "1001": {
        count: 1,
        lastChangedAt: 1500,
        changes: [{ at: 1500, kind: "body", from: "2 -40", to: "2 -50" }],
        last: { handicap: "2 -50", goalLine: "4 +95" },
      },
    };
    const next = applyMix555Poll(legacy, [row({ handicap: "2 -60" })], 2000);
    assert.equal(next.history["1001"].opening?.handicap, "2 -50");
    assert.equal(next.history["1001"].opening?.recordedAt, 1500);
  });
});

describe("resolveMix555SlateId", () => {
  it("uses payload.id when present", () => {
    assert.equal(resolveMix555SlateId({ id: 552, date: "2026-12-23" }), 552);
  });

  it("falls back to Myanmar YYYYMMDD date when id is absent", () => {
    assert.equal(resolveMix555SlateId({ date: "2026-12-22T18:00:00Z" }), 20261223);
  });
});

describe("normalizeMix555SyncBase", () => {
  it("trims trailing slashes and rejects non-http URLs", () => {
    assert.equal(
      normalizeMix555SyncBase("https://mix555.example.workers.dev///"),
      "https://mix555.example.workers.dev"
    );
    assert.equal(normalizeMix555SyncBase("javascript:alert(1)"), "");
    assert.equal(normalizeMix555SyncBase(""), "");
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

describe("mix555LeagueTier", () => {
  it("puts the headline competitions in band 0", () => {
    assert.equal(mix555LeagueTier("Italian Serie A"), 0);
    assert.equal(mix555LeagueTier("England Premier League"), 0);
    assert.equal(mix555LeagueTier("UEFA Champions League"), 0);
  });

  it("puts the strong second band in band 1", () => {
    assert.equal(mix555LeagueTier("Turkey Super Lig"), 1);
    assert.equal(mix555LeagueTier("England Championship"), 1);
    assert.equal(mix555LeagueTier("Portugal Primera Liga"), 1);
  });

  it("never lifts a bare Premier League, because Egypt runs one too", () => {
    assert.equal(mix555LeagueTier("Premier League"), 2);
    assert.equal(mix555LeagueTier("Egyptian Premier League"), 2);
  });

  it("drops the small competitions and unknown names to band 2", () => {
    assert.equal(mix555LeagueTier("Algeria Ligue Professionnelle 1"), 2);
    assert.equal(mix555LeagueTier("Welsh Premier League"), 2);
    assert.equal(mix555LeagueTier("England Southern Premier League"), 2);
    assert.equal(mix555LeagueTier(""), 2);
  });

  it("is case and punctuation insensitive", () => {
    assert.equal(mix555LeagueTier("ITALIAN  SERIE-A"), 0);
    assert.equal(mix555LeagueTier("italy serie a (women)"), 0);
  });

  it("keeps a longer name out of a band it merely starts with", () => {
    // "Italy Serie A" must not swallow a different competition that begins
    // with the same words but names a separate division.
    assert.equal(mix555LeagueTier("Italy Serie A2"), 2);
  });

  it("recognizes Burmese names, England domestic cups, Coppa Italia and excludes Bundesliga 2 from tier 0", () => {
    assert.equal(mix555LeagueTier("အင်္ဂလန် ပရီးမီးယားလိဂ်"), 0);
    assert.equal(mix555LeagueTier("စပိန် လာလီဂါ"), 0);
    assert.equal(mix555LeagueTier("အီတလီ စီးရီးအေ"), 0);
    assert.equal(mix555LeagueTier("ဂျာမန် ဘွန်ဒက်လီဂါ - ၁"), 0);
    assert.equal(mix555LeagueTier("ဂျာမနီ ဘွန်ဒက်လီဂါ - ၂"), 1);
    assert.equal(mix555LeagueTier("ပြင်သစ် လီဂူ ၁"), 0);
    assert.equal(mix555LeagueTier("ယူရိုပါလိဂ်"), 0);
    assert.equal(mix555LeagueTier("England EFL Cup"), 0);
    assert.equal(mix555LeagueTier("Carabao Cup"), 0);
    assert.equal(mix555LeagueTier("England FA Cup"), 0);
    assert.equal(mix555LeagueTier("Italy Coppa Italia"), 0);
    assert.equal(mix555LeagueTier("English Premier League"), 0);
    assert.equal(mix555LeagueTier("Thai FA Cup"), 2);
    assert.equal(mix555LeagueTier("England Premier League U21"), 2);
  });
});

describe("normalizeMix555League", () => {
  it("lowercases, drops bracket notes and collapses punctuation", () => {
    assert.equal(normalizeMix555League("  Portugal  Primeira-Liga (A) "), "portugal primeira liga");
  });
});

describe("isMix555Order", () => {
  it("accepts only the three known orders", () => {
    assert.equal(isMix555Order("default"), true);
    assert.equal(isMix555Order("time"), true);
    assert.equal(isMix555Order("headline"), true);
    assert.equal(isMix555Order(""), false);
    assert.equal(isMix555Order(null), false);
    assert.equal(isMix555Order("TIME"), false);
  });

  it("defaults to feed order", () => {
    assert.equal(MIX555_DEFAULT_ORDER, "default");
  });
});

describe("orderMix555Rows", () => {
  const rows = [
    row({ mix555Id: 1, league: "England Southern Premier League", startTime: "2026-12-22T10:00:00Z" }),
    row({ mix555Id: 2, league: "Italian Serie A", startTime: "2026-12-22T18:00:00Z" }),
    row({ mix555Id: 3, league: "Turkey Super Lig", startTime: "2026-12-22T09:00:00Z" }),
    row({ mix555Id: 4, league: "England Premier League", startTime: "2026-12-22T20:00:00Z" }),
  ];

  it("orders by kick-off and ignores the league in `time` mode", () => {
    assert.deepEqual(
      orderMix555Rows(rows, "time").map((entry) => entry.mix555Id),
      [3, 1, 2, 4]
    );
  });

  it("returns the feed order untouched in `default` mode", () => {
    // Deliberately not chronological and not tier-sorted: `default` must not
    // reorder anything, so a reader can compare the column against the site.
    const feedOrder = [
      row({ mix555Id: 4, league: "England Premier League", startTime: "2026-12-22T20:00:00Z" }),
      row({ mix555Id: 2, league: "Italian Serie A", startTime: "2026-12-22T18:00:00Z" }),
      row({ mix555Id: 1, league: "England Southern Premier League", startTime: "2026-12-22T10:00:00Z" }),
      row({ mix555Id: 3, league: "Turkey Super Lig", startTime: "2026-12-22T09:00:00Z" }),
    ];
    assert.deepEqual(
      orderMix555Rows(feedOrder, "default").map((entry) => entry.mix555Id),
      [4, 2, 1, 3]
    );
  });

  it("does not mutate the source array in `default` mode", () => {
    const source = [...rows];
    const out = orderMix555Rows(source, "default");
    assert.notEqual(out, source);
    assert.deepEqual(
      source.map((entry) => entry.mix555Id),
      [1, 2, 3, 4]
    );
  });

  it("matches the feed order in `time` mode when the feed is already chronological", () => {
    const feedOrder = [
      row({ mix555Id: 1, league: "England Southern Premier League", startTime: "2026-12-22T09:00:00Z" }),
      row({ mix555Id: 2, league: "Italian Serie A", startTime: "2026-12-22T12:00:00Z" }),
      row({ mix555Id: 3, league: "Turkey Super Lig", startTime: "2026-12-22T18:00:00Z" }),
    ];
    assert.deepEqual(
      orderMix555Rows(feedOrder, "time").map((entry) => entry.mix555Id),
      [1, 2, 3]
    );
  });

  it("lifts tier 0 in marquee order, then tier 1, then tier 2 in `headline` mode", () => {
    assert.deepEqual(
      orderMix555Rows(rows, "headline").map((entry) => entry.mix555Id),
      [4, 2, 3, 1]
    );
  });

  it("orders famous competitions in marquee order ahead of kickoff time in `headline` mode", () => {
    const marquee = [
      row({ mix555Id: 1, league: "England EFL Cup", startTime: "2026-12-22T15:00:00Z" }),
      row({ mix555Id: 2, league: "UEFA Europa League", startTime: "2026-12-22T16:00:00Z" }),
      row({ mix555Id: 3, league: "UEFA Champions League", startTime: "2026-12-22T17:00:00Z" }),
      row({ mix555Id: 4, league: "France Ligue 1", startTime: "2026-12-22T18:00:00Z" }),
      row({ mix555Id: 5, league: "ဂျာမန် ဘွန်ဒက်လီဂါ - ၁", startTime: "2026-12-22T19:00:00Z" }),
      row({ mix555Id: 6, league: "Italian Serie A", startTime: "2026-12-22T20:00:00Z" }),
      row({ mix555Id: 7, league: "Spain La Liga", startTime: "2026-12-22T21:00:00Z" }),
      row({ mix555Id: 8, league: "အင်္ဂလန် ပရီးမီးယားလိဂ်", startTime: "2026-12-22T22:00:00Z" }),
      row({ mix555Id: 9, league: "ဂျာမန် ဘွန်ဒက်လီဂါ - ၂", startTime: "2026-12-22T14:00:00Z" }),
    ];
    assert.deepEqual(
      orderMix555Rows(marquee, "headline").map((entry) => entry.mix555Id),
      [8, 7, 6, 5, 4, 3, 2, 1, 9]
    );
  });

  it("uses leagueEn when league is Burmese or unrecognized", () => {
    const bilingual = [
      row({ mix555Id: 1, league: "အခြားလိဂ်", leagueEn: "Algeria Ligue 1", startTime: "2026-12-22T12:00:00Z" }),
      row({ mix555Id: 2, league: "အင်္ဂလန် ပရီးမီးယားလိဂ်", leagueEn: "England Premier League", startTime: "2026-12-22T20:00:00Z" }),
    ];
    assert.deepEqual(
      orderMix555Rows(bilingual, "headline").map((entry) => entry.mix555Id),
      [2, 1]
    );
  });

  it("puts the earliest kick-off first inside the same league", () => {
    const sameLeague = [
      row({ mix555Id: 1, league: "England Premier League", startTime: "2026-12-22T20:00:00Z" }),
      row({ mix555Id: 2, league: "England Premier League", startTime: "2026-12-22T18:00:00Z" }),
    ];
    assert.deepEqual(
      orderMix555Rows(sameLeague, "headline").map((entry) => entry.mix555Id),
      [2, 1]
    );
  });

  it("keeps the source order when two rows share a league and kick-off", () => {
    const tied = [
      row({ mix555Id: 7, league: "Italian Serie A", startTime: "2026-12-22T18:00:00Z" }),
      row({ mix555Id: 9, league: "Italian Serie A", startTime: "2026-12-22T18:00:00Z" }),
    ];
    assert.deepEqual(
      orderMix555Rows(tied, "headline").map((entry) => entry.mix555Id),
      [7, 9]
    );
  });

  it("sorts a row without a start time last", () => {
    const mixed = [
      row({ mix555Id: 1, league: "Italian Serie A", startTime: "" }),
      row({ mix555Id: 2, league: "Italian Serie A", startTime: "2026-12-22T18:00:00Z" }),
    ];
    assert.deepEqual(
      orderMix555Rows(mixed, "headline").map((entry) => entry.mix555Id),
      [2, 1]
    );
  });

  it("never mutates the array it was handed", () => {
    const source = [...rows];
    orderMix555Rows(source, "headline");
    assert.deepEqual(
      source.map((entry) => entry.mix555Id),
      [1, 2, 3, 4]
    );
    assert.equal(source.length, rows.length);
  });

  it("returns every row exactly once, so indexes cannot drift", () => {
    const ordered = orderMix555Rows(rows, "headline");
    assert.equal(ordered.length, rows.length);
    assert.deepEqual(
      ordered.map((entry) => entry.mix555Id).sort((a, b) => (a ?? 0) - (b ?? 0)),
      [1, 2, 3, 4]
    );
  });

  it("restores raw API order in `default` mode after a sort when rows carry the feed stamp", () => {
    const stamped = [
      {
        ...row({ mix555Id: 1, league: "England Premier League", startTime: "2026-12-22T20:00:00Z" }),
        mix555FeedIndex: 1,
      },
      {
        ...row({ mix555Id: 2, league: "Italian Serie A", startTime: "2026-12-22T12:00:00Z" }),
        mix555FeedIndex: 0,
      },
      {
        ...row({ mix555Id: 3, league: "Turkey Super Lig", startTime: "2026-12-22T09:00:00Z" }),
        mix555FeedIndex: 2,
      },
    ];
    const sortedByTime = orderMix555Rows(stamped, "time");
    assert.deepEqual(sortedByTime.map((entry) => entry.mix555Id), [3, 2, 1]);
    assert.deepEqual(
      orderMix555Rows(sortedByTime, "default").map((entry) => entry.mix555Id),
      [2, 1, 3]
    );
  });

  it("breaks same-league ties by feed stamp rather than by the sorted array position", () => {
    const stamped = [
      {
        ...row({ mix555Id: 1, league: "England Premier League", startTime: "2026-12-22T18:00:00Z" }),
        mix555FeedIndex: 2,
      },
      {
        ...row({ mix555Id: 2, league: "England Premier League", startTime: "2026-12-22T18:00:00Z" }),
        mix555FeedIndex: 0,
      },
      {
        ...row({ mix555Id: 3, league: "England Premier League", startTime: "2026-12-22T18:00:00Z" }),
        mix555FeedIndex: 1,
      },
    ];
    assert.deepEqual(
      orderMix555Rows(stamped, "headline").map((entry) => entry.mix555Id),
      [2, 3, 1]
    );
  });
});

describe("pickMix555Highlights", () => {
  type Candidate = Mix555HighlightCandidate & { id: string };
  const candidate = (
    id: string,
    over: Partial<Mix555HighlightCandidate> = {}
  ): Candidate => ({
    id,
    isLive: false,
    bigScore: 0,
    leagueRank: 200,
    feedOrder: 0,
    ...over,
  });

  it("puts famous leagues first in marquee order, then the rest from API order", () => {
    const rows: Candidate[] = [
      candidate("myanmar", { leagueRank: 200, feedOrder: 0 }),
      candidate("laliga", { leagueRank: 2, bigScore: 2, feedOrder: 1 }),
      candidate("epl-small", { leagueRank: 1, feedOrder: 2 }),
      candidate("epl-big", { leagueRank: 1, bigScore: 2, feedOrder: 3 }),
      candidate("ucl", { leagueRank: 6, feedOrder: 4 }),
      candidate("championship-big", { leagueRank: 100, bigScore: 1, feedOrder: 5 }),
    ];
    const out = pickMix555Highlights(rows);
    assert.equal(out.liveCount, 0);
    assert.equal(out.items.length, MIX555_HIGHLIGHT_LIMIT);
    assert.deepEqual(
      out.items.map((item) => item.id),
      ["epl-big", "epl-small", "laliga", "ucl"]
    );
  });

  it("fills remaining slots with non-famous fixtures in raw API order", () => {
    const rows = [
      candidate("minor-late", { feedOrder: 4 }),
      candidate("epl", { leagueRank: 1, feedOrder: 2 }),
      candidate("minor-early", { feedOrder: 1 }),
      candidate("minor-mid", { feedOrder: 3 }),
    ];
    assert.deepEqual(
      pickMix555Highlights(rows).items.map((item) => item.id),
      ["epl", "minor-early", "minor-mid", "minor-late"]
    );
  });

  it("keeps raw API order when no fixture is famous, without mutating the array", () => {
    const rows = [
      candidate("third", { feedOrder: 2 }),
      candidate("first", { feedOrder: 0 }),
      candidate("fourth", { feedOrder: 3 }),
      candidate("second", { feedOrder: 1 }),
    ];
    const out = pickMix555Highlights(rows);
    assert.deepEqual(out.items.map((item) => item.id), ["first", "second", "third", "fourth"]);
    assert.deepEqual(
      rows.map((item) => item.id),
      ["third", "first", "fourth", "second"]
    );
  });

  it("treats a famous club outside a headline league as famous", () => {
    assert.equal(isFamousMix555Highlight({ leagueRank: 200, bigScore: 1 }), true);
    assert.equal(isFamousMix555Highlight({ leagueRank: 1, bigScore: 0 }), true);
    assert.equal(isFamousMix555Highlight({ leagueRank: 100, bigScore: 0 }), false);
    const rows = [
      candidate("minor-1", { feedOrder: 0 }),
      candidate("club-in-minor", { leagueRank: 200, bigScore: 1, feedOrder: 1 }),
      candidate("minor-2", { feedOrder: 2 }),
    ];
    assert.deepEqual(
      pickMix555Highlights(rows).items.map((item) => item.id),
      ["club-in-minor", "minor-1", "minor-2"]
    );
  });

  it("in live mode lists live fixtures only, famous live first, then API order", () => {
    const rows = [
      candidate("live-minor", { isLive: true, feedOrder: 0 }),
      candidate("live-laliga", { isLive: true, leagueRank: 2, feedOrder: 1 }),
      candidate("not-live-epl", { leagueRank: 1, feedOrder: 2 }),
      candidate("live-epl", { isLive: true, leagueRank: 1, feedOrder: 3 }),
      candidate("live-minor-2", { isLive: true, feedOrder: 4 }),
      candidate("live-ucl", { isLive: true, leagueRank: 6, feedOrder: 5 }),
      candidate("live-minor-3", { isLive: true, feedOrder: 6 }),
    ];
    const out = pickMix555Highlights(rows);
    assert.equal(out.liveCount, 6);
    assert.equal(out.items.length, MIX555_HIGHLIGHT_LIVE_LIMIT);
    assert.equal(out.items.every((item) => item.isLive), true);
    assert.deepEqual(
      out.items.map((item) => item.id),
      ["live-epl", "live-laliga", "live-ucl", "live-minor"]
    );
  });

  it("in live mode keeps raw API order when no live fixture is famous", () => {
    const rows = [
      candidate("not-live-epl", { leagueRank: 1, feedOrder: 0 }),
      candidate("live-c", { isLive: true, feedOrder: 3 }),
      candidate("live-a", { isLive: true, feedOrder: 1 }),
      candidate("live-d", { isLive: true, feedOrder: 4 }),
      candidate("live-b", { isLive: true, feedOrder: 2 }),
    ];
    const out = pickMix555Highlights(rows);
    assert.equal(out.liveCount, 4);
    assert.deepEqual(
      out.items.map((item) => item.id),
      ["live-a", "live-b", "live-c", "live-d"]
    );
  });

  it("in live mode treats a famous live club as famous and caps at four rows", () => {
    const rows = [
      candidate("live-minor-a", { isLive: true, feedOrder: 0 }),
      candidate("live-club", { isLive: true, leagueRank: 200, bigScore: 1, feedOrder: 1 }),
      candidate("live-minor-b", { isLive: true, feedOrder: 2 }),
      candidate("live-minor-c", { isLive: true, feedOrder: 3 }),
      candidate("live-minor-d", { isLive: true, feedOrder: 4 }),
    ];
    const out = pickMix555Highlights(rows);
    assert.deepEqual(
      out.items.map((item) => item.id),
      ["live-club", "live-minor-a", "live-minor-b", "live-minor-c"]
    );
  });
});

describe("555mix bilingual catalog", () => {
  it("keeps leagueEn on adapted rows", () => {
    const out = adaptMix555Match(
      match({ league: { name: "ဂရိ စူပါလိဂ်", engName: "Greece Super League A" } })
    );
    assert.equal(out.league, "ဂရိ စူပါလိဂ်");
    assert.equal(out.leagueEn, "Greece Super League A");
  });

  it("deduplicates leagues and teams across matches while tracking earliest firstSeenAt", () => {
    const catalog = buildMix555Catalog([
      {
        raw: match({
          id: 1,
          league: { name: "England Premier League", engName: "England Premier League" },
          home: { name: "အာဆင်နယ်", engName: "Arsenal" },
          away: { name: "ချဲလ်ဆီး", engName: "Chelsea" },
        }),
        firstSeenAt: 2000,
        lastSeenAt: 3000,
      },
      {
        raw: match({
          id: 2,
          league: { name: "England Premier League", engName: "England Premier League" },
          home: { name: "အာဆင်နယ် FC", engName: "Arsenal" },
          away: { name: "လီဗာပူး", engName: "Liverpool" },
        }),
        firstSeenAt: 1000,
        lastSeenAt: 4000,
      },
    ]);

    assert.equal(catalog.leagues.length, 1);
    const epl = catalog.leagues[0];
    assert.equal(epl.teams.length, 3);
    assert.equal(epl.firstSeenAt, 1000);
    assert.equal(epl.lastSeenAt, 4000);
    const arsenal = epl.teams.find((t) => t.engName === "Arsenal");
    assert.ok(arsenal);
    assert.equal(arsenal.matchCount, 2);
    assert.equal(arsenal.firstSeenAt, 1000);
    assert.deepEqual(arsenal.aliases, ["အာဆင်နယ် FC"]);
  });

  it("merges cloud and live catalogs without duplicates and converts with custom aliases", () => {
    const base = buildMix555Catalog([
      {
        raw: match({
          id: 10,
          league: { name: "Greece Super League A", engName: "Greece Super League A" },
          home: { name: "အိုလံပီယာကို့", engName: "Olympiakos" },
          away: { name: "AEKအေသင်", engName: "AEK Athens" },
        }),
        firstSeenAt: 1000,
      },
    ]).leagues;
    const extra = buildMix555Catalog([
      {
        raw: match({
          id: 11,
          league: { name: "Greece Super League A", engName: "Greece Super League A" },
          home: { name: "အိုလံပီယာကို့", engName: "Olympiakos" },
          away: { name: "PAOK", engName: "PAOK Thessaloniki" },
        }),
        firstSeenAt: 5000,
      },
    ]).leagues;
    const merged = mergeMix555Catalogs(base, extra);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].teams.length, 3);

    const aliasKey = mix555TeamAliasKey("Greece Super League A", "အိုလံပီယာကို့", "Olympiakos");
    const registry = mix555CatalogToRegistry(merged, { [aliasKey]: ["Olympiacos"] });
    const olympiakos = registry[0].teams.find((t) => t.name === "အိုလံပီယာကို့");
    assert.ok(olympiakos);
    assert.deepEqual(olympiakos.aliases, ["Olympiakos", "Olympiacos"]);
  });

  it("translates the 555mix league name to the live feed's name for linking only", () => {
    const catalog = buildMix555Catalog([
      {
        raw: match({
          id: 20,
          league: { name: "UAE Pro-League" },
          home: { name: "ဟက်တာ", engName: "Hatta" },
          away: { name: "ယူနိုက်တက်ဒူဘိုင်း", engName: "United FC" },
        }),
        firstSeenAt: 1000,
      },
    ]).leagues;
    const registry = mix555CatalogToRegistry(catalog, {});
    // The registry uses the name LiveScores prints, so the linker's league check
    // agrees; the 555mix spelling stays behind as an alias.
    assert.equal(registry[0].league, "United Arab Emirates Pro League");
    assert.ok(registry[0].leagueAliases.includes("UAE Pro-League"));
    // The displayed catalog itself is untouched.
    assert.equal(catalog[0].league, "UAE Pro-League");
  });

  it("maps the UAE U23 league and Flashscore team names into the link registry", () => {
    const catalog = buildMix555Catalog([
      {
        raw: match({
          id: 25,
          league: { name: "United Arab Emirates U23", engName: "United Arab Emirates U23" },
          home: { name: "Ajman SCC U23", engName: "Ajman SCC U23" },
          away: { name: "Baniyas SC U23", engName: "Baniyas SC U23" },
        }),
        firstSeenAt: 1000,
      },
    ]).leagues;
    const registry = mix555CatalogToRegistry(catalog, {});
    assert.equal(registry[0].league, "United Arab Emirates Pro League U23");
    assert.ok(registry[0].leagueAliases.includes("United Arab Emirates U23"));
    const ajman = registry[0].teams.find((t) => t.name === "Ajman SCC U23");
    assert.ok(ajman);
    assert.ok(ajman.aliases.includes("Ajman U23"));
    const baniyas = registry[0].teams.find((t) => t.name === "Baniyas SC U23");
    assert.ok(baniyas);
    assert.ok(baniyas.aliases.includes("Bani Yas U23"));
  });

  it("adds the live feed's club spelling as a link alias without touching the row", () => {
    const catalog = buildMix555Catalog([
      {
        raw: match({
          id: 21,
          league: { name: "Turkey Cup" },
          home: { name: "အိုလံပစ်ဒီဘီဂျာ", engName: "Olympique de Beja" },
          away: { name: "CS Sဖာစင်", engName: "Sifakesi" },
        }),
        firstSeenAt: 1000,
      },
    ]).leagues;
    const registry = mix555CatalogToRegistry(catalog, {});
    // "Turkey Cup" is named "Turkiye Cup: Qualification" in LiveScores.
    assert.equal(registry[0].league, "Turkiye Cup: Qualification");
    const away = registry[0].teams.find((t) => t.aliases.includes("Sifakesi"));
    assert.ok(away);
    // The link registry also knows the name LiveScores prints for the club.
    assert.ok(away.aliases.includes("CS Sfaxien"));
    // The displayed row still shows exactly what 555mix sent.
    assert.equal(catalog[0].teams.find((t) => t.engName === "Sifakesi")?.engName, "Sifakesi");
  });

  it("deduplicates club spelling variants (punctuation, accents, FC/AFC)", () => {
    const catalog = buildMix555Catalog([
      {
        raw: match({
          id: 30,
          league: { name: "England Premier League", engName: "England Premier League" },
          home: { name: "အာဆင်နယ်", engName: "Arsenal F.C." },
          away: { name: "ဘရိုက်တန်", engName: "Brighton & Hove Albion" },
        }),
        firstSeenAt: 1000,
      },
      {
        raw: match({
          id: 31,
          league: { name: "England Premier League", engName: "England Premier League" },
          home: { name: "အာဆင်နယ် ၂", engName: "Arsenal FC" },
          away: { name: "ဘရိုက်တန် ၂", engName: "Brighton and Hove Albion" },
        }),
        firstSeenAt: 2000,
      },
      {
        raw: match({
          id: 32,
          league: { name: "France Ligue 1", engName: "France Ligue 1" },
          home: { name: "ပါရီ", engName: "Paris Saint-Germain" },
          away: { name: "လိုင်း", engName: "Olympique Lyonnais" },
        }),
        firstSeenAt: 3000,
      },
      {
        raw: match({
          id: 33,
          league: { name: "France Ligue 1", engName: "France Ligue 1" },
          home: { name: "ပါရီ ၂", engName: "Paris Saint Germain" },
          away: { name: "လိုင်း ၂", engName: "Olympique Lyonnais" },
        }),
        firstSeenAt: 4000,
      },
    ]).leagues;

    const epl = catalog.find((l) => l.engName === "England Premier League");
    assert.ok(epl);
    assert.equal(epl.teams.length, 2);
    assert.equal(epl.teams.find((t) => t.engName === "Arsenal F.C.")?.matchCount, 2);
    assert.equal(epl.teams.find((t) => t.engName === "Brighton & Hove Albion")?.matchCount, 2);
    const ligue1 = catalog.find((l) => l.engName === "France Ligue 1");
    assert.ok(ligue1);
    assert.equal(ligue1.teams.length, 2);
    assert.equal(ligue1.teams.find((t) => t.engName === "Paris Saint-Germain")?.matchCount, 2);
  });

  it("keeps a club alias attached when the feed renames its league", () => {
    const keyBefore = mix555TeamAliasKey("Old League Name", "အာဆင်နယ်", "Arsenal F.C.");
    const keyAfter = mix555TeamAliasKey("New League Name", "အာဆင်နယ်", "Arsenal FC");
    assert.equal(keyBefore, keyAfter);

    const catalog = buildMix555Catalog([
      {
        raw: match({
          id: 40,
          league: { name: "New League Name", engName: "New League Name" },
          home: { name: "အာဆင်နယ်", engName: "Arsenal FC" },
          away: { name: "ချဲလ်ဆီး", engName: "Chelsea" },
        }),
        firstSeenAt: 1000,
      },
    ]).leagues;
    const registry = mix555CatalogToRegistry(catalog, { [keyBefore]: ["Arsenal"] });
    const arsenal = registry[0].teams.find((t) => t.name === "အာဆင်နယ်");
    assert.ok(arsenal);
    assert.ok(arsenal.aliases.includes("Arsenal"));
  });

  it("migrates legacy league-scoped aliases onto team-only keys", () => {
    const migrated = migrateMix555CustomAliases({
      "greece super league a::olympiakos": ["Olympiacos"],
      "old league name::arsenal f.c.": ["Arsenal", "ARSENAL"],
      "arsenal": ["Arsenal"],
    });
    assert.deepEqual(migrated["olympiakos"], ["Olympiacos"]);
    assert.deepEqual(migrated["arsenal"], ["Arsenal"]);
    assert.equal(Object.keys(migrated).some((key) => key.includes("::")), false);
    assert.deepEqual(migrateMix555CustomAliases(migrated), migrated);
  });

  it("keeps per-club first sighting timestamps when the feed knows them", () => {
    const catalog = buildMix555Catalog([
      {
        raw: match({
          id: 50,
          league: { name: "England Premier League", engName: "England Premier League" },
          home: { name: "အာဆင်နယ်", engName: "Arsenal" },
          away: { name: "ချဲလ်ဆီး", engName: "Chelsea" },
        }),
        firstSeenAt: 9000,
        lastSeenAt: 9000,
        homeFirstSeenAt: 1000,
        awayFirstSeenAt: 5000,
      },
    ]).leagues;
    const teams = catalog[0].teams;
    assert.equal(teams.find((t) => t.engName === "Arsenal")?.firstSeenAt, 1000);
    assert.equal(teams.find((t) => t.engName === "Chelsea")?.firstSeenAt, 5000);
  });

  it("counts only teams first seen on the current Myanmar day", () => {
    // 2026-12-24 00:10 Myanmar = 2026-12-23 17:40 UTC
    const todayMs = Date.UTC(2026, 11, 23, 17, 40);
    assert.equal(myanmarDayStamp(todayMs), "2026-12-24");
    assert.equal(myanmarDayStamp(Date.UTC(2026, 11, 23, 17, 29)), "2026-12-23");

    const catalog = buildMix555Catalog(
      [
        {
          raw: match({
            id: 60,
            league: { name: "England Premier League", engName: "England Premier League" },
            home: { name: "အာဆင်နယ်", engName: "Arsenal" },
            away: { name: "ချဲလ်ဆီး", engName: "Chelsea" },
          }),
          firstSeenAt: todayMs,
          homeFirstSeenAt: todayMs,
          awayFirstSeenAt: todayMs - 24 * 60 * 60_000,
        },
        {
          raw: match({
            id: 61,
            league: { name: "Spain La Liga", engName: "Spain La Liga" },
            home: { name: "ဘာစီလိုနာ", engName: "Barcelona" },
            away: { name: "ရီးယဲလ်", engName: "Real Madrid" },
          }),
          firstSeenAt: todayMs - 24 * 60 * 60_000,
        },
      ],
      todayMs
    ).leagues;

    assert.deepEqual(countMix555NewToday(catalog, todayMs), { newLeagues: 1, newTeams: 1 });
  });

  it("remembers per-device first sighting keys with normalized team variants", () => {
    assert.equal(
      mix555TeamSeenKey("England Premier League", "အာဆင်နယ်", "Arsenal F.C."),
      mix555TeamSeenKey("England Premier-League", "အာဆင်နယ်", "Arsenal FC")
    );
  });
});

describe("mix555MoveDirection", () => {
  it("reports up when the signed printed value rises (e.g. 2-5→2+15, 2+50→2+60, 50→60)", () => {
    assert.equal(mix555MoveDirection("2 -5", "2 +15"), "up");
    assert.equal(mix555MoveDirection("2 +5", "2 +15"), "up");
    assert.equal(mix555MoveDirection("2 -30", "2 +15"), "up");
    assert.equal(mix555MoveDirection("2 +50", "2 +60"), "up");
    assert.equal(mix555MoveDirection("1 +90", "2 -90"), "up");
    assert.equal(mix555MoveDirection("50", "60"), "up");
  });

  it("reports down when the signed printed value drops (e.g. 2+10→2+5, 2+15→2+5, 2+10→2-5)", () => {
    assert.equal(mix555MoveDirection("2 +10", "2 +5"), "down");
    assert.equal(mix555MoveDirection("2 +15", "2 +5"), "down");
    assert.equal(mix555MoveDirection("2 +10", "2 -5"), "down");
    assert.equal(mix555MoveDirection("2 +15", "2 -30"), "down");
    assert.equal(mix555MoveDirection("2 +60", "2 +50"), "down");
    assert.equal(mix555MoveDirection("60", "50"), "down");
  });

  it("returns flat when unchanged or unparseable", () => {
    assert.equal(mix555MoveDirection("2 +10", "2 +10"), "flat");
    assert.equal(mix555MoveDirection("", "2 +10"), "flat");
    assert.equal(mix555MoveDirection("—", "abc"), "flat");
  });
});

describe("summarizeMix555Moves", () => {
  it("separates latest Body and Goal moves with independent signed directions and counts", () => {
    const row1 = adaptMix555Match(match({ id: 901, odds: 2, price: 10, goalTotal: 2, goalTotalPrice: 50 }));
    const row2 = adaptMix555Match(match({ id: 901, odds: 2, price: -5, goalTotal: 2, goalTotalPrice: 60 }));
    const row3 = adaptMix555Match(match({ id: 901, odds: 2, price: 15, goalTotal: 2, goalTotalPrice: 40 }));

    let history: Mix555History = {};
    history = applyMix555Poll(history, [row1], 1000).history;
    history = applyMix555Poll(history, [row2], 2000).history;
    history = applyMix555Poll(history, [row3], 3000).history;

    const moves = summarizeMix555Moves(history, row3);
    assert.ok(moves);
    assert.equal(moves.body?.direction, "up"); // 2 -5 → 2 +15
    assert.equal(moves.body?.from, "2 -5");
    assert.equal(moves.body?.to, "2 +15");
    assert.equal(moves.body?.count, 2);

    assert.equal(moves.goal?.direction, "down"); // 2 +60 → 2 +40
    assert.equal(moves.goal?.count, 2);
    assert.equal(moves.sideCount, 0);
    assert.equal(moves.totalCount, 4);
  });
});

describe("normalizeMix555Slates & mix555ArchiveScoreDates", () => {
  it("normalizes snake_case and camelCase slates sorted newest first", () => {
    const slates = normalizeMix555Slates({
      slates: [
        { collection_id: 10, slate_date: "2026-12-22", first_seen_at: 100, last_seen_at: 200, match_count: 15 },
        { collectionId: 12, slateDate: "2026-12-24", firstSeenAt: 300, lastSeenAt: 500, matchCount: 22 },
        { collection_id: 11, slate_date: "2026-12-23", first_seen_at: 200, last_seen_at: 350, match_count: 18 },
        { collection_id: 0, slate_date: "bad" },
      ],
    });
    assert.deepEqual(
      slates.map((s) => s.collectionId),
      [12, 11, 10]
    );
    assert.equal(slates[0].matchCount, 22);
    assert.equal(slates[2].slateDate, "2026-12-22");
  });

  it("returns slate date plus the next day for cross-midnight FT scores", () => {
    assert.deepEqual(mix555ArchiveScoreDates("2026-12-23"), ["2026-12-23", "2026-12-24"]);
    assert.deepEqual(mix555ArchiveScoreDates("2026-12-31"), ["2026-12-31", "2027-01-01"]);
    assert.deepEqual(
      mix555ArchiveScoreDates("2026-12-24T05:04:44Z"),
      ["2026-12-24", "2026-12-25"]
    );
    assert.deepEqual(mix555ArchiveScoreDates("invalid"), []);
    assert.deepEqual(mix555ArchiveScoreDates("2026-02-30"), []);
  });

  it("normalizes ISO slate timestamps to their calendar day", () => {
    const slates = normalizeMix555Slates({
      slates: [
        {
          collection_id: 261224,
          slate_date: "2026-12-24T05:04:44Z",
          first_seen_at: 100,
          last_seen_at: 200,
          match_count: 20,
        },
      ],
    });
    assert.equal(slates[0].slateDate, "2026-12-24");
  });

  it("rebuilds every archived fixture from stored raw_json rows, newest drops included", () => {
    const earlier = JSON.stringify({ id: 1, startTime: "2026-12-24T08:30:00Z" });
    const later = JSON.stringify({ id: 2, startTime: "2026-12-24T18:00:00Z" });
    const duplicateLater = JSON.stringify({ id: 2, startTime: "2026-12-24T18:00:00Z", price: 50 });
    const parsed = parseMix555RawMatches([earlier, later, duplicateLater, "{}", "bad"]);
    assert.deepEqual(parsed.map((m) => m.id), [1, 2]);
    assert.equal(parsed[1].price, 50);
  });
});

describe("detectNewMix555Notices", () => {
  it("detects only new moves, skips seen IDs, and reports signed directions", () => {
    const r1 = adaptMix555Match(match({ id: 777, odds: 2, price: 10, goalTotal: 2, goalTotalPrice: 50 }));
    const r2 = adaptMix555Match(match({ id: 777, odds: 2, price: -5, goalTotal: 2, goalTotalPrice: 50 }));
    const r3 = adaptMix555Match(match({ id: 777, odds: 2, price: 15, goalTotal: 2, goalTotalPrice: 50 }));
    const h1 = applyMix555Poll({}, [r1], 1000).history;
    const h2 = applyMix555Poll(h1, [r2], 2000).history;
    const h3 = applyMix555Poll(h2, [r3], 3000).history;

    const first = detectNewMix555Notices(h1, h2, [r2]);
    assert.equal(first.length, 1);
    assert.equal(first[0].kind, "body");
    assert.equal(first[0].from, "2 +10");
    assert.equal(first[0].to, "2 -5");
    assert.equal(first[0].direction, "down");
    assert.equal(first[0].read, false);

    const seen = new Set(first.map((n) => n.id));
    const second = detectNewMix555Notices(h1, h3, [r3], seen);
    assert.equal(second.length, 1);
    assert.equal(second[0].from, "2 -5");
    assert.equal(second[0].to, "2 +15");
    assert.equal(second[0].direction, "up");
  });
});
