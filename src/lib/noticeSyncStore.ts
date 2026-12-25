import {
  collection,
  doc,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  getDoc,
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import { app } from "./googleSheetsAuth";
import {
  handleFirestoreError,
  OperationType,
} from "./teamOverridesStore";
import type { Mix555NoticeItem } from "../../lib/mix555";
import {
  isMatchNoticeItem,
  type MatchAlertPreferences,
  type MatchNoticeItem,
  type UnifiedNoticeItem,
} from "./matchAlerts";
import type { NoticeFilter } from "../components/Mix555NoticePanel";

const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export const MAX_SYNCED_NOTICES = 100;
const NOTICE_APP_STATE_DOC_ID = "notices";

export interface NoticeAppState {
  readAtMs: number;
  clearedAtMs: number;
  oddsEnabled: boolean;
  matchEnabled: boolean;
  matchKickoff: boolean;
  matchScore: boolean;
  matchFinished: boolean;
  filter: NoticeFilter;
}

/**
 * Produces a deterministic, Firestore-safe document ID (`^[a-zA-Z0-9_\-]+$`,
 * 19 chars) so Desktop and Phone detecting the same odds move or goal write
 * to the exact same document instead of creating duplicates.
 */
export function buildSafeNoticeDocId(rawId: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < rawId.length; i++) {
    const c = rawId.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i * 31;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, "0");
  const p2 = (h2 >>> 0).toString(16).padStart(8, "0");
  return `n_${p1}_${p2}`;
}

function clampStr(value: unknown, maxLen: number): string {
  return String(value ?? "").trim().slice(0, maxLen);
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.max(min, Math.min(max, n));
}

function noticesCollectionPath(userId: string): string {
  return `users/${userId}/notices`;
}

function noticeAppStateDocPath(userId: string): string {
  return `users/${userId}/app_state/${NOTICE_APP_STATE_DOC_ID}`;
}

function docToNoticeItem(data: Record<string, unknown>, readAtMs: number): UnifiedNoticeItem | null {
  const category = data.category;
  const kind = String(data.kind || "");
  const rawId = String(data.rawId || "").trim();
  const targetId = String(data.targetId || "").trim();
  const atMs = clampInt(data.atMs, 0, 9999999999999, 0);
  if (!rawId || !targetId || atMs <= 0) return null;

  const isRead = Boolean(data.read) || (readAtMs > 0 && atMs <= readAtMs);

  if (category === "match" || kind === "kickoff" || kind === "score" || kind === "finished") {
    const validKind = kind === "kickoff" || kind === "score" || kind === "finished" ? kind : "score";
    const sourceRaw = String(data.source || "mix555");
    const source = sourceRaw === "local" || sourceRaw === "both" ? sourceRaw : "mix555";
    const scorerRaw = String(data.scorerSide || "");
    const scorerSide =
      scorerRaw === "home" || scorerRaw === "away" || scorerRaw === "both" ? scorerRaw : null;
    const minuteNum = typeof data.minute === "number" && data.minute >= 0 ? Math.round(data.minute) : null;
    const item: MatchNoticeItem = {
      id: rawId,
      fixtureId: targetId,
      homeTeam: String(data.homeTeam || "—"),
      awayTeam: String(data.awayTeam || "—"),
      league: String(data.league || ""),
      kind: validKind,
      source,
      from: String(data.from || ""),
      to: String(data.to || ""),
      scorerSide,
      minute: minuteNum,
      at: atMs,
      read: isRead,
    };
    return item;
  }

  const validOddsKind = kind === "body" || kind === "goal" || kind === "side" ? kind : "body";
  const dirRaw = String(data.direction || "flat");
  const direction = dirRaw === "up" || dirRaw === "down" ? dirRaw : "flat";
  const item: Mix555NoticeItem = {
    id: rawId,
    matchId: targetId,
    homeTeam: String(data.homeTeam || "—"),
    awayTeam: String(data.awayTeam || "—"),
    league: String(data.league || ""),
    kind: validOddsKind,
    from: String(data.from || ""),
    to: String(data.to || ""),
    at: atMs,
    direction,
    read: isRead,
  };
  return item;
}

function noticeItemToPayload(userId: string, item: UnifiedNoticeItem) {
  const isMatch = isMatchNoticeItem(item);
  return {
    ownerId: userId,
    rawId: clampStr(item.id, 240) || "notice",
    category: isMatch ? "match" : "odds",
    kind: item.kind,
    targetId: clampStr(isMatch ? item.fixtureId : item.matchId, 160) || "unknown",
    homeTeam: clampStr(item.homeTeam, 120),
    awayTeam: clampStr(item.awayTeam, 120),
    league: clampStr(item.league, 120),
    source: isMatch ? item.source : "mix555",
    from: clampStr(item.from, 64),
    to: clampStr(item.to, 64),
    direction: isMatch ? (item.kind === "finished" ? "flat" : "up") : item.direction,
    scorerSide: isMatch && item.scorerSide ? item.scorerSide : "",
    minute: isMatch && typeof item.minute === "number" ? clampInt(item.minute, 0, 240, -1) : -1,
    atMs: clampInt(item.at, 0, 9999999999999, Date.now()),
    read: Boolean(item.read),
  };
}

export function subscribeSyncedNotices(
  userId: string,
  onUpdate: (items: { mix555: Mix555NoticeItem[]; match: MatchNoticeItem[] }) => void,
  onError?: (err: unknown) => void
): () => void {
  const colPath = noticesCollectionPath(userId);
  const q = query(
    collection(db, colPath),
    where("ownerId", "==", userId),
    limit(MAX_SYNCED_NOTICES)
  );
  return onSnapshot(
    q,
    (snap) => {
      const mix555: Mix555NoticeItem[] = [];
      const match: MatchNoticeItem[] = [];
      for (const docSnap of snap.docs) {
        const parsed = docToNoticeItem(docSnap.data() as Record<string, unknown>, 0);
        if (!parsed) continue;
        if (isMatchNoticeItem(parsed)) {
          match.push(parsed);
        } else {
          mix555.push(parsed);
        }
      }
      mix555.sort((a, b) => b.at - a.at);
      match.sort((a, b) => b.at - a.at);
      onUpdate({
        mix555: mix555.slice(0, MAX_SYNCED_NOTICES),
        match: match.slice(0, MAX_SYNCED_NOTICES),
      });
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, colPath);
      } catch {
        // Error already logged with structured context; keep UI responsive.
      }
    }
  );
}

export function subscribeNoticeAppState(
  userId: string,
  onUpdate: (state: NoticeAppState | null) => void,
  onError?: (err: unknown) => void
): () => void {
  const docPath = noticeAppStateDocPath(userId);
  const ref = doc(db, docPath);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      const d = snap.data() as Record<string, unknown>;
      const filterRaw = String(d.filter || "all");
      const filter: NoticeFilter =
        filterRaw === "body" || filterRaw === "goal" || filterRaw === "match" ? filterRaw : "all";
      onUpdate({
        readAtMs: clampInt(d.readAtMs, 0, 9999999999999, 0),
        clearedAtMs: clampInt(d.clearedAtMs, 0, 9999999999999, 0),
        oddsEnabled: typeof d.oddsEnabled === "boolean" ? d.oddsEnabled : true,
        matchEnabled: typeof d.matchEnabled === "boolean" ? d.matchEnabled : true,
        matchKickoff: typeof d.matchKickoff === "boolean" ? d.matchKickoff : true,
        matchScore: typeof d.matchScore === "boolean" ? d.matchScore : true,
        matchFinished: typeof d.matchFinished === "boolean" ? d.matchFinished : true,
        filter,
      });
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.GET, docPath);
      } catch {
        // Logged above.
      }
    }
  );
}

/**
 * Uploads newly detected notices using deterministic IDs in a single batch.
 * Existing docs are skipped so two open devices never double-write the same event.
 */
export async function pushNewSyncedNotices(
  userId: string,
  items: UnifiedNoticeItem[],
  knownIds: ReadonlySet<string>
): Promise<void> {
  if (!userId || items.length === 0) return;
  const fresh = items.filter((item) => item?.id && !knownIds.has(item.id)).slice(0, 25);
  if (fresh.length === 0) return;

  const colPath = noticesCollectionPath(userId);
  try {
    const batch = writeBatch(db);
    let queued = 0;
    for (const item of fresh) {
      const docId = buildSafeNoticeDocId(item.id);
      const ref = doc(db, `${colPath}/${docId}`);
      const snap = await getDoc(ref);
      if (snap.exists()) continue;
      batch.set(ref, {
        ...noticeItemToPayload(userId, item),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      queued += 1;
    }
    if (queued > 0) {
      await batch.commit();
    }
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, colPath);
    } catch {
      // Logged with structured context; local notices still display immediately.
    }
  }
}

export async function markSyncedNoticeRead(userId: string, rawId: string): Promise<void> {
  if (!userId || !rawId) return;
  const docPath = `${noticesCollectionPath(userId)}/${buildSafeNoticeDocId(rawId)}`;
  try {
    const ref = doc(db, docPath);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    if (snap.data()?.read === true) return;
    await updateDoc(ref, {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    } catch {
      // Logged above.
    }
  }
}

export async function saveNoticeAppState(
  userId: string,
  next: {
    readAtMs: number;
    clearedAtMs: number;
    oddsEnabled: boolean;
    matchAlertPrefs: MatchAlertPreferences;
    filter: NoticeFilter;
  }
): Promise<void> {
  if (!userId) return;
  const docPath = noticeAppStateDocPath(userId);
  const ref = doc(db, docPath);
  const payload = {
    readAtMs: clampInt(next.readAtMs, 0, 9999999999999, 0),
    clearedAtMs: clampInt(next.clearedAtMs, 0, 9999999999999, 0),
    oddsEnabled: Boolean(next.oddsEnabled),
    matchEnabled: Boolean(next.matchAlertPrefs.enabled),
    matchKickoff: Boolean(next.matchAlertPrefs.kickoff),
    matchScore: Boolean(next.matchAlertPrefs.score),
    matchFinished: Boolean(next.matchAlertPrefs.finished),
    filter: next.filter,
  };
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: userId,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    } catch {
      // Logged above.
    }
  }
}
