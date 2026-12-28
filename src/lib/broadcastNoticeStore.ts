import {
  collection,
  deleteDoc,
  doc,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import { app } from "./googleSheetsAuth";
import { handleFirestoreError, OperationType } from "./teamOverridesStore";

const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export const BROADCAST_COLLECTION = "broadcast_notices";
export const MAX_BROADCAST_NOTICES = 50;
export const BROADCAST_ADMIN_EMAIL = "xtmm.live@gmail.com";

export type BroadcastTone = "info" | "important" | "promo" | "alert";
export type BroadcastAudience = "all" | "vip" | "web" | "app";

export interface BroadcastNotice {
  id: string;
  authorId: string;
  title: string;
  body: string;
  tone: BroadcastTone;
  audience: BroadcastAudience;
  linkUrl: string;
  pinned: boolean;
  active: boolean;
  atMs: number;
}

export interface CreateBroadcastInput {
  title: string;
  body: string;
  tone: BroadcastTone;
  audience: BroadcastAudience;
  linkUrl?: string;
  pinned?: boolean;
  senderName?: string;
}

export function isBroadcastAdminEmail(email?: string | null): boolean {
  return String(email ?? "").trim().toLowerCase() === BROADCAST_ADMIN_EMAIL;
}

/** Accepts only empty string or strict https:// URLs without whitespace. */
export function sanitizeBroadcastUrl(raw?: string | null): { url: string; valid: boolean } {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return { url: "", valid: true };
  if (trimmed.length > 300 || /\s/.test(trimmed)) return { url: "", valid: false };
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return { url: "", valid: false };
    return { url: trimmed, valid: true };
  } catch {
    return { url: "", valid: false };
  }
}

export function createBroadcastId(nowMs = Date.now()): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `bc_${nowMs}_${rand}`;
}

function clampStr(value: unknown, maxLen: number): string {
  return String(value ?? "").trim().slice(0, maxLen);
}

function parseTone(value: unknown): BroadcastTone {
  return value === "important" || value === "promo" || value === "alert" ? value : "info";
}

function parseAudience(value: unknown): BroadcastAudience {
  return value === "vip" || value === "web" || value === "app" ? value : "all";
}

function docToBroadcast(id: string, data: Record<string, unknown>): BroadcastNotice | null {
  const title = clampStr(data.title, 100);
  const body = clampStr(data.body, 600);
  if (!title || !body) return null;
  const rawUrl = sanitizeBroadcastUrl(String(data.linkUrl ?? ""));
  const atMsRaw = typeof data.atMs === "number" && Number.isFinite(data.atMs) ? Math.round(data.atMs) : 0;
  return {
    id,
    authorId: clampStr(data.authorId, 128),
    title,
    body,
    tone: parseTone(data.tone),
    audience: parseAudience(data.audience),
    linkUrl: rawUrl.valid ? rawUrl.url : "",
    pinned: Boolean(data.pinned),
    active: data.active !== false,
    atMs: Math.max(0, Math.min(9999999999999, atMsRaw)),
  };
}

export function sortBroadcastNotices(items: BroadcastNotice[]): BroadcastNotice[] {
  return [...items].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.atMs - a.atMs;
  });
}

export function subscribeBroadcastNotices(
  opts: { isAdmin: boolean },
  onUpdate: (items: BroadcastNotice[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const colRef = collection(db, BROADCAST_COLLECTION);
  const q = opts.isAdmin
    ? query(colRef, limit(MAX_BROADCAST_NOTICES))
    : query(colRef, where("active", "==", true), limit(MAX_BROADCAST_NOTICES));

  return onSnapshot(
    q,
    (snap) => {
      const parsed: BroadcastNotice[] = [];
      for (const docSnap of snap.docs) {
        const item = docToBroadcast(docSnap.id, docSnap.data() as Record<string, unknown>);
        if (item) parsed.push(item);
      }
      onUpdate(sortBroadcastNotices(parsed));
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, BROADCAST_COLLECTION);
      } catch {
        // Error context already logged; UI stays responsive.
      }
    }
  );
}

export async function createBroadcastNotice(
  authorId: string,
  input: CreateBroadcastInput
): Promise<BroadcastNotice> {
  const title = clampStr(input.title, 100);
  const body = clampStr(input.body, 600);
  if (!authorId) throw new Error("not-signed-in");
  if (!title) throw new Error("title-required");
  if (!body) throw new Error("body-required");
  const linkCheck = sanitizeBroadcastUrl(input.linkUrl);
  if (!linkCheck.valid) throw new Error("invalid-url");

  const nowMs = Date.now();
  const id = createBroadcastId(nowMs);
  const docPath = `${BROADCAST_COLLECTION}/${id}`;
  const payload = {
    authorId: clampStr(authorId, 128),
    title,
    body,
    tone: parseTone(input.tone),
    audience: parseAudience(input.audience),
    linkUrl: linkCheck.url,
    pinned: Boolean(input.pinned),
    active: true,
    atMs: nowMs,
  };

  try {
    await setDoc(doc(db, docPath), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
    throw error;
  }
}

export async function updateBroadcastNotice(
  notice: BroadcastNotice,
  patch: Partial<Pick<BroadcastNotice, "pinned" | "active">>
): Promise<void> {
  if (!notice.id) return;
  const docPath = `${BROADCAST_COLLECTION}/${notice.id}`;
  const updates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof patch.pinned === "boolean") updates.pinned = patch.pinned;
  if (typeof patch.active === "boolean") updates.active = patch.active;

  try {
    await updateDoc(doc(db, docPath), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
    throw error;
  }
}

export async function deleteBroadcastNotice(noticeId: string): Promise<void> {
  if (!noticeId) return;
  const docPath = `${BROADCAST_COLLECTION}/${noticeId}`;
  try {
    await deleteDoc(doc(db, docPath));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
    throw error;
  }
}

const DISMISSED_KEY = "odds_dismissed_broadcast_ids_v1";

export function loadDismissedBroadcastIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(DISMISSED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string").slice(-100) : []);
  } catch {
    return new Set();
  }
}

export function saveDismissedBroadcastIds(ids: ReadonlySet<string>): void {
  try {
    const list = Array.from(ids).slice(-100);
    window.localStorage.setItem(DISMISSED_KEY, JSON.stringify(list));
  } catch {
    /* Private mode may refuse writes. */
  }
}

const READ_KEY = "odds_read_broadcast_ids_v1";

export function loadReadBroadcastIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(READ_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string").slice(-150) : []);
  } catch {
    return new Set();
  }
}

export function saveReadBroadcastIds(ids: ReadonlySet<string>): void {
  try {
    const list = Array.from(ids).slice(-150);
    window.localStorage.setItem(READ_KEY, JSON.stringify(list));
  } catch {
    /* Private mode may refuse writes. */
  }
}

