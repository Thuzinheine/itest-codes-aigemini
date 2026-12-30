import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyBaselineToScan,
  baselineRowKey,
  cleanClockOnly,
  isClosedOddsToken,
  localPairSpread,
  normalizeOddsToken,
  normalizeScannedMatches,
  parseApiKeys,
  parseJsonStrict,
  parseModelList,
  parseOcrPipeText,
  resolveLocalScanEngine,
  snapshotBaselineRows,
  stripStrayWeekday,
  teamNameKey,
  validateScannedRow,
} from "../lib/scan-utils.ts";
import type { ScannedMatchRow } from "../lib/scan-utils.ts";

describe("normalizeOddsToken", () => {
  it("normalizes Burmese odds spacing without altering meaning", () => {
    assert.equal(normalizeOddsToken("1-50"), "1 -50");
    assert.equal(normalizeOddsToken("=+40"), "= +40");
    assert.equal(normalizeOddsToken("2-"), "2 -");
    assert.equal(normalizeOddsToken("3="), "3 =");
    assert.equal(normalizeOddsToken("=-"), "= -");
    assert.equal(normalizeOddsToken("  3   +10 "), "3 +10");
  });

  it("leaves decimal and Asian handicap formats untouched", () => {
    assert.equal(normalizeOddsToken("-0.5"), "-0.5");
    assert.equal(normalizeOddsToken("0/0.5"), "0/0.5");
    assert.equal(normalizeOddsToken("2.5/3"), "2.5/3");
    assert.equal(normalizeOddsToken(""), "");
  });

  it("folds full-width digits and signs into sheet notation", () => {
    assert.equal(normalizeOddsToken("２＋６５"), "2 +65");
    assert.equal(normalizeOddsToken("＝ −６５"), "= -65");
    assert.equal(normalizeOddsToken("３＝"), "3 =");
  });
});

describe("stripStrayWeekday", () => {
  it("strips stray weekday suffixes from Burmese team names", () => {
    assert.equal(stripStrayWeekday("ရှက်ဖီး Wed"), "ရှက်ဖီး");
    assert.equal(stripStrayWeekday("အာဆင်နယ်, Sun"), "အာဆင်နယ်");
  });

  it("preserves English-only team names containing weekday words", () => {
    assert.equal(stripStrayWeekday("Sheffield Wed"), "Sheffield Wed");
    assert.equal(stripStrayWeekday("Arsenal"), "Arsenal");
  });
});

describe("cleanClockOnly", () => {
  it("removes Burmese label and date from online match time", () => {
    assert.equal(cleanClockOnly("ပွဲချိန် : 13-12-2026 6:00 PM"), "6:00 PM");
    assert.equal(cleanClockOnly("7:30 PM"), "7:30 PM");
    assert.equal(cleanClockOnly(""), "");
  });
});

describe("teamNameKey", () => {
  it("strips zero-width spaces and collapses whitespace case-insensitively", () => {
    assert.equal(teamNameKey("  Arsenal\u200B  FC "), "arsenal fc");
    assert.equal(teamNameKey("စတမ်း\u200Dဂရုပ်"), "စတမ်းဂရုပ်");
  });
});

describe("parseJsonStrict", () => {
  it("strips markdown code fences and parses valid JSON", () => {
    const parsed = parseJsonStrict('```json\n{"scannedMatches": []}\n```', "test");
    assert.deepEqual(parsed, { scannedMatches: [] });
  });

  it("extracts JSON wrapped in conversational prose", () => {
    const parsed = parseJsonStrict(
      'Here is the extracted odds list:\n```json\n{"teams": [{"name": "Arsenal", "burmese": "အာဆင်နယ်", "aliases": []}]}\n```\nHope this helps!',
      "team list"
    );
    assert.deepEqual(parsed, {
      teams: [{ name: "Arsenal", burmese: "အာဆင်နယ်", aliases: [] }],
    });
  });

  it("recovers completed objects when a long scan array is truncated at the tail", () => {
    const truncated =
      '{"scannedMatches":[{"homeTeam":"အာဆင်နယ်","awayTeam":"ချဲလ်ဆီး"},{"homeTeam":"လီဗာပူး","awayTeam":"မန်စီးတီး"},{"homeTeam":"နယူးကာဆယ်';
    const parsed = parseJsonStrict(truncated, "local scan");
    assert.equal(parsed.scannedMatches.length, 2);
    assert.equal(parsed.scannedMatches[1].homeTeam, "လီဗာပူး");
  });

  it("throws a descriptive error on invalid JSON", () => {
    assert.throws(() => parseJsonStrict("{broken", "local scan"), /AI response format invalid during local scan/);
  });
});

describe("parseApiKeys & parseModelList", () => {
  it("splits multi-line, comma, and semicolon key lists without duplicates", () => {
    assert.deepEqual(
      parseApiKeys("sk-or-1, sk-or-2\nsk-or-1; MY_GEMINI_API_KEY\n sk-or-3 "),
      ["sk-or-1", "sk-or-2", "sk-or-3"]
    );
  });

  it("parses comma-separated OpenRouter model backups with fallback", () => {
    assert.deepEqual(
      parseModelList("google/gemini-2.5-flash, openai/gpt-4o-mini, google/gemini-2.5-flash"),
      ["google/gemini-2.5-flash", "openai/gpt-4o-mini"]
    );
    assert.deepEqual(parseModelList("", "google/gemini-2.5-flash"), ["google/gemini-2.5-flash"]);
  });
});

describe("normalizeScannedMatches", () => {
  it("normalizes local sheet rows, carries forward league headers, and keeps G ↑ / G ↓ distinct", () => {
    const rows = normalizeScannedMatches(
      [
        {
          league: "English Premier League",
          time: "12:15",
          homeTeam: "ရှက်ဖီး Wed",
          awayTeam: "ဗလန်စီယာ",
          handicap: "1-50",
          awayOdds: "1+30",
          homeHasArrow: true,
          awayHasArrow: false,
          goalLine: "3-20",
          goalDown: "3=",
          overOdds: "ignored",
          underOdds: "ignored",
          prevHandicap: "1 -40",
        },
        {
          league: "",
          time: "02:30",
          homeTeam: "လာဇီယို",
          awayTeam: "ရိုးမား",
          handicap: "=-65",
          awayOdds: "=+45",
          homeHasArrow: false,
          awayHasArrow: true,
          goalLine: "3-10",
          goalDown: "3+20",
        },
      ],
      "local"
    );

    assert.equal(rows.length, 2);
    assert.equal(rows[0].homeTeam, "ရှက်ဖီး");
    assert.equal(rows[0].handicap, "1 -50");
    assert.equal(rows[0].awayOdds, "1 +30");
    assert.equal(rows[0].goalLine, "3 -20");
    assert.equal(rows[0].goalDown, "3 =");
    assert.equal(rows[0].overOdds, "");
    assert.equal(rows[0].underOdds, "");
    assert.equal(rows[0].prevHandicap, "1 -40");

    assert.equal(rows[1].league, "English Premier League");
    assert.equal(rows[1].awayHasArrow, true);
    assert.equal(rows[1].homeHasArrow, false);
    assert.equal(rows[1].arrowPicked, true);
  });

  it("normalizes online screenshot rows and fixes swapped Body arrow placement", () => {
    const rows = normalizeScannedMatches(
      [
        {
          league: "Italy Serie A",
          time: "ပွဲချိန် : 13-12-2026 6:00 PM",
          homeTeam: "လာဇီယို",
          awayTeam: "ရိုးမား",
          handicap: "= -65",
          awayOdds: "",
          homeHasArrow: false,
          awayHasArrow: true,
          goalLine: "",
          overOdds: "3 +10",
          goalDown: "99",
        },
      ],
      "online"
    );

    assert.equal(rows[0].time, "6:00 PM");
    assert.equal(rows[0].handicap, "");
    assert.equal(rows[0].awayOdds, "= -65");
    assert.equal(rows[0].awayHasArrow, true);
    assert.equal(rows[0].homeHasArrow, false);
    assert.equal(rows[0].goalLine, "3 +10");
    assert.equal(rows[0].overOdds, "3 +10");
    assert.equal(rows[0].goalDown, "");
    assert.equal(rows[0].underOdds, "");
  });

  it("repairs a dropped Body 1 when G ↑ slid into the handicap column", () => {
    const rows = normalizeScannedMatches(
      [
        {
          league: "English Premier League",
          time: "12:15",
          homeTeam: "ဖူဟမ်",
          awayTeam: "ဘရင်းဖို့ဒ်",
          handicap: "3 -50",
          awayOdds: "1 +30",
          goalLine: "",
          goalDown: "3 +20",
          homeHasArrow: true,
          awayHasArrow: false,
        },
      ],
      "local"
    );

    assert.equal(rows[0].goalLine, "3 -50");
    assert.equal(rows[0].handicap, "");
    assert.equal(rows[0].awayOdds, "1 +30");
    assert.equal(rows[0].goalDown, "3 +20");
  });

  it("repairs a dropped Body 2 when G ↓ slid into the awayOdds column", () => {
    const rows = normalizeScannedMatches(
      [
        {
          league: "English Premier League",
          time: "12:15",
          homeTeam: "ဖူဟမ်",
          awayTeam: "ဘရင်းဖို့ဒ်",
          handicap: "1 -70",
          awayOdds: "3 -90",
          goalLine: "3 -50",
          goalDown: "",
          homeHasArrow: false,
          awayHasArrow: true,
        },
      ],
      "local"
    );

    assert.equal(rows[0].handicap, "1 -70");
    assert.equal(rows[0].awayOdds, "");
    assert.equal(rows[0].goalLine, "3 -50");
    assert.equal(rows[0].goalDown, "3 -90");
  });

  it("normalizes full-width online prices to sheet notation", () => {
    const rows = normalizeScannedMatches(
      [
        {
          league: "Italy Serie A",
          time: "6:00 PM",
          homeTeam: "အင်တာမီလန်",
          awayTeam: "တိုရီနို",
          handicap: "２＋６５",
          awayOdds: "",
          homeHasArrow: true,
          awayHasArrow: false,
          goalLine: "３＋１０",
          overOdds: "３＋１０",
        },
      ],
      "online"
    );

    assert.equal(rows[0].handicap, "2 +65");
    assert.equal(rows[0].goalLine, "3 +10");
    assert.equal(rows[0].overOdds, "3 +10");
  });
});

describe("parseOcrPipeText", () => {
  it("parses dense Burmese local odds sheets including separate arrow cells, blank G cells, and special tokens", () => {
    const sample = [
      "( 12.12.2026 ) စနေနေ့",
      "G ↑ | Body | | Home | Time | Away | | Body | G ↓",
      "[LEAGUE] အင်္ဂလန် ပရီးမီးယားလိဂ်",
      "3 +70 | = +40 | | ဖူဟမ် | 9:30 | ဘရင်းဖို့ဒ် | ↑ | = -60 | 3 -90",
      "3 +40 | = +80 | | အစ်ဝှစ် | 9:30 | နယူးကာဆယ် | ↑ | = - | 3 -60",
      "3 +20 | 1 +90 | ↑ လီဗာပူး | 9:30 | လိဒ် | = +90 | 3 -40",
      "[LEAGUE] ပြင်သစ်လီဂူး",
      "3 +90 | = -20 | ↑ လီဟာဗရီ | 2:15 | လီမန်း | = = | 2 +90",
      "[LEAGUE] ဂျာမန် ဘွန်ဒက်လီဂါ - 2",
      "(blank) | 2 +80 | ↑ ဟာသာဘာလင် | 6:30 | ဒမ်းစတက် | 2 - | (blank)",
      "[LEAGUE] အင်္ဂလန် ချန်ပီယံရှစ်",
      "3 +50 | 1 +50 | ↑ရှက်ဖီး Utd | 9:30 | ဘန်လေ | 1 -70 | 3 -70",
      "[LEAGUE] ပေါ်တူဂီလိဂ်",
      "3 +90 | 1 -80 | ဗီစင်တီ | 3:00am | စပိုတင်းလစ္စဘွန်း | ↑ 1 +60 | 2 +90",
    ].join("\n");

    const rows = parseOcrPipeText(sample, "local");
    assert.equal(rows.length, 7);

    assert.equal(rows[0].league, "အင်္ဂလန် ပရီးမီးယားလိဂ်");
    assert.equal(rows[0].homeTeam, "ဖူဟမ်");
    assert.equal(rows[0].awayTeam, "ဘရင်းဖို့ဒ်");
    assert.equal(rows[0].handicap, "= +40");
    assert.equal(rows[0].awayOdds, "= -60");
    assert.equal(rows[0].goalLine, "3 +70");
    assert.equal(rows[0].goalDown, "3 -90");
    assert.equal(rows[0].awayHasArrow, true);
    assert.equal(rows[0].homeHasArrow, false);

    assert.equal(rows[1].awayOdds, "= -");
    assert.equal(rows[1].awayHasArrow, true);

    assert.equal(rows[2].homeTeam, "လီဗာပူး");
    assert.equal(rows[2].homeHasArrow, true);
    assert.equal(rows[2].awayHasArrow, false);

    assert.equal(rows[3].awayOdds, "= =");
    assert.equal(rows[4].goalLine, "");
    assert.equal(rows[4].goalDown, "");
    assert.equal(rows[4].handicap, "2 +80");
    assert.equal(rows[4].awayOdds, "2 -");

    assert.equal(rows[5].homeTeam, "ရှက်ဖီး Utd");
    assert.equal(rows[5].homeHasArrow, true);

    assert.equal(rows[6].time, "3:00am");
    assert.equal(rows[6].awayOdds, "1 +60");
    assert.equal(rows[6].awayHasArrow, true);
  });

  it("parses online screenshot pipe lines and keeps far-right = -65 in awayOdds", () => {
    const sample = [
      "[LEAGUE] Italy Serie A",
      "[TIME] ပွဲချိန် : 13-12-2026 6:00 PM",
      "လာဇီယို | (blank) | ရိုးမား | = -65",
      "Over | 3 +10 | Under",
      "[TIME] ပွဲချိန် : 13-12-2026 8:30 PM",
      "အင်တာမီလန် | 2 +65 | တိုရီနို | (blank)",
      "Over | 3 -55 | Under",
    ].join("\n");

    const rows = parseOcrPipeText(sample, "online");
    assert.equal(rows.length, 2);
    assert.equal(rows[0].league, "Italy Serie A");
    assert.equal(rows[0].time, "6:00 PM");
    assert.equal(rows[0].handicap, "");
    assert.equal(rows[0].awayOdds, "= -65");
    assert.equal(rows[0].awayHasArrow, true);
    assert.equal(rows[0].goalLine, "3 +10");
    assert.equal(rows[0].goalDown, "");

    assert.equal(rows[1].handicap, "2 +65");
    assert.equal(rows[1].awayOdds, "");
    assert.equal(rows[1].homeHasArrow, true);
    assert.equal(rows[1].goalLine, "3 -55");
  });

  it("recovers goalLine when Body1 '= -' is dropped and G↑ slides into handicap", () => {
    const sample = [
      "[LEAGUE] ဂျာမန် ဘွန်ဒက်လီဂါ - 2",
      "(blank) | 3 = | ↑ဘရက်ချက်ဗီ | 6:30 | ကာရူးဟီ | = +80 | 3 -20",
      "[LEAGUE] ပေါ်တူဂီလိဂ်",
      "(blank) | 2 - | ↑မာရီတိုမို | 12:30 | ရိုယ့်အေ | = +80 | 2 +80",
    ].join("\n");

    const rows = parseOcrPipeText(sample, "local");
    assert.equal(rows.length, 2);

    assert.equal(rows[0].goalLine, "3 =");
    assert.equal(rows[0].handicap, "");
    assert.equal(rows[0].awayOdds, "= +80");
    assert.equal(rows[0].goalDown, "3 -20");
    assert.equal(rows[0].homeHasArrow, true);

    assert.equal(rows[1].goalLine, "2 -");
    assert.equal(rows[1].handicap, "");
    assert.equal(rows[1].awayOdds, "= +80");
    assert.equal(rows[1].goalDown, "2 +80");
    assert.equal(rows[1].homeHasArrow, true);
  });

  it("accepts '( blank )' variants and dotted times from model output", () => {
    const sample = [
      "[LEAGUE] Italy Serie A",
      "[TIME] ပွဲချိန် : 13-12-2026 6:00 PM",
      "လာဇီယို | ( blank ) | ရိုးမား | = -65",
      "Over | 3 +10 | Under",
      "[TIME] ပွဲချိန် : 13-12-2026 8.30 PM",
      "အင်တာမီလန် | ２＋６５ | တိုရီနို | (blank)",
      "Over | 3 -55 | Under",
    ].join("\n");

    const rows = parseOcrPipeText(sample, "online");
    assert.equal(rows.length, 2);
    assert.equal(rows[0].awayOdds, "= -65");
    assert.equal(rows[0].goalLine, "3 +10");
    assert.equal(rows[1].handicap, "2 +65");
    assert.equal(rows[1].goalLine, "3 -55");
  });

  it("treats a lone dash placeholder as an empty cell on local rows", () => {
    const sample = [
      "[LEAGUE] အင်္ဂလန် ပရီးမီးယားလိဂ်",
      "3 +70 | 1 -70 | ဖူဟမ် | 9:30 | ဘရင်းဖို့ဒ် | 1 +50 | -",
    ].join("\n");

    const rows = parseOcrPipeText(sample, "local");
    assert.equal(rows.length, 1);
    assert.equal(rows[0].goalLine, "3 +70");
    assert.equal(rows[0].handicap, "1 -70");
    assert.equal(rows[0].awayOdds, "1 +50");
    assert.equal(rows[0].goalDown, "");
  });

  it("keeps the new price current and the struck-through price as prev", () => {
    const sample = [
      "[LEAGUE] အင်္ဂလန် ပရီးမီးယားလိဂ်",
      "~~3 -30~~ 3 -20 | ~~2 +60~~ 2 +80 | ↑ဘရိုက်တန် | 8:30 | အစ်ပွစ် | 2 -80 | 3 +10",
      "3 -30 | 2 +80 | ↑နော်တင်ဟမ် | 8:30 | အဲဗာတန် | ~~2 +50~~ 2 +60 | 3 -10",
    ].join("\n");

    const rows = parseOcrPipeText(sample, "local");
    assert.equal(rows.length, 2);

    assert.equal(rows[0].goalLine, "3 -20");
    assert.equal(rows[0].prevGoalLine, "3 -30");
    assert.equal(rows[0].handicap, "2 +80");
    assert.equal(rows[0].prevHandicap, "2 +60");
    assert.equal(rows[0].awayOdds, "2 -80");
    assert.equal(rows[0].prevAwayOdds, "");
    assert.equal(rows[0].goalDown, "3 +10");
    assert.equal(rows[0].prevGoalDown, "");

    // Unchanged goal line keeps no prev value; the updated Body 2 does.
    assert.equal(rows[1].goalLine, "3 -30");
    assert.equal(rows[1].prevGoalLine, "");
    assert.equal(rows[1].awayOdds, "2 +60");
    assert.equal(rows[1].prevAwayOdds, "2 +50");
  });

  it("reads two unmarked prices in one cell as old-then-new", () => {
    const sample = [
      "[LEAGUE] အင်္ဂလန် ပရီးမီးယားလိဂ်",
      "3 -20 | 2 +60 2 +80 | ↑ဘရိုက်တန် | 8:30 | အစ်ပွစ် | 2 -80 | 3 +10",
    ].join("\n");

    const rows = parseOcrPipeText(sample, "local");
    assert.equal(rows.length, 1);
    assert.equal(rows[0].handicap, "2 +80");
    assert.equal(rows[0].prevHandicap, "2 +60");
    assert.equal(rows[0].homeTeam, "ဘရိုက်တန်");
    assert.equal(rows[0].awayTeam, "အစ်ပွစ်");
  });
});

describe("baseline price comparison", () => {
  const row = (overrides: Partial<ScannedMatchRow> = {}): ScannedMatchRow => ({
    league: "အင်္ဂလန် ပရီးမီးယားလိဂ်",
    time: "7:00 PM",
    homeTeam: "ဖူဟမ်",
    awayTeam: "ဘရန့်ဖို့ဒ်",
    handicap: "1 -70",
    homeOdds: "",
    awayOdds: "1 +50",
    homeHasArrow: true,
    awayHasArrow: false,
    arrowPicked: true,
    goalLine: "3 +70",
    goalDown: "3 -10",
    overOdds: "3 +70",
    underOdds: "",
    prevHandicap: "",
    prevAwayOdds: "",
    prevGoalLine: "",
    prevGoalDown: "",
    ...overrides,
  });

  it("keys a fixture the same way when spacing and clock differ", () => {
    assert.equal(
      baselineRowKey(row({ time: "7:00 PM" })),
      baselineRowKey(row({ time: "7:30 PM", homeTeam: " ဖူဟမ်  " }))
    );
  });

  it("stamps every priced field into its prev slot", () => {
    const [stamped] = snapshotBaselineRows([row()]);
    assert.equal(stamped.prevHandicap, "1 -70");
    assert.equal(stamped.prevAwayOdds, "1 +50");
    assert.equal(stamped.prevGoalLine, "3 +70");
    assert.equal(stamped.prevGoalDown, "3 -10");
  });

  it("marks only the prices that actually moved", () => {
    const baseline = snapshotBaselineRows([row()]);
    const [next] = applyBaselineToScan(baseline, [
      row({ handicap: "1 -80", goalDown: "3 -10" }),
    ]);
    assert.equal(next.prevHandicap, "1 -70");
    assert.equal(next.prevAwayOdds, "");
    assert.equal(next.prevGoalDown, "");
  });

  it("leaves a row alone when the saved fixture is missing", () => {
    const baseline = snapshotBaselineRows([row()]);
    const other = row({ homeTeam: "လီဗာပူး", awayTeam: "ချယ်လ်ဆီး" });
    const [next] = applyBaselineToScan(baseline, [other]);
    assert.equal(next.prevHandicap, "");
  });

  it("keeps a price the sheet itself marked over the saved baseline", () => {
    const baseline = snapshotBaselineRows([row()]);
    const [next] = applyBaselineToScan(baseline, [
      row({ handicap: "1 -40", prevHandicap: "1 -30" }),
    ]);
    assert.equal(next.prevHandicap, "1 -30");
  });

  it("does nothing when no baseline was saved", () => {
    const rows = [row()];
    assert.deepEqual(applyBaselineToScan(null, rows), rows);
    assert.deepEqual(applyBaselineToScan([], rows), rows);
  });
});

describe("dual-price cells and row validation", () => {
  it("splits combined old/new price strings into current + prev fields", () => {
    const rows = normalizeScannedMatches(
      [
        {
          league: "အင်္ဂလန် ပရီးမီးယားလိဂ်",
          time: "12:15",
          homeTeam: "ဖူဟမ်",
          awayTeam: "ဘရင်းဖို့ဒ်",
          handicap: "~~2 -60~~ 2 +80",
          awayOdds: "2 -80",
          goalLine: "3 -30 3 -20",
          goalDown: "3 +10",
          homeHasArrow: true,
          awayHasArrow: false,
        },
      ],
      "local"
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].handicap, "2 +80");
    assert.equal(rows[0].prevHandicap, "2 -60");
    assert.equal(rows[0].awayOdds, "2 -80");
    assert.equal(rows[0].prevAwayOdds, "");
    assert.equal(rows[0].goalLine, "3 -20");
    assert.equal(rows[0].prevGoalLine, "3 -30");
  });

  it("keeps an explicit prev field over the left side of a pair", () => {
    const rows = normalizeScannedMatches(
      [
        {
          league: "L",
          time: "12:15",
          homeTeam: "အေ",
          awayTeam: "ဘီ",
          handicap: "2 +80",
          prevHandicap: "2 -60",
          awayOdds: "2 -80",
          goalLine: "3 -20",
          goalDown: "3 +10",
        },
      ],
      "local"
    );
    assert.equal(rows[0].handicap, "2 +80");
    assert.equal(rows[0].prevHandicap, "2 -60");
  });

  it("flags readable rows as clean and reports broken cells", () => {
    const clean = validateScannedRow(
      {
        league: "L",
        time: "12:15",
        homeTeam: "ဖူဟမ်",
        awayTeam: "ဘရင်းဖို့ဒ်",
        handicap: "1 -70",
        awayOdds: "1 +50",
        goalLine: "3 -20",
        goalDown: "3 +10",
      },
      "local"
    );
    assert.deepEqual(clean, []);

    const broken = validateScannedRow(
      {
        league: "L",
        time: "12:15",
        homeTeam: "ဖူဟမ်",
        awayTeam: "ဘရင်းဖို့ဒ်",
        handicap: "abc",
        awayOdds: "3 +30",
        goalLine: "3 -20",
        goalDown: "",
      },
      "local"
    );
    const codes = broken.map((issue) => `${issue.code}:${issue.field}`);
    assert.ok(codes.includes("invalid-price:handicap"));
    assert.ok(!codes.includes("base-mismatch:handicap/awayOdds"));

    const mismatched = validateScannedRow(
      {
        league: "L",
        time: "12:15",
        homeTeam: "ဖူဟမ်",
        awayTeam: "ဘရင်းဖို့ဒ်",
        handicap: "1 -70",
        awayOdds: "3 +30",
        goalLine: "3 -20",
        goalDown: "3 +10",
      },
      "local"
    );
    assert.ok(mismatched.some((issue) => issue.code === "base-mismatch"));

    const missingBody = validateScannedRow(
      {
        league: "L",
        time: "12:15",
        homeTeam: "ဖူဟမ်",
        awayTeam: "ဘရင်းဖို့ဒ်",
        handicap: "1 -70",
        awayOdds: "",
        goalLine: "3 -20",
        goalDown: "3 +10",
      },
      "local"
    );
    assert.ok(missingBody.some((issue) => issue.code === "missing-body-line" && issue.field === "awayOdds"));
  });

  it("attaches scanIssues on rows normalized with an unreadable token", () => {
    const rows = normalizeScannedMatches(
      [
        {
          league: "L",
          time: "12:15",
          homeTeam: "ဖူဟမ်",
          awayTeam: "ဘရင်းဖို့ဒ်",
          handicap: "abc",
          awayOdds: "1 +50",
          goalLine: "3 -20",
          goalDown: "3 +10",
        },
      ],
      "local"
    );
    assert.ok(Array.isArray(rows[0].scanIssues));
    assert.ok(rows[0].scanIssues!.some((issue) => issue.code === "invalid-price"));
  });
});

describe("anchored 30.12.2026 local odds sheet rules", () => {
  it("resolves local scan engine with anchored as default and legacy opt-in", () => {
    assert.equal(resolveLocalScanEngine(undefined), "anchored");
    assert.equal(resolveLocalScanEngine(""), "anchored");
    assert.equal(resolveLocalScanEngine("anchored"), "anchored");
    assert.equal(resolveLocalScanEngine("legacy"), "legacy");
    assert.equal(resolveLocalScanEngine("LEGACY"), "legacy");
    assert.equal(resolveLocalScanEngine("unknown"), "anchored");
  });

  it("parses Burmese meridiem suffixes like 5:30ညနေ without dropping Thai League rows", () => {
    const sample = [
      "[LEAGUE] ထိုင်းလိဂ် - 1",
      "~~3 +80~~ 2 - | ~~= +60~~ = +50 | ချင်းရိုင် | 5:30ညနေ | ပေါ့ FC | ↑~~= -80~~ = -70 | ~~3 -~~ 2 +80",
      "3 +20 | 1 - | ↑ဘူရီရမ် | 5:30ညနေ | ပါသမ်း Utd | 1 +80 | 3 -40",
    ].join("\n");

    const rows = parseOcrPipeText(sample, "local");
    assert.equal(rows.length, 2);
    assert.equal(rows[0].league, "ထိုင်းလိဂ် - 1");
    assert.equal(rows[0].time, "5:30ညနေ");
    assert.equal(rows[0].goalLine, "2 -");
    assert.equal(rows[0].prevGoalLine, "3 +80");
    assert.equal(rows[0].goalDown, "2 +80");
    assert.equal(rows[0].prevGoalDown, "3 -");
    assert.equal(rows[0].handicap, "= +50");
    assert.equal(rows[0].prevHandicap, "= +60");
    assert.equal(rows[0].awayOdds, "= -70");
    assert.equal(rows[0].prevAwayOdds, "= -80");
    assert.equal(rows[0].awayHasArrow, true);
    assert.equal(rows[1].time, "5:30ညနေ");
    assert.equal(rows[1].homeHasArrow, true);
  });

  it("accepts and splits ပိတ် closed lines including X markup", () => {
    assert.equal(isClosedOddsToken("ပိတ်"), true);
    assert.equal(isClosedOddsToken("2 -80"), false);

    const rows = normalizeScannedMatches(
      [
        {
          league: "မော်ရိုကိုဘိုတိုလာပရို",
          time: "12:30",
          homeTeam: "ဝိုင်ဒက်",
          awayTeam: "FAR",
          goalLine: "~~2 -80~~ ပိတ်",
          handicap: "= +20",
          awayOdds: "= -40",
          goalDown: "2 +60 X ပိတ်",
          homeHasArrow: false,
          awayHasArrow: true,
        },
      ],
      "local"
    );

    assert.equal(rows[0].goalLine, "ပိတ်");
    assert.equal(rows[0].prevGoalLine, "2 -80");
    assert.equal(rows[0].goalDown, "ပိတ်");
    assert.equal(rows[0].prevGoalDown, "2 +60");
    assert.equal(rows[0].scanIssues, undefined);

    const dupClosed = normalizeScannedMatches(
      [
        {
          league: "ဂျော်ဒန် ပရိုလိဂ်",
          time: "10:30",
          homeTeam: "ဖာဆာလီ",
          awayTeam: "အယ်ဆော့",
          goalLine: "ပိတ်",
          prevGoalLine: "ပိတ်",
          handicap: "1 +60",
          awayOdds: "1 -80",
          goalDown: "ပိတ်",
          prevGoalDown: "ပိတ်",
        },
      ],
      "local"
    );
    assert.equal(dupClosed[0].prevGoalLine, "");
    assert.equal(dupClosed[0].prevGoalDown, "");
  });

  it("handles '= =' dual-price pairs, true no-arrow rows, and blank G cells", () => {
    const sample = [
      "[LEAGUE] အင်္ဂလန် ပရီးမီးယားလိဂ်",
      "~~3 -70~~ 4 +80 | ~~= -20~~ = -10 | A ဗီလာ | 2:45 | လီဗာပူး | ~~= =~~ = -10 | ~~3 +50~~ 4 -",
      "[LEAGUE] စကော့တလန် ပရီးမီးယားလိဂ်",
      "(blank) | 1 +30 | ဒန်ဒီး Utd | 2:15 | ဆဲတစ် | ↑1 -50 | (blank)",
    ].join("\n");

    const rows = parseOcrPipeText(sample, "local");
    assert.equal(rows.length, 2);
    assert.equal(rows[0].homeHasArrow, false);
    assert.equal(rows[0].awayHasArrow, false);
    assert.equal(rows[0].awayOdds, "= -10");
    assert.equal(rows[0].prevAwayOdds, "= =");
    assert.equal(rows[0].goalLine, "4 +80");
    assert.equal(rows[0].goalDown, "4 -");
    assert.equal(rows[0].scanIssues, undefined);

    assert.equal(rows[1].goalLine, "");
    assert.equal(rows[1].goalDown, "");
    assert.equal(rows[1].awayHasArrow, true);
    assert.equal(rows[1].scanIssues, undefined);
  });

  it("validates 20-point Myanmar pair spread and bare shorthand while flagging misreads", () => {
    // ဘာကန်း vs FUS: 1 +90 / = +90 → spread 20 (valid)
    assert.equal(localPairSpread("1 +90", "= +90"), 20);
    // Misread 1 +90 / 1 +90 → spread 180 (flagged!)
    assert.equal(localPairSpread("1 +90", "1 +90"), 180);
    // Bare zero-water shorthand beside ±80 → spread 20 (valid)
    assert.equal(localPairSpread("2 -", "2 +80"), 20);
    assert.equal(localPairSpread("4 +80", "4 -"), 20);
    // Closed line skips spread check
    assert.equal(localPairSpread("ပိတ်", "ပိတ်"), null);

    const misreadIssues = validateScannedRow(
      {
        league: "မော်ရိုကိုဘိုတိုလာပရို",
        time: "2:30",
        homeTeam: "ဘာကန်း",
        awayTeam: "FUS",
        handicap: "1 +90",
        awayOdds: "1 +90",
        goalLine: "2 =",
        goalDown: "2 -20",
      },
      "local"
    );
    assert.ok(misreadIssues.some((issue) => issue.code === "price-gap" && issue.field === "handicap/awayOdds"));

    const cleanIssues = validateScannedRow(
      {
        league: "မော်ရိုကိုဘိုတိုလာပရို",
        time: "2:30",
        homeTeam: "ဘာကန်း",
        awayTeam: "FUS",
        handicap: "1 +90",
        awayOdds: "= +90",
        goalLine: "2 =",
        goalDown: "2 -20",
      },
      "local"
    );
    assert.deepEqual(cleanIssues, []);
  });
});
