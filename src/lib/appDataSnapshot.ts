/**
 * Pure helpers for deciding whether a local app-data snapshot is newer than
 * the cloud copy. Kept separate from `appDataSync.ts` so the rules can be unit
 * tested without pulling in the Firebase SDK.
 */

export type AppDataSnapshotRecord = Record<string, string | null>;

/**
 * Stable comparison key for a snapshot. A missing key and an explicit `null`
 * mean the same thing ("no value"), so they compare equal.
 */
export function snapshotContentKey(snapshot: AppDataSnapshotRecord): string {
  return JSON.stringify(
    Object.keys(snapshot)
      .sort()
      .filter((key) => snapshot[key] !== null && snapshot[key] !== undefined)
      .map((key) => [key, snapshot[key]])
  );
}

/**
 * True when the local copy has been changed more recently than the remote
 * document and actually differs from it. A reload must keep such local edits
 * (for example a row deleted a moment before refreshing) instead of restoring
 * the stale cloud snapshot.
 */
export function localSnapshotSupersedesRemote(
  localSnapshot: AppDataSnapshotRecord,
  remoteSnapshot: AppDataSnapshotRecord,
  localChangedAt: number,
  remoteSavedAtMs: number
): boolean {
  if (!Number.isFinite(localChangedAt) || localChangedAt <= 0) return false;
  const remoteAt = Number.isFinite(remoteSavedAtMs) ? remoteSavedAtMs : 0;
  if (localChangedAt <= remoteAt) return false;
  return snapshotContentKey(localSnapshot) !== snapshotContentKey(remoteSnapshot);
}

/** localStorage key holding per-slot "last changed on this device" timestamps. */
export const APP_DATA_LOCAL_STAMP_KEY = "odds_appdata_local_stamp_v1";

export function readAppDataLocalStamps(): Record<string, number> {
  try {
    const raw = localStorage.getItem(APP_DATA_LOCAL_STAMP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [slot, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === "number" && Number.isFinite(value) && value > 0) out[slot] = value;
    }
    return out;
  } catch {
    return {};
  }
}

export function getAppDataLocalStamp(slot: string): number {
  return readAppDataLocalStamps()[slot] ?? 0;
}

export function markAppDataLocalChanged(slot: string, at = Date.now()): void {
  try {
    const stamps = readAppDataLocalStamps();
    stamps[slot] = at;
    localStorage.setItem(APP_DATA_LOCAL_STAMP_KEY, JSON.stringify(stamps));
  } catch {
    // Storage may be unavailable (private mode); sync still works, only the
    // fast-refresh guard is skipped.
  }
}
