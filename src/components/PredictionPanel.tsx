import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  BookmarkCheck,
  Check,
  ChevronDown,
  ExternalLink,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Target,
} from "lucide-react";
import { predictFromManual } from "../../lib/prediction-stats";
import type { AutoStatsResponse } from "../../lib/prediction-auto-server";
import { makeMatchKey, makePredictionId } from "../../lib/prediction-eval";
import { upsertAutoSnapshot } from "../../lib/prediction-store";
import { apiFetch } from "../lib/apiFetch";
import SelectField from "./SelectField";

export type PredictionMatchOption = {
  league?: string;
  leagueEn?: string;
  homeTeam: string;
  awayTeam: string;
  homeTeamEn?: string;
  awayTeamEn?: string;
};

type Props = {
  isLight: boolean;
  language?: "mm" | "en";
  defaultHome?: string;
  defaultAway?: string;
  defaultLeague?: string;
  defaultHomeEn?: string;
  defaultAwayEn?: string;
  defaultLeagueEn?: string;
  matches?: PredictionMatchOption[];
  autoRunToken?: number;
  geminiApiKey?: string;
  onSnapshotSaved?: () => void;
  embedded?: boolean;
};

const num = (v: string, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

export default function PredictionPanel({
  isLight,
  language = "mm",
  defaultHome = "",
  defaultAway = "",
  defaultLeague = "",
  defaultHomeEn = "",
  defaultAwayEn = "",
  defaultLeagueEn = "",
  matches = [],
  autoRunToken = 0,
  geminiApiKey = "",
  onSnapshotSaved,
  embedded = false,
}: Props) {
  const mm = language === "mm";
  const [open, setOpen] = useState(embedded);
  const [selectedMatchIdx, setSelectedMatchIdx] = useState<string>("");
  const [league, setLeague] = useState(defaultLeague);
  const [leagueEn, setLeagueEn] = useState(defaultLeagueEn);
  const [homeName, setHomeName] = useState(defaultHome);
  const [awayName, setAwayName] = useState(defaultAway);
  const [homeNameEn, setHomeNameEn] = useState(defaultHomeEn);
  const [awayNameEn, setAwayNameEn] = useState(defaultAwayEn);

  // Auto AI + Search Grounding state
  const [autoLoading, setAutoLoading] = useState(false);
  const [autoError, setAutoError] = useState<string | null>(null);
  const [autoData, setAutoData] = useState<AutoStatsResponse | null>(null);
  const [autoSavedState, setAutoSavedState] = useState<"idle" | "saved" | "updated">("idle");
  const lastAutoTokenRef = useRef(0);

  // Optional collapsed manual override for power users
  const [showManualOverride, setShowManualOverride] = useState(false);
  const [manualActive, setManualActive] = useState(false);
  const [homePlayed, setHomePlayed] = useState("10");
  const [homeGF, setHomeGF] = useState("15");
  const [homeGA, setHomeGA] = useState("10");
  const [awayPlayed, setAwayPlayed] = useState("10");
  const [awayGF, setAwayGF] = useState("12");
  const [awayGA, setAwayGA] = useState("14");
  const [leagueAvg, setLeagueAvg] = useState("1.35");
  const [homeAdj, setHomeAdj] = useState("0");
  const [awayAdj, setAwayAdj] = useState("0");

  // Sync defaults when match prop changes
  useEffect(() => {
    if (!selectedMatchIdx && !homeName && defaultHome) setHomeName(defaultHome);
    if (!selectedMatchIdx && !awayName && defaultAway) setAwayName(defaultAway);
    if (!selectedMatchIdx && !league && defaultLeague) setLeague(defaultLeague);
    if (!selectedMatchIdx && !homeNameEn && defaultHomeEn) setHomeNameEn(defaultHomeEn);
    if (!selectedMatchIdx && !awayNameEn && defaultAwayEn) setAwayNameEn(defaultAwayEn);
    if (!selectedMatchIdx && !leagueEn && defaultLeagueEn) setLeagueEn(defaultLeagueEn);
  }, [
    defaultHome,
    defaultAway,
    defaultLeague,
    defaultHomeEn,
    defaultAwayEn,
    defaultLeagueEn,
    selectedMatchIdx,
    homeName,
    awayName,
    league,
    homeNameEn,
    awayNameEn,
    leagueEn,
  ]);

  const matchOptions = useMemo(
    () => [
      { value: "", label: mm ? "ကိုယ်တိုင် အသင်းနာမည် ရိုက်ထည့်ရန်" : "Custom team matchup" },
      ...matches.slice(0, 60).map((m, idx) => ({
        value: String(idx),
        label: `${m.homeTeam} vs ${m.awayTeam}${m.league ? ` · ${m.league}` : ""}`,
      })),
    ],
    [matches, mm]
  );

  const runAutoAnalyze = useCallback(
    async (
      target?: {
        home: string;
        away: string;
        homeEn?: string;
        awayEn?: string;
        lg?: string;
        lgEn?: string;
      },
      forceRefresh = false
    ) => {
      const h = (target?.home ?? homeName).trim();
      const a = (target?.away ?? awayName).trim();
      if (!h || !a) {
        setAutoError(
          mm
            ? "အိမ်ကွင်းနှင့် အဝေးကွင်း အသင်းနာမည် ၂ ခုလုံး ရွေးချယ် သို့မဟုတ် ရိုက်ထည့်ပါ။"
            : "Please select or enter both home and away teams."
        );
        return;
      }

      setAutoLoading(true);
      setAutoError(null);
      setManualActive(false);

      try {
        const res = await apiFetch("/api/prediction/auto-stats", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            homeTeam: h,
            awayTeam: a,
            homeTeamEn: (target?.homeEn ?? homeNameEn).trim() || undefined,
            awayTeamEn: (target?.awayEn ?? awayNameEn).trim() || undefined,
            league: (target?.lg ?? league).trim() || undefined,
            leagueEn: (target?.lgEn ?? leagueEn).trim() || undefined,
            language,
            forceRefresh,
            customApiKey: geminiApiKey.trim() || undefined,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as AutoStatsResponse & { error?: string };
        if (!res.ok || !data?.ok || !data?.prediction) {
          throw new Error(
            data?.error ||
              (mm ? "Auto Stats ရှာဖွေ၍ မရပါ။ ထပ်မံစမ်းကြည့်ပါ။" : "Auto stats lookup failed.")
          );
        }

        setAutoData(data);
        // Mirror retrieved real stats into collapsed manual override fields for transparency
        setHomePlayed(String(data.home.played));
        setHomeGF(String(data.home.goalsFor));
        setHomeGA(String(data.home.goalsAgainst));
        setAwayPlayed(String(data.away.played));
        setAwayGF(String(data.away.goalsFor));
        setAwayGA(String(data.away.goalsAgainst));
        setLeagueAvg(String(data.leagueAvgGoals));
        setHomeAdj(String(data.homeAdjPct));
        setAwayAdj(String(data.awayAdjPct));

        // Automatically persist snapshot to Phase 3 Calibration for real accuracy tracking
        const effectiveLeague = data.league || (target?.lgEn ?? leagueEn) || (target?.lg ?? league);
        const now = Date.now();
        const saved = upsertAutoSnapshot({
          id: makePredictionId(),
          createdAt: now,
          kickoffAt: null,
          matchKey: makeMatchKey(
            effectiveLeague,
            (target?.homeEn ?? homeNameEn) || data.home.name || h,
            (target?.awayEn ?? awayNameEn) || data.away.name || a,
            now
          ),
          league: effectiveLeague || undefined,
          homeTeam: h,
          awayTeam: a,
          homeTeamEn: data.home.name || (target?.homeEn ?? homeNameEn) || undefined,
          awayTeamEn: data.away.name || (target?.awayEn ?? awayNameEn) || undefined,
          modelVersion: "v2-poisson-auto",
          source: "poisson",
          probs: {
            home: data.prediction.homeWinPct,
            draw: data.prediction.drawPct,
            away: data.prediction.awayWinPct,
          },
          expectedGoals: {
            home: data.prediction.homeExpectedGoals,
            away: data.prediction.awayExpectedGoals,
          },
          notes: `xG ${data.prediction.homeExpectedGoals}-${data.prediction.awayExpectedGoals} · ${data.confidence} conf`,
        });
        setAutoSavedState(saved.updated ? "updated" : "saved");
        onSnapshotSaved?.();
      } catch (err: any) {
        setAutoError(String(err?.message || err));
      } finally {
        setAutoLoading(false);
      }
    },
    [homeName, awayName, homeNameEn, awayNameEn, league, leagueEn, language, mm, geminiApiKey, onSnapshotSaved]
  );

  // Trigger automatically when coming from Phase 1 "Auto Analyze" button
  useEffect(() => {
    if (autoRunToken > 0 && autoRunToken !== lastAutoTokenRef.current && defaultHome && defaultAway) {
      lastAutoTokenRef.current = autoRunToken;
      void runAutoAnalyze({
        home: defaultHome,
        away: defaultAway,
        homeEn: defaultHomeEn,
        awayEn: defaultAwayEn,
        lg: defaultLeague,
        lgEn: defaultLeagueEn,
      });
    }
  }, [
    autoRunToken,
    defaultHome,
    defaultAway,
    defaultHomeEn,
    defaultAwayEn,
    defaultLeague,
    defaultLeagueEn,
    runAutoAnalyze,
  ]);

  const handlePickMatch = (val: string) => {
    setSelectedMatchIdx(val);
    setAutoSavedState("idle");
    if (!val) return;
    const item = matches[Number(val)];
    if (!item) return;
    setHomeName(item.homeTeam);
    setAwayName(item.awayTeam);
    setLeague(item.league || "");
    setHomeNameEn(item.homeTeamEn || "");
    setAwayNameEn(item.awayTeamEn || "");
    setLeagueEn(item.leagueEn || "");
  };

  const manualResult = useMemo(() => {
    return predictFromManual({
      homeName: homeName.trim() || (mm ? "အိမ်ကွင်း" : "Home"),
      awayName: awayName.trim() || (mm ? "အဝေးကွင်း" : "Away"),
      homePlayed: Math.max(1, num(homePlayed, 1)),
      homeGoalsFor: Math.max(0, num(homeGF, 0)),
      homeGoalsAgainst: Math.max(0, num(homeGA, 0)),
      awayPlayed: Math.max(1, num(awayPlayed, 1)),
      awayGoalsFor: Math.max(0, num(awayGF, 0)),
      awayGoalsAgainst: Math.max(0, num(awayGA, 0)),
      leagueAvgGoals: Math.max(0.2, num(leagueAvg, 1.35)),
      homeAdjPct: num(homeAdj, 0),
      awayAdjPct: num(awayAdj, 0),
    });
  }, [homeName, awayName, homePlayed, homeGF, homeGA, awayPlayed, awayGF, awayGA, leagueAvg, homeAdj, awayAdj, mm]);

  const activeResult = manualActive ? manualResult : autoData?.prediction ?? null;
  const topScoreMax = activeResult ? Math.max(1, ...activeResult.topScores.map((s) => s.pct)) : 1;

  const handleSaveManualSnapshot = () => {
    const h = homeName.trim() || "Home";
    const a = awayName.trim() || "Away";
    const now = Date.now();
    const saved = upsertAutoSnapshot({
      id: makePredictionId(),
      createdAt: now,
      kickoffAt: null,
      matchKey: makeMatchKey(leagueEn || league, homeNameEn || h, awayNameEn || a, now),
      league: leagueEn || league || undefined,
      homeTeam: h,
      awayTeam: a,
      homeTeamEn: homeNameEn || undefined,
      awayTeamEn: awayNameEn || undefined,
      modelVersion: "v2-poisson-manual",
      source: "poisson",
      probs: {
        home: manualResult.homeWinPct,
        draw: manualResult.drawPct,
        away: manualResult.awayWinPct,
      },
      expectedGoals: {
        home: manualResult.homeExpectedGoals,
        away: manualResult.awayExpectedGoals,
      },
      notes: `manual override · xG ${manualResult.homeExpectedGoals}-${manualResult.awayExpectedGoals}`,
    });
    setAutoSavedState(saved.updated ? "updated" : "saved");
    onSnapshotSaved?.();
  };

  // Monochrome Apple Liquid Glass + Pitch Emerald analytics palette (matches index.css)
  const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const inkSecondary = isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]";
  const inkMuted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const hairline = isLight ? "border-black/[0.06]" : "border-white/[0.07]";
  const tonalPill = isLight
    ? "bg-black/[0.05] text-[#1c1c1e] hover:bg-black/[0.09]"
    : "bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.14]";
  const iconBox = isLight
    ? "bg-[#10B981]/[0.1] text-[#047857]"
    : "bg-[#10B981]/[0.14] text-[#10B981]";
  const primaryBtn = isLight
    ? "liquid-active-item hover:brightness-[0.97]"
    : "liquid-active-item hover:brightness-[1.12]";

  const goodTone = isLight ? "text-[#047857]" : "text-[#10B981]";
  const drawTone = isLight ? "text-[#6e6e73]" : "text-[#aeaeb2]";
  const awayTone = isLight ? "text-[#1c1c1e]" : "text-[#e5e5ea]";
  const badTone = isLight ? "text-[#EF4444]" : "text-[#EF4444]";

  const homeBar = isLight ? "bg-[#10B981]" : "bg-[#10B981]";
  const drawBar = isLight ? "bg-[#c7c7cc]" : "bg-[#636366]";
  const awayBar = isLight ? "bg-[#2c2c2e]" : "bg-[#e5e5ea]";
  const underBar = isLight ? "bg-[#a1a1aa]" : "bg-[#636366]";

  const softSurface = isLight ? "bg-black/[0.026]" : "bg-white/[0.036]";
  const barTrack = isLight ? "bg-black/[0.06]" : "bg-white/[0.08]";

  const labelCls = `block text-[12.5px] font-medium leading-[1.45] mb-1.5 ${inkMuted}`;
  const fieldCls = `prediction-field h-11 sm:h-10 w-full rounded-2xl px-3.5 text-[13px] leading-[1.45] outline-none transition border focus-visible:ring-2 ${
    isLight
      ? "bg-white/85 border-black/[0.06] text-[#111113] placeholder:text-[#6e6e73] focus:bg-white focus:border-black/[0.18] focus-visible:ring-black/[0.12]"
      : "bg-white/[0.07] border-white/[0.06] text-[#f5f5f7] placeholder:text-[#8e8e93] focus:bg-white/[0.11] focus:border-white/[0.24] focus-visible:ring-white/[0.18]"
  }`;

  const scoreTone = (h: number, a: number) => {
    if (h > a) return { text: goodTone, bar: homeBar };
    if (a > h) return { text: awayTone, bar: awayBar };
    return { text: drawTone, bar: drawBar };
  };

  const confidenceLabel = (c: "high" | "medium" | "low") => {
    if (c === "high") return mm ? "ဒေတာ ခိုင်မာမှု · မြင့်" : "High confidence";
    if (c === "low") return mm ? "ဒေတာ ခိုင်မာမှု · နည်း" : "Low confidence";
    return mm ? "ဒေတာ ခိုင်မာမှု · အလယ်" : "Medium confidence";
  };

  const renderFormLetters = (form?: string) => {
    if (!form) return null;
    const chars = form.replace(/[^WDL]/gi, "").toUpperCase().slice(0, 5).split("");
    if (chars.length === 0) return null;
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[12px] font-bold">
        {chars.map((ch, idx) => (
          <span
            key={idx}
            className={
              ch === "W"
                ? goodTone
                : ch === "L"
                  ? badTone
                  : inkMuted
            }
          >
            {ch}
          </span>
        ))}
      </span>
    );
  };

  return (
    <section className="liquid-glass-card rounded-2xl px-4 py-4 sm:px-5">
      {embedded ? (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className={`flex flex-wrap items-center gap-2 text-[15px] font-bold tracking-[-0.01em] leading-[1.45] ${inkPrimary}`}>
              <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${iconBox}`}>
                <Sparkles className="h-3.5 w-3.5" strokeWidth={2.2} />
              </span>
              <span>{mm ? "Phase 2 · Auto AI + Poisson" : "Phase 2 · Auto AI + Poisson"}</span>
            </div>
            <p className={`mt-1 text-[12.5px] leading-[1.6] ${inkMuted}`}>
              {mm
                ? "ပွဲရွေးပြီး တစ်ချက်နှိပ်ရုံဖြင့် လက်ရှိရာသီ stats + ဒဏ်ရာသတင်းများကို Auto ရှာကာ Poisson တွက်ပြီး Phase 3 သို့ သိမ်းပေးပါသည်"
                : "Select a match to auto-fetch live season stats and injury context, compute Poisson odds, and save to Calibration"}
            </p>
          </div>
          {autoData && !manualActive && (
            <span className={`text-[12px] font-mono font-medium shrink-0 ${autoData.confidence === "high" ? goodTone : autoData.confidence === "low" ? badTone : inkMuted}`}>
              {confidenceLabel(autoData.confidence)}
            </span>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="w-full flex items-center justify-between gap-3 text-left"
        >
          <div className="min-w-0">
            <div className={`flex flex-wrap items-center gap-2 text-[14.5px] font-bold tracking-[-0.01em] leading-[1.45] ${inkPrimary}`}>
              <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${iconBox}`}>
                <Target className="h-3.5 w-3.5" strokeWidth={2.2} />
              </span>
              <span>{mm ? "Phase 2 · Auto AI + Poisson" : "Phase 2 · Auto AI + Poisson"}</span>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""} ${inkMuted}`}
          />
        </button>
      )}

      {(embedded || open) && (
        <div className={`mt-4 pt-4 border-t space-y-4 ${hairline}`}>
          {/* Clean one-row selector + primary Auto Analyze CTA */}
          <div className="space-y-3">
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-2.5 items-end">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {matches.length > 0 && (
                  <div className="sm:col-span-2">
                    <span className={labelCls}>
                      {mm ? "တိုက်စစ်ဇယား / 555mix ထဲမှ ပွဲရွေးရန်" : "Pick match from fixtures"}
                    </span>
                    <SelectField
                      value={selectedMatchIdx}
                      options={matchOptions}
                      onChange={handlePickMatch}
                      isLight={isLight}
                    />
                  </div>
                )}

                <div>
                  <label className={labelCls}>{mm ? "အိမ်ကွင်းအသင်း (Home)" : "Home team"}</label>
                  <input
                    className={fieldCls}
                    value={homeName}
                    onChange={(e) => {
                      setHomeName(e.target.value);
                      setHomeNameEn("");
                      setSelectedMatchIdx("");
                    }}
                    placeholder={mm ? "ဥပမာ - Arsenal" : "e.g. Arsenal"}
                  />
                </div>
                <div>
                  <label className={labelCls}>{mm ? "အဝေးကွင်းအသင်း (Away)" : "Away team"}</label>
                  <input
                    className={fieldCls}
                    value={awayName}
                    onChange={(e) => {
                      setAwayName(e.target.value);
                      setAwayNameEn("");
                      setSelectedMatchIdx("");
                    }}
                    placeholder={mm ? "ဥပမာ - Chelsea" : "e.g. Chelsea"}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 lg:pb-0">
                <button
                  type="button"
                  disabled={autoLoading || !homeName.trim() || !awayName.trim()}
                  onClick={() => void runAutoAnalyze(undefined, false)}
                  className={`inline-flex h-10 w-full lg:w-auto items-center justify-center gap-2 rounded-full px-5 text-[13px] font-semibold leading-[1.4] transition active:scale-[0.98] disabled:opacity-45 whitespace-nowrap ${primaryBtn}`}
                >
                  {autoLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{mm ? "Stats ရှာဖွေတွက်ချက်နေသည်…" : "Analyzing…"}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{mm ? "အလိုအလျောက် တွက်မည်" : "Auto Analyze"}</span>
                    </>
                  )}
                </button>

                {autoData && !autoLoading && (
                  <button
                    type="button"
                    onClick={() => void runAutoAnalyze(undefined, true)}
                    title={mm ? "Cache မသုံးဘဲ အသစ်ပြန်ရှာရန်" : "Force fresh lookup"}
                    aria-label={mm ? "အသစ်ပြန်ရှာရန်" : "Refresh lookup"}
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition ${tonalPill}`}
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {autoError && (
              <div
                className={`rounded-2xl px-3.5 py-2.5 flex items-start gap-2.5 text-[13px] leading-[1.55] ${
                  isLight ? "bg-[#EF4444]/[0.06] text-[#EF4444]" : "bg-[#EF4444]/[0.11] text-[#EF4444]"
                }`}
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{autoError}</span>
              </div>
            )}
          </div>

          {/* Loading shimmer state */}
          {autoLoading && (
            <div className={`rounded-2xl p-5 space-y-3.5 animate-pulse ${softSurface}`}>
              <div className="flex items-center justify-between">
                <div className={`h-4 w-40 rounded-full ${barTrack}`} />
                <div className={`h-4 w-24 rounded-full ${barTrack}`} />
              </div>
              <div className={`h-8 w-36 rounded-xl ${barTrack}`} />
              <div className={`h-3 w-full rounded-full ${barTrack}`} />
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2">
                <div className={`h-14 rounded-xl ${barTrack}`} />
                <div className={`h-14 rounded-xl ${barTrack}`} />
                <div className={`h-14 rounded-xl ${barTrack}`} />
              </div>
              <p className={`text-[12.5px] ${inkMuted}`}>
                {mm
                  ? "Web မှ လက်ရှိရာသီ ဂိုး stats နှင့် ဒဏ်ရာသတင်းများကို ရှာဖွေပြီး Poisson တွက်ချက်နေပါသည်…"
                  : "Searching live season stats and injury updates, then running Poisson…"}
              </p>
            </div>
          )}

          {/* Empty state before first Auto Analyze */}
          {!autoLoading && !activeResult && !autoError && (
            <div className={`rounded-2xl px-5 py-10 text-center space-y-2 ${softSurface}`}>
              <div className={`mx-auto inline-flex h-11 w-11 items-center justify-center rounded-2xl ${iconBox}`}>
                <Sparkles className="h-5 w-5" />
              </div>
              <p className={`text-[14px] font-semibold leading-[1.5] ${inkPrimary}`}>
                {mm ? "Manual ဂဏန်းတွေ ရိုက်စရာ မလိုပါ" : "No manual stat entry required"}
              </p>
              <p className={`text-[12.5px] leading-[1.65] max-w-md mx-auto ${inkMuted}`}>
                {mm
                  ? "အထက်မှ ပွဲစဉ်တစ်ခုရွေးပြီး “အလိုအလျောက် တွက်မည်” နှိပ်လိုက်ရုံဖြင့် လက်ရှိရာသီ stats၊ Home/Away splits၊ ဖောင်နှင့် ဒဏ်ရာသတင်းများကို Auto ဆွဲပြီး 1X2 / xG / O-U ထုတ်ပေးပါမည်။"
                  : "Pick any match above and tap Auto Analyze to fetch real standings, home/away splits, form, and injuries, then compute Poisson probabilities automatically."}
              </p>
            </div>
          )}

          {/* Computed output panel */}
          {!autoLoading && activeResult && (
            <div className={`rounded-2xl p-4 sm:p-5 space-y-5 ${softSurface}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] font-medium ${inkMuted}`}>
                    <span>{mm ? "ခန့်မှန်း ဂိုးမျှော်မှန်းချက် (xG)" : "Expected Goals (xG)"}</span>
                    {!manualActive && autoData?.league && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{autoData.league}</span>
                      </>
                    )}
                    {!manualActive && autoData?.statsAreSplit && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{mm ? "Home/Away split" : "Home/Away split"}</span>
                      </>
                    )}
                    {manualActive && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{mm ? "Manual override" : "Manual override"}</span>
                      </>
                    )}
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2.5 font-mono text-[28px] font-bold tabular-nums leading-none">
                    <span className={goodTone}>{activeResult.homeExpectedGoals}</span>
                    <span className={`font-normal text-lg ${inkMuted}`}>–</span>
                    <span className={awayTone}>{activeResult.awayExpectedGoals}</span>
                  </div>
                  <div className={`mt-1.5 text-[13px] ${inkMuted}`}>
                    <span className={`font-semibold ${goodTone}`}>
                      {(!manualActive && autoData?.home.name) || homeName.trim() || (mm ? "အိမ်" : "Home")}
                    </span>
                    <span className="mx-1.5">vs</span>
                    <span className={`font-semibold ${awayTone}`}>
                      {(!manualActive && autoData?.away.name) || awayName.trim() || (mm ? "အဝေး" : "Away")}
                    </span>
                  </div>
                </div>

                {autoSavedState !== "idle" && (
                  <div className={`inline-flex items-center gap-1.5 text-[12.5px] font-semibold ${goodTone}`}>
                    <BookmarkCheck className="h-4 w-4" />
                    <span>
                      {autoSavedState === "updated"
                        ? mm
                          ? "Phase 3 Snapshot အသစ်ပြင်ပြီး"
                          : "Snapshot updated"
                        : mm
                          ? "Phase 3 သို့ Auto သိမ်းပြီး"
                          : "Auto-saved to Phase 3"}
                    </span>
                  </div>
                )}
              </div>

              {/* 1X2 stacked bar: Emerald (Home) · Silver (Draw) · Obsidian/Pearl (Away) */}
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2 font-mono tabular-nums leading-[1.4]">
                  <div className={`flex flex-col sm:flex-row sm:items-baseline sm:gap-1.5 ${goodTone}`}>
                    <span className="text-[12px] sm:text-[12.5px] font-semibold font-sans">{mm ? "အိမ် (H)" : "Home"}</span>
                    <span className="text-[14px] sm:text-[15px] font-bold">{activeResult.homeWinPct}%</span>
                  </div>
                  <div className={`flex flex-col items-center sm:flex-row sm:items-baseline sm:justify-center sm:gap-1.5 ${drawTone}`}>
                    <span className="text-[12px] sm:text-[12.5px] font-semibold font-sans">{mm ? "သရေ (D)" : "Draw"}</span>
                    <span className="text-[14px] sm:text-[15px] font-bold">{activeResult.drawPct}%</span>
                  </div>
                  <div className={`flex flex-col items-end sm:flex-row sm:items-baseline sm:justify-end sm:gap-1.5 ${awayTone}`}>
                    <span className="text-[12px] sm:text-[12.5px] font-semibold font-sans">{mm ? "အဝေး (A)" : "Away"}</span>
                    <span className="text-[14px] sm:text-[15px] font-bold">{activeResult.awayWinPct}%</span>
                  </div>
                </div>
                <div className={`flex h-3 w-full overflow-hidden rounded-full ${barTrack}`}>
                  <div
                    className={`transition-all duration-300 ${homeBar}`}
                    style={{ width: `${Math.max(0, activeResult.homeWinPct)}%` }}
                  />
                  <div
                    className={`transition-all duration-300 ${drawBar}`}
                    style={{ width: `${Math.max(0, activeResult.drawPct)}%` }}
                  />
                  <div
                    className={`transition-all duration-300 ${awayBar}`}
                    style={{ width: `${Math.max(0, activeResult.awayWinPct)}%` }}
                  />
                </div>
              </div>

              {/* Compact fetched club stats + form strip */}
              {!manualActive && autoData && (
                <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t ${hairline}`}>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[13.5px] font-semibold truncate ${goodTone}`}>
                        {autoData.home.name}
                      </span>
                      {renderFormLetters(autoData.home.recentForm)}
                    </div>
                    <p className={`text-[12px] font-mono tabular-nums ${inkSecondary}`}>
                      {mm ? "စုစုပေါင်း" : "All"}: {autoData.home.played}P · GF {autoData.home.goalsFor} · GA {autoData.home.goalsAgainst}
                      {autoData.home.splitPlayed
                        ? `  |  H: ${autoData.home.splitPlayed}P (${autoData.home.splitGoalsFor}/${autoData.home.splitGoalsAgainst})`
                        : ""}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[13.5px] font-semibold truncate ${awayTone}`}>
                        {autoData.away.name}
                      </span>
                      {renderFormLetters(autoData.away.recentForm)}
                    </div>
                    <p className={`text-[12px] font-mono tabular-nums ${inkSecondary}`}>
                      {mm ? "စုစုပေါင်း" : "All"}: {autoData.away.played}P · GF {autoData.away.goalsFor} · GA {autoData.away.goalsAgainst}
                      {autoData.away.splitPlayed
                        ? `  |  A: ${autoData.away.splitPlayed}P (${autoData.away.splitGoalsFor}/${autoData.away.splitGoalsAgainst})`
                        : ""}
                    </p>
                  </div>
                </div>
              )}

              {/* Top 6 Scorelines + Over/Under */}
              <div className={`grid grid-cols-1 md:grid-cols-2 gap-5 pt-4 border-t ${hairline}`}>
                <div>
                  <div className={`text-[13px] font-semibold mb-2.5 leading-[1.45] ${inkPrimary}`}>
                    {mm ? "ဖြစ်နိုင်ခြေအများဆုံး ရလဒ်များ (Top 6)" : "Most likely scorelines"}
                  </div>
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
                    {activeResult.topScores.map((s, i) => {
                      const tone = scoreTone(s.home, s.away);
                      return (
                        <div key={i} className={`rounded-xl px-3 py-2.5 ${isLight ? "bg-white/85" : "bg-white/[0.06]"}`}>
                          <div className="flex items-baseline justify-between gap-1 font-mono text-[13.5px] tabular-nums">
                            <span className={`font-bold ${tone.text}`}>
                              {s.home}–{s.away}
                            </span>
                            <span className={`text-[12px] font-medium ${inkMuted}`}>{s.pct}%</span>
                          </div>
                          <div className={`mt-2 h-1.5 w-full rounded-full overflow-hidden ${barTrack}`}>
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${tone.bar}`}
                              style={{ width: `${Math.min(100, (s.pct / topScoreMax) * 100)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className={`text-[13px] font-semibold mb-2.5 leading-[1.45] ${inkPrimary}`}>
                    {mm ? "ဂိုးပေါင်း Over / Under ဖြစ်နိုင်ခြေ" : "Over / Under lines"}
                  </div>
                  <div className="space-y-3">
                    {(
                      [
                        ["O/U 1.5", activeResult.over15Pct, activeResult.under15Pct],
                        ["O/U 2.5", activeResult.over25Pct, activeResult.under25Pct],
                        ["O/U 3.5", activeResult.over35Pct, activeResult.under35Pct],
                      ] as const
                    ).map(([lbl, over, under]) => (
                      <div key={lbl} className="space-y-1">
                        <div className="flex items-center justify-between gap-3 text-[12.5px] font-mono tabular-nums">
                          <span className={`font-semibold ${inkPrimary}`}>{lbl}</span>
                          <div className="flex items-center gap-3">
                            <span className={`font-semibold ${goodTone}`}>O {over}%</span>
                            <span className={`font-semibold ${drawTone}`}>U {under}%</span>
                          </div>
                        </div>
                        <div className={`flex h-2 w-full overflow-hidden rounded-full ${barTrack}`}>
                          <div
                            className={`transition-all duration-300 ${homeBar}`}
                            style={{ width: `${Math.max(0, Math.min(100, over))}%` }}
                          />
                          <div
                            className={`transition-all duration-300 ${underBar}`}
                            style={{ width: `${Math.max(0, Math.min(100, under))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* AI Grounded Reasoning & Verified Source Links */}
              {!manualActive && autoData && (autoData.summary || autoData.keyFactors.length > 0 || autoData.sources.length > 0) && (
                <div className={`pt-4 border-t space-y-3 ${hairline}`}>
                  {autoData.summary && (
                    <p className={`text-[13px] leading-[1.65] ${inkSecondary}`}>{autoData.summary}</p>
                  )}
                  {autoData.keyFactors.length > 0 && (
                    <ul className={`space-y-1 text-[12.5px] leading-[1.6] ${inkMuted}`}>
                      {autoData.keyFactors.map((factor, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span aria-hidden="true" className="select-none">·</span>
                          <span>{factor}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {autoData.sources.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 text-[12px]">
                      <span className={inkMuted}>{mm ? "ရင်းမြစ်များ" : "Sources"}:</span>
                      {autoData.sources.map((src, idx) => {
                        let label = src.title || "";
                        if (!label) {
                          try {
                            label = new URL(src.url).hostname.replace(/^www\./, "");
                          } catch {
                            label = "source";
                          }
                        }
                        return (
                          <a
                            key={idx}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex items-center gap-1 hover:underline truncate max-w-[200px] ${inkPrimary}`}
                          >
                            <span className="truncate">{label}</span>
                            <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                          </a>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Collapsed optional manual override (hidden by default for zero clutter) */}
          <div className={`pt-2 border-t ${hairline}`}>
            <button
              type="button"
              onClick={() => setShowManualOverride((v) => !v)}
              className={`inline-flex items-center gap-1.5 text-[12.5px] font-medium transition hover:opacity-80 ${inkMuted}`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>
                {showManualOverride
                  ? mm
                    ? "Manual Override ပိတ်ရန်"
                    : "Hide manual override"
                  : mm
                    ? "Advanced · Manual ဂဏန်းချိန်ညှိရန်"
                    : "Advanced · Manual override"}
              </span>
            </button>

            {showManualOverride && (
              <div className={`mt-3 rounded-2xl p-4 space-y-3 ${softSurface}`}>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="min-w-0">
                      <label className={labelCls}>Home P</label>
                      <input
                        inputMode="numeric"
                        className={`${fieldCls} font-mono tabular-nums`}
                        value={homePlayed}
                        onChange={(e) => {
                          setHomePlayed(e.target.value);
                          setManualActive(true);
                        }}
                      />
                    </div>
                    <div className="min-w-0">
                      <label className={labelCls}>Home GF</label>
                      <input
                        inputMode="decimal"
                        className={`${fieldCls} font-mono tabular-nums`}
                        value={homeGF}
                        onChange={(e) => {
                          setHomeGF(e.target.value);
                          setManualActive(true);
                        }}
                      />
                    </div>
                    <div className="min-w-0">
                      <label className={labelCls}>Home GA</label>
                      <input
                        inputMode="decimal"
                        className={`${fieldCls} font-mono tabular-nums`}
                        value={homeGA}
                        onChange={(e) => {
                          setHomeGA(e.target.value);
                          setManualActive(true);
                        }}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="min-w-0">
                      <label className={labelCls}>Away P</label>
                      <input
                        inputMode="numeric"
                        className={`${fieldCls} font-mono tabular-nums`}
                        value={awayPlayed}
                        onChange={(e) => {
                          setAwayPlayed(e.target.value);
                          setManualActive(true);
                        }}
                      />
                    </div>
                    <div className="min-w-0">
                      <label className={labelCls}>Away GF</label>
                      <input
                        inputMode="decimal"
                        className={`${fieldCls} font-mono tabular-nums`}
                        value={awayGF}
                        onChange={(e) => {
                          setAwayGF(e.target.value);
                          setManualActive(true);
                        }}
                      />
                    </div>
                    <div className="min-w-0">
                      <label className={labelCls}>Away GA</label>
                      <input
                        inputMode="decimal"
                        className={`${fieldCls} font-mono tabular-nums`}
                        value={awayGA}
                        onChange={(e) => {
                          setAwayGA(e.target.value);
                          setManualActive(true);
                        }}
                      />
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-end justify-between gap-2.5">
                  <div className="grid grid-cols-3 gap-2 flex-1 max-w-md">
                    <div>
                      <label className={labelCls}>{mm ? "လိဂ်ပျမ်းမျှ" : "Lg avg"}</label>
                      <input
                        inputMode="decimal"
                        className={`${fieldCls} font-mono tabular-nums`}
                        value={leagueAvg}
                        onChange={(e) => {
                          setLeagueAvg(e.target.value);
                          setManualActive(true);
                        }}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>H adj %</label>
                      <input
                        inputMode="decimal"
                        className={`${fieldCls} font-mono tabular-nums`}
                        value={homeAdj}
                        onChange={(e) => {
                          setHomeAdj(e.target.value);
                          setManualActive(true);
                        }}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>A adj %</label>
                      <input
                        inputMode="decimal"
                        className={`${fieldCls} font-mono tabular-nums`}
                        value={awayAdj}
                        onChange={(e) => {
                          setAwayAdj(e.target.value);
                          setManualActive(true);
                        }}
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {manualActive && autoData && (
                      <button
                        type="button"
                        onClick={() => setManualActive(false)}
                        className={`h-10 sm:h-9 rounded-full px-4 text-[12.5px] font-semibold ${tonalPill}`}
                      >
                        {mm ? "Auto သို့ ပြန်" : "Use Auto"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSaveManualSnapshot}
                      className={`inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold ${tonalPill}`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{mm ? "Manual သိမ်း" : "Save override"}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
