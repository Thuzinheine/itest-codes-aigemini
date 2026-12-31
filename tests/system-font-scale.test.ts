import test from "node:test";
import assert from "node:assert/strict";
import {
  detectSystemFont,
  detectSystemFontRatio,
  normalizeSystemFontRatio,
  resolveEffectiveFontScale,
  systemFontRatioToPercent,
  systemFontRatioToScale,
  watchSystemFont,
  type SystemFontEnv,
} from "../src/lib/systemFontScale";
import {
  TEXT_SCALE_BASELINE_DESKTOP,
  TEXT_SCALE_BASELINE_MOBILE,
  migrateLegacyScaleToPercent,
  resolveFontScaleFromPercent,
  TEXT_SCALE_MAX,
  TEXT_SCALE_MIN,
  fontScaleToPercent,
  getTextScaleBaseline,
  isDesktopLikeDevice,
} from "../src/lib/textScale";

function fakeEnv(options: {
  rootPx: number;
  probeHeight: number;
  ua?: string;
  applePx?: number;
}): SystemFontEnv {
  const root = { nodeName: "HTML" };
  let lastProbe: { style: { cssText: string } } | null = null;
  const fakeDoc = {
    documentElement: root,
    body: {
      appendChild(el: { style: { cssText: string } }) {
        lastProbe = el;
      },
    },
    createElement() {
      return {
        style: { cssText: "" },
        textContent: "",
        setAttribute() {},
        remove() {},
        getBoundingClientRect() {
          return { height: options.probeHeight };
        },
      };
    },
    addEventListener() {},
    removeEventListener() {},
  };
  const fakeWin = {
    navigator: { userAgent: options.ua ?? "Mozilla/5.0 Desktop", platform: "Win32", maxTouchPoints: 0 },
    CSS: { supports: () => options.applePx !== undefined },
    getComputedStyle(el: unknown) {
      if (el === root) return { fontSize: `${options.rootPx}px` };
      if (lastProbe && el === lastProbe && /-apple-system-body/.test(lastProbe.style.cssText)) {
        return { fontSize: `${options.applePx}px` };
      }
      return { fontSize: `${options.rootPx}px` };
    },
    addEventListener() {},
    removeEventListener() {},
  };
  return {
    window: fakeWin as unknown as NonNullable<SystemFontEnv["window"]>,
    document: fakeDoc as unknown as NonNullable<SystemFontEnv["document"]>,
  };
}

test("resolveEffectiveFontScale uses the manual scale when Follow System is off", () => {
  assert.equal(resolveEffectiveFontScale(1.05, false, 1.4), 1.05);
  assert.equal(resolveEffectiveFontScale(0.95, false, 0.8), 0.95);
  // Manual values are still clamped to the slider range.
  assert.equal(resolveEffectiveFontScale(3, false, 1), TEXT_SCALE_MAX);
  assert.equal(resolveEffectiveFontScale(0.1, false, 1), TEXT_SCALE_MIN);
});

test("resolveEffectiveFontScale follows the platform ratio when Follow System is on", () => {
  // No extra platform scaling: desktop baseline (0.95) at system 100%.
  // (Node test env has no window.matchMedia, so baseline resolves to desktop.)
  assert.equal(getTextScaleBaseline(), TEXT_SCALE_BASELINE_DESKTOP);
  assert.equal(resolveEffectiveFontScale(1.15, true, 1), TEXT_SCALE_BASELINE_DESKTOP);
  // A larger device font scale raises the multiplier proportionally, capped at 1.5x.
  const large = resolveEffectiveFontScale(0.9, true, 1.25);
  assert.equal(large, 1.1875);
  assert.equal(resolveEffectiveFontScale(0.9, true, 10), 1.5);
  assert.equal(resolveEffectiveFontScale(0.9, true, 0.1), TEXT_SCALE_MIN);
  // The manual value is ignored while following the system.
  assert.equal(
    resolveEffectiveFontScale(1.2, true, 1.1),
    resolveEffectiveFontScale(0.85, true, 1.1)
  );
});

test("a larger browser root font is reported but not multiplied twice", () => {
  // Desktop browser default font size set to 20px ("Large"): 1rem is already 20px,
  // so the extra multiplier stays at the desktop baseline (not 1.0 raw).
  const detection = detectSystemFont(fakeEnv({ rootPx: 20, probeHeight: 20 }));
  assert.equal(detection.rootRatio, 1.25);
  assert.equal(detection.extraRatio, 1);
  assert.equal(detection.overallRatio, 1.25);
  assert.equal(resolveEffectiveFontScale(0.9, true, detection.extraRatio), TEXT_SCALE_BASELINE_DESKTOP);
  assert.equal(systemFontRatioToPercent(detection.overallRatio), 125);
});

test("platform font scaling beyond rem becomes the extra multiplier", () => {
  // Android-style text scaling: computed root stays 16px while a 1rem probe renders at 20.8px.
  const detection = detectSystemFont(
    fakeEnv({ rootPx: 16, probeHeight: 20.8 })
  );
  assert.equal(detection.rootRatio, 1);
  assert.ok(Math.abs(detection.extraRatio - 1.3) < 0.0001);
  assert.equal(detectSystemFontRatio(fakeEnv({ rootPx: 16, probeHeight: 20.8 })), detection.extraRatio);
  assert.equal(
    resolveEffectiveFontScale(0.9, true, detection.extraRatio),
    systemFontRatioToScale(1.3)
  );
  assert.ok(systemFontRatioToPercent(detection.overallRatio) > 100);
});

test("iOS Dynamic Type ratio is picked up on Apple touch devices only", () => {
  const ios = fakeEnv({
    rootPx: 16,
    probeHeight: 16,
    ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",
    applePx: 21.25,
  });
  const detection = detectSystemFont(ios);
  assert.ok(Math.abs(detection.extraRatio - 1.25) < 0.0001);
  assert.equal(systemFontRatioToPercent(detection.overallRatio), 125);
  // In Node (no window), platform baseline resolves to desktop (0.95).
  // Applied scale = desktop baseline * ratio.
  assert.ok(
    Math.abs(systemFontRatioToScale(detection.extraRatio) - TEXT_SCALE_BASELINE_DESKTOP * 1.25) < 0.0001
  );

  // Same probe sizes on a desktop UA ignore the Apple keyword.
  const desktop = detectSystemFont(
    fakeEnv({
      rootPx: 16,
      probeHeight: 16,
      ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
      applePx: 21.25,
    })
  );
  assert.equal(desktop.rootRatio, 1);
  assert.equal(desktop.extraRatio, 1);
  assert.equal(desktop.overallRatio, 1);
});

test("normalizeSystemFontRatio and percent readout tolerate bad values", () => {
  assert.equal(normalizeSystemFontRatio(1.15), 1.15);
  assert.equal(normalizeSystemFontRatio(NaN), 1);
  assert.equal(normalizeSystemFontRatio(-2), 1);
  assert.equal(normalizeSystemFontRatio(99), 2.5);
  assert.equal(normalizeSystemFontRatio(0.1), 0.75);
  assert.equal(systemFontRatioToPercent(1.25), 125);
  assert.equal(systemFontRatioToPercent(1), 100);
});

test("detection returns defaults without a DOM and watchSystemFont is a safe no-op", () => {
  assert.deepEqual(detectSystemFont(), { rootRatio: 1, extraRatio: 1, overallRatio: 1 });
  assert.equal(detectSystemFont({ window: null, document: null }).extraRatio, 1);
  const stop = watchSystemFont(() => {
    throw new Error("should not fire without a DOM");
  });
  assert.doesNotThrow(() => stop());
  assert.doesNotThrow(() => stop());
});

test("platform baseline: desktop uses 0.95 as 100%, phone/tablet uses 1.0 as 100%", () => {
  const g = globalThis as any;
  const prev = g.window;
  try {
    // Desktop / fine pointer
    g.window = { matchMedia: (q: string) => ({ matches: q.includes("pointer: fine") }) };
    assert.equal(isDesktopLikeDevice(), true);
    assert.equal(getTextScaleBaseline(), TEXT_SCALE_BASELINE_DESKTOP);
    assert.equal(getTextScaleBaseline(), 0.95);
    assert.equal(fontScaleToPercent(0.95), 100);
    assert.equal(fontScaleToPercent(1.0), 105);
    assert.equal(systemFontRatioToScale(1), 0.95);

    // Phone/tablet / coarse pointer
    g.window = { matchMedia: (_q: string) => ({ matches: false }) };
    assert.equal(isDesktopLikeDevice(), false);
    assert.equal(getTextScaleBaseline(), TEXT_SCALE_BASELINE_MOBILE);
    assert.equal(getTextScaleBaseline(), 1.0);
    assert.equal(fontScaleToPercent(1.0), 100);
    assert.equal(fontScaleToPercent(1.05), 105);
    assert.equal(systemFontRatioToScale(1), 1.0);

    // Cross-device 100% must stay 100% (legacy 1.05 also migrates to 100%)
    g.window = { matchMedia: (q: string) => ({ matches: q.includes("pointer: fine") }) };
    assert.equal(migrateLegacyScaleToPercent(1.05), 100);
    assert.equal(resolveFontScaleFromPercent(100), TEXT_SCALE_BASELINE_DESKTOP);
    assert.equal(fontScaleToPercent(resolveFontScaleFromPercent(100)), 100);
  } finally {
    if (prev === undefined) delete g.window;
    else g.window = prev;
  }
});
