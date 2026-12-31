/**
 * Which Gemini model each scan speed reaches for, and which ids are gone.
 *
 * This lives outside server.ts so the presets can be tested without booting
 * Express. The rule that matters here is simple: every id below must still be
 * served by Google. The 2.5 generation is not — `gemini-2.5-flash`,
 * `gemini-2.5-flash-lite` and `gemini-2.5-pro` now answer HTTP 404 "no longer
 * available to new users", and `gemini-4-argon` 404s too. Leaving one of those
 * in a chain only costs a failed round trip on the way to a live model.
 */

export type ScanMode = "fast" | "balanced" | "accurate";

/** Gemini models Google still serves, ordered for reliability and speed. */
export const DEFAULT_GEMINI_MODELS = [
  "gemini-helium",
  "gemini-4-hydrogen",
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
];

/**
 * Ids Google no longer serves. Used as a hard filter, not a comment, so a
 * stale id from `GEMINI_MODELS`, KV state or an old preset can never reach the
 * request loop.
 */
export const RETIRED_GEMINI_MODEL_RE = /^gemini-2\.5(?:-|$)|^gemini-4-argon$/i;

export function isRetiredGeminiModel(model: string): boolean {
  return RETIRED_GEMINI_MODEL_RE.test(String(model || "").trim());
}

export function pruneRetiredGeminiModels(models: string[]): string[] {
  const kept = models.filter((model) => !isRetiredGeminiModel(model));
  return kept.length > 0 ? kept : DEFAULT_GEMINI_MODELS;
}

/**
 * Per-speed preset.
 *
 *   fast      lite → helium → hydrogen                 minimal thinking, no name re-read
 *   balanced  helium → hydrogen → 3.8-flash → lite     low thinking, name re-read on
 *   accurate  hydrogen → 3.8-flash → helium → lite     medium thinking, full sheet
 *
 * `gemini-3.8-flash` sits second on accurate because it is the strongest reader
 * that is still cheap ($0.83/1M vs $1.50 for helium); helium leads balanced
 * because it is the newest and the most reliable responder.
 */
export interface ScanModePreset {
  models: string[];
  thinkingLevel: string;
  fastFallback: boolean;
  hedgeMs: number;
  runNameCheck: boolean;
}

export const SCAN_MODE_PRESETS: Record<ScanMode, ScanModePreset> = {
  fast: {
    models: ["gemini-3.5-flash-lite", "gemini-helium", "gemini-4-hydrogen"],
    thinkingLevel: "minimal",
    fastFallback: true,
    hedgeMs: 3500,
    runNameCheck: false,
  },
  balanced: {
    models: ["gemini-helium", "gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.5-flash-lite"],
    thinkingLevel: "low",
    fastFallback: true,
    hedgeMs: 5500,
    runNameCheck: true,
  },
  accurate: {
    models: ["gemini-4-hydrogen", "gemini-3.8-flash", "gemini-helium", "gemini-3.5-flash-lite"],
    thinkingLevel: "medium",
    fastFallback: true,
    hedgeMs: 7000,
    runNameCheck: true,
  },
};

export function parseScanMode(value?: string): ScanMode | null {
  const mode = String(value || "").trim().toLowerCase();
  return mode === "fast" || mode === "balanced" || mode === "accurate" ? (mode as ScanMode) : null;
}

export function resolveScanMode(value?: string, envValue?: string): ScanMode {
  return parseScanMode(value) ?? parseScanMode(envValue) ?? "balanced";
}

/**
 * The chain a scan actually walks: the mode's own order first, then whatever
 * else the key can reach, so a dead model in the preset cannot strand a scan.
 */
export function scanModelChain(mode: ScanMode, available: string[]): string[] {
  const preset = SCAN_MODE_PRESETS[mode].models.filter((m) => available.includes(m));
  return [...preset, ...available.filter((m) => !preset.includes(m))];
}

/**
 * Team-name generation is a structured JSON lookup, so it leads with the fast
 * lite model instead of the scan order.
 */
export function teamNameModelChain(available: string[], configured: string[] = []): string[] {
  if (configured.length > 0) return configured;
  const preferredOrder = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-helium", "gemini-4-hydrogen"];
  const preferred = preferredOrder.filter((m) => available.includes(m));
  return [...preferred, ...available.filter((m) => !preferred.includes(m))];
}
