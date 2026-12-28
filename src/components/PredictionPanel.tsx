import { useEffect, useMemo, useState } from "react";
import { BookmarkPlus, Check, ChevronDown, RotateCcw, SlidersHorizontal, Target } from "lucide-react";
import { predictFromManual } from "../../lib/prediction-stats";
import { makeMatchKey, makePredictionId } from "../../lib/prediction-eval";
import { savePredictionSnapshot } from "../../lib/prediction-store";
import SelectField from "./SelectField";

export type PredictionMatchOption = {
  league?: string;
  homeTeam: string;
  awayTeam: string;
};

type Props = {
  isLight: boolean;
  language?: "mm" | "en";
  defaultHome?: string;
  defaultAway?: string;
  defaultLeague?: string;
  matches?: PredictionMatchOption[];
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
  matches = [],
  onSnapshotSaved,
  embedded = false,
}: Props) {
  const mm = language === "mm";
  const [open, setOpen] = useState(embedded);
  const [selectedMatchIdx, setSelectedMatchIdx] = useState<string>("");
  const [league, setLeague] = useState(defaultLeague);
  const [homeName, setHomeName] = useState(defaultHome);
  const [awayName, setAwayName] = useState(defaultAway);
  const [homePlayed, setHomePlayed] = useState("10");
  const [homeGF, setHomeGF] = useState("15");
  const [homeGA, setHomeGA] = useState("10");
  const [awayPlayed, setAwayPlayed] = useState("10");
  const [awayGF, setAwayGF] = useState("12");
  const [awayGA, setAwayGA] = useState("14");
  const [leagueAvg, setLeagueAvg] = useState("1.35");
  const [homeAdj, setHomeAdj] = useState("0");
  const [awayAdj, setAwayAdj] = useState("0");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [homeXgOverride, setHomeXgOverride] = useState("");
  const [awayXgOverride, setAwayXgOverride] = useState("");
  const [contextNote, setContextNote] = useState("");
  const [savedFlash, setSavedFlash] = useState(false);

  // Sync defaults when user has not picked a specific match yet
  useEffect(() => {
    if (!selectedMatchIdx && !homeName && defaultHome) setHomeName(defaultHome);
    if (!selectedMatchIdx && !awayName && defaultAway) setAwayName(defaultAway);
    if (!selectedMatchIdx && !league && defaultLeague) setLeague(defaultLeague);
  }, [defaultHome, defaultAway, defaultLeague, selectedMatchIdx, homeName, awayName, league]);

  const matchOptions = useMemo(
    () => [
      { value: "", label: mm ? "ကိုယ်တိုင် အသင်းနာမည် ရိုက်ထည့်ရန်" : "Manual team entry" },
      ...matches.slice(0, 60).map((m, idx) => ({
        value: String(idx),
        label: `${m.homeTeam} vs ${m.awayTeam}${m.league ? ` · ${m.league}` : ""}`,
      })),
    ],
    [matches, mm]
  );

  const handlePickMatch = (val: string) => {
    setSelectedMatchIdx(val);
    if (!val) return;
    const item = matches[Number(val)];
    if (!item) return;
    setHomeName(item.homeTeam);
    setAwayName(item.awayTeam);
    setLeague(item.league || "");
  };

  const resetInputs = () => {
    setSelectedMatchIdx("");
    setHomePlayed("10");
    setHomeGF("15");
    setHomeGA("10");
    setAwayPlayed("10");
    setAwayGF("12");
    setAwayGA("14");
    setLeagueAvg("1.35");
    setHomeAdj("0");
    setAwayAdj("0");
    setHomeXgOverride("");
    setAwayXgOverride("");
    setContextNote("");
  };

  const result = useMemo(() => {
    const hp = Math.max(1, num(homePlayed, 1));
    const ap = Math.max(1, num(awayPlayed, 1));
    return predictFromManual({
      homeName: homeName.trim() || (mm ? "အိမ်ကွင်း" : "Home"),
      awayName: awayName.trim() || (mm ? "အဝေးကွင်း" : "Away"),
      homePlayed: hp,
      homeGoalsFor: Math.max(0, num(homeGF, 0)),
      homeGoalsAgainst: Math.max(0, num(homeGA, 0)),
      awayPlayed: ap,
      awayGoalsFor: Math.max(0, num(awayGF, 0)),
      awayGoalsAgainst: Math.max(0, num(awayGA, 0)),
      leagueAvgGoals: Math.max(0.2, num(leagueAvg, 1.35)),
      homeAdjPct: num(homeAdj, 0),
      awayAdjPct: num(awayAdj, 0),
      homeXgOverride: homeXgOverride.trim() ? num(homeXgOverride, 0) : undefined,
      awayXgOverride: awayXgOverride.trim() ? num(awayXgOverride, 0) : undefined,
    });
  }, [
    homeName,
    awayName,
    homePlayed,
    homeGF,
    homeGA,
    awayPlayed,
    awayGF,
    awayGA,
    leagueAvg,
    homeAdj,
    awayAdj,
    homeXgOverride,
    awayXgOverride,
    mm,
  ]);

  const handleSaveToCalibration = () => {
    const h = homeName.trim() || "Home";
    const a = awayName.trim() || "Away";
    savePredictionSnapshot({
      id: makePredictionId(),
      createdAt: Date.now(),
      kickoffAt: null,
      matchKey: makeMatchKey(league, h, a, Date.now()),
      league: league.trim() || undefined,
      homeTeam: h,
      awayTeam: a,
      modelVersion: "v2-poisson-manual",
      source: "poisson",
      probs: {
        home: result.homeWinPct,
        draw: result.drawPct,
        away: result.awayWinPct,
      },
      expectedGoals: {
        home: result.homeExpectedGoals,
        away: result.awayExpectedGoals,
      },
      notes: contextNote.trim() || `xG ${result.homeExpectedGoals}-${result.awayExpectedGoals}`,
    });
    setSavedFlash(true);
    onSnapshotSaved?.();
    window.setTimeout(() => setSavedFlash(false), 2200);
  };

  // Unified Apple Liquid Glass + semantic football probability palette
  const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const inkMuted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const hairline = isLight ? "border-black/[0.06]" : "border-white/[0.07]";
  const tonalPill = isLight
    ? "bg-black/[0.05] text-[#1c1c1e] hover:bg-black/[0.09]"
    : "bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.14]";
  const indigoIconBox = isLight
    ? "bg-[#5856d6]/[0.11] text-[#4f46e5]"
    : "bg-[#7d7aff]/[0.18] text-[#a5a3ff]";
  const indigoBtn = isLight
    ? "bg-[#5856d6] text-white hover:bg-[#4947c4] shadow-[0_2px_10px_rgba(88,86,214,0.28)]"
    : "bg-[#6366f1] text-white hover:bg-[#7578f4] shadow-[0_2px_12px_rgba(99,102,241,0.36)]";

  // Home = Blue, Draw = Amber, Away = Rose, Over = Green, Under = Indigo
  const homeTone = isLight ? "text-[#0066cc]" : "text-[#64a8ff]";
  const drawTone = isLight ? "text-[#b45309]" : "text-[#fbbf24]";
  const awayTone = isLight ? "text-[#be123c]" : "text-[#fb7185]";
  const overTone = isLight ? "text-[#15803d]" : "text-[#4ade80]";
  const underTone = isLight ? "text-[#4338ca]" : "text-[#a5a3ff]";
  const homeSurface = isLight ? "bg-[#0071e3]/[0.055]" : "bg-[#0a84ff]/[0.09]";
  const awaySurface = isLight ? "bg-[#e11d48]/[0.05]" : "bg-[#fb7185]/[0.08]";
  const outputSurface = isLight
    ? "bg-gradient-to-br from-[#0071e3]/[0.05] via-[#5856d6]/[0.04] to-[#e11d48]/[0.04]"
    : "bg-gradient-to-br from-[#0a84ff]/[0.08] via-[#7d7aff]/[0.07] to-[#fb7185]/[0.06]";
  const barTrack = isLight ? "bg-black/[0.07]" : "bg-white/[0.09]";

  const labelCls = `block text-[11.5px] font-medium leading-[1.45] mb-1.5 ${inkMuted}`;
  const fieldCls = `h-10 w-full rounded-2xl px-3.5 text-[13px] leading-[1.45] outline-none transition border focus-visible:ring-2 focus-visible:ring-[#6366f1]/40 ${
    isLight
      ? "bg-white/80 border-black/[0.06] text-[#111113] placeholder:text-[#6e6e73] focus:bg-white focus:border-[#5856d6]/40"
      : "bg-white/[0.07] border-white/[0.06] text-[#f5f5f7] placeholder:text-[#8e8e93] focus:bg-white/[0.11] focus:border-[#818cf8]/50"
  }`;

  const topScoreMax = Math.max(1, ...result.topScores.map((s) => s.pct));

  const scoreTone = (h: number, a: number) => {
    if (h > a) return { text: homeTone, bar: isLight ? "bg-[#0071e3]" : "bg-[#0a84ff]" };
    if (a > h) return { text: awayTone, bar: isLight ? "bg-[#e11d48]" : "bg-[#fb7185]" };
    return { text: drawTone, bar: isLight ? "bg-[#d97706]" : "bg-[#fbbf24]" };
  };

  return (
    <section className="liquid-glass-card rounded-2xl px-4 py-4 sm:px-5">
      {embedded ? (
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className={`flex flex-wrap items-center gap-2 text-[15px] font-bold tracking-[-0.01em] leading-[1.45] ${inkPrimary}`}>
              <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${indigoIconBox}`}>
                <Target className="h-3.5 w-3.5" strokeWidth={2.3} />
              </span>
              <span>{mm ? "Phase 2 · Stats ခန့်မှန်းချက်" : "Phase 2 · Stats Prediction"}</span>
              <span className={`text-[12px] font-semibold ${isLight ? "text-[#4338ca]" : "text-[#a5a3ff]"}`}>Poisson</span>
            </div>
            <p className={`mt-1 text-[12px] leading-[1.6] ${inkMuted}`}>
              {mm
                ? "အသင်းကစားပွဲ/ဂိုး stats ထည့်ပြီး 1X2 %၊ xG နဲ့ Over/Under တွက်ချက်ပါ"
                : "Enter team played/goals stats to compute 1X2 %, xG, and Over/Under probabilities"}
            </p>
          </div>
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
              <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${indigoIconBox}`}>
                <Target className="h-3.5 w-3.5" strokeWidth={2.3} />
              </span>
              <span>{mm ? "Phase 2 · Stats ခန့်မှန်းချက်" : "Phase 2 · Stats Prediction"}</span>
              <span className={`text-[12px] font-semibold ${isLight ? "text-[#4338ca]" : "text-[#a5a3ff]"}`}>Poisson</span>
            </div>
            <p className={`mt-1 text-[12px] leading-[1.6] ${inkMuted}`}>
              {mm
                ? "အသင်းကစားပွဲ/ဂိုး stats ထည့်ပြီး 1X2 %၊ xG နဲ့ Over/Under တွက်ချက်ပါ"
                : "Enter team played/goals stats to compute 1X2 %, xG, and Over/Under probabilities"}
            </p>
          </div>
          <ChevronDown
            className={`w-4 h-4 shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""} ${inkMuted}`}
          />
        </button>
      )}

      {!embedded && !open ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] font-mono tabular-nums leading-[1.5]">
          <span className={homeTone}>xG {result.homeExpectedGoals}</span>
          <span className={inkMuted}>–</span>
          <span className={awayTone}>{result.awayExpectedGoals}</span>
          <span aria-hidden="true" className={inkMuted}>·</span>
          <span className={inkPrimary}>1X2 {result.homeWinPct}/{result.drawPct}/{result.awayWinPct}%</span>
          <span aria-hidden="true" className={inkMuted}>·</span>
          <span className={overTone}>O2.5 {result.over25Pct}%</span>
        </div>
      ) : (
        <div className={`mt-4 pt-4 border-t space-y-4 ${hairline}`}>
          {/* Top bar: Match picker + reset */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
            {matches.length > 0 ? (
              <div className="flex-1 max-w-md">
                <span className={labelCls}>
                  {mm ? "တိုက်စစ်ဇယားထဲမှ ပွဲရွေးရန်" : "Pick match from comparison"}
                </span>
                <SelectField
                  value={selectedMatchIdx}
                  options={matchOptions}
                  onChange={handlePickMatch}
                  isLight={isLight}
                />
              </div>
            ) : (
              <p className={`text-[12px] leading-[1.6] ${inkMuted}`}>
                {mm
                  ? "Manual stats မုဒ် — market % မဟုတ်ဘဲ stats နဲ့ သီးခြား တွက်ချက်မှု ဖြစ်ပါသည်"
                  : "Manual stats mode — independent Poisson model (not market implied %)."}
              </p>
            )}

            <button
              type="button"
              onClick={resetInputs}
              className={`inline-flex h-10 sm:h-9 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-[12px] font-semibold leading-[1.4] transition self-start sm:self-end ${tonalPill}`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{mm ? "မူလတန်ဖိုး" : "Reset"}</span>
            </button>
          </div>

          {/* Color-coded Home (Blue) and Away (Rose) input groups */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className={`rounded-2xl p-3.5 space-y-2.5 ${homeSurface}`}>
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[12.5px] font-bold leading-[1.45] ${homeTone}`}>
                  {mm ? "အိမ်ကွင်းအသင်း (Home)" : "Home Team"}
                </span>
                <span className={`text-[11px] font-mono font-semibold ${homeTone}`}>×1.10 adv</span>
              </div>
              <input
                className={fieldCls}
                value={homeName}
                onChange={(e) => setHomeName(e.target.value)}
                placeholder={mm ? "ဥပမာ - Arsenal" : "e.g. Arsenal"}
              />
              <div className="grid grid-cols-3 gap-2 items-end">
                <div className="min-w-0">
                  <label className={`${labelCls} truncate`}>{mm ? "ပွဲစဉ်" : "Played"}</label>
                  <input
                    inputMode="numeric"
                    className={`${fieldCls} font-mono tabular-nums`}
                    value={homePlayed}
                    onChange={(e) => setHomePlayed(e.target.value)}
                  />
                </div>
                <div className="min-w-0">
                  <label className={`${labelCls} truncate`}>{mm ? "သွင်း (GF)" : "GF"}</label>
                  <input
                    inputMode="decimal"
                    className={`${fieldCls} font-mono tabular-nums`}
                    value={homeGF}
                    onChange={(e) => setHomeGF(e.target.value)}
                  />
                </div>
                <div className="min-w-0">
                  <label className={`${labelCls} truncate`}>{mm ? "ပေး (GA)" : "GA"}</label>
                  <input
                    inputMode="decimal"
                    className={`${fieldCls} font-mono tabular-nums`}
                    value={homeGA}
                    onChange={(e) => setHomeGA(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className={`rounded-2xl p-3.5 space-y-2.5 ${awaySurface}`}>
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[12.5px] font-bold leading-[1.45] ${awayTone}`}>
                  {mm ? "အဝေးကွင်းအသင်း (Away)" : "Away Team"}
                </span>
                <span className={`text-[11px] font-mono font-semibold ${awayTone}`}>×0.90 adv</span>
              </div>
              <input
                className={fieldCls}
                value={awayName}
                onChange={(e) => setAwayName(e.target.value)}
                placeholder={mm ? "ဥပမာ - Chelsea" : "e.g. Chelsea"}
              />
              <div className="grid grid-cols-3 gap-2 items-end">
                <div className="min-w-0">
                  <label className={`${labelCls} truncate`}>{mm ? "ပွဲစဉ်" : "Played"}</label>
                  <input
                    inputMode="numeric"
                    className={`${fieldCls} font-mono tabular-nums`}
                    value={awayPlayed}
                    onChange={(e) => setAwayPlayed(e.target.value)}
                  />
                </div>
                <div className="min-w-0">
                  <label className={`${labelCls} truncate`}>{mm ? "သွင်း (GF)" : "GF"}</label>
                  <input
                    inputMode="decimal"
                    className={`${fieldCls} font-mono tabular-nums`}
                    value={awayGF}
                    onChange={(e) => setAwayGF(e.target.value)}
                  />
                </div>
                <div className="min-w-0">
                  <label className={`${labelCls} truncate`}>{mm ? "ပေး (GA)" : "GA"}</label>
                  <input
                    inputMode="decimal"
                    className={`${fieldCls} font-mono tabular-nums`}
                    value={awayGA}
                    onChange={(e) => setAwayGA(e.target.value)}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Adjustments & optional advanced toggle */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div>
              <label className={labelCls}>{mm ? "လိဂ်ပျမ်းမျှဂိုး/သင်း" : "League avg / team"}</label>
              <input
                inputMode="decimal"
                className={`${fieldCls} font-mono tabular-nums`}
                value={leagueAvg}
                onChange={(e) => setLeagueAvg(e.target.value)}
              />
            </div>
            <div>
              <label className={labelCls}>{mm ? "Home ချိန်ညှိ %" : "Home xG adj %"}</label>
              <input
                inputMode="decimal"
                className={`${fieldCls} font-mono tabular-nums`}
                value={homeAdj}
                onChange={(e) => setHomeAdj(e.target.value)}
                placeholder="0"
              />
            </div>
            <div>
              <label className={labelCls}>{mm ? "Away ချိန်ညှိ %" : "Away xG adj %"}</label>
              <input
                inputMode="decimal"
                className={`${fieldCls} font-mono tabular-nums`}
                value={awayAdj}
                onChange={(e) => setAwayAdj(e.target.value)}
                placeholder="0"
              />
            </div>
            <div>
              <label className={labelCls}>{mm ? "မှတ်ချက် (ဒဏ်ရာ/လူစာရင်း)" : "Context note"}</label>
              <input
                className={fieldCls}
                value={contextNote}
                onChange={(e) => setContextNote(e.target.value)}
                placeholder={mm ? "ဒဏ်ရာ / ပွဲထွက်စာရင်း" : "injury / lineup"}
              />
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className={`inline-flex items-center gap-1.5 text-[12px] font-semibold transition ${
                isLight ? "text-[#4338ca] hover:opacity-80" : "text-[#a5a3ff] hover:opacity-80"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>
                {showAdvanced
                  ? mm
                    ? "xG အဆင့်မြင့်ရွေးချယ်မှု ပိတ်ရန်"
                    : "Hide xG overrides"
                  : mm
                    ? "xG တိုက်ရိုက်ထည့်ရန် (Optional)"
                    : "Optional xG/match overrides"}
              </span>
            </button>
            {showAdvanced && (
              <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className={labelCls}>{mm ? "Home xG / ပွဲ" : "Home xG / match"}</label>
                  <input
                    inputMode="decimal"
                    className={`${fieldCls} font-mono tabular-nums`}
                    value={homeXgOverride}
                    onChange={(e) => setHomeXgOverride(e.target.value)}
                    placeholder="auto"
                  />
                </div>
                <div>
                  <label className={labelCls}>{mm ? "Away xG / ပွဲ" : "Away xG / match"}</label>
                  <input
                    inputMode="decimal"
                    className={`${fieldCls} font-mono tabular-nums`}
                    value={awayXgOverride}
                    onChange={(e) => setAwayXgOverride(e.target.value)}
                    placeholder="auto"
                  />
                </div>
                <div>
                  <label className={labelCls}>{mm ? "လိဂ် (Optional)" : "League (optional)"}</label>
                  <input
                    className={fieldCls}
                    value={league}
                    onChange={(e) => setLeague(e.target.value)}
                    placeholder="EPL"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Prediction output panel with color-matched xG, 1X2 bar, Scorelines, and O/U bars */}
          <div className={`rounded-2xl p-4 sm:p-5 space-y-5 ${outputSurface}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className={`text-[11.5px] font-medium ${inkMuted}`}>
                  {mm ? "ခန့်မှန်း ဂိုးမျှော်မှန်းချက် (Expected Goals)" : "Expected Goals (xG)"}
                </div>
                <div className="mt-1 flex items-baseline gap-2.5 font-mono text-2xl sm:text-[28px] font-bold tabular-nums leading-none">
                  <span className={homeTone}>{result.homeExpectedGoals}</span>
                  <span className={`font-normal text-lg ${inkMuted}`}>–</span>
                  <span className={awayTone}>{result.awayExpectedGoals}</span>
                </div>
                <div className={`mt-1 text-[11.5px] ${inkMuted}`}>
                  <span className={`font-semibold ${homeTone}`}>{homeName.trim() || (mm ? "အိမ်" : "Home")}</span>
                  <span className="mx-1.5">vs</span>
                  <span className={`font-semibold ${awayTone}`}>{awayName.trim() || (mm ? "အဝေး" : "Away")}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSaveToCalibration}
                className={`inline-flex h-10 sm:h-9.5 w-full sm:w-auto items-center justify-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold leading-[1.45] transition active:scale-[0.98] whitespace-nowrap ${
                  savedFlash
                    ? isLight
                      ? "bg-[#248a3d] text-white"
                      : "bg-[#28bd4e] text-[#05230d]"
                    : indigoBtn
                }`}
              >
                {savedFlash ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>{mm ? "Phase 3 သို့ သိမ်းပြီး" : "Saved to Phase 3"}</span>
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    <span>{mm ? "Phase 3 သို့ Snapshot သိမ်း" : "Save to Calibration"}</span>
                  </>
                )}
              </button>
            </div>

            {/* 1X2 color-coded probability bar */}
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-2 font-mono tabular-nums leading-[1.4]">
                <div className={`flex flex-col sm:flex-row sm:items-baseline sm:gap-1.5 ${homeTone}`}>
                  <span className="text-[11px] sm:text-[12px] font-semibold font-sans">{mm ? "အိမ် (H)" : "Home"}</span>
                  <span className="text-[13px] sm:text-[13.5px] font-bold">{result.homeWinPct}%</span>
                </div>
                <div className={`flex flex-col items-center sm:flex-row sm:items-baseline sm:justify-center sm:gap-1.5 ${drawTone}`}>
                  <span className="text-[11px] sm:text-[12px] font-semibold font-sans">{mm ? "သရေ (D)" : "Draw"}</span>
                  <span className="text-[13px] sm:text-[13.5px] font-bold">{result.drawPct}%</span>
                </div>
                <div className={`flex flex-col items-end sm:flex-row sm:items-baseline sm:justify-end sm:gap-1.5 ${awayTone}`}>
                  <span className="text-[11px] sm:text-[12px] font-semibold font-sans">{mm ? "အဝေး (A)" : "Away"}</span>
                  <span className="text-[13px] sm:text-[13.5px] font-bold">{result.awayWinPct}%</span>
                </div>
              </div>
              <div className={`flex h-3 w-full overflow-hidden rounded-full ${barTrack}`}>
                <div
                  className={`transition-all duration-300 ${isLight ? "bg-[#0071e3]" : "bg-[#0a84ff]"}`}
                  style={{ width: `${Math.max(0, result.homeWinPct)}%` }}
                />
                <div
                  className={`transition-all duration-300 ${isLight ? "bg-[#d97706]" : "bg-[#fbbf24]"}`}
                  style={{ width: `${Math.max(0, result.drawPct)}%` }}
                />
                <div
                  className={`transition-all duration-300 ${isLight ? "bg-[#e11d48]" : "bg-[#fb7185]"}`}
                  style={{ width: `${Math.max(0, result.awayWinPct)}%` }}
                />
              </div>
            </div>

            {/* Top 6 Scorelines + Over/Under comparison bars */}
            <div className={`grid grid-cols-1 md:grid-cols-2 gap-5 pt-4 border-t ${hairline}`}>
              <div>
                <div className={`text-[12px] font-semibold mb-2.5 leading-[1.45] ${inkPrimary}`}>
                  {mm ? "ဖြစ်နိုင်ခြေအများဆုံး ရလဒ်များ (Top 6)" : "Most likely scorelines"}
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
                  {result.topScores.map((s, i) => {
                    const tone = scoreTone(s.home, s.away);
                    return (
                      <div key={i} className={`rounded-xl px-3 py-2.5 ${isLight ? "bg-white/80" : "bg-white/[0.06]"}`}>
                        <div className="flex items-baseline justify-between gap-1 font-mono text-[12.5px] tabular-nums">
                          <span className={`font-bold ${tone.text}`}>
                            {s.home}–{s.away}
                          </span>
                          <span className={`text-[11px] font-medium ${inkMuted}`}>{s.pct}%</span>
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
                <div className={`text-[12px] font-semibold mb-2.5 ${inkPrimary}`}>
                  {mm ? "ဂိုးပေါင်း Over / Under ဖြစ်နိုင်ခြေ" : "Over / Under lines"}
                </div>
                <div className="space-y-3">
                  {(
                    [
                      ["O/U 1.5", result.over15Pct, result.under15Pct],
                      ["O/U 2.5", result.over25Pct, result.under25Pct],
                      ["O/U 3.5", result.over35Pct, result.under35Pct],
                    ] as const
                  ).map(([lbl, over, under]) => (
                    <div key={lbl} className="space-y-1">
                      <div className="flex items-center justify-between gap-3 text-[12px] font-mono tabular-nums">
                        <span className={`font-semibold ${inkPrimary}`}>{lbl}</span>
                        <div className="flex items-center gap-3">
                          <span className={`font-semibold ${overTone}`}>O {over}%</span>
                          <span className={`font-semibold ${underTone}`}>U {under}%</span>
                        </div>
                      </div>
                      <div className={`flex h-2 w-full overflow-hidden rounded-full ${barTrack}`}>
                        <div
                          className={`transition-all duration-300 ${isLight ? "bg-[#16a34a]" : "bg-[#30d158]"}`}
                          style={{ width: `${Math.max(0, Math.min(100, over))}%` }}
                        />
                        <div
                          className={`transition-all duration-300 ${isLight ? "bg-[#5856d6]" : "bg-[#818cf8]"}`}
                          style={{ width: `${Math.max(0, Math.min(100, under))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                {contextNote.trim() && (
                  <p className={`mt-3 text-[11.5px] leading-[1.55] ${inkMuted}`}>
                    {mm ? "မှတ်ချက်: " : "Note: "}
                    {contextNote.trim()}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
