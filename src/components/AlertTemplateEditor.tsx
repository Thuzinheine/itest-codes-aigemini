import React, { useEffect, useState } from "react";
import { RotateCcw, Save } from "lucide-react";
import {
  getDefaultAlertTemplates,
  normalizeAlertTemplates,
  renderAlertTemplate,
  type AlertTemplateField,
  type AlertTemplates,
} from "../../lib/alertTemplates";

interface AlertTemplateEditorProps {
  isLight: boolean;
  language: "mm" | "en";
  value: AlertTemplates;
  onSave: (next: AlertTemplates) => Promise<boolean | void> | void;
}

type EventKey = "kickoff" | "score" | "finished" | "odds";

const EVENT_CONFIG: Array<{
  id: EventKey;
  labelMm: string;
  labelEn: string;
  descMm: string;
  descEn: string;
  titleKey: AlertTemplateField;
  bodyKey: AlertTemplateField;
  tokens: string[];
  sampleVars: Record<string, string>;
}> = [
  {
    id: "kickoff",
    labelMm: "ပွဲစ (Kick-off)",
    labelEn: "Kick-off",
    descMm: "ပွဲစတင်ချိန် အလိုအလျောက် ပို့မည့်စာသား",
    descEn: "Sent automatically when a tracked match kicks off",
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
    labelMm: "ဂိုး (Goal)",
    labelEn: "Goal",
    descMm: "ဂိုးသွင်းချိန် အလိုအလျောက် ပို့မည့်စာသား",
    descEn: "Sent automatically when the score changes",
    titleKey: "scoreTitle",
    bodyKey: "scoreBody",
    tokens: ["{home}", "{away}", "{league}", "{from}", "{to}", "{minute}"],
    sampleVars: {
      home: "Arsenal",
      away: "Chelsea",
      league: "EPL",
      from: "1 - 0",
      to: "2 - 0",
      score: "2 - 0",
      minute: "67'",
    },
  },
  {
    id: "finished",
    labelMm: "ပွဲပြီး (Full-time)",
    labelEn: "Full-time",
    descMm: "ပွဲပြီးဆုံးချိန် အလိုအလျောက် ပို့မည့်စာသား",
    descEn: "Sent automatically at full-time",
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
    labelMm: "ကြေးပြောင်း (Odds move)",
    labelEn: "Odds move",
    descMm: "555mix ကြေးပြောင်းချိန် ပေါ်မည့်စာသား",
    descEn: "Shown when 555mix odds shift",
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
    },
  },
];

export function AlertTemplateEditor({
  isLight,
  language,
  value,
  onSave,
}: AlertTemplateEditorProps) {
  const mm = language === "mm";
  const [draft, setDraft] = useState<AlertTemplates>(value);
  const [activeField, setActiveField] = useState<AlertTemplateField>("scoreTitle");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const cardClass = isLight
    ? "bg-white border border-slate-200/90"
    : "bg-slate-900/75 border border-slate-800";
  const dividerClass = isLight ? "border-slate-200/80" : "border-slate-800";
  const titleText = isLight ? "text-slate-900" : "text-slate-100";
  const mutedText = isLight ? "text-slate-500" : "text-slate-400";
  const inputClass = isLight
    ? "bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white"
    : "bg-slate-950/70 border border-slate-800 text-slate-100 placeholder:text-slate-500 focus:border-slate-600";

  const hasChanges = JSON.stringify(draft) !== JSON.stringify(value);

  const insertToken = (field: AlertTemplateField, token: string) => {
    setDraft((prev) => {
      const current = prev[field] || "";
      const sep = current && !current.endsWith(" ") ? " " : "";
      const maxLen = field.endsWith("Title") ? 120 : 180;
      return { ...prev, [field]: `${current}${sep}${token}`.slice(0, maxLen) };
    });
    setSavedMsg(null);
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedMsg(null);
    const cleaned = normalizeAlertTemplates(draft, getDefaultAlertTemplates(language));
    try {
      const synced = await onSave(cleaned);
      setDraft(cleaned);
      if (synced === true) {
        setSavedMsg(
          mm
            ? "သိမ်းဆည်းပြီး App ပိတ်ထားချိန် Push ဆီပါ Sync လုပ်ပြီးပါပြီ။"
            : "Saved and synced to closed-app Push."
        );
      } else {
        setSavedMsg(mm ? "သိမ်းဆည်းပြီးပါပြီ။" : "Saved.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setDraft(getDefaultAlertTemplates(language));
    setSavedMsg(null);
  };

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* 2x2 Template cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        {EVENT_CONFIG.map((cfg) => {
          const previewTitle = renderAlertTemplate(draft[cfg.titleKey], cfg.sampleVars);
          const previewBody = renderAlertTemplate(draft[cfg.bodyKey], cfg.sampleVars);
          return (
            <section
              key={cfg.id}
              className={`flex flex-col rounded-2xl p-5 space-y-4 ${cardClass}`}
            >
              <div>
                <h3 className={`text-sm font-bold tracking-tight ${titleText}`}>
                  {mm ? cfg.labelMm : cfg.labelEn}
                </h3>
                <p className={`text-[11.5px] mt-0.5 ${mutedText}`}>
                  {mm ? cfg.descMm : cfg.descEn}
                </p>
              </div>

              <div className="space-y-3 flex-1">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor={`tpl-${cfg.titleKey}`}
                      className={`text-xs font-semibold ${titleText}`}
                    >
                      {mm ? "ခေါင်းစဉ် (Emoji ထည့်နိုင်)" : "Title (emojis supported)"}
                    </label>
                    <span className={`font-mono text-[10.5px] tabular-nums ${mutedText}`}>
                      {draft[cfg.titleKey].length}/120
                    </span>
                  </div>
                  <input
                    id={`tpl-${cfg.titleKey}`}
                    type="text"
                    maxLength={120}
                    value={draft[cfg.titleKey]}
                    onFocus={() => setActiveField(cfg.titleKey)}
                    onChange={(e) => {
                      setDraft((prev) => ({ ...prev, [cfg.titleKey]: e.target.value }));
                      setSavedMsg(null);
                    }}
                    className={`w-full rounded-xl px-3.5 py-2.5 text-sm outline-none transition ${inputClass}`}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor={`tpl-${cfg.bodyKey}`}
                      className={`text-xs font-semibold ${titleText}`}
                    >
                      {mm ? "အောက်စာသား" : "Body line"}
                    </label>
                    <span className={`font-mono text-[10.5px] tabular-nums ${mutedText}`}>
                      {draft[cfg.bodyKey].length}/180
                    </span>
                  </div>
                  <input
                    id={`tpl-${cfg.bodyKey}`}
                    type="text"
                    maxLength={180}
                    value={draft[cfg.bodyKey]}
                    onFocus={() => setActiveField(cfg.bodyKey)}
                    onChange={(e) => {
                      setDraft((prev) => ({ ...prev, [cfg.bodyKey]: e.target.value }));
                      setSavedMsg(null);
                    }}
                    className={`w-full rounded-xl px-3.5 py-2.5 text-sm outline-none transition ${inputClass}`}
                  />
                </div>

                {/* Clickable token helpers */}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className={`text-[10.5px] mr-0.5 ${mutedText}`}>
                    {mm ? "ထည့်ရန်:" : "Insert:"}
                  </span>
                  {cfg.tokens.map((token) => (
                    <button
                      key={token}
                      type="button"
                      onClick={() => {
                        const target =
                          activeField === cfg.titleKey || activeField === cfg.bodyKey
                            ? activeField
                            : cfg.titleKey;
                        insertToken(target, token);
                      }}
                      className={`rounded-lg px-2 py-1 font-mono text-[10.5px] border transition ${
                        isLight
                          ? "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          : "border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white"
                      }`}
                    >
                      {token}
                    </button>
                  ))}
                </div>
              </div>

              {/* Live sample preview */}
              <div className={`border-t pt-3 ${dividerClass}`}>
                <p className={`text-[10.5px] font-semibold mb-1.5 ${mutedText}`}>
                  {mm ? "နမူနာ အစမ်းမြင်ကွင်း" : "Live preview"}
                </p>
                <div
                  className={`rounded-xl px-3.5 py-2.5 ${
                    isLight ? "bg-slate-50" : "bg-slate-950/60"
                  }`}
                >
                  <p className={`text-xs font-bold leading-snug break-words ${titleText}`}>
                    {previewTitle || "—"}
                  </p>
                  {previewBody && (
                    <p className={`text-[11.5px] mt-0.5 leading-snug break-words ${mutedText}`}>
                      {previewBody}
                    </p>
                  )}
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {/* Footer summary & Save/Reset bar */}
      <div
        className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl px-5 py-4 ${cardClass}`}
      >
        <div className="min-w-0">
          <h2 className={`text-sm font-bold tracking-tight ${titleText}`}>
            {mm ? "စာသား & Emoji စိတ်ကြိုက်ပြင်ဆင်ရန်" : "Customize Alert Text & Emojis"}
          </h2>
          <p className={`text-xs mt-1 leading-relaxed ${mutedText}`}>
            {mm
              ? "Auto ပို့မည့် ပွဲစ၊ ဂိုး၊ ပွဲပြီး နဲ့ ကြေးပြောင်း သတင်းတွေရဲ့ စာသား/emoji ကို ပြင်ထားနိုင်ပါတယ်။ In-App Toast၊ Desktop Notification နဲ့ Closed-app Push အားလုံးမှာ တစ်ခါတည်း အကျုံးဝင်ပါတယ်။"
              : "Edit wording and emojis for automatic match and odds alerts across Toast, Desktop Notifications, and closed-app Web Push."}
          </p>
          {savedMsg && (
            <p
              className={`mt-1.5 text-xs font-medium ${
                isLight ? "text-emerald-700" : "text-emerald-400"
              }`}
            >
              {savedMsg}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              isLight
                ? "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                : "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {mm ? "မူလအတိုင်း" : "Reset"}
          </button>

          <button
            type="button"
            disabled={saving || (!hasChanges && Boolean(savedMsg))}
            onClick={() => void handleSave()}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-semibold transition disabled:opacity-50 ${
              isLight
                ? "bg-slate-900 text-white hover:bg-slate-800"
                : "bg-slate-100 text-slate-900 hover:bg-white"
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            {saving
              ? mm
                ? "သိမ်းနေသည်…"
                : "Saving…"
              : mm
              ? "စာသား သိမ်းမည်"
              : "Save templates"}
          </button>
        </div>
      </div>
    </div>
  );
}
