/**
 * Pure matching helper that links unscored Prediction snapshots to finished
 * (FT) fixtures from `/api/live-scores` (LiveScore + Flashscore merged feed).
 *
 * Checks both English and Burmese team labels using exact, skeleton, and
 * fuzzy similarity so timezone/spelling differences do not miss real matches.
 */

import type { LiveMatch, LiveScoresPayload } from "./livescores";
import { comparisonSkeleton, myanmarSimilarity, normalizeMyanmarText } from "./myanmar-ocr-fix";
import type { ActualResult, EvaluatedPrediction } from "./prediction-eval";

export interface AutoSyncMatch {
  snapshotId: string;
  fixtureId: string;
  homeTeam: string;
  awayTeam: string;
  actual: ActualResult;
  confidence: number;
}

const TEAM_STOP_WORDS = new Set([
  "fc",
  "cf",
  "sc",
  "ac",
  "afc",
  "bc",
  "ssc",
  "as",
  "sv",
  "fk",
  "sk",
  "nk",
  "cd",
  "ud",
  "rc",
  "sd",
  "ca",
  "rb",
  "tsv",
  "vfb",
  "vfl",
  "the",
  "club",
  "united",
  "utd",
  "city",
  "town",
  "athletic",
  "albion",
  "rovers",
  "wanderers",
]);

function normalizeClubTokens(raw: string): string {
  const cleaned = normalizeMyanmarText(raw)
    .toLowerCase()
    .replace(/['’.]/g, "")
    .replace(/[^a-z0-9\u1000-\u109f]+/g, " ")
    .trim();
  if (!cleaned) return "";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  const filtered = parts.filter((p) => !TEAM_STOP_WORDS.has(p));
  return (filtered.length > 0 ? filtered : parts).join(" ");
}

function clubNameScore(candidateRaw: string, targetRaw: string): number {
  const a = normalizeMyanmarText(candidateRaw).toLowerCase();
  const b = normalizeMyanmarText(targetRaw).toLowerCase();
  if (!a || !b) return 0;
  if (a === b) return 1;

  const ta = normalizeClubTokens(a);
  const tb = normalizeClubTokens(b);
  if (ta && tb && ta === tb) return 0.98;
  if (ta && tb && (ta.includes(tb) || tb.includes(ta)) && Math.min(ta.length, tb.length) >= 4) {
    return 0.9;
  }

  const sa = comparisonSkeleton(a);
  const sb = comparisonSkeleton(b);
  if (sa.length >= 3 && sa === sb) return 0.95;

  const baseSim = myanmarSimilarity(a, b);
  const tokenSim = ta && tb ? myanmarSimilarity(ta, tb) : 0;
  return Math.max(baseSim, tokenSim);
}

function bestSideScore(candidates: Array<string | undefined>, target: string): number {
  let best = 0;
  for (const c of candidates) {
    if (!c || !c.trim()) continue;
    const score = clubNameScore(c, target);
    if (score > best) best = score;
    if (best >= 1) break;
  }
  return best;
}

/**
 * Collect unique YYYY-MM-DD dates to query LiveScores for unscored snapshots.
 * Queries the snapshot's UTC date plus -1/+1 day to handle Myanmar (UTC+6:30)
 * vs UTC kickoff date rollovers cleanly.
 */
export function datesNeededForSnapshots(
  snapshots: EvaluatedPrediction[],
  maxDates = 5,
  nowMs = Date.now()
): string[] {
  const set = new Set<string>();
  const addWithNeighbors = (ts: number) => {
    for (const offsetDays of [-1, 0, 1]) {
      const d = new Date(ts + offsetDays * 86_400_000);
      if (d.getTime() > nowMs + 86_400_000) continue;
      set.add(d.toISOString().slice(0, 10));
    }
  };

  const pending = snapshots.filter((s) => !s.actual);
  if (pending.length === 0) return [];

  for (const snap of pending) {
    const refTs = snap.kickoffAt ?? snap.createdAt ?? nowMs;
    addWithNeighbors(refTs);
  }
  // Always include today so freshly finished games sync immediately.
  set.add(new Date(nowMs).toISOString().slice(0, 10));

  return Array.from(set).sort().reverse().slice(0, maxDates);
}

/**
 * Matches unscored snapshots against finished matches across one or more
 * LiveScores payloads. Strictly requires both Home and Away sides to match
 * strongly (>= 0.78 each, combined avg >= 0.84) in the same Home/Away order.
 */
export function matchSnapshotsToFinishedFixtures(
  snapshots: EvaluatedPrediction[],
  payloads: LiveScoresPayload[],
  nowMs = Date.now()
): AutoSyncMatch[] {
  const finishedFixtures: LiveMatch[] = [];
  const seenFixture = new Set<string>();

  for (const payload of payloads) {
    for (const m of payload.matches || []) {
      if (m.status !== "finished") continue;
      if (typeof m.home?.score !== "number" || typeof m.away?.score !== "number") continue;
      if (!Number.isFinite(m.home.score) || !Number.isFinite(m.away.score)) continue;
      const key = `${m.id}|${m.home.name}|${m.away.name}`;
      if (seenFixture.has(key)) continue;
      seenFixture.add(key);
      finishedFixtures.push(m);
    }
  }

  if (finishedFixtures.length === 0) return [];

  const matches: AutoSyncMatch[] = [];
  for (const snap of snapshots) {
    if (snap.actual) continue;

    const homeCandidates = [snap.homeTeamEn, snap.homeTeam];
    const awayCandidates = [snap.awayTeamEn, snap.awayTeam];

    let bestFixture: LiveMatch | null = null;
    let bestConfidence = 0;

    for (const fx of finishedFixtures) {
      const hScore = bestSideScore(homeCandidates, fx.home.name);
      if (hScore < 0.78) continue;
      const aScore = bestSideScore(awayCandidates, fx.away.name);
      if (aScore < 0.78) continue;
      const avg = (hScore + aScore) / 2;
      if (avg < 0.84) continue;

      if (avg > bestConfidence) {
        bestConfidence = avg;
        bestFixture = fx;
      }
    }

    if (bestFixture) {
      matches.push({
        snapshotId: snap.id,
        fixtureId: bestFixture.id,
        homeTeam: snap.homeTeam,
        awayTeam: snap.awayTeam,
        confidence: Math.round(bestConfidence * 100) / 100,
        actual: {
          homeGoals: Math.max(0, Math.floor(bestFixture.home.score!)),
          awayGoals: Math.max(0, Math.floor(bestFixture.away.score!)),
          recordedAt: nowMs,
          autoSource: "livescores",
        },
      });
    }
  }

  return matches;
}
