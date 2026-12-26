import test from "node:test";
import assert from "node:assert/strict";

import { pushUnavailableReason } from "../src/lib/pushAlerts";
import { normalizePushPrefs } from "../src/lib/pushPrefs";

const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";

function withGlobals(
  env: {
    window?: Record<string, unknown>;
    navigator?: Record<string, unknown>;
  },
  run: () => void
) {
  const prevWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const prevNav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "window", {
    value: env.window,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "navigator", {
    value: env.navigator,
    configurable: true,
    writable: true,
  });
  try {
    run();
  } finally {
    if (prevWindow) Object.defineProperty(globalThis, "window", prevWindow);
    else delete (globalThis as { window?: unknown }).window;
    if (prevNav) Object.defineProperty(globalThis, "navigator", prevNav);
    else delete (globalThis as { navigator?: unknown }).navigator;
  }
}

test("plain http on a LAN address reports the HTTPS requirement", () => {
  withGlobals(
    {
      window: {
        isSecureContext: false,
        location: { protocol: "http:", hostname: "192.168.1.20" },
      },
      navigator: { userAgent: IPHONE_UA, standalone: false },
    },
    () => {
      assert.equal(pushUnavailableReason(), "https");
    }
  );
});

test("https page in an iPhone Safari tab blames Home Screen mode, not HTTPS", () => {
  withGlobals(
    {
      window: {
        isSecureContext: true,
        location: { protocol: "https:", hostname: "itest-codes-ai-pi.vercel.app" },
        matchMedia: () => ({ matches: false }),
      },
      navigator: { userAgent: IPHONE_UA },
    },
    () => {
      assert.equal(pushUnavailableReason(), "ios-home-screen");
    }
  );
});

test("https iPhone Home Screen app without Web Push (old iOS) stays generic", () => {
  withGlobals(
    {
      window: {
        isSecureContext: true,
        location: { protocol: "https:", hostname: "itest-codes-ai-pi.vercel.app" },
        matchMedia: () => ({ matches: true }),
      },
      navigator: { userAgent: IPHONE_UA, standalone: true },
    },
    () => {
      assert.equal(pushUnavailableReason(), "unsupported");
    }
  );
});

test("desktop Chrome over https without push support is generic, not HTTPS", () => {
  withGlobals(
    {
      window: {
        isSecureContext: true,
        location: { protocol: "https:", hostname: "itest-codes-ai-pi.vercel.app" },
      },
      navigator: { userAgent: CHROME_UA },
    },
    () => {
      assert.equal(pushUnavailableReason(), "unsupported");
    }
  );
});

test("a secure context that exposes PushManager is available", () => {
  withGlobals(
    {
      window: {
        isSecureContext: true,
        location: { protocol: "https:", hostname: "itest-codes-ai-pi.vercel.app" },
        serviceWorker: {},
        PushManager: function PushManager() {},
        Notification: function Notification() {},
      },
      navigator: { userAgent: IPHONE_UA, standalone: true, serviceWorker: {} },
    },
    () => {
      assert.equal(pushUnavailableReason(), null);
    }
  );
});

test("push preferences default desktopFallback to false and preserve true", () => {
  assert.equal(normalizePushPrefs({ enabled: true }).desktopFallback, false);
  assert.equal(
    normalizePushPrefs({ enabled: true, desktopFallback: true }).desktopFallback,
    true
  );
});
