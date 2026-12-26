/**
 * Shared customizable text & emoji templates for automatic match and odds alerts.
 *
 * Used identically by the browser app (desktop notifications + live toast) and
 * the Cloudflare Worker (closed-app Web Push), so every surface uses the exact
 * wording and emojis the user configured.
 */

export interface AlertTemplates {
  kickoffTitle: string;
  kickoffBody: string;
  scoreTitle: string;
  scoreBody: string;
  finishedTitle: string;
  finishedBody: string;
  oddsTitle: string;
  oddsBody: string;
}

export type AlertTemplateField = keyof AlertTemplates;

export const DEFAULT_ALERT_TEMPLATES_MM: AlertTemplates = {
  kickoffTitle: "⚽ စတင်ပြီး — {home} vs {away}",
  kickoffBody: "{league} · {score}",
  scoreTitle: "🥅 ဂိုး — {home} vs {away}",
  scoreBody: "{league} · {from} → {to} · {minute}",
  finishedTitle: "🏁 ပြီးဆုံး — {home} vs {away}",
  finishedBody: "{league} · {score}",
  oddsTitle: "📊 {kind} ပြောင်း — {home} vs {away}",
  oddsBody: "{league} · {from} → {to}",
};

export const DEFAULT_ALERT_TEMPLATES_EN: AlertTemplates = {
  kickoffTitle: "⚽ Kick-off — {home} vs {away}",
  kickoffBody: "{league} · {score}",
  scoreTitle: "🥅 Goal — {home} vs {away}",
  scoreBody: "{league} · {from} → {to} · {minute}",
  finishedTitle: "🏁 Full-time — {home} vs {away}",
  finishedBody: "{league} · {score}",
  oddsTitle: "📊 {kind} move — {home} vs {away}",
  oddsBody: "{league} · {from} → {to}",
};

export interface AlertTemplateVars {
  home?: string;
  away?: string;
  league?: string;
  score?: string;
  from?: string;
  to?: string;
  minute?: string;
  kind?: string;
}

const MAX_TITLE_LEN = 120;
const MAX_BODY_LEN = 180;

function cleanLine(value: unknown, maxLen: number): string {
  return String(value ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\u0000/g, "")
    .trim()
    .slice(0, maxLen);
}

/**
 * Validates and clamps custom alert templates.
 * Missing or blank fields fall back cleanly to defaults so an alert is never empty.
 */
export function normalizeAlertTemplates(
  raw: unknown,
  fallback: AlertTemplates = DEFAULT_ALERT_TEMPLATES_MM
): AlertTemplates {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...fallback };
  }
  const src = raw as Record<string, unknown>;
  const pick = (key: AlertTemplateField, maxLen: number): string => {
    const cleaned = cleanLine(src[key], maxLen);
    return cleaned || fallback[key];
  };
  return {
    kickoffTitle: pick("kickoffTitle", MAX_TITLE_LEN),
    kickoffBody: pick("kickoffBody", MAX_BODY_LEN),
    scoreTitle: pick("scoreTitle", MAX_TITLE_LEN),
    scoreBody: pick("scoreBody", MAX_BODY_LEN),
    finishedTitle: pick("finishedTitle", MAX_TITLE_LEN),
    finishedBody: pick("finishedBody", MAX_BODY_LEN),
    oddsTitle: pick("oddsTitle", MAX_TITLE_LEN),
    oddsBody: pick("oddsBody", MAX_BODY_LEN),
  };
}

/** Safe single-pass token replacement with separator cleanup for empty tokens. */
export function renderAlertTemplate(template: string, vars: AlertTemplateVars): string {
  const safeTemplate = cleanLine(template, MAX_BODY_LEN);
  if (!safeTemplate) return "";

  const replaced = safeTemplate.replace(/\{(home|away|league|score|from|to|minute|kind)\}/g, (_m, key) => {
    const val = vars[key as keyof AlertTemplateVars];
    return val ? String(val).trim() : "";
  });

  // Clean up dangling "·" or "—" separators when optional tokens like {league} or {minute} are blank.
  return replaced
    .replace(/\s*·\s*(?=·|$)/g, "")
    .replace(/^\s*·\s*/g, "")
    .replace(/\s*·\s*$/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s*—\s*$/g, "")
    .trim();
}

export function getDefaultAlertTemplates(language: "mm" | "en"): AlertTemplates {
  return language === "mm"
    ? { ...DEFAULT_ALERT_TEMPLATES_MM }
    : { ...DEFAULT_ALERT_TEMPLATES_EN };
}

export function parseAlertTemplatesJson(
  rawJson: unknown,
  fallback: AlertTemplates = DEFAULT_ALERT_TEMPLATES_MM
): AlertTemplates {
  if (typeof rawJson !== "string" || !rawJson.trim()) {
    return { ...fallback };
  }
  try {
    return normalizeAlertTemplates(JSON.parse(rawJson), fallback);
  } catch {
    return { ...fallback };
  }
}
