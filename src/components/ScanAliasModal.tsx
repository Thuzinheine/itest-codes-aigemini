import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link2, Pencil, Plus, Search, X } from "lucide-react";
import { myanmarSimilarity } from "../../lib/myanmar-ocr-fix";
import type { LeagueTeamNames, TeamName } from "../../lib/team-names-types";
import { LeagueBadge } from "./LeagueBadge";

interface ScanAliasModalProps {
  open: boolean;
  isLight: boolean;
  language: "mm" | "en";
  saving: boolean;
  signedIn: boolean;
  scannedName: string;
  league: string;
  groups: LeagueTeamNames[];
  resolveBadgeFile?: (league: string) => string | null;
  onClose: () => void;
  onSignIn: () => void;
  onLinkAlias: (scannedName: string, targetName: string, targetLeague: string) => void | Promise<void>;
  onAddNew: (league: string, scannedName: string) => void;
  onEditExisting: (league: string, team: TeamName) => void;
}

interface RankedClub {
  league: string;
  team: TeamName;
  sameLeague: boolean;
  score: number;
}

function norm(raw: string): string {
  return (raw || "")
    .normalize("NFC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase();
}

/**
 * Compact dialog launched straight from Scan Result so the user can attach an
 * unmatched or misspelled club name as an alias of an existing registry entry
 * (or open that club's editor / add a brand-new club) without leaving Scan Result.
 */
export function ScanAliasModal(props: ScanAliasModalProps) {
  const {
    open,
    isLight,
    language,
    saving,
    signedIn,
    scannedName,
    league,
    groups,
  } = props;
  const [query, setQuery] = useState("");
  const titleId = useId().replace(/:/g, "");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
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
      clearTimeout(timer);
      document.removeEventListener("keydown", onKeyDown);
      previousFocus?.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, scannedName, league, saving]);

  const results = useMemo<RankedClub[]>(() => {
    if (!open) return [];
    const targetLeagueKey = norm(league);
    const q = norm(query);
    const scannedKey = norm(scannedName);
    const list: RankedClub[] = [];

    for (const group of groups) {
      const groupKey = norm(group.league);
      const sameLeague =
        Boolean(targetLeagueKey) &&
        (groupKey === targetLeagueKey ||
          (group.leagueAliases || []).some((a) => norm(a) === targetLeagueKey));

      for (const team of group.teams) {
        const nameNorm = norm(team.name);
        const aliasesNorm = (team.aliases || []).map(norm);

        if (q) {
          const hitText =
            nameNorm.includes(q) ||
            aliasesNorm.some((a) => a.includes(q)) ||
            groupKey.includes(q);
          const simScore = !hitText
            ? Math.max(
                myanmarSimilarity(query, team.name),
                ...(team.aliases || []).map((a) => myanmarSimilarity(query, a))
              )
            : nameNorm === q
            ? 1.5
            : nameNorm.startsWith(q)
            ? 1.25
            : aliasesNorm.some((a) => a === q)
            ? 1.2
            : aliasesNorm.some((a) => a.startsWith(q))
            ? 1.05
            : groupKey.includes(q)
            ? 0.55
            : 0.9;
          if (!hitText && simScore < 0.55) continue;
          list.push({
            league: group.league,
            team,
            sameLeague,
            score: simScore + (sameLeague ? 0.3 : 0),
          });
        } else {
          let sim = 0;
          if (scannedKey) {
            const subBoost =
              scannedKey.length >= 2 &&
              (nameNorm.includes(scannedKey) ||
                scannedKey.includes(nameNorm) ||
                aliasesNorm.some(
                  (a) => a.length >= 2 && (a.includes(scannedKey) || scannedKey.includes(a))
                ))
                ? 0.85
                : 0;
            sim = Math.max(
              subBoost,
              myanmarSimilarity(scannedName, team.name),
              ...(team.aliases || []).map((a) => myanmarSimilarity(scannedName, a))
            );
          }
          if (!sameLeague && sim < 0.45) continue;
          list.push({
            league: group.league,
            team,
            sameLeague,
            score: sim + (sameLeague ? 0.25 : 0),
          });
        }
      }
    }

    list.sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.sameLeague) - Number(a.sameLeague) ||
        a.team.name.localeCompare(b.team.name)
    );
    return list.slice(0, 30);
  }, [open, groups, league, query, scannedName]);

  if (!open) return null;

  const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const inkSecondary = isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]";
  const inkMuted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const hairline = isLight ? "border-black/[0.06]" : "border-white/[0.07]";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4 backdrop-blur-[4px]"
      role="presentation"
      onClick={() => {
        if (!saving) props.onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`liquid-glass-sheet flex max-h-[86dvh] sm:max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col rounded-t-[28px] sm:rounded-3xl overflow-hidden ${inkPrimary}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 justify-center pt-2.5 pb-0.5 sm:hidden">
          <span aria-hidden="true" className={`h-1 w-10 rounded-full ${isLight ? "bg-black/20" : "bg-white/25"}`} />
        </div>

        {/* Header */}
        <div className={`flex shrink-0 items-start justify-between gap-3 border-b px-4 py-3.5 sm:px-5 sm:py-4 ${hairline}`}>
          <div className="min-w-0 space-y-1">
            <h3 id={titleId} className="text-[15px] sm:text-base font-bold leading-snug tracking-tight">
              {language === "mm" ? "Registry အသင်းနှင့် Alias ချိတ်ရန်" : "Link as Alias"}
            </h3>
            <p className={`text-[12px] flex flex-wrap items-center gap-1.5 ${inkMuted}`}>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                  isLight
                    ? "bg-black/[0.06] text-[#111113]"
                    : "bg-white/[0.1] text-[#f5f5f7]"
                }`}
              >
                {scannedName}
              </span>
              {league && <span className="truncate">· {league}</span>}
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

        {/* Search + Auth notice */}
        <div className="px-4 pt-3.5 pb-2 sm:px-5 space-y-2.5">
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
                  ? "Alias သိမ်းထားဖို့ Google Account အရင်ဝင်ပေးပါ။"
                  : "Sign in with Google to save aliases across devices."}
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

          <div className="relative">
            <Search
              className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${inkMuted}`}
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                language === "mm"
                  ? "ရှိပြီးသား အသင်းနာမည် / English / လိဂ် ရှာရန်…"
                  : "Search existing team, alias, or league…"
              }
              className={`prediction-field w-full rounded-full py-2.5 pl-10 pr-10 text-[13px] outline-none transition focus:ring-2 focus:ring-focus/40 ${
                isLight
                  ? "bg-black/[0.045] text-[#111113] placeholder:text-[#6e6e73] focus:bg-white"
                  : "bg-white/[0.07] text-[#f5f5f7] placeholder:text-[#8e8e93] focus:bg-white/[0.11]"
              }`}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className={`absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full ${
                  isLight ? "text-[#6e6e73] hover:bg-black/[0.06]" : "text-[#8e8e93] hover:bg-white/[0.1]"
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-2 sm:px-5 space-y-1.5 min-h-[12rem]">
          {results.length === 0 ? (
            <div className={`py-10 text-center text-[13px] space-y-2 ${inkMuted}`}>
              <p>
                {language === "mm"
                  ? "တူညီသော အသင်း မတွေ့ပါ။ အသင်းအသစ် ထည့်နိုင်ပါသည်။"
                  : "No matching registry team found. You can add it as a new team."}
              </p>
            </div>
          ) : (
            results.map((item) => (
              <div
                key={`${item.league}::${item.team.name}`}
                className={`flex items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2.5 transition ${
                  isLight
                    ? "bg-black/[0.03] hover:bg-black/[0.055]"
                    : "bg-white/[0.045] hover:bg-white/[0.08]"
                }`}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <LeagueBadge
                      league={item.league}
                      file={props.resolveBadgeFile?.(item.league)}
                      size={16}
                      isLight={isLight}
                    />
                    <span className={`truncate text-[13.5px] font-semibold ${inkPrimary}`}>
                      {item.team.name}
                    </span>
                  </div>
                  <p className={`truncate text-[12px] ${inkMuted}`}>
                    {item.league}
                    {item.team.aliases.length > 0
                      ? ` · ${item.team.aliases.slice(0, 3).join(", ")}`
                      : ""}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => props.onEditExisting(item.league, item.team)}
                    title={language === "mm" ? "Alias / အချက်အလက် ပြင်မည်" : "Edit team & aliases"}
                    aria-label={language === "mm" ? `${item.team.name} ပြင်မည်` : `Edit ${item.team.name}`}
                    className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-50 ${
                      isLight
                        ? "bg-black/[0.05] text-[#3a3a3c] hover:bg-black/[0.09]"
                        : "bg-white/[0.08] text-[#d1d1d6] hover:bg-white/[0.14]"
                    }`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={saving || !signedIn}
                    onClick={async () => {
                      await props.onLinkAlias(scannedName, item.team.name, item.league);
                      props.onClose();
                    }}
                    className="liquid-active-item inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold transition active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>{language === "mm" ? "ချိတ်မည်" : "Link"}</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div
          className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-t px-4 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-5 sm:pb-3.5 ${hairline}`}
        >
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              props.onClose();
              props.onAddNew(league, scannedName);
            }}
            className={`inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold transition active:scale-[0.98] disabled:opacity-50 ${
              isLight
                ? "bg-black/[0.055] text-[#111113] hover:bg-black/[0.1]"
                : "bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.14]"
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{language === "mm" ? "အသင်းအသစ် ထည့်မည်" : "Add as new team"}</span>
          </button>

          <button
            type="button"
            onClick={props.onClose}
            disabled={saving}
            className={`inline-flex h-10 items-center rounded-full px-4 text-[12.5px] font-semibold transition active:scale-[0.98] disabled:opacity-50 ${inkSecondary} ${
              isLight ? "bg-black/[0.05] hover:bg-black/[0.09]" : "bg-white/[0.08] hover:bg-white/[0.14]"
            }`}
          >
            {language === "mm" ? "ပိတ်မည်" : "Close"}
          </button>
        </div>
      </div>
    </div>
  );
}
