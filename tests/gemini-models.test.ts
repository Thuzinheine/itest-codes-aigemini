import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_GEMINI_MODELS,
  SCAN_MODE_PRESETS,
  isRetiredGeminiModel,
  pruneRetiredGeminiModels,
  resolveScanMode,
  scanModelChain,
  teamNameModelChain,
} from "../lib/gemini-models.ts";

describe("retired Gemini models", () => {
  it("rejects the whole 2.5 generation, including the two Google now 404s", () => {
    assert.equal(isRetiredGeminiModel("gemini-2.5-flash"), true);
    assert.equal(isRetiredGeminiModel("gemini-2.5-flash-lite"), true);
    assert.equal(isRetiredGeminiModel("gemini-2.5-pro"), true);
    assert.equal(isRetiredGeminiModel("gemini-4-argon"), true);
  });

  it("keeps live models, so the filter cannot blank out the chain", () => {
    for (const model of ["gemini-helium", "gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.5-flash-lite"]) {
      assert.equal(isRetiredGeminiModel(model), false, model);
    }
  });

  it("drops stale ids from an operator-supplied GEMINI_MODELS list", () => {
    const pruned = pruneRetiredGeminiModels([
      "gemini-2.5-flash",
      "gemini-helium",
      "gemini-2.5-flash-lite",
      "gemini-3.8-flash",
    ]);
    assert.deepEqual(pruned, ["gemini-helium", "gemini-3.8-flash"]);
  });

  it("falls back to the defaults when everything configured is retired", () => {
    assert.deepEqual(pruneRetiredGeminiModels(["gemini-2.5-flash"]), DEFAULT_GEMINI_MODELS);
  });

  it("never ships a retired model in the default chain or any preset", () => {
    for (const model of DEFAULT_GEMINI_MODELS) {
      assert.equal(isRetiredGeminiModel(model), false, model);
    }
    for (const [mode, preset] of Object.entries(SCAN_MODE_PRESETS)) {
      for (const model of preset.models) {
        assert.equal(isRetiredGeminiModel(model), false, `${mode}: ${model}`);
      }
    }
  });
});

describe("scan speed presets", () => {
  it("leads fast with the lite model and spends the least", () => {
    const fast = SCAN_MODE_PRESETS.fast;
    assert.equal(fast.models[0], "gemini-3.5-flash-lite");
    assert.equal(fast.thinkingLevel, "minimal");
    assert.equal(fast.runNameCheck, false);
    assert.equal(fast.hedgeMs, 3500);
  });

  it("leads balanced with helium and enables the name re-read", () => {
    const balanced = SCAN_MODE_PRESETS.balanced;
    assert.equal(balanced.models[0], "gemini-helium");
    assert.equal(balanced.thinkingLevel, "low");
    assert.equal(balanced.runNameCheck, true);
    // The stronger 3.8-flash is reachable before the lite last resort.
    assert.ok(balanced.models.indexOf("gemini-3.8-flash") < balanced.models.indexOf("gemini-3.5-flash-lite"));
  });

  it("leads accurate with hydrogen and waits the longest before hedging", () => {
    const accurate = SCAN_MODE_PRESETS.accurate;
    assert.equal(accurate.models[0], "gemini-4-hydrogen");
    assert.equal(accurate.runNameCheck, true);
    assert.ok(accurate.hedgeMs > SCAN_MODE_PRESETS.balanced.hedgeMs);
    assert.ok(accurate.hedgeMs > SCAN_MODE_PRESETS.fast.hedgeMs);
  });

  it("gives every mode a distinct lead model, so the setting actually changes behaviour", () => {
    const leads = (["fast", "balanced", "accurate"] as const).map((mode) => SCAN_MODE_PRESETS[mode].models[0]);
    assert.equal(new Set(leads).size, 3);
  });

  it("puts a dead preset model behind the live chain instead of stranding the scan", () => {
    // A key that only reaches helium: the mode order must collapse onto it.
    assert.deepEqual(scanModelChain("accurate", ["gemini-helium"]), ["gemini-helium"]);
    // Two live models, mode order first, everything else appended.
    assert.deepEqual(scanModelChain("fast", ["gemini-helium", "gemini-3.5-flash-lite"]), [
      "gemini-3.5-flash-lite",
      "gemini-helium",
    ]);
  });

  it("does not duplicate a model that appears in both the preset and the live chain", () => {
    const chain = scanModelChain("balanced", [...DEFAULT_GEMINI_MODELS]);
    assert.equal(chain.length, DEFAULT_GEMINI_MODELS.length);
    assert.equal(new Set(chain).size, chain.length);
  });

  it("orders the team-name chain lite first, since it is a JSON lookup", () => {
    assert.deepEqual(teamNameModelChain([...DEFAULT_GEMINI_MODELS]), [
      "gemini-3.5-flash-lite",
      "gemini-3.8-flash",
      "gemini-helium",
      "gemini-4-hydrogen",
    ]);
  });

  it("honours an explicit team-name list over the derived order", () => {
    assert.deepEqual(teamNameModelChain(DEFAULT_GEMINI_MODELS, ["custom-model"]), ["custom-model"]);
  });
});

describe("resolveScanMode", () => {
  it("prefers the request value, then the environment, then balanced", () => {
    assert.equal(resolveScanMode("fast", "accurate"), "fast");
    assert.equal(resolveScanMode(undefined, "accurate"), "accurate");
    assert.equal(resolveScanMode("nonsense", "nonsense"), "balanced");
    assert.equal(resolveScanMode(undefined, undefined), "balanced");
  });
});
