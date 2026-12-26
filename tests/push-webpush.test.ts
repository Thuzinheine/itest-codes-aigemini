import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  buildPushHeaders,
  createVapidAuthorization,
  detectPushProvider,
  encryptWebPushPayload,
} from "../workers/mix555/src/push.ts";

const b64u = (bytes: Uint8Array): string =>
  Buffer.from(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const fromB64u = (value: string): Uint8Array =>
  new Uint8Array(Buffer.from(value.replace(/-/g, "+").replace(/_/g, "/"), "base64"));

const utf8 = (value: string): Uint8Array => new TextEncoder().encode(value);

const concat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
};

async function hmac(keyBytes: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes as unknown as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return new Uint8Array(
    await crypto.subtle.sign("HMAC", key, data as unknown as BufferSource)
  );
}

/** Receiver side of RFC 8291: derive the keys the way a browser does. */
async function decryptAes128Gcm(
  body: Uint8Array,
  receiverKeys: { privateKey: CryptoKey; publicRaw: Uint8Array; auth: Uint8Array }
): Promise<string> {
  const salt = body.slice(0, 16);
  const recordSize = new DataView(body.buffer, body.byteOffset + 16, 4).getUint32(0, false);
  assert.equal(recordSize, 4096);
  const idLen = body[20];
  assert.equal(idLen, 65);
  const senderPublic = body.slice(21, 21 + idLen);
  assert.equal(senderPublic[0], 0x04);
  const ciphertext = body.slice(21 + idLen);
  // One record, no padding: trailing delimiter 0x02 is authenticated, not in plaintext.
  const record = ciphertext;

  const senderKey = await crypto.subtle.importKey(
    "raw",
    senderPublic as unknown as BufferSource,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    []
  );
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: senderKey }, receiverKeys.privateKey, 256)
  );

  const prkKey = await hmac(receiverKeys.auth, shared);
  const keyInfo = concat(utf8("WebPush: info\0"), receiverKeys.publicRaw, senderPublic);
  const ikm = await hmac(prkKey, concat(keyInfo, new Uint8Array([1])));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(utf8("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(utf8("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);

  const key = await crypto.subtle.importKey(
    "raw",
    cek as unknown as BufferSource,
    { name: "AES-GCM" },
    false,
    ["decrypt"]
  );
  const plain = new Uint8Array(
    await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: nonce as unknown as BufferSource },
      key,
      record as unknown as BufferSource
    )
  );
  assert.equal(plain[plain.length - 1], 2, "final-record delimiter");
  return new TextDecoder().decode(plain.slice(0, -1));
}

describe("Web Push RFC 8291 encryption", () => {
  it("round-trips a JSON notification body", async () => {
    const receiver = (await crypto.subtle.generateKey(
      { name: "ECDH", namedCurve: "P-256" },
      true,
      ["deriveBits"]
    )) as CryptoKeyPair;
    const publicRaw = new Uint8Array(await crypto.subtle.exportKey("raw", receiver.publicKey));
    const auth = crypto.getRandomValues(new Uint8Array(16));

    const message = {
      title: "Test push",
      body: "Hello from 555mix",
      tag: "test",
    };
    const plaintext = utf8(JSON.stringify(message));
    const encrypted = await encryptWebPushPayload(
      { p256dh: b64u(publicRaw), auth: b64u(auth) },
      plaintext
    );

    // Header: 16 salt + 4 rs + 1 idlen + 65 sender key + ciphertext(len+16 tag)
    assert.equal(encrypted.length, 16 + 4 + 1 + 65 + plaintext.length + 16 + 1);
    const decoded = await decryptAes128Gcm(encrypted, {
      privateKey: receiver.privateKey,
      publicRaw,
      auth,
    });
    assert.deepEqual(JSON.parse(decoded), message);
  });

  it("uses a fresh salt and ephemeral key for every message", async () => {
    const receiver = (await crypto.subtle.generateKey(
      { name: "ECDH", namedCurve: "P-256" },
      true,
      ["deriveBits"]
    )) as CryptoKeyPair;
    const publicRaw = new Uint8Array(await crypto.subtle.exportKey("raw", receiver.publicKey));
    const keys = { p256dh: b64u(publicRaw), auth: b64u(crypto.getRandomValues(new Uint8Array(16))) };
    const a = await encryptWebPushPayload(keys, utf8("same"));
    const b = await encryptWebPushPayload(keys, utf8("same"));
    assert.notDeepEqual(a.slice(0, 16), b.slice(0, 16)); // salt
    assert.notDeepEqual(a.slice(21, 86), b.slice(21, 86)); // ephemeral public key
    assert.notDeepEqual(a.slice(86), b.slice(86)); // ciphertext
  });

  it("rejects malformed receiver keys instead of sending garbage", async () => {
    const auth = b64u(crypto.getRandomValues(new Uint8Array(16)));
    await assert.rejects(
      encryptWebPushPayload({ p256dh: b64u(new Uint8Array(10)), auth }, utf8("x")),
      /p256dh/
    );
    await assert.rejects(
      encryptWebPushPayload({ p256dh: b64u(new Uint8Array(65).fill(4)), auth: b64u(new Uint8Array(4)) }, utf8("x")),
      /auth/
    );
  });
});

describe("VAPID authorization", () => {
  it("signs an ES256 JWT for the push endpoint origin", async () => {
    const pair = (await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"]
    )) as CryptoKeyPair;
    const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
    const rawPublic = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
    const publicKey = b64u(rawPublic);

    const now = 1_800_000_000_000;
    const authorization = await createVapidAuthorization(
      jwk,
      publicKey,
      "https://web.push.apple.com/abc",
      "https://example.test",
      now
    );

    const match = /^vapid t=([^,]+), k=(.+)$/.exec(authorization);
    assert.ok(match, "header has vapid t=JWT, k=key form");
    assert.equal(match[2], publicKey);

    const [header, claims, signature] = match[1].split(".");
    assert.deepEqual(JSON.parse(Buffer.from(header, "base64url").toString()), { typ: "JWT", alg: "ES256" });
    const payload = JSON.parse(Buffer.from(claims, "base64url").toString());
    assert.equal(payload.aud, "https://web.push.apple.com");
    assert.equal(payload.sub, "https://example.test");
    assert.equal(payload.exp, Math.floor(now / 1000) + 12 * 60 * 60);

    const sig = fromB64u(signature);
    assert.equal(sig.length, 64, "raw r||s signature, not DER");
    const verifyKey = await crypto.subtle.importKey(
      "raw",
      rawPublic as unknown as BufferSource,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );
    const valid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      verifyKey,
      sig as unknown as BufferSource,
      utf8(`${header}.${claims}`) as unknown as BufferSource
    );
    assert.equal(valid, true);
  });
});

describe("Push provider headers", () => {
  it("adds X-WNS-Type: wns/raw only for Microsoft Edge WNS endpoints", () => {
    const wnsEndpoint = "https://wns2-sg2p.notify.windows.com/w/?token=abc";
    const fcmEndpoint = "https://fcm.googleapis.com/fcm/send/abc";
    const apnsEndpoint = "https://web.push.apple.com/abc";
    const mozEndpoint = "https://updates.push.services.mozilla.com/wpush/v2/abc";

    assert.equal(detectPushProvider(wnsEndpoint), "wns");
    assert.equal(detectPushProvider(fcmEndpoint), "fcm");
    assert.equal(detectPushProvider(apnsEndpoint), "apns");
    assert.equal(detectPushProvider(mozEndpoint), "mozilla");

    const wnsHeaders = buildPushHeaders({
      endpoint: wnsEndpoint,
      authorization: "vapid t=abc, k=xyz",
      tag: "test alert!",
    });
    assert.equal(wnsHeaders["X-WNS-Type"], "wns/raw");
    assert.equal(wnsHeaders["Content-Encoding"], "aes128gcm");
    assert.equal(wnsHeaders["Content-Type"], "application/octet-stream");
    assert.equal(wnsHeaders.TTL, "600");
    assert.equal(wnsHeaders.Urgency, "high");
    assert.equal(wnsHeaders.Topic, "test-alert-");

    const fcmHeaders = buildPushHeaders({
      endpoint: fcmEndpoint,
      authorization: "vapid t=abc, k=xyz",
      tag: "test",
    });
    assert.equal(fcmHeaders["X-WNS-Type"], undefined);

    const apnsHeaders = buildPushHeaders({
      endpoint: apnsEndpoint,
      authorization: "vapid t=abc, k=xyz",
      tag: "test",
    });
    assert.equal(apnsHeaders["X-WNS-Type"], undefined);
  });
});
