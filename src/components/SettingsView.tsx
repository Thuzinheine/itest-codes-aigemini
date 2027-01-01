import React, { useState } from "react";
import {
  Bell,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Globe,
  History,
  Key,
  LogOut,
  MonitorSmartphone,
  Moon,
  Save,
  Smartphone,
  Sun,
  Trash2,
  User,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import type { NoticeFilter } from "./Mix555NoticePanel";
import {
  isMatchNoticeItem,
  resolveGoalScoreDisplay,
  type MatchAlertPreferences,
  type UnifiedNoticeItem,
} from "../lib/matchAlerts";
import type { PushPreferences } from "../lib/pushPrefs";
import type { PushPermissionState, PushUnavailableReason } from "../lib/pushAlerts";
import {
  NOTICE_SOUND_OPTIONS,
  playNoticeSound,
  type NoticeSoundTone,
} from "../lib/noticeSound";
import {
  TEXT_SCALE_MAX,
  TEXT_SCALE_MIN,
  TEXT_SCALE_STOPS,
  fontScaleLabel,
  fontScaleToPercent,
  fontScaleToTrackPercent,
  getTextScaleBaseline,
  isDefaultFontScale,
  stepFontScale,
} from "../lib/textScale";
import { resolveEffectiveFontScale } from "../lib/systemFontScale";
import { GoogleSignInButton } from "./GoogleSignInButton";
import type { GoogleAccountProfile } from "../lib/googleSheetsAuth";

export type SettingsSectionId =
  | "account"
  | "language"
  | "theme"
  | "scan"
  | "notifications"
  | "sound"
  | "api"
  | "history";

export interface SettingsDirtyMap {
  preferences: boolean;
  scan: boolean;
  notifications: boolean;
  sound: boolean;
  api: boolean;
}

interface SettingsViewProps {
  isLight: boolean;
  /** Currently persisted language (controls UI chrome until Save is tapped). */
  language: "mm" | "en";
  /** Draft values edited by the user before pressing Save. */
  draftLanguage: "mm" | "en";
  draftTheme: "dark" | "light" | "system";
  resolvedTheme: "dark" | "light";
  draftFontScale: number;
  draftFollowSystemFontSize: boolean;
  /** Extra device scaling beyond `rem` (1 = default), drives Follow System preview. */
  systemFontRatio: number;
  /** Device text-size ratio as rendered (root × extra), shown as a percent. */
  systemFontPercent: number;
  draftScanMode: "fast" | "balanced" | "accurate";
  draftLocalScanEngine: "anchored" | "legacy";
  draftMix555NoticeEnabled: boolean;
  draftMatchAlertPrefs: MatchAlertPreferences;
  draftMix555NoticeFilter: NoticeFilter;
  draftMix555NoticeSound: boolean;
  draftMix555NoticeSoundTone: NoticeSoundTone;
  apiProviderSummary: string;
  apiProviderKind: "gemini" | "openrouter";
  /** Labels for scan speed preset (from app TRANSLATIONS). */
  scanLabels: {
    fast: string;
    balanced: string;
    accurate: string;
    help: string;
    modelsGemini: string;
    modelsOpenRouter: string;
  };
  /** Account state */
  googleAuthUser: GoogleAccountProfile | null;
  googleAuthLoading: boolean;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  /** Notice history counts, recent rows & immediate actions */
  totalNoticesCount: number;
  unreadNoticesCount: number;
  recentNotices: UnifiedNoticeItem[];
  onMarkAllRead: () => void;
  onClearAll: () => void;
  /** Navigation state (mobile/tablet root = null; desktop falls back to preferences) */
  activeSection: SettingsSectionId | null;
  onSelectSection: (section: SettingsSectionId | null) => void;
  /** Draft setters */
  onChangeDraftLanguage: (next: "mm" | "en") => void;
  onChangeDraftTheme: (next: "dark" | "light" | "system") => void;
  onChangeDraftFontScale: (next: number) => void;
  onChangeDraftFollowSystemFontSize: (next: boolean) => void;
  onChangeDraftScanMode: (next: "fast" | "balanced" | "accurate") => void;
  onChangeDraftLocalScanEngine: (next: "anchored" | "legacy") => void;
  onToggleDraftMix555NoticeEnabled: () => void;
  onToggleDraftMatchAlertPref: (key: keyof MatchAlertPreferences) => void;
  onChangeDraftMix555NoticeFilter: (next: NoticeFilter) => void;
  onToggleDraftMix555NoticeSound: () => void;
  onChangeDraftMix555NoticeSoundTone: (tone: NoticeSoundTone) => void;
  /** Closed-app push (Web Push) state */
  pushPrefs: PushPreferences;
  pushSupported: boolean;
  pushUnavailableReason: PushUnavailableReason | null;
  pushPermission: PushPermissionState;
  pushBusy: boolean;
  pushMessage: string | null;
  onTogglePushEnabled: () => void;
  onTogglePushKind: (key: "kickoff" | "score" | "finished" | "odds") => void;
  onSendTestPush: () => void;
  /** Dirty tracking + unified Save/Cancel */
  dirty: SettingsDirtyMap;
  settingsSavedMsg: string | null;
  onSaveAll: () => void;
  onDiscardAll: () => void;
  /** API card inner content rendered inside the AI API & Keys section. */
  apiContent: React.ReactNode;
}

function IosSwitch({
  checked,
  isLight,
  ariaLabel,
  disabled = false,
  onChange,
}: {
  checked: boolean;
  isLight: boolean;
  ariaLabel: string;
  disabled?: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onChange}
      className={`liquid-switch focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 disabled:opacity-60 disabled:cursor-wait ${
        checked
          ? isLight
            ? "bg-[#10B981]"
            : "bg-[#10B981]"
          : isLight
          ? "bg-black/[0.16]"
          : "bg-white/[0.2]"
      }`}
    >
      <span className="liquid-switch-thumb" />
    </button>
  );
}

/**
 * The icon that marks a settings row.
 *
 * No square, no fill: the icon alone identifies the row. A coloured tile per
 * section was visual noise — the label already says what the section is — so
 * this stays a plain neutral glyph at a fixed size so rows still line up.
 */
function IconBadge({
  isLight,
  children,
}: {
  isLight: boolean;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`settings-icon flex shrink-0 items-center justify-center ${
        isLight ? "text-slate-900" : "text-slate-100"
      }`}
    >
      {children}
    </span>
  );
}

function DirtyDot({ title }: { title: string }) {
  return (
    <span
      title={title}
      aria-label={title}
      className="h-2 w-2 shrink-0 rounded-full bg-amber-500 ring-2 ring-amber-500/20"
    />
  );
}

export function SettingsView({
  isLight,
  language,
  draftLanguage,
  draftTheme,
  resolvedTheme,
  draftFontScale,
  draftFollowSystemFontSize,
  systemFontRatio,
  systemFontPercent,
  draftScanMode,
  draftLocalScanEngine,
  draftMix555NoticeEnabled,
  draftMatchAlertPrefs,
  draftMix555NoticeFilter,
  draftMix555NoticeSound,
  draftMix555NoticeSoundTone,
  apiProviderSummary,
  apiProviderKind,
  scanLabels,
  googleAuthUser,
  googleAuthLoading,
  onGoogleSignIn,
  onGoogleSignOut,
  totalNoticesCount,
  unreadNoticesCount,
  recentNotices,
  onMarkAllRead,
  onClearAll,
  activeSection,
  onSelectSection,
  onChangeDraftLanguage,
  onChangeDraftTheme,
  onChangeDraftFontScale,
  onChangeDraftFollowSystemFontSize,
  onChangeDraftScanMode,
  onChangeDraftLocalScanEngine,
  onToggleDraftMix555NoticeEnabled,
  onToggleDraftMatchAlertPref,
  onChangeDraftMix555NoticeFilter,
  onToggleDraftMix555NoticeSound,
  onChangeDraftMix555NoticeSoundTone,
  pushPrefs,
  pushSupported,
  pushUnavailableReason,
  pushPermission,
  pushBusy,
  pushMessage,
  onTogglePushEnabled,
  onTogglePushKind,
  onSendTestPush,
  dirty,
  settingsSavedMsg,
  onSaveAll,
  onDiscardAll,
  apiContent,
}: SettingsViewProps) {
  const mm = language === "mm";
  const [confirmClear, setConfirmClear] = useState(false);
  const draftEffectiveFontScale = resolveEffectiveFontScale(
    draftFontScale,
    draftFollowSystemFontSize,
    systemFontRatio
  );

  const dirtySectionsCount = Object.values(dirty).filter(Boolean).length;
  const hasUnsavedChanges = dirtySectionsCount > 0;
  const unsavedLabel = mm ? "မသိမ်းရသေး" : "Unsaved";

  const surfaceCard = "liquid-glass-card border-transparent";
  const dividerClass = isLight ? "divide-black/[0.06]" : "divide-white/[0.07]";
  const borderSubtle = isLight ? "border-black/[0.06]" : "border-white/[0.07]";
  const titleText = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const mutedText = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const sectionLabelClass = `px-2 text-[11px] font-medium tracking-wide ${
    isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
  }`;

  // Desktop always displays a section on the right pane.
  const desktopSection: SettingsSectionId = activeSection ?? "language";

  const soundToneOption =
    NOTICE_SOUND_OPTIONS.find((opt) => opt.id === draftMix555NoticeSoundTone) ??
    NOTICE_SOUND_OPTIONS[0];

  const filterSummary =
    draftMix555NoticeFilter === "all"
      ? mm
        ? "အားလုံး"
        : "All"
      : draftMix555NoticeFilter === "match"
      ? mm
        ? "ပွဲစဉ်"
        : "Match"
      : draftMix555NoticeFilter === "body"
      ? "Body"
      : "Goal";

  const scanSummary =
    draftScanMode === "fast"
      ? scanLabels.fast
      : draftScanMode === "accurate"
      ? scanLabels.accurate
      : scanLabels.balanced;

  const sectionMeta: Record<
    SettingsSectionId,
    {
      title: string;
      subtitle: string;
      badgeBg: string;
      icon: React.ReactNode;
      dirty: boolean;
    }
  > = {
    account: {
      title: mm ? "အကောင့်" : "Account",
      subtitle: googleAuthUser
        ? googleAuthUser.email || googleAuthUser.displayName || "Google"
        : mm
        ? "Sign in မလုပ်ရသေးပါ"
        : "Not signed in",
      badgeBg: "bg-slate-600",
      icon: <User className="w-4 h-4" />,
      dirty: false,
    },
    language: {
      title: mm ? "ဘာသာစကား" : "Language",
      subtitle: `${draftLanguage === "mm" ? "မြန်မာ (Myanmar)" : "English"} · ${
        draftFollowSystemFontSize ? "System " : ""
      }${fontScaleToPercent(draftEffectiveFontScale)}%`,
      badgeBg: "bg-sky-500",
      icon: <Globe className="w-4 h-4" />,
      dirty: dirty.preferences,
    },
    theme: {
      title: mm ? "အသွင်အပြင် (Theme)" : "Theme",
      subtitle:
        draftTheme === "system"
          ? `System (${resolvedTheme === "light" ? "Light" : "Dark"})`
          : draftTheme === "light"
          ? "Light"
          : "Dark",
      badgeBg: "bg-slate-600",
      icon: <Sun className="w-4 h-4" />,
      dirty: dirty.preferences,
    },
    notifications: {
      title: mm ? "အသိပေးချက်များ" : "Odds & Match Alerts",
      subtitle: `${
        draftMix555NoticeEnabled || draftMatchAlertPrefs.enabled
          ? mm
            ? "ဖွင့်ထား"
            : "ON"
          : mm
          ? "ပိတ်ထား"
          : "OFF"
      } · ${filterSummary}`,
      badgeBg: "bg-red-500",
      icon: <Bell className="w-4 h-4" />,
      dirty: dirty.notifications,
    },
    sound: {
      title: mm ? "အသိပေးချက် အသံ" : "Alert Sound",
      subtitle: `${
        draftMix555NoticeSound ? (mm ? "ဖွင့်ထား" : "ON") : mm ? "ပိတ်ထား" : "OFF"
      } · ${mm ? soundToneOption.labelMm : soundToneOption.labelEn}`,
      badgeBg: "bg-slate-600",
      icon: <Volume2 className="w-4 h-4" />,
      dirty: dirty.sound,
    },
    api: {
      title: "AI API & Keys",
      subtitle: apiProviderSummary,
      badgeBg: "bg-[#10B981]",
      icon: <Key className="w-4 h-4" />,
      dirty: dirty.api,
    },
    scan: {
      title: mm ? "Scan အမြန်နှုန်း" : "Scan Speed",
      subtitle: scanSummary,
      badgeBg: "bg-amber-500",
      icon: <Zap className="w-4 h-4" />,
      dirty: dirty.scan,
    },
    history: {
      title: mm ? "အသိပေးချက် မှတ်တမ်း" : "Notice History",
      subtitle: mm
        ? `မဖတ်ရသေး ${unreadNoticesCount} · စုစုပေါင်း ${totalNoticesCount}`
        : `${unreadNoticesCount} unread · ${totalNoticesCount} total`,
      badgeBg: "bg-[#10B981]",
      icon: <History className="w-4 h-4" />,
      dirty: false,
    },
  };

  const groups: { id: string; label: string; items: SettingsSectionId[] }[] = [
    {
      id: "general",
      label: mm ? "အထွေထွေ" : "General",
      items: ["language", "theme"],
    },
    {
      id: "notifications",
      label: mm ? "အသိပေးချက်" : "Notifications",
      items: ["notifications", "sound", "history"],
    },
    {
      id: "system",
      label: mm ? "စနစ်" : "System",
      items: ["api", "scan"],
    },
  ];

  const handleSelectTone = (tone: NoticeSoundTone) => {
    onChangeDraftMix555NoticeSoundTone(tone);
    playNoticeSound(tone, "up");
  };

  const handleToggleSound = () => {
    const turningOn = !draftMix555NoticeSound;
    onToggleDraftMix555NoticeSound();
    if (turningOn) playNoticeSound(draftMix555NoticeSoundTone, "up");
  };

  const renderSectionBody = (section: SettingsSectionId) => {
    if (section === "account") {
      return (
        <div className="space-y-4">
          <div className={`rounded-2xl border p-4 sm:p-5 ${surfaceCard}`}>
            {googleAuthUser ? (
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <span className="relative h-14 w-14 shrink-0">
                    <span className="flex h-14 w-14 items-center justify-center rounded-full overflow-hidden border border-[#10B981]/40 bg-[#10B981]/10 text-lg font-bold text-good">
                      {googleAuthUser.photoURL ? (
                        <img
                          src={googleAuthUser.photoURL}
                          alt={googleAuthUser.displayName || "Google"}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span>
                          {(
                            googleAuthUser.displayName?.[0] ||
                            googleAuthUser.email?.[0] ||
                            "G"
                          ).toUpperCase()}
                        </span>
                      )}
                    </span>
                    <span
                      className={`absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 ${
                        isLight ? "bg-[#10B981] border-white" : "bg-[#10B981] border-slate-900"
                      }`}
                    />
                  </span>
                  <div className="min-w-0">
                    <p className={`text-base font-bold truncate ${titleText}`}>
                      {googleAuthUser.displayName ||
                        googleAuthUser.email?.split("@")[0] ||
                        "Google Account"}
                    </p>
                    {googleAuthUser.email && (
                      <p className={`text-xs sm:text-sm truncate mt-0.5 ${mutedText}`}>
                        {googleAuthUser.email}
                      </p>
                    )}
                    <p className="text-[11px] font-medium text-[#10B981] mt-1">
                      {mm ? "Google ဖြင့် ချိတ်ဆက်ထားသည်" : "Signed in with Google"}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className={`text-xs sm:text-sm leading-relaxed ${mutedText}`}>
                  {mm
                    ? "အကောင့်ဝင်ရောက်ထားခြင်း မရှိပါ။ ဆက်လက်အသုံးပြုရန် Google ဖြင့် Sign in လုပ်ပါ။"
                    : "You are not signed in. Sign in with Google to continue."}
                </p>
                <GoogleSignInButton
                  onClick={onGoogleSignIn}
                  disabled={googleAuthLoading}
                  label={
                    googleAuthLoading
                      ? mm
                        ? "ဝင်ရောက်နေသည်…"
                        : "Signing in…"
                      : mm
                      ? "Google ဖြင့် ဝင်ရောက်ရန်"
                      : "Sign in with Google"
                  }
                  className="w-full h-11 text-xs sm:text-sm font-semibold"
                />
              </div>
            )}
          </div>

          {googleAuthUser && (
            <div className={`rounded-2xl border overflow-hidden ${surfaceCard}`}>
              <button
                type="button"
                onClick={onGoogleSignOut}
                className={`flex min-h-[48px] w-full items-center justify-center gap-2 px-4 text-sm font-semibold text-bad transition ${
                  isLight ? "hover:bg-red-50" : "hover:bg-red-500/10"
                }`}
              >
                <LogOut className="w-4 h-4" />
                <span>{mm ? "အကောင့်မှ ထွက်မည်" : "Sign out"}</span>
              </button>
            </div>
          )}
        </div>
      );
    }

    if (section === "language" || section === "theme") {
      return (
        <div className="space-y-5">
          {section === "language" && (
            <>
          {/* Language group */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1.5">
              <p className={`text-[11px] font-semibold uppercase tracking-wider ${mutedText}`}>
                {mm ? "ဘာသာစကား" : "Language"}
              </p>
              {dirty.preferences && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-500">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  {unsavedLabel}
                </span>
              )}
            </div>
            <div className={`rounded-2xl border overflow-hidden divide-y ${surfaceCard} ${dividerClass}`}>
              {(
                [
                  { id: "mm" as const, label: "မြန်မာ (Myanmar)", sub: "Unicode display" },
                  { id: "en" as const, label: "English", sub: "Standard English UI" },
                ] as const
              ).map((opt) => {
                const selected = draftLanguage === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeDraftLanguage(opt.id)}
                    className={`flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition ${
                      isLight ? "hover:bg-slate-50" : "hover:bg-slate-800/40"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className={`text-sm font-medium ${titleText}`}>{opt.label}</p>
                      <p className={`text-[11px] ${mutedText}`}>{opt.sub}</p>
                    </div>
                    {selected && (
                      <Check className="w-5 h-5 shrink-0 text-[#10B981]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Text Size group — Follow System switch + iOS Settings stepped slider */}
          {(() => {
            /* Platform baseline reads as 100% (desktop 0.95, phone/tablet 1.0).
             Follow System ignores the manual value and tracks the device. */
            const baseline = getTextScaleBaseline();
            const stops = TEXT_SCALE_STOPS;
            const followSystem = draftFollowSystemFontSize;
            const previewScale = draftEffectiveFontScale;
            const pct = fontScaleToTrackPercent(previewScale);
            const manualIsDefault = isDefaultFontScale(draftFontScale);
            const scaleLabel = fontScaleLabel(previewScale, mm);
            const systemPct = systemFontPercent;

            return (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-1.5">
                  <p className={`text-[11px] font-semibold uppercase tracking-wider ${mutedText}`}>
                    {mm ? "စာလုံးအရွယ်အစား" : "Text Size"}
                  </p>
                  <div className="flex items-center gap-2.5">
                    {!manualIsDefault && !followSystem && (
                      <button
                        type="button"
                        onClick={() => onChangeDraftFontScale(baseline)}
                        className="text-[11px] font-semibold text-[#10B981] hover:underline"
                      >
                        {mm ? "ပုံမှန်ပြန်ထား" : "Reset"}
                      </button>
                    )}
                    <span className={`font-mono text-[11px] font-semibold tabular-nums ${mutedText}`}>
                      {followSystem ? "Follow System" : scaleLabel} ·{" "}
                      {followSystem ? systemPct : fontScaleToPercent(previewScale)}%
                    </span>
                  </div>
                </div>

                <div className={`rounded-2xl border overflow-hidden divide-y ${surfaceCard} ${dividerClass}`}>
                  {/* Follow System switch — device text size on PC, phone & tablet */}
                  <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                          followSystem
                            ? isLight
                              ? "border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]"
                              : "border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]"
                            : isLight
                            ? "border-slate-200 bg-slate-50 text-slate-500"
                            : "border-slate-700 bg-slate-800/70 text-slate-400"
                        }`}
                      >
                        <MonitorSmartphone className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className={`text-sm font-semibold ${titleText}`}>Follow System</p>
                        <p className={`text-xs mt-0.5 leading-snug ${mutedText}`}>
                          {mm
                            ? `PC၊ ဖုန်း၊ တက်ဘလက်အားလုံးမှာ စက်၏ စာလုံးအရွယ်အစားအတိုင်း အလိုအလျောက် လိုက်ပါမည် (လက်ရှိ System ${systemPct}%)`
                            : `Match your device's system text size on PC, phone, and tablet (detected ${systemPct}%)`}
                        </p>
                      </div>
                    </div>
                    <IosSwitch
                      checked={draftFollowSystemFontSize}
                      isLight={isLight}
                      ariaLabel={
                        mm
                          ? "စနစ် စာလုံးအရွယ်အစားအတိုင်း လိုက်ရန်"
                          : "Follow System text size"
                      }
                      onChange={() =>
                        onChangeDraftFollowSystemFontSize(!draftFollowSystemFontSize)
                      }
                    />
                  </div>

                  {/* Minimal centered live preview (no nested box) */}
                  <div className="px-5 py-4 text-center space-y-1.5">
                    <p
                      className={`font-bold leading-relaxed tracking-tight transition-[font-size] duration-150 ${titleText}`}
                      style={{
                        fontSize: `${(15 * previewScale) / (followSystem ? baseline : baseline) / 16}rem`,
                      }}
                    >
                      Arsenal <span className="font-mono tabular-nums px-1">2 – 1</span> Chelsea
                    </p>
                    <p
                      className={`leading-relaxed transition-[font-size] duration-150 ${mutedText}`}
                      style={{
                        fontSize: `${(12.5 * previewScale) / baseline / 16}rem`,
                      }}
                    >
                      {mm ? "ပွဲပြီး · စာလုံးအရွယ်အစား နမူနာ" : "FT · Live text size preview"}
                    </p>
                  </div>

                  {/* Authentic iOS-style ticked slider (manual; paused while following system) */}
                  <div
                    className={`flex items-center gap-3.5 px-4 py-3.5 transition-opacity ${
                      followSystem ? "opacity-45" : ""
                    }`}
                    aria-disabled={followSystem}
                  >
                    <button
                      type="button"
                      disabled={followSystem}
                      onClick={() => onChangeDraftFontScale(stepFontScale(draftFontScale, -1))}
                      aria-label={mm ? "စာလုံးသေး" : "Decrease text size"}
                      className={`flex h-9 w-7 shrink-0 items-center justify-center rounded-lg text-[13px] font-semibold transition active:scale-90 disabled:cursor-not-allowed ${
                        isLight
                          ? "text-slate-600 hover:text-slate-900"
                          : "text-slate-300 hover:text-white"
                      }`}
                    >
                      A
                    </button>

                    <div className="relative flex h-8 flex-1 items-center">
                      {/* Base track */}
                      <div
                        className={`h-[3px] w-full rounded-full ${
                          isLight ? "bg-slate-200" : "bg-slate-700/80"
                        }`}
                      />
                      {/* Active fill */}
                      <div
                        className={`pointer-events-none absolute left-0 h-[3px] rounded-full transition-[width] duration-100 ${
                          isLight ? "bg-[#10B981]" : "bg-[#10B981]"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                      {/* Tick marks */}
                      <div className="pointer-events-none absolute inset-x-0 flex items-center justify-between">
                        {stops.map((stop) => {
                          const isCenter = Math.abs(stop - baseline) < 0.001;
                          const passed = stop <= previewScale + 0.001;
                          return (
                            <span
                              key={stop}
                              className={`w-[2px] rounded-full transition-colors ${
                                isCenter ? "h-3.5" : "h-2"
                              } ${
                                passed
                                  ? isLight
                                    ? "bg-[#10B981]"
                                    : "bg-[#10B981]"
                                  : isLight
                                  ? "bg-slate-300"
                                  : "bg-slate-600"
                              }`}
                            />
                          );
                        })}
                      </div>
                      {/* Elevated circular thumb */}
                      <div
                        className="pointer-events-none absolute top-1/2 h-[24px] w-[24px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.22)] ring-1 ring-black/10 transition-[left] duration-100"
                        style={{ left: `${pct}%` }}
                      />
                      {/* Accessible interactive range overlay */}
                      <input
                        type="range"
                        min={TEXT_SCALE_MIN}
                        max={TEXT_SCALE_MAX}
                        step={0.05}
                        disabled={followSystem}
                        value={followSystem ? previewScale : draftFontScale}
                        onChange={(e) => onChangeDraftFontScale(parseFloat(e.target.value))}
                        aria-label={mm ? "စာလုံးအရွယ်အစား ချိန်ညှိရန်" : "Text size slider"}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={followSystem}
                      onClick={() => onChangeDraftFontScale(stepFontScale(draftFontScale, 1))}
                      aria-label={mm ? "စာလုံးကြီး" : "Increase text size"}
                      className={`flex h-9 w-7 shrink-0 items-center justify-center rounded-lg text-[21px] font-semibold leading-none transition active:scale-90 disabled:cursor-not-allowed ${
                        isLight
                          ? "text-slate-700 hover:text-slate-900"
                          : "text-slate-200 hover:text-white"
                      }`}
                    >
                      A
                    </button>
                  </div>
                </div>

                <p className={`px-1.5 text-[11px] leading-relaxed ${mutedText}`}>
                  {mm
                    ? "Follow System ဖွင့်ထားလျှင် PC၊ ဖုန်း၊ တက်ဘလက် အားလုံးတွင် စက်၏ စာလုံးအရွယ်အစားအတိုင်း အလိုအလျောက် လိုက်ပါမည်။ ပြောင်းလဲမှုများကို အတည်ပြုရန် အောက်က သိမ်းဆည်းမည် (Save) ကို နှိပ်ပါ။ 100% က ပုံမှန် အရွယ်ဖြစ်သည်။"
                    : "When Follow System is on, text size tracks your device's system text size on PC, phone, and tablet. Tap Save below to apply changes. 100% is the default size."}
                </p>
              </div>
            );
          })()}

            </>
          )}

          {section === "theme" && (
            <>
          {/* Theme group */}
          <div className="space-y-1.5">
            <p className={sectionLabelClass}>{mm ? "အသွင်အပြင် (Theme)" : "Appearance"}</p>
            <div className={`rounded-2xl border overflow-hidden divide-y ${surfaceCard} ${dividerClass}`}>
              {(
                [
                  {
                    id: "dark" as const,
                    label: "Dark Mode",
                    sub: mm ? "ညဘက် မျက်လုံးအေးစေမည့် အမည်းရောင်" : "Low-glare dark interface",
                    icon: <Moon className="w-4 h-4" />,
                    bg: "bg-slate-800",
                  },
                  {
                    id: "light" as const,
                    label: "Light Mode",
                    sub: mm ? "နေ့ဘက် ရှင်းလင်းစွာမြင်ရမည့် အလင်းရောင်" : "Clean bright interface",
                    icon: <Sun className="w-4 h-4" />,
                    bg: "bg-amber-500",
                  },
                  {
                    id: "system" as const,
                    label: mm ? "System (ဖုန်း Theme အတိုင်း)" : "System",
                    sub: mm
                      ? `ဖုန်း/စက်၏ Theme အတိုင်း အလိုအလျောက် ပြောင်းမည် (လက်ရှိ: ${
                          resolvedTheme === "light" ? "Light" : "Dark"
                        })`
                      : `Matches your device setting (currently ${
                          resolvedTheme === "light" ? "Light" : "Dark"
                        })`,
                    icon: <Smartphone className="w-4 h-4" />,
                    bg: "bg-slate-600",
                  },
                ] as const
              ).map((opt) => {
                const selected = draftTheme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeDraftTheme(opt.id)}
                    className={`flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition ${
                      isLight ? "hover:bg-slate-50" : "hover:bg-slate-800/40"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <IconBadge isLight={isLight}>{opt.icon}</IconBadge>
                      <div className="min-w-0">
                        <p className={`text-sm font-medium ${titleText}`}>{opt.label}</p>
                        <p className={`text-[11px] truncate ${mutedText}`}>{opt.sub}</p>
                      </div>
                    </div>
                    {selected && (
                      <Check className="w-5 h-5 shrink-0 text-[#10B981]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

            </>
          )}
        </div>
      );
    }

    if (section === "scan") {
      return (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1.5">
              <p className={`text-[11px] font-semibold uppercase tracking-wider ${mutedText}`}>
                {mm ? "Scan အမြန်နှုန်း ရွေးချယ်ရန်" : "Scan Mode Preset"}
              </p>
              {dirty.scan && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-500">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  {unsavedLabel}
                </span>
              )}
            </div>
            <div className={`rounded-2xl border overflow-hidden divide-y ${surfaceCard} ${dividerClass}`}>
              {(
                [
                  {
                    id: "fast" as const,
                    label: scanLabels.fast,
                    desc: mm
                      ? "အမြန်ဆုံး ၁ ကြိမ်တည်း ဖတ်မည် (Time-anchor · ↑ · ကြေးဟောင်း/သစ် · ပိတ် · 20-pt spread စစ်ဆေးမှု ပါဝင်)"
                      : "Fastest single-pass read (includes Time-anchor, ↑, old/new, ပိတ်, and 20-pt pair check)",
                  },
                  {
                    id: "balanced" as const,
                    label: scanLabels.balanced,
                    desc: mm
                      ? "မျှတစွာ — အသင်းအမည် ၂ ထပ်စစ်ဆေးမှုကို တပြိုင်နက် လုပ်မည် (အကြံပြု)"
                      : "Balanced speed with parallel 2-pass team name verification (recommended)",
                  },
                  {
                    id: "accurate" as const,
                    label: scanLabels.accurate,
                    desc: mm
                      ? "အတိကျဆုံး — မူရင်းကြည်လင်မှုအပြည့် + ပြဿနာတွေ့ပါက ၂ ကြိမ်မြောက် သီးခြားစစ်ဆေးမည်"
                      : "Highest accuracy — full resolution + second independent check only when rows are flagged",
                  },
                ] as const
              ).map((opt) => {
                const selected = draftScanMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeDraftScanMode(opt.id)}
                    className={`flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition ${
                      isLight ? "hover:bg-slate-50" : "hover:bg-slate-800/40"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className={`text-sm font-semibold ${titleText}`}>{opt.label}</p>
                      <p className={`text-xs mt-0.5 leading-snug ${mutedText}`}>{opt.desc}</p>
                    </div>
                    {selected && (
                      <Check className="w-5 h-5 shrink-0 text-[#10B981]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1.5">
              <p className={`text-[11px] font-semibold uppercase tracking-wider ${mutedText}`}>
                {mm ? "Local Scan စနစ်" : "Local Scan Engine"}
              </p>
            </div>
            <div className={`rounded-2xl border overflow-hidden divide-y ${surfaceCard} ${dividerClass}`}>
              {(
                [
                  {
                    id: "anchored" as const,
                    label: mm
                      ? "Anchored 5-Step စနစ် (အသစ် · အကြံပြု)"
                      : "Anchored 5-Step (Recommended)",
                    desc: mm
                      ? "Time အလယ်တိုင်ကို အခြေခံပြီး ဘယ်/ညာ ခွဲဖတ်ခြင်း၊ ↑ အမှန်၊ ကြေးဟောင်း/သစ်၊ X + ပိတ်၊ 5:30ညနေ နှင့် 20-pt spread စစ်ဆေးမှုဖြင့် အရင်ဆုံး ဖတ်မည် (မရလျှင် အရင်စနစ်သို့ auto ဆင်းမည်)"
                      : "Runs first using Time-column anchoring, left/right half reads, per-row ↑, old/new strike, ပိတ်, Burmese suffixes (5:30ညနေ), and 20-pt pair spread checks (auto-falls back to Legacy)",
                  },
                  {
                    id: "legacy" as const,
                    label: mm ? "အရင်စနစ် (Legacy)" : "Legacy Scan System",
                    desc: mm
                      ? "အရင်ရှိနေပြီးသား Cloud Vision / 2-step / single-pass Local Scan စနစ်ကို တိုက်ရိုက် အသုံးပြုမည်"
                      : "Use the previous Cloud Vision / 2-step / single-pass Local Scan pipeline directly",
                  },
                ] as const
              ).map((opt) => {
                const selected = draftLocalScanEngine === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeDraftLocalScanEngine(opt.id)}
                    className={`flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition ${
                      isLight ? "hover:bg-slate-50" : "hover:bg-slate-800/40"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className={`text-sm font-semibold ${titleText}`}>{opt.label}</p>
                      <p className={`text-xs mt-0.5 leading-snug ${mutedText}`}>{opt.desc}</p>
                    </div>
                    {selected && (
                      <Check className="w-5 h-5 shrink-0 text-[#10B981]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className={`rounded-2xl border px-4 py-3 text-xs leading-relaxed space-y-1.5 ${surfaceCard} ${mutedText}`}
          >
            <p>{scanLabels.help}</p>
            <p className="opacity-80">
              {apiProviderKind === "openrouter"
                ? scanLabels.modelsOpenRouter
                : scanLabels.modelsGemini}
            </p>
          </div>
        </div>
      );
    }

    if (section === "notifications") {
      return (
        <div className="space-y-5">
          {/* 555mix Odds Alerts */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1.5">
              <p className={`text-[11px] font-semibold uppercase tracking-wider ${mutedText}`}>
                {mm ? "ကြေးပြောင်း အသိပေးချက်" : "Odds Alerts"}
              </p>
              {dirty.notifications && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-500">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  {unsavedLabel}
                </span>
              )}
            </div>
            <div className={`rounded-2xl border px-4 py-3.5 ${surfaceCard}`}>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className={`text-sm font-semibold ${titleText}`}>
                    {mm ? "555mix ကြေးပြောင်း အသိပေးချက်" : "555mix Odds Alerts"}
                  </p>
                  <p className={`text-xs mt-0.5 leading-snug ${mutedText}`}>
                    {mm
                      ? "ကြေးပြောင်းတိုင်း Toast နှင့် ခေါင်းလောင်းစာရင်းတွင် ပြမည်"
                      : "Show toast and bell alerts when odds move"}
                  </p>
                </div>
                <IosSwitch
                  checked={draftMix555NoticeEnabled}
                  isLight={isLight}
                  ariaLabel={mm ? "555mix အသိပေးချက် ဖွင့်/ပိတ်" : "Toggle 555mix alerts"}
                  onChange={onToggleDraftMix555NoticeEnabled}
                />
              </div>
            </div>
          </div>

          {/* Live Match Alerts */}
          <div className="space-y-1.5">
            <p className={sectionLabelClass}>
              {mm ? "ပွဲစဉ် တိုက်ရိုက် အသိပေးချက်" : "Live Match Alerts"}
            </p>
            <div className={`rounded-2xl border overflow-hidden divide-y ${surfaceCard} ${dividerClass}`}>
              <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div className="min-w-0">
                  <p className={`text-sm font-semibold ${titleText}`}>
                    {mm ? "ပွဲစဉ် အခြေအနေ သတိပေး" : "Enable Match Alerts"}
                  </p>
                  <p className={`text-xs mt-0.5 leading-snug ${mutedText}`}>
                    {mm
                      ? "App ဖွင့်ထားချိန် ခေါင်းလောင်းစာရင်း အတွက်သာ (iPhone Lock Screen notic ပိတ်ရန် အောက်က “ဖုန်းပိတ်ထားချိန် သတိပေး” ကို ပိတ်ပါ)"
                      : "In-app bell list only (use Closed-App Push below to turn off iPhone lock-screen notifications)"}
                  </p>
                </div>
                <IosSwitch
                  checked={draftMatchAlertPrefs.enabled}
                  isLight={isLight}
                  ariaLabel={mm ? "ပွဲစဉ် အသိပေးချက် ဖွင့်/ပိတ်" : "Toggle live match alerts"}
                  onChange={() => onToggleDraftMatchAlertPref("enabled")}
                />
              </div>

              {(
                [
                  {
                    key: "kickoff" as const,
                    label: mm ? "ပွဲစ (Kick-off)" : "Kick-off",
                    sub: mm ? "ပွဲစတင်ချိန်တွင် အသိပေးမည်" : "Alert when a tracked match starts",
                  },
                  {
                    key: "score" as const,
                    label: mm ? "ဂိုးသွင်း (Goal)" : "Goal",
                    sub: mm ? "ဂိုးပြောင်းတိုင်း အသိပေးမည်" : "Alert on score changes",
                  },
                  {
                    key: "finished" as const,
                    label: mm ? "ပွဲပြီး (FT)" : "Full Time (FT)",
                    sub: mm ? "ပွဲပြီးဆုံးချိန်တွင် အသိပေးမည်" : "Alert when a match finishes",
                  },
                ] as const
              ).map((item) => (
                <div
                  key={item.key}
                  className={`flex items-center justify-between gap-3 px-4 py-3 transition-opacity ${
                    draftMatchAlertPrefs.enabled
                      ? "opacity-100"
                      : "opacity-45 pointer-events-none"
                  }`}
                >
                  <div className="min-w-0">
                    <p className={`text-[14px] font-medium ${titleText}`}>{item.label}</p>
                    <p className={`text-[12px] leading-snug ${mutedText}`}>{item.sub}</p>
                  </div>
                  <IosSwitch
                    checked={draftMatchAlertPrefs[item.key]}
                    isLight={isLight}
                    ariaLabel={item.label}
                    onChange={() => onToggleDraftMatchAlertPref(item.key)}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Closed-app push (Web Push) */}
          <div className="space-y-1.5">
            <p className={sectionLabelClass}>
              {mm ? "ဖုန်းပိတ်ထားချိန် သတိပေး" : "Closed-App Push"}
            </p>
            <div className={`rounded-2xl border overflow-hidden divide-y ${surfaceCard} ${dividerClass}`}>
              <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div className="min-w-0">
                  <p className={`text-sm font-semibold ${titleText}`}>
                    {mm ? "ဖုန်းပိတ်ထားချိန်တောင် သတိပေး" : "Alert even when the app is closed"}
                  </p>
                  <p className={`text-xs mt-0.5 leading-snug ${mutedText}`}>
                    {!pushSupported
                      ? pushUnavailableReason === "https"
                        ? mm
                          ? "Push အတွက် HTTPS လိုအပ်သည် — https:// လိပ်စာနဲ့ ဖွင့်ပါ"
                          : "Push needs HTTPS — open this site over https://"
                        : pushUnavailableReason === "ios-home-screen"
                          ? mm
                            ? "iPhone Safari ထဲကနေ push မရပါ — Share → Add to Home Screen လုပ်ပြီး Home Screen app ကနေ ဖွင့်ပါ"
                            : "iPhone Safari can't push — Share → Add to Home Screen, then open the app from Home Screen"
                          : mm
                            ? "ဒီ browser မှာ push မရပါ — Chrome/Edge ဒါမှမဟုတ် ဖုန်း home-screen app မှာ စမ်းပါ"
                            : "Push is unavailable in this browser — use Chrome/Edge or the phone's home-screen app"
                      : pushPermission === "denied"
                        ? mm
                          ? "Browser မှာ ခွင့်ပြုချက် ပိတ်ထားသည် — Settings မှာ ပြန်ဖွင့်ပါ"
                          : "Notifications are blocked — allow them in browser settings"
                        : pushPrefs.enabled && pushPrefs.desktopFallback
                          ? mm
                            ? "Open-Tab Desktop Mode — tab ဖွင့်ထားသမျှ ပွဲစ/ဂိုး/ပြီးဆုံး/ကြေးပြောင်း Desktop ပေါ် တက်မည်"
                            : "Open-Tab Desktop Mode — kick-off, goal, full-time & odds alerts appear while this tab is open"
                          : mm
                            ? "ဖုန်း/ကွန်ပျူတာ ပိတ်ထားလည်း ပွဲစ/ဂိုး/ပြီးဆုံး အသိပေးမည်"
                            : "Kick-off, goal and full-time alerts arrive with the app closed"}
                  </p>
                  {pushMessage && (!pushPrefs.enabled || pushBusy) && (
                    <p
                      className={`text-[12px] mt-1 leading-snug font-medium ${
                        pushBusy || pushMessage === "Disabled" || pushMessage === "ပိတ်ပြီးပါပြီ"
                          ? mutedText
                          : isLight
                            ? "text-[#EF4444]"
                            : "text-[#EF4444]"
                      }`}
                    >
                      {pushMessage}
                    </p>
                  )}
                </div>
                <IosSwitch
                  checked={pushPrefs.enabled}
                  isLight={isLight}
                  disabled={pushBusy}
                  ariaLabel={mm ? "ဖုန်းပိတ်ထားချိန် သတိပေး ဖွင့်/ပိတ်" : "Toggle closed-app push"}
                  onChange={onTogglePushEnabled}
                />
              </div>

              {(
                [
                  {
                    key: "kickoff" as const,
                    label: mm ? "ပွဲစ (Kick-off)" : "Kick-off",
                  },
                  {
                    key: "score" as const,
                    label: mm ? "ဂိုး / ရမှတ်ပြောင်း" : "Goal / score change",
                  },
                  {
                    key: "finished" as const,
                    label: mm ? "ပြီးဆုံး (Full-time)" : "Full-time",
                  },
                  {
                    key: "odds" as const,
                    label: mm ? "555mix ကြေးပြောင်း" : "555mix odds moves",
                  },
                ] as const
              ).map((item) => (
                <div
                  key={item.key}
                  className={`flex items-center justify-between gap-3 px-4 py-3 transition-opacity ${
                    pushPrefs.enabled ? "opacity-100" : "opacity-45 pointer-events-none"
                  }`}
                >
                  <p className={`text-sm font-medium ${titleText}`}>{item.label}</p>
                  <IosSwitch
                    checked={pushPrefs[item.key]}
                    isLight={isLight}
                    ariaLabel={item.label}
                    onChange={() => onTogglePushKind(item.key)}
                  />
                </div>
              ))}

              <div
                className={`flex items-center justify-between gap-3 px-4 py-3 transition-opacity ${
                  pushPrefs.enabled ? "opacity-100" : "opacity-45 pointer-events-none"
                }`}
              >
                <div className="min-w-0">
                  <p className={`text-[14px] font-medium ${titleText}`}>
                    {mm ? "စမ်းသပ် push ပို့" : "Send a test push"}
                  </p>
                  <p className={`text-[12px] leading-snug ${mutedText}`}>
                    {(pushPrefs.enabled ? pushMessage : null) ??
                      (mm
                        ? "ဖုန်းပေါ် notification တက်လား စမ်းကြည့်"
                        : "Checks that this device really receives one")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onSendTestPush}
                  disabled={pushBusy}
                  className="liquid-active-item shrink-0 rounded-full h-9 px-4 text-[12.5px] font-semibold transition active:scale-[0.98] disabled:opacity-50"
                >
                  {pushBusy ? (mm ? "ပို့နေသည်…" : "Sending…") : mm ? "စမ်းမည်" : "Test"}
                </button>
              </div>
            </div>
          </div>

          {/* Alert Filter */}
          <div className="space-y-1.5">
            <p className={sectionLabelClass}>
              {mm ? "ပြသမည့် အသိပေးချက် အမျိုးအစား" : "Alert Type Filter"}
            </p>
            <div className={`rounded-2xl border overflow-hidden divide-y ${surfaceCard} ${dividerClass}`}>
              {(
                [
                  { id: "all" as const, label: mm ? "အားလုံး (All)" : "All" },
                  { id: "body" as const, label: "Body" },
                  { id: "goal" as const, label: "Goal" },
                  { id: "match" as const, label: mm ? "ပွဲစဉ် (Match)" : "Match" },
                ] as const
              ).map((opt) => {
                const selected = draftMix555NoticeFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeDraftMix555NoticeFilter(opt.id)}
                    className={`flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition ${
                      isLight ? "hover:bg-black/[0.03]" : "hover:bg-white/[0.05]"
                    }`}
                  >
                    <span className={`text-[14px] font-medium ${titleText}`}>{opt.label}</span>
                    {selected && (
                      <Check className={`w-5 h-5 shrink-0 ${isLight ? "text-[#10B981]" : "text-[#10B981]"}`} />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      );
    }

    if (section === "sound") {
      return (
        <div className="space-y-5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1.5">
              <p className={`text-[11.5px] font-semibold uppercase tracking-wider ${mutedText}`}>
                {mm ? "အသံ ဖွင့်/ပိတ်" : "Sound Output"}
              </p>
              {dirty.sound && (
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#ff9f0a]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#ff9f0a]" />
                  {unsavedLabel}
                </span>
              )}
            </div>
            <div className={`rounded-2xl border px-4 py-3.5 ${surfaceCard}`}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <IconBadge isLight={isLight}>
                    {draftMix555NoticeSound ? (
                      <Volume2 className="w-4 h-4" />
                    ) : (
                      <VolumeX className="w-4 h-4" />
                    )}
                  </IconBadge>
                  <div className="min-w-0">
                    <p className={`text-[14px] font-semibold ${titleText}`}>
                      {mm ? "အသိပေးချက် အသံ" : "Alert Sound"}
                    </p>
                    <p className={`text-[12px] ${mutedText}`}>
                      {mm
                        ? "အသံတစ်ခုနှိပ်ပြီး စမ်းနားထောင်နိုင်သည်"
                        : "Tap any tone below to preview"}
                    </p>
                  </div>
                </div>
                <IosSwitch
                  checked={draftMix555NoticeSound}
                  isLight={isLight}
                  ariaLabel={mm ? "အသိပေးချက် အသံ ဖွင့်/ပိတ်" : "Toggle alert sound"}
                  onChange={handleToggleSound}
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className={sectionLabelClass}>{mm ? "အသံ ရွေးချယ်ရန်" : "Notification Tone"}</p>
            <div
              className={`rounded-2xl border overflow-hidden divide-y transition-opacity ${
                draftMix555NoticeSound ? "opacity-100" : "opacity-55"
              } ${surfaceCard} ${dividerClass}`}
            >
              {NOTICE_SOUND_OPTIONS.map((opt) => {
                const active = draftMix555NoticeSoundTone === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectTone(opt.id)}
                    className={`flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition ${
                      isLight ? "hover:bg-black/[0.03]" : "hover:bg-white/[0.05]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className={`text-[14px] font-medium ${titleText}`}>
                        {mm ? opt.labelMm : opt.labelEn}
                      </p>
                      <p className={`text-[12px] truncate ${mutedText}`}>
                        {mm ? opt.descMm : opt.descEn}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        aria-hidden="true"
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-full ${
                          active
                            ? isLight
                              ? "bg-[#10B981]/12 text-[#10B981]"
                              : "bg-[#10B981]/18 text-[#10B981]"
                            : isLight
                            ? "bg-black/[0.05] text-[#6e6e73]"
                            : "bg-white/[0.08] text-[#8e8e93]"
                        }`}
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </span>
                      {active && (
                        <Check className={`w-5 h-5 ${isLight ? "text-[#10B981]" : "text-[#10B981]"}`} />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      );
    }

    if (section === "api") {
      return <div className="space-y-4">{apiContent}</div>;
    }

    // history
    const historyRows = recentNotices.slice(0, 8);
    const historyKindLabel = (item: UnifiedNoticeItem): string => {
      if (isMatchNoticeItem(item)) {
        if (item.kind === "kickoff") return mm ? "ပွဲစ" : "Kick-off";
        if (item.kind === "score") {
          const scoreInfo = resolveGoalScoreDisplay(item);
          if (scoreInfo.isMultiSide) return mm ? "ရလဒ်" : "Score";
          if (scoreInfo.isScoreCorrection) return mm ? "ပြင်ဆင်" : "Corrected";
          return mm ? "ဂိုး" : "Goal";
        }
        return mm ? "ပွဲပြီး" : "Full-time";
      }
      if (item.kind === "body") return "Body";
      if (item.kind === "goal") return "Goal";
      return mm ? "အသင်း" : "Side";
    };
    const formatHistoryClock = (at: number): string => {
      const date = new Date(at);
      if (Number.isNaN(date.getTime())) return "";
      return date.toLocaleTimeString(mm ? "my-MM" : "en-US", {
        hour: "2-digit",
        minute: "2-digit",
      });
    };
    return (
      <div className="space-y-4">
        {/* Overview hero */}
        <div className={`relative overflow-hidden rounded-3xl border p-4 sm:p-5 ${surfaceCard}`}>
          <div className="relative flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                  isLight ? "bg-[#10B981]/12 text-[#10B981]" : "bg-[#10B981]/18 text-[#10B981]"
                }`}
              >
                <History className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className={`text-[15px] font-bold ${titleText}`}>
                  {mm ? "အသိပေးချက် မှတ်တမ်း" : "Notice History"}
                </p>
                <p className={`text-[12px] mt-0.5 leading-snug ${mutedText}`}>
                  {mm
                    ? "555mix ကြေးပြောင်းနှင့် ပွဲစဉ် အသိပေးချက်များ"
                    : "555mix odds moves and live match alerts"}
                </p>
              </div>
            </div>
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold ${
                unreadNoticesCount > 0
                  ? isLight
                    ? "bg-[#10B981]/12 text-[#10B981]"
                    : "bg-[#10B981]/18 text-[#10B981]"
                  : isLight
                  ? "bg-black/[0.05] text-[#6e6e73]"
                  : "bg-white/[0.08] text-[#8e8e93]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  unreadNoticesCount > 0
                    ? "bg-[#10B981]"
                    : isLight
                    ? "bg-black/25"
                    : "bg-white/30"
                }`}
              />
              {unreadNoticesCount > 0
                ? mm
                  ? `မဖတ်ရသေး ${unreadNoticesCount}`
                  : `${unreadNoticesCount} unread`
                : mm
                ? "အားလုံး ဖတ်ပြီး"
                : "All read"}
            </span>
          </div>
          <div className="relative mt-4 grid grid-cols-2 gap-2.5 sm:gap-3">
            <div className={`rounded-2xl px-3.5 py-3 ${isLight ? "bg-black/[0.035]" : "bg-white/[0.05]"}`}>
              <div className="flex items-center justify-between gap-2">
                <p className={`text-[12px] font-medium ${mutedText}`}>
                  {mm ? "မဖတ်ရသေး" : "Unread"}
                </p>
                <Bell className={`w-3.5 h-3.5 ${isLight ? "text-[#10B981]" : "text-[#10B981]"}`} />
              </div>
              <p className={`mt-1 text-2xl font-bold tabular-nums leading-none ${titleText}`}>
                {unreadNoticesCount}
              </p>
            </div>
            <div className={`rounded-2xl px-3.5 py-3 ${isLight ? "bg-black/[0.035]" : "bg-white/[0.05]"}`}>
              <div className="flex items-center justify-between gap-2">
                <p className={`text-[12px] font-medium ${mutedText}`}>
                  {mm ? "စုစုပေါင်း" : "Total"}
                </p>
                <CheckCheck className={`w-3.5 h-3.5 ${mutedText}`} />
              </div>
              <p className={`mt-1 text-2xl font-bold tabular-nums leading-none ${titleText}`}>
                {totalNoticesCount}
              </p>
            </div>
          </div>
        </div>

        {/* Recent notices timeline */}
        <div className={`rounded-3xl border overflow-hidden ${surfaceCard}`}>
          <div className={`flex items-center justify-between gap-2 px-4 py-3 border-b ${isLight ? "border-black/[0.06]" : "border-white/[0.07]"}`}>
            <p className={`text-[13px] font-bold ${titleText}`}>
              {mm ? "နောက်ဆုံး အသိပေးချက်များ" : "Recent Notices"}
            </p>
            <span className={`text-[12px] font-mono tabular-nums ${mutedText}`}>
              {historyRows.length}/{totalNoticesCount}
            </span>
          </div>
          {historyRows.length === 0 ? (
            <div className="px-4 py-9 text-center">
              <span
                className={`mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl ${
                  isLight ? "bg-black/[0.05] text-[#6e6e73]" : "bg-white/[0.08] text-[#8e8e93]"
                }`}
              >
                <Bell className="w-5 h-5" />
              </span>
              <p className={`text-[14px] font-semibold ${titleText}`}>
                {mm ? "အသိပေးချက် မရှိသေးပါ" : "No notices yet"}
              </p>
              <p className={`mt-1 text-[12px] leading-relaxed ${mutedText}`}>
                {mm
                  ? "ကြေးပြောင်း သို့မဟုတ် ပွဲစဉ် အခြေအနေပြောင်းလျှင် ဒီမှာ ပေါ်လာမည်"
                  : "Odds moves and match events will appear here"}
              </p>
            </div>
          ) : (
            <div className={`divide-y ${dividerClass}`}>
              {historyRows.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center gap-3 px-4 py-3 ${
                    item.read
                      ? ""
                      : isLight
                      ? "bg-[#10B981]/[0.05]"
                      : "bg-[#10B981]/[0.07]"
                  }`}
                >
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      item.read
                        ? isLight
                          ? "bg-black/15"
                          : "bg-white/20"
                        : "bg-[#10B981]"
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-[13.5px] font-semibold ${titleText}`}>
                      {item.homeTeam || "—"}
                      <span className="px-1.5 opacity-40">v</span>
                      {item.awayTeam || "—"}
                    </p>
                    <p className={`truncate text-[12px] ${mutedText}`}>
                      {item.league || (isMatchNoticeItem(item) ? item.source : "")}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span
                      className={`inline-flex shrink-0 whitespace-nowrap items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        isLight
                          ? "bg-black/[0.05] text-[#3a3a3c]"
                          : "bg-white/[0.08] text-[#d1d1d6]"
                      }`}
                    >
                      {historyKindLabel(item)}
                    </span>
                    <p className={`mt-0.5 text-[11px] font-mono tabular-nums ${mutedText}`}>
                      {formatHistoryClock(item.at)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className={`rounded-3xl border overflow-hidden divide-y ${surfaceCard} ${dividerClass}`}>
          <button
            type="button"
            disabled={unreadNoticesCount === 0}
            onClick={onMarkAllRead}
            className={`flex min-h-[54px] w-full items-center gap-3 px-4 py-3 text-left text-[14px] font-medium transition disabled:opacity-40 disabled:cursor-not-allowed ${titleText} ${
              isLight ? "hover:bg-black/[0.03]" : "hover:bg-white/[0.05]"
            }`}
          >
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                isLight
                  ? "bg-[#10B981]/12 text-[#10B981]"
                  : "bg-[#10B981]/18 text-[#10B981]"
              }`}
            >
              <CheckCheck className="w-4 h-4" />
            </span>
            <span className="flex-1">{mm ? "အားလုံး ဖတ်ပြီးဟု မှတ်မည်" : "Mark all as read"}</span>
            {unreadNoticesCount > 0 && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-bold tabular-nums ${
                  isLight
                    ? "bg-[#10B981]/12 text-[#10B981]"
                    : "bg-[#10B981]/18 text-[#10B981]"
                }`}
              >
                {unreadNoticesCount}
              </span>
            )}
          </button>

          {confirmClear ? (
            <div className={`space-y-3 px-4 py-3.5 ${isLight ? "bg-[#EF4444]/[0.05]" : "bg-[#EF4444]/[0.08]"}`}>
              <div className="flex items-start gap-2.5">
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                    isLight ? "bg-[#EF4444]/12 text-[#EF4444]" : "bg-[#EF4444]/18 text-[#EF4444]"
                  }`}
                >
                  <Trash2 className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className={`text-[13px] font-semibold ${titleText}`}>
                    {mm ? "မှတ်တမ်းအားလုံး ဖျက်မှာ သေချာပါသလား?" : "Delete all notices?"}
                  </p>
                  <p className={`mt-0.5 text-[12px] leading-relaxed ${mutedText}`}>
                    {mm
                      ? "ဖျက်ပြီးရင် ပြန်မရနိုင်ပါ။ လုပ်ဆောင်ချက်က ချက်ချင်း သက်ရောက်မည်။"
                      : "This cannot be undone and applies immediately."}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className={`h-10 rounded-full px-4 text-[12.5px] font-semibold transition ${
                    isLight
                      ? "bg-black/[0.06] text-[#3a3a3c] hover:bg-black/[0.1]"
                      : "bg-white/[0.08] text-[#d1d1d6] hover:bg-white/[0.14]"
                  }`}
                >
                  {mm ? "မဖျက်" : "Cancel"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="h-10 rounded-full bg-[#EF4444] px-4 text-[12.5px] font-semibold text-white hover:bg-[#EF4444]/90 transition"
                >
                  {mm ? "ဖျက်မည်" : "Delete"}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={totalNoticesCount === 0}
              onClick={() => setConfirmClear(true)}
              className={`flex min-h-[54px] w-full items-center gap-3 px-4 py-3 text-left text-[14px] font-medium transition disabled:opacity-40 disabled:cursor-not-allowed ${
                isLight ? "text-[#EF4444] hover:bg-[#EF4444]/[0.05]" : "text-[#EF4444] hover:bg-[#EF4444]/[0.08]"
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                  isLight
                    ? "bg-[#EF4444]/10 text-[#EF4444]"
                    : "bg-[#EF4444]/16 text-[#EF4444]"
                }`}
              >
                <Trash2 className="w-4 h-4" />
              </span>
              <span className="flex-1">
                {mm ? "အသိပေးချက် မှတ်တမ်းအားလုံး ဖျက်မည်" : "Clear all notices"}
              </span>
            </button>
          )}
        </div>
        <div
          className={`flex items-start gap-2 rounded-2xl px-4 py-3 text-[12px] leading-relaxed ${
            isLight ? "bg-black/[0.035] text-[#6e6e73]" : "bg-white/[0.05] text-[#8e8e93]"
          }`}
        >
          <Bell className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            {mm
              ? "ဤလုပ်ဆောင်ချက်များသည် ချက်ချင်း သက်ရောက်ပါသည် (Save နှိပ်ရန်မလိုပါ)။"
              : "These actions apply immediately without needing to press Save."}
          </span>
        </div>
      </div>
    );
  };

  // Profile header card used on mobile/tablet root list
  const renderMobileAccountCard = () => (
    <button
      type="button"
      onClick={() => onSelectSection("account")}
      className={`liquid-glass-card flex w-full items-center justify-between gap-3 rounded-2xl p-3.5 text-left transition active:scale-[0.99] ${
        isLight ? "hover:bg-black/[0.025]" : "hover:bg-white/[0.04]"
      }`}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <span className="relative h-12 w-12 shrink-0">
          <span
            className={`flex h-12 w-12 items-center justify-center rounded-full overflow-hidden border text-base font-bold ${
              googleAuthUser
                ? "border-[#10B981]/40 bg-[#10B981]/12 text-[#10B981]"
                : isLight
                ? "border-black/[0.08] bg-black/[0.05] text-[#6e6e73]"
                : "border-white/[0.1] bg-white/[0.07] text-[#a1a1aa]"
            }`}
          >
            {googleAuthUser?.photoURL ? (
              <img
                src={googleAuthUser.photoURL}
                alt={googleAuthUser.displayName || "Google"}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : googleAuthUser ? (
              <span>
                {(
                  googleAuthUser.displayName?.[0] ||
                  googleAuthUser.email?.[0] ||
                  "G"
                ).toUpperCase()}
              </span>
            ) : (
              <User className="w-5 h-5" />
            )}
          </span>
          {googleAuthUser && (
            <span
              className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 bg-[#10B981] ${
                isLight ? "border-white" : "border-[#111113]"
              }`}
            />
          )}
        </span>
        <div className="min-w-0">
          <p className={`text-[15.5px] font-bold truncate ${titleText}`}>
            {googleAuthUser
              ? googleAuthUser.displayName ||
                googleAuthUser.email?.split("@")[0] ||
                "Google Account"
              : mm
              ? "အကောင့်ဝင်ရန်"
              : "Sign in"}
          </p>
          <p className={`text-[12.5px] truncate ${mutedText}`}>
            {googleAuthUser
              ? googleAuthUser.email || (mm ? "Google ဖြင့် ချိတ်ဆက်ထားသည်" : "Connected")
              : mm
              ? "Google အကောင့်ဖြင့် ဝင်ရောက်ပါ"
              : "Tap to sign in with Google"}
          </p>
        </div>
      </div>
      <ChevronRight className={`w-4 h-4 shrink-0 ${mutedText}`} />
    </button>
  );

  // Unified Sticky Save / Cancel Action Bar
  const renderStickySaveBar = () => {
    if (!hasUnsavedChanges && !settingsSavedMsg) return null;

    if (!hasUnsavedChanges && settingsSavedMsg) {
      return (
        <div className="sticky bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:bottom-4 z-10 pointer-events-none">
          <div
            className={`liquid-glass-sheet mx-auto max-w-xl rounded-2xl px-4 py-2.5 text-center text-[13px] font-semibold pointer-events-auto border border-[#10B981]/30 ${
              isLight ? "text-[#10B981]" : "text-[#10B981]"
            }`}
          >
            ✓ {settingsSavedMsg}
          </div>
        </div>
      );
    }

    return (
      <div className="sticky bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:bottom-4 z-10">
        <div
          className={`liquid-glass-sheet flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-2xl border px-3.5 py-3 ${
            isLight
              ? "border-[#ff9f0a]/35 text-[#111113]"
              : "border-[#ff9f0a]/30 text-[#f5f5f7]"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#ff9f0a]" />
            <p className="text-[13px] font-semibold truncate">
              {mm
                ? `မသိမ်းရသေးသော ပြင်ဆင်မှု ${dirtySectionsCount} ခုရှိသည်`
                : `${dirtySectionsCount} unsaved change${dirtySectionsCount === 1 ? "" : "s"}`}
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onDiscardAll}
              className={`h-10 px-5 rounded-full text-[13px] font-medium transition active:scale-[0.98] ${
                isLight
                  ? "bg-black/[0.06] text-[#111113] hover:bg-black/[0.1]"
                  : "bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.12]"
              }`}
            >
              {mm ? "ပယ်ဖျက်" : "Cancel"}
            </button>
            <button
              type="button"
              onClick={onSaveAll}
              className="liquid-active-item inline-flex h-10 items-center justify-center gap-1.5 px-5 rounded-full text-[13px] font-semibold transition active:scale-[0.98]"
            >
              <Save className="w-4 h-4 shrink-0" />
              <span>{mm ? "သိမ်းဆည်းမည်" : "Save"}</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 animate-fadeIn max-w-5xl mx-auto pb-4">
      {/* ======================= MOBILE & TABLET (< lg): iOS / Facebook Drill-Down ======================= */}
      <div className="lg:hidden space-y-4">
        {activeSection === null ? (
          <>
            <div className="md:hidden">
              <h2 className={`font-bold text-2xl tracking-tight ${titleText}`}>
                {mm ? "ဆက်တင်" : "Settings"}
              </h2>
            </div>

            {renderMobileAccountCard()}

            {groups.map((group) => (
              <div key={group.id} className="space-y-1.5">
                <p className={sectionLabelClass}>{group.label}</p>
                <div
                  className={`rounded-2xl border overflow-hidden divide-y shadow-xs ${surfaceCard} ${dividerClass}`}
                >
                  {group.items.map((id) => {
                    const meta = sectionMeta[id];
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSelectSection(id)}
                        className={`flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition active:opacity-80 ${
                          isLight ? "hover:bg-black/[0.03]" : "hover:bg-white/[0.05]"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <IconBadge isLight={isLight}>{meta.icon}</IconBadge>
                          <div className="min-w-0 flex-1">
                            <p className={`text-[14.5px] font-semibold truncate ${titleText}`}>
                              {meta.title}
                            </p>
                            <p className={`text-[12px] truncate ${mutedText}`}>{meta.subtitle}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {meta.dirty && <DirtyDot title={unsavedLabel} />}
                          <ChevronRight className={`w-4 h-4 ${mutedText}`} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </>
        ) : (
          <div className="space-y-4">
            {/* Sticky iOS Liquid Glass Back Header */}
            <div className="liquid-glass-sheet sticky top-0 z-10 -mx-1 flex items-center justify-between gap-2 rounded-2xl px-2 py-1.5">
              <button
                type="button"
                onClick={() => onSelectSection(null)}
                className={`inline-flex h-10 shrink-0 items-center gap-0.5 rounded-full px-2.5 text-[14px] font-semibold transition active:scale-[0.97] ${
                  isLight
                    ? "text-[#111113] hover:bg-black/[0.05]"
                    : "text-[#f5f5f7] hover:bg-white/[0.08]"
                }`}
              >
                <ChevronLeft className="w-5 h-5 -ml-1" />
                <span>{mm ? "ဆက်တင်" : "Settings"}</span>
              </button>
              <span className={`text-[14.5px] font-bold truncate ${titleText}`}>
                {sectionMeta[activeSection].title}
              </span>
              <span className="flex h-10 w-16 shrink-0 items-center justify-end pr-2">
                {sectionMeta[activeSection].dirty && (
                  <DirtyDot title={unsavedLabel} />
                )}
              </span>
            </div>

            {renderSectionBody(activeSection)}
          </div>
        )}
      </div>

      {/* ======================= DESKTOP (lg+): Organized 2-Pane Settings ======================= */}
      <div className="hidden lg:grid lg:grid-cols-12 gap-6 items-start">
        {/* Left Navigation Rail */}
        <aside className="lg:col-span-4 space-y-4 sticky top-4">
          {/* Account Row */}
          <button
            type="button"
            onClick={() => onSelectSection("account")}
            className={`flex w-full items-center gap-3 rounded-2xl p-3.5 text-left transition ${
              desktopSection === "account"
                ? "liquid-active-item"
                : `${surfaceCard} ${isLight ? "hover:bg-black/[0.03]" : "hover:bg-white/[0.06]"}`
            }`}
          >
            <span className="relative h-10 w-10 shrink-0">
              <span
                className={`flex h-10 w-10 items-center justify-center rounded-full overflow-hidden border text-sm font-bold ${
                  googleAuthUser
                    ? "border-[#10B981]/40 bg-[#10B981]/12 text-[#10B981]"
                    : isLight
                    ? "border-black/[0.08] bg-black/[0.05] text-[#6e6e73]"
                    : "border-white/[0.1] bg-white/[0.07] text-[#a1a1aa]"
                }`}
              >
                {googleAuthUser?.photoURL ? (
                  <img
                    src={googleAuthUser.photoURL}
                    alt={googleAuthUser.displayName || "Google"}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : googleAuthUser ? (
                  <span>
                    {(
                      googleAuthUser.displayName?.[0] ||
                      googleAuthUser.email?.[0] ||
                      "G"
                    ).toUpperCase()}
                  </span>
                ) : (
                  <User className="w-4 h-4" />
                )}
              </span>
              {googleAuthUser && (
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 bg-[#10B981] ${
                    isLight ? "border-white" : "border-[#111113]"
                  }`}
                />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-bold truncate ${titleText}`}>
                {googleAuthUser
                  ? googleAuthUser.displayName ||
                    googleAuthUser.email?.split("@")[0] ||
                    "Google Account"
                  : mm
                  ? "အကောင့်ဝင်ရန်"
                  : "Sign in"}
              </p>
              <p className={`text-[11px] truncate ${mutedText}`}>
                {googleAuthUser?.email || (mm ? "Google ဖြင့် ဝင်ရောက်ပါ" : "Not signed in")}
              </p>
            </div>
          </button>

          {/* Grouped category list */}
          {groups.map((group) => (
            <div key={group.id} className="space-y-1.5">
              <p className={sectionLabelClass}>{group.label}</p>
              <div
                className={`rounded-2xl border overflow-hidden divide-y ${surfaceCard} ${dividerClass}`}
              >
                {group.items.map((id) => {
                  const meta = sectionMeta[id];
                  const selected = desktopSection === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectSection(id)}
                      className={`flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition ${
                        selected
                          ? "liquid-active-item"
                          : isLight
                          ? "hover:bg-black/[0.035]"
                          : "hover:bg-white/[0.05]"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <IconBadge isLight={isLight}>{meta.icon}</IconBadge>
                        <div className="min-w-0 flex-1">
                          <p className={`text-[13px] font-semibold truncate ${selected ? (isLight ? "text-[#111113]" : "text-white") : titleText}`}>
                            {meta.title}
                          </p>
                          <p className={`text-[11px] truncate ${selected ? (isLight ? "text-[#3a3a3c]" : "text-white/75") : mutedText}`}>{meta.subtitle}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {meta.dirty && <DirtyDot title={unsavedLabel} />}
                        {selected && (
                          <ChevronRight className={`w-4 h-4 ${isLight ? "text-[#111113]/70" : "text-white/80"}`} />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>

        {/* Right Detail Panel */}
        <section className="lg:col-span-8 space-y-4">
          <div className={`flex items-center justify-between gap-3 border-b pb-3 ${borderSubtle}`}>
            <div className="flex items-center gap-3 min-w-0">
              <IconBadge isLight={isLight}>
                {sectionMeta[desktopSection].icon}
              </IconBadge>
              <div className="min-w-0">
                <h3 className={`text-base font-bold truncate ${titleText}`}>
                  {sectionMeta[desktopSection].title}
                </h3>
                <p className={`text-xs truncate ${mutedText}`}>
                  {sectionMeta[desktopSection].subtitle}
                </p>
              </div>
            </div>
            {sectionMeta[desktopSection].dirty && (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-500">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                {unsavedLabel}
              </span>
            )}
          </div>

          {renderSectionBody(desktopSection)}
        </section>
      </div>

      {/* Unified sticky Save / Cancel bar */}
      {renderStickySaveBar()}
    </div>
  );
}
