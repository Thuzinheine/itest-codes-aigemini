/**
 * User-added emojis for the Quick emoji palettes (Text & Emojis editor and
 * Notice composer). Stored on this device in localStorage so a reader's own
 * picks are there again on the next visit.
 */
export const CUSTOM_EMOJI_STORAGE_KEY = "odds_custom_emoji_palette_v1";
export const MAX_CUSTOM_EMOJIS = 24;
const MAX_EMOJI_CODE_POINTS = 10;

/**
 * Emoji-only input: pictographs, skin-tone modifiers, flags, variation
 * selectors, ZWJ joins, keycap marks, and the tag characters used by
 * subdivision flags. Plain letters are never accepted.
 */
const EMOJI_ONLY_RE =
  /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|[0-9#*]|\u200D|\uFE0F|\u20E3|[\u{E0020}-\u{E007F}])+$/u;
const HAS_EMOJI_RE = /(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3)/u;

/** Return a cleaned emoji string, or null when the input is not emoji-only. */
export function normalizeCustomEmoji(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const compact = input.replace(/\s+/g, "");
  if (!compact) return null;
  if (Array.from(compact).length > MAX_EMOJI_CODE_POINTS) return null;
  if (!EMOJI_ONLY_RE.test(compact) || !HAS_EMOJI_RE.test(compact)) return null;
  return compact;
}

export type AddCustomEmojiResult =
  | { ok: true; list: string[]; emoji: string }
  | { ok: false; reason: "invalid" | "duplicate" | "full"; list: string[] };

/** Append a validated, non-duplicate emoji without mutating the input list. */
export function addCustomEmoji(
  list: readonly string[],
  input: unknown,
  builtIns: readonly string[] = []
): AddCustomEmojiResult {
  const emoji = normalizeCustomEmoji(input);
  if (!emoji) return { ok: false, reason: "invalid", list: [...list] };
  if (list.includes(emoji) || builtIns.includes(emoji)) {
    return { ok: false, reason: "duplicate", list: [...list] };
  }
  if (list.length >= MAX_CUSTOM_EMOJIS) {
    return { ok: false, reason: "full", list: [...list] };
  }
  return { ok: true, list: [...list, emoji], emoji };
}

export function removeCustomEmoji(list: readonly string[], emoji: string): string[] {
  return list.filter((item) => item !== emoji);
}

type ReadableStorage = Pick<Storage, "getItem">;
type WritableStorage = Pick<Storage, "setItem">;

export function loadCustomEmojis(storage?: ReadableStorage | null): string[] {
  try {
    const store = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
    if (!store) return [];
    const raw = store.getItem(CUSTOM_EMOJI_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: string[] = [];
    for (const item of parsed) {
      const emoji = normalizeCustomEmoji(item);
      if (!emoji || out.includes(emoji)) continue;
      if (out.length >= MAX_CUSTOM_EMOJIS) break;
      out.push(emoji);
    }
    return out;
  } catch {
    return [];
  }
}

export function saveCustomEmojis(
  list: readonly string[],
  storage?: WritableStorage | null
): void {
  try {
    const store = storage ?? (typeof window !== "undefined" ? window.localStorage : null);
    if (!store) return;
    const clean: string[] = [];
    for (const item of list) {
      const emoji = normalizeCustomEmoji(item);
      if (!emoji || clean.includes(emoji)) continue;
      if (clean.length >= MAX_CUSTOM_EMOJIS) break;
      clean.push(emoji);
    }
    store.setItem(CUSTOM_EMOJI_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    /* Private mode may refuse writes. */
  }
}
