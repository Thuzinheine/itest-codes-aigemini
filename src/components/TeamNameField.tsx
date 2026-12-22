import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  rankTeamSuggestions,
  resolveNameStatus,
  type NameFieldGroup,
  type NameFieldTeam,
} from "../../lib/team-name-suggest";

export type { NameFieldGroup, NameFieldTeam };

/**
 * A team-name field that knows what the registry contains.
 *
 * The Scan Result table lets you retype a name, but it cannot tell a correct
 * spelling from a typo: the sheet prints `လီဒ်` while the registry stores
 * `လိဒ်`, and nothing in the UI shows which one will match. Measured on a real
 * 47-row scan, 25 of 51 unrecognised name cells were one step away from a real
 * team, and fixing exactly those raises usable Comparison rows from 10 to 25.
 * Typing them by hand is not realistic — you would have to memorise the
 * registry's spelling — so the field offers it instead.
 *
 * The ranking lives in `lib/team-name-suggest.ts` so it can be tested without
 * a DOM; this file is only the control.
 */

interface TeamNameFieldProps {
  value: string;
  onChange: (next: string) => void;
  groups: NameFieldGroup[];
  league: string;
  isLight: boolean;
  language: "mm" | "en";
  /** Input styling from the caller, so table and card keep their own look. */
  inputClassName: string;
  placeholder?: string;
  /**
   * Saves the spelling that was on the sheet as an alias of the picked team, so
   * the next scan recognises it without anyone retyping. Omit to hide the
   * button entirely (the field then only offers spellings).
   */
  onSaveAlias?: (scannedName: string, targetName: string) => void | Promise<void>;
  savingAlias?: boolean;
  /** Opens the full alias/team editor directly for a known club from Scan Result. */
  onEditTeam?: (teamName: string) => void;
  /** Opens the cross-league alias linker dialog for an unrecognised spelling. */
  onLinkOther?: (scannedName: string) => void;
}

/**
 * The dropdown is portalled and positioned with `position: fixed` on purpose.
 * The table sits inside `overflow-x-auto`, which clips absolutely positioned
 * children — a normal dropdown would be cut off after the first two rows.
 */
export function TeamNameField({
  value,
  onChange,
  groups,
  league,
  isLight,
  language,
  inputClassName,
  placeholder,
  onSaveAlias,
  savingAlias,
  onEditTeam,
  onLinkOther,
}: TeamNameFieldProps) {
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const [box, setBox] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  /**
   * The spelling that was on the sheet, captured before the user changes it.
   * It is what gets saved as an alias — once a suggestion is picked `value`
   * already holds the registry spelling, so the original would be lost.
   */
  const scannedRef = useRef(value);

  /**
   * The input edits its own draft and reports upward after a short pause.
   *
   * The sheet holds one `value` per field in the app's top-level state, so a
   * controlled input there re-rendered the whole Scan Result screen (both
   * layouts, every row) on every character. Typing backspace therefore waited
   * for React to reconcile the entire table before the character even moved.
   * With a local draft only this field re-renders per keystroke; the parent is
   * told once the user pauses, and immediately on blur or Enter.
   */
  const [draft, setDraft] = useState(value);
  const draftRef = useRef(value);
  const lastSentRef = useRef(value);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const commitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Adopt a change that came from outside (a picked suggestion, an alias
  // remap, undo). The echo of our own write is ignored so the cursor stays put.
  useEffect(() => {
    if (value === lastSentRef.current) return;
    lastSentRef.current = value;
    draftRef.current = value;
    setDraft(value);
  }, [value]);

  useEffect(
    () => () => {
      if (commitTimerRef.current) clearTimeout(commitTimerRef.current);
    },
    []
  );

  const sendNow = useCallback((next: string) => {
    if (commitTimerRef.current) {
      clearTimeout(commitTimerRef.current);
      commitTimerRef.current = null;
    }
    if (next === lastSentRef.current) return;
    lastSentRef.current = next;
    onChangeRef.current(next);
  }, []);

  const onDraftChange = useCallback(
    (next: string) => {
      setDraft(next);
      draftRef.current = next;
      if (commitTimerRef.current) clearTimeout(commitTimerRef.current);
      commitTimerRef.current = setTimeout(() => {
        commitTimerRef.current = null;
        if (next === lastSentRef.current) return;
        lastSentRef.current = next;
        onChangeRef.current(next);
      }, 250);
    },
    []
  );

  /**
   * Opens the list and remembers the current text first. Only called when the
   * list is closed, so typing after the panel is open does not overwrite the
   * spelling that was really printed on the sheet.
   */
  const openList = useCallback(() => {
    setOpen((wasOpen) => {
      if (!wasOpen) scannedRef.current = draftRef.current;
      return true;
    });
  }, []);

  const suggestions = open ? rankTeamSuggestions(draft, groups, league) : [];
  const status = resolveNameStatus(draft, groups, league);

  /**
   * Places the panel under the field, flipping above when there is no room.
   * Kept in a callback because scrolling the table must move the panel, not
   * close it — the first version dismissed on `scroll`, and merely focusing
   * the input scrolls it into view, so the list closed the instant it opened.
   */
  const positionPanel = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) {
      setOpen(false);
      return;
    }
    // The sheet can sit under the notch or the home indicator, so the list
    // clamps against the safe box, not the raw viewport.
    const styles = getComputedStyle(document.documentElement);
    const safeTop = parseFloat(styles.getPropertyValue("--safe-top")) || 0;
    const safeBottom = parseFloat(styles.getPropertyValue("--safe-bottom")) || 0;
    const minTop = safeTop + 8;
    const maxBottom = window.innerHeight - safeBottom - 8;
    const below = maxBottom - rect.bottom;
    const available = Math.max(120, maxBottom - minTop);
    const height = Math.min(280, Math.max(1, suggestions.length) * 44 + 64, available);
    const top =
      below < height + 12
        ? Math.min(Math.max(minTop, rect.top - height - 6), maxBottom - height)
        : Math.min(rect.bottom + 4, maxBottom - height);
    // On a phone the field can sit near the right edge, and a fixed-width panel
    // would hang off-screen with no way to reach it.
    const width = Math.min(Math.max(rect.width, 200), window.innerWidth - 16);
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
    setBox({ top, left, width, maxHeight: height });
  }, [suggestions.length]);

  useLayoutEffect(() => {
    if (!open) return;
    positionPanel();
  }, [open, draft, suggestions.length, positionPanel]);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (inputRef.current?.contains(target) || listRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close, { passive: true });
    window.addEventListener("scroll", positionPanel, true);
    window.addEventListener("resize", positionPanel);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
      window.removeEventListener("scroll", positionPanel, true);
      window.removeEventListener("resize", positionPanel);
    };
  }, [open, positionPanel]);

  useEffect(() => setHighlighted(0), [draft]);

  const commit = (next: string) => {
    setDraft(next);
    draftRef.current = next;
    sendNow(next);
    setOpen(false);
    inputRef.current?.blur();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setOpen(false);
      return;
    }
    if (event.key === "Enter" && (!open || suggestions.length === 0)) {
      // Enter without a highlighted suggestion is "I am done typing".
      sendNow(draftRef.current);
      setOpen(false);
      return;
    }
    if (!open || suggestions.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlighted((i) => (i + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlighted((i) => (i - 1 + suggestions.length) % suggestions.length);
    } else if (event.key === "Enter") {
      const pick = suggestions[highlighted];
      if (pick) {
        event.preventDefault();
        commit(pick.team.name);
      }
    }
  };

  /**
   * Theme tokens, not literal colours: `bg-good` resolves to slate in the light
   * theme (which must not show green) and to emerald in the dark one.
   */
  const dotColor =
    status === "known" ? "bg-good" : status === "unknown" ? "bg-warn" : "bg-transparent";

  const dotTitle =
    status === "known"
      ? language === "mm"
        ? "Registry မှာ ဒီအသင်း ရှိပါတယ်"
        : "This name is in the registry"
      : status === "unknown"
      ? language === "mm"
        ? "Registry မှာ မတွေ့ပါ — နာမည်ကို ပြန်ပြင်ပါ"
        : "Not in the registry — pick a suggestion"
      : "";

  const panelClass = isLight
    ? "bg-white border-slate-200 shadow-xl shadow-slate-300/40"
    : "bg-slate-900 border-slate-700 shadow-xl shadow-black/60";
  const hintClass = isLight ? "text-slate-500" : "text-slate-400";

  return (
    <div className="relative min-w-0 flex-1">
      <div className="flex items-center gap-1">
        <input
          ref={inputRef}
          type="text"
          value={draft}
          placeholder={placeholder}
          title={dotTitle}
          onChange={(event) => {
            onDraftChange(event.target.value);
            openList();
          }}
          onBlur={() => sendNow(draftRef.current)}
          onFocus={openList}
          onKeyDown={onKeyDown}
          className={inputClassName}
        />
        {/* Tapping the dot opens the list — on a phone the field is narrow and
            the list is the whole point of the control. 44px target, dot stays
            6px, so the row does not get taller. */}
        <button
          type="button"
          aria-label={dotTitle || "Team names"}
          title={dotTitle}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (open) {
              setOpen(false);
              inputRef.current?.blur();
            } else {
              openList();
              inputRef.current?.focus();
            }
          }}
          className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center xl:mr-0 xl:h-8 xl:w-5"
        >
          <span aria-hidden className={`h-2 w-2 rounded-full xl:h-1.5 xl:w-1.5 ${dotColor}`} />
        </button>
      </div>

      {open &&
        box &&
        (suggestions.length > 0 ||
          (status === "known" && Boolean(onEditTeam && draft.trim())) ||
          (status === "unknown" && Boolean(onLinkOther && scannedRef.current.trim()))) &&
        createPortal(
          <div
            ref={listRef}
            style={{ top: box.top, left: box.left, width: box.width, maxHeight: box.maxHeight }}
            className={`fixed z-[70] overflow-hidden rounded-xl border ${panelClass}`}
          >
            {suggestions.length > 0 && (
              <>
                <div className={`px-2.5 pb-1 pt-2 text-[10px] font-semibold ${hintClass}`}>
                  {language === "mm" ? "Registry က ဒီလို ရေးထားတယ်" : "Registry spelling"}
                </div>
                <div className="max-h-56 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {suggestions.map((s, index) => {
                    const scanned = scannedRef.current.trim();
                    const canQuickAlias =
                      Boolean(onSaveAlias) &&
                      Boolean(scanned) &&
                      status !== "known" &&
                      s.team.name.normalize("NFC").trim() !== scanned.normalize("NFC").trim();
                    return (
                      <div
                        key={s.team.name}
                        onMouseEnter={() => setHighlighted(index)}
                        className={`flex min-h-11 w-full items-center justify-between gap-1.5 px-2.5 py-1.5 text-left text-sm transition-colors ${
                          index === highlighted ? (isLight ? "bg-slate-100" : "bg-slate-800") : ""
                        } ${isLight ? "text-slate-900" : "text-slate-100"}`}
                      >
                        <button
                          type="button"
                          onClick={() => commit(s.team.name)}
                          className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                        >
                          <span className="truncate">{s.team.name}</span>
                          {s.via === "similar" && (
                            <span className={`shrink-0 text-[10px] ${hintClass}`}>
                              {Math.round(s.score * 100)}
                            </span>
                          )}
                          {s.via === "prefix" && (
                            <span className={`shrink-0 text-[10px] ${hintClass}`}>%</span>
                          )}
                        </button>
                        {canQuickAlias && (
                          <button
                            type="button"
                            disabled={savingAlias}
                            onClick={async (event) => {
                              event.stopPropagation();
                              await onSaveAlias?.(scanned, s.team.name);
                              setOpen(false);
                            }}
                            title={
                              language === "mm"
                                ? `"${scanned}" ကို "${s.team.name}" ၏ Alias အဖြစ် မှတ်ထားမည်`
                                : `Save "${scanned}" as an alias of "${s.team.name}"`
                            }
                            className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold transition disabled:opacity-50 ${
                              isLight
                                ? "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                                : "border-slate-600 bg-slate-900 text-slate-200 hover:bg-slate-700"
                            }`}
                          >
                            Alias
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* Known team: offer 1-tap direct alias/name editor without visiting Team Names. */}
            {status === "known" && onEditTeam && draft.trim() && (
              <button
                type="button"
                onClick={() => {
                  const target = draft.trim();
                  setOpen(false);
                  onEditTeam(target);
                }}
                className={`flex min-h-10 w-full items-center justify-between gap-2 border-t px-2.5 py-2 text-left text-[11px] font-semibold transition-colors ${
                  isLight
                    ? "border-slate-200 text-slate-700 hover:bg-slate-50"
                    : "border-slate-700 text-slate-200 hover:bg-slate-800"
                }`}
              >
                <span className="truncate">
                  {language === "mm" ? "Alias / နာမည် ပြင်မည်" : "Edit aliases / name"}
                </span>
                <span className={`shrink-0 max-w-[8rem] truncate text-[10px] font-normal ${hintClass}`}>
                  {draft.trim()}
                </span>
              </button>
            )}

            {/* The alias prompt for unrecognised spellings. */}
            {(() => {
              const scanned = scannedRef.current.trim();
              if (!onSaveAlias || !scanned) return null;
              if (status === "known") return null;
              const matchesSomeTeam = suggestions.some(
                (s) => s.team.name.normalize("NFC").trim() === scanned.normalize("NFC").trim()
              );
              if (matchesSomeTeam) return null;
              const target = suggestions[highlighted] || suggestions[0];
              if (!target) return null;
              return (
                <button
                  type="button"
                  disabled={savingAlias}
                  onClick={async () => {
                    await onSaveAlias(scanned, target.team.name);
                    setOpen(false);
                  }}
                  className={`flex min-h-11 w-full flex-col items-start justify-center gap-0.5 border-t px-2.5 py-2 text-left text-[11px] font-semibold transition-colors disabled:opacity-60 ${
                    isLight
                      ? "border-slate-200 text-slate-700 hover:bg-slate-50"
                      : "border-slate-700 text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  <span className="w-full truncate">
                    {language === "mm" ? "ဒီစာလုံးကို မှတ်ထားမယ်" : "Remember this spelling"}
                  </span>
                  <span className={`w-full truncate text-[10px] font-normal ${hintClass}`}>
                    {scanned} → {target.team.name}
                  </span>
                </button>
              );
            })()}

            {/* Cross-league alias search fallback when the right club is not in top suggestions. */}
            {status !== "known" && onLinkOther && scannedRef.current.trim() && (
              <button
                type="button"
                onClick={() => {
                  const scanned = scannedRef.current.trim();
                  setOpen(false);
                  onLinkOther(scanned);
                }}
                className={`flex min-h-10 w-full items-center justify-between gap-2 border-t px-2.5 py-2 text-left text-[11px] font-semibold transition-colors ${
                  isLight
                    ? "border-slate-200 text-slate-700 hover:bg-slate-50"
                    : "border-slate-700 text-slate-200 hover:bg-slate-800"
                }`}
              >
                <span className="truncate">
                  {language === "mm"
                    ? "တခြား Registry အသင်းနဲ့ ချိတ် / ထည့်မည်…"
                    : "Link to another club / add new…"}
                </span>
              </button>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
