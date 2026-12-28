/**
 * Remembering the current screen across refreshes and shared links.
 *
 * The app is a single-page shell that swaps `activeTab` in React state only, so
 * a hard refresh re-initialised it to "dashboard". Persisting the tab as a URL
 * hash (`#tab=broadcast`) keeps links shareable and lets refresh land on the
 * same screen; a localStorage mirror covers redirects that drop the fragment.
 */

export const APP_TAB_IDS = [
  "dashboard",
  "scan",
  "compare",
  "history",
  "teamNames",
  "liveScores",
  "prediction",
  "users",
  "broadcast",
  "userPreview",
  "settings",
] as const;

export type AppTabId = (typeof APP_TAB_IDS)[number];

export const ACTIVE_TAB_STORAGE_KEY = "odds_active_tab_v1";

export function isAppTabId(value: unknown): value is AppTabId {
  return typeof value === "string" && (APP_TAB_IDS as readonly string[]).includes(value);
}

export function buildTabHash(tab: AppTabId): string {
  return `#tab=${tab}`;
}

/** Reads `#tab=scan`, a bare `#scan`, or returns null for anything unknown. */
export function parseTabFromHash(hash: string): AppTabId | null {
  const raw = String(hash ?? "")
    .replace(/^#/, "")
    .trim();
  if (!raw) return null;
  const fromParam = new URLSearchParams(raw).get("tab")?.trim();
  if (isAppTabId(fromParam)) return fromParam;
  let bare = raw;
  try {
    bare = decodeURIComponent(raw);
  } catch {
    /* keep raw */
  }
  return isAppTabId(bare) ? bare : null;
}

type ReadableStorage = Pick<Storage, "getItem">;
type WritableStorage = Pick<Storage, "setItem">;

export function loadStoredTab(storage?: ReadableStorage | null): AppTabId | null {
  try {
    const store = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
    if (!store) return null;
    const raw = store.getItem(ACTIVE_TAB_STORAGE_KEY);
    return isAppTabId(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function saveStoredTab(tab: AppTabId, storage?: WritableStorage | null): void {
  try {
    const store = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
    if (!store) return;
    store.setItem(ACTIVE_TAB_STORAGE_KEY, tab);
  } catch {
    /* Private mode may refuse writes. */
  }
}
