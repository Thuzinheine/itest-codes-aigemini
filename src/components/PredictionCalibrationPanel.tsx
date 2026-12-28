import { useEffect, useMemo, useState } from "react";
import { BarChart3, Check, ChevronDown, Download, Plus, Trash2 } from "lucide-react";
import {
  evaluatePredictions,
  makeMatchKey,
  makePredictionId,
  normalizeTriplet,
  type EvaluatedPrediction,
  type ModelVersion,
} from "../../lib/prediction-eval";
import {
  clearPredictionSnapshots,
  deletePredictionSnapshot,
  exportPredictionSnapshots,
  listPredictionSnapshots,
  recordActualResult,
  savePredictionSnapshot,
} from "../../lib/prediction-store";
import SelectField from "./SelectField";

type Props = {
  isLight: boolean;
  language?: "mm" | "en";
  defaultHome?: string;
  defaultAway?: string;
  defaultLeague?: string;
  refreshKey?: number;
  embedded?: boolean;
};

const clampGoal = (raw: string): number => {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(30, Math.floor(n)));
};

export default function PredictionCalibrationPanel({
  isLight,
  language = "mm",
  defaultHome = "",
  defaultAway = "",
  defaultLeague = "",
  refreshKey = 0,
  embedded = false,
}: Props) {
  const mm = language === "mm";
  const [open, setOpen] = useState(embedded);
  const [rows, setRows] = useState<EvaluatedPrediction[]>(() => listPredictionSnapshots());
  const [home, setHome] = useState(defaultHome);
  const [away, setAway] = useState(defaultAway);
  const [league, setLeague] = useState(defaultLeague);
  const [modelVersion, setModelVersion] = useState<ModelVersion>("v2-poisson-manual");
  const [homePct, setHomePct] = useState("40");
  const [drawPct, setDrawPct] = useState("30");
  const [awayPct, setAwayPct] = useState("30");
  const [draftScores, setDraftScores] = useState<Record<string, { h: string; a: string }>>({});
  const [confirmClear, setConfirmClear] = useState(false);
  const [showManualForm, setShowManualForm] = useState(false);

  const refresh = () => setRows(listPredictionSnapshots());

  // Sync live when Phase 2 saves a snapshot
  useEffect(() => {
    setRows(listPredictionSnapshots());
  }, [refreshKey]);

  const summary = useMemo(() => evaluatePredictions(rows), [rows]);

  const modelOptions = [
    { value: "v1-market-implied", label: "v1-market-implied" },
    { value: "v2-poisson-manual", label: "v2-poisson-manual" },
  ];

  const saveSnapshot = () => {
    const h = home.trim();
    const a = away.trim();
    if (!h || !a) return;
    const probs = normalizeTriplet({
      home: Number(homePct) || 0,
      draw: Number(drawPct) || 0,
      away: Number(awayPct) || 0,
    });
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
    setShowManualForm(false);
    refresh();
  };

  const handleSaveScore = (row: EvaluatedPrediction) => {
    const draft = draftScores[row.id] ?? {
      h: String(row.actual?.homeGoals ?? 0),
      a: String(row.actual?.awayGoals ?? 0),
    };
    recordActualResult(row.id, {
      homeGoals: clampGoal(draft.h),
      awayGoals: clampGoal(draft.a),
      recordedAt: Date.now(),
    });
    refresh();
  };

  const handleDeleteRow = (id: string) => {
    setRows(deletePredictionSnapshot(id));
  };

  const handleExport = () => {
    const json = exportPredictionSnapshots();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `prediction-calibration-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleClearAll = () => {
    clearPredictionSnapshots();
    setConfirmClear(false);
    refresh();
  };

  // Unified Apple Liquid Glass + semantic calibration colors
  const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const inkSecondary = isLight ? "text-[#48484a]" : "text-[#c7c7cc]";
  const inkMuted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const hairline = isLight ? "border-black/[0.06]" : "border-white/[0.07]";
  const divideLine = isLight ? "divide-black/[0.055]" : "divide-white/[0.065]";
  const softTile = isLight ? "bg-black/[0.03]" : "bg-white/[0.04]";
  const tonalPill = isLight
    ? "bg-black/[0.05] text-[#1c1c1e] hover:bg-black/[0.09]"
    : "bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.14]";
  const greenIconBox = isLight
    ? "bg-[#248a3d]/[0.11] text-[#1f7a35]"
    : "bg-[#30d158]/[0.16] text-[#5ce07f]";
  const greenBtn = isLight
    ? "bg-[#248a3d] text-white hover:bg-[#1e7433] shadow-[0_2px_10px_rgba(36,138,61,0.28)]"
    : "bg-[#28bd4e] text-[#05230d] hover:bg-[#38cf5f] shadow-[0_2px_12px_rgba(48,209,88,0.32)]";

  const labelCls = `block text-[11.5px] font-medium leading-[1.45] mb-1.5 ${inkMuted}`;
  const fieldCls = `h-10 w-full rounded-2xl px-3.5 text-[13px] leading-[1.45] outline-none transition border focus-visible:ring-2 focus-visible:ring-[#30d158]/40 ${
    isLight
      ? "bg-white/80 border-black/[0.06] text-[#111113] placeholder:text-[#6e6e73] focus:bg-white focus:border-[#248a3d]/40"
      : "bg-white/[0.07] border-white/[0.06] text-[#f5f5f7] placeholder:text-[#8e8e93] focus:bg-white/[0.1] focus:border-[#30d158]/50"
  }`;

  const qualityStyle = (level: "good" | "warn" | "bad" | "neutral") => {
    if (level === "good") {
      return {
        bg: isLight ? "bg-[#248a3d]/[0.07]" : "bg-[#30d158]/[0.1]",
        text: isLight ? "text-[#15803d]" : "text-[#4ade80]",
      };
    }
    if (level === "warn") {
      return {
        bg: isLight ? "bg-[#d97706]/[0.07]" : "bg-[#fbbf24]/[0.1]",
        text: isLight ? "text-[#b45309]" : "text-[#fbbf24]",
      };
    }
    if (level === "bad") {
      return {
        bg: isLight ? "bg-[#e11d48]/[0.07]" : "bg-[#fb7185]/[0.1]",
        text: isLight ? "text-[#be123c]" : "text-[#fb7185]",
      };
    }
    return { bg: softTile, text: inkPrimary };
  };

  const brierLevel: "good" | "warn" | "bad" | "neutral" =
    summary.brierAvg == null ? "neutral" : summary.brierAvg < 0.222 ? "good" : summary.brierAvg <= 0.26 ? "warn" : "bad";
  const logLossLevel: "good" | "warn" | "bad" | "neutral" =
    summary.logLossAvg == null ? "neutral" : summary.logLossAvg < 1.099 ? "good" : summary.logLossAvg <= 1.2 ? "warn" : "bad";
  const hitLevel: "good" | "warn" | "bad" | "neutral" =
    summary.hitRatePct == null ? "neutral" : summary.hitRatePct >= 50 ? "good" : summary.hitRatePct >= 35 ? "warn" : "bad";

  const brierQ = qualityStyle(brierLevel);
  const logLossQ = qualityStyle(logLossLevel);
  const hitQ = qualityStyle(hitLevel);

  const modelTone = (model: string) =>
    model.includes("market")
      ? isLight ? "text-[#0066cc]" : "text-[#64a8ff]"
      : isLight ? "text-[#4338ca]" : "text-[#a5a3ff]";

  const homeTone = isLight ? "text-[#0066cc]" : "text-[#64a8ff]";
  const drawTone = isLight ? "text-[#b45309]" : "text-[#fbbf24]";
  const awayTone = isLight ? "text-[#be123c]" : "text-[#fb7185]";
  const barTrack = isLight ? "bg-black/[0.07]" : "bg-white/[0.09]";

  const activeBins = summary.homeWinBins.filter((b) => b.count > 0);
  const displayBins = activeBins.length > 0 ? activeBins : summary.homeWinBins.slice(0, 5);

  return (
    <section className="liquid-glass-card rounded-2xl px-4 py-4 sm:px-5">
      {embedded ? (
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className={`flex flex-wrap items-center gap-2 text-[15px] font-bold tracking-[-0.01em] leading-[1.45] ${inkPrimary}`}>
              <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${greenIconBox}`}>
                <BarChart3 className="h-3.5 w-3.5" strokeWidth={2.3} />
              </span>
              <span>{mm ? "Phase 3 · Calibration" : "Phase 3 · Calibration"}</span>
              <span className={`text-[12px] font-semibold ${isLight ? "text-[#1d6f31]" : "text-[#5ce07f]"}`}>
                {mm ? "အမှန်စစ်" : "Accuracy tracker"}
              </span>
            </div>
            <p className={`mt-1 text-[12px] leading-[1.6] ${inkMuted}`}>
              {mm
                ? "Kickoff မတိုင်ခင် Snapshot သိမ်းပြီး ပွဲပြီးရလဒ်နဲ့ Brier / LogLoss တိုင်းတာပါ"
                : "Save pre-kickoff snapshots and score them against full-time results"}
            </p>
          </div>
          <span className={`text-[12px] font-mono font-semibold tabular-nums shrink-0 ${isLight ? "text-[#1d6f31]" : "text-[#5ce07f]"}`}>
            {summary.count}/{rows.length} {mm ? "စစ်ပြီး" : "scored"}
          </span>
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
              <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${greenIconBox}`}>
                <BarChart3 className="h-3.5 w-3.5" strokeWidth={2.3} />
              </span>
              <span>{mm ? "Phase 3 · Calibration" : "Phase 3 · Calibration"}</span>
              <span className={`text-[12px] font-semibold ${isLight ? "text-[#1d6f31]" : "text-[#5ce07f]"}`}>
                {mm ? "အမှန်စစ်" : "Accuracy tracker"}
              </span>
            </div>
            <p className={`mt-1 text-[12px] leading-[1.6] ${inkMuted}`}>
              {mm
                ? "Kickoff မတိုင်ခင် Snapshot သိမ်းပြီး ပွဲပြီးရလဒ်နဲ့ Brier / LogLoss တိုင်းတာပါ"
                : "Save pre-kickoff snapshots and score them against full-time results"}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className={`text-[11.5px] font-mono font-semibold tabular-nums ${isLight ? "text-[#1d6f31]" : "text-[#5ce07f]"}`}>
              {summary.count}/{rows.length} {mm ? "စစ်ပြီး" : "scored"}
            </span>
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${open ? "rotate-180" : ""} ${inkMuted}`}
            />
          </div>
        </button>
      )}

      {!embedded && !open ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] font-mono tabular-nums leading-[1.5]">
          <span className={brierQ.text}>Brier {summary.brierAvg ?? "—"}</span>
          <span aria-hidden="true" className={inkMuted}>·</span>
          <span className={logLossQ.text}>LogLoss {summary.logLossAvg ?? "—"}</span>
          <span aria-hidden="true" className={inkMuted}>·</span>
          <span className={hitQ.text}>Hit {summary.hitRatePct != null ? `${summary.hitRatePct}%` : "—"}</span>
          {summary.count === 0 && (
            <span className={`font-sans text-[11.5px] ${inkMuted}`}>
              {mm ? "(ရလဒ် မထည့်ရသေး)" : "(no results yet)"}
            </span>
          )}
        </div>
      ) : (
        <div className={`mt-4 pt-4 border-t space-y-4 ${hairline}`}>
          {/* Color-coded KPI summary tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className={`rounded-2xl p-3.5 ${isLight ? "bg-[#0071e3]/[0.06]" : "bg-[#0a84ff]/[0.1]"}`}>
              <div className={`text-[11.5px] font-medium leading-[1.45] ${inkMuted}`}>{mm ? "စစ်ပြီး / စုစုပေါင်း" : "Scored / Total"}</div>
              <div className={`mt-1.5 font-mono text-xl font-bold tabular-nums leading-none ${isLight ? "text-[#005bb5]" : "text-[#64a8ff]"}`}>
                {summary.count}
                <span className={`font-normal text-sm ${inkMuted}`}>/{rows.length}</span>
              </div>
              <div className={`mt-1.5 text-[11px] leading-[1.45] ${inkMuted}`}>{mm ? "သိမ်းပြီးသား ပွဲစဉ်" : "Saved snapshots"}</div>
            </div>

            <div className={`rounded-2xl p-3.5 ${brierQ.bg}`}>
              <div className={`text-[11.5px] font-medium leading-[1.45] ${inkMuted}`}>Brier Score</div>
              <div className={`mt-1.5 font-mono text-xl font-bold tabular-nums leading-none ${brierQ.text}`}>
                {summary.brierAvg ?? "—"}
              </div>
              <div className={`mt-1.5 text-[11px] leading-[1.45] ${inkMuted}`}>{mm ? "နည်းလေ ပိုကောင်း (<0.222)" : "Lower better (<0.222)"}</div>
            </div>

            <div className={`rounded-2xl p-3.5 ${logLossQ.bg}`}>
              <div className={`text-[11.5px] font-medium leading-[1.45] ${inkMuted}`}>Log Loss</div>
              <div className={`mt-1.5 font-mono text-xl font-bold tabular-nums leading-none ${logLossQ.text}`}>
                {summary.logLossAvg ?? "—"}
              </div>
              <div className={`mt-1.5 text-[11px] leading-[1.45] ${inkMuted}`}>{mm ? "နည်းလေ ပိုကောင်း (<1.099)" : "Lower better (<1.099)"}</div>
            </div>

            <div className={`rounded-2xl p-3.5 ${hitQ.bg}`}>
              <div className={`text-[11.5px] font-medium leading-[1.45] ${inkMuted}`}>{mm ? "Top-1 မှန်နှုန်း" : "Hit Rate"}</div>
              <div className={`mt-1.5 font-mono text-xl font-bold tabular-nums leading-none ${hitQ.text}`}>
                {summary.hitRatePct != null ? `${summary.hitRatePct}%` : "—"}
              </div>
              <div className={`mt-1.5 text-[11px] leading-[1.45] ${inkMuted}`}>{mm ? "များလေ ပိုကောင်း" : "Higher better"}</div>
            </div>
          </div>

          {/* Action toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => setShowManualForm((v) => !v)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[12px] font-semibold transition active:scale-[0.98] ${
                showManualForm ? tonalPill : greenBtn
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{mm ? "Manual Snapshot ထည့်ရန်" : "Add manual snapshot"}</span>
            </button>

            <div className="flex items-center gap-2">
              {rows.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleExport}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold transition ${
                      isLight
                        ? "bg-[#0071e3]/[0.09] text-[#005bb5] hover:bg-[#0071e3]/[0.15]"
                        : "bg-[#0a84ff]/[0.15] text-[#64a8ff] hover:bg-[#0a84ff]/[0.23]"
                    }`}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>JSON</span>
                  </button>
                  {confirmClear ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleClearAll}
                        className="inline-flex h-9 items-center rounded-full bg-[#DC2626] px-3.5 text-[12px] font-semibold text-white transition hover:bg-red-700"
                      >
                        {mm ? "အားလုံး ဖျက်မည်" : "Confirm clear"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className={`h-9 rounded-full px-3 text-[12px] font-semibold ${inkMuted}`}
                      >
                        {mm ? "မဖျက်တော့" : "Cancel"}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold transition ${
                        isLight
                          ? "bg-[#e11d48]/[0.08] text-[#be123c] hover:bg-[#e11d48]/[0.14]"
                          : "bg-[#fb7185]/[0.14] text-[#fb7185] hover:bg-[#fb7185]/[0.22]"
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{mm ? "ရှင်းရန်" : "Clear"}</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Optional manual snapshot form */}
          {showManualForm && (
            <div className={`rounded-2xl p-4 space-y-3 ${isLight ? "bg-[#248a3d]/[0.05]" : "bg-[#30d158]/[0.08]"}`}>
              <p className={`text-[12.5px] font-semibold ${isLight ? "text-[#1d6f31]" : "text-[#5ce07f]"}`}>
                {mm ? "Pre-kickoff Snapshot အသစ် ထည့်ရန်" : "New pre-kickoff snapshot"}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className={labelCls}>{mm ? "လိဂ် (Optional)" : "League (optional)"}</label>
                  <input className={fieldCls} value={league} onChange={(e) => setLeague(e.target.value)} placeholder="EPL" />
                </div>
                <div>
                  <label className={labelCls}>{mm ? "အိမ်ကွင်း" : "Home team"}</label>
                  <input className={fieldCls} value={home} onChange={(e) => setHome(e.target.value)} placeholder="Arsenal" />
                </div>
                <div>
                  <label className={labelCls}>{mm ? "အဝေးကွင်း" : "Away team"}</label>
                  <input className={fieldCls} value={away} onChange={(e) => setAway(e.target.value)} placeholder="Chelsea" />
                </div>
              </div>
              <div className="grid grid-cols-3 lg:grid-cols-4 gap-2.5 items-end">
                <div className="min-w-0">
                  <label className={`block text-[11.5px] font-semibold leading-[1.45] mb-1.5 ${homeTone}`}>Home %</label>
                  <input inputMode="decimal" className={`${fieldCls} font-mono tabular-nums`} value={homePct} onChange={(e) => setHomePct(e.target.value)} />
                </div>
                <div className="min-w-0">
                  <label className={`block text-[11.5px] font-semibold leading-[1.45] mb-1.5 ${drawTone}`}>Draw %</label>
                  <input inputMode="decimal" className={`${fieldCls} font-mono tabular-nums`} value={drawPct} onChange={(e) => setDrawPct(e.target.value)} />
                </div>
                <div className="min-w-0">
                  <label className={`block text-[11.5px] font-semibold leading-[1.45] mb-1.5 ${awayTone}`}>Away %</label>
                  <input inputMode="decimal" className={`${fieldCls} font-mono tabular-nums`} value={awayPct} onChange={(e) => setAwayPct(e.target.value)} />
                </div>
                <div className="col-span-3 lg:col-span-1 min-w-0">
                  <span className={labelCls}>Model</span>
                  <SelectField value={modelVersion} options={modelOptions} onChange={(v) => setModelVersion(v as ModelVersion)} isLight={isLight} />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowManualForm(false)} className={`h-9 rounded-full px-4 text-[12px] font-semibold ${tonalPill}`}>
                  {mm ? "ပိတ်မည်" : "Cancel"}
                </button>
                <button
                  type="button"
                  onClick={saveSnapshot}
                  disabled={!home.trim() || !away.trim()}
                  className={`h-9 rounded-full px-5 text-[12px] font-semibold disabled:opacity-40 ${greenBtn}`}
                >
                  {mm ? "Snapshot သိမ်းမည်" : "Save snapshot"}
                </button>
              </div>
            </div>
          )}

          {/* Model breakdown + Calibration bars (Indigo predicted vs Green actual) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className={`rounded-2xl p-4 space-y-2.5 ${softTile}`}>
              <div className={`text-[12px] font-semibold leading-[1.45] ${inkPrimary}`}>
                {mm ? "Model အလိုက် နှိုင်းယှဉ်ချက်" : "Model comparison"}
              </div>
              {Object.keys(summary.byModel).length === 0 ? (
                <p className={`text-[12px] leading-[1.6] ${inkMuted}`}>
                  {mm ? "ရလဒ်ထည့်ပြီးသား Snapshot မရှိသေးပါ။" : "No scored predictions yet."}
                </p>
              ) : (
                <div className={`divide-y ${divideLine}`}>
                  {Object.entries(summary.byModel).map(([model, m]) => (
                    <div key={model} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[12px] font-mono tabular-nums">
                      <span className={`font-semibold ${modelTone(model)}`}>{model}</span>
                      <div className={`flex items-center gap-3 ${inkSecondary}`}>
                        <span>n={m.count}</span>
                        <span className={m.brierAvg < 0.222 ? (isLight ? "text-[#15803d]" : "text-[#4ade80]") : m.brierAvg <= 0.26 ? (isLight ? "text-[#b45309]" : "text-[#fbbf24]") : (isLight ? "text-[#be123c]" : "text-[#fb7185]")}>
                          B {m.brierAvg}
                        </span>
                        <span>L {m.logLossAvg}</span>
                        <span className={`font-bold ${m.hitRatePct >= 50 ? (isLight ? "text-[#15803d]" : "text-[#4ade80]") : inkPrimary}`}>
                          {m.hitRatePct}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={`rounded-2xl p-4 space-y-3 ${softTile}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`text-[12px] font-semibold leading-[1.45] ${inkPrimary}`}>
                  {mm ? "Calibration Bins (Home Win %)" : "Calibration bins (Home Win %)"}
                </span>
                <div className="flex items-center gap-3 text-[11px] font-semibold">
                  <span className={isLight ? "text-[#4338ca]" : "text-[#a5a3ff]"}>{mm ? "ခန့်မှန်း" : "Predicted"}</span>
                  <span className={isLight ? "text-[#15803d]" : "text-[#4ade80]"}>{mm ? "အမှန်" : "Actual"}</span>
                </div>
              </div>
              <div className="space-y-2.5">
                {displayBins.map((b, i) => (
                  <div key={i} className="grid grid-cols-[54px_1fr_auto] sm:grid-cols-[62px_1fr_auto] items-center gap-2 sm:gap-2.5 text-[11px] sm:text-[11.5px] font-mono tabular-nums">
                    <span className={inkMuted}>
                      {Math.round(b.binStart * 100)}–{Math.round(b.binEnd * 100)}%
                    </span>
                    <div className="min-w-0 space-y-1">
                      <div className={`h-1.5 w-full rounded-full overflow-hidden ${barTrack}`}>
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${isLight ? "bg-[#5856d6]" : "bg-[#818cf8]"}`}
                          style={{ width: `${Math.round(b.avgPredicted * 100)}%` }}
                        />
                      </div>
                      <div className={`h-1.5 w-full rounded-full overflow-hidden ${barTrack}`}>
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${isLight ? "bg-[#16a34a]" : "bg-[#30d158]"}`}
                          style={{ width: `${Math.round(b.avgActual * 100)}%` }}
                        />
                      </div>
                    </div>
                    <span className={`whitespace-nowrap text-right ${inkSecondary}`}>
                      n={b.count} ·{" "}
                      <span className={isLight ? "text-[#4338ca]" : "text-[#a5a3ff]"}>{Math.round(b.avgPredicted * 100)}</span>
                      <span className={inkMuted}>/</span>
                      <span className={isLight ? "text-[#15803d]" : "text-[#4ade80]"}>{Math.round(b.avgActual * 100)}%</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Saved snapshots list with inline actual result entry */}
          <div className={`rounded-2xl overflow-hidden ${softTile}`}>
            <div className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${hairline}`}>
              <span className={`text-[12px] font-semibold ${inkPrimary}`}>
                {mm ? "သိမ်းထားသော Snapshot စာရင်း" : "Saved snapshots"}
              </span>
              <span className={`text-[11.5px] font-mono tabular-nums ${inkMuted}`}>{rows.length}</span>
            </div>

            {rows.length === 0 ? (
              <p className={`px-4 py-8 text-center text-[12px] leading-[1.6] ${inkMuted}`}>
                {mm
                  ? "Phase 2 မှ “Phase 3 သို့ Snapshot သိမ်း” နှိပ်၍ သို့မဟုတ် အပေါ်က Manual Snapshot ထည့်၍ စတင်နိုင်ပါသည်။"
                  : "Save a snapshot from Phase 2 or click Add manual snapshot above."}
              </p>
            ) : (
              <ul className={`divide-y ${divideLine} max-h-[380px] overflow-y-auto`}>
                {rows.map((row) => {
                  const score = draftScores[row.id] ?? {
                    h: String(row.actual?.homeGoals ?? ""),
                    a: String(row.actual?.awayGoals ?? ""),
                  };
                  const p = normalizeTriplet(row.probs);
                  return (
                    <li key={row.id} className="px-4 py-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] font-semibold leading-[1.45] ${inkPrimary}`}>
                          <span className="truncate">
                            {row.homeTeam} vs {row.awayTeam}
                          </span>
                          {row.actual && (
                            <span className={`inline-flex items-center gap-1 font-mono text-[12px] font-bold ${isLight ? "text-[#15803d]" : "text-[#4ade80]"}`}>
                              <Check className="h-3.5 w-3.5" />
                              {row.actual.homeGoals}–{row.actual.awayGoals}
                            </span>
                          )}
                        </div>
                        <div className={`mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] font-mono tabular-nums ${inkMuted}`}>
                          <span>{new Date(row.createdAt).toLocaleDateString()}</span>
                          <span aria-hidden="true">·</span>
                          <span className={modelTone(row.modelVersion)}>{row.modelVersion}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            <span className={homeTone}>H {Math.round(p.home)}%</span>
                            <span className="mx-1">/</span>
                            <span className={drawTone}>D {Math.round(p.draw)}%</span>
                            <span className="mx-1">/</span>
                            <span className={awayTone}>A {Math.round(p.away)}%</span>
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <input
                          inputMode="numeric"
                          aria-label="Home goals"
                          placeholder="H"
                          value={score.h}
                          onChange={(e) =>
                            setDraftScores((prev) => ({
                              ...prev,
                              [row.id]: { h: e.target.value, a: score.a },
                            }))
                          }
                          className={`h-10 sm:h-8 w-12 sm:w-11 rounded-full text-center font-mono text-[13px] sm:text-[12px] tabular-nums outline-none ${
                            isLight
                              ? "bg-white/90 text-[#005bb5] focus:ring-1 focus:ring-[#0071e3]/35"
                              : "bg-white/[0.08] text-[#64a8ff] focus:ring-1 focus:ring-[#0a84ff]/45"
                          }`}
                        />
                        <span className={inkMuted}>–</span>
                        <input
                          inputMode="numeric"
                          aria-label="Away goals"
                          placeholder="A"
                          value={score.a}
                          onChange={(e) =>
                            setDraftScores((prev) => ({
                              ...prev,
                              [row.id]: { h: score.h, a: e.target.value },
                            }))
                          }
                          className={`h-10 sm:h-8 w-12 sm:w-11 rounded-full text-center font-mono text-[13px] sm:text-[12px] tabular-nums outline-none ${
                            isLight
                              ? "bg-white/90 text-[#be123c] focus:ring-1 focus:ring-[#e11d48]/35"
                              : "bg-white/[0.08] text-[#fb7185] focus:ring-1 focus:ring-[#fb7185]/45"
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveScore(row)}
                          className={`h-10 sm:h-8 rounded-full px-3.5 sm:px-3 text-[12px] sm:text-[11.5px] font-semibold transition active:scale-[0.98] whitespace-nowrap ${
                            row.actual
                              ? tonalPill
                              : isLight
                                ? "bg-[#248a3d]/[0.11] text-[#15803d] hover:bg-[#248a3d]/[0.18]"
                                : "bg-[#30d158]/[0.16] text-[#4ade80] hover:bg-[#30d158]/[0.24]"
                          }`}
                        >
                          {row.actual ? (mm ? "ပြင်" : "Update") : mm ? "ရလဒ်" : "Score"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(row.id)}
                          aria-label={mm ? "Snapshot ဖျက်ရန်" : "Delete snapshot"}
                          className={`inline-flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-full transition ${
                            isLight
                              ? "text-[#6e6e73] hover:bg-[#e11d48]/[0.1] hover:text-[#be123c]"
                              : "text-[#8e8e93] hover:bg-[#fb7185]/[0.16] hover:text-[#fb7185]"
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
