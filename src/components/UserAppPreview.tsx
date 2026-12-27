import React, { useMemo, useState } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Bell,
  Clock,
  ExternalLink,
  Home,
  Layers,
  Megaphone,
  Radio,
  Search,
  Sparkles,
  TrendingUp,
  Trophy,
  User,
  X,
} from "lucide-react";
import {
  formatMix555ClockFromMs,
  mix555MoveDirection,
  type Mix555History,
  type Mix555MoveDirection,
} from "../../lib/mix555";
import {
  describeLiveFixture,
  linkScannedFixtures,
  type LiveFixtureLike,
  type LiveLeagueLike,
  type ScannedLeagueLike,
} from "../lib/liveFixtureLink";
import { liveNameKey } from "../lib/liveTeamFilter";
import { LeagueBadge } from "./LeagueBadge";
import type { MatchAlertPreferences } from "../lib/matchAlerts";
import type { BroadcastNotice } from "../lib/broadcastNoticeStore";

export interface PreviewMatchRow {
  league?: string;
  leagueEn?: string;
  time?: string;
  homeTeam?: string;
  homeTeamEn?: string;
  awayTeam?: string;
  awayTeamEn?: string;
  handicap?: string;
  awayOdds?: string;
  goalLine?: string;
  goalDown?: string;
  prevHandicap?: string;
  prevAwayOdds?: string;
  prevGoalLine?: string;
  prevGoalDown?: string;
  homeHasArrow?: boolean;
  awayHasArrow?: boolean;
  mix555Id?: number;
}

interface UserAppPreviewProps {
  language: "mm" | "en";
  isLight: boolean;
  localRows: PreviewMatchRow[];
  mix555Rows: PreviewMatchRow[];
  mix555History: Mix555History;
  localRegistry: ScannedLeagueLike[];
  mix555Registry: ScannedLeagueLike[];
  liveFixtures: LiveFixtureLike[];
  liveLeagues: LiveLeagueLike[];
  unreadCount: number;
  oddsAlertsEnabled: boolean;
  matchAlertPrefs: MatchAlertPreferences;
  userEmail?: string | null;
  findLeagueBadgeFile: (league: string) => string | null | undefined;
  onOpenNotices: () => void;
  onOpenSettings: () => void;
  onToggleOddsAlerts: () => void;
  onToggleMatchAlert: (key: keyof MatchAlertPreferences) => void;
  onBackToAdmin: () => void;
  broadcasts?: BroadcastNotice[];
  dismissedBroadcastIds?: ReadonlySet<string>;
  onDismissBroadcast?: (id: string) => void;
}

type PreviewTab = "home" | "live" | "local" | "gap" | "result" | "account";
type HomeFilter = "all" | "live" | "local" | "mix555" | "moved";

interface MergedPreviewItem {
  key: string;
  league: string;
  time: string;
  homeTeam: string;
  awayTeam: string;
  mix555Id: string | null;
  localRow: PreviewMatchRow | null;
  mix555Row: PreviewMatchRow | null;
  fixture: LiveFixtureLike | null;
  moveCount: number;
  hasSideFlip: boolean;
  hasLocalUpdate: boolean;
  lastMoveAt: number;
}

function localTimeLabel(value?: string): string {
  const raw = String(value || "").trim();
  if (!raw) return "—";
  const m = raw.match(/(\d{1,2}:\d{2}(?:\s*[AP]M)?)/i);
  return m ? m[1] : raw.slice(0, 8);
}

function rowBodyCompact(row: PreviewMatchRow | null): string {
  if (!row) return "—";
  const primary = row.homeHasArrow
    ? row.handicap || row.awayOdds || ""
    : row.awayHasArrow
    ? row.awayOdds || row.handicap || ""
    : row.handicap || row.awayOdds || "";
  if (!primary) return "—";
  const side = row.homeHasArrow ? "H↑ " : row.awayHasArrow ? "A↑ " : "";
  return `${side}${primary}`;
}

function rowGoalCompact(row: PreviewMatchRow | null): string {
  if (!row) return "—";
  return row.goalLine || row.goalDown || "—";
}

function moveColorClass(dir: Mix555MoveDirection, isLight: boolean): string {
  if (dir === "up") return isLight ? "text-emerald-700" : "text-emerald-400";
  if (dir === "down") return isLight ? "text-[#DC2626]" : "text-[#EF4444]";
  return isLight ? "text-slate-600" : "text-slate-300";
}

function movePillClass(dir: Mix555MoveDirection, isLight: boolean): string {
  if (dir === "up") return isLight ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70" : "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25";
  if (dir === "down") return isLight ? "bg-red-50 text-[#DC2626] ring-1 ring-red-200/70" : "bg-[#EF4444]/15 text-[#EF4444] ring-1 ring-[#EF4444]/25";
  return isLight ? "bg-slate-100 text-slate-700" : "bg-slate-800 text-slate-200";
}

function hasAnyLocalPrev(row: PreviewMatchRow | null): boolean {
  if (!row) return false;
  return Boolean(
    row.prevHandicap?.trim() ||
      row.prevAwayOdds?.trim() ||
      row.prevGoalLine?.trim() ||
      row.prevGoalDown?.trim()
  );
}

function LocalOddsCell({
  label,
  value,
  prev,
  arrow,
  isLight,
}: {
  label: string;
  value?: string;
  prev?: string;
  arrow?: boolean;
  isLight: boolean;
}) {
  const cleanVal = String(value || "").trim();
  const cleanPrev = String(prev || "").trim();
  const changed = Boolean(cleanPrev && cleanPrev !== cleanVal);
  return (
    <div
      className={`flex flex-col items-center justify-center px-1.5 py-2 text-center ${
        changed
          ? isLight
            ? "bg-red-50/70"
            : "bg-red-500/[0.08]"
          : ""
      }`}
    >
      <span
        className={`text-[9px] font-semibold uppercase tracking-wider leading-none ${
          isLight ? "text-slate-400" : "text-slate-500"
        }`}
      >
        {label}
      </span>
      <span
        className={`mt-1 inline-flex items-center gap-0.5 font-mono text-[12px] font-bold tabular-nums leading-none whitespace-nowrap ${
          changed
            ? isLight
              ? "text-[#DC2626]"
              : "text-[#EF4444]"
            : isLight
            ? "text-slate-900"
            : "text-slate-100"
        }`}
      >
        {arrow && <span className="text-sky-500 text-[11px] font-bold">↑</span>}
        {cleanVal || "—"}
      </span>
      {changed && (
        <span
          className={`mt-0.5 font-mono text-[9.5px] line-through tabular-nums leading-none ${
            isLight ? "text-slate-400" : "text-slate-500"
          }`}
        >
          {cleanPrev}
        </span>
      )}
    </div>
  );
}

export function UserAppPreview({
  language,
  isLight,
  localRows,
  mix555Rows,
  mix555History,
  localRegistry,
  mix555Registry,
  liveFixtures,
  liveLeagues,
  unreadCount,
  oddsAlertsEnabled,
  matchAlertPrefs,
  userEmail,
  findLeagueBadgeFile,
  onOpenNotices,
  onOpenSettings,
  onToggleOddsAlerts,
  onToggleMatchAlert,
  onBackToAdmin,
  broadcasts = [],
  dismissedBroadcastIds,
  onDismissBroadcast,
}: UserAppPreviewProps) {
  const mm = language === "mm";
  const [tab, setTab] = useState<PreviewTab>("home");
  const [homeFilter, setHomeFilter] = useState<HomeFilter>("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const items = useMemo<MergedPreviewItem[]>(() => {
    const localHits =
      liveFixtures.length > 0 && localRows.length > 0
        ? linkScannedFixtures({
            rows: localRows,
            registry: localRegistry,
            fixtures: liveFixtures,
            leagues: liveLeagues,
          }).hits
        : new Map();
    const mixHits =
      liveFixtures.length > 0 && mix555Rows.length > 0
        ? linkScannedFixtures({
            rows: mix555Rows,
            registry: [...mix555Registry, ...localRegistry],
            fixtures: liveFixtures,
            leagues: liveLeagues,
          }).hits
        : new Map();

    const byKey = new Map<string, MergedPreviewItem>();
    const makePairKey = (row: PreviewMatchRow, fixture?: LiveFixtureLike | null) => {
      if (fixture?.id) return `fx:${fixture.id}`;
      return `pair:${liveNameKey(row.homeTeam || row.homeTeamEn)}__${liveNameKey(
        row.awayTeam || row.awayTeamEn
      )}`;
    };

    // Seed Local Baseline rows first so Burmese names & local slate order shine cleanly
    localRows.forEach((row, idx) => {
      const fixture = localHits.get(idx)?.fixture ?? null;
      const key = makePairKey(row, fixture);
      byKey.set(key, {
        key,
        league: String(row.league || "").trim() || (mm ? "အခြားလိဂ်" : "Other"),
        time: String(row.time || ""),
        homeTeam: String(row.homeTeam || row.homeTeamEn || "—").trim(),
        awayTeam: String(row.awayTeam || row.awayTeamEn || "—").trim(),
        mix555Id: null,
        localRow: row,
        mix555Row: null,
        fixture,
        moveCount: 0,
        hasSideFlip: false,
        hasLocalUpdate: hasAnyLocalPrev(row),
        lastMoveAt: 0,
      });
    });

    // Merge 555mix rows into matching fixtures or add standalone
    mix555Rows.forEach((row, idx) => {
      const fixture = mixHits.get(idx)?.fixture ?? null;
      const key = makePairKey(row, fixture);
      const id = row.mix555Id !== undefined ? String(row.mix555Id) : null;
      const bucket = id ? mix555History[id] : undefined;
      const changes = bucket?.changes ?? [];
      const existing = byKey.get(key);
      if (existing) {
        existing.mix555Row = row;
        existing.mix555Id = id;
        existing.moveCount = changes.length;
        existing.hasSideFlip = changes.some((c) => c.kind === "side");
        existing.lastMoveAt = changes[0]?.at ?? 0;
        if (!existing.fixture && fixture) existing.fixture = fixture;
        return;
      }
      byKey.set(key, {
        key,
        league: String(row.league || "").trim() || (mm ? "အခြားလိဂ်" : "Other"),
        time: String(row.time || ""),
        homeTeam: String(row.homeTeam || row.homeTeamEn || "—").trim(),
        awayTeam: String(row.awayTeam || row.awayTeamEn || "—").trim(),
        mix555Id: id,
        localRow: null,
        mix555Row: row,
        fixture,
        moveCount: changes.length,
        hasSideFlip: changes.some((c) => c.kind === "side"),
        hasLocalUpdate: false,
        lastMoveAt: changes[0]?.at ?? 0,
      });
    });

    return Array.from(byKey.values());
  }, [localRows, mix555Rows, mix555History, localRegistry, mix555Registry, liveFixtures, liveLeagues, mm]);

  const counts = useMemo(() => {
    let live = 0;
    let local = 0;
    let mix = 0;
    let moved = 0;
    let paired = 0;
    let finished = 0;
    for (const item of items) {
      if (item.fixture?.status === "live") live += 1;
      if (item.fixture?.status === "finished") finished += 1;
      if (item.localRow) local += 1;
      if (item.mix555Row) mix += 1;
      if (item.moveCount > 0 || item.hasLocalUpdate) moved += 1;
      if (item.localRow && item.mix555Row) paired += 1;
    }
    return { all: items.length, live, local, mix, moved, paired, finished };
  }, [items]);

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (tab === "live" && item.fixture?.status !== "live") return false;
      if (tab === "local" && !item.localRow) return false;
      if (tab === "result" && item.fixture?.status !== "finished") return false;
      if (tab === "gap" && item.moveCount === 0 && !item.hasLocalUpdate && !(item.localRow && item.mix555Row)) {
        return false;
      }

      if (tab === "home") {
        if (homeFilter === "live" && item.fixture?.status !== "live") return false;
        if (homeFilter === "local" && !item.localRow) return false;
        if (homeFilter === "mix555" && !item.mix555Row) return false;
        if (homeFilter === "moved" && item.moveCount === 0 && !item.hasLocalUpdate) return false;
      }

      if (q) {
        const hay = `${item.homeTeam} ${item.awayTeam} ${item.league}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, tab, homeFilter, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, MergedPreviewItem[]>();
    for (const item of visibleItems) {
      const bucket = map.get(item.league);
      if (bucket) bucket.push(item);
      else map.set(item.league, [item]);
    }
    return Array.from(map.entries());
  }, [visibleItems]);

  const activeItem = useMemo(() => {
    if (selectedKey) {
      const hit = visibleItems.find((i) => i.key === selectedKey) ?? items.find((i) => i.key === selectedKey);
      if (hit) return hit;
    }
    return visibleItems[0] ?? null;
  }, [selectedKey, visibleItems, items]);

  // Apple Liquid Glass palette tokens
  const shellBg = isLight ? "bg-[#f2f2f7] text-[#111113]" : "bg-[#09090b] text-[#f5f5f7]";
  const topBarBg = isLight
    ? "bg-white/65 border-black/[0.06] backdrop-blur-2xl"
    : "bg-[#141417]/65 border-white/[0.08] backdrop-blur-2xl";
  const cardBg = "liquid-glass-card border-transparent";
  const subtleBorder = isLight ? "border-black/[0.06]" : "border-white/[0.07]";
  const mutedText = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const faintText = isLight ? "text-[#8e8e93]" : "text-[#636366]";

  const navTabs: Array<{ id: PreviewTab; icon: typeof Home; label: string; badge?: number; live?: boolean }> = [
    { id: "home", icon: Home, label: mm ? "ပင်မ" : "Home" },
    { id: "live", icon: Radio, label: "Live", badge: counts.live > 0 ? counts.live : undefined, live: true },
    { id: "local", icon: Layers, label: "Local", badge: counts.local > 0 ? counts.local : undefined },
    {
      id: "gap",
      icon: TrendingUp,
      label: mm ? "ကြေးဟ" : "Gap",
      badge: counts.paired > 0 ? counts.paired : counts.moved > 0 ? counts.moved : undefined,
    },
    { id: "result", icon: Trophy, label: mm ? "ရလဒ်" : "Result" },
  ];

  const renderInspector = (item: MergedPreviewItem | null, onClose?: () => void) => {
    if (!item) {
      return (
        <div className="flex h-full min-h-[280px] flex-col items-center justify-center px-6 py-12 text-center">
          <div
            className={`mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border ${subtleBorder} ${
              isLight ? "bg-slate-50 text-slate-400" : "bg-white/[0.03] text-slate-500"
            }`}
          >
            <Sparkles className="h-5 w-5" />
          </div>
          <p className="text-sm font-bold tracking-tight">
            {mm ? "ပွဲစဉ်တစ်ခု ရွေးကြည့်ပါ" : "Select a match to inspect"}
          </p>
          <p className={`mt-1 max-w-xs text-xs leading-relaxed ${mutedText}`}>
            {mm
              ? "Local ကြေး (Body 1 / Body 2 / G ↑ / G ↓)၊ 555mix နှိုင်းယှဉ်ချက်နဲ့ ကြေးပြောင်းမှတ်တမ်းကို ဒီမှာ အပြည့်ပြပေးပါမယ်။"
              : "Inspect full Local odds (Body 1/2, G↑/G↓), 555mix comparison, and odds timeline here."}
          </p>
        </div>
      );
    }

    const liveInfo = describeLiveFixture(item.fixture, language);
    const isLive = item.fixture?.status === "live";
    const isFinished = item.fixture?.status === "finished";
    const homeScore = item.fixture?.home?.score;
    const awayScore = item.fixture?.away?.score;
    const hasScore = typeof homeScore === "number" && typeof awayScore === "number";
    const bucket = item.mix555Id ? mix555History[item.mix555Id] : undefined;
    const opening = bucket?.opening;
    const bodyChanges = (bucket?.changes ?? []).filter((c) => c.kind === "body");
    const goalChanges = (bucket?.changes ?? []).filter((c) => c.kind === "goal");
    const sideChanges = (bucket?.changes ?? []).filter((c) => c.kind === "side");

    return (
      <div className="flex h-full flex-col">
        {/* Elevated Match Scoreboard Header */}
        <div
          className={`relative shrink-0 border-b px-4 pt-4 pb-4 sm:px-5 ${subtleBorder} ${
            isLight
              ? "bg-gradient-to-b from-slate-50/90 to-white"
              : "bg-gradient-to-b from-white/[0.03] to-transparent"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className={`flex min-w-0 items-center gap-1.5 text-[11px] font-medium ${mutedText}`}>
              <LeagueBadge
                league={item.league}
                file={findLeagueBadgeFile(item.league) ?? undefined}
                size={15}
                isLight={isLight}
              />
              <span className="truncate">{item.league}</span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                  isLive
                    ? isLight
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-emerald-500/15 text-emerald-400"
                    : isFinished
                    ? isLight
                      ? "bg-slate-100 text-slate-600"
                      : "bg-white/[0.06] text-slate-300"
                    : isLight
                    ? "bg-slate-100 text-slate-500"
                    : "bg-white/[0.05] text-slate-400"
                }`}
              >
                {isLive && (
                  <span className={`live-blink-dot ${isLight ? "" : "live-blink-dot-dark"}`} />
                )}
                {isLive
                  ? liveInfo.state && liveInfo.state.toUpperCase() !== "LIVE"
                    ? liveInfo.state
                    : "LIVE"
                  : isFinished
                  ? "FT"
                  : localTimeLabel(item.time)}
              </span>
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={mm ? "ပိတ်ရန်" : "Close"}
                  className={`rounded-full p-1.5 transition ${
                    isLight
                      ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      : "bg-white/[0.08] text-slate-300 hover:bg-white/[0.14]"
                  }`}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Balanced Matchup Scoreboard */}
          <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
            <div className="min-w-0 text-left">
              <p className="truncate text-[14px] sm:text-[15px] font-bold tracking-tight leading-snug">
                {item.homeTeam}
              </p>
              <span className={`text-[10px] font-medium ${faintText}`}>
                {mm ? "အိမ်ကွင်း" : "Home"}
              </span>
            </div>

            <div className="shrink-0 text-center">
              {hasScore ? (
                <div className="inline-flex items-center gap-2 font-mono text-2xl font-bold tabular-nums tracking-tight">
                  <span>{homeScore}</span>
                  <span className={`text-base font-normal ${faintText}`}>–</span>
                  <span>{awayScore}</span>
                </div>
              ) : (
                <div className={`font-mono text-xs font-semibold tabular-nums ${mutedText}`}>
                  {localTimeLabel(item.time)}
                </div>
              )}
            </div>

            <div className="min-w-0 text-right">
              <p className="truncate text-[14px] sm:text-[15px] font-bold tracking-tight leading-snug">
                {item.awayTeam}
              </p>
              <span className={`text-[10px] font-medium ${faintText}`}>
                {mm ? "အဝေးကွင်း" : "Away"}
              </span>
            </div>
          </div>
        </div>

        {/* Scrollable Detail Content */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5 space-y-4">
          {/* 1. Full Local Baseline Sheet Odds */}
          <section className={`overflow-hidden rounded-2xl border ${cardBg}`}>
            <div className={`flex items-center justify-between border-b px-3.5 py-2.5 ${subtleBorder}`}>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-sky-500" />
                <span className="text-xs font-bold tracking-tight">
                  {mm ? "Local ကြေးဇယား (Baseline)" : "Local Odds Sheet"}
                </span>
              </div>
              {item.localRow && (
                <span
                  className={`font-mono text-[10px] font-semibold ${
                    item.hasLocalUpdate ? "text-[#EF4444]" : mutedText
                  }`}
                >
                  {item.hasLocalUpdate
                    ? mm
                      ? "အနီရောင် ပြောင်းထား"
                      : "Updated"
                    : mm
                    ? "မူလကြေး"
                    : "Base"}
                </span>
              )}
            </div>

            {item.localRow ? (
              <div className={`grid grid-cols-4 divide-x ${subtleBorder}`}>
                <LocalOddsCell
                  label="G ↑"
                  value={item.localRow.goalLine}
                  prev={item.localRow.prevGoalLine}
                  isLight={isLight}
                />
                <LocalOddsCell
                  label={mm ? "အိမ် Body" : "Body 1"}
                  value={item.localRow.handicap}
                  prev={item.localRow.prevHandicap}
                  arrow={Boolean(item.localRow.homeHasArrow)}
                  isLight={isLight}
                />
                <LocalOddsCell
                  label={mm ? "ဧည့် Body" : "Body 2"}
                  value={item.localRow.awayOdds}
                  prev={item.localRow.prevAwayOdds}
                  arrow={Boolean(item.localRow.awayHasArrow)}
                  isLight={isLight}
                />
                <LocalOddsCell
                  label="G ↓"
                  value={item.localRow.goalDown}
                  prev={item.localRow.prevGoalDown}
                  isLight={isLight}
                />
              </div>
            ) : (
              <p className={`px-4 py-4 text-center text-xs ${mutedText}`}>
                {mm
                  ? "ဒီပွဲစဉ်ကို Local ကြေးစာရွက်ထဲမှာ မရှိသေးပါ။"
                  : "This fixture is not present in Local Baseline yet."}
              </p>
            )}
          </section>

          {/* 2. Local vs 555mix Side-by-Side Comparison */}
          <section className={`overflow-hidden rounded-2xl border ${cardBg}`}>
            <div className={`flex items-center justify-between border-b px-3.5 py-2.5 ${subtleBorder}`}>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                <span className="text-xs font-bold tracking-tight">
                  {mm ? "Local vs 555mix နှိုင်းယှဉ်ချက်" : "Local vs 555mix"}
                </span>
              </div>
              <span
                className={`text-[10px] font-semibold ${
                  item.localRow && item.mix555Row
                    ? isLight
                      ? "text-emerald-700"
                      : "text-emerald-400"
                    : mutedText
                }`}
              >
                {item.localRow && item.mix555Row
                  ? mm
                    ? "နှစ်ဖက်တွဲပြီး"
                    : "Paired"
                  : mm
                  ? "တစ်ဖက်သာ"
                  : "Single source"}
              </span>
            </div>
            <div className={`divide-y ${subtleBorder}`}>
              <div
                className={`grid grid-cols-3 px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider ${faintText} ${
                  isLight ? "bg-slate-50/70" : "bg-white/[0.02]"
                }`}
              >
                <span>{mm ? "ကြေး" : "Market"}</span>
                <span className="text-center">Local</span>
                <span className="text-right">555mix</span>
              </div>
              <div className="grid grid-cols-3 items-center px-3.5 py-2.5 text-xs font-mono tabular-nums">
                <span className="font-sans font-semibold text-sky-500">Body</span>
                <span className="text-center font-semibold">{rowBodyCompact(item.localRow)}</span>
                <span className="text-right font-bold">{rowBodyCompact(item.mix555Row)}</span>
              </div>
              <div className="grid grid-cols-3 items-center px-3.5 py-2.5 text-xs font-mono tabular-nums">
                <span className="font-sans font-semibold text-violet-500">Goal</span>
                <span className="text-center font-semibold">{rowGoalCompact(item.localRow)}</span>
                <span className="text-right font-bold">{rowGoalCompact(item.mix555Row)}</span>
              </div>
            </div>
            <div
              className={`flex items-center justify-between gap-2 border-t px-3.5 py-2 text-[11px] ${subtleBorder} ${
                isLight ? "bg-amber-50/60 text-amber-800" : "bg-amber-500/[0.06] text-amber-300"
              }`}
            >
              <span className="font-semibold">
                {mm ? "ကြေးအဟ တွက်ချက်မှု (Next Step)" : "Odds Gap Engine (Next Step)"}
              </span>
              <span className="font-mono text-[10px] opacity-80">
                {item.localRow && item.mix555Row ? "Ready" : "Waiting"}
              </span>
            </div>
          </section>

          {/* 3. Opening Odds Summary (555mix) */}
          {opening && (
            <div
              className={`rounded-2xl border px-3.5 py-3 ${
                isLight ? "border-amber-200/70 bg-amber-50/55" : "border-amber-500/20 bg-amber-500/[0.06]"
              }`}
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-warn">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  {mm ? "555mix အထိုင်ကြေး (Opening)" : "555mix Opening Odds"}
                </span>
                <span className={`font-mono tabular-nums ${mutedText}`}>
                  {formatMix555ClockFromMs(opening.recordedAt)}
                </span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-xs tabular-nums">
                <div className={`flex items-center justify-between rounded-xl px-3 py-2 ${isLight ? "bg-white/85" : "bg-black/25"}`}>
                  <span className={`font-sans text-[11px] ${mutedText}`}>Body</span>
                  <span className="font-bold">{opening.handicap || "—"}</span>
                </div>
                <div className={`flex items-center justify-between rounded-xl px-3 py-2 ${isLight ? "bg-white/85" : "bg-black/25"}`}>
                  <span className={`font-sans text-[11px] ${mutedText}`}>Goal</span>
                  <span className="font-bold">{opening.goalLine || "—"}</span>
                </div>
              </div>
            </div>
          )}

          {/* 4. Odds Movement Timeline (555mix) */}
          {(bodyChanges.length > 0 || goalChanges.length > 0) && (
            <div className="space-y-3">
              {[
                { label: "Body", color: "bg-sky-500", list: bodyChanges },
                { label: "Goal", color: "bg-violet-500", list: goalChanges },
              ]
                .filter((g) => g.list.length > 0)
                .map((group) => (
                  <div key={group.label} className={`overflow-hidden rounded-2xl border ${cardBg}`}>
                    <div className={`flex items-center justify-between border-b px-3.5 py-2.5 ${subtleBorder}`}>
                      <span className="inline-flex items-center gap-2 text-xs font-bold">
                        <span className={`h-2 w-2 rounded-full ${group.color}`} />
                        {group.label}
                      </span>
                      <span className={`font-mono text-[11px] tabular-nums ${mutedText}`}>
                        {group.list.length}×
                      </span>
                    </div>
                    <ul className={`divide-y ${subtleBorder}`}>
                      {group.list.slice(0, 8).map((ch, idx) => {
                        const dir = mix555MoveDirection(ch.from, ch.to);
                        const isLatest = idx === 0;
                        return (
                          <li
                            key={`${group.label}-${ch.at}-${idx}`}
                            className={`flex items-center justify-between gap-2 px-3.5 py-2 text-xs ${
                              isLatest ? (isLight ? "bg-slate-50/70" : "bg-white/[0.025]") : ""
                            }`}
                          >
                            <div className="grid grid-cols-[minmax(3.4rem,auto)_1rem_minmax(4.2rem,auto)] items-center gap-x-2 font-mono tabular-nums">
                              <span className={`text-right line-through decoration-slate-400/70 ${mutedText}`}>
                                {ch.from || "—"}
                              </span>
                              <span className={`text-center text-[10px] ${faintText}`}>→</span>
                              <span
                                className={`inline-flex min-w-[4.2rem] items-center justify-center rounded-md px-2 py-0.5 leading-tight ${
                                  isLatest ? `font-bold ${movePillClass(dir, isLight)}` : `font-semibold ${moveColorClass(dir, isLight)}`
                                }`}
                              >
                                {ch.to || "—"}
                              </span>
                            </div>
                            <span className={`font-mono text-[11px] tabular-nums ${mutedText}`}>
                              {formatMix555ClockFromMs(ch.at)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
            </div>
          )}

          {/* 5. Side Flip History */}
          {sideChanges.length > 0 && (
            <div className={`overflow-hidden rounded-2xl border ${isLight ? "border-amber-200 bg-white" : "border-amber-500/25 bg-[#101828]"}`}>
              <div className={`flex items-center justify-between border-b px-3.5 py-2.5 text-xs font-bold text-warn ${isLight ? "border-amber-100 bg-amber-50/70" : "border-amber-500/15 bg-amber-500/[0.07]"}`}>
                <span>{mm ? "ဘက်ပြောင်းမှတ်တမ်း (Side Flip)" : "Side Flip History"}</span>
                <span className="font-mono text-[11px]">{sideChanges.length}×</span>
              </div>
              <ul className={`divide-y ${subtleBorder}`}>
                {sideChanges.map((ch, idx) => (
                  <li key={`side-${ch.at}-${idx}`} className="flex items-center justify-between px-3.5 py-2 text-xs">
                    <span className="font-semibold text-warn">
                      {(ch.from === "home" ? (mm ? "အိမ် ↑" : "Home ↑") : mm ? "ဧည့် ↑" : "Away ↑")} →{" "}
                      {(ch.to === "home" ? (mm ? "အိမ် ↑" : "Home ↑") : mm ? "ဧည့် ↑" : "Away ↑")}
                    </span>
                    <span className={`font-mono text-[11px] tabular-nums ${mutedText}`}>
                      {formatMix555ClockFromMs(ch.at)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderMatchCard = (item: MergedPreviewItem) => {
    const isLive = item.fixture?.status === "live";
    const isFinished = item.fixture?.status === "finished";
    const liveInfo = describeLiveFixture(item.fixture, language);
    const homeScore = item.fixture?.home?.score;
    const awayScore = item.fixture?.away?.score;
    const hasScore = typeof homeScore === "number" && typeof awayScore === "number";
    const selected = activeItem?.key === item.key;
    const showFullLocal = tab === "local" || (Boolean(item.localRow) && !item.mix555Row);

    return (
      <button
        key={item.key}
        type="button"
        onClick={() => {
          setSelectedKey(item.key);
          setMobileDetailOpen(true);
        }}
        className={`group w-full text-left overflow-hidden rounded-2xl border transition-all duration-150 ${cardBg} ${
          selected
            ? isLight
              ? "border-slate-400 ring-1 ring-slate-900/10 shadow-sm"
              : "border-emerald-500/45 ring-1 ring-emerald-500/20 bg-[#121c2e]"
            : isLight
            ? "hover:border-slate-300 hover:shadow-sm"
            : "hover:border-white/[0.15] hover:bg-[#121b2d]"
        }`}
      >
        {/* Top Row: Time/Minute Rail | Teams | Score + Glow Green Dot */}
        <div className="flex items-center gap-3 px-3.5 py-3">
          <div
            className={`w-[52px] shrink-0 border-r pr-2.5 text-center font-mono text-[11px] tabular-nums leading-tight ${subtleBorder} ${
              isLive
                ? isLight
                  ? "font-bold text-emerald-700"
                  : "font-bold text-emerald-400"
                : isFinished
                ? "font-semibold"
                : mutedText
            }`}
          >
            {isLive
              ? liveInfo.state && liveInfo.state.toUpperCase() !== "LIVE"
                ? liveInfo.state
                : "LIVE"
              : isFinished
              ? "FT"
              : localTimeLabel(item.time)}
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-1.5 min-w-0">
              {item.localRow?.homeHasArrow && (
                <span className="text-[11px] font-bold text-sky-500 shrink-0">↑</span>
              )}
              <p className="truncate text-[13.5px] font-semibold tracking-tight leading-snug">
                {item.homeTeam}
              </p>
            </div>
            <div className="flex items-center gap-1.5 min-w-0">
              {item.localRow?.awayHasArrow && (
                <span className="text-[11px] font-bold text-sky-500 shrink-0">↑</span>
              )}
              <p className="truncate text-[13.5px] font-semibold tracking-tight leading-snug">
                {item.awayTeam}
              </p>
            </div>
          </div>

          {hasScore ? (
            <div className="flex shrink-0 items-center gap-2.5 pl-1 pr-2">
              {isLive && (
                <span
                  className={`live-blink-dot shrink-0 ${isLight ? "" : "live-blink-dot-dark"}`}
                  aria-label={mm ? "တိုက်ရိုက်" : "Live"}
                />
              )}
              <div className="flex min-w-[18px] flex-col items-end font-mono text-[14.5px] font-bold tabular-nums leading-snug">
                <span>{homeScore}</span>
                <span>{awayScore}</span>
              </div>
            </div>
          ) : isLive ? (
            <div className="flex shrink-0 items-center justify-center pr-2">
              <span
                className={`live-blink-dot shrink-0 ${isLight ? "" : "live-blink-dot-dark"}`}
                aria-label={mm ? "တိုက်ရိုက်" : "Live"}
              />
            </div>
          ) : (
            <span className={`shrink-0 pr-2 font-mono text-xs ${faintText}`}>—</span>
          )}
        </div>

        {/* Bottom Odds Strip: Full 4-col Local OR Crisp 3-col Paired Strip */}
        {showFullLocal && item.localRow ? (
          <div
            className={`grid grid-cols-4 divide-x border-t ${subtleBorder} ${
              isLight ? "bg-slate-50/75 divide-slate-200/75" : "bg-black/25 divide-white/[0.06]"
            }`}
          >
            <LocalOddsCell
              label="G ↑"
              value={item.localRow.goalLine}
              prev={item.localRow.prevGoalLine}
              isLight={isLight}
            />
            <LocalOddsCell
              label="Body 1"
              value={item.localRow.handicap}
              prev={item.localRow.prevHandicap}
              arrow={Boolean(item.localRow.homeHasArrow)}
              isLight={isLight}
            />
            <LocalOddsCell
              label="Body 2"
              value={item.localRow.awayOdds}
              prev={item.localRow.prevAwayOdds}
              arrow={Boolean(item.localRow.awayHasArrow)}
              isLight={isLight}
            />
            <LocalOddsCell
              label="G ↓"
              value={item.localRow.goalDown}
              prev={item.localRow.prevGoalDown}
              isLight={isLight}
            />
          </div>
        ) : (
          <div
            className={`grid grid-cols-3 divide-x border-t text-[11px] font-mono tabular-nums ${subtleBorder} ${
              isLight ? "bg-slate-50/75 divide-slate-200/75" : "bg-black/25 divide-white/[0.06]"
            }`}
          >
            <div className="truncate px-2.5 py-2 text-center">
              <span className={`font-sans text-[10px] font-medium mr-1 ${mutedText}`}>Local</span>
              <span className="font-bold">{rowBodyCompact(item.localRow)}</span>
            </div>
            <div className="truncate px-2.5 py-2 text-center">
              <span className={`font-sans text-[10px] font-medium mr-1 ${mutedText}`}>555</span>
              <span className="font-bold">{rowBodyCompact(item.mix555Row)}</span>
            </div>
            <div
              className={`truncate px-2.5 py-2 text-center font-sans text-[11px] font-bold ${
                item.hasSideFlip || item.moveCount > 0 || item.hasLocalUpdate
                  ? isLight
                    ? "bg-amber-50 text-amber-700"
                    : "bg-amber-500/[0.11] text-amber-400"
                  : item.localRow && item.mix555Row
                  ? isLight
                    ? "bg-emerald-50/80 text-emerald-700"
                    : "bg-emerald-500/[0.09] text-emerald-400"
                  : mutedText
              }`}
            >
              {item.hasSideFlip
                ? mm
                  ? "ဘက်ပြောင်း"
                  : "Side Flip"
                : item.moveCount > 0
                ? mm
                  ? `ပြောင်း ${item.moveCount}×`
                  : `Moved ${item.moveCount}×`
                : item.hasLocalUpdate
                ? mm
                  ? "Local ပြောင်း"
                  : "Local Δ"
                : item.localRow && item.mix555Row
                ? mm
                  ? "တွဲပြီး"
                  : "Paired"
                : rowGoalCompact(item.mix555Row || item.localRow)}
            </div>
          </div>
        )}
      </button>
    );
  };

  return (
    <div
      className={`flex h-full min-h-[calc(100dvh-7rem)] flex-col overflow-hidden rounded-2xl border shadow-sm ${shellBg} ${
        isLight ? "border-slate-200/90" : "border-white/[0.08]"
      }`}
    >
      {/* Sleek Sticky Header */}
      <header className={`flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3 ${topBarBg}`}>
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToAdmin}
            title={mm ? "Admin ဆီ ပြန်သွားရန်" : "Back to Admin"}
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition ${
              isLight
                ? "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                : "border-white/[0.08] bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]"
            }`}
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm">
              <Activity className="h-4 w-4" />
            </span>
            <div className="min-w-0 leading-none">
              <p className="truncate text-[14.5px] font-bold tracking-tight">OddsPulse</p>
              <p className={`mt-0.5 hidden sm:block text-[10px] font-medium ${mutedText}`}>
                {mm ? "Live · Local · 555mix" : "Live · Local · 555mix"}
              </p>
            </div>
          </div>
        </div>

        {/* Desktop / Tablet Top Navigation */}
        <nav className={`hidden lg:flex items-center gap-0.5 rounded-xl border p-1 ${subtleBorder} ${isLight ? "bg-slate-100/80" : "bg-black/25"}`}>
          {navTabs.map((nt) => {
            const Icon = nt.icon;
            const active = tab === nt.id;
            return (
              <button
                key={nt.id}
                type="button"
                onClick={() => setTab(nt.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? isLight
                      ? "bg-white text-slate-900 shadow-xs"
                      : "bg-white/[0.12] text-white shadow-xs"
                    : isLight
                    ? "text-slate-600 hover:text-slate-900"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${nt.live && counts.live > 0 ? "text-emerald-500" : ""}`} />
                <span>{nt.label}</span>
                {typeof nt.badge === "number" && (
                  <span
                    className={`font-mono text-[10px] font-bold tabular-nums ${
                      nt.live
                        ? "text-emerald-500"
                        : active
                        ? isLight
                          ? "text-slate-600"
                          : "text-amber-300"
                        : faintText
                    }`}
                  >
                    {nt.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Utilities */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label={mm ? "ရှာရန်" : "Search"}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-xl transition ${
              searchOpen
                ? isLight
                  ? "bg-slate-900 text-white"
                  : "bg-white/15 text-white"
                : isLight
                ? "text-slate-600 hover:bg-slate-100"
                : "text-slate-300 hover:bg-white/[0.06]"
            }`}
          >
            <Search className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onOpenNotices}
            aria-label={mm ? "အသိပေးချက်" : "Notifications"}
            className={`relative inline-flex h-9 w-9 items-center justify-center rounded-xl transition ${
              isLight ? "text-slate-600 hover:bg-slate-100" : "text-slate-300 hover:bg-white/[0.06]"
            }`}
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute right-1.5 top-1.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-amber-500 px-1 font-mono text-[9px] font-bold text-slate-950">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab("account")}
            aria-label={mm ? "အကောင့်" : "Account"}
            className={`hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-xl border transition ${
              tab === "account"
                ? isLight
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : isLight
                ? "border-slate-200 text-slate-600 hover:bg-slate-100"
                : "border-white/[0.08] text-slate-300 hover:bg-white/[0.06]"
            }`}
          >
            <User className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Live Admin Broadcast Banner */}
      {(() => {
        const latest = broadcasts.find(
          (item) =>
            item.active &&
            (item.audience === "all" || item.audience === "app" || item.audience === "vip") &&
            !(dismissedBroadcastIds && dismissedBroadcastIds.has(item.id))
        );
        if (!latest) return null;
        return (
          <div
            className={`shrink-0 border-b px-4 py-2.5 flex items-start gap-2.5 ${subtleBorder} ${
              isLight ? "bg-amber-50/70" : "bg-amber-500/10"
            }`}
          >
            <Megaphone
              className={`h-4 w-4 mt-0.5 shrink-0 ${
                isLight ? "text-amber-700" : "text-amber-400"
              }`}
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold leading-snug">{latest.title}</p>
              <p className={`text-[11px] mt-0.5 leading-snug line-clamp-2 ${mutedText}`}>
                {latest.body}
              </p>
              {latest.linkUrl && (
                <a
                  href={latest.linkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`mt-1 inline-flex items-center gap-1 text-[11px] font-semibold underline underline-offset-2 ${
                    isLight ? "text-sky-700" : "text-sky-400"
                  }`}
                >
                  <ExternalLink className="h-3 w-3 shrink-0" />
                  <span>{mm ? "ဖွင့်ကြည့်ရန်" : "Open link"}</span>
                </a>
              )}
            </div>
            {onDismissBroadcast && (
              <button
                type="button"
                onClick={() => onDismissBroadcast(latest.id)}
                aria-label={mm ? "ပိတ်" : "Dismiss"}
                className={`rounded-md p-1 shrink-0 transition ${
                  isLight ? "text-slate-500 hover:bg-slate-200/70" : "text-slate-400 hover:bg-white/10"
                }`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        );
      })()}

      {/* Expandable Search Bar */}
      {searchOpen && (
        <div className={`flex shrink-0 items-center gap-2.5 border-b px-4 py-2.5 ${subtleBorder} ${isLight ? "bg-white/80 backdrop-blur-xl" : "bg-[#1c1c1e]/85 backdrop-blur-xl"}`}>
          <Search className={`h-4 w-4 shrink-0 ${mutedText}`} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={mm ? "အသင်း သို့မဟုတ် လိဂ် ရှာရန်..." : "Search club or league..."}
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
            autoFocus
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} className={`rounded-md p-1 ${mutedText}`}>
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Main Content */}
      {tab === "account" ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto max-w-2xl space-y-4">
            <div className={`rounded-2xl border p-5 ${cardBg}`}>
              <div className="flex items-center gap-3.5">
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500/20 to-sky-500/20 ring-1 ${
                    isLight ? "ring-emerald-200 text-emerald-700" : "ring-emerald-500/30 text-emerald-300"
                  }`}
                >
                  <User className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-bold tracking-tight">
                    {userEmail || (mm ? "အကောင့်ဝင်မထားပါ" : "Not signed in")}
                  </p>
                  <p className={`mt-0.5 text-xs ${mutedText}`}>
                    {mm
                      ? "Users Web & APK Preview · Live, Local, 555mix, Alerts"
                      : "Users Web & APK Preview · Live, Local, 555mix & Alerts"}
                  </p>
                </div>
              </div>
            </div>

            <div className={`overflow-hidden rounded-2xl border divide-y ${cardBg} ${subtleBorder}`}>
              <div className="flex items-center justify-between px-4 py-3.5">
                <div>
                  <p className="text-sm font-semibold">{mm ? "555mix ကြေးပြောင်း အသိပေးချက်" : "Odds Change Alerts"}</p>
                  <p className={`text-xs ${mutedText}`}>{mm ? "Body / Goal ကြေးပြောင်းလဲမှု" : "Body & Goal moves"}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={oddsAlertsEnabled}
                  onClick={onToggleOddsAlerts}
                  className={`relative inline-flex h-[20px] w-[36px] shrink-0 items-center rounded-full p-[2px] transition-colors duration-200 ${
                    oddsAlertsEnabled
                      ? isLight ? "bg-[#34c759]" : "bg-[#30d158]"
                      : isLight ? "bg-black/[0.16]" : "bg-white/[0.2]"
                  }`}
                >
                  <span className={`inline-block h-[16px] w-[16px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.28)] transition-transform duration-200 ease-[cubic-bezier(0.28,1.18,0.42,1)] ${oddsAlertsEnabled ? "translate-x-[16px]" : "translate-x-0"}`} />
                </button>
              </div>
              {(
                [
                  { key: "kickoff" as const, title: mm ? "ပွဲစ (Kick-off)" : "Kick-off Alerts" },
                  { key: "score" as const, title: mm ? "ဂိုးသွင်း (Goal)" : "Goal Alerts" },
                  { key: "finished" as const, title: mm ? "ပွဲပြီး (FT)" : "Full-Time Alerts" },
                ] as const
              ).map((row) => {
                const on = matchAlertPrefs.enabled && matchAlertPrefs[row.key];
                return (
                  <div key={row.key} className="flex items-center justify-between px-4 py-3.5">
                    <span className="text-sm font-semibold">{row.title}</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={on}
                      onClick={() => onToggleMatchAlert(row.key)}
                      className={`relative inline-flex h-[20px] w-[36px] shrink-0 items-center rounded-full p-[2px] transition-colors duration-200 ${
                        on
                          ? isLight ? "bg-[#34c759]" : "bg-[#30d158]"
                          : isLight ? "bg-black/[0.16]" : "bg-white/[0.2]"
                      }`}
                    >
                      <span className={`inline-block h-[16px] w-[16px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.28)] transition-transform duration-200 ease-[cubic-bezier(0.28,1.18,0.42,1)] ${on ? "translate-x-[16px]" : "translate-x-0"}`} />
                    </button>
                  </div>
                );
              })}
              <button
                type="button"
                onClick={onOpenSettings}
                className={`flex w-full items-center justify-between px-4 py-3.5 text-left text-sm font-semibold transition ${
                  isLight ? "hover:bg-slate-50" : "hover:bg-white/[0.03]"
                }`}
              >
                <span>{mm ? "အသံ ၅ မျိုးနှင့် Setting အပြည့်" : "Sound Tones & Full Settings"}</span>
                <ArrowRight className={`h-4 w-4 ${mutedText}`} />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="min-h-0 flex-1 grid grid-cols-1 lg:grid-cols-[minmax(0,1.22fr)_minmax(360px,1fr)] overflow-hidden">
          {/* LEFT PANE: Quick KPI Bar + Filter Strip + League Cards */}
          <div className={`flex min-h-0 flex-col lg:border-r ${subtleBorder}`}>
            {/* Compact Interactive KPI Strip on Home */}
            {tab === "home" && (
              <div className={`shrink-0 border-b px-3 py-3 sm:px-4 space-y-3 ${subtleBorder} ${isLight ? "bg-white/70" : "bg-white/[0.015]"}`}>
                <div className="grid grid-cols-4 gap-2">
                  {(
                    [
                      { id: "live" as const, label: "Live", value: counts.live, dot: counts.live > 0 },
                      { id: "local" as const, label: "Local", value: counts.local },
                      { id: "mix555" as const, label: "555mix", value: counts.mix },
                      { id: "moved" as const, label: mm ? "ပြောင်း" : "Moved", value: counts.moved },
                    ] as const
                  ).map((stat) => {
                    const active = homeFilter === stat.id;
                    return (
                      <button
                        key={stat.id}
                        type="button"
                        onClick={() => setHomeFilter(active ? "all" : stat.id)}
                        className={`flex flex-col items-start rounded-xl border px-2.5 py-2 text-left transition ${
                          active
                            ? isLight
                              ? "border-slate-900 bg-slate-900 text-white"
                              : "border-emerald-500/45 bg-emerald-500/15 text-white"
                            : isLight
                            ? "border-slate-200 bg-white hover:border-slate-300"
                            : "border-white/[0.07] bg-[#101828] hover:border-white/[0.15]"
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold opacity-75">
                          {"dot" in stat && stat.dot && (
                            <span className={`live-blink-dot ${isLight && !active ? "" : "live-blink-dot-dark"}`} />
                          )}
                          {stat.label}
                        </span>
                        <span className="mt-1 font-mono text-base font-bold tabular-nums leading-none">
                          {stat.value}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Underline Secondary Filter Tabs */}
                <div className="flex items-center gap-4 overflow-x-auto px-0.5">
                  {(
                    [
                      { id: "all" as const, label: mm ? "အားလုံး" : "All", count: counts.all },
                      { id: "live" as const, label: "Live", count: counts.live },
                      { id: "local" as const, label: "Local", count: counts.local },
                      { id: "mix555" as const, label: "555mix", count: counts.mix },
                      { id: "moved" as const, label: mm ? "ပြောင်း" : "Moved", count: counts.moved },
                    ] as const
                  ).map((f) => {
                    const active = homeFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setHomeFilter(f.id)}
                        className={`relative pb-1.5 text-xs font-semibold transition whitespace-nowrap ${
                          active ? (isLight ? "text-slate-900" : "text-white") : mutedText
                        }`}
                      >
                        <span>{f.label}</span>
                        <span className="ml-1 font-mono text-[10.5px] tabular-nums opacity-65">{f.count}</span>
                        {active && (
                          <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-emerald-500" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Local Tab Subtitle Bar */}
            {tab === "local" && (
              <div className={`flex shrink-0 items-center justify-between border-b px-4 py-2.5 text-xs ${subtleBorder} ${isLight ? "bg-white/70" : "bg-white/[0.015]"}`}>
                <span className="inline-flex items-center gap-2 font-bold">
                  <span className="h-2 w-2 rounded-full bg-sky-500" />
                  {mm ? "Local ကြေးဇယား (G ↑ · Body 1 · Body 2 · G ↓)" : "Local Odds Sheet (G↑ · Body 1 · Body 2 · G↓)"}
                </span>
                <span className={`font-mono text-[11px] tabular-nums ${mutedText}`}>
                  {visibleItems.length}
                </span>
              </div>
            )}

            {/* Match Feed */}
            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-4 space-y-4">
              {grouped.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center px-4">
                  <div className={`mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border ${subtleBorder} ${isLight ? "bg-white text-slate-400" : "bg-white/[0.03] text-slate-500"}`}>
                    <Clock className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-bold">
                    {mm ? "ဒီစာရင်းမှာ ပွဲစဉ် မရှိသေးပါ။" : "No matches in this view yet."}
                  </p>
                  <p className={`mt-1 max-w-xs text-xs leading-relaxed ${mutedText}`}>
                    {tab === "local"
                      ? mm
                        ? "Local Baseline ကြေးစာရွက် စကန်ဖတ်ထားရင် ဒီနေရာမှာ G ↑ / Body 1 / Body 2 / G ↓ အပြည့်ပြပါမယ်။"
                        : "Scan a Local Baseline sheet to view full G↑, Body 1, Body 2, and G↓ odds here."
                      : tab === "live"
                      ? mm
                        ? "လက်ရှိ Live ကန်နေတဲ့ပွဲ မရှိသေးပါ။"
                        : "No matches are currently live."
                      : tab === "gap"
                      ? mm
                        ? "Local နဲ့ 555mix ကြေးအဟ တွက်ချက်မှုကို မနက်ဖြန် ချိတ်ဆက်ပေးပါမယ်။"
                        : "Local vs 555mix odds gap scoring connects here next."
                      : mm
                      ? "Scan Result > Local Baseline သို့မဟုတ် 555mix ထဲက ပွဲစဉ်တွေ ဒီနေရာမှာ အလိုအလျောက် စုပြပေးပါမယ်။"
                      : "Matches from Local Baseline and 555mix appear here automatically."}
                  </p>
                </div>
              ) : (
                grouped.map(([league, leagueItems]) => (
                  <section key={league} className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <div className={`flex min-w-0 items-center gap-2 text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>
                        <LeagueBadge
                          league={league}
                          file={findLeagueBadgeFile(league) ?? undefined}
                          size={15}
                          isLight={isLight}
                        />
                        <span className="truncate">{league}</span>
                      </div>
                      <span className={`font-mono text-[10px] font-semibold tabular-nums ${faintText}`}>
                        {leagueItems.length}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {leagueItems.map(renderMatchCard)}
                    </div>
                  </section>
                ))
              )}
            </div>
          </div>

          {/* RIGHT PANE: Sticky Match Inspector (Desktop / Tablet lg+) */}
          <aside className={`hidden lg:flex min-h-0 flex-col ${isLight ? "bg-white/75" : "bg-[#1c1c1e]/70"}`}>
            {renderInspector(activeItem)}
          </aside>
        </div>
      )}

      {/* Sleek Mobile / Tablet Bottom Dock (5 Tabs + Account shortcut in header? Show all 5 main + compact Account via header icon!) */}
      <nav
        className={`flex shrink-0 items-center justify-around border-t px-1 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden ${topBarBg}`}
      >
        {navTabs.map((nt) => {
          const Icon = nt.icon;
          const active = tab === nt.id;
          return (
            <button
              key={nt.id}
              type="button"
              onClick={() => setTab(nt.id)}
              className={`relative flex min-w-[56px] flex-col items-center gap-0.5 rounded-full px-2.5 py-1.5 text-[10px] font-semibold transition ${
                active
                  ? "liquid-active-item"
                  : mutedText
              }`}
            >
              <span className="relative">
                <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.25 : 1.85} />
                {typeof nt.badge === "number" && (
                  <span
                    className={`absolute -right-2.5 -top-1 rounded-full px-1 font-mono text-[9px] font-bold leading-tight ${
                      nt.live ? "bg-[#30d158] text-[#05240e]" : "bg-[#ffd60a] text-[#261f00]"
                    }`}
                  >
                    {nt.badge > 99 ? "99" : nt.badge}
                  </span>
                )}
              </span>
              <span>{nt.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setTab("account")}
          className={`flex min-w-[52px] flex-col items-center gap-0.5 rounded-full px-2 py-1.5 text-[10px] font-semibold transition ${
            tab === "account"
              ? "liquid-active-item"
              : mutedText
          }`}
        >
          <User className="h-[19px] w-[19px]" strokeWidth={tab === "account" ? 2.25 : 1.85} />
          <span>{mm ? "အကောင့်" : "Me"}</span>
        </button>
      </nav>

      {/* Mobile / Tablet Match Detail Bottom Sheet */}
      {mobileDetailOpen && activeItem && (
        <div
          role="presentation"
          onClick={() => setMobileDetailOpen(false)}
          className="confirm-dialog-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-[4px] lg:hidden"
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className={`mix555-sheet-panel liquid-glass-sheet flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[28px] lg:hidden ${
              isLight ? "text-[#111113]" : "text-[#f5f5f7]"
            }`}
          >
            <div className="flex shrink-0 justify-center pt-2.5 pb-1">
              <span className={`h-1 w-10 rounded-full ${isLight ? "bg-slate-300" : "bg-slate-700"}`} />
            </div>
            {renderInspector(activeItem, () => setMobileDetailOpen(false))}
          </div>
        </div>
      )}
    </div>
  );
}
