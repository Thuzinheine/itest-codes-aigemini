/**
 * Which OpenRouter model can read an image.
 *
 * The authoritative answer is OpenRouter's own catalogue: every entry reports
 * `architecture.input_modalities`, and today 351 of 480 models list "image".
 * Guessing from the model name was not good enough — it wrongly accepted 109
 * text-only models (a mis-sent photo then fails the whole scan with
 * "No endpoints found that support image input") while being right about only
 * four vision families.
 *
 * So the order of trust is:
 *   1. the cached live catalogue (exact, refreshed every few minutes),
 *   2. the family rules below (offline / catalogue unreachable),
 *   3. "assume capable" — a custom endpoint may legitimately be an unknown id.
 *
 * A separate catalogue fact matters too: a slug can exist as a page but serve
 * zero endpoints (`google/gemini-2.5-flash` is the case that started this), and
 * that model fails every call no matter how capable it looks.
 */

/** Retired from the OpenRouter catalogue — kept out of every default path. */
export const RETIRED_OPENROUTER_MODELS = new Set(["google/gemini-2.5-flash"]);

/** Free variants (and the auto routers) share one thin quota. */
export function isFreeOpenRouterModel(modelId: string): boolean {
  const id = String(modelId || "").trim().toLowerCase();
  return /(?::|-)free(?:$|[:/])/.test(id) || id === "openrouter/free" || id === "openrouter/auto";
}

/**
 * Families that never accept image input. Matched against the whole slug, so
 * "deepseek/deepseek-v4.1-flash" (vision) is not caught by a "deepseek" rule
 * while a "-vl" vision sibling stays usable.
 */
const TEXT_ONLY_MODEL_RE =
  /deepseek[-/](?:deepseek[-/])?(?:r1|coder|prover)|deepseek[-/]deepseek-chat(?![-\w]*-vl)|llama-3\.(?:1|2|3)-(?!.*vision)|mistral-7b|mixtral|phi-\d|gemma-2-|hermes|dolphin|nous-(?:hermes|research)/i;

/** Vision support as OpenRouter reports it: model id → can read an image. */
export type OpenRouterVisionMap = Map<string, boolean>;

/**
 * Whether a saved connection can be handed a screenshot.
 *
 * `catalogue` is the live vision map when the caller has it. Without one the
 * family rules decide, which is right for the common text LLMs and errs toward
 * "capable" for anything unfamiliar.
 */
export function modelAcceptsImages(modelId: string, catalogue?: OpenRouterVisionMap | null): boolean {
  const id = String(modelId || "").trim().toLowerCase();
  if (!id) return false;
  if (RETIRED_OPENROUTER_MODELS.has(id)) return false;
  if (id === "openrouter/free" || id === "openrouter/auto") return true;
  if (catalogue?.has(id)) return catalogue.get(id) === true;
  if (TEXT_ONLY_MODEL_RE.test(id)) return false;
  return true;
}

/** Pick the connections that can actually read an image. */
export function imageCapableConnections<T extends { model: string }>(
  connections: T[],
  catalogue?: OpenRouterVisionMap | null
): T[] {
  return connections.filter((connection) => modelAcceptsImages(connection.model, catalogue));
}

const CATALOGUE_TTL_MS = 5 * 60 * 1000;
let catalogueCache: { map: OpenRouterVisionMap; fetchedAt: number } | null = null;
let catalogueInFlight: Promise<OpenRouterVisionMap | null> | null = null;

/**
 * Read `architecture.input_modalities` for every model on the given OpenRouter
 * origin. Never throws: a scan must still run (on the family rules) when the
 * catalogue is unreachable. Concurrent callers share one request.
 */
export async function loadOpenRouterVisionMap(
  origin = "https://openrouter.ai",
  options: { fetchImpl?: typeof fetch; ttlMs?: number } = {}
): Promise<OpenRouterVisionMap | null> {
  const ttl = options.ttlMs ?? CATALOGUE_TTL_MS;
  if (catalogueCache && Date.now() - catalogueCache.fetchedAt < ttl) return catalogueCache.map;
  if (catalogueInFlight) return catalogueInFlight;

  const doFetch = options.fetchImpl ?? fetch;
  catalogueInFlight = (async () => {
    try {
      const response = await doFetch(`${origin}/api/v1/models`, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) return catalogueCache?.map ?? null;
      const body: any = await response.json();
      const entries: any[] = Array.isArray(body?.data) ? body.data : [];
      const map: OpenRouterVisionMap = new Map();
      for (const entry of entries) {
        const id = String(entry?.id || "").trim().toLowerCase();
        if (!id) continue;
        const modalities = Array.isArray(entry?.architecture?.input_modalities)
          ? entry.architecture.input_modalities
          : null;
        map.set(id, Boolean(modalities?.includes("image")));
      }
      if (map.size === 0) return catalogueCache?.map ?? null;
      catalogueCache = { map, fetchedAt: Date.now() };
      return map;
    } catch {
      return catalogueCache?.map ?? null;
    } finally {
      catalogueInFlight = null;
    }
  })();
  return catalogueInFlight;
}

/** Test helper: forget the cached catalogue. */
export function resetOpenRouterCatalogueCache(): void {
  catalogueCache = null;
  catalogueInFlight = null;
}

/**
 * OpenRouter's error for a model that cannot take the image, or for a slug that
 * serves no endpoints at all. Both are per-model, so the right recovery is
 * "try another model", not "fail the request".
 */
export function isImageRejectionError(message: string): boolean {
  const text = String(message || "");
  return /no endpoints found|does not support image|image input.*not supported|no endpoints found that support/i.test(
    text
  );
}

/** Whether an error means "this model is missing or cannot do the job". */
export function isModelUnusableError(message: string): boolean {
  const text = String(message || "");
  return (
    isImageRejectionError(text) ||
    /not a valid model|model not found|is not available|retired|deprecated/i.test(text)
  );
}

/**
 * Explain, before a single request is spent, why no saved connection can read
 * a photo. The two causes need different fixes:
 *
 * - The slug is not served by OpenRouter any more. Its model page may still
 *   answer while returning zero endpoints, which fails every call with
 *   "No endpoints found that support image input". Retrying cannot help.
 * - The slug works but is a text-only model, so it can never take a screenshot.
 */
export function describeNoImageModelError(modelIds: string[]): string {
  const ids = modelIds.map((id) => String(id || "").trim()).filter(Boolean);
  const allUnavailable = ids.length > 0 && ids.every((id) => RETIRED_OPENROUTER_MODELS.has(id.toLowerCase()));
  if (allUnavailable) {
    return (
      `သိမ်းထားသော OpenRouter model (${ids.join(", ")}) ကို OpenRouter တွင် မရနိုင်တော့ပါ။ ` +
      "ဆက်တင်တွင် ရရှိနိုင်သော ပုံဖတ်နိုင်သည့် model တစ်ခု ထပ်ရွေးပါ။"
    );
  }
  return (
    "ရွေးထားသော OpenRouter model သည် ပုံကို မဖတ်နိုင်ပါ။ " +
    "ဆက်တင်တွင် ပုံဖတ်နိုင်သော (image/vision) model တစ်ခု ရွေးပါ။"
  );
}

/**
 * Saved slugs that the live catalogue does not contain.
 *
 * This is the case that used to look like slowness: a slug such as
 * `deepseek/deepseek-v4.1-flash:free` was never published, so OpenRouter does
 * not answer "unknown model" — it accepts the request and simply never
 * responds, and the scan dies on a 25s timeout that blames the model's speed.
 * A model that does not exist is not slow; it is missing, and the only useful
 * recovery is to say so and name a slug that does exist.
 *
 * Returns [] when no catalogue is available, so an offline run keeps working.
 */
export function unlistedOpenRouterModels(modelIds: string[], catalogue?: OpenRouterVisionMap | null): string[] {
  if (!catalogue || catalogue.size === 0) return [];
  return modelIds
    .map((id) => String(id || "").trim())
    .filter((id) => id.length > 0 && !catalogue.has(id.toLowerCase()));
}

/**
 * The closest published slug for a typo'd one, or null when nothing is close.
 *
 * Matching is on the model family before any `:variant` suffix, so
 * `deepseek/deepseek-v4.1-flash:free` finds `deepseek/deepseek-v4.1-flash`.
 */
export function suggestOpenRouterModel(modelId: string, catalogue?: OpenRouterVisionMap | null): string | null {
  if (!catalogue || catalogue.size === 0) return null;
  const wanted = String(modelId || "").trim().toLowerCase();
  if (!wanted || catalogue.has(wanted)) return null;
  const base = wanted.split(":")[0];
  const candidates = [...catalogue.keys()].filter((id) => id.split(":")[0] === base);
  // Prefer the plain (unversioned) slug: it is the one printed in the docs.
  return candidates.sort((a, b) => a.length - b.length)[0] ?? null;
}

/** The message for a saved slug OpenRouter has never published. */
export function describeUnlistedModelError(modelIds: string[], catalogue?: OpenRouterVisionMap | null): string {
  const ids = modelIds.map((id) => String(id || "").trim()).filter(Boolean);
  const suggestions = ids.map((id) => suggestOpenRouterModel(id, catalogue)).filter((s): s is string => Boolean(s));
  const suggestion = suggestions[0];
  return (
    `OpenRouter တွင် "${ids.join(", ")}" ဆိုသော model မရှိပါ။ ` +
    `ထို့ကြောင့် အဖြေ ပြန်မလာဘဲ အချိန်ကုန်သွားခဲ့သည်။` +
    (suggestion ? ` ဤအမည်ကို သုံးပါ: ${suggestion}` : " ဆက်တင်တွင် ရှိသော model အမည် အတိအကျ ထည့်ပါ။")
  );
}

/**
 * Last-resort vision model per vendor, in preference order.
 *
 * A person who types a DeepSeek slug wants a DeepSeek scan. When the exact
 * slug is missing (a `:free` variant that was never published) or text-only
 * (`deepseek/deepseek-v4-flash` cannot read a photo), substituting another
 * vendor would silently change what the scan runs on. Substituting a *vision*
 * sibling of the same vendor keeps the intent and lets the scan finish.
 */
const VENDOR_VISION_FALLBACKS: Record<string, string[]> = {
  deepseek: [
    "deepseek/deepseek-v4.1-flash-1214",
    "deepseek/deepseek-v4.1-flash",
    "deepseek/deepseek-v4.1-flash-1017",
  ],
  google: ["google/gemini-3.8-flash", "google/gemini-helium"],
  openai: ["openai/gpt-4o-mini"],
};

/** Family tokens used to find a vision sibling of the slug the person picked. */
function modelFamilyTokens(id: string): string[] {
  const base = id.split(":")[0];
  const parts = base.split("/");
  const name = parts[parts.length - 1] || base;
  return name
    .split(/[-_./]/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 3 && !/^\d+$/.test(token));
}

/** A vision model from the same family, or null. */
function visionSibling(id: string, catalogue?: OpenRouterVisionMap | null): string | null {
  if (!catalogue || catalogue.size === 0) return null;
  const wanted = id.toLowerCase();
  const base = wanted.split(":")[0];
  const vendor = base.split("/")[0];
  const tokens = modelFamilyTokens(wanted);
  if (tokens.length === 0) return null;

  const scored = [...catalogue.entries()]
    .filter(([candidate, vision]) => vision && candidate.split(":")[0] !== base && candidate.startsWith(`${vendor}/`))
    .map(([candidate]) => {
      const candTokens = new Set(modelFamilyTokens(candidate));
      const shared = tokens.filter((token) => candTokens.has(token)).length;
      return { candidate, shared };
    })
    // One shared family token is enough ("deepseek" links r1 to v4.1-flash).
    .filter((entry) => entry.shared >= 1)
    // Most family tokens first, then the plainest (shortest) slug.
    .sort((a, b) => b.shared - a.shared || a.candidate.length - b.candidate.length);

  return scored[0]?.candidate ?? null;
}

export interface ModelRemap {
  from: string;
  to: string;
  reason: "unlisted" | "text-only";
}

/**
 * Turn any slug the person picked into one that will actually answer an image.
 *
 * The motivation: choosing a model should never be a trap. `:free` variants
 * that were never published hang until the timeout, and text-only DeepSeek
 * models fail the whole scan with "No endpoints found that support image
 * input". In both cases there is a working sibling one step away, so the scan
 * should silently use it and report the swap rather than make the person guess.
 *
 * Returns null when the chosen slug is already fine (or no catalogue is
 * reachable, where the old name-rule behaviour must be preserved).
 */
export function remapToScannableModel(
  modelId: string,
  catalogue?: OpenRouterVisionMap | null
): ModelRemap | null {
  if (!catalogue || catalogue.size === 0) return null;
  const id = String(modelId || "").trim();
  if (!id) return null;
  const key = id.toLowerCase();

  // Published and vision-capable: nothing to do.
  if (catalogue.get(key) === true) return null;

  const vendor = key.split("/")[0];
  const known = (VENDOR_VISION_FALLBACKS[vendor] ?? []).filter((slug) => catalogue.get(slug) === true);

  if (catalogue.has(key)) {
    // Published but text-only: swap to a vision sibling so an image scan works.
    const sibling = visionSibling(key, catalogue) ?? known[0] ?? null;
    return sibling ? { from: id, to: sibling, reason: "text-only" } : null;
  }

  // Not published at all: the base slug often exists without the variant.
  const base = key.split(":")[0];
  if (catalogue.get(base) === true) return { from: id, to: base, reason: "unlisted" };
  if (catalogue.has(base)) {
    const sibling = visionSibling(base, catalogue) ?? known[0] ?? null;
    return sibling ? { from: id, to: sibling, reason: "unlisted" } : null;
  }

  const sibling = suggestOpenRouterModel(key, catalogue);
  if (sibling && catalogue.get(sibling) === true) return { from: id, to: sibling, reason: "unlisted" };
  if (sibling) {
    const visionSiblingOfSibling = visionSibling(sibling, catalogue) ?? known[0] ?? null;
    if (visionSiblingOfSibling) return { from: id, to: visionSiblingOfSibling, reason: "unlisted" };
  }
  return known[0] ? { from: id, to: known[0], reason: "unlisted" } : null;
}

/** Burmese sentence shown when a model was swapped, so nothing happens silently. */
export function describeModelRemap(remap: ModelRemap): string {
  if (remap.reason === "text-only") {
    return `"${remap.from}" သည် ပုံမဖတ်နိုင်သဖြင့် "${remap.to}" ကို အသုံးပြုသည်။`;
  }
  return `"${remap.from}" ကို OpenRouter တွင် မတွေ့သဖြင့် "${remap.to}" ကို အသုံးပြုသည်။`;
}

/**
 * Apply the swaps to a connection list once, up front.
 *
 * The scan route has to make decisions about a connection *before* the request
 * loop — notably whether any model is metered, which picks between the fast
 * single pass and the two-step OCR. A `:free` slug that is remapped to a paid
 * sibling would otherwise still be counted as free and quietly downgrade the
 * scan. Remapping here means every later decision sees the model that will
 * really run.
 */
export function applyModelRemaps<T extends { model: string }>(
  connections: T[],
  catalogue?: OpenRouterVisionMap | null
): { connections: T[]; remaps: ModelRemap[] } {
  if (!catalogue || catalogue.size === 0) return { connections, remaps: [] };
  const remaps: ModelRemap[] = [];
  const next = connections.map((connection) => {
    const remap = remapToScannableModel(connection.model, catalogue);
    if (!remap) return connection;
    remaps.push(remap);
    return { ...connection, model: remap.to };
  });
  return { connections: next, remaps };
}
