import React, { useEffect, useId, useRef } from "react";
import { Check, RefreshCw, Save, Sparkles, X } from "lucide-react";
import { LeagueBadge } from "./LeagueBadge";

export interface MissingTeamReviewRow {
  id: string;
  selected: boolean;
  sourceLeague: string;
  sourceName: string;
  league: string;
  burmese: string;
  name: string;
  aliasesText: string;
}

interface MissingTeamsModalProps {
  open: boolean;
  isLight: boolean;
  language: "mm" | "en";
  loading: boolean;
  saving: boolean;
  signedIn: boolean;
  error: string | null;
  leagues: string[];
  items: MissingTeamReviewRow[];
  canSwitchOpenRouter?: boolean;
  resolveBadgeFile?: (league: string) => string | null;
  onClose: () => void;
  onRetry: () => void;
  onSwitchOpenRouter?: () => void;
  onSignIn: () => void;
  onToggleItem: (id: string) => void;
  onToggleAll: (selected: boolean) => void;
  onChangeItem: (
    id: string,
    patch: Partial<Pick<MissingTeamReviewRow, "league" | "burmese" | "name" | "aliasesText">>
  ) => void;
  onSaveSelected: () => void;
}

/**
 * Editable review dialog for batch-resolving missing clubs from Scan Result
 * into curated Burmese/English team-registry entries before saving to Firestore.
 */
export function MissingTeamsModal(props: MissingTeamsModalProps) {
  const {
    open,
    isLight,
    language,
    loading,
    saving,
    signedIn,
    error,
    leagues,
    items,
    canSwitchOpenRouter,
  } = props;
  const titleId = useId().replace(/:/g, "");
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) {
        event.preventDefault();
        props.onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previousFocus?.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, saving]);

  if (!open) return null;

  const selectedCount = items.filter(
    (row) => row.selected && row.league.trim() && row.burmese.trim()
  ).length;
  const allSelected = items.length > 0 && items.every((row) => row.selected);
  const canSave = !loading && !saving && signedIn && selectedCount > 0;

  const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const inkSecondary = isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]";
  const inkMuted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const hairline = isLight ? "border-black/[0.06]" : "border-white/[0.07]";

  const inputClass = `w-full rounded-xl px-3 py-2 text-[12.5px] border border-transparent focus:outline-none focus:ring-2 focus:ring-focus/40 disabled:opacity-60 transition ${
    isLight
      ? "bg-black/[0.045] text-[#111113] placeholder:text-[#6e6e73] focus:bg-white focus:border-black/[0.14]"
      : "bg-white/[0.07] text-[#f5f5f7] placeholder:text-[#8e8e93] focus:bg-white/[0.1] focus:border-white/[0.2]"
  }`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4 backdrop-blur-[4px]"
      role="presentation"
      onClick={() => {
        if (!saving) props.onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`liquid-glass-sheet flex max-h-[88dvh] sm:max-h-[calc(100dvh-2rem)] w-full max-w-3xl flex-col rounded-t-[28px] sm:rounded-3xl overflow-hidden ${inkPrimary}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 justify-center pt-2.5 pb-0.5 sm:hidden">
          <span aria-hidden="true" className={`h-1 w-10 rounded-full ${isLight ? "bg-black/20" : "bg-white/25"}`} />
        </div>

        {/* Header */}
        <div className={`flex shrink-0 items-start justify-between gap-3 border-b px-4 py-3.5 sm:px-5 sm:py-4 ${hairline}`}>
          <div className="min-w-0 space-y-0.5">
            <h3 id={titleId} className="text-[15px] sm:text-base font-bold leading-snug tracking-tight">
              {language === "mm"
                ? "မရှိသေးတဲ့ အသင်းများ Eng/MM ပြင်ဆင်ပြီး သိမ်းရန်"
                : "Fill missing teams (Eng/MM)"}
            </h3>
            <p className={`text-[12px] leading-snug ${inkMuted}`}>
              {language === "mm"
                ? "AI အကြံပြုထားသော လိဂ်နှင့် Eng/MM နာမည်များကို စစ်ဆေးပြင်ဆင်ပြီးမှ သိမ်းနိုင်ပါသည်။"
                : "Review and edit the suggested leagues and Eng/MM names before saving to your registry."}
            </p>
          </div>
          <button
            type="button"
            onClick={props.onClose}
            disabled={saving}
            aria-label={language === "mm" ? "ပိတ်ရန်" : "Close"}
            className={`inline-flex h-10 w-10 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-50 ${
              isLight ? "bg-black/[0.05] text-[#3a3a3c] hover:bg-black/[0.09]" : "bg-white/[0.08] text-[#d1d1d6] hover:bg-white/[0.14]"
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3.5 sm:px-5 sm:py-4 space-y-3">
          {!signedIn && (
            <div
              className={`rounded-2xl p-3.5 text-[12.5px] space-y-2 ${
                isLight
                  ? "bg-[#ff9f0a]/12 text-[#7c4000]"
                  : "bg-[#ff9f0a]/15 text-[#ffd60a]"
              }`}
            >
              <p>
                {language === "mm"
                  ? "ဖုန်းနဲ့ ကွန်ပျူတာ အကုန် sync ဖြစ်အောင် သိမ်းဖို့ Google Account ဝင်ပေးပါ။"
                  : "Sign in with Google to save team changes across all your devices."}
              </p>
              <button
                type="button"
                onClick={props.onSignIn}
                className="liquid-active-item h-9 rounded-full px-4 text-[12.5px] font-semibold transition active:scale-[0.98]"
              >
                {language === "mm" ? "Google နဲ့ ဝင်မည်" : "Sign in with Google"}
              </button>
            </div>
          )}

          {loading ? (
            <div className="flex flex-col items-center justify-center py-14 gap-3 text-center">
              <div className="scan-btn-orbit scan-btn-orbit-both h-12 rounded-full overflow-hidden">
                <span className="scan-btn-inner px-5">
                  <Sparkles className="w-4 h-4 animate-spin" />
                  <span className="text-[13.5px] font-semibold">
                    {language === "mm"
                      ? "Eng/MM နာမည်များ ရှာဖွေနေသည်..."
                      : "Resolving Eng/MM names..."}
                  </span>
                </span>
              </div>
              <p className={`text-[12px] ${inkMuted}`}>
                {language === "mm"
                  ? "ယနေ့ Live ပွဲစဉ်များနှင့် တိုက်ဆိုင်စစ်ဆေးနေပါသည်"
                  : "Matching against today's live competitions"}
              </p>
            </div>
          ) : error ? (
            <div
              className={`rounded-2xl p-4 space-y-3 text-[12.5px] ${
                isLight
                  ? "bg-[#EF4444]/[0.08] text-[#EF4444]"
                  : "bg-[#EF4444]/[0.14] text-[#EF4444]"
              }`}
            >
              <p className="break-words">{error}</p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={props.onRetry}
                  className="liquid-active-item inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold transition active:scale-[0.98]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {language === "mm" ? "ထပ်ကြိုးစားမည်" : "Try again"}
                </button>
                {canSwitchOpenRouter && props.onSwitchOpenRouter && (
                  <button
                    type="button"
                    onClick={props.onSwitchOpenRouter}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold transition active:scale-[0.98] ${
                      isLight
                        ? "bg-black/[0.06] text-[#111113] hover:bg-black/[0.1]"
                        : "bg-white/[0.1] text-[#f5f5f7] hover:bg-white/[0.15]"
                    }`}
                  >
                    {language === "mm" ? "OpenRouter ဖြင့် ထပ်စမ်းမည်" : "Retry with OpenRouter"}
                  </button>
                )}
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className={`py-10 text-center text-[13px] ${inkMuted}`}>
              {language === "mm"
                ? "ထည့်ရန် မရှိသေးသော အသင်း မတွေ့ပါ။"
                : "No missing teams to review."}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 pb-1">
                <button
                  type="button"
                  onClick={() => props.onToggleAll(!allSelected)}
                  disabled={saving}
                  className={`inline-flex h-9 items-center gap-2 rounded-full px-3 text-[12.5px] font-semibold transition ${
                    isLight
                      ? "text-[#3a3a3c] hover:bg-black/[0.05]"
                      : "text-[#d1d1d6] hover:bg-white/[0.07]"
                  }`}
                >
                  <span
                    className={`inline-flex h-4 w-4 items-center justify-center rounded border transition ${
                      allSelected
                        ? "border-transparent bg-[#10B981] text-white"
                        : isLight
                        ? "border-black/25 bg-white"
                        : "border-white/30 bg-white/[0.06]"
                    }`}
                  >
                    {allSelected && <Check className="w-3 h-3" />}
                  </span>
                  {allSelected
                    ? language === "mm"
                      ? "အားလုံး ဖြုတ်မည်"
                      : "Deselect all"
                    : language === "mm"
                    ? "အားလုံး ရွေးမည်"
                    : "Select all"}
                </button>
                <span className={`text-[12px] tabular-nums ${inkMuted}`}>
                  {language === "mm"
                    ? `စုစုပေါင်း ${items.length} သင်း`
                    : `${items.length} team${items.length === 1 ? "" : "s"}`}
                </span>
              </div>

              <datalist id="missing-teams-leagues">
                {leagues.map((l) => (
                  <option key={l} value={l} />
                ))}
              </datalist>

              <div className="space-y-2.5">
                {items.map((row) => (
                  <div
                    key={row.id}
                    className={`rounded-2xl p-3.5 transition ${
                      row.selected
                        ? isLight
                          ? "bg-white/75 ring-1 ring-black/[0.08]"
                          : "bg-white/[0.06] ring-1 ring-white/[0.1]"
                        : isLight
                        ? "bg-black/[0.025] opacity-60"
                        : "bg-white/[0.03] opacity-60"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={row.selected}
                        disabled={saving}
                        onClick={() => props.onToggleItem(row.id)}
                        className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition focus:outline-none focus:ring-2 focus:ring-focus ${
                          row.selected
                            ? "border-transparent bg-[#10B981] text-white"
                            : isLight
                            ? "border-black/25 bg-white"
                            : "border-white/30 bg-white/[0.06]"
                        }`}
                      >
                        {row.selected && <Check className="w-3.5 h-3.5" />}
                      </button>

                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <LeagueBadge
                              league={row.league || row.sourceLeague}
                              file={props.resolveBadgeFile?.(row.league || row.sourceLeague)}
                              size={16}
                              isLight={isLight}
                            />
                            <span className={inkMuted}>
                              {language === "mm" ? "မူရင်း Scan:" : "Scanned:"}{" "}
                              <span className={`font-semibold ${inkPrimary}`}>
                                {row.sourceName || "—"}
                              </span>
                              {row.sourceLeague ? ` · ${row.sourceLeague}` : ""}
                            </span>
                          </span>
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <label className="space-y-1">
                            <span className={`block text-[11.5px] font-medium ${inkSecondary}`}>
                              {language === "mm" ? "လိဂ်" : "League"}
                            </span>
                            <input
                              list="missing-teams-leagues"
                              value={row.league}
                              disabled={saving}
                              maxLength={120}
                              onChange={(e) => props.onChangeItem(row.id, { league: e.target.value })}
                              placeholder="England Premier League"
                              className={inputClass}
                            />
                          </label>

                          <label className="space-y-1">
                            <span className={`block text-[11.5px] font-medium ${inkSecondary}`}>
                              {language === "mm" ? "မြန်မာ / အဓိက" : "Burmese / Canonical"}
                            </span>
                            <input
                              value={row.burmese}
                              disabled={saving}
                              maxLength={120}
                              onChange={(e) => props.onChangeItem(row.id, { burmese: e.target.value })}
                              placeholder="ဘရိုက်တန်"
                              className={inputClass}
                            />
                          </label>

                          <label className="space-y-1">
                            <span className={`block text-[11.5px] font-medium ${inkSecondary}`}>
                              {language === "mm" ? "English အမည်" : "English name"}
                            </span>
                            <input
                              value={row.name}
                              disabled={saving}
                              maxLength={120}
                              onChange={(e) => props.onChangeItem(row.id, { name: e.target.value })}
                              placeholder="Brighton & Hove Albion"
                              className={inputClass}
                            />
                          </label>
                        </div>

                        <label className="block space-y-1">
                          <span className={`block text-[11.5px] font-medium ${inkSecondary}`}>
                            {language === "mm"
                              ? "Aliases / အခြားနာမည်များ (ကော်မာဖြင့်ခွဲပါ)"
                              : "Aliases (comma-separated)"}
                          </span>
                          <input
                            value={row.aliasesText}
                            disabled={saving}
                            onChange={(e) => props.onChangeItem(row.id, { aliasesText: e.target.value })}
                            placeholder="Brighton, Brighton FC"
                            className={inputClass}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div
          className={`flex shrink-0 flex-wrap items-center justify-between gap-3 border-t px-4 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-5 sm:pb-3.5 ${hairline}`}
        >
          <span className={`text-[12.5px] tabular-nums ${inkMuted}`}>
            {language === "mm"
              ? `ရွေးထားသော အသင်း: ${selectedCount}`
              : `Selected: ${selectedCount}`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={props.onClose}
              disabled={saving}
              className={`inline-flex h-10 items-center rounded-full px-4 text-[12.5px] font-semibold transition active:scale-[0.98] disabled:opacity-50 ${
                isLight
                  ? "bg-black/[0.05] text-[#3a3a3c] hover:bg-black/[0.09]"
                  : "bg-white/[0.08] text-[#d1d1d6] hover:bg-white/[0.14]"
              }`}
            >
              {language === "mm" ? "မလုပ်တော့ပါ" : "Cancel"}
            </button>
            <button
              type="button"
              onClick={props.onSaveSelected}
              disabled={!canSave}
              className="liquid-active-item inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-[12.5px] font-semibold transition active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {saving ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              {language === "mm"
                ? `ရွေးထားသည်များ သိမ်းမည် (${selectedCount})`
                : `Save Selected (${selectedCount})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
