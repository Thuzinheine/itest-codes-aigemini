import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";

import {
  buildPushHeaders,
  ensurePushSchema,
  evaluateAndSend,
  savePushSubscription,
  type PushDatabase,
  type PushEnv,
} from "../workers/mix555/src/push.ts";

const b64u = (bytes: Uint8Array): string =>
  Buffer.from(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function createDatabase(): { db: PushDatabase; raw: DatabaseSync } {
  const raw = new DatabaseSync(":memory:");
  // The Worker creates this in BASE_SCHEMA, which is cached per isolate.
  raw.exec("CREATE TABLE IF NOT EXISTS mix555_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");

  const bindAll = (sql: string, params: unknown[]) => {
    const normalized = params.map((value) => (value === undefined ? null : value));
    return {
      all: async <T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }> => ({
        results: raw.prepare(sql).all(...(normalized as never[])) as T[],
        success: true,
      }),
      first: async <T = Record<string, unknown>>(): Promise<T | null> => {
        const row = raw.prepare(sql).get(...(normalized as never[]));
        return (row ?? null) as T | null;
      },
      run: async (): Promise<unknown> => raw.prepare(sql).run(...(normalized as never[])),
    };
  };

  const db: PushDatabase = {
    prepare(query: string) {
      const bound = bindAll(query, []);
      return {
        bind: (...values: unknown[]) => bindAll(query, values),
        all: bound.all,
        first: bound.first,
        run: bound.run,
      };
    },
    async batch(statements: unknown[]): Promise<unknown> {
      for (const statement of statements) {
        const runnable = statement as { run: () => Promise<unknown> };
        await runnable.run();
      }
      return undefined;
    },
  };

  return { db, raw };
}

async function makeSubscriptionKeys(): Promise<{ p256dh: string; auth: string }> {
  const pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits",
  ])) as CryptoKeyPair;
  const publicRaw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return { p256dh: b64u(publicRaw), auth: b64u(auth) };
}

function dayPayload(state: {
  eps: string;
  esid: number;
  home: string;
  away: string;
}): unknown {
  return {
    Ts: 1798300000,
    Stages: [
      {
        Sid: "55",
        Snm: "Test League",
        Cnm: "Testland",
        Events: [
          {
            Eid: "9001",
            Eps: state.eps,
            Esid: state.esid,
            Esd: "20261226120000",
            Tr1: state.home,
            Tr2: state.away,
            T1: [{ Nm: "Home FC" }],
            T2: [{ Nm: "Away FC" }],
          },
        ],
      },
    ],
  };
}

function installFetchMock(
  getDay: () => unknown,
  getPushStatus: () => number
): {
  pushCalls: Array<{ url: string; init?: RequestInit }>;
  restore: () => void;
} {
  const original = globalThis.fetch;
  const pushCalls: Array<{ url: string; init?: RequestInit }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (url.includes("/v1/api/app/date/soccer/")) {
      return new Response(JSON.stringify(getDay()), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (url.startsWith("https://fcm.googleapis.com/")) {
      pushCalls.push({ url, init });
      return new Response("", { status: getPushStatus() });
    }
    throw new Error(`unexpected fetch ${url}`);
  }) as typeof fetch;
  return {
    pushCalls,
    restore: () => {
      globalThis.fetch = original;
    },
  };
}

const NOW_MS = Date.parse("2026-12-26T12:00:00Z");

test("buildPushHeaders adds WNS headers and sanitizes the topic tag", () => {
  const wns = buildPushHeaders({
    endpoint: "https://wns2-pn1p.notify.windows.com/w/?token=abc",
    authorization: "vapid t=token, k=key",
    tag: "sc-1913145 extra!",
  });
  assert.equal(wns["X-WNS-Type"], "wns/raw");
  assert.equal(wns["Content-Encoding"], "aes128gcm");
  assert.equal(wns.Authorization, "vapid t=token, k=key");
  assert.match(wns.Topic, /^[A-Za-z0-9_-]{1,32}$/);

  const fcm = buildPushHeaders({
    endpoint: "https://fcm.googleapis.com/fcm/send/abc",
    authorization: "vapid t=token, k=key",
  });
  assert.equal(fcm["X-WNS-Type"], undefined);
});

test("savePushSubscription replaces the same device's previous row and watches", async () => {
  const { db, raw } = createDatabase();
  const env: PushEnv = { DB: db };
  await ensurePushSchema(env);
  const keys = await makeSubscriptionKeys();

  const first = await savePushSubscription(env, {
    endpoint: "https://fcm.googleapis.com/fcm/send/device-old",
    p256dh: keys.p256dh,
    auth: keys.auth,
    uid: "user-1",
    deviceId: "device-abc123",
    watches: [{ key: "9001", home: "Home FC", away: "Away FC", league: "Test League" }],
  });

  const second = await savePushSubscription(env, {
    endpoint: "https://fcm.googleapis.com/fcm/send/device-new",
    p256dh: keys.p256dh,
    auth: keys.auth,
    uid: "user-1",
    deviceId: "device-abc123",
    watches: [{ key: "9002", home: "Home FC", away: "Away FC", league: "Test League" }],
  });
  assert.notEqual(first.subscriptionId, second.subscriptionId);

  const subs = raw.prepare("SELECT id, endpoint FROM push_subscriptions").all() as Array<{
    id: string;
    endpoint: string;
  }>;
  assert.equal(subs.length, 1);
  assert.equal(subs[0].endpoint, "https://fcm.googleapis.com/fcm/send/device-new");

  const watches = raw
    .prepare("SELECT subscription_id, watch_key FROM push_watches")
    .all() as Array<{ subscription_id: string; watch_key: string }>;
  assert.equal(watches.length, 1);
  assert.equal(watches[0].watch_key, "9002");
  assert.equal(watches[0].subscription_id, second.subscriptionId);

  // A sync without watches (test button) keeps the stored watch list intact.
  const kept = await savePushSubscription(env, {
    endpoint: "https://fcm.googleapis.com/fcm/send/device-new",
    p256dh: keys.p256dh,
    auth: keys.auth,
    uid: "user-1",
    deviceId: "device-abc123",
  });
  assert.equal(kept.watches, 1);
});

test("evaluateAndSend seeds silently, pushes goal and full time, then dedupes repeats", async () => {
  const { db, raw } = createDatabase();
  const env: PushEnv = { DB: db };
  await ensurePushSchema(env);
  const keys = await makeSubscriptionKeys();

  await savePushSubscription(env, {
    endpoint: "https://fcm.googleapis.com/fcm/send/live-device",
    p256dh: keys.p256dh,
    auth: keys.auth,
    uid: "user-1",
    deviceId: "device-live1",
    watches: [{ key: "9001", home: "Home FC", away: "Away FC", league: "Test League" }],
  });

  let state = { eps: "12'", esid: 2, home: "0", away: "0" };
  const mock = installFetchMock(() => dayPayload(state), () => 201);
  try {
    // First sighting of a live match is seeded, never replayed.
    const seeded = await evaluateAndSend(env, NOW_MS);
    assert.equal(seeded.sent, 0);
    assert.equal(mock.pushCalls.length, 0);

    const seededRow = raw
      .prepare("SELECT last_status, last_home, last_away FROM push_watches WHERE watch_key = '9001'")
      .get() as { last_status: string; last_home: number; last_away: number };
    assert.deepEqual(
      { status: seededRow.last_status, home: seededRow.last_home, away: seededRow.last_away },
      { status: "live", home: 0, away: 0 }
    );

    state = { eps: "34'", esid: 2, home: "1", away: "0" };
    const goal = await evaluateAndSend(env, NOW_MS + 60_000);
    assert.equal(goal.sent, 1);
    assert.equal(mock.pushCalls.length, 1);
    const goalHeaders = mock.pushCalls[0].init?.headers as Record<string, string>;
    assert.equal(goalHeaders.Topic, "sc-9001");
    assert.match(goalHeaders.Authorization, /^vapid t=/);

    // Unchanged snapshot on the next cron tick must not buzz twice.
    const repeat = await evaluateAndSend(env, NOW_MS + 120_000);
    assert.equal(repeat.sent, 0);
    assert.equal(mock.pushCalls.length, 1);

    state = { eps: "FT", esid: 6, home: "1", away: "0" };
    const finished = await evaluateAndSend(env, NOW_MS + 180_000);
    assert.equal(finished.sent, 1);
    assert.equal(mock.pushCalls.length, 2);
    const finalHeaders = mock.pushCalls[1].init?.headers as Record<string, string>;
    assert.equal(finalHeaders.Topic, "ft-9001");

    const sentRows = raw.prepare("SELECT id FROM push_sent").all() as Array<{ id: string }>;
    assert.equal(sentRows.length, 2);
  } finally {
    mock.restore();
  }
});

test("evaluateAndSend prunes a subscription when the push service returns 410", async () => {
  const { db, raw } = createDatabase();
  const env: PushEnv = { DB: db };
  await ensurePushSchema(env);
  const keys = await makeSubscriptionKeys();

  await savePushSubscription(env, {
    endpoint: "https://fcm.googleapis.com/fcm/send/dead-device",
    p256dh: keys.p256dh,
    auth: keys.auth,
    uid: "user-1",
    deviceId: "device-dead1",
    watches: [{ key: "9001", home: "Home FC", away: "Away FC", league: "Test League" }],
  });

  let state = { eps: "12'", esid: 2, home: "0", away: "0" };
  let status = 201;
  const mock = installFetchMock(() => dayPayload(state), () => status);
  try {
    await evaluateAndSend(env, NOW_MS);

    state = { eps: "50'", esid: 2, home: "0", away: "1" };
    status = 410;
    const result = await evaluateAndSend(env, NOW_MS + 60_000);
    assert.equal(result.sent, 0);
    assert.equal(result.pruned, 1);

    const subs = raw.prepare("SELECT COUNT(*) AS n FROM push_subscriptions").get() as { n: number };
    const watches = raw.prepare("SELECT COUNT(*) AS n FROM push_watches").get() as { n: number };
    assert.equal(subs.n, 0);
    assert.equal(watches.n, 0);
  } finally {
    mock.restore();
  }
});
