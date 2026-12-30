/**
 * The app's one text-size scale.
 *
 * A single number (`--font-scale`, 0.85–1.25) multiplies every text utility in
 * `index.css`, so one setting moves the whole shell together.
 *
 * BASELINE (shown as "100%") is platform-aware:
 *  - PC / desktop (fine pointer): 0.95 (comfortable dense-data size)
 *  - Phone / tablet (coarse pointer): 1.05 (comfortable touch size)
 *
 * The reason for the offset: 1rem of Figtree/Z06-Walone is optically larger
 * than the size the dense odds grids want, so the comfortable size sits below
 * raw 1.0 on desktop. Presenting the comfortable size as "100%" keeps the
 * reading simple — the default is 100%, and anything above it is the reader
 * asking for more — while the 0.85 floor still gives room below it.
 */

/** Lowest readable scale; the slider cannot go below this. */
export const TEXT_SCALE_MIN = 0.85;
/** Largest scale the layout holds without clipping the 4-column odds strip. */
export const TEXT_SCALE_MAX = 1.25;
/** Slider step; also the rounding grid for every stored value. */
export const TEXT_SCALE_STEP = 0.05;

/** Legacy single baseline (pre platform-aware default). Kept for migration. */
export const LEGACY_TEXT_SCALE_BASELINE = 0.9;
/** Comfortable 100% baseline for PC/desktop. */
export const TEXT_SCALE_BASELINE_DESKTOP = 0.95;
/** Comfortable 100% baseline for phone/tablet. */
export const TEXT_SCALE_BASELINE_MOBILE = 1.05;

/** True for PC/desktop-class pointers; false for phone/tablet touch devices. */
export function isDesktopLikeDevice(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  // Fine pointer + hover is the clearest desktop signal (mouse/trackpad).
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) return true;
  // Any fine pointer (e.g. laptop with touch+mouse) counts as desktop.
  if (window.matchMedia("(pointer: fine)").matches) return true;
  return false;
}

/** The scale that is labelled 100% for the current device class. */
export function getTextScaleBaseline(): number {
  return isDesktopLikeDevice() ? TEXT_SCALE_BASELINE_DESKTOP : TEXT_SCALE_BASELINE_MOBILE;
}

/**
 * Platform baseline, kept as a live getter-compatible constant name for
 * existing imports. Prefer `getTextScaleBaseline()` in new code.
 */
export const TEXT_SCALE_BASELINE = TEXT_SCALE_BASELINE_DESKTOP;

/** Slider stops, ascending, always including the baseline. */
export const TEXT_SCALE_STOPS = [
  0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.15, 1.2, 1.25,
] as const;

/** Snap any value onto the slider grid, inside the supported range. */
export function clampFontScale(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return getTextScaleBaseline();
  const clamped = Math.min(TEXT_SCALE_MAX, Math.max(TEXT_SCALE_MIN, value));
  return Math.round(clamped * 20) / 20;
}

/** True when the value is the platform default scale (shown as 100%). */
export function isDefaultFontScale(value: number): boolean {
  return Math.abs(value - getTextScaleBaseline()) < 0.001;
}

/**
 * Scale to the percentage the reader sees.
 * Desktop baseline 0.95 → 100%, 1.0 → 105%.
 * Phone/tablet baseline 1.0 → 100%, 1.05 → 105%.
 */
export function fontScaleToPercent(value: number, baseline = getTextScaleBaseline()): number {
  // Nearest 5 so the readout lands on 95 / 100 / 105 / 110 …
  const raw = (value / baseline) * 100;
  return Math.round(raw / 5) * 5;
}

/** Inverse of {@link fontScaleToPercent}, snapped back onto the slider grid. */
export function percentToFontScale(percent: number, baseline = getTextScaleBaseline()): number {
  return clampFontScale((percent / 100) * baseline);
}

/** How far above/below the baseline the current size sits, in percent. */
export function fontScaleDeltaPercent(value: number): number {
  return fontScaleToPercent(value) - 100;
}

/**
 * Migrate a legacy raw font-scale value to a device-independent percent.
 * 100 = "default on this device" (resolves to each device's own baseline).
 */
export function migrateLegacyScaleToPercent(raw: number): number {
  // Known defaults from old versions -> treat as 100% (device default).
  if (Math.abs(raw - LEGACY_TEXT_SCALE_BASELINE) < 0.001) return 100; // old global 0.9
  if (Math.abs(raw - TEXT_SCALE_BASELINE_DESKTOP) < 0.001) return 100; // desktop default 0.95
  if (Math.abs(raw - 1.0) < 0.001) return 100; // old mobile default 1.0
  if (Math.abs(raw - TEXT_SCALE_BASELINE_MOBILE) < 0.001) return 100; // mobile default 1.05
  // Explicit custom choice: preserve its desktop-relative meaning.
  return fontScaleToPercent(raw, TEXT_SCALE_BASELINE_DESKTOP);
}

/** Resolve a stored percent to a raw scale for the current device. */
export function resolveFontScaleFromPercent(percent: unknown): number {
  if (typeof percent !== "number" || !Number.isFinite(percent)) return getTextScaleBaseline();
  return percentToFontScale(percent, getTextScaleBaseline());
}

/** One step up or down the slider, never leaving the supported range. */
export function stepFontScale(value: number, direction: 1 | -1): number {
  const moved = value + direction * TEXT_SCALE_STEP;
  return clampFontScale(Math.round(moved * 20) / 20);
}

/** Short word for the current size, used beside the percentage. */
export function fontScaleLabel(value: number, mm: boolean): string {
  const baseline = getTextScaleBaseline();
  if (value < baseline - 0.001) return mm ? "သေး" : "Small";
  if (value > baseline + 0.25) return mm ? "ပိုကြီး" : "XL";
  if (value > baseline + 0.1) return mm ? "ကြီး" : "Large";
  if (value > baseline + 0.001) return mm ? "နည်းနည်းကြီး" : "Large+";
  return mm ? "ပုံမှန်" : "Default";
}

/** Position of a scale on the 0–100 slider track. */
export function fontScaleToTrackPercent(value: number): number {
  const span = TEXT_SCALE_MAX - TEXT_SCALE_MIN;
  return Math.min(100, Math.max(0, ((value - TEXT_SCALE_MIN) / span) * 100));
}
