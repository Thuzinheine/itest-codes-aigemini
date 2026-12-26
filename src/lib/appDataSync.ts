/**
 * Cross-device mirror for the state that used to be trapped in one browser's
 * localStorage.
 *
 * Scanning a sheet on the desktop and then opening the same Gmail account on a
 * phone showed an empty Scan tab, and a theme or language change had to be
 * redone on every device. Everything worth carrying is therefore stored under
 * `users/{uid}/app_data/{slot}` — the same per-user tree the notice sync
 * already uses, so the existing owner-only rules cover it.
 *
 * Each document is a small envelope so a later schema change can be recognised
 * instead of silently misread:
 *
 *   { ownerId, version, payload: <json string>, savedAtMs, createdAt, updatedAt }
 *
 * `payload` is a JSON string rather than a map because the value is the exact
 * blob that would otherwise live in localStorage; keeping it opaque means a new
 * setting needs no rules change and no field-by-field mirroring. A key mapped to
 * `null` means "remove this key" — that is how a cleared baseline travels.
 */
import {
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import { app } from "./googleSheetsAuth";

const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export const APP_DATA_VERSION = 1;

/** Names of the mirrored slots. One Firestore document each. */
export type AppDataSlot = "scan" | "settings" | "prefs" | "history";

/** One slot's contents: storage key -> stringified value (or null to clear). */
export type AppDataSnapshot = Record<string, string | null>;

export interface AppDataPayload {
  payload: AppDataSnapshot;
  savedAtMs: number;
}

/** localStorage keys that belong to the "scan" slot. */
export const SCAN_KEYS = [
  "odds_local_scanned",
  "odds_local_baseline",
  "odds_online_scanned",
  "odds_online_baseline",
  "odds_mix555_scanned",
  "odds_mix555_baseline",
  "odds_saved_history_tables_v3",
] as const;

/** Rolling 555mix price history and the last comparison, kept in their own slot
 *  so the scan slot stays inside the per-document size limit. */
export const HISTORY_KEYS = ["odds_mix555_history", "odds_compare_result"] as const;

/** localStorage keys that belong to the "prefs" slot (state, not configuration). */
export const PREF_KEYS = [
  "odds_mix555_order",
  "odds_mix555_team_aliases_v1",
  "odds_mix555_team_aliases_updated_at_v1",
  "odds_mix555_first_seen_v1",
  "odds_dismissed_missing_teams",
  "odds_league_aliases",
  "odds_team_view_mode",
  "odds_sidebar_collapsed",
  "odds_local_team_aliases_v1",
  "odds_auto_diagnostics_v1",
] as const;

/** Settings that are safe to leave the device. Credentials are never included. */
export const SETTINGS_KEY = "odds_app_settings";

/**
 * Keys that must never leave the device even though they sit next to the
 * settings: they hold credentials or unlock material.
 */
const SECRET_KEY_PATTERNS = [/api_?key/i, /secret/i, /token/i, /unlock/i, /password/i];

export function isSecretKey(key: string): boolean {
  return SECRET_KEY_PATTERNS.some((pattern) => pattern.test(key));
}

function appDataDocPath(userId: string, slot: AppDataSlot): string {
  return `users/${userId}/app_data/${slot}`;
}

/** Read one slot. Returns null when it has never been written. */
export async function readAppData(userId: string, slot: AppDataSlot): Promise<AppDataPayload | null> {
  try {
    const snap = await getDoc(doc(db, appDataDocPath(userId, slot)));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    if (data.ownerId !== userId) return null;
    const raw = data.payload;
    if (typeof raw !== "string") return null;
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const payload: AppDataSnapshot = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (isSecretKey(key)) continue;
      payload[key] = typeof value === "string" ? value : null;
    }
    const savedAtMs = typeof data.savedAtMs === "number" ? data.savedAtMs : 0;
    return { payload, savedAtMs };
  } catch (error) {
    // A mirror that cannot be read must never stop the app from starting.
    console.warn("[app-data] read failed", slot, error);
    return null;
  }
}

/**
 * Write one slot. `isCreate` tells the writer whether the document already
 * exists: the rules require `createdAt` on the first write and forbid changing
 * it afterwards, and a merge write keeps the stored value when it is omitted.
 */
export async function writeAppData(
  userId: string,
  slot: AppDataSlot,
  payload: AppDataSnapshot,
  isCreate = false
): Promise<number> {
  const savedAtMs = Date.now();
  const body: Record<string, unknown> = {
    ownerId: userId,
    version: APP_DATA_VERSION,
    payload: JSON.stringify(payload),
    savedAtMs,
    updatedAt: serverTimestamp(),
  };
  if (isCreate) body.createdAt = serverTimestamp();
  try {
    await setDoc(doc(db, appDataDocPath(userId, slot)), body, { merge: true });
  } catch (error) {
    if (!isCreate) {
      console.warn("[app-data] write failed", slot, error);
      return 0;
    }
    // The document already existed, so the rules rejected the fresh
    // `createdAt`. Retry as a plain update instead of losing the change.
    const retry = { ...body };
    delete retry.createdAt;
    try {
      await setDoc(doc(db, appDataDocPath(userId, slot)), retry, { merge: true });
    } catch (retryError) {
      console.warn("[app-data] write failed", slot, retryError);
      return 0;
    }
  }
  return savedAtMs;
}

/** Live updates for one slot, so a second device sees a save without reloading. */
export function subscribeAppData(
  userId: string,
  slot: AppDataSlot,
  onUpdate: (value: AppDataPayload) => void
): () => void {
  return onSnapshot(
    doc(db, appDataDocPath(userId, slot)),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Record<string, unknown>;
      if (data.ownerId !== userId || typeof data.payload !== "string") return;
      try {
        const parsed = data.payload ? JSON.parse(data.payload) : null;
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
        const payload: AppDataSnapshot = {};
        for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
          if (isSecretKey(key)) continue;
          payload[key] = typeof value === "string" ? value : null;
        }
        onUpdate({
          payload,
          savedAtMs: typeof data.savedAtMs === "number" ? data.savedAtMs : 0,
        });
      } catch {
        // Ignore a malformed remote payload; the next save replaces it.
      }
    },
    (error) => console.warn("[app-data] subscribe failed", slot, error)
  );
}

/**
 * Firestore rejects a document over 1 MiB and the rules cap the payload at
 * 900k characters, so an unusually large roll of history is trimmed from the
 * least essential end instead of failing the whole save. The live scan rows are
 * never dropped.
 */
const DROP_ORDER = [
  "odds_saved_history_tables_v3",
  "odds_local_baseline",
  "odds_online_baseline",
  "odds_mix555_baseline",
  "odds_compare_result",
  "odds_mix555_history",
];

export function limitPayload(snapshot: AppDataSnapshot, maxChars = 850000): AppDataSnapshot {
  let json = JSON.stringify(snapshot);
  if (json.length <= maxChars) return snapshot;
  const trimmed: AppDataSnapshot = { ...snapshot };
  for (const key of DROP_ORDER) {
    if (json.length <= maxChars) break;
    if (!(key in trimmed)) continue;
    delete trimmed[key];
    json = JSON.stringify(trimmed);
  }
  return trimmed;
}

/**
 * Collect the named localStorage keys into a snapshot. A key that is not stored
 * becomes `null`, so clearing a baseline or a dismissed list on one device also
 * clears it on the others instead of being silently skipped.
 */
export function snapshotLocalKeys(keys: readonly string[]): AppDataSnapshot {
  const out: AppDataSnapshot = {};
  for (const key of keys) {
    if (isSecretKey(key)) continue;
    try {
      out[key] = localStorage.getItem(key);
    } catch {
      // Private mode or a quota error: skip the key, keep the rest.
    }
  }
  return out;
}

/** Apply a snapshot to localStorage; null removes the key. Returns keys written. */
export function restoreLocalKeys(snapshot: AppDataSnapshot): string[] {
  const written: string[] = [];
  for (const [key, value] of Object.entries(snapshot)) {
    if (isSecretKey(key)) continue;
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
      written.push(key);
    } catch {
      // Skip this key when the store is unavailable.
    }
  }
  return written;
}
