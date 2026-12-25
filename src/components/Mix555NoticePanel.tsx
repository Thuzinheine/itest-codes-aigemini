import React, { useMemo } from "react";
import { Bell, Settings as SettingsIcon, X } from "lucide-react";
import { formatMix555ClockFromMs, type Mix555NoticeItem } from "../../lib/mix555";
import {
  formatMatchAlertSource,
  isMatchNoticeItem,
  type MatchNoticeItem,
  type UnifiedNoticeItem,
} from "../lib/matchAlerts";

export type NoticeFilter = "all" | "body" | "goal" | "match";

interface Mix555NoticePanelProps {
  open: boolean;
  isLight: boolean;
  language: "mm" | "en";
  items: UnifiedNoticeItem[];
  enabled: boolean;
  matchAlertsEnabled: boolean;
  filter: NoticeFilter;
  onClose: () => void;
  onOpenSettings: () => void;
  onSelectNotice: (item: UnifiedNoticeItem) => void;
}

export function Mix555NoticePanel({
  open,
  isLight,
  language,
  items,
  enabled,
  matchAlertsEnabled,
  filter,
  onClose,
  onOpenSettings,
  onSelectNotice,
}: Mix555NoticePanelProps) {
  const filtered = useMemo(() => {
    if (filter === "all") return items;
    if (filter === "match") return items.filter((item) => isMatchNoticeItem(item));
    return items.filter((item) => !isMatchNoticeItem(item) && item.kind === filter);
  }, [items, filter]);

  const unreadCount = useMemo(
    () => filtered.reduce((sum, item) => sum + (item.read ? 0 : 1), 0),
    [filtered]
  );

  if (!open) return null;

  const mm = language === "mm";

  const formatSide = (val: string) =>
    val === "home"
      ? mm
        ? "အိမ် ↑"
        : "Home ↑"
      : mm
      ? "ဧည့် ↑"
      : "Away ↑";

  const valueColorClass = (item: Mix555NoticeItem) => {
    if (item.kind === "side") return "text-warn";
    if (item.direction === "up") return isLight ? "text-green-600" : "text-green-500";
    if (item.direction === "down") return isLight ? "text-[#DC2626]" : "text-[#EF4444]";
    return "text-warn";
  };

  const dotColorClass = (item: Mix555NoticeItem) => {
    if (item.kind === "side") return "bg-amber-500";
    if (item.direction === "up") return isLight ? "bg-green-600" : "bg-green-500";
    if (item.direction === "down") return isLight ? "bg-[#DC2626]" : "bg-[#EF4444]";
    return "bg-amber-500";
  };

  const marketTagClass = (kind: Mix555NoticeItem["kind"]) => {
    if (kind === "body") {
      return isLight ? "bg-sky-50 text-sky-700" : "bg-sky-500/15 text-sky-300";
    }
    if (kind === "goal") {
      return isLight ? "bg-violet-50 text-violet-700" : "bg-violet-500/15 text-violet-300";
    }
    return isLight ? "bg-amber-50 text-amber-700" : "bg-amber-500/15 text-warn";
  };

  const matchDotClass = (kind: MatchNoticeItem["kind"]) => {
    if (kind === "kickoff") return isLight ? "bg-green-600" : "bg-green-500";
    if (kind === "score") return isLight ? "bg-emerald-600" : "bg-emerald-400";
    return isLight ? "bg-slate-500" : "bg-slate-400";
  };

  const matchTagClass = (kind: MatchNoticeItem["kind"]) => {
    if (kind === "kickoff") {
      return isLight ? "bg-green-50 text-green-700" : "bg-green-500/15 text-green-400";
    }
    if (kind === "score") {
      return isLight ? "bg-emerald-50 text-emerald-700" : "bg-emerald-500/15 text-emerald-300";
    }
    return isLight ? "bg-slate-100 text-slate-700" : "bg-slate-800 text-slate-300";
  };

  const matchTagLabel = (kind: MatchNoticeItem["kind"]) => {
    if (kind === "kickoff") return mm ? "ပွဲစ" : "Kick-off";
    if (kind === "score") return mm ? "ဂိုး" : "Goal";
    return mm ? "ပွဲပြီး" : "FT";
  };

  const filterLabel =
    filter === "body"
      ? "Body"
      : filter === "goal"
      ? "Goal"
      : filter === "match"
      ? mm
        ? "ပွဲစဉ်"
        : "Match"
      : mm
      ? "အားလုံး"
      : "All";

  const activeSummary =
    enabled || matchAlertsEnabled
      ? mm
        ? "ဖွင့်ထား"
        : "ON"
      : mm
      ? "ပိတ်ထား"
      : "OFF";

  return (
    <div
      role="presentation"
      onClick={onClose}
      className="confirm-dialog-backdrop fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/60 p-0 lg:p-4 backdrop-blur-[3px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mm ? "အသိပေးချက်များ" : "Notifications"}
        onClick={(e) => e.stopPropagation()}
        className={`mix555-sheet-panel flex w-full max-w-none md:max-w-lg lg:max-w-lg max-h-[85dvh] lg:max-h-[80dvh] flex-col overflow-hidden rounded-t-[28px] lg:rounded-2xl border-t md:border-x lg:border border-b-0 lg:border-b shadow-[0_-12px_40px_rgba(2,6,23,0.35)] lg:shadow-2xl ${
          isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-slate-950 border-slate-800 text-slate-100"
        }`}
      >
        {/* Drag handle for mobile & tablet bottom sheet */}
        <div className={`flex shrink-0 justify-center pt-2.5 pb-1 lg:hidden ${isLight ? "bg-white" : "bg-slate-900/95"}`}>
          <span aria-hidden="true" className={`h-1 w-10 rounded-full ${isLight ? "bg-slate-300/90" : "bg-slate-700"}`} />
        </div>

        {/* Clean header — controls live in Settings -> Notifications */}
        <div
          className={`flex shrink-0 items-center justify-between gap-3 border-b px-4 pt-2 pb-3 sm:px-5 lg:py-3.5 ${
            isLight ? "border-slate-200/80 bg-white" : "border-slate-800/80 bg-slate-900/95"
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-[14px] sm:text-[15px] lg:text-base font-bold leading-snug tracking-tight">
                {mm ? "အသိပေးချက်များ" : "Notices"}
              </h3>
              {unreadCount > 0 && (
                <span
                  className={`font-mono text-[11px] sm:text-xs font-bold tabular-nums ${
                    isLight ? "text-amber-700" : "text-warn"
                  }`}
                >
                  {unreadCount}
                </span>
              )}
            </div>
            <p className={`text-[10.5px] sm:text-[11px] mt-0.5 ${isLight ? "text-slate-500" : "text-slate-400"}`}>
              {filterLabel} · {activeSummary}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label={mm ? "အသိပေးချက် Setting ဖွင့်ရန်" : "Open notification settings"}
              title={mm ? "အသိပေးချက် Setting" : "Notification settings"}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition ${
                isLight
                  ? "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-800"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
              }`}
            >
              <SettingsIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={mm ? "ပိတ်ရန်" : "Close"}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition ${
                isLight
                  ? "bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700"
                  : "bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-slate-200"
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Notice list */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(1rem,env(safe-area-inset-bottom))]">
          {filtered.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2">
              <div
                className={`mx-auto inline-flex h-11 w-11 items-center justify-center rounded-full ${
                  isLight ? "bg-slate-100 text-slate-400" : "bg-slate-900 text-slate-600"
                }`}
              >
                <Bell className="h-5 w-5" />
              </div>
              <p className={`text-[13px] sm:text-sm font-medium ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                {mm ? "အသိပေးချက် မရှိသေးပါ။" : "No notices yet."}
              </p>
              <p className={`text-[11px] sm:text-xs ${isLight ? "text-slate-400" : "text-slate-500"}`}>
                {mm
                  ? "555mix ကြေးပြောင်းတာနဲ့ Local/555mix ပွဲစ၊ ဂိုး၊ ပွဲပြီးသတင်းတွေ ဒီနေရာမှာ ပေါ်လာပါမယ်။"
                  : "Odds moves and live match events (kick-off, goals, FT) will appear here."}
              </p>
            </div>
          ) : (
            <ul className={`divide-y ${isLight ? "divide-slate-200/70" : "divide-slate-800/80"}`}>
              {filtered.map((item) => {
                if (isMatchNoticeItem(item)) {
                  const sourceText = formatMatchAlertSource(item.source, language);
                  const homeScored = item.kind === "score" && (item.scorerSide === "home" || item.scorerSide === "both");
                  const awayScored = item.kind === "score" && (item.scorerSide === "away" || item.scorerSide === "both");
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => onSelectNotice(item)}
                        className={`w-full text-left px-4 py-3 sm:px-5 transition flex items-start gap-3 ${
                          item.read
                            ? isLight
                              ? "bg-transparent hover:bg-white"
                              : "bg-transparent hover:bg-slate-900/70"
                            : isLight
                            ? "bg-white hover:bg-slate-50"
                            : "bg-slate-900/70 hover:bg-slate-900"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${matchDotClass(item.kind)} ${
                            item.read ? "opacity-45" : ""
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p
                              className={`text-[13px] font-semibold leading-snug truncate ${
                                isLight ? "text-slate-900" : "text-slate-100"
                              }`}
                            >
                              <span className={homeScored ? (isLight ? "text-emerald-700 font-bold" : "text-emerald-400 font-bold") : ""}>
                                {item.homeTeam}
                              </span>{" "}
                              <span className={`font-normal ${isLight ? "text-slate-400" : "text-slate-500"}`}>Vs</span>{" "}
                              <span className={awayScored ? (isLight ? "text-emerald-700 font-bold" : "text-emerald-400 font-bold") : ""}>
                                {item.awayTeam}
                              </span>
                            </p>
                            <span
                              className={`shrink-0 font-mono text-[10px] tabular-nums mt-0.5 ${
                                isLight ? "text-slate-400" : "text-slate-500"
                              }`}
                            >
                              {formatMix555ClockFromMs(item.at)}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span
                              className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold leading-none ${matchTagClass(
                                item.kind
                              )}`}
                            >
                              {matchTagLabel(item.kind)}
                            </span>
                            {item.kind === "score" && item.from ? (
                              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] sm:text-xs tabular-nums">
                                <span className={isLight ? "text-slate-400" : "text-slate-500"}>{item.from}</span>
                                <span aria-hidden="true" className={isLight ? "text-slate-300" : "text-slate-600"}>
                                  →
                                </span>
                                <span className={`font-bold ${isLight ? "text-emerald-700" : "text-emerald-400"}`}>
                                  {item.to}
                                </span>
                              </span>
                            ) : (
                              <span
                                className={`font-mono text-[11px] sm:text-xs font-bold tabular-nums ${
                                  isLight ? "text-slate-900" : "text-slate-100"
                                }`}
                              >
                                {item.to || "0 - 0"}
                              </span>
                            )}
                            {typeof item.minute === "number" && item.kind !== "finished" && (
                              <span className={`font-mono text-[10px] tabular-nums ${isLight ? "text-slate-500" : "text-slate-400"}`}>
                                {item.minute}&apos;
                              </span>
                            )}
                            <span className={`text-[10px] truncate ${isLight ? "text-slate-400" : "text-slate-500"}`}>
                              · {sourceText}
                              {item.league ? ` · ${item.league}` : ""}
                            </span>
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                }

                const fromLabel = item.kind === "side" ? formatSide(item.from) : item.from || "—";
                const toLabel = item.kind === "side" ? formatSide(item.to) : item.to || "—";
                const marketLabel = item.kind === "body" ? "Body" : item.kind === "goal" ? "Goal" : "Side";
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onSelectNotice(item)}
                      className={`w-full text-left px-4 py-3 sm:px-5 transition flex items-start gap-3 ${
                        item.read
                          ? isLight
                            ? "bg-transparent hover:bg-white"
                            : "bg-transparent hover:bg-slate-900/70"
                          : isLight
                          ? "bg-white hover:bg-slate-50"
                          : "bg-slate-900/70 hover:bg-slate-900"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dotColorClass(item)} ${
                          item.read ? "opacity-45" : ""
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p
                            className={`text-[13px] font-semibold leading-snug truncate ${
                              isLight ? "text-slate-900" : "text-slate-100"
                            }`}
                          >
                            {item.homeTeam}{" "}
                            <span className={`font-normal ${isLight ? "text-slate-400" : "text-slate-500"}`}>Vs</span>{" "}
                            {item.awayTeam}
                          </p>
                          <span
                            className={`shrink-0 font-mono text-[10px] tabular-nums mt-0.5 ${
                              isLight ? "text-slate-400" : "text-slate-500"
                            }`}
                          >
                            {formatMix555ClockFromMs(item.at)}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span
                            className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold leading-none ${marketTagClass(
                              item.kind
                            )}`}
                          >
                            {marketLabel}
                          </span>
                          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] sm:text-xs tabular-nums">
                            <span
                              className={`relative inline-block px-0.5 ${
                                isLight ? "text-slate-500" : "text-slate-400"
                              }`}
                            >
                              {fromLabel}
                              <span
                                aria-hidden="true"
                                className={`pointer-events-none absolute -inset-x-0.5 top-1/2 h-[1.15px] -translate-y-1/2 -rotate-[14deg] rounded-full ${
                                  isLight ? "bg-slate-400/80" : "bg-slate-500/85"
                                }`}
                              />
                            </span>
                            <span aria-hidden="true" className={isLight ? "text-slate-300" : "text-slate-600"}>
                              →
                            </span>
                            <span className={`font-bold ${valueColorClass(item)}`}>{toLabel}</span>
                          </span>
                          {item.league && (
                            <span className={`text-[10px] truncate ${isLight ? "text-slate-400" : "text-slate-500"}`}>
                              · {item.league}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
