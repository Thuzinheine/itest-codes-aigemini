/**
 * System text-size following (`Follow System` in Settings → Language).
 *
 * Two different mechanisms enlarge text on a device, and only one of them
 * needs an extra multiplier:
 *
 *  1. The root font size (`1rem`). Desktop browsers honour the browser/OS
 *     default font size here (16px at "Medium", 20px at "Large"), and our
 *     text utilities are already written in `rem` — so that change reaches
 *     the whole app by itself and must NOT be multiplied a second time.
 *  2. Platform text scaling that is not carried by `rem`: Android/iOS
 *     accessibility font scale (measured from the rendered line box of a
 *     `1rem` probe against the computed root size) and iOS/iPadOS Dynamic
 *     Type through the `-apple-system-body` font keyword.
 *
 * `detectSystemFont()` reports both: `rootRatio` for the readout, and
 * `extraRatio` which `resolveEffectiveFontScale()` folds into the app's single
 * `--font-scale` multiplier so PC, phone, and tablet all follow the device.
 */
import { clampFontScale, getTextScaleBaseline } from "./textScale";

type FontWindow = Window & typeof globalThis;

/** Browser root font size that `1rem` resolves to at the default setting. */
export const SYSTEM_FONT_BASELINE_PX = 16;
/** Default `-apple-system-body` size on iOS/iPadOS at stock Dynamic Type. */
const IOS_BODY_BASELINE_PX = 17;
const SYSTEM_RATIO_MIN = 0.75;
const SYSTEM_RATIO_MAX = 2.5;
const SYSTEM_FOLLOW_MIN = 0.85;
const SYSTEM_FOLLOW_MAX = 1.5;

export interface SystemFontEnv {
  window?: FontWindow | null;
  document?: Document | null;
}

export interface SystemFontDetection {
  /** Root font-size ratio (1 = 16px). Already carried by CSS `rem`. */
  rootRatio: number;
  /** Extra font scale beyond `rem` (platform font scaling / Dynamic Type). */
  extraRatio: number;
  /** Overall device text ratio as the app renders it (clamped to its max scale). */
  overallRatio: number;
}

const DEFAULT_DETECTION: SystemFontDetection = {
  rootRatio: 1,
  extraRatio: 1,
  overallRatio: 1,
};

function resolveEnv(env?: SystemFontEnv): { win: FontWindow; doc: Document } | null {
  const win =
    env !== undefined
      ? env.window ?? null
      : typeof window !== "undefined"
      ? (window as FontWindow)
      : null;
  const doc =
    env !== undefined
      ? env.document ?? null
      : typeof document !== "undefined"
      ? document
      : null;
  if (!win || !doc) return null;
  return { win, doc };
}

export function normalizeSystemFontRatio(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return 1;
  return Math.min(SYSTEM_RATIO_MAX, Math.max(SYSTEM_RATIO_MIN, value));
}

function isAppleTouchDevice(win: FontWindow): boolean {
  const nav = win.navigator;
  if (!nav) return false;
  const ua = nav.userAgent || "";
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (nav.platform === "MacIntel" && (nav.maxTouchPoints || 0) > 1)
  );
}

/** iOS/iPadOS Dynamic Type ratio for `-apple-system-body`, or 1 elsewhere. */
function measureAppleDynamicTypeRatio(doc: Document, win: FontWindow): number {
  if (!isAppleTouchDevice(win)) return 1;
  try {
    if (!doc.body) return 1;
    const supports = win.CSS && typeof win.CSS.supports === "function";
    if (!supports || !win.CSS.supports("font", "-apple-system-body")) return 1;
    const probe = doc.createElement("span");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText =
      "position:absolute;left:-9999px;top:0;visibility:hidden;pointer-events:none;" +
      "line-height:1;white-space:nowrap;font:-apple-system-body;";
    probe.textContent = "M";
    doc.body.appendChild(probe);
    const px = parseFloat(win.getComputedStyle(probe).fontSize);
    probe.remove();
    if (!Number.isFinite(px) || px <= 0) return 1;
    return px / IOS_BODY_BASELINE_PX;
  } catch {
    return 1;
  }
}

/** Rendered `1rem` line-box height relative to the computed root size. */
function measurePlatformFontBoost(doc: Document, win: FontWindow, rootPx: number): number {
  try {
    if (!doc.body) return 1;
    const probe = doc.createElement("span");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText =
      "position:absolute;left:-9999px;top:0;visibility:hidden;pointer-events:none;" +
      "font-size:1rem;line-height:1;padding:0;margin:0;border:0;white-space:nowrap;";
    probe.textContent = "M";
    doc.body.appendChild(probe);
    const height = probe.getBoundingClientRect().height;
    probe.remove();
    if (!Number.isFinite(height) || height <= 0 || rootPx <= 0) return 1;
    return height / rootPx;
  } catch {
    return 1;
  }
}

/** Measure the device's root ratio, platform boost, and overall text ratio. */
export function detectSystemFont(env?: SystemFontEnv): SystemFontDetection {
  const resolved = resolveEnv(env);
  if (!resolved) return { ...DEFAULT_DETECTION };
  const { win, doc } = resolved;

  let rootPx = SYSTEM_FONT_BASELINE_PX;
  try {
    const computed = parseFloat(win.getComputedStyle(doc.documentElement).fontSize);
    if (Number.isFinite(computed) && computed > 0) rootPx = computed;
  } catch {
    /* keep the 16px baseline */
  }
  const rootRatio = normalizeSystemFontRatio(rootPx / SYSTEM_FONT_BASELINE_PX);

  const probeBoost = measurePlatformFontBoost(doc, win, rootPx);
  const appleRatio = measureAppleDynamicTypeRatio(doc, win);
  const extraRatio = normalizeSystemFontRatio(Math.max(probeBoost, appleRatio));

  // Follow System scales the platform baseline by the device ratio:
  // rem already carries rootRatio, extraRatio adds platform boost beyond rem.
  const overallRatio = normalizeSystemFontRatio(rootRatio * extraRatio);

  return { rootRatio, extraRatio, overallRatio };
}

/** Extra device text-size ratio (beyond `rem`) relative to default. */
export function detectSystemFontRatio(env?: SystemFontEnv): number {
  return detectSystemFont(env).extraRatio;
}

/**
 * Effective `--font-scale` when Follow System is enabled.
 *
 * Uses the platform's comfortable baseline as "system 100%":
 *  - PC/desktop: 0.95 at system 100% (comfortable dense-data default)
 *  - Phone/tablet: 1.0 at system 100% (comfortable touch default)
 * then scales proportionally with the device's text-size ratio.
 */
export function systemFontRatioToScale(ratio: number): number {
  const scaled = normalizeSystemFontRatio(ratio) * getTextScaleBaseline();
  return Math.min(SYSTEM_FOLLOW_MAX, Math.max(SYSTEM_FOLLOW_MIN, scaled));
}

/** Manual slider value when Follow System is off, device-derived scale when on. */
export function resolveEffectiveFontScale(
  manualScale: number,
  followSystem: boolean,
  systemRatio: number
): number {
  return followSystem ? systemFontRatioToScale(systemRatio) : clampFontScale(manualScale);
}

/** Human-readable system ratio, e.g. 1.25 → 125. */
export function systemFontRatioToPercent(ratio: number): number {
  return Math.round(normalizeSystemFontRatio(ratio) * 100);
}

/**
 * Re-measure when the device text size can change (resize, rotation, focus,
 * returning to the tab, or root layout changing). Returns an unsubscribe fn.
 */
export function watchSystemFont(
  onChange: (detection: SystemFontDetection) => void,
  env?: SystemFontEnv
): () => void {
  const resolved = resolveEnv(env);
  if (!resolved) return () => {};
  const { win, doc } = resolved;
  let last = detectSystemFont({ window: win, document: doc });
  let frame: number | null = null;

  const run = () => {
    frame = null;
    const next = detectSystemFont({ window: win, document: doc });
    if (
      Math.abs(next.rootRatio - last.rootRatio) > 0.001 ||
      Math.abs(next.extraRatio - last.extraRatio) > 0.001 ||
      Math.abs(next.overallRatio - last.overallRatio) > 0.001
    ) {
      last = next;
      onChange(next);
    }
  };
  const schedule = () => {
    if (typeof win.requestAnimationFrame === "function") {
      if (frame !== null && typeof win.cancelAnimationFrame === "function") {
        win.cancelAnimationFrame(frame);
      }
      frame = win.requestAnimationFrame(run);
    } else {
      run();
    }
  };

  const windowEvents: Array<keyof WindowEventMap> = [
    "resize",
    "orientationchange",
    "focus",
    "pageshow",
  ];
  for (const name of windowEvents) win.addEventListener(name, schedule);
  doc.addEventListener("visibilitychange", schedule);

  let observer: ResizeObserver | null = null;
  try {
    if (typeof win.ResizeObserver === "function" && doc.documentElement) {
      observer = new win.ResizeObserver(schedule);
      observer.observe(doc.documentElement);
    }
  } catch {
    observer = null;
  }

  return () => {
    for (const name of windowEvents) win.removeEventListener(name, schedule);
    doc.removeEventListener("visibilitychange", schedule);
    if (observer) {
      try {
        observer.disconnect();
      } catch {
        /* ignore */
      }
    }
    if (frame !== null && typeof win.cancelAnimationFrame === "function") {
      win.cancelAnimationFrame(frame);
    }
  };
}
