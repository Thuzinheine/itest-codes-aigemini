import React, { useMemo, useState } from "react";
import { Bell, BellOff, CheckCheck, Trash2, Volume2, VolumeX, X } from "lucide-react";
import { formatMix555ClockFromMs, type Mix555NoticeItem } from "../../lib/mix555";

interface Mix555NoticePanelProps {
  open: boolean;
  isLight: boolean;
  language: "mm" | "en";
  items: Mix555NoticeItem[];
  enabled: boolean;
  soundEnabled: boolean;
  onClose: () => void;
  onToggleEnabled: () => void;
  onToggleSound: () => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  onSelectNotice: (item: Mix555NoticeItem) => void;
}

type NoticeFilter = "all" | "body" | "goal";

export function Mix555NoticePanel({
  open,
  isLight,
  language,
  items,
  enabled,
  soundEnabled,
  onClose,
  onToggleEnabled,
  onToggleSound,
  onMarkAllRead,
  onClearAll,
  onSelectNotice,
}: Mix555NoticePanelProps) {
  const [filter, setFilter] = useState<NoticeFilter>("all");

  const filtered = useMemo(() => {
    if (filter === "all") return items;
    return items.filter((item) => item.kind === filter);
  }, [items, filter]);

  const unreadCount = useMemo(
    () => items.reduce((sum, item) => sum + (item.read ? 0 : 1), 0),
    [items]
  );

  if (!open) return null;

  const formatSide = (val: string) =>
    val === "home"
      ? language === "mm"
        ? "အိမ် ↑"
        : "Home ↑"
      : language === "mm"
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
      return isLight
        ? "bg-sky-50 text-sky-700"
        : "bg-sky-500/15 text-sky-300";
    }
    if (kind === "goal") {
      return isLight
        ? "bg-violet-50 text-violet-700"
        : "bg-violet-500/15 text-violet-300";
    }
    return isLight
      ? "bg-amber-50 text-amber-700"
      : "bg-amber-500/15 text-warn";
  };

  return (
    <div
      role="presentation"
      onClick={onClose}
      className="confirm-dialog-backdrop fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/60 p-0 lg:p-4 backdrop-blur-[3px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={language === "mm" ? "555mix ကြေးပြောင်း အသိပေးချက်" : "555mix odds change notices"}
        onClick={(e) => e.stopPropagation()}
        className={`mix555-sheet-panel flex w-full max-w-none md:max-w-lg lg:max-w-lg max-h-[85dvh] lg:max-h-[80dvh] flex-col overflow-hidden rounded-t-[28px] lg:rounded-2xl border-t md:border-x lg:border border-b-0 lg:border-b shadow-[0_-12px_40px_rgba(2,6,23,0.35)] lg:shadow-2xl ${
          isLight ? "bg-slate-50 border-slate-200 text-slate-900" : "bg-slate-950 border-slate-800 text-slate-100"
        }`}
      >
        {/* Drag handle for mobile & tablet bottom sheet */}
        <div className={`flex shrink-0 justify-center pt-2.5 pb-1 lg:hidden ${isLight ? "bg-white" : "bg-slate-900/95"}`}>
          <span aria-hidden="true" className={`h-1 w-10 rounded-full ${isLight ? "bg-slate-300/90" : "bg-slate-700"}`} />
        </div>

        {/* Header */}
        <div
          className={`flex shrink-0 items-center justify-between gap-3 border-b px-4 pt-2 pb-3 sm:px-5 lg:py-3.5 ${
            isLight ? "border-slate-200/80 bg-white" : "border-slate-800/80 bg-slate-900/95"
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-[15px] sm:text-base font-bold leading-snug tracking-tight">
                {language === "mm" ? "555mix အသိပေးချက်များ" : "555mix Notices"}
              </h3>
              {unreadCount > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                    isLight ? "bg-amber-100 text-warn" : "bg-amber-500/20 text-warn"
                  }`}
                >
                  {unreadCount}
                </span>
              )}
            </div>
            <p className={`text-[11px] mt-0.5 ${isLight ? "text-slate-500" : "text-slate-400"}`}>
              {enabled
                ? language === "mm"
                  ? "ကြေးပြောင်းတိုင်း အလိုအလျောက် သတိပေးနေပါသည်"
                  : "Live alerts are on for every odds change"
                : language === "mm"
                ? "အသိပေးချက်ကို ယာယီပိတ်ထားပါသည်"
                : "Live alerts are currently paused"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={language === "mm" ? "ပိတ်ရန်" : "Close"}
            className={`shrink-0 rounded-full p-2 transition ${
              isLight
                ? "bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700"
                : "bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-slate-200"
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Controls strip */}
        <div
          className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 sm:px-5 ${
            isLight ? "border-slate-200/70 bg-white/80" : "border-slate-800/70 bg-slate-900/60"
          }`}
        >
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: "all", label: language === "mm" ? "အားလုံး" : "All" },
                { id: "body", label: "Body" },
                { id: "goal", label: "Goal" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  filter === opt.id
                    ? isLight
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-950"
                    : isLight
                    ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleEnabled}
              title={enabled ? (language === "mm" ? "Notice ပိတ်ရန်" : "Mute notices") : (language === "mm" ? "Notice ဖွင့်ရန်" : "Enable notices")}
              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold transition ${
                enabled
                  ? isLight
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                  : isLight
                  ? "border-slate-200 bg-slate-100 text-slate-500"
                  : "border-slate-700 bg-slate-800 text-slate-400"
              }`}
            >
              {enabled ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
              <span>{enabled ? "ON" : "OFF"}</span>
            </button>
            <button
              type="button"
              onClick={onToggleSound}
              title={soundEnabled ? (language === "mm" ? "အသံပိတ်ရန်" : "Mute sound") : (language === "mm" ? "အသံဖွင့်ရန်" : "Enable sound")}
              aria-label={soundEnabled ? "Mute alert sound" : "Enable alert sound"}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                soundEnabled
                  ? isLight
                    ? "border-sky-200 bg-sky-50 text-sky-700"
                    : "border-sky-500/30 bg-sky-500/15 text-sky-300"
                  : isLight
                  ? "border-slate-200 bg-slate-100 text-slate-400 hover:text-slate-600"
                  : "border-slate-700 bg-slate-800 text-slate-500 hover:text-slate-300"
              }`}
            >
              {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                title={language === "mm" ? "အားလုံးဖတ်ပြီးမှတ်" : "Mark all read"}
                aria-label={language === "mm" ? "အားလုံးဖတ်ပြီးမှတ်" : "Mark all read"}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                  isLight
                    ? "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                    : "border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                <CheckCheck className="h-3.5 w-3.5" />
              </button>
            )}
            {items.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                title={language === "mm" ? "စာရင်းရှင်းရန်" : "Clear notices"}
                aria-label={language === "mm" ? "စာရင်းရှင်းရန်" : "Clear notices"}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                  isLight
                    ? "border-slate-200 bg-white text-slate-400 hover:bg-red-50 hover:text-[#DC2626] hover:border-red-200"
                    : "border-slate-700 bg-slate-800 text-slate-500 hover:bg-[#EF4444]/15 hover:text-[#EF4444] hover:border-[#EF4444]/30"
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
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
              <p className={`text-sm font-medium ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                {language === "mm" ? "ကြေးပြောင်း အသိပေးချက် မရှိသေးပါ။" : "No odds change notices yet."}
              </p>
              <p className={`text-xs ${isLight ? "text-slate-400" : "text-slate-500"}`}>
                {language === "mm"
                  ? "555mix ကြေးပြောင်းတာနဲ့ ဒီနေရာမှာ အလိုအလျောက် စုပြပေးပါမယ်။"
                  : "New 555mix odds moves will appear here automatically."}
              </p>
            </div>
          ) : (
            <ul className={`divide-y ${isLight ? "divide-slate-200/70" : "divide-slate-800/80"}`}>
              {filtered.map((item) => {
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
                          <span className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums">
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
