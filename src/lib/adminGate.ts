/**
 * Admin gate: the app opens only through a secret link and a password.
 *
 * Both are checked in the collector Worker against D1, never here. This module
 * only carries the request and remembers, per device, that this browser was
 * already let in. Nothing secret is bundled: reading this file tells you the
 * endpoint, not the code.
 *
 * Two locks, checked in this order:
 * 1. The URL path must be the link code, e.g. `/#/8TGV-JK9Y-R9XU`. Visiting the
 *    bare root shows "not found" even with the right password.
 * 2. Email + password, verified by `POST /api/admin/verify`.
 *
 * The session is local and is re-validated against the path on every load, so
 * dropping to the bare host re-locks the app.
 */

/** The entry link shipped with the build. Used until an operator changes it. */
export const DEFAULT_ADMIN_LINK = "ADMIN";
export const DEFAULT_ADMIN_EMAIL = "admin";

const SESSION_KEY = "odds_admin_session_v1";
const EMAIL_KEY = "odds_admin_email_v1";
const LINK_KEY = "odds_admin_link_code_v1";
const LOCAL_CODE_KEY = "odds_admin_code_v1";
/** Cached `isDefault` from the Worker, so the UI can nag without a fetch. */
const DEFAULT_FLAG_KEY = "odds_admin_is_default_v1";

export interface AdminConfig {
  linkCode: string;
  email: string;
  isDefault: boolean;
}

export interface AdminSecrets {
  linkCode: string;
  email: string;
  password: string;
}

/**
 * Same rule as `pushAlerts.resolveBase`: the Worker URL when configured, the
 * site's own origin otherwise (Vercel proxies `/api/*` to the handler).
 */
function resolveBase(): string {
  const configured = String(import.meta.env.VITE_MIX555_SYNC_URL ?? "").trim();
  if (configured) return configured.replace(/\/+$/, "");
  return "";
}

function read(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    const trimmed = raw?.trim();
    return trimmed ? trimmed : null;
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* private mode / quota: the gate falls back to the defaults next load */
  }
}

function remove(key: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** Codes are typed with stray spaces and in any case, so compare loosely. */
export function normalizeLink(value: string): string {
  return value
    .trim()
    .replace(/^#!?\/?/, "")
    .replace(/^\/+|\/+$/g, "")
    .toUpperCase();
}

/** The link code last seen from the Worker, or the shipped default. */
export function loadAdminLink(): string {
  return read(LINK_KEY) ?? DEFAULT_ADMIN_LINK;
}

export function loadAdminEmail(): string {
  return read(EMAIL_KEY) ?? DEFAULT_ADMIN_EMAIL;
}

/** True while the shipped default is still in use — the UI nags about this. */
export function isAdminLinkDefault(): boolean {
  return normalizeLink(loadAdminLink()) === DEFAULT_ADMIN_LINK;
}

/**
 * Whether the Worker is still serving the shipped defaults. Prefers the cached
 * answer from the last `/api/admin/config` call and falls back to comparing the
 * link alone, so the gate can render before any network round-trip.
 */
export function isAdminDefaultConfig(): boolean {
  const cached = read(DEFAULT_FLAG_KEY);
  if (cached === "1") return true;
  if (cached === "0") return false;
  return isAdminLinkDefault();
}

/**
 * The link segment the visitor actually opened.
 *
 * Static hosts (Vercel, GitHub Pages) answer a bare `/CODE` with their own
 * 404 page before the app is ever loaded, so the secret lives after `#`,
 * which only the browser sees: `https://host/#/8TGV-JK9Y-R9XU`. A plain path
 * is still read first, so localhost dev and any future rewrite keep working.
 */
export function adminLinkFromLocation(): string {
  if (typeof window === "undefined") return "";
  const { hash, pathname } = window.location;
  if (hash && hash.length > 1) {
    const fromHash = normalizeLink(hash);
    if (fromHash) return fromHash;
  }
  return normalizeLink(pathname);
}

export function matchesAdminLink(candidate: string, expected = loadAdminLink()): boolean {
  const want = normalizeLink(expected);
  if (!want) return false;
  return normalizeLink(candidate) === want;
}

/** Whether the URL in the address bar is the one secret link. */
export function adminLinkMatchesLocation(expected = loadAdminLink()): boolean {
  return matchesAdminLink(adminLinkFromLocation(), expected);
}

/**
 * Full URL a second device needs, e.g. `https://host/#/8TGV-JK9Y-R9XU`.
 *
 * The code sits after `#` so a static host never sees it and never answers
 * with its own 404 before the app has a chance to run.
 */
export function buildAdminLink(
  linkCode = loadAdminLink(),
  baseUrl = typeof window === "undefined" ? "" : window.location.origin
): string {
  return `${baseUrl.replace(/\/+$/, "")}/#/${normalizeLink(linkCode)}`;
}

export function isAdminSession(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

/** A saved session only counts while the address bar is still the secret link. */
export function isAdminUnlocked(): boolean {
  return isAdminSession() && adminLinkMatchesLocation();
}

function setSession(on: boolean) {
  if (typeof window === "undefined") return;
  try {
    if (on) window.localStorage.setItem(SESSION_KEY, "1");
    else window.localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

export function lockAdmin() {
  setSession(false);
}

async function postJson<T>(path: string, body: unknown): Promise<T | null> {
  const url = `${resolveBase()}${path}`;
  console.log("[admin] postJson ->", url);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    console.log("[admin] postJson status", res.status);
    return (await res.json().catch(() => null)) as T | null;
  } catch (error) {
    console.log("[admin] postJson threw", String(error));
    return null;
  }
}

/**
 * Reads the current link/email from the Worker so the gate knows which path
 * to accept. A network failure is not fatal: the last known code, or the
 * shipped default, keeps the operator able to get in.
 */
export async function fetchAdminConfig(): Promise<AdminConfig | null> {
  try {
    const res = await fetch(`${resolveBase()}/api/admin/config`, { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<AdminConfig> & { ok?: boolean };
    if (!data?.linkCode) return null;
    const config: AdminConfig = {
      linkCode: normalizeLink(data.linkCode),
      email: String(data.email ?? DEFAULT_ADMIN_EMAIL),
      isDefault: Boolean(data.isDefault),
    };
    write(LINK_KEY, config.linkCode);
    write(EMAIL_KEY, config.email);
    write(DEFAULT_FLAG_KEY, config.isDefault ? "1" : "0");
    return config;
  } catch {
    return null;
  }
}

export interface AdminUnlockResult {
  ok: boolean;
  /** Set when the Worker could not be reached, so the UI can say so. */
  offline?: boolean;
}

/**
 * Verifies the three secrets with the Worker and, on success, unlocks this
 * device. The local password is never stored.
 */
export async function unlockAdmin(
  email: string,
  password: string,
  linkCode = loadAdminLink()
): Promise<AdminUnlockResult> {
  const data = await postJson<{ ok?: boolean; error?: string }>("/api/admin/verify", {
    linkCode,
    email,
    password,
  });
  if (!data) return { ok: false, offline: true };
  if (!data.ok) return { ok: false };
  setSession(true);
  write(EMAIL_KEY, email.trim() || DEFAULT_ADMIN_EMAIL);
  write(LINK_KEY, normalizeLink(linkCode));
  // An old device-local code would otherwise keep nagging about "default".
  remove(LOCAL_CODE_KEY);
  return { ok: true };
}

export interface AdminChangeResult {
  ok: boolean;
  error?: string;
  offline?: boolean;
  secrets?: AdminSecrets;
}

/** Operator-chosen link, email and password. Needs the current password. */
export async function setAdminCredentials(
  currentPassword: string,
  next: AdminSecrets
): Promise<AdminChangeResult> {
  const data = await postJson<{ ok?: boolean; error?: string }>("/api/admin/set", {
    currentPassword,
    ...next,
  });
  if (!data) return { ok: false, offline: true };
  if (!data.ok) return { ok: false, error: data.error };
  write(LINK_KEY, normalizeLink(next.linkCode));
  write(EMAIL_KEY, next.email.trim());
  return { ok: true };
}

/** Fresh random link + password, returned once by the Worker. */
export async function rotateAdminCredentials(
  currentPassword: string
): Promise<AdminChangeResult> {
  const data = await postJson<{ ok?: boolean; error?: string } & Partial<AdminSecrets>>(
    "/api/admin/rotate",
    { currentPassword }
  );
  if (!data) return { ok: false, offline: true };
  if (!data.ok || !data.linkCode || !data.password) {
    return { ok: false, error: data.error };
  }
  const secrets: AdminSecrets = {
    linkCode: data.linkCode,
    email: String(data.email ?? loadAdminEmail()),
    password: data.password,
  };
  write(LINK_KEY, normalizeLink(secrets.linkCode));
  write(EMAIL_KEY, secrets.email);
  return { ok: true, secrets };
}
