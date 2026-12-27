import test from "node:test";
import assert from "node:assert/strict";
import {
  ACTIVE_TAB_STORAGE_KEY,
  APP_TAB_IDS,
  buildTabHash,
  isAppTabId,
  loadStoredTab,
  parseTabFromHash,
  saveStoredTab,
} from "../src/lib/tabRouting";

test("parseTabFromHash accepts #tab=, bare, and encoded hashes", () => {
  assert.equal(parseTabFromHash("#tab=broadcast"), "broadcast");
  assert.equal(parseTabFromHash("tab=scan"), "scan");
  assert.equal(parseTabFromHash("#liveScores"), "liveScores");
  assert.equal(parseTabFromHash("#tab=%20history%20"), "history");
  assert.equal(parseTabFromHash("#foo=1&tab=settings"), "settings");
});

test("parseTabFromHash ignores empty and unknown tabs", () => {
  assert.equal(parseTabFromHash(""), null);
  assert.equal(parseTabFromHash("#"), null);
  assert.equal(parseTabFromHash("#tab="), null);
  assert.equal(parseTabFromHash("#tab=not-a-tab"), null);
  assert.equal(parseTabFromHash("#constructor"), null);
  assert.equal(parseTabFromHash("#__proto__"), null);
});

test("every app tab round-trips through buildTabHash and parseTabFromHash", () => {
  for (const tab of APP_TAB_IDS) {
    assert.equal(isAppTabId(tab), true);
    assert.equal(parseTabFromHash(buildTabHash(tab)), tab);
  }
  assert.equal(buildTabHash("broadcast"), "#tab=broadcast");
  assert.equal(isAppTabId("broadcast "), false);
});

test("loadStoredTab and saveStoredTab mirror the tab and tolerate failures", () => {
  const memory = new Map<string, string>();
  const storage = {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memory.set(key, value);
    },
  };
  assert.equal(loadStoredTab(storage), null);
  saveStoredTab("compare", storage);
  assert.equal(memory.get(ACTIVE_TAB_STORAGE_KEY), "compare");
  assert.equal(loadStoredTab(storage), "compare");

  assert.equal(
    loadStoredTab({
      getItem: () => {
        throw new Error("blocked");
      },
    }),
    null
  );
  assert.doesNotThrow(() =>
    saveStoredTab("scan", {
      setItem: () => {
        throw new Error("blocked");
      },
    })
  );
});
