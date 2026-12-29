/**
 * Closed-app alerts: subscribing this device to Web Push.
 *
 * Why this exists — the in-app notice list only runs while a tab is open. This
 * module registers a service worker, asks the browser for a push subscription,
 * and hands the endpoint to the collector Worker so a match event still
 * arrives when the phone is locked or the browser is closed.
 *
 * The device is the unit of subscription, so the state here is per-browser.
 * The watch list (which fixtures to follow) is per account and is re-sent on
 * every sync, which keeps a new phone consistent with an old one without a
 * server-side merge step.
 */

import { getFirebaseIdToken } from "./googleSheetsAuth";

/** A fixture the reader wants alerts for. */
export interface PushWatch {
  /** `live:<fixtureId>` or `mix:<mix555Id>`. */
  key: string;
  home: string;
  away: string;
  league: string;
  /** Kick-off as ISO string, used only to pick the live feed's day. */
  start: string;
}

export interface PushAlertKinds {
  kickoff: boolean;
  score: boolean;
  finished: boolean;
  odds: boolean;
}

export type PushPermissionState = "unsupported" | "default" | "granted" | "denied";

/** Why this browser cannot do Web Push, or null when it can. */
export type PushUnavailableReason = "https" | "ios-home-screen" | "unsupported";

const SW_URL = "push-sw.js";
/** Set by the Worker on first use; cached so the panel renders without a round trip. */
const VAPID_CACHE_KEY = "odds_push_vapid_public_v1";
const VAPID_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const DEVICE_ID_KEY = "odds_push_device_v1";

/**
 * Stable per-browser id sent with every sync.
 *
 * A re-subscribe produces a new endpoint, which used to leave the old row in
 * D1 and deliver every alert twice. The Worker deletes other rows carrying the
 * same device id, so this browser replaces its own previous subscription.
 */
export function pushDeviceId(): string {
  try {
    const raw = localStorage.getItem(DEVICE_ID_KEY);
    if (raw && /^[A-Za-z0-9_-]{8,80}$/.test(raw)) return raw;
  } catch {
    /* Fall through and mint a per-tab id that at least dedupes this session. */
  }
  let id = "";
  try {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    id = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(DEVICE_ID_KEY, id);
  } catch {
    id = `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  }
  return id;
}

let registrationPromise: Promise<ServiceWorkerRegistration> | null = null;

/** True when this browser can do Web Push at all. */
export function isPushSupported(): boolean {
  if (typeof window === "undefined") return false;
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function pushPermission(): PushPermissionState {
  if (!isPushSupported()) return "unsupported";
  const state = Notification.permission;
  if (state === "granted" || state === "denied") return state;
  return "default";
}

/**
 * Names the real obstacle when push is unavailable.
 *
 * An iPhone Safari tab is HTTPS yet still has no PushManager — Apple only
 * exposes Web Push inside a Home Screen web app. Calling that "HTTPS required"
 * on an https page sends the reader in circles, so tell the two apart.
 */
export function pushUnavailableReason(): PushUnavailableReason | null {
  if (typeof window === "undefined") return "unsupported";
  if (isPushSupported()) return null;
  const secure =
    window.isSecureContext === true ||
    window.location.protocol === "https:" ||
    /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
  if (!secure) return "https";
  const ua = navigator.userAgent || "";
  const iOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (iOS) {
    const standalone =
      (navigator as Navigator & { standalone?: boolean }).standalone === true ||
      (typeof window.matchMedia === "function" &&
        window.matchMedia("(display-mode: standalone)").matches);
    if (!standalone) return "ios-home-screen";
  }
  return "unsupported";
}

/**
 * Resolves the collector base URL.
 *
 * The same Worker serves the snapshot the grid already reads, so a build
 * without `VITE_MIX555_SYNC_URL` falls back to the site's own origin, which
 * Vercel proxies to the D1-backed routes.
 */
function resolveBase(): string {
  const configured = String(import.meta.env.VITE_MIX555_SYNC_URL ?? "").trim();
  if (configured) return configured.replace(/\/+$/, "");
  return "";
}

function endpoint(path: string): string {
  return `${resolveBase()}${path}`;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(label)), ms);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function resolveSwConfig(): { url: string; scope: string } {
  const rawBase = String(import.meta.env?.BASE_URL ?? "./").trim();
  if (rawBase && rawBase !== "./" && rawBase !== "." && rawBase.startsWith("/")) {
    const normalized = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
    return { url: `${normalized}${SW_URL}`, scope: normalized };
  }
  if (typeof window !== "undefined" && window.location?.origin) {
    return { url: `${window.location.origin}/${SW_URL}`, scope: "/" };
  }
  return { url: SW_URL, scope: "./" };
}

/**
 * The VAPID public key. Safe to cache: it is public by design and only
 * identifies this app to the push service. A rotated key is picked up when the
 * cached copy expires, or when `forceRefresh` is passed after a key mismatch.
 */
async function readVapidKey(forceRefresh = false): Promise<string> {
  if (forceRefresh) {
    try {
      localStorage.removeItem(VAPID_CACHE_KEY);
    } catch {
      /* Private mode may refuse storage writes. */
    }
  } else {
    try {
      const raw = localStorage.getItem(VAPID_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { key?: string; at?: number };
        if (
          typeof parsed?.key === "string" &&
          parsed.key.length > 40 &&
          typeof parsed.at === "number" &&
          Date.now() - parsed.at < VAPID_CACHE_TTL_MS
        ) {
          return parsed.key;
        }
      }
    } catch {
      /* A corrupt cache entry is not worth reporting; refetch below. */
    }
  }

  const response = await withTimeout(
    fetch(endpoint("/api/push/config"), { cache: "no-store" }),
    10_000,
    "config-timeout"
  );
  if (!response.ok) throw new Error(`push config ${response.status}`);
  const body = (await response.json()) as { publicKey?: string };
  const key = String(body?.publicKey ?? "").trim();
  if (key.length < 40) throw new Error("push config missing publicKey");
  try {
    localStorage.setItem(VAPID_CACHE_KEY, JSON.stringify({ key, at: Date.now() }));
  } catch {
    /* Private mode may refuse writes; the key is refetched next time. */
  }
  return key;
}

/** `base64url` → `Uint8Array`, the shape `applicationServerKey` wants. */
function decodeKey(base64url: string): Uint8Array {
  const normalized = base64url.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function isPushWorkerRegistration(reg: ServiceWorkerRegistration): boolean {
  const url = reg.active?.scriptURL || reg.waiting?.scriptURL || reg.installing?.scriptURL || "";
  return /\/push-sw\.js(?:[?#]|$)/.test(url);
}

async function findPushRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!isPushSupported()) return null;
  try {
    const { scope } = resolveSwConfig();
    const scopeUrl = new URL(scope, window.location.href).href;
    const direct = await navigator.serviceWorker.getRegistration(scopeUrl);
    if (direct && isPushWorkerRegistration(direct)) return direct;
    if (typeof navigator.serviceWorker.getRegistrations === "function") {
      const all = await navigator.serviceWorker.getRegistrations();
      const matched = all.find(isPushWorkerRegistration);
      if (matched) return matched;
    }
    return direct ?? null;
  } catch {
    return null;
  }
}

function registerWorker(): Promise<ServiceWorkerRegistration> {
  if (!registrationPromise) {
    const { url, scope } = resolveSwConfig();
    registrationPromise = navigator.serviceWorker
      .register(url, {
        scope,
        updateViaCache: "none",
      })
      .catch((err) => {
        registrationPromise = null;
        throw err;
      });
  }
  return registrationPromise;
}

async function waitForActivation(registration: ServiceWorkerRegistration): Promise<void> {
  if (registration.active?.state === "activated") return;
  const worker = registration.installing || registration.waiting || registration.active;
  if (!worker) return;
  if (worker.state === "activated") return;
  await new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, 6_000);
    const onState = () => {
      if (worker.state === "activated" || worker.state === "redundant") {
        window.clearTimeout(timer);
        worker.removeEventListener("statechange", onState);
        resolve();
      }
    };
    worker.addEventListener("statechange", onState);
  });
}

/** The subscription already on this device, without prompting for permission. */
export async function existingSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  try {
    const registration = await findPushRegistration();
    if (!registration) return null;
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export type PushSubscribeStage = "permission" | "register" | "subscribe";

/**
 * Asks for permission, registers the worker and creates the subscription.
 *
 * Throws rather than returning null so the caller can tell "the reader said
 * no" (`denied`) apart from "the browser could not do it" — the panel shows a
 * different sentence for each.
 */
export async function subscribeToPush(
  onStage?: (stage: PushSubscribeStage) => void
): Promise<PushSubscription> {
  if (!isPushSupported()) throw new Error("unsupported");

  if (Notification.permission === "denied") {
    throw new Error("denied");
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission !== "granted") {
    onStage?.("permission");
    permission = await Notification.requestPermission();
  }
  if (permission !== "granted") {
    throw new Error(permission === "denied" ? "denied" : "dismissed");
  }

  onStage?.("register");
  const registration = await withTimeout(registerWorker(), 10_000, "sw-register-timeout");
  await waitForActivation(registration);
  if (!registration.active) {
    await withTimeout(navigator.serviceWorker.ready, 6_000, "sw-not-active");
  }
  if (!registration.active) {
    registrationPromise = null;
    throw new Error("sw-not-active");
  }

  const existing = await withTimeout(
    registration.pushManager.getSubscription(),
    6_000,
    "sw-not-active"
  );
  if (existing) return existing;

  onStage?.("subscribe");
  const subscribeWithKey = (key: string) =>
    withTimeout(
      registration.pushManager.subscribe({
        userVisibleOnly: true,
        // A plain ArrayBuffer: the newer typings reject a Uint8Array view whose
        // buffer is typed as possibly shared.
        applicationServerKey: decodeKey(key).buffer as ArrayBuffer,
      }),
      15_000,
      "subscribe-timeout"
    );

  const key = await readVapidKey(false);
  try {
    return await subscribeWithKey(key);
  } catch (err) {
    const name = err instanceof Error ? err.name : "";
    const msg = err instanceof Error ? err.message : String(err);
    const keyMismatch =
      name === "InvalidAccessError" ||
      name === "InvalidStateError" ||
      /applicationServerKey|different.*key/i.test(msg);
    if (!keyMismatch) throw err;

    // A stale cached VAPID key or mismatched local subscription blocks Edge
    // from re-subscribing; clear both once and retry with the live key.
    try {
      const stale = await registration.pushManager.getSubscription();
      if (stale) await stale.unsubscribe();
    } catch {
      /* Continue with fresh key retry even if old subscription already cleared. */
    }
    const freshKey = await readVapidKey(true);
    return subscribeWithKey(freshKey);
  }
}

/** Drops the subscription locally and tells the collector to forget it. */
export async function unsubscribeFromPush(): Promise<void> {
  const subscription = await existingSubscription();
  if (!subscription) return;
  try {
    await fetch(endpoint("/api/push/unsubscribe"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
      keepalive: true,
      signal: typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(8_000) : undefined,
    });
  } catch {
    /* The server row expires on next send; the device still stops receiving. */
  }
  await subscription.unsubscribe();
}

interface SyncPayload {
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } } | null;
  /** Omit to keep the Worker's stored list; an array replaces it. */
  watches?: PushWatch[];
  kinds: PushAlertKinds;
  uid?: string;
  deviceId?: string;
  templates?: Partial<Record<string, string>>;
}

async function sendSync(body: SyncPayload): Promise<boolean> {
  try {
    const jsonBody = JSON.stringify(body);
    const response = await fetch(endpoint("/api/push/sync"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: jsonBody,
      keepalive: jsonBody.length < 60_000,
      signal: typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(8_000) : undefined,
    });
    return response.ok;
  } catch {
    /* Offline is not an error worth showing: the next scan retries. */
    return false;
  }
}

/**
 * Sends the current subscription plus the fixtures this account follows.
 *
 * Called whenever the scan lists change, not on a timer: the Worker polls on
 * its own schedule and only needs to be told *what* matters.
 */
export async function syncPushWatches(payload: Omit<SyncPayload, "subscription">): Promise<boolean> {
  const subscription = await existingSubscription();
  if (!subscription) return false;
  const json = subscription.toJSON();
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!json.endpoint || !p256dh || !auth) return false;

  return sendSync({
    subscription: { endpoint: json.endpoint, keys: { p256dh, auth } },
    watches: payload.watches,
    kinds: payload.kinds,
    uid: payload.uid,
    deviceId: payload.deviceId ?? pushDeviceId(),
    templates: payload.templates,
  });
}

/**
 * Registers this device without touching the stored fixtures.
 *
 * The subscription must exist in D1 before a test push can reach it, but a
 * test must not replace the watch list with an empty one — so the sync body
 * carries no `watches` field and the Worker keeps whatever is already there.
 */
export async function ensurePushSubscription(payload: {
  kinds: PushAlertKinds;
  uid?: string;
  templates?: Partial<Record<string, string>>;
}): Promise<boolean> {
  const subscription = await existingSubscription();
  if (!subscription) return false;
  const json = subscription.toJSON();
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!json.endpoint || !p256dh || !auth) return false;

  return sendSync({
    subscription: { endpoint: json.endpoint, keys: { p256dh, auth } },
    kinds: payload.kinds,
    uid: payload.uid,
    deviceId: pushDeviceId(),
    templates: payload.templates,
  });
}

export interface TestPushResult {
  ok: boolean;
  /** HTTP status from the collector; 0 means the request never landed. */
  status: number;
  detail?: string;
}

/** Test push so the reader can confirm the phone actually buzzes. */
export async function sendTestPush(): Promise<TestPushResult> {
  const subscription = await existingSubscription();
  if (!subscription) return { ok: false, status: 0, detail: "no-subscription" };
  try {
    const response = await fetch(endpoint("/api/push/test"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
    });
    if (response.ok) return { ok: true, status: response.status };
    const body = (await response.json().catch(() => null)) as
      | { error?: string; status?: number; provider?: string; detail?: string }
      | null;
    const prefix = body?.provider ? `${body.provider} ` : "";
    const detail = body?.status
      ? `${prefix}push ${body.status}${body.detail ? ` · ${body.detail}` : ""}`
      : body?.error || `HTTP ${response.status}`;
    return { ok: false, status: response.status, detail };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      detail: err instanceof Error ? err.message : "network",
    };
  }
}

export interface LocalDesktopNotificationInput {
  title: string;
  body: string;
  tag?: string;
  lang?: string;
}

/**
 * Displays an OS-level desktop notification while this tab is open, without
 * needing a PushManager/WNS/FCM subscription. Prefers the active Service Worker
 * registration's `showNotification` and falls back to `new Notification(...)`.
 */
export async function showLocalDesktopNotification(
  input: LocalDesktopNotificationInput
): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission !== "granted") return false;

  const icon = (() => {
    try {
      return new URL("icons/icon-192.png", `${window.location.origin}/`).href;
    } catch {
      return undefined;
    }
  })();

  const targetUrl = (() => {
    try {
      return new URL("./", window.location.href).href;
    } catch {
      return undefined;
    }
  })();

  const options: NotificationOptions = {
    body: input.body,
    icon,
    badge: icon,
    tag: input.tag || "odds-local-alert",
    lang: input.lang || "my",
    data: targetUrl ? { url: targetUrl, at: Date.now() } : undefined,
  };

  try {
    const registration = await findPushRegistration();
    if (registration && typeof registration.showNotification === "function") {
      await registration.showNotification(input.title, {
        ...options,
        ...(input.tag ? { renotify: true } : {}),
      } as NotificationOptions);
      return true;
    }
  } catch {
    /* Fall through to the window Notification constructor. */
  }

  try {
    const note = new Notification(input.title, options);
    note.onclick = () => {
      try {
        window.focus();
      } catch {
        /* Ignore focus restrictions. */
      }
      note.close();
    };
    return true;
  } catch {
    return false;
  }
}

export interface BroadcastPushPayload {
  id: string;
  title: string;
  body: string;
  tone: "info" | "important" | "promo" | "alert";
  linkUrl?: string;
  senderName?: string;
}

export interface BroadcastPushResponse {
  ok: boolean;
  sent: number;
  failed: number;
  pruned: number;
  total: number;
  status: number;
  error?: string;
}

/**
 * Triggers a closed-app Web Push fan-out for an admin custom broadcast notice.
 * Authenticated exclusively via the signed-in admin's Firebase Auth ID token
 * (no shared secret is shipped in client JavaScript).
 */
export async function sendBroadcastPush(
  payload: BroadcastPushPayload
): Promise<BroadcastPushResponse> {
  const attempt = async (forceRefresh: boolean): Promise<BroadcastPushResponse> => {
    const idToken = await getFirebaseIdToken(forceRefresh);
    if (!idToken) {
      return {
        ok: false,
        sent: 0,
        failed: 0,
        pruned: 0,
        total: 0,
        status: 401,
        error: "not-signed-in",
      };
    }

    try {
      const response = await withTimeout(
        fetch(endpoint("/api/push/broadcast"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            id: payload.id,
            title: payload.title,
            body: payload.body,
            tone: payload.tone,
            linkUrl: payload.linkUrl || "",
            senderName: payload.senderName || "",
          }),
        }),
        20_000,
        "broadcast-timeout"
      );

      const data = (await response.json().catch(() => null)) as
        | {
            ok?: boolean;
            sent?: number;
            failed?: number;
            pruned?: number;
            total?: number;
            error?: string;
          }
        | null;

      if (!response.ok || !data?.ok) {
        return {
          ok: false,
          sent: Number(data?.sent ?? 0),
          failed: Number(data?.failed ?? 0),
          pruned: Number(data?.pruned ?? 0),
          total: Number(data?.total ?? 0),
          status: response.status,
          error: data?.error || `HTTP ${response.status}`,
        };
      }

      return {
        ok: true,
        sent: Number(data.sent ?? 0),
        failed: Number(data.failed ?? 0),
        pruned: Number(data.pruned ?? 0),
        total: Number(data.total ?? 0),
        status: response.status,
      };
    } catch (err) {
      return {
        ok: false,
        sent: 0,
        failed: 0,
        pruned: 0,
        total: 0,
        status: 0,
        error: err instanceof Error ? err.message : "network",
      };
    }
  };

  const first = await attempt(false);
  if (!first.ok && first.status === 401 && first.error !== "not-signed-in") {
    return attempt(true);
  }
  return first;
}

