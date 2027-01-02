import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dns from "dns/promises";
import { createHash, timingSafeEqual } from "crypto";
import dotenv from "dotenv";
import { loadRegistry } from "./lib/team-names.ts";
import type { TeamNamesRegistry } from "./lib/team-names-types.ts";
import {
  mergeTeamRegistry,
  normalizeTeamOverrideInput,
  type TeamOverride,
} from "./lib/team-overrides.ts";
import {
  localPairSpread,
  normalizeScannedMatches,
  parseJsonStrict as parseJsonStrictCore,
  parseOcrPipeText,
  resolveLocalScanEngine,
  teamNameKey,
  validateScannedRow,
  type LocalScanEngine,
  type ScannedMatchRow,
} from "./lib/scan-utils.ts";
import {
  applyRegistryAutoCorrection,
  applyStrictLocalNameNormalization,
} from "./lib/myanmar-ocr-fix.ts";
import {
  buildVocabularyPrompt,
  mergeVocabularyIntoRegistry,
  normalizeScanVocabulary,
} from "./lib/scan-vocabulary.ts";
import {
  buildDeterministicComparison,
  matchRowsDeterministically,
} from "./lib/odds-math.ts";
import {
  MemoryRateLimiter,
  ModelHealthTracker,
  checkDistributedRateLimit,
  resolveKvConfig,
} from "./lib/runtime-store.ts";
import { ApiKeyPool, keyFingerprint, parseApiKeyList } from "./lib/api-keys.ts";
import { AuthTokenError, verifyFirebaseIdToken } from "./lib/firebase-verify.ts";
import {
  MIX555_ENDPOINT_META_KEY,
  MIX555_MAX_CHANGES_PER_MATCH,
  adaptMix555Matches,
  buildMix555Catalog,
  maskMix555EndpointUrl,
  parseMix555RawMatches,
  validateMix555EndpointUrl,
  type Mix555CatalogPayload,
  type Mix555History,
  type Mix555Match,
  type Mix555MatchHistory,
  type Mix555Payload,
  type Mix555SnapshotPayload,
} from "./lib/mix555.ts";
// Free variants, image support and unusable-model detection live in one place
// so the scan route and the Settings model list cannot drift apart.
import {
  applyModelRemaps,
  describeModelRemap,
  describeNoImageModelError,
  describeUnlistedModelError,
  imageCapableConnections,
  isFreeOpenRouterModel,
  loadOpenRouterVisionMap,
  modelAcceptsImages,
  remapToScannableModel,
  unlistedOpenRouterModels,
  type ModelRemap,
} from "./lib/openrouter-models.ts";
// Scan-speed presets and the retired-model filter live here so the model each
// speed uses can be asserted in a test instead of read out of this file.
import {
  DEFAULT_GEMINI_MODELS,
  SCAN_MODE_PRESETS,
  pruneRetiredGeminiModels,
  resolveScanMode as resolveScanModeFromEnv,
  scanModelChain,
  teamNameModelChain,
  type ScanMode,
} from "./lib/gemini-models.ts";
import {
  LIVE_TEAM_LOGO_BASE,
  LIVESCORES_BASE,
  normalizeLiveScores,
  normalizeLogoPath,
  toIsoDate,
  toUpstreamDate,
  type LiveScoresPayload,
} from "./lib/livescores.ts";
import {
  FLASHSCORE_FSIGN,
  FLASHSCORE_USER_AGENT,
  dedupeLiveScorePayload,
  flashscoreDayOffset,
  flashscoreFeedUrl,
  mergeLiveScorePayloads,
  normalizeFlashscoreFeed,
} from "./lib/flashscore.ts";
import {
  autoStatsCacheKey,
  buildAutoStatsResponse,
  extractGroundedSources,
  extractJsonObjectFromText,
  sanitizeText,
  type AutoStatsRequest,
  type AutoStatsResponse,
} from "./lib/prediction-auto-server.ts";

const Type = {
  STRING: "STRING",
  NUMBER: "NUMBER",
  INTEGER: "INTEGER",
  BOOLEAN: "BOOLEAN",
  ARRAY: "ARRAY",
  OBJECT: "OBJECT",
};

const MAX_REQUEST_TEAM_OVERRIDES = 500;

/**
 * Safely merges client-supplied per-user Firestore team overrides over the
 * compiled base registry for a single scan or compare request.
 */
function buildEffectiveRegistry(
  baseRegistry: TeamNamesRegistry,
  rawOverrides: unknown
): { registry: TeamNamesRegistry; appliedOverrides: number } {
  if (!Array.isArray(rawOverrides) || rawOverrides.length === 0) {
    return { registry: baseRegistry, appliedOverrides: 0 };
  }
  const sanitized: TeamOverride[] = [];
  const limit = Math.min(rawOverrides.length, MAX_REQUEST_TEAM_OVERRIDES);
  for (let i = 0; i < limit; i += 1) {
    const item = rawOverrides[i];
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    const normalized = normalizeTeamOverrideInput({
      action: raw.action === "delete" ? "delete" : "upsert",
      league: String(raw.league ?? ""),
      teamName: String(raw.teamName ?? ""),
      originalName: String(raw.originalName ?? ""),
      aliases: Array.isArray(raw.aliases) ? raw.aliases.map((a) => String(a ?? "")) : [],
    });
    if (!normalized.ok) continue;
    const updatedAtMs = Number(raw.updatedAtMs);
    sanitized.push({
      id: `req_${i}`,
      ownerId: "",
      action: normalized.value.action,
      league: normalized.value.league,
      teamName: normalized.value.teamName,
      originalName: normalized.value.originalName,
      aliases: normalized.value.aliases,
      updatedAtMs: Number.isFinite(updatedAtMs) && updatedAtMs >= 0 ? updatedAtMs : i,
    });
  }
  if (sanitized.length === 0) {
    return { registry: baseRegistry, appliedOverrides: 0 };
  }
  return {
    registry: {
      ...baseRegistry,
      leagues: mergeTeamRegistry(baseRegistry.leagues, sanitized),
    },
    appliedOverrides: sanitized.length,
  };
}
// Nothing in this file may import `vite`. The dev middleware lives in
// dev-server.ts for that reason — see the note above createApp().

// Nothing here may throw at import time.
//
// This module is loaded by the serverless entry, and anything that throws
// before the handler exists cannot be caught by it — the platform answers
// with an opaque FUNCTION_INVOCATION_FAILED instead. So the module URL is
// read defensively: a bundler or a host that supplies its own loader may
// expose no import.meta at all.
function moduleDirname(): string {
  try {
    const url = typeof import.meta !== "undefined" ? import.meta.url : undefined;
    if (typeof url === "string" && url.startsWith("file:")) {
      return path.dirname(fileURLToPath(url));
    }
  } catch {
    // fall through to the working directory
  }
  return process.cwd();
}

const __dirname = moduleDirname();

/**
 * Constant-time comparison for secrets of any length. `timingSafeEqual` throws
 * when the two buffers have different byte lengths, which used to crash the
 * whole server when a wrong approval key was typed. Hashing first gives both
 * sides a fixed-length digest and keeps the comparison constant-time.
 */
function secretEqual(a: string, b: string): boolean {
  const left = createHash("sha256").update(a, "utf8").digest();
  const right = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(left, right);
}

/**
 * Express 4 does not catch a rejected promise from an async route; the process
 * exits on an unhandled rejection. This wrapper forwards the error to the JSON
 * error middleware instead, so a bad request can never take the server down.
 */
function asyncRoute(
  handler: (req: express.Request, res: express.Response, next: express.NextFunction) => Promise<unknown>
): express.RequestHandler {
  return (req, res, next) => {
    void handler(req, res, next).catch(next);
  };
}

// Load .env first, then .env.local (overriding if present). Guarded for
// the same reason: a read-only or absent filesystem must not crash the
// import, and there is nothing in .env to find on the platform anyway.
try {
  dotenv.config({ path: path.resolve(__dirname, ".env") });
  const envLocalPath = path.resolve(__dirname, ".env.local");
  if (fs.existsSync(envLocalPath)) {
    dotenv.config({ path: envLocalPath, override: true });
  }
} catch (err) {
  console.warn("[server] skipped .env loading:", (err as Error)?.message);
}

type ApiProvider = "gemini" | "openrouter";

// Kept current so new setups never start on a retired model ID. Only sent to
// OpenRouter (or an OpenAI-compatible endpoint), never to the Gemini API.
const DEFAULT_OPENROUTER_MODEL = "google/gemini-3.8-flash";

/**
 * A deployed function is reachable by anyone who knows the URL, so falling
 * back to the owner's key would let a stranger spend their quota. Server keys
 * are therefore opt-in on a serverless host (`ALLOW_SERVER_API_KEY=true`);
 * locally they stay on so `npm run dev` works with just a `.env`.
 */
function serverApiKeysAllowed(): boolean {
  const explicit = String(process.env.ALLOW_SERVER_API_KEY || "").trim().toLowerCase();
  if (explicit === "true" || explicit === "1" || explicit === "yes") return true;
  if (explicit === "false" || explicit === "0" || explicit === "no") return false;
  return !process.env.VERCEL;
}

const geminiKeyPool = new ApiKeyPool();

async function createGeminiClient(apiKey: string) {
  const { GoogleGenAI } = await import("@google/genai");
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

/**
 * API keys may arrive as one string ("key1,key2"), a multi-line textarea value,
 * or an array. `parseApiKeyList` in lib/api-keys.ts normalizes all of them.
 */
function resolveGeminiKeys(customApiKey?: unknown): string[] {
  const ownKeys = parseApiKeyList(customApiKey);
  if (ownKeys.length > 0) return ownKeys;
  if (!serverApiKeysAllowed()) return [];
  return parseApiKeyList([process.env.GEMINI_API_KEYS, process.env.GEMINI_API_KEY]);
}

function resolveGeminiKey(customApiKey?: unknown): string {
  return resolveGeminiKeys(customApiKey)[0] || "";
}

/** Every usable OpenRouter key: browser keys first, then server .env keys. */
function resolveOpenRouterKeys(customApiKey?: unknown): string[] {
  const ownKeys = parseApiKeyList(customApiKey);
  if (ownKeys.length > 0) return ownKeys;
  if (!serverApiKeysAllowed()) return [];
  return parseApiKeyList([process.env.OPENROUTER_API_KEYS, process.env.OPENROUTER_API_KEY]);
}

// Round-robin state. Module state lives for one serverless instance, which is
// enough to spread requests across the connections a browser sends; a cold
// start only restarts the rotation. A one-connection setup behaves as before.
const openRouterKeyPool = new ApiKeyPool();
const openRouterConnectionPool = new ApiKeyPool();

function resolveOpenRouterModel(customModel?: string): string {
  return (customModel || process.env.OPENROUTER_MODEL || "").trim() || DEFAULT_OPENROUTER_MODEL;
}

const DEFAULT_OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

/** A user-input error that should answer 400, not look like a provider outage. */
function badRequestError(message: string): Error {
  const err: any = new Error(message);
  err.status = 400;
  return err;
}

function resolveOpenRouterEndpoint(customEndpoint?: string): string {
  const raw = (customEndpoint || process.env.OPENROUTER_BASE_URL || "").trim();
  if (!raw) return DEFAULT_OPENROUTER_ENDPOINT;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("Invalid endpoint protocol");
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, "");
    if (cleanPath.endsWith("/chat/completions")) {
      return parsed.toString().replace(/\/+$/, "");
    }
    if (cleanPath === "" || cleanPath === "/") {
      parsed.pathname = "/api/v1/chat/completions";
      return parsed.toString();
    }
    parsed.pathname = `${cleanPath}/chat/completions`;
    return parsed.toString();
  } catch {
    throw badRequestError("Invalid OpenRouter / OpenAI-compatible Endpoint URL.");
  }
}

type OpenRouterConnection = {
  key: string;
  endpoint: string;
  model: string;
};

const MAX_OPENROUTER_CONNECTIONS = 20;

function openRouterConnectionIdentity(connection: OpenRouterConnection): string {
  return `${keyFingerprint(connection.key)}|${connection.endpoint}|${connection.model}`;
}

/**
 * OpenRouter connections the request may use, in saved order.
 *
 * New clients send `openRouterEntries: [{ apiKey, endpoint, model }]`, one
 * entry per saved connection. Legacy payloads (`customApiKey` + one endpoint +
 * one model) are still accepted, and server env keys are the last fallback.
 */
function resolveOpenRouterConnections(body: any): OpenRouterConnection[] {
  const connections: OpenRouterConnection[] = [];
  const seen = new Set<string>();
  const add = (rawKey: unknown, rawEndpoint: unknown, rawModel: unknown) => {
    if (connections.length >= MAX_OPENROUTER_CONNECTIONS) return;
    const key = parseApiKeyList(rawKey)[0] || "";
    if (!key) return;
    const endpoint = resolveOpenRouterEndpoint(
      typeof rawEndpoint === "string" && rawEndpoint.trim() ? rawEndpoint : undefined
    );
    const model = resolveOpenRouterModel(
      typeof rawModel === "string" && rawModel.trim() ? rawModel : undefined
    );
    const identity = `${keyFingerprint(key)}|${endpoint}|${model}`;
    if (seen.has(identity)) return;
    seen.add(identity);
    connections.push({ key, endpoint, model });
  };

  if (Array.isArray(body?.openRouterEntries)) {
    for (const raw of body.openRouterEntries) {
      if (!raw || typeof raw !== "object") continue;
      const item = raw as Record<string, unknown>;
      add(
        item.apiKey ?? item.key ?? item.customApiKey,
        item.endpoint ?? item.openRouterEndpoint ?? item.url,
        item.model ?? item.openRouterModel
      );
    }
  }
  if (connections.length > 0) return connections;

  // Legacy single-endpoint payload: customApiKey may be a list of keys and
  // endpoint/model apply to every one of them.
  for (const key of parseApiKeyList(body?.customApiKey)) {
    add(key, body?.openRouterEndpoint, body?.openRouterModel);
  }
  if (connections.length > 0) return connections;

  if (serverApiKeysAllowed()) {
    for (const key of parseApiKeyList([process.env.OPENROUTER_API_KEYS, process.env.OPENROUTER_API_KEY])) {
      add(key, undefined, undefined);
    }
  }
  return connections;
}

function ipv4ToInt(address: string): number | null {
  const parts = address.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    value = value * 256 + octet;
  }
  return value >>> 0;
}

// Loopback, RFC1918, link-local (cloud metadata lives at 169.254.169.254),
// carrier-grade NAT, documentation, benchmarking, multicast and reserved.
const BLOCKED_IPV4_RANGES: Array<[string, number]> = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

function isBlockedIpv4(address: string): boolean {
  const value = ipv4ToInt(address);
  if (value === null) return false;
  return BLOCKED_IPV4_RANGES.some(([base, prefix]) => {
    const baseValue = ipv4ToInt(base);
    if (baseValue === null) return false;
    const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
    return (value & mask) >>> 0 === (baseValue & mask) >>> 0;
  });
}

function isBlockedIp(address: string): boolean {
  const value = address.trim().toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  if (!value) return true;
  if (value.includes(".")) {
    // IPv4-mapped IPv6 (::ffff:127.0.0.1) still needs the IPv4 rules.
    const tail = value.slice(value.lastIndexOf(":") + 1);
    if (ipv4ToInt(tail) !== null) return isBlockedIpv4(tail);
    return isBlockedIpv4(value);
  }
  if (value === "::" || value === "::1") return true;
  if (value.startsWith("fc") || value.startsWith("fd")) return true; // unique local
  if (/^fe[89ab]/.test(value)) return true; // link-local
  if (value.startsWith("ff")) return true; // multicast
  return false;
}

function isIpLiteral(hostname: string): boolean {
  return hostname.includes(":") || ipv4ToInt(hostname) !== null;
}

/**
 * The endpoint is client-controlled, and the server performs the request, so
 * without this check `openRouterEndpoint` is a server-side request forgery
 * primitive: `http://127.0.0.1:PORT` or the cloud metadata address would be
 * fetched and its response relayed back. Only public hosts are allowed unless
 * the operator opts in for a trusted local model server.
 */
async function assertSafeEndpoint(endpoint: string): Promise<void> {
  const parsed = new URL(endpoint);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw badRequestError("Only http(s) endpoints are allowed.");
  }
  if (parsed.username || parsed.password) {
    throw badRequestError("Credentials in the endpoint URL are not allowed.");
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const allowPrivate = /^(1|true|yes|on)$/i.test(String(process.env.ALLOW_PRIVATE_AI_ENDPOINTS || ""));
  const allowedHosts = String(process.env.OPENROUTER_ALLOWED_HOSTS || "")
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);

  if (
    allowedHosts.length > 0 &&
    !allowedHosts.some((host) => hostname === host || hostname.endsWith(`.${host}`))
  ) {
    throw badRequestError(`Endpoint host "${hostname}" is not in OPENROUTER_ALLOWED_HOSTS.`);
  }

  if (allowPrivate) return;

  let addresses: string[];
  if (isIpLiteral(hostname)) {
    addresses = [hostname];
  } else {
    try {
      const records = await dns.lookup(hostname, { all: true, verbatim: true });
      addresses = records.map((record) => record.address);
    } catch {
      throw badRequestError(`Endpoint host "${hostname}" could not be resolved.`);
    }
  }

  if (addresses.length === 0) {
    throw badRequestError(`Endpoint host "${hostname}" could not be resolved.`);
  }
  if (addresses.some(isBlockedIp)) {
    throw badRequestError(
      "Endpoint host resolves to a private, loopback or link-local address. " +
        "Set ALLOW_PRIVATE_AI_ENDPOINTS=true only when you trust a local model server."
    );
  }
}

function parseJsonStrict(rawText: string, contextLabel: string) {
  try {
    return parseJsonStrictCore(rawText, contextLabel);
  } catch (err) {
    // Never echo a full model response into the log: it contains the scanned
    // sheet's contents and can be tens of kilobytes.
    const cleaned = String(rawText ?? "").trim();
    console.error(
      `JSON parse failed (${contextLabel}) — ${cleaned.length} chars:`,
      cleaned.slice(0, 400)
    );
    throw err;
  }
}

/**
 * Google SDK errors surface as `{"error":{"code":404,"message":"This model ... is
 * no longer available ..."}}`. Turn that opaque JSON into a readable reason.
 * Returns null when the error is not provider JSON.
 */
function extractProviderError(err: any): { code?: number; message: string; status?: string } | null {
  const candidates = [err?.message, err?.error?.message, err?.toString?.()]
    .filter((v): v is string => typeof v === "string" && v.trim().startsWith("{"));

  for (const raw of candidates) {
    try {
      const parsed = JSON.parse(raw);
      const inner = parsed?.error ?? parsed;
      if (inner && typeof inner.message === "string") {
        return {
          code: typeof inner.code === "number" ? inner.code : undefined,
          message: inner.message,
          status: typeof inner.status === "string" ? inner.status : undefined,
        };
      }
    } catch {
      // Not JSON — keep looking.
    }
  }
  return null;
}

/**
 * Node's fetch reports every network problem as the message "fetch failed" and
 * hides the reason in `cause` (ENOTFOUND, ECONNREFUSED, ETIMEDOUT, certificate
 * errors…). Bad internet gets a short, plain sentence the user can act on —
 * no raw Node codes, no repeated "try again".
 */
function describeFetchFailure(err: any, target = "the AI provider"): string {
  const cause = err?.cause || err;
  const code = String(cause?.code || err?.code || "").trim();
  const message = String(cause?.message || err?.message || "").trim();
  const host = (() => {
    const match = /https?:\/\/([^/\s"']+)/i.exec(message);
    return match ? match[1] : "";
  })();
  const map: Record<string, string> = {
    ENOTFOUND: "DNS lookup failed — check your internet, DNS or VPN.",
    EAI_AGAIN: "DNS lookup timed out — check your internet or VPN.",
    ECONNREFUSED: "Connection refused — a firewall, proxy or VPN is blocking the request.",
    ECONNRESET: "Connection reset — the network dropped the request (VPN/proxy or firewall).",
    ETIMEDOUT: "Connection timed out — the network is slow or blocked.",
    EHOSTUNREACH: "Host unreachable — check your internet or VPN.",
    UND_ERR_CONNECT_TIMEOUT: "Connection timed out — check your internet connection or VPN.",
    CERT_HAS_EXPIRED: "TLS certificate expired — check your proxy or antivirus.",
    DEPTH_ZERO_SELF_SIGNED_CERT: "TLS certificate error — a proxy or antivirus is intercepting HTTPS.",
    SELF_SIGNED_CERT_IN_CHAIN: "TLS certificate error — a proxy or antivirus is intercepting HTTPS.",
    ERR_TLS_CERT_ALTNAME_INVALID: "TLS certificate does not match the host.",
  };
  const detail = map[code];
  if (detail) return `Could not reach ${target}: ${detail}`;
  if (code) return `Could not reach ${target} (${code}) — check your internet connection or VPN.`;
  return `Could not reach ${target} — check your internet connection or VPN.`;
}

/**
 * True when the error is a network-level failure (the request never got an
 * HTTP answer), not a provider rejection. `%` in the template guards against
 * binary bodies turning the message into `[...]%` noise.
 */
function isNetworkFailure(err: any): boolean {
  const text = `${err?.message || ""} ${err?.cause?.message || ""} ${err?.cause?.code || err?.code || ""}`;
  if (!text.trim() || (err?.status && Number(err.status) >= 400 && Number(err.status) < 600)) return false;
  return (
    /fetch failed|ECONNREFUSED|ECONNRESET|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|EHOSTUNREACH|UND_ERR_|socket hang up|network\b|SSL|TLS|certificate/i.test(
      text
    )
  );
}

function toApiError(err: any): { status: number; message: string } {
  // OpenRouter errors already carry a fully described provider message (region
  // block, shared-pool 429, missing credits). The Gemini branches below would
  // mangle that text, so pass it through with its real HTTP status.
  if (err?.provider === "openrouter") {
    const rawStatus = Number(err?.status) || 502;
    const status = rawStatus >= 400 && rawStatus < 500 ? rawStatus : 502;
    return { status, message: `OpenRouter: ${err?.message || "request failed."}` };
  }

  // A bare "fetch failed" means the request never reached Google: DNS, VPN,
  // firewall or a captive-portal proxy. Say which one instead of the raw text.
  // Flagged network errors from callGeminiModel are described the same way,
  // even though they already carry a status of 502.
  if (err?.network || (!err?.status && isNetworkFailure(err))) {
    return { status: 502, message: describeFetchFailure(err, "Gemini") };
  }

  const providerError = extractProviderError(err);
  if (!providerError) {
    // Keep explicit statuses (timeouts are 504, bad input is 400) instead of
    // flattening every non-provider failure to 502.
    const status = Number(err?.status || err?.statusCode) || 502;
    return { status, message: err?.message || "AI provider request failed." };
  }

  const { code, message, status: providerStatus } = providerError;
  const isModelMissing = /no longer available|not found|not supported|does not exist/i.test(message);
  const isAuthError = /api key not valid|unauthenticated|permission|unauthorized|invalid api key/i.test(message);
  const retryAfter = message.match(/retry in ([\d.]+)s/i);

  if (isModelMissing) {
    const suggested = message.match(/use (?:models\/)?([a-z0-9.\-]+gemini[a-z0-9.\-]*)/i);
    const suggestion = suggested
      ? ` Suggested model: ${suggested[1].replace(/^models\//, "")} — set GEMINI_MODELS in .env to use it.`
      : " Set GEMINI_MODELS in .env to a currently available model.";
    return {
      status: 502,
      message: `Gemini model unavailable: ${message}${suggestion}`,
    };
  }

  if (isAuthError) {
    return { status: 401, message: `Gemini API key rejected: ${message}` };
  }

  if (code === 429 || providerStatus === "RESOURCE_EXHAUSTED") {
    return {
      status: 429,
      message: retryAfter
        ? `Gemini ကို ယာယီ မခေါ်နိုင်ပါ — ${Math.ceil(Number(retryAfter[1]))} စက္ကန့်လောက်နောက် ထပ်စမ်းပါ၊ သို့မဟုတ် ဆက်တင်မှ OpenRouter သို့ ပြောင်းပါ။`
        : "Gemini ကို ယာယီ မခေါ်နိုင်ပါ — နောက်မှ ထပ်စမ်းပါ၊ သို့မဟုတ် ဆက်တင်မှ OpenRouter သို့ ပြောင်းပါ။",
    };
  }

  return { status: 502, message: `Gemini request failed: ${message}` };
}

// Gemini model chain and scan-speed presets live in lib/gemini-models.ts so the
// exact same order can be unit-tested without booting Express. Retired ids
// (the whole 2.5 generation, gemini-4-argon) are filtered there.
function resolveGeminiModels(): string[] {
  const configured = (process.env.GEMINI_MODELS || "")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  return pruneRetiredGeminiModels(configured.length > 0 ? configured : DEFAULT_GEMINI_MODELS);
}

function getTeamNameModelChain(): string[] {
  const configured = (process.env.TEAM_NAME_MODELS || "")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  return teamNameModelChain(getGeminiModelChain(), configured);
}

// Models that 404 or stall are tracked at runtime and synced via optional KV store.
const RETIRED_MODEL_TTL_MS = 30 * 60 * 1000;
const slowModelMs = Math.max(3000, Number(process.env.SLOW_MODEL_MS || 15000));
const modelHealth = new ModelHealthTracker(resolveGeminiModels, RETIRED_MODEL_TTL_MS, slowModelMs);

function getGeminiModelChain(): string[] {
  return modelHealth.getChain();
}

function rememberSlowModel(model: string, elapsedMs: number) {
  const before = getGeminiModelChain();
  const moved = modelHealth.rememberSlow(model, elapsedMs);
  if (moved) {
    const index = before.indexOf(model);
    if (index >= 0 && index + 1 < before.length) {
      console.warn(`Model ${model} took ${elapsedMs}ms; moving it after ${before[index + 1]} in the fallback chain.`);
    }
  }
}

// A lite model that drags still triggers the "Fast" fallback of the next model
// in the chain, so a single slow model can never hold the whole scan.
const FAILOVER_AFTER_MS = Math.max(4000, Number(process.env.SCAN_MODEL_FAILOVER_MS || 8000));

function resolveScanMode(value?: string): ScanMode {
  return resolveScanModeFromEnv(value, process.env.SCAN_MODE);
}

// Model quirks: gemini-4-hydrogen/neon/argon/carbon reject "minimal" with HTTP 400;
// flash-lite and gemini-helium support "minimal", and 2.5 models take a token budget.
const MINIMAL_CAPABLE = /flash-lite|gemini-helium/i;

function thinkingConfigFor(model: string, level: string) {
  if (/^gemini-2\.5/.test(model)) {
    // Keep 2.5 thinking modest so fallback/accurate scans stay responsive inside
    // serverless time limits instead of spending most of the budget on thoughts.
    return level === "minimal" || level === "low" ? { thinkingBudget: 0 } : { thinkingBudget: 512 };
  }
  const safeLevel = level === "minimal" && !MINIMAL_CAPABLE.test(model) ? "low" : level;
  return { thinkingLevel: safeLevel as any };
}

const GEMINI_RETRYABLE_STATUSES = new Set([500, 502, 503, 504]);
const GEMINI_FAILOVER_STATUSES = new Set([400, 404, 422]);

function toTimeoutError(model: string) {
  const timeoutError: any = new Error(`Gemini model ${model} timed out.`);
  timeoutError.status = 504;
  return timeoutError;
}

/**
 * One Gemini call. A network failure (no answer at all) is wrapped with its
 * real cause, because the SDK's message is just "fetch failed" and the model
 * chain would otherwise retry the same unreachable host four times.
 */
async function callGeminiModel(
  ai: any,
  params: any,
  model: string,
  thinkingLevel: string,
  timeoutMs = Number(process.env.GEMINI_TIMEOUT_MS || 60000)
) {
  const config = { temperature: 0, ...params?.config, thinkingConfig: thinkingConfigFor(model, thinkingLevel) };

  const startedAt = Date.now();
  const request = ai.models.generateContent({ ...params, model, config });
  request
    .then(() => rememberSlowModel(model, Date.now() - startedAt))
    .catch(() => {});

  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(toTimeoutError(model)), timeoutMs);
  });
  try {
    return await Promise.race([request, deadline]);
  } catch (err: any) {
    if (err?.status === 504) throw err;
    // Defensive fallback if an older/custom Gemini model rejects mediaResolution.
    const st = Number(err?.status ?? err?.code);
    if (
      st === 400 &&
      config.mediaResolution &&
      /media.?resolution/i.test(String(err?.message || err))
    ) {
      const { mediaResolution: _ignored, ...fallbackConfig } = config;
      return await ai.models.generateContent({ ...params, model, config: fallbackConfig });
    }
    // A network failure keeps its real cause so the chain can tell a dead
    // connection (DHCP wake-up, VPN reconnect) apart from a provider error, and
    // can fail fast instead of walking every model.
    if (isNetworkFailure(err)) {
      err.network = true;
      throw err;
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function callGeminiWithRetry(
  ai: any,
  params: any,
  options: {
    models?: string[];
    thinkingLevel?: string;
    maxRetries?: number;
    /** Start the next model in parallel if this one is still silent after N ms. */
    hedgeMs?: number;
    /** Override the overall budget for this call (default SCAN_TIMEOUT_MS). */
    totalBudgetMs?: number;
    /** Per-model request timeout; defaults to GEMINI_TIMEOUT_MS or 60s. */
    timeoutMs?: number;
  } = {}
) {
  await modelHealth.syncFromKv();
  const models = options.models ?? getGeminiModelChain();
  const thinkingLevel = options.thinkingLevel ?? "low";
  const maxRetries = options.maxRetries ?? 2;
  // Hard ceiling for the whole fallback chain, so a rate-limited key can never
  // turn one scan into a minute-long wait. On Vercel the function itself is
  // capped at maxDuration (60s in vercel.json), so the default budget must stay
  // under that or the platform kills the request before this timeout can answer.
  const totalBudgetMs = options.totalBudgetMs ?? Number(process.env.SCAN_TIMEOUT_MS || 50000);
  const chainStartedAt = Date.now();
  const requestTimeoutMs = options.timeoutMs ?? Number(process.env.GEMINI_TIMEOUT_MS || 60000);
  let lastError: any = null;
  let wifiPauseAlready = false;

  for (let index = 0; index < models.length; index++) {
    const model = models[index];
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      const spent = Date.now() - chainStartedAt;
      if (spent > totalBudgetMs) {
        if (lastError && Number(lastError?.status ?? lastError?.code) !== 504) {
          throw lastError;
        }
        const budgetError: any = new Error(
          `Scan exceeded ${Math.round(totalBudgetMs / 1000)}s (tried ${models.join(", ")}). Try Fast mode or retry later.`
        );
        budgetError.status = 504;
        throw budgetError;
      }
      try {
        // Give each attempt whatever budget is left, capped by GEMINI_TIMEOUT_MS,
        // so one slow attempt can never push the whole chain past its ceiling.
        const remainingBudget = totalBudgetMs - spent;
        const attemptTimeout = Math.max(1500, Math.min(remainingBudget, requestTimeoutMs));
        const request = callGeminiModel(ai, params, model, thinkingLevel, attemptTimeout);

        // Hedging: if this model is still thinking after hedgeMs, fire the next
        // model too and take whichever answers first via Promise.any.
        const nextModel = models[index + 1];
        let hedgedTimer: ReturnType<typeof setTimeout> | undefined;
        let rejectHedgeEarly: ((err: unknown) => void) | undefined;
        let hedgeStarted = false;
        let hedge: Promise<{ response: any; model: string }> | undefined;
        if (options.hedgeMs && nextModel && remainingBudget > options.hedgeMs + 4000) {
          hedge = new Promise((resolve, reject) => {
            rejectHedgeEarly = reject;
            hedgedTimer = setTimeout(() => {
              const hedgeBudget = Math.min(totalBudgetMs - (Date.now() - chainStartedAt), requestTimeoutMs);
              if (hedgeBudget < 4000) {
                reject(toTimeoutError(nextModel));
                return;
              }
              hedgeStarted = true;
              console.warn(`Model ${model} still running after ${options.hedgeMs}ms; starting ${nextModel} in parallel.`);
              callGeminiModel(ai, params, nextModel, thinkingLevel, hedgeBudget).then(
                (response) => resolve({ response, model: nextModel }),
                reject
              );
            }, options.hedgeMs);
          });
        }

        try {
          const primary = request
            .then((response) => ({ response, model }))
            .catch((err) => {
              if (!hedgeStarted) {
                if (hedgedTimer) clearTimeout(hedgedTimer);
                rejectHedgeEarly?.(err);
              }
              throw err;
            });

          const winner = hedge
            ? await Promise.any([primary, hedge]).catch((aggErr: any) => {
                const errors = Array.isArray(aggErr?.errors) ? aggErr.errors : [aggErr];
                const nonTimeout = errors.find((e: any) => Number(e?.status ?? e?.code) !== 504);
                throw nonTimeout ?? errors[0] ?? aggErr;
              })
            : await primary;
          if (winner.model !== model) {
            console.warn(`Gemini answered with hedged model ${winner.model}.`);
          }
          return winner.response;
        } finally {
          if (hedgedTimer) clearTimeout(hedgedTimer);
        }
      } catch (err: any) {
        lastError = err;
        const status = Number(err?.status ?? err?.code);
        const message = String(err?.message || err);
        console.warn(
          `Model ${model} attempt ${attempt}/${maxRetries} failed (${status || "no status"}):`,
          message.slice(0, 300)
        );
        if (err?.network) {
          if (attempt < maxRetries && !wifiPauseAlready) {
            wifiPauseAlready = true;
            await new Promise((resolve) => setTimeout(resolve, 400));
            continue;
          }
          throw err;
        }
        const authFailure =
          status === 401 ||
          status === 403 ||
          /api key not valid|invalid api key|unauthenticated|permission denied|unauthorized/i.test(message);
        if (authFailure) {
          throw err;
        }
        if (status === 429) {
          break;
        }
        if (GEMINI_FAILOVER_STATUSES.has(status) || status === 504) {
          if (status === 404) modelHealth.markRetired(model);
          break;
        }
        if (GEMINI_RETRYABLE_STATUSES.has(status) && attempt < maxRetries) {
          await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
          continue;
        }
        break;
      }
    }
  }

  const message = String(lastError?.message || "");
  if (/404|not found|no longer available/i.test(message)) {
    throw new Error(
      `Gemini model unavailable (tried: ${models.join(", ")}). Set GEMINI_MODELS in .env to a model your key can use — see https://ai.google.dev/gemini-api/docs/models. Detail: ${message}`
    );
  }
  throw lastError || new Error("All Gemini models are currently unavailable. Please try again in a moment.");
}

async function callGeminiWithKeys(
  keys: string[],
  params: any,
  options: {
    models?: string[];
    thinkingLevel?: string;
    maxRetries?: number;
    hedgeMs?: number;
    totalBudgetMs?: number;
    timeoutMs?: number;
  } = {}
) {
  const ordered = geminiKeyPool.order(keys);
  const startedAt = Date.now();
  const totalBudgetMs = options.totalBudgetMs ?? Number(process.env.SCAN_TIMEOUT_MS || 50000);
  let lastError: any = null;

  for (let index = 0; index < ordered.length; index++) {
    const apiKey = ordered[index];
    const remaining = totalBudgetMs - (Date.now() - startedAt);
    if (index > 0 && remaining < 3000) break;
    try {
      const ai = await createGeminiClient(apiKey);
      const response = await callGeminiWithRetry(ai, params, {
        ...options,
        totalBudgetMs: remaining,
      });
      if (index > 0) {
        console.log(`[gemini] answered via key #${index + 1}/${ordered.length} after ${Date.now() - startedAt}ms`);
      }
      return response;
    } catch (err: any) {
      lastError = err;
      if (err?.network) throw err;
      const status = Number(err?.status ?? err?.code);
      const message = String(err?.message || "");
      const isAuth =
        status === 401 ||
        status === 403 ||
        /api key not valid|invalid api key|unauthenticated|permission denied|unauthorized/i.test(message);
      const isQuota =
        status === 429 ||
        /resource_exhausted|quota|rate limit|too many requests/i.test(message);
      if (isAuth || isQuota) {
        geminiKeyPool.noteFailure(apiKey, isQuota ? 429 : status || 401);
        if (index < ordered.length - 1) {
          console.warn(`[gemini] key #${index + 1} rejected (${isQuota ? "quota" : "auth"}); rotating to next key`);
          continue;
        }
      }
      throw err;
    }
  }
  throw lastError || new Error("All Gemini keys are currently unavailable.");
}

/**
 * OpenRouter hides the provider's real failure inside `error.metadata`, so the
 * visible message is usually just "Provider returned error". A region block, a
 * rate-limited shared pool and an empty credit balance need completely
 * different fixes, and the user cannot tell them apart otherwise. Collect every
 * useful line once so both the scan and the key test can show it.
 */
function describeOpenRouterError(data: any, status: number): string {
  const message = String(data?.error?.message || "").trim() || `OpenRouter API error (HTTP ${status})`;
  const meta = data?.error?.metadata || {};
  const details: string[] = [];
  const push = (value: unknown) => {
    const text = String(value ?? "").replace(/\s+/g, " ").trim();
    if (text && !details.includes(text)) details.push(text);
  };

  const provider = String(meta.provider_name || "").trim();
  if (provider) push(`provider: ${provider}`);
  push(meta.raw);

  // The router logs each endpoint it tried before giving up; the first one is
  // often the reason the request never reached the selected provider.
  const previous = Array.isArray(meta.previous_errors) ? meta.previous_errors : [];
  for (const attempt of previous) {
    const attemptProvider = String(attempt?.provider_name || "").trim();
    const attemptRaw = String(attempt?.raw || attempt?.message || "").trim();
    if (attemptRaw) push(attemptProvider ? `${attemptProvider}: ${attemptRaw}` : attemptRaw);
  }

  push(meta.remedy_hint);

  const detail = details.join(" | ");
  const combined = detail ? `${message} — ${detail}` : message;
  return combined.length > 900 ? `${combined.slice(0, 900)}…` : combined;
}

function extractOpenRouterContent(data: any): string {
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part: any) => (typeof part === "string" ? part : String(part?.text ?? "")))
      .join("");
  }
  return "";
}

const OPENROUTER_RETRYABLE_STATUS = new Set([402, 408, 409, 425, 429, 502, 503, 504]);

function describeOpenRouterTimeout(model: string, timeoutMs: number): string {
  return `OpenRouter က ${Math.round(timeoutMs / 1000)} စက္ကန့်အတွင်း အဖြေမပြန်ပါ (model: ${model})။ နောက်မှ ထပ်စမ်းပါ သို့မဟုတ် ပိုမြန်သော model ရွေးပါ။`;
}

async function callOpenRouterModel(opts: {
  apiKey: string;
  messages: Array<{ role: string; content: any }>;
  model: string;
  targetUrl: string;
  maxTokens: number;
  timeoutMs: number;
  initialDisableReasoning: boolean;
  effectiveEffort: "low" | "medium" | "high";
  jsonMode?: boolean;
}): Promise<string> {
  const { apiKey, messages, model, targetUrl, maxTokens, timeoutMs, initialDisableReasoning, effectiveEffort, jsonMode = true } = opts;
  const deadlineAt = Date.now() + timeoutMs;
  let activeMaxTokens = maxTokens;
  const attempt = async (disableReasoning: boolean, useJsonFormat: boolean, omitReasoning = false) => {
    const remainingMs = deadlineAt - Date.now();
    if (remainingMs < 2000) {
      const timeoutErr: any = new Error(describeOpenRouterTimeout(model, timeoutMs));
      timeoutErr.provider = "openrouter";
      timeoutErr.status = 504;
      timeoutErr.retryable = true;
      throw timeoutErr;
    }
    let resp: Response;
    const body: Record<string, any> = {
      model,
      messages,
      max_tokens: activeMaxTokens,
    };
    if (useJsonFormat) {
      body.response_format = { type: "json_object" };
    }
    if (!omitReasoning) {
      body.reasoning = disableReasoning ? { enabled: false } : { effort: effectiveEffort };
    }
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "X-Title": "Football Odds Matcher",
      };
      if (process.env.APP_URL) {
        headers["HTTP-Referer"] = String(process.env.APP_URL).trim();
      }
      resp = await fetch(targetUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(remainingMs),
      });
    } catch (fetchErr: any) {
      if (fetchErr?.name === "TimeoutError" || fetchErr?.name === "AbortError") {
        const timeoutErr: any = new Error(describeOpenRouterTimeout(model, timeoutMs));
        timeoutErr.provider = "openrouter";
        timeoutErr.status = 504;
        timeoutErr.retryable = true;
        throw timeoutErr;
      }
      const netErr: any = new Error(`OpenRouter သို့ ချိတ်ဆက်၍မရပါ (${model}): ${fetchErr?.message || fetchErr}`);
      netErr.provider = "openrouter";
      netErr.status = 502;
      netErr.fatal = true; // no model can answer when the network is down
      throw netErr;
    }

    const data: any = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const err: any = new Error(describeOpenRouterError(data, resp.status));
      err.provider = "openrouter";
      err.status = resp.status;
      err.providerCode = data?.error?.code;
      err.retryable = OPENROUTER_RETRYABLE_STATUS.has(resp.status);
      throw err;
    }
    return data;
  };

  let data: any;
  let usedJsonFormat = jsonMode;
  let omittedReasoning = false;
  try {
    data = await attempt(initialDisableReasoning, usedJsonFormat, omittedReasoning);
  } catch (err: any) {
    const msg = String(err?.message || "");
    if (
      (err?.status === 400 || err?.status === 422) &&
      !/insufficient|credits|balance|context length|maximum context|not a valid model|does not support image|image input|vision/i.test(msg)
    ) {
      try {
        if (/reasoning is mandatory/i.test(msg)) {
          data = await attempt(false, usedJsonFormat, false);
        } else {
          if (/max_tokens|max output|token limit|too large|must be <=|exceeds/i.test(msg)) {
            activeMaxTokens = Math.min(activeMaxTokens, 4096);
          }
          // Many OpenRouter providers reject `response_format` or `reasoning` with HTTP 400/422.
          usedJsonFormat = false;
          omittedReasoning = true;
          data = await attempt(true, false, true);
        }
      } catch (retryErr: any) {
        if (retryErr?.status === 400 || retryErr?.status === 422) retryErr.retryable = true;
        throw retryErr;
      }
    } else if (
      err?.status === 402 &&
      /more credits|fewer max_tokens|can only afford/i.test(msg) &&
      activeMaxTokens > 2500
    ) {
      activeMaxTokens = 2048;
      try {
        data = await attempt(true, false, true);
      } catch (retryErr: any) {
        retryErr.retryable = true;
        throw retryErr;
      }
    } else {
      throw err;
    }
  }

  let content = extractOpenRouterContent(data);
  if (!content) {
    // Two ways a provider returns an empty message: reasoning burned the whole
    // token budget (finish_reason "length"), or the provider quietly ignored
    // `response_format` and produced nothing. One cheap retry with the other
    // settings recovers both, instead of failing the scan on the first try.
    const retryAttempts: Array<[boolean, boolean, boolean]> = [];
    if (!initialDisableReasoning && !omittedReasoning) {
      retryAttempts.push([true, usedJsonFormat, false]);
    }
    if (usedJsonFormat) {
      retryAttempts.push([true, false, true]);
    }
    for (const [disableReasoning, useJson, omitReasoning] of retryAttempts) {
      try {
        const retryData = await attempt(disableReasoning, useJson, omitReasoning);
        const retryContent = extractOpenRouterContent(retryData);
        if (retryContent) {
          data = retryData;
          content = retryContent;
          usedJsonFormat = useJson;
          omittedReasoning = omitReasoning;
          break;
        }
        data = retryData;
      } catch (retryErr: any) {
        const mandatory =
          retryErr?.status === 400 && /reasoning is mandatory/i.test(String(retryErr?.message || ""));
        if (!mandatory) throw retryErr;
      }
    }
  }

  if (!content) {
    const finish = data?.choices?.[0]?.finish_reason;
    const completionTokens = data?.usage?.completion_tokens;
    const err: any = new Error(
      "OpenRouter returned an empty response" +
        (finish ? ` (finish_reason: ${finish})` : "") +
        (completionTokens ? ` — ${completionTokens} completion tokens used` : "") +
        "."
    );
    err.provider = "openrouter";
    err.status = 502;
    err.retryable = true;
    throw err;
  }
  return content;
}

// Live-catalogue vision models first: the ids below are the ones that actually
// exist on OpenRouter today. Retired slugs are filtered out by
// modelAcceptsImages, so this list cannot reintroduce a dead model.
const OPENROUTER_VISION_PAID_FALLBACKS = ["google/gemini-3.8-flash", "google/gemini-helium", "openai/gpt-4o-mini"];
const OPENROUTER_VISION_FREE_FALLBACKS = [
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "nvidia/nemotron-3.5-super-vl:free",
  "openrouter/free",
];
const OPENROUTER_TEXT_FREE_FALLBACKS = [
  "google/gemma-4-31b-it:free",
  "meta-llama/llama-3.3-70b-instruct:free",
  "qwen/qwen-2.5-72b-instruct:free",
  "openrouter/free",
];

async function callOpenRouter(
  connections: OpenRouterConnection[],
  messages: Array<{ role: string; content: any }>,
  reasoningEffort: "low" | "medium" | "high" = "low",
  options: {
    timeoutMs?: number;
    totalBudgetMs?: number;
    jsonMode?: boolean;
    maxTokens?: number;
    /** Called when a saved slug was swapped for a vision sibling, so the UI can say so. */
    onModelRemap?: (remaps: ModelRemap[]) => void;
  } = {}
): Promise<string> {
  if (!Array.isArray(connections) || connections.length === 0) {
    throw badRequestError("OpenRouter API Key မရှိသေးပါ။ Key ထည့်ပါ။");
  }

  const defaultMaxTokens = Number(process.env.OPENROUTER_MAX_TOKENS || 8192);
  const requestedMaxTokens = options.maxTokens ?? defaultMaxTokens;
  const maxTokens = Number.isFinite(requestedMaxTokens) && requestedMaxTokens > 0 ? requestedMaxTokens : 8192;

  const configuredCallTimeout = Number(options.timeoutMs || process.env.OPENROUTER_TIMEOUT_MS || 28000);
  const callTimeoutMs = Number.isFinite(configuredCallTimeout) && configuredCallTimeout > 0 ? configuredCallTimeout : 28000;
  const totalBudgetMs = Number(options.totalBudgetMs || process.env.SCAN_TIMEOUT_MS || 55000);
  const onModelRemap = options.onModelRemap;

  const reasoningOverride = String(process.env.OPENROUTER_REASONING || "").trim().toLowerCase();
  const effortOverride = ["low", "medium", "high"].includes(reasoningOverride)
    ? (reasoningOverride as "low" | "medium" | "high")
    : null;
  const effectiveEffort = effortOverride || reasoningEffort;

  const hasImage = messages.some((message) =>
    Array.isArray(message.content) && message.content.some((part: any) => part?.type === "image_url")
  );

  // Each request starts on the next saved connection (round-robin). A
  // connection whose key recently failed for account reasons is moved behind
  // the healthy ones until its cooldown expires.
  let ordered = openRouterConnectionPool.orderBy(connections, openRouterConnectionIdentity);
  const startedAt = Date.now();
  const tried: string[] = [];
  const openRouterHostStatuses: number[] = [];
  const connectionErrors: Array<{ model: string; host: string; status: number; message: string }> = [];
  let lastError: any = null;

  const isOpenRouterHost = (endpoint: string): boolean => {
    try {
      return /(^|\.)openrouter\.ai$/i.test(new URL(endpoint).hostname);
    } catch {
      return false;
    }
  };
  const endpointHost = (endpoint: string): string => {
    try {
      return new URL(endpoint).hostname;
    } catch {
      return endpoint;
    }
  };

  // One connection is one key + endpoint + model bundle. For an image scan a
  // text-only model is a guaranteed failure — OpenRouter answers
  // "No endpoints found that support image input" and the whole scan is lost —
  // so the image path only ever offers models the catalogue confirms read
  // pictures. Drop the catalogue entirely for a text-only request, so a text
  // model the user chose is still usable there.
  let catalogue: Awaited<ReturnType<typeof loadOpenRouterVisionMap>> = null;
  if (hasImage) {
    const openRouterOrigin = ordered
      .map((c) => {
        try {
          return isOpenRouterHost(c.endpoint) ? new URL(c.endpoint).origin : "";
        } catch {
          return "";
        }
      })
      .find(Boolean);
    if (openRouterOrigin) catalogue = await loadOpenRouterVisionMap(openRouterOrigin);
  }
  // A slug OpenRouter never published does not fail fast — it hangs until the
  // timeout, which then reports "the model was slow". Before spending the
  // budget, swap any missing or text-only slug for a vision sibling that does
  // answer, so picking a DeepSeek model is never a dead end.
  const remapped = applyModelRemaps(ordered, catalogue);
  ordered = remapped.connections;
  for (const remap of remapped.remaps) console.log(`[openrouter] ${describeModelRemap(remap)}`);
  if (remapped.remaps.length > 0) onModelRemap?.(remapped.remaps);

  // Mixed list: drop the missing slugs and keep scanning with the real ones.
  const unlisted = hasImage ? unlistedOpenRouterModels(ordered.map((c) => c.model), catalogue) : [];
  if (unlisted.length === ordered.length && unlisted.length > 0) {
    throw badRequestError(describeUnlistedModelError(unlisted, catalogue));
  }
  const listed = ordered.filter((c) => !unlisted.includes(String(c.model || "").trim()));
  const imageCapable = hasImage ? imageCapableConnections(listed, catalogue) : listed;
  if (hasImage && imageCapable.length === 0) {
    throw badRequestError(describeNoImageModelError(ordered.map((c) => c.model)));
  }
  const orderedForRequest = imageCapable;
  // Share the budget across multiple saved connections so one slow endpoint
  // cannot starve the remaining working connection.
  const perConnectionTimeoutMs =
    orderedForRequest.length > 1
      ? Math.min(callTimeoutMs, Math.max(12_000, Math.floor(totalBudgetMs * 0.55)))
      : callTimeoutMs;

  for (let index = 0; index < orderedForRequest.length; index += 1) {
    const connection = orderedForRequest[index];
    const remaining = totalBudgetMs - (Date.now() - startedAt);
    if (remaining < 3000) break;
    tried.push(connection.model);
    const initialDisableReasoning =
      reasoningOverride === "off" || reasoningOverride === "false" || reasoningOverride === "0"
        ? true
        : effortOverride
        ? false
        : isFreeOpenRouterModel(connection.model) || effectiveEffort === "low";

    try {
      await assertSafeEndpoint(connection.endpoint);
      const content = await callOpenRouterModel({
        apiKey: connection.key,
        messages,
        model: connection.model,
        targetUrl: connection.endpoint,
        maxTokens,
        timeoutMs: Math.min(perConnectionTimeoutMs, remaining),
        initialDisableReasoning,
        effectiveEffort,
        jsonMode: options.jsonMode ?? true,
      });
      if (index > 0) {
        console.log(
          `[openrouter] answered by connection #${index + 1}/${orderedForRequest.length} (${connection.model}) after ${Date.now() - startedAt}ms`
        );
      }
      return content;
    } catch (err: any) {
      lastError = err;
      const status = Number(err?.status) || 0;
      if (isOpenRouterHost(connection.endpoint)) {
        openRouterHostStatuses.push(status);
      }
      connectionErrors.push({
        model: connection.model,
        host: endpointHost(connection.endpoint),
        status,
        message: String(err?.message || err).replace(/\s+/g, " ").trim().slice(0, 200),
      });
      if (err?.fatal) break;
      const keyLevelFailure = status === 401 || status === 402 || status === 403 || status === 429;
      if (keyLevelFailure) {
        openRouterConnectionPool.noteIdentityFailure(openRouterConnectionIdentity(connection), status);
        console.warn(
          `[openrouter] connection #${index + 1} (${connection.model} @ ${endpointHost(connection.endpoint)}) rejected (HTTP ${status || "?"}); trying the next connection`
        );
      } else if (index < orderedForRequest.length - 1) {
        console.warn(
          `[openrouter] connection #${index + 1} (${connection.model} @ ${endpointHost(connection.endpoint)}) failed after ${Date.now() - startedAt}ms (${String(err?.message || err).slice(0, 120)}); trying the next connection`
        );
      }
    }
  }

  // If saved openrouter.ai connections hit 402 (credits exhausted), 404/400 (retired/invalid model slug),
  // 429, or 504 timeout, automatically fall back across reliable OpenRouter vision/free models.
  const openRouterHostConns = ordered.filter((c) => isOpenRouterHost(c.endpoint));
  const allOpenRouterAuthFailed =
    openRouterHostStatuses.length > 0 && openRouterHostStatuses.every((s) => s === 401 || s === 403);
  if (openRouterHostConns.length > 0 && !lastError?.fatal && !allOpenRouterAuthFailed) {
    const any402 = openRouterHostStatuses.includes(402);
    const triedModels = new Set(tried);
    const fallbackPool = [
      ...(any402 ? [] : OPENROUTER_VISION_PAID_FALLBACKS),
      ...(hasImage ? OPENROUTER_VISION_FREE_FALLBACKS : OPENROUTER_TEXT_FREE_FALLBACKS),
    ].filter((m) => !triedModels.has(m));

    const uniqueKeyConns: OpenRouterConnection[] = [];
    const seenKeys = new Set<string>();
    for (const c of openRouterHostConns) {
      const fp = keyFingerprint(c.key);
      if (!seenKeys.has(fp)) {
        seenKeys.add(fp);
        uniqueKeyConns.push(c);
      }
    }

    for (let fbIdx = 0; fbIdx < fallbackPool.length; fbIdx += 1) {
      const remaining = totalBudgetMs - (Date.now() - startedAt);
      if (remaining < 3000) break;
      const fallbackModel = fallbackPool[fbIdx];
      const conn = uniqueKeyConns[fbIdx % uniqueKeyConns.length];
      tried.push(fallbackModel);
      try {
        await assertSafeEndpoint(conn.endpoint);
        const content = await callOpenRouterModel({
          apiKey: conn.key,
          messages,
          model: fallbackModel,
          targetUrl: conn.endpoint,
          maxTokens,
          timeoutMs: Math.min(callTimeoutMs, remaining),
          initialDisableReasoning: true,
          effectiveEffort: "low",
          jsonMode: !isFreeOpenRouterModel(fallbackModel) && (options.jsonMode ?? true),
        });
        console.log(
          `[openrouter] answered via fallback model ${fallbackModel} after ${Date.now() - startedAt}ms`
        );
        return content;
      } catch (fbErr: any) {
        lastError = fbErr;
        if (fbErr?.fatal) break;
      }
    }
  }

  if (!lastError && tried.length === 0) {
    throw badRequestError(
      "OpenRouter အတွက် ပုံဖတ်နိုင်သော (image) model မရှိပါ။ Settings တွင် image ပံ့ပိုးသော model ရွေးပါ။"
    );
  }
  if (connectionErrors.length > 1) {
    const summary = connectionErrors
      .map((entry, idx) => {
        const statusTag = entry.status ? `HTTP ${entry.status}` : "error";
        return `#${idx + 1} ${entry.model} @ ${entry.host} (${statusTag}): ${entry.message}`;
      })
      .join(" | ");
    const wrapped: any = new Error(summary);
    wrapped.status = lastError?.status || connectionErrors[connectionErrors.length - 1].status || 502;
    wrapped.provider = "openrouter";
    throw wrapped;
  }
  if (lastError && tried.length > 1) {
    const suffix = ` (tried: ${tried.join(" → ")})`;
    const wrapped: any = new Error(`${String(lastError.message || lastError).slice(0, 300)}${suffix}`);
    wrapped.status = lastError.status;
    wrapped.provider = lastError.provider;
    throw wrapped;
  }
  throw lastError || badRequestError("OpenRouter could not be reached.");
}

// Pure token/name helpers (normalizeOddsToken, stripStrayWeekday, teamNameKey)
// live in ./lib/scan-utils.ts so unit tests can import them directly.

const scanResponseSchema = {
  type: Type.OBJECT,
  properties: {
    scannedMatches: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          league: { type: Type.STRING },
          time: { type: Type.STRING },
          homeTeam: { type: Type.STRING },
          awayTeam: { type: Type.STRING },
          homeShort: { type: Type.STRING },
          awayShort: { type: Type.STRING },
          handicap: { type: Type.STRING },
          awayOdds: { type: Type.STRING },
          homeHasArrow: { type: Type.BOOLEAN },
          awayHasArrow: { type: Type.BOOLEAN },
          goalLine: { type: Type.STRING },
          goalDown: { type: Type.STRING },
          overOdds: { type: Type.STRING },
          underOdds: { type: Type.STRING },
          prevHandicap: { type: Type.STRING },
          prevAwayOdds: { type: Type.STRING },
          prevGoalLine: { type: Type.STRING },
          prevGoalDown: { type: Type.STRING },
          prevOverOdds: { type: Type.STRING },
          prevUnderOdds: { type: Type.STRING },
        },
        // `required` is a *strong* hint for Gemini: optional keys are routinely
        // dropped from the output, which is why G ↓ used to come back empty.
        // Every column the table shows must be required.
        required: [
          "league",
          "time",
          "homeTeam",
          "awayTeam",
          "homeShort",
          "awayShort",
          "handicap",
          "goalLine",
          "goalDown",
          "awayOdds",
          "overOdds",
          "underOdds",
          "homeHasArrow",
          "awayHasArrow",
          "prevHandicap",
          "prevAwayOdds",
          "prevGoalLine",
          "prevGoalDown",
        ],
      },
    },
  },
  required: ["scannedMatches"],
};

/**
 * Second, independent read of the two team-name cells only.
 *
 * Burmese team names are the one thing the main scan does not reproduce
 * reliably: the same image scanned twice came back with a different spelling
 * on 31 of 44 rows. The odds columns are stable, the names are not. So the
 * names get their own read — a small, fast request that looks at nothing but
 * the team cells — and the two answers are compared. Where they agree the
 * name is trusted; where they differ the row is flagged for the user instead
 * of quietly showing a guess as fact.
 */
const namesResponseSchema = {
  type: Type.OBJECT,
  properties: {
    names: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          index: { type: Type.NUMBER },
          homeTeam: { type: Type.STRING },
          awayTeam: { type: Type.STRING },
          homeShort: { type: Type.STRING },
          awayShort: { type: Type.STRING },
        },
        required: ["index", "homeTeam", "awayTeam", "homeShort", "awayShort"],
      },
    },
  },
  required: ["names"],
};

const localNamesPrompt = `You are reading ONLY the two team-name cells of a printed Burmese football odds sheet (ကြေးစာရွက်).
Do NOT read odds, goal lines, times or arrows. Team names only.

Every match row has a LEFT team cell (home) and a RIGHT team cell (away), with the time column
between them. Number the match rows from the top of the list starting at 0, in printed order.
Skip league header rows and the footer line — they are not matches.

For every match row return:
  index     the 0-based row number
  homeTeam  the LEFT team cell, exactly as printed
  awayTeam  the RIGHT team cell, exactly as printed
  homeShort the HOME club's short key — first consonant of up to 3 Burmese syllables
            (အာဆင်နယ် -> အဆန, ဘရင်းဖို့ဒ် -> ဘရဖ, ဝက်ဖို့ဒ် -> ဝဖ); read it independently
  awayShort the AWAY club's short key, same rule

Copy the Burmese spelling character by character. Do not translate, do not romanise, do not add or
drop letters, and never append an English word (such as a weekday) that is not printed in that cell.
If a cell is hard to read, return the closest exact glyphs you can see — never leave it blank.
Always fill homeShort and awayShort when the cells are readable; they are used to separate
lookalike clubs (e.g. ဘရင်းဖို့ဒ် vs ဝက်ဖို့ဒ်).
Read the short key FIRST from the leading consonants of the cell; if the full name you wrote has
different leading consonants from the short key, the short key is the reliable read — fix the name.
Return ONLY valid JSON with key "names".`;

const teamListResponseSchema = {
  type: Type.OBJECT,
  properties: {
    teams: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          burmese: { type: Type.STRING },
          name: { type: Type.STRING },
          aliases: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ["burmese", "name", "aliases"],
      },
    },
  },
  required: ["teams"],
};

// Lightweight schema used ONLY when deterministic + registry matching leaves
// unmatched rows on both sheets (e.g. Burmese vs English transliteration).
const teamPairMatchSchema = {
  type: Type.OBJECT,
  properties: {
    pairs: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          localIndex: { type: Type.INTEGER },
          onlineIndex: { type: Type.INTEGER },
        },
        required: ["localIndex", "onlineIndex"],
      },
    },
  },
  required: ["pairs"],
};

/**
 * Rate limiter for the AI routes. Uses shared Upstash/Vercel KV REST counters
 * when configured so serverless instances enforce a single quota across cold
 * starts, falling back to an in-memory fixed-window limiter otherwise.
 */
function createRateLimiter(name: string, windowMs: number, max: number) {
  const fallback = new MemoryRateLimiter();
  return async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    try {
      // A signed-in caller is limited by account, so rotating IPs (mobile data,
      // VPN) cannot multiply the AI quota. Anonymous calls only exist in local
      // development, where the address is the best key available.
      const verified = (req as express.Request & { firebaseUser?: { uid?: string } }).firebaseUser;
      const client = verified?.uid || req.ip || "unknown";
      const decision = await checkDistributedRateLimit(fallback, name, client, windowMs, max);
      res.setHeader("RateLimit-Limit", String(decision.limit));
      res.setHeader("RateLimit-Remaining", String(decision.remaining));
      res.setHeader("RateLimit-Reset", String(Math.ceil(decision.resetAt / 1000)));
      if (!decision.allowed) {
        res.setHeader("Retry-After", String(Math.max(1, Math.ceil((decision.resetAt - Date.now()) / 1000))));
        res.status(429).json({ error: `Too many ${name} requests. Please wait a moment and try again.` });
        return;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Rejects anyone who does not present a valid Firebase ID token.
 *
 * The site is public, so without this every AI route is an open proxy for the
 * deployment's model quota. The browser already signs in with Firebase for
 * Google Sheets, so the same session proves the caller is a real user: the
 * client sends `Authorization: Bearer <idToken>` on each API call.
 *
 * Signature, issuer, audience and expiry are checked in `lib/firebase-verify.ts`
 * against Google's published public keys — no service account key is stored
 * in this public repository.
 */
function requireFirebaseAuth() {
  // Local development only. Never set this on a deployment: it turns every
  // AI route back into an open proxy for the model quota.
  const allowAnonymous = /^(1|true|yes|on)$/i.test(
    String(process.env.ALLOW_UNAUTHENTICATED_API || "")
  );
  return async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (allowAnonymous) {
      next();
      return;
    }
    const header = String(req.headers.authorization || "");
    const match = /^Bearer\s+(.+)$/i.exec(header.trim());
    const idToken = match ? match[1].trim() : "";
    if (!idToken) {
      res.status(401).json({
        error: "Sign in required. Please sign in with Google and try again.",
        code: "missing-token",
      });
      return;
    }
    try {
      const user = await verifyFirebaseIdToken(idToken, {
        projectId: process.env.FIREBASE_PROJECT_ID,
      });
      // Downstream handlers may want the verified identity for logging.
      (req as express.Request & { firebaseUser?: unknown }).firebaseUser = user;
      next();
    } catch (err: any) {
      if (err instanceof AuthTokenError) {
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      next(err);
    }
  };
}

/**
 * Builds the Express app and returns it without listening.
 *
 * Split out from the listener so the same routes can be served by a plain
 * `node server.js` locally and by a serverless handler on Vercel, which
 * owns the socket and must never call `listen()` itself. No route,
 * prompt or parser changes — only where the app is handed off.
 */
export async function createApp(
  options: { devMiddleware?: boolean; apiOnly?: boolean } = {}
) {
  const app = express();
  // On Vercel the client address arrives in X-Forwarded-For; trusting the
  // platform proxy makes req.ip the real caller instead of the edge node.
  if (process.env.VERCEL) app.set("trust proxy", 1);
  app.disable("x-powered-by");

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "same-origin");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    next();
  });

  // A phone photo is resized in the browser to stay under Vercel's 4.5 MB
  // request cap. Anything much larger is a client bug or an attempt to exhaust
  // memory, not a legitimate sheet.
  const maxBodySize = String(process.env.MAX_JSON_BODY_SIZE || "6mb");
  app.use(express.json({ limit: maxBodySize }));
  app.use(express.urlencoded({ limit: maxBodySize, extended: true }));

  const scanLimiter = createRateLimiter("scan", 60_000, 24);
  const compareLimiter = createRateLimiter("compare", 60_000, 24);
  const testLimiter = createRateLimiter("connection test", 60_000, 30);
  const teamNamesLimiter = createRateLimiter("team names", 60_000, 120);
  const teamGenerationLimiter = createRateLimiter("team-list generation", 60_000, 8);
  const teamSheetWriteLimiter = createRateLimiter("team-list sheet writes", 60_000, 5);
  const liveScoresLimiter = createRateLimiter("live scores", 60_000, 60);
  const predictionStatsLimiter = createRateLimiter("prediction auto-stats", 60_000, 20);
  const predictionStatsCache = new Map<string, { fetchedAt: number; payload: AutoStatsResponse }>();
  const PREDICTION_STATS_TTL_MS = 30 * 60_000;
  const PREDICTION_STATS_CACHE_MAX = 200;
  // Club crests get their own bucket, and a far larger one. One screen of
  // fixtures asks for ~230 crests at once, so sharing the live-score budget
  // meant most of them came back 429 and the page rendered without logos —
  // which is exactly how it looked on a phone, where nothing was cached yet.
  // The responses are small immutable PNGs, so a high ceiling is safe.
  const teamLogoLimiter = createRateLimiter("team logo", 60_000, 600);

  /** Today's live scores refresh every 10s for fast goal/kick-off/FT alerts; past/future days stay cached for 60s. */
  const LIVE_SCORES_TODAY_TTL_MS = 10_000;
  const LIVE_SCORES_ARCHIVE_TTL_MS = 60_000;
  /** How long a failed refresh may still answer from memory. */
  const LIVE_SCORES_STALE_MS = 10 * 60_000;
  const LIVE_SCORES_TIMEOUT_MS = 8_000;
  const liveScoresCache = new Map<string, { fetchedAt: number; payload: LiveScoresPayload }>();
  const flashscoreCache = new Map<string, { fetchedAt: number; payload: LiveScoresPayload }>();
  /** Crest bytes, shared across warm invocations. Small PNGs, capped. */
  const liveLogoCache = new Map<string, { fetchedAt: number; body: Buffer }>();
  const LIVE_LOGO_TTL_MS = 7 * 24 * 60 * 60_000;
  const LIVE_LOGO_CACHE_MAX = 400;

  // Status only. Reporting whether a server key exists tells a stranger
  // whether the deployment is worth attacking.
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, sharedStore: Boolean(resolveKvConfig()) });
  });

  // Shared read-only 555mix snapshot backed by Cloudflare D1 REST API.
  // Bypasses *.workers.dev routing issues while the Worker's 1-minute Cron
  // continues writing locked opening odds and moves into D1.
  const MIX555_SNAPSHOT_TTL_MS = 10_000;
  const mix555SnapshotCache = new Map<string, { fetchedAt: number; payload: Mix555SnapshotPayload }>();
  const MIX555_TEAMS_TTL_MS = 60_000;
  let mix555TeamsCache: { fetchedAt: number; payload: Mix555CatalogPayload } | null = null;
  const MIX555_ENDPOINT_CACHE_TTL_MS = 30_000;
  let mix555EndpointCache: { fetchedAt: number; url: string; source: "d1" | "env" | "none" } | null = null;
  let mix555FeedCache: { fetchedAt: number; payload: { ok: true; matches: Mix555Match[]; date: string; collectionId: number | null; updatedAt: number } } | null = null;
  const CF_ID_RE = /^[a-f0-9-]{8,64}$/i;
  const DEFAULT_ADMIN_EMAIL = "xtmm.live@gmail.com";

  const getAdminEmail = () =>
    String(process.env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).trim().toLowerCase();

  const readD1Config = () => {
    const accountId = String(process.env.CF_ACCOUNT_ID || "").trim();
    const databaseId = String(process.env.CF_D1_DATABASE_ID || "").trim();
    const apiToken = String(process.env.CF_API_TOKEN || "").trim();
    if (!accountId || !databaseId || !apiToken) return null;
    if (!CF_ID_RE.test(accountId) || !CF_ID_RE.test(databaseId)) return null;
    return { accountId, databaseId, apiToken };
  };

  const assertPublicMix555Host = async (rawUrl: string): Promise<string> => {
    const checked = validateMix555EndpointUrl(rawUrl);
    if (!checked.ok) {
      throw badRequestError(checked.error);
    }
    const hostname = new URL(checked.url).hostname.replace(/^\[|\]$/g, "");
    let addresses: string[];
    if (isIpLiteral(hostname)) {
      addresses = [hostname];
    } else {
      try {
        const records = await dns.lookup(hostname, { all: true, verbatim: true });
        addresses = records.map((record) => record.address);
      } catch {
        throw badRequestError(`Endpoint host "${hostname}" could not be resolved.`);
      }
    }
    if (addresses.length === 0 || addresses.some(isBlockedIp)) {
      throw badRequestError("Endpoint host resolves to a private, loopback or link-local address.");
    }
    return checked.url;
  };

  const readMix555Endpoint = async (
    forceFresh = false
  ): Promise<{ url: string; source: "d1" | "env" | "none" }> => {
    if (!forceFresh && mix555EndpointCache && Date.now() - mix555EndpointCache.fetchedAt < MIX555_ENDPOINT_CACHE_TTL_MS) {
      return { url: mix555EndpointCache.url, source: mix555EndpointCache.source };
    }
    let resolvedUrl = "";
    let source: "d1" | "env" | "none" = "none";
    const d1 = readD1Config();
    if (d1) {
      try {
        const rows = await queryCloudflareD1<{ value: string }>(
          d1.accountId,
          d1.databaseId,
          d1.apiToken,
          "SELECT value FROM mix555_meta WHERE key = ?",
          [MIX555_ENDPOINT_META_KEY]
        );
        const raw = String(rows[0]?.value || "").trim();
        if (raw) {
          const checked = validateMix555EndpointUrl(raw);
          if (checked.ok) {
            resolvedUrl = checked.url;
            source = "d1";
          }
        }
      } catch {
        // Fall through to optional server env var if D1 is briefly unreachable.
      }
    }
    if (!resolvedUrl) {
      const envRaw = String(process.env.MIX555_ENDPOINT || "").trim();
      if (envRaw) {
        const checked = validateMix555EndpointUrl(envRaw);
        if (checked.ok) {
          resolvedUrl = checked.url;
          source = "env";
        }
      }
    }
    mix555EndpointCache = { fetchedAt: Date.now(), url: resolvedUrl, source };
    return { url: resolvedUrl, source };
  };

  const queryCloudflareD1 = async <T = Record<string, unknown>>(
    accountId: string,
    databaseId: string,
    apiToken: string,
    sql: string,
    params: unknown[] = []
  ): Promise<T[]> => {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ sql, params }),
        signal: AbortSignal.timeout(10_000),
      }
    );
    if (!response.ok) {
      let detail = "";
      try {
        const errJson = (await response.json()) as {
          errors?: Array<{ message?: string }>;
        };
        detail = String(errJson?.errors?.[0]?.message || "").trim();
      } catch {
        // ignore non-JSON error bodies
      }
      const err = new Error(detail ? `D1 HTTP ${response.status}: ${detail}` : `D1 HTTP ${response.status}`);
      (err as { status?: number }).status = response.status;
      throw err;
    }
    const json = (await response.json()) as {
      success?: boolean;
      errors?: Array<{ message?: string }>;
      result?: Array<{ results?: T[] }>;
    };
    if (!json?.success) {
      const msg = json?.errors?.[0]?.message || "D1 query failed";
      throw new Error(msg);
    }
    return Array.isArray(json.result?.[0]?.results) ? json.result[0].results : [];
  };

  app.get("/api/mix555/snapshot", liveScoresLimiter, asyncRoute(async (req, res) => {
    const accountId = String(process.env.CF_ACCOUNT_ID || "").trim();
    const databaseId = String(process.env.CF_D1_DATABASE_ID || "").trim();
    const apiToken = String(process.env.CF_API_TOKEN || "").trim();
    if (!accountId || !databaseId || !apiToken) {
      res.status(503).json({
        ok: false,
        configured: false,
        error: "CF_ACCOUNT_ID, CF_D1_DATABASE_ID, or CF_API_TOKEN is not set on server.",
      });
      return;
    }
    if (!CF_ID_RE.test(accountId) || !CF_ID_RE.test(databaseId)) {
      res.status(500).json({ ok: false, error: "Invalid Cloudflare account/database identifier." });
      return;
    }

    const rawId = Number(req.query.collectionId);
    const requestedId = Number.isFinite(rawId) && rawId > 0 ? Math.trunc(rawId) : null;
    const cacheKey = requestedId ? String(requestedId) : "latest";
    const cached = mix555SnapshotCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < MIX555_SNAPSHOT_TTL_MS) {
      res.setHeader("Cache-Control", "public, max-age=15, s-maxage=15");
      res.json(cached.payload);
      return;
    }

    try {
      let targetId = requestedId;
      if (!targetId) {
        const metaRows = await queryCloudflareD1<{ value: string }>(
          accountId,
          databaseId,
          apiToken,
          "SELECT value FROM mix555_meta WHERE key = ?",
          ["latest_collection_id"]
        );
        const parsed = metaRows[0] ? Number(metaRows[0].value) : NaN;
        if (Number.isFinite(parsed) && parsed > 0) targetId = Math.trunc(parsed);
      }

      type D1Slate = {
        collection_id: number;
        slate_date: string;
        last_seen_at: number;
        last_payload_json: string;
      };
      let slates: D1Slate[] = [];
      if (targetId) {
        slates = await queryCloudflareD1<D1Slate>(
          accountId,
          databaseId,
          apiToken,
          `SELECT collection_id, slate_date, last_seen_at, last_payload_json
           FROM mix555_slates WHERE collection_id = ? LIMIT 1`,
          [targetId]
        );
      }
      if (slates.length === 0) {
        slates = await queryCloudflareD1<D1Slate>(
          accountId,
          databaseId,
          apiToken,
          `SELECT collection_id, slate_date, last_seen_at, last_payload_json
           FROM mix555_slates ORDER BY last_seen_at DESC LIMIT 1`
        );
      }

      const pollRows = await queryCloudflareD1<{ value: string }>(
        accountId,
        databaseId,
        apiToken,
        "SELECT value FROM mix555_meta WHERE key = ?",
        ["last_poll_at"]
      );
      const lastPollAt = pollRows[0] ? Number(pollRows[0].value) || 0 : 0;

      const slate = slates[0];
      if (!slate) {
        const emptyPayload: Mix555SnapshotPayload = {
          collectionId: null,
          date: "",
          updatedAt: lastPollAt,
          matches: [],
          history: {},
        };
        mix555SnapshotCache.set(cacheKey, { fetchedAt: Date.now(), payload: emptyPayload });
        res.setHeader("Cache-Control", "public, max-age=15, s-maxage=15");
        res.json(emptyPayload);
        return;
      }

      const [matchRows, changeRows] = await Promise.all([
        queryCloudflareD1<{
          mix555_id: number;
          opening_body: string;
          opening_goal: string;
          opening_home_upper: number;
          opening_at: number;
          last_body: string;
          last_goal: string;
          last_home_upper: number;
          change_count: number;
          raw_json: string;
        }>(
          accountId,
          databaseId,
          apiToken,
          `SELECT mix555_id, opening_body, opening_goal, opening_home_upper, opening_at,
                  last_body, last_goal, last_home_upper, change_count, raw_json
           FROM mix555_matches WHERE collection_id = ?
           ORDER BY start_time ASC, mix555_id ASC`,
          [slate.collection_id]
        ),
        queryCloudflareD1<{
          mix555_id: number;
          at_ms: number;
          kind: "body" | "goal" | "side";
          from_val: string;
          to_val: string;
        }>(
          accountId,
          databaseId,
          apiToken,
          `SELECT mix555_id, at_ms, kind, from_val, to_val
           FROM mix555_changes
           WHERE collection_id = ?
           ORDER BY at_ms DESC, id DESC`,
          [slate.collection_id]
        ),
      ]);

      const changesByMatch = new Map<number, Mix555MatchHistory["changes"]>();
      for (const ch of changeRows) {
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
      for (const row of matchRows) {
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

      // The live feed drops fixtures once they finish, so the last slate
      // payload only holds whatever was still open at the final poll. Rebuild
      // the archive from every fixture row ever stored for this slate.
      let matches: Mix555Match[] = parseMix555RawMatches(
        matchRows.map((row) => row.raw_json)
      );
      if (matches.length === 0) {
        try {
          const parsed = JSON.parse(slate.last_payload_json);
          matches = parseMix555RawMatches(parsed);
        } catch {
          matches = [];
        }
      }

      const payload: Mix555SnapshotPayload = {
        collectionId: Number(slate.collection_id),
        date: slate.slate_date,
        updatedAt: Math.max(Number(slate.last_seen_at) || 0, lastPollAt),
        matches,
        history,
      };
      mix555SnapshotCache.set(cacheKey, { fetchedAt: Date.now(), payload });
      res.setHeader("Cache-Control", "public, max-age=15, s-maxage=15");
      res.json(payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to read Cloudflare D1";
      res.status(502).json({ ok: false, error: message });
    }
  }));

  const MIX555_SLATES_TTL_MS = 30_000;
  let mix555SlatesCache: { fetchedAt: number; payload: { slates: Array<{ collection_id: number; slate_date: string; first_seen_at: number; last_seen_at: number; match_count: number }> } } | null = null;

  app.get("/api/mix555/slates", liveScoresLimiter, asyncRoute(async (_req, res) => {
    const accountId = String(process.env.CF_ACCOUNT_ID || "").trim();
    const databaseId = String(process.env.CF_D1_DATABASE_ID || "").trim();
    const apiToken = String(process.env.CF_API_TOKEN || "").trim();
    if (!accountId || !databaseId || !apiToken) {
      res.status(503).json({
        ok: false,
        configured: false,
        error: "CF_ACCOUNT_ID, CF_D1_DATABASE_ID, or CF_API_TOKEN is not set on server.",
      });
      return;
    }
    if (!CF_ID_RE.test(accountId) || !CF_ID_RE.test(databaseId)) {
      res.status(500).json({ ok: false, error: "Invalid Cloudflare account/database identifier." });
      return;
    }
    if (mix555SlatesCache && Date.now() - mix555SlatesCache.fetchedAt < MIX555_SLATES_TTL_MS) {
      res.setHeader("Cache-Control", "public, max-age=30, s-maxage=30");
      res.json(mix555SlatesCache.payload);
      return;
    }
    try {
      const rows = await queryCloudflareD1<{
        collection_id: number;
        slate_date: string;
        first_seen_at: number;
        last_seen_at: number;
        match_count: number;
      }>(
        accountId,
        databaseId,
        apiToken,
        `SELECT s.collection_id, s.slate_date, s.first_seen_at, s.last_seen_at,
                COUNT(m.mix555_id) AS match_count
         FROM mix555_slates s
         LEFT JOIN mix555_matches m ON m.collection_id = s.collection_id
         GROUP BY s.collection_id, s.slate_date, s.first_seen_at, s.last_seen_at
         ORDER BY s.last_seen_at DESC
         LIMIT 2`
      );
      const payload = { slates: rows };
      mix555SlatesCache = { fetchedAt: Date.now(), payload };
      res.setHeader("Cache-Control", "public, max-age=30, s-maxage=30");
      res.json(payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to read Cloudflare D1";
      res.status(502).json({ ok: false, error: message });
    }
  }));

  app.get("/api/mix555/teams", liveScoresLimiter, asyncRoute(async (req, res) => {
    const accountId = String(process.env.CF_ACCOUNT_ID || "").trim();
    const databaseId = String(process.env.CF_D1_DATABASE_ID || "").trim();
    const apiToken = String(process.env.CF_API_TOKEN || "").trim();
    if (!accountId || !databaseId || !apiToken) {
      res.status(503).json({
        ok: false,
        configured: false,
        error: "CF_ACCOUNT_ID, CF_D1_DATABASE_ID, or CF_API_TOKEN is not set on server.",
      });
      return;
    }
    if (!CF_ID_RE.test(accountId) || !CF_ID_RE.test(databaseId)) {
      res.status(500).json({ ok: false, error: "Invalid Cloudflare account/database identifier." });
      return;
    }

    const forceRefresh = req.query.refresh === "1";
    if (!forceRefresh && mix555TeamsCache && Date.now() - mix555TeamsCache.fetchedAt < MIX555_TEAMS_TTL_MS) {
      res.setHeader("Cache-Control", "public, max-age=60, s-maxage=60");
      res.json({ ok: true, ...mix555TeamsCache.payload });
      return;
    }

    try {
      const rows = await queryCloudflareD1<{
        raw_json: string;
        opening_at: number;
        last_updated_at: number;
      }>(
        accountId,
        databaseId,
        apiToken,
        `SELECT raw_json, opening_at, last_updated_at
         FROM mix555_matches
         ORDER BY last_updated_at DESC
         LIMIT 5000`
      );

      const entries: Array<{ raw: Mix555Match; firstSeenAt: number; lastSeenAt: number }> = [];
      let newestAt = 0;
      for (const row of rows) {
        if (!row?.raw_json) continue;
        try {
          const parsed = JSON.parse(row.raw_json) as Mix555Match;
          if (!parsed || typeof parsed !== "object") continue;
          const firstSeenAt = Number(row.opening_at) || 0;
          const lastSeenAt = Number(row.last_updated_at) || firstSeenAt;
          if (lastSeenAt > newestAt) newestAt = lastSeenAt;
          entries.push({ raw: parsed, firstSeenAt, lastSeenAt });
        } catch {
          // Skip malformed raw rows rather than failing the whole catalog.
        }
      }

      const payload = buildMix555Catalog(entries, newestAt || Date.now());
      mix555TeamsCache = { fetchedAt: Date.now(), payload };
      res.setHeader("Cache-Control", "public, max-age=60, s-maxage=60");
      res.json({ ok: true, ...payload });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to read Cloudflare D1";
      res.status(502).json({ ok: false, error: message });
    }
  }));

  // Same-origin fallback proxy for the 555mix live feed so browsers never receive
  // or call the upstream URL directly. Reads the configured endpoint from D1
  // `mix555_meta` (or optional server-only `MIX555_ENDPOINT` env var).
  app.get("/api/mix555/feed", liveScoresLimiter, asyncRoute(async (_req, res) => {
    if (mix555FeedCache && Date.now() - mix555FeedCache.fetchedAt < MIX555_SNAPSHOT_TTL_MS) {
      res.setHeader("Cache-Control", "public, max-age=10, s-maxage=10");
      res.json(mix555FeedCache.payload);
      return;
    }
    const resolved = await readMix555Endpoint(false);
    if (!resolved.url) {
      res.status(503).json({
        ok: false,
        configured: false,
        error: "555mix API URL is not configured yet.",
      });
      return;
    }
    try {
      const safeUrl = await assertPublicMix555Host(resolved.url);
      const upstream = await fetch(safeUrl, {
        cache: "no-store",
        redirect: "error",
        headers: {
          accept: "application/json",
          "user-agent": "mix555-odds-tracker/1.0",
        },
        signal: AbortSignal.timeout(12_000),
      });
      if (!upstream.ok) {
        res.status(502).json({ ok: false, error: `Upstream HTTP ${upstream.status}` });
        return;
      }
      const raw = (await upstream.json().catch(() => null)) as Mix555Payload | null;
      const matches = Array.isArray(raw?.matches) ? raw.matches : [];
      const payload = {
        ok: true as const,
        matches,
        date: String(raw?.date ?? ""),
        collectionId: typeof raw?.id === "number" && Number.isFinite(raw.id) ? raw.id : null,
        updatedAt: Date.now(),
      };
      mix555FeedCache = { fetchedAt: Date.now(), payload };
      res.setHeader("Cache-Control", "public, max-age=10, s-maxage=10");
      res.json(payload);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status && status >= 400 && status < 500) {
        res.status(status).json({ ok: false, error: err instanceof Error ? err.message : "Invalid upstream URL" });
        return;
      }
      const message = err instanceof Error ? err.message : "Failed to reach 555mix feed";
      res.status(502).json({ ok: false, error: message });
    }
  }));

  // Crest proxy — kept as a same-origin fallback, not the primary path.
  //
  // The page now points `<img>` straight at the crest CDN, which is why the CSP
  // lists that host. This route remains for two reasons: it normalises a path
  // that has to survive an `<img src>` round trip, and it gives a single place to
  // re-serve a crest if the CDN ever starts refusing browser requests.
  //
  // Deliberately *above* the auth guard: an `<img src>` cannot carry the
  // Authorization header, so a guarded route would render every crest broken.
  // What is served is public club artwork, never anything belonging to a user,
  // and `normalizeLogoPath` has already rejected anything that is not a plain
  // `enet/1234.png`-shaped path, which is what stops this being an open proxy.
  app.get("/api/team-logo", teamLogoLimiter, asyncRoute(async (req, res) => {
    const logoPath = normalizeLogoPath(String(req.query.path || ""));
    if (!logoPath) {
      res.status(400).json({ error: "Invalid logo path." });
      return;
    }

    const cachedLogo = liveLogoCache.get(logoPath);
    if (cachedLogo && Date.now() - cachedLogo.fetchedAt < LIVE_LOGO_TTL_MS) {
      res.setHeader("Content-Type", "image/png");
      res.setHeader("Cache-Control", "public, max-age=604800, immutable");
      res.end(cachedLogo.body);
      return;
    }

    try {
      const upstream = await fetch(`${LIVE_TEAM_LOGO_BASE}/${logoPath}`, {
        headers: { "user-agent": "FootballOddsMatcher/1.0" },
        signal: AbortSignal.timeout(LIVE_SCORES_TIMEOUT_MS),
      });
      const contentType = String(upstream.headers.get("content-type") || "");
      if (!upstream.ok || !contentType.startsWith("image/")) {
        throw new Error(`upstream responded ${upstream.status} (${contentType || "no type"})`);
      }
      const body = Buffer.from(await upstream.arrayBuffer());
      // A single function instance serves every visitor, so the map must not
      // grow without bound. Oldest entries go first once the cap is reached.
      if (liveLogoCache.size >= LIVE_LOGO_CACHE_MAX) {
        const oldest = liveLogoCache.keys().next().value;
        if (oldest) liveLogoCache.delete(oldest);
      }
      liveLogoCache.set(logoPath, { fetchedAt: Date.now(), body });
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "public, max-age=604800, immutable");
      res.end(body);
    } catch (err: any) {
      console.warn(`[team-logo] ${logoPath} failed: ${String(err?.message || err).slice(0, 120)}`);
      // A missing crest is cosmetic: answer 404 so the client falls back to the
      // initials badge instead of retrying a broken image on every render.
      res.status(404).json({ error: "Logo unavailable." });
    }
  }));

  // Everything past this point is a signed-in API. The site itself is public,
  // so without this guard the AI routes are an open proxy for the deployment's
  // model quota and every other route leaks registry/sheet configuration.
  app.use("/api", requireFirebaseAuth());

  /**
   * Cross-device 555mix custom aliases live in D1's key-value meta table so a
   * spelling taught on the phone reaches the desktop too. Stored under one
   * `mix555_meta` key — the table already exists, so no migration is needed.
   * Local storage stays the offline fallback on the client.
   */
  const MIX555_ALIASES_META_KEY = "team_aliases";
  const mix555AliasesLimiter = createRateLimiter("mix555 aliases", 60_000, 120);

  const readMix555AliasesConfig = () => {
    const accountId = String(process.env.CF_ACCOUNT_ID || "").trim();
    const databaseId = String(process.env.CF_D1_DATABASE_ID || "").trim();
    const apiToken = String(process.env.CF_API_TOKEN || "").trim();
    if (!accountId || !databaseId || !apiToken) return null;
    if (!CF_ID_RE.test(accountId) || !CF_ID_RE.test(databaseId)) return null;
    return { accountId, databaseId, apiToken };
  };

  app.get("/api/mix555/aliases", mix555AliasesLimiter, asyncRoute(async (_req, res) => {
    const config = readMix555AliasesConfig();
    if (!config) {
      res.status(503).json({
        ok: false,
        configured: false,
        error: "CF_ACCOUNT_ID, CF_D1_DATABASE_ID, or CF_API_TOKEN is not set on server.",
      });
      return;
    }
    try {
      const rows = await queryCloudflareD1<{ value: string }>(
        config.accountId,
        config.databaseId,
        config.apiToken,
        "SELECT value FROM mix555_meta WHERE key = ?",
        [MIX555_ALIASES_META_KEY]
      );
      let aliases: Record<string, string[]> = {};
      let updatedAt = 0;
      if (rows[0]?.value) {
        try {
          const parsed = JSON.parse(rows[0].value);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            const wrapper = parsed as { aliases?: unknown; updatedAt?: unknown };
            if (wrapper.aliases && typeof wrapper.aliases === "object" && !Array.isArray(wrapper.aliases)) {
              aliases = wrapper.aliases as Record<string, string[]>;
              updatedAt = Number(wrapper.updatedAt) || 0;
            } else {
              // Legacy plain map (before updatedAt tracking).
              aliases = parsed as Record<string, string[]>;
            }
          }
        } catch {
          aliases = {};
        }
      }
      res.setHeader("Cache-Control", "no-store");
      res.json({ ok: true, aliases, updatedAt });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to read Cloudflare D1";
      res.status(502).json({ ok: false, error: message });
    }
  }));

  app.put("/api/mix555/aliases", mix555AliasesLimiter, asyncRoute(async (req, res) => {
    const config = readMix555AliasesConfig();
    if (!config) {
      res.status(503).json({
        ok: false,
        configured: false,
        error: "CF_ACCOUNT_ID, CF_D1_DATABASE_ID, or CF_API_TOKEN is not set on server.",
      });
      return;
    }
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const input = (body as { aliases?: unknown }).aliases;
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      res.status(400).json({ ok: false, error: "aliases must be an object." });
      return;
    }
    const aliases: Record<string, string[]> = {};
    const entries = Object.entries(input as Record<string, unknown>);
    if (entries.length > 2000) {
      res.status(400).json({ ok: false, error: "Too many alias entries." });
      return;
    }
    for (const [rawKey, rawValue] of entries) {
      const key = String(rawKey || "").trim();
      if (!key || key.length > 200 || !Array.isArray(rawValue)) continue;
      const clean: string[] = [];
      for (const item of rawValue.slice(0, 50)) {
        const alias = String(item ?? "").trim();
        if (!alias || alias.length > 120) continue;
        if (!clean.some((existing) => existing.toLowerCase() === alias.toLowerCase())) {
          clean.push(alias);
        }
      }
      if (clean.length > 0) aliases[key] = clean;
    }
    try {
      const updatedAt = Date.now();
      await queryCloudflareD1(
        config.accountId,
        config.databaseId,
        config.apiToken,
        `INSERT INTO mix555_meta (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        [MIX555_ALIASES_META_KEY, JSON.stringify({ updatedAt, aliases })]
      );
      res.setHeader("Cache-Control", "no-store");
      res.json({ ok: true, aliases, updatedAt });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to write Cloudflare D1";
      res.status(502).json({ ok: false, error: message });
    }
  }));

  /**
   * Admin-only 555mix upstream URL configuration stored in D1 `mix555_meta`.
   * Always enforces verified Firebase Admin email even when dev anonymous mode
   * is enabled, so non-admin callers can never read or modify the feed URL.
   */
  const mix555AdminLimiter = createRateLimiter("mix555 admin config", 60_000, 30);

  const requireVerifiedAdmin = async (
    req: express.Request,
    res: express.Response
  ): Promise<boolean> => {
    let user = (req as express.Request & {
      firebaseUser?: { uid: string; email?: string; emailVerified?: boolean };
    }).firebaseUser;
    if (!user) {
      const header = String(req.headers.authorization || "");
      const match = /^Bearer\s+(.+)$/i.exec(header.trim());
      const idToken = match ? match[1].trim() : "";
      if (!idToken) {
        res.status(401).json({ ok: false, error: "Admin sign-in required." });
        return false;
      }
      try {
        user = await verifyFirebaseIdToken(idToken, {
          projectId: process.env.FIREBASE_PROJECT_ID,
        });
      } catch (err: any) {
        res.status(err instanceof AuthTokenError ? err.status : 401).json({
          ok: false,
          error: err instanceof Error ? err.message : "Invalid token.",
        });
        return false;
      }
    }
    const email = String(user?.email || "").trim().toLowerCase();
    if (user?.emailVerified !== true || email !== getAdminEmail()) {
      res.status(403).json({ ok: false, error: "Admin access required." });
      return false;
    }
    return true;
  };

  app.get("/api/mix555/admin/config", mix555AdminLimiter, asyncRoute(async (req, res) => {
    if (!(await requireVerifiedAdmin(req, res))) return;
    res.setHeader("Cache-Control", "no-store");
    const d1 = readD1Config();
    const resolved = await readMix555Endpoint(true);
    let lastPollAt: number | null = null;
    let lastError: string | null = null;
    if (d1) {
      try {
        const metaRows = await queryCloudflareD1<{ key: string; value: string }>(
          d1.accountId,
          d1.databaseId,
          d1.apiToken,
          "SELECT key, value FROM mix555_meta WHERE key IN ('last_poll_at', 'last_error')"
        );
        for (const row of metaRows) {
          if (row.key === "last_poll_at") {
            const parsed = Number(row.value);
            lastPollAt = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
          } else if (row.key === "last_error") {
            lastError = String(row.value || "").trim() || null;
          }
        }
      } catch {
        // Status metadata is best-effort.
      }
    }
    res.json({
      ok: true,
      configured: Boolean(resolved.url),
      source: resolved.source,
      d1Configured: Boolean(d1),
      endpointUrl: resolved.url,
      maskedUrl: resolved.url ? maskMix555EndpointUrl(resolved.url) : "",
      lastPollAt,
      lastError,
    });
  }));

  app.put("/api/mix555/admin/config", mix555AdminLimiter, asyncRoute(async (req, res) => {
    if (!(await requireVerifiedAdmin(req, res))) return;
    res.setHeader("Cache-Control", "no-store");
    const d1 = readD1Config();
    if (!d1) {
      res.status(503).json({
        ok: false,
        error: "CF_ACCOUNT_ID, CF_D1_DATABASE_ID, or CF_API_TOKEN is not set on server.",
      });
      return;
    }
    const writeMetaValue = async (val: string) => {
      try {
        await queryCloudflareD1(
          d1.accountId,
          d1.databaseId,
          d1.apiToken,
          `INSERT INTO mix555_meta (key, value) VALUES (?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
          [MIX555_ENDPOINT_META_KEY, val]
        );
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : String(err);
        if (/no such table/i.test(rawMsg)) {
          await queryCloudflareD1(
            d1.accountId,
            d1.databaseId,
            d1.apiToken,
            "CREATE TABLE IF NOT EXISTS mix555_meta (key TEXT PRIMARY KEY, value TEXT)"
          );
          await queryCloudflareD1(
            d1.accountId,
            d1.databaseId,
            d1.apiToken,
            `INSERT INTO mix555_meta (key, value) VALUES (?, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
            [MIX555_ENDPOINT_META_KEY, val]
          );
          return;
        }
        throw err;
      }
    };

    const formatD1WriteError = (err: unknown): { status: number; message: string } => {
      const rawMsg = err instanceof Error ? err.message : "Failed to write Cloudflare D1";
      const code = Number((err as { status?: number })?.status) || 0;
      if (code === 401 || code === 403 || /D1 HTTP (401|403)|auth|permission|forbidden/i.test(rawMsg)) {
        return {
          status: 502,
          message: `Cloudflare D1 write denied (${rawMsg.slice(0, 160)}). Please ensure CF_API_TOKEN has D1:Edit permission.`,
        };
      }
      return {
        status: 502,
        message: rawMsg.slice(0, 240),
      };
    };

    const body = req.body && typeof req.body === "object" ? (req.body as { endpointUrl?: unknown; clear?: unknown }) : {};
    if (body.clear === true) {
      try {
        await writeMetaValue("");
      } catch (err) {
        console.error("[mix555/admin/config] clear failed:", err instanceof Error ? err.message : err);
        const info = formatD1WriteError(err);
        res.status(info.status).json({ ok: false, error: info.message });
        return;
      }
      mix555EndpointCache = null;
      mix555FeedCache = null;
      const resolved = await readMix555Endpoint(true);
      res.json({
        ok: true,
        configured: Boolean(resolved.url),
        source: resolved.source,
        endpointUrl: resolved.url,
        maskedUrl: resolved.url ? maskMix555EndpointUrl(resolved.url) : "",
      });
      return;
    }
    let safeUrl: string;
    try {
      safeUrl = await assertPublicMix555Host(String(body.endpointUrl ?? ""));
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : "Invalid URL." });
      return;
    }
    try {
      await writeMetaValue(safeUrl);
    } catch (err) {
      console.error("[mix555/admin/config] save failed:", err instanceof Error ? err.message : err);
      const info = formatD1WriteError(err);
      res.status(info.status).json({ ok: false, error: info.message });
      return;
    }
    mix555EndpointCache = { fetchedAt: Date.now(), url: safeUrl, source: "d1" };
    mix555FeedCache = null;
    res.json({
      ok: true,
      configured: true,
      source: "d1",
      endpointUrl: safeUrl,
      maskedUrl: maskMix555EndpointUrl(safeUrl),
    });
  }));

  app.post("/api/mix555/admin/test", mix555AdminLimiter, asyncRoute(async (req, res) => {
    if (!(await requireVerifiedAdmin(req, res))) return;
    res.setHeader("Cache-Control", "no-store");
    const body = req.body && typeof req.body === "object" ? (req.body as { endpointUrl?: unknown }) : {};
    let candidate = "";
    if (typeof body.endpointUrl === "string" && body.endpointUrl.trim()) {
      candidate = body.endpointUrl.trim();
    } else {
      const resolved = await readMix555Endpoint(true);
      if (!resolved.url) {
        res.status(400).json({ ok: false, error: "555mix API URL is not configured yet." });
        return;
      }
      candidate = resolved.url;
    }
    let safeUrl: string;
    try {
      safeUrl = await assertPublicMix555Host(candidate);
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : "Invalid URL." });
      return;
    }
    const startedAt = Date.now();
    try {
      const upstream = await fetch(safeUrl, {
        cache: "no-store",
        redirect: "error",
        headers: {
          accept: "application/json",
          "user-agent": "mix555-odds-tracker/1.0",
        },
        signal: AbortSignal.timeout(10_000),
      });
      const latencyMs = Date.now() - startedAt;
      if (!upstream.ok) {
        res.status(502).json({
          ok: false,
          status: upstream.status,
          latencyMs,
          error: `Upstream returned HTTP ${upstream.status}`,
        });
        return;
      }
      const data = (await upstream.json().catch(() => null)) as Mix555Payload | null;
      if (!data || typeof data !== "object" || !Array.isArray(data.matches)) {
        res.status(502).json({
          ok: false,
          status: upstream.status,
          latencyMs,
          error: "Response JSON does not contain a matches array.",
        });
        return;
      }
      const adapted = adaptMix555Matches(data.matches);
      res.json({
        ok: true,
        status: upstream.status,
        matchCount: adapted.length,
        rawCount: data.matches.length,
        date: String(data.date ?? ""),
        latencyMs,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        latencyMs: Date.now() - startedAt,
        error: err instanceof Error ? err.message.slice(0, 200) : "Connection test failed.",
      });
    }
  }));

  /**
   * Which approval the save dialog should ask for. "auto" means the server
   * writes with its own token, so the browser must not prompt for a key —
   * asking here would look like a second password on top of the site login.
   * Only the mode is exposed, never the token itself.
   */
  app.get("/api/sheet-status", teamNamesLimiter, (_req, res) => {
    const configured = String(process.env.TEAM_SHEETS_WRITE_TOKEN || "").trim();
    const hasWebAppUrl = Boolean(String(process.env.TEAM_SHEETS_WEB_APP_URL || "").trim());
    const hasToken = Boolean(configured);
    const connected = Boolean(hasWebAppUrl && hasToken);
    // Only "auto" hides the key field; a literal token (even one spelled
    // "open") is still typed by hand, so the dialog must offer the mode.
    const saveMode = configured === "auto" ? "auto" : configured ? "key" : "";
    res.json({ ok: true, connected, hasWebAppUrl, hasToken, saveMode });
  });

  // Canonical team spellings used to correct scans.
  //
  // The registry file is the source of truth; the Google Sheet is only an
  // editing surface. A broken edit must not take correction offline, so
  // `loadRegistry()` serves the last good copy with `stale: true` and the
  // validation errors attached. Polling is cheap: an unchanged registry
  // answers 304 through the ETag.
  app.get("/api/team-names", teamNamesLimiter, (req, res) => {
    const result = loadRegistry();

    if (!result.registry) {
      res.setHeader("Cache-Control", "no-store");
      return res.status(503).json({
        ok: false,
        errors: result.errors,
        source: result.source,
      });
    }

    // Only a healthy file gets an ETag. A stale answer carries validation
    // errors that a 304 would hide, so it is always sent in full.
    if (!result.stale) {
      const etag = `"${result.sha}"`;
      res.setHeader("ETag", etag);
      res.setHeader("Cache-Control", "no-cache");
      if (req.headers["if-none-match"] === etag) {
        return res.status(304).end();
      }
    } else {
      res.setHeader("Cache-Control", "no-store");
    }

    return res.json({
      ok: true,
      schemaVersion: result.registry.schemaVersion,
      updatedAt: result.registry.updatedAt,
      source: result.source,
      stale: result.stale,
      sha: result.sha,
      warnings: result.warnings,
      errors: result.errors,
      leagues: result.registry.leagues,
    });
  });

  // Live scores for a single day.
  //
  // Upstream is LiveScore's public CDN: no key, but also no promise of
  // availability or rate limits. Two things follow. First, the browser never
  // calls it — the CSP has no entry for it and a phone on mobile data would pay
  // for the whole day's payload on every screen open. Second, answers are
  // cached for `LIVE_SCORES_TTL_MS`, so any number of open tabs still costs at
  // most one upstream call per interval.
  //
  // A failed refresh keeps serving the last good copy for ten minutes with
  // `stale: true` instead of blanking the page: a fixture list that is two
  // minutes old is far more useful than an error.
  // `?fallback=1` asks the server to fill gaps in LiveScore's day with
  // Flashscore fixtures (notably competitions LiveScore's public CDN omits,
  // such as the UAE Pro League U23). Plain requests keep the exact LiveScore
  // response so the Live Scores tab is untouched; only the scanned-sheet
  // linker opts in. The merge works fixture by fixture: duplicates already in
  // LiveScore are dropped, missing fixtures inside a league LiveScore already
  // carries are added under that league's id, and a differently named league
  // is mapped onto the primary id once a shared fixture proves the match. The
  // linker therefore never sees one fixture twice or a duplicate competition.
  app.get("/api/live-scores", liveScoresLimiter, asyncRoute(async (req, res) => {
    const rawDate = String(req.query.date || "").trim();
    const requested = rawDate ? rawDate : toIsoDate(new Date());
    const upstreamDate = toUpstreamDate(requested);
    if (!upstreamDate) {
      res.status(400).json({ error: "Invalid date. Use YYYY-MM-DD." });
      return;
    }
    const withFallback = /^(1|true|yes|on)$/i.test(String(req.query.fallback || ""));

    const now = Date.now();
    const isTodayRequest = requested === toIsoDate(new Date());
    const ttlMs = isTodayRequest ? LIVE_SCORES_TODAY_TTL_MS : LIVE_SCORES_ARCHIVE_TTL_MS;
    const cacheMaxAgeSec = isTodayRequest ? 15 : 60;
    const cached = liveScoresCache.get(upstreamDate);
    const primaryFresh = Boolean(cached && now - cached.fetchedAt < ttlMs);

    const flashCached = flashscoreCache.get(requested);
    const flashFresh = Boolean(flashCached && now - flashCached.fetchedAt < ttlMs);

    const flashPromise: Promise<LiveScoresPayload | null> | null =
      withFallback && !flashFresh
        ? (async () => {
            const offset = flashscoreDayOffset(requested, new Date(now));
            if (offset === null) return null;
            const upstream = await fetch(flashscoreFeedUrl(offset), {
              headers: {
                accept: "*/*",
                "user-agent": FLASHSCORE_USER_AGENT,
                "x-fsign": FLASHSCORE_FSIGN,
              },
              signal: AbortSignal.timeout(LIVE_SCORES_TIMEOUT_MS),
            });
            if (!upstream.ok) {
              throw new Error(`flashscore responded ${upstream.status}`);
            }
            return normalizeFlashscoreFeed(await upstream.text(), requested, now);
          })().catch((err: any) => {
            console.warn(
              `[live-scores] flashscore ${requested} failed: ${String(err?.message || err).slice(0, 160)}`
            );
            return null;
          })
        : null;

    const resolveFlash = async (): Promise<LiveScoresPayload | null> => {
      if (!withFallback) return null;
      if (flashFresh) return flashCached!.payload;
      const fetched = flashPromise ? await flashPromise : null;
      if (fetched) {
        flashscoreCache.set(requested, { fetchedAt: now, payload: fetched });
        return fetched;
      }
      if (flashCached && now - flashCached.fetchedAt < LIVE_SCORES_STALE_MS) {
        return flashCached.payload;
      }
      return null;
    };

    if (primaryFresh) {
      const flash = await resolveFlash();
      const payload = dedupeLiveScorePayload(
        flash ? mergeLiveScorePayloads(cached!.payload, flash) : cached!.payload
      );
      res.setHeader("Cache-Control", `private, max-age=${cacheMaxAgeSec}`);
      res.setHeader("X-Cache", "hit");
      res.json(payload);
      return;
    }

    try {
      const upstream = await fetch(`${LIVESCORES_BASE}/${upstreamDate}/0`, {
        headers: { accept: "application/json", "user-agent": "FootballOddsMatcher/1.0" },
        signal: AbortSignal.timeout(LIVE_SCORES_TIMEOUT_MS),
      });
      if (!upstream.ok) {
        throw new Error(`upstream responded ${upstream.status}`);
      }
      const basePayload = normalizeLiveScores(await upstream.json(), requested);
      liveScoresCache.set(upstreamDate, { fetchedAt: now, payload: basePayload });
      const flash = await resolveFlash();
      const payload = dedupeLiveScorePayload(
        flash ? mergeLiveScorePayloads(basePayload, flash) : basePayload
      );
      res.setHeader("Cache-Control", `private, max-age=${cacheMaxAgeSec}`);
      res.setHeader("X-Cache", "miss");
      res.json(payload);
    } catch (err: any) {
      const stillUsable = cached && now - cached.fetchedAt < LIVE_SCORES_STALE_MS;
      console.warn(
        `[live-scores] ${upstreamDate} failed: ${String(err?.message || err).slice(0, 160)}` +
          (stillUsable ? " (serving cached copy)" : "")
      );
      if (stillUsable) {
        const flash = await resolveFlash();
        const payload = dedupeLiveScorePayload(
        flash ? mergeLiveScorePayloads(cached!.payload, flash) : cached!.payload
      );
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("X-Cache", "stale");
        res.json({ ...payload, stale: true });
        return;
      }
      const flashOnly = await resolveFlash();
      if (flashOnly && flashOnly.matches.length > 0) {
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("X-Cache", "flashscore-fallback");
        res.json({ ...flashOnly, stale: true });
        return;
      }
      res.status(502).json({
        error: "Live scores are unavailable right now. Please try again shortly.",
        code: "upstream-unavailable",
      });
    }
  }));

  // Report which AI provider is configured on the server so the Team Names
  // panel can offer the other provider when the current one is out of quota.
  app.get("/api/team-name-providers", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    return res.json({
      ok: true,
      defaultProvider: String(process.env.TEAM_NAME_DEFAULT_PROVIDER || "gemini").toLowerCase() === "openrouter" ? "openrouter" : "gemini",
      serverOpenRouterConfigured: Boolean(
        parseApiKeyList([process.env.OPENROUTER_API_KEYS, process.env.OPENROUTER_API_KEY]).length
      ),
      serverGeminiConfigured: Boolean(
        parseApiKeyList([process.env.GEMINI_API_KEYS, process.env.GEMINI_API_KEY]).length
      ),
    });
  });

  // Generate English canonical names with Burmese spellings as editable aliases.
  // Nothing is written to the sheet by this route.
  app.post("/api/generate-team-names", teamGenerationLimiter, async (req, res) => {
    try {
      const { league, season, customApiKey, apiProvider = "gemini" } = req.body as {
        league?: string;
        season?: string;
        customApiKey?: string;
        apiProvider?: ApiProvider;
      };
      const leagueName = String(league || "").normalize("NFC").replace(/\s+/g, " ").trim();
      const seasonName = String(season || "").normalize("NFC").replace(/\s+/g, " ").trim();
      if (!leagueName || leagueName.length > 120) {
        return res.status(400).json({ error: "လိဂ်အမည်ကို ဖြည့်ပါ။ အများဆုံး အက္ခရာ ၁၂၀ ဖြစ်ရပါမည်။" });
      }
      if (seasonName.length > 40) {
        return res.status(400).json({ error: "ရာသီအမည်သည် အက္ခရာ ၄၀ ထက် မကျော်ရပါ။" });
      }
      if (apiProvider !== "gemini" && apiProvider !== "openrouter") {
        return res.status(400).json({ error: "AI ဝန်ဆောင်မှု ရွေးချယ်မှု မမှန်ပါ။" });
      }

      const prompt = `Create a roster of the current teams in the football competition "${leagueName}"${seasonName ? ` for the ${seasonName} season` : ""}.
Important rules for interpreting the competition name:
- The user may request ANY football competition from ANY country worldwide — including top-flight leagues, lower divisions (2nd/3rd/4th tier, etc.), domestic cups, women's/youth leagues, continental tournaments (e.g. UEFA, AFC, CAF, CONMEBOL, CONCACAF), or national-team tournaments.
- The name may be written in Burmese, informal Burmese shorthand, English, or a mix of both.
- Match the EXACT country AND EXACT division/tier/cup requested. Never substitute a country's top division when the user asks for a lower tier, cup, or different region/country (for example: "Scottish Championship" is Scotland, not England; "AFC Champions League" is Asia, not UEFA; "အင်္ဂလန် ချန်ပီယံရှစ်" is England EFL Championship, not Premier League).
For each team/club, return:
- "burmese": the primary Burmese-script name commonly printed on Myanmar football odds sheets (ကြေးစာရွက်), e.g. "အတာလန္တာ", "ဘိုလော့ဂ်နာ", "အာဆင်နယ်". Must be written in Myanmar script, not romanized.
- "name": the clean standard English team name, e.g. "Atalanta", "Bologna", "Arsenal".
- "aliases": an array of common alternate spellings and nicknames in BOTH English and Burmese used on betting sites and printed sheets — include official full/short English names (e.g. "Atalanta BC", "Bologna FC", "Man Utd") AND alternate Burmese spellings or abbreviations (e.g. "အေတီစီ", "အတာလန္တာဘီစီ", "ဘိုလော့ညာ", "မန်ယူ"). Do not repeat the exact "name" or "burmese" value inside "aliases".
Include the full competition roster, not just famous teams. Do not invent clubs or include coaches or historical teams that are not in the requested season. If the season is ambiguous, use the latest completed or currently active season you know and return your best-known roster for human review.
Return JSON only with this shape: {"teams":[{"burmese":"အတာလန္တာ","name":"Atalanta","aliases":["Atalanta BC","အေတီစီ","အတာလန္တာဘီစီ"]},{"burmese":"ဘိုလော့ဂ်နာ","name":"Bologna","aliases":["Bologna FC","ဘိုလော့ညာ"]}]}. The user will review and edit every row before saving.`;

      let raw = "";
      if (apiProvider === "openrouter") {
        const connections = resolveOpenRouterConnections(req.body);
        if (connections.length === 0) {
          return res.status(400).json({ error: "OpenRouter API Key မရှိသေးပါ။ ဆက်တင်များထဲတွင် ထည့်ပါ။" });
        }
        raw = await callOpenRouter(
          connections,
          [
            { role: "system", content: "Return only valid JSON matching the requested schema. Do not use markdown fences." },
            { role: "user", content: prompt },
          ],
          "low",
          { timeoutMs: 25_000, totalBudgetMs: 48_000, maxTokens: 8192 }
        );
      } else {
        const geminiKeys = resolveGeminiKeys(customApiKey);
        if (geminiKeys.length === 0) {
          return res.status(400).json({ error: "Gemini API Key မရှိသေးပါ။ ဆက်တင်များထဲတွင် ထည့်ပါ။" });
        }
        const response = await callGeminiWithKeys(
          geminiKeys,
          {
            contents: { parts: [{ text: prompt }] },
            config: {
              responseMimeType: "application/json",
              responseSchema: teamListResponseSchema,
              maxOutputTokens: 12288,
              systemInstruction: "You compile football club rosters and Burmese spellings. Return structured JSON only; the human will verify every suggestion.",
            },
          },
          {
            models: getTeamNameModelChain(),
            thinkingLevel: "minimal",
            maxRetries: 1,
            timeoutMs: 25_000,
            totalBudgetMs: 48_000,
            hedgeMs: Math.min(Number(process.env.SCAN_MODEL_FAILOVER_MS || 4500), 4_500),
          }
        );
        raw = response.text || "";
        if (!raw.trim()) {
          const partsText = Array.isArray((response as any).candidates?.[0]?.content?.parts)
            ? (response as any).candidates[0].content.parts.map((p: any) => p?.text || "").join("")
            : "";
          const fallback = (response as any).text || partsText || (response as any).parsed || (response as any).output_text;
          raw = typeof fallback === "string" ? fallback : fallback ? JSON.stringify(fallback) : "";
        }
      }

      const normalizedRaw = String(raw || "")
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```\s*$/, "")
        .trim();
      if (!normalizedRaw) {
        return res.status(502).json({ error: "AI မှ အသင်းစာရင်း အလွတ် ပြန်လာပါသည်။ ထပ်မံကြိုးစားပါ။" });
      }
      let parsed: any;
      try {
        parsed = parseJsonStrict(normalizedRaw, "team list");
      } catch {
        return res.status(502).json({ error: "AI မှ စာရင်းကို ဖတ်ရှုနိုင်သော ပုံစံဖြင့် မရရှိပါ။ ထပ်မံကြိုးစားပါ။" });
      }
      const extractTeamArray = (value: any): any[] | null => {
        if (Array.isArray(value)) return value;
        if (!value || typeof value !== "object") return null;
        for (const key of ["teams", "clubs", "roster", "data", "results"]) {
          if (Array.isArray(value[key])) return value[key];
        }
        // Fallback: pick the first array whose entries look like team objects.
        for (const entry of Object.values(value)) {
          if (
            Array.isArray(entry) &&
            entry.some(
              (item) =>
                item &&
                typeof item === "object" &&
                (item.name || item.english || item.club || item.burmese || item.myanmar || item.mm)
            )
          ) {
            return entry;
          }
        }
        return null;
      };
      const rawTeams = extractTeamArray(parsed);
      if (!Array.isArray(rawTeams) || rawTeams.length === 0) {
        const keys = parsed && typeof parsed === "object" ? Object.keys(parsed).slice(0, 8).join(", ") : typeof parsed;
        console.warn(`[team-names] unexpected response shape for "${leagueName}": keys=[${keys}]`);
        return res.status(502).json({
          error: `AI မှ "${leagueName}" အတွက် အသင်းစာရင်း မပြန်ပေးနိုင်ပါ။ နိုင်ငံနှင့် လိဂ်အမည်ကို English ဖြင့်ပါ တိတိကျကျ ထည့်ပြီး ထပ်စမ်းကြည့်ပါ။`,
        });
      }
      if (rawTeams.length > 200) {
        return res.status(502).json({ error: "AI စာရင်းတွင် အသင်းအရေအတွက် အလွန်များနေပါသည်။ ထပ်မံကြိုးစားပါ။" });
      }
      const englishKeys = new Set<string>();
      const teams: Array<{ name: string; burmese: string; aliases: string[] }> = [];
      for (const item of rawTeams) {
        const name = String(item?.name ?? item?.english ?? item?.club ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
        const burmese = String(item?.burmese ?? item?.myanmar ?? item?.mm ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
        if (!name || name.length > 120 || !/[A-Za-z]/.test(name) || /^[=+\-@]/.test(name)) continue;
        if (!burmese || burmese.length > 120 || !/[\u1000-\u109F]/.test(burmese) || /^[=+\-@]/.test(burmese)) continue;
        const key = name.toLocaleLowerCase();
        if (englishKeys.has(key)) continue;
        englishKeys.add(key);
        const rawAliases = Array.isArray(item?.aliases)
          ? item.aliases
          : Array.isArray(item?.otherNames)
          ? item.otherNames
          : typeof item?.aliases === "string"
          ? item.aliases.split(/[;,]/)
          : [];
        const aliases: string[] = [];
        const seenAliases = new Set<string>([key, burmese.toLocaleLowerCase()]);
        for (const rawAlias of rawAliases) {
          const alias = String(rawAlias || "").normalize("NFC").replace(/\s+/g, " ").trim();
          const aliasKey = alias.toLocaleLowerCase();
          if (!alias || alias.length > 120 || /^[=+\-@]/.test(alias) || seenAliases.has(aliasKey)) continue;
          seenAliases.add(aliasKey);
          aliases.push(alias);
        }
        teams.push({ name, burmese, aliases });
      }
      if (!teams.length) {
        return res.status(502).json({ error: "AI မှ မှန်ကန်သော အသင်းစာရင်း မရရှိပါ။ လိဂ်အမည်ကို ထပ်မံစစ်ဆေးပြီး ကြိုးစားပါ။" });
      }
      return res.json({ league: leagueName, season: seasonName, teams });
    } catch (err: any) {
      console.error("Team-list generation error:", err);
      try {
        const apiError = toApiError(err);
        return res.status(apiError.status).json({ error: apiError.message });
      } catch (innerErr: any) {
        return res.status(500).json({ error: innerErr?.message || "AI စာရင်းထုတ်ရာတွင် အမှားဖြစ်ပွားသည်။" });
      }
    }
  });

  // Resolve missing scanned clubs (league + Burmese/English label) into curated
  // Eng/MM entries so the user can review and batch-save them straight into the
  // registry from the Scan Result panel. Uses the same rate limiter and
  // provider fallback chain as /api/generate-team-names. Nothing is saved here.
  app.post("/api/resolve-missing-teams", teamGenerationLimiter, async (req, res) => {
    try {
      const {
        items: rawItems,
        liveHints: rawLiveHints,
        customApiKey,
        apiProvider = "gemini",
      } = req.body as {
        items?: Array<{ league?: string; teamName?: string }>;
        liveHints?: Array<{ league?: string; country?: string; teams?: string[] }>;
        customApiKey?: string;
        apiProvider?: ApiProvider;
      };

      if (apiProvider !== "gemini" && apiProvider !== "openrouter") {
        return res.status(400).json({ error: "AI ဝန်ဆောင်မှု ရွေးချယ်မှု မမှန်ပါ။" });
      }
      if (!Array.isArray(rawItems) || rawItems.length === 0) {
        return res.status(400).json({ error: "စစ်ဆေးရန် အသင်းနာမည် မပါဝင်ပါ။" });
      }

      const cleanText = (value: unknown, maxLen = 120): string =>
        String(value ?? "").normalize("NFC").replace(/\s+/g, " ").trim().slice(0, maxLen);

      const seenInput = new Set<string>();
      const items: Array<{ league: string; teamName: string }> = [];
      for (const rawItem of rawItems) {
        const teamName = cleanText(rawItem?.teamName, 120);
        const league = cleanText(rawItem?.league, 120);
        if (!teamName || /^[=+\-@]/.test(teamName)) continue;
        if (league && /^[=+\-@]/.test(league)) continue;
        const key = `${league.toLocaleLowerCase()}\u0000${teamName.toLocaleLowerCase()}`;
        if (seenInput.has(key)) continue;
        seenInput.add(key);
        items.push({ league, teamName });
        if (items.length >= 80) break;
      }

      if (items.length === 0) {
        return res.status(400).json({ error: "မှန်ကန်သော အသင်းနာမည် မတွေ့ပါ။" });
      }

      // Optional compact list of today's live competitions & clubs so the AI
      // returns exact English spellings that match the live feed immediately.
      const liveHints: Array<{ league: string; teams: string[] }> = [];
      if (Array.isArray(rawLiveHints)) {
        for (const hint of rawLiveHints.slice(0, 60)) {
          const hintLeague = cleanText(
            [hint?.country, hint?.league].filter(Boolean).join(" "),
            120
          );
          if (!hintLeague || /^[=+\-@]/.test(hintLeague)) continue;
          const hintTeams = Array.isArray(hint?.teams)
            ? hint.teams
                .map((t) => cleanText(t, 80))
                .filter((t) => Boolean(t) && !/^[=+\-@]/.test(t))
                .slice(0, 40)
            : [];
          if (hintTeams.length > 0) {
            liveHints.push({ league: hintLeague, teams: hintTeams });
          }
        }
      }

      const itemsJson = JSON.stringify(items);
      const hintsSection = liveHints.length > 0
        ? `\nToday's live feed competitions & club names (if a scanned club plays in one of these, use the EXACT English club name and league spelling from this list):\n${JSON.stringify(liveHints)}\n`
        : "";

      const prompt = `Resolve each missing football club below (taken from a Myanmar football odds sheet / ကြေးစာရွက်) into clean Burmese and English registry entries.

Missing entries (each has the sheet's "league" label if known and "teamName"):
${itemsJson}
${hintsSection}
Rules:
1. Return one entry for EVERY input item in the same order, keeping "sourceLeague" and "sourceName" EXACTLY equal to the input's "league" and "teamName".
2. "league": Clean standard English format "Country Competition" (e.g. "England Premier League", "Spain La Liga", "Germany Bundesliga 2", "AFC Champions League"). Never confuse a lower division or cup with a top division. If a matching competition appears in Today's live feed list above, prefer that exact league name.
3. "burmese": Primary Burmese-script name commonly printed on Myanmar odds sheets (must use Myanmar script, e.g. "ဘရိုက်တန်", "အာဆင်နယ်"). If the input "teamName" is already good Burmese script, keep it; if it is English or noisy OCR, provide the standard Burmese name.
4. "name": Standard English club name (ASCII/Latin). If the club appears in Today's live feed list above, copy that EXACT English spelling.
5. "aliases": Array of helpful alternate spellings/abbreviations in BOTH English and Burmese (e.g. official short/full English names, common Burmese variants). Always include the original "sourceName" if it differs from "burmese". Do not duplicate "burmese" or "name" inside "aliases".
6. Do not invent fake clubs. If uncertain about a club's league, keep the cleaned sheet league label as "league" and provide your best real-club identification.

Return JSON only with this exact shape:
{"teams":[{"sourceLeague":"...","sourceName":"...","league":"England Premier League","burmese":"ဘရိုက်တန်","name":"Brighton & Hove Albion","aliases":["Brighton","ဘရိုက်တန်အယ်လ်ဘီယွန်"]}]}`;

      let raw = "";
      if (apiProvider === "openrouter") {
        const connections = resolveOpenRouterConnections(req.body);
        if (connections.length === 0) {
          return res.status(400).json({ error: "OpenRouter API Key မရှိသေးပါ။ ဆက်တင်များထဲတွင် ထည့်ပါ။" });
        }
        raw = await callOpenRouter(
          connections,
          [
            { role: "system", content: "Return only valid JSON matching the requested schema. Do not use markdown fences." },
            { role: "user", content: prompt },
          ],
          "low",
          { timeoutMs: 25_000, totalBudgetMs: 48_000, maxTokens: 8192 }
        );
      } else {
        const geminiKeys = resolveGeminiKeys(customApiKey);
        if (geminiKeys.length === 0) {
          return res.status(400).json({ error: "Gemini API Key မရှိသေးပါ။ ဆက်တင်များထဲတွင် ထည့်ပါ။" });
        }
        const response = await callGeminiWithKeys(
          geminiKeys,
          {
            contents: { parts: [{ text: prompt }] },
            config: {
              responseMimeType: "application/json",
              maxOutputTokens: 12288,
              systemInstruction: "You resolve football club names from Myanmar odds sheets into standardized English and Burmese registry entries. Return valid JSON only; the user will review every entry before saving.",
            },
          },
          {
            models: getTeamNameModelChain(),
            thinkingLevel: "minimal",
            maxRetries: 1,
            timeoutMs: 25_000,
            totalBudgetMs: 48_000,
            hedgeMs: Math.min(Number(process.env.SCAN_MODEL_FAILOVER_MS || 4500), 4_500),
          }
        );
        raw = response.text || "";
        if (!raw.trim()) {
          const partsText = Array.isArray((response as any).candidates?.[0]?.content?.parts)
            ? (response as any).candidates[0].content.parts.map((p: any) => p?.text || "").join("")
            : "";
          const fallback = (response as any).text || partsText || (response as any).parsed || (response as any).output_text;
          raw = typeof fallback === "string" ? fallback : fallback ? JSON.stringify(fallback) : "";
        }
      }

      const normalizedRaw = String(raw || "")
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```\s*$/, "")
        .trim();
      if (!normalizedRaw) {
        return res.status(502).json({ error: "AI မှ အသင်းစာရင်း အလွတ် ပြန်လာပါသည်။ ထပ်မံကြိုးစားပါ။" });
      }

      let parsed: any;
      try {
        parsed = parseJsonStrict(normalizedRaw, "missing teams");
      } catch {
        return res.status(502).json({ error: "AI မှ စာရင်းကို ဖတ်ရှုနိုင်သော ပုံစံဖြင့် မရရှိပါ။ ထပ်မံကြိုးစားပါ။" });
      }

      const rawTeams: any[] | null = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.teams)
        ? parsed.teams
        : Array.isArray(parsed?.results)
        ? parsed.results
        : Array.isArray(parsed?.data)
        ? parsed.data
        : null;

      if (!Array.isArray(rawTeams) || rawTeams.length === 0) {
        return res.status(502).json({ error: "AI မှ မရှိသေးသော အသင်းများအတွက် အချက်အလက် မပြန်ပေးနိုင်ပါ။ ထပ်မံကြိုးစားပါ။" });
      }

      const resolved: Array<{
        sourceLeague: string;
        sourceName: string;
        league: string;
        burmese: string;
        name: string;
        aliases: string[];
      }> = [];
      const seenOut = new Set<string>();

      for (let i = 0; i < rawTeams.length && resolved.length < 80; i++) {
        const entry = rawTeams[i];
        const fallbackItem = items[i];
        const sourceName = cleanText(entry?.sourceName ?? fallbackItem?.teamName, 120);
        const sourceLeague = cleanText(entry?.sourceLeague ?? fallbackItem?.league, 120);
        const league = cleanText(entry?.league ?? sourceLeague, 120);
        const burmese = cleanText(entry?.burmese ?? entry?.myanmar ?? entry?.mm ?? sourceName, 120);
        const name = cleanText(entry?.name ?? entry?.english ?? entry?.club, 120);

        if (!burmese || /^[=+\-@]/.test(burmese)) continue;
        if (league && /^[=+\-@]/.test(league)) continue;
        if (name && /^[=+\-@]/.test(name)) continue;

        const outKey = `${(sourceLeague || league).toLocaleLowerCase()}\u0000${(sourceName || burmese).toLocaleLowerCase()}`;
        if (seenOut.has(outKey)) continue;
        seenOut.add(outKey);

        const rawAliases = Array.isArray(entry?.aliases)
          ? entry.aliases
          : typeof entry?.aliases === "string"
          ? entry.aliases.split(/[;,]/)
          : [];
        const seenAliases = new Set<string>([burmese.toLocaleLowerCase()]);
        const aliases: string[] = [];
        for (const candidate of [name, sourceName, ...rawAliases]) {
          const alias = cleanText(candidate, 120);
          const aliasKey = alias.toLocaleLowerCase();
          if (!alias || /^[=+\-@]/.test(alias) || seenAliases.has(aliasKey)) continue;
          seenAliases.add(aliasKey);
          aliases.push(alias);
          if (aliases.length >= 12) break;
        }

        resolved.push({
          sourceLeague,
          sourceName,
          league,
          burmese,
          name,
          aliases,
        });
      }

      if (resolved.length === 0) {
        return res.status(502).json({ error: "AI မှ မှန်ကန်သော အသင်းအချက်အလက် မရရှိပါ။ ထပ်မံကြိုးစားပါ။" });
      }

      return res.json({ teams: resolved });
    } catch (err: any) {
      console.error("Missing-teams resolve error:", err);
      try {
        const apiError = toApiError(err);
        return res.status(apiError.status).json({ error: apiError.message });
      } catch (innerErr: any) {
        return res.status(500).json({ error: innerErr?.message || "မရှိသေးသော အသင်းများကို ရှာဖွေရာတွင် အမှားဖြစ်ပွားသည်။" });
      }
    }
  });

  // Approval policy, chosen with TEAM_SHEETS_WRITE_TOKEN:
  //  - "auto": only this app writes to the sheet. The server already checked
  //    every name, so no key is asked for — the user still reviews the list and
  //    presses save. The sheet owner's unlock (TEAM_SHEETS_ALLOW_OPEN) still
  //    guards the public Web App URL. The rate limiter above keeps a runaway
  //    loop from appending hundreds of rows.
  //  - anything else, including "open" when Apps Script has already declared
  //    that same literal as its token, is the private write token. It is
  //    compared here and forwarded to Apps Script; the browser never sees it.
  // The one exception is an Apps Script unlock ("u1.…"), which the browser may
  // redeem instead — that path needs TEAM_SHEETS_ALLOW_OPEN on the sheet.
  app.post("/api/save-team-names", teamSheetWriteLimiter, asyncRoute(async (req, res) => {
    const serverWebAppUrl = String(process.env.TEAM_SHEETS_WEB_APP_URL || "").trim();
    const clientWebAppUrl = String(req.body?.webAppUrl || "").trim();
    const webAppUrl = serverWebAppUrl || clientWebAppUrl;
    const configuredToken = String(process.env.TEAM_SHEETS_WRITE_TOKEN || "").trim();
    const autoMode = configuredToken === "auto";
    if (!webAppUrl) {
      return res.status(503).json({
        error: "Google Sheet ချိတ်ဆက်မှုကို ဆာဗာတွင် မသတ်မှတ်ရသေးပါ။ Apps Script Web App လိပ်စာ (https://script.google.com/macros/s/.../exec) ကို အတည်ပြုကွက်ထဲတွင် ထည့်ပါ။",
      });
    }

    const unlockToken = String(req.body?.unlockToken || "").trim();
    const explicit = String(req.body?.approvalToken || "").trim();
    const requestedOpen = req.body?.saveMode === "open" || req.body?.mode === "open";
    // A signed unlock is only meaningful on a sheet that allows key-less saves.
    const redeemUnlock = !autoMode && /^u1\./.test(unlockToken);
    if (configuredToken && !autoMode && !redeemUnlock) {
      // An explicit key beats the server's own, so a rotated token still works
      // without a restart. An empty key means "use the server's".
      if (explicit && !secretEqual(configuredToken, explicit)) {
        return res.status(401).json({ error: "အတည်ပြုသော့ မမှန်ပါ။" });
      }
    }
    const outgoingToken = configuredToken || explicit;
    const directOpen = !autoMode && requestedOpen && (!configuredToken || configuredToken === "open");
    if (!redeemUnlock && !outgoingToken && !directOpen) {
      return res.status(400).json({ error: "အတည်ပြုသော့ (TEAM_SHEETS_WRITE_TOKEN) ထည့်ပါ — သို့မဟုတ် “သော့မပါဘဲ သိမ်းမည်” ကို ရွေးပါ။" });
    }

    const league = String(req.body?.league || "").normalize("NFC").replace(/\s+/g, " ").trim();
    const rawTeams = req.body?.teams;
    if (!league || league.length > 120 || /^[=+\-@]/.test(league) || !Array.isArray(rawTeams) || rawTeams.length < 1 || rawTeams.length > 200) {
      return res.status(400).json({ error: "လိဂ်အမည် သို့မဟုတ် အသင်းစာရင်း မမှန်ပါ။" });
    }
    const seen = new Set<string>();
    const seenAliases = new Map<string, string>();
    const teams: Array<{ name: string; burmese: string; aliases: string[] }> = [];
    const normalizedTeams: Array<{ name: string; burmese: string; key: string }> = [];
    for (const [index, item] of rawTeams.entries()) {
      const name = String(item?.name || "").normalize("NFC").replace(/\s+/g, " ").trim();
      const burmese = String(item?.burmese || "").normalize("NFC").replace(/\s+/g, " ").trim();
      const key = name.toLocaleLowerCase();
      if (!name || name.length > 120 || !/[A-Za-z]/.test(name) || /^[=+\-@]/.test(name) || !burmese || burmese.length > 120 || !/[\u1000-\u109F]/.test(burmese) || /^[=+\-@]/.test(burmese) || seen.has(key)) {
        return res.status(400).json({ error: `အတည်ပြုသိမ်းမည့် စာရင်းရှိ အချက်အလက် နံပါတ် ${index + 1} မမှန်ပါ။` });
      }
      seen.add(key);
      const aliasKey = burmese.toLocaleLowerCase();
      if (seenAliases.has(aliasKey)) {
        return res.status(400).json({ error: `ထပ်နေသော မြန်မာအမည် ပါရှိသည် — ${burmese}` });
      }
      seenAliases.set(aliasKey, key);
      normalizedTeams.push({ name, burmese, key });
    }
    for (const [aliasKey, ownerKey] of seenAliases) {
      if (seen.has(aliasKey) && aliasKey !== ownerKey) {
        return res.status(400).json({ error: "မြန်မာအမည်တစ်ခုသည် အခြားအသင်း၏ အင်္ဂလိပ်အမည်နှင့် တူနေသည်။" });
      }
    }
    // Extra names share the same alias namespace. One alias must never point
    // at two clubs, otherwise matching a scanned sheet would become ambiguous.
    for (const [index, item] of rawTeams.entries()) {
      const base = normalizedTeams[index];
      const rawAliases = Array.isArray(item?.aliases)
        ? item.aliases
        : typeof item?.aliases === "string"
        ? item.aliases.split(";")
        : [];
      const aliases: string[] = [];
      const ownKeys = new Set<string>([base.key, base.burmese.toLocaleLowerCase()]);
      for (const rawAlias of rawAliases) {
        const alias = String(rawAlias || "").normalize("NFC").replace(/\s+/g, " ").trim();
        const aliasKey = alias.toLocaleLowerCase();
        if (!alias || alias.length > 120 || /^[=+\-@]/.test(alias)) {
          return res.status(400).json({ error: `အသင်း ${index + 1} ၏ အခြားအမည် မမှန်ပါ။` });
        }
        if (ownKeys.has(aliasKey)) continue;
        const owner = seenAliases.get(aliasKey) || (seen.has(aliasKey) ? aliasKey : "");
        if (owner && owner !== base.key) {
          return res.status(400).json({ error: `အခြားအမည် ${alias} သည် အခြားအသင်းတစ်သင်းနှင့် တူနေသည်။` });
        }
        if (ownKeys.has(aliasKey)) continue;
        ownKeys.add(aliasKey);
        seenAliases.set(aliasKey, base.key);
        aliases.push(alias);
      }
      teams.push({ name: base.name, burmese: base.burmese, aliases });
    }

    let endpoint: URL;
    try {
      endpoint = new URL(webAppUrl);
    } catch {
      return res.status(503).json({ error: "Google Sheet ချိတ်ဆက်လိပ်စာ မမှန်ပါ။" });
    }
    // Local loopback is allowed only for a local `npm run dev` rehearsal; a
    // misconfigured deployment must not be able to POST a stranger payload.
    const loopback = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(endpoint.hostname);
    const isDevEndpoint = process.env.NODE_ENV !== "production" && loopback;
    if (endpoint.hostname === "docs.google.com" && endpoint.pathname.includes("/spreadsheets/")) {
      return res.status(400).json({
        error: "Google Sheet ဖွင့်ကြည့်သည့် လိပ်စာ (docs.google.com) ဖြင့် တိုက်ရိုက်ရေးမရပါ။ Sheet ထဲက Extensions → Apps Script → Deploy → Web app မှ ရသော https://script.google.com/macros/s/.../exec လိပ်စာကို ထည့်ပါ။",
      });
    }
    if (!isDevEndpoint && (endpoint.protocol !== "https:" || endpoint.hostname !== "script.google.com" || !endpoint.pathname.startsWith("/macros/s/"))) {
      return res.status(503).json({ error: "Apps Script Web App လိပ်စာ (https://script.google.com/macros/s/.../exec) ကို မှန်ကန်စွာ ထည့်ပါ။" });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    // Apps Script answers with a 302 to script.googleusercontent.com and the
    // JSON only arrives after following it; `fetch` mirrors the browser here.
    const endpointIsLoopback = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(endpoint.hostname);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(
          redeemUnlock
            ? { action: "save", mode: "open", unlock: unlockToken, league, teams }
            : directOpen
            ? { action: "save", mode: "open", league, teams }
            : { action: "save", token: outgoingToken, league, teams }
        ),
        redirect: endpointIsLoopback ? "manual" : "follow",
        signal: controller.signal,
      });
      const raw = await response.text();
      let result: any = {};
      try { result = raw ? JSON.parse(raw) : {}; } catch { /* handled below */ }
      if (!response.ok || result?.ok !== true) {
        // A Web App deployed with the wrong access setting answers with a
        // Google sign-in HTML page, not JSON. "HTTP 200" would be baffling.
        const looksLikeHtml = /^\s*</.test(raw);
        const message = looksLikeHtml
          ? "Apps Script မှ JSON မဟုတ်ဘဲ ဝက်ဘ်စာမျက်နှာ ပြန်လာသည်။ Web App ကို “Anyone” ဖြင့် deploy ထားကြောင်း စစ်ပါ။"
          : String(result?.error || `Google Sheet က HTTP ${response.status} ပြန်ပေးသည်။`);
        const isUnauthorizedOpen = (directOpen || redeemUnlock) && /unauthorized/i.test(message);
        const hint = result?.needsKey
          ? " Apps Script ထဲက TEAM_SHEETS_WRITE_TOKEN ကို “သော့နှင့်” နေရာမှာ တစ်ကြိမ် ထည့်သိမ်းပါ — သို့မဟုတ် Code.gs ကို အပ်ဒိတ်လုပ်ပြီး TEAM_SHEETS_ALLOW_OPEN = true ဖြင့် Deploy အသစ်တင်ပါ။"
          : isUnauthorizedOpen
          ? " Apps Script → Script Properties ထဲတွင် TEAM_SHEETS_ALLOW_OPEN = true ထည့်၍ New deployment ပြန်လုပ်ပါ — သို့မဟုတ် “သော့နှင့်” ကို ရွေးပြီး TEAM_SHEETS_WRITE_TOKEN ထည့်ပါ။"
          : "";
        return res.status(502).json({ error: (message + hint).slice(0, 400) });
      }
      return res.json({
        ok: true,
        mode: redeemUnlock || directOpen ? "open" : autoMode ? "auto" : "key",
        ...(typeof result.unlockToken === "string" && result.unlockToken ? { unlockToken: result.unlockToken } : {}),
        addedTeams: Number(result.addedTeams) || 0,
        addedAliases: Number(result.addedAliases) || 0,
      });
    } catch (err: any) {
      console.error("Google Sheet write error:", err);
      return res.status(502).json({ error: err?.name === "AbortError" ? "Google Sheet သို့ ချိတ်ဆက်ချိန် ကုန်သွားသည်။" : "Google Sheet သို့ သိမ်းမရပါ။ Apps Script ချိတ်ဆက်မှုကို စစ်ဆေးပါ။" });
    } finally {
      clearTimeout(timeout);
    }
  }));

  // API endpoint to verify an API key / endpoint without spending a generation request
  app.post("/api/test-connection", testLimiter, async (req, res) => {
    try {
      const { apiProvider = "gemini", customApiKey } = req.body as {
        apiProvider?: ApiProvider;
        customApiKey?: string;
      };

      if (apiProvider === "openrouter") {
        const connections = resolveOpenRouterConnections(req.body);
        if (connections.length === 0) {
          return res.status(400).json({
            error: "OpenRouter API Key မရှိသေးပါ။ Key ထည့်ပါ (သို့မဟုတ် .env တွင် OPENROUTER_API_KEYS ထည့်ပါ)။",
          });
        }

        const results = await Promise.all(
          connections.map(async (connection, index) => {
            const parsed = new URL(connection.endpoint);
            const isOpenRouterHost = /(^|\.)openrouter\.ai$/i.test(parsed.hostname);
            const testUrl = isOpenRouterHost
              ? `${parsed.origin}/api/v1/key`
              : connection.endpoint.replace(/\/chat\/completions\/?$/, "/models");
            try {
              await assertSafeEndpoint(testUrl);
              const probe = await fetch(testUrl, {
                headers: { Authorization: `Bearer ${connection.key}` },
                signal: AbortSignal.timeout(15_000),
              });
              const data: any = await probe.json().catch(() => ({}));
              if (!probe.ok) {
                return {
                  index: index + 1,
                  ok: false,
                  status: probe.status,
                  model: connection.model,
                  message: String(data?.error?.message || `HTTP ${probe.status}`).slice(0, 160),
                };
              }
              return {
                index: index + 1,
                ok: true,
                status: probe.status,
                model: connection.model,
                message: "valid",
              };
            } catch (err: any) {
              return {
                index: index + 1,
                ok: false,
                status: 0,
                model: connection.model,
                message: String(err?.name === "TimeoutError" ? "timed out" : err?.message || err).slice(0, 160),
              };
            }
          })
        );

        const valid = results.filter((result) => result.ok);
        if (valid.length === 0) {
          const reasons = results
            .map((result) => `#${result.index} (${result.model}): ${result.message}`)
            .join(" | ")
            .slice(0, 400);
          return res.status(400).json({
            error: `OpenRouter connection အားလုံး မအလုပ်လုပ်ပါ — ${reasons}`,
            keys: results,
          });
        }

        return res.json({
          ok: true,
          provider: "openrouter",
          message:
            valid.length === results.length
              ? `Connection ${results.length}/${results.length} valid — endpoint reachable.`
              : `Connection ${valid.length}/${results.length} valid — failed keys will be skipped automatically.`,
          model: connections[0].model,
          keys: results,
        });
      }

      const geminiKeys = resolveGeminiKeys(customApiKey);
      if (geminiKeys.length === 0) {
        return res.status(400).json({
          error: "Gemini API Key မရှိသေးပါ။ Key ထည့်ပါ (သို့မဟုတ် .env / .env.local တွင် GEMINI_API_KEY ထည့်ပါ)။",
        });
      }

      const probeGeminiKey = async (key: string) => {
        let probe: Response | null = null;
        let probeFailure: any = null;
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            probe = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=100", {
              headers: { "x-goog-api-key": key },
              signal: AbortSignal.timeout(20_000),
            });
            probeFailure = null;
            break;
          } catch (probeErr: any) {
            probeFailure = probeErr;
            if (!isNetworkFailure(probeErr) || attempt === 2) break;
            await new Promise((resolve) => setTimeout(resolve, 800));
          }
        }
        if (!probe) {
          return { ok: false, networkFailure: probeFailure, status: 502, error: describeFetchFailure(probeFailure, "Gemini"), availableModels: [] as string[] };
        }
        const rawBody = await probe.text().catch(() => "");
        let data: any = {};
        try {
          data = rawBody ? JSON.parse(rawBody) : {};
        } catch {
          data = {};
        }
        if (!probe.ok && /user location is not supported/i.test(data?.error?.message || "")) {
          return { ok: false, status: 400, error: String(data.error.message), availableModels: [] as string[] };
        }
        if (!probe.ok) {
          const googleStatus = data?.error?.status ? ` ${data.error.status}` : "";
          const snippet = !data?.error ? rawBody.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 200) : "";
          const detail = data?.error?.message || snippet || "no details returned";
          return { ok: false, status: 400, error: `Gemini rejected the key (HTTP ${probe.status}${googleStatus}): ${detail}`, availableModels: [] as string[] };
        }
        const availableModels: string[] = Array.isArray(data.models)
          ? data.models.map((m: any) => String(m?.name || "").replace(/^models\//, ""))
          : [];
        return { ok: true, status: 200, error: "", availableModels };
      };

      const keyResults = await Promise.all(geminiKeys.map(probeGeminiKey));
      const validResult = keyResults.find((r) => r.ok);
      if (!validResult) {
        const first = keyResults[0];
        return res.status(first.status === 502 ? 502 : 400).json({ error: first.error });
      }
      const validCount = keyResults.filter((r) => r.ok).length;
      const availableModels = validResult.availableModels;
      return res.json({
        ok: true,
        provider: "gemini",
        message:
          keyResults.length > 1
            ? `Gemini API key ${validCount}/${keyResults.length} valid.`
            : "Gemini API key is valid.",
        defaultModelAvailable: resolveGeminiModels().some((m) => availableModels.includes(m)),
        availableModels: resolveGeminiModels().map((m) => ({ model: m, available: availableModels.includes(m) })),
      });
    } catch (err: any) {
      console.error("Connection test error:", err);
      try {
        const apiError = toApiError(err);
        return res.status(apiError.status).json({ error: apiError.message });
      } catch (innerErr: any) {
        return res.status(500).json({ error: innerErr?.message || err?.message || "Internal server error during connection test." });
      }
    }
  });

  // Lists the models the OpenRouter / OpenAI-compatible endpoint offers, so Settings can offer a dropdown.
  app.post("/api/list-models", testLimiter, async (req, res) => {
    try {
      const { customApiKey, openRouterEndpoint } = req.body as { customApiKey?: string; openRouterEndpoint?: string };
      const keys = resolveOpenRouterKeys(customApiKey);
      if (keys.length === 0) {
        return res.status(400).json({
          error: "OpenRouter API Key မရှိသေးပါ။ Key ထည့်ပါ (သို့မဟုတ် .env တွင် OPENROUTER_API_KEYS ထည့်ပါ)။",
        });
      }

      const endpoint = resolveOpenRouterEndpoint(openRouterEndpoint);
      const parsed = new URL(endpoint);
      const isOpenRouterHost = /(^|\.)openrouter\.ai$/i.test(parsed.hostname);
      const modelsUrl = isOpenRouterHost
        ? `${parsed.origin}/api/v1/models`
        : endpoint.replace(/\/chat\/completions\/?$/, "/models");

      await assertSafeEndpoint(modelsUrl);

      // Keys in the pool share the same model catalogue, so the first accepted
      // key is enough. Trying the rest keeps a stale/expired key from hiding it.
      let data: any = null;
      let lastMessage = "";
      let lastStatus = 0;
      for (const key of openRouterKeyPool.order(keys)) {
        const probe = await fetch(modelsUrl, {
          headers: { Authorization: `Bearer ${key}` },
          signal: AbortSignal.timeout(20_000),
        });
        const body: any = await probe.json().catch(() => ({}));
        if (probe.ok) {
          data = body;
          break;
        }
        lastStatus = probe.status;
        lastMessage = String(body?.error?.message || `Model list ဖတ်မရပါ (HTTP ${probe.status}).`).slice(0, 200);
        openRouterKeyPool.noteFailure(key, probe.status);
      }
      if (!data) {
        return res.status(400).json({
          error: lastMessage || `Model list ဖတ်မရပါ (HTTP ${lastStatus}).`,
        });
      }

      const models = (Array.isArray(data?.data) ? data.data : [])
        .map((m: any) => {
          const id = String(m?.id || "");
          const inputModalities = Array.isArray(m?.architecture?.input_modalities)
            ? m.architecture.input_modalities
            : null;
          const modalityStr = String(m?.architecture?.modality || "").toLowerCase();
          const vision = inputModalities
            ? inputModalities.includes("image")
            : modalityStr.includes("image->") || modalityStr.includes("+image")
            ? true
            : modelAcceptsImages(id);
          return {
            id,
            name: String(m?.name || id),
            vision,
          };
        })
        .filter((m: { id: string }) => m.id)
        .sort((a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id));

      return res.json({ models });
    } catch (err: any) {
      console.error("List models error:", err);
      try {
        const apiError = toApiError(err);
        return res.status(apiError.status).json({ error: apiError.message });
      } catch (innerErr: any) {
        return res.status(500).json({ error: innerErr?.message || err?.message || "Failed to list models." });
      }
    }
  });

  // API endpoint to scan individual sheet (Local or Online)
  app.post("/api/scan-sheet", scanLimiter, async (req, res) => {
    try {
      const {
        image,
        text,
        type,
        customApiKey,
        apiProvider = "gemini",
        scanMode,
        localScanEngine,
        teamOverrides,
        vocabulary,
      } = req.body as {
        image?: string | null;
        text?: string;
        type?: string;
        customApiKey?: string;
        apiProvider?: ApiProvider;
        scanMode?: string;
        localScanEngine?: string;
        teamOverrides?: unknown;
        vocabulary?: unknown;
      };
      const rawHints = (req.body as any)?.qualityHints;
      const qualityHints =
        rawHints && typeof rawHints === "object"
          ? {
              expectedRows: Number.isFinite(Number(rawHints.expectedRows))
                ? Math.max(0, Math.min(500, Math.round(Number(rawHints.expectedRows))))
                : undefined,
              rowPitchPx: Number.isFinite(Number(rawHints.rowPitchPx))
                ? Math.round(Number(rawHints.rowPitchPx))
                : undefined,
              blur: Number.isFinite(Number(rawHints.blur)) ? Math.round(Number(rawHints.blur)) : undefined,
              issues: Array.isArray(rawHints.issues)
                ? rawHints.issues.map((item: unknown) => String(item).slice(0, 40)).slice(0, 12)
                : [],
              upscaled: rawHints.upscaled === true,
              tiled: rawHints.tiled === true,
              tileCount: Number.isFinite(Number(rawHints.tileCount))
                ? Math.max(1, Math.min(12, Math.round(Number(rawHints.tileCount))))
                : undefined,
            }
          : null;
      const scanVocabulary = normalizeScanVocabulary(vocabulary);

      const scanStartedAt = Date.now();
      const mode = resolveScanMode(scanMode);
      const sheetType = type === "online" ? "online" : type === "local" ? "local" : null;
      if (!sheetType) {
        return res.status(400).json({ error: "Invalid sheet type. Must be 'local' or 'online'." });
      }
      const localEngine: LocalScanEngine =
        sheetType === "local" ? resolveLocalScanEngine(localScanEngine) : "legacy";

      const preset = SCAN_MODE_PRESETS[mode];
      const geminiThinkingLevel = preset.thinkingLevel;
      const openRouterEffort: "low" | "medium" | "high" =
        geminiThinkingLevel === "high" ? "high" : geminiThinkingLevel === "medium" ? "medium" : "low";

      if (!image && (!text || !text.trim())) {
        return res.status(400).json({ error: "Please provide image or text to scan." });
      }

      if (typeof image === "string" && image) {
        if (!/^data:image\/[a-z0-9.+-]+;base64,/i.test(image)) {
          return res.status(400).json({ error: "The image must be sent as a base64 data URL." });
        }
        if (image.length > 4_500_000) {
          return res.status(413).json({ error: "Image is too large. Please use a smaller screenshot." });
        }
      }
      if (typeof text === "string" && text.length > 20_000) {
        return res.status(400).json({ error: "Text notes are too long (limit: 20,000 characters)." });
      }

      const localPrompt = `You are an expert sports betting OCR parser specializing in traditional Burmese football odds sheets (ကြေးစာရွက်).
Thoroughly and meticulously parse EVERY single match visible in this printed LOCAL sheet.

THE COLUMN ORDER IS FIXED — read the sheet strictly left to right:
  G ↑ | Body 1 | Home team | (blank) | time | (blank) | Away team | Body 2 | G ↓

Each row is a single match. The two team cells sit either side of the time cell, and the
league header is printed over the time column. A row therefore reads:

  G ↑   | Body 1 | Home team    | time  | Away team   | Body 2 | G ↓
  3 -50 | 1 -70  | ↑အယ်ခမာ      | 12:15 | စတမ်းဂရုပ်   | 1 +50  | 3 +30
  3 +60 | = -60  | ↑မာဆေး       | 12:15 | ဆယ်တာဘိဂို   | = +40  | 3 -80
  3 -10 | 1 -50  | ဘီလီစတုန်း    | 12:15 | ပွဲလှ        | ↑1 +30 | 3 -10
        | 2 -60  | ဂျူဗင်တပ်     | 12:15 | ပဲလေ့        | ↑2 +40 |

FIELD RULES — these are absolute, there are no exceptions:
- league: Exact tournament/league name as printed (e.g. UEFA Europa League, UEFA Conference League,
  English Premier League). The league header sits in the TIME column above the first match of that
  league. Carry the last seen league name forward onto every following row until a new header
  appears. Never leave league empty on a row that follows a header.
- time: Match time (e.g. 12:15, 02:30, 10-12-2026 12:15 AM).
- homeTeam: Exact Home team name — the LEFT team cell (Burmese or English as written).
- awayTeam: Exact Away team name — the RIGHT team cell (Burmese or English as written).
- handicap: Body 1 — the LEFT Body column. It is ALWAYS the HOME team's Body price, on every row,
  whether or not the arrow is on the Home side. Both Body cells are printed for every match on this
  sheet, so read BOTH of them. Example values: "1 -70", "= -60", "2 -60", "= -", "1 =".
- awayOdds: Body 2 — the RIGHT Body column. It is ALWAYS the AWAY team's Body price, on every row,
  whether or not the arrow is on the Away side. Example values: "1 +50", "= +40", "2 +40", "= -".
- goalLine: The "G ↑" column — the FAR-LEFT column of the sheet. It is the GOAL OVER line
  (ဂိုးပေါ်). It does NOT depend on which team carries the arrow. Example values: "3 -50", "3 =",
  "2 -", "3 +30".
- goalDown: The "G ↓" column — the FAR-RIGHT column of the sheet. It is the GOAL UNDER line
  (ဂိုးအောက်). It does NOT depend on which team carries the arrow. Example values: "3 +30", "3 -",
  "2 +90".
- overOdds / underOdds: This sheet has NO separate Over/Under column — always return "".
- homeHasArrow: true when the HOME team (left team cell) carries the "↑", otherwise false.
- awayHasArrow: true when the AWAY team (right team cell) carries the "↑", otherwise false.
  If neither team carries "↑" (a true level-ball row such as "= -10" / "= -10"), both are false.
- prevHandicap / prevAwayOdds / prevGoalLine / prevGoalDown: ONLY for updated sheets (see below).

WHERE THE "↑" IS PRINTED — read this carefully, it moves from row to row:
- Arrow on the HOME (left) team: the "↑" is printed immediately BEFORE the home team name,
  e.g. "↑အယ်ခမာ". → homeHasArrow = true, awayHasArrow = false.
- Arrow on the AWAY (right) team: the "↑" is NOT before the team name. It is printed immediately
  BEFORE the Body 2 value, i.e. to the RIGHT of the away team name, e.g. "ပွဲလှ | ↑1 +30".
  → homeHasArrow = false, awayHasArrow = true.
- Never assume the arrow is always on one side: check every row individually.
- The arrow does NOT change which column a value belongs to. Body 1 is always Home, Body 2 is
  always Away, G ↑ is always the far-left goal line, G ↓ is always the far-right goal line.

BLANK CELLS — never invent a value:
- Some rows genuinely have NO G ↑ and NO G ↓ printed (the goal-line cells are empty for that
  match). When a cell is visually empty, return "" for it. Do NOT fill it with a number from a
  neighbouring row and do NOT guess.
- Never copy G ↑ into G ↓ or the other way round, and never copy a Body value across to the other
  Body column.
- Omitting a key is worse than returning "": EVERY row must contain all of these keys —
  league, time, homeTeam, awayTeam, handicap, goalLine, goalDown, awayOdds, homeHasArrow,
  awayHasArrow, prevHandicap, prevAwayOdds, prevGoalLine, prevGoalDown.

ZERO-WATER NOTATION — these are real values, never drop the trailing sign:
- "2 -" and "3 -" mean a whole-number line with zero water (the "0" is simply not printed).
  Return them exactly as "2 -" / "3 -". Do NOT shorten them to "2" / "3".
- "3 =" means a whole-number line with "=" water. Return "3 =". Do NOT strip the "=".
- "= -" means level ball with zero water. Return "= -". Keep BOTH characters.
- "1 =" means a one-goal line with "=" water. Return "1 =". Do NOT turn it into "1".
- Preserve every sign (+, -, =) and the spacing exactly as printed.

READING THE PRICE-UPDATE MARKUP (very important):
- A price written in RED was updated after ~5:30pm. The BLACK price struck through
  (~~strikethrough~~) next to it is the ORIGINAL price.
  Put the NEW (red) value in handicap/awayOdds/goalLine/goalDown and the OLD (struck-through)
  value in the matching prev* field.
- The strikethrough line is the reliable signal, not the ink colour: a crossed-out value is ALWAYS
  the OLD price even on a black-and-white photocopy or a blurry photo where red looks dark. Use
  colour only as a secondary hint.
- When a cell shows two prices with no visible strike (e.g. "2 +60 2 +80"), the LEFT value is the
  OLD price and the RIGHT value is the NEW one: current = right, prev* = left.
- A value with no strikethrough and no red colour did NOT change: leave the prev* field empty ("").
- Never mix up the two: red → current field, struck-through → prev* field.

SHEET STRUCTURE — do not lose rows or invent them:
- One sheet can hold many leagues and many matches (dozens of rows). Read every single row.
- The league header is printed in the TIME column, above the first match of that league.
- Skip the footer line at the very bottom of the sheet (a note such as
  "စာရွက်ထဲတွင်မပါသောပွဲများအလျော်အစားမလုပ်ပါ" and any trailing "( 6 )"). It is NOT a match row.
- Never add a match that is not printed on the sheet.

CRITICAL ACCURACY RULES:
- Never swap Home and Away teams or swap Body (Handicap) with Goal Line (G).
- Preserve signs (+, -, =) accurately.
- Read the row from LEFT to RIGHT and from RIGHT to LEFT separately: the far-right "G ↓" column is
  the narrowest column of the sheet and is easy to skip.
- Return ONLY valid JSON with key "scannedMatches".

LEAGUE HEADER READING — read the competition, not a near miss of it:
- A league header is printed in the TIME column. Copy the printed competition name in full.
- These four headers are printed on this sheet and are commonly misread. Read them exactly:
    "စပိန် လာလီဂါ"        (Spain La Liga — note လာလီဂါ, NOT "လီဂ" and NOT "လီဂါ" alone)
    "စပိန် လာလီဂါ - ၂"    (Spain La Liga 2 — the division is a separate printed number)
    "ဆွစ်ဇာလန် စူပါလိဂ်"   (Switzerland Super League — လိဂ်, NOT လီဂ်)
    "ဘယ်လ်ဂျီယမ်လိဂ်"     (Belgium Pro League — လိဂ်, NOT လစ်ဂ်)
- DO NOT SHORTEN A COMPETITION. Dropping "လာလီ" from "စပိန် လာလီဂါ" produces "စပိန် လီဂ - 2", which is
  a different competition as far as a reader is concerned. Keep every printed word.
- DO NOT CHANGE လိဂ် INTO လီဂ်. The Burmese word here ends in ဂ် (asat on ga): "လိဂ်". "လီဂ်"
  (long ii) is a misreading of the same glyphs and it will not match the sheet's own header.
- A trailing division number belongs to the league it is printed against, so "စပိန် လာလီဂါ - ၂"
  is the second division and never the first.

TEAM NAME READING — the four mistakes this sheet actually produces:
1. DO NOT INVENT A CLUB. If the glyphs are unfamiliar, copy what is printed. Do NOT replace them with
   a famous club that "fits the space". A printed name you cannot place is still the right answer.
2. DO NOT REPEAT ONE CLUB TWICE. Home and Away are two different cells; if you find yourself writing
   the same name in both, you misread one of them. Look again at both cells before writing the row.
3. DO NOT DROP THE DISCRIMINATING TAIL. "ဘရစ္စတိုး စီးတီး", "ကာဒစ်ဖ် စီးတီး", "ဟားလ်စီးတီး"
   keep the city and the club word together. Reading only "စီးတီး" (City) is not a team name.
4. KEEP THE SCRIPT. Burmese cells stay in Myanmar Unicode (U+1000–U+109F). English abbreviations
   printed in Latin letters ("QPR", "AC", "RB", "RAAL", "B", "RC") stay in Latin letters exactly as
   printed — do not transliterate them and do not expand them.
- Team cells carry no weekday, no date and no odds. If your reading of a team cell contains the day
  of the week, you have slipped a column.
- The league header names a competition, never a team. Do not leak a country word into a team cell.

SHORT-CODE READING — the short key is read FIRST and must be returned on EVERY row:
- A club's short key is the first consonant of up to three Burmese syllables:
  အာဆင်နယ် -> အဆန, ဘရင်းဖို့ဒ် -> ဘရဖ, ဝက်ဖို့ဒ် -> ဝဖ.
- BEFORE writing the full name, look at the team cell and fix the short key in your head from its
  leading consonants (2–3 consonants only — the simplest part of the word to see reliably).
- ALWAYS return homeShort and awayShort with that short key, read independently from the
  team cell (prefer the key printed in KNOWN VOCABULARY parentheses). Never leave them empty
  when the cell is readable.
- When a printed team cell is unclear, blurry, or its glyphs resemble another club
  (e.g. ဘရင်းဖို့ဒ် vs ဝက်ဖို့ဒ် — both end in ဖို့ဒ်), DO NOT guess the full name from its shape:
  read the short key (ဘရဖ vs ဝဖ) and trust it. Put that short key into homeShort/awayShort,
  and into homeTeam/awayTeam too if you cannot place the full spelling. The registry expands it.
- If the full name you were about to write has DIFFERENT leading consonants from the short key,
  the full name is the misread one — keep the short key and correct the full name to match it.
- When the printed name is clear, use the exact spelling from the KNOWN VOCABULARY list
  for homeTeam/awayTeam, and keep it consistent with the short key.

Worked examples (exact column order: G ↑ | Body 1 | Home | time | Away | Body 2 | G ↓):
  "3 -50 | 1 -70 | ↑အယ်ခမာ | 12:15 | စတမ်းဂရုပ် | 1 +50 | 3 +30"
    → homeTeam="အယ်ခမာ", awayTeam="စတမ်းဂရုပ်",
      goalLine="3 -50", handicap="1 -70", awayOdds="1 +50", goalDown="3 +30",
      homeHasArrow=true, awayHasArrow=false
  "3 +60 | = -60 | ↑မာဆေး | 12:15 | ဆယ်တာဘိဂို | = +40 | 3 -80"
    → goalLine="3 +60", handicap="= -60", awayOdds="= +40", goalDown="3 -80",
      homeHasArrow=true, awayHasArrow=false
  "3 -10 | 1 -50 | ဘီလီစတုန်း | 12:15 | ပွဲလှ | ↑1 +30 | 3 -10"
    → arrow on the AWAY team (printed before Body 2), so: homeTeam="ဘီလီစတုန်း",
      awayTeam="ပွဲလှ", goalLine="3 -10", handicap="1 -50", awayOdds="1 +30", goalDown="3 -10",
      homeHasArrow=false, awayHasArrow=true
  "| 2 -60 | ဂျူဗင်တပ် | 12:15 | ပဲလေ့ | ↑2 +40 |"
    → both goal cells are blank, so: goalLine="", goalDown="", handicap="2 -60",
      awayOdds="2 +40", homeHasArrow=false, awayHasArrow=true
  "= -10 | = -10 | အန်ဒါလက် | 12:15 | ဟော်ဖန်ဟိမ်း | = -10 | = -10"
    → no arrow on either side: homeHasArrow=false, awayHasArrow=false
  "3 = | = - | အီမိုနီးယား | 12:15 | ရင်းနစ် | 1 = | 3 -"
    → zero-water values kept intact: goalLine="3 =", handicap="= -", awayOdds="1 =", goalDown="3 -"`;

      /**
       * Online betting sites quote direct single prices (ဒဲ့ကြေး) for both Body
       * and Over/Under, laid out as two stacked lines per fixture. We store them
       * into the SAME 7-column table schema as Local:
       *   Home upper team → Body 1 (handicap) filled, Body 2 (awayOdds) = "", homeHasArrow = true
       *   Away upper team → Body 1 (handicap) = "", Body 2 (awayOdds) filled, awayHasArrow = true
       *   Over/Under line → G ↑ (goalLine) filled, G ↓ (goalDown) = ""
       */
      const onlinePrompt = `You are an expert sports betting OCR parser. Parse EVERY fixture visible in this ONLINE betting-site screenshot into the same 7-column table layout used for the Local sheet.

The online site lists each fixture as a PAIR of stacked lines inside a dark block:

  line 1 (teams):   [home team]        [home Body price?]        [away team]        [away Body price?]
  line 2 (goals):   Over               [Goal Over/Under price]   Under

HOW THE SITE SHOWS DIRECT ODDS (ဒဲ့ပေါက်ကြေး) & THE UPPER TEAM (အပေါ်အသင်း / ↑):
- Every fixture shows ONE direct Body price on Line 1, sitting immediately AFTER the upper team (အပေါ်အသင်း):
  1) Price printed BETWEEN the two teams (right after the LEFT / Home team):
     Example: "အင်တာမီလန်        2 +65        တိုရီနို        (blank)"
     → HOME team (အင်တာမီလန်) is the upper team (↑)!
     → homeHasArrow = true, awayHasArrow = false
     → handicap (Body 1) = "2 +65"
     → awayOdds (Body 2) = ""
  2) Price printed on the FAR RIGHT (right after the RIGHT / Away team):
     Example: "လာဇီယို        (blank)        ရိုးမား        = -65"
     → AWAY team (ရိုးမား) is the upper team (↑)!
     → homeHasArrow = false, awayHasArrow = true
     → handicap (Body 1) = ""
     → awayOdds (Body 2) = "= -65"   (KEEP the "=" sign verbatim! Do NOT strip "="!)
- Every fixture shows ONE direct Goal Over/Under price in the middle of Line 2 ("Over   [value]   Under"):
     Example: "Over        3 +10        Under"
     → goalLine (G ↑) = "3 +10"
     → goalDown (G ↓) = ""           (ALWAYS empty for online sheets!)
     → overOdds = "3 +10", underOdds = ""

Field mapping:
- league: Tournament title on its own grey banded header row (e.g. "Italy Serie A", "Spanish La Liga", "France Ligue 1", "English Premier League"). Applies to every fixture below it until the next league header row appears. Ignore star icons.
- A league title is copied whole. Never shorten it, never drop a word, and never rename an unfamiliar
  title to a competition you recognize. On the printed local sheet the same rule protects
  "စပိန် လာလီဂါ - ၂", "ဆွစ်ဇာလန် စူပါလိဂ်" and "ဘယ်လ်ဂျီယမ်လိဂ်" — including the လိဂ် ending, which
  must not become "လီဂ်".
- time: Clock ONLY, extracted from "ပွဲချိန် : DD-MM-YYYY H:MM PM" → return ONLY "6:00 PM", "7:30 PM", "8:30 PM". DROP "ပွဲချိန် :" and DROP the date.
- homeTeam: Exact LEFT team name (Burmese/English as written, e.g. "လာဇီယို", "အက်သလက်တီကို", "ဆန်းဒါးလန်း", "AFC ဘုန်းမောက်").
- awayTeam: Exact RIGHT team name (e.g. "ရိုးမား", "ဗလန်စီယာ", "နော်တင်ဟမ်ဖောရက်", "တိုရီနို").
- homeShort / awayShort: short OCR keys for the two clubs (first letter of each word, or the printed abbreviation like "MU"/"MC"/"QPR"). Always return a string; use "" only when the name is completely unreadable.
- handicap (Body 1): Filled ONLY when the Body price is printed BETWEEN Home and Away (Home is upper team). Otherwise "".
- awayOdds (Body 2): Filled ONLY when the Body price is printed on the FAR RIGHT after Away (Away is upper team). Keep "=" verbatim (e.g. "= -65", "= -30"). Otherwise "".
- homeHasArrow: true when Body 1 (handicap) has the price; false otherwise.
- awayHasArrow: true when Body 2 (awayOdds) has the price; false otherwise.
- goalLine (G ↑): The yellow number in the middle of the "Over ... Under" line (e.g. "3 +10", "3 +65", "2 -25", "2 -15", "3 +80", "3 -55").
- goalDown (G ↓): ALWAYS "" for online screenshots.
- overOdds: Same value as goalLine.
- underOdds: ALWAYS "".
- prevHandicap / prevAwayOdds / prevGoalLine / prevGoalDown: ALWAYS "".

WORKED EXAMPLES FROM REAL SCREENSHOTS:
1) Italy Serie A | ပွဲချိန် : 13-12-2026 6:00 PM
   Line 1: "လာဇီယို  |  (blank)  |  ရိုးမား  |  = -65"
   Line 2: "Over     |  3 +10    |  Under"
   → league="Italy Serie A", time="6:00 PM", homeTeam="လာဇီယို", awayTeam="ရိုးမား",
     handicap="", awayOdds="= -65", homeHasArrow=false, awayHasArrow=true,
     goalLine="3 +10", goalDown="", overOdds="3 +10", underOdds=""

2) Spanish La Liga | ပွဲချိန် : 13-12-2026 7:30 PM
   Line 1: "အက်သလက်တီကို  |  1 -55  |  ဗလန်စီယာ  |  (blank)"
   Line 2: "Over          |  3 +65  |  Under"
   → league="Spanish La Liga", time="7:30 PM", homeTeam="အက်သလက်တီကို", awayTeam="ဗလန်စီယာ",
     handicap="1 -55", awayOdds="", homeHasArrow=true, awayHasArrow=false,
     goalLine="3 +65", goalDown="", overOdds="3 +65", underOdds=""

3) English Premier League | ပွဲချိန် : 13-12-2026 8:30 PM
   Line 1: "ဆန်းဒါးလန်း  |  (blank)  |  နော်တင်ဟမ်ဖောရက်  |  = -65"
   Line 2: "Over        |  2 -15    |  Under"
   → league="English Premier League", time="8:30 PM", homeTeam="ဆန်းဒါးလန်း", awayTeam="နော်တင်ဟမ်ဖောရက်",
     handicap="", awayOdds="= -65", homeHasArrow=false, awayHasArrow=true,
     goalLine="2 -15", goalDown="", overOdds="2 -15", underOdds=""

4) Italy Serie A | ပွဲချိန် : 13-12-2026 8:30 PM
   Line 1: "အင်တာမီလန်  |  2 +65  |  တိုရီနို  |  (blank)"
   Line 2: "Over       |  3 -55  |  Under"
   → league="Italy Serie A", time="8:30 PM", homeTeam="အင်တာမီလန်", awayTeam="တိုရီနို",
     handicap="2 +65", awayOdds="", homeHasArrow=true, awayHasArrow=false,
     goalLine="3 -55", goalDown="", overOdds="3 -55", underOdds=""

EVERY ROW MUST CONTAIN ALL OF THESE KEYS: league, time, homeTeam, awayTeam, handicap, awayOdds, homeHasArrow, awayHasArrow,
goalLine, goalDown, overOdds, underOdds, prevHandicap, prevAwayOdds, prevGoalLine, prevGoalDown.

CRITICAL ACCURACY RULES:
- Never swap the left (Home) and right (Away) team names.
- Never put an Away far-right price (like "= -65") into Body 1 (handicap) — it MUST go into Body 2 (awayOdds) with awayHasArrow=true.
- Never put a Home middle price (like "2 +65") into Body 2 (awayOdds) — it MUST go into Body 1 (handicap) with homeHasArrow=true.
- Never strip "=" from "= -65" or "= -30". Preserve signs (=, +, -) and digits verbatim.
- Copy numbers verbatim: "3 +10" stays "3 +10", "3 +65" stays "3 +65", "2 -25" stays "2 -25". Never add, round, or recalculate any number.
- "Over" and "Under" are labels, NOT team names.
- Read EVERY fixture in the screenshot from top to bottom; do not skip any row.
- Return ONLY valid JSON with key "scannedMatches".`;

      // Load the registry once: its teams (plus the client's 555mix vocabulary)
      // form the closed vocabulary for the prompt and the post-OCR correction.
      const scanRegistryLoad = loadRegistry();
      const scanEffectiveRegistry =
        scanRegistryLoad.ok && scanRegistryLoad.registry
          ? buildEffectiveRegistry(scanRegistryLoad.registry, teamOverrides)
          : null;
      const scanCorrectionRegistry = scanEffectiveRegistry
        ? mergeVocabularyIntoRegistry(scanEffectiveRegistry.registry, scanVocabulary)
        : null;
      // Cross-check lists for short-code resolution: Team Names (base +
      // overrides), Local registry and 555mix names sent by the browser.
      const shortSourceNames = (source: "local" | "mix555"): string[] =>
        scanVocabulary
          .filter((entry) => (entry.source ?? "local") === source)
          .flatMap((entry) => [entry.name, entry.engName, ...(entry.aliases ?? [])].filter(Boolean));
      const shortCodeSources = {
        teamNames: scanEffectiveRegistry
          ? scanEffectiveRegistry.registry.leagues.flatMap((lg) =>
              lg.teams.flatMap((t) => [t.name, ...(t.aliases ?? [])])
            )
          : [],
        local: shortSourceNames("local"),
        mix555: shortSourceNames("mix555"),
      };
      const vocabularyPrompt = scanCorrectionRegistry
        ? buildVocabularyPrompt(scanCorrectionRegistry.leagues)
        : "";
      const anchoredVocabularyPrompt = scanCorrectionRegistry
        ? buildVocabularyPrompt(scanCorrectionRegistry.leagues, 6000, { includeShortCodes: false })
        : "";

      /**
       * Primary 5-step Time-Anchored reader for printed Local Burmese odds sheets
       * (ကြေးစာရွက် / ကြေးပြောင်း). Preserves the exact human reading order:
       *   1. Header/date/ကြေးပြောင်း recognition (skip column headers & footer).
       *   2. Centered league header tracking (carry forward, keep divisions).
       *   3. Time-column anchoring (read LEFT half & RIGHT half separately).
       *   4. Per-row ↑ arrow side, struck-through black old vs red new, X + ပိတ်,
       *      zero-water shorthand, Burmese time suffixes (5:30ညနေ), and blank cells.
       *   5. 20-point pair-spread self-check across Body1/Body2 and G↑/G↓.
       */
      const localAnchoredPrompt = `You are a precision OCR reader for traditional printed Burmese football odds sheets (ကြေးစာရွက် / ကြေးပြောင်း).
Read EVERY match strictly top-to-bottom using this EXACT 5-step method:

STEP 1 — HEADER & FOOTER:
- Read the date banner (e.g. "( 30.12.2026 ) ဗုဒ္ဓဟူးနေ့") and update mark ("ကြေးပြောင်း") only for context — do NOT output them as match rows.
- Skip the column header row ("G ↑ | Body | Home | Time | Away | Body | G ↓").
- Skip the footer line at the bottom (e.g. "( 6 )တစ်စုံ။ စာရွက်ထဲတွင်မပါသောပွဲများအလျော်အစားမလုပ်ပါ").

STEP 2 — LEAGUE HEADERS (centered in the Time column):
- Each competition banner sits centered inside the middle Time column and applies to EVERY row below it until the next league header.
- Copy the exact printed Burmese league name verbatim and keep any division number ("- 1", "- 2", "- ၂") and Latin letters ("UAE") verbatim.
- NEVER blend two league headers together (for example, keep "စကော့တလန် ပရီးမီးယားလိဂ်" intact — never mix in words from another competition). Keep "လိဂ်" (asat ga, NOT "လီဂ်").

STEP 3 — ANCHOR EVERY ROW ON THE CENTER TIME COLUMN:
- First locate the Time cell in the middle of the row (e.g. "2:00", "2:45", "12:30", "5:30ညနေ", "7:25", "10:15", "3:00am").
- KEEP Burmese meridiem suffixes exactly as printed (e.g. "5:30ညနေ" — NEVER drop "ညနေ" and NEVER skip the row because of it).
- With the Time cell anchored, read the two halves SEPARATELY so columns never slide:
  * LEFT half:  G ↑ (far-left) | Body 1 (home price) | [optional ↑] Home team
  * RIGHT half: Away team | [optional ↑] Body 2 (away price) | G ↓ (far-right)
- Body 1 is ALWAYS handicap (Home price). Body 2 is ALWAYS awayOdds (Away price).
- G ↑ is ALWAYS goalLine (far-left). G ↓ is ALWAYS goalDown (far-right).
- overOdds and underOdds are ALWAYS "".

STEP 4 — ARROW (↑), PRICE UPDATES, CLOSED LINES (ပိတ်), ZERO-WATER & BLANKS:
- Arrow ↑ (check EVERY row individually):
  * "↑" immediately left of Home team → homeHasArrow = true, awayHasArrow = false.
  * "↑" immediately left of Body 2 (to the right of Away team) → homeHasArrow = false, awayHasArrow = true.
  * If NEITHER side has "↑" printed → homeHasArrow = false, awayHasArrow = false.
  * The arrow NEVER changes which column a value belongs to.
- Updated price cells (ကြေးပြောင်း):
  * Struck-through BLACK value = OLD price → put in prevHandicap / prevAwayOdds / prevGoalLine / prevGoalDown.
  * RED value beside it = NEW price → put in handicap / awayOdds / goalLine / goalDown.
  * The strikethrough line is the primary signal even when ink colour looks dark.
  * Two prices side-by-side with no visible strike → LEFT = prev*, RIGHT = current.
  * Unchanged cell (single price, no strike) → put in current, leave prev* = "".
- Closed line ("X" mark + red "ပိတ်"):
  * Put "ပိတ်" in the current field (handicap / awayOdds / goalLine / goalDown).
  * Put the crossed-out old price underneath the X (e.g. "2 -80", "2 +60") in the matching prev* field if readable; otherwise "" (NEVER put "ပိတ်" in prev*).
- Zero-water shorthand — keep EVERY sign verbatim:
  * "= =", "= -", "1 =", "1 -", "2 =", "2 -", "3 =", "3 -", "4 -" are REAL values. NEVER drop "=", "-", or "+".
- Blank cells — NEVER copy from neighbouring rows:
  * If G ↑ or G ↓ is visually empty, return "".
- Team names & short keys:
  * Burmese stays Myanmar Unicode (U+1000–U+109F). Never emit Malayalam (e.g. റെඩ්), Tamil, Telugu, Kannada, Bengali, Sinhala, Khmer, Thai, Lao, Devanagari, CJK, Arabic, or Cyrillic characters.
  * Latin tokens printed on the sheet stay Latin ("Utd", "FC", "B", "A", "FAR", "FUS", "QPR", "AC", "RB").
  * Read every team name STRICTLY from what is printed on the sheet. NEVER replace an unfamiliar club (e.g. ဘူရီရမ်, ဒန်ဒီး Utd, ဝိုင်ဒက်, ဂျာဒီဒါ) with a more famous club from another league (e.g. ဘရန့်ဖို့ဒ်) or from REFERENCE LEAGUES & TEAMS.
  * Never repeat the same club for both Home and Away.
  * Fill homeShort and awayShort from the printed name's own leading consonants (or "" if unsure).

STEP 5 — 20-POINT PAIR SPREAD CROSS-CHECK (DO THIS BEFORE OUTPUTTING JSON):
- On Myanmar odds sheets, upper vs lower pairs sit on a 200-point-per-goal scale:
  upper = base * 200 - water   (so "1 -50" = 250, "1 +50" = 150, "= -60" = 60, "= +60" = -60)
  lower = base * 200 + water   (so "1 +30" = 230, "1 -70" = 130, "= +40" = 40, "= -40" = -40)
- A bare "base -" beside "base +80" (e.g. "2 -" vs "2 +80" or "4 +80" vs "4 -") is sheet shorthand for "base -100" (20-point spread).
- Almost every genuine pair is ~20 points apart (or 0 for "= =" / "= =").
- Example check: if you thought you read "1 +90" and "1 +90" (180 pts apart!), STOP and re-read the base symbol — the sheet actually reads "1 +90" and "= +90" (20 pts apart!).
- Do this check on BOTH (Body 1, Body 2) and (G ↑, G ↓) for every row before writing JSON. Skip the check only when a cell is blank or "ပိတ်".

WORKED EXAMPLES (exact format from real 30.12.2026 sheet):
1) Struck-through + red + away arrow:
   "~~3 =~~ 3 -10 | 1 -50 | ကိုဗင်ထရီ | 2:00 | ဘရင်းဖို့ဒ် | ↑1 +30 | ~~3 -20~~ 3 -10"
   → time="2:00", homeTeam="ကိုဗင်ထရီ", awayTeam="ဘရင်းဖို့ဒ်",
     goalLine="3 -10", prevGoalLine="3 =", handicap="1 -50", prevHandicap="",
     awayOdds="1 +30", prevAwayOdds="", goalDown="3 -10", prevGoalDown="3 -20",
     homeHasArrow=false, awayHasArrow=true
2) True NO-arrow row + "= =" old price + "4 -" zero-water:
   "~~3 -70~~ 4 +80 | ~~= -20~~ = -10 | A ဗီလာ | 2:45 | လီဗာပူး | ~~= =~~ = -10 | ~~3 +50~~ 4 -"
   → homeHasArrow=false, awayHasArrow=false, goalLine="4 +80", prevGoalLine="3 -70",
     handicap="= -10", prevHandicap="= -20", awayOdds="= -10", prevAwayOdds="= =",
     goalDown="4 -", prevGoalDown="3 +50"
3) Burmese meridiem suffix ("5:30ညနေ") + bare "2 -" shorthand:
   "~~3 +80~~ 2 - | ~~= +60~~ = +50 | ချင်းရိုင် | 5:30ညနေ | ပေါ့ FC | ↑~~= -80~~ = -70 | ~~3 -~~ 2 +80"
   → league="ထိုင်းလိဂ် - 1", time="5:30ညနေ", goalLine="2 -", prevGoalLine="3 +80",
     handicap="= +50", prevHandicap="= +60", awayOdds="= -70", prevAwayOdds="= -80",
     goalDown="2 +80", prevGoalDown="3 -", homeHasArrow=false, awayHasArrow=true
4) Closed line (X + red ပိတ်):
   "~~2 -80~~ ပိတ် | = +20 | ဝိုင်ဒက် | 12:30 | FAR | ↑= -40 | ~~2 +60~~ ပိတ်"
   → goalLine="ပိတ်", prevGoalLine="2 -80", goalDown="ပိတ်", prevGoalDown="2 +60",
     handicap="= +20", awayOdds="= -40", homeHasArrow=false, awayHasArrow=true
5) 20-point pair check:
   "~~2 -40~~ 2 = | ~~1 +40~~ 1 +90 | ↑ဘာကန်း | 2:30 | FUS | ~~1 -60~~ = +90 | ~~2 +20~~ 2 -20"
   → handicap="1 +90", awayOdds="= +90" (spread = 20 pts, NOT "1 +90" / "1 +90"!)

EVERY row MUST contain: league, time, homeTeam, awayTeam, homeShort, awayShort, handicap, awayOdds, goalLine, goalDown, overOdds, underOdds, homeHasArrow, awayHasArrow, prevHandicap, prevAwayOdds, prevGoalLine, prevGoalDown.
Return ONLY valid JSON with key "scannedMatches".`;

      /** Printed sheets and betting-screen screenshots share only the league,
       *  time and team names, so each layout gets its own instructions. */
      const basePrompt = sheetType === "online" ? onlinePrompt : localPrompt;
      const prompt = vocabularyPrompt ? `${basePrompt}\n\n${vocabularyPrompt}` : basePrompt;
      const anchoredPrompt = anchoredVocabularyPrompt
        ? `${localAnchoredPrompt}\n\n${anchoredVocabularyPrompt}`
        : localAnchoredPrompt;

      // Step 1 ("စာကူးသမား"): dedicated verbatim plain-text transcription with NO
      // JSON schema overhead so the model focuses purely on reading glyphs, digits,
      // arrows, and column positions accurately and quickly.
      const ocrLocalPrompt = `Copy EVERY line of text from this printed Burmese football odds sheet verbatim into plain text.
Do NOT output JSON, markdown fences, or explanations.
Skip top date banners like "( 12.12.2026 ) စနေနေ့" and column header rows like "G ↑ | Body | ... | Body | G ↓".
CRITICAL SCRIPT RULE: Every non-English character on this sheet is MYANMAR / BURMESE Unicode (U+1000–U+109F). NEVER output Khmer, Thai, Lao, or Devanagari characters.
CRITICAL ACCURACY RULE: Read ONLY the exact printed glyphs — do NOT guess or substitute a more famous club name (never swap an unfamiliar club name for Monaco, Bournemouth, Millwall, etc.).
Preserve exact Burmese spelling, English letters (e.g. "PSG", "QPR", "Utd", "RB လစ်ဇီ", "RAAL", "B", "RC"), digits, "=", "+", "-", "am/pm" (e.g. "3:00am"), and the "↑" arrow symbol.
Read strictly top to bottom, left to right. Use " | " between columns.
Put each league header on its own line starting with: [LEAGUE] <exact league name>
LEAGUE NAMES — copy the glyphs, do not repair them into something that looks tidier:
- A league header is printed in the time column. Copy every word of it.
- Never drop a word from a competition: "စပိန် လာလီဂါ" is not "စပိန် လီဂ", and "စပိန် လာလီဂါ - ၂"
  keeps both "လာလီဂါ" and the trailing "၂".
- "လိဂ်" (ending in asat ga) must not be copied as "လီဂ်" (long ii). They are different words.
- If you cannot place a league header, copy the unfamiliar glyphs as printed. Do not rename it to a
  competition you recognize.
Put each match on ONE line in this exact 7-column order (write (blank) if a cell such as G↑ or G↓ is empty):
G↑ | Body1 | HomeTeam | Time | AwayTeam | Body2 | G↓
DO NOT SKIP short two-symbol Body1 odds like "= -", "= =", "1 =", "2 -", "3 =", "4 -" right next to G↑ — never slide G↑ into Body1.
Check the narrow vertical arrow gap immediately left of EVERY HomeTeam AND immediately right of EVERY AwayTeam for "↑", and keep "↑" attached to whichever side it is printed on (e.g. "↑စတုဂတ်", "↑လီဗာပူး", "↑= -60", "↑1 +60").
Preserve zero-water values verbatim (e.g. "= =", "= -", "4 -", "3 -", "1 =", "3 =").
UPDATED PRICES — when a cell holds TWO prices:
- The sheet is updated after ~5:30pm by crossing out the old price and writing the new one beside it
  (the new price is printed in RED, the crossed-out one in BLACK).
- The crossing-out (strikethrough) is the reliable signal even in a blurry photo where the red ink
  looks dark/black. Two prices side by side with no visible strike: the LEFT one is old, the RIGHT
  one is new.
- Copy BOTH values in the order printed, wrapped as: ~~old price~~ new price
  For example a Body cell printed as a struck "2 +60" with a red "2 +80" beside it becomes:
  ~~2 +60~~ 2 +80
- Use the SAME wrapping inside G↑, Body1, Body2 and G↓ cells. Never merge the two into one number and
  never drop the crossed-out value.
- A cell with a single unchanged price is copied as-is, with no ~~ mark.
NAME CELLS — read them, do not reconstruct them:
- A team cell is one printed line. Copy every glyph of that line and nothing from a neighbouring column: no
  weekday, no date, no odds, no country name.
- If the same name comes out for the Home and the Away cell of one match, one of the two readings is wrong.
  Re-read both cells; a match always has two different clubs.
- Never substitute a better-known club for an unfamiliar printed name. Copy the unfamiliar glyphs.
- Latin abbreviations print as Latin ("QPR", "AC", "RB", "RAAL", "RC", "B") — keep them, do not translate.
Copy every match row from top to bottom. Do not skip any row or recalculate any number.`;

      const ocrOnlinePrompt = `Copy EVERY fixture from this betting-screen screenshot verbatim into plain text.
Do NOT output JSON, markdown fences, or explanations.
Preserve exact Burmese spelling, English letters, digits, "=", "+", "-".
Put each league header on its own line starting with: [LEAGUE] <exact league name>
For each fixture, output these lines verbatim (write (blank) for an empty price slot so position is preserved):
[TIME] <exact time text>
<LeftHomeTeam> | <MiddleBodyPriceOrBlank> | <RightAwayTeam> | <FarRightBodyPriceOrBlank>
Over | <GoalLineValue> | Under
Never strip "=" from "= -65". Copy every fixture from top to bottom. Do not skip any row.`;

      const ocrPrompt = sheetType === "online" ? ocrOnlinePrompt : ocrLocalPrompt;
      const buildTextParsePrompt = (copiedText: string) =>
        `${prompt}\n\nTRANSCRIBED TEXT FROM THE IMAGE (Step 1 OCR output — use this text directly and preserve every spelling, digit, sign, and arrow verbatim):\n---\n${copiedText}\n---${text && text.trim() ? `\n\nAdditional ${sheetType.toUpperCase()} notes:\n${text}` : ""}`;

      let rawResponseText = "";
      let extractedOcrText = "";
      let usedPipeline:
        | "local-anchored"
        | "two-step-fast"
        | "two-step"
        | "single-pass" = "single-pass";
      let anchoredFallbackUsed = false;
      let anchoredQuotaError: any = null;
      let modelRemapNotes: string[] = [];
      let parallelNameCheckPromise: Promise<
        Map<number, { homeTeam: string; awayTeam: string; homeShort: string; awayShort: string }> | null
      > | null = null;
      let consensusPromise: Promise<{ rows: ScannedMatchRow[] } | null> | null = null;

      const totalScanBudgetMs = Number(
        process.env.SCAN_TIMEOUT_MS || (process.env.VERCEL ? 45000 : 50000)
      );
      const nameCheckMs = Number(process.env.NAME_CHECK_TIMEOUT_MS || 18000);
      const shouldRunNameCheck = sheetType === "local" && Boolean(image) && preset.runNameCheck && nameCheckMs > 0;
      const step1BudgetMs =
        mode === "accurate"
          ? Math.min(Math.floor(totalScanBudgetMs * 0.72), 34_000)
          : Math.min(Math.floor(totalScanBudgetMs * 0.58), 26_000);
      const fastTextModels = getTeamNameModelChain();
      type NameAlt = { homeTeam: string; awayTeam: string; homeShort: string; awayShort: string };
      const parseNameAltMap = (nameRaw: string, label: string): Map<number, NameAlt> | null => {
        try {
          const nameParsed = parseJsonStrict(nameRaw, label);
          const alt = new Map<number, NameAlt>();
          if (Array.isArray(nameParsed?.names)) {
            nameParsed.names.forEach((entry: any) => {
              const idx = Number(entry?.index);
              if (Number.isInteger(idx) && idx >= 0) {
                alt.set(idx, {
                  homeTeam: String(entry?.homeTeam ?? "").trim(),
                  awayTeam: String(entry?.awayTeam ?? "").trim(),
                  homeShort: String(entry?.homeShort ?? "").trim(),
                  awayShort: String(entry?.awayShort ?? "").trim(),
                });
              }
            });
          }
          return alt.size > 0 ? alt : null;
        } catch (parseErr: any) {
          console.warn(`[scan] ${label} parse skipped:`, String(parseErr?.message || parseErr).slice(0, 160));
          return null;
        }
      };

      // Low-quality input (tiny rows, blur, bad contrast) asks the pipeline for
      // an independent second read; accurate mode always takes one.
      const qualityIssueCount = qualityHints?.issues?.length ?? 0;
      const expectedRows =
        qualityHints && qualityHints.expectedRows && qualityHints.expectedRows > 0
          ? qualityHints.expectedRows
          : undefined;
      const tinyRowPitch = Boolean(qualityHints?.rowPitchPx && qualityHints.rowPitchPx < 22);
      const lowQualityHint = qualityIssueCount > 0 || tinyRowPitch;
      const consensusRequested = Boolean(image) && (mode === "accurate" || lowQualityHint);

      const startParallelNameCheck = () => {
        if (!shouldRunNameCheck || !image || parallelNameCheckPromise) return;
        const namesBudgetMs = Math.min(nameCheckMs + 2000, 18_000);
        const nameCheckVocabPrompt = lowQualityHint
          ? ""
          : localEngine === "anchored"
            ? anchoredVocabularyPrompt
            : vocabularyPrompt;
        const nameCheckText = nameCheckVocabPrompt
          ? `${localNamesPrompt}\n\n${nameCheckVocabPrompt}`
          : localNamesPrompt;
        if (apiProvider === "openrouter") {
          const connections = resolveOpenRouterConnections(req.body);
          if (connections.length === 0) return;
          if (!connections.some((connection) => !isFreeOpenRouterModel(connection.model))) return;
          parallelNameCheckPromise = callOpenRouter(
            connections,
            [
              {
                role: "system",
                content: "You read team-name cells from a Burmese football odds sheet. Output ONLY valid JSON.",
              },
              {
                role: "user",
                content: [
                  {
                    type: "text",
                    text: nameCheckText,
                  },
                  { type: "image_url", image_url: { url: image } },
                ],
              },
            ],
            "low",
            { timeoutMs: Math.min(nameCheckMs, 16_000), totalBudgetMs: Math.min(namesBudgetMs + 4000, 22_000), maxTokens: 4096 }
          )
            .then((nameRaw) => parseNameAltMap(String(nameRaw || ""), "local name check"))
            .catch((nameErr: any) => {
              console.warn("[scan/openrouter] parallel name check skipped:", String(nameErr?.message || nameErr).slice(0, 200));
              return null;
            });
          return;
        }
        const keys = resolveGeminiKeys(customApiKey);
        if (keys.length === 0) return;
        const mimeMatch = image.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
        const nameContents: any[] = [
          {
            text: nameCheckText,
          },
          {
            inlineData: {
              mimeType: mimeMatch ? mimeMatch[1] : "image/png",
              data: image.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, ""),
            },
          },
          { text: "[Above is LOCAL ODDS SHEET]" },
        ];
        const useStrongNameCheck = localEngine === "anchored" && mode !== "fast";
        const nameCheckModels = useStrongNameCheck
          ? scanModelChain(mode, getGeminiModelChain())
          : fastTextModels;
        parallelNameCheckPromise = callGeminiWithKeys(
          keys,
          {
            contents: { parts: nameContents },
            config: {
              responseMimeType: "application/json",
              responseSchema: namesResponseSchema,
              maxOutputTokens: 8192,
              ...(useStrongNameCheck ? { mediaResolution: "MEDIA_RESOLUTION_HIGH" } : {}),
              systemInstruction:
                "You read team-name cells from a Burmese football odds sheet. Output ONLY valid JSON.",
            },
          },
          {
            models: nameCheckModels,
            thinkingLevel: useStrongNameCheck ? "low" : "minimal",
            maxRetries: 1,
            hedgeMs: mode === "accurate" ? undefined : useStrongNameCheck ? 7500 : 4000,
            totalBudgetMs: namesBudgetMs,
          }
        )
          .then((nameResponse) => parseNameAltMap(String(nameResponse.text || ""), "local name check"))
          .catch((nameErr: any) => {
            console.warn("[scan] parallel name check skipped:", String(nameErr?.message || nameErr).slice(0, 200));
            return null;
          });
      };
      // Start the independent team-name read right away so it overlaps the
      // primary Anchored / Cloud Vision / 2-step OCR work.
      startParallelNameCheck();

      // PRIMARY Local engine: 5-step Time-Anchored reader (when selected, default).
      // Runs FIRST before Cloud Vision or the legacy 2-step / single-pass pipeline.
      // If it returns 0 rows or hits a transient error, it falls back seamlessly
      // to the untouched legacy Scan System below.
      if (image && sheetType === "local" && localEngine === "anchored") {
        const anchoredStartedAt = Date.now();
        if (apiProvider === "openrouter") {
          const openRouterConnections = resolveOpenRouterConnections(req.body);
          if (openRouterConnections.length === 0) {
            return res.status(400).json({
              error: "OpenRouter API Key မရှိသေးပါ။ Settings တွင် API Key ထည့်သွင်းပါ (သို့မဟုတ် .env တွင် OPENROUTER_API_KEYS ထည့်ပါ)။",
            });
          }
          const openRouterCatalogue = await loadOpenRouterVisionMap();
          const remapResult = applyModelRemaps(openRouterConnections, openRouterCatalogue);
          const scannableConnections = remapResult.connections;
          modelRemapNotes = remapResult.remaps.map((remap) => describeModelRemap(remap));
          for (const note of modelRemapNotes) console.log(`[scan local/${mode}/anchored] ${note}`);
          const chosenModel = scannableConnections[0].model;
          const anchoredBudgetMs = Math.min(
            mode === "fast" ? 20_000 : mode === "balanced" ? 30_000 : 38_000,
            Math.max(8_000, totalScanBudgetMs - 4_000)
          );
          const anchoredMaxTokens = mode === "fast" ? 6144 : mode === "balanced" ? 8192 : 12288;
          const anchoredPromptToUse = lowQualityHint ? localAnchoredPrompt : anchoredPrompt;
          const contentParts: any[] = [
            { type: "text", text: anchoredPromptToUse },
            { type: "image_url", image_url: { url: image } },
          ];
          if (text && text.trim()) {
            contentParts.push({ type: "text", text: `LOCAL text notes:\n${text}` });
          }
          try {
            const anchoredRaw = await callOpenRouter(
              scannableConnections,
              [
                {
                  role: "system",
                  content:
                    "You are a precision 5-step OCR reader for printed Burmese football odds sheets. Output ONLY valid JSON.",
                },
                { role: "user", content: contentParts },
              ],
              openRouterEffort,
              {
                timeoutMs: anchoredBudgetMs,
                totalBudgetMs: anchoredBudgetMs,
                jsonMode: true,
                maxTokens: anchoredMaxTokens,
              }
            );
            const candidate = parseJsonStrict(String(anchoredRaw || ""), "local anchored scan");
            const rows = normalizeScannedMatches(candidate?.scannedMatches, "local");
            if (rows.length > 0) {
              rawResponseText = JSON.stringify({ scannedMatches: rows });
              usedPipeline = "local-anchored";
              console.log(
                `[scan local/${mode}] local-anchored openrouter (${chosenModel}) ok: ` +
                  `time=${Date.now() - anchoredStartedAt}ms, rows=${rows.length}`
              );
            } else {
              anchoredFallbackUsed = true;
              console.warn(`[scan local/${mode}] local-anchored openrouter returned 0 rows; falling back to legacy`);
            }
          } catch (ancErr: any) {
            const st = Number(ancErr?.status ?? ancErr?.code);
            const isQuota = st === 429 || /resource_exhausted|quota|rate limit|too many requests/i.test(String(ancErr?.message || ""));
            if (isQuota) {
              anchoredQuotaError = ancErr;
              anchoredFallbackUsed = true;
              console.warn(
                `[scan local/${mode}] local-anchored openrouter quota/rate-limited; falling back:`,
                String(ancErr?.message || ancErr).slice(0, 180)
              );
            } else if (ancErr?.fatal || ancErr?.network || st === 400 || st === 401 || st === 403) {
              throw ancErr;
            } else {
              anchoredFallbackUsed = true;
              console.warn(
                `[scan local/${mode}] local-anchored openrouter fallback to legacy:`,
                String(ancErr?.message || ancErr).slice(0, 180)
              );
            }
          }
        } else {
          const geminiKeys = resolveGeminiKeys(customApiKey);
          if (geminiKeys.length === 0) {
            return res.status(400).json({
              error: "Gemini API Key မရှိသေးပါ။ Settings တွင် API Key ထည့်သွင်းပါ (သို့မဟုတ် .env / .env.local တွင် GEMINI_API_KEY ထည့်ပါ)။",
            });
          }
          const availableModels = getGeminiModelChain();
          const geminiModelChain = scanModelChain(mode, availableModels);
          // Respect the user's selected speed preset: balanced/accurate lead with
          // strong vision models (gemini-helium / gemini-4-hydrogen / gemini-3.8-flash),
          // NEVER flash-lite. Only fast leads with fastTextModels.
          const anchoredAccurateChain = availableModels.includes("gemini-helium")
            ? ["gemini-helium", ...geminiModelChain.filter((m) => m !== "gemini-helium")]
            : geminiModelChain;
          const safeGeminiChain =
            mode === "fast"
              ? [...fastTextModels, ...geminiModelChain.filter((model) => !fastTextModels.includes(model))]
              : mode === "accurate"
                ? anchoredAccurateChain
                : geminiModelChain;
          // On blurry/tiny/low-contrast images, omit the vocabulary list so the
          // model reads strictly from the pixels instead of snapping blurry glyphs
          // to familiar clubs (post-scan matching still cross-checks 555mix/Local).
          const anchoredPromptToUse = lowQualityHint ? localAnchoredPrompt : anchoredPrompt;
          const mimeMatch = image.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
          const anchoredParts: any[] = [
            { text: anchoredPromptToUse },
            {
              inlineData: {
                mimeType: mimeMatch ? mimeMatch[1] : "image/png",
                data: image.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, ""),
              },
            },
            { text: "[Above is LOCAL ODDS SHEET]" },
          ];
          if (text && text.trim()) {
            anchoredParts.push({ text: `LOCAL text notes:\n${text}` });
          }

          const anchoredBudgetMs = Math.min(
            mode === "fast" ? 22_000 : mode === "balanced" ? 34_000 : 38_000,
            Math.max(8_000, totalScanBudgetMs - 4_000)
          );
          const anchoredMediaResolution = mode === "fast" ? undefined : "MEDIA_RESOLUTION_HIGH";
          try {
            const response = await callGeminiWithKeys(
              geminiKeys,
              {
                contents: { parts: anchoredParts },
                config: {
                  responseMimeType: "application/json",
                  responseSchema: scanResponseSchema,
                  maxOutputTokens: 16384,
                  ...(anchoredMediaResolution ? { mediaResolution: anchoredMediaResolution } : {}),
                  systemInstruction:
                    "You are a precision 5-step OCR reader for printed Burmese football odds sheets. Follow time-column anchoring, per-row arrow detection, struck-through old vs red new, ပိတ် closed lines, and 20-point pair spread cross-checking. Output strict JSON.",
                },
              },
              {
                models: safeGeminiChain,
                thinkingLevel: mode === "fast" ? "minimal" : geminiThinkingLevel,
                hedgeMs:
                  mode === "fast"
                    ? preset.hedgeMs
                    : mode === "accurate"
                      ? 14_000
                      : 9_500,
                totalBudgetMs: anchoredBudgetMs,
              }
            );
            const txt = String(response.text || "").trim();
            if (txt) {
              const candidate = parseJsonStrict(txt, "local anchored scan");
              const rows = normalizeScannedMatches(candidate?.scannedMatches, "local");
              if (rows.length > 0) {
                rawResponseText = JSON.stringify({ scannedMatches: rows });
                usedPipeline = "local-anchored";
                console.log(
                  `[scan local/${mode}] local-anchored gemini ok: ` +
                    `lead=${safeGeminiChain[0]}, mediaRes=${anchoredMediaResolution || "default"}, vocab=${!lowQualityHint}, ` +
                    `time=${Date.now() - anchoredStartedAt}ms, rows=${rows.length}, ` +
                    `thoughts=${(response as any)?.usageMetadata?.thoughtsTokenCount ?? 0}`
                );
                // Only run a second independent read AFTER the primary completes
                // AND only when the primary flagged spread/row issues, so clean
                // sheets return fast instead of stalling on parallel API storms.
                const hasFlaggedRows = rows.some((row) => (row.scanIssues?.length ?? 0) > 0);
                const remainingAfterPrimary = totalScanBudgetMs - (Date.now() - scanStartedAt);
                if (consensusRequested && hasFlaggedRows && remainingAfterPrimary >= 14_000) {
                  const consensusModels =
                    anchoredAccurateChain.length > 1
                      ? [...anchoredAccurateChain.slice(1), anchoredAccurateChain[0]]
                      : fastTextModels;
                  consensusPromise = callGeminiWithKeys(
                    geminiKeys,
                    {
                      contents: { parts: anchoredParts },
                      config: {
                        responseMimeType: "application/json",
                        responseSchema: scanResponseSchema,
                        maxOutputTokens: 16384,
                        ...(anchoredMediaResolution ? { mediaResolution: anchoredMediaResolution } : {}),
                        systemInstruction:
                          "You are a second independent 5-step OCR reader for Burmese football odds sheets. Re-read every row with time-column anchoring and 20-point pair check. Output strict JSON.",
                      },
                    },
                    {
                      models: consensusModels,
                      thinkingLevel: "low",
                      maxRetries: 1,
                      hedgeMs: 9_000,
                      totalBudgetMs: Math.min(remainingAfterPrimary - 2000, 18_000),
                    }
                  )
                    .then((resp) => {
                      const cTxt = String(resp.text || "").trim();
                      if (!cTxt) return null;
                      const obj = parseJsonStrict(cTxt, "local anchored consensus read");
                      const cRows = normalizeScannedMatches(obj?.scannedMatches, "local");
                      return cRows.length > 0 ? { rows: cRows } : null;
                    })
                    .catch((err: any) => {
                      console.warn("[scan] anchored consensus read skipped:", String(err?.message || err).slice(0, 200));
                      return null;
                    });
                }
              } else {
                anchoredFallbackUsed = true;
                console.warn(`[scan local/${mode}] local-anchored gemini returned 0 rows; falling back to legacy`);
              }
            } else {
              anchoredFallbackUsed = true;
              console.warn(`[scan local/${mode}] local-anchored gemini returned empty text; falling back to legacy`);
            }
          } catch (ancErr: any) {
            const st = Number(ancErr?.status ?? ancErr?.code);
            const msg = String(ancErr?.message || ancErr);
            const isAuth =
              st === 401 ||
              st === 403 ||
              /api key not valid|invalid api key|unauthenticated|permission denied|unauthorized/i.test(msg);
            const isQuota =
              st === 429 ||
              /resource_exhausted|quota|rate limit|too many requests/i.test(msg);
            if (isQuota) {
              anchoredQuotaError = ancErr;
              anchoredFallbackUsed = true;
              console.warn(
                `[scan local/${mode}] local-anchored gemini quota/rate-limited; falling back:`,
                msg.slice(0, 180)
              );
            } else if (ancErr?.network || isAuth) {
              throw ancErr;
            } else {
              anchoredFallbackUsed = true;
              console.warn(
                `[scan local/${mode}] local-anchored gemini fallback to legacy:`,
                msg.slice(0, 180)
              );
            }
          }
        }
      }


      let effectiveProvider = apiProvider;
      if (!rawResponseText && anchoredQuotaError && apiProvider !== "openrouter") {
        const fallbackOr = resolveOpenRouterConnections(req.body);
        if (fallbackOr.length > 0) {
          console.warn(
            `[scan ${sheetType}/${mode}] Gemini quota exhausted; auto-falling back to OpenRouter (${fallbackOr.length} connection(s))`
          );
          effectiveProvider = "openrouter";
        } else {
          // Anchored primary already hit Gemini quota/rate limit and no other
          // provider fallback is configured. Surface the original error clearly.
          throw anchoredQuotaError;
        }
      } else if (!rawResponseText && anchoredQuotaError) {
        // OpenRouter anchored already quota/rate-limited and no fallback result.
        throw anchoredQuotaError;
      }

      if (rawResponseText) {
        // Already extracted by local-anchored OCR — skip legacy LLM providers.
      } else if (effectiveProvider === "openrouter") {
        const openRouterConnections = resolveOpenRouterConnections(req.body);
        if (openRouterConnections.length === 0) {
          return res.status(400).json({
            error: "OpenRouter API Key မရှိသေးပါ။ Settings တွင် API Key ထည့်သွင်းပါ (သို့မဟုတ် .env တွင် OPENROUTER_API_KEYS ထည့်ပါ)။",
          });
        }

        // Swap a missing or text-only slug for a vision sibling before any
        // decision is made, so `hasMeteredConnection` (and therefore the
        // two-step path) reflects the model that will really run.
        const openRouterCatalogue = image ? await loadOpenRouterVisionMap() : null;
        const remapResult = applyModelRemaps(openRouterConnections, openRouterCatalogue);
        const scannableConnections = remapResult.connections;
        modelRemapNotes = remapResult.remaps.map((remap) => describeModelRemap(remap));        for (const note of modelRemapNotes) console.log(`[scan ${sheetType}/${mode}] ${note}`);

        const chosenModel = scannableConnections[0].model;
        const openRouterCallTimeoutMs = mode === "fast" ? 16_000 : mode === "balanced" ? 25_000 : 30_000;
        const openRouterMaxTokens = mode === "fast" ? 6144 : 8192;
        // Two-step and extra name-check spend additional requests, so keep
        // free-only OpenRouter connections on single-pass to save tight RPM limits.
        const hasMeteredConnection = scannableConnections.some(
          (connection) => !isFreeOpenRouterModel(connection.model)
        );

        if (image && hasMeteredConnection) {
          try {
            const step1StartedAt = Date.now();
            const ocrContent: any[] = [
              { type: "text", text: ocrPrompt },
              { type: "image_url", image_url: { url: image } },
            ];
            const copied = await callOpenRouter(
              scannableConnections,
              [
                {
                  role: "system",
                  content: "You are a fast, exact OCR transcriber. Copy text verbatim in plain text only — no JSON, no commentary.",
                },
                { role: "user", content: ocrContent },
              ],
              "low",
              {
                timeoutMs: Math.min(openRouterCallTimeoutMs, step1BudgetMs),
                totalBudgetMs: step1BudgetMs,
                jsonMode: false,
                maxTokens: 4096,
              }
            );
            const cleanedOcr = String(copied || "").trim();
            if (cleanedOcr.length >= 20) {
              extractedOcrText = cleanedOcr;
              const ocrMs = Date.now() - step1StartedAt;
              const localParseStartedAt = Date.now();
              const fastRows = parseOcrPipeText(cleanedOcr, sheetType);
              if (fastRows.length > 0) {
                rawResponseText = JSON.stringify({ scannedMatches: fastRows });
                usedPipeline = "two-step-fast";
                console.log(
                  `[scan ${sheetType}/${mode}] 2-step-fast openrouter (${chosenModel}) ok: ` +
                    `ocr=${ocrMs}ms, localParse=${Date.now() - localParseStartedAt}ms, rows=${fastRows.length}`
                );
              } else {
                const remainingForStep2 = totalScanBudgetMs - (Date.now() - scanStartedAt);
                if (remainingForStep2 >= 6000) {
                  const step2StartedAt = Date.now();
                  const parsedJsonText = await callOpenRouter(
                    scannableConnections,
                    [
                      {
                        role: "system",
                        content: "You convert transcribed football odds-sheet text into strict JSON. Output ONLY valid JSON.",
                      },
                      { role: "user", content: buildTextParsePrompt(cleanedOcr) },
                    ],
                    "low",
                    {
                      timeoutMs: Math.min(20_000, remainingForStep2),
                      totalBudgetMs: remainingForStep2,
                      jsonMode: true,
                      maxTokens: openRouterMaxTokens,
                    }
                  );
                  const candidate = parseJsonStrict(parsedJsonText, `${sheetType} step2 text parse`);
                  const rows = normalizeScannedMatches(candidate?.scannedMatches, sheetType);
                  if (rows.length > 0) {
                    rawResponseText = JSON.stringify({ scannedMatches: rows });
                    usedPipeline = "two-step";
                    console.log(
                      `[scan ${sheetType}/${mode}] 2-step openrouter (${chosenModel}) ok: ` +
                        `ocr=${ocrMs}ms, parse=${Date.now() - step2StartedAt}ms, rows=${rows.length}`
                    );
                  }
                }
              }
            }
          } catch (twoStepErr: any) {
            const st = Number(twoStepErr?.status ?? twoStepErr?.code);
            // 400 means the request itself is unusable (no vision model, bad
            // endpoint). Retrying it as single-pass only replaces a clear
            // reason with a confusing one, so it goes straight to the user.
            if (
              twoStepErr?.fatal ||
              twoStepErr?.network ||
              st === 400 ||
              st === 401 ||
              st === 403 ||
              st === 429
            ) {
              throw twoStepErr;
            }
            console.warn(
              `[scan ${sheetType}/${mode}] openrouter 2-step fallback to single-pass:`,
              String(twoStepErr?.message || twoStepErr).slice(0, 180)
            );
          }
        }

        if (!rawResponseText) {
          const remainingBudget = totalScanBudgetMs - (Date.now() - scanStartedAt);
          if (remainingBudget < 5000) {
            throw new Error(`Scan exceeded ${Math.round(totalScanBudgetMs / 1000)}s. Please try again.`);
          }
          const contentParts: any[] = [{ type: "text", text: prompt }];
          if (image) {
            contentParts.push({ type: "image_url", image_url: { url: image } });
          }
          if (text && text.trim()) {
            contentParts.push({ type: "text", text: `${sheetType.toUpperCase()} text notes:\n${text}` });
          }

          rawResponseText = await callOpenRouter(
            scannableConnections,
            [
              {
                role: "system",
                content: "You are an expert OCR parser for football odds sheets. Output ONLY valid JSON.",
              },
              { role: "user", content: contentParts },
            ],
            openRouterEffort,
            {
              timeoutMs: Math.min(openRouterCallTimeoutMs, remainingBudget),
              totalBudgetMs: remainingBudget,
              maxTokens: openRouterMaxTokens,
            }
          );
          console.log(`[scan ${sheetType}/${mode}] completed via ${apiProvider} single-pass (${chosenModel}) in ${Date.now() - scanStartedAt}ms`);
        }
      } else {
        const geminiKeys = resolveGeminiKeys(customApiKey);
        if (geminiKeys.length === 0) {
          return res.status(400).json({
            error: "Gemini API Key မရှိသေးပါ။ Settings တွင် API Key ထည့်သွင်းပါ (သို့မဟုတ် .env / .env.local တွင် GEMINI_API_KEY ထည့်ပါ)။",
          });
        }

        // Per-sheet preset chain first, then whatever else the key can reach.
        const availableModels = getGeminiModelChain();
        const geminiModelChain = scanModelChain(mode, availableModels);
        // Fast/Balanced keep the proven lite model first; Accurate must lead
        // with its stronger preset models instead of silently dropping to lite.
        const safeGeminiChain =
          mode === "accurate"
            ? geminiModelChain
            : [...fastTextModels, ...geminiModelChain.filter((model) => !fastTextModels.includes(model))];

        const singlePassParts: any[] = [{ text: prompt }];
        if (image) {
          const mimeMatch = image.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
          singlePassParts.push({
            inlineData: {
              mimeType: mimeMatch ? mimeMatch[1] : "image/png",
              data: image.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, ""),
            },
          });
          singlePassParts.push({ text: `[Above is ${sheetType.toUpperCase()} ODDS SHEET]` });
        }
        if (text && text.trim()) {
          singlePassParts.push({ text: `${sheetType.toUpperCase()} text notes:\n${text}` });
        }

        // Independent second read for accurate mode / low-quality hints. Runs
        // concurrently with the primary read so wall-clock time stays bounded.
        if (consensusRequested && !consensusPromise) {
          const consensusBudgetMs = totalScanBudgetMs - (Date.now() - scanStartedAt);
          if (consensusBudgetMs >= 12_000) {
            const consensusModels =
              mode === "accurate" && geminiModelChain.length > 1
                ? [...geminiModelChain.slice(1), geminiModelChain[0]]
                : fastTextModels;
            consensusPromise = callGeminiWithKeys(
              geminiKeys,
              {
                contents: { parts: singlePassParts },
                config: {
                  responseMimeType: "application/json",
                    maxOutputTokens: 16384,
                  systemInstruction:
                    "You are a second independent OCR reader for football odds sheets. Re-read every row from the image and output strict JSON.",
                },
              },
              {
                models: consensusModels,
                thinkingLevel: mode === "accurate" ? geminiThinkingLevel : "minimal",
                maxRetries: 1,
                hedgeMs: 9000,
                totalBudgetMs: consensusBudgetMs,
              }
            )
              .then((resp) => {
                const txt = String(resp.text || "").trim();
                if (!txt) return null;
                const obj = parseJsonStrict(txt, `${sheetType} consensus read`);
                const rows = normalizeScannedMatches(obj?.scannedMatches, sheetType);
                return rows.length > 0 ? { rows } : null;
              })
              .catch((err: any) => {
                console.warn("[scan] consensus read skipped:", String(err?.message || err).slice(0, 200));
                return null;
              });
          }
        }

        // 2-Step OCR -> Table Parse on Gemini image scans:
        // Step 1 extracts crisp plain text (no JSON schema / minimal thinking).
        // Step 2 structures that plain text into JSON with ZERO image tokens.
        if (image) {
          const mimeMatch = image.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
          const base64Data = image.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "");
          const ocrImagePart = {
            inlineData: {
              mimeType: mimeMatch ? mimeMatch[1] : "image/png",
              data: base64Data,
            },
          };
          const ocrModels = safeGeminiChain;
          const ocrThinkingLevel = mode === "accurate" ? geminiThinkingLevel : "minimal";

          try {
            const step1StartedAt = Date.now();
            const ocrResponse = await callGeminiWithKeys(
              geminiKeys,
              {
                contents: {
                  parts: [
                    { text: ocrPrompt },
                    ocrImagePart,
                    { text: `[Above is ${sheetType.toUpperCase()} ODDS SHEET]` },
                  ],
                },
                config: {
                  maxOutputTokens: 8192,
                  systemInstruction:
                    "You are a fast, exact OCR transcriber for Burmese football odds sheets. Every non-English character is Myanmar Unicode (U+1000–U+109F). Copy text verbatim in plain text only — no JSON, no markdown fences, no commentary.",
                },
              },
              {
                models: ocrModels,
                thinkingLevel: ocrThinkingLevel,
                maxRetries: 1,
                hedgeMs: mode === "accurate" ? 14_000 : 7_000,
                totalBudgetMs: step1BudgetMs,
              }
            );
            const copied = String(ocrResponse.text || "").trim();
            if (copied.length >= 20) {
              extractedOcrText = copied;
              const ocrMs = Date.now() - step1StartedAt;
              const localParseStartedAt = Date.now();
              const fastRows = parseOcrPipeText(copied, sheetType);
              if (fastRows.length > 0) {
                rawResponseText = JSON.stringify({ scannedMatches: fastRows });
                usedPipeline = "two-step-fast";
                console.log(
                  `[scan ${sheetType}/${mode}] 2-step-fast gemini ok: ` +
                    `ocr=${ocrMs}ms, localParse=${Date.now() - localParseStartedAt}ms, rows=${fastRows.length}`
                );
              } else {
                const remainingForStep2 = totalScanBudgetMs - (Date.now() - scanStartedAt);
                if (remainingForStep2 >= 5000) {
                  const step2StartedAt = Date.now();
                  const parseResponse = await callGeminiWithKeys(
                    geminiKeys,
                    {
                      contents: { parts: [{ text: buildTextParsePrompt(copied) }] },
                      config: {
                        responseMimeType: "application/json",
                                maxOutputTokens: 16384,
                        systemInstruction:
                          "You convert transcribed football odds-sheet text into strict structured JSON. Preserve every spelling, digit, sign, and arrow verbatim.",
                      },
                    },
                    {
                      models: mode === "accurate" ? geminiModelChain : fastTextModels,
                      thinkingLevel: mode === "accurate" ? geminiThinkingLevel : "minimal",
                      maxRetries: 1,
                      hedgeMs: 4500,
                      totalBudgetMs: remainingForStep2,
                    }
                  );
                  const step2Text = String(parseResponse.text || "").trim();
                  if (step2Text) {
                    const candidate = parseJsonStrict(step2Text, `${sheetType} step2 text parse`);
                    const rows = normalizeScannedMatches(candidate?.scannedMatches, sheetType);
                    if (rows.length > 0) {
                      rawResponseText = JSON.stringify({ scannedMatches: rows });
                      usedPipeline = "two-step";
                      console.log(
                        `[scan ${sheetType}/${mode}] 2-step gemini ok: ` +
                          `ocr=${ocrMs}ms, parse=${Date.now() - step2StartedAt}ms, rows=${rows.length}`
                      );
                    }
                  }
                }
              }
            }
          } catch (twoStepErr: any) {
            const st = Number(twoStepErr?.status ?? twoStepErr?.code);
            const msg = String(twoStepErr?.message || twoStepErr);
            const isAuth =
              st === 401 ||
              st === 403 ||
              /api key not valid|invalid api key|unauthenticated|permission denied|unauthorized/i.test(msg);
            if (twoStepErr?.network || isAuth || st === 429) {
              throw twoStepErr;
            }
            console.warn(
              `[scan ${sheetType}/${mode}] gemini 2-step fallback to single-pass:`,
              msg.slice(0, 180)
            );
          }
        }

        if (!rawResponseText) {
          const remainingBudget = totalScanBudgetMs - (Date.now() - scanStartedAt);
          if (remainingBudget < 5000) {
            const timeoutErr: any = new Error(`Scan exceeded ${Math.round(totalScanBudgetMs / 1000)}s. Try Fast mode or retry.`);
            timeoutErr.status = 504;
            throw timeoutErr;
          }

          const response = await callGeminiWithKeys(
            geminiKeys,
            {
              contents: { parts: singlePassParts },
              config: {
                responseMimeType: "application/json",
                responseSchema: scanResponseSchema,
                maxOutputTokens: 16384,
                ...(mode === "fast" ? {} : { mediaResolution: "MEDIA_RESOLUTION_HIGH" }),
                systemInstruction:
                  "You are an expert OCR parser for football odds sheets. Extract league titles, time, teams, body, G, and odds accurately into structured JSON.",
              },
            },
            {
              models: safeGeminiChain,
              thinkingLevel: geminiThinkingLevel,
              hedgeMs: preset.fastFallback ? Math.max(preset.hedgeMs, mode === "accurate" ? 12_000 : 8_500) : undefined,
              totalBudgetMs: remainingBudget,
            }
          );

          rawResponseText = response.text || "";
          if (!rawResponseText.trim()) {
            const finishReason = (response as any)?.candidates?.[0]?.finishReason;
            const err: any = new Error(
              `Gemini returned an empty response${finishReason ? ` (finishReason: ${finishReason})` : ""}. Try Fast mode or retry.`
            );
            err.status = 502;
            throw err;
          }
          console.log(
            `[scan ${sheetType}/${mode}] completed via gemini single-pass in ${Date.now() - scanStartedAt}ms ` +
              `(thoughts: ${(response as any)?.usageMetadata?.thoughtsTokenCount ?? 0} tokens)`
          );
        }
      }

      const parsed = parseJsonStrict(rawResponseText, `${sheetType} sheet scan`);
      // Normalize every scanned row into the exact 7-column table schema.
      parsed.scannedMatches = normalizeScannedMatches(parsed.scannedMatches, sheetType);

      // Wait briefly for the parallel team-name second read (already running concurrently).
      let nameCheckRan = false;
      const nameCheckPromise = parallelNameCheckPromise as Promise<Map<number, NameAlt> | null> | null;
      if (nameCheckPromise && parsed.scannedMatches.length > 0) {
        try {
          const remaining = totalScanBudgetMs - (Date.now() - scanStartedAt);
          if (remaining > 2000) {
            const alt = await Promise.race([
              nameCheckPromise,
              new Promise<null>((resolve) => setTimeout(() => resolve(null), Math.min(remaining, 6000))),
            ]);
            if (alt && alt.size > 0) {
              nameCheckRan = true;
              let agree = 0;
              let differ = 0;
              parsed.scannedMatches = parsed.scannedMatches.map((row: any, idx: number) => {
                const second = alt.get(idx);
                if (!second) return { ...row, nameCheck: "unchecked" };
                const same =
                  teamNameKey(second.homeTeam) === teamNameKey(row.homeTeam) &&
                  teamNameKey(second.awayTeam) === teamNameKey(row.awayTeam);
                if (same) agree++;
                else differ++;
                return {
                  ...row,
                  nameCheck: same ? "ok" : "diff",
                  nameAltHome: same ? "" : second.homeTeam,
                  nameAltAway: same ? "" : second.awayTeam,
                  homeShort: String(row.homeShort || second.homeShort || "").trim(),
                  awayShort: String(row.awayShort || second.awayShort || "").trim(),
                };
              });
              console.log(
                `[scan ${sheetType}/${mode}] name check: ${agree} agree, ${differ} differ ` +
                  `(${Date.now() - scanStartedAt}ms total)`
              );
            }
          }
        } catch (nameErr: any) {
          console.warn("[scan] name check join skipped:", String(nameErr?.message || nameErr).slice(0, 200));
        }
      }
      if (!nameCheckRan) {
        parsed.scannedMatches = parsed.scannedMatches.map((row: any) => ({ ...row, nameCheck: "unchecked" }));
      }

      const goalDownCount = parsed.scannedMatches.filter((r: any) => r.goalDown).length;
      if (sheetType === "local") {
        const missingGoalDown = parsed.scannedMatches.length - goalDownCount;
        if (missingGoalDown > 0) {
          console.warn(
            `[scan ${sheetType}/${mode}] ${missingGoalDown}/${parsed.scannedMatches.length} rows had no G ↓ value ` +
              `(model omitted it or the cell was blank)`
          );
        }
      }
      // Lexo-inspired post-OCR cleanup: apply Myanmar Unicode normalization +
      // safe fuzzy auto-correction from the base Team Names registry merged
      // with any per-user Firestore overrides sent by this browser.
      let autoCorrectedCount = 0;
      let customOverridesApplied = 0;
      try {
        if (scanCorrectionRegistry) {
          customOverridesApplied = scanEffectiveRegistry?.appliedOverrides ?? 0;
          // Local Anchored scans keep printed names intact and use ONLY Unicode +
          // league-scoped exact/skeleton matching against Team Names > Local Scan
          // + 555mix API, deferring fuzzy near-matches to the client's 555mix
          // review gate (`enrichLocalScanWithMix555`) instead of guessing.
          const fixed =
            sheetType === "local" && localEngine === "anchored"
              ? applyStrictLocalNameNormalization(parsed.scannedMatches, scanCorrectionRegistry)
              : applyRegistryAutoCorrection(
                  parsed.scannedMatches,
                  scanCorrectionRegistry,
                  shortCodeSources
                );
          parsed.scannedMatches = fixed.rows;
          autoCorrectedCount = fixed.correctedCount;
        }
      } catch (fixErr: any) {
        console.warn("[scan] registry auto-correction skipped:", String(fixErr?.message || fixErr).slice(0, 120));
      }

      // Join the independent second read (accurate / low-quality scans) and
      // diff it field-by-field against the primary read.
      let consensusSummary: {
        ran: boolean;
        requested: boolean;
        rows: number;
        agreeRows: number;
        differRows: number;
        rowCountMismatch: boolean;
        rowDiffs: Array<{ rowIndex: number; fields: string[] }>;
      } = {
        ran: false,
        requested: consensusRequested,
        rows: 0,
        agreeRows: 0,
        differRows: 0,
        rowCountMismatch: false,
        rowDiffs: [],
      };
      if (consensusPromise && parsed.scannedMatches.length > 0) {
        try {
          const remaining = totalScanBudgetMs - (Date.now() - scanStartedAt);
          if (remaining > 1500) {
            const alt = await Promise.race([
              consensusPromise,
              new Promise<null>((resolve) => setTimeout(() => resolve(null), Math.min(remaining, 8000))),
            ]);
            if (alt && alt.rows.length > 0) {
              const primaryRows = parsed.scannedMatches as ScannedMatchRow[];
              const altRows = alt.rows;
              const limit = Math.min(primaryRows.length, altRows.length);
              const rowDiffs: Array<{ rowIndex: number; fields: string[] }> = [];
              const consensusByIndex = new Map<number, { check: "ok" | "diff"; fields: string[] }>();
              let agreeRows = 0;
              let differRows = 0;
              for (let i = 0; i < limit; i += 1) {
                const a = primaryRows[i];
                const b = altRows[i];
                const fields: string[] = [];
                if (teamNameKey(a.homeTeam) !== teamNameKey(b.homeTeam)) fields.push("homeTeam");
                if (teamNameKey(a.awayTeam) !== teamNameKey(b.awayTeam)) fields.push("awayTeam");
                for (const field of ["handicap", "awayOdds", "goalLine", "goalDown"] as const) {
                  const av = String(a[field] ?? "").trim();
                  const bv = String(b[field] ?? "").trim();
                  if (av !== bv && (av || bv)) fields.push(field);
                }
                if (fields.length === 0) {
                  agreeRows += 1;
                  consensusByIndex.set(i, { check: "ok", fields: [] });
                } else {
                  differRows += 1;
                  consensusByIndex.set(i, { check: "diff", fields });
                  rowDiffs.push({ rowIndex: i, fields });
                }
              }
              parsed.scannedMatches = primaryRows.map((row, idx) => {
                const hit = consensusByIndex.get(idx);
                if (!hit) return { ...row, consensusCheck: "unchecked" };
                return { ...row, consensusCheck: hit.check, consensusDiffFields: hit.fields };
              });
              consensusSummary = {
                ran: true,
                requested: true,
                rows: altRows.length,
                agreeRows,
                differRows,
                rowCountMismatch: primaryRows.length !== altRows.length,
                rowDiffs,
              };
              console.log(
                `[scan ${sheetType}/${mode}] consensus read: ${agreeRows} agree, ${differRows} differ` +
                  (primaryRows.length !== altRows.length
                    ? `, rows ${primaryRows.length} vs ${altRows.length}`
                    : "")
              );
            }
          }
        } catch (consensusErr: any) {
          console.warn("[scan] consensus join skipped:", String(consensusErr?.message || consensusErr).slice(0, 200));
        }
      }
      if (!consensusSummary.ran) {
        parsed.scannedMatches = parsed.scannedMatches.map((row: any) => ({
          ...row,
          consensusCheck: row.consensusCheck ?? "unchecked",
        }));
      }

      // Re-validate after post-OCR corrections so review badges reflect the
      // final row values.
      let rowsWithIssues = 0;
      let pairSpreadChecked = 0;
      let pairSpreadFlagged = 0;
      const issueCounts: Record<string, number> = {};
      parsed.scannedMatches = parsed.scannedMatches.map((row: any) => {
        if (sheetType === "local") {
          const bodySpread = localPairSpread(String(row.handicap ?? ""), String(row.awayOdds ?? ""));
          if (bodySpread !== null) {
            pairSpreadChecked += 1;
            if (bodySpread > 80) pairSpreadFlagged += 1;
          }
          const goalSpread = localPairSpread(String(row.goalLine ?? ""), String(row.goalDown ?? ""));
          if (goalSpread !== null) {
            pairSpreadChecked += 1;
            if (goalSpread > 80) pairSpreadFlagged += 1;
          }
        }
        const issues = validateScannedRow(row, sheetType);
        for (const issue of issues) {
          issueCounts[issue.code] = (issueCounts[issue.code] ?? 0) + 1;
        }
        if (issues.length > 0) rowsWithIssues += 1;
        const next = { ...row };
        if (issues.length > 0) next.scanIssues = issues;
        else delete next.scanIssues;
        return next;
      });

      const rowCountDelta =
        expectedRows !== undefined ? parsed.scannedMatches.length - expectedRows : null;
      if (
        expectedRows !== undefined &&
        rowCountDelta !== null &&
        Math.abs(rowCountDelta) > Math.max(1, Math.round(expectedRows * 0.15))
      ) {
        console.warn(
          `[scan ${sheetType}/${mode}] row count hint mismatch: expected ~${expectedRows}, got ${parsed.scannedMatches.length}`
        );
      }

      parsed.scanDebug = {
        pipeline: usedPipeline,
        localScanEngine: sheetType === "local" ? localEngine : null,
        anchoredFallbackUsed,
        pairSpreadChecked,
        pairSpreadFlagged,
        modelRemap: modelRemapNotes,
        ocrChars: extractedOcrText.length,
        rows: parsed.scannedMatches.length,
        goalDownFilled: goalDownCount,
        goalUpFilled: parsed.scannedMatches.filter((r: any) => r.goalLine).length,
        autoCorrected: autoCorrectedCount,
        customOverridesApplied,
        nameCheckRan,
        nameCheckAgree: parsed.scannedMatches.filter((r: any) => r.nameCheck === "ok").length,
        nameCheckDiffer: parsed.scannedMatches.filter((r: any) => r.nameCheck === "diff").length,
        mode,
        thinkingLevel: geminiThinkingLevel,
        qualityHints: qualityHints ?? undefined,
        expectedRows: expectedRows ?? null,
        rowCountDelta,
        rowsWithIssues,
        issueCounts,
        consensus: consensusSummary,
      };
      // Local dev only: keep the last scan result on disk so it can be
      // inspected without opening the browser's localStorage.
      if (!process.env.VERCEL) {
        try {
          const dumpDir = path.resolve(__dirname, ".perch");
          fs.mkdirSync(dumpDir, { recursive: true });
          fs.writeFileSync(
            path.join(dumpDir, `last-scan-${sheetType}.json`),
            JSON.stringify({ at: new Date().toISOString(), mode, ...parsed }, null, 2),
            "utf8"
          );
        } catch {}
      }
      return res.json(parsed);
    } catch (err: any) {
      console.error("Scan error:", err);
      const apiError = toApiError(err);
      return res.status(apiError.status).json({ error: apiError.message });
    }
  });

  // API endpoint to compare verified/scanned sheets
  app.post("/api/compare-scanned", compareLimiter, async (req, res) => {
    try {
      const {
        localScanned,
        onlineScanned,
        customApiKey,
        apiProvider = "gemini",
        language = "mm",
        teamOverrides,
        mix555CustomAliases,
      } = req.body as {
        localScanned?: any[];
        onlineScanned?: any[];
        customApiKey?: string;
        apiProvider?: ApiProvider;
        language?: "mm" | "en";
        teamOverrides?: unknown;
        mix555CustomAliases?: unknown;
      };

      if (!Array.isArray(localScanned) || localScanned.length === 0) {
        return res.status(400).json({ error: "Local scanned matches are required as baseline." });
      }
      if (!Array.isArray(onlineScanned) || onlineScanned.length === 0) {
        return res.status(400).json({ error: "Online scanned matches are required to compare." });
      }

      const MAX_COMPARE_ROWS = 300;
      if (localScanned.length > MAX_COMPARE_ROWS || onlineScanned.length > MAX_COMPARE_ROWS) {
        return res.status(400).json({
          error: `Too many rows to compare (limit ${MAX_COMPARE_ROWS} per sheet).`,
        });
      }

      // Rebuild each row from known fields only. The arrays come straight from
      // the client, so without this a caller could stuff arbitrary nested
      // objects into the prompt and inflate the token bill.
      const toPromptRow = (row: any) => ({
        league: String(row?.league ?? "").slice(0, 120),
        time: String(row?.time ?? "").slice(0, 40),
        homeTeam: String(row?.homeTeam ?? "").slice(0, 120),
        awayTeam: String(row?.awayTeam ?? "").slice(0, 120),
        handicap: String(row?.handicap ?? "").slice(0, 40),
        homeOdds: String(row?.homeOdds ?? "").slice(0, 40),
        awayOdds: String(row?.awayOdds ?? "").slice(0, 40),
        goalLine: String(row?.goalLine ?? "").slice(0, 40),
        goalDown: String(row?.goalDown ?? "").slice(0, 40),
        overOdds: String(row?.overOdds ?? "").slice(0, 40),
        underOdds: String(row?.underOdds ?? "").slice(0, 40),
        homeHasArrow: row?.homeHasArrow === true,
        awayHasArrow: row?.awayHasArrow === true,
        arrowPicked: row?.arrowPicked === true || row?.homeHasArrow === true || row?.awayHasArrow === true,
      });
      const localRows = localScanned.slice(0, MAX_COMPARE_ROWS).map(toPromptRow);
      const onlineRows = onlineScanned.slice(0, MAX_COMPARE_ROWS).map(toPromptRow);

      const analysisLang: "mm" | "en" = language === "en" ? "en" : "mm";
      const compareStartedAt = Date.now();

      // 1. Deterministic matching using exact keys, team-name registry aliases
      //    (including per-user Firestore overrides & 555mix custom aliases), and
      //    high-confidence fuzzy matching.
      const registry = loadRegistry();
      const effectiveRegistry = registry.registry
        ? buildEffectiveRegistry(registry.registry, teamOverrides).registry
        : null;
      const leagues = (effectiveRegistry?.leagues || []).map((lg) => ({
        ...lg,
        teams: lg.teams.map((t) => ({ name: t.name, aliases: [...(t.aliases ?? [])] })),
      }));
      if (mix555CustomAliases && typeof mix555CustomAliases === "object" && !Array.isArray(mix555CustomAliases)) {
        const extraTeams: Array<{ name: string; aliases: string[] }> = [];
        let keyCount = 0;
        for (const [rawKey, rawList] of Object.entries(mix555CustomAliases as Record<string, unknown>)) {
          if (keyCount >= 400) break;
          const teamName = String(rawKey ?? "").trim().slice(0, 120);
          if (!teamName || !Array.isArray(rawList)) continue;
          const aliases = rawList
            .map((a) => String(a ?? "").trim().slice(0, 120))
            .filter(Boolean)
            .slice(0, 12);
          if (aliases.length === 0) continue;
          extraTeams.push({ name: teamName, aliases });
          keyCount += 1;
        }
        if (extraTeams.length > 0) {
          leagues.push({ league: "555mix Custom Aliases", leagueAliases: [], teams: extraTeams });
        }
      }
      const plan = matchRowsDeterministically(localRows, onlineRows, leagues);
      const finalMatches = new Map<
        number,
        { onlineIndex: number; method: "exact" | "registry" | "fuzzy" | "ai" }
      >(plan.matched);

      // 2. Only when rows remain unmatched on BOTH sides (e.g. unseen Burmese
      //    vs English spelling), ask AI to pair team names alone — zero odds math
      //    is delegated to the LLM.
      if (plan.unmatchedLocalIndices.length > 0 && plan.unmatchedOnlineIndices.length > 0) {
        const localCandidates = plan.unmatchedLocalIndices.map((idx) => ({
          localIndex: idx,
          time: localRows[idx].time,
          homeTeam: localRows[idx].homeTeam,
          awayTeam: localRows[idx].awayTeam,
        }));
        const onlineCandidates = plan.unmatchedOnlineIndices.map((idx) => ({
          onlineIndex: idx,
          time: onlineRows[idx].time,
          homeTeam: onlineRows[idx].homeTeam,
          awayTeam: onlineRows[idx].awayTeam,
        }));

        const pairPrompt = `Match the following football fixtures between LOCAL and ONLINE lists by team names (including Burmese ↔ English transliterations such as "အာဆင်နယ်" ↔ "Arsenal", "ဗလန်စီယာ" ↔ "Valencia") and compatible match time.
Do NOT guess or swap home/away sides unless both team names match. Only include high-confidence pairs.

LOCAL unmatched:
${JSON.stringify(localCandidates)}

ONLINE unmatched:
${JSON.stringify(onlineCandidates)}

Return ONLY valid JSON: { "pairs": [ { "localIndex": number, "onlineIndex": number } ] }`;

        try {
          let pairRaw = "";
          if (apiProvider === "openrouter") {
            const openRouterConnections = resolveOpenRouterConnections(req.body);
            if (openRouterConnections.length > 0) {
              pairRaw = await callOpenRouter(
                openRouterConnections,
                [
                  {
                    role: "system",
                    content: "You match football fixture team names across Burmese and English. Output ONLY valid JSON.",
                  },
                  { role: "user", content: pairPrompt },
                ],
                "low",
                { timeoutMs: 20_000, totalBudgetMs: 25_000, maxTokens: 4096 }
              );
            }
          } else {
            const geminiKeys = resolveGeminiKeys(customApiKey);
            if (geminiKeys.length > 0) {
              const response = await callGeminiWithKeys(
                geminiKeys,
                {
                  contents: pairPrompt,
                  config: {
                    responseMimeType: "application/json",
                    responseSchema: teamPairMatchSchema,
                    systemInstruction:
                      "You match football fixture team names across Burmese and English. Output ONLY valid JSON.",
                  },
                },
                { thinkingLevel: "low", maxRetries: 1, totalBudgetMs: 20_000 }
              );
              pairRaw = response.text || "";
            }
          }

          if (pairRaw) {
            const parsedPairs = parseJsonStrict(pairRaw, "team matching");
            const allowedLocal = new Set(plan.unmatchedLocalIndices);
            const allowedOnline = new Set(plan.unmatchedOnlineIndices);
            const usedOnline = new Set<number>(
              Array.from(finalMatches.values()).map((v) => v.onlineIndex)
            );
            if (Array.isArray(parsedPairs?.pairs)) {
              for (const p of parsedPairs.pairs) {
                const li = Number(p?.localIndex);
                const oi = Number(p?.onlineIndex);
                if (
                  Number.isInteger(li) &&
                  Number.isInteger(oi) &&
                  allowedLocal.has(li) &&
                  allowedOnline.has(oi) &&
                  !finalMatches.has(li) &&
                  !usedOnline.has(oi)
                ) {
                  finalMatches.set(li, { onlineIndex: oi, method: "ai" });
                  usedOnline.add(oi);
                }
              }
            }
          }
        } catch (aiMatchErr: any) {
          // Deterministic comparison must still succeed even if optional AI
          // team-name pairing fails or times out.
          console.warn("[compare] AI team pairing skipped:", String(aiMatchErr?.message || aiMatchErr).slice(0, 200));
        }
      }

      // 3. Compute all Body & Goal Line math, gaps, and notes 100% in code.
      const comparison = buildDeterministicComparison(localRows, onlineRows, finalMatches, analysisLang);

      console.log(
        `[compare] matched=${comparison.stats.matched}/${comparison.stats.totalLocal} ` +
          `(ai=${comparison.stats.aiMatchedCount}, discrepant=${comparison.stats.discrepant}) ` +
          `in ${Date.now() - compareStartedAt}ms`
      );
      return res.json(comparison);
    } catch (err: any) {
      console.error("Comparison error:", err);
      const apiError = toApiError(err);
      return res.status(apiError.status).json({ error: apiError.message });
    }
  });

  // Server-side AI Auto Stats lookup (Gemini Interactions API + Google Search grounding)
  // fed into the deterministic Poisson model. Always uses server-side GEMINI_API_KEY
  // and caches recent lookups in memory for 30 minutes.
  app.post(
    "/api/prediction/auto-stats",
    predictionStatsLimiter,
    asyncRoute(async (req, res) => {
      const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
      const homeTeam = sanitizeText(body.homeTeam, 100);
      const awayTeam = sanitizeText(body.awayTeam, 100);
      const homeTeamEn = sanitizeText(body.homeTeamEn, 100) || undefined;
      const awayTeamEn = sanitizeText(body.awayTeamEn, 100) || undefined;
      const league = sanitizeText(body.league, 100) || undefined;
      const leagueEn = sanitizeText(body.leagueEn, 100) || undefined;
      const language: "mm" | "en" = body.language === "en" ? "en" : "mm";

      if (!homeTeam || !awayTeam) {
        return res.status(400).json({
          error:
            language === "mm"
              ? "အိမ်ကွင်းနှင့် အဝေးကွင်း အသင်းနာမည် ၂ ခုလုံး လိုအပ်ပါသည်။"
              : "Both home and away team names are required.",
        });
      }

      const forceRefresh = Boolean(body.forceRefresh);
      const normalizedReq: AutoStatsRequest = {
        homeTeam,
        awayTeam,
        homeTeamEn,
        awayTeamEn,
        league,
        leagueEn,
        language,
      };
      const cacheKey = autoStatsCacheKey(normalizedReq);
      const now = Date.now();
      const cached = predictionStatsCache.get(cacheKey);
      if (!forceRefresh && cached && now - cached.fetchedAt < PREDICTION_STATS_TTL_MS) {
        return res.json({ ...cached.payload, cached: true });
      }

      const geminiKeys = resolveGeminiKeys(body.customApiKey);
      if (geminiKeys.length === 0) {
        return res.status(503).json({
          error:
            language === "mm"
              ? "Gemini API Key မရှိသေးပါ။ Settings တွင် API Key ထည့်သွင်းပါ (သို့မဟုတ် Server GEMINI_API_KEY စစ်ဆေးပါ)။"
              : "Gemini API key is not configured. Add a key in Settings or configure GEMINI_API_KEY on the server.",
        });
      }

      const homeLabel = homeTeamEn ? `${homeTeamEn} (local name: ${homeTeam})` : homeTeam;
      const awayLabel = awayTeamEn ? `${awayTeamEn} (local name: ${awayTeam})` : awayTeam;
      const leagueLabel = leagueEn || league || "detect competition automatically";
      const todayIso = new Date(now).toISOString().slice(0, 10);

      const prompt = [
        `Today is ${todayIso}. Look up REAL, UP-TO-DATE football league standings and recent match statistics using Google Search for:`,
        `- Home team: ${homeLabel}`,
        `- Away team: ${awayLabel}`,
        `- Competition: ${leagueLabel}`,
        "",
        "Return strict JSON matching the schema with:",
        "1. Overall current-season league played, goalsFor, goalsAgainst (if current season has <5 matches, include last 10 competitive league matches).",
        "2. splitPlayed / splitGoalsFor / splitGoalsAgainst for HOME matches ONLY of the home team, and AWAY matches ONLY of the away team (set to 0 if unavailable).",
        "3. recentForm as last 5 results string using W/D/L (e.g. WWDLW).",
        "4. xgForPerMatch only if a credible recent xG figure is found (otherwise omit or 0).",
        "5. leagueAvgGoals: average goals scored per team per match in this league (typical 1.15 to 1.65).",
        "6. homeAdjPct and awayAdjPct (-25 to +25): small adjustment for verified key injuries, suspensions, rest congestion, or strong/poor form.",
        `7. summary: 2 concise factual sentences in ${language === "mm" ? "Burmese (Myanmar Unicode)" : "English"} explaining the stats, form, and any verified injury/lineup impact. Do NOT guarantee a winner.`,
        "8. keyFactors: up to 4 short factual bullet points in the same language (form, H2H, injuries, home/away trend).",
        "9. confidence: 'high' if current verified league table/stats found for both clubs, 'medium' if partial/mixed, 'low' if limited data (e.g. obscure lower division).",
      ].join("\n");

      const schema = {
        type: "object",
        properties: {
          league: { type: "string" },
          leagueAvgGoals: { type: "number" },
          homeAdjPct: { type: "number" },
          awayAdjPct: { type: "number" },
          confidence: { type: "string", enum: ["high", "medium", "low"] },
          summary: { type: "string" },
          keyFactors: { type: "array", items: { type: "string" } },
          home: {
            type: "object",
            properties: {
              name: { type: "string" },
              played: { type: "integer" },
              goalsFor: { type: "integer" },
              goalsAgainst: { type: "integer" },
              splitPlayed: { type: "integer" },
              splitGoalsFor: { type: "integer" },
              splitGoalsAgainst: { type: "integer" },
              recentForm: { type: "string" },
              xgForPerMatch: { type: "number" },
            },
            required: ["name", "played", "goalsFor", "goalsAgainst"],
          },
          away: {
            type: "object",
            properties: {
              name: { type: "string" },
              played: { type: "integer" },
              goalsFor: { type: "integer" },
              goalsAgainst: { type: "integer" },
              splitPlayed: { type: "integer" },
              splitGoalsFor: { type: "integer" },
              splitGoalsAgainst: { type: "integer" },
              recentForm: { type: "string" },
              xgForPerMatch: { type: "number" },
            },
            required: ["name", "played", "goalsFor", "goalsAgainst"],
          },
        },
        required: ["home", "away", "leagueAvgGoals", "confidence", "summary"],
      };

      const orderedKeys = geminiKeyPool.order(geminiKeys);
      let lastErr: any = null;
      let interaction: any = null;

      for (let i = 0; i < orderedKeys.length; i++) {
        const apiKey = orderedKeys[i];
        try {
          const ai = await createGeminiClient(apiKey);
          interaction = await ai.interactions.create({
            model: "gemini-helium",
            input: prompt,
            system_instruction:
              "You are a factual football statistics researcher. Always ground numbers in live search results, never fabricate confirmed injuries, and return valid JSON matching the requested schema.",
            tools: [{ type: "google_search" }],
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema,
            },
            generation_config: { thinking_level: "low" },
            store: false,
          });
          break;
        } catch (err: any) {
          lastErr = err;
          const status = Number(err?.status ?? err?.code);
          if (status === 401 || status === 403 || status === 429) {
            geminiKeyPool.noteFailure(apiKey, status);
            if (i < orderedKeys.length - 1) continue;
          }
          break;
        }
      }

      if (!interaction) {
        const apiError = toApiError(lastErr || new Error("Auto stats lookup failed."));
        return res.status(apiError.status).json({ error: apiError.message });
      }

      const rawText = String(interaction?.output_text ?? "").trim();
      let parsed: Record<string, unknown>;
      try {
        parsed = extractJsonObjectFromText(rawText);
      } catch (parseErr: any) {
        console.warn("[prediction/auto-stats] JSON parse error:", String(parseErr?.message || parseErr));
        return res.status(502).json({
          error:
            language === "mm"
              ? "AI ထံမှ ဂိုး stats JSON ပြန်လာပုံ မမှန်ပါ။ ထပ်မံစမ်းကြည့်ပါ။"
              : "Could not parse grounded stats JSON. Please try again.",
        });
      }

      const sources = extractGroundedSources(interaction);
      const payload = buildAutoStatsResponse(parsed, normalizedReq, sources, now);

      // Bounded cache eviction
      if (predictionStatsCache.size >= PREDICTION_STATS_CACHE_MAX) {
        const oldestKey = predictionStatsCache.keys().next().value;
        if (oldestKey) predictionStatsCache.delete(oldestKey);
      }
      predictionStatsCache.set(cacheKey, { fetchedAt: now, payload });

      return res.json(payload);
    })
  );

  // Any unmatched `/api/*` path must answer JSON, never the SPA's index.html.
  // Without this the catch-all below turned GET /api/typo into 200 text/html,
  // which hides a missing deployment route from the client.
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API route not found." });
  });

  // Vite is never imported here, not even lazily.
  //
  // A bundler follows an `await import("vite")` and pulls the whole of
  // Vite into its output, native Rust binaries and all. On a build host
  // with no matching binary the bundle fails before a single route
  // exists — that is where "Cannot find native binding" and "Could not
  // resolve @vitejs/devtools/config" came from, and why every Vercel
  // deployment after the first was blocked.
  //
  // So the dev middleware is injected by the caller: `dev-server.ts`
  // adds it and owns the listener, `api/index.js` does neither.
  if (!options.devMiddleware) {
    // On a serverless host only `/api/*` reaches this app, and the
    // platform serves the built SPA itself. Mounting the static handler
    // there would point at a dist/ that is not part of the function, and
    // worse, the upload tracer treats `path.resolve(__dirname, "dist")`
    // as a literal it must ship: it then walks the whole build output
    // and the trace balloons from 3 files to 371. Locally this is what
    // serves the app, so it stays. The name is assembled at runtime both
    // to keep the tracer out of dist/ and to keep this file honest about
    // there being no such directory on the platform.
    if (!process.env.VERCEL && !options.apiOnly) {
      const buildDir = ["d", "i", "s", "t"].join("");

      // The built app loads only its own bundle, fonts and base64 images.
      // Dev is excluded because Vite's HMR client needs inline scripts and a
      // websocket, and this header would break it. The allow-listed origins are
      // the Google/Firebase endpoints the sign-in flow and Sheets API need.
      app.use((_req, res, next) => {
        res.setHeader(
          "Content-Security-Policy",
          "default-src 'self'; " +
            "script-src 'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com; " +
            "img-src 'self' data: blob: https://*.googleusercontent.com https://storage.lsmedia1.com https://flagcdn.com; " +
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
            "font-src 'self' data: https://fonts.gstatic.com; " +
            "connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com " +
            "https://www.googleapis.com https://sheets.googleapis.com " +
            "https://firebaseinstallations.googleapis.com https://firebaseappcheck.googleapis.com " +
            // The 555mix odds column pulls its public feed straight from the
            // browser, so that origin has to be reachable from the page. The
            // wildcard keeps a future endpoint move from needing a second edit.
            "https://*.555mix.com https://*.workers.dev; " +
            "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://content-sheets.googleapis.com; " +
            "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
        );
        next();
      });

      app.use(express.static(path.resolve(__dirname, buildDir)));
      app.get("*", (_req, res) => {
        res.sendFile(path.resolve(__dirname, buildDir, "index.html"));
      });
    }
  }

  // Error handler last, so a malformed body or a thrown route answers with
  // JSON on /api instead of Express's HTML page (which used to include an
  // absolute path and a stack trace).
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const tooLarge = err?.type === "entity.too.large" || Number(err?.status || err?.statusCode) === 413;
    const status = tooLarge ? 413 : Number(err?.status || err?.statusCode) || 500;
    const isApi = req.path.startsWith("/api/");
    const message = tooLarge
      ? "Request body too large."
      : status >= 500
      ? "Internal server error."
      : String(err?.message || "Bad request.");

    console.error(`[http] ${req.method} ${req.path} -> ${status}:`, err?.message || err);
    if (isApi) {
      res.status(status).json({ error: message });
    } else {
      res.status(status).send(message);
    }
  });

  return app;
}

/**
 * Local development entry point, imported by `index.server.ts`.
 *
 * This is the only place that loads Vite, and it is reached only by
 * `npm run dev` — never by the serverless handler, which imports the
 * module above for the routes alone.
 */
/**
 * Local production entry point: serve the built `dist/` without Vite.
 *
 * Deliberately free of `vite`, so `npm run build && npm start` works with
 * only the runtime dependencies installed. The listener lives here, not in
 * createApp(), so importing the module for its routes never opens a socket.
 */
export async function startServer() {
  const app = await createApp();
  const port = Number(process.env.PORT || 3000);
  await new Promise<void>((resolve, reject) => {
    const server = app.listen(port, "0.0.0.0", () => {
      console.log(`Server running at http://localhost:${port}`);
      resolve();
    });
    server.on("error", reject);
  });
}

// Start the HTTP server when `server.ts` / compiled `server.js` is run directly
// (e.g. Cloud Run container entrypoint), while staying side-effect-free when
// imported by `api/index.js`, `dev-server.ts`, or `index.server.js`.
function isDirectEntry(): boolean {
  try {
    const entry = process.argv[1];
    if (!entry) return false;
    const url = typeof import.meta !== "undefined" ? import.meta.url : undefined;
    if (!url) return false;
    const currentFile = path.resolve(fileURLToPath(url));
    const entryFile = path.resolve(entry);
    if (currentFile === entryFile) return true;
    return fs.realpathSync(currentFile) === fs.realpathSync(entryFile);
  } catch {
    return false;
  }
}

if (isDirectEntry() && !process.env.VERCEL) {
  startServer().catch((err) => {
    console.error("Failed to start server:", err);
    process.exitCode = 1;
  });
}
