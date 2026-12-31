import React, { useState } from "react";
import { Bell, BellOff, Check, CheckCheck, Trash2, Volume2, VolumeX } from "lucide-react";
import type { NoticeFilter } from "./Mix555NoticePanel";
import type { MatchAlertPreferences } from "../lib/matchAlerts";
import {
  NOTICE_SOUND_OPTIONS,
  playNoticeSound,
  type NoticeSoundTone,
} from "../lib/noticeSound";

interface NotificationSettingsCardProps {
  isLight: boolean;
  language: "mm" | "en";
  enabled: boolean;
  matchAlertPrefs: MatchAlertPreferences;
  filter: NoticeFilter;
  soundEnabled: boolean;
  soundTone: NoticeSoundTone;
  totalCount: number;
  unreadCount: number;
  onToggleEnabled: () => void;
  onToggleMatchAlerts: (key: keyof MatchAlertPreferences) => void;
  onChangeFilter: (filter: NoticeFilter) => void;
  onToggleSound: () => void;
  onChangeSoundTone: (tone: NoticeSoundTone) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
}

export function NotificationSettingsCard({
  isLight,
  language,
  enabled,
  matchAlertPrefs,
  filter,
  soundEnabled,
  soundTone,
  totalCount,
  unreadCount,
  onToggleEnabled,
  onToggleMatchAlerts,
  onChangeFilter,
  onToggleSound,
  onChangeSoundTone,
  onMarkAllRead,
  onClearAll,
}: NotificationSettingsCardProps) {
  const mm = language === "mm";
  const [confirmClear, setConfirmClear] = useState(false);

  const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const inkSecondary = isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]";
  const mutedText = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const subtleBorder = isLight ? "border-black/[0.06]" : "border-white/[0.07]";
  const greenText = isLight ? "text-[#10B981]" : "text-[#10B981]";
  const crimsonText = isLight ? "text-[#EF4444]" : "text-[#EF4444]";
  const trackBg = isLight ? "bg-black/[0.05]" : "bg-white/[0.07]";
  const switchOff = isLight ? "bg-black/[0.16]" : "bg-white/[0.2]";

  const handleSelectTone = (tone: NoticeSoundTone) => {
    onChangeSoundTone(tone);
    playNoticeSound(tone, "up");
  };

  const handleToggleSound = () => {
    const turningOn = !soundEnabled;
    onToggleSound();
    // Play a quick preview on user gesture so the browser unlocks audio immediately.
    if (turningOn) playNoticeSound(soundTone, "up");
  };

  return (
    <div className="liquid-glass-card rounded-3xl p-4 sm:p-6 space-y-5">
      {/* Card header */}
      <div className="flex items-center gap-3">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
            isLight ? "bg-black/[0.05] text-[#111113]" : "bg-white/[0.08] text-[#f5f5f7]"
          }`}
        >
          {enabled ? <Bell className="w-[18px] h-[18px]" /> : <BellOff className="w-[18px] h-[18px]" />}
        </span>
        <div className="min-w-0">
          <h3 className={`text-[15px] font-bold tracking-tight ${inkPrimary}`}>
            {mm ? "အသိပေးချက်" : "Notifications"}
          </h3>
          <p className={`text-[12px] leading-snug ${mutedText} tabular-nums`}>
            {enabled || matchAlertPrefs.enabled ? (mm ? "ဖွင့်ထား" : "ON") : mm ? "ပိတ်ထား" : "OFF"} ·{" "}
            {mm ? `မဖတ်ရသေး ${unreadCount}` : `${unreadCount} unread`} ·{" "}
            {mm ? `စုစုပေါင်း ${totalCount}` : `${totalCount} total`}
          </p>
        </div>
      </div>

      {/* Master ON/OFF */}
      <div className={`flex items-center justify-between gap-3 border-t pt-4 ${subtleBorder}`}>
        <div className="min-w-0">
          <p className={`text-[13.5px] font-semibold ${inkPrimary}`}>
            {mm ? "555mix ကြေးပြောင်း အသိပေးချက်" : "555mix Odds Alerts"}
          </p>
          <p className={`text-[12px] mt-0.5 leading-snug ${mutedText}`}>
            {mm
              ? "ကြေးပြောင်းတိုင်း Toast နှင့် ခေါင်းလောင်းစာရင်းတွင် ပြမည် (၁၅ စက္ကန့်တစ်ခါစစ်)"
              : "Live toast and bell alerts on odds changes (checks every 15s while open)"}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label={mm ? "555mix အသိပေးချက် ဖွင့်/ပိတ်" : "Toggle 555mix alerts"}
          onClick={onToggleEnabled}
          className={`liquid-switch shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
            enabled ? "bg-[#10B981]" : switchOff
          }`}
        >
          <span className="liquid-switch-thumb" />
        </button>
      </div>

      {/* Match event alerts (Local Baseline + 555mix: Kick-off / Goal / FT) */}
      <div className={`space-y-3 border-t pt-4 ${subtleBorder}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className={`text-[13.5px] font-semibold ${inkPrimary}`}>
              {mm ? "ပွဲစဉ် တိုက်ရိုက် အသိပေးချက်" : "Live Match Alerts"}
            </p>
            <p className={`text-[12px] mt-0.5 leading-snug ${mutedText}`}>
              {mm
                ? "Local Baseline နှင့် 555mix ပွဲစ၊ ဂိုး၊ ပွဲပြီးသတင်း (၁၅ စက္ကန့်တစ်ခါစစ်)"
                : "Local Baseline & 555mix kick-off, goal, FT (checks every 15s while open)"}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={matchAlertPrefs.enabled}
            aria-label={mm ? "ပွဲစဉ် အသိပေးချက် ဖွင့်/ပိတ်" : "Toggle live match alerts"}
            onClick={() => onToggleMatchAlerts("enabled")}
            className={`liquid-switch shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
              matchAlertPrefs.enabled ? "bg-[#10B981]" : switchOff
            }`}
          >
            <span className="liquid-switch-thumb" />
          </button>
        </div>

        <div
          className={`grid grid-cols-3 gap-1.5 rounded-2xl p-1 transition-opacity ${trackBg} ${
            matchAlertPrefs.enabled ? "opacity-100" : "opacity-50 pointer-events-none"
          }`}
        >
          {(
            [
              { key: "kickoff" as const, label: mm ? "ပွဲစ" : "Kick-off" },
              { key: "score" as const, label: mm ? "ဂိုးသွင်း" : "Goal" },
              { key: "finished" as const, label: mm ? "ပွဲပြီး" : "FT" },
            ] as const
          ).map((item) => {
            const on = matchAlertPrefs[item.key];
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={on}
                onClick={() => onToggleMatchAlerts(item.key)}
                className={`inline-flex h-10 sm:h-9 items-center justify-center gap-1.5 rounded-xl px-2 text-[12px] sm:text-[12.5px] font-semibold transition active:scale-[0.98] ${
                  on
                    ? "liquid-active-item"
                    : isLight
                    ? "text-[#6e6e73] hover:text-[#111113]"
                    : "text-[#8e8e93] hover:text-white"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    on ? "bg-[#10B981]" : isLight ? "bg-black/20" : "bg-white/25"
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Notice filter (All / Body / Goal / Match) */}
      <div className="space-y-2">
        <label className={`block text-[12.5px] font-semibold ${inkSecondary}`}>
          {mm ? "ပြသမည့် အမျိုးအစား" : "Alert Type"}
        </label>
        <div className={`grid grid-cols-4 gap-1 rounded-2xl p-1 ${trackBg}`}>
          {(
            [
              { id: "all", label: mm ? "အားလုံး" : "All" },
              { id: "body", label: "Body" },
              { id: "goal", label: "Goal" },
              { id: "match", label: mm ? "ပွဲစဉ်" : "Match" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeFilter(opt.id)}
              className={`h-10 sm:h-9 rounded-xl text-[12px] sm:text-[12.5px] font-semibold transition truncate px-1 active:scale-[0.98] ${
                filter === opt.id
                  ? "liquid-active-item"
                  : isLight
                  ? "text-[#6e6e73] hover:text-[#111113]"
                  : "text-[#8e8e93] hover:text-white"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Alert sound toggle + 5 selectable tones */}
      <div className={`space-y-3 border-t pt-4 ${subtleBorder}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {soundEnabled ? (
              <Volume2 className={`w-4 h-4 shrink-0 ${inkSecondary}`} />
            ) : (
              <VolumeX className={`w-4 h-4 shrink-0 ${mutedText}`} />
            )}
            <div className="min-w-0">
              <p className={`text-[13.5px] font-semibold ${inkPrimary}`}>
                {mm ? "အသိပေးချက် အသံ" : "Alert Sound"}
              </p>
              <p className={`text-[12px] leading-snug ${mutedText}`}>
                {mm ? "အသံတစ်ခုနှိပ်ပြီး တိုက်ရိုက်စမ်းနားထောင်နိုင်ပါတယ်" : "Tap any tone to preview and select"}
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={soundEnabled}
            aria-label={mm ? "အသိပေးချက် အသံ ဖွင့်/ပိတ်" : "Toggle alert sound"}
            onClick={handleToggleSound}
            className={`liquid-switch shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
              soundEnabled ? "bg-[#10B981]" : switchOff
            }`}
          >
            <span className="liquid-switch-thumb" />
          </button>
        </div>

        {/* 5 sound options */}
        <ul
          className={`divide-y rounded-2xl overflow-hidden transition-opacity ${
            soundEnabled ? "opacity-100" : "opacity-55"
          } ${isLight ? "divide-black/[0.055] bg-black/[0.03]" : "divide-white/[0.06] bg-white/[0.04]"}`}
        >
          {NOTICE_SOUND_OPTIONS.map((opt) => {
            const active = soundTone === opt.id;
            return (
              <li key={opt.id}>
                <button
                  type="button"
                  onClick={() => handleSelectTone(opt.id)}
                  className={`flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition ${
                    active
                      ? isLight
                        ? "bg-white/90 text-[#111113]"
                        : "bg-white/[0.09] text-white"
                      : isLight
                      ? "hover:bg-white/50 text-[#3a3a3c]"
                      : "hover:bg-white/[0.05] text-[#d1d1d6]"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13px] font-semibold truncate">
                        {mm ? opt.labelMm : opt.labelEn}
                      </span>
                      {active && <Check className={`h-3.5 w-3.5 shrink-0 ${greenText}`} />}
                    </div>
                    <p className={`text-[12px] truncate ${mutedText}`}>
                      {mm ? opt.descMm : opt.descEn}
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                      active
                        ? isLight
                          ? "bg-[#10B981]/12 text-[#10B981]"
                          : "bg-[#10B981]/18 text-[#10B981]"
                        : isLight
                        ? "bg-black/[0.05] text-[#6e6e73]"
                        : "bg-white/[0.07] text-[#8e8e93]"
                    }`}
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Bulk actions: Mark all read + Clear all */}
      <div className={`flex flex-wrap items-center gap-2 border-t pt-4 ${subtleBorder}`}>
        <button
          type="button"
          disabled={unreadCount === 0}
          onClick={onMarkAllRead}
          className={`inline-flex h-11 sm:h-10 flex-1 min-w-[130px] items-center justify-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold transition active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed ${
            isLight
              ? "bg-black/[0.055] text-[#111113] hover:bg-black/[0.09]"
              : "bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.14]"
          }`}
        >
          <CheckCheck className="h-4 w-4 shrink-0" />
          <span>{mm ? "အားလုံးဖတ်ပြီးမှတ်" : "Mark all read"}</span>
        </button>

        {confirmClear ? (
          <div className="flex flex-1 min-w-[155px] items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onClearAll();
                setConfirmClear(false);
              }}
              className="inline-flex h-11 sm:h-10 flex-1 items-center justify-center gap-1 rounded-full bg-[#EF4444] px-4 text-[12.5px] font-semibold text-white hover:bg-[#EF4444]/90 transition active:scale-[0.98]"
            >
              <Trash2 className="h-4 w-4 shrink-0" />
              <span>{mm ? "အတည်ပြု ဖျက်" : "Confirm"}</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className={`h-11 sm:h-10 rounded-full px-4 text-[12.5px] font-semibold transition active:scale-[0.98] ${
                isLight
                  ? "bg-black/[0.05] text-[#3a3a3c] hover:bg-black/[0.09]"
                  : "bg-white/[0.08] text-[#d1d1d6] hover:bg-white/[0.14]"
              }`}
            >
              {mm ? "မဖျက်" : "Cancel"}
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={totalCount === 0}
            onClick={() => setConfirmClear(true)}
            className={`inline-flex h-11 sm:h-10 flex-1 min-w-[130px] items-center justify-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold transition active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed ${crimsonText} ${
              isLight
                ? "bg-[#EF4444]/[0.08] hover:bg-[#EF4444]/[0.14]"
                : "bg-[#EF4444]/[0.12] hover:bg-[#EF4444]/[0.2]"
            }`}
          >
            <Trash2 className="h-4 w-4 shrink-0" />
            <span>{mm ? "အားလုံးဖျက်မည်" : "Clear all"}</span>
          </button>
        )}
      </div>
    </div>
  );
}
