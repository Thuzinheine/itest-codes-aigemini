import React, { useEffect, useMemo, useState } from "react";
import { Bell, CheckCheck, ExternalLink, Megaphone, Pin, Settings as SettingsIcon, X } from "lucide-react";
import { formatMix555ClockFromMs, type Mix555NoticeItem } from "../../lib/mix555";
import {
  formatMatchAlertSource,
  isMatchNoticeItem,
  resolveGoalScoreDisplay,
  type MatchNoticeItem,
  type UnifiedNoticeItem,
} from "../lib/matchAlerts";
import type { BroadcastNotice } from "../lib/broadcastNoticeStore";

export type NoticeFilter = "all" | "body" | "goal" | "match";
type PanelFilter = NoticeFilter | "admin";

export type BellBroadcastNotice = BroadcastNotice & { read: boolean };

type CombinedNoticeEntry =
  | { entryKind: "notice"; key: string; at: number; read: boolean; pinned: false; notice: UnifiedNoticeItem }
  | { entryKind: "broadcast"; key: string; at: number; read: boolean; pinned: boolean; broadcast: BellBroadcastNotice };

interface Mix555NoticePanelProps {
  open: boolean;
  isLight: boolean;
  language: "mm" | "en";
  items: UnifiedNoticeItem[];
  broadcasts?: BellBroadcastNotice[];
  enabled: boolean;
  matchAlertsEnabled: boolean;
  filter: NoticeFilter;
  onClose: () => void;
  onOpenSettings: () => void;
  onSelectNotice: (item: UnifiedNoticeItem) => void;
  onSelectBroadcast?: (notice: BellBroadcastNotice) => void;
  onMarkAllRead?: () => void;
}

export function Mix555NoticePanel({
  open,
  isLight,
  language,
  items,
  broadcasts = [],
  enabled,
  matchAlertsEnabled,
  filter,
  onClose,
  onOpenSettings,
  onSelectNotice,
  onSelectBroadcast,
  onMarkAllRead,
}: Mix555NoticePanelProps) {
  const [panelFilter, setPanelFilter] = useState<PanelFilter>(filter);

  useEffect(() => {
    if (open) {
      setPanelFilter(filter);
    }
  }, [open, filter]);

  const combinedEntries = useMemo<CombinedNoticeEntry[]>(() => {
    const noticeEntries: CombinedNoticeEntry[] = items.map((item) => ({
      entryKind: "notice",
      key: `n:${item.id}`,
      at: item.at,
      read: item.read,
      pinned: false,
      notice: item,
    }));
    const broadcastEntries: CombinedNoticeEntry[] = broadcasts.map((bc) => ({
      entryKind: "broadcast",
      key: `b:${bc.id}`,
      at: bc.atMs,
      read: bc.read,
      pinned: bc.pinned,
      broadcast: bc,
    }));
    return [...broadcastEntries, ...noticeEntries].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.at - a.at;
    });
  }, [items, broadcasts]);

  const tabUnread = useMemo(() => {
    const counts: Record<PanelFilter, number> = {
      all: 0,
      body: 0,
      goal: 0,
      match: 0,
      admin: 0,
    };
    for (const entry of combinedEntries) {
      if (entry.read) continue;
      counts.all += 1;
      if (entry.entryKind === "broadcast") {
        counts.admin += 1;
      } else if (isMatchNoticeItem(entry.notice)) {
        counts.match += 1;
      } else if (entry.notice.kind === "body") {
        counts.body += 1;
      } else if (entry.notice.kind === "goal") {
        counts.goal += 1;
      }
    }
    return counts;
  }, [combinedEntries]);

  const filtered = useMemo(() => {
    if (panelFilter === "all") return combinedEntries;
    if (panelFilter === "admin") {
      return combinedEntries.filter((entry) => entry.entryKind === "broadcast");
    }
    if (panelFilter === "match") {
      return combinedEntries.filter(
        (entry) => entry.entryKind === "notice" && isMatchNoticeItem(entry.notice)
      );
    }
    return combinedEntries.filter(
      (entry) =>
        entry.entryKind === "notice" &&
        !isMatchNoticeItem(entry.notice) &&
        entry.notice.kind === panelFilter
    );
  }, [combinedEntries, panelFilter]);

  const unreadCount = useMemo(
    () => filtered.reduce((sum, entry) => sum + (entry.read ? 0 : 1), 0),
    [filtered]
  );

  if (!open) return null;

  const mm = language === "mm";
  const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const inkSecondary = isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]";
  const inkMuted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const hairline = isLight ? "border-black/[0.06]" : "border-white/[0.07]";
  const greenText = isLight ? "text-[#10B981]" : "text-[#10B981]";
  const crimsonText = isLight ? "text-[#EF4444]" : "text-[#EF4444]";
  const warnText = isLight ? "text-[#9a5200]" : "text-[#ffd60a]";

  const iconBtnClass = isLight
    ? "bg-black/[0.05] text-[#3a3a3c] hover:bg-black/[0.09] hover:text-[#111113]"
    : "bg-white/[0.08] text-[#d1d1d6] hover:bg-white/[0.14] hover:text-white";

  const formatSide = (val: string) =>
    val === "home"
      ? mm
        ? "အိမ် ↑"
        : "Home ↑"
      : mm
      ? "ဧည့် ↑"
      : "Away ↑";

  const valueColorClass = (item: Mix555NoticeItem) => {
    if (item.kind === "side") return warnText;
    if (item.direction === "up") return greenText;
    if (item.direction === "down") return crimsonText;
    return warnText;
  };

  const dotColorClass = (item: Mix555NoticeItem) => {
    if (item.kind === "side") return "bg-[#ff9f0a]";
    if (item.direction === "up") return "bg-[#10B981]";
    if (item.direction === "down") return isLight ? "bg-[#EF4444]" : "bg-[#EF4444]";
    return "bg-[#ff9f0a]";
  };

  const marketTagClass = (kind: Mix555NoticeItem["kind"]) => {
    if (kind === "body") {
      return isLight ? "bg-black/[0.06] text-[#111113]" : "bg-white/[0.1] text-[#f5f5f7]";
    }
    if (kind === "goal") {
      return isLight ? "bg-black/[0.05] text-[#3a3a3c]" : "bg-white/[0.08] text-[#d1d1d6]";
    }
    return isLight ? "bg-[#ff9f0a]/15 text-[#9a5200]" : "bg-[#ff9f0a]/18 text-[#ffd60a]";
  };

  const matchDotClass = (item: MatchNoticeItem) => {
    if (item.kind === "kickoff") return "bg-[#10B981]";
    if (item.kind === "score") {
      const info = resolveGoalScoreDisplay(item);
      if (info.isMultiSide) return "bg-[#ff9f0a]";
      if (info.isScoreCorrection) return isLight ? "bg-black/30" : "bg-white/35";
      return "bg-[#10B981]";
    }
    return isLight ? "bg-black/30" : "bg-white/35";
  };

  const matchTagClass = (item: MatchNoticeItem) => {
    if (item.kind === "kickoff") {
      return isLight ? "bg-[#10B981]/12 text-[#10B981]" : "bg-[#10B981]/18 text-[#10B981]";
    }
    if (item.kind === "score") {
      const info = resolveGoalScoreDisplay(item);
      if (info.isMultiSide) {
        return isLight ? "bg-[#ff9f0a]/15 text-[#9a5200]" : "bg-[#ff9f0a]/18 text-[#ffd60a]";
      }
      if (info.isScoreCorrection) {
        return isLight ? "bg-black/[0.06] text-[#3a3a3c]" : "bg-white/[0.1] text-[#d1d1d6]";
      }
      return isLight ? "bg-[#10B981]/12 text-[#10B981]" : "bg-[#10B981]/18 text-[#10B981]";
    }
    return isLight ? "bg-black/[0.06] text-[#3a3a3c]" : "bg-white/[0.1] text-[#d1d1d6]";
  };

  const matchTagLabel = (item: MatchNoticeItem) => {
    if (item.kind === "kickoff") return mm ? "ပွဲစ" : "Kick-off";
    if (item.kind === "score") {
      const info = resolveGoalScoreDisplay(item);
      if (info.isMultiSide) return mm ? "ရလဒ်" : "Score";
      if (info.isScoreCorrection) return mm ? "ပြင်ဆင်" : "Corrected";
      return mm ? "ဂိုး" : "Goal";
    }
    return mm ? "ပွဲပြီး" : "FT";
  };

  const broadcastDotClass = (tone: BroadcastNotice["tone"]) => {
    if (tone === "alert") return isLight ? "bg-[#EF4444]" : "bg-[#EF4444]";
    if (tone === "important") return "bg-[#ff9f0a]";
    if (tone === "promo") return "bg-[#10B981]";
    return isLight ? "bg-[#111113]" : "bg-[#f5f5f7]";
  };

  const broadcastTagClass = (tone: BroadcastNotice["tone"]) => {
    if (tone === "alert") {
      return isLight
        ? "border border-[#EF4444]/30 bg-[#EF4444]/12 text-[#EF4444]"
        : "border border-[#EF4444]/35 bg-[#EF4444]/18 text-[#EF4444]";
    }
    if (tone === "important") {
      return isLight ? "bg-[#ff9f0a]/15 text-[#9a5200]" : "bg-[#ff9f0a]/18 text-[#ffd60a]";
    }
    if (tone === "promo") {
      return isLight ? "bg-[#10B981]/12 text-[#10B981]" : "bg-[#10B981]/18 text-[#10B981]";
    }
    return isLight ? "bg-black/[0.06] text-[#111113]" : "bg-white/[0.1] text-[#f5f5f7]";
  };

  const broadcastToneLabel = (tone: BroadcastNotice["tone"]) => {
    if (tone === "alert") return mm ? "သတိပေး" : "Alert";
    if (tone === "important") return mm ? "အရေးကြီး" : "Important";
    if (tone === "promo") return "Promo";
    return "Admin";
  };

  const filterLabel =
    panelFilter === "body"
      ? "Body"
      : panelFilter === "goal"
      ? "Goal"
      : panelFilter === "match"
      ? mm
        ? "ပွဲစဉ်"
        : "Match"
      : panelFilter === "admin"
      ? mm
        ? "Admin သတင်း"
        : "Admin"
      : mm
      ? "အားလုံး"
      : "All";

  const filterTabs: Array<{ id: PanelFilter; label: string }> = [
    { id: "all", label: mm ? "အားလုံး" : "All" },
    { id: "admin", label: "Admin" },
    { id: "match", label: mm ? "ပွဲစဉ်" : "Match" },
    { id: "body", label: "Body" },
    { id: "goal", label: "Goal" },
  ];

  const activeSummary =
    enabled || matchAlertsEnabled
      ? mm
        ? "ဖွင့်ထား"
        : "ON"
      : mm
      ? "ပိတ်ထား"
      : "OFF";

  const rowSurface = (read: boolean) =>
    read
      ? isLight
        ? "bg-transparent hover:bg-black/[0.025]"
        : "bg-transparent hover:bg-white/[0.04]"
      : isLight
      ? "bg-white/75 hover:bg-white"
      : "bg-white/[0.05] hover:bg-white/[0.08]";

  return (
    <div
      role="presentation"
      onClick={onClose}
      className="confirm-dialog-backdrop fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 p-0 md:p-4 backdrop-blur-[4px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mm ? "အသိပေးချက်များ" : "Notifications"}
        onClick={(e) => e.stopPropagation()}
        className={`mix555-sheet-panel liquid-glass-sheet flex w-full max-w-none md:max-w-lg max-h-[86dvh] md:max-h-[80dvh] flex-col overflow-hidden rounded-t-[28px] md:rounded-3xl ${inkPrimary}`}
      >
        {/* Drag handle for mobile bottom sheet */}
        <div className="flex shrink-0 justify-center pt-2.5 pb-1 md:hidden">
          <span aria-hidden="true" className={`h-1 w-10 rounded-full ${isLight ? "bg-black/20" : "bg-white/25"}`} />
        </div>

        {/* Clean header */}
        <div className={`flex shrink-0 items-center justify-between gap-3 border-b px-4 pt-2 pb-3 sm:px-5 md:py-3.5 ${hairline}`}>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-[15px] sm:text-[16px] font-bold leading-snug tracking-tight">
                {mm ? "အသိပေးချက်များ" : "Notices"}
              </h3>
              {unreadCount > 0 && (
                <span className={`font-mono text-[12px] font-bold tabular-nums ${warnText}`}>
                  {unreadCount}
                </span>
              )}
            </div>
            <p className={`text-[12px] mt-0.5 leading-snug ${inkMuted}`}>
              {filterLabel} · {activeSummary}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {onMarkAllRead && tabUnread.all > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                aria-label={mm ? "အားလုံး ဖတ်ပြီးမှတ်ရန်" : "Mark all as read"}
                title={mm ? "အားလုံး ဖတ်ပြီးမှတ်ရန်" : "Mark all read"}
                className={`inline-flex h-10 w-10 md:h-9 md:w-9 items-center justify-center rounded-full transition active:scale-95 ${iconBtnClass}`}
              >
                <CheckCheck className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label={mm ? "အသိပေးချက် Setting ဖွင့်ရန်" : "Open notification settings"}
              title={mm ? "အသိပေးချက် Setting" : "Notification settings"}
              className={`inline-flex h-10 w-10 md:h-9 md:w-9 items-center justify-center rounded-full transition active:scale-95 ${iconBtnClass}`}
            >
              <SettingsIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={mm ? "ပိတ်ရန်" : "Close"}
              className={`inline-flex h-10 w-10 md:h-9 md:w-9 items-center justify-center rounded-full transition active:scale-95 ${iconBtnClass}`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Liquid Glass filter bar */}
        <div
          role="tablist"
          aria-label={mm ? "အသိပေးချက် စစ်ထုတ်ရန်" : "Filter notices"}
          className={`flex shrink-0 items-center gap-1 overflow-x-auto no-scrollbar border-b px-3 py-2 sm:px-4 ${hairline}`}
        >
          {filterTabs.map((tab) => {
            const selected = panelFilter === tab.id;
            const count = tabUnread[tab.id];
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => setPanelFilter(tab.id)}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold whitespace-nowrap transition active:scale-[0.98] ${
                  selected
                    ? "liquid-active-item"
                    : isLight
                    ? "text-[#3a3a3c] hover:bg-black/[0.05] hover:text-[#111113]"
                    : "text-[#d1d1d6] hover:bg-white/[0.08] hover:text-white"
                }`}
              >
                <span>{tab.label}</span>
                {count > 0 && (
                  <span
                    className={`font-mono text-[11.5px] font-bold tabular-nums leading-none ${
                      selected ? (isLight ? "text-[#9a5200]" : "text-[#ffd60a]") : warnText
                    }`}
                  >
                    {count > 99 ? "99+" : count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Notice list */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(1rem,env(safe-area-inset-bottom))]">
          {filtered.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2.5">
              <div
                className={`mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full ${
                  isLight ? "bg-black/[0.05] text-[#6e6e73]" : "bg-white/[0.07] text-[#8e8e93]"
                }`}
              >
                <Bell className="h-5 w-5" />
              </div>
              <p className={`text-[14px] font-semibold ${inkSecondary}`}>
                {mm ? "အသိပေးချက် မရှိသေးပါ။" : "No notices yet."}
              </p>
              <p className={`text-[12.5px] leading-relaxed ${inkMuted}`}>
                {mm
                  ? "555mix ကြေးပြောင်းတာနဲ့ Local/555mix ပွဲစ၊ ဂိုး၊ ပွဲပြီးသတင်းတွေ ဒီနေရာမှာ ပေါ်လာပါမယ်။"
                  : "Odds moves and live match events (kick-off, goals, FT) will appear here."}
              </p>
            </div>
          ) : (
            <ul className={`divide-y ${isLight ? "divide-black/[0.055]" : "divide-white/[0.065]"}`}>
              {filtered.map((entry) => {
                if (entry.entryKind === "broadcast") {
                  const bc = entry.broadcast;
                  return (
                    <li key={entry.key}>
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => onSelectBroadcast?.(bc)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onSelectBroadcast?.(bc);
                          }
                        }}
                        className={`w-full cursor-pointer text-left px-4 py-3.5 sm:px-5 transition flex items-start gap-3 ${rowSurface(bc.read)}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`mt-2 h-2 w-2 shrink-0 rounded-full ${
                            bc.read
                              ? isLight ? "bg-black/20" : "bg-white/25"
                              : broadcastDotClass(bc.tone)
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className={`text-[13.5px] font-semibold leading-snug break-words ${inkPrimary}`}>
                              {bc.title}
                            </p>
                            <span className={`shrink-0 font-mono text-[11.5px] tabular-nums mt-0.5 ${inkMuted}`}>
                              {formatMix555ClockFromMs(bc.atMs)}
                            </span>
                          </div>
                          <p className={`mt-1 text-[12.5px] leading-relaxed line-clamp-3 whitespace-pre-line break-words ${inkSecondary}`}>
                            {bc.body}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold leading-tight ${broadcastTagClass(
                                bc.tone
                              )}`}
                            >
                              <Megaphone className="h-3 w-3" />
                              {broadcastToneLabel(bc.tone)}
                            </span>
                            {bc.pinned && (
                              <span className={`inline-flex items-center gap-1 text-[11.5px] font-medium ${warnText}`}>
                                <Pin className="h-3 w-3" />
                                {mm ? "Pin" : "Pinned"}
                              </span>
                            )}
                            {bc.linkUrl && (
                              <a
                                href={bc.linkUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectBroadcast?.(bc);
                                }}
                                className={`inline-flex items-center gap-1 text-[12px] font-semibold underline underline-offset-2 ${greenText}`}
                              >
                                {mm ? "ဆက်ကြည့်ရန်" : "Open link"}
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                }

                const item = entry.notice;
                if (isMatchNoticeItem(item)) {
                  const sourceText = formatMatchAlertSource(item.source, language);
                  const scoreInfo = item.kind === "score" ? resolveGoalScoreDisplay(item) : null;
                  const homeScored = Boolean(scoreInfo?.homeScored);
                  const awayScored = Boolean(scoreInfo?.awayScored);
                  const hasSplitScore =
                    scoreInfo !== null &&
                    scoreInfo.homeTo !== null &&
                    scoreInfo.awayTo !== null;
                  const singleDelta =
                    scoreInfo && homeScored && scoreInfo.homeDelta && scoreInfo.homeDelta > 1
                      ? scoreInfo.homeDelta
                      : scoreInfo && awayScored && scoreInfo.awayDelta && scoreInfo.awayDelta > 1
                      ? scoreInfo.awayDelta
                      : null;
                  return (
                    <li key={entry.key}>
                      <button
                        type="button"
                        onClick={() => onSelectNotice(item)}
                        className={`w-full text-left px-4 py-3.5 sm:px-5 transition flex items-start gap-3 ${rowSurface(item.read)}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`mt-2 h-2 w-2 shrink-0 rounded-full ${matchDotClass(item)} ${
                            item.read ? "opacity-40" : ""
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p className={`text-[13.5px] font-semibold leading-snug truncate ${inkPrimary}`}>
                              <span className={homeScored ? `${greenText} font-bold` : ""}>
                                {item.homeTeam}
                              </span>{" "}
                              <span className={`font-normal ${inkMuted}`}>Vs</span>{" "}
                              <span className={awayScored ? `${greenText} font-bold` : ""}>
                                {item.awayTeam}
                              </span>
                            </p>
                            <span className={`shrink-0 font-mono text-[11.5px] tabular-nums mt-0.5 ${inkMuted}`}>
                              {formatMix555ClockFromMs(item.at)}
                            </span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span
                              className={`inline-flex shrink-0 whitespace-nowrap items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold leading-tight ${matchTagClass(
                                item
                              )}`}
                            >
                              {matchTagLabel(item)}
                            </span>
                            {item.kind === "score" && scoreInfo && scoreInfo.cleanFrom ? (
                              <span className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 font-mono text-[12.5px] tabular-nums">
                                <span className={inkMuted}>{scoreInfo.cleanFrom}</span>
                                <span aria-hidden="true" className={isLight ? "text-black/25" : "text-white/25"}>
                                  →
                                </span>
                                {hasSplitScore ? (
                                  <span className="inline-flex items-center gap-1 font-bold">
                                    <span
                                      className={
                                        homeScored
                                          ? `${greenText} font-extrabold`
                                          : inkPrimary
                                      }
                                    >
                                      {homeScored ? `[${scoreInfo.homeTo}]` : scoreInfo.homeTo}
                                    </span>
                                    <span className={inkMuted}>-</span>
                                    <span
                                      className={
                                        awayScored
                                          ? `${greenText} font-extrabold`
                                          : inkPrimary
                                      }
                                    >
                                      {awayScored ? `[${scoreInfo.awayTo}]` : scoreInfo.awayTo}
                                    </span>
                                  </span>
                                ) : (
                                  <span
                                    className={`font-bold ${
                                      scoreInfo.isMultiSide || scoreInfo.isScoreCorrection
                                        ? inkPrimary
                                        : greenText
                                    }`}
                                  >
                                    {scoreInfo.cleanTo}
                                  </span>
                                )}
                                {scoreInfo.isMultiSide &&
                                  scoreInfo.homeDelta !== null &&
                                  scoreInfo.awayDelta !== null && (
                                    <span className={`text-[11px] font-semibold ${warnText}`}>
                                      (+{scoreInfo.homeDelta}/+{scoreInfo.awayDelta})
                                    </span>
                                  )}
                                {singleDelta !== null && (
                                  <span className={`text-[11px] font-semibold ${greenText}`}>
                                    (+{singleDelta})
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className={`shrink-0 whitespace-nowrap font-mono text-[12.5px] font-bold tabular-nums ${inkPrimary}`}>
                                {item.to || "0 - 0"}
                              </span>
                            )}
                            {typeof item.minute === "number" && item.kind !== "finished" && (
                              <span className={`shrink-0 whitespace-nowrap font-mono text-[11.5px] tabular-nums ${inkMuted}`}>
                                {item.minute}&apos;
                              </span>
                            )}
                            <span className={`min-w-0 text-[11.5px] truncate ${inkMuted}`}>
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
                  <li key={entry.key}>
                    <button
                      type="button"
                      onClick={() => onSelectNotice(item)}
                      className={`w-full text-left px-4 py-3.5 sm:px-5 transition flex items-start gap-3 ${rowSurface(item.read)}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-2 h-2 w-2 shrink-0 rounded-full ${
                          item.read
                            ? isLight ? "bg-black/20" : "bg-white/25"
                            : dotColorClass(item)
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className={`text-[13.5px] font-semibold leading-snug truncate ${inkPrimary}`}>
                            {item.homeTeam}{" "}
                            <span className={`font-normal ${inkMuted}`}>Vs</span>{" "}
                            {item.awayTeam}
                          </p>
                          <span className={`shrink-0 font-mono text-[11.5px] tabular-nums mt-0.5 ${inkMuted}`}>
                            {formatMix555ClockFromMs(item.at)}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span
                            className={`inline-flex shrink-0 whitespace-nowrap items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold leading-tight ${marketTagClass(
                              item.kind
                            )}`}
                          >
                            {marketLabel}
                          </span>
                          <span className="inline-flex items-center gap-1.5 font-mono text-[12.5px] tabular-nums">
                            <span className={`relative inline-block px-0.5 ${inkMuted}`}>
                              {fromLabel}
                              <span
                                aria-hidden="true"
                                className={`pointer-events-none absolute -inset-x-0.5 top-1/2 h-[1.15px] -translate-y-1/2 -rotate-[14deg] rounded-full ${
                                  isLight ? "bg-black/35" : "bg-white/40"
                                }`}
                              />
                            </span>
                            <span aria-hidden="true" className={isLight ? "text-black/25" : "text-white/25"}>
                              →
                            </span>
                            <span className={`font-bold ${valueColorClass(item)}`}>{toLabel}</span>
                          </span>
                          {item.league && (
                            <span className={`text-[11.5px] truncate ${inkMuted}`}>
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
