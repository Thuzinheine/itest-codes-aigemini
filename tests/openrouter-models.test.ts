import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  RETIRED_OPENROUTER_MODELS,
  applyModelRemaps,
  describeModelRemap,
  describeNoImageModelError,
  describeUnlistedModelError,
  imageCapableConnections,
  isFreeOpenRouterModel,
  isImageRejectionError,
  isModelUnusableError,
  loadOpenRouterVisionMap,
  modelAcceptsImages,
  remapToScannableModel,
  resetOpenRouterCatalogueCache,
  suggestOpenRouterModel,
  unlistedOpenRouterModels,
  type OpenRouterVisionMap,
} from "../lib/openrouter-models.ts";

/** A catalogue shaped like OpenRouter's /api/v1/models response. */
function fakeCatalogue(entries: Array<{ id: string; image?: boolean }>) {
  const data = entries.map((entry) => ({
    id: entry.id,
    architecture: { input_modalities: entry.image ? ["text", "image"] : ["text"] },
  }));
  return (async () =>
    new Response(JSON.stringify({ data }), {
      status: 200,
      headers: { "content-type": "application/json" },
    })) as unknown as typeof fetch;
}

beforeEach(() => resetOpenRouterCatalogueCache());

describe("modelAcceptsImages without a catalogue", () => {
  it("accepts the vision models the live catalogue offers", () => {
    for (const id of [
      "google/gemini-3.8-flash",
      "google/gemini-helium",
      "openai/gpt-4o-mini",
      "google/gemma-4-31b-it:free",
      "nvidia/nemotron-3.5-super-vl:free",
      "deepseek/deepseek-v4.1-flash",
      "openrouter/free",
      "openrouter/auto",
    ]) {
      assert.equal(modelAcceptsImages(id), true, `${id} should accept images`);
    }
  });

  it("rejects the text-only families it can recognise by name", () => {
    for (const id of [
      "deepseek/deepseek-r1",
      "deepseek/deepseek-coder",
      "deepseek/deepseek-chat",
      "meta-llama/llama-3.3-70b-instruct",
      "mistralai/mistral-7b-instruct",
      "google/gemma-2-27b-it",
    ]) {
      assert.equal(modelAcceptsImages(id), false, `${id} must not receive an image`);
    }
  });

  it("keeps a vision sibling of a recognised family usable", () => {
    assert.equal(modelAcceptsImages("deepseek/deepseek-vl2"), true);
    assert.equal(modelAcceptsImages("qwen/qwen2.5-vl-72b-instruct"), true);
  });

  it("treats a retired or empty model id as unusable", () => {
    for (const id of RETIRED_OPENROUTER_MODELS) {
      assert.equal(modelAcceptsImages(id), false);
    }
    assert.equal(modelAcceptsImages(""), false);
  });
});

describe("modelAcceptsImages with the live catalogue", () => {
  it("trusts the catalogue over the name rules, in both directions", async () => {
    const catalogue = await loadOpenRouterVisionMap("https://openrouter.ai", {
      fetchImpl: fakeCatalogue([
        // Name says "text reasoning", catalogue says it reads images.
        { id: "deepseek/deepseek-r1", image: true },
        // Unremarkable name, but text-only according to the catalogue.
        { id: "some-vendor/quiet-1", image: false },
        { id: "anthropic/claude-sonnet-5.5", image: true },
      ]),
    });
    assert.ok(catalogue);
    assert.equal(modelAcceptsImages("deepseek/deepseek-r1", catalogue), true);
    assert.equal(modelAcceptsImages("some-vendor/quiet-1", catalogue), false);
    assert.equal(modelAcceptsImages("anthropic/claude-sonnet-5.5", catalogue), true);
  });

  it("still refuses a retired slug the catalogue does not list", async () => {
    const catalogue = await loadOpenRouterVisionMap("https://openrouter.ai", {
      fetchImpl: fakeCatalogue([{ id: "google/gemini-3.8-flash", image: true }]),
    });
    assert.equal(modelAcceptsImages("google/gemini-2.5-flash", catalogue), false);
  });

  it("falls back to the name rules when the catalogue is unreachable", async () => {
    const failing = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    const catalogue = await loadOpenRouterVisionMap("https://openrouter.ai", { fetchImpl: failing });
    assert.equal(catalogue, null);
    assert.equal(modelAcceptsImages("deepseek/deepseek-r1", catalogue), false);
    assert.equal(modelAcceptsImages("google/gemini-3.8-flash", catalogue), true);
  });

  it("accepts DeepSeek v4.1 Flash, with and without the catalogue", async () => {
    // The "-flash" suffix is what keeps it out of the text-only deepseek rule;
    // a sloppy regex would reject the one model people actually scan with.
    for (const id of [
      "deepseek/deepseek-v4.1-flash",
      "deepseek/deepseek-v4.1-flash-1214",
      "deepseek/deepseek-v4.1-flash-1017",
    ]) {
      assert.equal(modelAcceptsImages(id), true, `${id} without catalogue`);
    }
    const catalogue = await loadOpenRouterVisionMap("https://openrouter.ai", {
      fetchImpl: fakeCatalogue([{ id: "deepseek/deepseek-v4.1-flash-1214", image: true }]),
    });
    assert.equal(modelAcceptsImages("deepseek/deepseek-v4.1-flash-1214", catalogue), true);
  });

  it("caches the catalogue so a scan does not refetch it", async () => {
    let calls = 0;
    const counting = (async () => {
      calls += 1;
      return new Response(JSON.stringify({ data: [{ id: "a/vision", architecture: { input_modalities: ["text", "image"] } }] }), {
        status: 200,
      });
    }) as unknown as typeof fetch;
    await loadOpenRouterVisionMap("https://openrouter.ai", { fetchImpl: counting });
    await loadOpenRouterVisionMap("https://openrouter.ai", { fetchImpl: counting });
    assert.equal(calls, 1);
  });
});

describe("imageCapableConnections", () => {
  it("keeps only the connections that can read the photo", async () => {
    const catalogue = await loadOpenRouterVisionMap("https://openrouter.ai", {
      fetchImpl: fakeCatalogue([
        { id: "google/gemini-3.8-flash", image: true },
        { id: "some-vendor/quiet-1", image: false },
      ]),
    });
    const kept = imageCapableConnections(
      [
        { model: "google/gemini-3.8-flash", key: "k1" },
        { model: "some-vendor/quiet-1", key: "k2" },
      ],
      catalogue
    );
    assert.deepEqual(kept.map((c) => c.key), ["k1"]);
  });
});

describe("isFreeOpenRouterModel", () => {
  it("recognises free variants and the auto routers", () => {
    assert.equal(isFreeOpenRouterModel("google/gemma-4-31b-it:free"), true);
    assert.equal(isFreeOpenRouterModel("openrouter/free"), true);
    assert.equal(isFreeOpenRouterModel("openrouter/auto"), true);
  });

  it("does not treat a paid model as free", () => {
    assert.equal(isFreeOpenRouterModel("google/gemini-3.8-flash"), false);
    assert.equal(isFreeOpenRouterModel("openai/gpt-4o-mini"), false);
  });
});

describe("isImageRejectionError", () => {
  it("recognises OpenRouter's refusal to take an image", () => {
    assert.equal(isImageRejectionError("OpenRouter: No endpoints found that support image input"), true);
    assert.equal(isImageRejectionError("this model does not support image input"), true);
  });

  it("leaves unrelated failures alone", () => {
    assert.equal(isImageRejectionError("OpenRouter returned an empty response."), false);
    assert.equal(isImageRejectionError("Insufficient credits"), false);
  });
});

describe("isModelUnusableError", () => {
  it("covers retired, missing and image-incapable models", () => {
    assert.equal(isModelUnusableError("No endpoints found that support image input"), true);
    assert.equal(isModelUnusableError("google/gemini-2.5-flash is not a valid model ID"), true);
    assert.equal(isModelUnusableError("model not found"), true);
  });

  it("does not flag a plain timeout", () => {
    assert.equal(isModelUnusableError("OpenRouter did not answer within 28s"), false);
  });
});

describe("describeNoImageModelError", () => {
  it("says the model is gone when every saved slug is retired", () => {
    const message = describeNoImageModelError(["google/gemini-2.5-flash"]);
    assert.match(message, /မရနိုင်တော့ပါ/);
    assert.match(message, /google\/gemini-2\.5-flash/);
  });

  it("says the model cannot read pictures when it is a real text model", () => {
    const message = describeNoImageModelError(["deepseek/deepseek-r1"]);
    assert.match(message, /ပုံကို မဖတ်နိုင်ပါ/);
    assert.doesNotMatch(message, /မရနိုင်တော့ပါ/);
  });

  it("falls back to the capability message for an empty list", () => {
    assert.match(describeNoImageModelError([]), /ပုံကို မဖတ်နိုင်ပါ/);
  });
});

/** A catalogue map built from the same live ids the app ships against. */
function liveMap(entries: Array<[string, boolean]>): OpenRouterVisionMap {
  return new Map(entries.map(([id, image]) => [id.toLowerCase(), image]));
}

const DEEPSEEK_MAP = liveMap([
  ["deepseek/deepseek-v4.1-flash", true],
  ["deepseek/deepseek-v4.1-flash-1214", true],
  ["deepseek/deepseek-v4.1-flash-1017", true],
  ["deepseek/deepseek-v4-flash", false],
  ["deepseek/deepseek-r1", false],
  ["google/gemini-3.8-flash", true],
  ["google/gemini-helium", true],
]);

describe("unlistedOpenRouterModels", () => {
  it("flags the never-published :free slug that used to hang the scan", () => {
    assert.deepEqual(unlistedOpenRouterModels(["deepseek/deepseek-v4.1-flash:free"], DEEPSEEK_MAP), [
      "deepseek/deepseek-v4.1-flash:free",
    ]);
  });

  it("keeps published slugs, whether vision or text-only", () => {
    assert.deepEqual(
      unlistedOpenRouterModels(["deepseek/deepseek-v4.1-flash", "deepseek/deepseek-r1"], DEEPSEEK_MAP),
      []
    );
  });

  it("does nothing without a catalogue, so an offline run still scans", () => {
    assert.deepEqual(unlistedOpenRouterModels(["anything/missing"], null), []);
  });
});

describe("suggestOpenRouterModel", () => {
  it("names the published slug when a :variant was invented", () => {
    assert.equal(suggestOpenRouterModel("deepseek/deepseek-v4.1-flash:free", DEEPSEEK_MAP), "deepseek/deepseek-v4.1-flash");
  });

  it("returns nothing when no family member exists", () => {
    assert.equal(suggestOpenRouterModel("deepseek/deepseek-v9-turbo", DEEPSEEK_MAP), null);
  });

  it("says the model is missing rather than calling it slow", () => {
    const message = describeUnlistedModelError(["deepseek/deepseek-v4.1-flash:free"], DEEPSEEK_MAP);
    assert.match(message, /မရှိပါ/);
    assert.match(message, /deepseek\/deepseek-v4\.1-flash/);
  });
});

describe("remapToScannableModel", () => {
  it("turns the invented :free slug into the published vision slug", () => {
    const remap = remapToScannableModel("deepseek/deepseek-v4.1-flash:free", DEEPSEEK_MAP);
    assert.deepEqual(remap, {
      from: "deepseek/deepseek-v4.1-flash:free",
      to: "deepseek/deepseek-v4.1-flash",
      reason: "unlisted",
    });
  });

  it("swaps a text-only DeepSeek for a vision sibling of the same vendor", () => {
    const remap = remapToScannableModel("deepseek/deepseek-r1", DEEPSEEK_MAP);
    assert.equal(remap?.reason, "text-only");
    assert.equal(remap?.to, "deepseek/deepseek-v4.1-flash");
  });

  it("stays out of the way when the chosen model is already vision-capable", () => {
    assert.equal(remapToScannableModel("deepseek/deepseek-v4.1-flash-1214", DEEPSEEK_MAP), null);
    assert.equal(remapToScannableModel("google/gemini-3.8-flash", DEEPSEEK_MAP), null);
  });

  it("does nothing without a catalogue, preserving the offline behaviour", () => {
    assert.equal(remapToScannableModel("deepseek/deepseek-v4.1-flash:free", null), null);
  });

  it("explains the swap in Burmese so nothing changes silently", () => {
    const unlisted = remapToScannableModel("deepseek/deepseek-v4.1-flash:free", DEEPSEEK_MAP)!;
    assert.match(describeModelRemap(unlisted), /မတွေ့သဖြင့်/);
    const textOnly = remapToScannableModel("deepseek/deepseek-r1", DEEPSEEK_MAP)!;
    assert.match(describeModelRemap(textOnly), /ပုံမဖတ်နိုင်သဖြင့်/);
  });
});

describe("applyModelRemaps", () => {
  it("remaps every connection and reports each swap once", () => {
    const { connections, remaps } = applyModelRemaps(
      [
        { model: "deepseek/deepseek-v4.1-flash:free", key: "a" },
        { model: "deepseek/deepseek-v4.1-flash-1214", key: "b" },
      ],
      DEEPSEEK_MAP
    );
    assert.deepEqual(
      connections.map((c) => c.model),
      ["deepseek/deepseek-v4.1-flash", "deepseek/deepseek-v4.1-flash-1214"]
    );
    assert.equal(remaps.length, 1);
    assert.equal(connections[1].key, "b", "untouched connections keep their other fields");
  });

  it("leaves the list alone when no catalogue is available", () => {
    const input = [{ model: "deepseek/deepseek-v4.1-flash:free" }];
    const { connections, remaps } = applyModelRemaps(input, null);
    assert.equal(connections, input);
    assert.deepEqual(remaps, []);
  });
});
