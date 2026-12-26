/**
 * Closed-app alerts: what this device wants pushed to it.
 *
 * Separate from `matchAlerts.ts` on purpose. That module owns the *in-app*
 * bell list, which is per-account and survives a tab reload; this one owns the
 * *out-of-app* subscription, which is per-device and is handed to the collector
 * Worker so it can push while the browser is closed.
 *
 * The preference object is deliberately tiny and JSON-shaped so it can be
 * stored next to the other settings and re-sent on every sync without a server
 * side merge step.
 */
import type { TrackedFixtureEntry } from "./matchAlerts";
import type { PushAlertKinds, PushWatch } from "./pushAlerts";
import {
  DEFAULT_ALERT_TEMPLATES_MM,
  normalizeAlertTemplates,
  type AlertTemplates,
} from "../../lib/alertTemplates";

export interface PushPreferences {
  /** Master switch. Off means "do not subscribe this device". */
  enabled: boolean;
  /** Which transitions to push. Mirrors the in-app kinds. */
  kickoff: boolean;
  score: boolean;
  finished: boolean;
  /** 555mix opening/move alerts. Off by default: they are far more frequent. */
  odds: boolean;
  /**
   * True when this browser's push service (e.g. Desktop Edge WNS) rejected
   * subscription and fell back to open-tab OS notifications instead.
   */
  desktopFallback?: boolean;
}

export const DEFAULT_PUSH_PREFS: PushPreferences = {
  enabled: false,
  kickoff: true,
  score: true,
  finished: true,
  odds: false,
  desktopFallback: false,
};

const STORAGE_KEY = "odds_push_prefs_v1";

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

/** Tolerant read: a hand-edited or half-written row must never crash the app. */
export function normalizePushPrefs(raw: unknown): PushPreferences {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_PUSH_PREFS };
  }
  const row = raw as Record<string, unknown>;
  return {
    enabled: bool(row.enabled, DEFAULT_PUSH_PREFS.enabled),
    kickoff: bool(row.kickoff, DEFAULT_PUSH_PREFS.kickoff),
    score: bool(row.score, DEFAULT_PUSH_PREFS.score),
    finished: bool(row.finished, DEFAULT_PUSH_PREFS.finished),
    odds: bool(row.odds, DEFAULT_PUSH_PREFS.odds),
    desktopFallback: bool(row.desktopFallback, false),
  };
}

export function loadPushPrefs(): PushPreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? normalizePushPrefs(JSON.parse(raw)) : { ...DEFAULT_PUSH_PREFS };
  } catch {
    return { ...DEFAULT_PUSH_PREFS };
  }
}

export function savePushPrefs(prefs: PushPreferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* Private mode refuses writes; the in-memory copy still drives this tab. */
  }
}

/** The `kinds` block the Worker expects. */
export function pushKinds(prefs: PushPreferences): PushAlertKinds {
  return {
    kickoff: prefs.kickoff,
    score: prefs.score,
    finished: prefs.finished,
    odds: prefs.odds,
  };
}

/**
 * Every tracked fixture, in the shape the Worker stores.
 *
 * The key is the live fixture id because that is what the cron's feed lookup
 * returns; 555mix ids would never match a live-score row and would silently
 * never alert.
 */
export function buildPushWatches(tracked: Map<string, TrackedFixtureEntry>): PushWatch[] {
  const out: PushWatch[] = [];
  for (const [fixtureId, entry] of tracked) {
    if (!fixtureId) continue;
    out.push({
      key: fixtureId,
      home: entry.homeTeam,
      away: entry.awayTeam,
      league: entry.league,
      start: String(entry.fixture?.kickoff ?? ""),
    });
    // A squad-scanner surface can list hundreds of fixtures; the Worker caps
    // its work per tick, so there is no point shipping an unbounded list.
    if (out.length >= 400) break;
  }
  return out;
}

const TEMPLATES_STORAGE_KEY = "odds_alert_templates_v1";

export function loadAlertTemplates(): AlertTemplates {
  try {
    const raw = window.localStorage.getItem(TEMPLATES_STORAGE_KEY);
    return raw
      ? normalizeAlertTemplates(JSON.parse(raw), DEFAULT_ALERT_TEMPLATES_MM)
      : { ...DEFAULT_ALERT_TEMPLATES_MM };
  } catch {
    return { ...DEFAULT_ALERT_TEMPLATES_MM };
  }
}

export function saveAlertTemplates(templates: AlertTemplates): void {
  try {
    window.localStorage.setItem(
      TEMPLATES_STORAGE_KEY,
      JSON.stringify(normalizeAlertTemplates(templates, DEFAULT_ALERT_TEMPLATES_MM))
    );
  } catch {
    /* Private mode may refuse writes. */
  }
}

