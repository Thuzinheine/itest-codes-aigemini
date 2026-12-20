import { onAuthStateChanged, type User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import { app, auth } from "./googleSheetsAuth";
import {
  buildTeamOverrideId,
  normalizeTeamOverrideInput,
  type TeamOverride,
  type TeamOverrideInput,
} from "../../lib/team-overrides.ts";

const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
export function testFirestoreConnection(): void {
  if (connectionTested) return;
  connectionTested = true;
  void getDocFromServer(doc(db, "test", "connection")).catch((error) => {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  });
}

export function subscribeFirebaseUser(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export function getCurrentFirebaseUid(): string | null {
  return auth.currentUser?.uid ?? null;
}

const OVERRIDES_CACHE_PREFIX = "odds_team_overrides_v1:";

export function readCachedTeamOverrides(userId: string): TeamOverride[] {
  if (typeof window === "undefined" || !userId) return [];
  try {
    const raw = window.localStorage.getItem(`${OVERRIDES_CACHE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TeamOverride[]) : [];
  } catch {
    return [];
  }
}

export function writeCachedTeamOverrides(userId: string, overrides: TeamOverride[]): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(
      `${OVERRIDES_CACHE_PREFIX}${userId}`,
      JSON.stringify(overrides)
    );
  } catch {
    // Best-effort cache.
  }
}

function overridesCollectionPath(userId: string): string {
  return `users/${userId}/team_overrides`;
}

function toOverride(id: string, data: Record<string, unknown>): TeamOverride {
  const updated = data.updatedAt as Timestamp | undefined;
  const updatedAtMs =
    updated && typeof updated.toMillis === "function" ? updated.toMillis() : Date.now();
  return {
    id,
    ownerId: String(data.ownerId || ""),
    action: data.action === "delete" ? "delete" : "upsert",
    league: String(data.league || ""),
    teamName: String(data.teamName || ""),
    originalName: String(data.originalName || ""),
    aliases: Array.isArray(data.aliases) ? data.aliases.map(String) : [],
    updatedAtMs,
  };
}

export async function loadTeamOverrides(userId: string): Promise<TeamOverride[]> {
  if (!userId) return [];
  const colPath = overridesCollectionPath(userId);
  try {
    const q = query(
      collection(db, colPath),
      where("ownerId", "==", userId),
      limit(500)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => toOverride(d.id, d.data() as Record<string, unknown>));
    writeCachedTeamOverrides(userId, items);
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveTeamOverride(
  userId: string,
  rawInput: TeamOverrideInput,
  explicitId?: string
): Promise<TeamOverride> {
  const normalized = normalizeTeamOverrideInput(rawInput);
  if (!normalized.ok) {
    throw new Error(normalized.error);
  }
  const value = normalized.value;
  const docId =
    explicitId ||
    buildTeamOverrideId(value.league, value.originalName || value.teamName);
  const colPath = overridesCollectionPath(userId);
  const docPath = `${colPath}/${docId}`;
  const ref = doc(db, docPath);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        action: value.action,
        league: value.league,
        teamName: value.teamName,
        originalName: value.originalName,
        aliases: value.aliases,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: userId,
        action: value.action,
        league: value.league,
        teamName: value.teamName,
        originalName: value.originalName,
        aliases: value.aliases,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id: docId,
      ownerId: userId,
      action: value.action,
      league: value.league,
      teamName: value.teamName,
      originalName: value.originalName,
      aliases: value.aliases,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function removeTeamOverride(userId: string, overrideId: string): Promise<void> {
  const docPath = `${overridesCollectionPath(userId)}/${overrideId}`;
  try {
    await deleteDoc(doc(db, docPath));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
