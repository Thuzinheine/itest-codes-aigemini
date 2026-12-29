import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  BellRing,
  Braces,
  CheckCheck,
  CircleAlert,
  CircleCheck,
  Flag,
  Goal,
  Info,
  LoaderCircle,
  MessageSquareText,
  MonitorSmartphone,
  Plus,
  RotateCcw,
  Save,
  Smile,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import {
  getDefaultAlertTemplates,
  normalizeAlertTemplates,
  renderAlertTemplate,
  type AlertTemplateField,
  type AlertTemplates,
} from "../../lib/alertTemplates";
import {
  MAX_CUSTOM_EMOJIS,
  addCustomEmoji,
  loadCustomEmojis,
  removeCustomEmoji,
  saveCustomEmojis,
} from "../lib/customEmojiPalette";

interface AlertTemplateEditorProps {
  isLight: boolean;
  language: "mm" | "en";
  value: AlertTemplates;
  onSave: (next: AlertTemplates) => Promise<boolean | void> | void;
  senderName: string;
  onSenderNameChange: (next: string) => void;
  showSenderName: boolean;
  onShowSenderNameChange: (next: boolean) => void;
}

type EventKey = "kickoff" | "score" | "finished" | "odds";
type PreviewSurface = "toast" | "desktop" | "push";
type IconType = React.ComponentType<{ className?: string }>;

const TITLE_MAX = 120;
const BODY_MAX = 180;

const EMOJI_PALETTE = [
  "⚽",
  "🥅",
  "🔥",
  "🏆",
  "🏁",
  "📊",
  "📣",
  "⚠️",
  "🚨",
  "⏰",
  "💰",
  "🎯",
  "✅",
  "📌",
  "🎉",
  "💎",
  "⚡",
  "📈",
  "📉",
  "🥇",
];

const TOKEN_HINTS: Record<string, { mm: string; en: string }> = {
  "{home}": { mm: "အိမ်ကွင်းအသင်း", en: "Home team" },
  "{away}": { mm: "အဝေးကွင်းအသင်း", en: "Away team" },
  "{league}": { mm: "လိဂ်", en: "League" },
  "{score}": { mm: "ဂိုးရလဒ်", en: "Score" },
  "{from}": { mm: "မတိုင်မီတန်ဖိုး", en: "Previous value" },
  "{to}": { mm: "နောက်တန်ဖိုး", en: "New value" },
  "{minute}": { mm: "ပွဲချိန် မိနစ်", en: "Match minute" },
  "{kind}": { mm: "ကြေးအမျိုးအစား", en: "Odds market kind" },
};

interface EventConfig {
  id: EventKey;
  shortMm: string;
  shortEn: string;
  labelMm: string;
  labelEn: string;
  descMm: string;
  descEn: string;
  icon: IconType;
  accent: string;
  chip: string;
  rail: string;
  titleKey: AlertTemplateField;
  bodyKey: AlertTemplateField;
  tokens: string[];
  sampleVars: Record<string, string>;
}

const EVENT_CONFIG: EventConfig[] = [
  {
    id: "kickoff",
    shortMm: "ပွဲစ",
    shortEn: "Kick-off",
    labelMm: "ပွဲစ (Kick-off)",
    labelEn: "Kick-off",
    descMm: "ပွဲစတင်ချိန် အလိုအလျောက် ပို့မည့်စာသား",
    descEn: "Sent automatically when a tracked match kicks off",
    icon: Flag,
    accent: "text-info",
    chip: "bg-info/12 text-info",
    rail: "bg-info",
    titleKey: "kickoffTitle",
    bodyKey: "kickoffBody",
    tokens: ["{home}", "{away}", "{league}", "{score}", "{minute}"],
    sampleVars: {
      home: "Arsenal",
      away: "Chelsea",
      league: "EPL",
      score: "0 - 0",
      minute: "1'",
    },
  },
  {
    id: "score",
    shortMm: "ဂိုး",
    shortEn: "Goal",
    labelMm: "ဂိုး (Goal)",
    labelEn: "Goal",
    descMm: "ဂိုးသွင်းချိန် အလိုအလျောက် ပို့မည့်စာသား",
    descEn: "Sent automatically when the score changes",
    icon: Goal,
    accent: "text-good",
    chip: "bg-good/12 text-good",
    rail: "bg-good",
    titleKey: "scoreTitle",
    bodyKey: "scoreBody",
    tokens: ["{home}", "{away}", "{league}", "{from}", "{to}", "{minute}"],
    sampleVars: {
      home: "Arsenal",
      away: "Chelsea",
      league: "EPL",
      from: "1 - 0",
      to: "[2] - 0",
      score: "[2] - 0",
      minute: "67'",
    },
  },
  {
    id: "finished",
    shortMm: "ပွဲပြီး",
    shortEn: "Full-time",
    labelMm: "ပွဲပြီး (Full-time)",
    labelEn: "Full-time",
    descMm: "ပွဲပြီးဆုံးချိန် အလိုအလျောက် ပို့မည့်စာသား",
    descEn: "Sent automatically at full-time",
    icon: CheckCheck,
    accent: "text-info",
    chip: "bg-info/12 text-info",
    rail: "bg-info",
    titleKey: "finishedTitle",
    bodyKey: "finishedBody",
    tokens: ["{home}", "{away}", "{league}", "{score}"],
    sampleVars: {
      home: "Arsenal",
      away: "Chelsea",
      league: "EPL",
      score: "2 - 1",
      minute: "FT",
    },
  },
  {
    id: "odds",
    shortMm: "ကြေးပြောင်း",
    shortEn: "Odds move",
    labelMm: "ကြေးပြောင်း (Odds move)",
    labelEn: "Odds move",
    descMm: "555mix ကြေးပြောင်းချိန် ပေါ်မည့်စာသား",
    descEn: "Shown when 555mix odds shift",
    icon: TrendingUp,
    accent: "text-warn",
    chip: "bg-warn/12 text-warn",
    rail: "bg-warn",
    titleKey: "oddsTitle",
    bodyKey: "oddsBody",
    tokens: ["{kind}", "{home}", "{away}", "{league}", "{from}", "{to}"],
    sampleVars: {
      kind: "Body",
      home: "Arsenal",
      away: "Chelsea",
      league: "EPL",
      from: "0.5",
      to: "0.75",
      minute: "67'",
    },
  },
];

const SURFACE_TABS: Array<{ id: PreviewSurface; label: string; icon: IconType }> = [
  { id: "toast", label: "Toast", icon: Bell },
  { id: "desktop", label: "Desktop", icon: MonitorSmartphone },
  { id: "push", label: "Push", icon: BellRing },
];

export function AlertTemplateEditor({
  isLight,
  language,
  value,
  onSave,
  senderName,
  onSenderNameChange,
  showSenderName,
  onShowSenderNameChange,
}: AlertTemplateEditorProps) {
  const mm = language === "mm";
  const defaults = useMemo(() => getDefaultAlertTemplates(language), [language]);

  const [draft, setDraft] = useState<AlertTemplates>(value);
  const [selectedId, setSelectedId] = useState<EventKey>("score");
  const [activeField, setActiveField] = useState<AlertTemplateField>("scoreTitle");
  const [previewSurface, setPreviewSurface] = useState<PreviewSurface>("toast");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // User-added emojis, mirrored to localStorage so they survive reloads.
  const [customEmojis, setCustomEmojis] = useState<string[]>(() => loadCustomEmojis());
  const [addingEmoji, setAddingEmoji] = useState(false);
  const [customEmojiDraft, setCustomEmojiDraft] = useState("");
  const [customEmojiError, setCustomEmojiError] = useState<string | null>(null);
  const customEmojiInputRef = useRef<HTMLInputElement>(null);

  const fieldRefs = useRef<Partial<Record<AlertTemplateField, HTMLInputElement | null>>>({});

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const cardClass = "liquid-glass-card border-0";
  const dividerClass = isLight ? "border-black/[0.06]" : "border-white/[0.07]";
  const titleText = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const bodyText = isLight ? "text-[#48484a]" : "text-[#c7c7cc]";
  const mutedText = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const inputClass = isLight
    ? "bg-black/[0.045] border border-transparent text-[#111113] placeholder:text-[#6e6e73] focus:border-black/[0.14] focus:bg-white"
    : "bg-white/[0.07] border border-transparent text-[#f5f5f7] placeholder:text-[#8e8e93] focus:border-white/[0.2] focus:bg-white/[0.1]";
  const segmentTrack = isLight ? "bg-black/[0.05]" : "bg-white/[0.07]";
  const segmentActive = "liquid-active-item";
  const segmentIdle = isLight
    ? "text-[#48484a] hover:text-[#111113]"
    : "text-[#c7c7cc] hover:text-white";
  const subtlePanel = isLight
    ? "border-transparent bg-black/[0.03]"
    : "border-transparent bg-white/[0.04]";
  const neutralChip = isLight
    ? "border-transparent bg-black/[0.05] text-[#48484a]"
    : "border-transparent bg-white/[0.08] text-[#c7c7cc]";
  const tokenChip = isLight
    ? "border-transparent bg-white/90 text-[#111113] hover:bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
    : "border-transparent bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.14]";
  const ghostButton = isLight
    ? "border-transparent bg-black/[0.05] text-[#1c1c1e] hover:bg-black/[0.09]"
    : "border-transparent bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.14]";
  const chipWarn = isLight
    ? "border-transparent bg-amber-500/[0.12] text-[#9a5200]"
    : "border-transparent bg-amber-500/[0.16] text-warn";
  const chipOk = isLight
    ? "border-transparent bg-emerald-500/[0.12] text-[#10B981]"
    : "border-transparent bg-emerald-500/[0.16] text-good";
  const emojiTile = isLight
    ? "border-transparent bg-white/90 hover:bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
    : "border-transparent bg-white/[0.07] hover:bg-white/[0.14]";

  const hasChanges = JSON.stringify(draft) !== JSON.stringify(value);

  const eventIsCustom = (cfg: EventConfig): boolean =>
    draft[cfg.titleKey] !== defaults[cfg.titleKey] ||
    draft[cfg.bodyKey] !== defaults[cfg.bodyKey];

  const customizedCount = EVENT_CONFIG.reduce(
    (total, cfg) => total + (eventIsCustom(cfg) ? 1 : 0),
    0
  );
  const atDefaults = customizedCount === 0;

  const cfg = EVENT_CONFIG.find((item) => item.id === selectedId) ?? EVENT_CONFIG[0];
  const EventIcon = cfg.icon;
  const singleFieldActive = activeField === cfg.titleKey || activeField === cfg.bodyKey;
  const targetField: AlertTemplateField = singleFieldActive ? activeField : cfg.titleKey;
  const targetLabel =
    targetField === cfg.titleKey
      ? mm
        ? "ခေါင်းစဉ်ထဲ ထည့်မည်"
        : "Inserts into title"
      : mm
      ? "အောက်စာသားထဲ ထည့်မည်"
      : "Inserts into body";
  const eventCustom = eventIsCustom(cfg);
  const titleBlank = !draft[cfg.titleKey].trim();
  const bodyBlank = !draft[cfg.bodyKey].trim();

  const previewTitle = renderAlertTemplate(draft[cfg.titleKey], cfg.sampleVars);
  const previewBody = renderAlertTemplate(draft[cfg.bodyKey], cfg.sampleVars);

  const counterClass = (len: number, max: number) =>
    len >= max
      ? "text-bad"
      : len >= max - Math.max(10, Math.ceil(max * 0.1))
      ? "text-warn"
      : mutedText;

  const insertAtCaret = (field: AlertTemplateField, text: string) => {
    const maxLen = field.endsWith("Title") ? TITLE_MAX : BODY_MAX;
    const current = draft[field] || "";
    const el = fieldRefs.current[field];
    const start =
      el && typeof el.selectionStart === "number"
        ? Math.min(el.selectionStart, current.length)
        : current.length;
    const end =
      el && typeof el.selectionEnd === "number"
        ? Math.min(el.selectionEnd, current.length)
        : current.length;
    const before = current.slice(0, start);
    const after = current.slice(end);
    const needsSpace =
      before.length > 0 && !/\s$/.test(before) && !/^[\s.,!?;:)]/.test(after);
    const piece = `${needsSpace ? " " : ""}${text}`;
    const next = (before + piece + after).slice(0, maxLen);
    setDraft((prev) => ({ ...prev, [field]: next }));
    setActiveField(field);
    setSavedMsg(null);
    const pos = Math.min(before.length + piece.length, next.length);
    requestAnimationFrame(() => {
      const input = fieldRefs.current[field];
      input?.focus();
      try {
        input?.setSelectionRange(pos, pos);
      } catch {
        /* ignore */
      }
    });
  };

  const updateField = (field: AlertTemplateField, next: string) => {
    setDraft((prev) => ({ ...prev, [field]: next }));
    setSavedMsg(null);
  };

  const resetEvent = (target: EventConfig) => {
    setDraft((prev) => ({
      ...prev,
      [target.titleKey]: defaults[target.titleKey],
      [target.bodyKey]: defaults[target.bodyKey],
    }));
    setSavedMsg(null);
  };

  const resetAll = () => {
    setDraft({ ...defaults });
    setSavedMsg(null);
  };

  const closeEmojiForm = () => {
    setAddingEmoji(false);
    setCustomEmojiDraft("");
    setCustomEmojiError(null);
  };

  const openEmojiForm = () => {
    setAddingEmoji(true);
    setCustomEmojiError(null);
    requestAnimationFrame(() => customEmojiInputRef.current?.focus());
  };

  const handleAddCustomEmoji = () => {
    const result = addCustomEmoji(customEmojis, customEmojiDraft, EMOJI_PALETTE);
    if (!result.ok) {
      setCustomEmojiError(
        result.reason === "invalid"
          ? mm
            ? "Emoji တစ်ခု သို့မဟုတ် အနည်းငယ် (ဥပမာ 😀) သာ ရိုက်ထည့်ပါ။"
            : "Enter only an emoji, e.g. 😀."
          : result.reason === "duplicate"
          ? mm
            ? "ဒီ Emoji က ရှိပြီးသားပါ။"
            : "That emoji is already in the palette."
          : mm
          ? `အများဆုံး ${MAX_CUSTOM_EMOJIS} ခုသာ ထည့်နိုင်ပါသည်။`
          : `You can add up to ${MAX_CUSTOM_EMOJIS} custom emojis.`
      );
      return;
    }
    setCustomEmojis(result.list);
    saveCustomEmojis(result.list);
    closeEmojiForm();
  };

  const handleRemoveCustomEmoji = (emoji: string) => {
    const next = removeCustomEmoji(customEmojis, emoji);
    setCustomEmojis(next);
    saveCustomEmojis(next);
    setCustomEmojiError(null);
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedMsg(null);
    const cleaned = normalizeAlertTemplates(draft, defaults);
    try {
      const synced = await onSave(cleaned);
      setDraft(cleaned);
      if (synced === true) {
        setSavedMsg({
          kind: "ok",
          text: mm
            ? "သိမ်းဆည်းပြီး Server သို့ sync လုပ်ပြီးပါပြီ။"
            : "Saved and synced.",
        });
      } else {
        setSavedMsg({
          kind: "ok",
          text: mm
            ? "ဒီ device မှာ သိမ်းဆည်းပြီးပါပြီ။"
            : "Saved on this device.",
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setSavedMsg({
        kind: "err",
        text: mm ? `မသိမ်းနိုင်ပါ (${msg})` : `Could not save (${msg})`,
      });
    } finally {
      setSaving(false);
    }
  };

  const previewPanel = (
    <div className={`rounded-2xl border p-4 ${subtlePanel}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className={`text-xs font-semibold ${mutedText}`}>
          {mm ? "အသုံးပြုသူမြင်ရမည့်ပုံစံ" : "Live preview"}
        </p>
        <div className={`inline-flex items-center gap-0.5 rounded-xl p-1 ${segmentTrack}`}>
          {SURFACE_TABS.map((surface) => {
            const SurfaceIcon = surface.icon;
            const active = previewSurface === surface.id;
            return (
              <button
                key={surface.id}
                type="button"
                aria-pressed={active}
                onClick={() => setPreviewSurface(surface.id)}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
                  active ? segmentActive : segmentIdle
                }`}
              >
                <SurfaceIcon className="h-3 w-3" />
                {surface.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mb-3">
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <label htmlFor="notice-sender-name" className={`text-[12px] font-medium leading-[1.45] ${mutedText}`}>
            {mm ? "ပို့သူအမည် (From)" : "Sender name (From)"}
          </label>
          <div className="flex items-center gap-2.5">
            {showSenderName ? (
              <span className={`font-mono text-[11.5px] tabular-nums ${mutedText}`}>{senderName.length}/60</span>
            ) : (
              <span className={`text-[11.5px] font-medium ${mutedText}`}>{mm ? "ပိတ်ထား" : "Off"}</span>
            )}
            <button
              type="button"
              role="switch"
              aria-checked={showSenderName}
              aria-label={mm ? "From ပြမည်" : "Show sender name"}
              onClick={() => onShowSenderNameChange(!showSenderName)}
              className={`liquid-switch focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${showSenderName ? (isLight ? "bg-[#10B981]" : "bg-[#10B981]") : isLight ? "bg-black/[0.16]" : "bg-white/[0.2]"}`}
            >
              <span className="liquid-switch-thumb" />
            </button>
          </div>
        </div>
        {showSenderName ? (
          <>
            <input
              id="notice-sender-name"
              type="text"
              maxLength={60}
              value={senderName}
              onChange={(e) => onSenderNameChange(e.target.value.slice(0, 60))}
              placeholder="Football Odds Matcher"
              className={`w-full rounded-2xl px-4 py-2.5 text-[13.5px] leading-[1.5] outline-none transition focus-visible:ring-2 focus-visible:ring-focus/40 ${inputClass}`}
            />
            <p className={`mt-1.5 text-[11.5px] leading-[1.6] ${mutedText}`}>
              {mm
                ? "Notice ပို့ရန် preview နှင့် Push payload တွင် သုံးပါသည်။ Native Browser/OS notification တွင်တော့ App အမည်ကို Browser က အလိုအလျောက် ပြတတ်သည်။"
                : "Used in broadcast preview and push payload. Native browser/OS headers always show the installed app/site name."}
            </p>
          </>
        ) : (
          <p className={`text-[11.5px] leading-[1.6] ${mutedText}`}>
            {mm
              ? "From ပို့သူအမည်ကို Preview နှင့် Push payload ထဲမှ ဖျောက်ထားပါသည် (toggle ပိတ်ထားသည်)။"
              : "Custom sender name is omitted from preview and push payload (toggle off)."}
          </p>
        )}
      </div>

      {previewSurface === "toast" && (
        <div
          className={`relative overflow-hidden rounded-2xl border p-3.5 shadow-xs ${
            isLight ? "border-slate-200 bg-white" : "border-slate-800 bg-slate-900"
          }`}
        >
          <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${cfg.rail}`} />
          <div className="flex items-start gap-3 pl-1.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${cfg.chip}`}
            >
              <EventIcon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-xs font-semibold uppercase tracking-wide ${cfg.accent}`}
                >
                  {mm ? "အသိပေးချက်" : "Alert"}
                </span>
                <span className={`text-xs ${mutedText}`}>{mm ? "ယခု" : "now"}</span>
              </div>
              <p
                className={`mt-0.5 text-[13px] font-semibold leading-snug break-words ${
                  previewTitle ? titleText : mutedText
                }`}
              >
                {previewTitle || (mm ? "ခေါင်းစဉ် မရှိပါ" : "No title")}
              </p>
              <p
                className={`mt-1 text-xs leading-relaxed break-words ${
                  previewBody ? bodyText : mutedText
                }`}
              >
                {previewBody || (mm ? "အောက်စာသား မရှိပါ" : "No message")}
              </p>
            </div>
          </div>
        </div>
      )}

      {previewSurface === "desktop" && (
        <div
          className={`rounded-xl border p-3.5 shadow-sm ${
            isLight ? "border-slate-200 bg-white" : "border-slate-700 bg-slate-800"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-fill text-on-fill">
                <EventIcon className="h-3 w-3" />
              </span>
              <span className={`truncate text-xs font-semibold ${mutedText}`}>
                {showSenderName
                  ? (mm
                    ? `${senderName || "Football Odds Matcher"} · Desktop အသိပေးချက်`
                    : `${senderName || "Football Odds Matcher"} · Desktop notification`)
                  : (mm ? "Desktop အသိပေးချက်" : "Desktop notification")}
              </span>
            </div>
            <span className={`shrink-0 text-xs ${mutedText}`}>{mm ? "ယခု" : "now"}</span>
          </div>
          <p
            className={`mt-2 text-[13px] font-semibold leading-snug break-words ${
              previewTitle ? titleText : mutedText
            }`}
          >
            {previewTitle || (mm ? "ခေါင်းစဉ် မရှိပါ" : "No title")}
          </p>
          <p
            className={`mt-1 text-xs leading-relaxed break-words ${
              previewBody ? bodyText : mutedText
            }`}
          >
            {previewBody || (mm ? "အောက်စာသား မရှိပါ" : "No message")}
          </p>
        </div>
      )}

      {previewSurface === "push" && (
        <div
          className={`mx-auto w-full max-w-[250px] rounded-[28px] border p-2 shadow-md ${
            isLight ? "border-slate-300 bg-slate-900" : "border-slate-700 bg-slate-950"
          }`}
        >
          <div className="rounded-[20px] bg-gradient-to-b from-slate-600 via-slate-800 to-slate-900 px-2.5 pb-3 pt-2">
            <div className="flex flex-col items-center text-white">
              <span className="text-xs font-medium text-white/70">
                {mm ? "သောကြာ ၊ ဒီဇင်ဘာ ၂၇" : "Friday, December 27"}
              </span>
              <span className="text-2xl font-bold leading-tight tracking-tight">09:41</span>
            </div>
            <div className="mt-2 rounded-2xl bg-white/95 p-2.5 text-slate-900 shadow-lg">
              <div className="flex items-center gap-1.5">
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-md bg-slate-900 text-white">
                  <EventIcon className="h-2.5 w-2.5" />
                </span>
                {showSenderName && (
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {senderName || "Football Odds Matcher"}
                  </span>
                )}
                <span className="ml-auto text-xs text-slate-400">
                  {mm ? "ယခု" : "now"}
                </span>
              </div>
              <p
                className={`mt-1 text-[13px] font-semibold leading-snug break-words ${
                  previewTitle ? "text-slate-900" : "text-slate-400"
                }`}
              >
                {previewTitle || (mm ? "ခေါင်းစဉ် မရှိပါ" : "No title")}
              </p>
              <p
                className={`mt-0.5 text-xs leading-snug break-words ${
                  previewBody ? "text-slate-600" : "text-slate-400"
                }`}
              >
                {previewBody || (mm ? "အောက်စာသား မရှိပါ" : "No message")}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className={`mt-3 border-t pt-3 ${dividerClass}`}>
        <p className={`text-xs font-semibold ${mutedText}`}>
          {mm ? "နမူနာတွင် ထည့်သွင်းထားသော အချက်အလက်" : "Sample values used in this preview"}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {cfg.tokens.map((token) => {
            const key = token.slice(1, -1);
            const sample = cfg.sampleVars[key];
            return (
              <span
                key={token}
                className={`inline-flex items-center gap-1 rounded-lg border px-1.5 py-0.5 text-xs ${neutralChip}`}
              >
                <code className="font-mono opacity-70">{token}</code>
                <span aria-hidden="true">→</span>
                <span className="font-semibold">{sample || "—"}</span>
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Event selector */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {EVENT_CONFIG.map((item) => {
          const ItemIcon = item.icon;
          const selected = item.id === selectedId;
          const custom = eventIsCustom(item);
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                setSelectedId(item.id);
                setSavedMsg(null);
              }}
              className={`liquid-glass-card group flex items-center gap-2.5 rounded-2xl p-3 text-left transition-all duration-150 hover:scale-[1.01] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
                selected
                  ? isLight
                    ? "ring-[1.5px] ring-black/20"
                    : "ring-[1.5px] ring-white/25"
                  : ""
              }`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
                  selected
                    ? item.chip
                    : isLight
                    ? "bg-black/[0.045] text-[#6e6e73] group-hover:text-[#111113]"
                    : "bg-white/[0.06] text-[#8e8e93] group-hover:text-[#f5f5f7]"
                }`}
              >
                <ItemIcon className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={`block truncate text-[13px] font-semibold ${
                    selected ? titleText : isLight ? "text-slate-700" : "text-slate-200"
                  }`}
                >
                  {mm ? item.shortMm : item.shortEn}
                </span>
                <span
                  className={`mt-0.5 flex items-center gap-1 text-xs font-medium ${
                    selected ? (isLight ? "text-slate-600" : "text-slate-300") : mutedText
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      custom
                        ? "bg-amber-500"
                        : selected
                        ? isLight
                          ? "bg-slate-500"
                          : "bg-slate-300"
                        : isLight
                        ? "bg-slate-300"
                        : "bg-slate-600"
                    }`}
                  />
                  {custom
                    ? mm
                      ? "ပြင်ထားသည်"
                      : "Customized"
                    : mm
                    ? "မူလအတိုင်း"
                    : "Default"}
                </span>
              </span>
              {selected && (
                <span
                  aria-hidden="true"
                  className={`ml-0.5 h-2 w-2 shrink-0 rounded-full ${
                    isLight ? "bg-slate-700" : "bg-slate-200"
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Selected event editor + preview */}
      <section className={`overflow-hidden rounded-2xl ${cardClass}`}>
        <div
          className={`flex flex-wrap items-start justify-between gap-3 border-b px-5 py-4 sm:px-6 ${dividerClass}`}
        >
          <div className="flex min-w-0 items-start gap-3">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${cfg.chip}`}
            >
              <EventIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className={`text-sm font-semibold tracking-tight ${titleText}`}>
                  {mm ? cfg.labelMm : cfg.labelEn}
                </h3>
                {eventCustom && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${chipWarn}`}
                  >
                    <Sparkles className="h-3 w-3" />
                    {mm ? "စိတ်ကြိုက်ပြင်ထားသည်" : "Customized"}
                  </span>
                )}
              </div>
              <p className={`mt-0.5 text-xs ${mutedText}`}>
                {mm ? cfg.descMm : cfg.descEn}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!eventCustom || saving}
            onClick={() => resetEvent(cfg)}
            title={
              mm ? "ဒီအသိပေးချက်ကို မူလစာသားသို့ ပြန်ထားရန်" : "Reset this alert to default"
            }
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[12px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 disabled:cursor-not-allowed disabled:opacity-40 ${ghostButton}`}
          >
            <RotateCcw className="h-3 w-3" />
            <span>{mm ? "မူလအတိုင်း" : "Reset"}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 items-start gap-6 p-5 sm:p-6 lg:grid-cols-12">
          {/* Left: fields, tokens, emoji */}
          <div className="min-w-0 space-y-4 lg:col-span-7">
            {/* Title */}
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor={`tpl-${cfg.titleKey}`}
                  className={`text-xs font-semibold ${titleText}`}
                >
                  {mm ? "ခေါင်းစဉ်" : "Title"}
                </label>
                <span
                  className={`font-mono text-xs tabular-nums ${counterClass(
                    draft[cfg.titleKey].length,
                    TITLE_MAX
                  )}`}
                >
                  {draft[cfg.titleKey].length}/{TITLE_MAX}
                </span>
              </div>
              <input
                ref={(el) => {
                  fieldRefs.current[cfg.titleKey] = el;
                }}
                id={`tpl-${cfg.titleKey}`}
                type="text"
                maxLength={TITLE_MAX}
                value={draft[cfg.titleKey]}
                onFocus={() => setActiveField(cfg.titleKey)}
                onChange={(e) => updateField(cfg.titleKey, e.target.value)}
                placeholder={defaults[cfg.titleKey]}
                className={`w-full rounded-xl px-3.5 py-2.5 text-[13px] outline-none transition focus-visible:ring-2 focus-visible:ring-focus/40 ${inputClass}`}
              />
              {titleBlank && (
                <p
                  className={`mt-1.5 flex items-start gap-1 text-xs font-medium leading-snug ${
                    isLight ? "text-amber-800" : "text-warn"
                  }`}
                >
                  <CircleAlert className="mt-0.5 h-3 w-3 shrink-0" />
                  <span>
                    {mm
                      ? "လွတ်နေသည် — သိမ်းချိန်တွင် မူလစာသားသို့ အလိုအလျောက် ပြန်ပြောင်းပါမည်။"
                      : "Blank — falls back to the default title when saved."}
                  </span>
                </p>
              )}
            </div>

            {/* Body */}
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor={`tpl-${cfg.bodyKey}`}
                  className={`text-xs font-semibold ${titleText}`}
                >
                  {mm ? "အောက်စာသား" : "Body line"}
                </label>
                <span
                  className={`font-mono text-xs tabular-nums ${counterClass(
                    draft[cfg.bodyKey].length,
                    BODY_MAX
                  )}`}
                >
                  {draft[cfg.bodyKey].length}/{BODY_MAX}
                </span>
              </div>
              <input
                ref={(el) => {
                  fieldRefs.current[cfg.bodyKey] = el;
                }}
                id={`tpl-${cfg.bodyKey}`}
                type="text"
                maxLength={BODY_MAX}
                value={draft[cfg.bodyKey]}
                onFocus={() => setActiveField(cfg.bodyKey)}
                onChange={(e) => updateField(cfg.bodyKey, e.target.value)}
                placeholder={defaults[cfg.bodyKey]}
                className={`w-full rounded-xl px-3.5 py-2.5 text-[13px] outline-none transition focus-visible:ring-2 focus-visible:ring-focus/40 ${inputClass}`}
              />
              {bodyBlank && (
                <p
                  className={`mt-1.5 flex items-start gap-1 text-xs font-medium leading-snug ${
                    isLight ? "text-amber-800" : "text-warn"
                  }`}
                >
                  <CircleAlert className="mt-0.5 h-3 w-3 shrink-0" />
                  <span>
                    {mm
                      ? "လွတ်နေသည် — သိမ်းချိန်တွင် မူလစာသားသို့ အလိုအလျောက် ပြန်ပြောင်းပါမည်။"
                      : "Blank — falls back to the default body when saved."}
                  </span>
                </p>
              )}
            </div>

            {/* Token helper */}
            <div className={`rounded-xl border p-3.5 ${subtlePanel}`}>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${titleText}`}>
                  <Braces className="h-3.5 w-3.5" />
                  {mm ? "Token များ ထည့်ရန်" : "Insert tokens"}
                </span>
                <span className={`text-xs font-medium ${mutedText}`}>{targetLabel}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {cfg.tokens.map((token) => {
                  const hint = TOKEN_HINTS[token];
                  return (
                    <button
                      key={token}
                      type="button"
                      onClick={() => insertAtCaret(targetField, token)}
                      title={hint ? (mm ? hint.mm : hint.en) : token}
                      aria-label={`${mm ? "Token ထည့်ရန်" : "Insert token"} ${token}`}
                      className={`rounded-lg border px-2 py-1 font-mono text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${tokenChip}`}
                    >
                      {token}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2.5 grid grid-cols-1 gap-x-3 gap-y-1 min-[420px]:grid-cols-2">
                {cfg.tokens.map((token) => {
                  const hint = TOKEN_HINTS[token];
                  if (!hint) return null;
                  return (
                    <p
                      key={token}
                      className={`flex items-baseline gap-1.5 text-xs leading-snug ${mutedText}`}
                    >
                      <code className="font-mono opacity-80">{token}</code>
                      <span className="truncate">{mm ? hint.mm : hint.en}</span>
                    </p>
                  );
                })}
              </div>
            </div>

            {/* Emoji palette */}
            <div className={`rounded-xl border p-3.5 ${subtlePanel}`}>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${titleText}`}>
                  <Smile className="h-3.5 w-3.5" />
                  {mm ? "Emoji လျင်မြန်စွာ ထည့်ရန်" : "Quick emoji"}
                </span>
                <span className={`text-xs font-medium ${mutedText}`}>{targetLabel}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {EMOJI_PALETTE.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => insertAtCaret(targetField, emoji)}
                    aria-label={mm ? `Emoji ${emoji} ထည့်ရန်` : `Insert ${emoji}`}
                    className={`inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-lg border text-base leading-none transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${emojiTile}`}
                  >
                    {emoji}
                  </button>
                ))}
                {customEmojis.map((emoji) => (
                  <span key={emoji} className="relative inline-flex">
                    <button
                      type="button"
                      onClick={() => insertAtCaret(targetField, emoji)}
                      aria-label={mm ? `Emoji ${emoji} ထည့်ရန်` : `Insert ${emoji}`}
                      className={`inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-lg border text-base leading-none transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${emojiTile}`}
                    >
                      {emoji}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomEmoji(emoji)}
                      title={mm ? "ကိုယ်ပိုင် Emoji ဖယ်ရှားရန်" : "Remove custom emoji"}
                      aria-label={
                        mm ? `ကိုယ်ပိုင် Emoji ${emoji} ဖယ်ရှားရန်` : `Remove custom emoji ${emoji}`
                      }
                      className="absolute -right-1.5 -top-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full border border-slate-900/10 bg-slate-600 text-white shadow-sm transition hover:bg-red-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                ))}
                <button
                  type="button"
                  onClick={() => (addingEmoji ? closeEmojiForm() : openEmojiForm())}
                  aria-expanded={addingEmoji}
                  aria-label={mm ? "ကိုယ်ပိုင် Emoji ထည့်ရန်" : "Add a custom emoji"}
                  title={mm ? "ကိုယ်ပိုင် Emoji ထည့်ရန်" : "Add a custom emoji"}
                  className={`inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-lg border border-dashed transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
                    addingEmoji
                      ? "border-fill bg-fill/10 text-fill"
                      : isLight
                      ? "border-slate-300 bg-white text-slate-600 hover:border-slate-400 hover:bg-slate-100 hover:text-slate-900"
                      : "border-slate-600 bg-slate-900/50 text-slate-300 hover:border-slate-500 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  {addingEmoji ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                </button>
              </div>

              {addingEmoji && (
                <div
                  className={`mt-2.5 rounded-xl border p-2.5 ${
                    isLight ? "border-slate-200 bg-white" : "border-slate-700 bg-slate-900/70"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <input
                      ref={customEmojiInputRef}
                      type="text"
                      value={customEmojiDraft}
                      maxLength={32}
                      onChange={(e) => {
                        setCustomEmojiDraft(e.target.value);
                        if (customEmojiError) setCustomEmojiError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddCustomEmoji();
                        } else if (e.key === "Escape") {
                          e.preventDefault();
                          closeEmojiForm();
                        }
                      }}
                      placeholder={mm ? "😀 ကဲ့သို့ Emoji ရိုက်ထည့်ပါ" : "Type an emoji, e.g. 😀"}
                      aria-label={mm ? "ကိုယ်ပိုင် Emoji ရိုက်ထည့်ရန်" : "Custom emoji"}
                      className={`min-w-0 flex-1 rounded-lg px-2.5 py-1.5 text-xs outline-none transition focus-visible:ring-2 focus-visible:ring-focus/40 ${inputClass}`}
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomEmoji}
                      disabled={!customEmojiDraft.trim()}
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-fill px-2.5 py-1.5 text-xs font-semibold text-on-fill shadow-sm transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plus className="h-3 w-3" />
                      {mm ? "ထည့်ရန်" : "Add"}
                    </button>
                  </div>
                  {customEmojiError && (
                    <p
                      role="alert"
                      className={`mt-1.5 flex items-start gap-1 text-xs font-medium leading-snug ${
                        isLight ? "text-red-600" : "text-red-400"
                      }`}
                    >
                      <CircleAlert className="mt-0.5 h-3 w-3 shrink-0" />
                      <span>{customEmojiError}</span>
                    </p>
                  )}
                  <p className={`mt-1.5 text-xs leading-snug ${mutedText}`}>
                    {mm
                      ? `သင့်စိတ်ကြိုက် Emoji များကို ဒီစက်မှာ သိမ်းထားပြီး နောက်တစ်ခါ ပြန်ဝင်ချိန်လည်း ပြန်ပေါ်ပါမည်။ (အများဆုံး ${MAX_CUSTOM_EMOJIS} ခု)`
                      : `Your custom emojis are saved on this device and reload automatically. Up to ${MAX_CUSTOM_EMOJIS}.`}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Right: preview + explanation */}
          <div className="min-w-0 space-y-4 lg:col-span-5">
            {previewPanel}

            <div
              className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-snug ${subtlePanel} ${mutedText}`}
            >
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                {mm
                  ? "Token များကို အလိုအလျောက် ပို့မည့်အချိန် ပွဲအချက်အလက်ဖြင့် အစားထိုးပါမည်။ ခေါင်းစဉ် သို့မဟုတ် အောက်စာသား လွတ်နေပါက သိမ်းချိန်တွင် မူလစာသားသို့ အလိုအလျောက် ပြန်ပြောင်းပါမည်။"
                  : "Tokens are replaced with live match data at send time. A blank title or body falls back to the default wording when saved."}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Footer summary & Save/Reset bar */}
      <div
        className={`flex flex-col gap-4 rounded-2xl px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${cardClass}`}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className={`text-sm font-semibold tracking-tight ${titleText}`}>
              {mm ? "စိတ်ကြိုက်ပြင်ဆင်မှု အခြေအနေ" : "Customization status"}
            </h2>
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold tabular-nums ${neutralChip}`}
            >
              {mm ? `စိတ်ကြိုက် ${customizedCount}/4` : `${customizedCount}/4 customized`}
            </span>
            {hasChanges ? (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${chipWarn}`}
              >
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
                {mm ? "မသိမ်းရသေးပါ" : "Unsaved changes"}
              </span>
            ) : savedMsg?.kind === "ok" ? (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${chipOk}`}
              >
                <CircleCheck className="h-3 w-3" />
                {mm ? "သိမ်းပြီး" : "Saved"}
              </span>
            ) : null}
          </div>
          <p className={`mt-1 text-xs leading-relaxed ${mutedText}`}>
            {mm
              ? "ပြင်ထားတဲ့စာသားကို In-App Toast၊ Desktop Notification နဲ့ App ပိတ်ထားချိန် Push အားလုံးမှာ တစ်ခါတည်း အသုံးပြုပါမည်။"
              : "Your wording is applied at once to In-App Toast, Desktop Notifications, and closed-app Push."}
          </p>
          {savedMsg && (
            <div
              role={savedMsg.kind === "err" ? "alert" : "status"}
              className={`mt-2 inline-flex items-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium leading-snug ${
                savedMsg.kind === "ok"
                  ? isLight
                    ? "border-[#10B981]/25 bg-[#10B981]/[0.08] text-[#10B981]"
                    : "border-emerald-500/30 bg-emerald-500/10 text-good"
                  : isLight
                  ? "border-red-200 bg-red-50 text-red-700"
                  : "border-red-500/30 bg-red-500/10 text-red-300"
              }`}
            >
              {savedMsg.kind === "ok" ? (
                <CircleCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              <span className="min-w-0 break-words">{savedMsg.text}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap shrink-0 items-center justify-end gap-2 w-full sm:w-auto sm:self-center">
          <button
            type="button"
            disabled={saving || atDefaults}
            onClick={resetAll}
            className={`flex-1 sm:flex-none inline-flex h-10 sm:h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[12.5px] font-semibold leading-[1.45] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 disabled:cursor-not-allowed disabled:opacity-40 ${ghostButton}`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{mm ? "မူလအားလုံး" : "Reset all"}</span>
          </button>

          <button
            type="button"
            disabled={saving || !hasChanges}
            onClick={() => void handleSave()}
            className={`flex-1 sm:flex-none inline-flex h-10 sm:h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-5 text-[12.5px] font-semibold leading-[1.45] transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 disabled:cursor-not-allowed disabled:opacity-40 ${
              isLight
                ? "bg-[#111113] text-white hover:bg-[#2c2c2e]"
                : "bg-[#f5f5f7] text-[#111113] hover:bg-white"
            }`}
          >
            {saving ? (
              <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>
              {saving
                ? mm
                  ? "သိမ်းနေသည်…"
                  : "Saving…"
                : mm
                ? "စာသား သိမ်းမည်"
                : "Save templates"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
