import { useEffect, useState, type ReactNode } from "react";

import { BrandLogo } from "./BrandLogo";
import { greetingForHour } from "../lib/greeting";

/**
 * Home-screen-only welcome row for phone and tablet: our mark with a
 * time-of-day greeting beside it, read from the device's own clock.
 * Re-checks on focus / tab return so the greeting rolls over promptly.
 */
export function HomeGreeting({
  language,
  isLight,
  identity,
  trailing,
}: {
  language: "mm" | "en";
  isLight: boolean;
  /** Google account display name, or "Guest". Shown under the greeting. */
  identity?: string | null;
  /** Optional control pinned to the far end of the row (home search button). */
  trailing?: ReactNode;
}) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, []);

  const greeting = greetingForHour(now.getHours(), language);
  const accountLabel = identity?.trim() || "";

  return (
    <div className="xl:hidden flex items-center gap-3 px-1" data-home-greeting>
      <BrandLogo size={44} className="h-10 w-10 sm:h-11 sm:w-11" />
      <div className="min-w-0 flex-1">
        <p
          className={`text-[17px] sm:text-lg font-bold leading-snug tracking-tight ${
            isLight ? "text-slate-900" : "text-slate-100"
          }`}
        >
          {greeting}
        </p>
        {accountLabel && (
          <p
            className={`mt-0.5 truncate text-[13px] sm:text-sm leading-snug ${
              isLight ? "text-slate-500" : "text-slate-400"
            }`}
            title={accountLabel}
          >
            {accountLabel}
          </p>
        )}
      </div>
      {trailing && <div className="shrink-0">{trailing}</div>}
    </div>
  );
}
