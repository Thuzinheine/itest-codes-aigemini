/**
 * Closed-app alerts: Web Push from inside the collector Worker.
 *
 * The browser cannot raise a notification once its tab is gone, so this file
 * gives the existing 1-minute cron a second job: after it has collected fresh
 * data it compares the day's live fixtures against what each subscribed device
 * last saw and pushes only what actually changed.
 *
 * Everything the sender needs lives in D1 next to the odds tables:
 * - `push_subscriptions` one row per device (endpoint + encryption keys).
 * - `push_watches` which fixtures that device follows.
 * - `push_sent` a short-lived dedupe ledger so a retried cron never buzzes twice.
 * - `mix555_meta` keeps the VAPID key pair, generated on first use.
 *
 * The VAPID key never leaves D1 and no dashboard secret is required: the
 * Worker can create the pair with Web Crypto, which is exactly what a push
 * service expects.
 */
import {
  LIVESCORES_BASE,
  normalizeLiveScores,
  toIsoDate,
  toUpstreamDate,
  type LiveMatch,
  type LiveScoresPayload,
} from "../../../lib/livescores.ts";
import {
  DEFAULT_ALERT_TEMPLATES_MM,
  normalizeAlertTemplates,
  parseAlertTemplatesJson,
  renderAlertTemplate,
} from "../../../lib/alertTemplates.ts";

/** The subset of the D1 binding this module needs. */
export interface PushDatabase {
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
  batch(statements: unknown[]): Promise<unknown>;
}

export interface PushEnv {
  DB: PushDatabase;
  /** Human contact for the push service, e.g. a mailto: address. */
  VAPID_SUBJECT?: string;
}

export interface PushWatchRow {
  subscription_id: string;
  watch_key: string;
  home: string;
  away: string;
  league: string;
  start_time: string;
  last_status: string;
  last_home: number | null;
  last_away: number | null;
  last_min: number | null;
}

export interface PushSubscriptionRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  uid: string;
  enabled: number;
  kickoff: number;
  score: number;
  finished: number;
  odds: number;
  templates_json?: string;
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS push_subscriptions (
     id TEXT PRIMARY KEY,
     endpoint TEXT NOT NULL,
     p256dh TEXT NOT NULL,
     auth TEXT NOT NULL,
     uid TEXT NOT NULL DEFAULT '',
     enabled INTEGER NOT NULL DEFAULT 1,
     kickoff INTEGER NOT NULL DEFAULT 1,
     score INTEGER NOT NULL DEFAULT 1,
     finished INTEGER NOT NULL DEFAULT 1,
      odds INTEGER NOT NULL DEFAULT 0,
      templates_json TEXT NOT NULL DEFAULT '',
      device_id TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
  `CREATE INDEX IF NOT EXISTS idx_push_subs_uid ON push_subscriptions(uid)`,
  `CREATE TABLE IF NOT EXISTS push_watches (
     subscription_id TEXT NOT NULL,
     watch_key TEXT NOT NULL,
     home TEXT NOT NULL DEFAULT '',
     away TEXT NOT NULL DEFAULT '',
     league TEXT NOT NULL DEFAULT '',
     start_time TEXT NOT NULL DEFAULT '',
     last_status TEXT NOT NULL DEFAULT '',
     last_home INTEGER,
     last_away INTEGER,
     last_min INTEGER,
     updated_at INTEGER NOT NULL,
     PRIMARY KEY (subscription_id, watch_key)
   )`,
  `CREATE TABLE IF NOT EXISTS push_sent (
     id TEXT PRIMARY KEY,
     at_ms INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_push_sent_at ON push_sent(at_ms)`,
];

let schemaReady = false;

/**
 * Creates the push tables once per isolate.
 *
 * The D1 token used during development could only read, so the tables cannot
 * be created from a laptop. Doing it here means a deploy is the only step a
 * person has to perform: the first request or cron tick builds its own storage.
 */

/**
 * The four odds tables, mirroring `schema.sql`.
 *
 * A deploy alone cannot create them — the person pasting the bundle has no
 * terminal — so the Worker builds them on its first request or cron tick. They
 * are byte-identical to the checked-in schema, so a database created either way
 * stays compatible.
 */
const BASE_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS mix555_slates (
     collection_id INTEGER PRIMARY KEY,
     slate_date TEXT NOT NULL DEFAULT '',
     first_seen_at INTEGER NOT NULL,
     last_seen_at INTEGER NOT NULL,
     match_count INTEGER NOT NULL DEFAULT 0,
     last_payload_json TEXT NOT NULL DEFAULT '[]'
   )`,
  `CREATE TABLE IF NOT EXISTS mix555_matches (
     collection_id INTEGER NOT NULL,
     mix555_id INTEGER NOT NULL,
     home_team TEXT NOT NULL DEFAULT '',
     away_team TEXT NOT NULL DEFAULT '',
     league TEXT NOT NULL DEFAULT '',
     start_time TEXT NOT NULL DEFAULT '',
     opening_body TEXT NOT NULL DEFAULT '',
     opening_goal TEXT NOT NULL DEFAULT '',
     opening_home_upper INTEGER NOT NULL DEFAULT 1,
     opening_at INTEGER NOT NULL,
     last_body TEXT NOT NULL DEFAULT '',
     last_goal TEXT NOT NULL DEFAULT '',
     last_home_upper INTEGER NOT NULL DEFAULT 1,
     last_updated_at INTEGER NOT NULL,
     change_count INTEGER NOT NULL DEFAULT 0,
     raw_json TEXT NOT NULL DEFAULT '{}',
     PRIMARY KEY (collection_id, mix555_id)
   )`,
  `CREATE INDEX IF NOT EXISTS idx_mix555_matches_collection
     ON mix555_matches (collection_id, start_time)`,
  `CREATE TABLE IF NOT EXISTS mix555_changes (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     collection_id INTEGER NOT NULL,
     mix555_id INTEGER NOT NULL,
     at_ms INTEGER NOT NULL,
     kind TEXT NOT NULL CHECK (kind IN ('body', 'goal', 'side')),
     from_val TEXT NOT NULL DEFAULT '',
     to_val TEXT NOT NULL DEFAULT ''
   )`,
  `CREATE INDEX IF NOT EXISTS idx_mix555_changes_lookup
     ON mix555_changes (collection_id, mix555_id, at_ms DESC, id DESC)`,
  `CREATE TABLE IF NOT EXISTS mix555_meta (
     key TEXT PRIMARY KEY,
     value TEXT NOT NULL
   )`,
];

let baseSchemaReady = false;

/**
 * Creates the odds tables plus the push tables, once per isolate.
 *
 * Every write path starts here, so a fresh database fills itself in without a
 * separate SQL step. `IF NOT EXISTS` makes the repeated calls free.
 */
export async function ensureBaseSchema(env: PushEnv): Promise<void> {
  if (!baseSchemaReady) {
    for (const statement of BASE_SCHEMA) {
      await env.DB.prepare(statement).run();
    }
    baseSchemaReady = true;
  }
  await ensurePushSchema(env);
}

/**
 * Creates the push tables and verifies they really exist.
 *
 * The `schemaReady` flag is per isolate, and an isolate can be reused after the
 * database behind the binding changed - a deploy that swaps the D1 database
 * leaves the flag true while the new database has no tables at all. Every
 * caller then fails on the first query, so the flag is only trusted after a
 * cheap read confirms the tables are there.
 */
export async function ensurePushSchema(env: PushEnv): Promise<void> {
  if (schemaReady) {
    const probe = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'push_subscriptions'"
    ).first<{ name: string }>();
    if (probe?.name) return;
    schemaReady = false;
  }
  for (const statement of SCHEMA_STATEMENTS) {
    await env.DB.prepare(statement).run();
  }
  // Safe additive migrations for existing live D1 databases created before these columns existed.
  try {
    await env.DB.prepare(
      "ALTER TABLE push_subscriptions ADD COLUMN templates_json TEXT NOT NULL DEFAULT ''"
    ).run();
  } catch {
    /* Column already exists on upgraded databases. */
  }
  try {
    await env.DB.prepare(
      "ALTER TABLE push_subscriptions ADD COLUMN device_id TEXT NOT NULL DEFAULT ''"
    ).run();
  } catch {
    /* Column already exists on upgraded databases. */
  }
  try {
    await env.DB.prepare(
      "CREATE INDEX IF NOT EXISTS idx_push_subs_device ON push_subscriptions(device_id)"
    ).run();
  } catch {
    /* Index creation is best-effort on older sqlite builds. */
  }
  schemaReady = true;
}

/**
 * Read-only health report for the push layer.
 *
 * The browser cannot tell whether its subscription actually reached D1, and a
 * missing table looks exactly like a missing subscription from the outside.
 * This exposes the table list and the row counts so a failure names itself.
 */
export async function pushStats(env: PushEnv): Promise<{
  tables: string[];
  subscriptions: number;
  enabled: number;
  watches: number;
  sent: number;
  vapid: boolean;
  byProvider: Record<PushProvider, number>;
}> {
  await ensureBaseSchema(env);
  const tableRows = await env.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'push_%' ORDER BY name"
  ).all<{ name: string }>();
  const tables = (tableRows.results ?? []).map((row) => row.name);

  const count = async (sql: string): Promise<number> => {
    const row = await env.DB.prepare(sql).first<{ n: number }>();
    return Number(row?.n ?? 0);
  };

  const [subscriptions, enabled, watches, sent, endpointRows] = await Promise.all([
    count("SELECT COUNT(*) AS n FROM push_subscriptions"),
    count("SELECT COUNT(*) AS n FROM push_subscriptions WHERE enabled = 1"),
    count("SELECT COUNT(*) AS n FROM push_watches"),
    count("SELECT COUNT(*) AS n FROM push_sent"),
    env.DB.prepare("SELECT endpoint FROM push_subscriptions WHERE enabled = 1").all<{
      endpoint: string;
    }>(),
  ]);

  const byProvider: Record<PushProvider, number> = {
    wns: 0,
    fcm: 0,
    apns: 0,
    mozilla: 0,
    other: 0,
  };
  for (const row of endpointRows.results ?? []) {
    byProvider[detectPushProvider(row.endpoint)] += 1;
  }

  const keyRow = await env.DB.prepare(
    "SELECT value FROM mix555_meta WHERE key = 'vapid_private_jwk'"
  ).first<{ value: string }>();

  return {
    tables,
    subscriptions,
    enabled,
    watches,
    sent,
    vapid: Boolean(keyRow?.value),
    byProvider,
  };
}

/* ------------------------------------------------------------------ */
/* VAPID                                                              */
/* ------------------------------------------------------------------ */

export interface VapidKeys {
  /** `base64url` uncompressed P-256 point, handed to the browser. */
  publicKey: string;
  /** Private JWK, kept in D1 and never returned to a client. */
  privateJwk: JsonWebKey;
}

function b64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function publicKeyFromJwk(jwk: JsonWebKey): string {
  const x = jwk.x ?? "";
  const y = jwk.y ?? "";
  const decode = (value: string): Uint8Array => {
    const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  };
  const point = new Uint8Array(65);
  point[0] = 4;
  point.set(decode(x), 1);
  point.set(decode(y), 33);
  return b64url(point);
}

async function readMeta(env: PushEnv, key: string): Promise<string | null> {
  const row = await env.DB.prepare("SELECT value FROM mix555_meta WHERE key = ?")
    .bind(key)
    .first<{ value: string }>();
  return row ? row.value : null;
}

async function writeMeta(env: PushEnv, key: string, value: string): Promise<void> {
  await env.DB.prepare(
    "INSERT INTO mix555_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  )
    .bind(key, value)
    .run();
}

/**
 * Reads the VAPID pair, creating it the first time.
 *
 * Generating instead of asking for a secret keeps the deploy to one paste. The
 * pair is stable afterwards because it is stored, so existing subscriptions
 * keep working across deploys.
 */
export async function getVapidKeys(env: PushEnv): Promise<VapidKeys> {
  const [pub, priv] = await Promise.all([
    readMeta(env, "vapid_public_key"),
    readMeta(env, "vapid_private_jwk"),
  ]);
  if (pub && priv) {
    try {
      return { publicKey: pub, privateJwk: JSON.parse(priv) as JsonWebKey };
    } catch {
      /* A corrupt row is regenerated below rather than wedging every send. */
    }
  }

  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
    "verify",
  ]);
  const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const publicJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  const publicKey = publicKeyFromJwk(publicJwk);
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO mix555_meta (key, value) VALUES ('vapid_public_key', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(publicKey),
    env.DB.prepare(
      "INSERT INTO mix555_meta (key, value) VALUES ('vapid_private_jwk', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(JSON.stringify(privateJwk)),
  ]);
  return { publicKey, privateJwk };
}


/* ------------------------------------------------------------------ */
/* Subscription registration                                          */
/* ------------------------------------------------------------------ */

export interface PushSyncWatch {
  key: string;
  home?: string;
  away?: string;
  league?: string;
  start?: string;
}

export interface PushSyncBody {
  subscription?: { endpoint: string; keys?: { p256dh?: string; auth?: string } } | null;
  watches?: PushSyncWatch[];
  kinds?: { kickoff?: boolean; score?: boolean; finished?: boolean; odds?: boolean };
  uid?: string;
  /** Random id kept in localStorage so a re-subscribed browser replaces its old row. */
  deviceId?: string;
  templates?: Record<string, unknown>;
}

/**
 * A stable row id for an endpoint.
 *
 * The endpoint itself is a long URL and makes a poor primary key, so it is
 * hashed. The hash only needs to be stable within this Worker, which SHA-256
 * gives us without a dependency.
 */
export async function pushIdFor(endpoint: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0");
  return hex.slice(0, 40);
}

export interface PushSaveResult {
  subscriptionId: string;
  watches: number;
}

/**
 * Upserts one device and replaces its watch list.
 *
 * Replacing rather than merging is deliberate: the client always sends the full
 * set of fixtures its scan currently shows, so a fixture that dropped out of
 * the list must stop alerting too.
 */
export async function savePushSubscription(
  env: PushEnv,
  input: {
    endpoint: string;
    p256dh: string;
    auth: string;
    uid: string;
    deviceId?: string;
    kinds?: { kickoff?: boolean; score?: boolean; finished?: boolean; odds?: boolean };
    /**
     * The full fixture list to follow. Omit it to register the device without
     * touching the stored list — the test button uses that so checking whether
     * a phone buzzes can never wipe the fixtures it was watching.
     */
    watches?: PushSyncWatch[];
    /** Optional per-device custom text & emoji templates for auto alerts. */
    templates?: Record<string, unknown>;
  }
): Promise<PushSaveResult> {
  const now = Date.now();
  const id = await pushIdFor(input.endpoint);
  const kinds = input.kinds ?? {};
  const deviceId = String(input.deviceId ?? "").trim().slice(0, 80);
  const hasTemplates = Boolean(input.templates && typeof input.templates === "object");
  const templatesJson = hasTemplates
    ? JSON.stringify(normalizeAlertTemplates(input.templates, DEFAULT_ALERT_TEMPLATES_MM))
    : "";

  await env.DB.prepare(
    `INSERT INTO push_subscriptions
       (id, endpoint, p256dh, auth, uid, enabled, kickoff, score, finished, odds, templates_json, device_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       p256dh = excluded.p256dh,
       auth = excluded.auth,
       uid = excluded.uid,
       enabled = 1,
       kickoff = excluded.kickoff,
       score = excluded.score,
       finished = excluded.finished,
       odds = excluded.odds,
       templates_json = CASE WHEN excluded.templates_json != '' THEN excluded.templates_json ELSE push_subscriptions.templates_json END,
       device_id = CASE WHEN excluded.device_id != '' THEN excluded.device_id ELSE push_subscriptions.device_id END,
       updated_at = excluded.updated_at`
  )
    .bind(
      id,
      input.endpoint,
      input.p256dh,
      input.auth,
      input.uid,
      kinds.kickoff === false ? 0 : 1,
      kinds.score === false ? 0 : 1,
      kinds.finished === false ? 0 : 1,
      kinds.odds ? 1 : 0,
      templatesJson,
      deviceId,
      now,
      now
    )
    .run();

  // A re-subscribed browser produces a fresh endpoint. Drop the same device's
  // previous row (and its watches) so one phone or PC never gets every alert twice.
  if (deviceId) {
    const duplicates = await env.DB.prepare(
      "SELECT id FROM push_subscriptions WHERE device_id = ? AND id != ?"
    )
      .bind(deviceId, id)
      .all<{ id: string }>();
    const staleIds = (duplicates.results ?? []).map((row) => row.id);
    if (staleIds.length > 0) {
      const cleanup: unknown[] = [];
      for (const staleId of staleIds) {
        cleanup.push(
          env.DB.prepare("DELETE FROM push_watches WHERE subscription_id = ?").bind(staleId)
        );
        cleanup.push(env.DB.prepare("DELETE FROM push_subscriptions WHERE id = ?").bind(staleId));
      }
      await env.DB.batch(cleanup);
    }
  }

  if (!Array.isArray(input.watches)) {
    const existing = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM push_watches WHERE subscription_id = ?"
    )
      .bind(id)
      .first<{ n: number }>();
    return { subscriptionId: id, watches: Number(existing?.n ?? 0) };
  }

  const normalized: Array<{ key: string; home: string; away: string; league: string; start: string }> = [];
  const seen = new Set<string>();
  for (const watch of input.watches) {
    const key = String(watch?.key ?? "").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    normalized.push({
      key,
      home: String(watch.home ?? ""),
      away: String(watch.away ?? ""),
      league: String(watch.league ?? ""),
      start: String(watch.start ?? ""),
    });
  }

  // Diff against existing watches to avoid delete+reinsert churn (saves D1 row writes).
  const existingWatches = await env.DB.prepare(
    "SELECT watch_key, home, away, league, start_time FROM push_watches WHERE subscription_id = ?"
  )
    .bind(id)
    .all<{ watch_key: string; home: string; away: string; league: string; start_time: string }>();
  const existingByKey = new Map<string, { home: string; away: string; league: string; start: string }>();
  for (const row of existingWatches.results ?? []) {
    const key = String(row.watch_key ?? "");
    if (!key) continue;
    existingByKey.set(key, {
      home: String(row.home ?? ""),
      away: String(row.away ?? ""),
      league: String(row.league ?? ""),
      start: String(row.start_time ?? ""),
    });
  }

  const incomingKeys = new Set(normalized.map((w) => w.key));
  const statements: unknown[] = [];

  for (const [key] of existingByKey) {
    if (!incomingKeys.has(key)) {
      statements.push(
        env.DB.prepare("DELETE FROM push_watches WHERE subscription_id = ? AND watch_key = ?").bind(id, key)
      );
    }
  }

  for (const watch of normalized) {
    const prev = existingByKey.get(watch.key);
    if (!prev) {
      statements.push(
        env.DB.prepare(
          `INSERT INTO push_watches
             (subscription_id, watch_key, home, away, league, start_time,
              last_status, last_home, last_away, last_min, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, '', NULL, NULL, NULL, ?)
           ON CONFLICT(subscription_id, watch_key) DO NOTHING`
        ).bind(id, watch.key, watch.home, watch.away, watch.league, watch.start, now)
      );
      continue;
    }
    const changed =
      prev.home !== watch.home ||
      prev.away !== watch.away ||
      prev.league !== watch.league ||
      prev.start !== watch.start;
    if (changed) {
      statements.push(
        env.DB.prepare(
          `UPDATE push_watches
           SET home = ?, away = ?, league = ?, start_time = ?, updated_at = ?
           WHERE subscription_id = ? AND watch_key = ?`
        ).bind(watch.home, watch.away, watch.league, watch.start, now, id, watch.key)
      );
    }
  }

  for (let i = 0; i < statements.length; i += 80) {
    await env.DB.batch(statements.slice(i, i + 80));
  }

  return { subscriptionId: id, watches: normalized.length };
}

/* ------------------------------------------------------------------ */
/* Sending                                                            */
/* ------------------------------------------------------------------ */

export interface PushMessageBody {
  title: string;
  body: string;
  tag?: string;
  url?: string;
  lang?: string;
  appName?: string;
}

/* ------------------------------------------------------------------ */
/* Web Push wire format (RFC 8291 aes128gcm + RFC 8292 VAPID)         */
/* ------------------------------------------------------------------ */

function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const part of parts) total += part.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function utf8(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

/**
 * One-block HKDF-Expand output (≤ 32 bytes) built on HMAC-SHA256.
 *
 * WebCrypto has HKDF in `deriveBits`, but the extract and expand steps here
 * take raw byte arrays for both salt and info, which HMAC expresses directly.
 */
async function hmacSha256(keyBytes: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes as unknown as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, data as unknown as BufferSource);
  return new Uint8Array(signature);
}

const HKDF_INFO_SUFFIX = new Uint8Array([1]);

/**
 * Encrypts a push payload as an RFC 8291 `aes128gcm` message body.
 *
 * The old `aesgcm` draft (Content-Encoding: aesgcm + Crypto-Key) is answered
 * with 201 by Apple's push service and then silently dropped by iOS Safari,
 * which only implements the final RFC 8291 record format. That is why this
 * writes the body and header itself rather than handing off to a builder.
 */
export async function encryptWebPushPayload(
  keys: { p256dh: string; auth: string },
  payload: Uint8Array
): Promise<Uint8Array> {
  const uaPublic = decodeBase64Url(keys.p256dh);
  const authSecret = decodeBase64Url(keys.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 0x04) {
    throw new Error("invalid p256dh key");
  }
  if (authSecret.length !== 16) {
    throw new Error("invalid auth secret");
  }

  const local = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits",
  ])) as CryptoKeyPair;
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", local.publicKey));
  const uaKey = await crypto.subtle.importKey(
    "raw",
    uaPublic as unknown as BufferSource,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    []
  );
  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, local.privateKey, 256)
  );

  // PRK_key = HMAC-SHA-256(auth_secret, ecdh_secret)
  const prkKey = await hmacSha256(authSecret, sharedSecret);
  // key_info = "WebPush: info" || 0x00 || ua_public || as_public
  const keyInfo = concatBytes(utf8("WebPush: info\0"), uaPublic, asPublic);
  // IKM = HMAC-SHA-256(PRK_key, key_info || 0x01)
  const ikm = await hmacSha256(prkKey, concatBytes(keyInfo, HKDF_INFO_SUFFIX));

  const salt = crypto.getRandomValues(new Uint8Array(16));
  // PRK = HMAC-SHA-256(salt, IKM)
  const prk = await hmacSha256(salt, ikm);

  const cekBlock = await hmacSha256(
    prk,
    concatBytes(utf8("Content-Encoding: aes128gcm\0"), HKDF_INFO_SUFFIX)
  );
  const nonceBlock = await hmacSha256(
    prk,
    concatBytes(utf8("Content-Encoding: nonce\0"), HKDF_INFO_SUFFIX)
  );
  const cek = cekBlock.slice(0, 16);
  const nonce = nonceBlock.slice(0, 12);

  const aesKey = await crypto.subtle.importKey(
    "raw",
    cek as unknown as BufferSource,
    { name: "AES-GCM" },
    false,
    ["encrypt"]
  );
  // 0x02 marks the final (only) record.
  const record = concatBytes(payload, new Uint8Array([2]));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce as unknown as BufferSource },
      aesKey,
      record as unknown as BufferSource
    )
  );

  // Header: salt(16) || rs(4, big-endian) || idlen(1) || keyid(65)
  const recordSize = 4096;
  const header = new Uint8Array(16 + 4 + 1 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, recordSize, false);
  header[20] = asPublic.length;
  header.set(asPublic, 21);

  return concatBytes(header, ciphertext);
}

/** ES256 JWT in the `vapid t=…, k=…` Authorization header form. */
export async function createVapidAuthorization(
  privateJwk: JsonWebKey,
  publicKey: string,
  endpoint: string,
  subject: string,
  nowMs: number = Date.now()
): Promise<string> {
  const header = b64url(utf8(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64url(
    utf8(
      JSON.stringify({
        aud: new URL(endpoint).origin,
        exp: Math.floor(nowMs / 1000) + 12 * 60 * 60,
        sub: subject,
      })
    )
  );
  const signingInput = `${header}.${claims}`;
  const key = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", x: privateJwk.x, y: privateJwk.y, d: privateJwk.d },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      utf8(signingInput) as unknown as BufferSource
    )
  );
  return `vapid t=${signingInput}.${b64url(signature)}, k=${publicKey}`;
}

const DEFAULT_VAPID_SUBJECT = "https://itest-codes-ai-pi.vercel.app";

export type PushProvider = "wns" | "fcm" | "apns" | "mozilla" | "other";

export function detectPushProvider(endpoint: string): PushProvider {
  let host = "";
  try {
    host = new URL(endpoint).hostname.toLowerCase();
  } catch {
    return "other";
  }
  if (host === "notify.windows.com" || host.endsWith(".notify.windows.com")) return "wns";
  if (host === "fcm.googleapis.com" || host === "android.googleapis.com") return "fcm";
  if (host === "web.push.apple.com" || host.endsWith(".push.apple.com")) return "apns";
  if (host.endsWith(".push.services.mozilla.com")) return "mozilla";
  return "other";
}

/**
 * Builds outbound Web Push request headers.
 *
 * Microsoft Edge on Windows delivers through WNS (`*.notify.windows.com`),
 * which requires `X-WNS-Type: wns/raw` alongside `application/octet-stream`
 * or it rejects raw encrypted Web Push payloads with HTTP 400.
 */
export function buildPushHeaders(params: {
  endpoint: string;
  authorization: string;
  tag?: string;
  ttlSeconds?: number;
}): Record<string, string> {
  const provider = detectPushProvider(params.endpoint);
  const ttl = Math.max(60, Math.round(params.ttlSeconds ?? 600));
  const headers: Record<string, string> = {
    Authorization: params.authorization,
    "Content-Encoding": "aes128gcm",
    "Content-Type": "application/octet-stream",
    TTL: String(ttl),
    Urgency: "high",
  };
  if (provider === "wns") {
    headers["X-WNS-Type"] = "wns/raw";
  }
  if (params.tag) {
    const topic = params.tag.replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 32);
    if (topic) headers.Topic = topic;
  }
  return headers;
}

export interface SendPushResult {
  ok: boolean;
  gone: boolean;
  status: number;
  provider: PushProvider;
  detail?: string;
}

/**
 * Sends one notification and reports whether the endpoint is still alive.
 *
 * A 404/410 means the browser dropped the subscription (uninstalled, data
 * cleared), which is the only signal a push service gives; the caller prunes
 * those rows so dead devices do not accumulate.
 */
export async function sendPush(
  env: PushEnv,
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
  message: PushMessageBody
): Promise<SendPushResult> {
  const provider = detectPushProvider(subscription.endpoint);
  const { privateJwk, publicKey } = await getVapidKeys(env);
  const subject = String(env.VAPID_SUBJECT ?? DEFAULT_VAPID_SUBJECT).trim();
  try {
    const body = await encryptWebPushPayload(
      subscription.keys,
      utf8(JSON.stringify({ ...message }))
    );
    const authorization = await createVapidAuthorization(
      privateJwk,
      publicKey,
      subscription.endpoint,
      subject
    );
    const headers = buildPushHeaders({
      endpoint: subscription.endpoint,
      authorization,
      tag: message.tag,
    });
    const response = await fetch(subscription.endpoint, {
      method: "POST",
      headers,
      body: body as unknown as BodyInit,
      signal: typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(6_000) : undefined,
    });
    let detail: string | undefined;
    if (!response.ok) {
      const wnsStatus = response.headers.get("x-wns-status") || "";
      const wnsError = response.headers.get("x-wns-error-description") || "";
      const bodySnippet = (await response.text().catch(() => ""))
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 120);
      const parts = [wnsStatus, wnsError, bodySnippet].filter(Boolean);
      if (parts.length > 0) detail = parts.join(" · ");
    }
    return {
      ok: response.ok,
      gone: response.status === 404 || response.status === 410,
      status: response.status,
      provider,
      detail,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("push send failed", provider, msg);
    return { ok: false, gone: false, status: 0, provider, detail: msg.slice(0, 120) };
  }
}

/* ------------------------------------------------------------------ */
/* Watch evaluation                                                   */
/* ------------------------------------------------------------------ */

function label(status: string, minute: number | null): string {
  if (status === "live") return minute ? `${minute}'` : "Live";
  if (status === "finished") return "FT";
  if (status === "scheduled") return "NS";
  return status || "";
}

function scoreText(match: LiveMatch): string {
  const h = match.home.score ?? 0;
  const a = match.away.score ?? 0;
  return `${h} - ${a}`;
}

function goalScoreText(
  home: number,
  away: number,
  scorerSide: "home" | "away" | "both" | null
): string {
  if (scorerSide === "home") return `[${home}] - ${away}`;
  if (scorerSide === "away") return `${home} - [${away}]`;
  return `${home} - ${away}`;
}

/**
 * Compares the day's fixtures against each device's stored snapshot.
 *
 * Only transitions matter: a fixture seen live for the first time is seeded
 * silently, exactly like the in-app detector, so subscribing mid-match does not
 * replay every goal of the afternoon.
 */
export async function evaluateAndSend(
  env: PushEnv,
  nowMs: number = Date.now(),
  opts: { days?: string[] } = {}
): Promise<{ sent: number; pruned: number; watched: number }> {
  await ensurePushSchema(env);

  const subsRes = await env.DB.prepare(
    `SELECT id, endpoint, p256dh, auth, uid, enabled, kickoff, score, finished, odds, templates_json
     FROM push_subscriptions WHERE enabled = 1`
  ).all<PushSubscriptionRow>();
  const subs = subsRes.results ?? [];
  if (subs.length === 0) return { sent: 0, pruned: 0, watched: 0 };

  // Yesterday and tomorrow as well as today, so a fixture that kicks off late
  // or finishes after midnight is still tracked by its own day's feed.
  const dates: string[] =
    opts.days ?? [-1, 0, 1].map((delta) => toIsoDate(new Date(nowMs + delta * 86_400_000)));

  const byFixture = new Map<string, LiveMatch>();
  await Promise.all(
    dates.map(async (date) => {
      const upstream = toUpstreamDate(date);
      if (!upstream) return;
      try {
        const response = await fetch(`${LIVESCORES_BASE}/${upstream}/0`, {
          cache: "no-store",
          headers: { accept: "application/json", "user-agent": "mix555-odds-api/1.0" },
        });
        if (!response.ok) return;
        const raw = (await response.json()) as unknown;
        const payload: LiveScoresPayload = normalizeLiveScores(raw, date);
        for (const match of payload.matches) byFixture.set(match.id, match);
      } catch {
        /* One bad day must not stop the others. */
      }
    })
  );
  if (byFixture.size === 0) return { sent: 0, pruned: 0, watched: 0 };

  const watchRes = await env.DB.prepare(
    `SELECT subscription_id, watch_key, home, away, league, start_time,
            last_status, last_home, last_away, last_min
     FROM push_watches`
  ).all<PushWatchRow>();
  const watches = watchRes.results ?? [];
  if (watches.length === 0) return { sent: 0, pruned: 0, watched: 0 };

  const subById = new Map(subs.map((sub) => [sub.id, sub]));
  const updates: unknown[] = [];
  const pushes: Array<{
    sub: PushSubscriptionRow;
    message: PushMessageBody;
    sentKey: string;
  }> = [];

  for (const watch of watches) {
    const sub = subById.get(watch.subscription_id);
    if (!sub) continue;
    const match = byFixture.get(watch.watch_key);
    if (!match) continue;

    const status = String(match.status || "").toLowerCase();
    const home = typeof match.home.score === "number" ? match.home.score : null;
    const away = typeof match.away.score === "number" ? match.away.score : null;
    const minute = typeof match.minute === "number" ? match.minute : null;

    const seeded = Boolean(watch.last_status);
    const prevStatus = watch.last_status;
    const prevHome = watch.last_home;
    const prevAway = watch.last_away;

    const homeTeam = watch.home || match.home.name;
    const awayTeam = watch.away || match.away.name;
    const league = watch.league || "";
    const templates = parseAlertTemplatesJson(sub.templates_json, DEFAULT_ALERT_TEMPLATES_MM);
    const liveScore = scoreText(match);
    const minLabel = label(status, minute);

    if (seeded) {
      // Kick-off
      if (prevStatus !== "live" && prevStatus !== "finished" && status === "live" && sub.kickoff) {
        const koVars = {
          home: homeTeam,
          away: awayTeam,
          league,
          score: `${minLabel} · ${liveScore}`,
          from: "",
          to: liveScore,
          minute: minLabel,
          kind: "Kick-off",
        };
        pushes.push({
          sub,
          sentKey: `${sub.id}:ko:${watch.watch_key}`,
          message: {
            title:
              renderAlertTemplate(templates.kickoffTitle, koVars) ||
              `⚽ စတင်ပြီး — ${homeTeam} vs ${awayTeam}`,
            body: renderAlertTemplate(templates.kickoffBody, koVars),
            tag: `ko-${watch.watch_key}`,
          },
        });
      }

      // Goal / score change (require known previous numeric scores so a first
      // populated score never masquerades as a fake 0 - 0 -> X - Y jump).
      if (
        sub.score &&
        status !== "scheduled" &&
        home !== null &&
        away !== null &&
        prevHome !== null &&
        prevAway !== null &&
        (home !== prevHome || away !== prevAway)
      ) {
        const baseHome = prevHome;
        const baseAway = prevAway;
        const homeDiff = home - baseHome;
        const awayDiff = away - baseAway;
        const scorerSide: "home" | "away" | "both" | null =
          homeDiff > 0 && awayDiff > 0
            ? "both"
            : homeDiff > 0
            ? "home"
            : awayDiff > 0
            ? "away"
            : null;
        const fromText = `${baseHome} - ${baseAway}`;
        const toText = goalScoreText(home, away, scorerSide);
        const kindLabel =
          scorerSide === "both" ? "Score" : homeDiff < 0 || awayDiff < 0 ? "Corrected" : "Goal";
        const scVars = {
          home: homeTeam,
          away: awayTeam,
          league,
          score: toText,
          from: fromText,
          to: toText,
          minute: minLabel,
          kind: kindLabel,
        };
        pushes.push({
          sub,
          sentKey: `${sub.id}:sc:${watch.watch_key}:${fromText}>${toText}`,
          message: {
            title:
              renderAlertTemplate(templates.scoreTitle, scVars) ||
              `🥅 ဂိုး — ${homeTeam} vs ${awayTeam}`,
            body: renderAlertTemplate(templates.scoreBody, scVars),
            tag: `sc-${watch.watch_key}`,
          },
        });
      }

      // Full time
      if (prevStatus !== "finished" && status === "finished" && sub.finished) {
        const ftVars = {
          home: homeTeam,
          away: awayTeam,
          league,
          score: liveScore,
          from: "",
          to: liveScore,
          minute: "FT",
          kind: "FT",
        };
        pushes.push({
          sub,
          sentKey: `${sub.id}:ft:${watch.watch_key}`,
          message: {
            title:
              renderAlertTemplate(templates.finishedTitle, ftVars) ||
              `🏁 ပြီးဆုံး — ${homeTeam} vs ${awayTeam}`,
            body: renderAlertTemplate(templates.finishedBody, ftVars),
            tag: `ft-${watch.watch_key}`,
          },
        });
      }
    }

    updates.push(
      env.DB.prepare(
        `UPDATE push_watches
         SET last_status = ?, last_home = ?, last_away = ?, last_min = ?, updated_at = ?
         WHERE subscription_id = ? AND watch_key = ?`
      ).bind(status, home, away, minute, nowMs, watch.subscription_id, watch.watch_key)
    );
  }

  // Snapshot first, so a failed push never replays the same goal next minute.
  for (let i = 0; i < updates.length; i += 80) {
    await env.DB.batch(updates.slice(i, i + 80));
  }

  let sent = 0;
  const gone: string[] = [];
  const ledger: unknown[] = [];
  const queue = pushes.slice(0, 80);
  const BATCH_SIZE = 10;
  for (let i = 0; i < queue.length; i += BATCH_SIZE) {
    const chunk = queue.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      chunk.map(async (item) => ({
        item,
        result: await sendPush(
          env,
          { endpoint: item.sub.endpoint, keys: { p256dh: item.sub.p256dh, auth: item.sub.auth } },
          item.message
        ),
      }))
    );
    for (const { item, result } of results) {
      if (result.ok) {
        sent += 1;
        ledger.push(
          env.DB.prepare(
            "INSERT OR REPLACE INTO push_sent (id, at_ms) VALUES (?, ?)"
          ).bind(item.sentKey, nowMs)
        );
      } else {
        console.warn(
          "push delivery failed",
          item.sub.id.slice(0, 8),
          result.provider,
          result.status,
          result.detail || ""
        );
      }
      if (result.gone) gone.push(item.sub.id);
    }
  }

  // Prune dead endpoints so a reinstall does not keep failing forever.
  let pruned = 0;
  if (gone.length > 0) {
    await env.DB.batch(
      gone.map((id) => env.DB.prepare("DELETE FROM push_subscriptions WHERE id = ?").bind(id))
    );
    pruned = gone.length;
  }

  // Housekeeping: stale ledger rows, watches left behind by a removed device.
  ledger.push(
    env.DB.prepare("DELETE FROM push_sent WHERE at_ms < ?").bind(nowMs - 7 * 86_400_000)
  );
  ledger.push(
    env.DB.prepare(
      "DELETE FROM push_watches WHERE subscription_id NOT IN (SELECT id FROM push_subscriptions)"
    )
  );
  for (let i = 0; i < ledger.length; i += 80) {
    await env.DB.batch(ledger.slice(i, i + 80));
  }

  return { sent, pruned, watched: watches.length };
}

export interface BroadcastPushResult {
  sent: number;
  failed: number;
  pruned: number;
  total: number;
}

/**
 * Fans out an admin custom broadcast notice to all enabled subscribed devices.
 * Runs in small parallel batches to stay inside Worker time limits and prunes
 * 404/410 dead endpoints automatically.
 */
export async function sendBroadcastPush(
  env: PushEnv,
  message: PushMessageBody
): Promise<BroadcastPushResult> {
  await ensureBaseSchema(env);
  const subsRes = await env.DB.prepare(
    `SELECT id, endpoint, p256dh, auth, uid, enabled, kickoff, score, finished, odds
     FROM push_subscriptions
     WHERE enabled = 1
     ORDER BY updated_at DESC
     LIMIT 200`
  ).all<PushSubscriptionRow>();

  const subs = subsRes.results ?? [];
  if (subs.length === 0) {
    return { sent: 0, failed: 0, pruned: 0, total: 0 };
  }

  let sent = 0;
  let failed = 0;
  const gone: string[] = [];
  const BATCH_SIZE = 10;

  for (let i = 0; i < subs.length; i += BATCH_SIZE) {
    const chunk = subs.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      chunk.map(async (sub) => ({
        id: sub.id,
        res: await sendPush(
          env,
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          message
        ),
      }))
    );
    for (const item of results) {
      if (item.res.ok) {
        sent += 1;
      } else {
        failed += 1;
        console.warn(
          "broadcast push failed",
          item.id.slice(0, 8),
          item.res.provider,
          item.res.status,
          item.res.detail || ""
        );
      }
      if (item.res.gone) gone.push(item.id);
    }
  }

  let pruned = 0;
  if (gone.length > 0) {
    const stmts: unknown[] = [];
    for (const id of gone) {
      stmts.push(env.DB.prepare("DELETE FROM push_watches WHERE subscription_id = ?").bind(id));
      stmts.push(env.DB.prepare("DELETE FROM push_subscriptions WHERE id = ?").bind(id));
    }
    for (let i = 0; i < stmts.length; i += 80) {
      await env.DB.batch(stmts.slice(i, i + 80));
    }
    pruned = gone.length;
  }

  return { sent, failed, pruned, total: subs.length };
}

