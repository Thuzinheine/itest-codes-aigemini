import { useEffect, useState } from "react";
import { Trophy } from "lucide-react";

import {
  LEAGUE_BADGE_BASE,
  leagueMonogram,
  resolveCachedLeagueBadgeFile,
  resolveLeagueBadgeFile,
  resolveLeagueCountryFlag,
  sanitizeLeagueBadgeFile,
} from "../lib/leagueBadges";

/**
 * Competition badge for a league header on the Team Names & Scan Result views.
 *
 * The artwork is public and keyless, so the `<img>` points straight at the
 * CDN — the same arrangement the Live column already uses for club crests,
 * and the reason `storage.lsmedia1.com` is in the CSP. No proxy: one badge
 * per league means a route hop would buy nothing.
 *
 * A league with no competition artwork (smaller domestic leagues such as
 * Vietnam V-League, Thailand Thai League or Myanmar National League) falls back
 * to the country flag so the slot still carries a clear visual emblem, and
 * finally to `leagueMonogram` (or a trophy icon) if the country is unknown.
 */
export interface LeagueBadgeProps {
  /** Full registry label, e.g. "Italy Serie A". */
  league: string;
  /**
   * Badge file name taken straight from a live feed payload
   * (`LiveLeague.badgeUrl`). The feed is authoritative for the competition it
   * is showing, so when it names a file that file wins over the local table —
   * the table is a fallback for leagues with no fixture today.
   */
  file?: string | null;
  /** Pixel box; the artwork is centred in it. */
  size?: number;
  isLight: boolean;
  className?: string;
}

export function LeagueBadge({
  league,
  file: feedFile,
  size = 24,
  isLight,
  className = "",
}: LeagueBadgeProps) {
  const [brokenFile, setBrokenFile] = useState<string | null>(null);
  const [brokenFlag, setBrokenFlag] = useState<string | null>(null);
  const file =
    sanitizeLeagueBadgeFile(feedFile) ||
    resolveLeagueBadgeFile(league) ||
    resolveCachedLeagueBadgeFile(league);
  const flagUrl = resolveLeagueCountryFlag(league);

  useEffect(() => {
    setBrokenFile(null);
  }, [file]);

  useEffect(() => {
    setBrokenFlag(null);
  }, [flagUrl]);

  const showArt = Boolean(file) && brokenFile !== file;
  const showFlag = !showArt && Boolean(flagUrl) && brokenFlag !== flagUrl;
  const monogram = leagueMonogram(league);

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md ${
        showArt
          ? ""
          : showFlag
          ? isLight
            ? "bg-slate-100 ring-1 ring-black/10"
            : "bg-slate-800 ring-1 ring-white/15"
          : isLight
          ? "bg-slate-200/80 text-slate-500"
          : "bg-slate-700/70 text-slate-300"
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
          referrerPolicy="no-referrer"
          onError={() => setBrokenFile(file ?? null)}
          className="h-full w-full object-contain"
        />
      ) : showFlag ? (
        <img
          src={flagUrl!}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setBrokenFlag(flagUrl ?? null)}
          className="h-full w-full object-cover"
        />
      ) : monogram === "?" ? (
        <Trophy style={{ width: Math.round(size * 0.58), height: Math.round(size * 0.58) }} />
      ) : (
        <span
          className="font-bold leading-none tabular-nums"
          style={{ fontSize: Math.max(9, Math.round(size * 0.36)) }}
        >
          {monogram}
        </span>
      )}
    </span>
  );
}
