/**
 * Admin access control, stored centrally in D1.
 *
 * The app needs two things before it will open: the right *link* (a secret
 * path segment such as `/8TGV-JK9Y-R9XU`) and the right email + password.
 * Both live here rather than in the bundle, so knowing the domain and reading
 * the JavaScript gets nobody in — the Worker answers with a yes/no and never
 * hands the password back.
 *
 * The password is stored as SHA-256(salt + password). That is deliberately
 * cheap: this guards a personal dashboard, not a bank, and the real barrier is
 * that the code is not in the shipped bundle.
 *
 * Lifecycle:
 * - No row yet → the Worker seeds `ADMIN` / `admin` / `admin` on first read so
 *   there is always a way in. `isDefault` tells the UI to nag for a change.
 * - Generate → new link code + new password, returned exactly once.
 * - Set → operator picks their own link code and password.
 */

export interface AdminDatabase {
  prepare(query: string): {
    bind(...values: unknown[]): {
      all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }>;
      first<T = Record<string, unknown>>(): Promise<T | null>;
      run(): Promise<unknown>;
    };
    all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }>;
    first<T = Record<string, unknown>>(): Promise<T | null>;
    run(): Promise<unknown>;
  };
}

export interface AdminEnv {
  DB: AdminDatabase;
}

export const DEFAULT_LINK_CODE = "ADMIN";
export const DEFAULT_EMAIL = "admin";
export const DEFAULT_PASSWORD = "admin";

/** No 0/O/1/I/L: codes get read off one screen and typed on another. */
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export interface AdminRow {
  link_code: string;
  email: string;
  salt: string;
  password_hash: string;
  updated_at: number;
}

export interface AdminConfigView {
  ok: true;
  /** The only URL segment that may render the app. */
  linkCode: string;
  /** Shown in Settings so the operator knows which account to use. */
  email: string;
  /** True while the shipped defaults are still in place. */
  isDefault: boolean;
}

export interface AdminSecrets {
  linkCode: string;
  email: string;
  password: string;
}

export async function ensureAdminSchema(env: AdminEnv): Promise<void> {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS admin_access (
       id INTEGER PRIMARY KEY CHECK (id = 1),
       link_code TEXT NOT NULL,
       email TEXT NOT NULL,
       salt TEXT NOT NULL,
       password_hash TEXT NOT NULL,
       updated_at INTEGER NOT NULL
     )`
  ).run();
}

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) out += bytes[i].toString(16).padStart(2, "0");
  return out;
}

async function hashPassword(salt: string, password: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  return toHex(await crypto.subtle.digest("SHA-256", data));
}

function randomString(length: number): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  const limit = 256 - (256 % CODE_ALPHABET.length);
  let out = "";
  while (out.length < length) {
    crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      if (out.length >= length) break;
      if (byte < limit) out += CODE_ALPHABET[byte % CODE_ALPHABET.length];
    }
  }
  return out;
}

/** `XXXX-XXXX-XXXX`: long enough that guessing the URL is pointless. */
export function generateLinkCode(): string {
  return [randomString(4), randomString(4), randomString(4)].join("-");
}

export function generatePassword(): string {
  return generateLinkCode();
}

export function normalizeLink(value: string): string {
  return value.trim().replace(/^#/, "").replace(/^\/+|\/+$/g, "").toUpperCase();
}

/** Constant-time compare, so a wrong guess cannot be timed byte by byte. */
function safeEqual(a: string, b: string): boolean {
  const ab = new TextEncoder().encode(a);
  const bb = new TextEncoder().encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i += 1) diff |= ab[i] ^ bb[i];
  return diff === 0;
}

async function readRow(env: AdminEnv): Promise<AdminRow | null> {
  const row = await env.DB.prepare(
    "SELECT link_code, email, salt, password_hash, updated_at FROM admin_access WHERE id = 1"
  ).first<AdminRow>();
  return row ?? null;
}

/**
 * Reads the row and creates the shipped defaults if there is none. Every
 * caller goes through here, so a fresh database always has exactly one row.
 */
export async function loadAdminRow(env: AdminEnv): Promise<AdminRow> {
  await ensureAdminSchema(env);
  const existing = await readRow(env);
  if (existing) return existing;

  const salt = randomString(16);
  const row: AdminRow = {
    link_code: DEFAULT_LINK_CODE,
    email: DEFAULT_EMAIL,
    salt,
    password_hash: await hashPassword(salt, DEFAULT_PASSWORD),
    updated_at: Date.now(),
  };
  await env.DB.prepare(
    `INSERT INTO admin_access (id, link_code, email, salt, password_hash, updated_at)
     VALUES (1, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO NOTHING`
  )
    .bind(row.link_code, row.email, row.salt, row.password_hash, row.updated_at)
    .run();

  // A racing request may have won the insert; read back so both agree.
  return (await readRow(env)) ?? row;
}

export async function getAdminConfig(env: AdminEnv): Promise<AdminConfigView> {
  const row = await loadAdminRow(env);
  return {
    ok: true,
    linkCode: row.link_code,
    email: row.email,
    isDefault:
      normalizeLink(row.link_code) === DEFAULT_LINK_CODE &&
      row.email.toLowerCase() === DEFAULT_EMAIL &&
      (await hashPassword(row.salt, DEFAULT_PASSWORD)) === row.password_hash,
  };
}

/** All three must match: secret path, email, password. */
export async function verifyAdminAccess(
  env: AdminEnv,
  input: { linkCode: string; email: string; password: string }
): Promise<boolean> {
  const row = await loadAdminRow(env);
  const linkOk = safeEqual(normalizeLink(input.linkCode), normalizeLink(row.link_code));
  const emailOk = safeEqual(input.email.trim().toLowerCase(), row.email.toLowerCase());
  const passwordOk = safeEqual(
    await hashPassword(row.salt, input.password),
    row.password_hash
  );
  // Evaluate all three first so a wrong email costs the same time as a wrong
  // password; only then report the combined answer.
  return linkOk && emailOk && passwordOk;
}

async function writeRow(env: AdminEnv, next: AdminSecrets): Promise<void> {
  const salt = randomString(16);
  await env.DB.prepare(
    `INSERT INTO admin_access (id, link_code, email, salt, password_hash, updated_at)
     VALUES (1, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       link_code = excluded.link_code,
       email = excluded.email,
       salt = excluded.salt,
       password_hash = excluded.password_hash,
       updated_at = excluded.updated_at`
  )
    .bind(
      normalizeLink(next.linkCode),
      next.email.trim(),
      salt,
      await hashPassword(salt, next.password),
      Date.now()
    )
    .run();
}

/**
 * Operator-chosen credentials. The current password is required so a borrowed
 * unlocked tab cannot be used to lock the owner out.
 */
export async function setAdminAccess(
  env: AdminEnv,
  currentPassword: string,
  next: AdminSecrets
): Promise<{ ok: boolean; error?: string }> {
  const row = await loadAdminRow(env);
  if (!safeEqual(await hashPassword(row.salt, currentPassword), row.password_hash)) {
    return { ok: false, error: "Current password is wrong." };
  }
  if (!normalizeLink(next.linkCode)) return { ok: false, error: "Link code is empty." };
  if (!next.email.trim()) return { ok: false, error: "Email is empty." };
  if (next.password.trim().length < 4) {
    return { ok: false, error: "Password must be at least 4 characters." };
  }
  await writeRow(env, next);
  return { ok: true };
}

/**
 * Brand-new random link code and password. Returns them once: they are hashed
 * on the way in, so this is the only moment they exist in plain text.
 */
export async function rotateAdminAccess(
  env: AdminEnv,
  currentPassword: string
): Promise<{ ok: boolean; error?: string; secrets?: AdminSecrets }> {
  const row = await loadAdminRow(env);
  if (!safeEqual(await hashPassword(row.salt, currentPassword), row.password_hash)) {
    return { ok: false, error: "Current password is wrong." };
  }
  const secrets: AdminSecrets = {
    linkCode: generateLinkCode(),
    email: row.email,
    password: generatePassword(),
  };
  await writeRow(env, secrets);
  return { ok: true, secrets };
}
