import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ExternalLink,
  Eye,
  EyeOff,
  Info,
  Megaphone,
  Pin,
  PinOff,
  Send,
  Sparkles,
  Trash2,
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

type HistoryFilter = "all" | "active" | "pinned" | "hidden";
type NoticePageTab = "send" | "templates";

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

const TONE_META: Record<
  BroadcastTone,
  { mm: string; en: string; lightAccent: string; darkAccent: string; icon: React.ComponentType<{ className?: string }> }
> = {
  info: {
    mm: "သတင်း",
    en: "Info",
    lightAccent: "text-sky-700",
    darkAccent: "text-sky-400",
    icon: Info,
  },
  important: {
    mm: "အရေးကြီး",
    en: "Important",
    lightAccent: "text-amber-700",
    darkAccent: "text-amber-400",
    icon: Megaphone,
  },
  alert: {
    mm: "သတိပေး",
    en: "Alert",
    lightAccent: "text-rose-700",
    darkAccent: "text-rose-400",
    icon: AlertTriangle,
  },
  promo: {
    mm: "ပရိုမိုးရှင်း",
    en: "Promo",
    lightAccent: "text-emerald-700",
    darkAccent: "text-emerald-400",
    icon: Sparkles,
  },
};

const AUDIENCE_LABEL: Record<BroadcastAudience, { mm: string; en: string }> = {
  all: { mm: "အားလုံး", en: "All" },
  app: { mm: "Users App", en: "Users App" },
  web: { mm: "Web", en: "Web" },
  vip: { mm: "VIP", en: "VIP" },
};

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
  const [pageTab, setPageTab] = useState<NoticePageTab>("send");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tone, setTone] = useState<BroadcastTone>("important");
  const [audience, setAudience] = useState<BroadcastAudience>("all");
  const [linkUrl, setLinkUrl] = useState("");
  const [pinned, setPinned] = useState(false);
  const [sendWebPush, setSendWebPush] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<BroadcastNotice | null>(null);
  const [filter, setFilter] = useState<HistoryFilter>("all");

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
    return notices.filter((item) => {
      if (filter === "active") return item.active;
      if (filter === "pinned") return item.pinned;
      if (filter === "hidden") return !item.active;
      return true;
    });
  }, [notices, filter]);

  const urlCheck = useMemo(() => sanitizeBroadcastUrl(linkUrl), [linkUrl]);
  const previewTone = TONE_META[tone];
  const PreviewIcon = previewTone.icon;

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

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Top workspace tab switcher */}
      <div
        role="tablist"
        aria-label={mm ? "Notice လုပ်ဆောင်ချက် ရွေးရန်" : "Notice workspace"}
        className={`inline-flex items-center gap-1 rounded-xl p-1 ${segmentTrack}`}
      >
        {(
          [
            { id: "send" as const, label: mm ? "Notice ပို့ရန်" : "Send Notice" },
            {
              id: "templates" as const,
              label: mm ? "စာသား & Emoji" : "Text & Emojis",
            },
          ] as const
        ).map((tab) => {
          const active = pageTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setPageTab(tab.id)}
              className={`whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold transition ${
                active ? segmentActive : segmentIdle
              }`}
            >
              {tab.label}
            </button>
          );
        })}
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
          className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl p-4 ${cardClass}`}
        >
          <div className="min-w-0">
            <p className={`text-sm font-semibold ${titleText}`}>
              {mm ? "Admin အကောင့်ဖြင့် ဝင်ရန် လိုအပ်သည်" : "Admin sign-in required to publish"}
            </p>
            <p className={`text-xs mt-0.5 leading-relaxed ${mutedText}`}>
              {signedInEmail
                ? mm
                  ? `လက်ရှိအကောင့် (${signedInEmail}) က ကြည့်ရုံသာ ရပါသည်။ Notice အသစ်ပို့ရန် ${BROADCAST_ADMIN_EMAIL} ဖြင့် ဝင်ပါ။`
                  : `Signed in as ${signedInEmail} (view only). Sign in with ${BROADCAST_ADMIN_EMAIL} to send or manage notices.`
                : mm
                  ? `Users App & Web ဆီ စိတ်ကြိုက် Notice ပို့ရန် Admin Google အကောင့် (${BROADCAST_ADMIN_EMAIL}) ဖြင့် ဝင်ပါ။`
                  : `Sign in with the admin Google account (${BROADCAST_ADMIN_EMAIL}) to send custom notices to Users App and Web.`}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSignIn}
            className={`shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition ${
              isLight
                ? "bg-slate-900 text-white hover:bg-slate-800"
                : "bg-slate-100 text-slate-900 hover:bg-white"
            }`}
          >
            {mm ? "Settings သွားရန်" : "Open Settings"}
          </button>
        </div>
      )}

      {/* Main 2-column workspace: Composer + Sent History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Composer */}
        <section className={`lg:col-span-5 rounded-2xl p-5 space-y-5 ${cardClass}`}>
          <div>
            <h2 className={`text-base font-bold tracking-tight ${titleText}`}>
              {mm ? "Notice အသစ် ရေးပို့ရန်" : "Compose notice"}
            </h2>
            <p className={`text-xs mt-1 leading-relaxed ${mutedText}`}>
              {mm
                ? "ဖွင့်ထားတဲ့ Users App နဲ့ Web တိုင်းဆီ ချက်ချင်း ရောက်သွားပါမည်။"
                : "Delivers immediately to open Users App and Web screens."}
            </p>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {/* Title */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label htmlFor="broadcast-title" className={`text-xs font-semibold ${titleText}`}>
                  {mm ? "ခေါင်းစဉ်" : "Title"}
                </label>
                <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                  {title.length}/100
                </span>
              </div>
              <input
                id="broadcast-title"
                type="text"
                maxLength={100}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  mm ? "ဥပမာ — ယနေ့ ပွဲကြီး အချိန်ဇယား" : "e.g. Tonight's slate is live"
                }
                className={`w-full rounded-xl px-3.5 py-2.5 text-sm outline-none transition ${inputClass}`}
              />
            </div>

            {/* Body */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label htmlFor="broadcast-body" className={`text-xs font-semibold ${titleText}`}>
                  {mm ? "စာသား" : "Message"}
                </label>
                <span className={`text-[11px] font-mono tabular-nums ${mutedText}`}>
                  {body.length}/600
                </span>
              </div>
              <textarea
                id="broadcast-body"
                rows={4}
                maxLength={600}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={
                  mm
                    ? "User များထံ ပို့ချင်တဲ့ စာသားကို ရေးထည့်ပါ..."
                    : "Write the announcement users will see..."
                }
                className={`w-full resize-none rounded-xl px-3.5 py-2.5 text-sm leading-relaxed outline-none transition ${inputClass}`}
              />
            </div>

            {/* Tone segmented control */}
            <div>
              <p className={`text-xs font-semibold mb-1.5 ${titleText}`}>
                {mm ? "အမျိုးအစား" : "Type"}
              </p>
              <div className={`grid grid-cols-4 gap-1 p-1 rounded-xl ${segmentTrack}`}>
                {(["info", "important", "alert", "promo"] as const).map((key) => {
                  const active = tone === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTone(key)}
                      className={`whitespace-nowrap rounded-lg px-2 py-2 text-xs font-semibold transition ${
                        active ? segmentActive : segmentIdle
                      }`}
                    >
                      {mm ? TONE_META[key].mm : TONE_META[key].en}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Audience segmented control */}
            <div>
              <p className={`text-xs font-semibold mb-1.5 ${titleText}`}>
                {mm ? "ပို့မည့်နေရာ" : "Audience"}
              </p>
              <div className={`grid grid-cols-4 gap-1 p-1 rounded-xl ${segmentTrack}`}>
                {(["all", "app", "web", "vip"] as const).map((key) => {
                  const active = audience === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setAudience(key)}
                      className={`whitespace-nowrap rounded-lg px-2 py-2 text-xs font-semibold transition ${
                        active ? segmentActive : segmentIdle
                      }`}
                    >
                      {mm ? AUDIENCE_LABEL[key].mm : AUDIENCE_LABEL[key].en}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional HTTPS link */}
            <div>
              <label htmlFor="broadcast-link" className={`block text-xs font-semibold mb-1.5 ${titleText}`}>
                {mm ? "Link (Optional · https://)" : "Link URL (optional, https://)"}
              </label>
              <input
                id="broadcast-link"
                type="url"
                maxLength={300}
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://example.com"
                className={`w-full rounded-xl px-3.5 py-2.5 text-sm outline-none transition ${inputClass}`}
              />
              {!urlCheck.valid && (
                <p className={`mt-1 text-[11px] font-medium ${isLight ? "text-rose-600" : "text-rose-400"}`}>
                  {mm ? "https:// ဖြင့် စတင်သော URL သာ လက်ခံပါသည်။" : "Only valid https:// URLs are allowed."}
                </p>
              )}
            </div>

            {/* Pin toggle */}
            <div className={`flex items-center justify-between gap-3 pt-3 border-t ${dividerClass}`}>
              <div className="min-w-0">
                <p className={`text-sm font-semibold ${titleText}`}>
                  {mm ? "အပေါ်ဆုံးမှာ Pin ထိုးထားရန်" : "Pin to top"}
                </p>
                <p className={`text-[11px] ${mutedText}`}>
                  {mm ? "Dashboard နဲ့ Users App ထိပ်ဆုံးမှာ အမြဲပြထားမည်" : "Keeps this notice at the top of Web & App"}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={pinned}
                aria-label={mm ? "Pin ထိုးရန်" : "Pin notice"}
                onClick={() => setPinned((prev) => !prev)}
                className={`relative inline-flex h-[30px] w-[50px] shrink-0 items-center rounded-full p-[2px] transition-colors ${
                  pinned ? "bg-emerald-500" : isLight ? "bg-slate-200" : "bg-slate-700"
                }`}
              >
                <span
                  className={`inline-block h-[26px] w-[26px] rounded-full bg-white shadow-sm transition-transform ${
                    pinned ? "translate-x-[20px]" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            {/* Closed-app Web Push toggle */}
            <div className={`flex items-center justify-between gap-3 pt-3 border-t ${dividerClass}`}>
              <div className="min-w-0">
                <p className={`text-sm font-semibold ${titleText}`}>
                  {mm ? "App ပိတ်ထားချိန်ပါ Push ပို့မည်" : "Send closed-app Web Push"}
                </p>
                <p className={`text-[11px] ${mutedText}`}>
                  {mm
                    ? "ဖုန်း/ကွန်ပျူတာ ပိတ်ထားလည်း အသိပေးချက် တက်စေရန်"
                    : "Also alerts subscribed devices when the app is closed"}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={sendWebPush}
                aria-label={mm ? "Closed-app Push ပို့ရန်" : "Send Web Push"}
                onClick={() => setSendWebPush((prev) => !prev)}
                className={`relative inline-flex h-[30px] w-[50px] shrink-0 items-center rounded-full p-[2px] transition-colors ${
                  sendWebPush ? "bg-emerald-500" : isLight ? "bg-slate-200" : "bg-slate-700"
                }`}
              >
                <span
                  className={`inline-block h-[26px] w-[26px] rounded-full bg-white shadow-sm transition-transform ${
                    sendWebPush ? "translate-x-[20px]" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            {/* Live Preview */}
            <div className={`pt-3 border-t ${dividerClass}`}>
              <p className={`text-[11px] font-semibold mb-2 ${mutedText}`}>
                {mm ? "အသုံးပြုသူမြင်ရမည့်ပုံစံ" : "Live preview"}
              </p>
              <div
                className={`rounded-xl px-3.5 py-3 ${
                  isLight ? "bg-slate-50" : "bg-slate-950/60"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <PreviewIcon
                    className={`h-4 w-4 mt-0.5 shrink-0 ${
                      isLight ? previewTone.lightAccent : previewTone.darkAccent
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className={`text-xs font-bold leading-snug ${titleText}`}>
                      {title.trim() || (mm ? "ခေါင်းစဉ် နမူနာ" : "Sample notice title")}
                    </p>
                    <p className={`text-xs mt-1 leading-relaxed whitespace-pre-wrap ${mutedText}`}>
                      {body.trim() ||
                        (mm
                          ? "ဒီနေရာမှာ သင်ရေးထည့်တဲ့ စာသား ပေါ်လာပါမည်။"
                          : "Your message text will appear here.")}
                    </p>
                    <div className={`mt-2 flex flex-wrap items-center gap-1.5 text-[11px] ${mutedText}`}>
                      <span>{mm ? previewTone.mm : previewTone.en}</span>
                      <span aria-hidden="true">·</span>
                      <span>{mm ? AUDIENCE_LABEL[audience].mm : AUDIENCE_LABEL[audience].en}</span>
                      {pinned && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{mm ? "Pinned" : "Pinned"}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {feedback && (
              <p
                className={`text-xs font-medium leading-snug ${
                  feedback.kind === "ok"
                    ? isLight
                      ? "text-emerald-700"
                      : "text-emerald-400"
                    : isLight
                      ? "text-rose-600"
                      : "text-rose-400"
                }`}
              >
                {feedback.text}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || !isAdmin}
              className={`w-full inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold transition disabled:opacity-50 ${
                isLight
                  ? "bg-slate-900 text-white hover:bg-slate-800"
                  : "bg-slate-100 text-slate-900 hover:bg-white"
              }`}
            >
              <Send className="h-4 w-4" />
              {submitting
                ? mm
                  ? "ပို့နေသည်…"
                  : "Sending…"
                : mm
                  ? "Users App & Web ဆီ ပို့မည်"
                  : "Send to Users App & Web"}
            </button>
          </form>
        </section>

        {/* Sent History */}
        <section className={`lg:col-span-7 rounded-2xl overflow-hidden ${cardClass}`}>
          <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-4 border-b ${dividerClass}`}>
            <div>
              <h2 className={`text-base font-bold tracking-tight ${titleText}`}>
                {mm ? "ပို့ပြီးသား Notice များ" : "Sent notices"}
              </h2>
              <p className={`text-xs mt-0.5 tabular-nums ${mutedText}`}>
                {mm
                  ? `စုစုပေါင်း ${counts.total} · ဖွင့်ထား ${counts.active} · Pin ${counts.pinned}`
                  : `${counts.total} total · ${counts.active} active · ${counts.pinned} pinned`}
              </p>
            </div>
            <div className={`inline-flex items-center gap-1 p-1 rounded-xl shrink-0 ${segmentTrack}`}>
              {(
                [
                  { id: "all", mm: "အားလုံး", en: "All" },
                  { id: "active", mm: "ပြနေဆဲ", en: "Active" },
                  { id: "pinned", mm: "Pin", en: "Pinned" },
                  { id: "hidden", mm: "ဖျောက်", en: "Hidden" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    filter === tab.id ? segmentActive : segmentIdle
                  }`}
                >
                  {mm ? tab.mm : tab.en}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="divide-y divide-slate-200/50 dark:divide-slate-800/80">
              {[0, 1, 2].map((i) => (
                <div key={i} className="px-5 py-4 space-y-2 animate-pulse">
                  <div className={`h-4 w-44 rounded ${isLight ? "bg-slate-200" : "bg-slate-800"}`} />
                  <div className={`h-3 w-full rounded ${isLight ? "bg-slate-100" : "bg-slate-800/60"}`} />
                  <div className={`h-3 w-32 rounded ${isLight ? "bg-slate-100" : "bg-slate-800/60"}`} />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-5 py-14 text-center">
              <Megaphone className={`h-8 w-8 mx-auto mb-3 opacity-40 ${mutedText}`} />
              <p className={`text-sm font-semibold ${titleText}`}>
                {mm ? "Notice မရှိသေးပါ" : "No notices yet"}
              </p>
              <p className={`text-xs mt-1 ${mutedText}`}>
                {mm
                  ? "ဘယ်ဘက်ကနေ Notice အသစ်ရေးပြီး Users App & Web ဆီ ပို့နိုင်ပါတယ်။"
                  : "Compose a notice on the left to reach Users App and Web."}
              </p>
            </div>
          ) : (
            <ul className={`divide-y ${isLight ? "divide-slate-200/80" : "divide-slate-800"}`}>
              {filtered.map((item) => {
                const meta = TONE_META[item.tone];
                const Icon = meta.icon;
                const rowBusy = busyId === item.id;
                return (
                  <li
                    key={item.id}
                    className={`px-5 py-4 transition-opacity ${
                      !item.active ? "opacity-60" : "opacity-100"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <Icon
                        className={`h-4 w-4 mt-1 shrink-0 ${
                          isLight ? meta.lightAccent : meta.darkAccent
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className={`text-sm font-bold leading-snug ${titleText}`}>
                            {item.title}
                          </h3>
                          <span className={`text-[11px] font-mono tabular-nums shrink-0 ${mutedText}`}>
                            {formatDateLabel(item.atMs)}
                          </span>
                        </div>
                        <p className={`text-xs mt-1.5 leading-relaxed whitespace-pre-wrap ${mutedText}`}>
                          {item.body}
                        </p>
                        {item.linkUrl && (
                          <a
                            href={item.linkUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`mt-2 inline-flex items-center gap-1 text-xs font-medium underline underline-offset-2 ${
                              isLight ? "text-sky-700 hover:text-sky-900" : "text-sky-400 hover:text-sky-300"
                            }`}
                          >
                            <ExternalLink className="h-3 w-3 shrink-0" />
                            <span className="truncate max-w-[260px]">{item.linkUrl}</span>
                          </a>
                        )}
                        <div className={`mt-2.5 flex flex-wrap items-center justify-between gap-2`}>
                          <div className={`flex flex-wrap items-center gap-1.5 text-[11px] ${mutedText}`}>
                            <span className={isLight ? meta.lightAccent : meta.darkAccent}>
                              {mm ? meta.mm : meta.en}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{mm ? AUDIENCE_LABEL[item.audience].mm : AUDIENCE_LABEL[item.audience].en}</span>
                            {item.pinned && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{mm ? "Pinned" : "Pinned"}</span>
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
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() => void runAction(item.id, () => onTogglePin(item))}
                                title={item.pinned ? (mm ? "Pin ဖြုတ်" : "Unpin") : mm ? "Pin ထိုး" : "Pin"}
                                aria-label={item.pinned ? (mm ? "Pin ဖြုတ်" : "Unpin") : mm ? "Pin ထိုး" : "Pin"}
                                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition disabled:opacity-40 ${
                                  isLight
                                    ? "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                    : "text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                                }`}
                              >
                                {item.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                              </button>
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() => void runAction(item.id, () => onToggleActive(item))}
                                title={item.active ? (mm ? "ဖျောက်" : "Hide") : mm ? "ပြန်ပြ" : "Show"}
                                aria-label={item.active ? (mm ? "ဖျောက်" : "Hide") : mm ? "ပြန်ပြ" : "Show"}
                                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition disabled:opacity-40 ${
                                  isLight
                                    ? "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                    : "text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                                }`}
                              >
                                {item.active ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </button>
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={() => setPendingDelete(item)}
                                title={mm ? "ဖျက်" : "Delete"}
                                aria-label={mm ? "ဖျက်" : "Delete"}
                                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition disabled:opacity-40 ${
                                  isLight
                                    ? "text-rose-600 hover:bg-rose-50"
                                    : "text-rose-400 hover:bg-rose-500/10"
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
