import type { Mix555NoticeItem } from "../../lib/mix555";
import {
  linkScannedFixtures,
  type LiveFixtureLike,
  type LiveLeagueLike,
  type ScannedFixtureLike,
  type ScannedLeagueLike,
} from "./liveFixtureLink";

export type MatchEventKind = "kickoff" | "score" | "finished";
export type MatchAlertSource = "local" | "mix555" | "both";

export interface MatchNoticeItem {
  id: string;
  fixtureId: string;
  homeTeam: string;
  awayTeam: string;
  league: string;
  kind: MatchEventKind;
  source: MatchAlertSource;
  from: string;
  to: string;
  scorerSide?: "home" | "away" | "both" | null;
  minute?: number | null;
  at: number;
  read: boolean;
}

export type UnifiedNoticeItem = Mix555NoticeItem | MatchNoticeItem;

export function isMatchNoticeItem(item: UnifiedNoticeItem): item is MatchNoticeItem {
  return item.kind === "kickoff" || item.kind === "score" || item.kind === "finished";
}

export interface MatchAlertPreferences {
  enabled: boolean;
  kickoff: boolean;
  score: boolean;
  finished: boolean;
}

export const DEFAULT_MATCH_ALERT_PREFS: MatchAlertPreferences = {
  enabled: true,
  kickoff: true,
  score: true,
  finished: true,
};

export function normalizeMatchAlertPrefs(raw: unknown): MatchAlertPreferences {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_MATCH_ALERT_PREFS };
  const obj = raw as Record<string, unknown>;
  return {
    enabled: typeof obj.enabled === "boolean" ? obj.enabled : DEFAULT_MATCH_ALERT_PREFS.enabled,
    kickoff: typeof obj.kickoff === "boolean" ? obj.kickoff : DEFAULT_MATCH_ALERT_PREFS.kickoff,
    score: typeof obj.score === "boolean" ? obj.score : DEFAULT_MATCH_ALERT_PREFS.score,
    finished: typeof obj.finished === "boolean" ? obj.finished : DEFAULT_MATCH_ALERT_PREFS.finished,
  };
}

export interface FixtureSnapshot {
  status: string;
  homeScore: number | null;
  awayScore: number | null;
}

export interface TrackedFixtureEntry {
  fixture: LiveFixtureLike;
  homeTeam: string;
  awayTeam: string;
  league: string;
  source: MatchAlertSource;
}

function fmtScore(home: number | null, away: number | null): string {
  const h = typeof home === "number" ? home : 0;
  const a = typeof away === "number" ? away : 0;
  return `${h} - ${a}`;
}

function fmtGoalScore(
  home: number | null,
  away: number | null,
  scorerSide: "home" | "away" | "both" | null
): string {
  const h = typeof home === "number" ? home : 0;
  const a = typeof away === "number" ? away : 0;
  if (scorerSide === "home") return `[${h}] - ${a}`;
  if (scorerSide === "away") return `${h} - [${a}]`;
  if (scorerSide === "both") return `[${h}] - [${a}]`;
  return `${h} - ${a}`;
}

/**
 * Links both Local Baseline and 555mix scanned rows against the current live
 * fixture feed and deduplicates by fixture ID so a match present in both lists
 * produces a single alert tagged `"both"`.
 */
export function buildTrackedFixturesMap(params: {
  localRows: ScannedFixtureLike[];
  mix555Rows: ScannedFixtureLike[];
  localRegistry: ScannedLeagueLike[];
  mix555Registry: ScannedLeagueLike[];
  fixtures: LiveFixtureLike[];
  leagues: LiveLeagueLike[];
}): Map<string, TrackedFixtureEntry> {
  const tracked = new Map<string, TrackedFixtureEntry>();
  const { localRows, mix555Rows, localRegistry, mix555Registry, fixtures, leagues } = params;
  if (!Array.isArray(fixtures) || fixtures.length === 0) return tracked;

  const addMatches = (
    rows: ScannedFixtureLike[],
    registry: ScannedLeagueLike[],
    source: "local" | "mix555",
    companions?: ScannedFixtureLike[]
  ) => {
    if (!Array.isArray(rows) || rows.length === 0) return;
    const result = linkScannedFixtures({
      rows,
      registry,
      fixtures,
      leagues,
      companions,
    });
    for (const [rowIndex, hit] of result.hits.entries()) {
      const fixture = hit?.fixture;
      if (!fixture?.id) continue;
      const row = rows[rowIndex];
      const existing = tracked.get(fixture.id);
      if (existing) {
        if (existing.source !== source) {
          existing.source = "both";
        }
        // Prefer readable scanned names when available.
        if (!existing.homeTeam && row?.homeTeam) existing.homeTeam = row.homeTeam;
        if (!existing.awayTeam && row?.awayTeam) existing.awayTeam = row.awayTeam;
        if (!existing.league && row?.league) existing.league = row.league;
        existing.fixture = fixture;
        continue;
      }
      tracked.set(fixture.id, {
        fixture,
        homeTeam: String(row?.homeTeam || fixture.home?.name || "—").trim(),
        awayTeam: String(row?.awayTeam || fixture.away?.name || "—").trim(),
        league: String(row?.league || "").trim(),
        source,
      });
    }
  };

  addMatches(localRows, [...localRegistry, ...mix555Registry], "local", mix555Rows);
  addMatches(mix555Rows, [...mix555Registry, ...localRegistry], "mix555");
  return tracked;
}

/**
 * Compares the previous fixture snapshot map against the newly polled tracked
 * fixtures and emits Kick-off, Goal/Score change, and Finished alerts.
 *
 * Newly discovered fixtures are seeded silently so refreshing the app or
 * scanning an already-in-progress sheet never spams old events.
 */
export function detectMatchEventAlerts(params: {
  prevSnapshots: Map<string, FixtureSnapshot>;
  tracked: Map<string, TrackedFixtureEntry>;
  seenIds: ReadonlySet<string>;
  seedOnly?: boolean;
  now?: number;
}): {
  alerts: MatchNoticeItem[];
  nextSnapshots: Map<string, FixtureSnapshot>;
} {
  const { prevSnapshots, tracked, seenIds, seedOnly = false, now = Date.now() } = params;
  const nextSnapshots = new Map<string, FixtureSnapshot>();
  const alerts: MatchNoticeItem[] = [];

  for (const [fixtureId, entry] of tracked.entries()) {
    const f = entry.fixture;
    const status = String(f.status || "").toLowerCase();
    const homeScore = typeof f.home?.score === "number" ? f.home.score : null;
    const awayScore = typeof f.away?.score === "number" ? f.away.score : null;

    nextSnapshots.set(fixtureId, { status, homeScore, awayScore });

    if (seedOnly) continue;
    const prev = prevSnapshots.get(fixtureId);
    if (!prev) continue; // First time seeing this fixture; seed silently.

    const minute = typeof f.minute === "number" ? f.minute : null;

    // 1. Kick-off (transitioned into live from upcoming/other non-finished state)
    if (prev.status !== "live" && prev.status !== "finished" && status === "live") {
      const id = `match:${fixtureId}:kickoff`;
      if (!seenIds.has(id)) {
        alerts.push({
          id,
          fixtureId,
          homeTeam: entry.homeTeam,
          awayTeam: entry.awayTeam,
          league: entry.league,
          kind: "kickoff",
          source: entry.source,
          from: "",
          to: fmtScore(homeScore, awayScore),
          scorerSide: null,
          minute,
          at: now,
          read: false,
        });
      }
    }

    // 2. Goal / score change (while live or right at whistle before status flips)
    const prevHome = prev.homeScore;
    const prevAway = prev.awayScore;
    const hasCurrScore = homeScore !== null && awayScore !== null;
    const scoreChanged =
      hasCurrScore &&
      ((prevHome !== null && prevAway !== null && (homeScore !== prevHome || awayScore !== prevAway)) ||
        (prevHome === null && prevAway === null && prev.status === "live" && (homeScore > 0 || awayScore > 0)));

    if (scoreChanged && homeScore !== null && awayScore !== null) {
      const baseHome = prevHome ?? 0;
      const baseAway = prevAway ?? 0;
      const homeDiff = homeScore - baseHome;
      const awayDiff = awayScore - baseAway;
      const scorerSide: "home" | "away" | "both" | null =
        homeDiff > 0 && awayDiff > 0
          ? "both"
          : homeDiff > 0
          ? "home"
          : awayDiff > 0
          ? "away"
          : null;
      const fromText = fmtScore(baseHome, baseAway);
      const toText = fmtGoalScore(homeScore, awayScore, scorerSide);
      const id = `match:${fixtureId}:score:${fromText}->${toText}`;
      if (!seenIds.has(id)) {
        alerts.push({
          id,
          fixtureId,
          homeTeam: entry.homeTeam,
          awayTeam: entry.awayTeam,
          league: entry.league,
          kind: "score",
          source: entry.source,
          from: fromText,
          to: toText,
          scorerSide,
          minute,
          at: now,
          read: false,
        });
      }
    }

    // 3. Full-Time / Finished
    if (prev.status !== "finished" && status === "finished") {
      const finalScore = hasCurrScore ? fmtScore(homeScore, awayScore) : fmtScore(prevHome, prevAway);
      const id = `match:${fixtureId}:finished:${finalScore}`;
      if (!seenIds.has(id)) {
        alerts.push({
          id,
          fixtureId,
          homeTeam: entry.homeTeam,
          awayTeam: entry.awayTeam,
          league: entry.league,
          kind: "finished",
          source: entry.source,
          from: "",
          to: finalScore,
          scorerSide: null,
          minute: null,
          at: now,
          read: false,
        });
      }
    }
  }

  return { alerts, nextSnapshots };
}

export function formatMatchAlertSource(source: MatchAlertSource, language: "mm" | "en"): string {
  if (source === "both") return language === "mm" ? "Local + 555mix" : "Local + 555mix";
  if (source === "mix555") return "555mix";
  return language === "mm" ? "Local" : "Local";
}
