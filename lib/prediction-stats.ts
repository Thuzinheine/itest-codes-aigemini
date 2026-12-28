/**
 * Phase 2 — Stats-based prediction model (local Poisson).
 *
 * Inputs: team attack/defence strength (goals/xG style rates).
 * Output: score matrix, 1X2 probabilities, Over/Under probabilities.
 *
 * Source-agnostic: feed stats from football-data.org / API-Football / manual input.
 */

export type TeamStrength = {
  name: string;
  played: number;
  goalsFor: number;
  goalsAgainst: number;
  homePlayed?: number;
  homeGoalsFor?: number;
  homeGoalsAgainst?: number;
  awayPlayed?: number;
  awayGoalsFor?: number;
  awayGoalsAgainst?: number;
  /** optional xG override per match */
  xgForPerMatch?: number;
  xgAgainstPerMatch?: number;
};

export type MatchPredictionInput = {
  home: TeamStrength;
  away: TeamStrength;
  /** league average goals per team per match; default 1.35 */
  leagueAvgGoals?: number;
  /** max goals per side in matrix */
  maxGoals?: number;
  /** optional lineup/injury/form adjustment % applied directly to expected goals (e.g. -10 or +10) */
  homeAdjPct?: number;
  awayAdjPct?: number;
  /** set true when home/away stats are already home-only / away-only splits (avoids double-counting home adv) */
  statsAreSplit?: boolean;
};

export type ScoreMatrix = number[][]; // [homeGoals][awayGoals] probability

export type MatchPrediction = {
  homeExpectedGoals: number;
  awayExpectedGoals: number;
  scoreMatrix: ScoreMatrix;
  homeWinPct: number;
  drawPct: number;
  awayWinPct: number;
  over25Pct: number;
  under25Pct: number;
  over15Pct: number;
  under15Pct: number;
  over35Pct: number;
  under35Pct: number;
  topScores: Array<{ home: number; away: number; pct: number }>;
  source: "poisson";
};

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}
function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function safeRate(goals: number | undefined, played: number | undefined): number | null {
  if (typeof goals !== "number" || !Number.isFinite(goals)) return null;
  if (typeof played !== "number" || !Number.isFinite(played) || played <= 0) return null;
  return goals / played;
}

export function teamAttackStrength(team: TeamStrength, leagueAvgGoals: number, side: "home" | "away"): number {
  const xg = team.xgForPerMatch;
  if (typeof xg === "number" && Number.isFinite(xg) && xg > 0) return clamp(xg / leagueAvgGoals, 0.2, 3);
  const played = side === "home" ? (team.homePlayed ?? team.played) : (team.awayPlayed ?? team.played);
  const gf = side === "home" ? (team.homeGoalsFor ?? team.goalsFor) : (team.awayGoalsFor ?? team.goalsFor);
  const rate = safeRate(gf, played) ?? leagueAvgGoals;
  return clamp(rate / leagueAvgGoals, 0.2, 3);
}

export function teamDefenceStrength(team: TeamStrength, leagueAvgGoals: number, side: "home" | "away"): number {
  const played = side === "home" ? (team.homePlayed ?? team.played) : (team.awayPlayed ?? team.played);
  const ga = side === "home" ? (team.homeGoalsAgainst ?? team.goalsAgainst) : (team.awayGoalsAgainst ?? team.goalsAgainst);
  const rate = safeRate(ga, played) ?? leagueAvgGoals;
  return clamp(rate / leagueAvgGoals, 0.2, 3);
}

export function poissonProb(lambda: number, k: number): number {
  if (lambda < 0 || k < 0) return 0;
  // iterative to avoid large factorial overflow
  let p = Math.exp(-lambda);
  for (let i = 1; i <= k; i++) p *= lambda / i;
  return p;
}

export function expectedGoals(input: MatchPredictionInput): { home: number; away: number } {
  const leagueAvg = input.leagueAvgGoals && input.leagueAvgGoals > 0 ? input.leagueAvgGoals : 1.35;
  const homeAtt = teamAttackStrength(input.home, leagueAvg, "home");
  const homeDef = teamDefenceStrength(input.home, leagueAvg, "home");
  const awayAtt = teamAttackStrength(input.away, leagueAvg, "away");
  const awayDef = teamDefenceStrength(input.away, leagueAvg, "away");
  // Apply mild home advantage only when overall (non-split) stats are used, plus optional lineup/injury %.
  const hScale = clamp(1 + (Number(input.homeAdjPct) || 0) / 100, 0.4, 1.8);
  const aScale = clamp(1 + (Number(input.awayAdjPct) || 0) / 100, 0.4, 1.8);
  const homeAdv = input.statsAreSplit ? 1.0 : 1.1;
  const awayAdv = input.statsAreSplit ? 1.0 : 0.9;
  const home = clamp(leagueAvg * homeAtt * awayDef * homeAdv * hScale, 0.05, 5);
  const away = clamp(leagueAvg * awayAtt * homeDef * awayAdv * aScale, 0.05, 5);
  return { home, away };
}

export function buildScoreMatrix(homeLambda: number, awayLambda: number, maxGoals = 8): ScoreMatrix {
  const n = clamp(Math.floor(maxGoals), 4, 12);
  const matrix: ScoreMatrix = [];
  for (let h = 0; h <= n; h++) {
    const row: number[] = [];
    const ph = poissonProb(homeLambda, h);
    for (let a = 0; a <= n; a++) {
      row.push(ph * poissonProb(awayLambda, a));
    }
    matrix.push(row);
  }
  return matrix;
}

export function predictMatch(input: MatchPredictionInput): MatchPrediction {
  const maxGoals = input.maxGoals ?? 8;
  const { home: homeLambda, away: awayLambda } = expectedGoals(input);
  const scoreMatrix = buildScoreMatrix(homeLambda, awayLambda, maxGoals);

  let homeWin = 0;
  let draw = 0;
  let awayWin = 0;
  let over15 = 0;
  let over25 = 0;
  let over35 = 0;
  const scores: Array<{ home: number; away: number; pct: number }> = [];

  for (let h = 0; h < scoreMatrix.length; h++) {
    for (let a = 0; a < (scoreMatrix[h]?.length ?? 0); a++) {
      const p = scoreMatrix[h][a] ?? 0;
      if (h > a) homeWin += p;
      else if (h === a) draw += p;
      else awayWin += p;
      const total = h + a;
      if (total > 1.5) over15 += p;
      if (total > 2.5) over25 += p;
      if (total > 3.5) over35 += p;
      scores.push({ home: h, away: a, pct: p * 100 });
    }
  }

  const norm = homeWin + draw + awayWin;
  const n = norm > 0 ? norm : 1;
  scores.sort((x, y) => y.pct - x.pct);

  return {
    homeExpectedGoals: round2(homeLambda),
    awayExpectedGoals: round2(awayLambda),
    scoreMatrix,
    homeWinPct: round1((homeWin / n) * 100),
    drawPct: round1((draw / n) * 100),
    awayWinPct: round1((awayWin / n) * 100),
    over15Pct: round1(over15 * 100),
    under15Pct: round1((1 - over15) * 100),
    over25Pct: round1(over25 * 100),
    under25Pct: round1((1 - over25) * 100),
    over35Pct: round1(over35 * 100),
    under35Pct: round1((1 - over35) * 100),
    topScores: scores.slice(0, 6).map((s) => ({ ...s, pct: round1(s.pct) })),
    source: "poisson",
  };
}

export type ManualMatchStatsInput = {
  homeName: string;
  awayName: string;
  homePlayed: number;
  homeGoalsFor: number;
  homeGoalsAgainst: number;
  awayPlayed: number;
  awayGoalsFor: number;
  awayGoalsAgainst: number;
  leagueAvgGoals?: number;
  homeAdjPct?: number;
  awayAdjPct?: number;
  homeXgOverride?: number;
  awayXgOverride?: number;
};

export function predictFromManual(input: ManualMatchStatsInput): MatchPrediction {
  const hasHXg = typeof input.homeXgOverride === "number" && Number.isFinite(input.homeXgOverride) && input.homeXgOverride > 0;
  const hasAXg = typeof input.awayXgOverride === "number" && Number.isFinite(input.awayXgOverride) && input.awayXgOverride > 0;
  return predictMatch({
    home: {
      name: input.homeName,
      played: input.homePlayed,
      goalsFor: input.homeGoalsFor,
      goalsAgainst: input.homeGoalsAgainst,
      xgForPerMatch: hasHXg ? input.homeXgOverride : undefined,
    },
    away: {
      name: input.awayName,
      played: input.awayPlayed,
      goalsFor: input.awayGoalsFor,
      goalsAgainst: input.awayGoalsAgainst,
      xgForPerMatch: hasAXg ? input.awayXgOverride : undefined,
    },
    leagueAvgGoals: input.leagueAvgGoals,
    homeAdjPct: input.homeAdjPct,
    awayAdjPct: input.awayAdjPct,
  });
}

export function formatPredictionLine(p: MatchPrediction): string {
  return `1X2 ${p.homeWinPct}/${p.drawPct}/${p.awayWinPct}% · xG ${p.homeExpectedGoals}-${p.awayExpectedGoals} · O/U2.5 ${p.over25Pct}/${p.under25Pct}%`;
}
