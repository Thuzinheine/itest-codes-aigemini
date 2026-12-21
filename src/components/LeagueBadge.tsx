import { useState } from "react";

import {
  LEAGUE_BADGE_BASE,
  leagueMonogram,
  resolveLeagueBadgeFile,
} from "../lib/leagueBadges";

/**
 * Competition badge for a league header on the Team Names page.
 *
 * The artwork is public and keyless, so the `<img>` points straight at the
 * CDN — the same arrangement the Live column already uses for club crests,
 * and the reason `storage.lsmedia1.com` is in the CSP. No proxy: one badge
 * per league means a route hop would buy nothing.
 *
 * A league with no artwork is not an error case. The page must look finished
 * for a competition the user added a minute ago, so `leagueMonogram` draws a
 * two-letter mark from the league's own name and the slot keeps its size.
 * Only the monogram and the badge frame use palette tokens — the artwork
 * itself is fixed, like a club crest.
 */
export interface LeagueBadgeProps {
  /** Full registry label, e.g. "Italy Serie A". */
  league: string;
  /** Pixel box; the artwork is centred in it. */
  size?: number;
  isLight: boolean;
  className?: string;
}

export function LeagueBadge({ league, size = 24, isLight, className = "" }: LeagueBadgeProps) {
  const [broken, setBroken] = useState(false);
  const file = resolveLeagueBadgeFile(league);
  const showArt = Boolean(file) && !broken;

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md ${
        // 12% padding reads as a badge, not a sticker, at every size used here.
        showArt ? "" : isLight ? "bg-slate-100 text-slate-600" : "bg-slate-800 text-slate-300"
      } ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {showArt ? (
        <img
          src={`${LEAGUE_BADGE_BASE}/${file}`}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          // Public artwork: the CDN answers either way, and there is no reason
          // to tell a third party which league the reader is looking at.
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          className="h-full w-full object-contain"
        />
      ) : (
        <span
          className="font-bold leading-none tabular-nums"
          style={{ fontSize: Math.max(9, Math.round(size * 0.36)) }}
        >
          {leagueMonogram(league)}
        </span>
      )}
    </span>
  );
}
