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
