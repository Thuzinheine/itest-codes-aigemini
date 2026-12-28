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

  /**
   * Modal behaviour: focus starts in the first field, Tab stays inside the
   * panel, Escape closes, and focus returns to whatever opened the dialog.
   * Without this the editor could be tabbed away from into the page behind it.
   */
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
    // `props.onClose` is stable enough for this lifetime; re-running on every
    // parent render would steal focus back to the first field.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, draft]);

  if (!open || !draft) return null;

  const previewAliases = parseAliasesInput(aliasesText, teamName);
  const canSubmit = Boolean(league.trim() && teamName.trim() && !saving && !aiLoading && signedIn);
  const leagueChangedInEdit =
    draft.mode === "edit" &&
    league.trim().normalize("NFC").toLocaleLowerCase() !==
      draft.league.trim().normalize("NFC").toLocaleLowerCase();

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
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 py-3 backdrop-blur-[2px] pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-4"
      role="presentation"
      onClick={props.onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`flex max-h-[calc(100dvh-2rem-env(safe-area-inset-top))] w-full max-w-md flex-col overflow-hidden rounded-2xl border shadow-xl ${
          isLight ? "bg-white border-slate-200 text-slate-900" : "bg-slate-900 border-slate-700 text-slate-100"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`flex shrink-0 items-center justify-between gap-2 border-b px-5 py-4 ${
            isLight ? "border-slate-200" : "border-slate-700/80"
          }`}
        >
          <h3 id={titleId} className="text-base font-bold">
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
            className={`rounded-lg p-1.5 transition ${
              isLight ? "text-slate-500 hover:bg-slate-100" : "text-slate-400 hover:bg-slate-800"
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-3">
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
                className="rounded-lg bg-fill px-3 py-1.5 text-xs font-bold text-on-fill hover:opacity-90 transition"
              >
                {language === "mm" ? "Google နဲ့ ဝင်မည်" : "Sign in with Google"}
              </button>
            </div>
          )}

          <label className="block space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className={`text-xs font-semibold ${isLight ? "text-slate-700" : "text-slate-300"}`}>
                {language === "mm" ? "လိဂ်အမည် (ရွေးနိုင်/ရိုက်ထည့်နိုင်)" : "League (pick or type new)"}
              </span>
              {props.onAutoFill && (
                <button
                  type="button"
                  disabled={!teamName.trim() || aiLoading || saving}
                  onClick={() => void handleAutoFill()}
                  className={`inline-flex items-center gap-1 rounded-btn border px-2 py-0.5 text-[11px] font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed ${
                    isLight
                      ? "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      : "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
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
              className={`w-full rounded-xl px-3 py-2 text-[13px] border focus:outline-none focus:ring-1 focus:ring-focus disabled:opacity-60 ${
                isLight ? "bg-white border-slate-300 text-slate-900" : "bg-slate-950 border-slate-700 text-slate-100"
              }`}
            />
            <datalist id="team-editor-leagues">
              {leagues.map((l) => (
                <option key={l} value={l} />
              ))}
            </datalist>
            {leagueChangedInEdit && (
              <p className={`text-[11px] ${isLight ? "text-slate-500" : "text-slate-400"}`}>
                {language === "mm"
                  ? `သိမ်းပါက "${draft.league}" မှ "${league.trim() || "—"}" သို့ ပြောင်းရွှေ့ပေးပါမည်။`
                  : `Saving will move this team from "${draft.league}" to "${league.trim() || "—"}".`}
              </p>
            )}
            {aiError && <p className="text-[11px] text-bad break-words">{aiError}</p>}
          </label>

          <label className="block space-y-1">
            <span className={`text-xs font-semibold ${isLight ? "text-slate-700" : "text-slate-300"}`}>
              {language === "mm" ? "မြန်မာ / အဓိက နာမည်" : "Canonical team name"}
            </span>
            <input
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              maxLength={120}
              autoFocus
              placeholder={language === "mm" ? "ဥပမာ — အာဆင်နယ်" : "e.g. Arsenal"}
              className={`w-full rounded-xl px-3 py-2 text-[13px] border focus:outline-none focus:ring-1 focus:ring-focus ${
                isLight ? "bg-white border-slate-300 text-slate-900" : "bg-slate-950 border-slate-700 text-slate-100"
              }`}
            />
          </label>

          <label className="block space-y-1">
            <span className={`text-xs font-semibold ${isLight ? "text-slate-700" : "text-slate-300"}`}>
              {language === "mm"
                ? "အခြားနာမည် / အတိုကောက် (ကော်မာဖြင့်ခွဲပါ)"
                : "Aliases / short names (comma-separated)"}
            </span>
            <textarea
              rows={2}
              value={aliasesText}
              onChange={(e) => setAliasesText(e.target.value)}
              placeholder="Arsenal, Arsenal FC, Gunners"
              className={`w-full rounded-xl px-3 py-2 text-[13px] border focus:outline-none focus:ring-1 focus:ring-focus ${
                isLight ? "bg-white border-slate-300 text-slate-900" : "bg-slate-950 border-slate-700 text-slate-100"
              }`}
            />
          </label>

          {previewAliases.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {previewAliases.map((alias) => (
                <span
                  key={alias}
                  className={`text-[11px] px-2 py-0.5 rounded-full ${
                    isLight
                      ? "bg-slate-100 text-slate-700 border border-slate-200"
                      : "bg-slate-800 text-slate-200 border border-slate-700"
                  }`}
                >
                  {alias}
                </span>
              ))}
            </div>
          )}

          {error && (
            <p className="text-xs text-bad break-words">{error}</p>
          )}
          </div>

          <div
            className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-t px-5 py-3.5 ${
              isLight ? "border-slate-200 bg-slate-50/70" : "border-slate-700/80 bg-slate-900/95"
            }`}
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
                    className="inline-flex h-9 items-center gap-1.5 rounded-btn bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700 transition disabled:opacity-60"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {language === "mm" ? "အတည်ပြု ဖျက်မည်" : "Confirm delete"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmDelete(true)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-btn border px-3 text-xs font-semibold transition ${
                      isLight
                        ? "border-red-200 bg-red-50/50 text-red-700 hover:bg-red-50"
                        : "border-red-500/30 bg-red-500/10 text-bad hover:bg-red-500/20"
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
                  className={`inline-flex h-9 items-center gap-1.5 rounded-btn border px-3 text-xs font-semibold transition ${
                    isLight
                      ? "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
                      : "border-slate-700 bg-slate-800/60 text-slate-200 hover:bg-slate-800"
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
                className={`inline-flex h-9 items-center rounded-btn border px-3.5 text-xs font-semibold transition ${
                  isLight
                    ? "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    : "border-slate-700 bg-slate-800/60 text-slate-200 hover:bg-slate-800"
                }`}
              >
                {language === "mm" ? "ပိတ်မည်" : "Cancel"}
              </button>
              <button
                type="submit"
                disabled={!canSubmit}
                className="inline-flex h-9 items-center gap-1.5 rounded-btn bg-fill px-4 text-xs font-bold text-on-fill hover:opacity-90 transition disabled:opacity-50"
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
