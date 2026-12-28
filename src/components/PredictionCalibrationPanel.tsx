import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { evaluatePredictions, makeMatchKey, makePredictionId, normalizeTriplet, type EvaluatedPrediction, type ModelVersion } from "../../lib/prediction-eval";
import { listPredictionSnapshots, recordActualResult, savePredictionSnapshot } from "../../lib/prediction-store";
import SelectField from "./SelectField";

type Props = { isLight: boolean; defaultHome?: string; defaultAway?: string; };

export default function PredictionCalibrationPanel({ isLight, defaultHome = "", defaultAway = "" }: Props) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<EvaluatedPrediction[]>(() => listPredictionSnapshots());
  const [home, setHome] = useState(defaultHome);
  const [away, setAway] = useState(defaultAway);
  const [league, setLeague] = useState("");
  const [modelVersion, setModelVersion] = useState<ModelVersion>("v2-poisson-manual");
  const [homePct, setHomePct] = useState("40");
  const [drawPct, setDrawPct] = useState("30");
  const [awayPct, setAwayPct] = useState("30");
  const [scoreHome, setScoreHome] = useState("0");
  const [scoreAway, setScoreAway] = useState("0");
  const [selectedId, setSelectedId] = useState<string>("");

  const summary = useMemo(() => evaluatePredictions(rows), [rows]);
  const muted = isLight ? "text-slate-500" : "text-slate-400";
  const text = isLight ? "text-slate-900" : "text-slate-100";
  const label = `block text-[11px] mb-1 ${muted}`;
  const field = `h-10 w-full rounded-lg px-3 text-[13px] outline-none transition ${isLight ? "bg-slate-100 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:ring-1 focus:ring-slate-300" : "bg-white/[0.06] text-slate-100 placeholder:text-slate-500 focus:bg-white/[0.09] focus:ring-1 focus:ring-white/15"}`;
  const modelOptions = [
    { value: "v1-market-implied", label: "v1-market-implied" },
    { value: "v2-poisson-manual", label: "v2-poisson-manual" },
  ];
  const snapshotOptions = [
    { value: "", label: "Select saved snapshot..." },
    ...rows.slice(0, 30).map((r) => ({
      value: r.id,
      label: `${new Date(r.createdAt).toLocaleDateString()} · ${r.homeTeam} vs ${r.awayTeam} (${r.modelVersion})${r.actual ? " ✅" : ""}`,
    })),
  ];
  const btn = `inline-flex h-10 items-center justify-center rounded-lg px-4 text-[13px] font-medium transition ${isLight ? "bg-[#111113] text-white hover:bg-black" : "bg-white text-black hover:bg-slate-100"}`;
  const btn2 = `inline-flex h-10 w-full items-center justify-center rounded-lg px-4 text-[13px] font-medium transition ${isLight ? "bg-slate-100 text-slate-800 hover:bg-slate-200" : "bg-white/[0.08] text-slate-100 hover:bg-white/[0.12]"}`;

  const refresh = () => setRows(listPredictionSnapshots());

  const saveSnapshot = () => {
    const h = home.trim();
    const a = away.trim();
    if (!h || !a) return;
    const probs = normalizeTriplet({ home: Number(homePct) || 0, draw: Number(drawPct) || 0, away: Number(awayPct) || 0 });
    savePredictionSnapshot({
      id: makePredictionId(),
      createdAt: Date.now(),
      kickoffAt: null,
      matchKey: makeMatchKey(league, h, a, Date.now()),
      league: league.trim() || undefined,
      homeTeam: h,
      awayTeam: a,
      modelVersion,
      source: modelVersion.includes("market") ? "market" : "poisson",
      probs,
      notes: "manual snapshot",
    });
    refresh();
  };

  const saveResult = () => {
    if (!selectedId) return;
    recordActualResult(selectedId, { homeGoals: Number(scoreHome) || 0, awayGoals: Number(scoreAway) || 0, recordedAt: Date.now() });
    refresh();
  };

  return (
    <div className="liquid-glass-card rounded-2xl px-4 py-3.5">
      <button type="button" onClick={() => setOpen(v => !v)} className="w-full flex items-center justify-between gap-3 text-left">
        <div className="min-w-0">
          <div className={`text-[13.5px] font-semibold leading-[1.45] ${text}`}>Phase 3 · Calibration <span className={`font-normal ${muted}`}>(အမှန်စစ်)</span></div>
          <div className={`mt-0.5 text-[12px] leading-[1.6] ${muted}`}>Prediction snapshot သိမ်းပြီး actual result နဲ့ တိုင်းကြည့်ရန်</div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className={`text-[11.5px] font-mono tabular-nums ${muted}`}>{summary.count}/{rows.length} scored</span>
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? "rotate-180" : ""} ${muted}`} />
        </div>
      </button>

      {!open ? (
        <div className={`mt-2 text-[12px] font-mono tabular-nums leading-[1.5] ${muted}`}>Brier {summary.brierAvg ?? "—"} · LogLoss {summary.logLossAvg ?? "—"} {summary.count === 0 ? "(result မထည့်ရသေး)" : ""}</div>
      ) : (
        <div className="mt-3 space-y-3">
          <p className={`text-[12px] ${muted}`}>အသုံးပြုပုံ: (1) Kickoff မတိုင်ခင် 1X2 % ကို Save snapshot (2) ပွဲပြီးရင် actual score ထည့် Save result (3) Brier / LogLoss နည်းလေလေ ပိုကောင်းလေလေ။</p>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className={`text-[12px] font-medium ${text}`}>Snapshot (pre-kickoff)</div>
              <div><label className={label}>League (optional)</label><input className={field} value={league} onChange={(e)=>setLeague(e.target.value)} placeholder="League" /></div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div><label className={label}>Home team</label><input className={field} value={home} onChange={(e)=>setHome(e.target.value)} placeholder="Home team" /></div>
                <div><label className={label}>Away team</label><input className={field} value={away} onChange={(e)=>setAway(e.target.value)} placeholder="Away team" /></div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div><label className={label}>Home %</label><input className={field} value={homePct} onChange={(e)=>setHomePct(e.target.value)} /></div>
                <div><label className={label}>Draw %</label><input className={field} value={drawPct} onChange={(e)=>setDrawPct(e.target.value)} /></div>
                <div><label className={label}>Away %</label><input className={field} value={awayPct} onChange={(e)=>setAwayPct(e.target.value)} /></div>
                <div>
                  <span className={label}>Model</span>
                  <SelectField value={modelVersion} options={modelOptions} onChange={(v)=>setModelVersion(v as ModelVersion)} isLight={isLight} />
                </div>
              </div>
              <button type="button" onClick={saveSnapshot} className={btn}>Save snapshot</button>
            </div>

            <div className="space-y-2">
              <div className={`text-[12px] font-medium ${text}`}>Actual result</div>
              <div>
                <span className={label}>Saved snapshot</span>
                <SelectField value={selectedId} options={snapshotOptions} onChange={setSelectedId} isLight={isLight} placeholder="Select saved snapshot..." />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 items-end">
                <div><label className={label}>Home goals</label><input className={field} value={scoreHome} onChange={(e)=>setScoreHome(e.target.value)} /></div>
                <div><label className={label}>Away goals</label><input className={field} value={scoreAway} onChange={(e)=>setScoreAway(e.target.value)} /></div>
                <button type="button" onClick={saveResult} className={btn2}>Save result</button>
              </div>

              <div className={`pt-2 border-t ${isLight ? "border-slate-200" : "border-white/[0.08]"}`}>
                <div className={label}>Metrics</div>
                <div className={`text-[12px] tabular-nums ${isLight ? "text-slate-700" : "text-slate-200"}`}>Brier avg: {summary.brierAvg ?? "—"} <span className={muted}>(lower better)</span> · LogLoss avg: {summary.logLossAvg ?? "—"} <span className={muted}>(lower better)</span></div>
                <div className="mt-2 space-y-1">
                  {Object.entries(summary.byModel).map(([k,v]) => (
                    <div key={k} className={`text-[12px] tabular-nums ${isLight ? "text-slate-700" : "text-slate-200"}`}>{k}: n={v.count} · Brier {v.brierAvg} · LogLoss {v.logLossAvg}</div>
                  ))}
                  {Object.keys(summary.byModel).length === 0 && <div className={`text-[12px] ${muted}`}>No scored predictions yet.</div>}
                </div>
              </div>
            </div>
          </div>

          <div className={`pt-2 border-t ${isLight ? "border-slate-200" : "border-white/[0.08]"}`}>
            <div className={label}>Calibration bins (Home win probability)</div>
            <div className="mt-2 grid grid-cols-2 sm:grid-cols-5 gap-x-3 gap-y-2">
              {summary.homeWinBins.filter(b => b.count > 0 || b.binStart === 0 || b.binStart === 0.5).map((b, i) => (
                <div key={i} className={`text-[11px] ${isLight ? "text-slate-700" : "text-slate-200"}`}>
                  <div className={`font-medium ${text}`}>{Math.round(b.binStart*100)}-{Math.round(b.binEnd*100)}%</div>
                  <div className={muted}>n={b.count}</div>
                  <div>pred {Math.round(b.avgPredicted*100)}%</div>
                  <div>actual {Math.round(b.avgActual*100)}%</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
