import test from "node:test";
import assert from "node:assert/strict";
import {
  CUSTOM_EMOJI_STORAGE_KEY,
  MAX_CUSTOM_EMOJIS,
  addCustomEmoji,
  loadCustomEmojis,
  normalizeCustomEmoji,
  removeCustomEmoji,
  saveCustomEmojis,
} from "../src/lib/customEmojiPalette";

test("normalizeCustomEmoji accepts single and combined emoji, rejects text", () => {
  assert.equal(normalizeCustomEmoji("😀"), "😀");
  assert.equal(normalizeCustomEmoji("  🔥  "), "🔥");
  assert.equal(normalizeCustomEmoji("⚽🔥"), "⚽🔥");
  assert.equal(normalizeCustomEmoji("👨‍👩‍👧"), "👨‍👩‍👧");
  assert.equal(normalizeCustomEmoji("🇲🇲"), "🇲🇲");
  assert.equal(normalizeCustomEmoji("👍🏽"), "👍🏽");
  assert.equal(normalizeCustomEmoji("1️⃣"), "1️⃣");

  assert.equal(normalizeCustomEmoji(""), null);
  assert.equal(normalizeCustomEmoji("   "), null);
  assert.equal(normalizeCustomEmoji("abc"), null);
  assert.equal(normalizeCustomEmoji("⚽abc"), null);
  assert.equal(normalizeCustomEmoji("123"), null);
  assert.equal(normalizeCustomEmoji(null), null);
  assert.equal(normalizeCustomEmoji(42), null);
  assert.equal(normalizeCustomEmoji("<script>"), null);
  assert.equal(normalizeCustomEmoji("⚽".repeat(20)), null);
});

test("addCustomEmoji appends unique picks and reports duplicates, built-ins, and full lists", () => {
  const builtIns = ["😀", "🔥"];
  const added = addCustomEmoji([], "🦄", builtIns);
  assert.deepEqual(added, { ok: true, list: ["🦄"], emoji: "🦄" });

  assert.deepEqual(addCustomEmoji(["🦄"], "🦄", builtIns), {
    ok: false,
    reason: "duplicate",
    list: ["🦄"],
  });
  assert.deepEqual(addCustomEmoji([], "😀", builtIns), {
    ok: false,
    reason: "duplicate",
    list: [],
  });
  assert.deepEqual(addCustomEmoji(["🦄"], "hello", builtIns), {
    ok: false,
    reason: "invalid",
    list: ["🦄"],
  });

  const full = Array.from({ length: MAX_CUSTOM_EMOJIS }, (_, i) =>
    String.fromCodePoint(0x1f400 + i)
  );
  const over = addCustomEmoji(full, "🦄", []);
  assert.equal(over.ok, false);
  if (!over.ok) assert.equal(over.reason, "full");
  // Never mutates the original list.
  assert.equal(full.length, MAX_CUSTOM_EMOJIS);
});

test("removeCustomEmoji removes only the chosen emoji", () => {
  assert.deepEqual(removeCustomEmoji(["🦄", "🐙", "🦄"], "🦄"), ["🐙"]);
  assert.deepEqual(removeCustomEmoji(["🐙"], "🦄"), ["🐙"]);
});

test("loadCustomEmojis and saveCustomEmojis round-trip and tolerate bad storage", () => {
  const memory = new Map<string, string>();
  const storage = {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memory.set(key, value);
    },
  };
  assert.deepEqual(loadCustomEmojis(storage), []);
  saveCustomEmojis(["🦄", "bad", "🐙", "🦄"], storage);
  assert.equal(memory.get(CUSTOM_EMOJI_STORAGE_KEY), JSON.stringify(["🦄", "🐙"]));
  assert.deepEqual(loadCustomEmojis(storage), ["🦄", "🐙"]);

  memory.set(CUSTOM_EMOJI_STORAGE_KEY, "{not json");
  assert.deepEqual(loadCustomEmojis(storage), []);
  memory.set(CUSTOM_EMOJI_STORAGE_KEY, JSON.stringify({ a: 1 }));
  assert.deepEqual(loadCustomEmojis(storage), []);
  memory.set(CUSTOM_EMOJI_STORAGE_KEY, JSON.stringify(["🔥", "🔥", 7, "text", "⚽"]));
  assert.deepEqual(loadCustomEmojis(storage), ["🔥", "⚽"]);

  assert.doesNotThrow(() =>
    saveCustomEmojis(["🦄"], {
      setItem: () => {
        throw new Error("blocked");
      },
    })
  );
  assert.deepEqual(
    loadCustomEmojis({
      getItem: () => {
        throw new Error("blocked");
      },
    }),
    []
  );
});
