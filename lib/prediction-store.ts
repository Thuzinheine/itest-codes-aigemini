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

/**
 * Saves an auto-generated pre-kickoff snapshot, updating the existing row if
 * an unscored snapshot with the same matchKey and modelVersion already exists.
 */
export function upsertAutoSnapshot(snapshot: PredictionSnapshot): {
  row: EvaluatedPrediction;
  updated: boolean;
} {
  const rows = readAll();
  const idx = rows.findIndex(
    (r) => !r.actual && r.matchKey === snapshot.matchKey && r.modelVersion === snapshot.modelVersion
  );
  if (idx >= 0) {
    const updatedRow: EvaluatedPrediction = {
      ...rows[idx],
      ...snapshot,
      id: rows[idx].id,
      createdAt: rows[idx].createdAt,
    };
    rows[idx] = updatedRow;
    writeAll(rows);
    return { row: updatedRow, updated: true };
  }
  const row: EvaluatedPrediction = { ...snapshot };
  rows.push(row);
  writeAll(rows);
  return { row, updated: false };
}

export function recordActualResultsBatch(
  updates: Array<{ snapshotId: string; actual: ActualResult }>
): number {
  if (updates.length === 0) return 0;
  const rows = readAll();
  const map = new Map(updates.map((u) => [u.snapshotId, u.actual]));
  let applied = 0;
  for (let i = 0; i < rows.length; i++) {
    const next = map.get(rows[i].id);
    if (!next || rows[i].actual) continue;
    rows[i] = { ...rows[i], actual: next };
    applied++;
  }
  if (applied > 0) writeAll(rows);
  return applied;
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
