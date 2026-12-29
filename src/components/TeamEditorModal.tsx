import React, { useEffect, useId, useRef, useState } from "react";
import { RotateCcw, Save, Sparkles, Trash2, X } from "lucide-react";
import { parseAliasesInput } from "../../lib/team-overrides.ts";

export interface TeamEditorDraft {
  mode: "add" | "edit";
  league: string;
  teamName: string;
  originalName: string;
  aliasesText: string;
  hasOverride: boolean;
  overrideId?: string;
}

interface TeamEditorModalProps {
  open: boolean;
  draft: TeamEditorDraft | null;
  leagues: string[];
  isLight: boolean;
  language: "mm" | "en";
  saving: boolean;
  signedIn: boolean;
  error: string | null;
  onClose: () => void;
  onSignIn: () => void;
  onSave: (payload: {
    league: string;
    teamName: string;
    originalName: string;
    aliases: string[];
    overrideId?: string;
    previousLeague?: string;
  }) => void;
  onDelete: (payload: {
    league: string;
    teamName: string;
    originalName: string;
    overrideId?: string;
  }) => void;
  onResetOverride?: (overrideId: string) => void;
  onAutoFill?: (
    league: string,
    teamName: string
  ) => Promise<{ league: string; teamName: string; aliasesText: string }>;
}

export function TeamEditorModal(props: TeamEditorModalProps) {
  const { open, draft, leagues, isLight, language, saving, signedIn, error } = props;
  const [league, setLeague] = useState("");
  const [teamName, setTeamName] = useState("");
  const [aliasesText, setAliasesText] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const titleId = useId().replace(/:/g, "");
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !draft) return;
    setLeague(draft.league);
    setTeamName(draft.teamName);
    setAliasesText(draft.aliasesText);
    setConfirmDelete(false);
    setAiLoading(false);
    setAiError(null);
  }, [open, draft]);

  useEffect(() => {
    if (!open || !draft) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    const focusables = () =>
      Array.from(
        panel?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) ?? []
      ).filter((el) => el.offsetParent !== null);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        props.onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previousFocus?.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, draft]);

  if (!open || !draft) return null;

  const previewAliases = parseAliasesInput(aliasesText, teamName);
  const canSubmit = Boolean(league.trim() && teamName.trim() && !saving && !aiLoading && signedIn);
  const leagueChangedInEdit =
    draft.mode === "edit" &&
    league.trim().normalize("NFC").toLocaleLowerCase() !==
      draft.league.trim().normalize("NFC").toLocaleLowerCase();

  const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const inkSecondary = isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]";
  const inkMuted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const hairline = isLight ? "border-black/[0.06]" : "border-white/[0.07]";
  const crimsonText = isLight ? "text-[#EF4444]" : "text-[#EF4444]";

  const inputClass = `w-full rounded-2xl px-3.5 py-2.5 text-[13px] border border-transparent focus:outline-none focus:ring-2 focus:ring-focus/40 disabled:opacity-60 transition ${
    isLight
      ? "bg-black/[0.045] text-[#111113] placeholder:text-[#6e6e73] focus:bg-white focus:border-black/[0.14]"
      : "bg-white/[0.07] text-[#f5f5f7] placeholder:text-[#8e8e93] focus:bg-white/[0.1] focus:border-white/[0.2]"
  }`;

  const handleAutoFill = async () => {
    if (!props.onAutoFill || !teamName.trim() || aiLoading || saving) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const filled = await props.onAutoFill(league.trim(), teamName.trim());
      if (filled.league) setLeague(filled.league);
      if (filled.teamName) setTeamName(filled.teamName);
      if (filled.aliasesText) setAliasesText(filled.aliasesText);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : language === "mm"
          ? "AI ဖြင့် Eng/MM မထုတ်နိုင်ပါ။"
          : "Could not auto-fill with AI."
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    props.onSave({
      league: league.trim(),
      teamName: teamName.trim(),
      originalName: draft.mode === "edit" ? draft.originalName : "",
      aliases: previewAliases,
      overrideId: draft.overrideId,
      previousLeague: draft.mode === "edit" ? draft.league : undefined,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4 backdrop-blur-[4px]"
      role="presentation"
      onClick={props.onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`liquid-glass-sheet flex max-h-[88dvh] sm:max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] sm:rounded-3xl ${inkPrimary}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 justify-center pt-2.5 pb-0.5 sm:hidden">
          <span aria-hidden="true" className={`h-1 w-10 rounded-full ${isLight ? "bg-black/20" : "bg-white/25"}`} />
        </div>

        <div className={`flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3.5 sm:px-5 sm:py-4 ${hairline}`}>
          <h3 id={titleId} className="text-[15px] sm:text-base font-bold tracking-tight">
            {draft.mode === "add"
              ? language === "mm"
                ? "အသင်းအသစ် ထည့်ရန်"
                : "Add team"
              : language === "mm"
              ? "အသင်းနာမည် ပြင်ရန်"
              : "Edit team"}
          </h3>
          <button
            type="button"
            onClick={props.onClose}
            aria-label="Close"
            className={`inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-full transition active:scale-95 ${
              isLight ? "bg-black/[0.05] text-[#3a3a3c] hover:bg-black/[0.09]" : "bg-white/[0.08] text-[#d1d1d6] hover:bg-white/[0.14]"
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5 space-y-3.5">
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

            <label className="block space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[12.5px] font-semibold ${inkSecondary}`}>
                  {language === "mm" ? "လိဂ်အမည် (ရွေးနိုင်/ရိုက်ထည့်နိုင်)" : "League (pick or type new)"}
                </span>
                {props.onAutoFill && (
                  <button
                    type="button"
                    disabled={!teamName.trim() || aiLoading || saving}
                    onClick={() => void handleAutoFill()}
                    className={`inline-flex h-8 items-center gap-1 rounded-full px-3 text-[11.5px] font-semibold transition active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed ${
                      isLight
                        ? "bg-black/[0.06] text-[#111113] hover:bg-black/[0.1]"
                        : "bg-white/[0.1] text-[#f5f5f7] hover:bg-white/[0.15]"
                    }`}
                  >
                    <Sparkles className={`w-3 h-3 ${aiLoading ? "animate-spin" : ""}`} />
                    {aiLoading
                      ? language === "mm"
                        ? "ရှာနေသည်…"
                        : "Filling…"
                      : language === "mm"
                      ? "AI Eng/MM ဖြည့်မည်"
                      : "AI Fill Eng/MM"}
                  </button>
                )}
              </div>
              <input
                list="team-editor-leagues"
                value={league}
                onChange={(e) => setLeague(e.target.value)}
                maxLength={120}
                disabled={saving || aiLoading}
                placeholder={language === "mm" ? "ဥပမာ — Wales Premier League" : "e.g. Wales Premier League"}
                className={inputClass}
              />
              <datalist id="team-editor-leagues">
                {leagues.map((l) => (
                  <option key={l} value={l} />
                ))}
              </datalist>
              {leagueChangedInEdit && (
                <p className={`text-[12px] ${inkMuted}`}>
                  {language === "mm"
                    ? `သိမ်းပါက "${draft.league}" မှ "${league.trim() || "—"}" သို့ ပြောင်းရွှေ့ပေးပါမည်။`
                    : `Saving will move this team from "${draft.league}" to "${league.trim() || "—"}".`}
                </p>
              )}
              {aiError && <p className={`text-[12px] break-words ${crimsonText}`}>{aiError}</p>}
            </label>

            <label className="block space-y-1.5">
              <span className={`text-[12.5px] font-semibold ${inkSecondary}`}>
                {language === "mm" ? "မြန်မာ / အဓိက နာမည်" : "Canonical team name"}
              </span>
              <input
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                maxLength={120}
                autoFocus
                placeholder={language === "mm" ? "ဥပမာ — အာဆင်နယ်" : "e.g. Arsenal"}
                className={inputClass}
              />
            </label>

            <label className="block space-y-1.5">
              <span className={`text-[12.5px] font-semibold ${inkSecondary}`}>
                {language === "mm"
                  ? "အခြားနာမည် / အတိုကောက် (ကော်မာဖြင့်ခွဲပါ)"
                  : "Aliases / short names (comma-separated)"}
              </span>
              <textarea
                rows={2}
                value={aliasesText}
                onChange={(e) => setAliasesText(e.target.value)}
                placeholder="Arsenal, Arsenal FC, Gunners"
                className={inputClass}
              />
            </label>

            {previewAliases.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {previewAliases.map((alias) => (
                  <span
                    key={alias}
                    className={`text-[11.5px] px-2.5 py-0.5 rounded-full ${
                      isLight
                        ? "bg-black/[0.05] text-[#3a3a3c]"
                        : "bg-white/[0.08] text-[#d1d1d6]"
                    }`}
                  >
                    {alias}
                  </span>
                ))}
              </div>
            )}

            {error && <p className={`text-[12.5px] break-words ${crimsonText}`}>{error}</p>}
          </div>

          <div
            className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-t px-4 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-5 sm:pb-3.5 ${hairline}`}
          >
            <div className="flex items-center gap-2">
              {draft.mode === "edit" && signedIn && (
                confirmDelete ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      props.onDelete({
                        league: draft.league,
                        teamName: draft.teamName,
                        originalName: draft.originalName,
                        overrideId: draft.overrideId,
                      })
                    }
                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#EF4444] px-4 text-[12.5px] font-semibold text-white hover:bg-[#EF4444]/90 transition active:scale-[0.98] disabled:opacity-60"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {language === "mm" ? "အတည်ပြု ဖျက်မည်" : "Confirm delete"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmDelete(true)}
                    className={`inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold transition active:scale-[0.98] ${crimsonText} ${
                      isLight
                        ? "bg-[#EF4444]/[0.08] hover:bg-[#EF4444]/[0.14]"
                        : "bg-[#EF4444]/[0.14] hover:bg-[#EF4444]/[0.2]"
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {language === "mm" ? "ဖျက်မည်" : "Delete"}
                  </button>
                )
              )}

              {draft.mode === "edit" && draft.hasOverride && draft.overrideId && props.onResetOverride && signedIn && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => props.onResetOverride?.(draft.overrideId!)}
                  title={language === "mm" ? "မူလစာရင်းအတိုင်း ပြန်ထားမည်" : "Reset to base list"}
                  className={`inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold transition active:scale-[0.98] ${
                    isLight
                      ? "bg-black/[0.05] text-[#3a3a3c] hover:bg-black/[0.09]"
                      : "bg-white/[0.08] text-[#d1d1d6] hover:bg-white/[0.14]"
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {language === "mm" ? "မူလအတိုင်း" : "Reset"}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={props.onClose}
                className={`inline-flex h-10 items-center rounded-full px-4 text-[12.5px] font-semibold transition active:scale-[0.98] ${
                  isLight
                    ? "bg-black/[0.05] text-[#3a3a3c] hover:bg-black/[0.09]"
                    : "bg-white/[0.08] text-[#d1d1d6] hover:bg-white/[0.14]"
                }`}
              >
                {language === "mm" ? "ပိတ်မည်" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={!canSubmit}
                className="liquid-active-item inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-[12.5px] font-semibold transition active:scale-[0.98] disabled:opacity-40"
              >
                <Save className="w-3.5 h-3.5" />
                {saving
                  ? language === "mm"
                    ? "သိမ်းနေသည်…"
                    : "Saving…"
                  : language === "mm"
                  ? "သိမ်းမည်"
                  : "Save"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
