import type { ActualResult, EvaluatedPrediction, PredictionSnapshot } from "./prediction-eval";

const KEY = "odds_prediction_snapshots_v1";
const MAX = 2000;

function readAll(): EvaluatedPrediction[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as EvaluatedPrediction[]) : [];
  } catch {
    return [];
  }
}

function writeAll(rows: EvaluatedPrediction[]) {
  localStorage.setItem(KEY, JSON.stringify(rows.slice(-MAX)));
}

export function listPredictionSnapshots(): EvaluatedPrediction[] {
  return readAll().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function savePredictionSnapshot(snapshot: PredictionSnapshot): EvaluatedPrediction {
  const rows = readAll();
  const row: EvaluatedPrediction = { ...snapshot };
  rows.push(row);
  writeAll(rows);
  return row;
}

export function recordActualResult(id: string, actual: ActualResult): EvaluatedPrediction | null {
  const rows = readAll();
  const idx = rows.findIndex((r) => r.id === id);
  if (idx < 0) return null;
  rows[idx] = { ...rows[idx], actual };
  writeAll(rows);
  return rows[idx];
}

export function upsertPredictionSnapshot(snapshot: PredictionSnapshot): EvaluatedPrediction {
  const rows = readAll();
  const idx = rows.findIndex((r) => r.id === snapshot.id);
  const row: EvaluatedPrediction = { ...(idx >= 0 ? rows[idx] : {}), ...snapshot };
  if (idx >= 0) rows[idx] = row;
  else rows.push(row);
  writeAll(rows);
  return row;
}

export function deletePredictionSnapshot(id: string): EvaluatedPrediction[] {
  const rows = readAll().filter((r) => r.id !== id);
  writeAll(rows);
  return rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function clearPredictionSnapshots() {
  localStorage.removeItem(KEY);
}

export function exportPredictionSnapshots(): string {
  return JSON.stringify(readAll(), null, 2);
}
