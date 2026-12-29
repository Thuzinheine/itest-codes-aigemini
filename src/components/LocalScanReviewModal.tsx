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
  const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const inkSecondary = isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]";
  const inkMuted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const hairline = isLight ? "border-black/[0.06]" : "border-white/[0.07]";
  const greenText = isLight ? "text-[#047857]" : "text-[#6ee7b7]";
  const warnText = isLight ? "text-[#9a5200]" : "text-[#ffd60a]";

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
                  ? "555mix နဲ့ တိုက်စစ်တွေ့ရှိချက်များကို အတည်ပြုပါ"
                  : "Confirm 555mix matches for Local Scan"}
              </span>
            </h3>
            <p className={`text-[12px] leading-relaxed ${inkSecondary}`}>
              {language === "mm"
                ? "ရွေးထားတဲ့ စာရွက်အခေါ်အဝေါ်တွေကို Team Names → Local (Scan / OCR) ထဲ Alias အဖြစ်သိမ်းပြီး Local Baseline နဲ့ ချိတ်ပေးပါမယ် (555mix API ကို မထိပါ)။"
                : "Approved spellings are saved as aliases under Team Names → Local (Scan / OCR) and applied to Local Baseline without modifying the 555mix API catalog."}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11.5px]">
              {autoLinkedPairs > 0 && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${
                    isLight
                      ? "bg-[#10B981]/12 text-[#047857]"
                      : "bg-[#10B981]/18 text-[#6ee7b7]"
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
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${
                    isLight
                      ? "bg-black/[0.06] text-[#111113]"
                      : "bg-white/[0.1] text-[#f5f5f7]"
                  }`}
                >
                  <Link2 className="w-3 h-3" />
                  {language === "mm" ? `ပွဲတွဲတိုက်စစ် ${counts.pair}` : `Match pair ${counts.pair}`}
                </span>
              )}
              {counts.catalog > 0 && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${
                    isLight
                      ? "bg-[#ff9f0a]/15 text-[#9a5200]"
                      : "bg-[#ff9f0a]/18 text-[#ffd60a]"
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
            className={`inline-flex h-10 w-10 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-40 ${
              isLight ? "bg-black/[0.05] text-[#3a3a3c] hover:bg-black/[0.09]" : "bg-white/[0.08] text-[#d1d1d6] hover:bg-white/[0.14]"
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Select-all toolbar */}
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

        {/* List */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-4 space-y-2">
          {items.map((item) => {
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
          })}
        </div>

        {/* Footer */}
        <div
          className={`flex shrink-0 flex-wrap items-center justify-between gap-2.5 px-4 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-5 sm:pb-3.5 border-t ${hairline}`}
        >
          {!signedIn ? (
            <span className={`text-[12px] ${warnText}`}>
              {language === "mm"
                ? "Sign-in မဝင်ရသေးလို့ ဒီ scan result ထဲပဲ အရင်ပြောင်းထားပါမယ်။"
                : "Not signed in — applies to this scan result locally."}
            </span>
          ) : (
            <span className={`text-[12px] ${inkMuted}`}>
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
              className={`inline-flex h-10 items-center justify-center rounded-full px-4 text-[12.5px] font-semibold transition active:scale-[0.98] disabled:opacity-50 ${
                isLight
                  ? "bg-black/[0.05] text-[#3a3a3c] hover:bg-black/[0.09]"
                  : "bg-white/[0.08] text-[#d1d1d6] hover:bg-white/[0.14]"
              }`}
            >
              {language === "mm" ? "ကျော်သွားမည်" : "Skip"}
            </button>
            <button
              type="button"
              onClick={() => onApprove(selectedItems)}
              disabled={saving || selectedItems.length === 0}
              className="liquid-active-item inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-5 text-[12.5px] font-semibold transition active:scale-[0.98] disabled:opacity-40"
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
