import { useEffect, useState, type ReactNode } from "react";
import { User } from "lucide-react";

import { greetingForHour } from "../lib/greeting";

export interface HomeGreetingProfile {
  displayName?: string | null;
  email?: string | null;
  photoURL?: string | null;
}

/**
 * Home-screen welcome row for phone and tablet: circular Profile avatar
 * button (opens Account settings) with a time-of-day greeting beside it.
 */
export function HomeGreeting({
  language,
  isLight,
  identity,
  profile = null,
  onOpenAccount,
  trailing,
}: {
  language: "mm" | "en";
  isLight: boolean;
  /** Google account display name or email. Shown under the greeting. */
  identity?: string | null;
  /** Signed-in profile for rendering avatar photo / initial. */
  profile?: HomeGreetingProfile | null;
  /** Opens Settings > Account when the profile avatar is tapped. */
  onOpenAccount?: () => void;
  /** Optional control pinned to the far end of the row (home search/bell). */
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
  const initial = (
    profile?.displayName?.[0] ||
    profile?.email?.[0] ||
    accountLabel[0] ||
    ""
  ).toUpperCase();

  const avatar = (
    <span className="relative flex h-11 w-11 shrink-0 items-center justify-center">
      <span
        className={`flex h-11 w-11 items-center justify-center overflow-hidden rounded-full text-[15px] font-bold transition ${
          profile
            ? isLight
              ? "bg-[#10B981]/14 text-[#10B981] ring-1 ring-[#10B981]/35"
              : "bg-[#10B981]/20 text-[#6ee7b7] ring-1 ring-[#10B981]/40"
            : isLight
            ? "bg-black/[0.06] text-[#3a3a3c] ring-1 ring-black/[0.08]"
            : "bg-white/[0.08] text-[#e5e5ea] ring-1 ring-white/[0.12]"
        }`}
      >
        {profile?.photoURL ? (
          <img
            src={profile.photoURL}
            alt={accountLabel || "Account"}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        ) : profile && initial ? (
          <span>{initial}</span>
        ) : (
          <User className="h-[20px] w-[20px]" strokeWidth={2} />
        )}
      </span>
      {profile && (
        <span
          className={`absolute bottom-0 right-0 h-3 w-3 rounded-full bg-[#10B981] ring-2 ${
            isLight ? "ring-[#f2f2f7]" : "ring-[#000000]"
          }`}
        />
      )}
    </span>
  );

  return (
    <div className="xl:hidden flex items-center gap-3 px-1" data-home-greeting>
      {onOpenAccount ? (
        <button
          type="button"
          onClick={onOpenAccount}
          title={
            profile?.email ||
            accountLabel ||
            (language === "mm" ? "အကောင့်ဝင်ရန်" : "Sign in")
          }
          aria-label={
            profile
              ? `${accountLabel || "Account"} — ${
                  language === "mm" ? "အကောင့်ကြည့်ရန်" : "View account"
                }`
              : language === "mm"
              ? "အကောင့်ဝင်ရန်"
              : "Sign in"
          }
          className="shrink-0 rounded-full transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50"
        >
          {avatar}
        </button>
      ) : (
        avatar
      )}
      <div className="min-w-0 flex-1">
        <p
          className={`text-[17px] sm:text-[18px] font-bold leading-snug tracking-tight ${
            isLight ? "text-[#111113]" : "text-[#f5f5f7]"
          }`}
        >
          {greeting}
        </p>
        {accountLabel && (
          <p
            className={`mt-0.5 truncate text-[13px] sm:text-[13.5px] leading-snug ${
              isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
            }`}
            title={profile?.email || accountLabel}
          >
            {accountLabel}
          </p>
        )}
      </div>
      {trailing && <div className="shrink-0">{trailing}</div>}
    </div>
  );
}
