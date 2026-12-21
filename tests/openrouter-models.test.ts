import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  RETIRED_OPENROUTER_MODELS,
  describeNoImageModelError,
  imageCapableConnections,
  isFreeOpenRouterModel,
  isImageRejectionError,
  isModelUnusableError,
  loadOpenRouterVisionMap,
  modelAcceptsImages,
  resetOpenRouterCatalogueCache,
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
