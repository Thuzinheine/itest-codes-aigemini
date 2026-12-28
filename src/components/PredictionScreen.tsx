import { useMemo, useState } from "react";
import { ArrowRight, BarChart3, CheckCircle2, Percent, Search, Target } from "lucide-react";
import { impliedFromOverUnder, impliedFromWaterPair, formatPct } from "../../lib/prediction";
import { evaluatePredictions } from "../../lib/prediction-eval";
import { listPredictionSnapshots } from "../../lib/prediction-store";
import PredictionPanel, { type PredictionMatchOption } from "./PredictionPanel";
import PredictionCalibrationPanel from "./PredictionCalibrationPanel";

export type PredictionMarketRow = {
  id: string;
  league?: string;
  homeTeam: string;
  awayTeam: string;
  time?: string;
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
}

export default function PredictionScreen({
  isLight,
  language,
  marketRows,
}: PredictionScreenProps) {
  const mm = language === "mm";
  const [subTab, setSubTab] = useState<PredictionSubTab>("market");
  const [query, setQuery] = useState("");
  const [pickedMatch, setPickedMatch] = useState<PredictionMatchOption | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const snapshotRows = useMemo(() => listPredictionSnapshots(), [refreshKey]);
  const summary = useMemo(() => evaluatePredictions(snapshotRows), [snapshotRows]);

  const enrichedMarket = useMemo(() => {
    const q = query.trim().toLowerCase();
    return marketRows
      .filter((row) => {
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
  }, [marketRows, query]);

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
        homeTeam: r.homeTeam,
        awayTeam: r.awayTeam,
      })),
    [marketRows]
  );

  const sendToPoisson = (row: PredictionMarketRow) => {
    setPickedMatch({
      league: row.league,
      homeTeam: row.homeTeam,
      awayTeam: row.awayTeam,
    });
    setSubTab("stats");
  };

  // Unified Apple Liquid Glass inks & surfaces
  const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const inkSecondary = isLight ? "text-[#48484a]" : "text-[#c7c7cc]";
  const inkMuted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const hairline = isLight ? "border-black/[0.06]" : "border-white/[0.07]";
  const divideLine = isLight ? "divide-black/[0.055]" : "divide-white/[0.065]";
  const segmentTrack = isLight ? "bg-black/[0.05]" : "bg-white/[0.07]";
  const segmentIdle = isLight
    ? "text-[#48484a] hover:text-[#111113]"
    : "text-[#c7c7cc] hover:text-white";
  const rowHover = isLight ? "hover:bg-[#0071e3]/[0.035]" : "hover:bg-[#0a84ff]/[0.06]";
  const inputCls = `w-full h-10 rounded-full pl-10 pr-4 text-[13px] leading-[1.45] outline-none transition border focus-visible:ring-2 focus-visible:ring-[#0a84ff]/40 ${
    isLight
      ? "bg-black/[0.045] border-transparent text-[#111113] placeholder:text-[#6e6e73] focus:bg-white focus:border-[#0071e3]/35"
      : "bg-white/[0.07] border-transparent text-[#f5f5f7] placeholder:text-[#8e8e93] focus:bg-white/[0.1] focus:border-[#0a84ff]/45"
  }`;

  // Semantic phase colors: Blue (Market), Indigo (Poisson), Green (Calibration)
  const phaseColor = {
    market: {
      iconBox: isLight ? "bg-[#0071e3]/[0.11] text-[#0071e3]" : "bg-[#0a84ff]/[0.16] text-[#64a8ff]",
      ring: isLight ? "ring-[1.5px] ring-[#0071e3]/45 bg-[#0071e3]/[0.04]" : "ring-[1.5px] ring-[#0a84ff]/55 bg-[#0a84ff]/[0.07]",
      label: isLight ? "text-[#005bb5]" : "text-[#64a8ff]",
      activeTab: isLight
        ? "bg-[#0071e3] text-white shadow-[0_2px_10px_rgba(0,113,227,0.28)]"
        : "bg-[#0a84ff] text-white shadow-[0_2px_12px_rgba(10,132,255,0.34)]",
    },
    stats: {
      iconBox: isLight ? "bg-[#5856d6]/[0.11] text-[#4f46e5]" : "bg-[#7d7aff]/[0.18] text-[#a5a3ff]",
      ring: isLight ? "ring-[1.5px] ring-[#5856d6]/45 bg-[#5856d6]/[0.04]" : "ring-[1.5px] ring-[#7d7aff]/55 bg-[#7d7aff]/[0.08]",
      label: isLight ? "text-[#4338ca]" : "text-[#a5a3ff]",
      activeTab: isLight
        ? "bg-[#5856d6] text-white shadow-[0_2px_10px_rgba(88,86,214,0.28)]"
        : "bg-[#6366f1] text-white shadow-[0_2px_12px_rgba(99,102,241,0.36)]",
    },
    calibration: {
      iconBox: isLight ? "bg-[#248a3d]/[0.11] text-[#1f7a35]" : "bg-[#30d158]/[0.16] text-[#5ce07f]",
      ring: isLight ? "ring-[1.5px] ring-[#248a3d]/45 bg-[#248a3d]/[0.04]" : "ring-[1.5px] ring-[#30d158]/50 bg-[#30d158]/[0.07]",
      label: isLight ? "text-[#1d6f31]" : "text-[#5ce07f]",
      activeTab: isLight
        ? "bg-[#248a3d] text-white shadow-[0_2px_10px_rgba(36,138,61,0.28)]"
        : "bg-[#28bd4e] text-[#05230d] shadow-[0_2px_12px_rgba(48,209,88,0.32)]",
    },
  };

  // Market data tones
  const homeTone = isLight ? "text-[#0066cc]" : "text-[#64a8ff]";
  const awayTone = isLight ? "text-[#be123c]" : "text-[#fb7185]";
  const overTone = isLight ? "text-[#15803d]" : "text-[#4ade80]";
  const underTone = isLight ? "text-[#4338ca]" : "text-[#a5a3ff]";
  const barTrack = isLight ? "bg-black/[0.07]" : "bg-white/[0.09]";

  const vigTone = (vig: number) => {
    if (vig <= 5) return isLight ? "text-[#15803d]" : "text-[#4ade80]";
    if (vig <= 8) return isLight ? "text-[#b45309]" : "text-[#fbbf24]";
    return isLight ? "text-[#be123c]" : "text-[#fb7185]";
  };

  const sourceTone = (s: PredictionMarketRow["source"]) => {
    if (s === "mix555") return isLight ? "text-[#0066cc]" : "text-[#64a8ff]";
    if (s === "compare") return isLight ? "text-[#b45309]" : "text-[#fbbf24]";
    return isLight ? "text-[#15803d]" : "text-[#4ade80]";
  };

  const sourceLabel = (s: PredictionMarketRow["source"]) =>
    s === "mix555" ? "555mix" : s === "compare" ? (mm ? "တိုက်စစ်" : "Compare") : "Local";

  const tabs: Array<{ id: PredictionSubTab; label: string; icon: typeof Percent }> = [
    { id: "market", label: mm ? "Market %" : "Market %", icon: Percent },
    { id: "stats", label: mm ? "Stats (Poisson)" : "Stats Model", icon: Target },
    { id: "calibration", label: mm ? "အမှန်စစ်" : "Calibration", icon: CheckCircle2 },
  ];

  const brierQuickTone =
    summary.brierAvg == null
      ? inkMuted
      : summary.brierAvg < 0.222
        ? isLight ? "text-[#15803d]" : "text-[#4ade80]"
        : summary.brierAvg <= 0.26
          ? isLight ? "text-[#b45309]" : "text-[#fbbf24]"
          : isLight ? "text-[#be123c]" : "text-[#fb7185]";

  return (
    <div className="mx-auto max-w-5xl space-y-5 animate-fadeIn">
      {/* Mobile page heading */}
      <div className="md:hidden space-y-1">
        <h2 className={`text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.45] ${inkPrimary}`}>
          {mm ? "ခန့်မှန်းချက်" : "Prediction"}
        </h2>
        <p className={`text-[12.5px] leading-[1.6] ${inkMuted}`}>
          {mm
            ? "Market-implied %၊ Poisson Stats ခန့်မှန်းချက်နှင့် Calibration အမှန်စစ်"
            : "Market-implied %, Poisson stats model, and calibration tracker"}
        </p>
      </div>

      {/* 3 interactive color-coded Apple Liquid Glass phase overview tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={() => setSubTab("market")}
          className={`liquid-glass-card rounded-2xl p-3.5 sm:p-4 text-left transition-all duration-150 hover:scale-[1.01] active:scale-[0.98] flex flex-col justify-between min-h-[88px] sm:min-h-[96px] min-w-0 ${
            subTab === "market" ? phaseColor.market.ring : ""
          }`}
        >
          <div className="flex items-center gap-2">
            <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${phaseColor.market.iconBox}`}>
              <Percent className="h-3.5 w-3.5" strokeWidth={2.3} />
            </span>
            <span className={`text-[12px] font-semibold leading-[1.45] ${subTab === "market" ? phaseColor.market.label : inkMuted}`}>
              {mm ? "Phase 1 · Market %" : "Phase 1 · Market %"}
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className={`font-mono text-2xl font-bold tabular-nums leading-none ${isLight ? "text-[#005bb5]" : "text-[#64a8ff]"}`}>
              {withImpliedCount}
            </span>
            <span className={`text-[11.5px] font-medium ${inkMuted}`}>
              {mm ? "ပွဲတွက်ပြီး" : "priced"}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSubTab("stats")}
          className={`liquid-glass-card rounded-2xl p-3.5 sm:p-4 text-left transition-all duration-150 hover:scale-[1.01] active:scale-[0.98] flex flex-col justify-between min-h-[88px] sm:min-h-[96px] min-w-0 ${
            subTab === "stats" ? phaseColor.stats.ring : ""
          }`}
        >
          <div className="flex items-center gap-2">
            <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${phaseColor.stats.iconBox}`}>
              <Target className="h-3.5 w-3.5" strokeWidth={2.3} />
            </span>
            <span className={`text-[12px] font-semibold leading-[1.45] ${subTab === "stats" ? phaseColor.stats.label : inkMuted}`}>
              {mm ? "Phase 2 · Poisson" : "Phase 2 · Poisson"}
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className={`text-[15px] font-bold leading-[1.4] ${isLight ? "text-[#4338ca]" : "text-[#a5a3ff]"}`}>
              1X2 · xG · O/U
            </span>
            <span className={`text-[11.5px] font-medium ${inkMuted}`}>
              {mm ? "Manual" : "Manual"}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSubTab("calibration")}
          className={`liquid-glass-card rounded-2xl p-3.5 sm:p-4 text-left transition-all duration-150 hover:scale-[1.01] active:scale-[0.98] flex flex-col justify-between min-h-[88px] sm:min-h-[96px] min-w-0 ${
            subTab === "calibration" ? phaseColor.calibration.ring : ""
          }`}
        >
          <div className="flex items-center gap-2">
            <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${phaseColor.calibration.iconBox}`}>
              <BarChart3 className="h-3.5 w-3.5" strokeWidth={2.3} />
            </span>
            <span className={`text-[12px] font-semibold leading-[1.45] ${subTab === "calibration" ? phaseColor.calibration.label : inkMuted}`}>
              {mm ? "Phase 3 · အမှန်စစ်" : "Phase 3 · Calibration"}
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <span className={`font-mono text-2xl font-bold tabular-nums leading-none ${isLight ? "text-[#1d6f31]" : "text-[#5ce07f]"}`}>
              {summary.count}
              <span className={`text-sm font-normal ${inkMuted}`}>/{snapshotRows.length}</span>
            </span>
            <span className={`text-[11.5px] font-mono font-semibold tabular-nums ${brierQuickTone}`}>
              {summary.brierAvg != null ? `B ${summary.brierAvg}` : mm ? "မစစ်ရသေး" : "unscored"}
            </span>
          </div>
        </button>
      </div>

      {/* Liquid Glass color-synced segmented sub-navigation */}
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
                className={`min-w-0 flex-1 sm:flex-none inline-flex h-10 sm:h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2.5 sm:px-4 text-[12px] sm:text-[12.5px] font-semibold leading-[1.45] transition-all duration-150 ${
                  active ? phaseColor[tab.id].activeTab : segmentIdle
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />
                <span className="truncate sm:hidden">{shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <span className={`text-[11.5px] leading-[1.5] ${inkMuted}`}>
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
                <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${phaseColor.market.iconBox}`}>
                  <Percent className="h-3.5 w-3.5" strokeWidth={2.3} />
                </span>
                <h3 className={`text-[15px] font-bold tracking-[-0.01em] leading-[1.45] ${inkPrimary}`}>
                  {mm ? "Phase 1 · Market-implied %" : "Phase 1 · Market-implied %"}
                </h3>
              </div>
              <p className={`mt-1 text-[12px] leading-[1.6] ${inkMuted}`}>
                {mm
                  ? "Local / 555mix စကန်ဖတ်ပြီးသား ကြေးဒေတာမှ ဖြစ်နိုင်ခြေ (%) အဖြစ် တိုက်ရိုက်ပြောင်းပြထားပါသည်"
                  : "Converted directly from scanned Local and 555mix odds with overround normalized"}
              </p>
            </div>
            <div className="relative w-full sm:w-64 shrink-0">
              <Search className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 ${inkMuted}`} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={mm ? "အသင်း သို့မဟုတ် လိဂ် ရှာရန်…" : "Search team or league…"}
                className={inputCls}
              />
            </div>
          </div>

          {enrichedMarket.length === 0 ? (
            <div className="px-6 py-16 text-center space-y-2">
              <div className={`mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl ${phaseColor.market.iconBox}`}>
                <Percent className="h-5 w-5" />
              </div>
              <p className={`text-[14px] font-semibold leading-[1.5] ${inkPrimary}`}>
                {mm ? "တွက်ချက်စရာ ကြေးပွဲစဉ် မရှိသေးပါ" : "No scanned odds available yet"}
              </p>
              <p className={`text-[12.5px] leading-[1.65] max-w-sm mx-auto ${inkMuted}`}>
                {mm
                  ? "Local Sheet စကန်ဖတ်ပြီးချိန် သို့မဟုတ် 555mix ဒေတာ ရယူပြီးချိန်တွင် Market % များ အလိုအလျောက် ပေါ်လာပါမည်။"
                  : "Scan a Local sheet or pull 555mix odds to populate market-implied probabilities."}
              </p>
            </div>
          ) : (
            <>
              {/* Color key legend — quiet inline typography, no pill clutter */}
              <div className={`border-b px-4 py-2 sm:px-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] leading-[1.45] ${hairline} ${isLight ? "bg-[#0071e3]/[0.025]" : "bg-[#0a84ff]/[0.04]"}`}>
                <span className={`font-semibold ${homeTone}`}>{mm ? "အိမ် Body %" : "Home Body %"}</span>
                <span className={`font-semibold ${awayTone}`}>{mm ? "အဝေး Body %" : "Away Body %"}</span>
                <span className={`font-semibold ${overTone}`}>Over %</span>
                <span className={`font-semibold ${underTone}`}>Under %</span>
                <span className={inkMuted}>{mm ? "Vig ≤5% အစိမ်း · 5–8% အဝါ · >8% အနီ" : "Vig ≤5% green · 5–8% amber · >8% rose"}</span>
              </div>

              <ul className={`divide-y ${divideLine}`}>
                {enrichedMarket.slice(0, 60).map((row) => (
                  <li
                    key={row.id}
                    className={`px-4 py-3.5 sm:px-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between transition-colors ${rowHover}`}
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] leading-[1.45] ${inkMuted}`}>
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

                      <p className={`text-[13.5px] font-semibold leading-[1.5] break-words ${inkPrimary}`}>
                        {row.homeTeam} <span className={`font-normal ${inkMuted}`}>vs</span> {row.awayTeam}
                      </p>

                      {/* Visual Body & O/U probability bars */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2 pt-0.5 max-w-2xl">
                        <div className="space-y-1">
                          <div className={`flex items-center justify-between gap-2 text-[11.5px] font-mono tabular-nums ${inkSecondary}`}>
                            {row.bodyProb ? (
                              <>
                                <span>
                                  <span className={`font-semibold ${homeTone}`}>H {formatPct(row.bodyProb.homeFairPct)}%</span>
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
                                className={isLight ? "bg-[#0071e3]" : "bg-[#0a84ff]"}
                                style={{ width: `${Math.max(0, Math.min(100, row.bodyProb.homeFairPct))}%` }}
                              />
                              <div
                                className={isLight ? "bg-[#e11d48]" : "bg-[#fb7185]"}
                                style={{ width: `${Math.max(0, Math.min(100, row.bodyProb.awayFairPct))}%` }}
                              />
                            </div>
                          )}
                        </div>

                        <div className="space-y-1">
                          <div className={`flex items-center justify-between gap-2 text-[11.5px] font-mono tabular-nums ${inkSecondary}`}>
                            {row.ouProb ? (
                              <>
                                <span>
                                  <span className={`font-semibold ${overTone}`}>O {formatPct(row.ouProb.homeFairPct)}%</span>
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
                                className={isLight ? "bg-[#16a34a]" : "bg-[#30d158]"}
                                style={{ width: `${Math.max(0, Math.min(100, row.ouProb.homeFairPct))}%` }}
                              />
                              <div
                                className={isLight ? "bg-[#5856d6]" : "bg-[#818cf8]"}
                                style={{ width: `${Math.max(0, Math.min(100, row.ouProb.awayFairPct))}%` }}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => sendToPoisson(row)}
                      className={`inline-flex h-10 sm:h-9 w-full sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-[12px] font-semibold leading-[1.4] transition active:scale-[0.98] whitespace-nowrap ${
                        isLight
                          ? "bg-[#5856d6]/[0.1] text-[#4338ca] hover:bg-[#5856d6]/[0.16]"
                          : "bg-[#7d7aff]/[0.16] text-[#c0beff] hover:bg-[#7d7aff]/[0.24]"
                      }`}
                    >
                      <span>{mm ? "Poisson တွက်မည်" : "Open Poisson"}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {/* PHASE 2: Stats Prediction (Poisson) */}
      {subTab === "stats" && (
        <PredictionPanel
          key={pickedMatch ? `${pickedMatch.homeTeam}__${pickedMatch.awayTeam}` : "manual"}
          isLight={isLight}
          language={language}
          embedded
          defaultHome={pickedMatch?.homeTeam || matchOptions[0]?.homeTeam || ""}
          defaultAway={pickedMatch?.awayTeam || matchOptions[0]?.awayTeam || ""}
          defaultLeague={pickedMatch?.league || matchOptions[0]?.league || ""}
          matches={matchOptions}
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
        />
      )}
    </div>
  );
}
