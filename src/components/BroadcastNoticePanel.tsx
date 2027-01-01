import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BellRing,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock,
  CopyPlus,
  Crown,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Info,
  Link2,
  LoaderCircle,
  Megaphone,
  Monitor,
  Pin,
  PinOff,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Smartphone,
  Smile,
  Sparkles,
  Trash2,
  TriangleAlert,
  User,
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
  icon: IconType;
  dot: string;
  accent: string;
  iconTint: string;
  activeRing: string;
}

const TONE_META: Record<BroadcastTone, ToneMeta> = {
  info: {
    mm: "သတင်း",
    en: "Info",
    icon: Info,
    dot: "bg-info",
    accent: "text-info",
    iconTint: "bg-info/12 text-info",
    activeRing: "bg-info/14 text-info ring-1 ring-info/30",
  },
  important: {
    mm: "အရေးကြီး",
    en: "Important",
    icon: CircleAlert,
    dot: "bg-warn",
    accent: "text-warn",
    iconTint: "bg-warn/12 text-warn",
    activeRing: "bg-warn/15 text-warn ring-1 ring-warn/35",
  },
  alert: {
    mm: "အရေးပေါ်",
    en: "Alert",
    icon: TriangleAlert,
    dot: "bg-[#EF4444]",
    accent: "text-[#EF4444]",
    iconTint: "bg-[#EF4444]/12 text-[#EF4444]",
    activeRing: "bg-[#EF4444]/15 text-[#EF4444] ring-1 ring-[#EF4444]/35",
  },
  promo: {
    mm: "ပရိုမိုးရှင်း",
    en: "Promo",
    icon: Sparkles,
    dot: "bg-[#10B981]",
    accent: "text-[#10B981]",
    iconTint: "bg-[#10B981]/12 text-[#10B981]",
    activeRing: "bg-[#10B981]/15 text-[#10B981] ring-1 ring-[#10B981]/35",
  },
};

interface AudienceMeta {
  mm: string;
  en: string;
  icon: IconType;
}

const AUDIENCE_META: Record<BroadcastAudience, AudienceMeta> = {
  all: { mm: "အားလုံး", en: "All", icon: Globe },
  app: { mm: "App", en: "App", icon: Smartphone },
  web: { mm: "Web", en: "Web", icon: Monitor },
  vip: { mm: "VIP", en: "VIP", icon: Crown },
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
    labelEn: "Match",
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
    labelEn: "VIP",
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
  const [senderName, setSenderName] = useState<string>(readSenderName);
  const [showSenderName, setShowSenderName] = useState<boolean>(readSenderNameEnabled);
  const [lastField, setLastField] = useState<"title" | "body">(() =>
    (initialDraft.title ?? "").trim() && !(initialDraft.body ?? "").trim() ? "title" : "body"
  );

  // Collapsible composer utility drawers so the core form fits above the fold without scrolling.
  const [openTool, setOpenTool] = useState<"emoji" | "link" | "sender" | "preview" | null>(() =>
    (initialDraft.linkUrl ?? "").trim() ? "link" : null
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
  const presetStripRef = useRef<HTMLDivElement | null>(null);
  const [presetEdges, setPresetEdges] = useState({ left: false, right: false });

  // Unified Apple Liquid Glass tokens
  const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const inkSecondary = isLight ? "text-[#48484a]" : "text-[#c7c7cc]";
  const inkMuted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const hairline = isLight ? "border-black/[0.07]" : "border-white/[0.08]";
  const divideLine = isLight ? "divide-black/[0.06]" : "divide-white/[0.07]";
  const segmentTrack = isLight ? "bg-black/[0.05]" : "bg-white/[0.065]";
  const segmentIdle = isLight
    ? "text-[#48484a] hover:text-[#111113]"
    : "text-[#c7c7cc] hover:text-white";
  const tonalBtn = isLight
    ? "bg-black/[0.05] text-[#1c1c1e] hover:bg-black/[0.09]"
    : "bg-white/[0.075] text-[#f5f5f7] hover:bg-white/[0.13]";
  const primaryBtn = isLight
    ? "bg-[#111113] text-white hover:bg-[#2c2c2e]"
    : "bg-[#f5f5f7] text-[#111113] hover:bg-white";
  const inputSurface = `border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/40 ${
    isLight
      ? "bg-black/[0.035] border-black/[0.06] text-[#111113] placeholder:text-[#6e6e73] focus:bg-white focus:border-black/[0.16]"
      : "bg-white/[0.055] border-white/[0.07] text-[#f5f5f7] placeholder:text-[#8e8e93] focus:bg-white/[0.09] focus:border-white/[0.2]"
  }`;
  const subtlePanel = isLight ? "bg-black/[0.028]" : "bg-white/[0.04]";
  const rowHover = isLight ? "hover:bg-black/[0.025]" : "hover:bg-white/[0.035]";

  useEffect(() => {
    if (pageTab === "send") setCustomEmojis(loadCustomEmojis());
  }, [pageTab]);

  useEffect(() => {
    if (pageTab !== "send") return;
    const strip = presetStripRef.current;
    if (!strip) return;

    const syncEdges = () => {
      const maxScroll = strip.scrollWidth - strip.clientWidth;
      setPresetEdges({
        left: strip.scrollLeft > 4,
        right: maxScroll > 4 && strip.scrollLeft < maxScroll - 4,
      });
    };
    syncEdges();

    const onWheel = (event: WheelEvent) => {
      if (event.shiftKey) return;
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      const maxScroll = strip.scrollWidth - strip.clientWidth;
      if (maxScroll <= 0) return;
      const next = Math.min(maxScroll, Math.max(0, strip.scrollLeft + event.deltaY));
      if (next === strip.scrollLeft) return;
      event.preventDefault();
      strip.scrollLeft = next;
    };

    strip.addEventListener("wheel", onWheel, { passive: false });
    strip.addEventListener("scroll", syncEdges, { passive: true });
    const observer = new ResizeObserver(syncEdges);
    observer.observe(strip);

    return () => {
      strip.removeEventListener("wheel", onWheel);
      strip.removeEventListener("scroll", syncEdges);
      observer.disconnect();
    };
  }, [pageTab, language, isAdmin]);

  const scrollPresets = (direction: -1 | 1) => {
    const strip = presetStripRef.current;
    if (!strip) return;
    strip.scrollBy({ left: direction * Math.max(160, strip.clientWidth * 0.7), behavior: "smooth" });
  };

  const presetEdgeFade = (side: "left" | "right") =>
    side === "left"
      ? `bg-gradient-to-r ${isLight ? "from-[#f9fafc] via-[#f9fafc]/85" : "from-[#1a1a1e] via-[#1a1a1e]/85"} to-transparent`
      : `bg-gradient-to-l ${isLight ? "from-[#f9fafc] via-[#f9fafc]/85" : "from-[#1a1a1e] via-[#1a1a1e]/85"} to-transparent`;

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
      ? "text-[#EF4444]"
      : len >= max - Math.max(10, Math.ceil(max * 0.1))
      ? "text-warn"
      : inkMuted;

  const sendLabel = submitting
    ? mm
      ? "ပို့နေသည်…"
      : "Sending…"
    : mm
    ? audience === "all"
      ? "အားလုံးသို့ ပို့မည်"
      : `${AUDIENCE_META[audience].mm} သို့ ပို့မည်`
    : audience === "all"
    ? "Send to all"
    : `Send to ${AUDIENCE_META[audience].en}`;

  const canSubmit =
    isAdmin && !submitting && Boolean(title.trim()) && Boolean(body.trim()) && urlCheck.valid;

  const toggleTool = (tool: "emoji" | "link" | "sender" | "preview") => {
    setOpenTool((cur) => (cur === tool ? null : tool));
  };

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
    setOpenTool(null);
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
      if (v.body === "") bodyRef.current?.focus();
      else titleRef.current?.focus();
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
      titleRef.current?.focus();
      return;
    }
    if (!cleanBody) {
      setFeedback({
        kind: "err",
        text: mm ? "ပို့မည့် စာသား ထည့်ပေးပါ။" : "Please enter a message.",
      });
      bodyRef.current?.focus();
      return;
    }
    if (!urlCheck.valid) {
      setOpenTool("link");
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
      setOpenTool(null);
      setFilter("all");
      setQuery("");
      setFeedback({
        kind: "ok",
        text: pushSummary
          ? pushSummary
          : mm
          ? "Notice ကို Users App နှင့် Web သို့ ပို့ပြီးပါပြီ။"
          : "Sent live to Users App and Web.",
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
    setOpenTool(item.linkUrl.trim() ? "link" : null);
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
      titleRef.current?.focus();
    });
  };

  const pageTabs = [
    { id: "send" as const, label: mm ? "Notice ပို့ရန်" : "Send notice", icon: Send },
    { id: "templates" as const, label: mm ? "စာသား & Emoji" : "Text & Emojis", icon: Smile },
  ];

  const filterTabs: Array<{ id: HistoryFilter; label: string; count: number }> = [
    { id: "all", label: mm ? "အားလုံး" : "All", count: counts.total },
    { id: "active", label: mm ? "ပြနေဆဲ" : "Live", count: counts.active },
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
    ? "ဘယ်ဘက်မှ Notice အသစ် ရေးပြီး ပို့နိုင်ပါသည်။"
    : "Compose a notice on the left to reach Users App and Web.";

  const hasLink = Boolean(linkUrl.trim());
  const toolButtonClass = (active: boolean, warn = false) =>
    `inline-flex h-9 sm:h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
      warn
        ? "bg-[#EF4444]/14 text-[#EF4444] ring-1 ring-[#EF4444]/30"
        : active
        ? "liquid-active-item"
        : tonalBtn
    }`;

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* Compact top bar: segmented tab switch + quiet inline access note */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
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
                className={`min-w-0 flex-1 sm:flex-none inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[12.5px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
                  active ? "liquid-active-item" : segmentIdle
                }`}
              >
                <TabIcon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <span className={`inline-flex items-center gap-1.5 text-[12px] font-medium ${isAdmin ? "text-[#10B981]" : inkMuted}`}>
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
            <div className="liquid-glass-card flex flex-col gap-3 rounded-2xl px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3 min-w-0">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${isLight ? "bg-amber-500/[0.12] text-amber-700" : "bg-amber-500/[0.16] text-warn"}`}>
                  <ShieldAlert className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className={`text-[13px] font-semibold leading-[1.45] ${inkPrimary}`}>
                    {mm ? "Notice ပို့ရန် Admin အကောင့်ဖြင့် ဝင်ရန် လိုအပ်သည်" : "Admin sign-in required to send notices"}
                  </p>
                  <p className={`mt-0.5 text-[12px] leading-[1.5] ${inkMuted}`}>
                    {mm
                      ? `Users App နှင့် Web သို့ ပို့ရန် ${BROADCAST_ADMIN_EMAIL} ဖြင့် ဝင်ပါ။`
                      : `Sign in as ${BROADCAST_ADMIN_EMAIL} to publish notices.`}
                    {signedInEmail ? ` (${signedInEmail})` : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenSignIn}
                className={`inline-flex h-9 shrink-0 items-center justify-center rounded-full px-4 text-[12.5px] font-semibold whitespace-nowrap transition active:scale-[0.98] ${primaryBtn}`}
              >
                {mm ? "Google ဖြင့် ဝင်ရန်" : "Sign in"}
              </button>
            </div>
          )}

          {/* Main 2-column viewport-friendly layout: compact sticky Composer + scrollable Sent feed */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
            {/* LEFT: Streamlined Composer — fits cleanly above the fold on desktop */}
            <section
              ref={composerRef}
              className="liquid-glass-card lg:col-span-6 xl:col-span-5 rounded-2xl overflow-hidden scroll-mt-20 lg:sticky lg:top-20"
            >
              {/* Header */}
              <div className={`flex items-center justify-between gap-2 border-b px-4 py-3 ${hairline}`}>
                <h2 className={`text-[15px] font-bold tracking-[-0.01em] ${inkPrimary}`}>
                  {mm ? "Notice အသစ်" : "Compose notice"}
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleTool("preview")}
                    aria-pressed={openTool === "preview"}
                    className={toolButtonClass(openTool === "preview")}
                  >
                    <Eye className="h-3.5 w-3.5 shrink-0" />
                    <span>{mm ? "အစမ်းကြည့်" : "Preview"}</span>
                  </button>
                  {hasContent && (
                    <button
                      type="button"
                      onClick={resetComposer}
                      title={mm ? "မူကြမ်းရှင်းရန်" : "Clear draft"}
                      aria-label={mm ? "မူကြမ်းရှင်းရန်" : "Clear draft"}
                      className={`inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-full transition ${tonalBtn}`}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} className="p-4 space-y-3">
                {/* Single-row quick presets with LiveScores-style scroll arrows */}
                <div className="relative w-full max-w-full min-w-0">
                  <div
                    ref={presetStripRef}
                    tabIndex={0}
                    role="group"
                    aria-label={mm ? "အမြန် Notice ပုံစံများ" : "Quick notice presets"}
                    className="flex w-full max-w-full items-center gap-1.5 overflow-x-auto overscroll-x-contain pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/60 rounded-full"
                  >
                    {PRESETS.map((preset) => {
                      const PIcon = preset.icon;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyPreset(preset)}
                          className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium whitespace-nowrap transition active:scale-[0.97] ${tonalBtn}`}
                        >
                          <PIcon className="h-3 w-3 shrink-0 opacity-75" />
                          <span>{mm ? preset.labelMm : preset.labelEn}</span>
                        </button>
                      );
                    })}
                  </div>

                  {presetEdges.left && (
                    <button
                      type="button"
                      onClick={() => scrollPresets(-1)}
                      aria-label={mm ? "ဘယ်ဘက်သို့ ရွှေ့ရန်" : "Scroll presets left"}
                      className={`absolute inset-y-0 left-0 flex w-10 items-center justify-start pl-0.5 ${presetEdgeFade("left")}`}
                    >
                      <span className="liquid-glass-card inline-flex h-7 w-7 items-center justify-center rounded-full transition-transform hover:scale-105">
                        <ChevronLeft className={`h-3.5 w-3.5 ${inkPrimary}`} strokeWidth={2.2} />
                      </span>
                    </button>
                  )}
                  {presetEdges.right && (
                    <button
                      type="button"
                      onClick={() => scrollPresets(1)}
                      aria-label={mm ? "ညာဘက်သို့ ရွှေ့ရန်" : "Scroll presets right"}
                      className={`absolute inset-y-0 right-0 flex w-10 items-center justify-end pr-0.5 ${presetEdgeFade("right")}`}
                    >
                      <span className="liquid-glass-card inline-flex h-7 w-7 items-center justify-center rounded-full transition-transform hover:scale-105">
                        <ChevronRight className={`h-3.5 w-3.5 ${inkPrimary}`} strokeWidth={2.2} />
                      </span>
                    </button>
                  )}
                </div>

                {/* Compact Type segmented strip */}
                <div
                  role="group"
                  aria-label={mm ? "အမျိုးအစား" : "Notice type"}
                  className={`grid grid-cols-4 gap-1 rounded-xl p-1 ${segmentTrack}`}
                >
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
                        className={`inline-flex h-9 sm:h-8 items-center justify-center gap-1 rounded-lg px-1.5 text-[11.5px] font-semibold whitespace-nowrap transition-all ${
                          active ? meta.activeRing : segmentIdle
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{mm ? meta.mm : meta.en}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Compact Audience segmented strip */}
                <div
                  role="group"
                  aria-label={mm ? "ပို့မည့်နေရာ" : "Audience"}
                  className={`grid grid-cols-4 gap-1 rounded-xl p-1 ${segmentTrack}`}
                >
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
                        className={`inline-flex h-9 sm:h-8 items-center justify-center gap-1.5 rounded-lg px-1.5 text-[12px] font-semibold whitespace-nowrap transition-all ${
                          active ? "liquid-active-item" : segmentIdle
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{mm ? meta.mm : meta.en}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Title input with inline counter */}
                <div className="relative">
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
                    placeholder={mm ? "ခေါင်းစဉ် — ဥပမာ ယနေ့ Odds အသစ်တင်ပြီး" : "Title — e.g. Tonight's odds are live"}
                    aria-label={mm ? "ခေါင်းစဉ်" : "Title"}
                    className={`w-full rounded-xl pl-3.5 pr-16 py-2.5 text-[13.5px] font-medium leading-[1.45] ${inputSurface}`}
                  />
                  <span
                    className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] tabular-nums ${counterClass(
                      title.length,
                      TITLE_MAX
                    )}`}
                  >
                    {title.length}/{TITLE_MAX}
                  </span>
                </div>

                {/* Message textarea with integrated bottom utility bar */}
                <div className={`rounded-xl border transition focus-within:ring-2 focus-within:ring-focus/40 ${
                  isLight
                    ? "bg-black/[0.035] border-black/[0.06] focus-within:bg-white focus-within:border-black/[0.16]"
                    : "bg-white/[0.055] border-white/[0.07] focus-within:bg-white/[0.09] focus-within:border-white/[0.2]"
                }`}>
                  <textarea
                    ref={bodyRef}
                    id="broadcast-body"
                    rows={4}
                    maxLength={BODY_MAX}
                    value={body}
                    onFocus={() => setLastField("body")}
                    onKeyDown={handleComposerKeyDown}
                    onChange={(e) => {
                      setBody(e.target.value);
                      if (feedback) setFeedback(null);
                    }}
                    placeholder={mm ? "အသုံးပြုသူများ မြင်ရမည့် စာသား ရေးပါ..." : "Write the message users will see..."}
                    aria-label={mm ? "စာသား" : "Message"}
                    className={`w-full resize-y min-h-[104px] max-h-[260px] bg-transparent px-3.5 pt-2.5 pb-1.5 text-[13.5px] leading-[1.6] outline-none placeholder:opacity-65 ${inkPrimary}`}
                  />

                  <div className={`flex flex-wrap items-center justify-between gap-2 border-t px-2.5 py-2 ${hairline}`}>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleTool("emoji")}
                        aria-pressed={openTool === "emoji"}
                        className={toolButtonClass(openTool === "emoji")}
                      >
                        <Smile className="h-3.5 w-3.5 shrink-0" />
                        <span>Emoji</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleTool("link")}
                        aria-pressed={openTool === "link"}
                        className={toolButtonClass(openTool === "link", !urlCheck.valid)}
                      >
                        <Link2 className="h-3.5 w-3.5 shrink-0" />
                        <span>Link</span>
                        {hasLink && urlCheck.valid && (
                          <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleTool("sender")}
                        aria-pressed={openTool === "sender"}
                        className={toolButtonClass(openTool === "sender")}
                      >
                        <User className="h-3.5 w-3.5 shrink-0" />
                        <span>From</span>
                        {showSenderName && (
                          <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    <span className={`font-mono text-[11px] tabular-nums pr-1 ${counterClass(body.length, BODY_MAX)}`}>
                      {body.length}/{BODY_MAX}
                    </span>
                  </div>
                </div>

                {/* Collapsible Drawer: Emoji picker */}
                {openTool === "emoji" && (
                  <div className={`rounded-xl p-2.5 space-y-2 ${subtlePanel}`}>
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className={inkMuted}>
                        {lastField === "title"
                          ? mm
                            ? "ခေါင်းစဉ်ထဲ ထည့်မည်"
                            : "Inserts into title"
                          : mm
                          ? "စာသားထဲ ထည့်မည်"
                          : "Inserts into message"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setOpenTool(null)}
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full ${tonalBtn}`}
                        aria-label={mm ? "ပိတ်ရန်" : "Close"}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => insertEmoji(emoji)}
                          aria-label={mm ? `Emoji ${emoji} ထည့်ရန်` : `Insert ${emoji}`}
                          className={`inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-lg text-base leading-none transition active:scale-95 ${tonalBtn}`}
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
                          className={`inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-lg text-base leading-none transition active:scale-95 ${tonalBtn}`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Collapsible Drawer: Optional Link */}
                {openTool === "link" && (
                  <div className={`rounded-xl p-2.5 space-y-1.5 ${subtlePanel}`}>
                    <div className="relative">
                      <Link2 className={`pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${inkMuted}`} />
                      <input
                        id="broadcast-link"
                        type="url"
                        inputMode="url"
                        maxLength={LINK_MAX}
                        value={linkUrl}
                        onChange={(e) => setLinkUrl(e.target.value)}
                        placeholder="https://example.com"
                        aria-label={mm ? "Link URL" : "Link URL"}
                        className={`w-full rounded-xl py-2 pl-9 pr-14 text-[12.5px] leading-[1.4] ${inputSurface}`}
                      />
                      {hasLink && (
                        <span className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
                          {urlCheck.valid && <CircleCheck className="h-3.5 w-3.5 text-[#10B981]" />}
                          <button
                            type="button"
                            onClick={() => setLinkUrl("")}
                            aria-label={mm ? "Link ဖျက်ရန်" : "Clear link"}
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-full ${tonalBtn}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      )}
                    </div>
                    {!urlCheck.valid ? (
                      <p className="flex items-center gap-1.5 text-[11.5px] text-[#EF4444]">
                        <CircleAlert className="h-3.5 w-3.5 shrink-0" />
                        <span>{mm ? "https:// ဖြင့် စတင်သော URL အစစ်သာ လက်ခံပါသည်။" : "Enter a valid https:// URL without spaces."}</span>
                      </p>
                    ) : (
                      <p className={`text-[11px] ${inkMuted}`}>
                        {mm ? "မထည့်လည်း ရပါသည် · https:// သာ လက်ခံသည်" : "Optional · https:// only"}
                      </p>
                    )}
                  </div>
                )}

                {/* Collapsible Drawer: Sender name */}
                {openTool === "sender" && (
                  <div className={`rounded-xl p-2.5 space-y-2 ${subtlePanel}`}>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="broadcast-sender" className={`text-[12px] font-medium ${inkSecondary}`}>
                        {mm ? "ပို့သူအမည် (From)" : "Sender name (From)"}
                      </label>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={showSenderName}
                        aria-label={mm ? "From ပြမည်" : "Show sender name"}
                        onClick={() => setShowSenderName((prev) => !prev)}
                        className={`liquid-switch focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
                          showSenderName ? "bg-[#10B981]" : isLight ? "bg-black/[0.16]" : "bg-white/[0.2]"
                        }`}
                      >
                        <span className="liquid-switch-thumb" />
                      </button>
                    </div>
                    {showSenderName && (
                      <input
                        id="broadcast-sender"
                        type="text"
                        maxLength={60}
                        value={senderName}
                        onChange={(e) => setSenderName(e.target.value.slice(0, 60))}
                        placeholder={DEFAULT_SENDER_NAME}
                        className={`w-full rounded-xl px-3 py-2 text-[12.5px] leading-[1.4] ${inputSurface}`}
                      />
                    )}
                  </div>
                )}

                {/* Collapsible Drawer: Live Notice Bell Preview */}
                {openTool === "preview" && (
                  <div className={`rounded-xl p-3 ${subtlePanel}`}>
                    <div className="flex items-start gap-2.5">
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${previewTone.iconTint}`}>
                        <PreviewIcon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className={`flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] ${inkMuted}`}>
                          <span className={`font-semibold ${previewTone.accent}`}>{mm ? previewTone.mm : previewTone.en}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <AudienceIcon className="h-3 w-3" />
                            {mm ? AUDIENCE_META[audience].mm : AUDIENCE_META[audience].en}
                          </span>
                          {pinned && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-warn">{mm ? "Pin" : "Pinned"}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{sendWebPush ? (mm ? "Push ပါ" : "Push on") : (mm ? "In-app သာ" : "In-app")}</span>
                        </div>
                        {showSenderName && (
                          <p className={`mt-0.5 text-[11px] ${inkMuted}`}>
                            From: <span className={inkSecondary}>{senderName.trim() || DEFAULT_SENDER_NAME}</span>
                          </p>
                        )}
                        <p className={`mt-1 text-[13px] font-semibold leading-[1.45] break-words ${title.trim() ? inkPrimary : inkMuted}`}>
                          {title.trim() || (mm ? "ခေါင်းစဉ် နမူနာ" : "Sample notice title")}
                        </p>
                        <p className={`mt-0.5 whitespace-pre-wrap text-[12px] leading-[1.55] break-words ${body.trim() ? inkSecondary : inkMuted}`}>
                          {body.trim() || (mm ? "ဒီနေရာတွင် စာသား ပေါ်လာပါမည်။" : "Your message will appear here.")}
                        </p>
                        {urlCheck.valid && urlCheck.url && (
                          <span className={`mt-1.5 inline-flex max-w-full items-center gap-1 text-[11px] font-medium ${inkSecondary}`}>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                            <span className="truncate">{urlCheck.url}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Compact single-row toggles: Pin to top & Closed-app Push */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={pinned}
                    onClick={() => setPinned((prev) => !prev)}
                    className={`flex h-10 items-center justify-between gap-2 rounded-xl px-3 text-[12px] font-semibold transition-colors ${
                      pinned
                        ? "bg-warn/14 text-warn ring-1 ring-warn/30"
                        : `${subtlePanel} ${inkSecondary} ${rowHover}`
                    }`}
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                      <Pin className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{mm ? "Pin ထိုး" : "Pin top"}</span>
                    </span>
                    <span className={`text-[11px] font-mono ${pinned ? "opacity-100" : "opacity-60"}`}>
                      {pinned ? "ON" : "OFF"}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={sendWebPush}
                    onClick={() => setSendWebPush((prev) => !prev)}
                    className={`flex h-10 items-center justify-between gap-2 rounded-xl px-3 text-[12px] font-semibold transition-colors ${
                      sendWebPush
                        ? "bg-[#10B981]/14 text-[#10B981] ring-1 ring-[#10B981]/30"
                        : `${subtlePanel} ${inkSecondary} ${rowHover}`
                    }`}
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                      <BellRing className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{mm ? "Push ပို့" : "Web Push"}</span>
                    </span>
                    <span className={`text-[11px] font-mono ${sendWebPush ? "opacity-100" : "opacity-60"}`}>
                      {sendWebPush ? "ON" : "OFF"}
                    </span>
                  </button>
                </div>

                {feedback && (
                  <div
                    role={feedback.kind === "err" ? "alert" : "status"}
                    className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-[12px] leading-[1.5] ${
                      feedback.kind === "ok"
                        ? "bg-[#10B981]/12 text-[#10B981]"
                        : "bg-[#EF4444]/12 text-[#EF4444]"
                    }`}
                  >
                    {feedback.kind === "ok" ? (
                      <CircleCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="min-w-0 break-words">{feedback.text}</span>
                  </div>
                )}

                {/* Always-reachable primary submit */}
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className={`inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl px-5 text-[13.5px] font-semibold transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 disabled:cursor-not-allowed disabled:opacity-40 ${primaryBtn}`}
                >
                  {submitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  <span>{sendLabel}</span>
                </button>
              </form>
            </section>

            {/* RIGHT: Compact Sent Notices Feed with independent scroll on desktop */}
            <section className="liquid-glass-card lg:col-span-6 xl:col-span-7 rounded-2xl overflow-hidden flex flex-col lg:max-h-[calc(100dvh-9.5rem)]">
              <div className={`shrink-0 space-y-2.5 border-b px-4 py-3.5 ${hairline}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className={`text-[15px] font-bold tracking-[-0.01em] ${inkPrimary}`}>
                    {mm ? "ပို့ပြီးသား Notice များ" : "Sent notices"}
                  </h2>
                  <p className={`text-[11.5px] font-mono tabular-nums ${inkMuted}`}>
                    {mm
                      ? `ပြနေဆဲ ${counts.active} · Pin ${counts.pinned} · စုစုပေါင်း ${counts.total}`
                      : `${counts.active} live · ${counts.pinned} pinned · ${counts.total} total`}
                  </p>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="relative min-w-0 flex-1">
                    <Search className={`pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${inkMuted}`} />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={mm ? "ရှာရန်..." : "Search..."}
                      aria-label={mm ? "Notice ရှာရန်" : "Search notices"}
                      className={`w-full rounded-xl py-2 pl-9 pr-8 text-[12.5px] leading-[1.4] ${inputSurface}`}
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => setQuery("")}
                        aria-label={mm ? "ရှာဖွေမှု ရှင်းလင်းရန်" : "Clear search"}
                        className={`absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full ${tonalBtn}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  <div className={`flex w-full sm:w-auto max-w-full shrink-0 items-center gap-0.5 overflow-x-auto rounded-xl p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${segmentTrack}`}>
                    {filterTabs.map((tab) => {
                      const active = filter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setFilter(tab.id)}
                          className={`inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-[11.5px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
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

              <div className="flex-1 min-h-0 lg:overflow-y-auto">
                {loading ? (
                  <div className="space-y-3 p-4">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="flex animate-pulse items-start gap-3">
                        <div className={`h-8 w-8 shrink-0 rounded-full ${isLight ? "bg-black/[0.06]" : "bg-white/[0.08]"}`} />
                        <div className="flex-1 space-y-2">
                          <div className={`h-3.5 w-2/5 rounded ${isLight ? "bg-black/[0.07]" : "bg-white/[0.09]"}`} />
                          <div className={`h-3 w-full rounded ${isLight ? "bg-black/[0.05]" : "bg-white/[0.06]"}`} />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filtered.length === 0 ? (
                  <div className="px-5 py-14 text-center">
                    <span className={`mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full ${subtlePanel} ${inkMuted}`}>
                      <Megaphone className="h-5 w-5" />
                    </span>
                    <p className={`text-[13.5px] font-semibold ${inkPrimary}`}>{emptyTitle}</p>
                    <p className={`mx-auto mt-1 max-w-xs text-[12px] leading-[1.6] ${inkMuted}`}>{emptyDesc}</p>
                    {(hasQuery || filter !== "all") && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuery("");
                          setFilter("all");
                        }}
                        className={`mt-3.5 inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold transition ${tonalBtn}`}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{mm ? "စစ်ထုတ်မှု ရှင်းရန်" : "Reset filters"}</span>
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
                          className={`px-4 py-3.5 transition-colors ${!item.active ? "opacity-60" : "opacity-100"} ${rowHover}`}
                        >
                          <div className="flex items-start gap-3">
                            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${meta.iconTint}`}>
                              <Icon className="h-4 w-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                                <h3 className={`text-[13.5px] font-semibold leading-[1.45] break-words ${inkPrimary}`}>
                                  {item.title}
                                </h3>
                                <span className={`inline-flex shrink-0 items-center gap-1 font-mono text-[11px] tabular-nums ${inkMuted}`}>
                                  <Clock className="h-3 w-3" />
                                  {formatDateLabel(item.atMs)}
                                </span>
                              </div>
                              <p className={`mt-1 whitespace-pre-wrap text-[12.5px] leading-[1.55] break-words ${inkSecondary}`}>
                                {item.body}
                              </p>
                              {item.linkUrl && (
                                <a
                                  href={item.linkUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={`mt-1.5 inline-flex max-w-full items-center gap-1 text-[11.5px] font-medium hover:underline ${inkSecondary}`}
                                >
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                  <span className="max-w-full sm:max-w-[260px] truncate">{item.linkUrl}</span>
                                </a>
                              )}

                              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                                <div className={`flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] ${inkMuted}`}>
                                  <span className={`font-semibold ${meta.accent}`}>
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
                                  <div className="flex shrink-0 items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={rowBusy}
                                      onClick={() => handleReuse(item)}
                                      title={mm ? "ပြန်ရေးရန်" : "Reuse"}
                                      aria-label={mm ? "ပြန်ရေးရန်" : "Reuse"}
                                      className={`inline-flex h-8 items-center justify-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium transition disabled:opacity-40 ${tonalBtn}`}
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
                                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition disabled:opacity-40 ${tonalBtn}`}
                                    >
                                      {item.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={rowBusy}
                                      onClick={() => void runAction(item.id, () => onToggleActive(item))}
                                      title={item.active ? (mm ? "ဖျောက်" : "Hide") : (mm ? "ပြန်ပြ" : "Show")}
                                      aria-label={item.active ? (mm ? "ဖျောက်" : "Hide") : (mm ? "ပြန်ပြ" : "Show")}
                                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition disabled:opacity-40 ${tonalBtn}`}
                                    >
                                      {item.active ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={rowBusy}
                                      onClick={() => setPendingDelete(item)}
                                      title={mm ? "ဖျက်" : "Delete"}
                                      aria-label={mm ? "ဖျက်" : "Delete"}
                                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition disabled:opacity-40 ${
                                        isLight
                                          ? "bg-black/[0.04] text-[#EF4444] hover:bg-[#EF4444]/[0.12]"
                                          : "bg-white/[0.06] text-[#EF4444] hover:bg-[#EF4444]/[0.18]"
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
              </div>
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
