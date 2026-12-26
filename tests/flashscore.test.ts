import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  dedupeLiveScorePayload,
  flashscoreDayOffset,
  flashscoreFeedUrl,
  mergeLiveScorePayloads,
  normalizeFlashscoreFeed,
} from "../lib/flashscore.ts";
import type { LiveScoresPayload } from "../lib/livescores.ts";

const SAMPLE = [
  "SA÷1",
  "~ZA÷UNITED ARAB EMIRATES: Pro League U23¬ZEE÷jXN6cUhJ¬ZY÷United Arab Emirates",
  "~AA÷hbxE8np1¬AD÷1798116600¬AB÷1¬CX÷Al Wasl U23¬AF÷Ajman U23",
  "~AA÷UmwsfmV7¬AD÷1798116600¬AB÷2¬CX÷Bani Yas U23¬AF÷Ittihad Kalba U23¬AG÷2¬AT÷1",
  "~AA÷dzuZe90e¬AD÷1798116600¬AB÷3¬CX÷United FC U23¬AF÷Hatta U23¬AG÷3¬AT÷0",
].join("");

describe("flashscoreDayOffset", () => {
  const now = new Date("2026-12-24T10:00:00Z");
  it("reads the target date against the server's UTC day", () => {
    assert.equal(flashscoreDayOffset("2026-12-24", now), 0);
    assert.equal(flashscoreDayOffset("2026-12-23", now), -1);
    assert.equal(flashscoreDayOffset("2026-12-25", now), 1);
  });
  it("refuses dates outside the feed's week window or malformed", () => {
    assert.equal(flashscoreDayOffset("2026-12-10", now), null);
    assert.equal(flashscoreDayOffset("2026-02-31", now), null);
    assert.equal(flashscoreDayOffset("", now), null);
  });
  it("builds the day feed URL with the given offset", () => {
    assert.match(flashscoreFeedUrl(-1), /\/f_1_-1_0_en_1$/);
  });
});

describe("normalizeFlashscoreFeed", () => {
  const payload = normalizeFlashscoreFeed(SAMPLE, "2026-12-24", 1700000000000);

  it("normalises the stage into a league with country and competition name", () => {
    assert.equal(payload.leagues.length, 1);
    assert.equal(payload.leagues[0].id, "fs-jXN6cUhJ");
    assert.equal(payload.leagues[0].country, "United Arab Emirates");
    assert.equal(payload.leagues[0].name, "Pro League U23");
  });

  it("maps status codes and keeps scores null before kick-off", () => {
    const byHome = new Map(payload.matches.map((match) => [match.home.name, match]));
    const scheduled = byHome.get("Al Wasl U23");
    assert.equal(scheduled?.status, "scheduled");
    assert.equal(scheduled?.home.score, null);
    assert.equal(scheduled?.away.score, null);
    assert.equal(scheduled?.kickoff, "2026-12-24T12:50:00.000Z");

    const live = byHome.get("Bani Yas U23");
    assert.equal(live?.status, "live");
    assert.equal(live?.home.score, 2);
    assert.equal(live?.away.score, 1);

    const finished = byHome.get("United FC U23");
    assert.equal(finished?.status, "finished");
    assert.equal(finished?.home.score, 3);
    assert.equal(finished?.away.score, 0);
    assert.equal(finished?.leagueId, "fs-jXN6cUhJ");
    assert.equal(finished?.id, "fs-dzuZe90e");
  });

  it("skips matches without both clubs", () => {
    const broken = "~ZA÷TEST: League¬ZEE÷abc¬~AA÷x¬AD÷1798116600¬AB÷1¬CX÷Only Home";
    assert.equal(normalizeFlashscoreFeed(broken, "2026-12-24").matches.length, 0);
  });
});

describe("mergeLiveScorePayloads", () => {
  const primary: LiveScoresPayload = {
    ok: true,
    date: "2026-12-24",
    updatedAt: 1000,
    leagues: [
      { id: "epl", name: "Premier League", country: "England", order: 0, badgeUrl: null },
    ],
    matches: [
      {
        id: "e1",
        leagueId: "epl",
        status: "finished",
        statusLabel: "FT",
        minute: null,
        kickoff: "2026-12-24T12:00:00.000Z",
        home: { name: "Arsenal", short: "ARS", color: null, logo: null, score: 2 },
        away: { name: "Chelsea", short: "CHE", color: null, logo: null, score: 1 },
      },
    ],
  };
  const fallback: LiveScoresPayload = {
    ok: true,
    date: "2026-12-24",
    updatedAt: 2000,
    leagues: [
      { id: "fs-epl", name: "Premier League", country: "England", order: 0, badgeUrl: null },
      { id: "fs-u23", name: "Pro League U23", country: "United Arab Emirates", order: 1, badgeUrl: null },
    ],
    matches: [
      {
        id: "fs-1",
        leagueId: "fs-epl",
        status: "finished",
        statusLabel: "FT",
        minute: null,
        kickoff: "2026-12-24T12:00:00.000Z",
        home: { name: "Arsenal", short: "ARS", color: null, logo: null, score: 2 },
        away: { name: "Chelsea", short: "CHE", color: null, logo: null, score: 1 },
      },
      {
        id: "fs-2",
        leagueId: "fs-u23",
        status: "live",
        statusLabel: "LIVE",
        minute: null,
        kickoff: "2026-12-24T12:50:00.000Z",
        home: { name: "Al Wasl U23", short: "AWU", color: null, logo: null, score: 1 },
        away: { name: "Ajman U23", short: "AJU", color: null, logo: null, score: 0 },
      },
    ],
  };

  it("adds only fixtures the primary feed does not cover", () => {
    const merged = mergeLiveScorePayloads(primary, fallback);
    assert.deepEqual(
      merged.matches.map((match) => match.id),
      ["fs-2", "e1"]
    );
    assert.deepEqual(
      merged.leagues.map((league) => league.id),
      ["epl", "fs-u23"]
    );
    assert.equal(merged.updatedAt, 2000);
  });

  it("returns the primary payload untouched when nothing is added", () => {
    const onlyOverlap: LiveScoresPayload = {
      ...fallback,
      leagues: [fallback.leagues[0]],
      matches: [fallback.matches[0]],
    };
    assert.equal(mergeLiveScorePayloads(primary, onlyOverlap), primary);
  });

  it("drops a fallback duplicate whose league and club spellings differ", () => {
    const uaePrimary: LiveScoresPayload = {
      ok: true,
      date: "2026-12-24",
      updatedAt: 1000,
      leagues: [
        { id: "uae", name: "Pro League", country: "United Arab Emirates", order: 0, badgeUrl: null },
      ],
      matches: [
        {
          id: "uae-1",
          leagueId: "uae",
          status: "scheduled",
          statusLabel: "NS",
          minute: null,
          kickoff: "2026-12-24T12:50:00.000Z",
          home: { name: "Al-Nasr SC", short: "ALN", color: null, logo: null, score: null },
          away: { name: "Khorfakkan", short: "KHO", color: null, logo: null, score: null },
        },
      ],
    };
    const renamedLeague: LiveScoresPayload = {
      ok: true,
      date: "2026-12-24",
      updatedAt: 2000,
      leagues: [
        { id: "fs-uae", name: "UAE League", country: "United Arab Emirates", order: 0, badgeUrl: null },
        { id: "fs-u23", name: "Pro League U23", country: "United Arab Emirates", order: 1, badgeUrl: null },
      ],
      matches: [
        {
          id: "fs-al-nasr",
          leagueId: "fs-uae",
          status: "scheduled",
          statusLabel: "NS",
          minute: null,
          kickoff: "2026-12-24T12:50:00.000Z",
          home: { name: "Al Nasr", short: "AN", color: null, logo: null, score: null },
          away: { name: "Khorfakkan", short: "K", color: null, logo: null, score: null },
        },
        {
          id: "fs-u23-1",
          leagueId: "fs-u23",
          status: "scheduled",
          statusLabel: "NS",
          minute: null,
          kickoff: "2026-12-24T12:50:00.000Z",
          home: { name: "Al Wasl U23", short: "AWU", color: null, logo: null, score: null },
          away: { name: "Ajman U23", short: "AU", color: null, logo: null, score: null },
        },
      ],
    };
    const merged = mergeLiveScorePayloads(uaePrimary, renamedLeague);
    assert.equal(merged.matches.some((match) => match.id === "fs-al-nasr"), false);
    assert.equal(merged.leagues.some((league) => league.id === "fs-uae"), false);
    assert.equal(merged.matches.some((match) => match.id === "fs-u23-1"), true);
  });

  it("fills a missing fixture inside a league LiveScore already carries", () => {
    const sameNameFallback: LiveScoresPayload = {
      ok: true,
      date: "2026-12-24",
      updatedAt: 2000,
      leagues: [
        { id: "fs-epl", name: "Premier League", country: "England", order: 0, badgeUrl: null },
      ],
      matches: [
        {
          id: "fs-dup",
          leagueId: "fs-epl",
          status: "finished",
          statusLabel: "FT",
          minute: null,
          kickoff: "2026-12-24T12:00:00.000Z",
          home: { name: "Arsenal", short: "ARS", color: null, logo: null, score: 2 },
          away: { name: "Chelsea", short: "CHE", color: null, logo: null, score: 1 },
        },
        {
          id: "fs-new",
          leagueId: "fs-epl",
          status: "scheduled",
          statusLabel: "NS",
          minute: null,
          kickoff: "2026-12-24T15:00:00.000Z",
          home: { name: "Liverpool", short: "LIV", color: null, logo: null, score: null },
          away: { name: "Everton", short: "EVE", color: null, logo: null, score: null },
        },
      ],
    };
    const merged = mergeLiveScorePayloads(primary, sameNameFallback);
    assert.deepEqual(
      merged.leagues.map((league) => league.id),
      ["epl"]
    );
    assert.equal(merged.matches.some((match) => match.id === "fs-dup"), false);
    const added = merged.matches.find((match) => match.id === "fs-new");
    assert.equal(added?.leagueId, "epl");
  });

  it("maps a differently named fallback league once a duplicate fixture proves the match", () => {
    const uaePrimary: LiveScoresPayload = {
      ok: true,
      date: "2026-12-24",
      updatedAt: 1000,
      leagues: [
        { id: "uae", name: "Pro League", country: "United Arab Emirates", order: 0, badgeUrl: null },
      ],
      matches: [
        {
          id: "uae-1",
          leagueId: "uae",
          status: "scheduled",
          statusLabel: "NS",
          minute: null,
          kickoff: "2026-12-24T12:50:00.000Z",
          home: { name: "Al-Nasr SC", short: "ALN", color: null, logo: null, score: null },
          away: { name: "Khorfakkan", short: "KHO", color: null, logo: null, score: null },
        },
      ],
    };
    const uaeFallback: LiveScoresPayload = {
      ok: true,
      date: "2026-12-24",
      updatedAt: 2000,
      leagues: [
        { id: "fs-uae", name: "UAE League", country: "United Arab Emirates", order: 0, badgeUrl: null },
      ],
      matches: [
        {
          id: "fs-dup",
          leagueId: "fs-uae",
          status: "scheduled",
          statusLabel: "NS",
          minute: null,
          kickoff: "2026-12-24T12:50:00.000Z",
          home: { name: "Al Nasr", short: "AN", color: null, logo: null, score: null },
          away: { name: "Khorfakkan", short: "K", color: null, logo: null, score: null },
        },
        {
          id: "fs-new",
          leagueId: "fs-uae",
          status: "scheduled",
          statusLabel: "NS",
          minute: null,
          kickoff: "2026-12-24T15:00:00.000Z",
          home: { name: "Al Wasl", short: "AW", color: null, logo: null, score: null },
          away: { name: "Ajman", short: "AJ", color: null, logo: null, score: null },
        },
      ],
    };
    const merged = mergeLiveScorePayloads(uaePrimary, uaeFallback);
    assert.deepEqual(
      merged.leagues.map((league) => league.id),
      ["uae"]
    );
    const added = merged.matches.find((match) => match.id === "fs-new");
    assert.equal(added?.leagueId, "uae");
    assert.equal(merged.matches.some((match) => match.id === "fs-dup"), false);
  });

  it("drops a fallback duplicate that abbreviates a club (Utd / United, Wed / Wednesday)", () => {
    const team = (name: string) => ({
      name,
      short: name.slice(0, 3).toUpperCase(),
      color: null,
      logo: null,
      score: null,
    });
    const primary: LiveScoresPayload = {
      ok: true,
      date: "2026-12-26",
      updatedAt: 1000,
      leagues: [
        { id: "eng", name: "Championship", country: "England", order: 0, badgeUrl: null },
      ],
      matches: [
        {
          id: "ls-1",
          leagueId: "eng",
          status: "live",
          statusLabel: "12'",
          minute: 12,
          kickoff: "2026-12-26T12:30:00.000Z",
          home: team("Sheffield United"),
          away: team("Middlesbrough"),
        },
        {
          id: "ls-2",
          leagueId: "eng",
          status: "scheduled",
          statusLabel: "NS",
          minute: null,
          kickoff: "2026-12-26T15:00:00.000Z",
          home: team("Burton Albion"),
          away: team("Sheffield Wednesday"),
        },
      ],
    };
    const fallback: LiveScoresPayload = {
      ok: true,
      date: "2026-12-26",
      updatedAt: 2000,
      leagues: [
        { id: "fs-eng", name: "Championship", country: "England", order: 0, badgeUrl: null },
      ],
      matches: [
        {
          id: "fs-1",
          leagueId: "fs-eng",
          status: "live",
          statusLabel: "12'",
          minute: 12,
          kickoff: "2026-12-26T12:30:00.000Z",
          home: team("Sheffield Utd"),
          away: team("Middlesbrough"),
        },
        {
          id: "fs-2",
          leagueId: "fs-eng",
          status: "scheduled",
          statusLabel: "NS",
          minute: null,
          kickoff: "2026-12-26T15:00:00.000Z",
          home: team("Burton"),
          away: team("Sheffield Wed"),
        },
      ],
    };
    const merged = mergeLiveScorePayloads(primary, fallback);
    assert.deepEqual(
      merged.matches.map((match) => match.id),
      ["ls-1", "ls-2"]
    );
  });

  it("dedupeLiveScorePayload self-heals a payload that already contains both feed copies", () => {
    const team = (name: string) => ({
      name,
      short: name.slice(0, 3).toUpperCase(),
      color: null,
      logo: null,
      score: null,
    });
    const payload: LiveScoresPayload = {
      ok: true,
      date: "2026-12-26",
      updatedAt: 1000,
      leagues: [
        { id: "eng", name: "Championship", country: "England", order: 0, badgeUrl: null },
      ],
      matches: [
        {
          id: "ls-1",
          leagueId: "eng",
          status: "live",
          statusLabel: "12'",
          minute: 12,
          kickoff: "2026-12-26T12:30:00.000Z",
          home: team("Sheffield United"),
          away: team("Middlesbrough"),
        },
        {
          id: "fs-1",
          leagueId: "eng",
          status: "live",
          statusLabel: "12'",
          minute: 12,
          kickoff: "2026-12-26T12:30:00.000Z",
          home: team("Sheffield Utd"),
          away: team("Middlesbrough"),
        },
      ],
    };
    const healed = dedupeLiveScorePayload(payload);
    assert.deepEqual(
      healed.matches.map((match) => match.id),
      ["ls-1"]
    );
  });
});
