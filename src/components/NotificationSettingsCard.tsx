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

  const mutedText = isLight ? "text-slate-500" : "text-slate-400";
  const subtleBorder = isLight ? "border-slate-200/80" : "border-slate-800";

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
    <div
      className={`border rounded-2xl p-4 sm:p-6 space-y-5 shadow-xs ${
        isLight ? "bg-white border-slate-200" : "bg-slate-900/70 border-slate-800"
      }`}
    >
      {/* Card header */}
      <div className="flex items-center gap-2.5">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
            isLight ? "bg-slate-100 text-slate-700" : "bg-slate-800 text-slate-300"
          }`}
        >
          {enabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
        </span>
        <div className="min-w-0">
          <h3 className={`text-sm font-bold ${isLight ? "text-slate-900" : "text-slate-100"}`}>
            {mm ? "အသိပေးချက်" : "Notifications"}
          </h3>
          <p className={`text-xs ${mutedText} tabular-nums`}>
            {enabled || matchAlertPrefs.enabled ? (mm ? "ဖွင့်ထား" : "ON") : mm ? "ပိတ်ထား" : "OFF"} ·{" "}
            {mm ? `မဖတ်ရသေး ${unreadCount}` : `${unreadCount} unread`} ·{" "}
            {mm ? `စုစုပေါင်း ${totalCount}` : `${totalCount} total`}
          </p>
        </div>
      </div>

      {/* Master ON/OFF */}
      <div className={`flex items-center justify-between gap-3 border-t pt-4 ${subtleBorder}`}>
        <div className="min-w-0">
          <p className={`text-xs sm:text-sm font-semibold ${isLight ? "text-slate-900" : "text-slate-100"}`}>
            {mm ? "555mix ကြေးပြောင်း အသိပေးချက်" : "555mix Odds Alerts"}
          </p>
          <p className={`text-[11px] mt-0.5 ${mutedText}`}>
            {mm
              ? "ကြေးပြောင်းတိုင်း Toast နှင့် ခေါင်းလောင်းစာရင်းတွင် ပြမည်"
              : "Show live toast and bell alerts on odds changes"}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label={mm ? "555mix အသိပေးချက် ဖွင့်/ပိတ်" : "Toggle 555mix alerts"}
          onClick={onToggleEnabled}
          className={`relative inline-flex h-[20px] w-[36px] shrink-0 items-center rounded-full p-[2px] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
            enabled
              ? isLight ? "bg-[#34c759]" : "bg-[#30d158]"
              : isLight ? "bg-black/[0.16]" : "bg-white/[0.2]"
          }`}
        >
          <span
            className={`inline-block h-[16px] w-[16px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.28)] transition-transform duration-200 ease-[cubic-bezier(0.28,1.18,0.42,1)] ${
              enabled ? "translate-x-[16px]" : "translate-x-0"
            }`}
          />
        </button>
      </div>

      {/* Match event alerts (Local Baseline + 555mix: Kick-off / Goal / FT) */}
      <div className={`space-y-3 border-t pt-4 ${subtleBorder}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className={`text-xs sm:text-sm font-semibold ${isLight ? "text-slate-900" : "text-slate-100"}`}>
              {mm ? "ပွဲစဉ် တိုက်ရိုက် အသိပေးချက်" : "Live Match Alerts"}
            </p>
            <p className={`text-[11px] mt-0.5 ${mutedText}`}>
              {mm
                ? "Local Baseline နှင့် 555mix ပွဲစ၊ ဂိုး၊ ပွဲပြီးသတင်း (အက်ပ်ဖွင့်ထားချိန် ၃၀ စက္ကန့်တစ်ခါစစ်)"
                : "Local Baseline & 555mix kick-off, goal, FT (checks every 30s while open)"}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={matchAlertPrefs.enabled}
            aria-label={mm ? "ပွဲစဉ် အသိပေးချက် ဖွင့်/ပိတ်" : "Toggle live match alerts"}
            onClick={() => onToggleMatchAlerts("enabled")}
            className={`relative inline-flex h-[20px] w-[36px] shrink-0 items-center rounded-full p-[2px] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
              matchAlertPrefs.enabled
                ? isLight ? "bg-[#34c759]" : "bg-[#30d158]"
                : isLight ? "bg-black/[0.16]" : "bg-white/[0.2]"
            }`}
          >
            <span
              className={`inline-block h-[16px] w-[16px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.28)] transition-transform duration-200 ease-[cubic-bezier(0.28,1.18,0.42,1)] ${
                matchAlertPrefs.enabled ? "translate-x-[16px]" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        <div
          className={`grid grid-cols-3 gap-1.5 transition-opacity ${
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
                className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-semibold transition ${
                  on
                    ? isLight
                      ? "border-green-200 bg-green-50 text-green-700"
                      : "border-green-500/30 bg-green-500/15 text-green-400"
                    : isLight
                    ? "border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100"
                    : "border-slate-800 bg-slate-950/60 text-slate-500 hover:bg-slate-900"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    on ? (isLight ? "bg-green-600" : "bg-green-400") : isLight ? "bg-slate-300" : "bg-slate-700"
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
        <label className={`block text-xs font-semibold ${isLight ? "text-slate-600" : "text-slate-400"}`}>
          {mm ? "ပြသမည့် အမျိုးအစား" : "Alert Type"}
        </label>
        <div
          className={`grid grid-cols-4 gap-1 rounded-xl p-1 border ${
            isLight ? "bg-slate-100 border-slate-200" : "bg-slate-950/70 border-slate-800"
          }`}
        >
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
              className={`h-10 rounded-lg text-[11px] sm:text-xs font-semibold transition truncate px-1 ${
                filter === opt.id
                  ? isLight
                    ? "bg-white text-good-ink shadow-xs ring-1 ring-slate-200"
                    : "bg-emerald-500/15 text-good ring-1 ring-emerald-500/30"
                  : isLight
                  ? "text-slate-600 hover:text-slate-900"
                  : "text-slate-400 hover:text-slate-200"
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
          <div className="flex items-center gap-2 min-w-0">
            {soundEnabled ? (
              <Volume2 className={`w-4 h-4 shrink-0 ${isLight ? "text-slate-700" : "text-slate-300"}`} />
            ) : (
              <VolumeX className={`w-4 h-4 shrink-0 ${mutedText}`} />
            )}
            <div className="min-w-0">
              <p className={`text-xs sm:text-sm font-semibold ${isLight ? "text-slate-900" : "text-slate-100"}`}>
                {mm ? "အသိပေးချက် အသံ" : "Alert Sound"}
              </p>
              <p className={`text-[11px] ${mutedText}`}>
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
            className={`relative inline-flex h-[20px] w-[36px] shrink-0 items-center rounded-full p-[2px] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
              soundEnabled
                ? isLight ? "bg-[#34c759]" : "bg-[#30d158]"
                : isLight ? "bg-black/[0.16]" : "bg-white/[0.2]"
            }`}
          >
            <span
              className={`inline-block h-[16px] w-[16px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.28)] transition-transform duration-200 ease-[cubic-bezier(0.28,1.18,0.42,1)] ${
                soundEnabled ? "translate-x-[16px]" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {/* 5 sound options */}
        <ul
          className={`divide-y rounded-xl border overflow-hidden transition-opacity ${
            soundEnabled ? "opacity-100" : "opacity-55"
          } ${isLight ? "divide-slate-100 border-slate-200 bg-slate-50/60" : "divide-slate-800/80 border-slate-800 bg-slate-950/50"}`}
        >
          {NOTICE_SOUND_OPTIONS.map((opt) => {
            const active = soundTone === opt.id;
            return (
              <li key={opt.id}>
                <button
                  type="button"
                  onClick={() => handleSelectTone(opt.id)}
                  className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition ${
                    active
                      ? isLight
                        ? "bg-white text-slate-900"
                        : "bg-emerald-500/10 text-white"
                      : isLight
                      ? "hover:bg-white/80 text-slate-700"
                      : "hover:bg-slate-900/70 text-slate-300"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold truncate">
                        {mm ? opt.labelMm : opt.labelEn}
                      </span>
                      {active && (
                        <Check className={`h-3.5 w-3.5 shrink-0 ${isLight ? "text-green-600" : "text-green-400"}`} />
                      )}
                    </div>
                    <p className={`text-[11px] truncate ${mutedText}`}>
                      {mm ? opt.descMm : opt.descEn}
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
                      active
                        ? isLight
                          ? "border-green-200 bg-green-50 text-green-700"
                          : "border-green-500/30 bg-green-500/15 text-green-400"
                        : isLight
                        ? "border-slate-200 bg-white text-slate-400"
                        : "border-slate-700 bg-slate-900 text-slate-500"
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
          className={`inline-flex h-10 flex-1 min-w-[130px] items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition disabled:opacity-45 disabled:cursor-not-allowed ${
            isLight
              ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              : "border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
          }`}
        >
          <CheckCheck className="h-3.5 w-3.5 shrink-0" />
          <span>{mm ? "အားလုံးဖတ်ပြီးမှတ်" : "Mark all read"}</span>
        </button>

        {confirmClear ? (
          <div className="flex flex-1 min-w-[150px] items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onClearAll();
                setConfirmClear(false);
              }}
              className="inline-flex h-10 flex-1 items-center justify-center gap-1 rounded-lg bg-[#DC2626] px-3 text-xs font-semibold text-white hover:bg-red-700 transition"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              <span>{mm ? "အတည်ပြု ဖျက်" : "Confirm"}</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className={`h-10 rounded-lg border px-3 text-xs font-semibold transition ${
                isLight
                  ? "border-slate-200 text-slate-600 hover:bg-slate-100"
                  : "border-slate-700 text-slate-300 hover:bg-slate-800"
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
            className={`inline-flex h-10 flex-1 min-w-[130px] items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition disabled:opacity-45 disabled:cursor-not-allowed ${
              isLight
                ? "border-slate-200 bg-white text-[#DC2626] hover:bg-red-50 hover:border-red-200"
                : "border-slate-700 bg-slate-900 text-[#EF4444] hover:bg-[#EF4444]/15 hover:border-[#EF4444]/30"
            }`}
          >
            <Trash2 className="h-3.5 w-3.5 shrink-0" />
            <span>{mm ? "အားလုံးဖျက်မည်" : "Clear all"}</span>
          </button>
        )}
      </div>
    </div>
  );
}
