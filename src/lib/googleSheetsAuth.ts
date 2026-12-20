import { getApp, getApps, initializeApp } from "firebase/app";
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  setPersistence,
  signInAnonymously,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type User,
  type UserCredential,
} from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";

export const GOOGLE_SHEETS_SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets",
] as const;

/** Minimal account fields the UI needs; Firebase's User satisfies this shape. */
export interface GoogleAccountProfile {
  displayName?: string | null;
  email?: string | null;
  photoURL?: string | null;
}

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Initialize Auth synchronously with localStorage persistence first (IndexedDB fallback)
// so sign-in survives reloads, menu switches, and mobile/PWA storage policies without
// racing against an asynchronous setPersistence() call after getAuth().
function createSharedAuth(): Auth {
  if (typeof window !== "undefined") {
    try {
      return initializeAuth(app, {
        persistence: [browserLocalPersistence, indexedDBLocalPersistence],
        popupRedirectResolver: browserPopupRedirectResolver,
      });
    } catch {
      // Already initialized (e.g. hot reload); reuse existing instance.
    }
  }
  return getAuth(app);
}

export const auth: Auth = createSharedAuth();

const authPersistenceReady: Promise<void> = setPersistence(auth, browserLocalPersistence).catch(
  () => {
    // Persistence is best-effort; fallback persistence/in-memory still works.
  }
);

/** Firebase ID token cache used to call our own API (memory only). */
let cachedIdToken: string | null = null;
let cachedIdTokenExpiresAt = 0;
let idTokenInFlight: Promise<string | null> | null = null;

const provider = new GoogleAuthProvider();
for (const scope of GOOGLE_SHEETS_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: "select_account" });

let isSigningIn = false;

export function isSignInInProgress(): boolean {
  return isSigningIn;
}

/**
 * Google Sheets OAuth token + account profile. Persisted so a page refresh
 * keeps the user signed in (until they sign out or the token expires), instead
 * of forcing another Google popup on every reload. The profile lives under its
 * own key so it survives token expiry: signed-in users can keep using the app
 * and only the Google Sheets save panel asks them to reconnect.
 *
 * Keeping our own copy also makes refresh independent of Firebase's IndexedDB
 * persistence, which some mobile browsers / standalone PWAs drop.
 */
const TOKEN_STORAGE_KEY = "odds_google_sheets_token_v1";
const PROFILE_STORAGE_KEY = "odds_google_account_profile_v1";
/** Google access tokens live ~60 min; expire slightly early to avoid 401s. */
const TOKEN_TTL_MS = 55 * 60 * 1000;

let cachedAccessToken: string | null = null;
let tokenExpiresAt = 0;
let cachedProfile: GoogleAccountProfile | null = null;

const EMPTY_PROFILE: GoogleAccountProfile = {
  displayName: null,
  email: null,
  photoURL: null,
};

/**
 * Label for an anonymous Firebase session. In-app browsers without real popup
 * windows cannot finish Google's auth handler (its third-party storage is
 * partitioned), so a guest signs in anonymously instead and scans with the
 * server accepting the anonymous Firebase ID token.
 */
const GUEST_PROFILE: GoogleAccountProfile = {
  displayName: "Guest",
  email: null,
  photoURL: null,
};

type StoredAccessToken = { accessToken: string; expiresAt: number };

function readStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage can be blocked or full; the in-memory session still works.
  }
}

function removeStorage(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage failures.
  }
}

function fieldOf(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  return typeof value === "string" && value ? value : null;
}

function sanitizeProfile(value: unknown): GoogleAccountProfile | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const profile: GoogleAccountProfile = {
    displayName: fieldOf(record, "displayName"),
    email: fieldOf(record, "email"),
    photoURL: fieldOf(record, "photoURL"),
  };
  return profile.displayName || profile.email || profile.photoURL ? profile : null;
}

function pickProfile(user: User | GoogleAccountProfile | null | undefined): GoogleAccountProfile {
  if (!user) return EMPTY_PROFILE;
  const record = user as unknown as Record<string, unknown>;
  return {
    displayName: fieldOf(record, "displayName"),
    email: fieldOf(record, "email"),
    photoURL: fieldOf(record, "photoURL"),
  };
}

function sameProfile(a: GoogleAccountProfile | null, b: GoogleAccountProfile): boolean {
  if (!a) return false;
  return (
    (a.displayName ?? null) === (b.displayName ?? null) &&
    (a.email ?? null) === (b.email ?? null) &&
    (a.photoURL ?? null) === (b.photoURL ?? null)
  );
}

function readStoredToken(): StoredAccessToken | null {
  const raw = readStorage(TOKEN_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredAccessToken>;
    if (
      typeof parsed.accessToken === "string" &&
      parsed.accessToken &&
      typeof parsed.expiresAt === "number" &&
      parsed.expiresAt > Date.now()
    ) {
      return { accessToken: parsed.accessToken, expiresAt: parsed.expiresAt };
    }
  } catch {
    // Fall through and drop the unreadable value.
  }
  removeStorage(TOKEN_STORAGE_KEY);
  return null;
}

function readStoredProfile(): GoogleAccountProfile | null {
  const raw = readStorage(PROFILE_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = sanitizeProfile(JSON.parse(raw));
    if (parsed) return parsed;
  } catch {
    // Fall through and drop the unreadable value.
  }
  removeStorage(PROFILE_STORAGE_KEY);
  return null;
}

function persistProfile(profile: GoogleAccountProfile): void {
  cachedProfile = profile;
  writeStorage(PROFILE_STORAGE_KEY, JSON.stringify(profile));
}

function persistAccessToken(accessToken: string, profile?: User | GoogleAccountProfile | null): void {
  cachedAccessToken = accessToken;
  tokenExpiresAt = Date.now() + TOKEN_TTL_MS;
  writeStorage(
    TOKEN_STORAGE_KEY,
    JSON.stringify({ accessToken, expiresAt: tokenExpiresAt } satisfies StoredAccessToken)
  );
  if (profile) {
    const next = pickProfile(profile);
    if (!sameProfile(cachedProfile, next)) persistProfile(next);
  }
}

const restoredToken = readStoredToken();
if (restoredToken) {
  cachedAccessToken = restoredToken.accessToken;
  tokenExpiresAt = restoredToken.expiresAt;
}
cachedProfile = readStoredProfile();

function cacheIdTokenValue(token: string, expirationTime?: string): void {
  cachedIdToken = token;
  const parsed = expirationTime ? Date.parse(expirationTime) : NaN;
  cachedIdTokenExpiresAt = Number.isFinite(parsed) ? parsed : Date.now() + 5 * 60 * 1000;
}

function completeSignIn(result: UserCredential): {
  user: GoogleAccountProfile;
  accessToken: string;
} {
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error("Google Sheets ခွင့်ပြုချက် token မရရှိပါ။ ထပ်မံကြိုးစားပါ။");
  }
  const profile = pickProfile(result.user);
  persistAccessToken(credential.accessToken, profile);
  // Warm the Firebase ID token right away so immediate API calls never race.
  void result.user
    .getIdTokenResult()
    .then((tokenResult) => cacheIdTokenValue(tokenResult.token, tokenResult.expirationTime))
    .catch(() => {});
  return { user: profile, accessToken: credential.accessToken };
}

type RedirectOutcome =
  | { kind: "none" }
  | { kind: "done" }
  | { kind: "error"; error: unknown };

let redirectOutcomePromise: Promise<RedirectOutcome> | null = null;

/**
 * Resolve a sign-in that came back from the full-page redirect fallback.
 * Memoized because Firebase expects getRedirectResult() to be called once per
 * page load, and React may mount the auth effect more than once in dev.
 */
function settleRedirectSignIn(): Promise<RedirectOutcome> {
  if (!redirectOutcomePromise) {
    redirectOutcomePromise = getRedirectResult(auth)
      .then((result): RedirectOutcome => {
        if (!result) return { kind: "none" };
        completeSignIn(result);
        return { kind: "done" };
      })
      .catch((error: unknown): RedirectOutcome => ({ kind: "error", error }));
  }
  return redirectOutcomePromise;
}

export function initGoogleSheetsAuth(
  onAuthSuccess?: (user: GoogleAccountProfile, accessToken: string | null) => void,
  onAuthFailure?: (user: GoogleAccountProfile | null) => void,
  onRedirectError?: (error: unknown) => void
) {
  let active = true;
  let redirectSettled = false;
  let queuedEmit: (() => void) | null = null;

  const redirectOutcome = settleRedirectSignIn();
  void redirectOutcome.then((outcome) => {
    redirectSettled = true;
    if (!active) return;
    if (outcome.kind === "error") onRedirectError?.(outcome.error);
    const emit = queuedEmit;
    queuedEmit = null;
    emit?.();
  });

  const unsubscribe = onAuthStateChanged(auth, (user) => {
    // Hold the first emission until the redirect result has been committed,
    // otherwise returning from a redirect briefly looks like a signed-out
    // session before the OAuth token lands in localStorage.
    const emit = () => {
      if (!active) return;
      const accessToken = getGoogleSheetsAccessToken();
      if (user) {
        const profile = pickProfile(user);
        if (Object.values(profile).some(Boolean) && !sameProfile(cachedProfile, profile)) {
          persistProfile(profile);
        }
        const resolvedProfile =
          cachedProfile ?? (Object.values(profile).some(Boolean) ? profile : EMPTY_PROFILE);
        // Firebase Auth is the primary app session. Keep the user inside the app
        // even after the 55-min Google Sheets OAuth scope expires; only the
        // Google Sheets save panel asks them to reconnect that scope.
        onAuthSuccess?.(resolvedProfile, accessToken);
        return;
      }

      // Firebase's own session may be missing on reload only if storage was
      // cleared/evicted. Clear stale ID cache and ask the user to sign in.
      clearFirebaseIdToken();
      onAuthFailure?.(cachedProfile);
    };
    if (redirectSettled) {
      emit();
    } else {
      queuedEmit = emit;
    }
  });

  return () => {
    active = false;
    unsubscribe();
  };
}

export type GoogleSheetsSignInResult =
  | { status: "signed-in"; user: GoogleAccountProfile; accessToken: string }
  | { status: "redirecting" };

export async function signInWithGoogleSheets(): Promise<GoogleSheetsSignInResult> {
  isSigningIn = true;
  try {
    await authPersistenceReady;
    let result: UserCredential;
    try {
      result = await signInWithPopup(auth, provider);
    } catch (error: unknown) {
      const code = String((error as { code?: string } | null)?.code || "");
      // Edge and locked-down browsers can block the popup outright. Fall back
      // to a full-page redirect so sign-in still works without asking the user
      // to change browser settings.
      if (
        code === "auth/popup-blocked" ||
        code === "auth/operation-not-supported-in-this-environment"
      ) {
        await signInWithRedirect(auth, provider);
        return { status: "redirecting" };
      }
      throw error;
    }
    const completed = completeSignIn(result);
    try {
      const tokenResult = await result.user.getIdTokenResult();
      cacheIdTokenValue(tokenResult.token, tokenResult.expirationTime);
    } catch {
      // Best-effort warmup; apiFetch fetches on demand if this fails.
    }
    return { status: "signed-in", ...completed };
  } finally {
    isSigningIn = false;
  }
}

export type GoogleGuestSignInResult = { status: "guest"; user: GoogleAccountProfile };

/**
 * Guest sign-in with an anonymous Firebase account. Gives the app a valid
 * Firebase ID token for its own API without opening Google's auth handler
 * (which in-app browsers cannot finish because its storage is partitioned).
 * The anonymous provider must be enabled in the Firebase console.
 */
export async function continueAsGuest(): Promise<GoogleGuestSignInResult> {
  isSigningIn = true;
  try {
    await authPersistenceReady;
    const result = await signInAnonymously(auth);
    clearGoogleSheetsAccessToken();
    persistProfile(GUEST_PROFILE);
    try {
      const tokenResult = await result.user.getIdTokenResult();
      cacheIdTokenValue(tokenResult.token, tokenResult.expirationTime);
    } catch {
      // Best-effort warmup; apiFetch fetches on demand if this fails.
    }
    return { status: "guest", user: GUEST_PROFILE };
  } finally {
    isSigningIn = false;
  }
}

export function getGoogleSheetsAccessToken(): string | null {
  if (!cachedAccessToken) return null;
  if (tokenExpiresAt <= Date.now()) {
    clearGoogleSheetsAccessToken();
    return null;
  }
  return cachedAccessToken;
}

export function getGoogleSheetsTokenExpiresAt(): number | null {
  if (!cachedAccessToken || tokenExpiresAt <= Date.now()) return null;
  return tokenExpiresAt;
}

/** One minute of slack: the server rejects an already-expired token. */
const ID_TOKEN_REFRESH_MARGIN_MS = 60 * 1000;

/**
 * A Firebase ID token for calling our own API.
 *
 * The SDK keeps the session in storage and hands back a cached token until it
 * is close to expiry, so this is cheap on the hot path. It returns null when
 * nobody is signed in, which lets the request go out and receive the server's
 * clear 401 instead of hanging.
 */
export async function getFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  const now = Date.now();
  if (!forceRefresh && cachedIdToken && cachedIdTokenExpiresAt - ID_TOKEN_REFRESH_MARGIN_MS > now) {
    return cachedIdToken;
  }
  if (!forceRefresh && idTokenInFlight) return idTokenInFlight;

  const task = (async () => {
    try {
      await authPersistenceReady;
    } catch {
      // Best-effort wait.
    }
    // Ensure any returning redirect sign-in finishes before inspecting currentUser,
    // preventing a spurious 401 → login bounce right after redirect.
    try {
      await settleRedirectSignIn();
    } catch {
      // Ignore redirect settlement errors here.
    }
    try {
      await auth.authStateReady();
    } catch {
      // Older SDKs without authStateReady simply skip the wait.
    }
    const user = auth.currentUser;
    if (!user) {
      cachedIdToken = null;
      cachedIdTokenExpiresAt = 0;
      return null;
    }
    try {
      const result = await user.getIdTokenResult(forceRefresh);
      cacheIdTokenValue(result.token, result.expirationTime);
      return cachedIdToken;
    } catch {
      cachedIdToken = null;
      cachedIdTokenExpiresAt = 0;
      return null;
    }
  })().finally(() => {
    if (idTokenInFlight === task) idTokenInFlight = null;
  });

  idTokenInFlight = task;
  return task;
}

/** Drops the cached ID token after sign-out or a 401. */
export function clearFirebaseIdToken(): void {
  cachedIdToken = null;
  cachedIdTokenExpiresAt = 0;
}

/** Last known Google account (persisted across refresh, even after token expiry). */
export function getStoredGoogleProfile(): GoogleAccountProfile | null {
  return cachedProfile;
}

/** Clears only the OAuth token; the account profile stays for the in-app UI. */
export function clearGoogleSheetsAccessToken(): void {
  cachedAccessToken = null;
  tokenExpiresAt = 0;
  removeStorage(TOKEN_STORAGE_KEY);
}

export function clearGoogleAccountProfile(): void {
  cachedProfile = null;
  removeStorage(PROFILE_STORAGE_KEY);
}

export async function signOutGoogleSheets(): Promise<void> {
  clearGoogleSheetsAccessToken();
  clearGoogleAccountProfile();
  clearFirebaseIdToken();
  await signOut(auth);
}
