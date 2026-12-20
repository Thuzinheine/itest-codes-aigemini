/**
 * `fetch` for this app's own `/api/*` routes, carrying the Firebase ID token.
 *
 * The deployed site is public, so the server rejects an API call that does not
 * prove who is calling (see `requireFirebaseAuth` in server.ts). Every route
 * here is same-origin, so the token is attached only when the URL is relative
 * — a Google Sheets, Firebase or OpenRouter request must never receive it.
 */
import { getFirebaseIdToken, isSignInInProgress } from "./googleSheetsAuth";

type AuthFailureHandler = (info: { code: string; message: string }) => void;

let authFailureHandler: AuthFailureHandler | null = null;

/**
 * Called once when the server says the session is no longer valid, so the app
 * can drop back to the sign-in screen instead of showing a broken scan panel.
 */
export function setApiAuthFailureHandler(handler: AuthFailureHandler | null): void {
  authFailureHandler = handler;
}

/** Absolute same-origin URL so credentials and headers behave predictably. */
function resolveUrl(input: RequestInfo | URL): { url: string; sameOrigin: boolean } {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (typeof window === "undefined") return { url: raw, sameOrigin: false };
  try {
    const url = new URL(raw, window.location.origin);
    return { url: url.href, sameOrigin: url.origin === window.location.origin };
  } catch {
    return { url: raw, sameOrigin: false };
  }
}

/** True for this app's own API surface (relative or same-origin `/api/...`). */
export function isOwnApiRequest(input: RequestInfo | URL): boolean {
  const { url, sameOrigin } = resolveUrl(input);
  if (!sameOrigin) return false;
  try {
    return new URL(url).pathname.startsWith("/api/");
  } catch {
    return false;
  }
}

/** Response codes that mean "the caller must sign in again". */
const SESSION_ERROR_CODES = new Set([
  "missing-token",
  "invalid-token",
  "expired-token",
  "bad-signature",
  "bad-alg",
  "bad-token",
  "unknown-key",
  "wrong-project",
  "wrong-issuer",
  "bad-issued-at",
]);

async function readSessionError(response: Response): Promise<{ isSessionError: boolean; code: string; message: string }> {
  try {
    const body: any = await response.clone().json();
    const code = typeof body?.code === "string" ? body.code : "";
    return {
      isSessionError: SESSION_ERROR_CODES.has(code) || code === "",
      code,
      message: String(body?.error || ""),
    };
  } catch {
    return { isSessionError: true, code: "", message: "" };
  }
}

export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const ownApi = isOwnApiRequest(input);
  const headers = new Headers(init.headers || {});
  const hadExplicitAuth = headers.has("Authorization");
  if (ownApi && !hadExplicitAuth) {
    // The SDK reuses a cached ID token for up to an hour and only reaches out
    // to Google when the current one is close to expiry.
    const idToken = await getFirebaseIdToken(false);
    if (idToken) {
      headers.set("Authorization", `Bearer ${idToken}`);
    }
  }
  let response = await fetch(input, { ...init, headers });

  if (response.status === 401 && ownApi) {
    const info = await readSessionError(response);
    // Avoid bouncing a user back to login while a sign-in popup/redirect is running.
    if (!info.isSessionError || isSignInInProgress()) {
      return response;
    }

    // Retry once with a force-refreshed Firebase ID token before giving up.
    if (!hadExplicitAuth) {
      const refreshedToken = await getFirebaseIdToken(true);
      if (refreshedToken) {
        const retryHeaders = new Headers(init.headers || {});
        retryHeaders.set("Authorization", `Bearer ${refreshedToken}`);
        response = await fetch(input, { ...init, headers: retryHeaders });
        if (response.status !== 401) {
          return response;
        }
        const retryInfo = await readSessionError(response);
        if (retryInfo.isSessionError && authFailureHandler && !isSignInInProgress()) {
          authFailureHandler({ code: retryInfo.code, message: retryInfo.message });
        }
        return response;
      }
    }

    if (authFailureHandler && !isSignInInProgress()) {
      authFailureHandler({ code: info.code, message: info.message });
    }
  }
  return response;
}
