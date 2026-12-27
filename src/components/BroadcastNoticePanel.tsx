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

export interface BroadcastNoticePanelProps {
  isLight: boolean;
  language: "mm" | "en";
  notices: BroadcastNotice[];
  loading: boolean;
  isAdmin: boolean;
  signedInEmail?: string | null;
  onCreate: (input: CreateBroadcastInput, opts?: { sendPush: boolean }) => Promise<string | void>;
  onTogglePin: (notice: BroadcastNotice) => Promise<void>;
  onToggleActive: (notice: BroadcastNotice) => Promise<void>;
  onDelete: (noticeId: string) => Promise<void>;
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
  accent: string;
  chip: string;
  rail: string;
  activeCard: string;
}

const TONE_META: Record<BroadcastTone, ToneMeta> = {
  info: {
    mm: "သတင်း",
    en: "Info",
    mmDesc: "သာမန် အသိပေးချက်",
    enDesc: "General update",
    icon: Info,
    accent: "text-info",
    chip: "border-info/30 bg-info/10 text-info",
    rail: "bg-info",
    activeCard: "border-info/50 bg-info/10",
  },
  important: {
    mm: "အရေးကြီး",
    en: "Important",
    mmDesc: "အာရုံစိုက်စေလိုသော အချက်",
    enDesc: "Needs attention",
    icon: Megaphone,
    accent: "text-warn",
    chip: "border-warn/30 bg-warn/10 text-warn",
    rail: "bg-warn",
    activeCard: "border-warn/50 bg-warn/10",
  },
  alert: {
    mm: "သတိပေး",
    en: "Alert",
    mmDesc: "အရေးပေါ် သတိပေးချက်",
    enDesc: "Urgent warning",
    icon: TriangleAlert,
    accent: "text-bad",
    chip: "border-bad/30 bg-bad/10 text-bad",
    rail: "bg-bad",
    activeCard: "border-bad/50 bg-bad/10",
  },
  promo: {
    mm: "ပရိုမိုးရှင်း",
    en: "Promo",
    mmDesc: "ပရိုမိုးရှင်း / အထူးအခွင့်အရေး",
    enDesc: "Promotion or bonus",
    icon: Sparkles,
    accent: "text-good",
    chip: "border-good/30 bg-good/10 text-good",
    rail: "bg-good",
    activeCard: "border-good/50 bg-good/10",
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
    mmHint: "Notice Bell၊ Users App နဲ့ Web အားလုံးဆီ ရောက်မည်။",
    enHint: "Reaches Notice Bell, Users App, and Web.",
    icon: Globe,
  },
  app: {
    mm: "Users App",
    en: "Users App",
    mmHint: "Users App ထဲက Notice Bell မှာ သာ ပြမည်။",
    enHint: "Shows in the Users App notice bell only.",
    icon: Smartphone,
  },
  web: {
    mm: "Web",
    en: "Web",
    mmHint: "Web မျက်နှာပြင်ရဲ့ Notice Bell မှာ သာ ပြမည်။",
    enHint: "Shows on the Web notice bell only.",
    icon: Monitor,
  },
  vip: {
    mm: "VIP",
    en: "VIP",
    mmHint: "VIP အဖွဲ့ဝင်များထံ သာ ဦးစားပေးပြမည်။",
    enHint: "Shown to VIP members only.",
    icon: Crown,
  },
};

const TITLE_MAX = 100;
const BODY_MAX = 600;
const LINK_MAX = 300;
const EMOJIS = ["⚽", "🔥", "🏆", "📣", "⏰", "💰", "🎯", "✅", "⚠️", "📌", "🎉", "💎"];

const DRAFT_KEY = "odds_broadcast_composer_draft_v1";

interface ComposerDraft {
  title: string;
  body: string;
  tone: BroadcastTone;
  audience: BroadcastAudience;
  linkUrl: string;
  pinned: boolean;
  sendWebPush: boolean;
}

function readComposerDraft(): Partial<ComposerDraft> {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== "object") return {};
    const out: Partial<ComposerDraft> = {};
    if (typeof parsed.title === "string") out.title = parsed.title.slice(0, TITLE_MAX);
    if (typeof parsed.body === "string") out.body = parsed.body.slice(0, BODY_MAX);
    if (
      parsed.tone === "info" ||
      parsed.tone === "important" ||
      parsed.tone === "alert" ||
      parsed.tone === "promo"
    ) {
      out.tone = parsed.tone;
    }
    if (
      parsed.audience === "all" ||
      parsed.audience === "app" ||
      parsed.audience === "web" ||
      parsed.audience === "vip"
    ) {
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

  const cardClass = isLight
    ? "bg-white border border-slate-200/90"
    : "bg-slate-900/75 border border-slate-800";
  const dividerClass = isLight ? "border-slate-200/80" : "border-slate-800";
  const titleText = isLight ? "text-slate-900" : "text-slate-100";
  const mutedText = isLight ? "text-slate-500" : "text-slate-400";
  const inputClass = isLight
    ? "bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white"
    : "bg-slate-950/70 border border-slate-800 text-slate-100 placeholder:text-slate-500 focus:border-slate-600";
  const segmentTrack = isLight ? "bg-slate-100" : "bg-slate-950/70";
  const segmentActive = isLight
    ? "bg-white text-slate-900 shadow-sm"
    : "bg-slate-800 text-slate-100";
  const segmentIdle = isLight
    ? "text-slate-600 hover:text-slate-900"
    : "text-slate-400 hover:text-slate-100";
  const neutralChip = isLight
    ? "border-slate-200 bg-slate-50 text-slate-600"
    : "border-slate-800 bg-slate-950/40 text-slate-300";
  const rowActionNeutral = isLight
    ? "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
    : "text-slate-400 hover:bg-slate-800 hover:text-slate-100";

  // Custom emojis saved in Text & Emojis → Quick emoji also appear in the composer.
  useEffect(() => {
    if (pageTab === "send") setCustomEmojis(loadCustomEmojis());
  }, [pageTab]);

  // Auto-save the composer as a local draft so a refresh never loses a half-written notice.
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
      : mutedText;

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
      ? "အားလုံးဆီ ပို့မည်"
      : `${AUDIENCE_META[audience].mm} ဆီ ပို့မည်`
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
      ? "ခေါင်းစဉ်နဲ့ စာသား ထည့်ပြီးမှ ပို့နိုင်ပါမည်။"
      : "Add a title and message to enable sending."
    : !urlCheck.valid
    ? mm
      ? "Link လိပ်စာ မှန်ကန်အောင် ပြင်ပေးပါ။"
      : "Fix the link URL to enable sending."
    : `${mm ? "ပို့မည့်နေရာ" : "Delivers to"}: ${deliveryTargets}${
        pinned ? ` · ${mm ? "Pin ထိုး" : "Pinned"}` : ""
      }${sendWebPush ? ` · ${mm ? "Closed-app Push" : "Closed-app Push"}` : ""} · Ctrl/⌘ + Enter`;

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
      const pushSummary = await onCreate(
        {
          title: cleanTitle,
          body: cleanBody,
          tone,
          audience,
          linkUrl: urlCheck.url,
          pinned,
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
          ? "Notice ခေါင်းလောင်း၊ Users App နဲ့ Web အားလုံးဆီ ပို့ပြီးပါပြီ။"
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

  const runAction = async (id: string, task: () => Promise<void>) => {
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
    id: string;
    label: string;
    value: number;
    icon: IconType;
    accent: string;
  }> = [
    {
      id: "active",
      label: mm ? "ပြနေဆဲ Notice" : "Live now",
      value: counts.active,
      icon: Radio,
      accent: "text-good",
    },
    {
      id: "pinned",
      label: mm ? "Pin ထိုးထားသည်" : "Pinned",
      value: counts.pinned,
      icon: Pin,
      accent: "text-warn",
    },
    {
      id: "hidden",
      label: mm ? "ဖျောက်ထားသည်" : "Hidden",
      value: counts.hidden,
      icon: EyeOff,
      accent: "text-info",
    },
    {
      id: "total",
      label: mm ? "စုစုပေါင်း" : "Total notices",
      value: counts.total,
      icon: Inbox,
      accent: "text-info",
    },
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
      ? "ဖျောက်ထားတဲ့ Notice မရှိပါ"
      : "No hidden notices"
    : filter === "active"
    ? mm
      ? "ပြနေဆဲ Notice မရှိပါ"
      : "No active notices"
    : filter === "pinned"
    ? mm
      ? "Pin ထိုးထားတဲ့ Notice မရှိပါ"
      : "No pinned notices"
    : mm
    ? "Notice မရှိသေးပါ"
    : "No notices yet";
  const emptyDesc = hasQuery
    ? mm
      ? "အခြားစကားလုံးနဲ့ ပြန်ရှာကြည့်ပါ။"
      : "Try a different keyword or reset the filters."
    : filter !== "all"
    ? mm
      ? "အခြားစစ်ထုတ်မှုကို ရွေးကြည့်ပါ သို့မဟုတ် စစ်ထုတ်မှုကို ရှင်းလင်းပါ။"
      : "Pick another filter or clear the current filter."
    : mm
    ? "ဘယ်ဘက်က ဖောင်နဲ့ Notice အသစ်ရေးပြီး Users App & Web ဆီ ပို့နိုင်ပါတယ်။"
    : "Compose a notice on the left to reach Users App and Web.";

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Workspace tabs + access chip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={mm ? "Notice လုပ်ဆောင်ချက် ရွေးရန်" : "Notice workspace"}
          className={`inline-flex items-center gap-1 rounded-xl p-1 ${segmentTrack}`}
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
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
                  active ? segmentActive : segmentIdle
                }`}
              >
                <TabIcon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
            isAdmin
              ? isLight
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-emerald-500/30 bg-emerald-500/10 text-good"
              : isLight
              ? "border-slate-200 bg-slate-50 text-slate-500"
              : "border-slate-800 bg-slate-900 text-slate-400"
          }`}
        >
          {isAdmin ? <CircleCheck className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
          {isAdmin
            ? mm
              ? "Admin အခွင့်အရေး"
              : "Admin access"
            : mm
            ? "ကြည့်ရုံသာ"
            : "View only"}
        </span>
      </div>

      {pageTab === "templates" ? (
        <AlertTemplateEditor
          isLight={isLight}
          language={language}
          value={alertTemplates}
          onSave={onSaveAlertTemplates}
        />
      ) : (
        <>
          {/* Admin Auth Notice */}
          {!isAdmin && (
            <div
              className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl p-4 sm:p-5 ${cardClass}`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                    isLight
                      ? "border-amber-200 bg-amber-50 text-amber-800"
                      : "border-amber-500/30 bg-amber-500/10 text-warn"
                  }`}
                >
                  <ShieldAlert className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className={`text-sm font-bold ${titleText}`}>
                    {mm
                      ? "Notice ပို့ရန် Admin အကောင့်ဖြင့် ဝင်ရန် လိုအပ်သည်"
                      : "Admin sign-in required to publish"}
                  </p>
                  <p className={`text-xs mt-1 leading-relaxed ${mutedText}`}>
                    {signedInEmail
                      ? mm
                        ? `လက်ရှိအကောင့် (${signedInEmail}) က ကြည့်ရုံသာ ရပါသည်။ Notice အသစ်ပို့ရန် ${BROADCAST_ADMIN_EMAIL} ဖြင့် ဝင်ပါ။`
                        : `Signed in as ${signedInEmail} (view only). Sign in with ${BROADCAST_ADMIN_EMAIL} to send or manage notices.`
                      : mm
                      ? `Users App & Web ဆီ စိတ်ကြိုက် Notice ပို့ရန် Admin Google အကောင့် (${BROADCAST_ADMIN_EMAIL}) ဖြင့် ဝင်ပါ။`
                      : `Sign in with the admin Google account (${BROADCAST_ADMIN_EMAIL}) to send custom notices to Users App and Web.`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenSignIn}
                className={`shrink-0 inline-flex items-center justify-center whitespace-nowrap rounded-xl bg-fill px-4 py-2.5 text-xs font-bold text-on-fill shadow-sm transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50`}
              >
                {mm ? "Settings သို့ သွားရန်" : "Open Settings"}
              </button>
            </div>
          )}

          {/* Overview stat strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {statCards.map((stat) => {
              const StatIcon = stat.icon;
              return (
                <div
                  key={stat.id}
                  className={`flex items-center gap-3 rounded-2xl px-4 py-3 ${cardClass}`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                      isLight
                        ? "border-slate-200 bg-slate-50"
                        : "border-slate-800 bg-slate-950/50"
                    } ${stat.accent}`}
                  >
                    <StatIcon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className={`text-xl font-bold leading-none tabular-nums ${titleText}`}>
                      {stat.value}
                    </p>
                    <p className={`mt-1 truncate text-[11px] leading-tight ${mutedText}`}>
                      {stat.label}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Main 2-column workspace: Composer + Sent History */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Composer */}
            <section
              ref={composerRef}
              className={`lg:col-span-6 xl:col-span-5 rounded-2xl p-5 sm:p-6 space-y-5 scroll-mt-24 ${cardClass}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                      isLight
                        ? "border-slate-200 bg-slate-50 text-slate-800"
                        : "border-slate-700 bg-slate-800/80 text-slate-100"
                    }`}
                  >
                    <Megaphone className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className={`text-base font-bold tracking-tight ${titleText}`}>
                      {mm ? "Notice အသစ် ရေးပို့ရန်" : "Compose notice"}
                    </h2>
                    <p className={`text-xs mt-0.5 leading-relaxed ${mutedText}`}>
                      {mm
                        ? "ဖွင့်ထားတဲ့ Users App နဲ့ Web တိုင်းဆီ ချက်ချင်း ရောက်သွားပါမည်။"
                        : "Delivered immediately to every open Users App and Web screen."}
                    </p>
                  </div>
                </div>
                {hasContent && (
                  <button
                    type="button"
                    onClick={resetComposer}
                    title={mm ? "မူကြမ်းကို ရှင်းလင်းရန်" : "Clear draft"}
                    className={`shrink-0 inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${rowActionNeutral}`}
                  >
                    <RotateCcw className="h-3 w-3" />
                    {mm ? "ရှင်းလင်းရန်" : "Clear"}
                  </button>
                )}
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
                {/* Title */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="broadcast-title" className={`text-xs font-semibold ${titleText}`}>
                      {mm ? "ခေါင်းစဉ်" : "Title"}
                    </label>
                    <span
                      className={`text-[11px] font-mono tabular-nums ${counterClass(
                        title.length,
                        TITLE_MAX
                      )}`}
                    >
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
                    placeholder={
                      mm ? "ဥပမာ — ယနေ့ ပွဲကြီး အချိန်ဇယား" : "e.g. Tonight's slate is live"
                    }
                    className={`w-full rounded-xl px-3.5 py-2.5 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-focus/40 ${inputClass}`}
                  />
                </div>

                {/* Body */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="broadcast-body" className={`text-xs font-semibold ${titleText}`}>
                      {mm ? "စာသား" : "Message"}
                    </label>
                    <span
                      className={`text-[11px] font-mono tabular-nums ${counterClass(
                        body.length,
                        BODY_MAX
                      )}`}
                    >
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
                    placeholder={
                      mm
                        ? "User များထံ ပို့ချင်တဲ့ စာသားကို ရေးထည့်ပါ..."
                        : "Write the announcement users will see..."
                    }
                    className={`w-full resize-y min-h-[120px] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed outline-none transition focus-visible:ring-2 focus-visible:ring-focus/40 ${inputClass}`}
                  />
                </div>

                {/* Quick emoji toolbar */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className={`text-[11px] font-semibold ${mutedText}`}>
                      {mm ? "Emoji လျင်မြန်စွာ ထည့်ရန်" : "Quick emoji"}
                    </span>
                    <span className={`text-[11px] ${mutedText}`}>
                      {lastField === "title"
                        ? mm
                          ? "ခေါင်းစဉ်ထဲ ထည့်မည်"
                          : "Inserts in title"
                        : mm
                        ? "စာသားထဲ ထည့်မည်"
                        : "Inserts in message"}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => insertEmoji(emoji)}
                        aria-label={mm ? `Emoji ${emoji} ထည့်ရန်` : `Insert ${emoji}`}
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border text-base leading-none transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
                          isLight
                            ? "border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-slate-100"
                            : "border-slate-800 bg-slate-950/50 hover:border-slate-700 hover:bg-slate-800"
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
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border text-base leading-none transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
                          isLight
                            ? "border-fill/30 bg-fill/5 hover:border-fill/50 hover:bg-fill/10"
                            : "border-fill/30 bg-fill/10 hover:border-fill/50 hover:bg-fill/20"
                        }`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tone selector cards */}
                <div>
                  <p className={`text-xs font-semibold mb-1.5 ${titleText}`}>
                    {mm ? "အမျိုးအစား" : "Type"}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                          className={`relative flex items-start gap-2.5 rounded-xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/40 ${
                            active
                              ? meta.activeCard
                              : isLight
                              ? "border-slate-200 bg-slate-50/70 hover:border-slate-300"
                              : "border-slate-800 bg-slate-950/40 hover:border-slate-700"
                          }`}
                        >
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${meta.chip}`}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span
                              className={`block text-xs font-bold ${
                                active ? meta.accent : titleText
                              }`}
                            >
                              {mm ? meta.mm : meta.en}
                            </span>
                            <span
                              className={`mt-0.5 block text-[11px] leading-snug break-words ${mutedText}`}
                            >
                              {mm ? meta.mmDesc : meta.enDesc}
                            </span>
                          </span>
                          {active && (
                            <CircleCheck className={`h-4 w-4 shrink-0 ${meta.accent}`} />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Audience selector */}
                <div>
                  <p className={`text-xs font-semibold mb-1.5 ${titleText}`}>
                    {mm ? "ပို့မည့်နေရာ" : "Audience"}
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                          className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/40 ${
                            active
                              ? "border-transparent bg-fill text-on-fill shadow-sm"
                              : isLight
                              ? "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900"
                              : "border-slate-800 bg-slate-950/40 text-slate-400 hover:border-slate-700 hover:text-slate-100"
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                          <span className="whitespace-nowrap text-xs font-semibold leading-tight">
                            {mm ? meta.mm : meta.en}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className={`mt-1.5 text-[11px] leading-snug ${mutedText}`}>
                    {mm ? AUDIENCE_META[audience].mmHint : AUDIENCE_META[audience].enHint}
                  </p>
                </div>

                {/* Optional HTTPS link */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="broadcast-link" className={`text-xs font-semibold ${titleText}`}>
                      {mm ? "Link (မလိုအပ်ပါ)" : "Link (optional)"}
                    </label>
                    <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                      {linkUrl.length}/{LINK_MAX}
                    </span>
                  </div>
                  <div className="relative">
                    <Link2
                      className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${mutedText}`}
                    />
                    <input
                      id="broadcast-link"
                      type="url"
                      inputMode="url"
                      maxLength={LINK_MAX}
                      value={linkUrl}
                      onChange={(e) => setLinkUrl(e.target.value)}
                      placeholder="https://example.com"
                      className={`w-full rounded-xl pl-9 pr-10 py-2.5 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-focus/40 ${inputClass}`}
                    />
                    {linkUrl.trim() !== "" && (
                      <span className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
                        {urlCheck.valid && <CircleCheck className="h-4 w-4 text-good" />}
                        <button
                          type="button"
                          onClick={() => setLinkUrl("")}
                          aria-label={mm ? "Link ဖျက်ရန်" : "Clear link"}
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-md transition ${
                            isLight
                              ? "text-slate-400 hover:bg-slate-200 hover:text-slate-900"
                              : "text-slate-500 hover:bg-slate-800 hover:text-slate-100"
                          }`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    )}
                  </div>
                  {!urlCheck.valid && (
                    <p
                      className={`mt-1.5 flex items-start gap-1 text-[11px] font-medium ${
                        isLight ? "text-red-600" : "text-red-400"
                      }`}
                    >
                      <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>
                        {mm
                          ? "https:// ဖြင့် စတင်သော မှန်ကန်သည့် URL သာ လက်ခံပါသည်။"
                          : "Enter a valid https:// URL without spaces."}
                      </span>
                    </p>
                  )}
                </div>

                {/* Delivery options */}
                <div>
                  <p className={`text-xs font-semibold mb-1.5 ${titleText}`}>
                    {mm ? "ပို့ဆောင်မှု ရွေးချယ်စရာ" : "Delivery options"}
                  </p>
                  <div
                    className={`overflow-hidden rounded-xl border ${
                      isLight
                        ? "border-slate-200 divide-y divide-slate-200"
                        : "border-slate-800 divide-y divide-slate-800"
                    }`}
                  >
                    {/* Pin toggle */}
                    <div
                      className={`flex items-center justify-between gap-3 px-3.5 py-3 ${
                        isLight ? "bg-slate-50/60" : "bg-slate-950/30"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                            pinned
                              ? "border-warn/40 bg-warn/10 text-warn"
                              : isLight
                              ? "border-slate-200 bg-white text-slate-400"
                              : "border-slate-800 bg-slate-900 text-slate-500"
                          }`}
                        >
                          <Pin className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className={`text-xs font-bold ${titleText}`}>
                            {mm ? "ထိပ်ဆုံးတွင် Pin ထိုးထားရန်" : "Pin to top"}
                          </p>
                          <p className={`mt-0.5 text-[11px] leading-snug ${mutedText}`}>
                            {mm
                              ? "Dashboard နဲ့ Users App ထိပ်ဆုံးမှာ အမြဲပြထားမည်"
                              : "Keeps this notice at the top of Web & App"}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={pinned}
                        aria-label={mm ? "Pin ထိုးရန်" : "Pin notice"}
                        onClick={() => setPinned((prev) => !prev)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
                          pinned ? "bg-fill" : isLight ? "bg-slate-200" : "bg-slate-700"
                        }`}
                      >
                        <span
                          className={`inline-block h-5 w-5 rounded-full shadow-sm transition-transform ${
                            pinned ? "translate-x-5 bg-on-fill" : "translate-x-0 bg-white"
                          }`}
                        />
                      </button>
                    </div>

                    {/* Closed-app Web Push toggle */}
                    <div
                      className={`flex items-center justify-between gap-3 px-3.5 py-3 ${
                        isLight ? "bg-slate-50/60" : "bg-slate-950/30"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                            sendWebPush
                              ? "border-good/30 bg-good/10 text-good"
                              : isLight
                              ? "border-slate-200 bg-white text-slate-400"
                              : "border-slate-800 bg-slate-900 text-slate-500"
                          }`}
                        >
                          <BellRing className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className={`text-xs font-bold ${titleText}`}>
                            {mm ? "App ပိတ်ထားချိန်ပါ Push ပို့မည်" : "Send closed-app Web Push"}
                          </p>
                          <p className={`mt-0.5 text-[11px] leading-snug ${mutedText}`}>
                            {mm
                              ? "ဖုန်း/ကွန်ပျူတာ ပိတ်ထားလည်း အသိပေးချက် တက်စေရန်"
                              : "Also alerts subscribed devices when the app is closed"}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={sendWebPush}
                        aria-label={mm ? "Closed-app Push ပို့ရန်" : "Send Web Push"}
                        onClick={() => setSendWebPush((prev) => !prev)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
                          sendWebPush ? "bg-fill" : isLight ? "bg-slate-200" : "bg-slate-700"
                        }`}
                      >
                        <span
                          className={`inline-block h-5 w-5 rounded-full shadow-sm transition-transform ${
                            sendWebPush ? "translate-x-5 bg-on-fill" : "translate-x-0 bg-white"
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Live Preview */}
                <div className={`border-t pt-4 ${dividerClass}`}>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <p className={`text-[11px] font-semibold ${mutedText}`}>
                      {mm ? "အသုံးပြုသူမြင်ရမည့်ပုံစံ" : "Live preview"}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                        isLight
                          ? "border-slate-200 bg-slate-50 text-slate-500"
                          : "border-slate-700 bg-slate-800/60 text-slate-300"
                      }`}
                    >
                      <BellRing className="h-3 w-3" />
                      Notice Bell
                    </span>
                  </div>
                  <div
                    className={`rounded-xl p-3 ${
                      isLight ? "bg-slate-100/70" : "bg-slate-950/60"
                    }`}
                  >
                    <div
                      className={`relative overflow-hidden rounded-xl border p-3.5 shadow-xs ${
                        isLight ? "border-slate-200 bg-white" : "border-slate-800 bg-slate-900"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute inset-y-0 left-0 w-1 ${previewTone.rail}`}
                      />
                      <div className="flex items-start gap-3 pl-1.5">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${previewTone.chip}`}
                        >
                          <PreviewIcon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[11px] font-bold uppercase tracking-wider ${previewTone.accent}`}
                            >
                              {mm ? previewTone.mm : previewTone.en}
                            </span>
                            {pinned && (
                              <span
                                className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[11px] font-semibold ${previewTone.chip}`}
                              >
                                <Pin className="h-2.5 w-2.5" />
                                {mm ? "Pin" : "Pinned"}
                              </span>
                            )}
                          </div>
                          <p
                            className={`mt-0.5 text-sm font-bold leading-snug break-words ${
                              title.trim()
                                ? titleText
                                : isLight
                                ? "text-slate-400"
                                : "text-slate-500"
                            }`}
                          >
                            {title.trim() || (mm ? "ခေါင်းစဉ် နမူနာ" : "Sample notice title")}
                          </p>
                          <p
                            className={`mt-1 whitespace-pre-wrap text-xs leading-relaxed break-words ${
                              body.trim()
                                ? isLight
                                  ? "text-slate-600"
                                  : "text-slate-300"
                                : isLight
                                ? "text-slate-400"
                                : "text-slate-500"
                            }`}
                          >
                            {body.trim() ||
                              (mm
                                ? "ဒီနေရာမှာ သင်ရေးထည့်တဲ့ စာသား ပေါ်လာပါမည်။"
                                : "Your message text will appear here.")}
                          </p>
                          {urlCheck.valid && urlCheck.url && (
                            <span
                              className={`mt-2 inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
                                isLight
                                  ? "bg-slate-100 text-slate-600"
                                  : "bg-slate-800 text-slate-300"
                              }`}
                            >
                              <ExternalLink className="h-3 w-3 shrink-0" />
                              <span className="truncate">{urlCheck.url}</span>
                            </span>
                          )}
                          <div
                            className={`mt-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] ${mutedText}`}
                          >
                            <span className="inline-flex items-center gap-1">
                              <AudienceIcon className="h-3 w-3" />
                              {mm ? AUDIENCE_META[audience].mm : AUDIENCE_META[audience].en}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {sendWebPush
                                ? mm
                                  ? "Closed-app Push ပါ"
                                  : "Closed-app push on"
                                : mm
                                ? "In-app သာ"
                                : "In-app only"}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{mm ? "ယခု" : "now"}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {feedback && (
                  <div
                    role={feedback.kind === "err" ? "alert" : "status"}
                    className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium leading-relaxed ${
                      feedback.kind === "ok"
                        ? isLight
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-emerald-500/30 bg-emerald-500/10 text-good"
                        : isLight
                        ? "border-red-200 bg-red-50 text-red-700"
                        : "border-red-500/30 bg-red-500/10 text-red-300"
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
                    className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-fill px-4 py-3 text-sm font-bold text-on-fill shadow-sm transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {submitting ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    {sendLabel}
                  </button>
                  <p className={`text-center text-[11px] leading-snug ${mutedText}`}>
                    {sendHint}
                  </p>
                </div>
              </form>
            </section>

            {/* Sent History */}
            <section
              className={`lg:col-span-6 xl:col-span-7 rounded-2xl overflow-hidden ${cardClass}`}
            >
              <div className={`space-y-3 border-b px-5 py-4 ${dividerClass}`}>
                <div>
                  <h2 className={`text-base font-bold tracking-tight ${titleText}`}>
                    {mm ? "ပို့ပြီးသား Notice များ" : "Sent notices"}
                  </h2>
                  <p className={`mt-0.5 text-xs tabular-nums ${mutedText}`}>
                    {mm
                      ? `စုစုပေါင်း ${counts.total} · ပြနေဆဲ ${counts.active} · Pin ${counts.pinned} · ဖျောက် ${counts.hidden}`
                      : `${counts.total} total · ${counts.active} active · ${counts.pinned} pinned · ${counts.hidden} hidden`}
                  </p>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="relative min-w-0 flex-1">
                    <Search
                      className={`pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${mutedText}`}
                    />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={
                        mm ? "ခေါင်းစဉ် / စာသားဖြင့် ရှာရန်..." : "Search title or message..."
                      }
                      aria-label={mm ? "Notice ရှာရန်" : "Search notices"}
                      className={`w-full rounded-xl py-2 pl-8 pr-8 text-xs outline-none transition focus-visible:ring-2 focus-visible:ring-focus/40 ${inputClass}`}
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => setQuery("")}
                        aria-label={mm ? "ရှာဖွေမှု ရှင်းလင်းရန်" : "Clear search"}
                        className={`absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md transition ${
                          isLight
                            ? "text-slate-400 hover:bg-slate-200 hover:text-slate-900"
                            : "text-slate-500 hover:bg-slate-800 hover:text-slate-100"
                        }`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div
                    className={`inline-flex shrink-0 items-center gap-0.5 overflow-x-auto rounded-xl p-1 ${segmentTrack}`}
                  >
                    {filterTabs.map((tab) => {
                      const active = filter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setFilter(tab.id)}
                          className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
                            active ? segmentActive : segmentIdle
                          }`}
                        >
                          {tab.label}
                          <span
                            className={`rounded-md px-1 text-[11px] tabular-nums ${
                              active
                                ? isLight
                                  ? "bg-slate-100 text-slate-600"
                                  : "bg-slate-700 text-slate-200"
                                : "opacity-70"
                            }`}
                          >
                            {tab.count}
                          </span>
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
                      <div
                        className={`h-9 w-9 shrink-0 rounded-xl ${
                          isLight ? "bg-slate-100" : "bg-slate-800"
                        }`}
                      />
                      <div className="flex-1 space-y-2">
                        <div
                          className={`h-4 w-2/5 rounded ${
                            isLight ? "bg-slate-200" : "bg-slate-800"
                          }`}
                        />
                        <div
                          className={`h-3 w-full rounded ${
                            isLight ? "bg-slate-100" : "bg-slate-800/60"
                          }`}
                        />
                        <div
                          className={`h-3 w-3/5 rounded ${
                            isLight ? "bg-slate-100" : "bg-slate-800/60"
                          }`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filtered.length === 0 ? (
                <div className="px-5 py-14 text-center">
                  <span
                    className={`mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border ${
                      isLight
                        ? "border-slate-200 bg-slate-50 text-slate-400"
                        : "border-slate-800 bg-slate-950/50 text-slate-500"
                    }`}
                  >
                    <Megaphone className="h-5 w-5" />
                  </span>
                  <p className={`text-sm font-bold ${titleText}`}>{emptyTitle}</p>
                  <p className={`mx-auto mt-1 max-w-xs text-xs leading-relaxed ${mutedText}`}>
                    {emptyDesc}
                  </p>
                  {(hasQuery || filter !== "all") && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setFilter("all");
                      }}
                      className={`mt-4 inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
                        isLight
                          ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          : "border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
                      }`}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {mm ? "စစ်ထုတ်မှု ရှင်းလင်းရန်" : "Reset filters"}
                    </button>
                  )}
                </div>
              ) : (
                <ul className={`divide-y ${isLight ? "divide-slate-200/80" : "divide-slate-800"}`}>
                  {filtered.map((item) => {
                    const meta = TONE_META[item.tone];
                    const Icon = meta.icon;
                    const ItemAudienceIcon = AUDIENCE_META[item.audience].icon;
                    const rowBusy = busyId === item.id;
                    return (
                      <li
                        key={item.id}
                        className={`px-5 py-4 transition-colors ${
                          !item.active ? "opacity-70" : "opacity-100"
                        } ${isLight ? "hover:bg-slate-50/70" : "hover:bg-slate-950/30"}`}
                      >
                        <div className="flex items-start gap-3">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${meta.chip}`}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                              <h3
                                className={`text-sm font-bold leading-snug break-words ${titleText}`}
                              >
                                {item.title}
                              </h3>
                              <span
                                className={`inline-flex shrink-0 items-center gap-1 font-mono text-[11px] tabular-nums ${mutedText}`}
                              >
                                <Clock className="h-3 w-3" />
                                {formatDateLabel(item.atMs)}
                              </span>
                            </div>
                            <p
                              className={`mt-1.5 whitespace-pre-wrap text-xs leading-relaxed break-words ${
                                isLight ? "text-slate-600" : "text-slate-300"
                              }`}
                            >
                              {item.body}
                            </p>
                            {item.linkUrl && (
                              <a
                                href={item.linkUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`mt-2 inline-flex max-w-full items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                                  isLight
                                    ? "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:text-slate-900"
                                    : "border-slate-800 bg-slate-950/50 text-slate-300 hover:border-slate-700 hover:text-white"
                                }`}
                              >
                                <ExternalLink className="h-3 w-3 shrink-0" />
                                <span className="max-w-[240px] truncate">{item.linkUrl}</span>
                              </a>
                            )}

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${meta.chip}`}
                                >
                                  {mm ? meta.mm : meta.en}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${neutralChip}`}
                                >
                                  <ItemAudienceIcon className="h-2.5 w-2.5" />
                                  {mm
                                    ? AUDIENCE_META[item.audience].mm
                                    : AUDIENCE_META[item.audience].en}
                                </span>
                                {item.pinned && (
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${
                                      isLight
                                        ? "border-amber-200 bg-amber-50 text-amber-800"
                                        : "border-amber-500/30 bg-amber-500/10 text-warn"
                                    }`}
                                  >
                                    <Pin className="h-2.5 w-2.5" />
                                    {mm ? "Pin" : "Pinned"}
                                  </span>
                                )}
                                {!item.active && (
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${
                                      isLight
                                        ? "border-slate-200 bg-white text-slate-500"
                                        : "border-slate-700 bg-slate-900 text-slate-400"
                                    }`}
                                  >
                                    <EyeOff className="h-2.5 w-2.5" />
                                    {mm ? "ဖျောက်" : "Hidden"}
                                  </span>
                                )}
                              </div>

                              {isAdmin && (
                                <div className="flex shrink-0 items-center gap-0.5">
                                  <button
                                    type="button"
                                    disabled={rowBusy}
                                    onClick={() => handleReuse(item)}
                                    title={
                                      mm
                                        ? "ဒီအကြောင်းအရာနဲ့ Notice အသစ်ရေးရန်"
                                        : "Reuse as a new notice"
                                    }
                                    aria-label={
                                      mm
                                        ? "ဒီအကြောင်းအရာနဲ့ Notice အသစ်ရေးရန်"
                                        : "Reuse as a new notice"
                                    }
                                    className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition disabled:opacity-40 ${rowActionNeutral}`}
                                  >
                                    <CopyPlus className="h-3.5 w-3.5" />
                                    <span className="hidden sm:inline">
                                      {mm ? "ပြန်ရေး" : "Reuse"}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={rowBusy}
                                    onClick={() =>
                                      void runAction(item.id, () => onTogglePin(item))
                                    }
                                    title={
                                      item.pinned
                                        ? mm
                                          ? "Pin ဖြုတ်"
                                          : "Unpin"
                                        : mm
                                        ? "Pin ထိုး"
                                        : "Pin"
                                    }
                                    aria-label={
                                      item.pinned
                                        ? mm
                                          ? "Pin ဖြုတ်"
                                          : "Unpin"
                                        : mm
                                        ? "Pin ထိုး"
                                        : "Pin"
                                    }
                                    className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition disabled:opacity-40 ${rowActionNeutral}`}
                                  >
                                    {item.pinned ? (
                                      <PinOff className="h-3.5 w-3.5" />
                                    ) : (
                                      <Pin className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={rowBusy}
                                    onClick={() =>
                                      void runAction(item.id, () => onToggleActive(item))
                                    }
                                    title={
                                      item.active
                                        ? mm
                                          ? "ဖျောက်"
                                          : "Hide"
                                        : mm
                                        ? "ပြန်ပြ"
                                        : "Show"
                                    }
                                    aria-label={
                                      item.active
                                        ? mm
                                          ? "ဖျောက်"
                                          : "Hide"
                                        : mm
                                        ? "ပြန်ပြ"
                                        : "Show"
                                    }
                                    className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition disabled:opacity-40 ${rowActionNeutral}`}
                                  >
                                    {item.active ? (
                                      <EyeOff className="h-3.5 w-3.5" />
                                    ) : (
                                      <Eye className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={rowBusy}
                                    onClick={() => setPendingDelete(item)}
                                    title={mm ? "ဖျက်" : "Delete"}
                                    aria-label={mm ? "ဖျက်" : "Delete"}
                                    className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition disabled:opacity-40 ${
                                      isLight
                                        ? "text-red-600 hover:bg-red-50"
                                        : "text-red-400 hover:bg-red-500/10"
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
              ? `"${pendingDelete.title}" ကို Users App နဲ့ Web အားလုံးကနေ အပြီးဖျက်ပါမည်။`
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
