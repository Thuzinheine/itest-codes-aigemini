import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, Check, ChevronDown, Download, Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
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
  recordActualResultsBatch,
  savePredictionSnapshot,
} from "../../lib/prediction-store";
import {
  datesNeededForSnapshots,
  matchSnapshotsToFinishedFixtures,
} from "../../lib/prediction-calibration-sync";
import type { LiveScoresPayload } from "../../lib/livescores";
import { apiFetch } from "../lib/apiFetch";
import SelectField from "./SelectField";

type Props = {
  isLight: boolean;
  language?: "mm" | "en";
  defaultHome?: string;
  defaultAway?: string;
  defaultLeague?: string;
  refreshKey?: number;
  embedded?: boolean;
  onRefresh?: () => void;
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
  onRefresh,
}: Props) {
  const mm = language === "mm";
  const [open, setOpen] = useState(embedded);
  const [rows, setRows] = useState<EvaluatedPrediction[]>(() => listPredictionSnapshots());
  const [home, setHome] = useState(defaultHome);
  const [away, setAway] = useState(defaultAway);
  const [league, setLeague] = useState(defaultLeague);
  const [modelVersion, setModelVersion] = useState<ModelVersion>("v2-poisson-auto");
  const [homePct, setHomePct] = useState("40");
  const [drawPct, setDrawPct] = useState("30");
  const [awayPct, setAwayPct] = useState("30");
  const [draftScores, setDraftScores] = useState<Record<string, { h: string; a: string }>>({});
  const [confirmClear, setConfirmClear] = useState(false);
  const [showManualForm, setShowManualForm] = useState(false);

  // LiveScores FT Auto-Sync state
  const [syncingFt, setSyncingFt] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const autoSyncedOnceRef = useRef(false);

  const refresh = () => setRows(listPredictionSnapshots());

  // Sync live when Phase 2 saves a snapshot
  useEffect(() => {
    setRows(listPredictionSnapshots());
  }, [refreshKey]);

  const syncWithLiveScoresFT = useCallback(
    async (silent = false) => {
      const current = listPredictionSnapshots();
      const pendingCount = current.filter((r) => !r.actual).length;
      if (pendingCount === 0) {
        if (!silent) {
          setSyncMessage(
            mm ? "မစစ်ရသေးသော Snapshot မရှိပါ။" : "All snapshots are already scored."
          );
        }
        return;
      }

      const dates = datesNeededForSnapshots(current, 5);
      if (dates.length === 0) return;

      setSyncingFt(true);
      if (!silent) setSyncMessage(null);

      try {
        const payloads: LiveScoresPayload[] = [];
        await Promise.all(
          dates.map(async (date) => {
            try {
              const res = await apiFetch(`/api/live-scores?date=${encodeURIComponent(date)}&fallback=1`, {
                cache: "no-store",
              });
              if (!res.ok) return;
              const data = (await res.json()) as LiveScoresPayload;
              if (data && Array.isArray(data.matches)) {
                payloads.push(data);
              }
            } catch {
              // Skip failed single date and keep matching whatever loaded
            }
          })
        );

        const matched = matchSnapshotsToFinishedFixtures(current, payloads);
        const applied = recordActualResultsBatch(
          matched.map((m) => ({ snapshotId: m.snapshotId, actual: m.actual }))
        );
        setRows(listPredictionSnapshots());

        if (applied > 0) {
          setSyncMessage(
            mm
              ? `LiveScores FT မှ ${applied} ပွဲ အလိုအလျောက် တိုက်စစ်ပြီးပါပြီ။`
              : `Auto-synced ${applied} finished match${applied === 1 ? "" : "es"} from LiveScores.`
          );
        } else if (!silent) {
          setSyncMessage(
            mm
              ? "LiveScores FT ထဲတွင် ကိုက်ညီသော ပွဲပြီးရလဒ် မတွေ့သေးပါ။"
              : "No matching finished fixtures found yet."
          );
        }
      } catch {
        if (!silent) {
          setSyncMessage(
            mm
              ? "LiveScores FT ရယူ၍ မရပါ။ နောက်မှ ထပ်စမ်းပါ။"
              : "Could not reach LiveScores right now."
          );
        }
      } finally {
        setSyncingFt(false);
      }
    },
    [mm]
  );

  // Run one quiet FT auto-sync when Calibration opens with unscored snapshots
  useEffect(() => {
    if (!embedded && !open) return;
    if (autoSyncedOnceRef.current) return;
    const hasPending = rows.some((r) => !r.actual);
    if (!hasPending) return;
    autoSyncedOnceRef.current = true;
    void syncWithLiveScoresFT(true);
  }, [embedded, open, rows, syncWithLiveScoresFT]);

  const summary = useMemo(() => evaluatePredictions(rows), [rows]);
  const pendingCount = useMemo(() => rows.filter((r) => !r.actual).length, [rows]);

  const modelOptions = [
    { value: "v1-market-implied", label: "v1-market-implied" },
    { value: "v2-poisson-auto", label: "v2-poisson-auto" },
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
      autoSource: "manual",
    });
    refresh();
  };

  const handleDeleteRow = (id: string) => {
    const next = deletePredictionSnapshot(id);
    setRows(next);
    onRefresh?.();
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
    setSyncMessage(null);
    refresh();
    onRefresh?.();
  };

  // Monochrome Apple Liquid Glass + Pitch Emerald analytics palette (matches index.css)
  const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const inkSecondary = isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]";
  const inkMuted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const hairline = isLight ? "border-black/[0.06]" : "border-white/[0.07]";
  const divideLine = isLight ? "divide-black/[0.055]" : "divide-white/[0.065]";
  const softTile = isLight ? "bg-black/[0.025]" : "bg-white/[0.034]";
  const tonalPill = isLight
    ? "bg-black/[0.05] text-[#1c1c1e] hover:bg-black/[0.09]"
    : "bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.14]";
  const goodIconBox = isLight
    ? "bg-[#10B981]/[0.1] text-[#10B981]"
    : "bg-[#10B981]/[0.14] text-[#10B981]";
  const primaryBtn = isLight
    ? "liquid-active-item hover:brightness-[0.97]"
    : "liquid-active-item hover:brightness-[1.12]";

  const goodTone = isLight ? "text-[#10B981]" : "text-[#10B981]";
  const goodBar = isLight ? "bg-[#10B981]" : "bg-[#10B981]";
  const forecastTone = isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]";
  const forecastBar = isLight ? "bg-[#3a3a3c]" : "bg-[#d1d1d6]";
  const drawTone = isLight ? "text-[#6e6e73]" : "text-[#aeaeb2]";
  const awayTone = isLight ? "text-[#1c1c1e]" : "text-[#e5e5ea]";
  const badTone = isLight ? "text-[#EF4444]" : "text-[#EF4444]";
  const barTrack = isLight ? "bg-black/[0.06]" : "bg-white/[0.08]";

  const labelCls = `block text-[12.5px] font-medium leading-[1.45] mb-1.5 ${inkMuted}`;
  const fieldCls = `prediction-field h-11 sm:h-10 w-full rounded-2xl px-3.5 text-[13px] leading-[1.45] outline-none transition border focus-visible:ring-2 ${
    isLight
      ? "bg-white/85 border-black/[0.06] text-[#111113] placeholder:text-[#6e6e73] focus:bg-white focus:border-black/[0.18] focus-visible:ring-black/[0.12]"
      : "bg-white/[0.07] border-white/[0.06] text-[#f5f5f7] placeholder:text-[#8e8e93] focus:bg-white/[0.11] focus:border-white/[0.24] focus-visible:ring-white/[0.18]"
  }`;

  const qualityStyle = (level: "good" | "mid" | "bad" | "neutral") => {
    if (level === "good") {
      return {
        bg: isLight ? "bg-[#10B981]/[0.065]" : "bg-[#10B981]/[0.095]",
        text: goodTone,
      };
    }
    if (level === "bad") {
      return {
        bg: isLight ? "bg-[#EF4444]/[0.06]" : "bg-[#EF4444]/[0.095]",
        text: badTone,
      };
    }
    if (level === "mid") {
      return { bg: softTile, text: inkSecondary };
    }
    return { bg: softTile, text: inkPrimary };
  };

  const brierLevel: "good" | "mid" | "bad" | "neutral" =
    summary.brierAvg == null ? "neutral" : summary.brierAvg < 0.222 ? "good" : summary.brierAvg <= 0.26 ? "mid" : "bad";
  const logLossLevel: "good" | "mid" | "bad" | "neutral" =
    summary.logLossAvg == null ? "neutral" : summary.logLossAvg < 1.099 ? "good" : summary.logLossAvg <= 1.2 ? "mid" : "bad";
  const hitLevel: "good" | "mid" | "bad" | "neutral" =
    summary.hitRatePct == null ? "neutral" : summary.hitRatePct >= 50 ? "good" : summary.hitRatePct >= 35 ? "mid" : "bad";

  const brierQ = qualityStyle(brierLevel);
  const logLossQ = qualityStyle(logLossLevel);
  const hitQ = qualityStyle(hitLevel);

  const modelTone = (model: string) => (model.includes("auto") ? goodTone : inkPrimary);

  const activeBins = summary.homeWinBins.filter((b) => b.count > 0);
  const displayBins = activeBins.length > 0 ? activeBins : summary.homeWinBins.slice(0, 5);

  return (
    <section className="liquid-glass-card rounded-2xl px-4 py-4 sm:px-5">
      {embedded ? (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className={`flex flex-wrap items-center gap-2 text-[15px] font-bold tracking-[-0.01em] leading-[1.45] ${inkPrimary}`}>
              <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${goodIconBox}`}>
                <BarChart3 className="h-3.5 w-3.5" strokeWidth={2.2} />
              </span>
              <span>Phase 3 · Auto Calibration</span>
              <span className={`text-[12.5px] font-medium ${inkMuted}`}>
                {mm ? "LiveScores FT ချိတ်" : "LiveScores FT sync"}
              </span>
            </div>
            <p className={`mt-1 text-[13px] leading-[1.6] ${inkMuted}`}>
              {mm
                ? "သိမ်းထားသော Snapshot များကို ပွဲပြီး (FT) ရလဒ်နှင့် အလိုအလျောက် တိုက်စစ်ပြီး Brier / LogLoss / Hit Rate တွက်ပြပါသည်"
                : "Automatically matches saved pre-kickoff snapshots against finished LiveScores fixtures"}
            </p>
          </div>
          <span className={`text-[13px] font-mono font-semibold tabular-nums shrink-0 ${goodTone}`}>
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
              <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${goodIconBox}`}>
                <BarChart3 className="h-3.5 w-3.5" strokeWidth={2.2} />
              </span>
              <span>Phase 3 · Auto Calibration</span>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-200 ${open ? "rotate-180" : ""} ${inkMuted}`}
          />
        </button>
      )}

      {(embedded || open) && (
        <div className={`mt-4 pt-4 border-t space-y-4 ${hairline}`}>
          {/* Calm KPI summary tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className={`rounded-2xl p-3.5 sm:p-4 ${softTile}`}>
              <div className={`text-[12.5px] font-medium leading-[1.45] ${inkMuted}`}>{mm ? "စစ်ပြီး / စုစုပေါင်း" : "Scored / Total"}</div>
              <div className={`mt-1.5 font-mono text-2xl font-bold tabular-nums leading-none ${inkPrimary}`}>
                {summary.count}
                <span className={`font-normal text-sm ${inkMuted}`}>/{rows.length}</span>
              </div>
              <div className={`mt-1.5 text-[12px] leading-[1.45] ${inkMuted}`}>
                {pendingCount > 0
                  ? mm
                    ? `${pendingCount} ပွဲ FT စောင့်နေ`
                    : `${pendingCount} pending FT`
                  : mm
                    ? "အားလုံး စစ်ပြီး"
                    : "All scored"}
              </div>
            </div>

            <div className={`rounded-2xl p-3.5 sm:p-4 ${brierQ.bg}`}>
              <div className={`text-[12.5px] font-medium leading-[1.45] ${inkMuted}`}>Brier Score</div>
              <div className={`mt-1.5 font-mono text-2xl font-bold tabular-nums leading-none ${brierQ.text}`}>
                {summary.brierAvg ?? "—"}
              </div>
              <div className={`mt-1.5 text-[12px] leading-[1.45] ${inkMuted}`}>{mm ? "နည်းလေ ပိုကောင်း (<0.222)" : "Lower better (<0.222)"}</div>
            </div>

            <div className={`rounded-2xl p-3.5 sm:p-4 ${logLossQ.bg}`}>
              <div className={`text-[12.5px] font-medium leading-[1.45] ${inkMuted}`}>Log Loss</div>
              <div className={`mt-1.5 font-mono text-2xl font-bold tabular-nums leading-none ${logLossQ.text}`}>
                {summary.logLossAvg ?? "—"}
              </div>
              <div className={`mt-1.5 text-[12px] leading-[1.45] ${inkMuted}`}>{mm ? "နည်းလေ ပိုကောင်း (<1.099)" : "Lower better (<1.099)"}</div>
            </div>

            <div className={`rounded-2xl p-3.5 sm:p-4 ${hitQ.bg}`}>
              <div className={`text-[12.5px] font-medium leading-[1.45] ${inkMuted}`}>{mm ? "Top-1 မှန်နှုန်း" : "Hit Rate"}</div>
              <div className={`mt-1.5 font-mono text-2xl font-bold tabular-nums leading-none ${hitQ.text}`}>
                {summary.hitRatePct != null ? `${summary.hitRatePct}%` : "—"}
              </div>
              <div className={`mt-1.5 text-[12px] leading-[1.45] ${inkMuted}`}>{mm ? "များလေ ပိုကောင်း" : "Higher better"}</div>
            </div>
          </div>

          {/* Primary Auto-Sync FT action bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={syncingFt || rows.length === 0}
                onClick={() => void syncWithLiveScoresFT(false)}
                className={`inline-flex h-11 sm:h-10 items-center gap-2 rounded-full px-5 text-[13px] font-semibold leading-[1.45] transition active:scale-[0.98] disabled:opacity-45 ${primaryBtn}`}
              >
                {syncingFt ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{mm ? "FT စစ်နေသည်…" : "Syncing FT…"}</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4" />
                    <span>{mm ? "LiveScores FT စစ်မည်" : "Sync LiveScores FT"}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowManualForm((v) => !v)}
                className={`inline-flex h-11 sm:h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold leading-[1.45] transition ${tonalPill}`}
              >
                <Plus className="h-4 w-4" />
                <span>{mm ? "Manual" : "Manual"}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              {rows.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleExport}
                    className={`inline-flex h-11 sm:h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition ${tonalPill}`}
                  >
                    <Download className="h-4 w-4" />
                    <span>JSON</span>
                  </button>
                  {confirmClear ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleClearAll}
                        className="inline-flex h-11 sm:h-10 items-center rounded-full bg-[#EF4444] px-4 text-[13px] font-semibold text-white transition hover:bg-[#EF4444]/90"
                      >
                        {mm ? "အားလုံး ဖျက်မည်" : "Confirm clear"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className={`h-11 sm:h-10 rounded-full px-3.5 text-[13px] font-semibold ${inkMuted}`}
                      >
                        {mm ? "မဖျက်တော့" : "Cancel"}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className={`inline-flex h-11 sm:h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition ${
                        isLight
                          ? "bg-[#EF4444]/[0.07] text-[#EF4444] hover:bg-[#EF4444]/[0.13]"
                          : "bg-[#EF4444]/[0.13] text-[#EF4444] hover:bg-[#EF4444]/[0.2]"
                      }`}
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>{mm ? "ရှင်းရန်" : "Clear"}</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {syncMessage && (
            <p className={`text-[13px] leading-[1.55] ${inkSecondary}`}>{syncMessage}</p>
          )}

          {/* Optional manual snapshot form */}
          {showManualForm && (
            <div className={`rounded-2xl p-4 space-y-3 ${softTile}`}>
              <p className={`text-[13.5px] font-semibold ${inkPrimary}`}>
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
                  <label className={`block text-[12.5px] font-semibold leading-[1.45] mb-1.5 ${goodTone}`}>Home %</label>
                  <input inputMode="decimal" className={`${fieldCls} font-mono tabular-nums`} value={homePct} onChange={(e) => setHomePct(e.target.value)} />
                </div>
                <div className="min-w-0">
                  <label className={`block text-[12.5px] font-semibold leading-[1.45] mb-1.5 ${drawTone}`}>Draw %</label>
                  <input inputMode="decimal" className={`${fieldCls} font-mono tabular-nums`} value={drawPct} onChange={(e) => setDrawPct(e.target.value)} />
                </div>
                <div className="min-w-0">
                  <label className={`block text-[12.5px] font-semibold leading-[1.45] mb-1.5 ${awayTone}`}>Away %</label>
                  <input inputMode="decimal" className={`${fieldCls} font-mono tabular-nums`} value={awayPct} onChange={(e) => setAwayPct(e.target.value)} />
                </div>
                <div className="col-span-3 lg:col-span-1 min-w-0">
                  <span className={labelCls}>Model</span>
                  <SelectField value={modelVersion} options={modelOptions} onChange={(v) => setModelVersion(v as ModelVersion)} isLight={isLight} />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowManualForm(false)} className={`h-11 sm:h-10 rounded-full px-4 text-[13px] font-semibold ${tonalPill}`}>
                  {mm ? "ပိတ်မည်" : "Cancel"}
                </button>
                <button
                  type="button"
                  onClick={saveSnapshot}
                  disabled={!home.trim() || !away.trim()}
                  className={`h-11 sm:h-10 rounded-full px-5 text-[13px] font-semibold disabled:opacity-40 ${primaryBtn}`}
                >
                  {mm ? "Snapshot သိမ်းမည်" : "Save snapshot"}
                </button>
              </div>
            </div>
          )}

          {/* Model breakdown + Calibration bars */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className={`rounded-2xl p-4 space-y-2.5 ${softTile}`}>
              <div className={`text-[13.5px] font-semibold leading-[1.45] ${inkPrimary}`}>
                {mm ? "Model အလိုက် နှိုင်းယှဉ်ချက်" : "Model comparison"}
              </div>
              {Object.keys(summary.byModel).length === 0 ? (
                <p className={`text-[13px] leading-[1.6] ${inkMuted}`}>
                  {mm ? "ရလဒ်တိုက်စစ်ပြီးသား Snapshot မရှိသေးပါ။" : "No scored predictions yet."}
                </p>
              ) : (
                <div className={`divide-y ${divideLine}`}>
                  {Object.entries(summary.byModel).map(([model, m]) => (
                    <div key={model} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px] font-mono tabular-nums">
                      <span className={`font-semibold ${modelTone(model)}`}>{model}</span>
                      <div className={`flex items-center gap-3 ${inkSecondary}`}>
                        <span>n={m.count}</span>
                        <span className={m.brierAvg < 0.222 ? goodTone : m.brierAvg <= 0.26 ? inkSecondary : badTone}>
                          B {m.brierAvg}
                        </span>
                        <span>L {m.logLossAvg}</span>
                        <span className={`font-bold ${m.hitRatePct >= 50 ? goodTone : inkPrimary}`}>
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
                <span className={`text-[13.5px] font-semibold leading-[1.45] ${inkPrimary}`}>
                  {mm ? "Calibration Bins (Home Win %)" : "Calibration bins (Home Win %)"}
                </span>
                <div className="flex items-center gap-3 text-[12px] font-semibold">
                  <span className={`inline-flex items-center gap-1.5 ${forecastTone}`}>
                    <span aria-hidden="true" className={`h-1.5 w-2.5 rounded-full ${forecastBar}`} />
                    {mm ? "ခန့်မှန်း" : "Predicted"}
                  </span>
                  <span className={`inline-flex items-center gap-1.5 ${goodTone}`}>
                    <span aria-hidden="true" className={`h-1.5 w-2.5 rounded-full ${goodBar}`} />
                    {mm ? "အမှန်" : "Actual"}
                  </span>
                </div>
              </div>
              <div className="space-y-2.5">
                {displayBins.map((b, i) => (
                  <div key={i} className="grid grid-cols-[62px_1fr_auto] sm:grid-cols-[68px_1fr_auto] items-center gap-2 sm:gap-2.5 text-[12px] font-mono tabular-nums">
                    <span className={inkMuted}>
                      {Math.round(b.binStart * 100)}–{Math.round(b.binEnd * 100)}%
                    </span>
                    <div className="min-w-0 space-y-1">
                      <div className={`h-1.5 w-full rounded-full overflow-hidden ${barTrack}`}>
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${forecastBar}`}
                          style={{ width: `${Math.round(b.avgPredicted * 100)}%` }}
                        />
                      </div>
                      <div className={`h-1.5 w-full rounded-full overflow-hidden ${barTrack}`}>
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${goodBar}`}
                          style={{ width: `${Math.round(b.avgActual * 100)}%` }}
                        />
                      </div>
                    </div>
                    <span className={`whitespace-nowrap text-right ${inkSecondary}`}>
                      n={b.count} ·{" "}
                      <span className={forecastTone}>{Math.round(b.avgPredicted * 100)}</span>
                      <span className={inkMuted}>/</span>
                      <span className={goodTone}>{Math.round(b.avgActual * 100)}%</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Saved snapshots list with Auto FT tag + inline manual fallback */}
          <div className={`rounded-2xl overflow-hidden ${softTile}`}>
            <div className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${hairline}`}>
              <span className={`text-[13.5px] font-semibold ${inkPrimary}`}>
                {mm ? "သိမ်းထားသော Snapshot စာရင်း" : "Saved snapshots"}
              </span>
              <span className={`text-[12.5px] font-mono tabular-nums ${inkMuted}`}>{rows.length}</span>
            </div>

            {rows.length === 0 ? (
              <p className={`px-4 py-8 text-center text-[13px] leading-[1.6] ${inkMuted}`}>
                {mm
                  ? "Phase 2 တွင် “အလိုအလျောက် တွက်မည်” နှိပ်လိုက်တာနဲ့ Snapshot များ ဤနေရာတွင် အလိုအလျောက် ဝင်လာပါမည်။"
                  : "Run Auto Analyze in Phase 2 and snapshots will appear here automatically."}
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
                    <li key={row.id} className="px-4 py-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[14px] font-semibold leading-[1.45] ${inkPrimary}`}>
                          <span className="truncate">
                            {row.homeTeam} vs {row.awayTeam}
                          </span>
                          {row.actual && (
                            <span className={`inline-flex items-center gap-1 font-mono text-[13px] font-bold ${goodTone}`}>
                              <Check className="h-3.5 w-3.5" />
                              {row.actual.homeGoals}–{row.actual.awayGoals}
                              {row.actual.autoSource === "livescores" && (
                                <span className={`font-sans text-[12px] font-medium ${inkMuted}`}>
                                  · FT Auto
                                </span>
                              )}
                            </span>
                          )}
                        </div>
                        <div className={`mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] font-mono tabular-nums ${inkMuted}`}>
                          <span>{new Date(row.createdAt).toLocaleDateString()}</span>
                          <span aria-hidden="true">·</span>
                          <span className={modelTone(row.modelVersion)}>{row.modelVersion}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            <span className={goodTone}>H {Math.round(p.home)}%</span>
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
                          className={`prediction-field h-10 sm:h-9 w-12 rounded-full text-center font-mono text-[13px] tabular-nums outline-none ${
                            isLight
                              ? "bg-white/90 text-[#10B981] focus:ring-1 focus:ring-black/[0.2]"
                              : "bg-white/[0.08] text-[#10B981] focus:ring-1 focus:ring-white/[0.28]"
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
                          className={`prediction-field h-10 sm:h-9 w-12 rounded-full text-center font-mono text-[13px] tabular-nums outline-none ${
                            isLight
                              ? "bg-white/90 text-[#1c1c1e] focus:ring-1 focus:ring-black/[0.2]"
                              : "bg-white/[0.08] text-[#f5f5f7] focus:ring-1 focus:ring-white/[0.28]"
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveScore(row)}
                          className={`h-10 sm:h-9 rounded-full px-4 text-[12.5px] font-semibold transition active:scale-[0.98] whitespace-nowrap ${
                            row.actual
                              ? tonalPill
                              : isLight
                                ? "bg-[#10B981]/[0.11] text-[#10B981] hover:bg-[#10B981]/[0.18]"
                                : "bg-[#10B981]/[0.15] text-[#10B981] hover:bg-[#10B981]/[0.24]"
                          }`}
                        >
                          {row.actual ? (mm ? "ပြင်" : "Update") : mm ? "ရလဒ်" : "Score"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(row.id)}
                          aria-label={mm ? "Snapshot ဖျက်ရန်" : "Delete snapshot"}
                          className={`inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-full transition ${
                            isLight
                              ? "text-[#6e6e73] hover:bg-[#EF4444]/[0.09] hover:text-[#EF4444]"
                              : "text-[#8e8e93] hover:bg-[#EF4444]/[0.15] hover:text-[#EF4444]"
                          }`}
                        >
                          <Trash2 className="h-4 w-4" />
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
