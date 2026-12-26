import React, { useEffect, useState } from "react";
import { ChevronDown, RotateCcw, Save } from "lucide-react";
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
  titleKey: AlertTemplateField;
  bodyKey: AlertTemplateField;
  tokens: string[];
  sampleVars: Record<string, string>;
}> = [
  {
    id: "kickoff",
    labelMm: "ပွဲစ (Kick-off)",
    labelEn: "Kick-off",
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
    labelMm: "ကြေးပြောင်း (Odds)",
    labelEn: "Odds move",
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
  const [expanded, setExpanded] = useState(false);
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
      const next = `${current}${sep}${token}`.slice(0, field.endsWith("Title") ? 120 : 180);
      return { ...prev, [field]: next };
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
            ? "သိမ်းဆည်းပြီး Push Worker ဆီပါ Sync လုပ်ပြီးပါပြီ။"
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
    <div className={`rounded-2xl overflow-hidden ${cardClass}`}>
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className={`flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition ${
          isLight ? "hover:bg-slate-50" : "hover:bg-slate-800/40"
        }`}
      >
        <div className="min-w-0">
          <p className={`text-sm font-semibold ${titleText}`}>
            {mm ? "Auto Notice စာသား & Emoji ပြင်ဆင်ရန်" : "Customize Alert Text & Emojis"}
          </p>
          <p className={`text-xs mt-0.5 ${mutedText}`}>
            {mm
              ? "ပွဲစ၊ ဂိုး၊ ပွဲပြီး နဲ့ ကြေးပြောင်း သတင်းတွေမှာ ပေါ်မည့် စာသား/emoji ကို စိတ်ကြိုက်ပြင်ပါ"
              : "Edit wording and emojis used in automatic match & odds alerts"}
          </p>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform duration-200 ${mutedText} ${
            expanded ? "rotate-180" : ""
          }`}
        />
      </button>

      {expanded && (
        <div className={`border-t px-4 py-4 space-y-5 ${dividerClass}`}>
          {EVENT_CONFIG.map((cfg) => {
            const previewTitle = renderAlertTemplate(draft[cfg.titleKey], cfg.sampleVars);
            const previewBody = renderAlertTemplate(draft[cfg.bodyKey], cfg.sampleVars);
            return (
              <div
                key={cfg.id}
                className={`space-y-2.5 pb-4 border-b last:border-b-0 last:pb-0 ${dividerClass}`}
              >
                <p className={`text-xs font-bold ${titleText}`}>
                  {mm ? cfg.labelMm : cfg.labelEn}
                </p>

                <div className="space-y-2">
                  <div>
                    <label
                      htmlFor={`tpl-${cfg.titleKey}`}
                      className={`block text-[11px] font-medium mb-1 ${mutedText}`}
                    >
                      {mm ? "ခေါင်းစဉ် (Emoji ထည့်နိုင်)" : "Title (emojis supported)"}
                    </label>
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
                      className={`w-full rounded-xl px-3 py-2 text-xs outline-none transition ${inputClass}`}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`tpl-${cfg.bodyKey}`}
                      className={`block text-[11px] font-medium mb-1 ${mutedText}`}
                    >
                      {mm ? "အောက်စာသား" : "Body line"}
                    </label>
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
                      className={`w-full rounded-xl px-3 py-2 text-xs outline-none transition ${inputClass}`}
                    />
                  </div>
                </div>

                {/* Clickable token helpers */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`text-[10px] mr-0.5 ${mutedText}`}>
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
                      className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] border transition ${
                        isLight
                          ? "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          : "border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white"
                      }`}
                    >
                      {token}
                    </button>
                  ))}
                </div>

                {/* Live sample preview */}
                <div
                  className={`rounded-xl px-3 py-2 ${
                    isLight ? "bg-slate-50" : "bg-slate-950/60"
                  }`}
                >
                  <p className={`text-[11.5px] font-semibold leading-snug break-words ${titleText}`}>
                    {previewTitle || "—"}
                  </p>
                  {previewBody && (
                    <p className={`text-[11px] mt-0.5 leading-snug break-words ${mutedText}`}>
                      {previewBody}
                    </p>
                  )}
                </div>
              </div>
            );
          })}

          {savedMsg && (
            <p
              className={`text-xs font-medium ${
                isLight ? "text-emerald-700" : "text-emerald-400"
              }`}
            >
              {savedMsg}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleReset}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-semibold transition ${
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
      )}
    </div>
  );
}
