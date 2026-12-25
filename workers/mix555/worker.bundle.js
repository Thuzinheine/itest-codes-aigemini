// lib/mix555.ts
var MIX555_ENDPOINT = "https://api.555mix.com/api/collections/last/all";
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
async function getMeta(env, key) {
  const row = await env.DB.prepare("SELECT value FROM mix555_meta WHERE key = ?").bind(key).first();
  return row ? row.value : null;
}
async function collectOnce(env, nowMs = Date.now()) {
  const endpoint = String(env.MIX555_ENDPOINT ?? MIX555_ENDPOINT).trim() || MIX555_ENDPOINT;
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
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO mix555_meta (key, value) VALUES ('last_poll_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      ).bind(String(nowMs)),
      env.DB.prepare(
        "INSERT INTO mix555_meta (key, value) VALUES ('last_error', '') ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      )
    ]);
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
  stmts.push(
    env.DB.prepare(
      "INSERT INTO mix555_meta (key, value) VALUES ('last_poll_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).bind(String(nowMs))
  );
  stmts.push(
    env.DB.prepare(
      "INSERT INTO mix555_meta (key, value) VALUES ('last_error', '') ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    )
  );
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
      collectOnce(env).catch((err) => {
        console.error("collectOnce failed:", err instanceof Error ? err.message : String(err));
      })
    );
  },
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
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
