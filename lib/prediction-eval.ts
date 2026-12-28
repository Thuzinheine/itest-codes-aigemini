/**
 * Phase 3 — prediction evaluation/calibration.
 * Stores pre-kickoff snapshots and actual results, computes Brier/log loss/calibration.
 */

export type ModelVersion =
  | "v1-market-implied"
  | "v2-poisson-auto"
  | "v2-poisson-manual"
  | string;

export type ProbTriplet = { home: number; draw: number; away: number }; // 0-100

export type PredictionSnapshot = {
  id: string;
  createdAt: number;
  kickoffAt?: number | null;
  matchKey: string; // stable key (league|home|away|date)
  league?: string;
  homeTeam: string;
  awayTeam: string;
  homeTeamEn?: string;
  awayTeamEn?: string;
  modelVersion: ModelVersion;
  source: "market" | "poisson" | "manual" | string;
  probs: ProbTriplet; // normalized %
  expectedGoals?: { home: number; away: number };
  notes?: string;
};

export type ActualResult = {
  homeGoals: number;
  awayGoals: number;
  recordedAt: number;
  autoSource?: "livescores" | "manual";
};

export type EvaluatedPrediction = PredictionSnapshot & {
  actual?: ActualResult;
};

export type Outcome = "home" | "draw" | "away";

export function normalizeTriplet(p: ProbTriplet): ProbTriplet {
  const h = Math.max(0, Number(p.home) || 0);
  const d = Math.max(0, Number(p.draw) || 0);
  const a = Math.max(0, Number(p.away) || 0);
  const s = h + d + a;
  if (s <= 0) return { home: 33.33, draw: 33.33, away: 33.34 };
  return { home: (h / s) * 100, draw: (d / s) * 100, away: (a / s) * 100 };
}

export function outcomeFromScore(homeGoals: number, awayGoals: number): Outcome {
  if (homeGoals > awayGoals) return "home";
  if (homeGoals < awayGoals) return "away";
  return "draw";
}

export function outcomeVector(o: Outcome): ProbTriplet {
  return { home: o === "home" ? 1 : 0, draw: o === "draw" ? 1 : 0, away: o === "away" ? 1 : 0 };
}

export function brierScore(probsPct: ProbTriplet, actual: Outcome): number {
  const p = normalizeTriplet(probsPct);
  const y = outcomeVector(actual);
  const dh = p.home / 100 - y.home;
  const dd = p.draw / 100 - y.draw;
  const da = p.away / 100 - y.away;
  return (dh * dh + dd * dd + da * da) / 3; // 0 best, 2/3 worst for 3-class
}

export function logLoss(probsPct: ProbTriplet, actual: Outcome, eps = 1e-6): number {
  const p = normalizeTriplet(probsPct);
  const ph = Math.min(1 - eps, Math.max(eps, p.home / 100));
  const pd = Math.min(1 - eps, Math.max(eps, p.draw / 100));
  const pa = Math.min(1 - eps, Math.max(eps, p.away / 100));
  if (actual === "home") return -Math.log(ph);
  if (actual === "draw") return -Math.log(pd);
  return -Math.log(pa);
}

export type CalibrationBin = {
  binStart: number; // 0-1
  binEnd: number;
  count: number;
  avgPredicted: number; // 0-1
  avgActual: number; // 0-1
};

export function calibrationBins(
  rows: Array<{ predicted: number; actual: 0 | 1 }>,
  binCount = 10,
): CalibrationBin[] {
  const bins: CalibrationBin[] = [];
  for (let i = 0; i < binCount; i++) {
    const start = i / binCount;
    const end = (i + 1) / binCount;
    const inBin = rows.filter((r) => (i === binCount - 1 ? r.predicted >= start && r.predicted <= end : r.predicted >= start && r.predicted < end));
    const count = inBin.length;
    const avgPredicted = count ? inBin.reduce((s, r) => s + r.predicted, 0) / count : 0;
    const avgActual = count ? inBin.reduce((s, r) => s + r.actual, 0) / count : 0;
    bins.push({ binStart: start, binEnd: end, count, avgPredicted, avgActual });
  }
  return bins;
}

export type EvalSummary = {
  count: number;
  brierAvg: number | null;
  logLossAvg: number | null;
  hitRatePct: number | null;
  byModel: Record<string, { count: number; brierAvg: number; logLossAvg: number; hitRatePct: number }>;
  homeWinBins: CalibrationBin[];
};

function topOutcome(p: ProbTriplet): Outcome {
  if (p.home >= p.draw && p.home >= p.away) return "home";
  if (p.away >= p.draw && p.away >= p.home) return "away";
  return "draw";
}

export function evaluatePredictions(items: EvaluatedPrediction[]): EvalSummary {
  const scored = items.filter((x) => x.actual && x.probs);
  const byModel: EvalSummary["byModel"] = {};
  const modelHits: Record<string, number> = {};
  const homeRows: Array<{ predicted: number; actual: 0 | 1 }> = [];
  let brierSum = 0;
  let logSum = 0;
  let hitSum = 0;

  for (const item of scored) {
    const actual = outcomeFromScore(item.actual!.homeGoals, item.actual!.awayGoals);
    const b = brierScore(item.probs, actual);
    const l = logLoss(item.probs, actual);
    const p = normalizeTriplet(item.probs);
    const hit = topOutcome(p) === actual ? 1 : 0;
    brierSum += b;
    logSum += l;
    hitSum += hit;
    const key = item.modelVersion || "unknown";
    if (!byModel[key]) {
      byModel[key] = { count: 0, brierAvg: 0, logLossAvg: 0, hitRatePct: 0 };
      modelHits[key] = 0;
    }
    byModel[key].count += 1;
    byModel[key].brierAvg += b;
    byModel[key].logLossAvg += l;
    modelHits[key] += hit;

    homeRows.push({ predicted: p.home / 100, actual: actual === "home" ? 1 : 0 });
  }

  for (const k of Object.keys(byModel)) {
    const m = byModel[k];
    m.brierAvg = m.count ? +(m.brierAvg / m.count).toFixed(4) : 0;
    m.logLossAvg = m.count ? +(m.logLossAvg / m.count).toFixed(4) : 0;
    m.hitRatePct = m.count ? Math.round(((modelHits[k] || 0) / m.count) * 1000) / 10 : 0;
  }

  const count = scored.length;
  return {
    count,
    brierAvg: count ? +(brierSum / count).toFixed(4) : null,
    logLossAvg: count ? +(logSum / count).toFixed(4) : null,
    hitRatePct: count ? Math.round((hitSum / count) * 1000) / 10 : null,
    byModel,
    homeWinBins: calibrationBins(homeRows, 10),
  };
}

export function makePredictionId(): string {
  return `pred_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function makeMatchKey(league: string | undefined, home: string, away: string, kickoffAt?: number | null): string {
  const day = kickoffAt ? new Date(kickoffAt).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
  return `${String(league || "").trim().toLowerCase()}|${home.trim().toLowerCase()}|${away.trim().toLowerCase()}|${day}`;
}
