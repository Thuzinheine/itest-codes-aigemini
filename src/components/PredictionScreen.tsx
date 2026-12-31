import { useEffect, useMemo, useState } from "react";
import { ArrowRight, BarChart3, CheckCircle2, Percent, Search, Target, Trash2 } from "lucide-react";
import { impliedFromOverUnder, impliedFromWaterPair, formatPct } from "../../lib/prediction";
import { evaluatePredictions } from "../../lib/prediction-eval";
import { listPredictionSnapshots } from "../../lib/prediction-store";
import PredictionPanel, { type PredictionMatchOption } from "./PredictionPanel";
import PredictionCalibrationPanel from "./PredictionCalibrationPanel";

export type PredictionMarketRow = {
  id: string;
  league?: string;
  leagueEn?: string;
  homeTeam: string;
  awayTeam: string;
  homeTeamEn?: string;
  awayTeamEn?: string;
  time?: string;
  startTime?: string;
  handicap?: string;
  awayOdds?: string;
  overOdds?: string;
  underOdds?: string;
  source: "compare" | "local" | "mix555";
};

type PredictionSubTab = "market" | "stats" | "calibration";

interface PredictionScreenProps {
  isLight: boolean;
  language: "mm" | "en";
  marketRows: PredictionMarketRow[];
  geminiApiKey?: string;
}

const DAY_KEY_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Yangon",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function marketDayKey(startTime?: string): string {
  const raw = String(startTime ?? "").trim();
  if (!raw) return "no-date";
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return "no-date";
  return DAY_KEY_FMT.format(new Date(ms));
}

function marketDayLabel(key: string, mm: boolean): string {
  if (key === "no-date") return mm ? "ရက်စွဲ မသိ" : "No date";
  const [y, m, d] = key.split("-").map((v) => Number(v));
  if (!y || !m || !d) return key;
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekdaysEn = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const weekdaysMm = ["တနင်္ဂနွေ", "တနင်္လာ", "အင်္ဂါ", "ဗုဒ္ဓဟူး", "ကြာသပတေး", "သောကြာ", "စနေ"];
  const monthsEn = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const wd = dt.getUTCDay();
  const dayName = mm ? weekdaysMm[wd] : weekdaysEn[wd];
  const monthName = monthsEn[m - 1] || String(m);
  return mm ? `${dayName}, ${d} ${monthName}` : `${dayName}, ${monthName} ${d}`;
}

export default function PredictionScreen({
  isLight,
  language,
  marketRows,
  geminiApiKey = "",
}: PredictionScreenProps) {
  const mm = language === "mm";
  const [subTab, setSubTab] = useState<PredictionSubTab>("market");
  const [query, setQuery] = useState("");
  const [pickedMatch, setPickedMatch] = useState<PredictionMatchOption | null>(null);
  const [autoRunToken, setAutoRunToken] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [hiddenMarketIds, setHiddenMarketIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem("odds_prediction_hidden_market_v1");
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("odds_prediction_hidden_market_v1", JSON.stringify(hiddenMarketIds.slice(-2000)));
    } catch {
      /* ignore */
    }
  }, [hiddenMarketIds]);

  const hiddenMarketSet = useMemo(() => new Set(hiddenMarketIds), [hiddenMarketIds]);
  const hideMarketRow = (id: string) => {
    setHiddenMarketIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };
  const clearHiddenMarketRows = () => setHiddenMarketIds([]);

  const snapshotRows = useMemo(() => listPredictionSnapshots(), [refreshKey]);
  const summary = useMemo(() => evaluatePredictions(snapshotRows), [snapshotRows]);

  const enrichedMarket = useMemo(() => {
    const q = query.trim().toLowerCase();
    return marketRows
      .filter((row) => {
        if (hiddenMarketSet.has(row.id)) return false;
        if (!q) return true;
        return (
          row.homeTeam.toLowerCase().includes(q) ||
          row.awayTeam.toLowerCase().includes(q) ||
          (row.league || "").toLowerCase().includes(q)
        );
      })
      .map((row) => ({
        ...row,
        bodyProb: impliedFromWaterPair(row.handicap, row.awayOdds),
        ouProb: impliedFromOverUnder(row.overOdds, row.underOdds),
      }));
  }, [marketRows, query, hiddenMarketSet]);

  const marketDayGroups = useMemo(() => {
    const groups = new Map<string, typeof enrichedMarket>();
    for (const row of enrichedMarket) {
      const key = marketDayKey(row.startTime);
      const arr = groups.get(key);
      if (arr) arr.push(row);
      else groups.set(key, [row]);
    }
    return Array.from(groups.entries())
      .sort((a, b) => {
        if (a[0] === "no-date") return 1;
        if (b[0] === "no-date") return -1;
        return a[0].localeCompare(b[0]);
      })
      .map(([key, rows]) => ({ key, label: marketDayLabel(key, mm), rows }));
  }, [enrichedMarket, mm]);

  const hideMarketDay = (ids: string[]) => {
    if (ids.length === 0) return;
    setHiddenMarketIds((prev) => {
      const set = new Set(prev);
      let changed = false;
      for (const id of ids) {
        if (!set.has(id)) {
          set.add(id);
          changed = true;
        }
      }
      return changed ? Array.from(set) : prev;
    });
  };

  const withImpliedCount = useMemo(
    () =>
      marketRows.filter(
        (r) =>
          Boolean(impliedFromWaterPair(r.handicap, r.awayOdds)) ||
          Boolean(impliedFromOverUnder(r.overOdds, r.underOdds))
      ).length,
    [marketRows]
  );

  const matchOptions = useMemo<PredictionMatchOption[]>(
    () =>
      marketRows.map((r) => ({
        league: r.league,
        leagueEn: r.leagueEn,
        homeTeam: r.homeTeam,
        awayTeam: r.awayTeam,
        homeTeamEn: r.homeTeamEn,
        awayTeamEn: r.awayTeamEn,
      })),
    [marketRows]
  );

  const sendToPoisson = (row: PredictionMarketRow) => {
    setPickedMatch({
      league: row.league,
      leagueEn: row.leagueEn,
      homeTeam: row.homeTeam,
      awayTeam: row.awayTeam,
      homeTeamEn: row.homeTeamEn,
      awayTeamEn: row.awayTeamEn,
    });
    setAutoRunToken((t) => t + 1);
    setSubTab("stats");
  };

  // Monochrome Apple Liquid Glass + Pitch Emerald analytics system (matches index.css)
  // 90% neutral obsidian/alabaster/graphite · 1 signal hue (Emerald #10B981) · Crimson only for high risk/error
  const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const inkSecondary = isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]";
  const inkMuted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const hairline = isLight ? "border-black/[0.06]" : "border-white/[0.07]";
  const divideLine = isLight ? "divide-black/[0.055]" : "divide-white/[0.065]";
  const segmentTrack = isLight ? "bg-black/[0.05]" : "bg-white/[0.07]";
  const segmentIdle = isLight
    ? "text-[#48484a] hover:text-[#111113]"
    : "text-[#c7c7cc] hover:text-white";
  const rowHover = isLight ? "hover:bg-black/[0.025]" : "hover:bg-white/[0.035]";
  const iconNeutral = isLight
    ? "bg-black/[0.055] text-[#1c1c1e]"
    : "bg-white/[0.09] text-[#f5f5f7]";
  const iconActive = isLight
    ? "bg-[#10B981]/[0.1] text-[#10B981]"
    : "bg-[#10B981]/[0.14] text-[#10B981]";
  const activeRing = isLight
    ? "ring-[1.5px] ring-black/[0.16]"
    : "ring-[1.5px] ring-white/[0.26]";
  const inputCls = `prediction-field w-full h-11 sm:h-10 rounded-full pl-9 pr-3.5 text-[13px] leading-[1.45] outline-none transition border focus-visible:ring-2 ${
    isLight
      ? "bg-black/[0.045] border-transparent text-[#111113] placeholder:text-[#6e6e73] focus:bg-white focus:border-black/[0.18] focus-visible:ring-black/[0.12]"
      : "bg-white/[0.07] border-transparent text-[#f5f5f7] placeholder:text-[#8e8e93] focus:bg-white/[0.1] focus:border-white/[0.24] focus-visible:ring-white/[0.18]"
  }`;

  // Luminance-paired data visualization (zero blue, zero yellow, zero pink):
  // Home / Over / Positive = Pitch Emerald (--tone-good)
  // Away                   = High-contrast Obsidian (light) / Pearl Silver (dark)
  // Under                  = Mid Graphite / Slate
  const goodTone = isLight ? "text-[#10B981]" : "text-[#10B981]";
  const goodBar = isLight ? "bg-[#10B981]" : "bg-[#10B981]";
  const awayTone = isLight ? "text-[#1c1c1e]" : "text-[#e5e5ea]";
  const awayBar = isLight ? "bg-[#2c2c2e]" : "bg-[#e5e5ea]";
  const underTone = isLight ? "text-[#6e6e73]" : "text-[#aeaeb2]";
  const underBar = isLight ? "bg-[#a1a1aa]" : "bg-[#636366]";
  const badTone = isLight ? "text-[#EF4444]" : "text-[#EF4444]";
  const barTrack = isLight ? "bg-black/[0.06]" : "bg-white/[0.08]";

  const vigTone = (vig: number) => {
    if (vig <= 5) return goodTone;
    if (vig <= 8) return inkSecondary;
    return badTone;
  };

  const sourceTone = (s: PredictionMarketRow["source"]) => {
    if (s === "local") return goodTone;
    if (s === "mix555") return inkPrimary;
    return inkSecondary;
  };

  const sourceLabel = (s: PredictionMarketRow["source"]) =>
    s === "mix555" ? "555mix" : s === "compare" ? (mm ? "တိုက်စစ်" : "Compare") : "Local";

  const tabs: Array<{ id: PredictionSubTab; label: string; icon: typeof Percent }> = [
    { id: "market", label: "Market %", icon: Percent },
    { id: "stats", label: mm ? "Auto AI · Poisson" : "Auto AI Model", icon: Target },
    { id: "calibration", label: mm ? "အမှန်စစ် (FT)" : "Calibration", icon: CheckCircle2 },
  ];

  const brierQuickTone =
    summary.brierAvg == null
      ? inkMuted
      : summary.brierAvg < 0.222
        ? goodTone
        : summary.brierAvg <= 0.26
          ? inkSecondary
          : badTone;

  return (
    <div className="mx-auto max-w-5xl space-y-5 animate-fadeIn">
      {/* Mobile page heading */}
      <div className="md:hidden space-y-1">
        <h2 className={`text-xl font-bold tracking-[-0.015em] leading-[1.45] ${inkPrimary}`}>
          {mm ? "ခန့်မှန်းချက်" : "Prediction"}
        </h2>
        <p className={`text-[13px] leading-[1.6] ${inkMuted}`}>
          {mm
            ? "Market-implied %၊ Poisson Stats ခန့်မှန်းချက်နှင့် Calibration အမှန်စစ်"
            : "Market-implied %, Poisson stats model, and calibration tracker"}
        </p>
      </div>

      {/* 3 interactive Apple Liquid Glass phase overview tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={() => setSubTab("market")}
          className={`liquid-glass-card rounded-2xl p-3.5 sm:p-4 text-left transition-all duration-150 hover:scale-[1.01] active:scale-[0.98] flex flex-col justify-between min-h-[88px] sm:min-h-[96px] min-w-0 ${
            subTab === "market" ? activeRing : ""
          }`}
        >
          <div className="flex items-center gap-2">
            <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${subTab === "market" ? iconActive : iconNeutral}`}>
              <Percent className="h-3.5 w-3.5" strokeWidth={2.2} />
            </span>
            <span className={`text-[12.5px] font-semibold leading-[1.45] ${subTab === "market" ? inkPrimary : inkMuted}`}>
              Phase 1 · Market %
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className={`font-mono text-2xl font-bold tabular-nums leading-none ${inkPrimary}`}>
              {withImpliedCount}
            </span>
            <span className={`text-[12px] font-medium ${inkMuted}`}>
              {mm ? "ပွဲတွက်ပြီး" : "priced"}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSubTab("stats")}
          className={`liquid-glass-card rounded-2xl p-3.5 sm:p-4 text-left transition-all duration-150 hover:scale-[1.01] active:scale-[0.98] flex flex-col justify-between min-h-[88px] sm:min-h-[96px] min-w-0 ${
            subTab === "stats" ? activeRing : ""
          }`}
        >
          <div className="flex items-center gap-2">
            <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${subTab === "stats" ? iconActive : iconNeutral}`}>
              <Target className="h-3.5 w-3.5" strokeWidth={2.2} />
            </span>
            <span className={`text-[12.5px] font-semibold leading-[1.45] ${subTab === "stats" ? inkPrimary : inkMuted}`}>
              Phase 2 · Auto AI
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className={`text-[16px] font-bold leading-[1.4] ${inkPrimary}`}>
              1X2 · xG · O/U
            </span>
            <span className={`text-[12px] font-semibold ${goodTone}`}>
              Auto
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSubTab("calibration")}
          className={`liquid-glass-card rounded-2xl p-3.5 sm:p-4 text-left transition-all duration-150 hover:scale-[1.01] active:scale-[0.98] flex flex-col justify-between min-h-[88px] sm:min-h-[96px] min-w-0 ${
            subTab === "calibration" ? activeRing : ""
          }`}
        >
          <div className="flex items-center gap-2">
            <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${subTab === "calibration" ? iconActive : iconNeutral}`}>
              <BarChart3 className="h-3.5 w-3.5" strokeWidth={2.2} />
            </span>
            <span className={`text-[12.5px] font-semibold leading-[1.45] ${subTab === "calibration" ? inkPrimary : inkMuted}`}>
              {mm ? "Phase 3 · အမှန်စစ်" : "Phase 3 · Calibration"}
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className={`font-mono text-2xl font-bold tabular-nums leading-none ${inkPrimary}`}>
              {summary.count}
              <span className={`text-sm font-normal ${inkMuted}`}>/{snapshotRows.length}</span>
            </span>
            <span className={`text-[12px] font-mono font-semibold tabular-nums ${brierQuickTone}`}>
              {summary.brierAvg != null ? `B ${summary.brierAvg}` : mm ? "မစစ်ရသေး" : "unscored"}
            </span>
          </div>
        </button>
      </div>

      {/* Liquid Glass neutral crystal lens segmented sub-navigation */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 sm:gap-3">
        <div
          role="tablist"
          aria-label={mm ? "ခန့်မှန်းချက် အပိုင်းများ" : "Prediction sections"}
          className={`flex w-full sm:w-auto items-center gap-1 rounded-full p-1 ${segmentTrack}`}
        >
          {tabs.map((tab) => {
            const active = subTab === tab.id;
            const Icon = tab.icon;
            const shortLabel = tab.id === "stats" ? "Poisson" : tab.label;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className={`min-w-0 flex-1 sm:flex-none inline-flex h-11 sm:h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2.5 sm:px-4 text-[12.5px] sm:text-[13px] font-semibold leading-[1.45] transition-all duration-150 ${
                  active ? "liquid-active-item" : segmentIdle
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={active ? 2.25 : 2} />
                <span className="truncate sm:hidden">{shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <span className={`text-[12px] leading-[1.5] ${inkMuted}`}>
          {mm
            ? "ဖြစ်နိုင်ခြေ (%) သာ ဖြစ်ပြီး အတည်ရလဒ် မဟုတ်ပါ"
            : "Probabilities only — not guaranteed outcomes"}
        </span>
      </div>

      {/* PHASE 1: Market-Implied % */}
      {subTab === "market" && (
        <section className="liquid-glass-card rounded-2xl overflow-hidden">
          <div className={`border-b px-4 py-3.5 sm:px-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${hairline}`}>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${iconActive}`}>
                  <Percent className="h-3.5 w-3.5" strokeWidth={2.2} />
                </span>
                <h3 className={`text-[15px] font-bold tracking-[-0.01em] leading-[1.45] ${inkPrimary}`}>
                  Phase 1 · Market-implied %
                </h3>
              </div>
              <p className={`mt-1 text-[12.5px] leading-[1.6] ${inkMuted}`}>
                {mm
                  ? "Local / 555mix စကန်ဖတ်ပြီးသား ကြေးဒေတာမှ ဖြစ်နိုင်ခြေ (%) အဖြစ် တိုက်ရိုက်ပြောင်းပြထားပါသည်"
                  : "Converted directly from scanned Local and 555mix odds with overround normalized"}
              </p>
            </div>
            <div className="w-full sm:w-64 shrink-0 space-y-1.5">
              <div className="relative">
                <Search className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 ${inkMuted}`} />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={mm ? "အသင်း သို့မဟုတ် လိဂ် ရှာရန်…" : "Search team or league…"}
                  className={inputCls}
                />
              </div>
              {hiddenMarketIds.length > 0 && (
                <button
                  type="button"
                  onClick={clearHiddenMarketRows}
                  className={`text-[11.5px] font-semibold leading-[1.4] underline underline-offset-2 ${inkMuted} hover:${inkPrimary}`}
                >
                  {mm ? `ဖျက်ထားသော ${hiddenMarketIds.length} ပွဲ ပြန်ပြရန်` : `Restore ${hiddenMarketIds.length} hidden`}
                </button>
              )}
            </div>
          </div>

          {enrichedMarket.length === 0 ? (
            <div className="px-6 py-16 text-center space-y-2">
              <div className={`mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl ${iconNeutral}`}>
                <Percent className="h-5 w-5" />
              </div>
              <p className={`text-[14.5px] font-semibold leading-[1.5] ${inkPrimary}`}>
                {hiddenMarketIds.length > 0
                  ? (mm ? "ပွဲစဉ်အားလုံး ဖျက်ထား/ဝှက်ထားသည်" : "All rows are hidden")
                  : (mm ? "တွက်ချက်စရာ ကြေးပွဲစဉ် မရှိသေးပါ" : "No scanned odds available yet")}
              </p>
              <p className={`text-[13px] leading-[1.65] max-w-sm mx-auto ${inkMuted}`}>
                {hiddenMarketIds.length > 0
                  ? (mm ? "အပေါ်က “ဖျက်ထားသော … ပြန်ပြရန်” ကိုနှိပ်ပြီး ပြန်ယူနိုင်ပါတယ်။" : "Use “Restore hidden” above to bring them back.")
                  : (mm
                    ? "Local Sheet စကန်ဖတ်ပြီးချိန် သို့မဟုတ် 555mix ဒေတာ ရယူပြီးချိန်တွင် Market % များ အလိုအလျောက် ပေါ်လာပါမည်။"
                    : "Scan a Local sheet or pull 555mix odds to populate market-implied probabilities.")}
              </p>
            </div>
          ) : (
            <>
              {/* Quiet bar-swatch legend */}
              <div className={`border-b px-4 py-2.5 sm:px-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] leading-[1.45] ${hairline} ${isLight ? "bg-black/[0.018]" : "bg-white/[0.02]"}`}>
                <span className={`inline-flex items-center gap-1.5 font-semibold ${goodTone}`}>
                  <span aria-hidden="true" className={`h-1.5 w-3 rounded-full ${goodBar}`} />
                  {mm ? "အိမ် / Over" : "Home / Over"}
                </span>
                <span className={`inline-flex items-center gap-1.5 font-semibold ${awayTone}`}>
                  <span aria-hidden="true" className={`h-1.5 w-3 rounded-full ${awayBar}`} />
                  {mm ? "အဝေး" : "Away"}
                </span>
                <span className={`inline-flex items-center gap-1.5 font-semibold ${underTone}`}>
                  <span aria-hidden="true" className={`h-1.5 w-3 rounded-full ${underBar}`} />
                  Under
                </span>
                <span className={inkMuted}>
                  {mm ? "Vig ≤5% ကောင်း · >8% မြင့်" : "Vig ≤5% low · >8% high"}
                </span>
              </div>

              <div className={`divide-y ${divideLine}`}>
                {(() => {
                  let remaining = 120;
                  const total = enrichedMarket.length;
                  let shown = 0;
                  const blocks = marketDayGroups.map((group) => {
                    const take = Math.max(0, remaining);
                    const visibleRows = group.rows.slice(0, take);
                    remaining -= visibleRows.length;
                    shown += visibleRows.length;
                    return (
                      <section key={group.key}>
                        <div className={`px-4 py-2.5 sm:px-5 flex items-center justify-between gap-3 ${isLight ? "bg-black/[0.025]" : "bg-white/[0.035]"} border-b ${hairline}`}>
                          <div className="min-w-0 flex items-center gap-2">
                            <span className={`text-[12.5px] font-semibold leading-[1.4] ${inkPrimary}`}>{group.label}</span>
                            <span className={`text-[11.5px] font-mono tabular-nums ${inkMuted}`}>({group.rows.length})</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => hideMarketDay(group.rows.map((r) => r.id))}
                            className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold leading-[1.4] transition active:scale-[0.98] ${
                              isLight
                                ? "text-[#EF4444] hover:bg-[#EF4444]/[0.08]"
                                : "text-[#F87171] hover:bg-[#EF4444]/[0.14]"
                            }`}
                            aria-label={mm ? `${group.label} ဒေတာအားလုံး ဖျက်ရန်` : `Delete all rows for ${group.label}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{mm ? "ဒီနေ့ ဖျက်မည်" : "Delete day"}</span>
                          </button>
                        </div>
                        {visibleRows.length > 0 && (
                          <ul className={`divide-y ${divideLine}`}>
                            {visibleRows.map((row) => (
                  <li
                    key={row.id}
                    className={`px-4 py-3.5 sm:px-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between transition-colors ${rowHover}`}
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] leading-[1.45] ${inkMuted}`}>
                        <span className={`font-semibold ${sourceTone(row.source)}`}>{sourceLabel(row.source)}</span>
                        {row.league && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{row.league}</span>
                          </>
                        )}
                        {row.time && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{row.time}</span>
                          </>
                        )}
                      </div>

                      <p className={`text-[14px] font-semibold leading-[1.5] break-words ${inkPrimary}`}>
                        {row.homeTeam} <span className={`font-normal ${inkMuted}`}>vs</span> {row.awayTeam}
                      </p>

                      {/* Monochrome + Emerald probability bars */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2 pt-0.5 max-w-2xl">
                        <div className="space-y-1">
                          <div className={`flex items-center justify-between gap-2 text-[12.5px] font-mono tabular-nums ${inkSecondary}`}>
                            {row.bodyProb ? (
                              <>
                                <span>
                                  <span className={`font-semibold ${goodTone}`}>H {formatPct(row.bodyProb.homeFairPct)}%</span>
                                  <span className={`mx-1 ${inkMuted}`}>/</span>
                                  <span className={`font-semibold ${awayTone}`}>A {formatPct(row.bodyProb.awayFairPct)}%</span>
                                </span>
                                <span className={`font-semibold ${vigTone(row.bodyProb.overroundPct)}`}>
                                  vig {formatPct(row.bodyProb.overroundPct)}%
                                </span>
                              </>
                            ) : (
                              <span className={inkMuted}>Body —</span>
                            )}
                          </div>
                          {row.bodyProb && (
                            <div className={`flex h-1.5 w-full overflow-hidden rounded-full ${barTrack}`}>
                              <div
                                className={goodBar}
                                style={{ width: `${Math.max(0, Math.min(100, row.bodyProb.homeFairPct))}%` }}
                              />
                              <div
                                className={awayBar}
                                style={{ width: `${Math.max(0, Math.min(100, row.bodyProb.awayFairPct))}%` }}
                              />
                            </div>
                          )}
                        </div>

                        <div className="space-y-1">
                          <div className={`flex items-center justify-between gap-2 text-[12.5px] font-mono tabular-nums ${inkSecondary}`}>
                            {row.ouProb ? (
                              <>
                                <span>
                                  <span className={`font-semibold ${goodTone}`}>O {formatPct(row.ouProb.homeFairPct)}%</span>
                                  <span className={`mx-1 ${inkMuted}`}>/</span>
                                  <span className={`font-semibold ${underTone}`}>U {formatPct(row.ouProb.awayFairPct)}%</span>
                                </span>
                                <span className={inkMuted}>O/U</span>
                              </>
                            ) : (
                              <span className={inkMuted}>O/U —</span>
                            )}
                          </div>
                          {row.ouProb && (
                            <div className={`flex h-1.5 w-full overflow-hidden rounded-full ${barTrack}`}>
                              <div
                                className={goodBar}
                                style={{ width: `${Math.max(0, Math.min(100, row.ouProb.homeFairPct))}%` }}
                              />
                              <div
                                className={underBar}
                                style={{ width: `${Math.max(0, Math.min(100, row.ouProb.awayFairPct))}%` }}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                      <button
                        type="button"
                        onClick={() => sendToPoisson(row)}
                        className={`inline-flex h-11 sm:h-10 flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-full px-5 text-[13px] font-semibold leading-[1.4] transition active:scale-[0.98] whitespace-nowrap ${
                          isLight
                            ? "bg-black/[0.055] text-[#111113] hover:bg-black/[0.1]"
                            : "bg-white/[0.09] text-[#f5f5f7] hover:bg-white/[0.15]"
                        }`}
                      >
                        <span>{mm ? "Auto တွက်မည်" : "Auto Analyze"}</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => hideMarketRow(row.id)}
                        aria-label={mm ? "ဤပွဲကို ဖျက်ရန်" : "Hide this match"}
                        className={`inline-flex h-11 w-11 sm:h-10 sm:w-10 items-center justify-center rounded-full transition active:scale-[0.98] ${
                          isLight
                            ? "text-[#6e6e73] hover:bg-[#EF4444]/[0.09] hover:text-[#EF4444]"
                            : "text-[#8e8e93] hover:bg-[#EF4444]/[0.15] hover:text-[#EF4444]"
                        }`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                            ))}
                          </ul>
                        )}
                      </section>
                    );
                  });
                  return (
                    <>
                      {blocks}
                      {shown < total && (
                        <div className={`px-4 py-3 text-center text-[12.5px] ${inkMuted}`}>
                          {mm ? `နောက်ထပ် ${total - shown} ပွဲ ကျန်ရှိသည် (ရှာဖွေ/ဖျက်ပြီး ကြည့်ပါ)` : `${total - shown} more rows (use search or delete days)`}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </>
          )}
        </section>
      )}

      {/* PHASE 2: Auto AI + Poisson */}
      {subTab === "stats" && (
        <PredictionPanel
          key={pickedMatch ? `${pickedMatch.homeTeam}__${pickedMatch.awayTeam}` : "auto"}
          isLight={isLight}
          language={language}
          embedded
          defaultHome={pickedMatch?.homeTeam || matchOptions[0]?.homeTeam || ""}
          defaultAway={pickedMatch?.awayTeam || matchOptions[0]?.awayTeam || ""}
          defaultLeague={pickedMatch?.league || matchOptions[0]?.league || ""}
          defaultHomeEn={pickedMatch?.homeTeamEn || matchOptions[0]?.homeTeamEn || ""}
          defaultAwayEn={pickedMatch?.awayTeamEn || matchOptions[0]?.awayTeamEn || ""}
          defaultLeagueEn={pickedMatch?.leagueEn || matchOptions[0]?.leagueEn || ""}
          matches={matchOptions}
          autoRunToken={autoRunToken}
          geminiApiKey={geminiApiKey}
          onSnapshotSaved={() => setRefreshKey((k) => k + 1)}
        />
      )}

      {/* PHASE 3: Calibration */}
      {subTab === "calibration" && (
        <PredictionCalibrationPanel
          isLight={isLight}
          language={language}
          embedded
          defaultHome={pickedMatch?.homeTeam || matchOptions[0]?.homeTeam || ""}
          defaultAway={pickedMatch?.awayTeam || matchOptions[0]?.awayTeam || ""}
          defaultLeague={pickedMatch?.league || matchOptions[0]?.league || ""}
          refreshKey={refreshKey}
          onRefresh={() => setRefreshKey((k) => k + 1)}
        />
      )}
    </div>
  );
}
