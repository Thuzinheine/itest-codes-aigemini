/**
 * The app's one text-size scale.
 *
 * A single number (`--font-scale`, 0.85–1.25) multiplies every text utility in
 * `index.css`, so one setting moves the whole shell together.
 *
 * BASELINE = 0.9, shown to the reader as "100%".
 *
 * The reason for the offset: 1rem of Figtree/Z06-Walone is optically larger
 * than the size the dense odds grids want, so the comfortable size sits at
 * 0.9 and not at 1.0. Presenting 0.9 as "100%" keeps the reading simple —
 * the default is 100%, and anything above it is the reader asking for more —
 * while the 0.85 floor still gives one "Smaller" step below it.
 */

/** Lowest readable scale; the slider cannot go below this. */
export const TEXT_SCALE_MIN = 0.85;
/** Largest scale the layout holds without clipping the 4-column odds strip. */
export const TEXT_SCALE_MAX = 1.25;
/** Slider step; also the rounding grid for every stored value. */
export const TEXT_SCALE_STEP = 0.05;
/** The scale that is labelled 100%. */
export const TEXT_SCALE_BASELINE = 0.9;

/** Slider stops, ascending, always including the baseline. */
export const TEXT_SCALE_STOPS = [
  0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.15, 1.2, 1.25,
] as const;

/** Snap any value onto the slider grid, inside the supported range. */
export function clampFontScale(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return TEXT_SCALE_BASELINE;
  const clamped = Math.min(TEXT_SCALE_MAX, Math.max(TEXT_SCALE_MIN, value));
  return Math.round(clamped * 20) / 20;
}

/** True when the value is the default scale (0.9, shown as 100%). */
export function isDefaultFontScale(value: number): boolean {
  return Math.abs(value - TEXT_SCALE_BASELINE) < 0.001;
}

/**
 * Scale to the percentage the reader sees.
 * 0.9 → 100%, 1.125 → 125%, 0.855 → 95%.
 */
export function fontScaleToPercent(value: number): number {
  // Nearest 5 so the readout lands on 95 / 100 / 105 / 110 … instead of the
  // 111% that a raw 1.0 ÷ 0.9 produces.
  const raw = (value / TEXT_SCALE_BASELINE) * 100;
  return Math.round(raw / 5) * 5;
}

/** Inverse of {@link fontScaleToPercent}, snapped back onto the slider grid. */
export function percentToFontScale(percent: number): number {
  return clampFontScale((percent / 100) * TEXT_SCALE_BASELINE);
}

/** How far above/below the baseline the current size sits, in percent. */
export function fontScaleDeltaPercent(value: number): number {
  return fontScaleToPercent(value) - 100;
}

/** One step up or down the slider, never leaving the supported range. */
export function stepFontScale(value: number, direction: 1 | -1): number {
  const moved = value + direction * TEXT_SCALE_STEP;
  return clampFontScale(Math.round(moved * 20) / 20);
}

/** Short word for the current size, used beside the percentage. */
export function fontScaleLabel(value: number, mm: boolean): string {
  if (value < TEXT_SCALE_BASELINE - 0.001) return mm ? "သေး" : "Small";
  if (value > TEXT_SCALE_BASELINE + 0.25) return mm ? "ပိုကြီး" : "XL";
  if (value > TEXT_SCALE_BASELINE + 0.1) return mm ? "ကြီး" : "Large";
  if (value > TEXT_SCALE_BASELINE + 0.001) return mm ? "နည်းနည်းကြီး" : "Large+";
  return mm ? "ပုံမှန်" : "Default";
}

/** Position of a scale on the 0–100 slider track. */
export function fontScaleToTrackPercent(value: number): number {
  const span = TEXT_SCALE_MAX - TEXT_SCALE_MIN;
  return Math.min(100, Math.max(0, ((value - TEXT_SCALE_MIN) / span) * 100));
}
