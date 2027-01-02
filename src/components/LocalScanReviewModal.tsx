import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCheck,
  CircleCheck,
  Link2,
  Loader2,
  ScanSearch,
  Sparkles,
  X,
} from "lucide-react";
import type {
  LocalMix555ReviewItem,
  LocalMix555RowCheck,
} from "../../lib/local-mix555-match.ts";

export interface LocalScanMix555Option {
  id: string;
  league: string;
  leagueEn: string;
  time: string;
  homeTeam: string;
  homeTeamEn: string;
  awayTeam: string;
  awayTeamEn: string;
}

export interface LocalScanRowFix {
  rowIndex: number;
  league?: string;
  leagueEn?: string;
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
}

type PriceEditField =
  | "handicap"
  | "awayOdds"
  | "goalLine"
  | "goalDown"
  | "prevHandicap"
  | "prevAwayOdds"
  | "prevGoalLine"
  | "prevGoalDown";

const PRICE_EDIT_FIELDS: Array<{ key: PriceEditField; label: string }> = [
  { key: "handicap", label: "Body 1" },
  { key: "awayOdds", label: "Body 2" },
  { key: "goalLine", label: "G ↑" },
  { key: "goalDown", label: "G ↓" },
  { key: "prevHandicap", label: "Old Body 1" },
  { key: "prevAwayOdds", label: "Old Body 2" },
  { key: "prevGoalLine", label: "Old G ↑" },
  { key: "prevGoalDown", label: "Old G ↓" },
];

export interface LocalScanReviewModalProps {
  open: boolean;
  items: LocalMix555ReviewItem[];
  autoLinkedPairs: number;
  draftRowCount?: number;
  rowChecks?: LocalMix555RowCheck[];
  mix555Options?: LocalScanMix555Option[];
  stats?: {
    totalRows: number;
    autoLinkedPairs: number;
    autoLinkedTeams: number;
    pendingReviews: number;
    keptLocalOverrides: number;
    noMatchRows: number;
    oddsConflicts: number;
  } | null;
  saving: boolean;
  signedIn: boolean;
  isLight: boolean;
  language: "mm" | "en";
  onSkip: () => void;
  onApprove: (
    selectedItems: LocalMix555ReviewItem[],
    rowFixes: LocalScanRowFix[],
    excludedRowIndices: number[]
  ) => void;
}

function hasScanIssue(check: LocalMix555RowCheck): boolean {
  return Boolean(
    (check.scanIssues && check.scanIssues.length > 0) ||
      check.consensusCheck === "diff" ||
      check.nameCheck === "diff"
  );
}

const BLOCKING_ISSUE_CODES = new Set([
  "foreign-script",
  "wrong-league-team",
  "unknown-league-team",
  "duplicate-fixture",
  "missing-team",
]);

function hasBlockingIdentityIssue(check: LocalMix555RowCheck): boolean {
  if (check.status === "no-match") return true;
  return Boolean(check.scanIssues?.some((i) => BLOCKING_ISSUE_CODES.has(i.code)));
}

type VerifyFilter = "all" | "attention" | "scan-issue" | "conflict" | "no-match";

function verifyPriority(check: LocalMix555RowCheck): number {
  if (hasScanIssue(check)) return 0;
  if (check.status === "conflict") return 1;
  if (check.status === "no-match") return 2;
  if (check.status === "review") return 3;
  return 4;
}

function formatOddsLine(check: LocalMix555RowCheck["scanned"]): string {
  const parts = [
    check.handicap ? `B1 ${check.handicap}` : "",
    check.awayOdds ? `B2 ${check.awayOdds}` : "",
    check.goalLine ? `G↑ ${check.goalLine}` : "",
    check.goalDown ? `G↓ ${check.goalDown}` : "",
  ].filter(Boolean);
  return parts.join(" · ") || "-";
}

export function LocalScanReviewModal({
  open,
  items,
  autoLinkedPairs,
  draftRowCount = 0,
  rowChecks = [],
  mix555Options = [],
  stats,
  saving,
  signedIn,
  isLight,
  language,
  onSkip,
  onApprove,
}: LocalScanReviewModalProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<"verify" | "aliases">("verify");
  const [resolvedRows, setResolvedRows] = useState<Set<number>>(new Set());
  const [pickedOptions, setPickedOptions] = useState<Map<number, LocalScanMix555Option>>(new Map());
  const [adoptedOddsRows, setAdoptedOddsRows] = useState<Set<number>>(new Set());
  const [priceEdits, setPriceEdits] = useState<Map<number, Partial<Record<PriceEditField, string>>>>(new Map());
  const [openPriceEditors, setOpenPriceEditors] = useState<Set<number>>(new Set());
  const [skippedRows, setSkippedRows] = useState<Set<number>>(new Set());
  const [verifyFilter, setVerifyFilter] = useState<VerifyFilter>("all");

  useEffect(() => {
    if (!open) return;
    setSelectedIds(new Set(items.filter((i) => i.selected).map((i) => i.id)));
    setActiveTab("verify");
    setResolvedRows(new Set());
    setPickedOptions(new Map());
    setAdoptedOddsRows(new Set());
    setPriceEdits(new Map());
    setOpenPriceEditors(new Set());
    // Strict gate: keep unverified, foreign-script, wrong-league, unknown-league,
    // missing-team, and duplicate rows OUT of Local Odds Sheet by default until
    // matched to a verified 555mix fixture or explicitly kept by the user.
    const autoExcluded = new Set<number>();
    for (const c of rowChecks) {
      if (hasBlockingIdentityIssue(c)) {
        autoExcluded.add(c.rowIndex);
      }
    }
    setSkippedRows(autoExcluded);
    const scanIssueTotal = rowChecks.filter(hasScanIssue).length;
    const attentionTotal = rowChecks.filter(
      (c) =>
        hasScanIssue(c) ||
        c.status === "conflict" ||
        c.status === "no-match" ||
        c.status === "review"
    ).length;
    if (attentionTotal > 0 && attentionTotal < rowChecks.length) {
      setVerifyFilter("attention");
    } else if (scanIssueTotal > 0 && scanIssueTotal < rowChecks.length) {
      setVerifyFilter("scan-issue");
    } else {
      setVerifyFilter("all");
    }
  }, [open, items, rowChecks]);

  const counts = useMemo(() => {
    let pair = 0;
    let catalog = 0;
    for (const item of items) {
      if (item.source === "mix555-pair") pair += 1;
      else catalog += 1;
    }
    return { pair, catalog };
  }, [items]);

  const filterCounts = useMemo(() => {
    let scanIssue = 0;
    let conflict = 0;
    let noMatch = 0;
    let attention = 0;
    for (const c of rowChecks) {
      const scanWarn = hasScanIssue(c);
      if (scanWarn) scanIssue += 1;
      if (c.status === "conflict") conflict += 1;
      if (c.status === "no-match") noMatch += 1;
      if (
        scanWarn ||
        c.status === "conflict" ||
        c.status === "no-match" ||
        c.status === "review"
      ) {
        attention += 1;
      }
    }
    return { scanIssue, conflict, noMatch, attention };
  }, [rowChecks]);

  const filteredRowChecks = useMemo(() => {
    const base = rowChecks.filter((c) => {
      if (verifyFilter === "scan-issue") return hasScanIssue(c);
      if (verifyFilter === "conflict") return c.status === "conflict";
      if (verifyFilter === "no-match") return c.status === "no-match";
      if (verifyFilter === "attention") {
        return (
          hasScanIssue(c) ||
          c.status === "conflict" ||
          c.status === "no-match" ||
          c.status === "review"
        );
      }
      return true;
    });
    if (verifyFilter === "all") return base;
    return [...base].sort((a, b) => {
      const pa = verifyPriority(a);
      const pb = verifyPriority(b);
      if (pa !== pb) return pa - pb;
      return a.rowIndex - b.rowIndex;
    });
  }, [rowChecks, verifyFilter]);

  const riskyRows = useMemo(
    () => rowChecks.filter((c) => hasScanIssue(c) || c.status === "conflict" || c.status === "no-match"),
    [rowChecks]
  );
  const unresolvedRisky = useMemo(
    () =>
      riskyRows.filter(
        (c) =>
          !pickedOptions.has(c.rowIndex) &&
          !resolvedRows.has(c.rowIndex) &&
          !adoptedOddsRows.has(c.rowIndex)
      ),
    [riskyRows, pickedOptions, resolvedRows, adoptedOddsRows]
  );
  // Strictly exclude every row in skippedRows (auto-seeded with foreign-script,
  // wrong/unknown-league, duplicate, missing-team, and no-match rows).
  const excludedRowIndices = useMemo(
    () => Array.from(skippedRows).sort((a, b) => a - b),
    [skippedRows]
  );
  const saveRowCount = Math.max(0, draftRowCount - excludedRowIndices.length);

  const hasDraft = draftRowCount > 0;
  if (!open || (!hasDraft && items.length === 0)) return null;

  const selectedItems = items.filter((i) => selectedIds.has(i.id));
  const allSelected = items.length > 0 && selectedItems.length === items.length;
  const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const inkSecondary = isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]";
  const inkMuted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const hairline = isLight ? "border-black/[0.06]" : "border-white/[0.07]";
  const greenText = isLight ? "text-[#10B981]" : "text-[#10B981]";
  const warnText = isLight ? "text-[#9a5200]" : "text-[#ffd60a]";
  const cardBg = isLight ? "bg-black/[0.03]" : "bg-white/[0.04]";
  const inputBg = isLight
    ? "bg-white border-black/[0.12] text-[#111113]"
    : "bg-black/30 border-white/[0.14] text-[#f5f5f7]";

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(items.map((i) => i.id)));
  };

  const pickOptionForRow = (rowIndex: number, optionId: string) => {
    if (!optionId) {
      setPickedOptions((prev) => {
        const next = new Map(prev);
        next.delete(rowIndex);
        return next;
      });
      return;
    }
    const option = mix555Options.find((o) => o.id === optionId);
    if (!option) return;
    setPickedOptions((prev) => {
      const next = new Map(prev);
      next.set(rowIndex, option);
      return next;
    });
    setResolvedRows((prev) => {
      if (!prev.has(rowIndex)) return prev;
      const next = new Set(prev);
      next.delete(rowIndex);
      return next;
    });
    // Picking a verified 555mix fixture automatically clears the strict hold-back.
    setSkippedRows((prev) => {
      if (!prev.has(rowIndex)) return prev;
      const next = new Set(prev);
      next.delete(rowIndex);
      return next;
    });
  };

  const toggleRowResolved = (rowIndex: number) => {
    setResolvedRows((prev) => {
      const next = new Set(prev);
      if (next.has(rowIndex)) next.delete(rowIndex);
      else next.add(rowIndex);
      return next;
    });
  };

  const toggleRowSkip = (rowIndex: number) => {
    setSkippedRows((prev) => {
      const next = new Set(prev);
      if (next.has(rowIndex)) next.delete(rowIndex);
      else next.add(rowIndex);
      return next;
    });
  };

  const adopt555Odds = (rowIndex: number) => {
    setAdoptedOddsRows((prev) => {
      const next = new Set(prev);
      if (next.has(rowIndex)) next.delete(rowIndex);
      else next.add(rowIndex);
      return next;
    });
  };

  const buildRowFixes = (): LocalScanRowFix[] => {
    const fixes: LocalScanRowFix[] = [];
    for (const [rowIndex, option] of pickedOptions.entries()) {
      fixes.push({
        rowIndex,
        league: option.league,
        leagueEn: option.leagueEn,
        homeTeam: option.homeTeam,
        homeTeamEn: option.homeTeamEn,
        awayTeam: option.awayTeam,
        awayTeamEn: option.awayTeamEn,
      });
    }
    for (const rowIndex of adoptedOddsRows) {
      const check = rowChecks.find((c) => c.rowIndex === rowIndex);
      if (!check?.match) continue;
      fixes.push({
        rowIndex,
        handicap: check.match.handicap,
        awayOdds: check.match.awayOdds,
        goalLine: check.match.goalLine,
        goalDown: check.match.goalDown,
        prevHandicap: "",
        prevAwayOdds: "",
        prevGoalLine: "",
        prevGoalDown: "",
      });
    }
    for (const [rowIndex, edits] of priceEdits.entries()) {
      if (!edits || Object.keys(edits).length === 0) continue;
      fixes.push({ rowIndex, ...edits });
    }
    return fixes;
  };

  const priceValueFor = (check: LocalMix555RowCheck, field: PriceEditField): string => {
    const edits = priceEdits.get(check.rowIndex);
    if (edits && edits[field] !== undefined) return edits[field] as string;
    return String((check.scanned as any)[field] ?? "");
  };

  const updatePriceEdit = (rowIndex: number, field: PriceEditField, value: string) => {
    setPriceEdits((prev) => {
      const next = new Map(prev);
      const current = { ...(next.get(rowIndex) ?? {}) };
      current[field] = value;
      next.set(rowIndex, current);
      return next;
    });
  };

  const togglePriceEditor = (rowIndex: number) => {
    setOpenPriceEditors((prev) => {
      const next = new Set(prev);
      if (next.has(rowIndex)) next.delete(rowIndex);
      else next.add(rowIndex);
      return next;
    });
  };

  const noMatchRows = stats?.noMatchRows ?? 0;
  const oddsConflicts = stats?.oddsConflicts ?? 0;
  const autoLinkedTeams = stats?.autoLinkedTeams ?? 0;
  const canConfirm = hasDraft && !saving;

  const statusChip = (status: LocalMix555RowCheck["status"]) => {
    if (status === "conflict") {
      return {
        label: language === "mm" ? "ကြေး မကိုက်" : "Odds conflict",
        cls: isLight
          ? "bg-[#ff453a]/12 text-[#b42318]"
          : "bg-[#ff453a]/18 text-[#ff8a80]",
      };
    }
    if (status === "no-match") {
      return {
        label: language === "mm" ? "555mix မတွေ့" : "No 555mix match",
        cls: isLight
          ? "bg-[#ff9f0a]/15 text-[#9a5200]"
          : "bg-[#ff9f0a]/18 text-[#ffd60a]",
      };
    }
    if (status === "review") {
      return {
        label: language === "mm" ? "နာမည် စစ်ရန်" : "Name review",
        cls: isLight
          ? "bg-[#ff9f0a]/12 text-[#9a5200]"
          : "bg-[#ff9f0a]/16 text-[#ffd60a]",
      };
    }
    return {
      label: language === "mm" ? "ကိုက်" : "Matched",
      cls: isLight
        ? "bg-[#10B981]/12 text-[#10B981]"
        : "bg-[#10B981]/18 text-[#10B981]",
    };
  };

  const issueLabel = (code: string): string => {
    const map: Record<string, { mm: string; en: string }> = {
      "missing-team": { mm: "အသင်းနာမည် ပျောက်", en: "Missing team" },
      "missing-time": { mm: "အချိန် ပျောက်", en: "Missing time" },
      "missing-body-line": { mm: "Body ကြေး ပျောက်", en: "Missing Body line" },
      "invalid-price": { mm: "ကြေး ဖတ်မရ", en: "Unreadable price" },
      "invalid-prev-price": { mm: "ကြေးဟောင်း ဖတ်မရ", en: "Unreadable old price" },
      "base-mismatch": { mm: "လိုင်း မကိုက်", en: "Line mismatch" },
      "price-gap": { mm: "ကြေး ကွာလွန်း", en: "Price gap" },
      "consensus-diff": { mm: "နှစ်ခါဖတ် မတူ", en: "Second read differs" },
      "name-diff": { mm: "နာမည် နှစ်ခါ မတူ", en: "Name differs" },
      "wrong-league-team": { mm: "လိဂ်မှားနေသော အသင်း", en: "Wrong-league team" },
      "unknown-league-team": { mm: "လိဂ်ထဲ မရှိသော အသင်း", en: "Unknown club in league" },
      "foreign-script": { mm: "ဘာသာစကားမှား (Foreign script)", en: "Invalid foreign script" },
      "duplicate-fixture": { mm: "ပွဲထပ်နေသည်", en: "Duplicate fixture" },
    };
    const entry = map[code];
    if (!entry) return code;
    return language === "mm" ? entry.mm : entry.en;
  };

  const conflictLabel = (reason: LocalMix555RowCheck["conflictReason"]): string => {
    const labels: Record<string, { mm: string; en: string }> = {
      handicap: { mm: "Body 1 (အိမ်) မကိုက်ပါ", en: "Body 1 (home) differs" },
      awayOdds: { mm: "Body 2 (ဧည့်) မကိုက်ပါ", en: "Body 2 (away) differs" },
      goal: { mm: "Goal line (G↑) မကိုက်ပါ", en: "Goal line (G↑) differs" },
      goalDown: { mm: "Goal line (G↓) မကိုက်ပါ", en: "Goal line (G↓) differs" },
    };
    const entry = labels[String(reason || "")];
    if (!entry) {
      return language === "mm" ? "ကြေး မကိုက်ပါ" : "Odds differ";
    }
    return language === "mm" ? entry.mm : entry.en;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4 backdrop-blur-[4px]"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onSkip();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="local-scan-review-title"
        className={`liquid-glass-sheet w-full max-w-2xl max-h-[88dvh] sm:max-h-[calc(100dvh-2rem)] flex flex-col rounded-t-[28px] sm:rounded-3xl overflow-hidden ${inkPrimary}`}
      >
        <div className="flex shrink-0 justify-center pt-2.5 pb-0.5 sm:hidden">
          <span aria-hidden="true" className={`h-1 w-10 rounded-full ${isLight ? "bg-black/20" : "bg-white/25"}`} />
        </div>

        {/* Header */}
        <div className={`flex shrink-0 items-start justify-between gap-3 px-4 py-3.5 sm:px-5 border-b ${hairline}`}>
          <div className="min-w-0 space-y-1">
            <h3
              id="local-scan-review-title"
              className="flex items-center gap-2 text-[15px] sm:text-base font-bold tracking-tight"
            >
              <Sparkles className={`w-4 h-4 shrink-0 ${warnText}`} />
              <span>
                {language === "mm"
                  ? "Local Scan Draft — အတည်ပြုပြီး Local Odds Sheet ထဲ ထည့်မည်"
                  : "Local Scan Draft — review then add to Local Odds Sheet"}
              </span>
            </h3>
            <p className={`text-[12px] leading-relaxed ${inkSecondary}`}>
              {language === "mm"
                ? "Scan ရလဒ်ကို Local Odds Sheet ထဲ ချက်ချင်းမသိမ်းသေးပါ။ 555mix တိုက်စစ်ချက်က အကူအညီသာဖြစ်ပြီး Confirm ကို မပိတ်ဆို့ပါ — 555mix နဲ့ မကိုက်/မတွေ့သော row များကိုလည်း စာရွက်မှ ဖတ်ထားသည့်အတိုင်း သိမ်းမည်။ မလိုချင်သော row ကိုသာ Skip လုပ်ပါ။"
                : "Scanned rows are not saved yet. The 555mix check is only an aid and never blocks Confirm — rows without a 555mix match or with differing odds are still saved as scanned. Skip a row only if you do not want it."}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11.5px]">
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${isLight ? "bg-black/[0.06] text-[#111113]" : "bg-white/[0.1] text-[#f5f5f7]"}`}>
                {language === "mm" ? `စုစုပေါင်း ${draftRowCount} ပွဲ` : `${draftRowCount} rows`}
              </span>
              {rowChecks.length > 0 && filterCounts.scanIssue > 0 ? (
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${isLight ? "bg-[#ff453a]/12 text-[#b42318]" : "bg-[#ff453a]/18 text-[#ff8a80]"}`}>
                  <AlertTriangle className="w-3 h-3" />
                  {language === "mm"
                    ? `Scan သတိပေး ${filterCounts.scanIssue}`
                    : `${filterCounts.scanIssue} scan warning${filterCounts.scanIssue === 1 ? "" : "s"}`}
                </span>
              ) : rowChecks.length > 0 ? (
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${isLight ? "bg-[#10B981]/12 text-[#10B981]" : "bg-[#10B981]/18 text-[#10B981]"}`}>
                  <CircleCheck className="w-3 h-3" />
                  {language === "mm" ? "Scan အမှားမတွေ့" : "Scan clean"}
                </span>
              ) : null}
              {autoLinkedPairs > 0 && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${
                    isLight
                      ? "bg-[#10B981]/12 text-[#10B981]"
                      : "bg-[#10B981]/18 text-[#10B981]"
                  }`}
                >
                  <Check className="w-3 h-3" />
                  {language === "mm"
                    ? `555mix ချိတ် ${autoLinkedPairs} ပွဲ`
                    : `${autoLinkedPairs} pair${autoLinkedPairs === 1 ? "" : "s"} matched`}
                </span>
              )}
              {autoLinkedTeams > 0 && (
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${isLight ? "bg-[#10B981]/10 text-[#10B981]" : "bg-[#10B981]/14 text-[#10B981]"}`}>
                  <Link2 className="w-3 h-3" />
                  {language === "mm" ? `အသင်း ${autoLinkedTeams} ခု` : `${autoLinkedTeams} teams`}
                </span>
              )}
              {oddsConflicts > 0 && (
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${isLight ? "bg-[#ff9f0a]/15 text-[#9a5200]" : "bg-[#ff9f0a]/18 text-[#ffd60a]"}`}>
                  <AlertTriangle className="w-3 h-3" />
                  {language === "mm" ? `ကြေး မကိုက် ${oddsConflicts}` : `${oddsConflicts} odds conflict${oddsConflicts === 1 ? "" : "s"}`}
                </span>
              )}
              {noMatchRows > 0 && (
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${isLight ? "bg-black/[0.05] text-[#3a3a3c]" : "bg-white/[0.08] text-[#d1d1d6]"}`}>
                  {language === "mm" ? `555mix မတွေ့ ${noMatchRows}` : `${noMatchRows} no 555mix match`}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onSkip}
            disabled={saving}
            aria-label={language === "mm" ? "ပိတ်ရန်" : "Close"}
            className={`inline-flex h-10 w-10 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-40 ${
              isLight ? "bg-black/[0.05] text-[#3a3a3c] hover:bg-black/[0.09]" : "bg-white/[0.08] text-[#d1d1d6] hover:bg-white/[0.14]"
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className={`flex shrink-0 items-center gap-1 px-4 pt-2 sm:px-5 border-b ${hairline}`}>
          <button
            type="button"
            onClick={() => setActiveTab("verify")}
            className={`inline-flex h-9 items-center gap-1.5 rounded-t-xl px-3 text-[12.5px] font-semibold transition ${
              activeTab === "verify"
                ? `${inkPrimary} border-b-2 border-[#10B981]`
                : inkMuted
            }`}
          >
            <ScanSearch className="w-3.5 h-3.5" />
            {language === "mm" ? "555mix တိုက်စစ်ချက်" : "555mix check"}
            {riskyRows.length > 0 && (
              <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${isLight ? "bg-black/[0.06]" : "bg-white/[0.1]"}`}>
                {unresolvedRisky.length > 0 ? unresolvedRisky.length : riskyRows.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("aliases")}
            className={`inline-flex h-9 items-center gap-1.5 rounded-t-xl px-3 text-[12.5px] font-semibold transition ${
              activeTab === "aliases"
                ? `${inkPrimary} border-b-2 border-[#10B981]`
                : inkMuted
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            {language === "mm" ? "နာမည် Alias" : "Name aliases"}
            {items.length > 0 && (
              <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${isLight ? "bg-black/[0.06]" : "bg-white/[0.1]"}`}>
                {items.length}
              </span>
            )}
          </button>
        </div>

        {/* Body */}
        {activeTab === "verify" ? (
          <>
            {rowChecks.length > 0 && (
              <div className={`flex shrink-0 flex-wrap items-center gap-1.5 px-4 py-2 sm:px-5 border-b ${hairline}`}>
                {(
                  [
                    {
                      id: "attention" as const,
                      label: language === "mm" ? "စစ်ရန်" : "Needs check",
                      count: filterCounts.attention,
                      show: filterCounts.attention > 0 && filterCounts.attention < rowChecks.length,
                    },
                    {
                      id: "scan-issue" as const,
                      label: language === "mm" ? "Scan သတိပေး" : "Scan warnings",
                      count: filterCounts.scanIssue,
                      show: filterCounts.scanIssue > 0,
                      tone: "danger" as const,
                    },
                    {
                      id: "conflict" as const,
                      label: language === "mm" ? "ကြေး မကိုက်" : "Odds conflict",
                      count: filterCounts.conflict,
                      show: filterCounts.conflict > 0,
                      tone: "warn" as const,
                    },
                    {
                      id: "no-match" as const,
                      label: language === "mm" ? "555mix မတွေ့" : "No 555mix",
                      count: filterCounts.noMatch,
                      show: filterCounts.noMatch > 0 && filterCounts.noMatch < rowChecks.length,
                    },
                    {
                      id: "all" as const,
                      label: language === "mm" ? "အားလုံး" : "All",
                      count: rowChecks.length,
                      show: true,
                    },
                  ] as Array<{
                    id: VerifyFilter;
                    label: string;
                    count: number;
                    show: boolean;
                    tone?: "danger" | "warn";
                  }>
                )
                  .filter((f) => f.show)
                  .map((f) => {
                    const active = verifyFilter === f.id;
                    const activeCls =
                      f.tone === "danger"
                        ? isLight
                          ? "bg-[#ff453a]/15 text-[#b42318] ring-1 ring-[#ff453a]/35"
                          : "bg-[#ff453a]/22 text-[#ff8a80] ring-1 ring-[#ff453a]/40"
                        : f.tone === "warn"
                        ? isLight
                          ? "bg-[#ff9f0a]/18 text-[#9a5200] ring-1 ring-[#ff9f0a]/40"
                          : "bg-[#ff9f0a]/22 text-[#ffd60a] ring-1 ring-[#ff9f0a]/40"
                        : isLight
                        ? "bg-[#10B981]/14 text-[#10B981] ring-1 ring-[#10B981]/35"
                        : "bg-[#10B981]/20 text-[#10B981] ring-1 ring-[#10B981]/40";
                    const idleCls = isLight
                      ? "bg-black/[0.04] text-[#3a3a3c] hover:bg-black/[0.08]"
                      : "bg-white/[0.06] text-[#d1d1d6] hover:bg-white/[0.11]";
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setVerifyFilter(f.id)}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[11.5px] font-semibold transition ${
                          active ? activeCls : idleCls
                        }`}
                      >
                        <span>{f.label}</span>
                        <span className="tabular-nums opacity-80">{f.count}</span>
                      </button>
                    );
                  })}
              </div>
            )}
            <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-4 space-y-2">
              {filteredRowChecks.length === 0 ? (
                <div className={`rounded-2xl px-4 py-6 text-center space-y-2 ${cardBg}`}>
                  <p className={`text-[13px] font-semibold ${inkPrimary}`}>
                    {rowChecks.length === 0
                      ? language === "mm"
                        ? "တိုက်စစ်ရန် row မရှိပါ"
                        : "No rows to check"
                      : language === "mm"
                      ? "ဒီ filter မှာ ပြစရာ row မရှိပါ"
                      : "No rows match this filter"}
                  </p>
                  {rowChecks.length > 0 && verifyFilter !== "all" && (
                    <button
                      type="button"
                      onClick={() => setVerifyFilter("all")}
                      className={`inline-flex h-8 items-center rounded-full px-3 text-[12px] font-semibold ${
                        isLight
                          ? "bg-black/[0.06] text-[#111113]"
                          : "bg-white/[0.1] text-[#f5f5f7]"
                      }`}
                    >
                      {language === "mm" ? `အားလုံး ပြမည် (${rowChecks.length})` : `Show all (${rowChecks.length})`}
                    </button>
                  )}
                </div>
              ) : (
                filteredRowChecks.map((check) => {
                  const chip = statusChip(check.status);
                  const scanWarn = hasScanIssue(check);
                  const needsAttention = scanWarn || check.status === "conflict" || check.status === "no-match";
                  const picked = pickedOptions.get(check.rowIndex);
                  const acknowledged = resolvedRows.has(check.rowIndex);
                  const adopted = adoptedOddsRows.has(check.rowIndex);
                  const skipped = skippedRows.has(check.rowIndex);
                  const settled = skipped || !needsAttention || Boolean(picked) || acknowledged || adopted;
                  const showOdds = check.scanned.handicap || check.scanned.awayOdds || check.scanned.goalLine || check.scanned.goalDown;
                  return (
                    <div
                      key={check.rowIndex}
                      className={`rounded-2xl p-3.5 space-y-2 ${
                        skipped
                          ? isLight
                            ? "bg-black/[0.03] opacity-70"
                            : "bg-white/[0.03] opacity-70"
                          : scanWarn && !settled
                          ? isLight
                            ? "bg-[#ff453a]/[0.06] ring-1 ring-[#ff453a]/35"
                            : "bg-[#ff453a]/[0.1] ring-1 ring-[#ff453a]/40"
                          : check.status === "conflict" && !settled
                          ? isLight
                            ? "bg-[#ff9f0a]/[0.06] ring-1 ring-[#ff9f0a]/30"
                            : "bg-[#ff9f0a]/[0.09] ring-1 ring-[#ff9f0a]/35"
                          : cardBg
                      }`}
                    >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className={`text-[12px] font-semibold tabular-nums ${inkMuted}`}>
                        #{check.rowIndex + 1}
                      </span>
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${chip.cls}`}>
                        {settled && needsAttention && <CircleCheck className="w-3 h-3" />}
                        {chip.label}
                      </span>
                    </div>

                    {(check.scanIssues?.length ||
                      check.consensusCheck === "diff" ||
                      check.nameCheck === "diff") && (
                      <div className="flex flex-wrap gap-1.5">
                        {(check.scanIssues ?? []).map((issue, issueIdx) => (
                          <span
                            key={`${issue.code}-${issue.field}-${issueIdx}`}
                            title={`${issue.field}: ${issue.detail}`}
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                              isLight
                                ? "bg-[#ff453a]/10 text-[#b42318]"
                                : "bg-[#ff453a]/18 text-[#ff8a80]"
                            }`}
                          >
                            <AlertTriangle className="w-3 h-3" />
                            {issueLabel(issue.code)}
                            {issue.field ? ` · ${issue.field}` : ""}
                          </span>
                        ))}
                        {check.consensusCheck === "diff" && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                              isLight
                                ? "bg-[#ff9f0a]/15 text-[#9a5200]"
                                : "bg-[#ff9f0a]/18 text-[#ffd60a]"
                            }`}
                          >
                            <Sparkles className="w-3 h-3" />
                            {issueLabel("consensus-diff")}
                            {check.consensusDiffFields?.length
                              ? ` · ${check.consensusDiffFields.join(", ")}`
                              : ""}
                          </span>
                        )}
                        {check.nameCheck === "diff" && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                              isLight
                                ? "bg-[#ff9f0a]/15 text-[#9a5200]"
                                : "bg-[#ff9f0a]/18 text-[#ffd60a]"
                            }`}
                          >
                            <ScanSearch className="w-3 h-3" />
                            {issueLabel("name-diff")}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Scanned row */}
                    <div className="space-y-0.5">
                      <div className={`text-[11px] font-semibold uppercase tracking-wide ${inkMuted}`}>
                        {language === "mm" ? "စာရွက်မှ ဖတ်ထားသည်" : "Scanned from sheet"}
                      </div>
                      <div className={`text-[13px] font-semibold ${inkPrimary}`}>
                        {check.scanned.homeTeam || "-"} <span className={inkMuted}>vs</span> {check.scanned.awayTeam || "-"}
                      </div>
                      <div className={`text-[11.5px] ${inkSecondary}`}>
                        {check.scanned.league || "-"}
                        {check.scanned.time ? ` · ${check.scanned.time}` : ""}
                      </div>
                      {showOdds && (
                        <div className={`font-mono text-[11.5px] tabular-nums ${inkSecondary}`}>
                          {formatOddsLine(check.scanned)}
                        </div>
                      )}
                      {check.nameCheck === "diff" &&
                        (() => {
                          const altHome =
                            check.nameAltHome &&
                            String(check.nameAltHome).trim() !== String(check.scanned.homeTeam || "").trim()
                              ? String(check.nameAltHome).trim()
                              : "";
                          const altAway =
                            check.nameAltAway &&
                            String(check.nameAltAway).trim() !== String(check.scanned.awayTeam || "").trim()
                              ? String(check.nameAltAway).trim()
                              : "";
                          if (!altHome && !altAway) return null;
                          return (
                            <div className={`text-[11px] ${inkMuted}`}>
                              {language === "mm" ? "နှစ်ခါဖတ်ရလဒ် — " : "Second read — "}
                              {altHome && altAway ? (
                                <>
                                  {altHome} <span>vs</span> {altAway}
                                </>
                              ) : altHome ? (
                                <>Home: {altHome}</>
                              ) : (
                                <>Away: {altAway}</>
                              )}
                            </div>
                          );
                        })()}
                      <div className="pt-0.5">
                        <button
                          type="button"
                          onClick={() => togglePriceEditor(check.rowIndex)}
                          className={`text-[11px] font-semibold underline decoration-dotted underline-offset-2 ${
                            isLight ? "text-[#0a66c2]" : "text-[#7ab8ff]"
                          }`}
                        >
                          {openPriceEditors.has(check.rowIndex)
                            ? language === "mm"
                              ? "ကြေး ပြင်ခြင်း ပိတ်"
                              : "Close price editor"
                            : language === "mm"
                            ? "ကြေး လက်ဖြင့် ပြင်မည်"
                            : "Edit prices"}
                        </button>
                      </div>
                      {openPriceEditors.has(check.rowIndex) && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1">
                          {PRICE_EDIT_FIELDS.map(({ key, label }) => (
                            <label key={key} className="flex flex-col gap-0.5">
                              <span className={`text-[10px] font-semibold ${inkMuted}`}>{label}</span>
                              <input
                                type="text"
                                value={priceValueFor(check, key)}
                                disabled={saving}
                                onChange={(e) => updatePriceEdit(check.rowIndex, key, e.target.value)}
                                className={`h-8 rounded-lg border px-2 font-mono text-[11.5px] tabular-nums focus:outline-none focus:ring-2 ${inputBg}`}
                              />
                            </label>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 555mix match */}
                    {check.match ? (
                      <div className={`space-y-0.5 rounded-xl px-2.5 py-2 ${isLight ? "bg-white/70" : "bg-black/20"}`}>
                        <div className={`text-[11px] font-semibold uppercase tracking-wide ${greenText}`}>
                          {language === "mm" ? "555mix တိုက်စစ်" : "555mix match"}
                        </div>
                        <div className={`text-[13px] font-semibold ${inkPrimary}`}>
                          {check.match.homeTeam} <span className={inkMuted}>vs</span> {check.match.awayTeam}
                        </div>
                        <div className={`text-[11.5px] ${inkSecondary}`}>
                          {check.match.league || check.match.leagueEn || "-"}
                          {check.match.time ? ` · ${check.match.time}` : ""}
                        </div>
                        <div className={`font-mono text-[11.5px] tabular-nums ${inkSecondary}`}>
                          {formatOddsLine({
                            league: check.match.league,
                            time: check.match.time,
                            homeTeam: check.match.homeTeam,
                            awayTeam: check.match.awayTeam,
                            handicap: check.match.handicap,
                            awayOdds: check.match.awayOdds,
                            goalLine: check.match.goalLine,
                            goalDown: check.match.goalDown,
                          })}
                        </div>
                        {check.status === "conflict" && (
                          <div className={`text-[11.5px] font-semibold ${isLight ? "text-[#b42318]" : "text-[#ff8a80]"}`}>
                            {conflictLabel(check.conflictReason)}
                          </div>
                        )}
                      </div>
                    ) : needsAttention ? (
                      <div className={`text-[11.5px] ${inkMuted}`}>
                        {language === "mm"
                          ? "ဒီ row အတွက် 555mix ပွဲ မတွေ့ပါ — 555mix ပွဲစာရင်းထဲက ရွေးနိုင်သည်။ မရွေးလည်း Confirm ရင် စာရွက်ပေါ်က ဖတ်ထားတာကို Local Odds Sheet ထဲ ထည့်မည်။"
                          : "No 555mix fixture matched this row — you can pick one from today's 555mix list. If you leave it, Confirm still saves the scanned reading to Local Odds Sheet."}
                      </div>
                    ) : null}
                    {needsAttention && !settled && (
                      <div className={`text-[11px] ${inkMuted}`}>
                        {language === "mm"
                          ? "Confirm ရင် ဒီ row ကို စာရွက်အတိုင်း Local Odds Sheet ထဲ ထည့်မည်။ မလိုပါက အောက်က Skip ကို အမှန်ခြစ်ပါ။"
                          : "On Confirm this row is still added to Local Odds Sheet as scanned. Tick Skip below if you do not want it."}
                      </div>
                    )}

                    {/* Resolution controls for attention rows */}
                    {needsAttention && (
                      <div className="space-y-2 pt-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className={`text-[11.5px] font-medium ${inkSecondary}`}>
                            {language === "mm" ? "555mix ပွဲ ရွေးပါ" : "Pick 555mix fixture"}
                          </label>
                          <select
                            value={picked?.id ?? ""}
                            disabled={saving || mix555Options.length === 0}
                            onChange={(e) => pickOptionForRow(check.rowIndex, e.target.value)}
                            className={`min-w-0 flex-1 h-9 rounded-full border px-3 text-[12px] focus:outline-none focus:ring-2 ${inputBg}`}
                          >
                            <option value="">{language === "mm" ? "— မရွေးထား —" : "— none —"}</option>
                            {mix555Options.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.league} · {opt.homeTeam} vs {opt.awayTeam}
                                {opt.time ? ` · ${opt.time}` : ""}
                              </option>
                            ))}
                          </select>
                        </div>
                        {check.status === "conflict" && check.match && (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => adopt555Odds(check.rowIndex)}
                              disabled={saving}
                              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition ${
                                adopted
                                  ? isLight
                                    ? "bg-[#10B981]/15 text-[#10B981]"
                                    : "bg-[#10B981]/20 text-[#10B981]"
                                  : isLight
                                  ? "bg-black/[0.05] text-[#3a3a3c] hover:bg-black/[0.09]"
                                  : "bg-white/[0.08] text-[#d1d1d6] hover:bg-white/[0.14]"
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                              {language === "mm" ? "555mix ကြေးကို ယူမည်" : "Use 555mix odds"}
                            </button>
                          </div>
                        )}
                        <label className={`flex items-start gap-2 text-[12px] cursor-pointer ${inkSecondary}`}>
                          <input
                            type="checkbox"
                            checked={acknowledged}
                            disabled={saving}
                            onChange={() => toggleRowResolved(check.rowIndex)}
                            className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#10B981]"
                          />
                          <span>
                            {language === "mm"
                              ? "စစ်ပြီးပါပြီ — စာရွက်ပေါ်က ဖတ်ထားတာကို အတည်ပြုသည်"
                              : "I checked this row — confirm the scanned reading is correct"}
                          </span>
                        </label>
                      </div>
                    )}
                    <label className={`flex items-center gap-2 text-[11.5px] cursor-pointer ${skipped ? (isLight ? "text-[#b42318]" : "text-[#ff8a80]") : inkMuted}`}>
                      <input
                        type="checkbox"
                        checked={skipped}
                        disabled={saving}
                        onChange={() => toggleRowSkip(check.rowIndex)}
                        className="h-4 w-4 shrink-0 rounded accent-[#ff453a]"
                      />
                      <span>
                        {language === "mm"
                          ? "ဒီ row ကို မသိမ်းပါ (Confirm ရင် ချန်မည်)"
                          : "Skip this row (do not save on Confirm)"}
                      </span>
                    </label>
                  </div>
                );
                })
              )}
            </div>
          </>
        ) : (
          <>
            {/* Select-all toolbar */}
            {items.length > 0 && (
              <div className={`flex shrink-0 items-center justify-between gap-2 px-4 py-2.5 sm:px-5 border-b text-[12.5px] ${hairline}`}>
                <button
                  type="button"
                  onClick={toggleAll}
                  disabled={saving}
                  className={`inline-flex h-8 items-center gap-1.5 font-semibold transition ${inkSecondary}`}
                >
                  <CheckCheck className={`w-4 h-4 ${greenText}`} />
                  {allSelected
                    ? language === "mm"
                      ? "အားလုံး ပယ်ဖျက်"
                      : "Deselect all"
                    : language === "mm"
                    ? "အားလုံး ရွေး"
                    : "Select all"}
                </button>
                <span className={`tabular-nums ${inkMuted}`}>
                  {selectedItems.length} / {items.length} {language === "mm" ? "ရွေးထား" : "selected"}
                </span>
              </div>
            )}
            <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-4 space-y-2">
              {items.length === 0 ? (
                <div className={`rounded-2xl px-4 py-6 text-center ${cardBg}`}>
                  <p className={`text-[13px] font-semibold ${inkPrimary}`}>
                    {language === "mm" ? "နာမည် alias ပြင်စရာ မတွေ့ပါ" : "No name-alias fixes needed"}
                  </p>
                </div>
              ) : (
                items.map((item) => {
                  const checked = selectedIds.has(item.id);
                  const pct = Math.round(item.confidence * 100);
                  return (
                    <label
                      key={item.id}
                      className={`flex items-start gap-3 rounded-2xl p-3.5 cursor-pointer transition ${
                        checked
                          ? isLight
                            ? "bg-[#10B981]/[0.08] ring-1 ring-[#10B981]/30"
                            : "bg-[#10B981]/[0.12] ring-1 ring-[#10B981]/35"
                          : isLight
                          ? "bg-black/[0.03] hover:bg-black/[0.055]"
                          : "bg-white/[0.04] hover:bg-white/[0.07]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={saving}
                        onChange={() => toggleItem(item.id)}
                        className="mt-1 h-4 w-4 shrink-0 rounded accent-[#10B981]"
                      />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px]">
                          <span
                            className={`font-semibold rounded-full px-2.5 py-0.5 text-[12px] ${
                              isLight
                                ? "bg-[#ff9f0a]/15 text-[#7c4000]"
                                : "bg-[#ff9f0a]/18 text-[#ffd60a]"
                            }`}
                          >
                            {item.scannedName}
                          </span>
                          <ArrowRight className={`w-3.5 h-3.5 shrink-0 ${inkMuted}`} />
                          <span className={`font-bold ${inkPrimary}`}>
                            {item.canonicalTeam}
                          </span>
                          {item.engName && item.engName !== item.canonicalTeam && (
                            <span className={`text-[12.5px] ${inkSecondary}`}>
                              ({item.engName})
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                          <span className={inkMuted}>{item.canonicalLeague}</span>
                          {!item.leagueInLocal && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${
                                isLight
                                  ? "bg-[#ff9f0a]/15 text-[#9a5200]"
                                  : "bg-[#ff9f0a]/18 text-[#ffd60a]"
                              }`}
                            >
                              {language === "mm" ? "လိဂ်အသစ်" : "new league"}
                            </span>
                          )}
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold tabular-nums ${
                              item.source === "mix555-pair"
                                ? isLight
                                  ? "bg-black/[0.06] text-[#111113]"
                                  : "bg-white/[0.1] text-[#f5f5f7]"
                                : isLight
                                ? "bg-black/[0.045] text-[#3a3a3c]"
                                : "bg-white/[0.07] text-[#d1d1d6]"
                            }`}
                          >
                            {item.source === "mix555-pair"
                              ? language === "mm"
                                ? "ပွဲတွဲတိုက်စစ်"
                                : "Match pair"
                              : "555mix Catalog"}{" "}
                            · {pct}%
                          </span>
                        </div>
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </>
        )}

        {/* Footer */}
        <div
          className={`flex shrink-0 flex-wrap items-center justify-between gap-2.5 px-4 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-5 sm:pb-3.5 border-t ${hairline}`}
        >
          <span className={`text-[12px] ${inkMuted}`}>
            {excludedRowIndices.length > 0
              ? language === "mm"
                ? `စစ်ဆေးပြီးသား ${saveRowCount} ပွဲသာ Local Odds Sheet ထဲ ထည့်မည် — မသေချာ/မှားယွင်း/ထပ်နေသော ${excludedRowIndices.length} ပွဲကို ချန်ထားပါမည်။`
                : `Saves ${saveRowCount} verified row${saveRowCount === 1 ? "" : "s"} only — holds back ${excludedRowIndices.length} unverified/invalid/duplicate row${excludedRowIndices.length === 1 ? "" : "s"}.`
              : unresolvedRisky.length > 0
              ? language === "mm"
                ? `သတိပြုရန် ${unresolvedRisky.length} ပွဲ ရှိသေးသည် — စစ်ဆေးပြီးမှ Confirm နှိပ်ပါ။`
                : `${unresolvedRisky.length} row${unresolvedRisky.length === 1 ? "" : "s"} still need attention — review before confirming.`
              : language === "mm"
              ? `Confirm နှိပ်မှ စစ်ဆေးပြီးသား row ${saveRowCount} ခု Local Odds Sheet ထဲ ဝင်ပါမည်။`
              : `Confirm adds ${saveRowCount} verified row${saveRowCount === 1 ? "" : "s"} to Local Odds Sheet.`}
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onSkip}
              disabled={saving}
              className={`inline-flex h-10 items-center justify-center rounded-full px-4 text-[12.5px] font-semibold transition active:scale-[0.98] disabled:opacity-50 ${
                isLight
                  ? "bg-black/[0.05] text-[#3a3a3c] hover:bg-black/[0.09]"
                  : "bg-white/[0.08] text-[#d1d1d6] hover:bg-white/[0.14]"
              }`}
            >
              {language === "mm" ? "ပယ်ဖျက်မည်" : "Discard"}
            </button>
            <button
              type="button"
              onClick={() => onApprove(selectedItems, buildRowFixes(), excludedRowIndices)}
              disabled={!canConfirm}
              className="liquid-active-item inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-5 text-[12.5px] font-semibold transition active:scale-[0.98] disabled:opacity-40"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              {language === "mm"
                ? excludedRowIndices.length > 0
                  ? `Confirm & သိမ်းမည် (${saveRowCount}/${draftRowCount})`
                  : `Confirm & Local ထဲထည့် (${saveRowCount})`
                : excludedRowIndices.length > 0
                ? `Confirm & save (${saveRowCount}/${draftRowCount})`
                : `Confirm & add (${saveRowCount})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
