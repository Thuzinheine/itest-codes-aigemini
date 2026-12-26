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
import type { MatchAlertPreferences } from "../lib/matchAlerts";
import type { PushPreferences } from "../lib/pushPrefs";
import type { PushPermissionState } from "../lib/pushAlerts";
import { normalizeLink as normalizeAdminLink } from "../lib/adminGate";
import {
  NOTICE_SOUND_OPTIONS,
  playNoticeSound,
  type NoticeSoundTone,
} from "../lib/noticeSound";
import {
  TEXT_SCALE_BASELINE,
  TEXT_SCALE_MAX,
  TEXT_SCALE_MIN,
  TEXT_SCALE_STOPS,
  fontScaleLabel,
  fontScaleToPercent,
  fontScaleToTrackPercent,
  isDefaultFontScale,
  stepFontScale,
} from "../lib/textScale";
import { GoogleSignInButton } from "./GoogleSignInButton";
import type { GoogleAccountProfile } from "../lib/googleSheetsAuth";

export type SettingsSectionId =
  | "account"
  | "preferences"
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
  draftScanMode: "fast" | "balanced" | "accurate";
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
  /** Admin gate: live link/email from the Worker, and whether defaults remain */
  adminEmail: string;
  adminLink: string;
  adminIsDefault: boolean;
  onSetAdminCredentials: (
    currentPassword: string,
    next: { linkCode: string; email: string; password: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  onRotateAdminCredentials: (
    currentPassword: string
  ) => Promise<{ ok: boolean; error?: string; secrets?: { linkCode: string; email: string; password: string } }>;
  onLockAdmin: () => void;
  /** Notice history counts & immediate actions */
  totalNoticesCount: number;
  unreadNoticesCount: number;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  /** Navigation state (mobile/tablet root = null; desktop falls back to preferences) */
  activeSection: SettingsSectionId | null;
  onSelectSection: (section: SettingsSectionId | null) => void;
  /** Draft setters */
  onChangeDraftLanguage: (next: "mm" | "en") => void;
  onChangeDraftTheme: (next: "dark" | "light" | "system") => void;
  onChangeDraftFontScale: (next: number) => void;
  onChangeDraftScanMode: (next: "fast" | "balanced" | "accurate") => void;
  onToggleDraftMix555NoticeEnabled: () => void;
  onToggleDraftMatchAlertPref: (key: keyof MatchAlertPreferences) => void;
  onChangeDraftMix555NoticeFilter: (next: NoticeFilter) => void;
  onToggleDraftMix555NoticeSound: () => void;
  onChangeDraftMix555NoticeSoundTone: (tone: NoticeSoundTone) => void;
  /** Closed-app push (Web Push) state */
  pushPrefs: PushPreferences;
  pushSupported: boolean;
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
  onChange,
}: {
  checked: boolean;
  isLight: boolean;
  ariaLabel: string;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onChange}
      className={`relative inline-flex h-[30px] w-[50px] shrink-0 items-center rounded-full p-[2px] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
        checked
          ? "bg-emerald-500"
          : isLight
          ? "bg-slate-200"
          : "bg-slate-700"
      }`}
    >
      <span
        className={`inline-block h-[26px] w-[26px] rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? "translate-x-[20px]" : "translate-x-0"
        }`}
      />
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
  draftScanMode,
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
  adminEmail,
  adminLink,
  adminIsDefault,
  onSetAdminCredentials,
  onRotateAdminCredentials,
  onLockAdmin,
  totalNoticesCount,
  unreadNoticesCount,
  onMarkAllRead,
  onClearAll,
  activeSection,
  onSelectSection,
  onChangeDraftLanguage,
  onChangeDraftTheme,
  onChangeDraftFontScale,
  onChangeDraftScanMode,
  onToggleDraftMix555NoticeEnabled,
  onToggleDraftMatchAlertPref,
  onChangeDraftMix555NoticeFilter,
  onToggleDraftMix555NoticeSound,
  onChangeDraftMix555NoticeSoundTone,
  pushPrefs,
  pushSupported,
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
  const [adminEmailDraft, setAdminEmailDraft] = useState(adminEmail);
  const [adminLinkDraft, setAdminLinkDraft] = useState(adminLink);
  const [adminPasswordDraft, setAdminPasswordDraft] = useState("");
  const [adminCurrentDraft, setAdminCurrentDraft] = useState("");
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminMessage, setAdminMessage] = useState<string | null>(null);
  const [adminCopied, setAdminCopied] = useState(false);
  const [adminSecrets, setAdminSecrets] = useState<{
    linkCode: string;
    email: string;
    password: string;
  } | null>(null);

  const dirtySectionsCount = Object.values(dirty).filter(Boolean).length;
  const hasUnsavedChanges = dirtySectionsCount > 0;
  const unsavedLabel = mm ? "မသိမ်းရသေး" : "Unsaved";

  const surfaceCard = isLight
    ? "bg-white border-slate-200/90"
    : "bg-slate-900/75 border-slate-800";
  const dividerClass = isLight ? "divide-slate-100" : "divide-slate-800/80";
  const borderSubtle = isLight ? "border-slate-100" : "border-slate-800/80";
  const titleText = isLight ? "text-slate-900" : "text-slate-100";
  const mutedText = isLight ? "text-slate-500" : "text-slate-400";
  const sectionLabelClass = `px-1.5 text-[11px] font-semibold uppercase tracking-wider ${
    isLight ? "text-slate-500" : "text-slate-400"
  }`;

  /**
   * The full URL a second device needs. Built from `location.origin` at render
   * time so a localhost check and the deployed site each show their own host.
   */
  const adminLinkUrl =
    typeof window === "undefined"
      ? adminLink
      : `${window.location.origin.replace(/\/+$/, "")}/#/${normalizeAdminLink(adminLink || adminLinkDraft)}`;

  // Desktop always displays a section on the right pane.
  const desktopSection: SettingsSectionId = activeSection ?? "preferences";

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
    preferences: {
      title: mm ? "ဘာသာစကား နှင့် Theme" : "Language & Theme",
      subtitle: `${draftLanguage === "mm" ? "မြန်မာ" : "English"} · ${
        draftTheme === "system"
          ? `System (${resolvedTheme === "light" ? "Light" : "Dark"})`
          : draftTheme === "light"
          ? "Light"
          : "Dark"
      } · ${fontScaleToPercent(draftFontScale)}%`,
      badgeBg: "bg-sky-500",
      icon: <Globe className="w-4 h-4" />,
      dirty: dirty.preferences,
    },
    scan: {
      title: mm ? "Scan အမြန်နှုန်း" : "Scan Speed",
      subtitle: scanSummary,
      badgeBg: "bg-amber-500",
      icon: <Zap className="w-4 h-4" />,
      dirty: dirty.scan,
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
      badgeBg: "bg-rose-500",
      icon: <Bell className="w-4 h-4" />,
      dirty: dirty.notifications,
    },
    sound: {
      title: mm ? "အသိပေးချက် အသံ" : "Alert Sound",
      subtitle: `${
        draftMix555NoticeSound ? (mm ? "ဖွင့်ထား" : "ON") : mm ? "ပိတ်ထား" : "OFF"
      } · ${mm ? soundToneOption.labelMm : soundToneOption.labelEn}`,
      badgeBg: "bg-indigo-500",
      icon: <Volume2 className="w-4 h-4" />,
      dirty: dirty.sound,
    },
    api: {
      title: "AI API & Keys",
      subtitle: apiProviderSummary,
      badgeBg: "bg-emerald-500",
      icon: <Key className="w-4 h-4" />,
      dirty: dirty.api,
    },
    history: {
      title: mm ? "အသိပေးချက် မှတ်တမ်း" : "Notice History",
      subtitle: mm
        ? `မဖတ်ရသေး ${unreadNoticesCount} · စုစုပေါင်း ${totalNoticesCount}`
        : `${unreadNoticesCount} unread · ${totalNoticesCount} total`,
      badgeBg: "bg-teal-500",
      icon: <History className="w-4 h-4" />,
      dirty: false,
    },
  };

  const groups: { id: string; label: string; items: SettingsSectionId[] }[] = [
    {
      id: "general",
      label: mm ? "အထွေထွေ" : "General",
      items: ["preferences", "scan"],
    },
    {
      id: "notifications",
      label: mm ? "အသိပေးချက်" : "Notifications",
      items: ["notifications", "sound", "history"],
    },
    {
      id: "system",
      label: mm ? "စနစ်" : "System",
      items: ["api"],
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
                    <span className="flex h-14 w-14 items-center justify-center rounded-full overflow-hidden border border-emerald-500/40 bg-emerald-500/10 text-lg font-bold text-good">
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
                      className={`absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 bg-emerald-500 ${
                        isLight ? "border-white" : "border-slate-900"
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
                    <p className="text-[11px] font-medium text-emerald-500 mt-1">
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

          {/* Admin access — link + password, verified by the Worker (D1) */}
          <div className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${surfaceCard}`}>
            <div className="flex items-center gap-2.5">
              <Key className="w-5 h-5 text-emerald-500" />
              <div className="min-w-0">
                <p className={`text-sm font-bold ${titleText}`}>
                  {mm ? "Admin ဝင်ရောက်ရန်" : "Admin access"}
                </p>
                <p className={`text-[11px] sm:text-xs mt-0.5 ${mutedText}`}>
                  {mm
                    ? "လင့်ခ် + Email + စကားဝှက် သုံးခုလုံး မှန်မှ ဝင်နိုင်သည်။"
                    : "All three — link, email and password — must match."}
                </p>
              </div>
            </div>

            {adminIsDefault && (
              <p
                className={`rounded-xl border px-3.5 py-2.5 text-[11px] leading-relaxed ${
                  isLight
                    ? "bg-amber-50 border-amber-200 text-amber-700"
                    : "bg-amber-500/10 border-amber-500/30 text-amber-300"
                }`}
              >
                {mm
                  ? "မူလ လင့်ခ်/စကားဝှက် (ADMIN / admin) ကို မပြောင်းရသေးပါ။ အောက်က ခလုတ်နှိပ်ပြီး အသစ်ထုတ်ပါ။"
                  : "You are still on the shipped defaults (ADMIN / admin). Generate new ones below."}
              </p>
            )}

            {/* Current link — the one thing every device must type */}
            <div className={`rounded-xl border px-3.5 py-2.5 ${isLight ? "border-slate-200 bg-slate-50" : "border-slate-800 bg-slate-950/60"}`}>
              <p className={`text-[10px] font-semibold uppercase tracking-wider ${mutedText}`}>
                {mm ? "ဝင်ရောက်ရန် လင့်ခ်" : "Entry link"}
              </p>
              <p className={`mt-1 break-all font-mono text-[11px] sm:text-xs ${titleText}`}>
                {adminLinkUrl}
              </p>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(adminLinkUrl).then(
                    () => setAdminCopied(true),
                    () => setAdminCopied(false)
                  );
                }}
                className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-500 hover:text-emerald-400"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{adminCopied ? (mm ? "ကူးပြီး" : "Copied") : mm ? "လင့်ခ် ကူးမည်" : "Copy link"}</span>
              </button>
            </div>

            <label className="block space-y-1.5">
              <span className={`text-[11px] font-semibold ${mutedText}`}>Email</span>
              <input
                type="text"
                value={adminEmailDraft}
                onChange={(e) => {
                  setAdminEmailDraft(e.target.value);
                  setAdminMessage(null);
                }}
                autoComplete="username"
                className={`h-11 w-full rounded-xl border px-3.5 text-sm outline-none transition focus:border-emerald-500 ${
                  isLight
                    ? "border-slate-300 bg-white text-slate-900"
                    : "border-slate-700 bg-slate-950/60 text-slate-100"
                }`}
              />
            </label>

            <label className="block space-y-1.5">
              <span className={`text-[11px] font-semibold ${mutedText}`}>
                {mm ? "စကားဝှက် အသစ်" : "New password"}
              </span>
              <input
                type="password"
                value={adminPasswordDraft}
                onChange={(e) => {
                  setAdminPasswordDraft(e.target.value);
                  setAdminMessage(null);
                }}
                autoComplete="new-password"
                placeholder={mm ? "မပြောင်းလိုပါက ဗလာထားပါ" : "Leave blank to keep the current one"}
                className={`h-11 w-full rounded-xl border px-3.5 text-sm outline-none transition focus:border-emerald-500 ${
                  isLight
                    ? "border-slate-300 bg-white text-slate-900 placeholder:text-slate-400"
                    : "border-slate-700 bg-slate-950/60 text-slate-100 placeholder:text-slate-500"
                }`}
              />
            </label>

            <label className="block space-y-1.5">
              <span className={`text-[11px] font-semibold ${mutedText}`}>
                {mm ? "လက်ရှိ စကားဝှက် (အတည်ပြုရန်)" : "Current password (to confirm)"}
              </span>
              <input
                type="password"
                value={adminCurrentDraft}
                onChange={(e) => {
                  setAdminCurrentDraft(e.target.value);
                  setAdminMessage(null);
                }}
                autoComplete="current-password"
                className={`h-11 w-full rounded-xl border px-3.5 text-sm outline-none transition focus:border-emerald-500 ${
                  isLight
                    ? "border-slate-300 bg-white text-slate-900"
                    : "border-slate-700 bg-slate-950/60 text-slate-100"
                }`}
              />
            </label>

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                disabled={adminBusy || !adminCurrentDraft.trim()}
                onClick={() => {
                  if (adminBusy) return;
                  setAdminBusy(true);
                  setAdminMessage(null);
                  void onRotateAdminCredentials(adminCurrentDraft.trim())
                    .then((res) => {
                      if (res.ok && res.secrets) {
                        setAdminLinkDraft(res.secrets.linkCode);
                        setAdminEmailDraft(res.secrets.email);
                        setAdminSecrets(res.secrets);
                        setAdminCurrentDraft("");
                        setAdminPasswordDraft("");
                        setAdminMessage(
                          mm
                            ? "အသစ် ထုတ်ပြီးပါပြီ — အောက်က လင့်ခ်နဲ့ စကားဝှက်ကို သိမ်းထားပါ။"
                            : "Regenerated. Save the link and password below."
                        );
                      } else {
                        setAdminMessage(res.error ?? (mm ? "မအောင်မြင်ပါ။" : "Failed."));
                      }
                    })
                    .finally(() => setAdminBusy(false));
                }}
                className={`inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition disabled:opacity-40 ${
                  isLight
                    ? "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    : "border-slate-700 bg-slate-950/40 text-slate-200 hover:bg-slate-800/60"
                }`}
              >
                <Zap className="w-4 h-4" />
                <span>{mm ? "အသစ် ထုတ်မည်" : "Generate new"}</span>
              </button>

              <button
                type="button"
                disabled={adminBusy || !adminCurrentDraft.trim()}
                onClick={() => {
                  if (adminBusy) return;
                  setAdminBusy(true);
                  setAdminMessage(null);
                  void onSetAdminCredentials(adminCurrentDraft.trim(), {
                    linkCode: normalizeAdminLink(adminLinkDraft || adminLink),
                    email: adminEmailDraft.trim(),
                    password: adminPasswordDraft.trim() || adminCurrentDraft.trim(),
                  })
                    .then((res) => {
                      if (res.ok) {
                        setAdminCurrentDraft("");
                        setAdminPasswordDraft("");
                        setAdminSecrets(null);
                        setAdminMessage(mm ? "သိမ်းပြီးပါပြီ။" : "Saved.");
                      } else {
                        setAdminMessage(res.error ?? (mm ? "မအောင်မြင်ပါ။" : "Failed."));
                      }
                    })
                    .finally(() => setAdminBusy(false));
                }}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Save className="w-4 h-4" />
                <span>{mm ? "သိမ်းမည်" : "Save"}</span>
              </button>
            </div>

            {adminMessage && (
              <p className={`text-[11px] font-semibold ${adminSecrets ? "text-good" : "text-amber-500"}`}>
                {adminMessage}
              </p>
            )}

            {adminSecrets && (
              <div
                className={`space-y-2 rounded-xl border px-3.5 py-3 ${
                  isLight ? "border-emerald-200 bg-emerald-50" : "border-emerald-500/30 bg-emerald-500/10"
                }`}
              >
                <p className={`text-[10px] font-semibold uppercase tracking-wider ${mutedText}`}>
                  {mm ? "တစ်ခါပဲ ပြမည်" : "Shown once"}
                </p>
                <p className={`break-all font-mono text-[11px] ${titleText}`}>
                  {adminSecrets.linkCode}
                </p>
                <p className={`break-all font-mono text-[11px] ${titleText}`}>
                  {adminSecrets.password}
                </p>
              </div>
            )}
          </div>

          <div className={`rounded-2xl border overflow-hidden ${surfaceCard}`}>
            <button
              type="button"
              onClick={onLockAdmin}
              className={`flex min-h-[48px] w-full items-center justify-center gap-2 px-4 text-sm font-semibold text-bad transition ${
                isLight ? "hover:bg-red-50" : "hover:bg-red-500/10"
              }`}
            >
              <LogOut className="w-4 h-4" />
              <span>{mm ? "ထွက်ပြီး Lock လုပ်မည်" : "Sign out & lock"}</span>
            </button>
          </div>
        </div>
      );
    }

    if (section === "preferences") {
      return (
        <div className="space-y-5">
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
                      <Check className="w-5 h-5 shrink-0 text-emerald-500" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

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
                    bg: "bg-indigo-500",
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
                      <Check className="w-5 h-5 shrink-0 text-emerald-500" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Text Size group — sleek iOS Settings stepped slider */}
          {(() => {
            /* 0.9 is the baseline and reads as 100%, so the number on screen
             matches the reader's expectation: default is 100%, and anything
             above it is a deliberate request for more. */
            const stops = TEXT_SCALE_STOPS;
            const pct = fontScaleToTrackPercent(draftFontScale);
            const isDefault = isDefaultFontScale(draftFontScale);
            const scaleLabel = fontScaleLabel(draftFontScale, mm);

            return (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-1.5">
                  <p className={`text-[11px] font-semibold uppercase tracking-wider ${mutedText}`}>
                    {mm ? "စာလုံးအရွယ်အစား" : "Text Size"}
                  </p>
                  <div className="flex items-center gap-2.5">
                    {!isDefault && (
                      <button
                        type="button"
                        onClick={() => onChangeDraftFontScale(TEXT_SCALE_BASELINE)}
                        className="text-[11px] font-semibold text-emerald-500 hover:underline"
                      >
                        {mm ? "ပုံမှန်ပြန်ထား" : "Reset"}
                      </button>
                    )}
                    <span className={`font-mono text-[11px] font-semibold tabular-nums ${mutedText}`}>
                      {scaleLabel} · {fontScaleToPercent(draftFontScale)}%
                    </span>
                  </div>
                </div>

                <div className={`rounded-2xl border overflow-hidden divide-y ${surfaceCard} ${dividerClass}`}>
                  {/* Minimal centered live preview (no nested box) */}
                  <div className="px-5 py-4 text-center space-y-1">
                    <p
                      className={`font-bold leading-snug tracking-tight transition-[font-size] duration-150 ${titleText}`}
                      style={{ fontSize: `${Math.round((15 * draftFontScale) / TEXT_SCALE_BASELINE)}px` }}
                    >
                      Arsenal <span className="font-mono tabular-nums px-1">2 – 1</span> Chelsea
                    </p>
                    <p
                      className={`leading-snug transition-[font-size] duration-150 ${mutedText}`}
                      style={{ fontSize: `${Math.round((12.5 * draftFontScale) / TEXT_SCALE_BASELINE)}px` }}
                    >
                      {mm ? "ပွဲပြီး · စာလုံးအရွယ်အစား နမူနာ" : "FT · Live text size preview"}
                    </p>
                  </div>

                  {/* Authentic iOS-style ticked slider */}
                  <div className="flex items-center gap-3.5 px-4 py-3.5">
                    <button
                      type="button"
                      onClick={() => onChangeDraftFontScale(stepFontScale(draftFontScale, -1))}
                      aria-label={mm ? "စာလုံးသေး" : "Decrease text size"}
                      className={`flex h-9 w-7 shrink-0 items-center justify-center rounded-lg text-[13px] font-semibold transition active:scale-90 ${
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
                        className="pointer-events-none absolute left-0 h-[3px] rounded-full bg-emerald-500 transition-[width] duration-100"
                        style={{ width: `${pct}%` }}
                      />
                      {/* Tick marks */}
                      <div className="pointer-events-none absolute inset-x-0 flex items-center justify-between">
                        {stops.map((stop) => {
                          const isCenter = Math.abs(stop - TEXT_SCALE_BASELINE) < 0.001;
                          const passed = stop <= draftFontScale + 0.001;
                          return (
                            <span
                              key={stop}
                              className={`w-[2px] rounded-full transition-colors ${
                                isCenter ? "h-3.5" : "h-2"
                              } ${
                                passed
                                  ? "bg-emerald-500"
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
                        value={draftFontScale}
                        onChange={(e) => onChangeDraftFontScale(parseFloat(e.target.value))}
                        aria-label={mm ? "စာလုံးအရွယ်အစား ချိန်ညှိရန်" : "Text size slider"}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => onChangeDraftFontScale(stepFontScale(draftFontScale, 1))}
                      aria-label={mm ? "စာလုံးကြီး" : "Increase text size"}
                      className={`flex h-9 w-7 shrink-0 items-center justify-center rounded-lg text-[21px] font-semibold leading-none transition active:scale-90 ${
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
                    ? "ပြောင်းလဲမှုများကို အတည်ပြုရန် အောက်က သိမ်းဆည်းမည် (Save) ကို နှိပ်ပါ။ 100% က ပုံမှန် အရွယ်ဖြစ်သည်။"
                    : "Tap Save below to apply language, theme, and text size changes. 100% is the default size."}
                </p>
              </div>
            );
          })()}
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
                      ? "အမြန်ဆုံး ဖတ်ရှုမည် — ကြည်လင်သော ပုံများအတွက် သင့်တော်သည်"
                      : "Fastest scanning for crisp, clear screenshots",
                  },
                  {
                    id: "balanced" as const,
                    label: scanLabels.balanced,
                    desc: mm
                      ? "အမြန်နှုန်းနှင့် တိကျမှု မျှတသည် (အကြံပြု)"
                      : "Balanced speed and accuracy (recommended)",
                  },
                  {
                    id: "accurate" as const,
                    label: scanLabels.accurate,
                    desc: mm
                      ? "စာလုံးသေး/မှုန်သော ပုံများအတွက် ပိုမိုတိကျစွာ ဖတ်မည်"
                      : "Higher accuracy for dense or blurry sheets",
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
                      <Check className="w-5 h-5 shrink-0 text-emerald-500" />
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
                      ? "Local Baseline နှင့် 555mix (၃၀ စက္ကန့်တစ်ခါ စစ်သည်)"
                      : "Local Baseline & 555mix (checks every 30s)"}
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
                    <p className={`text-sm font-medium ${titleText}`}>{item.label}</p>
                    <p className={`text-[11px] ${mutedText}`}>{item.sub}</p>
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
                      ? mm
                        ? "ဒီ browser မှာ push မရပါ (HTTPS လိုအပ်သည်)"
                        : "Push is unavailable in this browser (HTTPS required)"
                      : pushPermission === "denied"
                        ? mm
                          ? "Browser မှာ ခွင့်ပြုချက် ပိတ်ထားသည် — Settings မှာ ပြန်ဖွင့်ပါ"
                          : "Notifications are blocked — allow them in browser settings"
                        : mm
                          ? "ဖုန်း/ကွန်ပျူတာ ပိတ်ထားလည်း ပွဲစ/ဂိုး/ပြီးဆုံး အသိပေးမည်"
                          : "Kick-off, goal and full-time alerts arrive with the app closed"}
                  </p>
                </div>
                <IosSwitch
                  checked={pushPrefs.enabled}
                  isLight={isLight}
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
                  <p className={`text-sm font-medium ${titleText}`}>
                    {mm ? "စမ်းသပ် push ပို့" : "Send a test push"}
                  </p>
                  <p className={`text-[11px] leading-snug ${mutedText}`}>
                    {pushMessage ??
                      (mm
                        ? "ဖုန်းပေါ် notification တက်လား စမ်းကြည့်"
                        : "Checks that this device really receives one")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onSendTestPush}
                  disabled={pushBusy}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                    isLight
                      ? "bg-slate-900 text-white hover:bg-slate-700"
                      : "bg-slate-100 text-slate-900 hover:bg-white"
                  }`}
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
                      isLight ? "hover:bg-slate-50" : "hover:bg-slate-800/40"
                    }`}
                  >
                    <span className={`text-sm font-medium ${titleText}`}>{opt.label}</span>
                    {selected && (
                      <Check className="w-5 h-5 shrink-0 text-emerald-500" />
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
              <p className={`text-[11px] font-semibold uppercase tracking-wider ${mutedText}`}>
                {mm ? "အသံ ဖွင့်/ပိတ်" : "Sound Output"}
              </p>
              {dirty.sound && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-500">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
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
                    <p className={`text-sm font-semibold ${titleText}`}>
                      {mm ? "အသိပေးချက် အသံ" : "Alert Sound"}
                    </p>
                    <p className={`text-xs ${mutedText}`}>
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
                      isLight ? "hover:bg-slate-50" : "hover:bg-slate-800/40"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-medium ${titleText}`}>
                        {mm ? opt.labelMm : opt.labelEn}
                      </p>
                      <p className={`text-[11px] truncate ${mutedText}`}>
                        {mm ? opt.descMm : opt.descEn}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        aria-hidden="true"
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-full border ${
                          active
                            ? isLight
                              ? "border-emerald-200 bg-emerald-50 text-emerald-600"
                              : "border-emerald-500/30 bg-emerald-500/15 text-emerald-400"
                            : isLight
                            ? "border-slate-200 bg-slate-50 text-slate-400"
                            : "border-slate-700 bg-slate-800 text-slate-500"
                        }`}
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </span>
                      {active && (
                        <Check className="w-5 h-5 text-emerald-500" />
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
    return (
      <div className="space-y-4">
        <div className={`rounded-2xl border p-4 sm:p-5 ${surfaceCard}`}>
          <div className="grid grid-cols-2 gap-3 text-center">
            <div
              className={`rounded-xl border py-3 ${
                isLight ? "bg-slate-50 border-slate-200/70" : "bg-slate-950/60 border-slate-800"
              }`}
            >
              <p className={`text-2xl font-bold tabular-nums ${titleText}`}>
                {unreadNoticesCount}
              </p>
              <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                {mm ? "မဖတ်ရသေး" : "Unread"}
              </p>
            </div>
            <div
              className={`rounded-xl border py-3 ${
                isLight ? "bg-slate-50 border-slate-200/70" : "bg-slate-950/60 border-slate-800"
              }`}
            >
              <p className={`text-2xl font-bold tabular-nums ${titleText}`}>
                {totalNoticesCount}
              </p>
              <p className={`text-[11px] mt-0.5 ${mutedText}`}>
                {mm ? "စုစုပေါင်း" : "Total"}
              </p>
            </div>
          </div>
        </div>

        <div className={`rounded-2xl border overflow-hidden divide-y ${surfaceCard} ${dividerClass}`}>
          <button
            type="button"
            disabled={unreadNoticesCount === 0}
            onClick={onMarkAllRead}
            className={`flex min-h-[50px] w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium transition disabled:opacity-40 disabled:cursor-not-allowed ${
              isLight ? "text-slate-800 hover:bg-slate-50" : "text-slate-100 hover:bg-slate-800/40"
            }`}
          >
            <CheckCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{mm ? "အားလုံး ဖတ်ပြီးဟု မှတ်မည်" : "Mark all as read"}</span>
          </button>

          {confirmClear ? (
            <div className="flex items-center justify-between gap-2 px-4 py-3">
              <span className={`text-xs font-medium ${mutedText}`}>
                {mm ? "မှတ်တမ်းအားလုံး ဖျက်မှာသေချာပါသလား?" : "Delete all notices?"}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className={`h-9 rounded-lg border px-3 text-xs font-semibold transition ${
                    isLight
                      ? "border-slate-200 text-slate-700 hover:bg-slate-100"
                      : "border-slate-700 text-slate-200 hover:bg-slate-800"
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
                  className="h-9 rounded-lg bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700 transition"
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
              className={`flex min-h-[50px] w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium text-bad transition disabled:opacity-40 disabled:cursor-not-allowed ${
                isLight ? "hover:bg-red-50" : "hover:bg-red-500/10"
              }`}
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>{mm ? "အသိပေးချက် မှတ်တမ်းအားလုံး ဖျက်မည်" : "Clear all notices"}</span>
            </button>
          )}
        </div>
        <p className={`px-1.5 text-[11px] ${mutedText}`}>
          {mm
            ? "ဤလုပ်ဆောင်ချက်များသည် ချက်ချင်း သက်ရောက်ပါသည် (Save နှိပ်ရန်မလိုပါ)။"
            : "These actions apply immediately without needing to press Save."}
        </p>
      </div>
    );
  };

  // Profile header card used on mobile/tablet root list
  const renderMobileAccountCard = () => (
    <button
      type="button"
      onClick={() => onSelectSection("account")}
      className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left shadow-xs transition active:scale-[0.99] ${surfaceCard} ${
        isLight ? "hover:bg-slate-50" : "hover:bg-slate-900"
      }`}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <span className="relative h-12 w-12 shrink-0">
          <span
            className={`flex h-12 w-12 items-center justify-center rounded-full overflow-hidden border text-base font-bold ${
              googleAuthUser
                ? "border-emerald-500/40 bg-emerald-500/10 text-good"
                : isLight
                ? "border-slate-200 bg-slate-100 text-slate-500"
                : "border-slate-700 bg-slate-800 text-slate-300"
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
              className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 bg-emerald-500 ${
                isLight ? "border-white" : "border-slate-900"
              }`}
            />
          )}
        </span>
        <div className="min-w-0">
          <p className={`text-[15px] font-bold truncate ${titleText}`}>
            {googleAuthUser
              ? googleAuthUser.displayName ||
                googleAuthUser.email?.split("@")[0] ||
                "Google Account"
              : mm
              ? "အကောင့်ဝင်ရန်"
              : "Sign in"}
          </p>
          <p className={`text-xs truncate ${mutedText}`}>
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
          <div className="mx-auto max-w-xl rounded-2xl border border-emerald-500/30 bg-emerald-500/15 backdrop-blur-md px-4 py-2.5 text-center text-xs sm:text-sm font-semibold text-emerald-500 shadow-lg pointer-events-auto">
            ✓ {settingsSavedMsg}
          </div>
        </div>
      );
    }

    return (
      <div className="sticky bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:bottom-4 z-10">
        <div
          className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-2xl border px-3.5 py-3 shadow-xl backdrop-blur-xl ${
            isLight
              ? "bg-white/95 border-amber-300/90 text-slate-900"
              : "bg-slate-900/95 border-amber-500/40 text-slate-100"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500" />
            <p className="text-xs sm:text-sm font-semibold truncate">
              {mm
                ? `မသိမ်းရသေးသော ပြင်ဆင်မှု ${dirtySectionsCount} ခုရှိသည်`
                : `${dirtySectionsCount} unsaved change${dirtySectionsCount === 1 ? "" : "s"}`}
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onDiscardAll}
              className={`h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold border transition ${
                isLight
                  ? "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                  : "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700"
              }`}
            >
              {mm ? "ပယ်ဖျက်" : "Cancel"}
            </button>
            <button
              type="button"
              onClick={onSaveAll}
              className="inline-flex h-10 items-center justify-center gap-1.5 px-5 rounded-xl text-xs sm:text-sm font-bold bg-emerald-600 text-white hover:bg-emerald-500 shadow-sm transition active:scale-[0.98]"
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
                        className={`flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition active:opacity-80 ${
                          isLight ? "hover:bg-slate-50" : "hover:bg-slate-800/40"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <IconBadge isLight={isLight}>{meta.icon}</IconBadge>
                          <div className="min-w-0 flex-1">
                            <p className={`text-[14px] font-semibold truncate ${titleText}`}>
                              {meta.title}
                            </p>
                            <p className={`text-xs truncate ${mutedText}`}>{meta.subtitle}</p>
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
            {/* Sticky iOS Back Header */}
            <div
              className={`sticky top-0 z-10 -mx-1 flex items-center justify-between gap-2 rounded-xl border px-2 py-1.5 backdrop-blur-md ${
                isLight
                  ? "bg-white/90 border-slate-200/80"
                  : "bg-slate-900/90 border-slate-800"
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectSection(null)}
                className="inline-flex h-10 shrink-0 items-center gap-0.5 rounded-lg px-2 text-sm font-semibold text-emerald-500 transition hover:bg-emerald-500/10"
              >
                <ChevronLeft className="w-5 h-5 -ml-1" />
                <span>{mm ? "ဆက်တင်" : "Settings"}</span>
              </button>
              <span className={`text-sm font-bold truncate ${titleText}`}>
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
            className={`flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
              desktopSection === "account"
                ? isLight
                  ? "bg-emerald-50/70 border-emerald-300"
                  : "bg-emerald-500/10 border-emerald-500/40"
                : `${surfaceCard} ${isLight ? "hover:bg-slate-50" : "hover:bg-slate-800/40"}`
            }`}
          >
            <span className="relative h-10 w-10 shrink-0">
              <span
                className={`flex h-10 w-10 items-center justify-center rounded-full overflow-hidden border text-sm font-bold ${
                  googleAuthUser
                    ? "border-emerald-500/40 bg-emerald-500/10 text-good"
                    : isLight
                    ? "border-slate-200 bg-slate-100 text-slate-500"
                    : "border-slate-700 bg-slate-800 text-slate-300"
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
                  className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 bg-emerald-500 ${
                    isLight ? "border-white" : "border-slate-900"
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
                      className={`flex w-full items-center justify-between gap-2.5 px-3 py-2.5 text-left transition ${
                        selected
                          ? isLight
                            ? "bg-emerald-50/80 text-emerald-900"
                            : "bg-emerald-500/12 text-white"
                          : isLight
                          ? "hover:bg-slate-50"
                          : "hover:bg-slate-800/40"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <IconBadge isLight={isLight}>{meta.icon}</IconBadge>
                        <div className="min-w-0 flex-1">
                          <p className={`text-[13px] font-semibold truncate ${titleText}`}>
                            {meta.title}
                          </p>
                          <p className={`text-[11px] truncate ${mutedText}`}>{meta.subtitle}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {meta.dirty && <DirtyDot title={unsavedLabel} />}
                        {selected && (
                          <ChevronRight className="w-4 h-4 text-emerald-500" />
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
