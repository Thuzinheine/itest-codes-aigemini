import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { predictFromManual, formatPredictionLine } from "../../lib/prediction-stats";
import { PREDICTION_SOURCES, type PredictionSourceId } from "../../lib/prediction-sources";
import SelectField from "./SelectField";

type Props = {
  isLight: boolean;
  defaultHome?: string;
  defaultAway?: string;
};

const num = (v: string, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

export default function PredictionPanel({ isLight, defaultHome = "", defaultAway = "" }: Props) {
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState<PredictionSourceId>("manual");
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
  const [contextNote, setContextNote] = useState("");

  const result = useMemo(() => {
    const hp = Math.max(1, num(homePlayed, 1));
    const ap = Math.max(1, num(awayPlayed, 1));
    const base = predictFromManual({
      homeName: homeName || "Home",
      awayName: awayName || "Away",
      homePlayed: hp,
      homeGoalsFor: num(homeGF),
      homeGoalsAgainst: num(homeGA),
      awayPlayed: ap,
      awayGoalsFor: num(awayGF),
      awayGoalsAgainst: num(awayGA),
      leagueAvgGoals: Math.max(0.2, num(leagueAvg, 1.35)),
    });
    const hAdj = num(homeAdj, 0);
    const aAdj = num(awayAdj, 0);
    if (hAdj === 0 && aAdj === 0) return base;
    const scaleH = Math.max(0.5, 1 + hAdj / 100);
    const scaleA = Math.max(0.5, 1 + aAdj / 100);
    return predictFromManual({
      homeName: homeName || "Home",
      awayName: awayName || "Away",
      homePlayed: hp,
      homeGoalsFor: num(homeGF) * scaleH,
      homeGoalsAgainst: num(homeGA),
      awayPlayed: ap,
      awayGoalsFor: num(awayGF) * scaleA,
      awayGoalsAgainst: num(awayGA),
      leagueAvgGoals: Math.max(0.2, num(leagueAvg, 1.35)),
    });
  }, [homeName, awayName, homePlayed, homeGF, homeGA, awayPlayed, awayGF, awayGA, leagueAvg, homeAdj, awayAdj]);

  const muted = isLight ? "text-slate-500" : "text-slate-400";
  const text = isLight ? "text-slate-900" : "text-slate-100";
  const label = `block text-[11px] mb-1 ${muted}`;
  const field = `h-10 w-full rounded-lg px-3 text-[13px] outline-none transition ${isLight ? "bg-slate-100 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:ring-1 focus:ring-slate-300" : "bg-white/[0.06] text-slate-100 placeholder:text-slate-500 focus:bg-white/[0.09] focus:ring-1 focus:ring-white/15"}`;
  const selectOptions = PREDICTION_SOURCES.map((s) => ({ value: s.id, label: s.label }));

  return (
    <div className="liquid-glass-card rounded-2xl px-4 py-3.5">
      <button type="button" onClick={() => setOpen((v) => !v)} className="w-full flex items-center justify-between gap-3 text-left">
        <div className="min-w-0">
          <div className={`text-[13.5px] font-semibold leading-[1.45] ${text}`}>Phase 2 · Stats Prediction <span className={`font-normal ${muted}`}>(Poisson)</span></div>
          <div className={`mt-0.5 text-[12px] leading-[1.6] ${muted}`}>အသင်း stats ထည့်ပြီး 1X2 / xG / Over-Under ခန့်မှန်းကြည့်ရန်</div>
        </div>
        <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${open ? "rotate-180" : ""} ${muted}`} />
      </button>

      {!open ? (
        <div className={`mt-2 text-[12px] font-mono tabular-nums leading-[1.5] ${muted}`}>
          xG {result.homeExpectedGoals}-{result.awayExpectedGoals} · 1X2 {result.homeWinPct}/{result.drawPct}/{result.awayWinPct}% · O/U2.5 {result.over25Pct}/{result.under25Pct}%
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <div className="flex items-end justify-between gap-3 flex-wrap">
            <p className={`text-[12px] ${muted}`}>Manual stats ဖြင့် တွက်ချက်မှု (market % မဟုတ်)</p>
            <div className="block min-w-[180px]">
              <span className={label}>Source</span>
              <SelectField value={source} options={selectOptions} onChange={(v) => setSource(v as PredictionSourceId)} isLight={isLight} />
            </div>
          </div>

          {source !== "manual" && (
            <div className={`text-[12px] ${muted}`}>{PREDICTION_SOURCES.find((s) => s.id === source)?.note} (API fetch UI နောက်အဆင့်)</div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-2">
              <div><label className={label}>Home team</label><input className={field} value={homeName} onChange={(e) => setHomeName(e.target.value)} placeholder="Home team" /></div>
              <div className="grid grid-cols-3 gap-2">
                <div><label className={label}>Played</label><input className={field} value={homePlayed} onChange={(e) => setHomePlayed(e.target.value)} /></div>
                <div><label className={label}>GF</label><input className={field} value={homeGF} onChange={(e) => setHomeGF(e.target.value)} /></div>
                <div><label className={label}>GA</label><input className={field} value={homeGA} onChange={(e) => setHomeGA(e.target.value)} /></div>
              </div>
            </div>
            <div className="space-y-2">
              <div><label className={label}>Away team</label><input className={field} value={awayName} onChange={(e) => setAwayName(e.target.value)} placeholder="Away team" /></div>
              <div className="grid grid-cols-3 gap-2">
                <div><label className={label}>Played</label><input className={field} value={awayPlayed} onChange={(e) => setAwayPlayed(e.target.value)} /></div>
                <div><label className={label}>GF</label><input className={field} value={awayGF} onChange={(e) => setAwayGF(e.target.value)} /></div>
                <div><label className={label}>GA</label><input className={field} value={awayGA} onChange={(e) => setAwayGA(e.target.value)} /></div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <div><label className={label}>League avg goals/team</label><input className={field} value={leagueAvg} onChange={(e) => setLeagueAvg(e.target.value)} /></div>
            <div><label className={label}>Home adj % (lineup/injury)</label><input className={field} value={homeAdj} onChange={(e) => setHomeAdj(e.target.value)} placeholder="0" /></div>
            <div><label className={label}>Away adj % (lineup/injury)</label><input className={field} value={awayAdj} onChange={(e) => setAwayAdj(e.target.value)} placeholder="0" /></div>
            <div><label className={label}>Context note</label><input className={field} value={contextNote} onChange={(e) => setContextNote(e.target.value)} placeholder="injury / lineup / news" /></div>
          </div>

          <div className={`grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-2 pt-2 border-t ${isLight ? "border-slate-200" : "border-white/[0.08]"}`}>
            <div><div className={label}>xG (est)</div><div className={`text-[15px] font-semibold tabular-nums ${text}`}>{result.homeExpectedGoals} - {result.awayExpectedGoals}</div></div>
            <div><div className={label}>1X2 %</div><div className={`text-[15px] font-semibold tabular-nums ${text}`}>{result.homeWinPct} / {result.drawPct} / {result.awayWinPct}</div></div>
            <div><div className={label}>O/U 2.5 %</div><div className={`text-[15px] font-semibold tabular-nums ${text}`}>{result.over25Pct} / {result.under25Pct}</div></div>
          </div>

          {contextNote.trim() && <div className={`text-[12px] ${muted}`}>Note: {contextNote.trim()}</div>}

          <div className={`grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t ${isLight ? "border-slate-200" : "border-white/[0.08]"}`}>
            <div>
              <div className={label}>Top scorelines</div>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                {result.topScores.map((s, i) => (
                  <span key={i} className={`text-[12px] tabular-nums ${isLight ? "text-slate-700" : "text-slate-200"}`}>{s.home}-{s.away} <span className={muted}>{s.pct}%</span></span>
                ))}
              </div>
            </div>
            <div>
              <div className={label}>More lines</div>
              <div className={`mt-1 text-[12px] tabular-nums ${isLight ? "text-slate-700" : "text-slate-200"}`}>O/U 1.5: {result.over15Pct}/{result.under15Pct}% · O/U 3.5: {result.over35Pct}/{result.under35Pct}%</div>
              <div className={`mt-1 text-[11px] ${muted}`}>{formatPredictionLine(result)}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
