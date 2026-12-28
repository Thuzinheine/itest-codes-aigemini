/**
 * Live scores page.
 *
 * One call to `/api/live-scores` per day, then everything else is local: the
 * competition picker and the team search filter the same array, so typing never
 * hits the network. While any match is in play the page refreshes itself every
 * 60s, but only while the tab is visible — a backgrounded phone should not keep
 * a radio awake fetching scores nobody is looking at.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Radio,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trophy,
  WifiOff,
  X,
} from "lucide-react";
import { apiFetch } from "../lib/apiFetch";
import {
  filterLiveMatches,
  footballDayIso,
  leagueTier,
  LIVE_TEAM_LOGO_BASE,
  type LiveMatch,
  type LiveScoresPayload,
  type MatchStatus,
} from "../../lib/livescores";
import { LiveTeamFilterChips } from "./LiveTeamFilterChips";
import { LeagueBadge } from "./LeagueBadge";
import { registerLiveLeagueBadges } from "../lib/leagueBadges";
import {
  countLiveMatchesForFilter,
  liveMatchMatchesFilter,
  type LiveTeamFilterId,
  type LiveTeamFilterSets,
} from "../lib/liveTeamFilter";

interface LiveScoresProps {
  isLight: boolean;
  language: "mm" | "en";
  /** Team keys from the scanned sheets, for the local/online/compared filters. */
  teamFilterSets?: LiveTeamFilterSets | null;
}

/** Cached day payload plus the wall-clock time it was loaded. */
interface DayState {
  payload: LiveScoresPayload;
  stale: boolean;
  loadedAt: number;
}

/** Poll cadence while a day is in play (or a kick-off is at hand). */
const POLL_MS = 30_000;
/** A scheduled kick-off this close (either side) keeps the page polling. */
const KICKOFF_WINDOW_MS = 2 * 60 * 1000;
/** A kick-off older than this is no longer awaited; a lagging feed must not poll forever. */
const KICKOFF_GRACE_MS = 15 * 60 * 1000;

/** Local `YYYY-MM-DD`, so "today" is the user's today, not UTC's. */
function localIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function shiftDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const base = new Date(y, m - 1, d);
  base.setDate(base.getDate() + days);
  return localIsoDate(base);
}

/**
 * Fade behind the strip arrows, so chips dissolve under the button instead of
 * ending on a hard cut. Kept out of the JSX because the gradient has to run the
 * opposite way on each side and that reads badly inline.
 */
function edgeFade(isLight: boolean, side: "left" | "right"): string {
  // The fade has to match whatever sits behind the strip — the page shell, not
  // the white card — or it shows as a pale block where it should be invisible.
  return side === "left"
    ? `bg-gradient-to-r ${isLight ? "from-[#f2f2f7] via-[#f2f2f7]/85" : "from-[#09090b] via-[#09090b]/85"} to-transparent`
    : `bg-gradient-to-l ${isLight ? "from-[#f2f2f7] via-[#f2f2f7]/85" : "from-[#09090b] via-[#09090b]/85"} to-transparent`;
}

/** "today" / "yesterday" / a weekday, in the user's language. */function describeDate(isoDate: string, language: "mm" | "en"): string {
  const today = footballDayIso(new Date());
  if (isoDate === today) return language === "mm" ? "ယနေ့" : "Today";
  if (isoDate === shiftDate(today, -1)) return language === "mm" ? "မနေ့" : "Yesterday";
  if (isoDate === shiftDate(today, 1)) return language === "mm" ? "မနက်ဖန်" : "Tomorrow";
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString(language === "mm" ? "my-MM" : "en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

/**
 * Local kick-off as a 12-hour clock with an AM/PM marker, e.g. "7:00 PM".
 *
 * Built from parts rather than via toLocaleTimeString because the Myanmar
 * locale spells the markers out ("နံနက်" / "ညနေ"), which is both longer than
 * the centre column and mixed-script next to Latin digits. AM/PM stays a
 * constant two characters in both languages, so the column keeps one width and
 * the time never wraps.
 *
 * No leading zero on the hour: "7:00 PM" is narrower than "07:00 PM", and the
 * width saved goes to the team names on either side.
 */
function kickoffTime(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? "AM" : "PM"}`;
}

/**
 * Black or white, whichever reads on `hex`.
 *
 * Used for the initials badge, where the background is a colour supplied by
 * the fixture feed rather than one of our own. Takes #rgb or #rrggbb; anything
 * unparseable falls back to white, which is what the old code always used.
 */
function readableOn(hex: string): string {
  const raw = hex.trim().replace(/^#/, "");
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((c) => c + c)
          .join("")
      : raw;
  if (!/^[0-9a-f]{6}$/i.test(full)) return "#ffffff";
  const channel = (i: number) => {
    const v = parseInt(full.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const luminance = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
  // Same crossover the WCAG rules imply: white wins below this luminance.
  return luminance > 0.179 ? "#0f172a" : "#ffffff";
}

/**
 * Memoised: the header hide-on-scroll state lives in App and re-renders it on
 * every show/hide toggle. Without memo, that re-rendered every fixture row of
 * this page while the reader was scrolling — the scroll jank on phones.
 */
export const LiveScores = memo(function LiveScores({
  isLight,
  language,
  teamFilterSets,
}: LiveScoresProps) {
  const today = footballDayIso(new Date());
  const [date, setDate] = useState(today);
  const [days, setDays] = useState<Record<string, DayState>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leagueId, setLeagueId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [liveOnly, setLiveOnly] = useState(false);
  /** Which scanned-team source to show: all, local sheet, online sheet, compared. */
  const [teamFilter, setTeamFilter] = useState<LiveTeamFilterId>("all");
  /** The filter drawer, opened from the button beside the calendar. */
  const [filterOpen, setFilterOpen] = useState(false);
  /** Leagues the reader folded shut. Kept per visit, not persisted. */
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  /** Crests that returned 404, so the initials badge is used instead. */
  const [failedLogos, setFailedLogos] = useState<Set<string>>(() => new Set());
  const requestId = useRef(0);
  const chipStripRef = useRef<HTMLDivElement | null>(null);
  /** The filter button + drawer, so an outside tap or Escape closes it. */
  const filterWrapRef = useRef<HTMLDivElement | null>(null);
  /** Which edges still hide chips, so the arrow buttons only appear when useful. */
  const [edges, setEdges] = useState({ left: false, right: false });

  const copy = useMemo(
    () => ({
      title: language === "mm" ? "Live ရလဒ်" : "Live Scores",
      subtitle:
        language === "mm"
          ? "ယနေ့နှင့် အနီးအနားရက်များရှိ ဘောလုံးပွဲ ရလဒ်များ"
          : "Football results for today and nearby days",
      today: language === "mm" ? "ယနေ့" : "Today",
      retry: language === "mm" ? "ပြန်ကြိုးစားမည်" : "Retry",
      refresh: language === "mm" ? "ပြန်လည်ဆွဲယူမည်" : "Refresh",
      all: language === "mm" ? "အားလုံး" : "All",
      competitionsLabel: language === "mm" ? "ပြိုင်ပွဲ ရွေးချယ်ရန်" : "Filter by competition",
      scrollLeft: language === "mm" ? "ပြိုင်ပွဲများ ဘယ်ဘက်သို့ ရွှေ့ရန်" : "Scroll competitions left",
      scrollRight: language === "mm" ? "ပြိုင်ပွဲများ ညာဘက်သို့ ရွှေ့ရန်" : "Scroll competitions right",
      liveOnly: language === "mm" ? "ကစားနေဆဲသာ" : "Live only",
      searchPlaceholder: language === "mm" ? "အသင်းနာမည် ရှာရန်" : "Search team",
      noMatches: language === "mm" ? "ဤရက်တွင် ပွဲမရှိပါ။" : "No fixtures on this day.",
      noFilterMatch:
        language === "mm" ? "ရှာဖွေမှုနှင့် ကိုက်ညီသော ပွဲ မရှိပါ။" : "No fixtures match your filter.",
      clearFilters: language === "mm" ? "အားလုံးပြန်ပြမည်" : "Show all fixtures",
      live: language === "mm" ? "ကစားနေဆဲ" : "Live",
      liveShort: language === "mm" ? "Live" : "Live",
      finished: language === "mm" ? "ပွဲပြီးရလဒ်" : "Finished",
      scheduled: language === "mm" ? "မစသေးပါ" : "Upcoming",
      other: language === "mm" ? "အခြား" : "Other",
      updating: language === "mm" ? "ဆွဲယူနေသည်…" : "Updating…",
      updatedJustNow: language === "mm" ? "ယခုလေးတင်" : "just now",
      updatedAgo: language === "mm" ? "မိနစ်" : "min ago",
      staleNote:
        language === "mm"
          ? "ဆာဗာမှ ယာယီမရရှိသဖြင့် နောက်ဆုံးရရှိထားသော ဒေတာကို ပြသနေသည်။"
          : "The score service is unreachable, showing the last data received.",
      offline:
        language === "mm"
          ? "Live ရလဒ် ဆွဲယူ၍ မရပါ။ အင်တာနက်ချိတ်ဆက်မှုကို စစ်ပြီး ပြန်ကြိုးစားပါ။"
          : "Could not load live scores. Check your connection and try again.",
      count: language === "mm" ? "ပွဲ" : "fixtures",
      collapse: language === "mm" ? "ခေါက်သိမ်းမည်" : "Collapse league",
      expand: language === "mm" ? "ဖြန့်မည်" : "Expand league",
      filter: language === "mm" ? "စစ်ထုတ်" : "Filter",
      filterTitle: language === "mm" ? "စစ်ထုတ်မှုများ" : "Filters",
      filterTeams: language === "mm" ? "အသင်းအလိုက်" : "By scanned team",
      filterLive: language === "mm" ? "ကစားနေဆဲသာ" : "Live only",
      filterClose: language === "mm" ? "ပိတ်မည်" : "Close",
      filterReset: language === "mm" ? "အားလုံး ရှင်းမည်" : "Reset all",
      filterNoScans:
        language === "mm"
          ? "အနည်းဆုံး စာရွက်တစ်ခု Scan ဖတ်ပြီးမှ အသင်းအလိုက် စစ်ထုတ်နိုင်ပါမည်။"
          : "Scan at least one sheet to filter by its clubs.",
    }),
    [language]
  );

  const load = useCallback(
    async (targetDate: string, options: { silent?: boolean } = {}) => {
      const ticket = ++requestId.current;
      if (!options.silent) {
        setLoading(true);
        setError(null);
      }
      try {
        // no-store bypasses the browser's HTTP cache: the 30s poll must reach
        // the server (and its cache) instead of replaying a cached answer.
        const response = await apiFetch(`/api/live-scores?date=${targetDate}`, { cache: "no-store" });
        const body = await response.json().catch(() => null);
        // A newer day was picked while this was in flight; its answer wins.
        if (ticket !== requestId.current) return;
        if (!response.ok || !body?.ok) {
          throw new Error(String(body?.error || copy.offline));
        }
        registerLiveLeagueBadges((body as LiveScoresPayload).leagues ?? []);
        setDays((prev) => ({
          ...prev,
          [targetDate]: { payload: body as LiveScoresPayload, stale: Boolean(body.stale), loadedAt: Date.now() },
        }));
        setError(null);
      } catch (err: any) {
        if (ticket !== requestId.current) return;
        // A silent refresh must not replace a good list with an error banner.
        if (!options.silent) setError(String(err?.message || copy.offline));
      } finally {
        if (ticket === requestId.current) setLoading(false);
      }
    },
    [copy.offline]
  );

  // Load whenever the day changes and the day is not already cached.
  useEffect(() => {
    if (days[date]) return;
    void load(date);
    // `days` is deliberately excluded: caching a day must not re-trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, load]);

  const current = days[date];

  /**
   * Warm the neighbouring days in the background once the current day is in.
   * An uncached day takes the upstream several seconds, so the day chips and
   * arrows should not drop to a skeleton every time they are tapped.
   */
  const prefetchDay = useCallback(async (targetDate: string) => {
    try {
      const response = await apiFetch(`/api/live-scores?date=${targetDate}`, { cache: "no-store" });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.ok) return;
      registerLiveLeagueBadges((body as LiveScoresPayload).leagues ?? []);
      setDays((prev) =>
        prev[targetDate]
          ? prev
          : {
              ...prev,
              [targetDate]: {
                payload: body as LiveScoresPayload,
                stale: Boolean(body.stale),
                loadedAt: Date.now(),
              },
            }
      );
    } catch {
      // Best-effort: a failed prefetch never shows an error.
    }
  }, []);

  useEffect(() => {
    if (loading || !current) return;
    const timer = window.setTimeout(() => {
      const nextDate = shiftDate(date, 1);
      const prevDate = shiftDate(date, -1);
      if (!days[nextDate]) void prefetchDay(nextDate);
      if (!days[prevDate]) void prefetchDay(prevDate);
    }, 1200);
    return () => window.clearTimeout(timer);
    // `days` is deliberately excluded: a prefetch must not re-trigger itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, loading, current, prefetchDay]);

  const hasLive = Boolean(current?.payload.matches.some((match) => match.status === "live"));

  /**
   * Earliest scheduled kick-off still ahead of us. Polling only while
   * `hasLive` meant a match that kicked off after the page loaded sat as
   * "not started" until the reader refreshed it by hand — minutes behind
   * the LiveScore app.
   */
  const nextKickoffAt = useMemo(() => {
    const now = Date.now();
    let earliest = Number.POSITIVE_INFINITY;
    for (const match of current?.payload.matches ?? []) {
      if (match.status !== "scheduled" || !match.kickoff) continue;
      const at = Date.parse(match.kickoff);
      if (Number.isFinite(at) && at >= now - KICKOFF_GRACE_MS && at < earliest) earliest = at;
    }
    return Number.isFinite(earliest) ? earliest : null;
  }, [current]);

  // Self-refresh while something is live, and around the next kick-off.
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      if (hasLive) {
        void load(date, { silent: true });
        return;
      }
      if (nextKickoffAt !== null && nextKickoffAt - Date.now() <= KICKOFF_WINDOW_MS) {
        void load(date, { silent: true });
      }
    };
    const timer = window.setInterval(tick, POLL_MS);
    // Opened well before kick-off: wake when the window opens instead of
    // waiting for the next interval to notice.
    let wake: number | undefined;
    if (!hasLive && nextKickoffAt !== null) {
      const delay = nextKickoffAt - KICKOFF_WINDOW_MS - Date.now();
      if (delay > 0 && delay < 6 * 60 * 60 * 1000) {
        wake = window.setTimeout(tick, delay);
      }
    }
    return () => {
      window.clearInterval(timer);
      if (wake !== undefined) window.clearTimeout(wake);
    };
    // `current` is deliberately excluded: a poll must not reset the interval.
  }, [hasLive, nextKickoffAt, date, load]);

  // Coming back to the tab always refreshes once — even a day with no live
  // match yet — so the screen never sits on a stale snapshot after a switch.
  useEffect(() => {
    if (!current) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void load(date, { silent: true });
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [current, date, load]);

  // A horizontal strip cannot be scrolled by a wheel on its own: a vertical
  // wheel over an `overflow-x` box is not routed sideways by any browser. So
  // a plain wheel turns into horizontal scroll while the pointer is here, and
  // the page itself never moves underneath it. Added natively (not via React)
  // because `wheel` must be a non-passive listener to call `preventDefault`.

  const matches = current?.payload.matches ?? [];
  const leagues = current?.payload.leagues ?? [];

  // A horizontal strip cannot be scrolled by a wheel on its own: a vertical
  // wheel over an `overflow-x` box is not routed sideways by any browser, so a
  // plain wheel did nothing and the chips looked locked. Bind a non-passive
  // listener that turns the wheel into horizontal scroll while the pointer is
  // over the strip, and hands scrolling back to the page at either end.
  useEffect(() => {
    const strip = chipStripRef.current;
    if (!strip) return;

    const syncEdges = () => {
      const maxScroll = strip.scrollWidth - strip.clientWidth;
      setEdges({
        left: strip.scrollLeft > 4,
        right: maxScroll > 4 && strip.scrollLeft < maxScroll - 4,
      });
    };
    syncEdges();

    const onWheel = (event: WheelEvent) => {
      // Shift+wheel is the browser's own horizontal gesture; leave it alone.
      if (event.shiftKey) return;
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      const maxScroll = strip.scrollWidth - strip.clientWidth;
      if (maxScroll <= 0) return;
      const next = Math.min(maxScroll, Math.max(0, strip.scrollLeft + event.deltaY));
      if (next === strip.scrollLeft) return;
      event.preventDefault();
      strip.scrollLeft = next;
    };

    strip.addEventListener("wheel", onWheel, { passive: false });
    strip.addEventListener("scroll", syncEdges, { passive: true });
    // Chip widths change with the language and the day's competitions, and a
    // resize can make the row fit all at once, so both re-check the edges.
    const observer = new ResizeObserver(syncEdges);
    observer.observe(strip);

    return () => {
      strip.removeEventListener("wheel", onWheel);
      strip.removeEventListener("scroll", syncEdges);
      observer.disconnect();
    };
    // The strip only mounts once a day's fixtures exist, so the match list
    // length is what tells this effect to try again.
  }, [matches.length, language]);

  /**
   * Drawer dismissal. The scrim handles taps, but a hardware Escape is the
   * expected way out on a keyboard and a tap that lands on the button again
   * must toggle rather than reopen straight away.
   */
  useEffect(() => {
    if (!filterOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFilterOpen(false);
    };
    const onPointer = (event: MouseEvent | TouchEvent) => {
      const wrap = filterWrapRef.current;
      if (!wrap) return;
      const target = event.target as Node | null;
      if (target && wrap.contains(target)) return;
      setFilterOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("touchstart", onPointer, { passive: true });
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("touchstart", onPointer);
    };
  }, [filterOpen]);

  /** Competition chips, ordered by how relevant their fixtures are right now. */
  const leagueChips = useMemo(() => {
    const counts = new Map<string, number>();
    matches.forEach((match) => counts.set(match.leagueId, (counts.get(match.leagueId) || 0) + 1));
    return leagues
      .filter((league) => (counts.get(league.id) || 0) > 0)
      .map((league) => ({
        ...league,
        count: counts.get(league.id) || 0,
        hasLive: matches.some((m) => m.leagueId === league.id && m.status === "live"),
      }))
      .sort((a, b) => {
        // 1. Importance first, as a coarse tier: a fan opens this page for the
        //    Premier League, not for whichever regional division happens to be
        //    kicking off. Putting live matches ahead of everything was the
        //    earlier behaviour and it buried the big leagues under Liga 1 and
        //    Liga 1 (Romania/Algeria), which is exactly what it looked like.
        const tier = leagueTier(a.country, a.name) - leagueTier(b.country, b.name);
        if (tier !== 0) return tier;
        // 2. Within a tier, anything being played right now comes first.
        if (a.hasLive !== b.hasLive) return a.hasLive ? -1 : 1;
        // 3. Then the feed's own order, which is curated by significance and is
        //    what the upstream site itself displays.
        if (a.order !== b.order) return a.order - b.order;
        // 4. Alphabetical, only as a tie-break so the list is never arbitrary.
        return a.name.localeCompare(b.name);
      });
  }, [leagues, matches]);

  const visible = useMemo(() => {
    const list = filterLiveMatches(matches, { leagueId, query, liveOnly });
    if (teamFilter === "all" || !teamFilterSets) return list;
    const keys = teamFilterSets[teamFilter];
    if (!keys || keys.length === 0) return list;
    return list.filter((match) => liveMatchMatchesFilter(match, keys));
  }, [matches, leagueId, query, liveOnly, teamFilter, teamFilterSets]);

  /** Fixtures on this day that involve a club from each scanned source. */
  const teamFilterCounts = useMemo(
    () => ({
      all: matches.length,
      local: teamFilterSets ? countLiveMatchesForFilter(matches, teamFilterSets.local) : 0,
      online: teamFilterSets ? countLiveMatchesForFilter(matches, teamFilterSets.online) : 0,
      compared: teamFilterSets ? countLiveMatchesForFilter(matches, teamFilterSets.compared) : 0,
    }),
    [matches, teamFilterSets]
  );
  const teamFilterAvailable = useMemo(
    () => ({
      local: Boolean(teamFilterSets && teamFilterSets.local.length > 0),
      online: Boolean(teamFilterSets && teamFilterSets.online.length > 0),
      compared: Boolean(teamFilterSets && teamFilterSets.compared.length > 0),
    }),
    [teamFilterSets]
  );

  /** Group the filtered list for display, keeping the engine's ordering. */
  const sections = useMemo(() => {
    const byLeague = new Map<string, LiveMatch[]>();
    visible.forEach((match) => {
      const list = byLeague.get(match.leagueId);
      if (list) list.push(match);
      else byLeague.set(match.leagueId, [match]);
    });
    return leagueChips
      .filter((league) => byLeague.has(league.id))
      .map((league) => {
        const list = byLeague.get(league.id)!;
        return {
          league,
          matches: list,
          liveCount: list.filter((m) => m.status === "live").length,
        };
      });
  }, [visible, leagueChips]);

  const liveCount = matches.filter((match) => match.status === "live").length;
  const hasActiveFilters =
    Boolean(query.trim()) || liveOnly || leagueId !== null || teamFilter !== "all";
  const isPresetDate = [-1, 0, 1].some((offset) => date === shiftDate(today, offset));  const clearFilters = () => {
    setQuery("");
    setLiveOnly(false);
    setLeagueId(null);
    setTeamFilter("all");
  };
  const canScrollLeft = edges.left;
  const canScrollRight = edges.right;
  /** The scanned-team chips only exist once at least one sheet has rows. */
  const hasTeamFilters =
    teamFilterAvailable.local || teamFilterAvailable.online || teamFilterAvailable.compared;

  /**
   * Slide the chip strip by roughly a view (not a chip) so one click reveals
   * several competitions, matching how arrow buttons behave in other carousels.
   */
  const scrollChips = (direction: -1 | 1) => {
    const strip = chipStripRef.current;
    if (!strip) return;
    strip.scrollBy({ left: direction * Math.max(200, strip.clientWidth * 0.7), behavior: "smooth" });
  };

  const card = "liquid-glass-card border-transparent";
  const muted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const strong = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const liveText = "text-bad";
  const liveScore = strong;
  const liveDot = "bg-bad";
  const chipIdle = isLight
    ? "bg-black/[0.05] text-[#3a3a3c] hover:bg-black/[0.09] hover:text-[#111113]"
    : "bg-white/[0.08] text-[#d1d1d6] hover:bg-white/[0.13] hover:text-white";
  const chipActive = "liquid-active-item";
  const rowDivider = isLight ? "divide-black/[0.06]" : "divide-white/[0.07]";

  /**
   * The tag that replaces the clock for a match that is not simply scheduled.
   *
   * Live shows the minute in green (the one thing a live row must tell you),
   * finished shows "FT". Scheduled returns null because the kick-off time sits
   * in the same column and already says everything.
   */
  const clockTag = (match: LiveMatch) => {
    if (match.status === "live") {
      return (
        <span className={`inline-flex items-center gap-1 font-mono text-[11px] font-bold tabular-nums leading-[1.35] ${liveText}`}>
          <span className="relative flex h-1.5 w-1.5 shrink-0">
            <span className={`absolute inline-flex h-full w-full rounded-full opacity-40 ${liveDot}`} />
            <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${liveDot}`} />
          </span>
          {match.statusLabel || copy.live}
        </span>
      );
    }
    if (match.status === "finished") {
      return <span className={`text-[11px] font-semibold leading-[1.35] ${muted}`}>{copy.finished}</span>;
    }
    return null;
  };

  /**
   * Centre column: the score when there is one, the kick-off time when there
   * is not. This is the column that both team names are measured against, so
   * it stays a fixed width — a changing width would move the names on every
   * score change.
   */
  const centreColumn = (match: LiveMatch) => {
    const hasScore =
      (match.status === "live" || match.status === "finished") &&
      match.home.score !== null &&
      match.away.score !== null;

    if (!hasScore) {
      return (
        <span className={`whitespace-nowrap font-mono text-[11.5px] font-medium tabular-nums ${muted}`}>
          {kickoffTime(match.kickoff)}
        </span>
      );
    }

    return (
      <>
        <span
          className={`whitespace-nowrap font-mono text-[14.5px] font-bold leading-none tabular-nums ${
            match.status === "live" ? liveScore : strong
          }`}
        >
          {match.home.score} - {match.away.score}
        </span>
        <span className="mt-1 leading-none">{clockTag(match)}</span>
      </>
    );
  };

  /**
   * One match row.
   *
   * On small screens (below `sm`, e.g. iPhone 13), stacking Home above Away
   * with each club's score right-aligned nearly doubles the width available
   * for long team names (like Premier League clubs) instead of squeezing both
   * names around a centre score column. On `sm` and wider, the classic
   * 3-column horizontal layout stays as-is.
   */
  const matchRow = (match: LiveMatch, homeWon: boolean, awayWon: boolean) => {
    const hasScore =
      (match.status === "live" || match.status === "finished") &&
      match.home.score !== null &&
      match.away.score !== null;

    const statusDivider = isLight ? "border-black/[0.07]" : "border-white/[0.08]";
    const mobileScoreClass = match.status === "live" ? liveScore : strong;

    return (
      <li key={match.id}>
        {/* Mobile stacked layout (< sm) */}
        <div className="flex items-center gap-3 py-3 pl-3.5 pr-6 sm:hidden">
          <div
            className={`flex w-[3.9rem] shrink-0 flex-col items-center justify-center border-r pr-2.5 text-center leading-[1.4] ${statusDivider}`}
          >
            {hasScore ? (
              clockTag(match)
            ) : (
              <span className={`whitespace-nowrap font-mono text-[11px] font-medium tabular-nums ${muted}`}>
                {kickoffTime(match.kickoff)}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className={`flex min-w-0 items-center gap-2.5 ${awayWon ? "opacity-55" : ""}`}>
              {crest(match.home, awayWon, true)}
              <span className={`min-w-0 flex-1 truncate text-[13.5px] font-semibold leading-[1.45] ${strong}`}>
                {match.home.name}
              </span>
              {hasScore && (
                <span className={`w-6 shrink-0 text-right font-mono text-[14.5px] font-bold leading-none tabular-nums ${mobileScoreClass}`}>
                  {match.home.score}
                </span>
              )}
            </div>

            <div className={`flex min-w-0 items-center gap-2.5 ${homeWon ? "opacity-55" : ""}`}>
              {crest(match.away, homeWon, true)}
              <span className={`min-w-0 flex-1 truncate text-[13.5px] font-semibold leading-[1.45] ${strong}`}>
                {match.away.name}
              </span>
              {hasScore && (
                <span className={`w-6 shrink-0 text-right font-mono text-[14.5px] font-bold leading-none tabular-nums ${mobileScoreClass}`}>
                  {match.away.score}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Tablet & desktop horizontal 3-column layout (>= sm). */}
        <div
          className={`hidden grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 py-3 pl-4 pr-6 transition-colors duration-150 sm:grid md:gap-3 ${
            isLight ? "hover:bg-black/[0.025]" : "hover:bg-white/[0.035]"
          }`}
        >
          <div className={`flex min-w-0 items-center gap-2 ${awayWon ? "opacity-55" : ""}`}>
            {crest(match.home, awayWon)}
            <span className={`min-w-0 truncate text-[13.5px] font-semibold leading-[1.45] md:text-[14px] ${strong}`}>
              {match.home.name}
            </span>
          </div>
          <div className="flex w-16 shrink-0 flex-col items-center justify-center gap-0.5 md:w-20">
            {centreColumn(match)}
          </div>
          <div className={`flex min-w-0 items-center justify-end gap-2 ${homeWon ? "opacity-55" : ""}`}>
            <span className={`min-w-0 truncate text-right text-[13.5px] font-semibold leading-[1.45] md:text-[14px] ${strong}`}>
              {match.away.name}
            </span>
            {crest(match.away, homeWon)}
          </div>
        </div>
      </li>
    );
  };

  /**
   * Club crest, with the initials badge as the fallback.
   *
   * Loaded directly from the crest CDN. The feed does not carry a crest for
   * every club, so the image is allowed to fail and `failed` swaps in an
   * initials badge that keeps the two rows aligned.
   */
  const crest = (team: LiveMatch["home"], dimmed: boolean, compact = false) => {
    const initials = team.short.slice(0, 3);
    // The feed's own club colour is used raw, and plenty of clubs are yellow
    // or white — white initials on those vanish (1.2:1 was measured on the
    // pale grey fallback alone). Pick the initial colour from the badge's
    // luminance instead of assuming white.
    const bg = team.color || (isLight ? "#e2e8f0" : "#1e293b");
    const initialInk = readableOn(bg);
    const boxSize = compact ? "h-5 w-5" : "h-6 w-6 md:h-7 md:w-7";
    const textSize = compact ? "text-[8px]" : "text-[9px] md:text-[10px]";
    return (
      <span
        className={`relative flex shrink-0 items-center justify-center ${boxSize} ${!compact && dimmed ? "opacity-55" : ""}`}
        aria-hidden="true"
      >
        {team.logo && !failedLogos.has(team.logo) ? (
          <img
            src={`${LIVE_TEAM_LOGO_BASE}/${team.logo}`}
            alt=""
            width={compact ? 20 : 24}
            height={compact ? 20 : 24}
            loading="lazy"
            decoding="async"
            // Verbatim from the feed, so it is already a path this origin trusts.
            // Sent with no referer: the CDN serves it either way, and there is no
            // reason to tell a third party which page the visitor is reading.
            referrerPolicy="no-referrer"
            onError={() => setFailedLogos((prev) => new Set(prev).add(team.logo!))}
            className={`object-contain ${boxSize}`}
          />
        ) : (
          <span
            className={`flex items-center justify-center rounded-full font-bold leading-none ${boxSize} ${textSize}`}
            style={{ backgroundColor: bg, color: initialInk }}
          >
            {initials}
          </span>
        )}
      </span>
    );
  };

  return (
    <div className="w-full max-w-full min-w-0 overflow-x-clip space-y-3.5 sm:space-y-4 animate-fadeIn">
      {/* Compact heading + refresh */}
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2 min-w-0">
            <Radio className={`h-5 w-5 shrink-0 ${liveCount > 0 ? liveText : muted}`} />
            <h2 className={`truncate text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.45] ${strong}`}>
              {copy.title}
            </h2>
            {liveCount > 0 && (
              <span className={`shrink-0 inline-flex items-center gap-1 font-mono text-[12px] font-semibold tabular-nums leading-[1.4] ${liveText}`}>
                <span aria-hidden="true" className={muted}>·</span>
                <span>{liveCount} {copy.live}</span>
              </span>
            )}
          </div>
          <p className={`text-[13px] leading-[1.6] ${muted}`}>
            {copy.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load(date)}
          disabled={loading}
          aria-label={copy.refresh}
          className={`inline-flex h-10 sm:h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium leading-[1.45] whitespace-nowrap transition-colors duration-150 disabled:opacity-60 ${chipIdle}`}
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5 shrink-0" />
          )}
          <span className="hidden sm:inline">{copy.refresh}</span>
        </button>
      </div>

      {/* Single-row Liquid Glass day stepper with icon calendar picker */}
      <div className={`flex w-full min-w-0 items-center gap-1 sm:gap-1.5 rounded-full p-1.5 ${card}`}>
        <button
          type="button"
          onClick={() => setDate((d) => shiftDate(d, -1))}
          aria-label={language === "mm" ? "ယမန်နေ့" : "Previous day"}
          className={`inline-flex h-9 w-9 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full transition-colors duration-150 ${chipIdle}`}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-1.5">
          {[-1, 0, 1].map((offset) => {
            const target = shiftDate(today, offset);
            const active = date === target;
            return (
              <button
                key={target}
                type="button"
                onClick={() => setDate(target)}
                className={`h-9 min-w-0 flex-1 sm:flex-none truncate whitespace-nowrap rounded-full px-2 sm:px-4 text-[12px] sm:text-[13px] font-semibold leading-[1.45] transition-all duration-150 ${
                  active ? chipActive : chipIdle
                }`}
              >
                {describeDate(target, language)}
              </button>
            );
          })}
          {!isPresetDate && (
            <span
              className={`hidden sm:inline-flex h-9 items-center whitespace-nowrap rounded-full px-3.5 text-[12.5px] font-semibold leading-[1.45] ${chipActive}`}
            >
              {describeDate(date, language)}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setDate((d) => shiftDate(d, 1))}
          aria-label={language === "mm" ? "နောက်နေ့" : "Next day"}
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors duration-150 ${chipIdle}`}
        >
          <ChevronRight className="h-4 w-4" />
        </button>

        <label
          title={describeDate(date, language)}
          className={`relative inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full transition-colors duration-150 ${
            !isPresetDate ? chipActive : chipIdle
          }`}
        >
          <CalendarDays className="h-4 w-4" aria-hidden="true" />
          <input
            type="date"
            value={date}
            onChange={(event) => event.target.value && setDate(event.target.value)}
            aria-label={language === "mm" ? "ရက်စွဲ ရွေးရန်" : "Pick a date"}
            className="absolute inset-0 m-0 h-full w-full max-w-full min-w-0 cursor-pointer appearance-none border-0 bg-transparent p-0 text-transparent opacity-0"
            style={{ fontSize: "16px" }}
          />
        </label>

        <div ref={filterWrapRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setFilterOpen((open) => !open)}
            aria-expanded={filterOpen}
            aria-haspopup="dialog"
            aria-label={copy.filter}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-2.5 sm:px-3.5 text-[12px] sm:text-[12.5px] font-semibold leading-[1.45] transition-colors duration-150 ${
              hasActiveFilters ? chipActive : chipIdle
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{copy.filter}</span>
            {hasActiveFilters && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />}
          </button>

          {filterOpen && (
            <>
              <div
                role="presentation"
                onClick={() => setFilterOpen(false)}
                className="fixed inset-0 z-40 bg-slate-950/20 sm:bg-transparent"
              />
              <div
                role="dialog"
                aria-label={copy.filterTitle}
                className="liquid-glass-menu absolute right-0 top-[calc(100%+0.5rem)] z-50 max-h-[calc(100dvh-8rem-env(safe-area-inset-top))] w-[min(20rem,calc(100vw-2rem))] origin-top-right animate-fadeIn overflow-y-auto overscroll-contain rounded-3xl p-4"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className={`text-[14px] font-bold leading-[1.45] ${strong}`}>{copy.filterTitle}</span>
                  <button
                    type="button"
                    onClick={() => setFilterOpen(false)}
                    aria-label={copy.filterClose}
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors ${chipIdle}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <p className={`mb-2 text-[11.5px] font-medium leading-[1.45] ${muted}`}>
                  {copy.filterTeams}
                </p>
                {hasTeamFilters ? (
                  <LiveTeamFilterChips
                    language={language}
                    isLight={isLight}
                    value={teamFilter}
                    counts={teamFilterCounts}
                    available={teamFilterAvailable}
                    onChange={setTeamFilter}
                    layout="stack"
                  />
                ) : (
                  <p className={`text-[12.5px] leading-[1.65] ${muted}`}>{copy.filterNoScans}</p>
                )}

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className={`mt-3 w-full h-9 rounded-full text-[12.5px] font-semibold transition-colors ${chipIdle}`}
                  >
                    {copy.filterReset}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Search + live-only toggle side-by-side on both mobile and desktop */}
      <div className="flex items-center gap-2">
        <label
          className={`liquid-glass-card flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full border border-transparent px-4 transition-colors duration-150 focus-within:ring-2 ${
            isLight ? "focus-within:ring-black/[0.1]" : "focus-within:ring-white/[0.18]"
          }`}
        >
          <Search className={`h-4 w-4 shrink-0 ${muted}`} strokeWidth={2.2} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={copy.searchPlaceholder}
            inputMode="search"
            className={`h-full w-full min-w-0 bg-transparent text-[13.5px] leading-[1.5] outline-none placeholder:opacity-60 ${strong}`}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label={language === "mm" ? "ရှာဖွေမှု ရှင်းရန်" : "Clear search"}
              className={`-mr-1.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${chipIdle}`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </label>
        <button
          type="button"
          onClick={() => setLiveOnly((value) => !value)}
          aria-pressed={liveOnly}
          className={`inline-flex h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[12.5px] sm:text-[13px] font-semibold leading-[1.45] transition-all duration-150 ${
            liveOnly ? chipActive : chipIdle
          }`}
        >
          <Radio className="h-4 w-4 shrink-0" />
          <span className="hidden min-[390px]:inline">{copy.liveOnly}</span>
          <span className="min-[390px]:hidden">{copy.liveShort}</span>
        </button>
      </div>

      {/* Competition chips — horizontally scrollable, never wrapping into
          three rows that push the fixtures off the screen.
          No scrollbar: a visible one reads as dated, and the chips are a filter
          row, not a table. Instead the mouse wheel is routed sideways below and
          arrow buttons appear at whichever edge still has hidden chips, so a
          desktop user gets an obvious control and a phone user just swipes. */}
      {leagueChips.length > 1 && (
        <div className="relative w-full max-w-full min-w-0">
          <div
            ref={chipStripRef}
            tabIndex={0}
            role="group"
            aria-label={copy.competitionsLabel}
            className="flex w-full max-w-full snap-x gap-2 overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/60"
          >
            <button
              type="button"
              onClick={() => setLeagueId(null)}
              className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold leading-[1.45] transition-all duration-150 ${
                leagueId === null ? chipActive : chipIdle
              }`}
            >
              <span>{copy.all}</span>
              <span className="font-mono text-[11.5px] tabular-nums opacity-65">{matches.length}</span>
            </button>
            {leagueChips.map((league) => (
              <button
                key={league.id}
                type="button"
                onClick={() => setLeagueId((id) => (id === league.id ? null : league.id))}
                className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold leading-[1.45] transition-all duration-150 ${
                  leagueId === league.id ? chipActive : chipIdle
                }`}
              >
                {league.hasLive && <span className="h-1.5 w-1.5 rounded-full bg-bad shrink-0" />}
                <LeagueBadge
                  key={`${league.id}-${league.badgeUrl || ""}`}
                  league={league.country ? `${league.country} ${league.name}` : league.name}
                  file={league.badgeUrl}
                  size={16}
                  isLight={isLight}
                  className="rounded-sm"
                />
                <span className="max-w-[11rem] truncate">{league.name}</span>
                <span className="font-mono text-[11.5px] tabular-nums opacity-65">{league.count}</span>
              </button>
            ))}
          </div>

          {canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollChips(-1)}
              aria-label={copy.scrollLeft}
              className={`absolute inset-y-0 left-0 hidden w-11 items-center justify-start pl-0.5 md:flex ${
                edgeFade(isLight, "left")
              }`}
            >
              <span className="liquid-glass-card inline-flex h-8 w-8 items-center justify-center rounded-full transition-transform hover:scale-105">
                <ChevronLeft className={`h-4 w-4 ${strong}`} strokeWidth={2.2} />
              </span>
            </button>
          )}
          {canScrollRight && (
            <button
              type="button"
              onClick={() => scrollChips(1)}
              aria-label={copy.scrollRight}
              className={`absolute inset-y-0 right-0 hidden w-11 items-center justify-end pr-0.5 md:flex ${
                edgeFade(isLight, "right")
              }`}
            >
              <span className="liquid-glass-card inline-flex h-8 w-8 items-center justify-center rounded-full transition-transform hover:scale-105">
                <ChevronRight className={`h-4 w-4 ${strong}`} strokeWidth={2.2} />
              </span>
            </button>
          )}
        </div>
      )}

      {current?.stale && (
        <div
          className={`flex items-start gap-2.5 rounded-2xl px-4 py-3 text-[12.5px] leading-[1.6] ${
            isLight ? "bg-[#ff9f0a]/[0.1] text-[#9a5200]" : "bg-[#ff9f0a]/[0.14] text-[#ffd60a]"
          }`}
        >
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{copy.staleNote}</span>
        </div>
      )}

      {/* Body */}
      {loading && !current ? (
        <div className="space-y-4" aria-busy="true" aria-label={copy.updating}>
          <p className={`flex items-center justify-center gap-2 text-[12.5px] ${muted}`}>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            {copy.updating}
          </p>
          {[0, 1].map((group) => {
            const bone = isLight ? "bg-black/[0.06]" : "bg-white/[0.08]";
            return (
              <div key={group} className={`overflow-hidden rounded-2xl ${card}`}>
                <div
                  className={`flex items-center justify-between px-4 py-3 border-b ${
                    isLight ? "border-black/[0.05] bg-black/[0.02]" : "border-white/[0.06] bg-white/[0.03]"
                  }`}
                >
                  <div className={`h-4 w-36 rounded-full animate-pulse ${bone}`} />
                  <div className={`h-3 w-8 rounded-full animate-pulse ${bone}`} />
                </div>
                <div className={`divide-y ${rowDivider}`}>
                  {[0, 1, 2].map((row) => (
                    <div key={row}>
                      <div className="flex items-center gap-3 px-3.5 py-3 sm:hidden">
                        <div className={`flex w-[3.9rem] shrink-0 justify-center border-r pr-2.5 ${isLight ? "border-black/[0.06]" : "border-white/[0.07]"}`}>
                          <div className={`h-3 w-10 rounded-full animate-pulse ${bone}`} />
                        </div>
                        <div className="flex-1 space-y-2">
                          <div className="flex items-center gap-2">
                            <div className={`h-5 w-5 rounded-full animate-pulse ${bone}`} />
                            <div className={`h-3.5 flex-1 max-w-[10rem] rounded-full animate-pulse ${bone}`} />
                            <div className={`h-3.5 w-4 rounded-full animate-pulse ml-auto ${bone}`} />
                          </div>
                          <div className="flex items-center gap-2">
                            <div className={`h-5 w-5 rounded-full animate-pulse ${bone}`} />
                            <div className={`h-3.5 flex-1 max-w-[8.5rem] rounded-full animate-pulse ${bone}`} />
                            <div className={`h-3.5 w-4 rounded-full animate-pulse ml-auto ${bone}`} />
                          </div>
                        </div>
                      </div>
                      <div className="hidden grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-4 py-3 sm:grid">
                        <div className="flex items-center gap-2">
                          <div className={`h-6 w-6 rounded-full animate-pulse ${bone}`} />
                          <div className={`h-3.5 w-32 rounded-full animate-pulse ${bone}`} />
                        </div>
                        <div className={`h-4 w-14 rounded-full animate-pulse ${bone}`} />
                        <div className="flex items-center justify-end gap-2">
                          <div className={`h-3.5 w-28 rounded-full animate-pulse ${bone}`} />
                          <div className={`h-6 w-6 rounded-full animate-pulse ${bone}`} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : error && !current ? (
        <div className={`rounded-2xl px-6 py-16 text-center space-y-3 ${card}`}>
          <div
            className={`mx-auto flex h-12 w-12 items-center justify-center rounded-full ${
              isLight ? "bg-black/[0.045] text-[#6e6e73]" : "bg-white/[0.07] text-[#8e8e93]"
            }`}
          >
            <WifiOff className="h-5 w-5" />
          </div>
          <p className={`mx-auto max-w-sm text-[13.5px] leading-[1.65] ${muted}`}>{error}</p>
          <button
            type="button"
            onClick={() => void load(date)}
            className={`inline-flex h-10 items-center gap-2 rounded-full px-5 text-[13px] font-semibold transition-opacity ${
              isLight ? "bg-[#111113] text-white hover:opacity-90" : "bg-[#f5f5f7] text-[#111113] hover:opacity-90"
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {copy.retry}
          </button>
        </div>
      ) : sections.length === 0 ? (
        <div className={`rounded-2xl px-6 py-16 text-center space-y-3 ${card}`}>
          <div
            className={`mx-auto flex h-12 w-12 items-center justify-center rounded-full ${
              isLight ? "bg-black/[0.045] text-[#6e6e73]" : "bg-white/[0.07] text-[#8e8e93]"
            }`}
          >
            <Trophy className="h-5 w-5" />
          </div>
          <p className={`text-[14px] font-medium leading-[1.6] ${strong}`}>
            {matches.length === 0 ? copy.noMatches : copy.noFilterMatch}
          </p>
          {matches.length > 0 && hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className={`inline-flex h-9 items-center gap-2 rounded-full px-5 text-[12.5px] font-semibold transition-colors ${chipIdle}`}
            >
              {copy.clearFilters}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
          {sections.map(({ league, matches: leagueMatches, liveCount: liveInLeague }) => {
            const folded = collapsed.has(league.id);
            return (
              <section
                key={league.id}
                className={`overflow-hidden rounded-2xl [content-visibility:auto] [contain-intrinsic-size:auto_480px] ${card}`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setCollapsed((prev) => {
                      const next = new Set(prev);
                      if (next.has(league.id)) next.delete(league.id);
                      else next.add(league.id);
                      return next;
                    })
                  }
                  aria-expanded={!folded}
                  aria-label={`${folded ? copy.expand : copy.collapse}: ${league.name}`}
                  className={`flex w-full items-center gap-2.5 px-4 py-3 text-left transition-colors duration-150 ${
                    !folded ? (isLight ? "border-b border-black/[0.055]" : "border-b border-white/[0.065]") : ""
                  } ${
                    isLight ? "bg-black/[0.018] hover:bg-black/[0.04]" : "bg-white/[0.025] hover:bg-white/[0.05]"
                  }`}
                >
                  <LeagueBadge
                    key={`${league.id}-${league.badgeUrl || ""}`}
                    league={league.country ? `${league.country} ${league.name}` : league.name}
                    file={league.badgeUrl}
                    size={20}
                    isLight={isLight}
                    className="rounded-sm"
                  />
                  <span className={`min-w-0 flex-1 truncate text-[14.5px] font-bold leading-[1.45] ${strong}`}>
                    {league.name}
                  </span>
                  {liveInLeague > 0 && (
                    <span className={`shrink-0 inline-flex items-center gap-1 font-mono text-[12px] font-semibold tabular-nums ${liveText}`}>
                      <span className="h-1.5 w-1.5 rounded-full bg-bad shrink-0" aria-hidden="true" />
                      {copy.liveShort} {liveInLeague}
                    </span>
                  )}
                  {league.country && (
                    <span className={`hidden shrink-0 text-[12px] font-normal sm:inline ${muted}`}>
                      {league.country}
                    </span>
                  )}
                  <span className={`shrink-0 font-mono text-[12px] tabular-nums ${muted}`}>
                    {league.count}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 transition-transform ${muted} ${folded ? "-rotate-90" : ""}`}
                    aria-hidden="true"
                  />
                </button>
                {!folded && (
                  <ul className={`divide-y ${rowDivider}`}>
                    {leagueMatches.map((match) => {
                      const homeWon =
                        match.status === "finished" &&
                        match.home.score !== null &&
                        match.away.score !== null &&
                        match.home.score > match.away.score;
                      const awayWon =
                        match.status === "finished" &&
                        match.home.score !== null &&
                        match.away.score !== null &&
                        match.away.score > match.home.score;
                      return matchRow(match, homeWon, awayWon);
                    })}
                  </ul>
                )}
              </section>
            );
          })}
          <p className={`pt-1 text-center font-mono text-[12px] tabular-nums ${muted}`}>
            {visible.length} {copy.count} · {describeDate(date, language)}
            {current &&
              (() => {
                const snapshotAt = Number(current.payload.updatedAt) || current.loadedAt;
                const mins = Math.max(0, Math.round((Date.now() - snapshotAt) / 60000));
                return ` · ${mins === 0 ? copy.updatedJustNow : `${mins} ${copy.updatedAgo}`}`;
              })()}
          </p>
        </div>
      )}
    </div>
  );
});
