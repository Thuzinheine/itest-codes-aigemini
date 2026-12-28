import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BellRing,
  CircleAlert,
  CircleCheck,
  Clock,
  CopyPlus,
  Crown,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Inbox,
  Info,
  Link2,
  LoaderCircle,
  Megaphone,
  Monitor,
  Pin,
  PinOff,
  Radio,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Smartphone,
  Smile,
  Sparkles,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import {
  BROADCAST_ADMIN_EMAIL,
  sanitizeBroadcastUrl,
  type BroadcastAudience,
  type BroadcastNotice,
  type BroadcastTone,
  type CreateBroadcastInput,
} from "../lib/broadcastNoticeStore";
import { formatMix555ClockFromMs } from "../../lib/mix555";
import { ConfirmDialog } from "./ConfirmDialog";
import { AlertTemplateEditor } from "./AlertTemplateEditor";
import type { AlertTemplates } from "../../lib/alertTemplates";
import { loadCustomEmojis } from "../lib/customEmojiPalette";

type HistoryFilter = "all" | "active" | "pinned" | "hidden";
type NoticePageTab = "send" | "templates";
type IconType = React.ComponentType<{ className?: string }>;

interface BroadcastNoticePanelProps {
  isLight: boolean;
  language: "mm" | "en";
  notices: BroadcastNotice[];
  loading: boolean;
  isAdmin: boolean;
  signedInEmail?: string | null;
  onCreate: (
    input: CreateBroadcastInput,
    options?: { sendPush: boolean }
  ) => Promise<string | void> | string | void;
  onTogglePin: (notice: BroadcastNotice) => Promise<void> | void;
  onToggleActive: (notice: BroadcastNotice) => Promise<void> | void;
  onDelete: (noticeId: string) => Promise<void> | void;
  onOpenSignIn: () => void;
  alertTemplates: AlertTemplates;
  onSaveAlertTemplates: (next: AlertTemplates) => Promise<boolean | void> | void;
}

interface ToneMeta {
  mm: string;
  en: string;
  mmDesc: string;
  enDesc: string;
  icon: IconType;
  dot: string;
  accent: string;
  iconTint: string;
}

const TONE_META: Record<BroadcastTone, ToneMeta> = {
  info: {
    mm: "သတင်း",
    en: "Info",
    mmDesc: "ပုံမှန် အသိပေးချက်",
    enDesc: "General announcement",
    icon: Info,
    dot: "bg-info",
    accent: "text-info",
    iconTint: "bg-info/12 text-info",
  },
  important: {
    mm: "အရေးကြီး",
    en: "Important",
    mmDesc: "ဦးစားပေး ကြေညာချက်",
    enDesc: "Priority notice",
    icon: CircleAlert,
    dot: "bg-warn",
    accent: "text-warn",
    iconTint: "bg-warn/12 text-warn",
  },
  alert: {
    mm: "အရေးပေါ်",
    en: "Alert",
    mmDesc: "ချက်ချင်း သိရမည့် သတင်း",
    enDesc: "Urgent message",
    icon: TriangleAlert,
    dot: "bg-bad",
    accent: "text-bad",
    iconTint: "bg-bad/12 text-bad",
  },
  promo: {
    mm: "ပရိုမိုးရှင်း",
    en: "Promo",
    mmDesc: "ကမ်းလှမ်းချက် / အထူးသတင်း",
    enDesc: "Offer or special update",
    icon: Sparkles,
    dot: "bg-good",
    accent: "text-good",
    iconTint: "bg-good/12 text-good",
  },
};

interface AudienceMeta {
  mm: string;
  en: string;
  mmHint: string;
  enHint: string;
  icon: IconType;
}

const AUDIENCE_META: Record<BroadcastAudience, AudienceMeta> = {
  all: {
    mm: "အားလုံး",
    en: "Everyone",
    mmHint: "Notice Bell၊ Users App နှင့် Web အားလုံးသို့ ပို့မည်။",
    enHint: "Reaches Notice Bell, Users App, and Web.",
    icon: Globe,
  },
  app: {
    mm: "Users App",
    en: "Users App",
    mmHint: "Users App Notice Bell တွင်သာ ပြမည်။",
    enHint: "Shows in the Users App notice bell only.",
    icon: Smartphone,
  },
  web: {
    mm: "Web",
    en: "Web",
    mmHint: "Web Notice Bell တွင်သာ ပြမည်။",
    enHint: "Shows on the Web notice bell only.",
    icon: Monitor,
  },
  vip: {
    mm: "VIP",
    en: "VIP",
    mmHint: "VIP အသုံးပြုသူများသို့သာ ပြမည်။",
    enHint: "Shown to VIP members only.",
    icon: Crown,
  },
};

const TITLE_MAX = 100;
const BODY_MAX = 600;
const LINK_MAX = 300;
const EMOJIS = ["⚽", "🔥", "🏆", "📣", "⏰", "💰", "🎯", "✅", "⚠️", "📌", "🎉", "💎"];

const DRAFT_KEY = "odds_broadcast_composer_draft_v1";
const SENDER_NAME_KEY = "odds_notice_sender_name_v1";
const SENDER_NAME_ENABLED_KEY = "odds_notice_sender_enabled_v1";
const DEFAULT_SENDER_NAME = "Football Odds Matcher";

interface ComposerDraft {
  title: string;
  body: string;
  tone: BroadcastTone;
  audience: BroadcastAudience;
  linkUrl: string;
  pinned: boolean;
  sendWebPush: boolean;
}

type NoticePreset = {
  id: string;
  labelMm: string;
  labelEn: string;
  icon: IconType;
  values: Partial<ComposerDraft>;
  valuesEn?: Partial<ComposerDraft>;
};

const PRESETS: NoticePreset[] = [
  {
    id: "odds",
    labelMm: "Odds အသစ်",
    labelEn: "New odds",
    icon: Sparkles,
    values: {
      title: "📊 Odds အသစ်တင်ပြီးပါပြီ",
      body: "ယနေ့ပွဲစဉ်များအတွက် Odds အသစ်များ ထည့်သွင်းပြီးပါပြီ။ App/Web ထဲ ဝင်ကြည့်နိုင်ပါပြီ။",
      tone: "info",
      audience: "all",
      pinned: false,
      sendWebPush: true,
      linkUrl: "",
    },
    valuesEn: {
      title: "📊 New odds are live",
      body: "New odds have been posted for today's matches. Open the app or web to check them.",
      tone: "info",
      audience: "all",
      pinned: false,
      sendWebPush: true,
      linkUrl: "",
    },
  },
  {
    id: "maintenance",
    labelMm: "ပြုပြင်မည်",
    labelEn: "Maintenance",
    icon: ShieldAlert,
    values: {
      title: "⚠️ စနစ် ပြုပြင်မည်",
      body: "စနစ်အဆင့်မြှင့်တင်မှု ပြုလုပ်မည်ဖြစ်ပါသဖြင့် ခဏတာ အသုံးပြု၍ မရနိုင်ပါ။ ပြီးဆုံးပါက ပြန်လည်အသိပေးပါမည်။",
      tone: "important",
      audience: "all",
      pinned: true,
      sendWebPush: true,
      linkUrl: "",
    },
    valuesEn: {
      title: "⚠️ Scheduled maintenance",
      body: "We are upgrading the system and service may be unavailable for a short time. We'll notify you when it's back.",
      tone: "important",
      audience: "all",
      pinned: true,
      sendWebPush: true,
      linkUrl: "",
    },
  },
  {
    id: "match",
    labelMm: "ပွဲသတိပေး",
    labelEn: "Match reminder",
    icon: BellRing,
    values: {
      title: "⚽ ပွဲကြီး စတော့မည်",
      body: "မကြာမီ စတင်မည့် ပွဲကြီးအတွက် Odds နှင့် Live Score ကို App/Web တွင် စောင့်ကြည့်နိုင်ပါပြီ။",
      tone: "important",
      audience: "all",
      pinned: false,
      sendWebPush: true,
      linkUrl: "",
    },
    valuesEn: {
      title: "⚽ Big match starting soon",
      body: "A big match is about to start. Check odds and live scores in the app or web.",
      tone: "important",
      audience: "all",
      pinned: false,
      sendWebPush: true,
      linkUrl: "",
    },
  },
  {
    id: "vip",
    labelMm: "VIP",
    labelEn: "VIP promo",
    icon: Crown,
    values: {
      title: "💎 VIP အထူးသတင်း",
      body: "VIP အသုံးပြုသူများအတွက် အထူးအကြောင်းကြားချက်။",
      tone: "promo",
      audience: "vip",
      pinned: false,
      sendWebPush: true,
      linkUrl: "",
    },
    valuesEn: {
      title: "💎 VIP update",
      body: "A special announcement for VIP members.",
      tone: "promo",
      audience: "vip",
      pinned: false,
      sendWebPush: true,
      linkUrl: "",
    },
  },
  {
    id: "urgent",
    labelMm: "အရေးပေါ်",
    labelEn: "Urgent",
    icon: TriangleAlert,
    values: {
      title: "🚨 အရေးပေါ် အသိပေးချက်",
      body: "",
      tone: "alert",
      audience: "all",
      pinned: true,
      sendWebPush: true,
      linkUrl: "",
    },
    valuesEn: {
      title: "🚨 Urgent notice",
      body: "",
      tone: "alert",
      audience: "all",
      pinned: true,
      sendWebPush: true,
      linkUrl: "",
    },
  },
];

function readComposerDraft(): Partial<ComposerDraft> {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== "object") return {};
    const out: Partial<ComposerDraft> = {};
    if (typeof parsed.title === "string") out.title = parsed.title.slice(0, TITLE_MAX);
    if (typeof parsed.body === "string") out.body = parsed.body.slice(0, BODY_MAX);
    if (parsed.tone === "info" || parsed.tone === "important" || parsed.tone === "alert" || parsed.tone === "promo") {
      out.tone = parsed.tone;
    }
    if (parsed.audience === "all" || parsed.audience === "app" || parsed.audience === "web" || parsed.audience === "vip") {
      out.audience = parsed.audience;
    }
    if (typeof parsed.linkUrl === "string") out.linkUrl = parsed.linkUrl.slice(0, LINK_MAX);
    if (typeof parsed.pinned === "boolean") out.pinned = parsed.pinned;
    if (typeof parsed.sendWebPush === "boolean") out.sendWebPush = parsed.sendWebPush;
    return out;
  } catch {
    return {};
  }
}

function readSenderName(): string {
  try {
    const raw = window.localStorage.getItem(SENDER_NAME_KEY);
    const v = typeof raw === "string" ? raw.trim().slice(0, 60) : "";
    return v || DEFAULT_SENDER_NAME;
  } catch {
    return DEFAULT_SENDER_NAME;
  }
}

function readSenderNameEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(SENDER_NAME_ENABLED_KEY);
    if (raw === "0" || raw === "false") return false;
    if (raw === "1" || raw === "true") return true;
    return true;
  } catch {
    return true;
  }
}

function formatDateLabel(atMs: number): string {
  if (!atMs) return "—";
  try {
    const d = new Date(atMs);
    const date = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(d);
    const clock = formatMix555ClockFromMs(atMs);
    return `${date} · ${clock}`;
  } catch {
    return formatMix555ClockFromMs(atMs);
  }
}

export function BroadcastNoticePanel({
  isLight,
  language,
  notices,
  loading,
  isAdmin,
  signedInEmail,
  onCreate,
  onTogglePin,
  onToggleActive,
  onDelete,
  onOpenSignIn,
  alertTemplates,
  onSaveAlertTemplates,
}: BroadcastNoticePanelProps) {
  const mm = language === "mm";
  const [initialDraft] = useState<Partial<ComposerDraft>>(readComposerDraft);
  const [pageTab, setPageTab] = useState<NoticePageTab>("send");
  const [customEmojis, setCustomEmojis] = useState<string[]>(() => loadCustomEmojis());
  const [title, setTitle] = useState(() => initialDraft.title ?? "");
  const [body, setBody] = useState(() => initialDraft.body ?? "");
  const [tone, setTone] = useState<BroadcastTone>(() => initialDraft.tone ?? "important");
  const [audience, setAudience] = useState<BroadcastAudience>(() => initialDraft.audience ?? "all");
  const [linkUrl, setLinkUrl] = useState(() => initialDraft.linkUrl ?? "");
  const [pinned, setPinned] = useState(() => initialDraft.pinned ?? false);
  const [sendWebPush, setSendWebPush] = useState(() => initialDraft.sendWebPush ?? true);
  // Standalone keys are the single source of truth so stale drafts cannot override the toggle.
  const [senderName, setSenderName] = useState<string>(readSenderName);
  const [showSenderName, setShowSenderName] = useState<boolean>(readSenderNameEnabled);
  const [lastField, setLastField] = useState<"title" | "body">(() =>
    (initialDraft.title ?? "").trim() && !(initialDraft.body ?? "").trim() ? "title" : "body"
  );

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<BroadcastNotice | null>(null);
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const [query, setQuery] = useState("");

  const titleRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const composerRef = useRef<HTMLElement>(null);

  // Unified Apple Liquid Glass palette
  const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const inkSecondary = isLight ? "text-[#48484a]" : "text-[#c7c7cc]";
  const inkMuted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const hairline = isLight ? "border-black/[0.06]" : "border-white/[0.07]";
  const divideLine = isLight ? "divide-black/[0.055]" : "divide-white/[0.065]";
  const segmentTrack = isLight ? "bg-black/[0.05]" : "bg-white/[0.07]";
  const segmentIdle = isLight
    ? "text-[#48484a] hover:text-[#111113]"
    : "text-[#c7c7cc] hover:text-white";
  const tonalPill = isLight
    ? "bg-black/[0.05] text-[#1c1c1e] hover:bg-black/[0.09]"
    : "bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.14]";
  const primaryPill = isLight
    ? "bg-[#111113] text-white hover:bg-[#2c2c2e]"
    : "bg-[#f5f5f7] text-[#111113] hover:bg-white";
  const inputClass = `bg-transparent border transition focus-visible:ring-2 focus-visible:ring-focus/40 ${
    isLight
      ? "bg-black/[0.045] border-transparent text-[#111113] placeholder:text-[#6e6e73] focus:bg-white focus:border-black/[0.14]"
      : "bg-white/[0.07] border-transparent text-[#f5f5f7] placeholder:text-[#8e8e93] focus:bg-white/[0.1] focus:border-white/[0.2]"
  }`;
  const softTile = isLight ? "bg-black/[0.03]" : "bg-white/[0.04]";
  const rowHover = isLight ? "hover:bg-black/[0.025]" : "hover:bg-white/[0.035]";

  useEffect(() => {
    if (pageTab === "send") setCustomEmojis(loadCustomEmojis());
  }, [pageTab]);

  useEffect(() => {
    try {
      const cleanSender = senderName.trim().slice(0, 60) || DEFAULT_SENDER_NAME;
      window.localStorage.setItem(SENDER_NAME_KEY, cleanSender);
      window.localStorage.setItem(SENDER_NAME_ENABLED_KEY, showSenderName ? "1" : "0");
    } catch {
      /* Private mode may refuse writes. */
    }
  }, [senderName, showSenderName]);

  const hasContent =
    Boolean(title.trim() || body.trim() || linkUrl.trim()) ||
    pinned ||
    tone !== "important" ||
    audience !== "all" ||
    !sendWebPush;

  useEffect(() => {
    try {
      if (!hasContent) {
        window.localStorage.removeItem(DRAFT_KEY);
        return;
      }
      const draft: ComposerDraft = { title, body, tone, audience, linkUrl, pinned, sendWebPush };
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      /* Private mode may refuse writes. */
    }
  }, [hasContent, title, body, tone, audience, linkUrl, pinned, sendWebPush]);

  const counts = useMemo(() => {
    let active = 0;
    let pinnedCount = 0;
    let hidden = 0;
    for (const item of notices) {
      if (item.active) active += 1;
      else hidden += 1;
      if (item.pinned) pinnedCount += 1;
    }
    return { total: notices.length, active, pinned: pinnedCount, hidden };
  }, [notices]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notices.filter((item) => {
      if (filter === "active" && !item.active) return false;
      if (filter === "pinned" && !item.pinned) return false;
      if (filter === "hidden" && item.active) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.body.toLowerCase().includes(q) ||
        AUDIENCE_META[item.audience].en.toLowerCase().includes(q) ||
        AUDIENCE_META[item.audience].mm.toLowerCase().includes(q)
      );
    });
  }, [notices, filter, query]);

  const urlCheck = useMemo(() => sanitizeBroadcastUrl(linkUrl), [linkUrl]);
  const previewTone = TONE_META[tone];
  const PreviewIcon = previewTone.icon;
  const AudienceIcon = AUDIENCE_META[audience].icon;

  const counterClass = (len: number, max: number) =>
    len >= max
      ? "text-bad"
      : len >= max - Math.max(10, Math.ceil(max * 0.1))
      ? "text-warn"
      : inkMuted;

  const deliveryTargets =
    audience === "all"
      ? "Notice Bell · Users App · Web · VIP"
      : audience === "app"
      ? "Users App"
      : audience === "web"
      ? "Web"
      : "VIP";

  const sendLabel = submitting
    ? mm
      ? "ပို့နေသည်…"
      : "Sending…"
    : mm
    ? audience === "all"
      ? "အားလုံးသို့ ပို့မည်"
      : `${AUDIENCE_META[audience].mm} သို့ ပို့မည်`
    : audience === "all"
    ? "Send to everyone"
    : `Send to ${AUDIENCE_META[audience].en}`;

  const canSubmit =
    isAdmin && !submitting && Boolean(title.trim()) && Boolean(body.trim()) && urlCheck.valid;

  const sendHint = !isAdmin
    ? mm
      ? "Admin အကောင့်ဖြင့် ဝင်ပြီးမှ ပို့နိုင်ပါမည်။"
      : "Sign in as admin to send."
    : !title.trim() || !body.trim()
    ? mm
      ? "ခေါင်းစဉ်နှင့် စာသား ဖြည့်ပြီးမှ ပို့နိုင်ပါမည်။"
      : "Add a title and message to enable sending."
    : !urlCheck.valid
    ? mm
      ? "Link လိပ်စာ မှန်ကန်အောင် ပြင်ပေးပါ။"
      : "Fix the link URL to enable sending."
    : `${mm ? "ပို့မည့်နေရာ" : "Delivers to"}: ${deliveryTargets}`;

  const insertEmoji = (emoji: string) => {
    if (lastField === "title") {
      const el = titleRef.current;
      const start = el && typeof el.selectionStart === "number" ? el.selectionStart : title.length;
      const end = el && typeof el.selectionEnd === "number" ? el.selectionEnd : title.length;
      const next = (title.slice(0, start) + emoji + title.slice(end)).slice(0, TITLE_MAX);
      setTitle(next);
      const pos = Math.min(start + emoji.length, next.length);
      requestAnimationFrame(() => {
        el?.focus();
        try {
          el?.setSelectionRange(pos, pos);
        } catch {
          /* ignore */
        }
      });
      return;
    }
    const el = bodyRef.current;
    const start = el && typeof el.selectionStart === "number" ? el.selectionStart : body.length;
    const end = el && typeof el.selectionEnd === "number" ? el.selectionEnd : body.length;
    const next = (body.slice(0, start) + emoji + body.slice(end)).slice(0, BODY_MAX);
    setBody(next);
    const pos = Math.min(start + emoji.length, next.length);
    requestAnimationFrame(() => {
      el?.focus();
      try {
        el?.setSelectionRange(pos, pos);
      } catch {
        /* ignore */
      }
    });
  };

  const resetComposer = () => {
    setTitle("");
    setBody("");
    setLinkUrl("");
    setPinned(false);
    setTone("important");
    setAudience("all");
    setSendWebPush(true);
    setFeedback(null);
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
  };

  const applyPreset = (preset: NoticePreset) => {
    const v = !mm && preset.valuesEn ? preset.valuesEn : preset.values;
    if (typeof v.title === "string") setTitle(v.title.slice(0, TITLE_MAX));
    if (typeof v.body === "string") setBody(v.body.slice(0, BODY_MAX));
    if (v.tone) setTone(v.tone);
    if (v.audience) setAudience(v.audience);
    if (typeof v.linkUrl === "string") setLinkUrl(v.linkUrl.slice(0, LINK_MAX));
    if (typeof v.pinned === "boolean") setPinned(v.pinned);
    if (typeof v.sendWebPush === "boolean") setSendWebPush(v.sendWebPush);
    setFeedback(null);
    requestAnimationFrame(() => {
      titleRef.current?.focus();
    });
  };

  const handleComposerKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      if (!submitting) event.currentTarget.form?.requestSubmit();
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);

    if (!isAdmin) {
      setFeedback({
        kind: "err",
        text: mm
          ? `Notice ပို့ရန် Admin အကောင့် (${BROADCAST_ADMIN_EMAIL}) ဖြင့် အရင်ဝင်ပါ။`
          : `Sign in as admin (${BROADCAST_ADMIN_EMAIL}) to send broadcasts.`,
      });
      return;
    }

    const cleanTitle = title.trim();
    const cleanBody = body.trim();
    if (!cleanTitle) {
      setFeedback({ kind: "err", text: mm ? "ခေါင်းစဉ် ထည့်ပေးပါ။" : "Please enter a title." });
      return;
    }
    if (!cleanBody) {
      setFeedback({
        kind: "err",
        text: mm ? "ပို့မည့် စာသား ထည့်ပေးပါ။" : "Please enter a message.",
      });
      return;
    }
    if (!urlCheck.valid) {
      setFeedback({
        kind: "err",
        text: mm
          ? "Link ကို https:// နဲ့ စတဲ့ လိပ်စာအစစ်သာ ထည့်ပါ။"
          : "Link URL must start with https:// and contain no spaces.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const cleanSender = senderName.trim().slice(0, 60);
      const pushSummary = await onCreate(
        {
          title: cleanTitle,
          body: cleanBody,
          tone,
          audience,
          linkUrl: urlCheck.url,
          pinned,
          senderName: showSenderName && cleanSender ? cleanSender : "",
        },
        { sendPush: sendWebPush }
      );
      setTitle("");
      setBody("");
      setLinkUrl("");
      setPinned(false);
      setFilter("all");
      setQuery("");
      setFeedback({
        kind: "ok",
        text: pushSummary
          ? pushSummary
          : mm
          ? "Notice ကို Notice Bell၊ Users App နှင့် Web သို့ ပို့ပြီးပါပြီ။"
          : "Sent live to Notice Bell, Users App, and Web.",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setFeedback({
        kind: "err",
        text: mm ? `မပို့နိုင်ပါ (${msg})` : `Could not send (${msg})`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const runAction = async (id: string, task: () => Promise<void> | void) => {
    setBusyId(id);
    setFeedback(null);
    try {
      await task();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setFeedback({
        kind: "err",
        text: mm ? `မအောင်မြင်ပါ (${msg})` : `Action failed (${msg})`,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReuse = (item: BroadcastNotice) => {
    setPageTab("send");
    setTitle(item.title.slice(0, TITLE_MAX));
    setBody(item.body.slice(0, BODY_MAX));
    setTone(item.tone);
    setAudience(item.audience);
    setLinkUrl(item.linkUrl.slice(0, LINK_MAX));
    setPinned(item.pinned);
    setFeedback(null);
    requestAnimationFrame(() => {
      const reduce =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      composerRef.current?.scrollIntoView({
        behavior: reduce ? "auto" : "smooth",
        block: "start",
      });
    });
  };

  const pageTabs = [
    { id: "send" as const, label: mm ? "Notice ပို့ရန်" : "Send notice", icon: Send },
    { id: "templates" as const, label: mm ? "စာသား & Emoji" : "Text & Emojis", icon: Smile },
  ];

  const statCards: Array<{
    id: HistoryFilter;
    label: string;
    value: number;
    icon: IconType;
    dot: string;
  }> = [
    { id: "active", label: mm ? "ပြနေဆဲ" : "Live", value: counts.active, icon: Radio, dot: isLight ? "bg-[#34c759]" : "bg-[#30d158]" },
    { id: "pinned", label: mm ? "Pin" : "Pinned", value: counts.pinned, icon: Pin, dot: "bg-[#ff9f0a]" },
    { id: "hidden", label: mm ? "ဖျောက်" : "Hidden", value: counts.hidden, icon: EyeOff, dot: isLight ? "bg-black/25" : "bg-white/30" },
    { id: "all", label: mm ? "စုစုပေါင်း" : "Total", value: counts.total, icon: Inbox, dot: isLight ? "bg-[#111113]" : "bg-[#f5f5f7]" },
  ];

  const filterTabs: Array<{ id: HistoryFilter; label: string; count: number }> = [
    { id: "all", label: mm ? "အားလုံး" : "All", count: counts.total },
    { id: "active", label: mm ? "ပြနေဆဲ" : "Active", count: counts.active },
    { id: "pinned", label: mm ? "Pin" : "Pinned", count: counts.pinned },
    { id: "hidden", label: mm ? "ဖျောက်" : "Hidden", count: counts.hidden },
  ];

  const hasQuery = Boolean(query.trim());
  const emptyTitle = hasQuery
    ? mm
      ? "ရှာဖွေမှု ရလဒ် မတွေ့ပါ"
      : "No matching notices"
    : filter === "hidden"
    ? mm
      ? "ဖျောက်ထားသော Notice မရှိပါ"
      : "No hidden notices"
    : filter === "active"
    ? mm
      ? "ပြနေဆဲ Notice မရှိပါ"
      : "No active notices"
    : filter === "pinned"
    ? mm
      ? "Pin ထိုးထားသော Notice မရှိပါ"
      : "No pinned notices"
    : mm
    ? "Notice မရှိသေးပါ"
    : "No notices yet";
  const emptyDesc = hasQuery
    ? mm
      ? "အခြားစကားလုံးဖြင့် ပြန်ရှာကြည့်ပါ။"
      : "Try a different keyword or reset the filters."
    : filter !== "all"
    ? mm
      ? "အခြား filter ကို ရွေးကြည့်ပါ။"
      : "Pick another filter or clear the current one."
    : mm
    ? "ဘယ်ဘက် composer မှ Notice အသစ် ရေးပြီး ပို့နိုင်ပါသည်။"
    : "Compose a notice on the left to reach Users App and Web.";

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Segmented Liquid Glass tab switcher + quiet access label */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 sm:gap-3">
        <div
          role="tablist"
          aria-label={mm ? "Notice လုပ်ဆောင်ချက် ရွေးရန်" : "Notice workspace"}
          className={`flex w-full sm:w-auto items-center gap-1 rounded-full p-1 ${segmentTrack}`}
        >
          {pageTabs.map((tab) => {
            const active = pageTab === tab.id;
            const TabIcon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPageTab(tab.id)}
                className={`min-w-0 flex-1 sm:flex-none inline-flex h-10 sm:h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 sm:px-4 text-[12px] sm:text-[12.5px] font-semibold leading-[1.45] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
                  active ? "liquid-active-item" : segmentIdle
                }`}
              >
                <TabIcon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <span className={`inline-flex items-center gap-1.5 text-[12px] font-medium leading-[1.45] ${isAdmin ? "text-good" : inkMuted}`}>
          {isAdmin ? <CircleCheck className="h-3.5 w-3.5 shrink-0" /> : <Eye className="h-3.5 w-3.5 shrink-0" />}
          <span>{isAdmin ? (mm ? "Admin အခွင့်အရေး" : "Admin access") : mm ? "ကြည့်ရုံသာ" : "View only"}</span>
        </span>
      </div>

      {pageTab === "templates" ? (
        <AlertTemplateEditor
          isLight={isLight}
          language={language}
          value={alertTemplates}
          onSave={onSaveAlertTemplates}
          senderName={senderName}
          onSenderNameChange={(next) => setSenderName(next.slice(0, 60))}
          showSenderName={showSenderName}
          onShowSenderNameChange={setShowSenderName}
        />
      ) : (
        <>
          {!isAdmin && (
            <div className="liquid-glass-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3 min-w-0">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${isLight ? "bg-amber-500/[0.12] text-amber-700" : "bg-amber-500/[0.16] text-warn"}`}>
                  <ShieldAlert className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className={`text-[13.5px] font-semibold leading-[1.5] ${inkPrimary}`}>
                    {mm ? "Notice ပို့ရန် Admin အကောင့်ဖြင့် ဝင်ရန် လိုအပ်သည်" : "Admin sign-in required to send notices"}
                  </p>
                  <p className={`mt-1 text-[12px] leading-[1.6] ${inkMuted}`}>
                    {mm
                      ? `Users App နှင့် Web သို့ Notice ပို့ရန် ${BROADCAST_ADMIN_EMAIL} ဖြင့် ဝင်ပါ။`
                      : `Sign in as ${BROADCAST_ADMIN_EMAIL} to publish notices to Users App and Web.`}
                  </p>
                  {signedInEmail && (
                    <p className={`mt-1 text-[12px] leading-[1.5] ${inkMuted}`}>
                      {mm ? "လက်ရှိ ဝင်ထားသောအကောင့်: " : "Signed in as: "}
                      <span className={`font-medium ${inkSecondary}`}>{signedInEmail}</span>
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenSignIn}
                className={`inline-flex h-9 shrink-0 items-center justify-center rounded-full px-4 text-[12.5px] font-semibold leading-[1.4] transition active:scale-[0.98] ${primaryPill}`}
              >
                {mm ? "Google ဖြင့် ဝင်ရန်" : "Sign in with Google"}
              </button>
            </div>
          )}

          {/* 4 Interactive Liquid Glass Stat Cards */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            {statCards.map((stat) => {
              const active = filter === stat.id;
              return (
                <button
                  key={stat.id}
                  type="button"
                  onClick={() => setFilter(stat.id)}
                  className={`liquid-glass-card rounded-2xl p-3.5 text-left transition-all duration-150 hover:scale-[1.01] active:scale-[0.98] flex flex-col justify-between min-h-[82px] ${
                    active
                      ? isLight
                        ? "ring-[1.5px] ring-black/20"
                        : "ring-[1.5px] ring-white/25"
                      : ""
                  }`}
                >
                  <span className={`inline-flex items-center gap-1.5 text-[12px] font-medium leading-[1.45] ${inkMuted}`}>
                    <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${stat.dot}`} aria-hidden="true" />
                    <span>{stat.label}</span>
                  </span>
                  <span className={`mt-2 font-mono text-2xl font-bold tabular-nums leading-none ${inkPrimary}`}>
                    {stat.value}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
            {/* Composer card */}
            <section
              ref={composerRef}
              className="liquid-glass-card lg:col-span-6 xl:col-span-5 rounded-2xl p-5 space-y-5 scroll-mt-24"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className={`text-[15.5px] font-bold tracking-[-0.01em] leading-[1.45] ${inkPrimary}`}>
                    {mm ? "Notice အသစ် ရေးပို့ရန်" : "Compose notice"}
                  </h2>
                  <p className={`mt-1 text-[12px] leading-[1.6] ${inkMuted}`}>
                    {mm
                      ? "ပို့မည့် အကြောင်းအရာ၊ ပို့မည့်နေရာနှင့် Delivery ကို တစ်နေရာတည်းတွင် သတ်မှတ်နိုင်ပါသည်။"
                      : "Set content, audience, and delivery options in one place."}
                  </p>
                </div>
                {hasContent && (
                  <button
                    type="button"
                    onClick={resetComposer}
                    title={mm ? "မူကြမ်းကို ရှင်းလင်းရန်" : "Clear draft"}
                    className={`shrink-0 inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition ${tonalPill}`}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{mm ? "ရှင်းလင်းရန်" : "Clear"}</span>
                  </button>
                )}
              </div>

              {/* Quiet quick presets */}
              <div className={`rounded-2xl p-3.5 ${softTile}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className={`text-[12px] font-semibold leading-[1.45] ${inkPrimary}`}>{mm ? "အမြန် စာသားနမူနာ" : "Quick presets"}</p>
                  <p className={`text-[11.5px] leading-[1.45] ${inkMuted}`}>{mm ? "နှိပ်ပြီး ပြင်နိုင်သည်" : "Tap to prefill"}</p>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {PRESETS.map((preset) => {
                    const PIcon = preset.icon;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPreset(preset)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium leading-[1.35] transition active:scale-[0.98] ${
                          isLight
                            ? "bg-white/90 text-[#1c1c1e] hover:bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                            : "bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.14]"
                        }`}
                      >
                        <PIcon className="h-3.5 w-3.5 shrink-0 opacity-75" />
                        <span>{mm ? preset.labelMm : preset.labelEn}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
                <div className="space-y-4">
                  <div className="flex items-center gap-2.5">
                    <span className={`text-[12px] font-semibold leading-[1.45] ${inkSecondary}`}>{mm ? "စာသား အကြောင်းအရာ" : "Message content"}</span>
                    <span className={`h-px flex-1 ${isLight ? "bg-black/[0.06]" : "bg-white/[0.08]"}`} />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label htmlFor="broadcast-title" className={`text-[12px] font-medium leading-[1.45] ${inkMuted}`}>
                        {mm ? "ခေါင်းစဉ်" : "Title"}
                      </label>
                      <span className={`font-mono text-[11.5px] tabular-nums ${counterClass(title.length, TITLE_MAX)}`}>
                        {title.length}/{TITLE_MAX}
                      </span>
                    </div>
                    <input
                      ref={titleRef}
                      id="broadcast-title"
                      type="text"
                      maxLength={TITLE_MAX}
                      value={title}
                      onFocus={() => setLastField("title")}
                      onKeyDown={handleComposerKeyDown}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        if (feedback) setFeedback(null);
                      }}
                      placeholder={mm ? "ဥပမာ — ယနေ့ Odds အသစ်တင်ပြီး" : "e.g. Tonight's slate is live"}
                      className={`w-full rounded-2xl px-4 py-2.5 text-[13.5px] leading-[1.5] outline-none ${inputClass}`}
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label htmlFor="broadcast-body" className={`text-[12px] font-medium leading-[1.45] ${inkMuted}`}>
                        {mm ? "စာသား" : "Message"}
                      </label>
                      <span className={`font-mono text-[11.5px] tabular-nums ${counterClass(body.length, BODY_MAX)}`}>
                        {body.length}/{BODY_MAX}
                      </span>
                    </div>
                    <textarea
                      ref={bodyRef}
                      id="broadcast-body"
                      rows={5}
                      maxLength={BODY_MAX}
                      value={body}
                      onFocus={() => setLastField("body")}
                      onKeyDown={handleComposerKeyDown}
                      onChange={(e) => {
                        setBody(e.target.value);
                        if (feedback) setFeedback(null);
                      }}
                      placeholder={mm ? "အသုံးပြုသူများ မြင်ရမည့် စာသားကို ရေးပါ..." : "Write the message users will see..."}
                      className={`w-full resize-y min-h-[132px] rounded-2xl px-4 py-3 text-[13.5px] leading-[1.65] outline-none ${inputClass}`}
                    />
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className={`text-[12px] font-medium leading-[1.45] ${inkMuted}`}>{mm ? "Emoji ထည့်ရန်" : "Insert emoji"}</span>
                      <span className={`text-[11.5px] leading-[1.45] ${inkMuted}`}>
                        {lastField === "title" ? (mm ? "ခေါင်းစဉ်ထဲ ထည့်မည်" : "Inserts into title") : (mm ? "စာသားထဲ ထည့်မည်" : "Inserts into message")}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => insertEmoji(emoji)}
                          aria-label={mm ? `Emoji ${emoji} ထည့်ရန်` : `Insert ${emoji}`}
                          className={`inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-xl text-base leading-none transition active:scale-95 ${
                            isLight
                              ? "bg-black/[0.04] hover:bg-black/[0.09]"
                              : "bg-white/[0.06] hover:bg-white/[0.13]"
                          }`}
                        >
                          {emoji}
                        </button>
                      ))}
                      {customEmojis.map((emoji) => (
                        <button
                          key={`custom-${emoji}`}
                          type="button"
                          onClick={() => insertEmoji(emoji)}
                          aria-label={mm ? `Emoji ${emoji} ထည့်ရန်` : `Insert ${emoji}`}
                          className={`inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-xl text-base leading-none transition active:scale-95 ${
                            isLight
                              ? "bg-black/[0.06] hover:bg-black/[0.11]"
                              : "bg-white/[0.09] hover:bg-white/[0.16]"
                          }`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Type & audience */}
                <div className={`border-t pt-5 space-y-4 ${hairline}`}>
                  <div className="flex items-center gap-2.5">
                    <span className={`text-[12px] font-semibold leading-[1.45] ${inkSecondary}`}>{mm ? "အမျိုးအစား နှင့် ပို့မည့်နေရာ" : "Type and audience"}</span>
                    <span className={`h-px flex-1 ${isLight ? "bg-black/[0.06]" : "bg-white/[0.08]"}`} />
                  </div>

                  <div>
                    <p className={`mb-2 text-[12px] font-medium leading-[1.45] ${inkMuted}`}>{mm ? "အမျိုးအစား" : "Type"}</p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {(Object.keys(TONE_META) as BroadcastTone[]).map((key) => {
                        const meta = TONE_META[key];
                        const Icon = meta.icon;
                        const active = tone === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setTone(key)}
                            className={`flex items-start gap-2.5 rounded-2xl p-3 text-left transition-all ${
                              active
                                ? isLight
                                  ? "bg-white shadow-[0_2px_8px_rgba(0,0,0,0.08)] ring-[1.5px] ring-black/15"
                                  : "bg-white/[0.11] shadow-[0_2px_10px_rgba(0,0,0,0.28)] ring-[1.5px] ring-white/22"
                                : isLight
                                ? "bg-black/[0.03] hover:bg-black/[0.055]"
                                : "bg-white/[0.04] hover:bg-white/[0.075]"
                            }`}
                          >
                            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${meta.iconTint}`}>
                              <Icon className="h-4 w-4" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className={`block text-[13px] font-semibold leading-[1.45] ${inkPrimary}`}>
                                {mm ? meta.mm : meta.en}
                              </span>
                              <span className={`mt-0.5 block text-[11.5px] leading-[1.45] ${inkMuted}`}>
                                {mm ? meta.mmDesc : meta.enDesc}
                              </span>
                            </span>
                            {active && <CircleCheck className={`h-4 w-4 shrink-0 mt-0.5 ${meta.accent}`} />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <p className={`mb-2 text-[12px] font-medium leading-[1.45] ${inkMuted}`}>{mm ? "ပို့မည့်နေရာ" : "Audience"}</p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {(["all", "app", "web", "vip"] as const).map((key) => {
                        const meta = AUDIENCE_META[key];
                        const Icon = meta.icon;
                        const active = audience === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setAudience(key)}
                            className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl px-2 py-2.5 text-center transition-all ${
                              active
                                ? primaryPill
                                : isLight
                                ? "bg-black/[0.035] text-[#48484a] hover:bg-black/[0.07] hover:text-[#111113]"
                                : "bg-white/[0.045] text-[#c7c7cc] hover:bg-white/[0.09] hover:text-white"
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                            <span className="text-[12px] font-semibold leading-[1.35]">{mm ? meta.mm : meta.en}</span>
                          </button>
                        );
                      })}
                    </div>
                    <p className={`mt-2 text-[12px] leading-[1.55] ${inkMuted}`}>
                      {mm ? AUDIENCE_META[audience].mmHint : AUDIENCE_META[audience].enHint}
                    </p>
                  </div>
                </div>

                {/* Delivery & link */}
                <div className={`border-t pt-5 space-y-4 ${hairline}`}>
                  <div className="flex items-center gap-2.5">
                    <span className={`text-[12px] font-semibold leading-[1.45] ${inkSecondary}`}>{mm ? "Delivery နှင့် Link" : "Delivery and link"}</span>
                    <span className={`h-px flex-1 ${isLight ? "bg-black/[0.06]" : "bg-white/[0.08]"}`} />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-3">
                      <label htmlFor="broadcast-sender" className={`text-[12px] font-medium leading-[1.45] ${inkMuted}`}>
                        {mm ? "ပို့သူအမည် (From)" : "Sender name (From)"}
                      </label>
                      <div className="flex items-center gap-2.5">
                        {showSenderName ? (
                          <span className={`font-mono text-[11.5px] tabular-nums ${inkMuted}`}>{senderName.length}/60</span>
                        ) : (
                          <span className={`text-[11.5px] font-medium ${inkMuted}`}>{mm ? "ပိတ်ထား" : "Off"}</span>
                        )}
                        <button
                          type="button"
                          role="switch"
                          aria-checked={showSenderName}
                          aria-label={mm ? "From ပြမည်" : "Show sender name"}
                          onClick={() => setShowSenderName((prev) => !prev)}
                          className={`liquid-switch focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${showSenderName ? (isLight ? "bg-[#34c759]" : "bg-[#30d158]") : isLight ? "bg-black/[0.16]" : "bg-white/[0.2]"}`}
                        >
                          <span className="liquid-switch-thumb" />
                        </button>
                      </div>
                    </div>
                    {showSenderName ? (
                      <>
                        <input
                          id="broadcast-sender"
                          type="text"
                          maxLength={60}
                          value={senderName}
                          onChange={(e) => setSenderName(e.target.value.slice(0, 60))}
                          placeholder={DEFAULT_SENDER_NAME}
                          className={`w-full rounded-2xl px-4 py-2.5 text-[13.5px] leading-[1.5] outline-none ${inputClass}`}
                        />
                        <p className={`mt-1.5 text-[11.5px] leading-[1.6] ${inkMuted}`}>
                          {mm
                            ? "Preview နှင့် Push payload တွင် ပို့သူအမည် ထည့်ပို့မည်။ OS/Browser Push ခေါင်းစဉ်ဘေးတွင်တော့ App အမည်ကို Browser က အလိုအလျောက် ပြတတ်သည်။"
                            : "Included in preview and push payload. Native browser/OS notifications always show the installed app/site name."}
                        </p>
                      </>
                    ) : (
                      <p className={`text-[11.5px] leading-[1.6] ${inkMuted}`}>
                        {mm
                          ? "From ပို့သူအမည်ကို Preview နှင့် Push payload ထဲမှ ဖျောက်ထားပါသည် (toggle ပိတ်ထားသည်)။"
                          : "Custom sender name is omitted from preview and push payload (toggle off)."}
                      </p>
                    )}
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label htmlFor="broadcast-link" className={`text-[12px] font-medium leading-[1.45] ${inkMuted}`}>
                        {mm ? "Link (မလိုအပ်ပါ)" : "Link (optional)"}
                      </label>
                      <span className={`font-mono text-[11.5px] tabular-nums ${inkMuted}`}>{linkUrl.length}/{LINK_MAX}</span>
                    </div>
                    <div className="relative">
                      <Link2 className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${inkMuted}`} />
                      <input
                        id="broadcast-link"
                        type="url"
                        inputMode="url"
                        maxLength={LINK_MAX}
                        value={linkUrl}
                        onChange={(e) => setLinkUrl(e.target.value)}
                        placeholder="https://example.com"
                        className={`w-full rounded-2xl py-2.5 pl-10 pr-14 text-[13px] leading-[1.5] outline-none ${inputClass}`}
                      />
                      {linkUrl.trim() !== "" && (
                        <span className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
                          {urlCheck.valid && <CircleCheck className="h-4 w-4 text-good" />}
                          <button
                            type="button"
                            onClick={() => setLinkUrl("")}
                            aria-label={mm ? "Link ဖျက်ရန်" : "Clear link"}
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-full transition ${tonalPill}`}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      )}
                    </div>
                    {!urlCheck.valid && (
                      <p className={`mt-1.5 flex items-start gap-1.5 text-[12px] leading-[1.5] ${isLight ? "text-[#DC2626]" : "text-[#FF453A]"}`}>
                        <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{mm ? "https:// ဖြင့် စတင်သော မှန်ကန်သည့် URL သာ လက်ခံပါသည်။" : "Enter a valid https:// URL without spaces."}</span>
                      </p>
                    )}
                  </div>

                  <div className={`overflow-hidden rounded-2xl ${softTile} divide-y ${divideLine}`}>
                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${pinned ? "bg-warn/14 text-warn" : isLight ? "bg-black/[0.06] text-[#6e6e73]" : "bg-white/[0.08] text-[#8e8e93]"}`}>
                          <Pin className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className={`text-[13px] font-semibold leading-[1.45] ${inkPrimary}`}>{mm ? "ထိပ်ဆုံးတွင် Pin ထားရန်" : "Pin to top"}</p>
                          <p className={`mt-0.5 text-[11.5px] leading-[1.5] ${inkMuted}`}>{mm ? "Notice Bell တွင် ထိပ်ဆုံး၌ ပြထားမည်။" : "Keeps this notice at the top of the notice bell."}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={pinned}
                        aria-label={mm ? "Pin ထိုးရန်" : "Pin notice"}
                        onClick={() => setPinned((prev) => !prev)}
                        className={`liquid-switch focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${pinned ? (isLight ? "bg-[#34c759]" : "bg-[#30d158]") : isLight ? "bg-black/[0.16]" : "bg-white/[0.2]"}`}
                      >
                        <span className="liquid-switch-thumb" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${sendWebPush ? "bg-good/14 text-good" : isLight ? "bg-black/[0.06] text-[#6e6e73]" : "bg-white/[0.08] text-[#8e8e93]"}`}>
                          <BellRing className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className={`text-[13px] font-semibold leading-[1.45] ${inkPrimary}`}>{mm ? "Closed-app Push ပို့ရန်" : "Send closed-app push"}</p>
                          <p className={`mt-0.5 text-[11.5px] leading-[1.5] ${inkMuted}`}>{mm ? "App/Web ပိတ်ထားချိန်တွင်လည်း push notification ပို့မည်။" : "Also alerts subscribed devices when the app is closed."}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={sendWebPush}
                        aria-label={mm ? "Closed-app Push ပို့ရန်" : "Send Web Push"}
                        onClick={() => setSendWebPush((prev) => !prev)}
                        className={`liquid-switch focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${sendWebPush ? (isLight ? "bg-[#34c759]" : "bg-[#30d158]") : isLight ? "bg-black/[0.16]" : "bg-white/[0.2]"}`}
                      >
                        <span className="liquid-switch-thumb" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Live Notice Bell preview (clean, single layer) */}
                <div className={`border-t pt-5 space-y-3 ${hairline}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[12px] font-semibold leading-[1.45] ${inkSecondary}`}>{mm ? "အစမ်းမြင်ကွင်း" : "Preview"}</span>
                    <span className={`text-[11.5px] leading-[1.45] ${inkMuted}`}>Notice Bell</span>
                  </div>

                  <div className={`rounded-2xl p-4 ${softTile}`}>
                    <div className="flex items-start gap-3">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${previewTone.iconTint}`}>
                        <PreviewIcon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] leading-[1.45] ${inkMuted}`}>
                          <span className={`font-semibold ${previewTone.accent}`}>{mm ? previewTone.mm : previewTone.en}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <AudienceIcon className="h-3 w-3" />
                            {mm ? AUDIENCE_META[audience].mm : AUDIENCE_META[audience].en}
                          </span>
                          {pinned && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className={`font-semibold ${previewTone.accent}`}>{mm ? "Pin" : "Pinned"}</span>
                            </>
                          )}
                        </div>
                        {showSenderName && (
                          <p className={`mt-1 text-[11.5px] leading-[1.45] ${inkMuted}`}>
                            From: <span className={`font-medium ${inkSecondary}`}>{senderName.trim() || DEFAULT_SENDER_NAME}</span>
                          </p>
                        )}
                        <p className={`mt-1.5 text-[13.5px] font-semibold leading-[1.5] break-words ${title.trim() ? inkPrimary : inkMuted}`}>
                          {title.trim() || (mm ? "ခေါင်းစဉ် နမူနာ" : "Sample notice title")}
                        </p>
                        <p className={`mt-1 whitespace-pre-wrap text-[12.5px] leading-[1.65] break-words ${body.trim() ? inkSecondary : inkMuted}`}>
                          {body.trim() || (mm ? "ဒီနေရာတွင် သင်ရေးထားသော စာသား ပေါ်လာပါမည်။" : "Your message text will appear here.")}
                        </p>
                        {urlCheck.valid && urlCheck.url && (
                          <span className={`mt-2 inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-medium ${tonalPill}`}>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                            <span className="truncate">{urlCheck.url}</span>
                          </span>
                        )}
                        <p className={`mt-2 text-[11.5px] leading-[1.45] ${inkMuted}`}>
                          {sendWebPush ? (mm ? "Closed-app Push ပါ" : "Closed-app push on") : (mm ? "In-app သာ" : "In-app only")} · {mm ? "ယခု" : "now"}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {feedback && (
                  <div
                    role={feedback.kind === "err" ? "alert" : "status"}
                    className={`flex items-start gap-2 rounded-2xl px-4 py-3 text-[12px] leading-[1.6] ${
                      feedback.kind === "ok"
                        ? isLight
                          ? "bg-emerald-500/[0.1] text-emerald-800"
                          : "bg-emerald-500/[0.14] text-good"
                        : isLight
                        ? "bg-red-500/[0.1] text-[#DC2626]"
                        : "bg-[#FF453A]/[0.14] text-[#FF453A]"
                    }`}
                  >
                    {feedback.kind === "ok" ? (
                      <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <span className="min-w-0 break-words">{feedback.text}</span>
                  </div>
                )}

                <div className="space-y-2">
                  <button
                    type="submit"
                    disabled={!canSubmit}
                    className={`inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 text-[13.5px] font-semibold leading-[1.4] transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 disabled:cursor-not-allowed disabled:opacity-40 ${primaryPill}`}
                  >
                    {submitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    <span>{sendLabel}</span>
                  </button>
                  <p className={`text-center text-[11.5px] leading-[1.55] ${inkMuted}`}>
                    {sendHint}{canSubmit ? ` · Ctrl/⌘ + Enter` : ""}
                  </p>
                </div>
              </form>
            </section>

            {/* Sent notices feed */}
            <section className="liquid-glass-card lg:col-span-6 xl:col-span-7 rounded-2xl overflow-hidden">
              <div className={`space-y-3 border-b px-5 py-4 ${hairline}`}>
                <div>
                  <h2 className={`text-[15.5px] font-bold tracking-[-0.01em] leading-[1.45] ${inkPrimary}`}>{mm ? "ပို့ပြီးသား Notice များ" : "Sent notices"}</h2>
                  <p className={`mt-1 text-[12px] font-mono tabular-nums leading-[1.5] ${inkMuted}`}>
                    {mm
                      ? `စုစုပေါင်း ${counts.total} · ပြနေဆဲ ${counts.active} · Pin ${counts.pinned} · ဖျောက် ${counts.hidden}`
                      : `${counts.total} total · ${counts.active} active · ${counts.pinned} pinned · ${counts.hidden} hidden`}
                  </p>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                  <div className="relative min-w-0 flex-1">
                    <Search className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${inkMuted}`} />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={mm ? "ခေါင်းစဉ် သို့မဟုတ် စာသား ရှာရန်..." : "Search title or message..."}
                      aria-label={mm ? "Notice ရှာရန်" : "Search notices"}
                      className={`w-full rounded-full py-2 pl-10 pr-9 text-[13px] leading-[1.45] outline-none ${inputClass}`}
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => setQuery("")}
                        aria-label={mm ? "ရှာဖွေမှု ရှင်းလင်းရန်" : "Clear search"}
                        className={`absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full transition ${tonalPill}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className={`flex w-full sm:w-auto max-w-full shrink-0 items-center gap-0.5 overflow-x-auto rounded-full p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${segmentTrack}`}>
                    {filterTabs.map((tab) => {
                      const active = filter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setFilter(tab.id)}
                          className={`inline-flex h-9 sm:h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12px] font-semibold leading-[1.45] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
                            active ? "liquid-active-item" : segmentIdle
                          }`}
                        >
                          <span>{tab.label}</span>
                          <span className="font-mono text-[11px] tabular-nums opacity-65">{tab.count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {loading ? (
                <div className="space-y-4 p-5">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="flex animate-pulse items-start gap-3">
                      <div className={`h-9 w-9 shrink-0 rounded-full ${isLight ? "bg-black/[0.06]" : "bg-white/[0.08]"}`} />
                      <div className="flex-1 space-y-2">
                        <div className={`h-4 w-2/5 rounded-full ${isLight ? "bg-black/[0.07]" : "bg-white/[0.09]"}`} />
                        <div className={`h-3 w-full rounded-full ${isLight ? "bg-black/[0.05]" : "bg-white/[0.06]"}`} />
                        <div className={`h-3 w-3/5 rounded-full ${isLight ? "bg-black/[0.05]" : "bg-white/[0.06]"}`} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filtered.length === 0 ? (
                <div className="px-5 py-16 text-center">
                  <span className={`mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full ${isLight ? "bg-black/[0.045] text-[#6e6e73]" : "bg-white/[0.06] text-[#8e8e93]"}`}>
                    <Megaphone className="h-5 w-5" />
                  </span>
                  <p className={`text-[14px] font-semibold leading-[1.5] ${inkPrimary}`}>{emptyTitle}</p>
                  <p className={`mx-auto mt-1.5 max-w-xs text-[12.5px] leading-[1.65] ${inkMuted}`}>{emptyDesc}</p>
                  {(hasQuery || filter !== "all") && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setFilter("all");
                      }}
                      className={`mt-4 inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold leading-[1.4] transition ${tonalPill}`}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{mm ? "စစ်ထုတ်မှု ရှင်းလင်းရန်" : "Reset filters"}</span>
                    </button>
                  )}
                </div>
              ) : (
                <ul className={`divide-y ${divideLine}`}>
                  {filtered.map((item) => {
                    const meta = TONE_META[item.tone];
                    const Icon = meta.icon;
                    const ItemAudienceIcon = AUDIENCE_META[item.audience].icon;
                    const rowBusy = busyId === item.id;
                    return (
                      <li
                        key={item.id}
                        className={`px-5 py-4 transition-colors ${!item.active ? "opacity-65" : "opacity-100"} ${rowHover}`}
                      >
                        <div className="flex items-start gap-3">
                          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${meta.iconTint}`}>
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                              <h3 className={`text-[13.5px] font-semibold leading-[1.5] break-words ${inkPrimary}`}>{item.title}</h3>
                              <span className={`inline-flex shrink-0 items-center gap-1 font-mono text-[11.5px] tabular-nums leading-[1.45] ${inkMuted}`}>
                                <Clock className="h-3 w-3" />
                                {formatDateLabel(item.atMs)}
                              </span>
                            </div>
                            <p className={`mt-1.5 whitespace-pre-wrap text-[12.5px] leading-[1.65] break-words ${inkSecondary}`}>
                              {item.body}
                            </p>
                            {item.linkUrl && (
                              <a
                                href={item.linkUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`mt-2 inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-medium transition ${tonalPill}`}
                              >
                                <ExternalLink className="h-3 w-3 shrink-0" />
                                <span className="max-w-full sm:max-w-[260px] truncate">{item.linkUrl}</span>
                              </a>
                            )}

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                              {/* Unboxed metadata row */}
                              <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] leading-[1.45] ${inkMuted}`}>
                                <span className={`inline-flex items-center gap-1 font-semibold ${meta.accent}`}>
                                  <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${meta.dot}`} aria-hidden="true" />
                                  {mm ? meta.mm : meta.en}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1">
                                  <ItemAudienceIcon className="h-3 w-3" />
                                  {mm ? AUDIENCE_META[item.audience].mm : AUDIENCE_META[item.audience].en}
                                </span>
                                {item.pinned && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-semibold text-warn">{mm ? "Pin" : "Pinned"}</span>
                                  </>
                                )}
                                {!item.active && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{mm ? "ဖျောက်ထား" : "Hidden"}</span>
                                  </>
                                )}
                              </div>

                              {isAdmin && (
                                <div className="flex shrink-0 items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={rowBusy}
                                    onClick={() => handleReuse(item)}
                                    title={mm ? "ဒီအကြောင်းအရာနဲ့ Notice အသစ်ရေးရန်" : "Reuse as a new notice"}
                                    aria-label={mm ? "ဒီအကြောင်းအရာနဲ့ Notice အသစ်ရေးရန်" : "Reuse as a new notice"}
                                    className={`inline-flex h-9 sm:h-8 items-center justify-center gap-1 rounded-full px-3 text-[12px] font-medium transition disabled:opacity-40 ${tonalPill}`}
                                  >
                                    <CopyPlus className="h-3.5 w-3.5" />
                                    <span className="hidden sm:inline">{mm ? "ပြန်ရေး" : "Reuse"}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={rowBusy}
                                    onClick={() => void runAction(item.id, () => onTogglePin(item))}
                                    title={item.pinned ? (mm ? "Pin ဖြုတ်" : "Unpin") : (mm ? "Pin ထိုး" : "Pin")}
                                    aria-label={item.pinned ? (mm ? "Pin ဖြုတ်" : "Unpin") : (mm ? "Pin ထိုး" : "Pin")}
                                    className={`inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-full transition disabled:opacity-40 ${tonalPill}`}
                                  >
                                    {item.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={rowBusy}
                                    onClick={() => void runAction(item.id, () => onToggleActive(item))}
                                    title={item.active ? (mm ? "ဖျောက်" : "Hide") : (mm ? "ပြန်ပြ" : "Show")}
                                    aria-label={item.active ? (mm ? "ဖျောက်" : "Hide") : (mm ? "ပြန်ပြ" : "Show")}
                                    className={`inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-full transition disabled:opacity-40 ${tonalPill}`}
                                  >
                                    {item.active ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={rowBusy}
                                    onClick={() => setPendingDelete(item)}
                                    title={mm ? "ဖျက်" : "Delete"}
                                    aria-label={mm ? "ဖျက်" : "Delete"}
                                    className={`inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-full transition disabled:opacity-40 ${
                                      isLight
                                        ? "bg-black/[0.04] text-[#DC2626] hover:bg-red-500/[0.12]"
                                        : "bg-white/[0.06] text-[#FF453A] hover:bg-[#FF453A]/[0.18]"
                                    }`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        isLight={isLight}
        tone="danger"
        title={mm ? "Notice ကို ဖျက်မှာလား?" : "Delete this notice?"}
        description={
          pendingDelete
            ? mm
              ? `"${pendingDelete.title}" ကို Users App နှင့် Web အားလုံးမှ ဖျက်ပါမည်။`
              : `"${pendingDelete.title}" will be permanently removed from Users App and Web.`
            : ""
        }
        confirmLabel={mm ? "ဖျက်မည်" : "Delete"}
        cancelLabel={mm ? "မဖျက်ပါ" : "Cancel"}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          const target = pendingDelete;
          setPendingDelete(null);
          if (target) void runAction(target.id, () => onDelete(target.id));
        }}
      />
    </div>
  );
}
