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

  const inputClass = `w-full rounded-xl px-2.5 py-1.5 text-xs border focus:outline-none focus:ring-1 focus:ring-focus disabled:opacity-60 ${
    isLight
      ? "bg-white border-slate-300 text-slate-900 placeholder:text-slate-400"
      : "bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500"
  }`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-3 py-3 backdrop-blur-[2px] pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4"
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
        className={`flex max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] w-full max-w-3xl flex-col rounded-2xl border shadow-xl overflow-hidden ${
          isLight
            ? "bg-white border-slate-200 text-slate-900"
            : "bg-slate-900 border-slate-700 text-slate-100"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`flex items-start justify-between gap-3 border-b px-5 py-4 ${
            isLight ? "border-slate-200" : "border-slate-700/80"
          }`}
        >
          <div className="min-w-0 space-y-0.5">
            <h3 id={titleId} className="text-base font-bold leading-snug">
              {language === "mm"
                ? "မရှိသေးတဲ့ အသင်းများ Eng/MM ပြင်ဆင်ပြီး သိမ်းရန်"
                : "Fill missing teams (Eng/MM)"}
            </h3>
            <p className={`text-xs ${isLight ? "text-slate-500" : "text-slate-400"}`}>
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
            className={`shrink-0 rounded-lg p-1.5 transition disabled:opacity-50 ${
              isLight ? "text-slate-500 hover:bg-slate-100" : "text-slate-400 hover:bg-slate-800"
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {!signedIn && (
            <div
              className={`rounded-xl border p-3 text-xs space-y-2 ${
                isLight
                  ? "border-amber-200 bg-amber-50 text-amber-900"
                  : "border-amber-500/30 bg-amber-500/10 text-warn"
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
                className="rounded-btn bg-fill px-3 py-1.5 text-xs font-bold text-on-fill hover:opacity-90 transition"
              >
                {language === "mm" ? "Google နဲ့ ဝင်မည်" : "Sign in with Google"}
              </button>
            </div>
          )}

          {loading ? (
            <div className="flex flex-col items-center justify-center py-14 gap-3 text-center">
              <div className="scan-btn-orbit scan-btn-orbit-both h-12 rounded-xl overflow-hidden">
                <span className="scan-btn-inner px-5">
                  <Sparkles className="w-4 h-4 animate-spin" />
                  <span className="text-sm font-semibold">
                    {language === "mm"
                      ? "Eng/MM နာမည်များ ရှာဖွေနေသည်..."
                      : "Resolving Eng/MM names..."}
                  </span>
                </span>
              </div>
              <p className={`text-xs ${isLight ? "text-slate-500" : "text-slate-400"}`}>
                {language === "mm"
                  ? "ယနေ့ Live ပွဲစဉ်များနှင့် တိုက်ဆိုင်စစ်ဆေးနေပါသည်"
                  : "Matching against today's live competitions"}
              </p>
            </div>
          ) : error ? (
            <div
              className={`rounded-xl border p-4 space-y-3 text-xs ${
                isLight
                  ? "border-red-200 bg-red-50 text-red-900"
                  : "border-red-500/30 bg-red-500/10 text-bad"
              }`}
            >
              <p className="break-words">{error}</p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={props.onRetry}
                  className="inline-flex items-center gap-1.5 rounded-btn bg-fill px-3 py-1.5 text-xs font-semibold text-on-fill hover:opacity-90 transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {language === "mm" ? "ထပ်ကြိုးစားမည်" : "Try again"}
                </button>
                {canSwitchOpenRouter && props.onSwitchOpenRouter && (
                  <button
                    type="button"
                    onClick={props.onSwitchOpenRouter}
                    className={`inline-flex items-center gap-1.5 rounded-btn border px-3 py-1.5 text-xs font-semibold transition ${
                      isLight
                        ? "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                        : "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
                    }`}
                  >
                    {language === "mm" ? "OpenRouter ဖြင့် ထပ်စမ်းမည်" : "Retry with OpenRouter"}
                  </button>
                )}
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className={`py-10 text-center text-xs ${isLight ? "text-slate-500" : "text-slate-400"}`}>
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
                  className={`inline-flex items-center gap-2 rounded-lg px-2 py-1 text-xs font-semibold transition ${
                    isLight
                      ? "text-slate-700 hover:bg-slate-100"
                      : "text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  <span
                    className={`inline-flex h-4 w-4 items-center justify-center rounded border transition ${
                      allSelected
                        ? "border-transparent bg-fill text-on-fill"
                        : isLight
                        ? "border-slate-300 bg-white"
                        : "border-slate-600 bg-slate-950"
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
                <span className={`text-xs ${isLight ? "text-slate-500" : "text-slate-400"}`}>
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
                    className={`rounded-xl border p-3 transition ${
                      row.selected
                        ? isLight
                          ? "border-slate-300 bg-slate-50/70"
                          : "border-slate-600 bg-slate-800/40"
                        : isLight
                        ? "border-slate-200/80 bg-white opacity-60"
                        : "border-slate-800 bg-slate-900/40 opacity-60"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={row.selected}
                        disabled={saving}
                        onClick={() => props.onToggleItem(row.id)}
                        className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border transition focus:outline-none focus:ring-2 focus:ring-focus ${
                          row.selected
                            ? "border-transparent bg-fill text-on-fill"
                            : isLight
                            ? "border-slate-300 bg-white"
                            : "border-slate-600 bg-slate-950"
                        }`}
                      >
                        {row.selected && <Check className="w-3 h-3" />}
                      </button>

                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <LeagueBadge
                              league={row.league || row.sourceLeague}
                              file={props.resolveBadgeFile?.(row.league || row.sourceLeague)}
                              size={16}
                              isLight={isLight}
                            />
                            <span className={isLight ? "text-slate-500" : "text-slate-400"}>
                              {language === "mm" ? "မူရင်း Scan:" : "Scanned:"}{" "}
                              <span className={`font-semibold ${isLight ? "text-slate-800" : "text-slate-200"}`}>
                                {row.sourceName || "—"}
                              </span>
                              {row.sourceLeague ? ` · ${row.sourceLeague}` : ""}
                            </span>
                          </span>
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <label className="space-y-1">
                            <span className={`block text-[11px] font-medium ${isLight ? "text-slate-600" : "text-slate-400"}`}>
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
                            <span className={`block text-[11px] font-medium ${isLight ? "text-slate-600" : "text-slate-400"}`}>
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
                            <span className={`block text-[11px] font-medium ${isLight ? "text-slate-600" : "text-slate-400"}`}>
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
                          <span className={`block text-[11px] font-medium ${isLight ? "text-slate-600" : "text-slate-400"}`}>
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
          className={`flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3.5 ${
            isLight
              ? "border-slate-200 bg-slate-50/70"
              : "border-slate-700/80 bg-slate-900/90"
          }`}
        >
          <span className={`text-xs ${isLight ? "text-slate-600" : "text-slate-400"}`}>
            {language === "mm"
              ? `ရွေးထားသော အသင်း: ${selectedCount}`
              : `Selected: ${selectedCount}`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={props.onClose}
              disabled={saving}
              className={`rounded-btn border px-3.5 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                isLight
                  ? "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  : "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
              }`}
            >
              {language === "mm" ? "မလုပ်တော့ပါ" : "Cancel"}
            </button>
            <button
              type="button"
              onClick={props.onSaveSelected}
              disabled={!canSave}
              className="inline-flex items-center gap-1.5 rounded-btn bg-fill px-4 py-2 text-xs font-bold text-on-fill hover:opacity-90 transition disabled:opacity-40 disabled:cursor-not-allowed"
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
