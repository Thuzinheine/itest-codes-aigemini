/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Full-screen home search sheet for phone and tablet.
 *
 * Replaces the inline GlobalSearch dropdown that used to sit inside the old
 * top strip: the sheet owns the whole viewport, so the field can be a large
 * pill with a thumb-sized close button, the result rows can breathe, and the
 * first screen shows quick-jump tiles while the field is still empty.
 *
 * Filtering mirrors GlobalSearch (label + sub + hidden terms, first 12) so
 * both surfaces answer a query the same way; the index itself still lives in
 * App. Keyboard: ↑/↓ move, Enter opens, Esc closes, Tab stays inside the
 * sheet while it is modal.
 */

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  ChevronRight,
  FileText,
  History as HistoryIcon,
  LayoutDashboard,
  Megaphone,
  Radio,
  Scale,
  ScanText,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  Smartphone,
  Users,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { AppTab } from "./Sidebar";
import type { SearchHit, SearchKind } from "./GlobalSearch";

interface HomeSearchOverlayProps {
  hits: SearchHit[];
  language: "mm" | "en";
  isLight: boolean;
  onClose: () => void;
  onSelect: (hit: SearchHit) => void;
}

const KIND_ICON: Record<SearchKind, LucideIcon> = {
  page: LayoutDashboard,
  team: Users,
  scan: FileText,
  history: HistoryIcon,
};

const KIND_LABEL: Record<SearchKind, { mm: string; en: string }> = {
  page: { mm: "စာမျက်နှာ", en: "Pages" },
  team: { mm: "အသင်း", en: "Teams" },
  scan: { mm: "စကန်ရလဒ်", en: "Scan rows" },
  history: { mm: "မှတ်တမ်း", en: "History" },
};

const TAB_ICON: Record<AppTab, LucideIcon> = {
  dashboard: LayoutDashboard,
  scan: ScanText,
  compare: Scale,
  history: HistoryIcon,
  teamNames: Users,
  liveScores: Radio,
  users: ShieldCheck,
  broadcast: Megaphone,
  userPreview: Smartphone,
  settings: SettingsIcon,
};

export function HomeSearchOverlay({
  hits,
  language,
  isLight,
  onClose,
  onSelect,
}: HomeSearchOverlayProps) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return hits
      .filter((hit) => `${hit.label} ${hit.sub || ""} ${hit.terms || ""}`.toLowerCase().includes(q))
      .slice(0, 12);
  }, [hits, query]);

  const quickPages = useMemo(() => hits.filter((hit) => hit.kind === "page").slice(0, 6), [hits]);

  // Reset the highlighted row whenever the result set changes under it.
  useEffect(() => setActive(0), [query]);

  // Focus the field on open and lock the page behind the sheet.
  useEffect(() => {
    inputRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  // Keep the keyboard-highlighted option on screen.
  useEffect(() => {
    if (!query.trim() || results.length === 0) return;
    document
      .getElementById(`home-search-opt-${active}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active, query, results.length]);

  // Escape closes; Tab cycles inside the sheet while it is modal.
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !sheetRef.current) return;
      const focusable = Array.from(
        sheetRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.getClientRects().length > 0);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const current = document.activeElement;
      if (event.shiftKey && current === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const choose = (hit: SearchHit) => {
    onSelect(hit);
  };

  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => Math.min(index + 1, Math.max(results.length - 1, 0)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      const hit = results[active];
      if (hit) {
        event.preventDefault();
        choose(hit);
      }
    }
  };

  const titleInk = isLight ? "text-slate-900" : "text-slate-100";
  const subInk = isLight ? "text-slate-500" : "text-slate-400";
  const tileLook = isLight
    ? "bg-slate-100 text-slate-500"
    : "bg-slate-800 text-slate-300";
  const focusRing =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";

  return (
    <div
      ref={sheetRef}
      role="dialog"
      aria-modal="true"
      aria-label={language === "mm" ? "ရှာရန်" : "Search"}
      className={`fixed inset-0 z-[70] xl:hidden flex flex-col animate-fadeIn ${
        isLight ? "bg-[#fbfbf9] text-slate-900" : "bg-[#0b1320] text-slate-100"
      }`}
    >
      {/* Top row: elevated pill field + circular close button. */}
      <div className="shrink-0 px-4 pb-3 pt-[max(2rem,calc(env(safe-area-inset-top)+1.25rem))]">
        <div className="search-bar-settle mx-auto flex w-full max-w-2xl items-center gap-2">
          <div className="search-orbit min-w-0 flex-1">
            <div
              className={`search-ai-field relative rounded-full transition-shadow duration-150 ${
                isLight ? "bg-white" : "bg-slate-900"
              }`}
            >
              <Search
                aria-hidden="true"
                className={`pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 ${
                  isLight ? "text-slate-400" : "text-slate-500"
                }`}
                strokeWidth={2.2}
              />
              <input
                ref={inputRef}
                type="text"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                role="combobox"
                aria-expanded={results.length > 0}
                aria-controls="home-search-listbox"
                aria-autocomplete="list"
                aria-activedescendant={results.length > 0 ? `home-search-opt-${active}` : undefined}
                aria-label={language === "mm" ? "ရှာရန်" : "Search"}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={onInputKeyDown}
                placeholder={
                  language === "mm"
                    ? "အသင်း၊ စာမျက်နှာ၊ စကန်ရလဒ် ရှာရန်…"
                    : "Search teams, pages, scans…"
                }
                className={`h-12 w-full rounded-full bg-transparent pl-11 text-base outline-none ${
                  query ? "pr-11" : "pr-4"
                } ${
                  isLight
                    ? "text-slate-900 placeholder:text-slate-500"
                    : "text-slate-100 placeholder:text-slate-400"
                }`}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    inputRef.current?.focus();
                  }}
                  aria-label={language === "mm" ? "ရှာစကား ရှင်းမည်" : "Clear search"}
                  className={`absolute right-1 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full transition ${focusRing} ${
                    isLight
                      ? "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      : "text-slate-500 hover:bg-slate-800 hover:text-slate-200"
                  }`}
                >
                  <X className="h-[18px] w-[18px]" />
                </button>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={language === "mm" ? "ပိတ်မည်" : "Close search"}
            className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border transition-colors duration-150 ${focusRing} ${
              isLight
                ? "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                : "border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800"
            }`}
          >
            <X className="h-5 w-5" strokeWidth={2.2} />
          </button>
        </div>
      </div>

      {/* Body: quick links while empty, grouped results once typing. */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto w-full max-w-2xl">
          {!query.trim() ? (
            <>
              <p className={`px-1 pb-2 pt-2 text-xs font-semibold ${subInk}`}>
                {language === "mm" ? "အမြန်သွားရန်" : "Quick links"}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {quickPages.map((hit) => {
                  const Icon = TAB_ICON[hit.tab] || LayoutDashboard;
                  return (
                    <button
                      key={hit.id}
                      type="button"
                      onClick={() => choose(hit)}
                      className={`flex min-h-[56px] items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition active:scale-[0.98] ${focusRing} ${
                        isLight
                          ? "border-slate-200 bg-white hover:bg-slate-100"
                          : "border-slate-800 bg-slate-900/80 hover:bg-slate-800/80"
                      }`}
                    >
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tileLook}`}
                      >
                        <Icon className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                      </span>
                      <span className={`min-w-0 flex-1 truncate text-sm font-semibold ${titleInk}`}>
                        {hit.label}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className={`px-1 pt-4 text-xs leading-relaxed ${subInk}`}>
                {language === "mm"
                  ? `အသင်း၊ စာမျက်နှာ၊ စကန်ရလဒ် နှင့် မှတ်တမ်း စုစုပေါင်း ${hits.length} ခုကို ရှာနိုင်သည်`
                  : `Search across ${hits.length} teams, pages, scan rows and history entries`}
              </p>
            </>
          ) : results.length === 0 ? (
            <div className="flex flex-col items-center px-6 pb-10 pt-16 text-center">
              <span
                className={`flex h-16 w-16 items-center justify-center rounded-full ${
                  isLight ? "bg-slate-100 text-slate-400" : "bg-slate-900 text-slate-500"
                }`}
              >
                <Search className="h-7 w-7" strokeWidth={2} aria-hidden="true" />
              </span>
              <p className={`mt-4 text-sm font-semibold ${titleInk}`}>
                {language === "mm" ? "ရလဒ် မတွေ့ပါ" : "No results found"}
              </p>
              <p className={`mt-1 max-w-xs text-xs leading-relaxed ${subInk}`}>
                {language === "mm"
                  ? `"${query.trim()}" နှင့် ကိုက်ညီသည့် အသင်း၊ စာမျက်နှာ သို့မဟုတ် စကန်ရလဒ် မရှိပါ`
                  : `Nothing matches "${query.trim()}". Try a team name or a page title.`}
              </p>
            </div>
          ) : (
            <div
              id="home-search-listbox"
              role="listbox"
              aria-label={language === "mm" ? "ရှာဖွေမှု ရလဒ်များ" : "Search results"}
              className="pt-1"
            >
              {results.map((hit, index) => {
                const Icon = KIND_ICON[hit.kind];
                const selected = index === active;
                const newGroup = index === 0 || results[index - 1].kind !== hit.kind;
                return (
                  <div key={hit.id}>
                    {newGroup && (
                      <p
                        className={`px-1 pb-1 pt-3 text-xs font-semibold ${subInk}`}
                        aria-hidden="true"
                      >
                        {KIND_LABEL[hit.kind][language]}
                      </p>
                    )}
                    <button
                      id={`home-search-opt-${index}`}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => choose(hit)}
                      className={`flex min-h-[56px] w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors ${focusRing} ${
                        selected
                          ? isLight
                            ? "bg-white ring-1 ring-inset ring-slate-200 shadow-xs"
                            : "bg-slate-800/80 ring-1 ring-inset ring-slate-700"
                          : isLight
                          ? "hover:bg-white/70"
                          : "hover:bg-slate-900/70"
                      }`}
                    >
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tileLook}`}
                      >
                        <Icon className="h-[18px] w-[18px]" strokeWidth={2.1} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-[15px] font-semibold leading-snug ${titleInk}`}>
                          {hit.label}
                        </span>
                        {hit.sub && (
                          <span className={`mt-0.5 block truncate text-xs ${subInk}`}>
                            {hit.sub}
                          </span>
                        )}
                      </span>
                      <ChevronRight
                        className={`h-4 w-4 shrink-0 ${isLight ? "text-slate-300" : "text-slate-600"}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
