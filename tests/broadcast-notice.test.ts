import test from "node:test";
import assert from "node:assert/strict";
import {
  BROADCAST_ADMIN_EMAIL,
  createBroadcastId,
  isBroadcastAdminEmail,
  sanitizeBroadcastUrl,
  sortBroadcastNotices,
  type BroadcastNotice,
} from "../src/lib/broadcastNoticeStore";

test("sanitizeBroadcastUrl allows empty string and strict https URLs only", () => {
  assert.deepEqual(sanitizeBroadcastUrl(""), { url: "", valid: true });
  assert.deepEqual(sanitizeBroadcastUrl("   "), { url: "", valid: true });
  assert.deepEqual(sanitizeBroadcastUrl("https://example.com/news?id=1"), {
    url: "https://example.com/news?id=1",
    valid: true,
  });

  // Reject unsafe schemes, non-HTTPS, whitespace, and invalid URLs.
  assert.equal(sanitizeBroadcastUrl("javascript:alert(1)").valid, false);
  assert.equal(sanitizeBroadcastUrl("http://example.com").valid, false);
  assert.equal(sanitizeBroadcastUrl("data:text/html,<script>alert(1)</script>").valid, false);
  assert.equal(sanitizeBroadcastUrl("https://example.com/has space").valid, false);
  assert.equal(sanitizeBroadcastUrl("not a url").valid, false);
  assert.equal(sanitizeBroadcastUrl(`https://example.com/${"a".repeat(300)}`).valid, false);
});

test("isBroadcastAdminEmail matches only the admin email case-insensitively", () => {
  assert.equal(isBroadcastAdminEmail(BROADCAST_ADMIN_EMAIL), true);
  assert.equal(isBroadcastAdminEmail(`  ${BROADCAST_ADMIN_EMAIL.toUpperCase()}  `), true);
  assert.equal(isBroadcastAdminEmail("other@gmail.com"), false);
  assert.equal(isBroadcastAdminEmail(null), false);
  assert.equal(isBroadcastAdminEmail(undefined), false);
});

test("sortBroadcastNotices puts pinned first, then newest by atMs", () => {
  const base: Omit<BroadcastNotice, "id" | "pinned" | "atMs"> = {
    authorId: "admin",
    title: "T",
    body: "B",
    tone: "info",
    audience: "all",
    linkUrl: "",
    active: true,
  };
  const sorted = sortBroadcastNotices([
    { ...base, id: "old", pinned: false, atMs: 100 },
    { ...base, id: "new", pinned: false, atMs: 300 },
    { ...base, id: "pin-old", pinned: true, atMs: 150 },
    { ...base, id: "pin-new", pinned: true, atMs: 250 },
  ]);
  assert.deepEqual(
    sorted.map((n) => n.id),
    ["pin-new", "pin-old", "new", "old"]
  );
});

test("createBroadcastId produces unique prefixed identifiers", () => {
  const a = createBroadcastId(1700000000000);
  const b = createBroadcastId(1700000000000);
  assert.match(a, /^bc_1700000000000_[a-z0-9]+$/);
  assert.notEqual(a, b);
});
