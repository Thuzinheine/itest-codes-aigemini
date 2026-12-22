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
          // Empty query: show best similarity matches for `scannedName` first,
          // prioritizing the row's own league when known.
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-3 py-3 backdrop-blur-[2px] pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4"
      role="presentation"
      onClick={() => {
        if (!saving) props.onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`flex max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] w-full max-w-lg flex-col rounded-2xl border shadow-xl overflow-hidden ${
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
          <div className="min-w-0 space-y-1">
            <h3 id={titleId} className="text-base font-bold leading-snug">
              {language === "mm" ? "Registry အသင်းနှင့် Alias ချိတ်ရန်" : "Link as Alias"}
            </h3>
            <p className={`text-xs flex flex-wrap items-center gap-1.5 ${isLight ? "text-slate-600" : "text-slate-400"}`}>
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${
                  isLight
                    ? "border-slate-300 bg-slate-100 text-slate-900"
                    : "border-slate-600 bg-slate-800 text-slate-100"
                }`}
              >
                {scannedName}
              </span>
              {league && <span className="truncate opacity-80">· {league}</span>}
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

        {/* Search + Auth notice */}
        <div className="px-5 pt-3.5 pb-2 space-y-2.5">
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
                  ? "Alias သိမ်းထားဖို့ Google Account အရင်ဝင်ပေးပါ။"
                  : "Sign in with Google to save aliases across devices."}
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

          <div className="relative">
            <Search
              className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${
                isLight ? "text-slate-400" : "text-slate-500"
              }`}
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
              className={`w-full rounded-xl border py-2 pl-9 pr-8 text-sm focus:outline-none focus:ring-1 focus:ring-focus ${
                isLight
                  ? "border-slate-300 bg-white text-slate-900 placeholder:text-slate-400"
                  : "border-slate-700 bg-slate-950 text-slate-100 placeholder:text-slate-500"
              }`}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className={`absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 ${
                  isLight ? "text-slate-400 hover:text-slate-700" : "text-slate-500 hover:text-slate-200"
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto px-5 py-2 space-y-1.5 min-h-[12rem]">
          {results.length === 0 ? (
            <div className={`py-10 text-center text-xs space-y-2 ${isLight ? "text-slate-500" : "text-slate-400"}`}>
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
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition ${
                  isLight
                    ? "border-slate-200 bg-slate-50/60 hover:bg-slate-100/80"
                    : "border-slate-800 bg-slate-800/40 hover:bg-slate-800/80"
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
                    <span className={`truncate text-sm font-semibold ${isLight ? "text-slate-900" : "text-slate-100"}`}>
                      {item.team.name}
                    </span>
                  </div>
                  <p className={`truncate text-[11px] ${isLight ? "text-slate-500" : "text-slate-400"}`}>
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
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-btn border transition disabled:opacity-50 ${
                      isLight
                        ? "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
                        : "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-700"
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
                    className="inline-flex h-8 items-center gap-1 rounded-btn bg-fill px-2.5 text-xs font-semibold text-on-fill hover:opacity-90 transition disabled:opacity-40 disabled:cursor-not-allowed"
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
          className={`flex flex-wrap items-center justify-between gap-2 border-t px-5 py-3.5 ${
            isLight
              ? "border-slate-200 bg-slate-50/70"
              : "border-slate-700/80 bg-slate-900/90"
          }`}
        >
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              props.onClose();
              props.onAddNew(league, scannedName);
            }}
            className={`inline-flex h-9 items-center gap-1.5 rounded-btn border px-3 text-xs font-semibold transition disabled:opacity-50 ${
              isLight
                ? "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                : "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{language === "mm" ? "အသင်းအသစ် ထည့်မည်" : "Add as new team"}</span>
          </button>

          <button
            type="button"
            onClick={props.onClose}
            disabled={saving}
            className={`inline-flex h-9 items-center rounded-btn border px-3.5 text-xs font-semibold transition disabled:opacity-50 ${
              isLight
                ? "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                : "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
            }`}
          >
            {language === "mm" ? "ပိတ်မည်" : "Close"}
          </button>
        </div>
      </div>
    </div>
  );
}
