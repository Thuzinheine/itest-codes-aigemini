// lib/mix555.ts
var MIX555_ENDPOINT_META_KEY = "mix555_endpoint_url";
function isBlockedPrivateHostname(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return true;
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || host === "metadata.google.internal") {
    return true;
  }
  if (host.includes(":")) {
    if (host === "::" || host === "::1" || host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) {
      return true;
    }
    if (host.includes(".")) return true;
    return false;
  }
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) return true;
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map((n) => Number(n));
    if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
  }
  return false;
}
function validateMix555EndpointUrl(raw) {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) {
    return { ok: false, error: "URL cannot be empty." };
  }
  if (trimmed.length > 500 || /[\s\u0000-\u001f\u007f]/.test(trimmed)) {
    return { ok: false, error: "URL must be a single valid line (max 500 characters)." };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Enter a valid https:// URL." };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, error: "Only https:// URLs are allowed." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "Embedded credentials are not allowed in the URL." };
  }
  if (isBlockedPrivateHostname(parsed.hostname)) {
    return { ok: false, error: "Private or local addresses are not allowed." };
  }
  return { ok: true, url: parsed.toString() };
}
function maskMix555EndpointUrl(raw) {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname;
    const maskedHost = host.length <= 6 ? `${host.slice(0, 2)}***` : `${host.slice(0, 4)}***${host.slice(host.lastIndexOf("."))}`;
    const segs = parsed.pathname.split("/").filter(Boolean);
    const tail = segs.length > 0 ? `/${segs[segs.length - 1]}` : "";
    return `${parsed.protocol}//${maskedHost}${segs.length > 1 ? "/..." : ""}${tail}`;
  } catch {
    return "***";
  }
}
var MIX555_MAX_CHANGES_PER_MATCH = 20;
var MIX555_OFFSET_MINUTES = 6 * 60 + 30;
function formatMix555Line(base, water) {
  const b = Number.isFinite(base) ? Math.trunc(Number(base)) : 0;
  const w = Number.isFinite(water) ? Math.trunc(Number(water)) : 0;
  const baseText = b === 0 ? "=" : String(b);
  if (w === 0) return baseText === "=" ? "=" : `${baseText} =`;
  return `${baseText} ${w > 0 ? "+" : "-"}${Math.abs(w)}`;
}
function formatMix555Clock(iso) {
  const raw = String(iso ?? "").trim();
  if (!raw) return "";
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return "";
  const shifted = new Date(ms + MIX555_OFFSET_MINUTES * 6e4);
  let hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const suffix = hour >= 12 ? "PM" : "AM";
  hour = hour % 12;
  if (hour === 0) hour = 12;
  return `${hour}:${String(minute).padStart(2, "0")} ${suffix}`;
}
function adaptMix555Match(match) {
  const upperHome = match.homeUpper !== false;
  const body = formatMix555Line(match.odds, match.price);
  return {
    mix555Id: Number(match.id),
    homeTeamEn: String(match.home?.engName ?? "").trim(),
    awayTeamEn: String(match.away?.engName ?? "").trim(),
    highTax: match.highTax !== false,
    startTime: String(match.startTime ?? ""),
    // The competition, not the club's domestic league. 555mix sends three
    // league objects per fixture and they disagree very often — Olympiakos vs
    // AEK arrives with home.league "UEFA Champions League" while the fixture
    // is actually "Greece Super League A". Only `match.league` describes the
    // match itself, so it is read first and the team's own league is kept as a
    // last resort for a payload that omits it.
    league: String(match.league?.name ?? match.home?.league?.name ?? "").trim(),
    leagueEn: String(match.league?.engName ?? match.home?.league?.engName ?? "").trim(),
    time: formatMix555Clock(match.startTime),
    homeTeam: String(match.home?.name ?? "").trim(),
    awayTeam: String(match.away?.name ?? "").trim(),
    handicap: upperHome ? body : "",
    homeOdds: "",
    awayOdds: upperHome ? "" : body,
    homeHasArrow: upperHome,
    awayHasArrow: !upperHome,
    arrowPicked: true,
    goalLine: Number.isFinite(match.goalTotal) ? formatMix555Line(match.goalTotal, match.goalTotalPrice) : "",
    goalDown: "",
    overOdds: "",
    underOdds: "",
    prevHandicap: "",
    prevAwayOdds: "",
    prevGoalLine: "",
    prevGoalDown: ""
  };
}
function adaptMix555Matches(matches) {
  const out = [];
  for (const match of matches ?? []) {
    if (!match || typeof match.id !== "number") continue;
    if (match.canceled || match.finished) continue;
    if (match.status !== void 0 && match.status !== null && match.status === 0) continue;
    const row = adaptMix555Match(match);
    if (!row.homeTeam && !row.awayTeam) continue;
    out.push(row);
  }
  return out;
}
function parseMix555RawMatches(entries) {
  const source = Array.isArray(entries) ? entries : [entries];
  const byId = /* @__PURE__ */ new Map();
  const visit = (value, depth) => {
    if (depth > 4 || value == null) return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
      return;
    }
    if (typeof value === "string") {
      const text = value.trim();
      if (!text) return;
      try {
        visit(JSON.parse(text), depth + 1);
      } catch {
      }
      return;
    }
    if (typeof value !== "object") return;
    const rec = value;
    if ("raw_json" in rec) {
      visit(rec.raw_json, depth + 1);
      return;
    }
    const id = Number(rec.id);
    if (!Number.isFinite(id) || id <= 0) return;
    byId.set(Math.trunc(id), { ...rec, id: Math.trunc(id) });
  };
  for (const entry of source) visit(entry, 0);
  return [...byId.values()].sort((a, b) => {
    const aTime = String(a.startTime ?? "").trim();
    const bTime = String(b.startTime ?? "").trim();
    return aTime.localeCompare(bTime) || Number(a.id) - Number(b.id);
  });
}
function mix555Signature(row) {
  const body = String(row.handicap ?? "").trim() || String(row.awayOdds ?? "").trim();
  return {
    handicap: body,
    goalLine: String(row.goalLine ?? "").trim()
  };
}
function resolveMix555SlateId(payload, fallbackNowMs = Date.now()) {
  const rawId = Number(payload?.id);
  if (Number.isFinite(rawId) && rawId > 0) return Math.trunc(rawId);
  const dateStr = String(payload?.date ?? "").trim();
  const parsedMs = dateStr ? Date.parse(dateStr) : NaN;
  const baseMs = Number.isFinite(parsedMs) ? parsedMs : fallbackNowMs;
  const shifted = new Date(baseMs + MIX555_OFFSET_MINUTES * 6e4);
  const y = shifted.getUTCFullYear();
  const m = shifted.getUTCMonth() + 1;
  const d = shifted.getUTCDate();
  return y * 1e4 + m * 100 + d;
}

// lib/livescores.ts
var LIVESCORES_BASE = "https://prod-cdn-public-api.livescore.com/v1/api/app/date/soccer";
function toUpstreamDate(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return null;
  const [, y, m, d] = match;
  const asDate = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  if (asDate.getUTCFullYear() !== Number(y) || asDate.getUTCMonth() !== Number(m) - 1 || asDate.getUTCDate() !== Number(d)) {
    return null;
  }
  return `${y}${m}${d}`;
}
function toIsoDate(date) {
  return date.toISOString().slice(0, 10);
}
function parseUpstreamStamp(stamp) {
  if (stamp === void 0 || stamp === null) return null;
  const raw = String(stamp).trim();
  const match = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(raw);
  if (!match) return null;
  const [, y, mo, d, h, mi, s] = match.map(Number);
  const date = new Date(Date.UTC(y, mo - 1, d, h, mi, s));
  if (Number.isNaN(date.getTime())) return null;
  if (date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString();
}
var FINISHED_LABELS = /* @__PURE__ */ new Set(["FT", "AET", "AP", "Pen.", "After Pen.", "Awd.", "W.O."]);
var OTHER_PREFIXES = ["Postp", "Canc", "Abn", "Susp", "Del", "Int", "Aban"];
function classifyStatus(state, esid) {
  const label2 = (state || "").trim();
  if (!label2) return esid === 2 ? "live" : "scheduled";
  if (FINISHED_LABELS.has(label2)) return "finished";
  if (OTHER_PREFIXES.some((prefix) => label2.startsWith(prefix))) return "other";
  if (label2 === "HT") return "live";
  if (/^\d+(\+\d+)?'$/.test(label2)) return "live";
  if (label2 === "NS") return "scheduled";
  if (esid === 2) return "live";
  if (esid === 6) return "finished";
  return "other";
}
function parseMinute(state) {
  const match = /^(\d+)(?:\+(\d+))?'$/.exec((state || "").trim());
  if (!match) return null;
  return Number(match[1]) + Number(match[2] || 0);
}
function normalizeColor(value) {
  if (!value) return null;
  const hex = value.trim().replace(/^#/, "");
  return /^[0-9a-fA-F]{6}$/.test(hex) ? `#${hex.toLowerCase()}` : null;
}
function toShortName(team, fallback) {
  const abr = (team?.Abr || "").trim();
  if (abr) return abr.slice(0, 4).toUpperCase();
  const initials = fallback.split(/\s+/).filter(Boolean).map((word) => word[0]).join("").slice(0, 3);
  return initials.toUpperCase() || "?";
}
function normalizeLogoPath(value) {
  if (!value) return null;
  const trimmed = value.trim().replace(/^\/+/, "");
  if (!/^[a-z0-9][a-z0-9/_-]*\.png$/i.test(trimmed)) return null;
  if (trimmed.includes("..") || trimmed.includes("//")) return null;
  return trimmed.split("/").length <= 3 ? trimmed : null;
}
function normalizeBadgeName(value) {
  if (!value) return null;
  const trimmed = value.trim().replace(/^\/+/, "");
  if (!/^[a-z0-9][a-z0-9 ._'-]*\.(png|jpe?g)$/i.test(trimmed)) return null;
  if (trimmed.includes("..") || trimmed.includes("/") || trimmed.includes("\\")) return null;
  return trimmed;
}
function toScore(value, status) {
  if (value === void 0 || value === null || value === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  if (status === "scheduled" || status === "other") return null;
  return parsed;
}
function normalizeLiveScores(raw, date) {
  const day = raw || {};
  const leagues = [];
  const matches = [];
  const seenLeagues = /* @__PURE__ */ new Set();
  (day.Stages || []).forEach((stage, index) => {
    const events = stage.Events || [];
    if (events.length === 0) return;
    const leagueId = String(stage.Sid || stage.CompN || stage.Snm || `stage-${index}`);
    if (!seenLeagues.has(leagueId)) {
      seenLeagues.add(leagueId);
      leagues.push({
        id: leagueId,
        name: (stage.Snm || stage.CompN || "Competition").trim(),
        country: (stage.Cnm || stage.CompST || "").trim(),
        order: leagues.length,
        badgeUrl: normalizeBadgeName(stage.badgeUrl)
      });
    }
    events.forEach((event) => {
      const homeTeam = event.T1?.[0];
      const awayTeam = event.T2?.[0];
      const homeName = (homeTeam?.Nm || "").trim();
      const awayName = (awayTeam?.Nm || "").trim();
      if (!homeName || !awayName) return;
      const status = classifyStatus(event.Eps, event.Esid);
      const matchId = String(event.Eid || `${leagueId}-${homeName}-${awayName}`);
      matches.push({
        id: matchId,
        leagueId,
        status,
        statusLabel: (event.Eps || "").trim(),
        minute: parseMinute(event.Eps),
        kickoff: parseUpstreamStamp(event.Esd),
        home: {
          name: homeName,
          short: toShortName(homeTeam, homeName),
          color: normalizeColor(homeTeam?.Fc),
          logo: normalizeLogoPath(homeTeam?.Img),
          score: toScore(event.Tr1, status)
        },
        away: {
          name: awayName,
          short: toShortName(awayTeam, awayName),
          color: normalizeColor(awayTeam?.Fc),
          logo: normalizeLogoPath(awayTeam?.Img),
          score: toScore(event.Tr2, status)
        }
      });
    });
  });
  const statusRank = { live: 0, finished: 1, scheduled: 2, other: 3 };
  matches.sort((a, b) => {
    if (a.status !== b.status) return statusRank[a.status] - statusRank[b.status];
    const at = a.kickoff ? Date.parse(a.kickoff) : Number.MAX_SAFE_INTEGER;
    const bt = b.kickoff ? Date.parse(b.kickoff) : Number.MAX_SAFE_INTEGER;
    if (at !== bt) return at - bt;
    return a.home.name.localeCompare(b.home.name);
  });
  return {
    ok: true,
    date,
    updatedAt: typeof day.Ts === "number" ? day.Ts * 1e3 : Date.now(),
    leagues,
    matches
  };
}

// lib/alertTemplates.ts
var DEFAULT_ALERT_TEMPLATES_MM = {
  kickoffTitle: "\u26BD \u1005\u1010\u1004\u103A\u1015\u103C\u102E\u1038 \u2014 {home} vs {away}",
  kickoffBody: "{league} \xB7 {score}",
  scoreTitle: "\u{1F945} \u1002\u102D\u102F\u1038 \u2014 {home} vs {away}",
  scoreBody: "{league} \xB7 {from} \u2192 {to} \xB7 {minute}",
  finishedTitle: "\u{1F3C1} \u1015\u103C\u102E\u1038\u1006\u102F\u1036\u1038 \u2014 {home} vs {away}",
  finishedBody: "{league} \xB7 {score}",
  oddsTitle: "\u{1F4CA} {kind} \u1015\u103C\u1031\u102C\u1004\u103A\u1038 \u2014 {home} vs {away}",
  oddsBody: "{league} \xB7 {from} \u2192 {to}"
};
var MAX_TITLE_LEN = 120;
var MAX_BODY_LEN = 180;
function cleanLine(value, maxLen) {
  return String(value ?? "").replace(/[\r\n\t]+/g, " ").replace(/\u0000/g, "").trim().slice(0, maxLen);
}
function normalizeAlertTemplates(raw, fallback = DEFAULT_ALERT_TEMPLATES_MM) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...fallback };
  }
  const src = raw;
  const pick = (key, maxLen) => {
    const cleaned = cleanLine(src[key], maxLen);
    return cleaned || fallback[key];
  };
  return {
    kickoffTitle: pick("kickoffTitle", MAX_TITLE_LEN),
    kickoffBody: pick("kickoffBody", MAX_BODY_LEN),
    scoreTitle: pick("scoreTitle", MAX_TITLE_LEN),
    scoreBody: pick("scoreBody", MAX_BODY_LEN),
    finishedTitle: pick("finishedTitle", MAX_TITLE_LEN),
    finishedBody: pick("finishedBody", MAX_BODY_LEN),
    oddsTitle: pick("oddsTitle", MAX_TITLE_LEN),
    oddsBody: pick("oddsBody", MAX_BODY_LEN)
  };
}
function renderAlertTemplate(template, vars) {
  const safeTemplate = cleanLine(template, MAX_BODY_LEN);
  if (!safeTemplate) return "";
  const replaced = safeTemplate.replace(/\{(home|away|league|score|from|to|minute|kind)\}/g, (_m, key) => {
    const val = vars[key];
    return val ? String(val).trim() : "";
  });
  return replaced.replace(/\s*·\s*(?=·|$)/g, "").replace(/^\s*·\s*/g, "").replace(/\s*·\s*$/g, "").replace(/\s{2,}/g, " ").replace(/\s*—\s*$/g, "").trim();
}
function parseAlertTemplatesJson(rawJson, fallback = DEFAULT_ALERT_TEMPLATES_MM) {
  if (typeof rawJson !== "string" || !rawJson.trim()) {
    return { ...fallback };
  }
  try {
    return normalizeAlertTemplates(JSON.parse(rawJson), fallback);
  } catch {
    return { ...fallback };
  }
}

// workers/mix555/src/push.ts
var SCHEMA_STATEMENTS = [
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
  `CREATE INDEX IF NOT EXISTS idx_push_sent_at ON push_sent(at_ms)`
];
var schemaReady = false;
var BASE_SCHEMA = [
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
   )`
];
var baseSchemaReady = false;
async function ensureBaseSchema(env) {
  if (!baseSchemaReady) {
    for (const statement of BASE_SCHEMA) {
      await env.DB.prepare(statement).run();
    }
    baseSchemaReady = true;
  }
  await ensurePushSchema(env);
}
async function ensurePushSchema(env) {
  if (schemaReady) {
    const probe = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'push_subscriptions'"
    ).first();
    if (probe?.name) return;
    schemaReady = false;
  }
  for (const statement of SCHEMA_STATEMENTS) {
    await env.DB.prepare(statement).run();
  }
  try {
    await env.DB.prepare(
      "ALTER TABLE push_subscriptions ADD COLUMN templates_json TEXT NOT NULL DEFAULT ''"
    ).run();
  } catch {
  }
  try {
    await env.DB.prepare(
      "ALTER TABLE push_subscriptions ADD COLUMN device_id TEXT NOT NULL DEFAULT ''"
    ).run();
  } catch {
  }
  try {
    await env.DB.prepare(
      "CREATE INDEX IF NOT EXISTS idx_push_subs_device ON push_subscriptions(device_id)"
    ).run();
  } catch {
  }
  schemaReady = true;
}
async function pushStats(env) {
  await ensureBaseSchema(env);
  const tableRows = await env.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'push_%' ORDER BY name"
  ).all();
  const tables = (tableRows.results ?? []).map((row) => row.name);
  const count = async (sql) => {
    const row = await env.DB.prepare(sql).first();
    return Number(row?.n ?? 0);
  };
  const [subscriptions, enabled, watches, sent, endpointRows] = await Promise.all([
    count("SELECT COUNT(*) AS n FROM push_subscriptions"),
    count("SELECT COUNT(*) AS n FROM push_subscriptions WHERE enabled = 1"),
    count("SELECT COUNT(*) AS n FROM push_watches"),
    count("SELECT COUNT(*) AS n FROM push_sent"),
    env.DB.prepare("SELECT endpoint FROM push_subscriptions WHERE enabled = 1").all()
  ]);
  const byProvider = {
    wns: 0,
    fcm: 0,
    apns: 0,
    mozilla: 0,
    other: 0
  };
  for (const row of endpointRows.results ?? []) {
    byProvider[detectPushProvider(row.endpoint)] += 1;
  }
  const keyRow = await env.DB.prepare(
    "SELECT value FROM mix555_meta WHERE key = 'vapid_private_jwk'"
  ).first();
  return {
    tables,
    subscriptions,
    enabled,
    watches,
    sent,
    vapid: Boolean(keyRow?.value),
    byProvider
  };
}
function b64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function publicKeyFromJwk(jwk) {
  const x = jwk.x ?? "";
  const y = jwk.y ?? "";
  const decode = (value) => {
    const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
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
async function readMeta(env, key) {
  const row = await env.DB.prepare("SELECT value FROM mix555_meta WHERE key = ?").bind(key).first();
  return row ? row.value : null;
}
async function getVapidKeys(env) {
  const [pub, priv] = await Promise.all([
    readMeta(env, "vapid_public_key"),
    readMeta(env, "vapid_private_jwk")
  ]);
  if (pub && priv) {
    try {
      return { publicKey: pub, privateJwk: JSON.parse(priv) };
    } catch {
    }
  }
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
    "verify"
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
    ).bind(JSON.stringify(privateJwk))
  ]);
  return { publicKey, privateJwk };
}
async function pushIdFor(endpoint) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0");
  return hex.slice(0, 40);
}
async function savePushSubscription(env, input) {
  const now = Date.now();
  const id = await pushIdFor(input.endpoint);
  const kinds = input.kinds ?? {};
  const deviceId = String(input.deviceId ?? "").trim().slice(0, 80);
  const hasTemplates = Boolean(input.templates && typeof input.templates === "object");
  const templatesJson = hasTemplates ? JSON.stringify(normalizeAlertTemplates(input.templates, DEFAULT_ALERT_TEMPLATES_MM)) : "";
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
  ).bind(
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
  ).run();
  if (deviceId) {
    const duplicates = await env.DB.prepare(
      "SELECT id FROM push_subscriptions WHERE device_id = ? AND id != ?"
    ).bind(deviceId, id).all();
    const staleIds = (duplicates.results ?? []).map((row) => row.id);
    if (staleIds.length > 0) {
      const cleanup = [];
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
    ).bind(id).first();
    return { subscriptionId: id, watches: Number(existing?.n ?? 0) };
  }
  const normalized = [];
  const seen = /* @__PURE__ */ new Set();
  for (const watch of input.watches) {
    const key = String(watch?.key ?? "").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    normalized.push({
      key,
      home: String(watch.home ?? ""),
      away: String(watch.away ?? ""),
      league: String(watch.league ?? ""),
      start: String(watch.start ?? "")
    });
  }
  const existingWatches = await env.DB.prepare(
    "SELECT watch_key, home, away, league, start_time FROM push_watches WHERE subscription_id = ?"
  ).bind(id).all();
  const existingByKey = /* @__PURE__ */ new Map();
  for (const row of existingWatches.results ?? []) {
    const key = String(row.watch_key ?? "");
    if (!key) continue;
    existingByKey.set(key, {
      home: String(row.home ?? ""),
      away: String(row.away ?? ""),
      league: String(row.league ?? ""),
      start: String(row.start_time ?? "")
    });
  }
  const incomingKeys = new Set(normalized.map((w) => w.key));
  const statements = [];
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
    const changed = prev.home !== watch.home || prev.away !== watch.away || prev.league !== watch.league || prev.start !== watch.start;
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
function decodeBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}
function concatBytes(...parts) {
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
function utf8(value) {
  return new TextEncoder().encode(value);
}
async function hmacSha256(keyBytes, data) {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, data);
  return new Uint8Array(signature);
}
var HKDF_INFO_SUFFIX = new Uint8Array([1]);
async function encryptWebPushPayload(keys, payload) {
  const uaPublic = decodeBase64Url(keys.p256dh);
  const authSecret = decodeBase64Url(keys.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) {
    throw new Error("invalid p256dh key");
  }
  if (authSecret.length !== 16) {
    throw new Error("invalid auth secret");
  }
  const local = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits"
  ]);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", local.publicKey));
  const uaKey = await crypto.subtle.importKey(
    "raw",
    uaPublic,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    []
  );
  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, local.privateKey, 256)
  );
  const prkKey = await hmacSha256(authSecret, sharedSecret);
  const keyInfo = concatBytes(utf8("WebPush: info\0"), uaPublic, asPublic);
  const ikm = await hmacSha256(prkKey, concatBytes(keyInfo, HKDF_INFO_SUFFIX));
  const salt = crypto.getRandomValues(new Uint8Array(16));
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
    cek,
    { name: "AES-GCM" },
    false,
    ["encrypt"]
  );
  const record = concatBytes(payload, new Uint8Array([2]));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce },
      aesKey,
      record
    )
  );
  const recordSize = 4096;
  const header = new Uint8Array(16 + 4 + 1 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, recordSize, false);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return concatBytes(header, ciphertext);
}
async function createVapidAuthorization(privateJwk, publicKey, endpoint, subject, nowMs = Date.now()) {
  const header = b64url(utf8(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64url(
    utf8(
      JSON.stringify({
        aud: new URL(endpoint).origin,
        exp: Math.floor(nowMs / 1e3) + 12 * 60 * 60,
        sub: subject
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
      utf8(signingInput)
    )
  );
  return `vapid t=${signingInput}.${b64url(signature)}, k=${publicKey}`;
}
var DEFAULT_VAPID_SUBJECT = "https://itest-codes-ai-pi.vercel.app";
function detectPushProvider(endpoint) {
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
function buildPushHeaders(params) {
  const provider = detectPushProvider(params.endpoint);
  const ttl = Math.max(60, Math.round(params.ttlSeconds ?? 600));
  const headers = {
    Authorization: params.authorization,
    "Content-Encoding": "aes128gcm",
    "Content-Type": "application/octet-stream",
    TTL: String(ttl),
    Urgency: "high"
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
async function sendPush(env, subscription, message) {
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
      tag: message.tag
    });
    const response = await fetch(subscription.endpoint, {
      method: "POST",
      headers,
      body,
      signal: typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(6e3) : void 0
    });
    let detail;
    if (!response.ok) {
      const wnsStatus = response.headers.get("x-wns-status") || "";
      const wnsError = response.headers.get("x-wns-error-description") || "";
      const bodySnippet = (await response.text().catch(() => "")).replace(/\s+/g, " ").trim().slice(0, 120);
      const parts = [wnsStatus, wnsError, bodySnippet].filter(Boolean);
      if (parts.length > 0) detail = parts.join(" \xB7 ");
    }
    return {
      ok: response.ok,
      gone: response.status === 404 || response.status === 410,
      status: response.status,
      provider,
      detail
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("push send failed", provider, msg);
    return { ok: false, gone: false, status: 0, provider, detail: msg.slice(0, 120) };
  }
}
function label(status, minute) {
  if (status === "live") return minute ? `${minute}'` : "Live";
  if (status === "finished") return "FT";
  if (status === "scheduled") return "NS";
  return status || "";
}
function scoreText(match) {
  const h = match.home.score ?? 0;
  const a = match.away.score ?? 0;
  return `${h} - ${a}`;
}
function goalScoreText(home, away, scorerSide) {
  if (scorerSide === "home") return `[${home}] - ${away}`;
  if (scorerSide === "away") return `${home} - [${away}]`;
  if (scorerSide === "both") return `[${home}] - [${away}]`;
  return `${home} - ${away}`;
}
async function evaluateAndSend(env, nowMs = Date.now(), opts = {}) {
  await ensurePushSchema(env);
  const subsRes = await env.DB.prepare(
    `SELECT id, endpoint, p256dh, auth, uid, enabled, kickoff, score, finished, odds, templates_json
     FROM push_subscriptions WHERE enabled = 1`
  ).all();
  const subs = subsRes.results ?? [];
  if (subs.length === 0) return { sent: 0, pruned: 0, watched: 0 };
  const dates = opts.days ?? [-1, 0, 1].map((delta) => toIsoDate(new Date(nowMs + delta * 864e5)));
  const byFixture = /* @__PURE__ */ new Map();
  await Promise.all(
    dates.map(async (date) => {
      const upstream = toUpstreamDate(date);
      if (!upstream) return;
      try {
        const response = await fetch(`${LIVESCORES_BASE}/${upstream}/0`, {
          cache: "no-store",
          headers: { accept: "application/json", "user-agent": "mix555-odds-api/1.0" }
        });
        if (!response.ok) return;
        const raw = await response.json();
        const payload = normalizeLiveScores(raw, date);
        for (const match of payload.matches) byFixture.set(match.id, match);
      } catch {
      }
    })
  );
  if (byFixture.size === 0) return { sent: 0, pruned: 0, watched: 0 };
  const watchRes = await env.DB.prepare(
    `SELECT subscription_id, watch_key, home, away, league, start_time,
            last_status, last_home, last_away, last_min
     FROM push_watches`
  ).all();
  const watches = watchRes.results ?? [];
  if (watches.length === 0) return { sent: 0, pruned: 0, watched: 0 };
  const subById = new Map(subs.map((sub) => [sub.id, sub]));
  const updates = [];
  const pushes = [];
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
      if (prevStatus !== "live" && prevStatus !== "finished" && status === "live" && sub.kickoff) {
        const koVars = {
          home: homeTeam,
          away: awayTeam,
          league,
          score: `${minLabel} \xB7 ${liveScore}`,
          from: "",
          to: liveScore,
          minute: minLabel,
          kind: "Kick-off"
        };
        pushes.push({
          sub,
          sentKey: `${sub.id}:ko:${watch.watch_key}`,
          message: {
            title: renderAlertTemplate(templates.kickoffTitle, koVars) || `\u26BD \u1005\u1010\u1004\u103A\u1015\u103C\u102E\u1038 \u2014 ${homeTeam} vs ${awayTeam}`,
            body: renderAlertTemplate(templates.kickoffBody, koVars),
            tag: `ko-${watch.watch_key}`
          }
        });
      }
      if (sub.score && status !== "scheduled" && home !== null && away !== null && (prevHome !== null && prevAway !== null && (home !== prevHome || away !== prevAway) || prevHome === null && prevAway === null && prevStatus === "live" && (home > 0 || away > 0))) {
        const baseHome = prevHome ?? 0;
        const baseAway = prevAway ?? 0;
        const homeDiff = home - baseHome;
        const awayDiff = away - baseAway;
        const scorerSide = homeDiff > 0 && awayDiff > 0 ? "both" : homeDiff > 0 ? "home" : awayDiff > 0 ? "away" : null;
        const fromText = `${baseHome} - ${baseAway}`;
        const toText = goalScoreText(home, away, scorerSide);
        const scVars = {
          home: homeTeam,
          away: awayTeam,
          league,
          score: toText,
          from: fromText,
          to: toText,
          minute: minLabel,
          kind: "Goal"
        };
        pushes.push({
          sub,
          sentKey: `${sub.id}:sc:${watch.watch_key}:${fromText}>${toText}`,
          message: {
            title: renderAlertTemplate(templates.scoreTitle, scVars) || `\u{1F945} \u1002\u102D\u102F\u1038 \u2014 ${homeTeam} vs ${awayTeam}`,
            body: renderAlertTemplate(templates.scoreBody, scVars),
            tag: `sc-${watch.watch_key}`
          }
        });
      }
      if (prevStatus !== "finished" && status === "finished" && sub.finished) {
        const ftVars = {
          home: homeTeam,
          away: awayTeam,
          league,
          score: liveScore,
          from: "",
          to: liveScore,
          minute: "FT",
          kind: "FT"
        };
        pushes.push({
          sub,
          sentKey: `${sub.id}:ft:${watch.watch_key}`,
          message: {
            title: renderAlertTemplate(templates.finishedTitle, ftVars) || `\u{1F3C1} \u1015\u103C\u102E\u1038\u1006\u102F\u1036\u1038 \u2014 ${homeTeam} vs ${awayTeam}`,
            body: renderAlertTemplate(templates.finishedBody, ftVars),
            tag: `ft-${watch.watch_key}`
          }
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
  for (let i = 0; i < updates.length; i += 80) {
    await env.DB.batch(updates.slice(i, i + 80));
  }
  let sent = 0;
  const gone = [];
  const ledger = [];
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
        )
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
  let pruned = 0;
  if (gone.length > 0) {
    await env.DB.batch(
      gone.map((id) => env.DB.prepare("DELETE FROM push_subscriptions WHERE id = ?").bind(id))
    );
    pruned = gone.length;
  }
  ledger.push(
    env.DB.prepare("DELETE FROM push_sent WHERE at_ms < ?").bind(nowMs - 7 * 864e5)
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
async function sendBroadcastPush(env, message) {
  await ensureBaseSchema(env);
  const subsRes = await env.DB.prepare(
    `SELECT id, endpoint, p256dh, auth, uid, enabled, kickoff, score, finished, odds
     FROM push_subscriptions
     WHERE enabled = 1
     ORDER BY updated_at DESC
     LIMIT 200`
  ).all();
  const subs = subsRes.results ?? [];
  if (subs.length === 0) {
    return { sent: 0, failed: 0, pruned: 0, total: 0 };
  }
  let sent = 0;
  let failed = 0;
  const gone = [];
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
        )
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
    const stmts = [];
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

// workers/mix555/src/index.ts
function constantTimeEqual(a, b) {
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
function corsHeaders(request, env) {
  const configured = String(env.ALLOWED_ORIGINS ?? "*").trim();
  const origin = request.headers.get("Origin") ?? "";
  let allowOrigin = "*";
  if (configured && configured !== "*") {
    const allowed = configured.split(",").map((item) => item.trim()).filter(Boolean);
    allowOrigin = origin && allowed.includes(origin) ? origin : allowed[0] ?? "";
  }
  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "X-Content-Type-Options": "nosniff"
  };
  if (allowOrigin) headers["Access-Control-Allow-Origin"] = allowOrigin;
  if (allowOrigin !== "*") headers["Vary"] = "Origin";
  return headers;
}
function jsonResponse(body, status, request, env, cacheSeconds = 0) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    ...corsHeaders(request, env),
    "Cache-Control": cacheSeconds > 0 ? `public, max-age=${cacheSeconds}, s-maxage=${cacheSeconds}` : "no-store"
  };
  return new Response(JSON.stringify(body), { status, headers });
}
var DEFAULT_FIREBASE_PROJECT_ID = "gen-lang-client-0479900943";
var DEFAULT_ADMIN_EMAIL = "xtmm.live@gmail.com";
var FIREBASE_JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
var cachedJwks = null;
function decodeB64UrlBytes(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}
function isTrustedBroadcastOrigin(origin, env) {
  if (!origin) return false;
  const configured = String(env.ALLOWED_ORIGINS ?? "").trim();
  if (configured && configured !== "*") {
    const allowed = configured.split(",").map((item) => item.trim()).filter(Boolean);
    return allowed.includes(origin);
  }
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    if (parsed.protocol === "https:") {
      return host === "itest-codes-ai-pi.vercel.app" || host.endsWith(".run.app") || host.endsWith(".vercel.app");
    }
    if (parsed.protocol === "http:") {
      return host === "localhost" || host === "127.0.0.1";
    }
    return false;
  } catch {
    return false;
  }
}
function authCorsHeaders(request, env) {
  const origin = request.headers.get("Origin") ?? "";
  const headers = {
    "Access-Control-Allow-Methods": "GET, PUT, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "X-Content-Type-Options": "nosniff",
    Vary: "Origin"
  };
  if (isTrustedBroadcastOrigin(origin, env)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}
function authJsonResponse(body, status, request, env) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...authCorsHeaders(request, env)
    }
  });
}
function sanitizeBroadcastLinkUrl(raw) {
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
async function fetchFirebaseJwks(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedJwks && cachedJwks.expiresAt > now) {
    return cachedJwks.keys;
  }
  const response = await fetch(FIREBASE_JWKS_URL, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`jwks fetch ${response.status}`);
  }
  const data = await response.json();
  const keys = Array.isArray(data?.keys) ? data.keys : [];
  if (keys.length === 0) {
    throw new Error("jwks empty");
  }
  const cc = response.headers.get("Cache-Control") || "";
  const match = cc.match(/max-age=(\d+)/i);
  const maxAgeSec = match ? Math.max(300, Math.min(21600, Number(match[1]))) : 3600;
  cachedJwks = { keys, expiresAt: now + maxAgeSec * 1e3 };
  return keys;
}
async function verifyFirebaseAdminRequest(request, env) {
  const authHeader = request.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return { ok: false, status: 401, error: "Authorization token required" };
  }
  const parts = token.split(".");
  if (parts.length !== 3) {
    return { ok: false, status: 401, error: "Malformed token" };
  }
  let header;
  let payload;
  try {
    const dec = new TextDecoder();
    header = JSON.parse(dec.decode(decodeB64UrlBytes(parts[0])));
    payload = JSON.parse(dec.decode(decodeB64UrlBytes(parts[1])));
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
    decodeB64UrlBytes(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
  );
  if (!sigValid) {
    return { ok: false, status: 401, error: "Invalid token signature" };
  }
  const projectId = String(env.FIREBASE_PROJECT_ID ?? DEFAULT_FIREBASE_PROJECT_ID).trim();
  const adminEmail = String(env.ADMIN_EMAIL ?? DEFAULT_ADMIN_EMAIL).trim().toLowerCase();
  const nowSec = Math.floor(Date.now() / 1e3);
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
async function setMeta(env, key, value) {
  await env.DB.prepare(
    "INSERT INTO mix555_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).bind(key, value).run();
}
async function getMeta(env, key) {
  const row = await env.DB.prepare("SELECT value FROM mix555_meta WHERE key = ?").bind(key).first();
  return row ? row.value : null;
}
async function resolveConfiguredEndpoint(env) {
  const d1Raw = await getMeta(env, MIX555_ENDPOINT_META_KEY) ?? "";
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
async function collectOnce(env, nowMs = Date.now()) {
  const resolved = await resolveConfiguredEndpoint(env);
  if (!resolved.url) {
    const message = "555mix API URL is not configured (set it in Admin Dashboard).";
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO mix555_meta (key, value) VALUES ('last_poll_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      ).bind(String(nowMs)),
      env.DB.prepare(
        "INSERT INTO mix555_meta (key, value) VALUES ('last_error', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      ).bind(message)
    ]);
    return {
      ok: false,
      collectionId: null,
      slateDate: "",
      totalOpen: 0,
      insertedOpening: 0,
      movedMatches: 0,
      recordedChanges: 0,
      error: message
    };
  }
  const endpoint = resolved.url;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15e3);
  let payload;
  try {
    const response = await fetch(endpoint, {
      cache: "no-store",
      headers: {
        accept: "application/json",
        "user-agent": "mix555-odds-tracker/1.0"
      },
      signal: controller.signal
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    payload = await response.json();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO mix555_meta (key, value) VALUES ('last_poll_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      ).bind(String(nowMs)),
      env.DB.prepare(
        "INSERT INTO mix555_meta (key, value) VALUES ('last_error', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      ).bind(message.slice(0, 300))
    ]);
    return {
      ok: false,
      collectionId: null,
      slateDate: "",
      totalOpen: 0,
      insertedOpening: 0,
      movedMatches: 0,
      recordedChanges: 0,
      error: message
    };
  } finally {
    clearTimeout(timeoutId);
  }
  const rawMatches = Array.isArray(payload?.matches) ? payload.matches : [];
  const adapted = adaptMix555Matches(rawMatches);
  if (adapted.length === 0) {
    const [lastError2, lastPollRaw2] = await Promise.all([
      getMeta(env, "last_error"),
      getMeta(env, "last_poll_at")
    ]);
    const lastPollAt2 = Number(lastPollRaw2 ?? 0);
    const shouldWritePollAt2 = !Number.isFinite(lastPollAt2) || lastPollAt2 <= 0 || nowMs - lastPollAt2 >= 10 * 60 * 1e3;
    const metaStmts = [];
    if (shouldWritePollAt2) {
      metaStmts.push(
        env.DB.prepare(
          "INSERT INTO mix555_meta (key, value) VALUES ('last_poll_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
        ).bind(String(nowMs))
      );
    }
    if (lastError2) {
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
      skippedEmpty: true
    };
  }
  const rawById = /* @__PURE__ */ new Map();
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
  ).bind(collectionId).all();
  const existingMap = /* @__PURE__ */ new Map();
  for (const row of existingRes.results ?? []) {
    existingMap.set(Number(row.mix555_id), row);
  }
  const accumulatedRawById = /* @__PURE__ */ new Map();
  for (const saved of parseMix555RawMatches(
    (existingRes.results ?? []).map((row) => row.raw_json)
  )) {
    accumulatedRawById.set(Number(saved.id), saved);
  }
  for (const raw of rawMatches) {
    if (raw && typeof raw.id === "number") accumulatedRawById.set(raw.id, raw);
  }
  const snapshotMatches = parseMix555RawMatches([...accumulatedRawById.values()]);
  const openRawMatches = [];
  const stmts = [];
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
  const prevSlate = await env.DB.prepare(
    "SELECT match_count FROM mix555_slates WHERE collection_id = ?"
  ).bind(collectionId).first();
  const slateChanged = !prevSlate || insertedOpening > 0 || movedMatches > 0 || prevSlate.match_count !== snapshotMatches.length;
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
    getMeta(env, "last_poll_at")
  ]);
  const lastPollAt = Number(lastPollRaw ?? 0);
  const hasRealChanges = slateChanged || insertedOpening > 0 || movedMatches > 0;
  const shouldWritePollAt = hasRealChanges || !Number.isFinite(lastPollAt) || lastPollAt <= 0 || nowMs - lastPollAt >= 10 * 60 * 1e3;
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
    recordedChanges
  };
}
async function readSnapshot(env, requestedCollectionId) {
  let targetId = requestedCollectionId && Number.isFinite(requestedCollectionId) ? Math.trunc(requestedCollectionId) : null;
  if (!targetId) {
    const rawLatest = await getMeta(env, "latest_collection_id");
    targetId = rawLatest ? Number(rawLatest) : null;
  }
  let slate = null;
  if (targetId && Number.isFinite(targetId)) {
    slate = await env.DB.prepare(
      `SELECT collection_id, slate_date, first_seen_at, last_seen_at, match_count, last_payload_json
       FROM mix555_slates WHERE collection_id = ?`
    ).bind(targetId).first();
  }
  if (!slate) {
    slate = await env.DB.prepare(
      `SELECT collection_id, slate_date, first_seen_at, last_seen_at, match_count, last_payload_json
       FROM mix555_slates ORDER BY last_seen_at DESC LIMIT 1`
    ).first();
  }
  if (!slate) {
    const lastPollRaw2 = await getMeta(env, "last_poll_at");
    return {
      collectionId: null,
      date: "",
      updatedAt: lastPollRaw2 ? Number(lastPollRaw2) || 0 : 0,
      matches: [],
      history: {}
    };
  }
  const [matchRes, changeRes, lastPollRaw] = await Promise.all([
    env.DB.prepare(
      `SELECT mix555_id, opening_body, opening_goal, opening_home_upper, opening_at,
              last_body, last_goal, last_home_upper, last_updated_at, change_count, raw_json
       FROM mix555_matches WHERE collection_id = ?`
    ).bind(slate.collection_id).all(),
    env.DB.prepare(
      `SELECT mix555_id, at_ms, kind, from_val, to_val
       FROM mix555_changes
       WHERE collection_id = ?
       ORDER BY at_ms DESC, id DESC`
    ).bind(slate.collection_id).all(),
    getMeta(env, "last_poll_at")
  ]);
  const changesByMatch = /* @__PURE__ */ new Map();
  for (const ch of changeRes.results ?? []) {
    const key = Number(ch.mix555_id);
    const list = changesByMatch.get(key) ?? [];
    if (list.length < MIX555_MAX_CHANGES_PER_MATCH) {
      list.push({
        at: Number(ch.at_ms),
        kind: ch.kind,
        from: ch.from_val,
        to: ch.to_val
      });
      changesByMatch.set(key, list);
    }
  }
  const history = {};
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
        recordedAt: Number(row.opening_at) || 0
      },
      last: {
        handicap: row.last_body,
        goalLine: row.last_goal,
        homeUpper: Number(row.last_home_upper) === 1
      }
    };
  }
  let matches = parseMix555RawMatches(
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
    history
  };
}
var index_default = {
  async scheduled(_event, env, ctx) {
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
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      const preflightPath = new URL(request.url).pathname.replace(/\/+$/, "") || "/";
      if (preflightPath === "/api/push/broadcast" || preflightPath === "/api/mix555/admin/config" || preflightPath === "/api/mix555/admin/test") {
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
            error: "Missing D1 binding 'DB'. Go to Worker Settings -> Bindings -> Add D1 Database with Variable name 'DB' and database 'mix555-odds', then Deploy."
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
          getMeta(env, "last_error")
        ]);
        return jsonResponse(
          {
            ok: true,
            latestCollectionId: latestCollectionId ? Number(latestCollectionId) : null,
            lastPollAt: lastPollAt ? Number(lastPollAt) : null,
            lastError: lastError || null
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
        ).all();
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
            getMeta(env, "last_error")
          ]);
          return authJsonResponse(
            {
              ok: true,
              configured: Boolean(resolved.url),
              source: resolved.source,
              endpointUrl: resolved.url,
              maskedUrl: resolved.url ? maskMix555EndpointUrl(resolved.url) : "",
              lastPollAt: lastPollRaw ? Number(lastPollRaw) || null : null,
              lastError: lastError || null
            },
            200,
            request,
            env
          );
        }
        const body = await request.json().catch(() => null);
        if (body?.clear === true) {
          await setMeta(env, MIX555_ENDPOINT_META_KEY, "");
          const resolved = await resolveConfiguredEndpoint(env);
          return authJsonResponse(
            {
              ok: true,
              configured: Boolean(resolved.url),
              source: resolved.source,
              endpointUrl: resolved.url,
              maskedUrl: resolved.url ? maskMix555EndpointUrl(resolved.url) : ""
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
            maskedUrl: maskMix555EndpointUrl(checked.url)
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
        const body = await request.json().catch(() => null);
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
        const timeoutId = setTimeout(() => controller.abort(), 1e4);
        try {
          const upstream = await fetch(targetUrl, {
            cache: "no-store",
            redirect: "error",
            headers: {
              accept: "application/json",
              "user-agent": "mix555-odds-tracker/1.0"
            },
            signal: controller.signal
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
          const data = await upstream.json().catch(() => null);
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
              latencyMs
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
      if (request.method === "GET" && path === "/api/push/config") {
        await ensureBaseSchema(env);
        const keys = await getVapidKeys(env);
        return jsonResponse({ ok: true, publicKey: keys.publicKey }, 200, request, env, 300);
      }
      if (request.method === "POST" && path === "/api/push/sync") {
        await ensureBaseSchema(env);
        const body = await request.json().catch(() => null);
        const sub = body?.subscription;
        if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
          return jsonResponse({ ok: false, error: "subscription is required" }, 400, request, env);
        }
        const saved = await savePushSubscription(env, {
          endpoint: sub.endpoint,
          p256dh: sub.keys.p256dh,
          auth: sub.keys.auth,
          uid: String(body?.uid ?? ""),
          deviceId: typeof body?.deviceId === "string" ? body.deviceId : void 0,
          kinds: body?.kinds,
          // Absent means "keep the stored watch list"; an array replaces it.
          watches: Array.isArray(body?.watches) ? body.watches : void 0,
          templates: body?.templates && typeof body.templates === "object" && !Array.isArray(body.templates) ? body.templates : void 0
        });
        console.log("push sync", saved.subscriptionId.slice(0, 8), "watches", saved.watches, "kinds", JSON.stringify(body?.kinds ?? {}));
        return jsonResponse({ ok: true, ...saved }, 200, request, env);
      }
      if (request.method === "POST" && path === "/api/push/unsubscribe") {
        await ensureBaseSchema(env);
        const body = await request.json().catch(() => null);
        const endpointUrl = String(body?.endpoint ?? "").trim();
        if (!endpointUrl) {
          return jsonResponse({ ok: false, error: "endpoint is required" }, 400, request, env);
        }
        const id = await pushIdFor(endpointUrl);
        await env.DB.batch([
          env.DB.prepare("DELETE FROM push_watches WHERE subscription_id = ?").bind(id),
          env.DB.prepare("DELETE FROM push_subscriptions WHERE id = ?").bind(id)
        ]);
        return jsonResponse({ ok: true, removed: 1 }, 200, request, env);
      }
      if (request.method === "GET" && path === "/api/push/stats") {
        const stats = await pushStats(env);
        return jsonResponse({ ok: true, ...stats }, 200, request, env, 0);
      }
      if (request.method === "POST" && path === "/api/push/test") {
        await ensureBaseSchema(env);
        const body = await request.json().catch(() => null);
        const endpointUrl = String(body?.endpoint ?? "").trim();
        if (!endpointUrl) {
          return jsonResponse({ ok: false, error: "endpoint is required" }, 400, request, env);
        }
        const id = await pushIdFor(endpointUrl);
        const row = await env.DB.prepare(
          "SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE id = ?"
        ).bind(id).first();
        if (!row) {
          return jsonResponse({ ok: false, error: "subscription not found" }, 404, request, env);
        }
        const result = await sendPush(
          env,
          { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
          {
            title: "\u{1F514} \u1005\u1019\u103A\u1038\u101E\u1015\u103A\u1019\u103E\u102F \u2014 Test push",
            body: "\u1016\u102F\u1014\u103A\u1038\u1015\u102D\u1010\u103A\u1011\u102C\u1038\u1001\u103B\u102D\u1014\u103A\u1010\u1031\u102C\u1004\u103A alert \u1010\u1000\u103A\u1015\u102B\u1019\u101A\u103A\u104B",
            tag: "test",
            url: "./"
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
            detail: result.detail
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
        const payload = await request.json().catch(() => null);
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
        const prefix = rawTone === "alert" ? "\u26A0\uFE0F " : rawTone === "important" ? "\u{1F4E2} " : rawTone === "promo" ? "\u{1F389} " : "\u{1F514} ";
        const rawId = String(payload?.id ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32);
        const result = await sendBroadcastPush(env, {
          title: `${prefix}${title}`,
          body,
          tag: rawId ? `bc-${rawId}` : `bc-${Date.now()}`,
          url: linkCheck.url || "./",
          lang: "my",
          ...senderName ? { appName: senderName } : {}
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
          hint: message.includes("no such table") ? "Run workers/mix555/schema.sql inside D1 Console to create the 4 tables." : void 0
        },
        500,
        request,
        env
      );
    }
  }
};
export {
  index_default as default
};
