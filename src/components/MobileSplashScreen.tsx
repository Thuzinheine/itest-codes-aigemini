/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrandLogo } from "./BrandLogo";

interface MobileSplashScreenProps {
  isLight: boolean;
  language: "mm" | "en";
  appName: string;
  appSub: string;
  exiting: boolean;
}

/**
 * Native-feeling launch splash screen shown on mobile & tablet (below xl) on
 * cold open regardless of auth state or entry point (home-screen shortcut or
 * browser link). Reuses the orbiting luminous beam language from the Scan
 * buttons so the entire app shares one visual signature.
 */
export function MobileSplashScreen({
  isLight,
  language,
  appName,
  appSub,
  exiting,
}: MobileSplashScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={language === "mm" ? "စတင်ဖွင့်နေသည်" : "Loading application"}
      className={`splash-screen xl:hidden fixed inset-0 z-[100] flex flex-col items-center justify-center px-6 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] select-none transition-all duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        exiting ? "opacity-0 scale-[1.03] pointer-events-none" : "opacity-100 scale-100"
      } ${
        isLight
          ? "bg-[#fbfbf9] text-slate-900"
          : "bg-[#070b14] text-slate-100"
      }`}
    >
      {/* Subtle ambient glow behind the centered logo */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute h-64 w-64 rounded-full blur-3xl ${
          isLight ? "bg-fill/5" : "bg-emerald-500/12"
        }`}
      />

      <div className="relative flex flex-col items-center text-center">
        {/* Orbiting luminous beam ring echoing active Scan buttons */}
        <div className="splash-logo-orbit rounded-[28px]">
          <div className="splash-logo-inner rounded-[26px]">
            <BrandLogo size={58} className="drop-shadow-md" />
          </div>
        </div>

        <h1
          className={`mt-6 text-xl font-bold tracking-tight ${
            isLight ? "text-slate-900" : "text-white"
          }`}
        >
          {appName}
        </h1>
        <p
          className={`mt-1.5 text-sm font-medium ${
            isLight ? "text-slate-500" : "text-slate-400"
          }`}
        >
          {appSub}
        </p>
      </div>

      {/* Quiet bottom status caption */}
      <p
        className={`absolute bottom-[max(2rem,env(safe-area-inset-bottom))] text-xs font-medium tracking-wide animate-pulse ${
          isLight ? "text-slate-600" : "text-slate-500"
        }`}
      >
        {language === "mm" ? "စတင်ဖွင့်နေသည်…" : "Starting…"}
      </p>
    </div>
  );
}
