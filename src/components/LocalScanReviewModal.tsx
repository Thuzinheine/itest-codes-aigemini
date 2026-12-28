import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, CheckCheck, Link2, Loader2, Sparkles, X } from "lucide-react";
import type { LocalMix555ReviewItem } from "../../lib/local-mix555-match.ts";

export interface LocalScanReviewModalProps {
  open: boolean;
  items: LocalMix555ReviewItem[];
  autoLinkedPairs: number;
  saving: boolean;
  signedIn: boolean;
  isLight: boolean;
  language: "mm" | "en";
  onSkip: () => void;
  onApprove: (selectedItems: LocalMix555ReviewItem[]) => void;
}

export function LocalScanReviewModal({
  open,
  items,
  autoLinkedPairs,
  saving,
  signedIn,
  isLight,
  language,
  onSkip,
  onApprove,
}: LocalScanReviewModalProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!open) return;
    setSelectedIds(new Set(items.filter((i) => i.selected).map((i) => i.id)));
  }, [open, items]);

  const counts = useMemo(() => {
    let pair = 0;
    let catalog = 0;
    for (const item of items) {
      if (item.source === "mix555-pair") pair += 1;
      else catalog += 1;
    }
    return { pair, catalog };
  }, [items]);

  if (!open || items.length === 0) return null;

  const selectedItems = items.filter((i) => selectedIds.has(i.id));
  const allSelected = selectedItems.length === items.length;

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))]"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onSkip();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="local-scan-review-title"
        className={`w-full max-w-2xl max-h-[calc(100dvh-2rem-env(safe-area-inset-top))] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${
          isLight ? "bg-white border-slate-200" : "bg-slate-900 border-slate-700"
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-start justify-between gap-3 px-4 py-3.5 sm:px-5 border-b ${
            isLight ? "border-slate-200 bg-slate-50/70" : "border-slate-800 bg-slate-950/60"
          }`}
        >
          <div className="min-w-0 space-y-1">
            <h3
              id="local-scan-review-title"
              className={`flex items-center gap-2 text-base font-bold ${
                isLight ? "text-slate-900" : "text-white"
              }`}
            >
              <Sparkles className="w-4 h-4 text-warn shrink-0" />
              <span>
                {language === "mm"
                  ? "555mix နဲ့ တိုက်စစ်တွေ့ရှိချက်များကို အတည်ပြုပါ"
                  : "Confirm 555mix matches for Local Scan"}
              </span>
            </h3>
            <p className={`text-xs leading-relaxed ${isLight ? "text-slate-600" : "text-slate-300"}`}>
              {language === "mm"
                ? `ရွေးထားတဲ့ စာရွက်အခေါ်အဝေါ်တွေကို Team Names → Local (Scan / OCR) ထဲ Alias အဖြစ်သိမ်းပြီး Local Baseline နဲ့ ချိတ်ပေးပါမယ် (555mix API ကို မထိပါ)။`
                : `Approved spellings are saved as aliases under Team Names → Local (Scan / OCR) and applied to Local Baseline without modifying the 555mix API catalog.`}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
              {autoLinkedPairs > 0 && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold ${
                    isLight
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  }`}
                >
                  <Check className="w-3 h-3" />
                  {language === "mm"
                    ? `အလိုအလျောက်ချိတ်ပြီး ${autoLinkedPairs} ပွဲ`
                    : `${autoLinkedPairs} pair${autoLinkedPairs === 1 ? "" : "s"} auto-linked`}
                </span>
              )}
              {counts.pair > 0 && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold ${
                    isLight
                      ? "border-sky-200 bg-sky-50 text-sky-700"
                      : "border-sky-500/30 bg-sky-500/10 text-sky-300"
                  }`}
                >
                  <Link2 className="w-3 h-3" />
                  {language === "mm" ? `ပွဲတွဲတိုက်စစ် ${counts.pair}` : `Match pair ${counts.pair}`}
                </span>
              )}
              {counts.catalog > 0 && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold ${
                    isLight
                      ? "border-amber-200 bg-amber-50 text-amber-800"
                      : "border-amber-500/30 bg-amber-500/10 text-warn"
                  }`}
                >
                  {language === "mm" ? `Catalog ${counts.catalog}` : `Catalog ${counts.catalog}`}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onSkip}
            disabled={saving}
            aria-label={language === "mm" ? "ပိတ်ရန်" : "Close"}
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition disabled:opacity-40 ${
              isLight ? "text-slate-500 hover:bg-slate-200" : "text-slate-400 hover:bg-slate-800"
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Select-all toolbar */}
        <div
          className={`flex items-center justify-between gap-2 px-4 py-2 sm:px-5 border-b text-xs ${
            isLight ? "border-slate-200 bg-white" : "border-slate-800 bg-slate-900"
          }`}
        >
          <button
            type="button"
            onClick={toggleAll}
            disabled={saving}
            className={`inline-flex items-center gap-1.5 font-semibold transition ${
              isLight ? "text-slate-700 hover:text-slate-950" : "text-slate-200 hover:text-white"
            }`}
          >
            <CheckCheck className="w-3.5 h-3.5 text-good" />
            {allSelected
              ? language === "mm"
                ? "အားလုံး ပယ်ဖျက်"
                : "Deselect all"
              : language === "mm"
              ? "အားလုံး ရွေး"
              : "Select all"}
          </button>
          <span className={`tabular-nums ${isLight ? "text-slate-500" : "text-slate-400"}`}>
            {selectedItems.length} / {items.length} {language === "mm" ? "ရွေးထား" : "selected"}
          </span>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-2">
          {items.map((item) => {
            const checked = selectedIds.has(item.id);
            const pct = Math.round(item.confidence * 100);
            return (
              <label
                key={item.id}
                className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition ${
                  checked
                    ? isLight
                      ? "border-emerald-300 bg-emerald-50/50"
                      : "border-emerald-500/40 bg-emerald-500/10"
                    : isLight
                    ? "border-slate-200 bg-white hover:bg-slate-50"
                    : "border-slate-800 bg-slate-950/50 hover:bg-slate-800/50"
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={saving}
                  onChange={() => toggleItem(item.id)}
                  className="mt-1 h-4 w-4 shrink-0 rounded accent-emerald-500"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                    <span
                      className={`font-semibold rounded px-1.5 py-0.5 text-xs ${
                        isLight
                          ? "bg-amber-100 text-amber-900"
                          : "bg-amber-500/15 text-warn"
                      }`}
                    >
                      {item.scannedName}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 opacity-50 shrink-0" />
                    <span className={`font-bold ${isLight ? "text-slate-900" : "text-white"}`}>
                      {item.canonicalTeam}
                    </span>
                    {item.engName && item.engName !== item.canonicalTeam && (
                      <span className={`text-xs ${isLight ? "text-slate-600" : "text-slate-300"}`}>
                        ({item.engName})
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className={isLight ? "text-slate-500" : "text-slate-400"}>
                      {item.canonicalLeague}
                    </span>
                    {!item.leagueInLocal && (
                      <span
                        className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${
                          isLight
                            ? "border-amber-200 bg-amber-50 text-amber-800"
                            : "border-amber-500/30 bg-amber-500/10 text-warn"
                        }`}
                      >
                        {language === "mm" ? "လိဂ်အသစ်" : "new league"}
                      </span>
                    )}
                    <span
                      className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${
                        item.source === "mix555-pair"
                          ? isLight
                            ? "border-sky-200 bg-sky-50 text-sky-700"
                            : "border-sky-500/30 bg-sky-500/10 text-sky-300"
                          : isLight
                          ? "border-slate-200 bg-slate-100 text-slate-600"
                          : "border-slate-700 bg-slate-800 text-slate-300"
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
          })}
        </div>

        {/* Footer */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5 border-t ${
            isLight ? "border-slate-200 bg-slate-50/70" : "border-slate-800 bg-slate-950/60"
          }`}
        >
          {!signedIn ? (
            <span className={`text-[11px] ${isLight ? "text-amber-700" : "text-warn"}`}>
              {language === "mm"
                ? "Sign-in မဝင်ရသေးလို့ ဒီ scan result ထဲပဲ အရင်ပြောင်းထားပါမယ်။"
                : "Not signed in — applies to this scan result locally."}
            </span>
          ) : (
            <span className={`text-[11px] ${isLight ? "text-slate-500" : "text-slate-400"}`}>
              {language === "mm"
                ? "OCR အမှားပါရင် အမှန်ခြစ်ဖြုတ်ပြီးမှ သိမ်းပါ။"
                : "Uncheck any OCR misread before saving."}
            </span>
          )}
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onSkip}
              disabled={saving}
              className={`inline-flex h-10 items-center justify-center rounded-xl border px-3.5 text-xs font-semibold transition disabled:opacity-50 ${
                isLight
                  ? "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  : "border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
              }`}
            >
              {language === "mm" ? "ကျော်သွားမည်" : "Skip"}
            </button>
            <button
              type="button"
              onClick={() => onApprove(selectedItems)}
              disabled={saving || selectedItems.length === 0}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-fill px-4 text-xs font-bold text-on-fill transition hover:opacity-90 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              {language === "mm"
                ? `ရွေးထားတာ သိမ်းမည် (${selectedItems.length})`
                : `Save & apply (${selectedItems.length})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
