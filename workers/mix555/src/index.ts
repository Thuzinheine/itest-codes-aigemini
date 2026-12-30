/**
 * Cloudflare Worker + D1 collector for 555mix opening odds & move history.
 *
 * Lifecycle:
 * - Every 1 minute (`scheduled`), fetches the public 555mix JSON feed.
 * - If the feed is empty (end of day after matches finish), existing slates,
 *   locked opening prices, and move histories remain untouched.
 * - When a new slate (`payload.id` / date) or new `mix555Id` appears, its first
 *   observed price is locked permanently via `INSERT OR IGNORE`.
 * - Subsequent polls write to D1 only when `body`, `goal`, or `homeUpper`
 *   actually moves, keeping write usage near zero.
 * - All devices read `GET /api/mix555/snapshot` for identical opening + moves.
 */
import {
  MIX555_ENDPOINT_META_KEY,
  MIX555_MAX_CHANGES_PER_MATCH,
  adaptMix555Matches,
  maskMix555EndpointUrl,
  mix555Signature,
  parseMix555RawMatches,
  resolveMix555SlateId,
  validateMix555EndpointUrl,
  type Mix555History,
  type Mix555Match,
  type Mix555MatchHistory,
  type Mix555Payload,
  type Mix555SnapshotPayload,
} from "../../../lib/mix555.ts";
import {
  ensureBaseSchema,
  evaluateAndSend,
  getVapidKeys,
  pushIdFor,
  pushStats,
  savePushSubscription,
  sendBroadcastPush,
  sendPush,
  type PushEnv,
  type PushSyncBody,
} from "./push.ts";

interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<D1Result>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<D1Result[]>;
}

interface WorkerEnv {
  DB: D1Database;
  MIX555_ENDPOINT?: string;
  ALLOWED_ORIGINS?: string;
  COLLECT_SECRET?: string;
  FIREBASE_PROJECT_ID?: string;
  ADMIN_EMAIL?: string;
}

interface WorkerScheduledEvent {
  scheduledTime: number;
  cron: string;
}

interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

interface StoredMatchRow {
  mix555_id: number;
  opening_body: string;
  opening_goal: string;
  opening_home_upper: number;
  opening_at: number;
  last_body: string;
  last_goal: string;
  last_home_upper: number;
  last_updated_at: number;
  change_count: number;
  raw_json: string;
}

interface StoredChangeRow {
  mix555_id: number;
  at_ms: number;
  kind: "body" | "goal" | "side";
  from_val: string;
  to_val: string;
}

interface SlateRow {
  collection_id: number;
  slate_date: string;
  first_seen_at: number;
  last_seen_at: number;
  match_count: number;
  last_payload_json: string;
}

function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

function corsHeaders(request: Request, env: WorkerEnv): Record<string, string> {
  const configured = String(env.ALLOWED_ORIGINS ?? "*").trim();
  const origin = request.headers.get("Origin") ?? "";
  let allowOrigin = "*";
  if (configured && configured !== "*") {
    const allowed = configured
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    allowOrigin = origin && allowed.includes(origin) ? origin : allowed[0] ?? "";
  }
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "X-Content-Type-Options": "nosniff",
  };
  if (allowOrigin) headers["Access-Control-Allow-Origin"] = allowOrigin;
  if (allowOrigin !== "*") headers["Vary"] = "Origin";
  return headers;
}

function jsonResponse(
  body: unknown,
  status: number,
  request: Request,
  env: WorkerEnv,
  cacheSeconds = 0
): Response {
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    ...corsHeaders(request, env),
    "Cache-Control":
      cacheSeconds > 0
        ? `public, max-age=${cacheSeconds}, s-maxage=${cacheSeconds}`
        : "no-store",
  };
  return new Response(JSON.stringify(body), { status, headers });
}

const DEFAULT_FIREBASE_PROJECT_ID = "gen-lang-client-0479900943";
const DEFAULT_ADMIN_EMAIL = "xtmm.live@gmail.com";
const FIREBASE_JWKS_URL =
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

let cachedJwks: { keys: Array<JsonWebKey & { kid?: string }>; expiresAt: number } | null = null;

function decodeB64UrlBytes(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function isTrustedBroadcastOrigin(origin: string, env: WorkerEnv): boolean {
  if (!origin) return false;
  const configured = String(env.ALLOWED_ORIGINS ?? "").trim();
  if (configured && configured !== "*") {
    const allowed = configured
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    return allowed.includes(origin);
  }
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol === "https:") {
      return (
        host === "itest-codes-ai-pi.vercel.app" ||
        host.endsWith(".run.app") ||
        host.endsWith(".vercel.app")
      );
    }
    if (parsed.protocol === "http:") {
      return host === "localhost" || host === "127.0.0.1";
    }
    return false;
  } catch {
    return false;
  }
}

function authCorsHeaders(request: Request, env: WorkerEnv): Record<string, string> {
  const origin = request.headers.get("Origin") ?? "";
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, PUT, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "X-Content-Type-Options": "nosniff",
    Vary: "Origin",
  };
  if (isTrustedBroadcastOrigin(origin, env)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function authJsonResponse(
  body: unknown,
  status: number,
  request: Request,
  env: WorkerEnv
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...authCorsHeaders(request, env),
    },
  });
}

function sanitizeBroadcastLinkUrl(raw: unknown): { url: string; valid: boolean } {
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

async function fetchFirebaseJwks(forceRefresh = false): Promise<Array<JsonWebKey & { kid?: string }>> {
  const now = Date.now();
  if (!forceRefresh && cachedJwks && cachedJwks.expiresAt > now) {
    return cachedJwks.keys;
  }
  const response = await fetch(FIREBASE_JWKS_URL, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`jwks fetch ${response.status}`);
  }
  const data = (await response.json()) as { keys?: Array<JsonWebKey & { kid?: string }> };
  const keys = Array.isArray(data?.keys) ? data.keys : [];
  if (keys.length === 0) {
    throw new Error("jwks empty");
  }
  const cc = response.headers.get("Cache-Control") || "";
  const match = cc.match(/max-age=(\d+)/i);
  const maxAgeSec = match ? Math.max(300, Math.min(21600, Number(match[1]))) : 3600;
  cachedJwks = { keys, expiresAt: now + maxAgeSec * 1000 };
  return keys;
}

/**
 * Cryptographically verifies a Firebase Auth ID token using Google's public
 * JWKS and confirms the caller is the verified Admin account.
 */
async function verifyFirebaseAdminRequest(
  request: Request,
  env: WorkerEnv
): Promise<{ ok: true; uid: string; email: string } | { ok: false; status: number; error: string }> {
  const authHeader = request.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return { ok: false, status: 401, error: "Authorization token required" };
  }

  const parts = token.split(".");
  if (parts.length !== 3) {
    return { ok: false, status: 401, error: "Malformed token" };
  }

  let header: { alg?: string; kid?: string };
  let payload: {
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };

  try {
    const dec = new TextDecoder();
    header = JSON.parse(dec.decode(decodeB64UrlBytes(parts[0]))) as typeof header;
    payload = JSON.parse(dec.decode(decodeB64UrlBytes(parts[1]))) as typeof payload;
  } catch {
    return { ok: false, status: 401, error: "Invalid token encoding" };
  }

  if (header.alg !== "RS256" || !header.kid) {
    return { ok: false, status: 401, error: "Unsupported token algorithm" };
  }

  let keys = await fetchFirebaseJwks(false);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await fetchFirebaseJwks(true);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) {
    return { ok: false, status: 401, error: "Unknown signing key" };
  }

  const cryptoKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const sigValid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    decodeB64UrlBytes(parts[2]) as unknown as BufferSource,
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`) as unknown as BufferSource
  );
  if (!sigValid) {
    return { ok: false, status: 401, error: "Invalid token signature" };
  }

  const projectId = String(env.FIREBASE_PROJECT_ID ?? DEFAULT_FIREBASE_PROJECT_ID).trim();
  const adminEmail = String(env.ADMIN_EMAIL ?? DEFAULT_ADMIN_EMAIL).trim().toLowerCase();
  const nowSec = Math.floor(Date.now() / 1000);

  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    return { ok: false, status: 401, error: "Invalid token issuer" };
  }
  if (payload.aud !== projectId) {
    return { ok: false, status: 401, error: "Invalid token audience" };
  }
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) {
    return { ok: false, status: 401, error: "Token expired" };
  }
  if (typeof payload.iat !== "number" || payload.iat > nowSec + 60) {
    return { ok: false, status: 401, error: "Invalid token issue time" };
  }
  if (!payload.sub || typeof payload.sub !== "string") {
    return { ok: false, status: 401, error: "Missing subject" };
  }

  const email = String(payload.email ?? "").trim().toLowerCase();
  if (payload.email_verified !== true || email !== adminEmail) {
    return { ok: false, status: 403, error: "Admin access required" };
  }

  return { ok: true, uid: payload.sub, email };
}

interface CollectResult {
  ok: boolean;
  collectionId: number | null;
  slateDate: string;
  totalOpen: number;
  insertedOpening: number;
  movedMatches: number;
  recordedChanges: number;
  skippedEmpty?: boolean;
  error?: string;
}

async function setMeta(env: WorkerEnv, key: string, value: string): Promise<void> {
  await env.DB.prepare(
    "INSERT INTO mix555_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  )
    .bind(key, value)
    .run();
}

async function getMeta(env: WorkerEnv, key: string): Promise<string | null> {
  const row = await env.DB.prepare("SELECT value FROM mix555_meta WHERE key = ?")
    .bind(key)
    .first<{ value: string }>();
  return row ? row.value : null;
}

async function resolveConfiguredEndpoint(
  env: WorkerEnv
): Promise<{ url: string; source: "d1" | "env" | "none" }> {
  const d1Raw = (await getMeta(env, MIX555_ENDPOINT_META_KEY)) ?? "";
  if (d1Raw.trim()) {
    const checked = validateMix555EndpointUrl(d1Raw);
    if (checked.ok) return { url: checked.url, source: "d1" };
  }
  const envRaw = String(env.MIX555_ENDPOINT ?? "").trim();
  if (envRaw) {
    const checked = validateMix555EndpointUrl(envRaw);
    if (checked.ok) return { url: checked.url, source: "env" };
  }
  return { url: "", source: "none" };
}

async function collectOnce(env: WorkerEnv, nowMs: number = Date.now()): Promise<CollectResult> {
  const resolved = await resolveConfiguredEndpoint(env);
  if (!resolved.url) {
    const message = "555mix API URL is not configured (set it in Admin Dashboard).";
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO mix555_meta (key, value) VALUES ('last_poll_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      ).bind(String(nowMs)),
      env.DB.prepare(
        "INSERT INTO mix555_meta (key, value) VALUES ('last_error', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      ).bind(message),
    ]);
    return {
      ok: false,
      collectionId: null,
      slateDate: "",
      totalOpen: 0,
      insertedOpening: 0,
      movedMatches: 0,
      recordedChanges: 0,
      error: message,
    };
  }
  const endpoint = resolved.url;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15_000);

  let payload: Mix555Payload;
  try {
    const response = await fetch(endpoint, {
      cache: "no-store",
      headers: {
        accept: "application/json",
        "user-agent": "mix555-odds-tracker/1.0",
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    payload = (await response.json()) as Mix555Payload;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO mix555_meta (key, value) VALUES ('last_poll_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      ).bind(String(nowMs)),
      env.DB.prepare(
        "INSERT INTO mix555_meta (key, value) VALUES ('last_error', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      ).bind(message.slice(0, 300)),
    ]);
    return {
      ok: false,
      collectionId: null,
      slateDate: "",
      totalOpen: 0,
      insertedOpening: 0,
      movedMatches: 0,
      recordedChanges: 0,
      error: message,
    };
  } finally {
    clearTimeout(timeoutId);
  }

  const rawMatches = Array.isArray(payload?.matches) ? payload.matches : [];
  const adapted = adaptMix555Matches(rawMatches);

  // When all matches finish and 555mix empties the feed, keep existing slates intact.
  if (adapted.length === 0) {
    const [lastError, lastPollRaw] = await Promise.all([
      getMeta(env, "last_error"),
      getMeta(env, "last_poll_at"),
    ]);
    const lastPollAt = Number(lastPollRaw ?? 0);
    const shouldWritePollAt = !Number.isFinite(lastPollAt) || lastPollAt <= 0 || nowMs - lastPollAt >= 10 * 60 * 1000;
    const metaStmts: D1PreparedStatement[] = [];
    if (shouldWritePollAt) {
      metaStmts.push(
        env.DB.prepare(
          "INSERT INTO mix555_meta (key, value) VALUES ('last_poll_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
        ).bind(String(nowMs))
      );
    }
    if (lastError) {
      metaStmts.push(
        env.DB.prepare(
          "INSERT INTO mix555_meta (key, value) VALUES ('last_error', '') ON CONFLICT(key) DO UPDATE SET value = excluded.value"
        )
      );
    }
    if (metaStmts.length > 0) await env.DB.batch(metaStmts);
    return {
      ok: true,
      collectionId: null,
      slateDate: String(payload?.date ?? ""),
      totalOpen: 0,
      insertedOpening: 0,
      movedMatches: 0,
      recordedChanges: 0,
      skippedEmpty: true,
    };
  }

  const rawById = new Map<number, Mix555Match>();
  for (const m of rawMatches) {
    if (m && typeof m.id === "number") rawById.set(m.id, m);
  }

  const collectionId = resolveMix555SlateId(payload, nowMs);
  const slateDate = String(payload?.date ?? "").trim();

  const existingRes = await env.DB.prepare(
    `SELECT mix555_id, opening_body, opening_goal, opening_home_upper, opening_at,
            last_body, last_goal, last_home_upper, last_updated_at, change_count, raw_json
     FROM mix555_matches
     WHERE collection_id = ?`
  )
    .bind(collectionId)
    .all<StoredMatchRow>();

  const existingMap = new Map<number, StoredMatchRow>();
  for (const row of existingRes.results ?? []) {
    existingMap.set(Number(row.mix555_id), row);
  }

  // The public feed removes fixtures as they finish. Keep every raw fixture
  // already stored for this slate and overlay the ones still open, so the
  // archived snapshot never shrinks to the final handful of matches.
  const accumulatedRawById = new Map<number, Mix555Match>();
  for (const saved of parseMix555RawMatches(
    (existingRes.results ?? []).map((row) => row.raw_json)
  )) {
    accumulatedRawById.set(Number(saved.id), saved);
  }
  for (const raw of rawMatches) {
    if (raw && typeof raw.id === "number") accumulatedRawById.set(raw.id, raw);
  }
  const snapshotMatches = parseMix555RawMatches([...accumulatedRawById.values()]);

  const openRawMatches: Mix555Match[] = [];
  const stmts: D1PreparedStatement[] = [];
  let insertedOpening = 0;
  let movedMatches = 0;
  let recordedChanges = 0;

  for (const row of adapted) {
    const id = row.mix555Id;
    const raw = rawById.get(id);
    if (raw) openRawMatches.push(raw);
    const sig = mix555Signature(row);
    const homeUpperInt = row.homeHasArrow ? 1 : 0;
    const rawJson = raw ? JSON.stringify(raw) : "{}";
    const existing = existingMap.get(id);

    if (!existing) {
      // Lock opening odds permanently on first sight; concurrent runs cannot overwrite.
      stmts.push(
        env.DB.prepare(
          `INSERT OR IGNORE INTO mix555_matches (
             collection_id, mix555_id, home_team, away_team, league, start_time,
             opening_body, opening_goal, opening_home_upper, opening_at,
             last_body, last_goal, last_home_upper, last_updated_at, change_count, raw_json
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
        ).bind(
          collectionId,
          id,
          row.homeTeam,
          row.awayTeam,
          row.league,
          row.startTime,
          sig.handicap,
          sig.goalLine,
          homeUpperInt,
          nowMs,
          sig.handicap,
          sig.goalLine,
          homeUpperInt,
          nowMs,
          rawJson
        )
      );
      insertedOpening += 1;
      continue;
    }

    const bodyMoved = existing.last_body !== sig.handicap;
    const goalMoved = existing.last_goal !== sig.goalLine;
    const sideMoved = Number(existing.last_home_upper) !== homeUpperInt;

    if (!bodyMoved && !goalMoved && !sideMoved) {
      // Skip no-op writes to stay well inside the free D1 write budget.
      continue;
    }

    let delta = 0;
    if (bodyMoved) {
      stmts.push(
        env.DB.prepare(
          "INSERT INTO mix555_changes (collection_id, mix555_id, at_ms, kind, from_val, to_val) VALUES (?, ?, ?, 'body', ?, ?)"
        ).bind(collectionId, id, nowMs, existing.last_body, sig.handicap)
      );
      delta += 1;
    }
    if (goalMoved) {
      stmts.push(
        env.DB.prepare(
          "INSERT INTO mix555_changes (collection_id, mix555_id, at_ms, kind, from_val, to_val) VALUES (?, ?, ?, 'goal', ?, ?)"
        ).bind(collectionId, id, nowMs, existing.last_goal, sig.goalLine)
      );
      delta += 1;
    }
    if (sideMoved) {
      stmts.push(
        env.DB.prepare(
          "INSERT INTO mix555_changes (collection_id, mix555_id, at_ms, kind, from_val, to_val) VALUES (?, ?, ?, 'side', ?, ?)"
        ).bind(
          collectionId,
          id,
          nowMs,
          Number(existing.last_home_upper) === 1 ? "home" : "away",
          homeUpperInt === 1 ? "home" : "away"
        )
      );
      delta += 1;
    }

    stmts.push(
      env.DB.prepare(
        `UPDATE mix555_matches
         SET last_body = ?,
             last_goal = ?,
             last_home_upper = ?,
             last_updated_at = ?,
             change_count = change_count + ?,
             raw_json = ?
         WHERE collection_id = ? AND mix555_id = ?`
      ).bind(sig.handicap, sig.goalLine, homeUpperInt, nowMs, delta, rawJson, collectionId, id)
    );
    movedMatches += 1;
    recordedChanges += delta;
  }

  // Only refresh the slate snapshot JSON when a match opened/moved or fixture count changed.
  const prevSlate = await env.DB.prepare(
    "SELECT match_count FROM mix555_slates WHERE collection_id = ?"
  )
    .bind(collectionId)
    .first<{ match_count: number }>();

  const slateChanged =
    !prevSlate ||
    insertedOpening > 0 ||
    movedMatches > 0 ||
    prevSlate.match_count !== snapshotMatches.length;

  if (slateChanged) {
    stmts.push(
      env.DB.prepare(
        `INSERT INTO mix555_slates (
           collection_id, slate_date, first_seen_at, last_seen_at, match_count, last_payload_json
         ) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(collection_id) DO UPDATE SET
           slate_date = excluded.slate_date,
           last_seen_at = excluded.last_seen_at,
           match_count = excluded.match_count,
           last_payload_json = excluded.last_payload_json`
      ).bind(
        collectionId,
        slateDate,
        nowMs,
        nowMs,
        snapshotMatches.length,
        JSON.stringify(snapshotMatches)
      )
    );
    stmts.push(
      env.DB.prepare(
        "INSERT INTO mix555_meta (key, value) VALUES ('latest_collection_id', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      ).bind(String(collectionId))
    );
  }

  const [lastError, lastPollRaw] = await Promise.all([
    getMeta(env, "last_error"),
    getMeta(env, "last_poll_at"),
  ]);
  const lastPollAt = Number(lastPollRaw ?? 0);
  const hasRealChanges = slateChanged || insertedOpening > 0 || movedMatches > 0;
  const shouldWritePollAt =
    hasRealChanges ||
    !Number.isFinite(lastPollAt) ||
    lastPollAt <= 0 ||
    nowMs - lastPollAt >= 10 * 60 * 1000;
  if (shouldWritePollAt) {
    stmts.push(
      env.DB.prepare(
        "INSERT INTO mix555_meta (key, value) VALUES ('last_poll_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      ).bind(String(nowMs))
    );
  }
  if (lastError) {
    stmts.push(
      env.DB.prepare(
        "INSERT INTO mix555_meta (key, value) VALUES ('last_error', '') ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      )
    );
  }

  // D1 accepts batches cleanly; chunk by 80 statements so large opening slates never hit limits.
  const CHUNK_SIZE = 80;
  for (let i = 0; i < stmts.length; i += CHUNK_SIZE) {
    await env.DB.batch(stmts.slice(i, i + CHUNK_SIZE));
  }

  return {
    ok: true,
    collectionId,
    slateDate,
    totalOpen: openRawMatches.length,
    insertedOpening,
    movedMatches,
    recordedChanges,
  };
}

async function readSnapshot(
  env: WorkerEnv,
  requestedCollectionId?: number | null
): Promise<Mix555SnapshotPayload> {
  let targetId =
    requestedCollectionId && Number.isFinite(requestedCollectionId)
      ? Math.trunc(requestedCollectionId)
      : null;

  if (!targetId) {
    const rawLatest = await getMeta(env, "latest_collection_id");
    targetId = rawLatest ? Number(rawLatest) : null;
  }

  let slate: SlateRow | null = null;
  if (targetId && Number.isFinite(targetId)) {
    slate = await env.DB.prepare(
      `SELECT collection_id, slate_date, first_seen_at, last_seen_at, match_count, last_payload_json
       FROM mix555_slates WHERE collection_id = ?`
    )
      .bind(targetId)
      .first<SlateRow>();
  }
  if (!slate) {
    slate = await env.DB.prepare(
      `SELECT collection_id, slate_date, first_seen_at, last_seen_at, match_count, last_payload_json
       FROM mix555_slates ORDER BY last_seen_at DESC LIMIT 1`
    ).first<SlateRow>();
  }

  if (!slate) {
    const lastPollRaw = await getMeta(env, "last_poll_at");
    return {
      collectionId: null,
      date: "",
      updatedAt: lastPollRaw ? Number(lastPollRaw) || 0 : 0,
      matches: [],
      history: {},
    };
  }

  const [matchRes, changeRes, lastPollRaw] = await Promise.all([
    env.DB.prepare(
      `SELECT mix555_id, opening_body, opening_goal, opening_home_upper, opening_at,
              last_body, last_goal, last_home_upper, last_updated_at, change_count, raw_json
       FROM mix555_matches WHERE collection_id = ?`
    )
      .bind(slate.collection_id)
      .all<StoredMatchRow>(),
    env.DB.prepare(
      `SELECT mix555_id, at_ms, kind, from_val, to_val
       FROM mix555_changes
       WHERE collection_id = ?
       ORDER BY at_ms DESC, id DESC`
    )
      .bind(slate.collection_id)
      .all<StoredChangeRow>(),
    getMeta(env, "last_poll_at"),
  ]);

  const changesByMatch = new Map<number, Mix555MatchHistory["changes"]>();
  for (const ch of changeRes.results ?? []) {
    const key = Number(ch.mix555_id);
    const list = changesByMatch.get(key) ?? [];
    if (list.length < MIX555_MAX_CHANGES_PER_MATCH) {
      list.push({
        at: Number(ch.at_ms),
        kind: ch.kind,
        from: ch.from_val,
        to: ch.to_val,
      });
      changesByMatch.set(key, list);
    }
  }

  const history: Mix555History = {};
  for (const row of matchRes.results ?? []) {
    const idNum = Number(row.mix555_id);
    const changes = changesByMatch.get(idNum) ?? [];
    history[String(idNum)] = {
      count: Number(row.change_count) || 0,
      lastChangedAt: changes.length > 0 ? changes[0].at : 0,
      changes,
      opening: {
        handicap: row.opening_body,
        goalLine: row.opening_goal,
        homeUpper: Number(row.opening_home_upper) === 1,
        recordedAt: Number(row.opening_at) || 0,
      },
      last: {
        handicap: row.last_body,
        goalLine: row.last_goal,
        homeUpper: Number(row.last_home_upper) === 1,
      },
    };
  }

  let matches: Mix555Match[] = parseMix555RawMatches(
    (matchRes.results ?? []).map((row) => row.raw_json)
  );
  if (matches.length === 0) {
    try {
      const parsed = JSON.parse(slate.last_payload_json);
      matches = parseMix555RawMatches(parsed);
    } catch {
      matches = [];
    }
  }

  const updatedAt = Math.max(
    Number(slate.last_seen_at) || 0,
    lastPollRaw ? Number(lastPollRaw) || 0 : 0
  );

  return {
    collectionId: Number(slate.collection_id),
    date: slate.slate_date,
    updatedAt,
    matches,
    history,
  };
}

export default {
  async scheduled(_event: WorkerScheduledEvent, env: WorkerEnv, ctx: WorkerExecutionContext): Promise<void> {
    if (!env?.DB) {
      console.error("Missing D1 binding 'DB'. Bind mix555-odds as DB in Worker Settings -> Bindings.");
      return;
    }
    ctx.waitUntil(
      (async () => {
        try {
          await ensureBaseSchema(env);
          await collectOnce(env);
        } catch (err) {
          console.error("collectOnce failed:", err instanceof Error ? err.message : String(err));
        }
        try {
          const push = await evaluateAndSend(env, Date.now());
          if (push.sent || push.pruned) {
            console.log("push:", JSON.stringify(push));
          }
        } catch (err) {
          console.error("push failed:", err instanceof Error ? err.message : String(err));
        }
      })()
    );
  },

  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    if (request.method === "OPTIONS") {
      const preflightPath = new URL(request.url).pathname.replace(/\/+$/, "") || "/";
      if (
        preflightPath === "/api/push/broadcast" ||
        preflightPath === "/api/mix555/admin/config" ||
        preflightPath === "/api/mix555/admin/test"
      ) {
        return new Response(null, { status: 204, headers: authCorsHeaders(request, env) });
      }
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    try {
      const url = new URL(request.url);
      const path = url.pathname.replace(/\/+$/, "") || "/";

      if (!env?.DB) {
        return jsonResponse(
          {
            ok: false,
            error: "Missing D1 binding 'DB'. Go to Worker Settings -> Bindings -> Add D1 Database with Variable name 'DB' and database 'mix555-odds', then Deploy.",
          },
          500,
          request,
          env
        );
      }

      if (request.method === "GET" && (path === "/api/mix555/health" || path === "/")) {
        const [latestCollectionId, lastPollAt, lastError] = await Promise.all([
          getMeta(env, "latest_collection_id"),
          getMeta(env, "last_poll_at"),
          getMeta(env, "last_error"),
        ]);
        return jsonResponse(
          {
            ok: true,
            latestCollectionId: latestCollectionId ? Number(latestCollectionId) : null,
            lastPollAt: lastPollAt ? Number(lastPollAt) : null,
            lastError: lastError || null,
          },
          200,
          request,
          env,
          5
        );
      }

      if (request.method === "GET" && path === "/api/mix555/snapshot") {
        const rawId = url.searchParams.get("collectionId");
        const collectionId = rawId ? Number(rawId) : null;
        const snapshot = await readSnapshot(env, collectionId);
        return jsonResponse(snapshot, 200, request, env, 15);
      }

      if (request.method === "GET" && path === "/api/mix555/slates") {
        const res = await env.DB.prepare(
          `SELECT s.collection_id, s.slate_date, s.first_seen_at, s.last_seen_at,
                  COUNT(m.mix555_id) AS match_count
           FROM mix555_slates s
           LEFT JOIN mix555_matches m ON m.collection_id = s.collection_id
           GROUP BY s.collection_id, s.slate_date, s.first_seen_at, s.last_seen_at
           ORDER BY s.last_seen_at DESC
           LIMIT 30`
        ).all<Omit<SlateRow, "last_payload_json">>();
        return jsonResponse({ slates: res.results ?? [] }, 200, request, env, 30);
      }

      if (request.method === "POST" && path === "/api/mix555/collect") {
        const expected = String(env.COLLECT_SECRET ?? "").trim();
        if (!expected) {
          return jsonResponse(
            { ok: false, error: "COLLECT_SECRET is not configured on this worker." },
            503,
            request,
            env
          );
        }
        const authHeader = request.headers.get("Authorization") ?? "";
        const provided = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
        if (!provided || !constantTimeEqual(provided, expected)) {
          return jsonResponse({ ok: false, error: "Unauthorized" }, 401, request, env);
        }
        const result = await collectOnce(env);
        return jsonResponse(result, result.ok ? 200 : 502, request, env);
      }

      if (path === "/api/mix555/admin/config" && (request.method === "GET" || request.method === "PUT")) {
        await ensureBaseSchema(env);
        const authCheck = await verifyFirebaseAdminRequest(request, env);
        if (!authCheck.ok) {
          return authJsonResponse(
            { ok: false, error: authCheck.error },
            authCheck.status,
            request,
            env
          );
        }
        if (request.method === "GET") {
          const [resolved, lastPollRaw, lastError] = await Promise.all([
            resolveConfiguredEndpoint(env),
            getMeta(env, "last_poll_at"),
            getMeta(env, "last_error"),
          ]);
          return authJsonResponse(
            {
              ok: true,
              configured: Boolean(resolved.url),
              source: resolved.source,
              endpointUrl: resolved.url,
              maskedUrl: resolved.url ? maskMix555EndpointUrl(resolved.url) : "",
              lastPollAt: lastPollRaw ? Number(lastPollRaw) || null : null,
              lastError: lastError || null,
            },
            200,
            request,
            env
          );
        }
        const body = (await request.json().catch(() => null)) as {
          endpointUrl?: unknown;
          clear?: unknown;
        } | null;
        if (body?.clear === true) {
          await setMeta(env, MIX555_ENDPOINT_META_KEY, "");
          const resolved = await resolveConfiguredEndpoint(env);
          return authJsonResponse(
            {
              ok: true,
              configured: Boolean(resolved.url),
              source: resolved.source,
              endpointUrl: resolved.url,
              maskedUrl: resolved.url ? maskMix555EndpointUrl(resolved.url) : "",
            },
            200,
            request,
            env
          );
        }
        const checked = validateMix555EndpointUrl(body?.endpointUrl);
        if (!checked.ok) {
          return authJsonResponse({ ok: false, error: checked.error }, 400, request, env);
        }
        await setMeta(env, MIX555_ENDPOINT_META_KEY, checked.url);
        return authJsonResponse(
          {
            ok: true,
            configured: true,
            source: "d1",
            endpointUrl: checked.url,
            maskedUrl: maskMix555EndpointUrl(checked.url),
          },
          200,
          request,
          env
        );
      }

      if (request.method === "POST" && path === "/api/mix555/admin/test") {
        await ensureBaseSchema(env);
        const authCheck = await verifyFirebaseAdminRequest(request, env);
        if (!authCheck.ok) {
          return authJsonResponse(
            { ok: false, error: authCheck.error },
            authCheck.status,
            request,
            env
          );
        }
        const body = (await request.json().catch(() => null)) as { endpointUrl?: unknown } | null;
        let targetUrl = "";
        if (typeof body?.endpointUrl === "string" && body.endpointUrl.trim()) {
          const checked = validateMix555EndpointUrl(body.endpointUrl);
          if (!checked.ok) {
            return authJsonResponse({ ok: false, error: checked.error }, 400, request, env);
          }
          targetUrl = checked.url;
        } else {
          const resolved = await resolveConfiguredEndpoint(env);
          if (!resolved.url) {
            return authJsonResponse(
              { ok: false, error: "555mix API URL is not configured yet." },
              400,
              request,
              env
            );
          }
          targetUrl = resolved.url;
        }
        const startedAt = Date.now();
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10_000);
        try {
          const upstream = await fetch(targetUrl, {
            cache: "no-store",
            redirect: "error",
            headers: {
              accept: "application/json",
              "user-agent": "mix555-odds-tracker/1.0",
            },
            signal: controller.signal,
          });
          const latencyMs = Date.now() - startedAt;
          if (!upstream.ok) {
            return authJsonResponse(
              { ok: false, status: upstream.status, latencyMs, error: `Upstream returned HTTP ${upstream.status}` },
              502,
              request,
              env
            );
          }
          const data = (await upstream.json().catch(() => null)) as Mix555Payload | null;
          if (!data || typeof data !== "object" || !Array.isArray(data.matches)) {
            return authJsonResponse(
              { ok: false, status: upstream.status, latencyMs, error: "Response JSON does not contain a matches array." },
              502,
              request,
              env
            );
          }
          const adapted = adaptMix555Matches(data.matches);
          return authJsonResponse(
            {
              ok: true,
              status: upstream.status,
              matchCount: adapted.length,
              rawCount: data.matches.length,
              date: String(data.date ?? ""),
              latencyMs,
            },
            200,
            request,
            env
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          return authJsonResponse(
            { ok: false, latencyMs: Date.now() - startedAt, error: msg.slice(0, 200) },
            502,
            request,
            env
          );
        } finally {
          clearTimeout(timeoutId);
        }
      }


      /* ---------------- Web Push (closed-app alerts) ---------------- */

      if (request.method === "GET" && path === "/api/push/config") {
        await ensureBaseSchema(env);
        const keys = await getVapidKeys(env);
        return jsonResponse({ ok: true, publicKey: keys.publicKey }, 200, request, env, 300);
      }

      if (request.method === "POST" && path === "/api/push/sync") {
        await ensureBaseSchema(env);
        const body = (await request.json().catch(() => null)) as PushSyncBody | null;
        const sub = body?.subscription;
        if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
          return jsonResponse({ ok: false, error: "subscription is required" }, 400, request, env);
        }
        const saved = await savePushSubscription(env, {
          endpoint: sub.endpoint,
          p256dh: sub.keys.p256dh,
          auth: sub.keys.auth,
          uid: String(body?.uid ?? ""),
          deviceId: typeof body?.deviceId === "string" ? body.deviceId : undefined,
          kinds: body?.kinds,
          // Absent means "keep the stored watch list"; an array replaces it.
          watches: Array.isArray(body?.watches) ? body.watches : undefined,
          templates:
            body?.templates && typeof body.templates === "object" && !Array.isArray(body.templates)
              ? body.templates
              : undefined,
        });
        console.log("push sync", saved.subscriptionId.slice(0, 8), "watches", saved.watches, "kinds", JSON.stringify(body?.kinds ?? {}));
        return jsonResponse({ ok: true, ...saved }, 200, request, env);
      }

      if (request.method === "POST" && path === "/api/push/unsubscribe") {
        await ensureBaseSchema(env);
        const body = (await request.json().catch(() => null)) as { endpoint?: string } | null;
        const endpointUrl = String(body?.endpoint ?? "").trim();
        if (!endpointUrl) {
          return jsonResponse({ ok: false, error: "endpoint is required" }, 400, request, env);
        }
        const id = await pushIdFor(endpointUrl);
        await env.DB.batch([
          env.DB.prepare("DELETE FROM push_watches WHERE subscription_id = ?").bind(id),
          env.DB.prepare("DELETE FROM push_subscriptions WHERE id = ?").bind(id),
        ]);
        return jsonResponse({ ok: true, removed: 1 }, 200, request, env);
      }

      if (request.method === "GET" && path === "/api/push/stats") {
        const stats = await pushStats(env as unknown as PushEnv);
        return jsonResponse({ ok: true, ...stats }, 200, request, env, 0);
      }

      if (request.method === "POST" && path === "/api/push/test") {
        await ensureBaseSchema(env);
        const body = (await request.json().catch(() => null)) as { endpoint?: string } | null;
        const endpointUrl = String(body?.endpoint ?? "").trim();
        if (!endpointUrl) {
          return jsonResponse({ ok: false, error: "endpoint is required" }, 400, request, env);
        }
        const id = await pushIdFor(endpointUrl);
        const row = await env.DB.prepare(
          "SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE id = ?"
        )
          .bind(id)
          .first<{ id: string; endpoint: string; p256dh: string; auth: string }>();
        if (!row) {
          return jsonResponse({ ok: false, error: "subscription not found" }, 404, request, env);
        }
        const result = await sendPush(
          env,
          { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
          {
            title: "🔔 စမ်းသပ်မှု — Test push",
            body: "ဖုန်းပိတ်ထားချိန်တောင် alert တက်ပါမယ်။",
            tag: "test",
            url: "./",
          }
        );
        console.log(
          "push test",
          id.slice(0, 8),
          result.provider,
          "ok",
          result.ok,
          "status",
          result.status,
          result.detail || ""
        );
        return jsonResponse(
          {
            ok: result.ok,
            status: result.status,
            provider: result.provider,
            detail: result.detail,
          },
          result.ok ? 200 : 502,
          request,
          env
        );
      }

      if (request.method === "POST" && path === "/api/push/broadcast") {
        await ensureBaseSchema(env);
        const authCheck = await verifyFirebaseAdminRequest(request, env);
        if (!authCheck.ok) {
          return authJsonResponse(
            { ok: false, error: authCheck.error },
            authCheck.status,
            request,
            env
          );
        }

        const payload = (await request.json().catch(() => null)) as {
          id?: unknown;
          title?: unknown;
          body?: unknown;
          tone?: unknown;
          linkUrl?: unknown;
          senderName?: unknown;
        } | null;

        const title = String(payload?.title ?? "").trim().slice(0, 100);
        const body = String(payload?.body ?? "").trim().slice(0, 600);
        if (!title || !body) {
          return authJsonResponse(
            { ok: false, error: "title and body are required" },
            400,
            request,
            env
          );
        }

        const linkCheck = sanitizeBroadcastLinkUrl(payload?.linkUrl);
        if (!linkCheck.valid) {
          return authJsonResponse(
            { ok: false, error: "linkUrl must be an https:// URL" },
            400,
            request,
            env
          );
        }

        const senderName = String(payload?.senderName ?? "").trim().slice(0, 60);

        const rawTone = String(payload?.tone ?? "info");
        const prefix =
          rawTone === "alert"
            ? "⚠️ "
            : rawTone === "important"
            ? "📢 "
            : rawTone === "promo"
            ? "🎉 "
            : "🔔 ";
        const rawId = String(payload?.id ?? "")
          .replace(/[^A-Za-z0-9_-]/g, "")
          .slice(0, 32);
        const result = await sendBroadcastPush(env as unknown as PushEnv, {
          title: `${prefix}${title}`,
          body,
          tag: rawId ? `bc-${rawId}` : `bc-${Date.now()}`,
          url: linkCheck.url || "./",
          lang: "my",
          ...(senderName ? { appName: senderName } : {}),
        });

        console.log(
          "push broadcast",
          authCheck.uid.slice(0, 8),
          "sent",
          result.sent,
          "failed",
          result.failed,
          "pruned",
          result.pruned,
          "total",
          result.total
        );
        return authJsonResponse({ ok: true, ...result }, 200, request, env);
      }

      return jsonResponse({ ok: false, error: "Not found" }, 404, request, env);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return jsonResponse(
        {
          ok: false,
          error: message,
          hint: message.includes("no such table")
            ? "Run workers/mix555/schema.sql inside D1 Console to create the 4 tables."
            : undefined,
        },
        500,
        request,
        env
      );
    }
  },
};
