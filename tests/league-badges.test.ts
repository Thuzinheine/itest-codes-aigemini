import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  LEAGUE_BADGE_BASE,
  leagueBadgeKey,
  leagueMonogram,
  resolveLeagueBadge,
  resolveLeagueBadgeFile,
} from "../src/lib/leagueBadges.ts";

const REGISTRY = JSON.parse(
  readFileSync(new URL("../data/team-names.json", import.meta.url), "utf8")
) as { leagues: { league: string }[] };

describe("resolveLeagueBadge", () => {
  it("finds the badge for every big-five league the sheet uses", () => {
    assert.equal(resolveLeagueBadgeFile("England Premier League"), "premier-league-2024.png");
    assert.equal(resolveLeagueBadgeFile("Spain La Liga"), "2023-spain-laliga.png");
    assert.equal(resolveLeagueBadgeFile("Italy Serie A"), "2023-italy-serie-a.png");
    assert.equal(resolveLeagueBadgeFile("Germany Bundesliga"), "2023-bundesliga.png");
    assert.equal(resolveLeagueBadgeFile("France Ligue 1"), "2023-ligue-1.png");
  });

  it("points at the competition artwork host, not the crest one", () => {
    const url = resolveLeagueBadge("Italy Serie A");
    assert.ok(url);
    assert.ok(url!.startsWith(LEAGUE_BADGE_BASE));
    assert.ok(!url!.includes("/team/"));
  });

  it("uses the registry's own spellings, not just the feed's", () => {
    // These four differ from the feed wording and are the aliases that matter
    // most: without them the biggest leagues in the sheet render a monogram.
    assert.equal(resolveLeagueBadgeFile("Spain La Liga 2"), "2023-spain-laliga-2.png");
    assert.equal(resolveLeagueBadgeFile("Germany Bundesliga 2"), "2023-germany-2-bundesliga.png");
    assert.equal(resolveLeagueBadgeFile("Turkey Super Lig"), "2024-turkish-super-lig.png");
    assert.equal(resolveLeagueBadgeFile("South Korea K League 1"), "2023-korea-k-league-1.png");
    assert.equal(resolveLeagueBadgeFile("Belgium Pro League"), "2023-belgian-pro-league.png");
    assert.equal(resolveLeagueBadgeFile("Cyprus First Division"), "2023-cyprus-1st-div.png");
  });

  it("keeps same-named competitions apart by country", () => {
    // "Super League" is Indonesia, India, Switzerland and China at once; the
    // country prefix is the only thing that tells them apart.
    assert.equal(resolveLeagueBadgeFile("Indonesia Super League"), "indonesia-super-league-2026.png");
    assert.equal(resolveLeagueBadgeFile("India Super League"), "indian-super-league.png");
    assert.equal(resolveLeagueBadgeFile("Switzerland Super League"), "2023-switzerland-super-league.png");
  });

  it("does not confuse a top flight with its second tier", () => {
    assert.equal(resolveLeagueBadgeFile("England Premier League"), "premier-league-2024.png");
    assert.equal(resolveLeagueBadgeFile("England Championship"), "england-championship.png");
    assert.equal(resolveLeagueBadgeFile("Germany Bundesliga"), "2023-bundesliga.png");
    assert.equal(resolveLeagueBadgeFile("Germany Bundesliga 2"), "2023-germany-2-bundesliga.png");
  });

  it("ignores case, accents and punctuation", () => {
    assert.equal(resolveLeagueBadgeFile("italy serie a"), "2023-italy-serie-a.png");
    assert.equal(resolveLeagueBadgeFile("ITALY SERIE A"), "2023-italy-serie-a.png");
    assert.equal(resolveLeagueBadgeFile("  Italy   Serie A  "), "2023-italy-serie-a.png");
  });

  it("resolves the whole shipped registry", () => {
    // The number that earns the table: leagues the sheet already lists.
    const resolved = REGISTRY.leagues.filter((group) => resolveLeagueBadge(group.league) !== null);
    // Egypt, Morocco, the FIFA Intercontinental Cup, Israel and UAE have no
    // artwork on the CDN at all, so 27 of 32 is the honest ceiling for today's
    // registry.
    assert.equal(resolved.length, 27);
    assert.equal(REGISTRY.leagues.length, 32);
  });

  it("resolves a league that is not in the registry at all", () => {
    // The point of the table is that adding a league needs no code change.
    assert.equal(resolveLeagueBadgeFile("England National League"), "national-league-2025.png");
    assert.equal(resolveLeagueBadgeFile("Spain Copa del Rey"), "2023-copa-del-rey.png");
    assert.equal(resolveLeagueBadgeFile("Scotland Premiership"), "scotland-premiership.png");
  });

  it("returns null rather than guessing for an unknown competition", () => {
    assert.equal(resolveLeagueBadge("Myanmar National League"), null);
    assert.equal(resolveLeagueBadge("Egypt Premier League"), null);
    assert.equal(resolveLeagueBadge(""), null);
    assert.equal(resolveLeagueBadge("Bundesliga"), null);
  });
});

describe("leagueMonogram", () => {
  it("drops the country prefix so two leagues do not share initials", () => {
    assert.equal(leagueMonogram("England Premier League"), "PL");
    assert.equal(leagueMonogram("England Championship"), "CH");
    assert.equal(leagueMonogram("Egypt Premier League"), "PL");
  });

  it("falls back to the whole name when there is no country prefix", () => {
    assert.equal(leagueMonogram("Bundesliga"), "BU");
    assert.equal(leagueMonogram("Ekstraklasa"), "EK");
  });

  it("never returns an empty mark", () => {
    assert.equal(leagueMonogram(""), "?");
    assert.equal(leagueMonogram("   "), "?");
  });

  it("keeps a league code's own number", () => {
    // "J1 League" is the code fans use; "JL" would be a worse mark.
    assert.equal(leagueMonogram("Japan J1 League"), "J1");
    assert.equal(leagueMonogram("South Korea K League 1"), "K1");
  });

  it("skips filler words when picking initials", () => {
    assert.equal(leagueMonogram("Spain Copa del Rey"), "CR");
    assert.equal(leagueMonogram("France Coupe de France"), "CF");
  });

  it("reserves two letters for a single-word name", () => {
    // One letter alone ("C") looks like a typo in a badge slot.
    assert.equal(leagueMonogram("Bundesliga"), "BU");
    assert.equal(leagueMonogram("Morocco Botola Pro"), "BP");
  });
});

describe("leagueBadgeKey", () => {
  it("folds case, accents and punctuation", () => {
    assert.equal(leagueBadgeKey("Süper Lig"), "super lig");
    assert.equal(leagueBadgeKey("2. Bundesliga"), "2 bundesliga");
    assert.equal(leagueBadgeKey("CAF Champions League: Group A"), "caf champions league group a");
  });
});
