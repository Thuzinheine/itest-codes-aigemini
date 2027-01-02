/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { startTransition, useCallback, useDeferredValue, useState, useEffect, useRef, useMemo } from "react";
import { createPortal, flushSync } from "react-dom";
import {
  RefreshCw,
  FileText,
  Image as ImageIcon,
  Sparkles,
  Shield,
  ShieldAlert,
  TrendingUp,
  Trash2,
  ExternalLink,
  ScanText,
  Scale,
  Globe,
  Languages,
  Moon,
  Sun,
  Key,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  X,
  History,
  CheckCheck,
  Plus,
  Pencil,
  Link2,
  Copy,
  Check,
  ZoomIn,
  Zap,
  Search,
  Menu,
  List,
  LayoutGrid,
  Download,
  Upload,
  LogOut,
  FileSpreadsheet,
  ClipboardPaste,
  LayoutDashboard,
  Radio,
  Clock3,
  Trophy,
  SlidersHorizontal,
  Bell,
  Calendar,
  Megaphone,
  User,
  Eye,
  EyeOff,
  ArrowDownAZ
} from "lucide-react";
import { Sidebar, type AppTab } from "./components/Sidebar";
import { Mix555NoticePanel, type NoticeFilter } from "./components/Mix555NoticePanel";
import {
  SettingsView,
  type SettingsDirtyMap,
  type SettingsSectionId,
} from "./components/SettingsView";
import {
  DEFAULT_NOTICE_SOUND_TONE,
  isValidNoticeSoundTone,
  playNoticeSound,
  type NoticeSoundTone,
} from "./lib/noticeSound";
import { UsersAccessPanel } from "./components/UsersAccessPanel";
import { BroadcastNoticePanel } from "./components/BroadcastNoticePanel";
import PredictionScreen, { type PredictionMarketRow } from "./components/PredictionScreen";
import { UserAppPreview } from "./components/UserAppPreview";
import {
  cloneDefaultRolePermissions,
  loadManagedMembers,
  loadRolePermissions,
  saveManagedMembers,
  saveRolePermissions,
  type ManagedMember,
  type RolePermissionMatrix,
} from "./lib/userAccessStore";
import { LiveScores } from "./components/LiveScores";
import { GlobalSearch, type SearchHit } from "./components/GlobalSearch";
import { HomeSearchOverlay } from "./components/HomeSearchOverlay";
import { GoogleSignInButton } from "./components/GoogleSignInButton";
import { BrandLogo } from "./components/BrandLogo";
import { LeagueBadge } from "./components/LeagueBadge";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { MobileSplashScreen } from "./components/MobileSplashScreen";
import { HomeGreeting } from "./components/HomeGreeting";
import {
  apiFetch,
  setApiAuthFailureHandler,
} from "./lib/apiFetch";
import {
  clearGoogleSheetsAccessToken,
  clearFirebaseIdToken,
  getGoogleSheetsAccessToken,
  getGoogleSheetsTokenExpiresAt,
  getStoredGoogleProfile,
  initGoogleSheetsAuth,
  signInWithGoogleSheets,
  signOutGoogleSheets,
  type GoogleAccountProfile,
} from "./lib/googleSheetsAuth";
import {
  createTeamRegistrySpreadsheet,
  extractSpreadsheetId,
  GoogleAuthExpiredError,
  saveTeamNamesViaGoogleSheetsApi,
} from "./lib/googleSheetsClient";
import { TeamEditorModal, type TeamEditorDraft } from "./components/TeamEditorModal";
import { MissingTeamsModal, type MissingTeamReviewRow } from "./components/MissingTeamsModal";
import { ScanAliasModal } from "./components/ScanAliasModal";
import {
  LocalScanReviewModal,
  type LocalScanMix555Option,
  type LocalScanRowFix,
} from "./components/LocalScanReviewModal";
import { Mix555TeamsPanel } from "./components/Mix555TeamsPanel";
import { TeamNameField } from "./components/TeamNameField";
import { buildAliasSaveInput } from "../lib/team-name-suggest";
import {
  buildLiveTeamNameIndex,
  leaguesLikelySame,
  linkScannedFixtures,
  describeLiveFixture,
  type LiveFixtureLike,
} from "./lib/liveFixtureLink";
import {
  buildTrackedFixturesMap,
  DEFAULT_MATCH_ALERT_PREFS,
  detectMatchEventAlerts,
  formatMatchAlertSource,
  isMatchNoticeItem,
  normalizeMatchAlertPrefs,
  resolveGoalScoreDisplay,
  type FixtureSnapshot,
  type MatchAlertPreferences,
  type MatchNoticeItem,
  type UnifiedNoticeItem,
} from "./lib/matchAlerts";
import {
  ensurePushSubscription,
  existingSubscription,
  isPushSupported,
  pushPermission,
  pushUnavailableReason,
  sendBroadcastPush,
  sendTestPush,
  showLocalDesktopNotification,
  subscribeToPush,
  syncPushWatches,
  unsubscribeFromPush,
  type PushPermissionState,
  type PushUnavailableReason,
} from "./lib/pushAlerts";
import {
  DEFAULT_PUSH_PREFS,
  buildPushWatches,
  loadAlertTemplates,
  loadPushPrefs,
  pushKinds,
  saveAlertTemplates,
  savePushPrefs,
  type PushPreferences,
} from "./lib/pushPrefs";
import {
  DEFAULT_ALERT_TEMPLATES_MM,
  normalizeAlertTemplates,
  renderAlertTemplate,
  type AlertTemplates,
} from "../lib/alertTemplates";
import {
  markSyncedNoticeRead,
  pushNewSyncedNotices,
  saveNoticeAppState,
  subscribeNoticeAppState,
  subscribeSyncedNotices,
  type NoticeAppState,
} from "./lib/noticeSyncStore";
import {
  limitPayload,
  PREF_KEYS,
  SCAN_KEYS,
  HISTORY_KEYS,
  SETTINGS_KEY as APP_SETTINGS_SYNC_KEY,
  readAppData,
  restoreLocalKeys,
  snapshotLocalKeys,
  subscribeAppData,
  writeAppData,
  type AppDataSlot,
  type AppDataSnapshot,
} from "./lib/appDataSync";
import { Mix555AdminConfigCard } from "./components/Mix555AdminConfigCard";
import {
  getAppDataLocalStamp,
  localSnapshotSupersedesRemote,
  markAppDataLocalChanged,
  snapshotContentKey,
} from "./lib/appDataSnapshot";
import {
  createBroadcastNotice,
  deleteBroadcastNotice,
  isBroadcastAdminEmail,
  loadDismissedBroadcastIds,
  loadReadBroadcastIds,
  saveDismissedBroadcastIds,
  saveReadBroadcastIds,
  subscribeBroadcastNotices,
  updateBroadcastNotice,
  type BroadcastNotice,
  type CreateBroadcastInput,
} from "./lib/broadcastNoticeStore";
import {
  buildTabHash,
  loadStoredTab,
  parseTabFromHash,
  saveStoredTab,
  type AppTabId,
} from "./lib/tabRouting";
import {
  detectSystemFont,
  resolveEffectiveFontScale,
  systemFontRatioToPercent,
  watchSystemFont,
  type SystemFontDetection,
} from "./lib/systemFontScale";
import {
  registerLiveLeagueBadges,
  rememberLeagueBadge,
  resolveCachedLeagueBadgeFile,
  sanitizeLeagueBadgeFile,
} from "./lib/leagueBadges";
import {
  buildTeamOverrideId,
  buildTeamOverrideRemap,
  findLeagueGroupIndex,
  mergeTeamRegistry,
  parseAliasesInput,
  remapTeamName,
  type TeamOverride,
} from "../lib/team-overrides";
import {
  applyRegistryAutoCorrection,
  applyStrictLocalNameNormalization,
  comparisonSkeleton,
  findMatchingLeague,
  myanmarSimilarity,
} from "../lib/myanmar-ocr-fix";
import {
  applyBaselineToScan,
  hasForeignScript,
  isValidOddsToken,
  snapshotBaselineRows,
  validateScannedRow,
  type ScanRowIssue,
} from "../lib/scan-utils";
import {
  applyApprovedLocalMix555Matches,
  enrichLocalScanWithMix555,
  findTeamInOtherLeague,
  type LocalMix555ReviewItem,
  type LocalMix555RowCheck,
} from "../lib/local-mix555-match";
import { impliedFromWaterPair, impliedFromOverUnder, formatPct } from "../lib/prediction";
import { mergeLocalRegistryWithMix555 } from "../lib/local-registry-sync";
import {
  MIX555_DEFAULT_ORDER,
  MIX555_POLL_INTERVAL_MS,
  adaptMix555Matches,
  applyMix555Poll,
  buildMix555Catalog,
  countMix555NewToday,
  formatMix555ClockFromMs,
  isMix555Order,
  mergeMix555Catalogs,
  migrateMix555CustomAliases,
  mix555CatalogToRegistry,
  mix555TeamAliasKey,
  mix555TeamSeenKey,
  normalizeMix555SyncBase,
  mix555LeagueRank,
  orderMix555Rows,
  pickMix555Highlights,
  pruneMix555History,
  mix555MoveDirection,
  summarizeMix555Change,
  summarizeMix555Moves,
  detectNewMix555Notices,
  mix555ArchiveScoreDates,
  normalizeMix555Slates,
  type Mix555CatalogLeague,
  type Mix555CatalogPayload,
  type Mix555CustomAliasMap,
  type Mix555History,
  type Mix555MarketMove,
  type Mix555MoveDirection,
  type Mix555NoticeItem,
  type Mix555Order,
  type Mix555Payload,
  type Mix555Row,
  type Mix555RowMoves,
  type Mix555SlateSummary,
  type Mix555SnapshotPayload,
} from "../lib/mix555";
import {
  loadTeamOverrides,
  readCachedTeamOverrides,
  removeTeamOverride,
  saveTeamOverride,
  subscribeFirebaseUser,
  testFirestoreConnection,
  writeCachedTeamOverrides,
} from "./lib/teamOverridesStore";
import {
  buildLiveTeamFilterSets,
  liveNameKey,
  type LiveTeamFilterSets,
  type ScannedTeamRow,
} from "./lib/liveTeamFilter";
import {
  LEGACY_TEXT_SCALE_BASELINE,
  clampFontScale,
  fontScaleToPercent,
  getTextScaleBaseline,
  migrateLegacyScaleToPercent,
  resolveFontScaleFromPercent,
} from "./lib/textScale";

interface OddsDetail {
  handicap: string;
  homeOdds: string;
  awayOdds: string;
  goalLine?: string;
  goalDown?: string;
  overOdds?: string;
  underOdds?: string;
}

/**
 * Which sheet the Scan tab is showing. `mix555` is the live feed pulled from
 * 555mix; it is a third column, never a replacement for a scanned sheet.
 */
type ScanSubTab = "local" | "online" | "mix555";

interface ScannedMatch {
  league?: string;
  time: string;
  homeTeam: string;
  awayTeam: string;
  /** Short OCR keys read alongside the team names (used for registry resolution). */
  homeShort?: string;
  awayShort?: string;
  handicap: string;
  homeOdds: string;
  awayOdds: string;
  goalLine?: string;
  overOdds?: string;
  underOdds?: string;
  /**
   * Which side carries the "↑" (the ပေါ်အသင်း, i.e. the upper/favorite team).
   * `awayHasArrow: true` = Away (right), `awayHasArrow: false` = Home (left)
   * when `arrowPicked` is true.
   */
  homeHasArrow?: boolean;
  awayHasArrow?: boolean;
  /** True when either side carries the ↑ marker (scanned or user-picked). */
  arrowPicked?: boolean;
  /** The sheet's right-hand progress column (G ↓). */
  goalDown?: string;
  /**
   * Odds before the 5:30pm update. The source sheet strikes the old price
   * through and writes the new one in red, so the app keeps both.
   */
  prevHandicap?: string;
  prevHomeOdds?: string;
  prevAwayOdds?: string;
  prevGoalLine?: string;
  prevGoalDown?: string;
  prevOverOdds?: string;
  prevUnderOdds?: string;
  /**
   * Result of the independent second read of the two team-name cells:
   * "ok" = both reads agreed, "diff" = they disagreed (check the row),
   * "unchecked" = the second read did not run.
   */
  nameCheck?: "ok" | "diff" | "unchecked";
  /** What the second read saw, kept only when it disagreed. */
  nameAltHome?: string;
  nameAltAway?: string;
  /** Validation flags from the scan pipeline (invalid price, base mismatch…). */
  scanIssues?: ScanRowIssue[];
  /** Field-level comparison against the independent second read. */
  consensusCheck?: "ok" | "diff" | "unchecked";
  consensusDiffFields?: string[];
  /**
   * Set only on rows pulled from the public 555mix feed. The numeric feed id is
   * the key its change history is stored under; the English pair is what the
   * bilingual pairing pass looks for after the Burmese names fail to match.
   */
  mix555Id?: number;
  homeTeamEn?: string;
  awayTeamEn?: string;
  leagueEn?: string;
  /** 555mix's tax tier: `true` = ပွဲကြီး (5%), `false` = ပွဲသေး (8%). */
  highTax?: boolean;
  /** Raw ISO kick-off from the feed; `time` holds the formatted clock. */
  startTime?: string;
  /**
   * Position in the 555mix API response when pulled. Kept on the row so sort
   * switches (time / big leagues) never lose the feed's own order.
   */
  mix555FeedIndex?: number;
}

interface OutcomePayoutRow {
  market: "body" | "goal";
  label: string;
  localPct: number | null;
  localAltPct?: number | null;
  onlinePct: number | null;
  diffPct: number | null;
  perspective?: "home" | "away" | "over";
}

interface MatchComparison {
  id: string;
  time: string;
  homeTeam: string;
  awayTeam: string;
  local: OddsDetail;
  online: OddsDetail;
  status: string;
  hasDiscrepancy: boolean;
  discrepancyNote: string;
  bodyGapHomeUnits?: number | null;
  bodyGapAwayUnits?: number | null;
  bodyOnlineRaw?: string | null;
  bodyFavGapUnits?: number | null;
  bodyLineDiff?: number | null;
  isClosedBody?: boolean;
  bodyOutsideLocalSpread?: boolean;
  bodyOutsideUnits?: number | null;
  goalGapOverUnits?: number | null;
  goalGapUnderUnits?: number | null;
  goalLineDiff?: number | null;
  isClosedGoal?: boolean;
  goalOutsideLocalSpread?: boolean;
  goalOutsideUnits?: number | null;
  goalOnlineRaw?: string | null;
  outcomeRows?: OutcomePayoutRow[];
  bodyGapWater?: number | null;
  goalGapWater?: number | null;
  bodyAdvantageSide?: "local" | "online" | "even" | "flip" | null;
  bodyAdvantagePct?: number | null;
  bodyFavSide?: "home" | "away" | "level" | null;
  goalAdvantageSide?: "local" | "online" | "even" | null;
  goalAdvantagePct?: number | null;
  matchMethod?: string;
}

interface ComparisonResult {
  summary: string;
  matches: MatchComparison[];
  comparedSource?: "online" | "mix555";
}

interface SavedHistoryItem {
  id: string;
  date: string;
  summary: string;
  count: number;
  result: ComparisonResult;
  localScanned: ScannedMatch[];
  onlineScanned: ScannedMatch[];
}

// Only used for the OpenRouter / OpenAI-compatible provider, never for the Gemini API.
const DEFAULT_OPENROUTER_MODEL = "google/gemini-3.8-flash";
const DEFAULT_OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
/** One saved OpenRouter connection = one key + endpoint + model bundle. */
interface OpenRouterConnection {
  id: string;
  apiKey: string;
  endpoint: string;
  model: string;
}
interface DraftOpenRouterConnection {
  /** Existing connection id while editing; null for a new connection. */
  id: string | null;
  apiKey: string;
  endpoint: string;
  model: string;
}
const MAX_OPENROUTER_CONNECTIONS = 20;
function makeConnectionId(): string {
  return `or_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
/** Payload shape accepted by the server: one key + endpoint + model per entry. */
function serializeOpenRouterConnections(connections: OpenRouterConnection[]) {
  return connections
    .map((connection) => ({
      apiKey: connection.apiKey.trim(),
      endpoint: connection.endpoint.trim() || DEFAULT_OPENROUTER_ENDPOINT,
      model: connection.model.trim(),
    }))
    .filter((connection) => connection.apiKey && connection.model);
}

/** Fired whenever a save fails (quota full, private mode, blocked storage). */
const STORAGE_ERROR_EVENT = "odds-storage-error";

function reportStorageError(key: string, err: unknown) {
  console.warn(`Failed to save "${key}" to browser storage:`, err);
  try {
    window.dispatchEvent(new CustomEvent(STORAGE_ERROR_EVENT, { detail: { key } }));
  } catch {
    // No window (or CustomEvent) — the console warning is enough.
  }
}

function safeSetLocalStorage(key: string, value: string): boolean {
  // An immediate write supersedes any still-pending debounced value for the
  // same key, so a fresh scan result can never be overwritten by a keystroke
  // that was queued a few hundred milliseconds earlier.
  const pending = pendingStorageWrites.get(key);
  if (pending) {
    clearTimeout(pending.timer);
    pendingStorageWrites.delete(key);
  }
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    reportStorageError(key, err);
    return false;
  }
}

function safeSetSessionStorage(key: string, value: string): boolean {
  try {
    sessionStorage.setItem(key, value);
    return true;
  } catch (err) {
    reportStorageError(key, err);
    return false;
  }
}

function safeRemoveLocalStorage(key: string) {
  // Removing a key must also cancel any debounced write for it, otherwise a
  // queued value (or the pagehide flush) would put the deleted data back.
  const pending = pendingStorageWrites.get(key);
  if (pending) {
    clearTimeout(pending.timer);
    pendingStorageWrites.delete(key);
  }
  try {
    localStorage.removeItem(key);
  } catch (err) {
    reportStorageError(key, err);
  }
}

// Typing in a table cell used to stringify and write the whole sheet on every
// keystroke. Coalescing the writes keeps typing responsive on a phone.
const pendingStorageWrites = new Map<
  string,
  { timer: ReturnType<typeof setTimeout>; value: string }
>();

function scheduleLocalStorageWrite(key: string, value: string, delayMs = 400) {
  const existing = pendingStorageWrites.get(key);
  if (existing) clearTimeout(existing.timer);
  const timer = setTimeout(() => {
    pendingStorageWrites.delete(key);
    safeSetLocalStorage(key, value);
  }, delayMs);
  pendingStorageWrites.set(key, { timer, value });
}

function flushScheduledStorageWrites() {
  for (const [key, entry] of pendingStorageWrites) {
    clearTimeout(entry.timer);
    safeSetLocalStorage(key, entry.value);
  }
  pendingStorageWrites.clear();
}

if (typeof window !== "undefined") {
  // A pending debounce must not be lost when the tab is closed or refreshed.
  window.addEventListener("pagehide", flushScheduledStorageWrites);
}

/**
 * Tracks a CSS media query so a layout can be *rendered* only on the screens
 * that show it.
 *
 * The Scan Result sheet used to mount the desktop table and the phone card
 * list at the same time and let CSS hide one: on a 47-row scan that was 869
 * text inputs and two full copies of every row, re-rendered on every keystroke
 * and rebuilt when Edit was pressed. Rendering one layout halves the work
 * without changing what either screen looks like.
 */
function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
    return window.matchMedia(query).matches;
  });
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}

/**
 * Every sheet column becomes a defined string. Fields the model skipped would
 * otherwise be `undefined` and render as an empty cell with no "-" fallback.
 * Printed sheets have no Over/Under columns; online screenshots do, and their
 * values are kept so the comparison view can match on them.
 */
function normalizeRows(rows: any): ScannedMatch[] {
  if (!Array.isArray(rows)) return [];
  return rows.map((r: any) => ({
    league: r?.league || "",
    time: r?.time || "",
    homeTeam: r?.homeTeam || "",
    awayTeam: r?.awayTeam || "",
    ...(r?.homeShort ? { homeShort: String(r.homeShort) } : {}),
    ...(r?.awayShort ? { awayShort: String(r.awayShort) } : {}),
    handicap: r?.handicap || "",
    homeOdds: r?.homeOdds || "",
    awayOdds: r?.awayOdds || "",
    homeHasArrow: isSet(r?.homeHasArrow),
    awayHasArrow: isSet(r?.awayHasArrow),
    arrowPicked: isSet(r?.arrowPicked) || isSet(r?.homeHasArrow) || isSet(r?.awayHasArrow),
    goalLine: r?.goalLine || "",
    goalDown: r?.goalDown || "",
    overOdds: r?.overOdds || "",
    underOdds: r?.underOdds || "",
    prevHandicap: r?.prevHandicap || "",
    prevAwayOdds: r?.prevAwayOdds || "",
    prevGoalLine: r?.prevGoalLine || "",
    prevGoalDown: r?.prevGoalDown || "",
    nameCheck: r?.nameCheck === "ok" || r?.nameCheck === "diff" ? r.nameCheck : "unchecked",
    nameAltHome: r?.nameAltHome || "",
    nameAltAway: r?.nameAltAway || "",
    ...(Array.isArray(r?.scanIssues) && r.scanIssues.length > 0
      ? {
          scanIssues: r.scanIssues
            .map((issue: any) => ({
              code: String(issue?.code || ""),
              field: String(issue?.field || ""),
              detail: String(issue?.detail || ""),
            }))
            .filter((issue: any) => issue.code),
        }
      : {}),
    consensusCheck:
      r?.consensusCheck === "ok" || r?.consensusCheck === "diff" ? r.consensusCheck : "unchecked",
    consensusDiffFields: Array.isArray(r?.consensusDiffFields)
      ? r.consensusDiffFields.map((field: unknown) => String(field))
      : [],
    // Present only on rows pulled from the 555mix feed. Kept undefined for
    // scanned rows so their JSON stays exactly as it was.
    ...(Number.isFinite(r?.mix555Id) ? { mix555Id: Number(r.mix555Id) } : {}),
    ...(r?.homeTeamEn ? { homeTeamEn: String(r.homeTeamEn) } : {}),
    ...(r?.awayTeamEn ? { awayTeamEn: String(r.awayTeamEn) } : {}),
    ...(r?.leagueEn ? { leagueEn: String(r.leagueEn) } : {}),
    ...(typeof r?.highTax === "boolean" ? { highTax: r.highTax } : {}),
    ...(r?.startTime ? { startTime: String(r.startTime) } : {}),
    ...(Number.isFinite(r?.mix555FeedIndex)
      ? { mix555FeedIndex: Number(r.mix555FeedIndex) }
      : {}),
  }));
}

/**
 * The columns hold strings, so a flag written as the boolean `true` becomes the
 * text "true" and survives every copy of the row. `""` / `undefined` / `false`
 * all mean "no".
 */
function isSet(v: unknown): boolean {
  return v === true || v === "true" || v === "1";
}

/**
 * The time column stays a plain clock like the printed sheet ("6:00 PM",
 * "12:15"), never the bulky `ပွဲချိန် : 13-12-2026 6:00 PM` line an online site
 * prints. Any date fragment is dropped and the clock is kept as-is.
 */
function localTimeOnly(raw?: string): string {
  const value = (raw || "").trim();
  if (!value) return "";
  // Strip a "ပွဲချိန် :" label, but never a clock such as "12:15".
  const withoutLabel = value.replace(/^[^:\d]*:\s*/, "").trim() || value;
  // Drop d-m-Y / Y-m-d date fragments; "12:15" is untouched (colons, not dashes).
  const dateLike = /\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}/g;
  const clock = withoutLabel.replace(dateLike, " ").replace(/\s+/g, " ").trim();
  return clock || withoutLabel;
}

const MAX_BATCH_IMAGES = 5;

/** Geometry/quality hints measured on the uploaded sheet, sent to /api/scan-sheet. */
interface ScanImageHints {
  expectedRows: number;
  rowPitchPx: number;
  sourceRowPitchPx: number;
  issues: string[];
  upscaled: boolean;
  tiled?: boolean;
  tileCount?: number;
}

function scanImageHintKey(dataUrl: string): string {
  return `${dataUrl.length}:${dataUrl.slice(22, 86)}`;
}

function rowCompletenessScore(r: ScannedMatch): number {
  return [
    r.league,
    r.time,
    r.handicap,
    r.homeOdds,
    r.awayOdds,
    r.goalLine,
    r.goalDown,
    r.overOdds,
    r.underOdds,
  ].filter((v) => String(v || "").trim().length > 0).length;
}

/** Merges rows from multiple screenshots in order while deduplicating overlaps. */
function mergeScannedBatches(batches: ScannedMatch[][]): ScannedMatch[] {
  const merged: ScannedMatch[] = [];
  const indexByKey = new Map<string, number>();

  for (const batch of batches) {
    for (const row of batch) {
      const home = comparisonSkeleton(normalizeTeamKey(row.homeTeam).toLowerCase()) || normalizeTeamKey(row.homeTeam).toLowerCase();
      const away = comparisonSkeleton(normalizeTeamKey(row.awayTeam).toLowerCase()) || normalizeTeamKey(row.awayTeam).toLowerCase();
      if (!home && !away) continue;
      const clock = localTimeOnly(row.time).toLowerCase();
      const pairKey = home < away ? `${home}::${away}` : `${away}::${home}`;
      const timedKey = clock ? `${pairKey}::${clock}` : pairKey;
      const existingIdx =
        indexByKey.get(timedKey) ??
        indexByKey.get(pairKey);

      if (existingIdx !== undefined) {
        const prev = merged[existingIdx];
        const preferNext = rowCompletenessScore(row) > rowCompletenessScore(prev);
        const primary = preferNext ? row : prev;
        const secondary = preferNext ? prev : row;
        merged[existingIdx] = {
          ...secondary,
          ...primary,
          league: primary.league || secondary.league || "",
          time: primary.time || secondary.time || "",
          handicap: primary.handicap || secondary.handicap || "",
          homeOdds: primary.homeOdds || secondary.homeOdds || "",
          awayOdds: primary.awayOdds || secondary.awayOdds || "",
          goalLine: primary.goalLine || secondary.goalLine || "",
          goalDown: primary.goalDown || secondary.goalDown || "",
          overOdds: primary.overOdds || secondary.overOdds || "",
          underOdds: primary.underOdds || secondary.underOdds || "",
          homeHasArrow: Boolean(primary.homeHasArrow || (!primary.awayHasArrow && secondary.homeHasArrow)),
          awayHasArrow: Boolean(primary.awayHasArrow || (!primary.homeHasArrow && secondary.awayHasArrow)),
          arrowPicked: Boolean(primary.arrowPicked || secondary.arrowPicked),
        };
        indexByKey.set(timedKey, existingIdx);
        indexByKey.set(pairKey, existingIdx);
      } else {
        const nextIdx = merged.length;
        merged.push(row);
        indexByKey.set(timedKey, nextIdx);
        if (!indexByKey.has(pairKey)) indexByKey.set(pairKey, nextIdx);
      }
    }
  }
  return merged;
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "").replace(/\r?\n/g, " ");
  return `"${str.replace(/"/g, '""')}"`;
}

function downloadBlobFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * A price the sheet updated, printed the way the sheet prints it: the old value
 * stays BLACK and struck through on the left, the new value is RED on the right.
 *
 * The strike is drawn by hand rather than with `line-through`, because a browser
 * only offers a horizontal line while the sheet's markup is hand-slanted. The
 * line is decorative, so the struck price stays plain text for search and
 * screen readers.
 *
 * The colour has to sit on each value rather than on the cell, because a cell
 * painted red also paints the struck-through price red — which reads as two new
 * prices and loses the "this is the old one" signal the sheet relies on.
 */
function PriceChange({
  previous,
  current,
  isLight,
  bold = false,
  stacked = false,
  showPrevious = true,
  className = "",
}: {
  previous: string;
  current: string;
  isLight: boolean;
  bold?: boolean;
  stacked?: boolean;
  showPrevious?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex whitespace-nowrap font-mono tabular-nums ${
        stacked ? "flex-col items-center justify-center gap-0.5 leading-tight" : "items-baseline gap-1.5"
      } ${className}`}
    >
      {showPrevious && previous && (
        <span
          className={`relative inline-block ${
            isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
          } ${stacked ? "text-[11px]" : "text-[12px]"}`}
        >
          {previous}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -left-0.5 -right-0.5 top-1/2 h-px -rotate-[8deg] bg-current opacity-80"
          />
        </span>
      )}
      <span
        className={`${
          stacked ? "text-[13px] sm:text-[13.5px]" : "text-[13px] sm:text-[13.5px]"
        } leading-none ${isLight ? "text-[#EF4444]" : "text-[#EF4444]"} ${
          bold ? "font-bold" : "font-semibold"
        }`}
      >
        {current}
      </span>
    </span>
  );
}

interface WaterBadgeInfo {
  label: string;
  value: string;
  sub?: string;
  tone: "online" | "local" | "flip" | "even";
}

/**
 * The Live column.
 *
 * Everything comes from the feed's own status, so a row that has not started
 * shows its kick-off clock instead of a misleading "0 - 0", and a matched
 * fixture the feed has not scored yet shows nothing rather than a dash that
 * reads like a final result.
 *
 * The score is printed side by side with the losing side dimmed, so a glance
 * says who won. No crests here: the sheet is read as a price grid and a row of
 * badges would compete with the numbers that matter. Play in progress is marked
 * with a small pulsing capsule, and a fixture in play gets a soft red edge —
 * red is otherwise reserved for a changed price, so the two never blur.
 */
function LiveResult({
  fixture,
  language,
  isLight,
  variant = "table",
  showStatusPill = true,
  emptyReason,
}: {
  fixture: LiveFixtureLike | null | undefined;
  language: "mm" | "en";
  isLight: boolean;
  variant?: "table" | "card";
  showStatusPill?: boolean;
  emptyReason?: string;
}) {
  const info = describeLiveFixture(fixture, language);

  const pill = (() => {
    // Only finished matches show a quiet caption ("FT") beneath the score.
    // Live scores stand cleanly on their own without a box, dot, or "LIVE" tag.
    if (info.tone !== "done") return null;
    return (
      <span
        className={`text-[11px] font-medium leading-none tracking-[0.04em] ${
          isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
        }`}
      >
        {info.state}
      </span>
    );
  })();

  if (!fixture) {
    return (
      <span
        className={`text-[13px] font-mono ${isLight ? "text-[#c7c7cc]" : "text-[#48484a]"}`}
        title={emptyReason || (language === "mm" ? "ဒီပွဲကို Live မှာ မတွေ့ပါ" : "No live fixture for this row")}
      >
        —
      </span>
    );
  }

  if (!info.score) {
    return (
      <span className={`text-[13px] font-mono ${isLight ? "text-[#aeaeb2]" : "text-[#636366]"}`}>
        —
      </span>
    );
  }

  const scoreClass =
    info.tone === "live" || info.tone === "done"
      ? isLight
        ? "text-[#111113] font-semibold"
        : "text-[#f5f5f7] font-semibold"
      : isLight
      ? "text-[#6e6e73]"
      : "text-[#8e8e93]";

  // One score per side, so the winner stays crisp and the loser softens.
  const homeScore = fixture.home?.score;
  const awayScore = fixture.away?.score;
  const sideInk = (side: "home" | "away") =>
    info.winner === null || info.winner === "draw" || info.winner === side
      ? scoreClass
      : `${isLight ? "text-[#8e8e93]" : "text-[#636366]"} font-normal`;

  return (
    <span
      className={`inline-flex flex-col items-center ${variant === "card" ? "gap-1.5" : "gap-1"}`}
      title={`${fixture.home?.name ?? ""} ${homeScore ?? "-"} - ${awayScore ?? "-"} ${
        fixture.away?.name ?? ""
      }`}
    >
      <span
        className={`inline-flex items-baseline whitespace-nowrap font-mono tabular-nums ${
          variant === "card" ? "gap-1 text-[16px]" : "gap-0.5 text-[13.5px]"
        }`}
      >
        {typeof homeScore === "number" ? (
          <>
            <span className={sideInk("home")}>{homeScore}</span>
            <span className={isLight ? "text-[#aeaeb2]" : "text-[#636366]"}>-</span>
            <span className={sideInk("away")}>{awayScore}</span>
          </>
        ) : (
          <span className={scoreClass}>{info.score}</span>
        )}
      </span>
      {showStatusPill && pill}
    </span>
  );
}

/**
 * A league heading the reader can correct.
 *
 * OCR rarely misses a team but does mangle a competition name — "အော်တလံ
 * စီးရီးအေ" for Italy, "စပိန် လာလီ - 2" for La Liga 2 — and a wrong league used
 * to cost the whole section its live scores. The heading is therefore an input
 * in edit mode, committed on blur or Enter so the groups do not reshuffle on
 * every keystroke, and reverted on Escape.
 */
function LeagueNameField({
  leagueName,
  isEditMode,
  isLight,
  language,
  onCommit,
}: {
  leagueName: string;
  isEditMode: boolean;
  isLight: boolean;
  language: "mm" | "en";
  onCommit: (next: string) => void;
}) {
  const [draft, setDraft] = useState(leagueName);
  useEffect(() => {
    setDraft(leagueName);
  }, [leagueName]);

  if (!isEditMode) return <>{leagueName}</>;

  const commit = () => {
    const next = draft.trim();
    if (next && next !== leagueName) onCommit(next);
    else setDraft(leagueName);
  };

  return (
    <span className="inline-flex w-full max-w-md items-center gap-1.5">
      <input
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
          if (e.key === "Escape") {
            setDraft(leagueName);
            e.currentTarget.blur();
          }
        }}
        placeholder={language === "mm" ? "လိဂ်နာမည်" : "League name"}
        aria-label={language === "mm" ? "လိဂ်နာမည် ပြင်ရန်" : "Edit league name"}
        className={`scan-edit-field min-w-0 flex-1 rounded-xl border px-2.5 py-1 text-center font-semibold focus:outline-none focus:ring-1 ${
          isLight
            ? "border-black/[0.12] bg-white/80 text-[#111113] placeholder:text-[#8e8e93] focus:ring-black/25"
            : "border-white/[0.14] bg-white/[0.08] text-[#f5f5f7] placeholder:text-[#636366] focus:ring-white/30"
        }`}
      />
    </span>
  );
}

function formatChet(points: number): string {
  const abs = Math.abs(points);
  const chet = abs / 10;
  const s = Number.isInteger(chet) ? String(chet) : chet.toFixed(2).replace(/\.?0+$/, "");
  return s;
}

function resolveWaterBadges(m: MatchComparison, language: "mm" | "en"): WaterBadgeInfo[] {
  if (m.status === "UNMATCHED_ONLINE") return [];
  const badges: WaterBadgeInfo[] = [];

  const bodyGap =
    m.bodyFavGapUnits ??
    (typeof m.bodyGapHomeUnits === "number" ? m.bodyGapHomeUnits : null) ??
    (typeof m.bodyGapAwayUnits === "number" ? m.bodyGapAwayUnits : null);
  const bodyLineDiff = typeof m.bodyLineDiff === "number" ? m.bodyLineDiff : null;
  if (m.isClosedBody) {
    badges.push({
      label: "Body",
      value: language === "mm" ? "ပိတ်" : "Closed",
      tone: m.hasDiscrepancy ? "flip" : "even",
    });
  } else if (bodyGap !== null || (bodyLineDiff !== null && bodyLineDiff > 0) || m.bodyAdvantageSide === "flip") {
    const bodyParts: string[] = [];
    if (m.bodyAdvantageSide === "flip") bodyParts.push(language === "mm" ? "ဘက်ပြောင်း" : "flip");
    if (bodyLineDiff !== null && bodyLineDiff > 0) {
      bodyParts.push(language === "mm" ? `မျဉ်း ${bodyLineDiff}လုံး` : `line ${bodyLineDiff}`);
    }
    if (bodyGap !== null) {
      bodyParts.push(language === "mm" ? `${bodyGap} ပြား` : `${bodyGap}u`);
    }
    badges.push({
      label: language === "mm" ? "Body ကွာဟ" : "Body gap",
      value: bodyParts.join(" · "),
      tone:
        m.bodyAdvantageSide === "flip"
          ? "flip"
          : (bodyGap ?? 0) === 0 && (bodyLineDiff ?? 0) === 0
          ? "even"
          : "online",
    });
    if (m.bodyOutsideLocalSpread && typeof m.bodyOutsideUnits === "number" && m.bodyOutsideUnits > 0) {
      badges.push({
        label: language === "mm" ? "Body Local အပြင်" : "Body outside",
        value: language === "mm" ? `${m.bodyOutsideUnits} ပြား` : `${m.bodyOutsideUnits}u`,
        tone: "local",
      });
    }
  } else if (typeof m.bodyGapWater === "number") {
    const v = Math.abs(m.bodyGapWater);
    badges.push({
      label: language === "mm" ? "Body ကွာဟ" : "Body gap",
      value: language === "mm" ? `${v} ပြား` : `${v}u`,
      tone: v === 0 ? "even" : "online",
    });
  }

  const gOver = typeof m.goalGapOverUnits === "number" ? m.goalGapOverUnits : null;
  const gUnder = typeof m.goalGapUnderUnits === "number" ? m.goalGapUnderUnits : null;
  const lineDiff = typeof m.goalLineDiff === "number" ? m.goalLineDiff : null;
  if (m.isClosedGoal && gOver === null && gUnder === null && (lineDiff === null || lineDiff === 0)) {
    badges.push({
      label: "Goal",
      value: language === "mm" ? "ပိတ်" : "Closed",
      tone: m.hasDiscrepancy ? "flip" : "even",
    });
  } else if (gOver !== null || gUnder !== null || (lineDiff !== null && lineDiff !== 0) || m.isClosedGoal) {
    const parts: string[] = [];
    if (m.isClosedGoal) parts.push(language === "mm" ? "ပိတ်" : "Closed");
    if (lineDiff !== null && lineDiff !== 0) parts.push(language === "mm" ? `မျဉ်း ${lineDiff}လုံး` : `line ${lineDiff}`);
    if (gOver !== null) parts.push(language === "mm" ? `G↑ ${gOver} ပြား` : `G↑ ${gOver}u`);
    if (gUnder !== null) parts.push(language === "mm" ? `G↓ ${gUnder} ပြား` : `G↓ ${gUnder}u`);
    badges.push({
      label: language === "mm" ? "Goal ကွာဟ" : "Goal gap",
      value: parts.join(" · "),
      tone:
        !m.isClosedGoal && (gOver ?? 0) === 0 && (gUnder ?? 0) === 0 && (lineDiff ?? 0) === 0
          ? "even"
          : "online",
    });
    if (m.goalOutsideLocalSpread && typeof m.goalOutsideUnits === "number" && m.goalOutsideUnits > 0) {
      badges.push({
        label: language === "mm" ? "Goal Local အပြင်" : "Goal outside",
        value: language === "mm" ? `${m.goalOutsideUnits} ပြား` : `${m.goalOutsideUnits}u`,
        tone: "local",
      });
    }
  }

  return badges;
}

/**
 * One saved team name. The sheet and the betting site spell teams slightly
 * differently, so the user curates a canonical list once; later scans reuse it
 * instead of guessing.
 */
type TeamName = {
  /** The canonical spelling every future scan is corrected to. */
  name: string;
  /** Every spelling seen for this team (canonical one included). */
  aliases: string[];
};

/**
 * Team names belong to a league, because the same name can mean different
 * things across competitions. `league` is the league header exactly as it is
 * printed on the sheet ("Italy Serie A", "UEFA ယူရိုပါလိဂ်", …).
 */
type LeagueTeamNames = {
  league: string;
  /** Other spellings a scan may print for this league ("Serie A"). */
  leagueAliases?: string[];
  teams: TeamName[];
};

type TeamNameSuggestion = { name: string; burmese: string; aliases: string[] };

function seasonLabel(startYear: number): string {
  const nextYear = String((startYear + 1) % 100).padStart(2, "0");
  return `${startYear}/${nextYear}`;
}

const CURRENT_SEASON_START = new Date().getFullYear();
/**
 * Two completed seasons stay selectable for historical rosters, then the
 * season in progress and ten more ahead. A competition that has already
 * published next season's clubs (or a user planning ahead) can pick it
 * without typing a label by hand.
 */
const TEAM_SEASON_OPTIONS = Array.from({ length: 13 }, (_, offset) =>
  seasonLabel(CURRENT_SEASON_START + offset - 2)
);
/** The season in progress is the useful default; "two years ago" is not. */
const DEFAULT_TEAM_SEASON = seasonLabel(CURRENT_SEASON_START);

/**
 * Server-side registry state, mirrored into localStorage so a reload can draw
 * the last known list before `/api/team-names` answers.
 */
type RegistryMeta = {
  sha: string;
  updatedAt: string;
  source: "file" | "bundled";
  stale: boolean;
  warnings: string[];
  errors: string[];
  /** When THIS browser last received the registry (`""` = never). */
  syncedAt: string;
};

const EMPTY_REGISTRY_META: RegistryMeta = {
  sha: "",
  updatedAt: "",
  source: "file",
  stale: false,
  warnings: [],
  errors: [],
  syncedAt: "",
};

/** Old editable list; read once so existing names are not lost, then removed. */
const TEAM_NAMES_KEY = "odds_team_names_v2";
/** Registry snapshot from `/api/team-names`; replaces the editable v2 list. */
const TEAM_NAMES_CACHE_KEY = "odds_team_names_cache_v3";
/** Remembers whether the Team Names page was last left in list or grid view. */
const TEAM_VIEW_KEY = "odds_team_view_mode";
/** Remembers whether Team Names is sorted in default registry order or A–Z. */
const TEAM_SORT_KEY = "odds_team_sort_mode";
const LATIN_START_RE = /^[A-Za-z0-9]/;
function compareAzLabel(rawA: string, rawB: string): number {
  const a = String(rawA ?? "").trim();
  const b = String(rawB ?? "").trim();
  const aLatin = LATIN_START_RE.test(a);
  const bLatin = LATIN_START_RE.test(b);
  if (aLatin !== bLatin) return aLatin ? -1 : 1;
  return a.localeCompare(b, ["en", "my"], { sensitivity: "base", numeric: true });
}
function localTeamSortKey(team: { name: string; aliases: string[] }): string {
  const name = team.name.trim();
  if (LATIN_START_RE.test(name)) return name;
  const englishAlias = team.aliases.find((alias) => LATIN_START_RE.test(alias.trim()));
  return (englishAlias ?? name).trim();
}
const SETTINGS_KEY = "odds_app_settings";
/**
 * First-paint theme. Read once before React mounts so a saved light theme
 * renders light immediately instead of painting one dark frame and swapping.
 * `index.html` repeats this read inline to cover the gap before JS loads.
 */
type ThemePreference = "dark" | "light" | "system";

/** Text scale lives in one module so the slider and the bootstrap agree. */
function readInitialTheme(): ThemePreference {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed?.theme === "light" || parsed?.theme === "dark" || parsed?.theme === "system") {
      return parsed.theme;
    }
    return "dark";
  } catch {
    return "dark";
  }
}

function readInitialFontScale(): number {
  const fallback = getTextScaleBaseline();
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    // Device-independent percent (100 = this device's default).
    if (typeof parsed?.fontScalePercent === "number" && Number.isFinite(parsed.fontScalePercent)) {
      return resolveFontScaleFromPercent(parsed.fontScalePercent);
    }
    // Legacy raw scale -> migrate to percent, then resolve for this device.
    if (typeof parsed?.fontScale === "number" && Number.isFinite(parsed.fontScale)) {
      return resolveFontScaleFromPercent(migrateLegacyScaleToPercent(parsed.fontScale));
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function readInitialFollowSystemFontSize(): boolean {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed?.followSystemFontSize === true;
  } catch {
    return false;
  }
}
/** HMAC-signed, one-use unlock tokens for sheet writes (`apps-script` mode). */
const TEAM_UNLOCK_KEY = "odds_team_sheet_unlock_v1";
/** Remembers whether approved saves ask for the secret key or an unlock token. */
const TEAM_SAVE_MODE_KEY = "odds_team_save_mode";
/** 555mix column order: `time` (earliest kick-off) or `headline` (big leagues first). */
const MIX555_ORDER_KEY = "odds_mix555_order";
const MIX555_ALIASES_KEY = "odds_mix555_team_aliases_v1";
const MIX555_ALIASES_UPDATED_KEY = "odds_mix555_team_aliases_updated_at_v1";
const MIX555_FIRST_SEEN_KEY = "odds_mix555_first_seen_v1";
const MIX555_SYNC_URL_DEFAULT = normalizeMix555SyncBase(import.meta.env.VITE_MIX555_SYNC_URL);
const MIX555_SYNC_URL_STORAGE_KEY = "odds_mix555_sync_url";
/** Optional client-side Apps Script Web App URL when not configured on server. */
const TEAM_WEB_APP_URL_KEY = "odds_team_sheet_web_app_url";
/** Optional remembered Google Sheet URL/ID (access tokens stay strictly in memory). */
const GOOGLE_SPREADSHEET_REF_KEY = "odds_google_spreadsheet_ref";
/** API keys live apart from the rest of the settings so they can default to
 *  session-only storage instead of plaintext localStorage. */
const SETTINGS_SECRETS_KEY = "odds_app_secrets";

/**
 * API keys may be pasted one per line, or comma separated. Splitting here
 * keeps the "N keys" badge and the saved value consistent with what the
 * server parses, and drops duplicates before they can spend quota twice.
 */
function splitApiKeys(value: string): string[] {
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const part of String(value || "").split(/[\s,;]+/)) {
    const key = part.trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    keys.push(key);
  }
  return keys;
}

/** Never render a usable key: keep a short prefix and the last four chars. */
function maskApiKey(key: string): string {
  if (key.length <= 10) return "•".repeat(Math.max(key.length, 8));
  return `${key.slice(0, 6)}••••••${key.slice(-4)}`;
}
/** "1" when the desktop navigation drawer is collapsed to its icon rail. */
const SIDEBAR_COLLAPSED_KEY = "odds_sidebar_collapsed";
/** Burmese Local club spelling → English name learned from a linked companion. */
const LOCAL_TEAM_ALIASES_KEY = "odds_local_team_aliases_v1";
/** Last unresolved-row diagnostic report, synced through the prefs slot. */
const AUTO_DIAGNOSTICS_KEY = "odds_auto_diagnostics_v1";
/** Per-device record of auto Fill-Missing attempts so a failed name is not retried in a loop. */
const AUTO_FILL_ATTEMPTS_KEY = "odds_auto_fill_attempts_v1";

/**
 * Read an API response as JSON without blowing up on a non-JSON body.
 *
 * A serverless platform answers a crashed or mistimed function with an
 * HTML page — "A server error has occurred…" — and a proxy or the CDN can
 * do the same. Calling `res.json()` on that yields the useless
 * `Unexpected token 'A', "A server e"… is not valid JSON`, which hides the
 * real fault. This returns null instead so the caller can fall back to a
 * plain-text message with the status code attached.
 */
async function readJson(res: Response): Promise<{ data: any | null; raw: string }> {
  const raw = await res.text();
  if (!raw) return { data: null, raw };
  try {
    return { data: JSON.parse(raw), raw };
  } catch {
    return { data: null, raw };
  }
}

/**
 * Turn any scan / connection error into one readable line for the error banner.
 * Network failures (the request never reached Google or OpenRouter) get one
 * plain sentence — no raw Node codes, no doubled "try again", no model label.
 */
function friendlyErrorText(message: string): string {
  const text = String(message || "").trim();
  if (!text) return "";
  // A stray "✕" prefix would double up with the banner's own icon.
  const clean = text.replace(/^[✕✗]\s*/, "");
  const lines = Array.from(
    new Set(
      clean
        .split(/\r?\n+/)
        .map((line) => line.replace(/\s+/g, " ").trim())
        .filter(Boolean)
    )
  );
  const body = lines.join(" ");

  const isNetwork =
    /Could not reach|fetch failed|ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|UND_ERR_|socket hang up|network error/i.test(
      body
    );
  if (isNetwork) {
    if (/timed out|timeout|UND_ERR_CONNECT_TIMEOUT|ETIMEDOUT/i.test(body)) {
      return "Internet ချိတ်ဆက်မှု နှေးနေပါသည် — အင်တာနက် သို့မဟုတ် VPN ကိုစစ်ပြီး ထပ်စမ်းပါ။";
    }
    if (/DNS|ENOTFOUND|EAI_AGAIN|resolve/i.test(body)) {
      return "အင်တာနက် ချိတ်ဆက်မှု မရပါ — DNS သို့မဟုတ် VPN ကိုစစ်ပြီး ထပ်စမ်းပါ။";
    }
    if (/refused|reset|blocked|firewall|proxy|certificate|TLS|SSL/i.test(body)) {
      return "ချိတ်ဆက်မှုကို ပိတ်ထားပါသည် — Proxy၊ VPN သို့မဟုတ် Antivirus ကိုစစ်ပါ။";
    }
    return "AI ဆာဗာကို မချိတ်ဆက်နိုင်ပါ — အင်တာနက်ကိုစစ်ပြီး ထပ်စမ်းပါ။";
  }
  return lines.length > 1 ? lines.join(" · ") : clean;
}

/**
 * The provider/model label under the error banner says what the user has
 * selected, not which service failed. Showing "Gemini" for a generic network
 * error looked like Google was the culprit — keep it only when it adds context.
 */
function providerLabelForError(message: string, apiProvider: string, model: string): string {
  if (!message) return "";
  if (/Could not reach|fetch failed|ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|UND_ERR_|network/i.test(message)) {
    return "";
  }
  if (/OpenRouter/i.test(message)) return "";
  if (apiProvider === "openrouter") {
    return `OpenRouter · ${model || ""}`.trim();
  }
  return "Gemini";
}

/** A message worth showing the user when the body was not JSON. */
function describeBadResponse(res: Response, raw: string): string {
  const plain = raw
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const hint =
    res.status === 404
      ? "API route not found — the deployment may be missing its serverless function."
      : res.status === 413
      ? "The request was too large for the serverless size limit."
      : res.status === 504
      ? "The function timed out before the AI replied."
      : `HTTP ${res.status} ${res.statusText}`;
  return plain ? `${hint} — ${plain.slice(0, 200)}` : hint;
}

/**
 * Trim + collapse inner whitespace so "လာဇီယို  " matches "လာဇီယို".
 * NFC first: Myanmar text typed on different keyboards can store the same
 * letters in a different code-point order (စတမ်း vs စတမ္း, ာ vs ါ), and
 * zero-width spaces sneak in from copy/paste. Both would defeat an exact
 * match against the saved team list.
 */
function normalizeTeamKey(raw?: string): string {
  return (raw || "")
    .normalize("NFC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Case-insensitive key: Latin team names may differ only in capitalisation. */
function teamKey(raw?: string): string {
  return normalizeTeamKey(raw).toLocaleLowerCase();
}

/** League headers are matched the same forgiving way as team names. */
function leagueKey(raw?: string): string {
  return teamKey(raw);
}

/**
 * Normalises a registry snapshot from either the API or the localStorage
 * cache. Anything malformed is dropped rather than guessed at, so a bad cache
 * can never inject a half-parsed name into scan correction.
 */
function normalizeRegistryGroups(raw: unknown): LeagueTeamNames[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((group: any) => group && typeof group.league === "string" && group.league.trim())
    .map((group: any) => ({
      league: normalizeTeamKey(group.league),
      leagueAliases: Array.isArray(group.leagueAliases)
        ? group.leagueAliases.map((alias: any) => normalizeTeamKey(String(alias))).filter(Boolean)
        : [],
      teams: Array.isArray(group.teams)
        ? group.teams
            .filter((team: any) => team && typeof team.name === "string" && team.name.trim())
            .map((team: any) => ({
              name: normalizeTeamKey(team.name),
              aliases: Array.isArray(team.aliases)
                ? team.aliases.map((alias: any) => normalizeTeamKey(String(alias))).filter(Boolean)
                : [],
            }))
        : [],
    }))
    .filter((group) => group.league);
}

/** Reads a cached meta object defensively — a corrupt field resets to empty. */
function normalizeRegistryMeta(raw: unknown): RegistryMeta {
  const meta = raw && typeof raw === "object" ? (raw as any) : {};
  const list = (value: unknown) =>
    Array.isArray(value) ? value.map((item) => String(item)).filter(Boolean) : [];
  return {
    sha: typeof meta.sha === "string" ? meta.sha : "",
    updatedAt: typeof meta.updatedAt === "string" ? meta.updatedAt : "",
    source: meta.source === "bundled" ? "bundled" : "file",
    stale: Boolean(meta.stale),
    warnings: list(meta.warnings),
    errors: list(meta.errors),
    syncedAt: typeof meta.syncedAt === "string" ? meta.syncedAt : "",
  };
}

/** Local timestamp for "last synced"; an invalid saved value shows a dash. */
function formatSyncTime(value: string): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

/**
 * A scan prints either the registry's league name or one of its aliases
 * ("Serie A" for "Italy Serie A"). Both must open the same team list.
 */
function leagueMatchesGroup(league: string, group: LeagueTeamNames): boolean {
  const key = leagueKey(league);
  if (leagueKey(group.league) === key) return true;
  return (group.leagueAliases || []).some((alias) => leagueKey(alias) === key);
}

/**
 * The missing-team report asks two questions about every row on every render:
 * which registry group the row's league is, and whether the club is already
 * known there. Both used to walk the whole registry (normalising every league
 * alias each time), so a single keystroke paid for ~100 full league scans.
 * The answers only change when the registry array itself is replaced, so they
 * are cached against its identity.
 */
const leagueGroupCache = new WeakMap<LeagueTeamNames[], Map<string, LeagueTeamNames | null>>();

function findLeagueGroupCached(league: string, groups: LeagueTeamNames[]): LeagueTeamNames | null {
  let byLeague = leagueGroupCache.get(groups);
  if (!byLeague) {
    byLeague = new Map();
    leagueGroupCache.set(groups, byLeague);
  }
  const key = String(league ?? "");
  const cached = byLeague.get(key);
  if (cached !== undefined) return cached;
  const found = findMatchingLeague(league, groups) ?? null;
  byLeague.set(key, found);
  return found;
}

interface TeamNameLookup {
  byKey: Map<string, TeamName>;
  bySkeleton: Map<string, TeamName>;
}

const teamLookupCache = new WeakMap<LeagueTeamNames, TeamNameLookup>();

function getTeamLookup(group: LeagueTeamNames): TeamNameLookup {
  const cached = teamLookupCache.get(group);
  if (cached) return cached;
  const byKey = new Map<string, TeamName>();
  const bySkeleton = new Map<string, TeamName>();
  for (const team of group.teams) {
    const names = [team.name, ...(team.aliases || [])];
    for (const name of names) {
      const key = teamKey(name);
      if (key && !byKey.has(key)) byKey.set(key, team);
      const skel = comparisonSkeleton(name);
      if (skel.length >= 2 && !bySkeleton.has(skel)) bySkeleton.set(skel, team);
    }
  }
  const built = { byKey, bySkeleton };
  teamLookupCache.set(group, built);
  return built;
}

/**
 * Returns the registry entry a scanned name matches, or null. The missing-team
 * report uses this to tell "known spelling" apart from "never seen before".
 */
function findRegistryTeam(
  raw: string,
  league: string,
  groups: LeagueTeamNames[]
): TeamName | null {
  const group = findLeagueGroupCached(league, groups);
  if (!group) return null;
  const key = teamKey(raw);
  const skel = comparisonSkeleton(raw);
  if (!key && !skel) return null;
  const lookup = getTeamLookup(group);
  if (key) {
    const hit = lookup.byKey.get(key);
    if (hit) return hit;
  }
  if (skel.length >= 2) {
    const hit = lookup.bySkeleton.get(skel);
    if (hit) return hit;
  }
  return null;
}

/**
 * Finds the registry entry and its league group by canonical name, anywhere in
 * the registry. The alias save starts from a team name the dropdown offered,
 * which is always canonical, so an exact key match is enough — and searching
 * the whole registry means the caller does not have to know the league.
 */
function findTeamEntryByName(
  rawName: string,
  groups: LeagueTeamNames[]
): { group: LeagueTeamNames; team: TeamName } | null {
  const key = teamKey(rawName);
  if (!key) return null;
  for (const group of groups) {
    const team = group.teams.find((item) => teamKey(item.name) === key);
    if (team) return { group, team };
  }
  return null;
}

/**
 * The List ⇄ Grid switch, and what is deliberately not in it.
 *
 * Three approaches were tried and each was rejected: a staggered
 * keyframe wave, a FLIP, and a View Transition. All three shared a flaw
 * that no amount of tuning fixed — a row is 975px and a tile is 322px,
 * so anything that interpolates between the two layouts has to invent
 * positions for every card mid-flight, and it reads as cards crossing or
 * scrambling rather than as one movement.
 *
 * So the layout now commits instantly and only the contents fade. There
 * is no measured geometry, no animation of width or position, and
 * therefore nothing that can be caught half-way. `fade-swap` remounts
 * the list on each view change so the fade restarts.
 */

/**
 * One registry team with inline Edit action backed by per-user Firestore overrides.
 */
function TeamDisplay(props: {
  team: TeamName;
  index: number;
  league: string;
  isLight: boolean;
  language: "mm" | "en";
  view: "list" | "grid";
  showLeague: boolean;
  badge?: "custom" | "edited";
  onEdit?: () => void;
}) {
  const { team, index, isLight, view, language, badge, onEdit } = props;
  const grid = view === "grid";

  const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
  const inkSecondary = isLight ? "text-[#48484a]" : "text-[#c7c7cc]";
  const inkMuted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
  const tileSurface = isLight
    ? "bg-black/[0.028] hover:bg-black/[0.048] border-black/[0.05]"
    : "bg-white/[0.04] hover:bg-white/[0.068] border-white/[0.06]";

  const editButton = onEdit ? (
    <button
      type="button"
      onClick={onEdit}
      title={language === "mm" ? "ပြင်ရန် / ဖျက်ရန်" : "Edit / Delete"}
      aria-label={language === "mm" ? `${team.name} ပြင်ရန်` : `Edit ${team.name}`}
      className={`shrink-0 inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus/60 ${
        isLight
          ? "bg-black/[0.045] text-[#48484a] hover:bg-black/[0.09] hover:text-[#111113]"
          : "bg-white/[0.07] text-[#a1a1aa] hover:bg-white/[0.14] hover:text-[#f5f5f7]"
      }`}
    >
      <Pencil className="w-3.5 h-3.5" />
    </button>
  ) : null;

  const badgeEl = badge ? (
    <span className={`shrink-0 inline-flex items-center gap-1 text-[11px] font-medium leading-[1.4] ${inkMuted}`}>
      <span aria-hidden="true">·</span>
      <span>
        {badge === "custom"
          ? language === "mm"
            ? "အသစ်"
            : "New"
          : language === "mm"
          ? "ပြင်ပြီး"
          : "Edited"}
      </span>
    </span>
  ) : null;

  const aliasesEl =
    team.aliases.length > 0 ? (
      <p className={`text-[12px] leading-[1.6] break-words ${inkMuted} ${grid ? "mt-auto pt-0.5 pl-7" : ""}`}>
        {team.aliases.join(" · ")}
      </p>
    ) : null;

  if (grid) {
    return (
      <div
        className={`cv-auto flex flex-col gap-1.5 rounded-2xl border p-3.5 transition-colors duration-150 ${tileSurface}`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <span className={`shrink-0 w-5 text-right text-[11.5px] font-mono tabular-nums pt-[3px] ${inkMuted}`}>
              {index + 1}
            </span>
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                <span className={`min-w-0 text-[13.5px] font-semibold leading-[1.55] break-words ${inkPrimary}`}>
                  {team.name}
                </span>
                {badgeEl}
              </div>
              {props.showLeague && (
                <span className={`block text-[11.5px] leading-[1.45] ${inkSecondary}`}>
                  {props.league}
                </span>
              )}
            </div>
          </div>
          {editButton}
        </div>
        {aliasesEl}
      </div>
    );
  }

  return (
    <div
      className={`cv-auto flex items-start sm:items-center gap-3 rounded-2xl border px-3.5 py-3 transition-colors duration-150 ${tileSurface}`}
    >
      <span className={`shrink-0 w-6 text-right text-[11.5px] font-mono tabular-nums pt-1 sm:pt-0 ${inkMuted}`}>
        {index + 1}
      </span>
      <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:flex-wrap sm:items-baseline gap-x-3 gap-y-0.5">
        <div className="flex flex-wrap items-baseline gap-x-1.5 min-w-0">
          <span className={`min-w-0 text-[14px] font-semibold leading-[1.55] break-words ${inkPrimary}`}>
            {team.name}
          </span>
          {badgeEl}
        </div>
        {aliasesEl}
      </div>
      {editButton}
    </div>
  );
}

/**
 * Inline "+ alias" control used by the AI draft list.
 *
 * The draft is a plain array in App state, so this component only owns the
 * one-line input that is being typed: pressing Enter or the tick commits the
 * trimmed value upwards, and Escape closes it again. Nothing is added twice
 * or against the team's own name — the server rejects those later, and a
 * rejected save is a worse way to discover the mistake.
 */
function DraftAliasAdder(props: {
  isLight: boolean;
  language: "mm" | "en";
  /** The team's own spellings; an alias identical to one of them is ignored. */
  taken: string[];
  onAdd: (alias: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const commit = () => {
    const value = normalizeTeamKey(draft);
    setDraft("");
    if (!value) {
      setOpen(false);
      return;
    }
    if (props.taken.some((existing) => teamKey(existing) === teamKey(value))) return;
    props.onAdd(value);
    // Stay open: adding “မန်ယူ” is usually followed by “ယူနိုက်တက်”.
    inputRef.current?.focus();
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex min-h-10 md:min-h-0 items-center gap-1 rounded-full px-2.5 py-1 md:py-0.5 text-[11.5px] font-medium leading-[1.45] transition-colors duration-150 ${
          props.isLight
            ? "bg-black/[0.045] text-[#48484a] hover:bg-black/[0.09] hover:text-[#111113]"
            : "bg-white/[0.07] text-[#c7c7cc] hover:bg-white/[0.13] hover:text-[#f5f5f7]"
        }`}
      >
        <Plus className="w-3 h-3 shrink-0" />
        <span>{props.language === "mm" ? "အမည်ထည့်" : "Alias"}</span>
      </button>
    );
  }

  return (
    <span className="inline-flex items-center gap-1">
      <input
        ref={inputRef}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
          } else if (event.key === "Escape") {
            setDraft("");
            setOpen(false);
          }
        }}
        maxLength={120}
        placeholder={props.language === "mm" ? "မန်ယူ" : "Man Utd"}
        aria-label={props.language === "mm" ? "အခြားအမည် ထည့်ရန်" : "Add another name"}
        className={`w-32 md:w-28 min-h-10 md:min-h-0 rounded-full px-3 py-1 md:py-0.5 text-[12px] leading-[1.5] border outline-none focus:ring-2 ${
          props.isLight
            ? "bg-black/[0.03] border-black/[0.1] text-[#111113] placeholder:text-[#8e8e93] focus:ring-black/[0.12]"
            : "bg-white/[0.06] border-white/[0.12] text-[#f5f5f7] placeholder:text-[#6e6e73] focus:ring-white/[0.18]"
        }`}
      />
      <button
        type="button"
        onClick={commit}
        aria-label={props.language === "mm" ? "အမည် ထည့်မည်" : "Add name"}
        className={`inline-flex h-9 w-9 md:h-7 md:w-7 items-center justify-center rounded-full transition-colors ${
          props.isLight
            ? "text-[#1c1c1e] hover:bg-black/[0.07]"
            : "text-[#f5f5f7] hover:bg-white/[0.1]"
        }`}
      >
        <Check className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => { setDraft(""); setOpen(false); }}
        aria-label={props.language === "mm" ? "မထည့်တော့ပါ" : "Cancel"}
        className={`inline-flex h-9 w-9 md:h-7 md:w-7 items-center justify-center rounded-full transition-colors ${
          props.isLight
            ? "text-[#6e6e73] hover:bg-black/[0.07]"
            : "text-[#8e8e93] hover:bg-white/[0.1]"
        }`}
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </span>
  );
}

/**
 * Static UI strings. Kept at module scope so a render never rebuilds the
 * dictionary — `t()` used to allocate ~50 objects on every call, dozens of
 * times per render.
 */
const TRANSLATIONS: { [k: string]: { mm: string; en: string } } = {
  appName: { mm: "ဘော်လုံးပွဲ ကြေးတိုက်စနစ်", en: "Football Odds Matcher" },
  appSub: { mm: "သပ်ရပ်သော ကြေးစာရွက် ဇယားစနစ်", en: "Clean Odds Sheet System" },
  dash: { mm: "ပင်မ", en: "Dashboard" },
  scan: { mm: "စကန်ရလဒ်", en: "Scan Result" },
  compare: { mm: "တိုက်စစ်ဇယား", en: "Comparison" },
  history: { mm: "မှတ်တမ်း", en: "History" },
  settings: { mm: "ဆက်တင်", en: "Settings" },

  localTitle: { mm: "၁။ Local ကြေးစာရွက် (Baseline)", en: "1. Local Odds Sheet (Baseline)" },
  localSub: { mm: "အဓိက အတည်ပြုမည့် မူရင်းကြေးစာရွက်", en: "Primary reference baseline sheet" },
  localUploadPrompt: { mm: "Local ပုံ သို့မဟုတ် Screenshot တင်ရန် (Click သို့မဟုတ် Ctrl+V)", en: "Upload Local image or paste (Ctrl+V)" },
  localTextPlaceholder: { mm: "သို့မဟုတ် Local ကြေးစာသား/မှတ်စုများ ရိုက်ထည့်ပါ...", en: "Or type local odds notes..." },
  scanLocalBtn: { mm: "Local ကြေး သီးသန့် Scan ဖတ်မည်", en: "Scan Local Sheet Only" },

  onlineTitle: { mm: "၂။ Online Website ကြေးစာရွက်", en: "2. Online Website Odds Sheet" },
  onlineSub: { mm: "တိုက်စစ်မည့် အင်တာနက်ဝဘ်ဆိုက် SS", en: "Website screenshot to compare" },
  onlineUploadPrompt: { mm: "Online Website SS တင်ရန် (Click သို့မဟုတ် Ctrl+V)", en: "Upload Online SS or paste (Ctrl+V)" },
  onlineTextPlaceholder: { mm: "သို့မဟုတ် Online ကြေးစာသား/မှတ်စုများ ရိုက်ထည့်ပါ...", en: "Or type online odds notes..." },
  scanOnlineBtn: { mm: "Online ကြေး သီးသန့် Scan ဖတ်မည်", en: "Scan Online Sheet Only" },

  scanBothBtn: { mm: "စာရွက်နှစ်ခုလုံး ပူးတွဲ Scan ဖတ်မည် (Scan Both)", en: "Scan Both Sheets Simultaneously" },

  // Corner badges. Both are a single line of the same type size, so neither
  // card grows taller than the other; the header keeps clear of them.
  localBadge: { mm: "Local Baseline (အတည်)", en: "LOCAL BASELINE" },
  onlineBadge: { mm: "Online Website", en: "ONLINE WEBSITE" },

  editMode: { mm: "Edit Mode (ပြင်ရန်)", en: "Edit Mode" },
  viewMode: { mm: "View Mode (ကြည့်ရန်)", en: "View Mode" },
  compareVerifiedBtn: { mm: "ဤစစ်ဆေးပြီးသား ဒေတာများကို တိုက်စစ်မည်", en: "Compare Verified Data" },
  backToScan: { mm: "Scan ဇယားသို့ ပြန်သွားရန်", en: "Back to Scan" },
  clearHistory: { mm: "မှတ်တမ်းအားလုံး ဖျက်မည်", en: "Clear All History" },
  noHistory: { mm: "သိမ်းဆည်းထားသော မှတ်တမ်း မရှိသေးပါ။", en: "No saved history records." },
  viewTable: { mm: "ဇယားကြည့်ရန်", en: "View Table" },

  apiProviderLabel: { mm: "AI API Provider ရွေးချယ်ရန်", en: "Select AI API Provider" },
  customApiKeyLabel: { mm: "Custom API Key ထည့်သွင်းရန်", en: "Custom API Key" },
  languageLabel: { mm: "ဘာသာစကား (Language)", en: "Language" },
  themeLabel: { mm: "အရောင်အသွေး (Theme Mode)", en: "Theme Mode" },
  scanModeLabel: { mm: "Scan မြန်နှုန်း (Scan Speed)", en: "Scan Speed" },
  scanModeFast: { mm: "မြန်ဆန်စွာ", en: "Fast" },
  scanModeBalanced: { mm: "မျှတစွာ", en: "Balanced" },
  scanModeAccurate: { mm: "တိကျစွာ", en: "Accurate" },
  scanModeHelp: {
    mm: "Local စကန်တွင် Anchored 5-Step (Time-anchor · ↑ · ကြေးဟောင်း/သစ် · X + ပိတ် · 5:30ညနေ · 20-pt spread စစ်ဆေးမှု) ကို အရင်ဆုံး ဖတ်ပြီး မရလျှင် အရင်စနစ်သို့ auto ဆင်းသည်။ မြန်ဆန်စွာ = ၁ ကြိမ်တည်း အမြန်ဖတ်၊ မျှတစွာ = အသင်းအမည် ၂ ထပ် တပြိုင်နက် စစ်၊ တိကျစွာ = မူရင်းကြည်လင်မှုအပြည့် + ပြဿနာတွေ့မှ ၂ ကြိမ်မြောက် စစ်။",
    en: "Local scans run the 5-step Anchored reader first (Time-anchor, per-row ↑, struck-through old/new, ပိတ်, 5:30ညနေ, 20-pt spread check) and auto-fall back to Legacy. Fast = single pass; Balanced = parallel 2-pass name check; Accurate = full resolution + second check only when rows are flagged.",
  },
  scanModeModels: {
    mm: "သုံးသည့် model — မြန်ဆန်စွာ: gemini-3.5-flash-lite → gemini-helium · မျှတစွာ: gemini-helium → gemini-4-hydrogen → gemini-3.8-flash · တိကျစွာ: gemini-4-hydrogen → gemini-3.8-flash → gemini-helium",
    en: "Models used — Fast: gemini-3.5-flash-lite → gemini-helium · Balanced: gemini-helium → gemini-4-hydrogen → gemini-3.8-flash · Accurate: gemini-4-hydrogen → gemini-3.8-flash → gemini-helium",
  },
  scanModeModelsOpenRouter: {
    mm: "OpenRouter ရွေးထားလျှင် ထို model ကို အသုံးပြုသည် — scan speed က ဖတ်ချိန်နှင့် token ပမာဏကိုသာ ပြောင်းသည်။",
    en: "With OpenRouter selected, your saved model is used — scan speed only changes timing and token budget.",
  },
  baselineSave: { mm: "မူလကြေး သိမ်းမည်", en: "Save Baseline" },
  baselineSaved: {
    mm: "မူလကြေးအဖြစ် သိမ်းဆည်းပြီးပါပြီ။ ယခု ပြန်စကန်ပါ။",
    en: "Current prices saved as baseline. Now re-scan.",
  },
  baselineHelp: {
    mm: "ပြန်စကန်မည့်အဆင့်တွင် ဤခလုတ်ကို နှိပ်ပြီးမှ ပြန်စကန်ပါ။ ကြေးပြောင်းသွားလျှင် မူလကြေးကို ခြစ်ပြပြီး အသစ်ကို အနီဖြင့် ပြပါမည်။",
    en: "Press before re-scanning. Changed prices then show the old price struck through and the new one in red.",
  },
  clearChanges: { mm: "အပြောင်းအလဲ ရှင်းမည်", en: "Clear Changes" },
  changedRows: { mm: "ကြေးပြောင်းသည့် ပွဲစဉ်", en: "changed fixtures" },
  noChange: { mm: "မပြောင်းလဲပါ", en: "No changes" },
};

interface ConfirmRequest {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  tone?: "danger" | "primary";
  icon?: React.ReactNode;
  onConfirm: () => void;
}

function googleSignInErrorMessage(err: unknown, language: "mm" | "en"): string {
  const code = String((err as { code?: string } | null)?.code || "");
  const message = String((err as { message?: string } | null)?.message || "");
  if (code === "auth/popup-closed-by-user") {
    return language === "mm"
      ? "Google Sign-In ဝင်းဒိုးကို ပိတ်လိုက်ပါသည်။"
      : "Google Sign-In window was closed.";
  }
  if (code === "auth/popup-blocked") {
    return language === "mm"
      ? "Browser မှ Popup ကို ပိတ်ထားပါသည်။ Popup ခွင့်ပြုပြီး ထပ်စမ်းပါ။"
      : "Popup was blocked by your browser. Please allow popups and try again.";
  }
  if (code === "auth/unauthorized-domain") {
    const host = typeof window !== "undefined" ? window.location.hostname : "";
    return language === "mm"
      ? `ဤ Domain (${host}) ကို Firebase Authentication ၏ Authorized domains ထဲတွင် မထည့်ရသေးပါ။ Firebase Console > Authentication > Settings > Authorized domains တွင် ထည့်သွင်းပြီး ထပ်စမ်းပါ။`
      : `This domain (${host}) is not in Firebase Authorized domains. Add it under Firebase Console > Authentication > Settings > Authorized domains.`;
  }
  if (code === "auth/operation-not-allowed" || code === "auth/admin-restricted-operation") {
    return language === "mm"
      ? "Google ဝင်ရောက်မှုကို မဖွင့်ရသေးပါ။ Firebase Console → Authentication → Sign-in method → Google ကို Enable လုပ်ပြီး Save ပါ။"
      : "Google sign-in is not enabled. In Firebase Console → Authentication → Sign-in method, enable Google and Save.";
  }
  return (
    message ||
    (language === "mm" ? "Google Sign-In မအောင်မြင်ပါ။" : "Google Sign-In failed.")
  );
}

export default function App() {
  /**
   * Restore the screen from the URL hash first (`#tab=broadcast`), then the
   * localStorage mirror, then fall back to the Dashboard. Without this, a hard
   * refresh re-initialised state to "dashboard" and dropped the user's page.
   */
  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    const fromHash = typeof window !== "undefined" ? parseTabFromHash(window.location.hash) : null;
    return (fromHash ?? loadStoredTab() ?? "dashboard") as AppTab;
  });
  const [confirmRequest, setConfirmRequest] = useState<ConfirmRequest | null>(null);
  const [scanSubTab, setScanSubTab] = useState<ScanSubTab>("local");

  /** Mirror the active tab into the hash + localStorage so refresh/share stays put. */
  useEffect(() => {
    saveStoredTab(activeTab as AppTabId);
    if (typeof window === "undefined") return;
    const targetHash = buildTabHash(activeTab as AppTabId);
    if (window.location.hash !== targetHash) {
      try {
        const base = `${window.location.pathname}${window.location.search}`;
        window.history.replaceState(null, "", `${base}${targetHash}`);
      } catch {
        /* History API can be blocked in sandboxed frames; localStorage still covers refresh. */
      }
    }
  }, [activeTab]);

  /** Manual hash edits, shared links, and browser back/forward stay in sync with the shell. */
  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncFromLocation = () => {
      const tab = parseTabFromHash(window.location.hash);
      if (tab) setActiveTab((prev) => (prev === (tab as AppTab) ? prev : (tab as AppTab)));
    };
    window.addEventListener("hashchange", syncFromLocation);
    window.addEventListener("popstate", syncFromLocation);
    return () => {
      window.removeEventListener("hashchange", syncFromLocation);
      window.removeEventListener("popstate", syncFromLocation);
    };
  }, []);
  const [isEditMode, setIsEditMode] = useState(false);
  /**
   * The Scan Result sheet has a desktop table (xl and up) and a phone/tablet
   * card list. Only one of them is rendered — see `useMediaQuery`.
   */
  const isWideLayout = useMediaQuery("(min-width: 1280px)");
  /**
   * Phone/tablet cards showing their "previous price" fields.
   *
   * The baseline row ("အရင်") used to sit under every price cell on every card,
   * which doubled each cell's height for a value that is blank on almost every
   * row. It is now opt-in per card: a card that actually has a struck-through
   * price opens itself, and the rest stay one line per cell.
   */
  const [prevFieldsOpen, setPrevFieldsOpen] = useState<Set<number>>(new Set());
  const [missingTeamsExpanded, setMissingTeamsExpanded] = useState(false);
  const [scanToolsOpen, setScanToolsOpen] = useState(false);
  const [collapsedLeagues, setCollapsedLeagues] = useState<Set<string>>(() => new Set());
  const [dragTarget, setDragTarget] = useState<"local" | "online" | null>(null);
  const [zoomedUpload, setZoomedUpload] = useState<{ src: string; label: string } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [splashMinElapsed, setSplashMinElapsed] = useState(false);
  const [splashUnmounted, setSplashUnmounted] = useState(false);
  const [isXlViewport, setIsXlViewport] = useState(
    () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(min-width: 1280px)").matches)
  );
  /** The scrolling column. The header hides on downward scroll inside it. */
  const scrollRef = useRef<HTMLDivElement>(null);

  /**
   * The page column keeps its scrollTop across tab switches, so a tab opened
   * from halfway down the previous one appeared to start in the middle of its
   * content — that read as a jump, not a transition. Reset to the top on every
   * change. Reading from the ref (not the tab element) means no flash of the
   * old offset before the new tab paints.
   */
  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    const previous = node.style.scrollBehavior;
    node.style.scrollBehavior = "auto";
    node.scrollTop = 0;
    node.style.scrollBehavior = previous;
  }, [activeTab]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [historyQuery, setHistoryQuery] = useState("");

  /** Desktop rail toggle; mobile keeps the full drawer. */
  const toggleSidebar = () => {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    safeSetLocalStorage(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
  };
  const [showReferenceImage, setShowReferenceImage] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Settings state (saved). Each provider keeps its own key so switching
  // between Gemini and OpenRouter never overwrites the other key.
  const [apiProvider, setApiProvider] = useState<"gemini" | "openrouter">("gemini");
  const [geminiApiKey, setGeminiApiKey] = useState("");
  /** Saved OpenRouter connections (key + endpoint + model). Requests rotate
   *  across them in this order and skip a failed connection automatically. */
  const [openRouterConnections, setOpenRouterConnections] = useState<OpenRouterConnection[]>([]);
  /** Keys stay in sessionStorage by default; persisting them on disk is an
   *  explicit opt-in because any script on the page can read localStorage. */
  const [rememberApiKey, setRememberApiKey] = useState(false);
  const [language, setLanguage] = useState<"mm" | "en">("mm");
  const languageRef = useRef(language);
  useEffect(() => {
    languageRef.current = language;
  }, [language]);
  const [theme, setTheme] = useState<ThemePreference>(readInitialTheme);
  const [systemPrefersLight, setSystemPrefersLight] = useState<boolean>(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-color-scheme: light)").matches;
  });
  const [fontScale, setFontScale] = useState<number>(readInitialFontScale);
  const [followSystemFontSize, setFollowSystemFontSize] = useState<boolean>(
    readInitialFollowSystemFontSize
  );
  const [systemFont, setSystemFont] = useState<SystemFontDetection>(() =>
    detectSystemFont()
  );
  /** Extra platform scaling beyond browser `rem` (1 = default). */
  const systemFontExtraRatio = systemFont.extraRatio;
  /** Device text-size ratio as rendered (root × extra), shown as a percent. */
  const systemFontPercent = systemFontRatioToPercent(systemFont.overallRatio);
  /** Manual slider when Follow System is off; device-derived scale when on. */
  const effectiveFontScale = resolveEffectiveFontScale(
    fontScale,
    followSystemFontSize,
    systemFontExtraRatio
  );
  // Scan speed preset: "fast" leads with the lite models, "balanced" is the
  // default mix, "accurate" spends thinking tokens on hard-to-read photos.
  const [scanMode, setScanMode] = useState<"fast" | "balanced" | "accurate">("balanced");
  // Local odds sheet engine: "anchored" (5-step primary) vs "legacy" (existing pipeline).
  const [localScanEngine, setLocalScanEngine] = useState<"anchored" | "legacy">("anchored");

  // Settings draft state (for OK / Cancel editing in Settings tab)
  const [draftApiProvider, setDraftApiProvider] = useState<"gemini" | "openrouter">("gemini");
  const [draftGeminiApiKey, setDraftGeminiApiKey] = useState("");
  const [draftRememberApiKey, setDraftRememberApiKey] = useState(false);
  /** The OpenRouter connection currently being added or edited in Settings. */
  const [connectionForm, setConnectionForm] = useState<DraftOpenRouterConnection | null>(null);
  const [showApiKey, setShowApiKey] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);
  /** One timer for the saved-chip, so a second save cannot be cleared early by
   *  the first save's timeout. */
  const settingsSavedTimer = useRef<number | null>(null);
  const showSettingsSaved = (message: string) => {
    if (settingsSavedTimer.current !== null) {
      window.clearTimeout(settingsSavedTimer.current);
    }
    setSettingsSavedMsg(message);
    settingsSavedTimer.current = window.setTimeout(() => {
      setSettingsSavedMsg(null);
      settingsSavedTimer.current = null;
    }, 2500);
  };
  const [testLoading, setTestLoading] = useState(false);
  const [openRouterModels, setOpenRouterModels] = useState<{ id: string; name: string; vision: boolean }[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  /** The loaded list stays in memory after a save, but the picker collapses so
   *  the green "saved" message is visible and the edit feels finished. */
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState("");
  const [modelVisionOnly, setModelVisionOnly] = useState(false);
  const filteredOpenRouterModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    return openRouterModels.filter((m) => {
      if (modelVisionOnly && !m.vision) return false;
      if (!q) return true;
      return m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q);
    });
  }, [openRouterModels, modelSearch, modelVisionOnly]);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    keys?: Array<{ index: number; ok: boolean; message: string; model?: string }>;
  } | null>(null);

  // Input state (images kept in memory only so localStorage never overflows)
  const [localImages, setLocalImages] = useState<string[]>([]);
  const [scanQualityIssues, setScanQualityIssues] = useState<string[]>([]);
  const [onlineImages, setOnlineImages] = useState<string[]>([]);
  const localImage = localImages[0] ?? null;
  const onlineImage = onlineImages[0] ?? null;
  const [refImageIdx, setRefImageIdx] = useState(0);
  const [localBatchStatus, setLocalBatchStatus] = useState<{ current: number; total: number } | null>(null);
  const [onlineBatchStatus, setOnlineBatchStatus] = useState<{ current: number; total: number } | null>(null);
  const localMoreInputRef = useRef<HTMLInputElement | null>(null);
  const onlineMoreInputRef = useRef<HTMLInputElement | null>(null);
  const historyImportRef = useRef<HTMLInputElement | null>(null);

  // Editable Scanned Data State
  const [localScanned, setLocalScanned] = useState<ScannedMatch[]>([]);
  const [onlineScanned, setOnlineScanned] = useState<ScannedMatch[]>([]);
  /**
   * Prices frozen by "Save Baseline", kept OUTSIDE the scanned lists. The lists
   * are replaced wholesale by the next scan, so a baseline stored inside them
   * would be thrown away exactly when it is needed.
   */
  const [localBaseline, setLocalBaseline] = useState<ScannedMatch[] | null>(null);
  const [onlineBaseline, setOnlineBaseline] = useState<ScannedMatch[] | null>(null);
  /** The live 555mix column. Kept separate so a scan never overwrites it. */
  const [mix555Scanned, setMix555Scanned] = useState<ScannedMatch[]>([]);
  const [mix555Baseline, setMix555Baseline] = useState<ScannedMatch[] | null>(null);
  /**
   * How often each fixture has moved and when it last moved. Keyed by the
   * feed's numeric id, so it survives the list being rebuilt on every poll.
   */
  const [mix555History, setMix555History] = useState<Mix555History>({});
  const [mix555Loading, setMix555Loading] = useState(false);
  const [mix555Error, setMix555Error] = useState<string | null>(null);
  /**
   * `time` lists the earliest kick-off first, `headline` lifts the big
   * competitions to the top the way the 555mix site itself prints them.
   */
  const [mix555Order, setMix555Order] = useState<Mix555Order>(MIX555_DEFAULT_ORDER);
  const mix555OrderRef = useRef<Mix555Order>(MIX555_DEFAULT_ORDER);
  /** Local clock of the last successful poll, for the tab's "updated" line. */
  const [mix555UpdatedAt, setMix555UpdatedAt] = useState<number | null>(null);
  const [mix555SyncSource, setMix555SyncSource] = useState<"cloud" | "direct" | null>(null);
  const [mix555SyncNote, setMix555SyncNote] = useState<string | null>(null);
  const [teamNamesSubTab, setTeamNamesSubTab] = useState<"local" | "mix555">("local");
  const [mix555CloudCatalog, setMix555CloudCatalog] = useState<Mix555CatalogLeague[]>([]);
  const [mix555CatalogSource, setMix555CatalogSource] = useState<"cloud" | "local" | null>(null);
  const [mix555CatalogUpdatedAt, setMix555CatalogUpdatedAt] = useState<number>(0);
  const [mix555CatalogLoading, setMix555CatalogLoading] = useState(false);
  const [mix555CatalogError, setMix555CatalogError] = useState<string | null>(null);
  const [mix555SyncUrl, setMix555SyncUrl] = useState<string>(() => {
    try {
      return normalizeMix555SyncBase(localStorage.getItem(MIX555_SYNC_URL_STORAGE_KEY) || "");
    } catch {
      return "";
    }
  });
  const [draftMix555SyncUrl, setDraftMix555SyncUrl] = useState<string>(() => {
    try {
      return normalizeMix555SyncBase(localStorage.getItem(MIX555_SYNC_URL_STORAGE_KEY) || "");
    } catch {
      return "";
    }
  });
  const [localScanReviewOpen, setLocalScanReviewOpen] = useState(false);
  const [localScanReviewItems, setLocalScanReviewItems] = useState<LocalMix555ReviewItem[]>([]);
  const [localScanReviewAutoPairs, setLocalScanReviewAutoPairs] = useState(0);
  const [localScanReviewSaving, setLocalScanReviewSaving] = useState(false);
  const [localScanDraftRows, setLocalScanDraftRows] = useState<ScannedMatch[] | null>(null);
  const [localScanRowChecks, setLocalScanRowChecks] = useState<LocalMix555RowCheck[]>([]);
  const [localScanMix555Options, setLocalScanMix555Options] = useState<LocalScanMix555Option[]>([]);
  const [unmatchedMix555PickRow, setUnmatchedMix555PickRow] = useState<number | null>(null);
  const [localScanDraftStats, setLocalScanDraftStats] = useState<{
    totalRows: number;
    autoLinkedPairs: number;
    autoLinkedTeams: number;
    pendingReviews: number;
    keptLocalOverrides: number;
    noMatchRows: number;
    oddsConflicts: number;
  } | null>(null);
  const mix555CatalogLeaguesRef = useRef<Mix555CatalogLeague[]>([]);
  const [mix555CustomAliases, setMix555CustomAliases] = useState<Mix555CustomAliasMap>(() => {
    try {
      const raw = window.localStorage.getItem(MIX555_ALIASES_KEY);
      if (!raw) return {};
      const migrated = migrateMix555CustomAliases(JSON.parse(raw));
      // Persist the migrated team-only keys once so old league-scoped entries
      // do not come back after a refresh.
      safeSetLocalStorage(MIX555_ALIASES_KEY, JSON.stringify(migrated));
      return migrated;
    } catch {
      return {};
    }
  });
  const [mix555LocalAliasesUpdatedAt, setMix555LocalAliasesUpdatedAt] = useState<number>(() => {
    try {
      const raw = window.localStorage.getItem(MIX555_ALIASES_UPDATED_KEY);
      const parsed = Number(raw);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  });
  const mix555AliasesRef = useRef<Mix555CustomAliasMap>({});
  const mix555AliasesUpdatedRef = useRef(0);
  const mix555AliasesLoadedRef = useRef(false);
  const mix555SignedInRef = useRef(false);
  const mix555AliasSyncChainRef = useRef<Promise<void>>(Promise.resolve());
  const mix555KnownTotalsRef = useRef<{ leagues: number; teams: number } | null>(null);
  const mix555NotifyReadyRef = useRef(false);
  const mix555ArrivalTimerRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    mix555AliasesRef.current = mix555CustomAliases;
    mix555AliasesUpdatedRef.current = mix555LocalAliasesUpdatedAt;
  }, [mix555CustomAliases, mix555LocalAliasesUpdatedAt]);
  /** First time this device saw a 555mix club, so fallback mode can still tell
   *  today's newcomers from clubs collected on earlier days. */
  const [mix555LocalFirstSeen, setMix555LocalFirstSeen] = useState<Record<string, number>>(() => {
    try {
      const raw = window.localStorage.getItem(MIX555_FIRST_SEEN_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, number>)
        : {};
    } catch {
      return {};
    }
  });
  /** Fixture whose 555mix price-move history modal is currently open (tap-friendly on touch devices). */
  const [mix555MoveTarget, setMix555MoveTarget] = useState<{
    id: string;
    homeTeam: string;
    awayTeam: string;
    league: string;
  } | null>(null);
  const [mix555OrderMenuOpen, setMix555OrderMenuOpen] = useState(false);

  // Archived Result History slates (read-only view of past days stored in D1)
  const [mix555Slates, setMix555Slates] = useState<Mix555SlateSummary[]>([]);
  const [mix555SlatesLoading, setMix555SlatesLoading] = useState(false);
  const [mix555SelectedSlateId, setMix555SelectedSlateId] = useState<number | null>(null);
  const [mix555ArchiveRows, setMix555ArchiveRows] = useState<ScannedMatch[]>([]);
  const mix555ArchiveRowsRef = useRef<ScannedMatch[]>([]);
  const [mix555ArchiveHistory, setMix555ArchiveHistory] = useState<Mix555History>({});
  const [mix555ArchiveDate, setMix555ArchiveDate] = useState<string>("");
  const [mix555ArchiveLoading, setMix555ArchiveLoading] = useState(false);
  const [mix555ArchiveError, setMix555ArchiveError] = useState<string | null>(null);
  const [mix555ArchiveLiveDay, setMix555ArchiveLiveDay] = useState<{
    date: string;
    matches: any[];
    leagues: any[];
  } | null>(null);
  const [mix555DateMenuOpen, setMix555DateMenuOpen] = useState(false);

  // Admin Users & Permissions UI draft state (persisted locally in browser)
  const [managedMembers, setManagedMembers] = useState<ManagedMember[]>(() =>
    loadManagedMembers()
  );
  const [rolePermissions, setRolePermissions] = useState<RolePermissionMatrix>(() =>
    loadRolePermissions()
  );
  const pendingUsersCount = useMemo(
    () => managedMembers.reduce((sum, m) => sum + (m.status === "pending" ? 1 : 0), 0),
    [managedMembers]
  );
  const handleSaveMembers = (next: ManagedMember[]) => {
    setManagedMembers(next);
    saveManagedMembers(next);
  };
  const handleSavePermissions = (next: RolePermissionMatrix) => {
    setRolePermissions(next);
    saveRolePermissions(next);
  };
  const handleResetPermissions = () => {
    const fresh = cloneDefaultRolePermissions();
    setRolePermissions(fresh);
    saveRolePermissions(fresh);
  };

  // In-app odds change notices (persisted locally)
  const [mix555Notices, setMix555Notices] = useState<Mix555NoticeItem[]>(() => {
    try {
      const raw = window.localStorage.getItem("odds_mix555_notices");
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed) ? (parsed.slice(0, 100) as Mix555NoticeItem[]) : [];
    } catch {
      return [];
    }
  });
  const [mix555NoticeOpen, setMix555NoticeOpen] = useState(false);
  const [mix555NoticeEnabled, setMix555NoticeEnabled] = useState<boolean>(() => {
    try {
      const raw = window.localStorage.getItem("odds_mix555_notice_enabled");
      return raw === null ? true : raw === "1";
    } catch {
      return true;
    }
  });
  const [mix555NoticeSound, setMix555NoticeSound] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem("odds_mix555_notice_sound") === "1";
    } catch {
      return false;
    }
  });
  const [mix555NoticeFilter, setMix555NoticeFilter] = useState<NoticeFilter>(() => {
    try {
      const raw = window.localStorage.getItem("odds_mix555_notice_filter");
      return raw === "body" || raw === "goal" || raw === "match" ? raw : "all";
    } catch {
      return "all";
    }
  });
  const [mix555NoticeSoundTone, setMix555NoticeSoundTone] = useState<NoticeSoundTone>(() => {
    try {
      const raw = window.localStorage.getItem("odds_mix555_notice_tone");
      return isValidNoticeSoundTone(raw) ? raw : DEFAULT_NOTICE_SOUND_TONE;
    } catch {
      return DEFAULT_NOTICE_SOUND_TONE;
    }
  });
  const [matchNotices, setMatchNotices] = useState<MatchNoticeItem[]>(() => {
    try {
      const raw = window.localStorage.getItem("odds_match_notices");
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed) ? (parsed.slice(0, 100) as MatchNoticeItem[]) : [];
    } catch {
      return [];
    }
  });
  const [matchAlertPrefs, setMatchAlertPrefs] = useState<MatchAlertPreferences>(() => {
    try {
      const raw = window.localStorage.getItem("odds_match_alert_prefs");
      return raw ? normalizeMatchAlertPrefs(JSON.parse(raw)) : { ...DEFAULT_MATCH_ALERT_PREFS };
    } catch {
      return { ...DEFAULT_MATCH_ALERT_PREFS };
    }
  });
  const [mix555NoticeToast, setMix555NoticeToast] = useState<{
    items: UnifiedNoticeItem[];
    id: number;
  } | null>(null);
  /* ---------------- Closed-app push (Web Push) ---------------- */
  const [pushPrefs, setPushPrefs] = useState<PushPreferences>(() =>
    typeof window === "undefined" ? { ...DEFAULT_PUSH_PREFS } : loadPushPrefs()
  );
  const [pushSupported] = useState<boolean>(() =>
    typeof window === "undefined" ? false : isPushSupported()
  );
  const [pushUnavailable] = useState<PushUnavailableReason | null>(() =>
    typeof window === "undefined" ? "unsupported" : pushUnavailableReason()
  );
  const [pushPerm, setPushPerm] = useState<PushPermissionState>(() =>
    typeof window === "undefined" ? "unsupported" : pushPermission()
  );
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMessage, setPushMessage] = useState<string | null>(null);
  const pushPrefsRef = useRef<PushPreferences>(pushPrefs);
  useEffect(() => {
    pushPrefsRef.current = pushPrefs;
  }, [pushPrefs]);
  const pushSyncSigRef = useRef("");
  const MATCH_ALERT_SNAPSHOTS_KEY = "odds_match_alert_snapshots_v1";
  const NOTICE_APP_STATE_KEY = "odds_notice_app_state_v1";

  const loadPersistedMatchSnapshots = (): Map<string, FixtureSnapshot> => {
    const out = new Map<string, FixtureSnapshot>();
    try {
      const raw = window.localStorage.getItem(MATCH_ALERT_SNAPSHOTS_KEY);
      if (!raw) return out;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return out;
      for (const [id, entry] of Object.entries(parsed)) {
        if (!id || !entry || typeof entry !== "object") continue;
        const e = entry as Record<string, unknown>;
        const status = typeof e.s === "string" ? e.s : typeof e.status === "string" ? e.status : "";
        const homeScore =
          typeof e.h === "number"
            ? e.h
            : typeof e.homeScore === "number"
            ? e.homeScore
            : null;
        const awayScore =
          typeof e.a === "number"
            ? e.a
            : typeof e.awayScore === "number"
            ? e.awayScore
            : null;
        out.set(id, { status, homeScore, awayScore });
      }
    } catch {
      // Ignore corrupt cache
    }
    return out;
  };

  const serializeMatchSnapshots = (map: Map<string, FixtureSnapshot>): string => {
    const out: Record<string, { s: string; h: number | null; a: number | null }> = {};
    const entries = Array.from(map.entries());
    const trimmed = entries.length > 500 ? entries.slice(entries.length - 500) : entries;
    for (const [id, snap] of trimmed) {
      out[id] = { s: snap.status, h: snap.homeScore, a: snap.awayScore };
    }
    return JSON.stringify(out);
  };

  const [noticeAppState, setNoticeAppState] = useState<NoticeAppState>(() => {
    const fallback: NoticeAppState = {
      readAtMs: 0,
      clearedAtMs: 0,
      oddsEnabled: mix555NoticeEnabled,
      matchEnabled: matchAlertPrefs.enabled,
      matchKickoff: matchAlertPrefs.kickoff,
      matchScore: matchAlertPrefs.score,
      matchFinished: matchAlertPrefs.finished,
      filter: mix555NoticeFilter,
    };
    try {
      const raw = window.localStorage.getItem(NOTICE_APP_STATE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<NoticeAppState>;
      return {
        readAtMs: typeof parsed.readAtMs === "number" && Number.isFinite(parsed.readAtMs) ? parsed.readAtMs : 0,
        clearedAtMs:
          typeof parsed.clearedAtMs === "number" && Number.isFinite(parsed.clearedAtMs) ? parsed.clearedAtMs : 0,
        oddsEnabled: typeof parsed.oddsEnabled === "boolean" ? parsed.oddsEnabled : fallback.oddsEnabled,
        matchEnabled: typeof parsed.matchEnabled === "boolean" ? parsed.matchEnabled : fallback.matchEnabled,
        matchKickoff: typeof parsed.matchKickoff === "boolean" ? parsed.matchKickoff : fallback.matchKickoff,
        matchScore: typeof parsed.matchScore === "boolean" ? parsed.matchScore : fallback.matchScore,
        matchFinished: typeof parsed.matchFinished === "boolean" ? parsed.matchFinished : fallback.matchFinished,
        filter:
          parsed.filter === "body" || parsed.filter === "goal" || parsed.filter === "match"
            ? parsed.filter
            : fallback.filter,
      };
    } catch {
      return fallback;
    }
  });
  const noticeAppStateRef = useRef<NoticeAppState>(noticeAppState);
  const firebaseUidRef = useRef<string | null>(null);
  const syncedNoticeIdsRef = useRef<Set<string>>(new Set());
  const noticeCloudHydratedRef = useRef(false);
  const dirtyNotificationsRef = useRef(false);

  const mix555NoticeReadyRef = useRef(false);
  const mix555NoticeSeenIdsRef = useRef<Set<string>>(new Set());
  const mix555NoticeToastTimerRef = useRef<number | undefined>(undefined);
  const mix555NoticeEnabledRef = useRef(mix555NoticeEnabled);
  const mix555NoticeSoundRef = useRef(mix555NoticeSound);
  const mix555NoticeFilterRef = useRef(mix555NoticeFilter);
  const mix555NoticeSoundToneRef = useRef(mix555NoticeSoundTone);
  const matchAlertPrefsRef = useRef(matchAlertPrefs);
  const initialMatchSnapshotsRef = useRef<Map<string, FixtureSnapshot> | null>(null);
  if (initialMatchSnapshotsRef.current === null) {
    initialMatchSnapshotsRef.current = loadPersistedMatchSnapshots();
  }
  const matchAlertReadyRef = useRef(initialMatchSnapshotsRef.current.size > 0);
  const matchAlertSnapshotsRef = useRef<Map<string, FixtureSnapshot>>(initialMatchSnapshotsRef.current);
  const matchNoticeSeenIdsRef = useRef<Set<string>>(new Set());

  const [alertTemplates, setAlertTemplates] = useState<AlertTemplates>(() => loadAlertTemplates());
  const alertTemplatesRef = useRef<AlertTemplates>(alertTemplates);
  useEffect(() => {
    alertTemplatesRef.current = alertTemplates;
  }, [alertTemplates]);

  const formatDesktopNotice = (items: UnifiedNoticeItem[], isMm: boolean) => {
    const first = items[0];
    const tpl = alertTemplatesRef.current;
    let title: string;
    let bodyLine: string;
    if (isMatchNoticeItem(first)) {
      if (first.kind === "kickoff") {
        const vars = {
          home: first.homeTeam,
          away: first.awayTeam,
          league: first.league,
          score: first.to || "LIVE",
          minute: first.minute ? `${first.minute}'` : "LIVE",
          kind: isMm ? "ပွဲစ" : "Kick-off",
        };
        title =
          renderAlertTemplate(tpl.kickoffTitle, vars) ||
          (isMm ? `⚽ စတင်ပြီး — ${first.homeTeam} vs ${first.awayTeam}` : `⚽ Kick-off — ${first.homeTeam} vs ${first.awayTeam}`);
        bodyLine = renderAlertTemplate(tpl.kickoffBody, vars);
      } else if (first.kind === "score") {
        const minText = first.minute ? `${first.minute}'` : "";
        const scoreInfo = resolveGoalScoreDisplay(first);
        const kindText = scoreInfo.isMultiSide
          ? isMm ? "ရလဒ်" : "Score"
          : scoreInfo.isScoreCorrection
          ? isMm ? "ပြင်ဆင်" : "Corrected"
          : isMm ? "ဂိုး" : "Goal";
        const displayTo =
          scoreInfo.homeScored && scoreInfo.homeTo !== null && scoreInfo.awayTo !== null
            ? `[${scoreInfo.homeTo}] - ${scoreInfo.awayTo}`
            : scoreInfo.awayScored && scoreInfo.homeTo !== null && scoreInfo.awayTo !== null
            ? `${scoreInfo.homeTo} - [${scoreInfo.awayTo}]`
            : scoreInfo.cleanTo;
        const vars = {
          home: first.homeTeam,
          away: first.awayTeam,
          league: first.league,
          from: scoreInfo.cleanFrom || first.from,
          to: displayTo,
          score: displayTo,
          minute: minText,
          kind: kindText,
        };
        const fallbackEmoji = scoreInfo.isMultiSide ? "🔄" : scoreInfo.isScoreCorrection ? "↩️" : "🥅";
        title =
          renderAlertTemplate(tpl.scoreTitle, vars) ||
          (isMm
            ? `${fallbackEmoji} ${kindText} — ${first.homeTeam} vs ${first.awayTeam}`
            : `${fallbackEmoji} ${kindText} — ${first.homeTeam} vs ${first.awayTeam}`);
        bodyLine = renderAlertTemplate(tpl.scoreBody, vars);
      } else {
        const vars = {
          home: first.homeTeam,
          away: first.awayTeam,
          league: first.league,
          score: first.to,
          minute: "FT",
          kind: isMm ? "ပွဲပြီး" : "FT",
        };
        title =
          renderAlertTemplate(tpl.finishedTitle, vars) ||
          (isMm ? `🏁 ပြီးဆုံး — ${first.homeTeam} vs ${first.awayTeam}` : `🏁 Full-time — ${first.homeTeam} vs ${first.awayTeam}`);
        bodyLine = renderAlertTemplate(tpl.finishedBody, vars);
      }
    } else {
      const kindLabel =
        first.kind === "body"
          ? isMm
            ? "ဘော်ဒီ"
            : "Body"
          : first.kind === "goal"
            ? isMm
              ? "ဂိုးပေါင်း"
              : "Goal Line"
            : isMm
              ? "အပေါ်/အောက်"
              : "Side";
      const vars = {
        home: first.homeTeam,
        away: first.awayTeam,
        league: first.league,
        from: first.from,
        to: first.to,
        kind: kindLabel,
      };
      title =
        renderAlertTemplate(tpl.oddsTitle, vars) ||
        (isMm ? `📊 ${kindLabel} ပြောင်း — ${first.homeTeam} vs ${first.awayTeam}` : `📊 ${kindLabel} move — ${first.homeTeam} vs ${first.awayTeam}`);
      bodyLine = renderAlertTemplate(tpl.oddsBody, vars);
    }
    const extra = items.length > 1 ? (isMm ? ` (+${items.length - 1} ခု)` : ` (+${items.length - 1} more)`) : "";
    return {
      title,
      body: `${bodyLine}${extra}`,
      tag: `local-${first.kind}-${first.id}`.slice(0, 64),
    };
  };

  const showUnifiedNoticeToast = (items: UnifiedNoticeItem[], durationMs = 5500) => {
    if (items.length === 0) return;
    setMix555NoticeToast({ items, id: Date.now() });
    if (mix555NoticeToastTimerRef.current) window.clearTimeout(mix555NoticeToastTimerRef.current);
    mix555NoticeToastTimerRef.current = window.setTimeout(() => {
      setMix555NoticeToast(null);
    }, durationMs);
    if (mix555NoticeSoundRef.current) {
      const first = items[0];
      const dir = isMatchNoticeItem(first)
        ? first.kind === "finished"
          ? "flat"
          : "up"
        : first.direction;
      playNoticeSound(mix555NoticeSoundToneRef.current, dir);
    }

    const desktopPrefs = pushPrefsRef.current;
    if (
      desktopPrefs.enabled &&
      desktopPrefs.desktopFallback &&
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      const allowedDesktop = items.filter((item) => {
        if (isMatchNoticeItem(item)) {
          if (item.kind === "kickoff") return desktopPrefs.kickoff;
          if (item.kind === "score") return desktopPrefs.score;
          return desktopPrefs.finished;
        }
        return desktopPrefs.odds;
      });
      if (allowedDesktop.length > 0) {
        const isMm = languageRef.current === "mm";
        const payload = formatDesktopNotice(allowedDesktop, isMm);
        void showLocalDesktopNotification({
          title: payload.title,
          body: payload.body,
          tag: payload.tag,
          lang: isMm ? "my" : "en",
        });
      }
    }
  };

  const mergeSyncedNoticeLists = <T extends { id: string; at: number; read: boolean }>(
    localItems: T[],
    cloudItems: T[],
    clearedAtMs: number,
    readAtMs: number
  ): T[] => {
    const byId = new Map<string, T>();
    for (const item of [...cloudItems, ...localItems]) {
      if (!item?.id || item.at <= clearedAtMs) continue;
      const existing = byId.get(item.id);
      const isRead = Boolean(item.read) || (readAtMs > 0 && item.at <= readAtMs);
      if (!existing) {
        byId.set(item.id, isRead !== item.read ? { ...item, read: isRead } : item);
      } else {
        const mergedRead = existing.read || isRead;
        const newer = item.at > existing.at ? item : existing;
        byId.set(item.id, mergedRead !== newer.read ? { ...newer, read: mergedRead } : newer);
      }
    }
    return Array.from(byId.values())
      .sort((a, b) => b.at - a.at)
      .slice(0, 100);
  };

  const pushNoticeAppState = (overrides: {
    readAtMs?: number;
    clearedAtMs?: number;
    oddsEnabled?: boolean;
    matchAlertPrefs?: MatchAlertPreferences;
    filter?: NoticeFilter;
  }) => {
    const prev = noticeAppStateRef.current;
    const nextPrefs = overrides.matchAlertPrefs ?? {
      enabled: prev.matchEnabled,
      kickoff: prev.matchKickoff,
      score: prev.matchScore,
      finished: prev.matchFinished,
    };
    const nextState: NoticeAppState = {
      readAtMs: overrides.readAtMs ?? prev.readAtMs,
      clearedAtMs: overrides.clearedAtMs ?? prev.clearedAtMs,
      oddsEnabled: overrides.oddsEnabled ?? prev.oddsEnabled,
      matchEnabled: nextPrefs.enabled,
      matchKickoff: nextPrefs.kickoff,
      matchScore: nextPrefs.score,
      matchFinished: nextPrefs.finished,
      filter: overrides.filter ?? prev.filter,
    };
    noticeAppStateRef.current = nextState;
    setNoticeAppState(nextState);
    safeSetLocalStorage(NOTICE_APP_STATE_KEY, JSON.stringify(nextState));
    const uid = firebaseUidRef.current;
    if (uid) {
      void saveNoticeAppState(uid, {
        readAtMs: nextState.readAtMs,
        clearedAtMs: nextState.clearedAtMs,
        oddsEnabled: nextState.oddsEnabled,
        matchAlertPrefs: nextPrefs,
        filter: nextState.filter,
      });
    }
  };

  useEffect(() => {
    noticeAppStateRef.current = noticeAppState;
  }, [noticeAppState]);
  useEffect(() => {
    mix555NoticeEnabledRef.current = mix555NoticeEnabled;
  }, [mix555NoticeEnabled]);
  useEffect(() => {
    mix555NoticeSoundRef.current = mix555NoticeSound;
  }, [mix555NoticeSound]);
  useEffect(() => {
    mix555NoticeFilterRef.current = mix555NoticeFilter;
  }, [mix555NoticeFilter]);
  useEffect(() => {
    mix555NoticeSoundToneRef.current = mix555NoticeSoundTone;
  }, [mix555NoticeSoundTone]);
  useEffect(() => {
    matchAlertPrefsRef.current = matchAlertPrefs;
  }, [matchAlertPrefs]);

  // Unified Settings draft state (all Settings edits require explicit Save)
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId | null>(null);
  const pendingSettingsSectionRef = useRef<SettingsSectionId | null>(null);
  const openSettingsSection = useCallback(
    (section: SettingsSectionId | null) => {
      setSettingsSection(section);
      if (activeTab !== "settings") {
        pendingSettingsSectionRef.current = section;
        setActiveTab("settings");
      } else {
        pendingSettingsSectionRef.current = null;
      }
      scrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
    },
    [activeTab]
  );
  const [draftLanguage, setDraftLanguage] = useState<"mm" | "en">(language);
  const [draftTheme, setDraftTheme] = useState<ThemePreference>(theme);
  const [draftFontScale, setDraftFontScale] = useState<number>(fontScale);
  const [draftFollowSystemFontSize, setDraftFollowSystemFontSize] =
    useState<boolean>(followSystemFontSize);
  const [draftScanMode, setDraftScanMode] = useState<"fast" | "balanced" | "accurate">(scanMode);
  const [draftLocalScanEngine, setDraftLocalScanEngine] =
    useState<"anchored" | "legacy">(localScanEngine);
  const [draftMix555NoticeEnabled, setDraftMix555NoticeEnabled] = useState<boolean>(mix555NoticeEnabled);
  const [draftMatchAlertPrefs, setDraftMatchAlertPrefs] = useState<MatchAlertPreferences>(matchAlertPrefs);
  const [draftMix555NoticeFilter, setDraftMix555NoticeFilter] = useState<NoticeFilter>(mix555NoticeFilter);
  const [draftMix555NoticeSound, setDraftMix555NoticeSound] = useState<boolean>(mix555NoticeSound);
  const [draftMix555NoticeSoundTone, setDraftMix555NoticeSoundTone] = useState<NoticeSoundTone>(mix555NoticeSoundTone);
  const [draftOpenRouterConnections, setDraftOpenRouterConnections] = useState<OpenRouterConnection[]>([]);

  // Follow live OS theme changes when Appearance is set to "system".
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const handleChange = (e: MediaQueryListEvent) => setSystemPrefersLight(e.matches);
    setSystemPrefersLight(mq.matches);
    mq.addEventListener?.("change", handleChange);
    return () => mq.removeEventListener?.("change", handleChange);
  }, []);

  useEffect(() => {
    const resolved: "dark" | "light" =
      theme === "system" ? (systemPrefersLight ? "light" : "dark") : theme;
    const light = resolved === "light";
    const shell = light ? "#f2f2f7" : "#09090b";
    document.documentElement.style.setProperty("--app-bg", shell);
    document.documentElement.style.colorScheme = resolved;
    document.documentElement.dataset.theme = resolved;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", shell);
  }, [theme, systemPrefersLight]);

  useEffect(() => {
    document.documentElement.style.setProperty("--font-scale", String(effectiveFontScale));
  }, [effectiveFontScale]);

  // Track the device's text size on PC, phone, and tablet (also feeds the
  // Settings preview while Follow System is off).
  useEffect(() => {
    setSystemFont(detectSystemFont());
    return watchSystemFont((detection) => setSystemFont(detection));
  }, []);

  /* The CSS line-box floor for Myanmar keys off this attribute. Myanmar's
   * above-vowel and below-tail stack is taller than Latin, so leading-none
   * boxes clipped it inside any `truncate`. */
  useEffect(() => {
    document.documentElement.lang = language === "mm" ? "my" : "en";
  }, [language]);

  useEffect(() => {
    for (const item of mix555Notices) mix555NoticeSeenIdsRef.current.add(item.id);
  }, [mix555Notices]);
  useEffect(() => {
    for (const item of matchNotices) matchNoticeSeenIdsRef.current.add(item.id);
  }, [matchNotices]);
  useEffect(() => {
    if (!mix555OrderMenuOpen && !mix555DateMenuOpen) return;
    const close = () => {
      setMix555OrderMenuOpen(false);
      setMix555DateMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    const onScroll = (event: Event) => {
      const target = event.target as Node | null;
      if (target && mix555MenuPanelRef.current?.contains(target)) return;
      close();
    };
    document.addEventListener("keydown", onKeyDown);
    // Close only when scrolling outside the open menu panel itself.
    window.addEventListener("resize", close);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [mix555OrderMenuOpen, mix555DateMenuOpen]);

  /**
   * Everything a handler needs to act on "the sheet the user is looking at".
   *
   * The Scan tab has three columns now (Local / Online / 555mix). Every editor
   * — rename, add row, delete row, pick arrow, clear, export — has to reach the
   * right one. Writing `if (tab === "local") … else …` in each of them meant a
   * new column silently fell through to Online and edited the wrong sheet, so
   * the three lists are resolved here once and the handlers stay the same shape.
   */
  const scanSide = (subTab: ScanSubTab) => {
    const write = (
      setter: (rows: ScannedMatch[]) => void,
      key: string,
      rows: ScannedMatch[]
    ) => {
      setter(rows);
      safeSetLocalStorage(key, JSON.stringify(rows));
      if (key === "odds_local_scanned") safeSetLocalStorage("odds_local_scanned_at", String(Date.now()));
      if (key === "odds_mix555_scanned") safeSetLocalStorage("odds_mix555_scanned_at", String(Date.now()));
    };
    const writeSoon = (
      setter: (rows: ScannedMatch[]) => void,
      key: string,
      rows: ScannedMatch[]
    ) => {
      setter(rows);
      scheduleLocalStorageWrite(key, JSON.stringify(rows));
      if (key === "odds_local_scanned") safeSetLocalStorage("odds_local_scanned_at", String(Date.now()));
      if (key === "odds_mix555_scanned") safeSetLocalStorage("odds_mix555_scanned_at", String(Date.now()));
    };
    const setBaselineOf = (
      setter: (rows: ScannedMatch[] | null) => void,
      key: string,
      rows: ScannedMatch[] | null
    ) => {
      setter(rows);
      if (rows) safeSetLocalStorage(key, JSON.stringify(rows));
      else safeRemoveLocalStorage(key);
    };

    if (subTab === "local") {
      return {
        list: localScanned,
        baseline: localBaseline,
        save: (rows: ScannedMatch[]) => write(setLocalScanned, "odds_local_scanned", rows),
        saveSoon: (rows: ScannedMatch[]) =>
          writeSoon(setLocalScanned, "odds_local_scanned", rows),
        saveBaseline: (rows: ScannedMatch[] | null) =>
          setBaselineOf(setLocalBaseline, "odds_local_baseline", rows),
        sideLabel: "Local Baseline",
      };
    }
    if (subTab === "mix555") {
      return {
        list: mix555Scanned,
        baseline: mix555Baseline,
        save: (rows: ScannedMatch[]) => write(setMix555Scanned, "odds_mix555_scanned", rows),
        saveSoon: (rows: ScannedMatch[]) =>
          writeSoon(setMix555Scanned, "odds_mix555_scanned", rows),
        saveBaseline: (rows: ScannedMatch[] | null) =>
          setBaselineOf(setMix555Baseline, "odds_mix555_baseline", rows),
        sideLabel: "555mix",
      };
    }
    return {
      list: onlineScanned,
      baseline: onlineBaseline,
      save: (rows: ScannedMatch[]) => write(setOnlineScanned, "odds_online_scanned", rows),
      saveSoon: (rows: ScannedMatch[]) =>
        writeSoon(setOnlineScanned, "odds_online_scanned", rows),
      saveBaseline: (rows: ScannedMatch[] | null) =>
        setBaselineOf(setOnlineBaseline, "odds_online_baseline", rows),
      sideLabel: "Online Website",
    };
  };

  /* ---------------------------------------------------------------- *
   * 555mix live feed
   * ---------------------------------------------------------------- */

  /** Latest values the poll timer needs, so it never restarts to see them. */
  const mix555HistoryRef = useRef<Mix555History>({});
  const mix555ScannedRef = useRef<ScannedMatch[]>([]);
  useEffect(() => {
    mix555ArchiveRowsRef.current = mix555ArchiveRows;
  }, [mix555ArchiveRows]);
  const mix555BaselineRef = useRef<ScannedMatch[] | null>(null);
  /** Guards against a slow reply overlapping the next minute's request. */
  const mix555InFlightRef = useRef(false);
  const mix555SyncUrlRef = useRef<string>(mix555SyncUrl);
  useEffect(() => {
    mix555SyncUrlRef.current = mix555SyncUrl;
  }, [mix555SyncUrl]);
  useEffect(() => {
    mix555HistoryRef.current = mix555History;
  }, [mix555History]);
  useEffect(() => {
    mix555ScannedRef.current = mix555Scanned;
  }, [mix555Scanned]);
  useEffect(() => {
    mix555BaselineRef.current = mix555Baseline;
  }, [mix555Baseline]);

  /**
   * Pulls the public 555mix feed once and folds it into the third column.
   *
   * The request is a plain browser `fetch`, on purpose. The feed answers with
   * `access-control-allow-origin: *`, so the call comes from the reader's own
   * address instead of a server; and it never goes through `/api/*`, because a
   * dead endpoint must leave the OCR path exactly as it was. The screenshot
   * scan stays the fallback, never a victim.
   *
   * A row the reader renamed by hand keeps its name: only the prices are taken
   * from the new poll. Otherwise every minute would silently undo an edit.
   */
  const pullMix555 = async (): Promise<void> => {
    if (mix555InFlightRef.current) return;
    mix555InFlightRef.current = true;
    setMix555Loading(true);
    try {
      const now = Date.now();
      let rawMatches: Mix555Payload["matches"] = undefined;
      let nextHistory: Mix555History | null = null;
      let source: "cloud" | "direct" = "direct";
      let syncNote: string | null = null;
      let updatedAt = now;

      // Prefer same-origin `/api/mix555/snapshot` (reads Cloudflare D1 directly via REST API,
      // avoiding *.workers.dev routing issues), then optional external Worker URL.
      const mix555SyncBase = normalizeMix555SyncBase(mix555SyncUrlRef.current || MIX555_SYNC_URL_DEFAULT);
      const syncCandidates = [
        "/api/mix555/snapshot",
        ...(mix555SyncBase ? [`${mix555SyncBase}/api/mix555/snapshot`] : []),
      ];
      for (const syncEndpoint of syncCandidates) {
        try {
          const syncRes = await fetch(syncEndpoint, {
            cache: "no-store",
            headers: { accept: "application/json" },
          });
          if (syncRes.ok) {
            const snap = (await syncRes.json()) as Mix555SnapshotPayload;
            if (Array.isArray(snap?.matches) && snap.matches.length > 0) {
              rawMatches = snap.matches;
              nextHistory = snap.history && typeof snap.history === "object" ? snap.history : {};
              updatedAt = Number.isFinite(snap.updatedAt) && snap.updatedAt > 0 ? snap.updatedAt : now;
              source = "cloud";
              syncNote = null;
              break;
            }
            syncNote = "Cloud snapshot returned 0 matches";
          } else {
            let serverError = "";
            try {
              const errBody = (await syncRes.json()) as { error?: string };
              if (errBody?.error) serverError = errBody.error;
            } catch {
              // ignore non-JSON error bodies
            }
            syncNote = serverError || `Cloud HTTP ${syncRes.status}`;
          }
        } catch (syncErr) {
          syncNote = `Cloud unreachable (${syncErr instanceof Error ? syncErr.message : String(syncErr)})`;
        }
      }
      if (source !== "cloud" && syncNote) {
        console.warn("[mix555] Falling back to server proxy feed:", syncNote);
      }

      if (!rawMatches) {
        const response = await fetch("/api/mix555/feed", {
          cache: "no-store",
          headers: { accept: "application/json" },
        });
        if (!response.ok) {
          let detail = `HTTP ${response.status}`;
          try {
            const errJson = (await response.json()) as { error?: string };
            if (errJson?.error) detail = errJson.error;
          } catch {
            // ignore non-JSON body
          }
          throw new Error(detail);
        }
        const payload = (await response.json()) as Mix555Payload;
        rawMatches = payload?.matches;
        source = "direct";
      }

      // Ordered before anything else reads it, so the merge, the baseline pass,
      // the saved list and the on-screen list all share one order. The feed's
      // own position is stamped first so the Dashboard box and the `default`
      // sort can always fall back to the raw API order.
      const fresh = orderMix555Rows(
        adaptMix555Matches(rawMatches).map((row, feedIndex) => ({
          ...row,
          mix555FeedIndex: feedIndex,
        })),
        mix555OrderRef.current
      );
      if (fresh.length === 0) {
        // An empty feed means nothing is open right now. Keep the last list
        // rather than blanking a column the reader may be reading.
        setMix555Error(
          language === "mm" ? "555mix တွင် ယခု ဖွင့်ထားသောပွဲ မရှိပါ" : "555mix has no open fixtures right now"
        );
        return;
      }

      const persistedHistory =
        source === "cloud" && nextHistory
          ? nextHistory
          : pruneMix555History(applyMix555Poll(mix555HistoryRef.current, fresh, now).history, fresh);

      const merged = fresh.map((next) => {
        // 555mix rows are never edited by hand, so the feed is the only truth:
        // team names, league, kick-off, tax tier and prices are all replaced on
        // every pull. Keeping the old row here meant a renamed team or league
        // in the feed never reached the screen, no matter how often it pulled.
        // The struck-through `prev*` slots are cleared so the saved baseline
        // can re-stamp them.
        return {
          ...next,
          prevHandicap: "",
          prevHomeOdds: "",
          prevAwayOdds: "",
          prevGoalLine: "",
          prevGoalDown: "",
          prevOverOdds: "",
          prevUnderOdds: "",
        } as ScannedMatch;
      });
      const prevHistoryForNotice = mix555HistoryRef.current;
      const detectedMoves = detectNewMix555Notices(
        prevHistoryForNotice,
        persistedHistory,
        fresh,
        mix555NoticeSeenIdsRef.current
      );
      if (!mix555NoticeReadyRef.current) {
        // Seed only old moves on first load to avoid spam; recent unseen moves still notify.
        const seedWindowMs = 10 * 60 * 1000;
        for (const [mId, bucket] of Object.entries(persistedHistory)) {
          for (const ch of bucket?.changes ?? []) {
            if (now - (ch.at || 0) > seedWindowMs) {
              mix555NoticeSeenIdsRef.current.add(`${mId}:${ch.kind}:${ch.at}:${ch.from}->${ch.to}`);
            }
          }
        }
        mix555NoticeReadyRef.current = true;
      }
      if (detectedMoves.length > 0) {
        const clearedAtMs = noticeAppStateRef.current.clearedAtMs;
        const freshMoves = detectedMoves.filter((n) => n.at > clearedAtMs);
        for (const n of detectedMoves) mix555NoticeSeenIdsRef.current.add(n.id);
        if (freshMoves.length > 0) {
          setMix555Notices((prev) => {
            const next = mergeSyncedNoticeLists(
              prev,
              freshMoves,
              noticeAppStateRef.current.clearedAtMs,
              noticeAppStateRef.current.readAtMs
            );
            scheduleLocalStorageWrite("odds_mix555_notices", JSON.stringify(next));
            return next;
          });
          if (firebaseUidRef.current) {
            void pushNewSyncedNotices(firebaseUidRef.current, freshMoves, syncedNoticeIdsRef.current);
          }
          if (mix555NoticeEnabledRef.current) {
            const activeFilter = mix555NoticeFilterRef.current;
            const alertMoves =
              activeFilter === "all"
                ? freshMoves
                : freshMoves.filter((item) => item.kind === activeFilter);
            if (alertMoves.length > 0) {
              showUnifiedNoticeToast(alertMoves, 5500);
            }
          }
        }
      }

      mix555ScannedRef.current = merged;
      setMix555Scanned(merged);
      safeSetLocalStorage("odds_mix555_scanned", JSON.stringify(merged));
      safeSetLocalStorage("odds_mix555_scanned_at", String(updatedAt));
      setMix555History(persistedHistory);
      scheduleLocalStorageWrite("odds_mix555_history", JSON.stringify(persistedHistory));
      setMix555UpdatedAt(updatedAt);
      setMix555SyncSource(source);
      setMix555SyncNote(source === "cloud" ? null : syncNote);
      setMix555Error(null);
    } catch (err) {
      // The endpoint is undocumented. A failure is reported in its own tab and
      // never touches the scanned sheets or the comparison.
      const detail = err instanceof Error ? err.message : String(err);
      setMix555Error(
        language === "mm"
          ? `555mix မှ ဆွဲယူမရပါ (${detail}) — စကန်ဖတ်ထားသော ဒေတာ မထိခိုက်ပါ`
          : `Could not reach 555mix (${detail}) — scanned data is untouched`
      );
    } finally {
      mix555InFlightRef.current = false;
      setMix555Loading(false);
    }
  };
  const pullMix555Ref = useRef(pullMix555);
  useEffect(() => {
    pullMix555Ref.current = pullMix555;
  });

  /**
   * One request a minute for as long as the app is open and on screen.
   *
   * Polling only while the 555mix tab is visible would lose exactly what this
   * feature is for: a price that moved while the reader was on the Home page
   * would never appear in the history. A hidden window is a different matter —
   * nothing is being read then, so the timer stands down.
   */
  useEffect(() => {
    let cancelled = false;
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      if (cancelled) return;
      void pullMix555Ref.current();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void pullMix555Ref.current();
    };
    void pullMix555Ref.current();
    const timer = window.setInterval(tick, MIX555_POLL_INTERVAL_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const fetchMix555Slates = async (options?: { silent?: boolean }): Promise<void> => {
    const showLoading = !options?.silent;
    if (showLoading) setMix555SlatesLoading(true);
    try {
      const mix555SyncBase = normalizeMix555SyncBase(mix555SyncUrlRef.current || MIX555_SYNC_URL_DEFAULT);
      const candidates = [
        "/api/mix555/slates",
        ...(mix555SyncBase ? [`${mix555SyncBase}/api/mix555/slates`] : []),
      ];
      for (const endpoint of candidates) {
        try {
          const res = await fetch(endpoint, {
            cache: "no-store",
            headers: { accept: "application/json" },
          });
          if (!res.ok) continue;
          const json = await res.json();
          const list = normalizeMix555Slates(json).slice(0, 2);
          if (list.length > 0) {
            setMix555Slates(list);
            return;
          }
        } catch {
          // try next candidate
        }
      }
    } finally {
      if (showLoading) setMix555SlatesLoading(false);
    }
  };

  const selectMix555Slate = async (collectionId: number | null): Promise<void> => {
    setMix555DateMenuOpen(false);
    if (collectionId === null) {
      setMix555SelectedSlateId(null);
      setMix555ArchiveError(null);
      setMix555ArchiveLiveDay(null);
      return;
    }
    setMix555SelectedSlateId(collectionId);
    setMix555ArchiveLoading(true);
    setMix555ArchiveError(null);
    setMix555ArchiveLiveDay(null);
    try {
      const mix555SyncBase = normalizeMix555SyncBase(mix555SyncUrlRef.current || MIX555_SYNC_URL_DEFAULT);
      const candidates = [
        `/api/mix555/snapshot?collectionId=${collectionId}`,
        ...(mix555SyncBase ? [`${mix555SyncBase}/api/mix555/snapshot?collectionId=${collectionId}`] : []),
      ];
      let loaded: Mix555SnapshotPayload | null = null;
      for (const endpoint of candidates) {
        try {
          const res = await fetch(endpoint, {
            cache: "no-store",
            headers: { accept: "application/json" },
          });
          if (!res.ok) continue;
          const snap = (await res.json()) as Mix555SnapshotPayload;
          if (Array.isArray(snap?.matches)) {
            loaded = snap;
            break;
          }
        } catch {
          // try next candidate
        }
      }
      if (!loaded) {
        throw new Error(language === "mm" ? "ယခင်နေ့ ဒေတာ မတွေ့ပါ" : "Archive snapshot unavailable");
      }
      const rows = orderMix555Rows(adaptMix555Matches(loaded.matches), mix555OrderRef.current).map(
        (row) => ({
          ...row,
          prevHandicap: "",
          prevHomeOdds: "",
          prevAwayOdds: "",
          prevGoalLine: "",
          prevGoalDown: "",
          prevOverOdds: "",
          prevUnderOdds: "",
        }) as ScannedMatch
      );
      setMix555ArchiveRows(rows);
      setMix555ArchiveHistory(loaded.history && typeof loaded.history === "object" ? loaded.history : {});
      const slateDate =
        loaded.date ||
        mix555Slates.find((s) => s.collectionId === collectionId)?.slateDate ||
        "";
      const scoreDays = mix555ArchiveScoreDates(slateDate);
      setMix555ArchiveDate(scoreDays[0] || slateDate);

      // Fetch FT / Final scores for the slate's date (+ next day for past-midnight kick-offs).
      if (scoreDays.length > 0) {
        const payloads = await Promise.all(
          scoreDays.map((day) =>
            apiFetch(`/api/live-scores?date=${day}&fallback=1`, { cache: "no-store" })
              .then((r) => r.json())
              .catch(() => null)
          )
        );
        const matches: any[] = [];
        const leagues: any[] = [];
        const seenMatchIds = new Set<string>();
        const seenLeagueIds = new Set<string>();
        for (const payload of payloads) {
          if (!payload?.ok) continue;
          for (const m of payload.matches ?? []) {
            if (!m?.id || seenMatchIds.has(m.id)) continue;
            seenMatchIds.add(m.id);
            matches.push(m);
          }
          for (const l of payload.leagues ?? []) {
            if (!l?.id || seenLeagueIds.has(l.id)) continue;
            seenLeagueIds.add(l.id);
            leagues.push(l);
          }
        }
        if (matches.length > 0) {
          registerLiveLeagueBadges(leagues);
          setMix555ArchiveLiveDay({ date: scoreDays[0], matches, leagues });
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setMix555ArchiveError(
        language === "mm" ? `မှတ်တမ်းဆွဲမရပါ (${msg})` : `Could not load history (${msg})`
      );
    } finally {
      setMix555ArchiveLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === "scan" && scanSubTab === "mix555" && mix555Slates.length === 0) {
      void fetchMix555Slates();
    }
  }, [activeTab, scanSubTab]);

  useEffect(() => {
    if (mix555SelectedSlateId !== null) {
      setMix555ArchiveRows((prev) => orderMix555Rows(prev as any, mix555Order) as ScannedMatch[]);
    }
  }, [mix555Order, mix555SelectedSlateId]);

  const [broadcastNotices, setBroadcastNotices] = useState<BroadcastNotice[]>([]);
  const [broadcastLoading, setBroadcastLoading] = useState(false);
  const [dismissedBroadcastIds, setDismissedBroadcastIds] = useState<Set<string>>(() =>
    loadDismissedBroadcastIds()
  );
  const [readBroadcastIds, setReadBroadcastIds] = useState<Set<string>>(() =>
    loadReadBroadcastIds()
  );
  const [liveBroadcastToast, setLiveBroadcastToast] = useState<BroadcastNotice | null>(null);
  const liveBroadcastToastTimerRef = useRef<number | null>(null);
  const broadcastReadyRef = useRef(false);
  const broadcastSeenIdsRef = useRef<Set<string>>(new Set());

  const allNotices = useMemo<UnifiedNoticeItem[]>(() => {
    return [...matchNotices, ...mix555Notices]
      .sort((a, b) => b.at - a.at)
      .slice(0, 150);
  }, [matchNotices, mix555Notices]);

  const bellBroadcasts = useMemo(
    () =>
      broadcastNotices
        .filter(
          (n) =>
            n.active &&
            (n.audience === "all" ||
              n.audience === "web" ||
              n.audience === "app" ||
              n.audience === "vip")
        )
        .map((n) => ({
          ...n,
          read:
            readBroadcastIds.has(n.id) ||
            (noticeAppState.readAtMs > 0 && n.atMs <= noticeAppState.readAtMs),
        })),
    [broadcastNotices, readBroadcastIds, noticeAppState.readAtMs]
  );

  const mix555UnreadCount = useMemo(() => {
    const baseUnread = allNotices.reduce((sum, item) => {
      if (item.read) return sum;
      if (mix555NoticeFilter === "match") {
        return isMatchNoticeItem(item) ? sum + 1 : sum;
      }
      if (mix555NoticeFilter !== "all") {
        return !isMatchNoticeItem(item) && item.kind === mix555NoticeFilter ? sum + 1 : sum;
      }
      return sum + 1;
    }, 0);
    const broadcastUnread = bellBroadcasts.reduce((sum, n) => sum + (n.read ? 0 : 1), 0);
    return baseUnread + broadcastUnread;
  }, [allNotices, bellBroadcasts, mix555NoticeFilter]);

  const toggleMix555NoticeEnabled = () => {
    const next = !mix555NoticeEnabledRef.current;
    setMix555NoticeEnabled(next);
    safeSetLocalStorage("odds_mix555_notice_enabled", next ? "1" : "0");
    pushNoticeAppState({ oddsEnabled: next });
  };

  const toggleMatchAlertPref = (key: keyof MatchAlertPreferences) => {
    const next = { ...matchAlertPrefsRef.current, [key]: !matchAlertPrefsRef.current[key] };
    setMatchAlertPrefs(next);
    safeSetLocalStorage("odds_match_alert_prefs", JSON.stringify(next));
    pushNoticeAppState({ matchAlertPrefs: next });
  };

  const toggleMix555NoticeSound = () => {
    setMix555NoticeSound((prev) => {
      const next = !prev;
      safeSetLocalStorage("odds_mix555_notice_sound", next ? "1" : "0");
      return next;
    });
  };

  const changeMix555NoticeFilter = (next: NoticeFilter) => {
    setMix555NoticeFilter(next);
    safeSetLocalStorage("odds_mix555_notice_filter", next);
    pushNoticeAppState({ filter: next });
  };

  const changeMix555NoticeSoundTone = (tone: NoticeSoundTone) => {
    setMix555NoticeSoundTone(tone);
    safeSetLocalStorage("odds_mix555_notice_tone", tone);
  };

  const markAllMix555NoticesRead = () => {
    const now = Date.now();
    setMix555Notices((prev) => {
      const next = prev.map((item) => (item.read ? item : { ...item, read: true }));
      scheduleLocalStorageWrite("odds_mix555_notices", JSON.stringify(next));
      return next;
    });
    setMatchNotices((prev) => {
      const next = prev.map((item) => (item.read ? item : { ...item, read: true }));
      scheduleLocalStorageWrite("odds_match_notices", JSON.stringify(next));
      return next;
    });
    if (broadcastNotices.length > 0) {
      setReadBroadcastIds((prev) => {
        const next = new Set(prev);
        for (const n of broadcastNotices) next.add(n.id);
        saveReadBroadcastIds(next);
        return next;
      });
    }
    pushNoticeAppState({ readAtMs: now });
  };

  const clearMix555Notices = () => {
    const now = Date.now();
    setMix555Notices([]);
    setMatchNotices([]);
    safeSetLocalStorage("odds_mix555_notices", "[]");
    safeSetLocalStorage("odds_match_notices", "[]");
    pushNoticeAppState({ clearedAtMs: now, readAtMs: Math.max(noticeAppStateRef.current.readAtMs, now) });
  };

  const handleSelectMix555Notice = (item: UnifiedNoticeItem) => {
    if (!item.read && firebaseUidRef.current) {
      void markSyncedNoticeRead(firebaseUidRef.current, item.id);
    }
    if (isMatchNoticeItem(item)) {
      setMatchNotices((prev) => {
        const next = prev.map((n) => (n.id === item.id ? { ...n, read: true } : n));
        scheduleLocalStorageWrite("odds_match_notices", JSON.stringify(next));
        return next;
      });
      setMix555NoticeOpen(false);
      setMix555NoticeToast(null);
      setActiveTab("scan");
      if (item.source === "mix555") {
        setScanSubTab("mix555");
        if (mix555SelectedSlateId !== null) setMix555SelectedSlateId(null);
      } else {
        setScanSubTab("local");
      }
      return;
    }
    setMix555Notices((prev) => {
      const next = prev.map((n) => (n.id === item.id ? { ...n, read: true } : n));
      scheduleLocalStorageWrite("odds_mix555_notices", JSON.stringify(next));
      return next;
    });
    setMix555NoticeOpen(false);
    setMix555NoticeToast(null);
    // Open the live history sheet for that fixture.
    if (mix555SelectedSlateId !== null) {
      setMix555SelectedSlateId(null);
    }
    setMix555MoveTarget({
      id: item.matchId,
      homeTeam: item.homeTeam,
      awayTeam: item.awayTeam,
      league: item.league,
    });
  };

  const fetchMix555Catalog = async (forceRefresh = false): Promise<void> => {
    setMix555CatalogLoading(true);
    setMix555CatalogError(null);
    try {
      const url = forceRefresh ? "/api/mix555/teams?refresh=1" : "/api/mix555/teams";
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = (await response.json()) as Mix555CatalogPayload & { ok?: boolean };
      if (!Array.isArray(payload?.leagues)) throw new Error("Invalid catalog payload");
      setMix555CloudCatalog(payload.leagues);
      setMix555CatalogUpdatedAt(Number(payload.updatedAt) || Date.now());
      setMix555CatalogSource("cloud");
    } catch {
      setMix555CatalogSource("local");
      setMix555CatalogError(
        language === "mm"
          ? "Cloudflare D1 မှ 555mix စာရင်း မဆွဲနိုင်သေးပါ — လက်ရှိ 555mix feed ဒေတာဖြင့်သာ ပြထားပါသည်။"
          : "Could not load the D1 555mix catalog — showing clubs from the current live feed."
      );
    } finally {
      setMix555CatalogLoading(false);
    }
  };

  useEffect(() => {
    void fetchMix555Catalog(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Remembers, per device, the first time each club arrived in the 555mix feed.
   * Without this the direct-feed fallback stamped every club with "now" on
   * every poll, so all clubs looked new today whenever D1 was unavailable.
   */
  useEffect(() => {
    if (mix555Scanned.length === 0) return;
    const seenAt = mix555UpdatedAt || Date.now();
    // If this device has never stored a baseline, treat the first batch as
    // already known (dated yesterday) instead of announcing every club as new.
    const hadStoredBaseline = window.localStorage.getItem(MIX555_FIRST_SEEN_KEY) !== null;
    setMix555LocalFirstSeen((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const row of mix555Scanned) {
        const league = row.league || row.leagueEn || "";
        const pairs: Array<[string | undefined, string | undefined]> = [
          [row.homeTeam, row.homeTeamEn],
          [row.awayTeam, row.awayTeamEn],
        ];
        for (const [name, engName] of pairs) {
          const key = mix555TeamSeenKey(league, name || "", engName || "");
          if (key && !next[key]) {
            next[key] = hadStoredBaseline && Object.keys(prev).length > 0 ? seenAt : seenAt - 24 * 60 * 60_000;
            changed = true;
          }
        }
      }
      if (!changed) return prev;
      safeSetLocalStorage(MIX555_FIRST_SEEN_KEY, JSON.stringify(next));
      return next;
    });
  }, [mix555Scanned, mix555UpdatedAt]);

  const mix555CatalogLeagues = useMemo(() => {
    const liveUpdatedAt = mix555UpdatedAt || Date.now();
    const liveEntries = mix555Scanned.map((row) => {
      const league = row.league || row.leagueEn || "";
      const homeFirstKey = mix555TeamSeenKey(league, row.homeTeam || "", row.homeTeamEn || "");
      const awayFirstKey = mix555TeamSeenKey(league, row.awayTeam || "", row.awayTeamEn || "");
      return {
        raw: {
          id: Number(row.mix555Id) || 0,
          home: { name: row.homeTeam || "", engName: row.homeTeamEn || "" },
          away: { name: row.awayTeam || "", engName: row.awayTeamEn || "" },
          league: { name: row.league || "", engName: row.leagueEn || "" },
        },
        firstSeenAt: liveUpdatedAt,
        lastSeenAt: liveUpdatedAt,
        homeFirstSeenAt: mix555LocalFirstSeen[homeFirstKey] || liveUpdatedAt,
        awayFirstSeenAt: mix555LocalFirstSeen[awayFirstKey] || liveUpdatedAt,
      };
    });
    const liveCatalog = buildMix555Catalog(liveEntries, liveUpdatedAt).leagues;
    return mergeMix555Catalogs(mix555CloudCatalog, liveCatalog);
  }, [mix555CloudCatalog, mix555Scanned, mix555UpdatedAt, mix555LocalFirstSeen]);
  useEffect(() => {
    mix555CatalogLeaguesRef.current = mix555CatalogLeagues;
  }, [mix555CatalogLeagues]);

  const mix555NewToday = useMemo(() => countMix555NewToday(mix555CatalogLeagues), [mix555CatalogLeagues]);

  /**
   * Announces newly arrived 555mix leagues or clubs after the first load.
   * A short settle window keeps the initial live-feed/cloud merge from firing
   * a false "new teams arrived" toast; the tab badge stays after the toast.
   */
  useEffect(() => {
    const timer = window.setTimeout(() => {
      mix555NotifyReadyRef.current = true;
    }, 12_000);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(mix555ArrivalTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const newLeagues = mix555NewToday.newLeagues;
    const newTeams = mix555NewToday.newTeams;
    if (newLeagues === 0 && newTeams === 0) {
      mix555KnownTotalsRef.current = { leagues: 0, teams: 0 };
      return;
    }
    const prev = mix555KnownTotalsRef.current;
    if (!prev) {
      mix555KnownTotalsRef.current = { leagues: newLeagues, teams: newTeams };
      return;
    }
    if (
      mix555NotifyReadyRef.current &&
      (newTeams > prev.teams || newLeagues > prev.leagues)
    ) {
      const addedTeams = Math.max(0, newTeams - prev.teams);
      const addedLeagues = Math.max(0, newLeagues - prev.leagues);
      const parts: string[] = [];
      if (addedTeams > 0) {
        parts.push(
          language === "mm"
            ? `အသင်းအသစ် ${addedTeams} သင်း`
            : `${addedTeams} new team${addedTeams === 1 ? "" : "s"}`
        );
      }
      if (addedLeagues > 0) {
        parts.push(
          language === "mm"
            ? `လိဂ်အသစ် ${addedLeagues} ခု`
            : `${addedLeagues} new league${addedLeagues === 1 ? "" : "s"}`
        );
      }
      if (parts.length > 0) {
        setToastMsg(
          language === "mm"
            ? `555mix တွင် ${parts.join(" · ")} ဝင်လာပါပြီ`
            : `555mix update: ${parts.join(" · ")} arrived`
        );
        window.clearTimeout(mix555ArrivalTimerRef.current);
        mix555ArrivalTimerRef.current = window.setTimeout(() => setToastMsg(null), 6000);
      }
    }
    mix555KnownTotalsRef.current = { leagues: newLeagues, teams: newTeams };
  }, [mix555NewToday, language]);

  const mix555Registry = useMemo(
    () => mix555CatalogToRegistry(mix555CatalogLeagues, mix555CustomAliases),
    [mix555CatalogLeagues, mix555CustomAliases]
  );

  /** Sends the full alias map to D1 through the signed-in API; failures stay local. */
  const queueMix555AliasSync = (aliases: Mix555CustomAliasMap) => {
    if (!mix555SignedInRef.current) return;
    mix555AliasSyncChainRef.current = mix555AliasSyncChainRef.current
      .catch(() => {})
      .then(async () => {
        try {
          await apiFetch("/api/mix555/aliases", {
            method: "PUT",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ aliases }),
          });
        } catch {
          // Offline or D1 not configured: localStorage still has the edit.
        }
      });
  };

  const updateMix555CustomAliases = (
    updater: (prev: Mix555CustomAliasMap) => Mix555CustomAliasMap
  ) => {
    const prev = mix555AliasesRef.current;
    const next = updater(prev);
    if (next === prev) return;
    const now = Date.now();
    mix555AliasesRef.current = next;
    mix555AliasesUpdatedRef.current = now;
    setMix555CustomAliases(next);
    setMix555LocalAliasesUpdatedAt(now);
    safeSetLocalStorage(MIX555_ALIASES_KEY, JSON.stringify(next));
    safeSetLocalStorage(MIX555_ALIASES_UPDATED_KEY, String(now));
    queueMix555AliasSync(next);
  };

  const addMix555CustomAlias = (aliasKey: string, alias: string) => {
    const clean = alias.trim();
    if (!clean) return;
    updateMix555CustomAliases((prev) => {
      const existing = prev[aliasKey] ?? [];
      if (existing.some((item) => item.toLowerCase() === clean.toLowerCase())) return prev;
      return { ...prev, [aliasKey]: [...existing, clean] };
    });
  };

  const removeMix555CustomAlias = (aliasKey: string, alias: string) => {
    updateMix555CustomAliases((prev) => {
      const existing = prev[aliasKey] ?? [];
      const filtered = existing.filter((item) => item !== alias);
      if (filtered.length === existing.length) return prev;
      const next = { ...prev };
      if (filtered.length > 0) next[aliasKey] = filtered;
      else delete next[aliasKey];
      return next;
    });
  };

  /**
   * Switches the 555mix column between chronological and headline order.
   *
   * The stored list itself is re-sorted rather than the output, because row
   * indexes are what editing, arrow-picking and CSV export point at — a
   * render-time sort alone would leave those pointing at the old positions.
   * Neither this nor the saved key touches the other two columns.
   */
  const changeMix555Order = (next: Mix555Order) => {
    setMix555Order(next);
    mix555OrderRef.current = next;
    safeSetLocalStorage(MIX555_ORDER_KEY, next);
    setMix555Scanned((prev) => orderMix555Rows(prev, next));
  };

  /**
   * Today's live fixtures, used to put a score beside each scanned row. One
   * request per day, refreshed on the same 30s beat the Live Scores page uses
   * while a fixture is in play; the sheet is read minutes before kick-off, so
   * a score that never updates would be worse than showing nothing.
   */
  const [liveDay, setLiveDay] = useState<{
    date: string;
    matches: any[];
    leagues: any[];
  } | null>(null);

  const [loadingLocal, setLoadingLocal] = useState(false);
  const [loadingOnline, setLoadingOnline] = useState(false);
  const [loadingBoth, setLoadingBoth] = useState(false);
  const [compareLoading, setCompareLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  /** Home search overlay. Opened from the greeting row below xl; xl+ uses the header field. */
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const mobileSearchTriggerRef = useRef<HTMLButtonElement | null>(null);
  const closeMobileSearch = () => {
    setMobileSearchOpen(false);
    mobileSearchTriggerRef.current?.focus();
  };

  /** Growing past the greeting row (xl) drops the overlay; the sheet owns Escape. */
  useEffect(() => {
    if (!mobileSearchOpen) return;
    const onResize = () => {
      if (window.innerWidth >= 1280) setMobileSearchOpen(false);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [mobileSearchOpen]);

  /** The search trigger lives on Home only, so leaving it closes the overlay. */
  useEffect(() => {
    if (activeTab !== "dashboard") setMobileSearchOpen(false);
  }, [activeTab]);
  const [result, setResult] = useState<ComparisonResult | null>(null);
  const [comparisonFilter, setComparisonFilter] = useState<"all" | "discrepancy" | "matched" | "unmatched">("all");
  const [history, setHistory] = useState<SavedHistoryItem[]>([]);
  /** Base curated team spellings from `/api/team-names` (26 leagues, 452 teams). */
  const [baseLeagueTeams, setBaseLeagueTeams] = useState<LeagueTeamNames[]>([]);
  /** Signed-in Firebase Auth UID backing per-user Firestore team overrides. */
  const [firebaseUid, setFirebaseUid] = useState<string | null>(null);
  /** Per-user Firestore additions, edits, and deletions layered over the base list. */
  const [teamOverrides, setTeamOverrides] = useState<TeamOverride[]>([]);
  /**
   * Burmese club spellings the app taught itself when a same-clock 555mix row
   * supplied the English name. Kept in synced prefs so future days resolve the
   * same OCR spelling without needing the companion again.
   */
  const [localTeamAliases, setLocalTeamAliases] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_TEAM_ALIASES_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof k === "string" && k.trim() && typeof v === "string" && v.trim()) out[k] = v;
      }
      return out;
    } catch {
      return {};
    }
  });
  const autoFillBusyRef = useRef(false);
  const autoFillAttemptsRef = useRef<Record<string, number>>({});
  const autoDiagSigRef = useRef("");
  const [autoDiagnosticsVersion, setAutoDiagnosticsVersion] = useState(0);
  const [teamEditorOpen, setTeamEditorOpen] = useState(false);
  const [teamEditorDraft, setTeamEditorDraft] = useState<TeamEditorDraft | null>(null);
  const [teamEditorSaving, setTeamEditorSaving] = useState(false);
  const [teamEditorError, setTeamEditorError] = useState<string | null>(null);
  const [missingTeamsOpen, setMissingTeamsOpen] = useState(false);
  const [missingTeamsReportOpen, setMissingTeamsReportOpen] = useState(false);
  const [missingTeamsLoading, setMissingTeamsLoading] = useState(false);
  const [missingTeamsSaving, setMissingTeamsSaving] = useState(false);
  const [missingTeamsError, setMissingTeamsError] = useState<string | null>(null);
  const [missingTeamsRows, setMissingTeamsRows] = useState<MissingTeamReviewRow[]>([]);
  const lastMissingResolveItemsRef = useRef<Array<{ league: string; teamName: string }>>([]);
  const [expandedMissingKey, setExpandedMissingKey] = useState<string | null>(null);
  const [dismissedMissingKeys, setDismissedMissingKeys] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem("odds_dismissed_missing_teams");
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === "string") : [];
    } catch {
      return [];
    }
  });
  /** Maps scanned league labels (e.g. Burmese/short sheet names) to canonical registry leagues saved via AI. */
  const [leagueAliasesMap, setLeagueAliasesMap] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem("odds_league_aliases");
      const parsed = raw ? JSON.parse(raw) : null;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === "string" && k.trim() && v.trim()) out[k] = v;
      }
      return out;
    } catch {
      return {};
    }
  });
  const [quickAddingKey, setQuickAddingKey] = useState<string | null>(null);
  /** Target club name + league when opening the Scan Result Alias linker modal. */
  const [scanAliasTarget, setScanAliasTarget] = useState<{
    league: string;
    scannedName: string;
  } | null>(null);
  /** Which team's alias save is in flight, so only that row's button spins. */
  const [aliasSavingKey, setAliasSavingKey] = useState<string | null>(null);
  const baseMergedLeagueTeams = useMemo(
    () => mergeTeamRegistry(baseLeagueTeams, teamOverrides),
    [baseLeagueTeams, teamOverrides]
  );
  /**
   * 555mix catalog clubs/aliases are folded into the Local registry on every
   * refresh, so Local team names stay aligned with 555mix without manual edits.
   */
  const localRegistrySync = useMemo(
    () =>
      mergeLocalRegistryWithMix555(
        baseMergedLeagueTeams,
        mix555CatalogLeagues,
        mix555CustomAliases
      ),
    [baseMergedLeagueTeams, mix555CatalogLeagues, mix555CustomAliases]
  );
  /** Effective team registry used everywhere (UI, missing report, scan matching). */
  const leagueTeams = localRegistrySync.leagues;
  const mix555SyncStats = localRegistrySync.stats;
  /** Mirror of `leagueTeams` for handlers that must compute the next list
   *  outside a state updater (updaters must stay pure). */
  const leagueTeamsRef = useRef<LeagueTeamNames[]>([]);
  useEffect(() => {
    leagueTeamsRef.current = leagueTeams;
  }, [leagueTeams]);
  /**
   * Clubs the Live scores page may filter by, taken from whatever the user has
   * scanned. `compared` prefers the live comparison and falls back to the most
   * recent saved one, so the chips still work after a reload (the comparison
   * itself is not restored on startup, only the scans are).
   */
  const liveTeamFilterSets = useMemo<LiveTeamFilterSets>(() => {
    // Only the Live Scores screen reads these sets. Building them scans every
    // scanned club against the whole registry, so doing it while the reader is
    // on the Scan Result sheet made every committed edit pay for a screen that
    // is not even open.
    if (activeTab !== "liveScores") {
      return { local: [], online: [], compared: [] };
    }
    const comparedRows: ScannedTeamRow[] =
      result?.matches?.length
        ? result.matches.map((m) => ({ homeTeam: m.homeTeam, awayTeam: m.awayTeam }))
        : (history[0]?.result?.matches ?? []).map((m) => ({
            homeTeam: m.homeTeam,
            awayTeam: m.awayTeam,
          }));
    return buildLiveTeamFilterSets({
      local: localScanned,
      online: onlineScanned,
      compared: comparedRows,
      registry: leagueTeams,
    });
  }, [activeTab, localScanned, onlineScanned, result, history, leagueTeams]);
  const teamOverridesRef = useRef<TeamOverride[]>([]);
  useEffect(() => {
    teamOverridesRef.current = teamOverrides;
  }, [teamOverrides]);
  const [registryMeta, setRegistryMeta] = useState<RegistryMeta>(EMPTY_REGISTRY_META);
  const [registryLoading, setRegistryLoading] = useState(false);
  const [registryError, setRegistryError] = useState<string | null>(null);
  const [copiedMissing, setCopiedMissing] = useState(false);
  const [teamListLeague, setTeamListLeague] = useState("");
  const [teamSuggestionsLeague, setTeamSuggestionsLeague] = useState("");
  const [teamListSeason, setTeamListSeason] = useState(DEFAULT_TEAM_SEASON);
  const [teamSeasonMenuOpen, setTeamSeasonMenuOpen] = useState(false);
  const [teamSuggestionsSeason, setTeamSuggestionsSeason] = useState("");
  const [teamSuggestions, setTeamSuggestions] = useState<TeamNameSuggestion[]>([]);
  const [teamGenerationLoading, setTeamGenerationLoading] = useState(false);
  const [teamGenerationError, setTeamGenerationError] = useState<string | null>(null);
  const [teamProviderInfo, setTeamProviderInfo] = useState<{ defaultProvider: "gemini" | "openrouter"; serverOpenRouterConfigured: boolean } | null>(null);
  const [teamSaveDialogOpen, setTeamSaveDialogOpen] = useState(false);
  /**
   * How an approved save identifies itself:
   *  - "auto": the browser has nothing to supply. The server writes with its
   *            own token (TEAM_SHEETS_WRITE_TOKEN="auto", or a literal token it
   *            holds), so the dialog only asks for a confirmation. The site is
   *            already behind a login; a second password is just noise.
   *  - "key":  type the private TEAM_SHEETS_WRITE_TOKEN (shared secret).
   *  - "open": this browser remembers an unlock token that Apps Script issued
   *            once; the route redeems it instead of the secret.
   * The server reported mode decides; localStorage only remembers the choice.
   */
  const [teamSaveMode, setTeamSaveMode] = useState<"auto" | "key" | "open" | null>(null);
  const [sheetWebAppConfigured, setSheetWebAppConfigured] = useState(true);
  const [teamWebAppUrl, setTeamWebAppUrl] = useState(() => {
    try {
      return localStorage.getItem(TEAM_WEB_APP_URL_KEY) || "";
    } catch {
      return "";
    }
  });
  const [copiedSheetCsv, setCopiedSheetCsv] = useState(false);
  // Until the server answers, assume it writes for us: showing a key prompt
  // for a moment and then hiding it is worse than showing it late.
  const effectiveTeamSaveMode = teamSaveMode ?? "auto";
  const didInitialTeamSyncRef = useRef(false);
  const didInitialSheetStatusRef = useRef(false);
  const [teamUnlockToken, setTeamUnlockToken] = useState("");
  const [teamSaveToken, setTeamSaveToken] = useState("");
  const [teamSaveLoading, setTeamSaveLoading] = useState(false);
  const [teamSaveError, setTeamSaveError] = useState<string | null>(null);
  const [teamSaveMessage, setTeamSaveMessage] = useState<string | null>(null);
  const [teamSaveFocused, setTeamSaveFocused] = useState(false);
  const teamSaveFocusedRef = useRef(false);
  const [teamSheetSaveChannel, setTeamSheetSaveChannel] = useState<"google" | "apps_script">("google");
  // Restore the account synchronously from the persisted Google session so a
  // refresh never flashes the login screen on mobile. The profile survives
  // token expiry; only a missing token requires reconnecting Sheets.
  const [googleAuthUser, setGoogleAuthUser] = useState<GoogleAccountProfile | null>(() => {
    const storedProfile = getStoredGoogleProfile();
    if (storedProfile) return storedProfile;
    return getGoogleSheetsAccessToken() ? { displayName: null, email: null, photoURL: null } : null;
  });
  const isBroadcastAdmin = isBroadcastAdminEmail(googleAuthUser?.email);
  const activeBroadcastCount = useMemo(
    () => broadcastNotices.filter((n) => n.active).length,
    [broadcastNotices]
  );
  const dashboardBroadcast = useMemo(
    () =>
      broadcastNotices.find(
        (n) =>
          n.active &&
          (n.audience === "all" || n.audience === "web" || n.audience === "vip") &&
          !dismissedBroadcastIds.has(n.id)
      ) ?? null,
    [broadcastNotices, dismissedBroadcastIds]
  );
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(() => getGoogleSheetsAccessToken());
  const [isCheckingAuth, setIsCheckingAuth] = useState(
    () => !getStoredGoogleProfile() && !getGoogleSheetsAccessToken()
  );
  const [needsAuth, setNeedsAuth] = useState(() => !getGoogleSheetsAccessToken());
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [googleAuthLoading, setGoogleAuthLoading] = useState(false);
  const [creatingGoogleSheet, setCreatingGoogleSheet] = useState(false);
  const [googleSpreadsheetRef, setGoogleSpreadsheetRef] = useState(() => {
    try {
      return localStorage.getItem(GOOGLE_SPREADSHEET_REF_KEY) || "";
    } catch {
      return "";
    }
  });
  const [lastSavedSheetUrl, setLastSavedSheetUrl] = useState<string | null>(null);
  useEffect(() => {
    const unsubscribe = initGoogleSheetsAuth(
      (user, token) => {
        setGoogleAuthUser(user);
        setGoogleAccessToken(token);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      (user) => {
        setGoogleAuthUser(user);
        setGoogleAccessToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      },
      (error) => {
        const msg = googleSignInErrorMessage(error, languageRef.current);
        setTeamSaveError(msg);
        setAuthNotice(msg);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return () => {
      unsubscribe();
    };
  }, []);
  // Any API that still answers 401 after apiFetch force-refreshes the Firebase
  // ID token means the session is genuinely gone (signed out elsewhere, token
  // revoked, storage cleared). Drop the cached token and return to sign-in.
  useEffect(() => {
    setApiAuthFailureHandler(() => {
      clearFirebaseIdToken();
      setGoogleAuthUser(null);
      setNeedsAuth(true);
      setIsCheckingAuth(false);
    });
    return () => setApiAuthFailureHandler(null);
  }, []);
  // Wait until auth is settled before hitting authenticated status endpoint so
  // initial mount never sends a tokenless request during redirect/reload.
  useEffect(() => {
    if (isCheckingAuth || needsAuth || didInitialSheetStatusRef.current) return;
    didInitialSheetStatusRef.current = true;
    let cancelled = false;
    void (async () => {
      try {
        const res = await apiFetch("/api/sheet-status", { headers: { Accept: "application/json" }, cache: "no-store" });
        const data: any = await res.json();
        if (cancelled || !res.ok || data?.ok !== true) return;
        const hasUrl = typeof data.hasWebAppUrl === "boolean" ? data.hasWebAppUrl : Boolean(data.connected);
        setSheetWebAppConfigured(hasUrl);
        const serverMode = data.saveMode === "auto" ? "auto" : data.saveMode === "key" ? "key" : "";
        let stored: string | null = null;
        try {
          stored = localStorage.getItem(TEAM_SAVE_MODE_KEY);
        } catch {
          stored = null;
        }
        setTeamSaveMode(serverMode === "auto" ? "auto" : stored === "open" || stored === "key" ? stored : "key");
      } catch {
        setSheetWebAppConfigured(false);
        setTeamSaveMode((current) => current ?? "key");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isCheckingAuth, needsAuth]);
  // The Google access token outlives a refresh (persisted in googleSheetsAuth),
  // but still expires after about an hour. Clear it when that happens: the
  // signed-in Firebase user stays inside the app, and only the Google Sheets
  // save panel asks them to reconnect that scope.
  useEffect(() => {
    if (!googleAccessToken) return;
    const expiresAt = getGoogleSheetsTokenExpiresAt();
    if (!expiresAt) {
      clearGoogleSheetsAccessToken();
      setGoogleAccessToken(null);
      return;
    }
    const timer = window.setTimeout(() => {
      clearGoogleSheetsAccessToken();
      setGoogleAccessToken(null);
    }, Math.max(0, expiresAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [googleAccessToken]);
  // An unlock issued earlier keeps approved saves working from this browser.
  useEffect(() => {
    try {
      const stored = localStorage.getItem(TEAM_UNLOCK_KEY);
      if (stored) setTeamUnlockToken(stored);
    } catch {}
  }, []);
  /** Which league section is open; "" = collapsed list of leagues. */
  const [activeTeamLeague, setActiveTeamLeague] = useState<string>("");
  /** How the team list is drawn: a single column of rows, or a tile grid.
   *  Restored from the last session, so a refresh does not undo the choice. */
  const [teamViewMode, setTeamViewMode] = useState<"list" | "grid">(() => {
    try {
      const saved = localStorage.getItem(TEAM_VIEW_KEY);
      return saved === "grid" ? "grid" : "list";
    } catch {
      return "list";
    }
  });
  /** Switches and remembers the view, so a refresh reopens the same way. */
  const changeTeamView = (mode: "list" | "grid") => {
    setTeamViewMode(mode);
    try {
      localStorage.setItem(TEAM_VIEW_KEY, mode);
    } catch {}
  };
  /** Sort order shared by Local and 555mix Team Names views. */
  const [teamSortMode, setTeamSortMode] = useState<"default" | "az">(() => {
    try {
      const saved = localStorage.getItem(TEAM_SORT_KEY);
      return saved === "az" ? "az" : "default";
    } catch {
      return "default";
    }
  });
  const changeTeamSort = (mode: "default" | "az") => {
    setTeamSortMode(mode);
    try {
      localStorage.setItem(TEAM_SORT_KEY, mode);
    } catch {}
  };
  /** Free-text filter across every league, so a name can be found without
   *  opening each league in turn once the list grows past a few hundred. */
  const [teamSearch, setTeamSearch] = useState("");
  // Real elapsed time so a long scan looks like progress, not a hang.
  const [scanElapsed, setScanElapsed] = useState(0);
  const anyScanRunning = loadingLocal || loadingOnline || loadingBoth || compareLoading;
  /** While a Local scan is in flight, the result area shows shimmer rows. */
  const localScanLoading = scanSubTab === "local" && (loadingLocal || loadingBoth);
  /** The Online tab only appears once there is at least one Online scan row. */
  const showOnlineTab = onlineScanned.length > 0;
  const [homeOnlineExpanded, setHomeOnlineExpanded] = useState(false);
  const [scanLiveOnly, setScanLiveOnly] = useState(false);
  const [showLocalOldOdds, setShowLocalOldOdds] = useState<boolean>(() => {
    try {
      return localStorage.getItem("odds_show_local_old_odds_v1") !== "0";
    } catch {
      return true;
    }
  });
  const toggleShowLocalOldOdds = useCallback(() => {
    setShowLocalOldOdds((prev) => {
      const next = !prev;
      safeSetLocalStorage("odds_show_local_old_odds_v1", next ? "1" : "0");
      return next;
    });
  }, []);
  const [compareTargetChoice, setCompareTargetChoice] = useState<"mix555" | "online">("mix555");
  const effectiveCompareTarget: "online" | "mix555" | null =
    onlineScanned.length > 0 && mix555Scanned.length > 0
      ? scanSubTab === "online"
        ? "online"
        : scanSubTab === "mix555"
        ? "mix555"
        : compareTargetChoice
      : onlineScanned.length > 0
      ? "online"
      : mix555Scanned.length > 0
      ? "mix555"
      : null;

  useEffect(() => {
    if (scanSubTab === "online" && !showOnlineTab) {
      setScanSubTab("local");
      setRefImageIdx(0);
    }
  }, [scanSubTab, showOnlineTab]);

  useEffect(() => {
    if (!anyScanRunning) {
      setScanElapsed(0);
      return;
    }
    const startedAt = Date.now();
    setScanElapsed(0);
    const interval = setInterval(() => setScanElapsed(Math.floor((Date.now() - startedAt) / 1000)), 500);
    return () => clearInterval(interval);
  }, [anyScanRunning]);

  useEffect(() => {
    // Clean up legacy oversized base64 image keys and retired baseline data.
    safeRemoveLocalStorage("odds_local_image");
    safeRemoveLocalStorage("odds_online_image");
    safeRemoveLocalStorage("odds_local_baseline");
    safeRemoveLocalStorage("odds_online_baseline");
    safeRemoveLocalStorage("odds_mix555_baseline");

    try {
      if (localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1") setSidebarCollapsed(true);
    } catch {}

    const savedSettings = localStorage.getItem(SETTINGS_KEY);
    let parsedSettings: any = {};
    if (savedSettings) {
      try {
        parsedSettings = JSON.parse(savedSettings) || {};
      } catch (e) {
        console.error(e);
      }
    }

    const remember = parsedSettings.rememberApiKey === true;
    setRememberApiKey(remember);
    setDraftRememberApiKey(remember);

    // Read keys from the store that matches the "remember" choice. Older
    // builds wrote them into the settings blob itself; those are migrated to
    // the split store and stripped from localStorage below.
    let savedSecrets: any = {};
    try {
      const rawSecrets = remember
        ? localStorage.getItem(SETTINGS_SECRETS_KEY)
        : sessionStorage.getItem(SETTINGS_SECRETS_KEY);
      if (rawSecrets) savedSecrets = JSON.parse(rawSecrets);
    } catch (e) {
      console.error(e);
    }

    // Migrate the old single-key format to the per-provider keys. The legacy
    // `customApiKey` belonged to whichever provider was selected back then, so
    // only give it to Gemini when that was the provider.
    const legacyKey = typeof parsedSettings.customApiKey === "string" ? parsedSettings.customApiKey : "";
    const legacyGeminiKey = legacyKey && parsedSettings.apiProvider !== "openrouter" ? legacyKey : "";
    const savedGeminiKey =
      typeof savedSecrets.geminiApiKey === "string"
        ? savedSecrets.geminiApiKey
        : typeof parsedSettings.geminiApiKey === "string"
        ? parsedSettings.geminiApiKey
        : legacyGeminiKey;
    const legacyOpenRouterKey =
      typeof savedSecrets.openRouterApiKey === "string"
        ? savedSecrets.openRouterApiKey
        : typeof parsedSettings.openRouterApiKey === "string"
        ? parsedSettings.openRouterApiKey
        : "";

    // Saved OpenRouter connections: [{ id, apiKey, endpoint, model }]. Older
    // builds stored one key list plus a single endpoint/model; convert that
    // into one connection per key so nothing is lost on upgrade.
    const savedConnections: OpenRouterConnection[] = [];
    const rawConnections = Array.isArray(savedSecrets.openRouterConnections)
      ? savedSecrets.openRouterConnections
      : [];
    const savedKeyFingerprints = new Set<string>();
    for (const raw of rawConnections) {
      if (!raw || typeof raw !== "object") continue;
      const apiKey = typeof raw.apiKey === "string" ? raw.apiKey.trim() : "";
      const model = typeof raw.model === "string" ? raw.model.trim() : "";
      if (apiKey && savedKeyFingerprints.has(apiKey)) continue;
      if (apiKey) savedKeyFingerprints.add(apiKey);
      if (!apiKey || !model) continue;
      const endpoint =
        typeof raw.endpoint === "string" && raw.endpoint.trim()
          ? raw.endpoint.trim()
          : DEFAULT_OPENROUTER_ENDPOINT;
      savedConnections.push({
        id: typeof raw.id === "string" && raw.id ? raw.id : makeConnectionId(),
        apiKey,
        endpoint,
        model,
      });
      if (savedConnections.length >= MAX_OPENROUTER_CONNECTIONS) break;
    }
    if (savedConnections.length === 0 && legacyOpenRouterKey) {
      const endpoint =
        typeof parsedSettings.openRouterEndpoint === "string" && parsedSettings.openRouterEndpoint.trim()
          ? parsedSettings.openRouterEndpoint.trim()
          : DEFAULT_OPENROUTER_ENDPOINT;
      const model =
        typeof parsedSettings.openRouterModel === "string" && parsedSettings.openRouterModel.trim()
          ? parsedSettings.openRouterModel.trim()
          : DEFAULT_OPENROUTER_MODEL;
      for (const key of splitApiKeys(legacyOpenRouterKey)) {
        if (savedKeyFingerprints.has(key)) continue;
        savedKeyFingerprints.add(key);
        savedConnections.push({ id: makeConnectionId(), apiKey: key, endpoint, model });
        if (savedConnections.length >= MAX_OPENROUTER_CONNECTIONS) break;
      }
    }

    if (parsedSettings.apiProvider) {
      setApiProvider(parsedSettings.apiProvider);
      setDraftApiProvider(parsedSettings.apiProvider);
    }
    setGeminiApiKey(savedGeminiKey);
    setDraftGeminiApiKey(savedGeminiKey);
    setOpenRouterConnections(savedConnections);
    setDraftOpenRouterConnections(savedConnections);
    if (parsedSettings.language) {
      setLanguage(parsedSettings.language);
      setDraftLanguage(parsedSettings.language);
    }
    if (
      parsedSettings.theme === "light" ||
      parsedSettings.theme === "dark" ||
      parsedSettings.theme === "system"
    ) {
      setTheme(parsedSettings.theme);
      setDraftTheme(parsedSettings.theme);
    }
    if (parsedSettings.fontScalePercent !== undefined || parsedSettings.fontScale !== undefined) {
      const pct =
        typeof parsedSettings.fontScalePercent === "number" && Number.isFinite(parsedSettings.fontScalePercent)
          ? parsedSettings.fontScalePercent
          : typeof parsedSettings.fontScale === "number" && Number.isFinite(parsedSettings.fontScale)
          ? migrateLegacyScaleToPercent(parsedSettings.fontScale)
          : null;
      if (pct !== null) {
        const nextScale = resolveFontScaleFromPercent(pct);
        setFontScale(nextScale);
        setDraftFontScale(nextScale);
      }
    }
    if (parsedSettings.followSystemFontSize !== undefined) {
      const followSystem = parsedSettings.followSystemFontSize === true;
      setFollowSystemFontSize(followSystem);
      setDraftFollowSystemFontSize(followSystem);
    }
    if (parsedSettings.scanMode) {
      setScanMode(parsedSettings.scanMode);
      setDraftScanMode(parsedSettings.scanMode);
    }
    if (
      parsedSettings.localScanEngine === "anchored" ||
      parsedSettings.localScanEngine === "legacy"
    ) {
      setLocalScanEngine(parsedSettings.localScanEngine);
      setDraftLocalScanEngine(parsedSettings.localScanEngine);
    }

    if (savedGeminiKey || savedConnections.length > 0) {
      const secretPayload = JSON.stringify({
        geminiApiKey: savedGeminiKey,
        openRouterConnections: savedConnections,
      });
      if (remember) safeSetLocalStorage(SETTINGS_SECRETS_KEY, secretPayload);
      else safeSetSessionStorage(SETTINGS_SECRETS_KEY, secretPayload);
    }
    if (
      parsedSettings.geminiApiKey ||
      parsedSettings.openRouterApiKey ||
      parsedSettings.customApiKey ||
      parsedSettings.openRouterEndpoint ||
      parsedSettings.openRouterModel
    ) {
      const {
        geminiApiKey: _gemini,
        openRouterApiKey: _openRouter,
        customApiKey: _legacy,
        openRouterEndpoint: _legacyEndpoint,
        openRouterModel: _legacyModel,
        ...rest
      } = parsedSettings;
      safeSetLocalStorage(SETTINGS_KEY, JSON.stringify(rest));
    }

    const savedHistory = localStorage.getItem("odds_saved_history_tables_v3");
    if (savedHistory) {
      try {
        setHistory(JSON.parse(savedHistory));
      } catch (e) {
        console.error(e);
      }
    }

    // Registry: draw the last synced copy immediately, then let the sync effect
    // below replace it. The old editable list is read once so names collected
    // before this change are not lost, and it is moved into the new cache
    // before being deleted — an offline reload must still have the names.
    let cachedGroups: LeagueTeamNames[] = [];
    try {
      const rawCache = localStorage.getItem(TEAM_NAMES_CACHE_KEY);
      if (rawCache) {
        const parsed = JSON.parse(rawCache);
        cachedGroups = normalizeRegistryGroups(parsed?.leagues);
        setRegistryMeta(normalizeRegistryMeta(parsed?.meta));
      } else {
        const legacy = localStorage.getItem(TEAM_NAMES_KEY);
        if (legacy) {
          cachedGroups = normalizeRegistryGroups(JSON.parse(legacy));
          if (cachedGroups.length) {
            safeSetLocalStorage(
              TEAM_NAMES_CACHE_KEY,
              JSON.stringify({ meta: EMPTY_REGISTRY_META, leagues: cachedGroups })
            );
          }
          safeRemoveLocalStorage(TEAM_NAMES_KEY);
          if (cachedGroups.length) {
            setToastMsg(
              language === "mm"
                ? "အသင်းနာမည်စာရင်းအဟောင်းကို ပြန်ရရှိပါပြီ။ data/team-names.txt ထဲ ကူးထည့်ပြီး npm run teams:compile လုပ်ပါ။"
                : "Imported the old local team list. Copy it into data/team-names.txt, then rebuild and deploy."
            );
            setTimeout(() => setToastMsg(null), 4200);
          }
        }
      }
    } catch {
      // A corrupt cache is ignored; the sync below replaces it.
    }
    if (cachedGroups.length) {
      leagueTeamsRef.current = cachedGroups;
      setBaseLeagueTeams(cachedGroups);
    }
    const savedLocalScanned = localStorage.getItem("odds_local_scanned");
    if (savedLocalScanned) {
      try {
        setLocalScanned(normalizeRows(JSON.parse(savedLocalScanned)));
      } catch {}
    }
    const savedOnlineScanned = localStorage.getItem("odds_online_scanned");
    if (savedOnlineScanned) {
      try {
        setOnlineScanned(normalizeRows(JSON.parse(savedOnlineScanned)));
      } catch {}
    }
    const savedMix555Order = localStorage.getItem(MIX555_ORDER_KEY);
    if (isMix555Order(savedMix555Order)) {
      setMix555Order(savedMix555Order);
      mix555OrderRef.current = savedMix555Order;
    }
    const savedMix555Scanned = localStorage.getItem("odds_mix555_scanned");
    if (savedMix555Scanned) {
      try {
        setMix555Scanned(
          orderMix555Rows(
            normalizeRows(JSON.parse(savedMix555Scanned)),
            isMix555Order(savedMix555Order) ? savedMix555Order : MIX555_DEFAULT_ORDER
          )
        );
        const savedMix555At = Number(localStorage.getItem("odds_mix555_scanned_at") || 0);
        if (Number.isFinite(savedMix555At) && savedMix555At > 0) setMix555UpdatedAt(savedMix555At);
      } catch {}
    }
    const savedMix555History = localStorage.getItem("odds_mix555_history");
    if (savedMix555History) {
      try {
        const parsedHistory = JSON.parse(savedMix555History);
        if (parsedHistory && typeof parsedHistory === "object") {
          setMix555History(parsedHistory as Mix555History);
        }
      } catch {}
    }
    const savedCompareResult = localStorage.getItem("odds_compare_result");
    if (savedCompareResult) {
      try {
        const parsedCompare = JSON.parse(savedCompareResult);
        if (parsedCompare && Array.isArray(parsedCompare.matches)) {
          setResult(parsedCompare);
        }
      } catch {}
    }
  }, []);

  // A failed write used to be swallowed, so the UI could claim "saved" while
  // nothing was stored. Surface it instead.
  useEffect(() => {
    const onStorageError = () => {
      setToastMsg(
        language === "mm"
          ? "ဘရောက်ဇာ သိမ်းဆည်းနေရာ ပြည့်နေသဖြင့် ဒေတာ မသိမ်းနိုင်ပါ။"
          : "Browser storage is full — the change was not saved."
      );
      window.setTimeout(() => setToastMsg(null), 3200);
    };
    window.addEventListener(STORAGE_ERROR_EVENT, onStorageError);
    return () => window.removeEventListener(STORAGE_ERROR_EVENT, onStorageError);
  }, [language]);

  /**
   * Live scores for the scanned sheet.
   *
   * A sheet dated 20-12 carries times from "6:00" through "3:00am", so its
   * fixtures spill past midnight into the next day. Both days are fetched and
   * matched together, which is also why the matching never relies on the clock —
   * a row links to whichever fixture carries its two clubs.
   *
   * Refreshed on a 10s beat while on Home or Scan (or whenever Match Alerts
   * are enabled), and only while the tab is visible: a phone in a pocket should
   * not keep polling a score nobody reads.
   */
  const liveDayCacheRef = useRef<Map<string, { matches: any[]; leagues: any[]; fetchedAt: number }>>(new Map());
  const shouldPollLive =
    activeTab === "dashboard" || activeTab === "scan" || matchAlertPrefs.enabled;

  useEffect(() => {
    if (!shouldPollLive) return;
    let cancelled = false;
    let timer: number | undefined;

    const localDay = (offset: number) => {
      const d = new Date();
      d.setDate(d.getDate() + offset);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;
    };

    const dayCache = liveDayCacheRef.current;
    const ARCHIVE_REFRESH_MS = 3 * 60_000;
    const TODAY_POLL_MS = 10_000;

    const commitMerged = (todayKey: string, days: string[]) => {
      const matches: any[] = [];
      const leagues: any[] = [];
      const seenMatchIds = new Set<string>();
      const seenLeagueIds = new Set<string>();
      for (const day of days) {
        const entry = dayCache.get(day);
        if (!entry) continue;
        for (const m of entry.matches) {
          if (!m?.id || seenMatchIds.has(m.id)) continue;
          seenMatchIds.add(m.id);
          matches.push(m);
        }
        for (const l of entry.leagues) {
          if (!l?.id || seenLeagueIds.has(l.id)) continue;
          seenLeagueIds.add(l.id);
          leagues.push(l);
        }
      }
      if (matches.length === 0) return;
      registerLiveLeagueBadges(leagues);
      setLiveDay({ date: todayKey, matches, leagues });
    };

    const fetchDay = async (day: string, days: string[], todayKey: string) => {
      try {
        const payload = await apiFetch(`/api/live-scores?date=${day}&fallback=1`, { cache: "no-store" })
          .then((r) => r.json())
          .catch(() => null);
        if (cancelled || !payload?.ok) return;
        dayCache.set(day, {
          matches: Array.isArray(payload.matches) ? payload.matches : [],
          leagues: Array.isArray(payload.leagues) ? payload.leagues : [],
          fetchedAt: Date.now(),
        });
        // Merge and publish immediately so a slow yesterday/tomorrow fetch never delays today's goal alerts.
        commitMerged(todayKey, days);
      } catch {
        // A failed pull leaves the last scores on screen; it never blanks them.
      }
    };

    const pull = (forceArchive = false) => {
      const yesterday = localDay(-1);
      const today = localDay(0);
      const tomorrow = localDay(1);
      const days = [yesterday, today, tomorrow];
      const now = Date.now();

      // Today always polls immediately for fast kick-off / goal / FT alerts.
      void fetchDay(today, days, today);

      // Refresh yesterday/tomorrow on mount, foreground return after stale window, or every 3 minutes.
      for (const archiveDay of [yesterday, tomorrow]) {
        const cached = dayCache.get(archiveDay);
        if (forceArchive || !cached || now - cached.fetchedAt >= ARCHIVE_REFRESH_MS) {
          void fetchDay(archiveDay, days, today);
        }
      }
    };

    const tick = () => {
      if (document.visibilityState !== "visible") return;
      pull(false);
    };

    pull(false);
    timer = window.setInterval(tick, TODAY_POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") pull(false);
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [shouldPollLive]);

  /**
   * Detects kick-off, goal/score change, and full-time transitions for every
   * fixture appearing in Local Baseline or 555mix. Deduplicates matches that
   * exist in both lists and silently seeds initial snapshots so refreshing or
   * scanning never spams old events.
   */
  useEffect(() => {
    if (!liveDay?.matches?.length) return;
    if (localScanned.length === 0 && mix555Scanned.length === 0) return;

    const tracked = buildTrackedFixturesMap({
      localRows: localScanned,
      mix555Rows: mix555Scanned,
      localRegistry: leagueTeams,
      mix555Registry,
      fixtures: liveDay.matches,
      leagues: liveDay.leagues,
    });

    const { alerts, nextSnapshots } = detectMatchEventAlerts({
      prevSnapshots: matchAlertSnapshotsRef.current,
      tracked,
      seenIds: matchNoticeSeenIdsRef.current,
      seedOnly: !matchAlertReadyRef.current,
    });

    // Preserve snapshots for fixtures whose scan list may still be loading so
    // an early live-score response never wipes persisted 555mix/Local state.
    const mergedSnapshots = new Map(matchAlertSnapshotsRef.current);
    for (const [fid, snap] of nextSnapshots.entries()) {
      mergedSnapshots.delete(fid);
      mergedSnapshots.set(fid, snap);
    }
    while (mergedSnapshots.size > 500) {
      const oldestKey = mergedSnapshots.keys().next().value;
      if (oldestKey === undefined) break;
      mergedSnapshots.delete(oldestKey);
    }
    matchAlertSnapshotsRef.current = mergedSnapshots;
    scheduleLocalStorageWrite(
      MATCH_ALERT_SNAPSHOTS_KEY,
      serializeMatchSnapshots(mergedSnapshots)
    );

    if (!matchAlertReadyRef.current) {
      matchAlertReadyRef.current = true;
      return;
    }
    if (alerts.length === 0) return;

    const prefs = matchAlertPrefsRef.current;
    if (!prefs.enabled) return;

    const allowed = alerts.filter((alert) => {
      if (alert.kind === "kickoff") return prefs.kickoff;
      if (alert.kind === "score") return prefs.score;
      return prefs.finished;
    });
    if (allowed.length === 0) return;

    const clearedAtMs = noticeAppStateRef.current.clearedAtMs;
    const freshAlerts = allowed.filter((item) => item.at > clearedAtMs);
    for (const item of allowed) matchNoticeSeenIdsRef.current.add(item.id);
    if (freshAlerts.length === 0) return;

    setMatchNotices((prev) => {
      const next = mergeSyncedNoticeLists(
        prev,
        freshAlerts,
        noticeAppStateRef.current.clearedAtMs,
        noticeAppStateRef.current.readAtMs
      );
      scheduleLocalStorageWrite("odds_match_notices", JSON.stringify(next));
      return next;
    });
    if (firebaseUidRef.current) {
      void pushNewSyncedNotices(firebaseUidRef.current, freshAlerts, syncedNoticeIdsRef.current);
    }

    const activeFilter = mix555NoticeFilterRef.current;
    if (activeFilter === "all" || activeFilter === "match") {
      showUnifiedNoticeToast(freshAlerts, 6000);
    }
  }, [liveDay, localScanned, mix555Scanned, leagueTeams, mix555Registry]);

  /* ---------------- Closed-app push: wiring ---------------- */

  /** Shorthand used by the push strings below. */
  const mm = language === "mm";

  /**
   * Tells the collector Worker which fixtures to watch.
   *
   * Runs whenever the scan lists shift and only when the device is already
   * subscribed — a reader with push off never triggers a network call. The
   * signature guard keeps a 30-second poll from re-uploading an identical list.
   */
  /**
   * Keeps the stored flag honest across reloads.
   *
   * `enabled` is per-device, but the browser owns the real subscription and can
   * drop it at any time (site data cleared, notification permission revoked, the
   * PWA reinstalled). Without this check the panel would keep claiming push is
   * on while nothing is subscribed, which is exactly how a "working" alert
   * silently stops arriving.
   */
  useEffect(() => {
    if (!pushPrefs.enabled || !pushSupported) return;
    if (pushPrefs.desktopFallback) {
      const perm = pushPermission();
      setPushPerm(perm);
      if (perm !== "granted") {
        const stale: PushPreferences = { ...pushPrefs, enabled: false, desktopFallback: false };
        setPushPrefs(stale);
        savePushPrefs(stale);
      }
      return;
    }
    let cancelled = false;
    void (async () => {
      const sub = await existingSubscription();
      if (cancelled) return;
      if (sub) {
        setPushPerm(pushPermission());
        return;
      }
      const stale: PushPreferences = { ...pushPrefs, enabled: false, desktopFallback: false };
      setPushPrefs(stale);
      savePushPrefs(stale);
    })();
    return () => {
      cancelled = true;
    };
    // Runs once per mount: a later toggle is already the source of truth.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!pushPrefs.enabled || pushPrefs.desktopFallback) return;
    if (!liveDay?.matches?.length) return;
    if (localScanned.length === 0 && mix555Scanned.length === 0) return;

    const tracked = buildTrackedFixturesMap({
      localRows: localScanned,
      mix555Rows: mix555Scanned,
      localRegistry: leagueTeams,
      mix555Registry,
      fixtures: liveDay.matches,
      leagues: liveDay.leagues,
    });
    const watches = buildPushWatches(tracked);
    if (watches.length === 0) return;

    const sig = `${pushPrefs.kickoff}|${pushPrefs.score}|${pushPrefs.finished}|${pushPrefs.odds}|${watches
      .map((w) => w.key)
      .join(",")}|${JSON.stringify(alertTemplatesRef.current)}`;
    if (sig === pushSyncSigRef.current) return;
    const debounceTimer = window.setTimeout(() => {
      pushSyncSigRef.current = sig;
      void syncPushWatches({
        watches,
        kinds: pushKinds(pushPrefs),
        uid: firebaseUidRef.current ?? undefined,
        templates: alertTemplatesRef.current as unknown as Record<string, string>,
      });
    }, 600);
    return () => {
      window.clearTimeout(debounceTimer);
    };
  }, [
    pushPrefs.enabled,
    pushPrefs.kickoff,
    pushPrefs.score,
    pushPrefs.finished,
    pushPrefs.odds,
    alertTemplates,
    liveDay,
    localScanned,
    mix555Scanned,
    leagueTeams,
    mix555Registry,
  ]);

  /** Master switch: buys the browser subscription, or drops it. */
  const handleTogglePushEnabled = () => {
    if (pushBusy) return;
    const turningOn = !pushPrefs.enabled;
    setPushMessage(null);
    setPushBusy(true);

    void (async () => {
      try {
        if (turningOn) {
          /* Only report "on" once the browser really holds a subscription.
           * Writing the flag up front is what left devices claiming push was
           * enabled while the permission prompt was still unanswered. */
          await subscribeToPush((stage) => {
            if (stage === "permission") {
              setPushMessage(
                mm
                  ? "ခွင့်ပြုချက် တောင်းနေသည် — address bar မှာ Allow နှိပ်ပါ"
                  : "Waiting for permission — click Allow in the address bar"
              );
            } else if (stage === "register") {
              setPushMessage(
                mm ? "Service Worker ပြင်ဆင်နေသည်…" : "Registering service worker…"
              );
            } else {
              setPushMessage(
                mm ? "Push service နှင့် ချိတ်ဆက်နေသည်…" : "Connecting to push service…"
              );
            }
          });
          const enabled: PushPreferences = { ...pushPrefs, enabled: true, desktopFallback: false };
          setPushPrefs(enabled);
          savePushPrefs(enabled);
          setPushPerm(pushPermission());
          pushSyncSigRef.current = "";
          // Register the device right away: on a fresh tab there is no scan
          // list yet, and the test button needs a stored row to push to.
          const synced = await ensurePushSubscription({
            kinds: pushKinds(enabled),
            uid: firebaseUidRef.current ?? undefined,
            templates: alertTemplatesRef.current as unknown as Record<string, string>,
          });
          setPushMessage(
            synced
              ? mm
                ? "ဖွင့်ပြီးပါပြီ"
                : "Enabled"
              : mm
                ? "ခွင့်ပြုပြီးသော်လည်း ဆာဗာနှင့် မချိတ်မိပါ — စမ်းမည်ကို ထပ်နှိပ်ပါ"
                : "Subscribed locally, but server sync failed — tap Test to retry"
          );
        } else {
          // Turning off is safe to show immediately: the device stops
          // receiving the moment `unsubscribe` lands, even if the call fails.
          const disabled: PushPreferences = { ...pushPrefs, enabled: false, desktopFallback: false };
          setPushPrefs(disabled);
          savePushPrefs(disabled);
          await unsubscribeFromPush();
          setPushMessage(mm ? "ပိတ်ပြီးပါပြီ" : "Disabled");
        }
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        // A refused permission is the one failure the reader can act on, so the
        // switch flips back rather than pretending push is on.
        if (reason === "denied" || reason === "dismissed") {
          const reverted: PushPreferences = { ...pushPrefs, enabled: false, desktopFallback: false };
          setPushPrefs(reverted);
          savePushPrefs(reverted);
          setPushMessage(
            reason === "denied"
              ? mm
                ? "Browser မှာ ခွင့်ပြုချက် ပိတ်ထားပါတယ် — address bar icon → Notifications မှာ Allow ပြောင်းပါ"
                : "Notifications are blocked — click the address bar icon and set Notifications to Allow"
              : mm
                ? "ခွင့်ပြုချက် မပေးလိုက်ပါ — Allow နှိပ်ပြီး ပြန်ဖွင့်ပါ"
                : "Permission was not granted — click Allow to enable"
          );
        } else if (reason === "unsupported") {
          setPushMessage(
            pushUnavailable === "https"
              ? mm
                ? "HTTPS လိုအပ်သည် — https:// လိပ်စာနဲ့ ဖွင့်ပါ"
                : "HTTPS is required — open the site over https://"
              : pushUnavailable === "ios-home-screen"
                ? mm
                  ? "iPhone Safari ထဲကနေ push မရပါ — Home Screen app ကနေ ဖွင့်ပါ"
                  : "iPhone Safari can't push — open the app from your Home Screen"
                : mm
                  ? "ဒီ browser မှာ push မရပါ — Chrome/Edge ဒါမှမဟုတ် ဖုန်း home-screen app မှာ စမ်းပါ"
                  : "Push is unavailable here — use Chrome/Edge or the phone's home-screen app"
          );
        } else if (
          (/push service|Registration failed/i.test(reason) ||
            reason === "sw-register-timeout" ||
            reason === "sw-not-active" ||
            reason === "subscribe-timeout" ||
            reason === "config-timeout") &&
          typeof window !== "undefined" &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          // Desktop Edge/WNS blocked closed-app subscription, but OS
          // notification permission IS granted — switch cleanly to Open-Tab
          // Desktop alerts so the user still gets real notifications right away.
          const fallbackPrefs: PushPreferences = {
            ...pushPrefs,
            enabled: true,
            desktopFallback: true,
          };
          setPushPrefs(fallbackPrefs);
          savePushPrefs(fallbackPrefs);
          setPushMessage(
            mm
              ? "Open-Tab Desktop သတိပေး ဖွင့်ပြီးပါပြီ (tab ဖွင့်ထားချိန် တက်ပါမည်)"
              : "Open-Tab Desktop alerts enabled (alerts appear while this tab is open)"
          );
        } else if (
          reason === "sw-register-timeout" ||
          reason === "sw-not-active" ||
          reason === "subscribe-timeout" ||
          reason === "config-timeout"
        ) {
          setPushMessage(
            mm
              ? `ချိတ်ဆက်ချိန် ကြာလွန်သွားပါသည် (${reason}) — page refresh လုပ်ပြီး ထပ်စမ်းပါ`
              : `Timed out (${reason}) — refresh the page and try again`
          );
        } else if (/push service|Registration failed/i.test(reason)) {
          setPushMessage(
            mm
              ? `Push service မချိတ်မိပါ (${reason}) — VPN/InPrivate ပိတ်ပြီး Edge Notifications ခွင့်ပြုထားလား စစ်ပါ`
              : `Push service failed (${reason}) — check Edge Notifications, VPN/proxy, and avoid InPrivate mode`
          );
        } else {
          setPushMessage(
            mm
              ? `မအောင်မြင်ပါ (${reason}) — ထပ်ကြိုးစားပါ`
              : `Failed (${reason}) — try again`
          );
        }
        setPushPerm(pushPermission());
      } finally {
        setPushBusy(false);
      }
    })();
  };

  const handleTogglePushKind = (key: "kickoff" | "score" | "finished" | "odds") => {
    const next: PushPreferences = { ...pushPrefs, [key]: !pushPrefs[key] };
    setPushPrefs(next);
    savePushPrefs(next);
    pushSyncSigRef.current = "";
    // Sync kind changes to the Worker immediately even when no fixtures are
    // loaded in this tab; omitting `watches` preserves the Worker's watch list.
    if (next.enabled && !next.desktopFallback) {
      void ensurePushSubscription({
        kinds: pushKinds(next),
        uid: firebaseUidRef.current ?? undefined,
        templates: alertTemplatesRef.current as unknown as Record<string, string>,
      });
    }
  };

  const handleSendTestPush = () => {
    setPushBusy(true);
    setPushMessage(null);
    void (async () => {
      try {
        if (pushPrefs.desktopFallback) {
          const shown = await showLocalDesktopNotification({
            title: mm ? "🔔 စမ်းသပ်မှု — Desktop Alert" : "🔔 Test — Desktop Alert",
            body: mm
              ? "Tab ဖွင့်ထားချိန် ဂိုး/ပွဲစ/ပြီးဆုံး/ကြေးပြောင်း notification တက်ပါမည်။"
              : "Kick-off, goal, full-time & odds alerts will appear while this tab is open.",
            tag: "test-local",
            lang: mm ? "my" : "en",
          });
          setPushMessage(
            shown
              ? mm
                ? "ပို့ပြီးပါပြီ — Desktop notification ကို စစ်ပါ"
                : "Sent — check your desktop notifications"
              : mm
                ? "Desktop notification မပြနိုင်ပါ — Windows Notifications ဖွင့်ထားလား စစ်ပါ"
                : "Could not display notification — check OS notification settings"
          );
          return;
        }
        const sub = await existingSubscription();
        if (!sub) {
          setPushMessage(mm ? "အရင် ဖွင့်ပေးပါ" : "Turn the switch on first");
          return;
        }
        // A test needs a stored row to push to, so make sure this device is
        // registered even if no scan has run yet on this phone. The watch list
        // is deliberately left alone: a test must not wipe the fixtures.
        await ensurePushSubscription({
          kinds: pushKinds(pushPrefs),
          uid: firebaseUidRef.current ?? undefined,
          templates: alertTemplatesRef.current as unknown as Record<string, string>,
        });
        const result = await sendTestPush();
        // Surface the reason on failure: "nothing arrived" is unactionable,
        // while "no-subscription" or "push 403" says what to fix.
        const reason = result.detail ? ` (${result.detail})` : "";
        setPushMessage(
          result.ok
            ? mm
              ? "ပို့ပြီးပါပြီ — notification ကို စစ်ပါ"
              : "Sent — check your notifications"
            : mm
              ? `မပို့နိုင်ပါ${reason} — ခဏနေမှ ထပ်စမ်းပါ`
              : `Not delivered${reason} — try again shortly`
        );
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        setPushMessage(mm ? `မအောင်မြင်ပါ (${reason})` : `Failed (${reason})`);
      } finally {
        setPushBusy(false);
      }
    })();
  };

  const persistSecrets = (
    geminiKey: string,
    connections: OpenRouterConnection[],
    remember: boolean
  ) => {
    const secretPayload = JSON.stringify({
      geminiApiKey: geminiKey,
      openRouterConnections: connections,
    });
    if (remember) {
      safeSetLocalStorage(SETTINGS_SECRETS_KEY, secretPayload);
      try {
        sessionStorage.removeItem(SETTINGS_SECRETS_KEY);
      } catch {}
    } else {
      safeSetSessionStorage(SETTINGS_SECRETS_KEY, secretPayload);
      safeRemoveLocalStorage(SETTINGS_SECRETS_KEY);
    }
  };

  const saveSettings = (
    newSettings: Partial<{
      apiProvider: "gemini" | "openrouter";
      geminiApiKey: string;
      openRouterConnections: OpenRouterConnection[];
      language: "mm" | "en";
      theme: ThemePreference;
      fontScale: number;
      followSystemFontSize: boolean;
      scanMode: "fast" | "balanced" | "accurate";
      localScanEngine: "anchored" | "legacy";
      rememberApiKey: boolean;
    }>
  ) => {
    const normalizedFontScale =
      newSettings.fontScale !== undefined ? clampFontScale(newSettings.fontScale) : fontScale;
    const normalizedFontScalePercent = fontScaleToPercent(normalizedFontScale);
    const updated = {
      apiProvider,
      geminiApiKey,
      openRouterConnections,
      language,
      theme,
      fontScale: normalizedFontScale,
      fontScalePercent: normalizedFontScalePercent,
      followSystemFontSize,
      scanMode,
      localScanEngine,
      rememberApiKey,
      ...newSettings,
    };
    updated.fontScale = normalizedFontScale;
    updated.fontScalePercent = normalizedFontScalePercent;
    if (newSettings.apiProvider !== undefined) setApiProvider(newSettings.apiProvider);
    if (newSettings.geminiApiKey !== undefined) setGeminiApiKey(newSettings.geminiApiKey);
    if (newSettings.openRouterConnections !== undefined) {
      setOpenRouterConnections(newSettings.openRouterConnections);
    }
    if (newSettings.language !== undefined) setLanguage(newSettings.language);
    if (newSettings.fontScale !== undefined) setFontScale(normalizedFontScale);
    if (newSettings.followSystemFontSize !== undefined) {
      setFollowSystemFontSize(newSettings.followSystemFontSize);
    }
    if (newSettings.theme !== undefined && newSettings.theme !== theme) {
      const nextTheme = newSettings.theme;
      const nextResolved: "dark" | "light" =
        nextTheme === "system" ? (systemPrefersLight ? "light" : "dark") : nextTheme;
      const syncRootTheme = () => {
        const light = nextResolved === "light";
        const shell = light ? "#f2f2f7" : "#09090b";
        document.documentElement.style.setProperty("--app-bg", shell);
        document.documentElement.style.colorScheme = nextResolved;
        document.documentElement.dataset.theme = nextResolved;
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute("content", shell);
      };
      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      const startVT = (
        document as Document & {
          startViewTransition?: (cb: () => void) => { finished: Promise<void> };
        }
      ).startViewTransition;

      if (!prefersReduced && typeof startVT === "function") {
        const vt = startVT.call(document, () => {
          document.documentElement.classList.add("theme-vt-instant");
          syncRootTheme();
          flushSync(() => setTheme(nextTheme));
        });
        vt.finished.finally(() => {
          document.documentElement.classList.remove("theme-vt-instant");
        });
      } else if (!prefersReduced) {
        document.documentElement.classList.add("theme-switching");
        syncRootTheme();
        setTheme(nextTheme);
        window.setTimeout(() => {
          document.documentElement.classList.remove("theme-switching");
        }, 300);
      } else {
        syncRootTheme();
        setTheme(nextTheme);
      }
    }
    if (newSettings.scanMode !== undefined) setScanMode(newSettings.scanMode);
    if (newSettings.localScanEngine !== undefined) {
      setLocalScanEngine(newSettings.localScanEngine);
    }
    if (newSettings.rememberApiKey !== undefined) setRememberApiKey(newSettings.rememberApiKey);

    // Non-secret settings go to localStorage; keys and OpenRouter connections
    // go to sessionStorage unless the user explicitly asked to remember them.
    const {
      geminiApiKey: gemini,
      openRouterConnections: connections,
      ...publicSettings
    } = updated;
    safeSetLocalStorage(SETTINGS_KEY, JSON.stringify(publicSettings));
    persistSecrets(gemini, connections, updated.rememberApiKey);
  };

  /** OpenRouter connections save one at a time as soon as their form is
   *  submitted, so the list on screen is what the next request will use. */
  const persistOpenRouterConnections = (next: OpenRouterConnection[]) => {
    setOpenRouterConnections(next);
    persistSecrets(geminiApiKey, next, rememberApiKey);
  };

  const resetModelPicker = () => {
    setOpenRouterModels([]);
    setModelPickerOpen(false);
    setModelSearch("");
    setModelVisionOnly(false);
  };

  const openNewConnectionForm = () => {
    setConnectionForm({
      id: null,
      apiKey: "",
      endpoint: DEFAULT_OPENROUTER_ENDPOINT,
      model: "",
    });
    resetModelPicker();
    setTestResult(null);
  };

  const openEditConnectionForm = (connection: OpenRouterConnection) => {
    setConnectionForm({
      id: connection.id,
      apiKey: connection.apiKey,
      endpoint: connection.endpoint,
      model: connection.model,
    });
    resetModelPicker();
    setTestResult(null);
  };

  const closeConnectionForm = () => {
    setConnectionForm(null);
    resetModelPicker();
  };

  const updateConnectionForm = (patch: Partial<DraftOpenRouterConnection>) => {
    setConnectionForm((current) => (current ? { ...current, ...patch } : current));
    setTestResult(null);
  };

  // Sync all Settings drafts cleanly whenever the user navigates into Settings.
  const prevTabForSettingsRef = useRef<AppTab>(activeTab);
  useEffect(() => {
    if (activeTab === "settings" && prevTabForSettingsRef.current !== "settings") {
      const targetSection = pendingSettingsSectionRef.current;
      pendingSettingsSectionRef.current = null;
      setSettingsSection(targetSection);
      setDraftLanguage(language);
      setDraftTheme(theme);
      setDraftFontScale(fontScale);
      setDraftFollowSystemFontSize(followSystemFontSize);
      setDraftScanMode(scanMode);
      setDraftLocalScanEngine(localScanEngine);
      setDraftMix555NoticeEnabled(mix555NoticeEnabled);
      setDraftMatchAlertPrefs(matchAlertPrefs);
      setDraftMix555NoticeFilter(mix555NoticeFilter);
      setDraftMix555NoticeSound(mix555NoticeSound);
      setDraftMix555NoticeSoundTone(mix555NoticeSoundTone);
      setDraftApiProvider(apiProvider);
      setDraftGeminiApiKey(geminiApiKey);
      setDraftRememberApiKey(rememberApiKey);
      setDraftOpenRouterConnections(openRouterConnections);
      closeConnectionForm();
      setTestResult(null);
    }
    prevTabForSettingsRef.current = activeTab;
  }, [
    activeTab,
    language,
    theme,
    fontScale,
    followSystemFontSize,
    scanMode,
    localScanEngine,
    mix555NoticeEnabled,
    matchAlertPrefs,
    mix555NoticeFilter,
    mix555NoticeSound,
    mix555NoticeSoundTone,
    apiProvider,
    geminiApiKey,
    rememberApiKey,
    openRouterConnections,
  ]);

  /**
   * Validate and stage the open connection form into draftOpenRouterConnections.
   * Returns the staged list or null when validation failed.
   */
  const commitConnectionForm = (): OpenRouterConnection[] | null => {
    if (!connectionForm) return draftOpenRouterConnections;
    const apiKey = connectionForm.apiKey.trim();
    const endpoint = connectionForm.endpoint.trim() || DEFAULT_OPENROUTER_ENDPOINT;
    const model = connectionForm.model.trim();
    // An opened-but-empty form has nothing to stage; leave it open so the
    // fields can still be filled, and only close it from the explicit Cancel.
    if (!apiKey && !model) {
      return draftOpenRouterConnections;
    }
    if (!apiKey) {
      setTestResult({
        ok: false,
        message: language === "mm" ? "Custom API Key ကို အရင်ထည့်ပါ။" : "Enter the Custom API Key first.",
      });
      return null;
    }
    if (!model) {
      setTestResult({
        ok: false,
        message:
          language === "mm"
            ? "Model စာရင်းဖတ်ပြီး model တစ်ခု ရွေးပါ (သို့မဟုတ် Model ID ရိုက်ထည့်ပါ)။"
            : "Load the model list and pick a model (or type a Model ID).",
      });
      return null;
    }
    try {
      const parsed = new URL(endpoint);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("protocol");
    } catch {
      setTestResult({
        ok: false,
        message:
          language === "mm"
            ? "Endpoint URL မမှန်ပါ။ http:// သို့မဟုတ် https:// ဖြင့် စပါ။"
            : "Invalid endpoint URL. Start with http:// or https://",
      });
      return null;
    }
    const duplicate = draftOpenRouterConnections.some(
      (connection) =>
        connection.id !== connectionForm.id &&
        connection.apiKey === apiKey &&
        connection.endpoint === endpoint &&
        connection.model === model
    );
    if (duplicate) {
      setTestResult({
        ok: false,
        message:
          language === "mm"
            ? "ဒီ Key + URL + Model ပေါင်းစပ်မှုကို စာရင်းထဲ ထည့်ထားပြီးဖြစ်ပါသည်။"
            : "This key + URL + model combination is already in the list.",
      });
      return null;
    }
    if (!connectionForm.id && draftOpenRouterConnections.length >= MAX_OPENROUTER_CONNECTIONS) {
      setTestResult({
        ok: false,
        message:
          language === "mm"
            ? `Connection အများဆုံး ${MAX_OPENROUTER_CONNECTIONS} ခုသာ ထည့်နိုင်ပါသည်။`
            : `You can save up to ${MAX_OPENROUTER_CONNECTIONS} connections.`,
      });
      return null;
    }
    const next = connectionForm.id
      ? draftOpenRouterConnections.map((connection) =>
          connection.id === connectionForm.id
            ? { ...connection, apiKey, endpoint, model }
            : connection
        )
      : [...draftOpenRouterConnections, { id: makeConnectionId(), apiKey, endpoint, model }];
    setDraftOpenRouterConnections(next);
    setConnectionForm(null);
    resetModelPicker();
    return next;
  };

  const handleSaveConnection = () => {
    if (!connectionForm) return;
    const savedIndex = connectionForm.id
      ? draftOpenRouterConnections.findIndex((connection) => connection.id === connectionForm.id)
      : draftOpenRouterConnections.length;
    const next = commitConnectionForm();
    if (!next) return;
    setTestResult(null);
    showSettingsSaved(
      language === "mm"
        ? `Connection #${savedIndex + 1} ကို စာရင်းထဲထည့်ပြီးပါပြီ။ အတည်ပြုရန် Save နှိပ်ပါ။`
        : `Connection #${savedIndex + 1} staged. Tap Save to apply.`
    );
  };

  const handleRemoveConnection = (id: string) => {
    const next = draftOpenRouterConnections.filter((connection) => connection.id !== id);
    setDraftOpenRouterConnections(next);
    if (connectionForm?.id === id) {
      closeConnectionForm();
    }
    setTestResult(null);
  };

  const hasDraftConnectionChanges =
    JSON.stringify(draftOpenRouterConnections) !== JSON.stringify(openRouterConnections);

  const hasUnsavedApiChanges =
    draftApiProvider !== apiProvider ||
    draftGeminiApiKey !== geminiApiKey ||
    draftRememberApiKey !== rememberApiKey ||
    hasDraftConnectionChanges ||
    connectionForm !== null ||
    normalizeMix555SyncBase(draftMix555SyncUrl) !== normalizeMix555SyncBase(mix555SyncUrl);

  const dirtySettings: SettingsDirtyMap = {
    preferences:
      draftLanguage !== language ||
      draftTheme !== theme ||
      Math.abs(draftFontScale - fontScale) > 0.001 ||
      draftFollowSystemFontSize !== followSystemFontSize,
    scan: draftScanMode !== scanMode || draftLocalScanEngine !== localScanEngine,
    notifications:
      draftMix555NoticeEnabled !== mix555NoticeEnabled ||
      draftMix555NoticeFilter !== mix555NoticeFilter ||
      draftMatchAlertPrefs.enabled !== matchAlertPrefs.enabled ||
      draftMatchAlertPrefs.kickoff !== matchAlertPrefs.kickoff ||
      draftMatchAlertPrefs.score !== matchAlertPrefs.score ||
      draftMatchAlertPrefs.finished !== matchAlertPrefs.finished,
    sound:
      draftMix555NoticeSound !== mix555NoticeSound ||
      draftMix555NoticeSoundTone !== mix555NoticeSoundTone,
    api: hasUnsavedApiChanges,
  };
  dirtyNotificationsRef.current = dirtySettings.notifications;

  const handleSaveAllSettings = () => {
    // If a connection form is still open, validate & stage it first so nothing
    // typed is lost.
    const nextConnections = commitConnectionForm();
    if (!nextConnections) return;
    const cleanedGeminiKey = splitApiKeys(draftGeminiApiKey)[0] || "";

    saveSettings({
      apiProvider: draftApiProvider,
      geminiApiKey: cleanedGeminiKey,
      openRouterConnections: nextConnections,
      rememberApiKey: draftRememberApiKey,
      language: draftLanguage,
      theme: draftTheme,
      fontScale: draftFontScale,
      followSystemFontSize: draftFollowSystemFontSize,
      scanMode: draftScanMode,
      localScanEngine: draftLocalScanEngine,
    });
    setDraftGeminiApiKey(cleanedGeminiKey);
    setDraftOpenRouterConnections(nextConnections);
    closeConnectionForm();

    const cleanedMix555SyncUrl = normalizeMix555SyncBase(draftMix555SyncUrl);
    setMix555SyncUrl(cleanedMix555SyncUrl);
    setDraftMix555SyncUrl(cleanedMix555SyncUrl);
    mix555SyncUrlRef.current = cleanedMix555SyncUrl;
    if (cleanedMix555SyncUrl) {
      safeSetLocalStorage(MIX555_SYNC_URL_STORAGE_KEY, cleanedMix555SyncUrl);
    } else {
      safeSetLocalStorage(MIX555_SYNC_URL_STORAGE_KEY, "");
    }

    // Commit notification preferences (and sync to Firestore across devices)
    setMix555NoticeEnabled(draftMix555NoticeEnabled);
    safeSetLocalStorage("odds_mix555_notice_enabled", draftMix555NoticeEnabled ? "1" : "0");

    setMatchAlertPrefs(draftMatchAlertPrefs);
    safeSetLocalStorage("odds_match_alert_prefs", JSON.stringify(draftMatchAlertPrefs));

    setMix555NoticeFilter(draftMix555NoticeFilter);
    safeSetLocalStorage("odds_mix555_notice_filter", draftMix555NoticeFilter);

    pushNoticeAppState({
      oddsEnabled: draftMix555NoticeEnabled,
      matchAlertPrefs: draftMatchAlertPrefs,
      filter: draftMix555NoticeFilter,
    });

    setMix555NoticeSound(draftMix555NoticeSound);
    safeSetLocalStorage("odds_mix555_notice_sound", draftMix555NoticeSound ? "1" : "0");

    setMix555NoticeSoundTone(draftMix555NoticeSoundTone);
    safeSetLocalStorage("odds_mix555_notice_tone", draftMix555NoticeSoundTone);

    setTestResult(null);
    showSettingsSaved(
      draftLanguage === "mm" ? "ဆက်တင်များကို သိမ်းဆည်းပြီးပါပြီ။" : "Settings saved."
    );
  };

  const handleDiscardAllSettings = () => {
    setDraftLanguage(language);
    setDraftTheme(theme);
    setDraftFontScale(fontScale);
    setDraftFollowSystemFontSize(followSystemFontSize);
    setDraftScanMode(scanMode);
    setDraftLocalScanEngine(localScanEngine);
    setDraftMix555NoticeEnabled(mix555NoticeEnabled);
    setDraftMatchAlertPrefs(matchAlertPrefs);
    setDraftMix555NoticeFilter(mix555NoticeFilter);
    setDraftMix555NoticeSound(mix555NoticeSound);
    setDraftMix555NoticeSoundTone(mix555NoticeSoundTone);
    setDraftApiProvider(apiProvider);
    setDraftGeminiApiKey(geminiApiKey);
    setDraftRememberApiKey(rememberApiKey);
    setDraftOpenRouterConnections(openRouterConnections);
    setDraftMix555SyncUrl(mix555SyncUrl);
    closeConnectionForm();
    setTestResult(null);
    showSettingsSaved(
      language === "mm" ? "ပြင်ဆင်မှုများကို ပယ်ဖျက်ပြီးပါပြီ။" : "Changes discarded."
    );
  };

  const handleLoadOpenRouterModels = async () => {
    if (!connectionForm) return;
    const apiKey = connectionForm.apiKey.trim();
    const endpoint = connectionForm.endpoint.trim() || DEFAULT_OPENROUTER_ENDPOINT;
    if (!apiKey) {
      setTestResult({
        ok: false,
        message:
          language === "mm"
            ? "Model စာရင်းဖတ်ရန် Custom API Key ကို အရင်ထည့်ပါ။"
            : "Enter the Custom API Key before loading models.",
      });
      return;
    }
    setModelsLoading(true);
    setTestResult(null);
    try {
      const response = await apiFetch("/api/list-models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customApiKey: apiKey,
          openRouterEndpoint: endpoint,
        }),
      });
      const { data, raw } = await readJson(response);
      if (!data) throw new Error(describeBadResponse(response, raw));
      if (!response.ok) throw new Error(data.error || "Model list ဖတ်မရပါ။");
      const models = Array.isArray(data.models) ? data.models : [];
      setOpenRouterModels(models);
      setModelPickerOpen(models.length > 0);
      if (models.length === 0) {
        setTestResult({
          ok: false,
          message: language === "mm" ? "ဒီ endpoint တွင် model မရှိပါ။" : "This endpoint returned no models.",
        });
      }
    } catch (err: any) {
      setOpenRouterModels([]);
      setModelPickerOpen(false);
      setTestResult({ ok: false, message: err.message || "Model list ဖတ်မရပါ။" });
    } finally {
      setModelsLoading(false);
    }
  };

  const handleTestConnection = async () => {
    setTestLoading(true);
    setTestResult(null);
    try {
      const payload =
        draftApiProvider === "openrouter"
          ? {
              apiProvider: "openrouter",
              openRouterEntries: serializeOpenRouterConnections(draftOpenRouterConnections),
            }
          : {
              apiProvider: "gemini",
              customApiKey: splitApiKeys(draftGeminiApiKey)[0] || "",
            };
      const response = await apiFetch("/api/test-connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const { data, raw } = await readJson(response);
      if (!data) throw new Error(describeBadResponse(response, raw));
      const keyResults = Array.isArray(data.keys) ? data.keys : undefined;
      if (!response.ok) {
        setTestResult({ ok: false, message: data.error || "Connection test failed.", keys: keyResults });
        return;
      }
      setTestResult({ ok: true, message: data.message || "Connection successful.", keys: keyResults });
    } catch (err: any) {
      setTestResult({ ok: false, message: err.message || "Connection test failed." });
    } finally {
      setTestLoading(false);
    }
  };

  const t = (key: string) =>
    TRANSLATIONS[key] ? TRANSLATIONS[key][language] || TRANSLATIONS[key].en : key;

  // Phone screenshots are often 3000px+ wide and several MB. Sending them raw
  // costs upload time and Gemini tiles them into thousands of image tokens.
  // Odds sheets are dense: the narrow "G ↓" column and the tiny team names get
  // unreadable below ~3000px, so keep more resolution than a plain photo needs.
  const MAX_SCAN_IMAGE_SIDE = 3072;
  // A tall portrait sheet must not be shrunk until its width falls apart: the
  // far-left G ↑ and far-right G ↓ numbers are the first thing to go. Keep at
  // least this much width even if that makes the image taller than the cap.
  const MIN_SCAN_IMAGE_WIDTH = 1600;
  // Vercel's serverless request body limit is 4.5 MB, and the image travels as
  // base64 inside JSON (+33%). Keep the encoded payload comfortably below it.
  const MAX_SCAN_IMAGE_BYTES = 3_500_000;
  // Cap canvas dimensions so extremely tall scrolling screenshots cannot stay
  // 1290x7000+ and trigger Vercel 413 payload errors or vision timeouts.
  const MAX_SCAN_CANVAS_SIDE = 4096;

  const scanImageHintsRef = useRef<Record<string, ScanImageHints>>({});
  const scanQualityIssuesRef = useRef<string[]>([]);
  const rememberScanHints = (dataUrl: string, hints: ScanImageHints) => {
    if (!dataUrl) return;
    scanImageHintsRef.current[scanImageHintKey(dataUrl)] = hints;
  };
  const getScanHints = (dataUrl: string | null | undefined): ScanImageHints | null => {
    if (!dataUrl) return null;
    return scanImageHintsRef.current[scanImageHintKey(dataUrl)] ?? null;
  };

  /**
   * Estimates how many printed text rows a sheet has and the pixel pitch
   * between them by projecting dark pixels onto the vertical axis. Vertical
   * table rules are ignored so they cannot glue every row into one band.
   */
  const estimateRowGeometry = (
    source: CanvasImageSource,
    sx: number,
    sy: number,
    sw: number,
    sh: number
  ): { expectedRows: number; rowPitchPx: number } => {
    try {
      if (sw < 16 || sh < 16) return { expectedRows: 0, rowPitchPx: 0 };
      const probeW = Math.min(420, Math.max(120, Math.round(sw)));
      const scale = probeW / sw;
      const probeH = Math.max(8, Math.round(sh * scale));
      const probe = document.createElement("canvas");
      probe.width = probeW;
      probe.height = probeH;
      const pctx = probe.getContext("2d", { willReadFrequently: true });
      if (!pctx) return { expectedRows: 0, rowPitchPx: 0 };
      pctx.drawImage(source, sx, sy, sw, sh, 0, 0, probeW, probeH);
      const pixels = pctx.getImageData(0, 0, probeW, probeH).data;
      const gray = new Float32Array(probeW * probeH);
      let sum = 0;
      for (let i = 0, j = 0; i < pixels.length; i += 4, j += 1) {
        const g = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
        gray[j] = g;
        sum += g;
      }
      const mean = sum / Math.max(1, gray.length);
      const threshold = Math.min(170, mean - 28);
      const colDark = new Uint16Array(probeW);
      for (let y = 0; y < probeH; y += 1) {
        for (let x = 0; x < probeW; x += 1) {
          if (gray[y * probeW + x] < threshold) colDark[x] += 1;
        }
      }
      const ruleCol = new Uint8Array(probeW);
      for (let x = 0; x < probeW; x += 1) {
        ruleCol[x] = colDark[x] / probeH > 0.5 ? 1 : 0;
      }
      const rowFrac = new Float32Array(probeH);
      let contentCols = 0;
      for (let x = 0; x < probeW; x += 1) if (!ruleCol[x]) contentCols += 1;
      const denom = Math.max(1, contentCols);
      for (let y = 0; y < probeH; y += 1) {
        let dark = 0;
        for (let x = 0; x < probeW; x += 1) {
          if (!ruleCol[x] && gray[y * probeW + x] < threshold) dark += 1;
        }
        rowFrac[y] = dark / denom;
      }
      const bands: Array<{ start: number; end: number }> = [];
      let start = -1;
      for (let y = 0; y < probeH; y += 1) {
        const isText = rowFrac[y] > 0.08 && rowFrac[y] < 0.85;
        if (isText && start === -1) start = y;
        const atEnd = y === probeH - 1;
        if (start !== -1 && (!isText || atEnd)) {
          const end = isText && atEnd ? y : y - 1;
          if (end >= start) bands.push({ start, end });
          start = -1;
        }
      }
      const centers = bands.map((band) => (band.start + band.end) / 2);
      const rowPitchProbe =
        centers.length > 1 ? (centers[centers.length - 1] - centers[0]) / (centers.length - 1) : 0;
      const rowPitchPx = rowPitchProbe / scale;
      return {
        expectedRows: bands.length,
        rowPitchPx: Math.round(rowPitchPx * 10) / 10,
      };
    } catch {
      return { expectedRows: 0, rowPitchPx: 0 };
    }
  };

  const analyzeScanImageQuality = (
    dataUrl: string
  ): Promise<{ ok: boolean; blur: number; brightness: number; contrast: number; issues: string[] }> =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const size = 260;
          const scale = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight));
          const cw = Math.max(8, Math.round(img.naturalWidth * scale));
          const ch = Math.max(8, Math.round(img.naturalHeight * scale));
          const probe = document.createElement("canvas");
          probe.width = cw;
          probe.height = ch;
          const pctx = probe.getContext("2d");
          if (!pctx) {
            resolve({ ok: true, blur: 0, brightness: 128, contrast: 0, issues: [] });
            return;
          }
          pctx.drawImage(img, 0, 0, cw, ch);
          const pixels = pctx.getImageData(0, 0, cw, ch).data;
          const gray = new Float32Array(cw * ch);
          let sum = 0;
          for (let i = 0, j = 0; i < pixels.length; i += 4, j += 1) {
            const g = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
            gray[j] = g;
            sum += g;
          }
          const mean = sum / Math.max(1, gray.length);
          let varianceSum = 0;
          for (let i = 0; i < gray.length; i += 1) {
            const d = gray[i] - mean;
            varianceSum += d * d;
          }
          const contrast = Math.sqrt(varianceSum / Math.max(1, gray.length));
          let lapSum = 0;
          let lapSqSum = 0;
          let lapCount = 0;
          for (let y = 1; y < ch - 1; y += 1) {
            for (let x = 1; x < cw - 1; x += 1) {
              const idx = y * cw + x;
              const lap = 4 * gray[idx] - gray[idx - 1] - gray[idx + 1] - gray[idx - cw] - gray[idx + cw];
              lapSum += lap;
              lapSqSum += lap * lap;
              lapCount += 1;
            }
          }
          const lapMean = lapCount > 0 ? lapSum / lapCount : 0;
          const blur = lapCount > 0 ? Math.max(0, lapSqSum / lapCount - lapMean * lapMean) : 0;
          const issues: string[] = [];
          if (blur < 80) issues.push("blurry");
          if (mean < 55) issues.push("dark");
          if (mean > 225) issues.push("bright");
          if (contrast < 26) issues.push("low-contrast");
          resolve({
            ok: issues.length === 0,
            blur: Math.round(blur),
            brightness: Math.round(mean),
            contrast: Math.round(contrast),
            issues,
          });
        } catch {
          resolve({ ok: true, blur: 0, brightness: 128, contrast: 0, issues: [] });
        }
      };
      img.onerror = () => resolve({ ok: true, blur: 0, brightness: 128, contrast: 0, issues: [] });
      img.src = dataUrl;
    });

  /** Light unsharp mask on the canvas so blurry phone photos OCR more cleanly. */
  const sharpenCanvas = (canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    if (w * h > 6_500_000) return;
    const image = ctx.getImageData(0, 0, w, h);
    const src = image.data;
    const out = new Uint8ClampedArray(src);
    const amount = 0.55;
    const center = 1 + 4 * amount;
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        const i = (y * w + x) * 4;
        for (let c = 0; c < 3; c += 1) {
          const v =
            src[i + c] * center -
            amount * (src[i - 4 + c] + src[i + 4 + c] + src[i - w * 4 + c] + src[i + w * 4 + c]);
          out[i + c] = v < 0 ? 0 : v > 255 ? 255 : v;
        }
      }
    }
    image.data.set(out);
    ctx.putImageData(image, 0, 0);
  };

  /** Detects the printed-sheet area so empty desk/background around the paper is trimmed. */
  const detectSheetCrop = (
    img: HTMLImageElement
  ): { x: number; y: number; w: number; h: number } => {
    const full = { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
    try {
      const size = 320;
      const scale = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight));
      const cw = Math.max(8, Math.round(img.naturalWidth * scale));
      const ch = Math.max(8, Math.round(img.naturalHeight * scale));
      const probe = document.createElement("canvas");
      probe.width = cw;
      probe.height = ch;
      const pctx = probe.getContext("2d");
      if (!pctx) return full;
      pctx.drawImage(img, 0, 0, cw, ch);
      const data = pctx.getImageData(0, 0, cw, ch).data;
      const corner = (x: number, y: number) => {
        const i = (y * cw + x) * 4;
        return [data[i], data[i + 1], data[i + 2]];
      };
      const samples = [corner(0, 0), corner(cw - 1, 0), corner(0, ch - 1), corner(cw - 1, ch - 1)];
      const bg = [0, 1, 2].map((c) => {
        const sorted = samples.map((s) => s[c]).sort((a, b) => a - b);
        return (sorted[1] + sorted[2]) / 2;
      });
      let minX = cw;
      let minY = ch;
      let maxX = 0;
      let maxY = 0;
      let found = 0;
      for (let y = 0; y < ch; y += 1) {
        for (let x = 0; x < cw; x += 1) {
          const i = (y * cw + x) * 4;
          const diff =
            Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]);
          if (diff > 42) {
            found += 1;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (found < cw * ch * 0.12) return full;
      const bw = (maxX - minX + 1) / cw;
      const bh = (maxY - minY + 1) / ch;
      if (bw < 0.3 || bh < 0.3 || bw * bh > 0.96) return full;
      const padX = Math.round((maxX - minX + 1) * 0.015);
      const padY = Math.round((maxY - minY + 1) * 0.015);
      const sx = Math.max(0, minX - padX) / scale;
      const sy = Math.max(0, minY - padY) / scale;
      const sw = Math.min(img.naturalWidth, (maxX + 1 + padX) / scale) - sx;
      const sh = Math.min(img.naturalHeight, (maxY + 1 + padY) / scale) - sy;
      if (sw < 64 || sh < 64) return full;
      return { x: Math.round(sx), y: Math.round(sy), w: Math.round(sw), h: Math.round(sh) };
    } catch {
      return full;
    }
  };

  const optimizeScanImage = (
    file: File,
    mode: "fast" | "balanced" | "accurate" = scanMode,
    sheetType: "local" | "online" = "local"
  ): Promise<string> =>
    new Promise((resolve) => {
      const maxSide = mode === "fast" ? 2200 : MAX_SCAN_IMAGE_SIDE;
      const minWidth = mode === "fast" ? 1280 : MIN_SCAN_IMAGE_WIDTH;
      const initialQuality = mode === "fast" ? 0.78 : 0.85;
      const fallbackToOriginal = () => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(file);
      };

      if (!file.type.startsWith("image/")) {
        fallbackToOriginal();
        return;
      }

      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const crop = detectSheetCrop(img);
        const w = crop.w;
        const h = crop.h;
        const sourceGeometry =
          sheetType === "local" ? estimateRowGeometry(img, crop.x, crop.y, crop.w, crop.h) : { expectedRows: 0, rowPitchPx: 0 };
        const longestSide = Math.max(w, h);
        const needsResize = longestSide > maxSide;
        const needsReencode = needsResize || file.size > (mode === "fast" ? 900_000 : 1_500_000);
        // Local sheets are printed Burmese tables: always trim + enhance them so a
        // blurry phone photo has the best chance before OCR.
        const shouldEnhance = sheetType === "local";
        if (!needsReencode && !shouldEnhance) {
          URL.revokeObjectURL(objectUrl);
          fallbackToOriginal();
          return;
        }
        let scale = needsResize ? maxSide / longestSide : 1;
        // Small local sheets used to be left at their tiny native size because
        // this cap never upscaled. Allow upscaling so narrow columns become
        // readable, and boost further when the estimated row height is small.
        if (w * scale < minWidth) {
          scale = Math.min(sheetType === "local" ? 3 : 1, minWidth / w);
        }
        if (sheetType === "local" && sourceGeometry.rowPitchPx > 0 && sourceGeometry.rowPitchPx < 26) {
          scale = Math.max(scale, Math.min(2.5, 26 / sourceGeometry.rowPitchPx));
        }
        // Keep the longest side capped at MAX_SCAN_CANVAS_SIDE for mobile uploads.
        if (longestSide * scale > MAX_SCAN_CANVAS_SIDE) {
          scale = MAX_SCAN_CANVAS_SIDE / longestSide;
        }
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          fallbackToOriginal();
          return;
        }
        ctx.imageSmoothingQuality = "high";
        ctx.filter =
          sheetType === "local"
            ? mode === "fast"
              ? "contrast(1.14) brightness(1.02) saturate(0.9)"
              : "contrast(1.22) brightness(1.03) saturate(0.85)"
            : mode === "fast"
            ? "contrast(1.08) brightness(1.01)"
            : "contrast(1.12) saturate(0.9) brightness(1.02)";
        ctx.drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, canvas.width, canvas.height);
        ctx.filter = "none";
        const finalGeometry =
          sheetType === "local"
            ? estimateRowGeometry(canvas, 0, 0, canvas.width, canvas.height)
            : { expectedRows: 0, rowPitchPx: 0 };
        const geometryIssues: string[] = [];
        if (sheetType === "local") {
          if (sourceGeometry.rowPitchPx > 0 && sourceGeometry.rowPitchPx < 14) geometryIssues.push("tiny-rows");
          else if (finalGeometry.rowPitchPx > 0 && finalGeometry.rowPitchPx < 20) geometryIssues.push("small-text");
          if (Math.min(w, h) < 600 || w < 800) geometryIssues.push("low-res");
        }
        const imageHints: ScanImageHints = {
          expectedRows: sourceGeometry.expectedRows || finalGeometry.expectedRows,
          rowPitchPx: finalGeometry.rowPitchPx || sourceGeometry.rowPitchPx,
          sourceRowPitchPx: sourceGeometry.rowPitchPx,
          issues: geometryIssues,
          upscaled: scale > 1.05,
        };
        if (sheetType === "local") {
          try {
            sharpenCanvas(canvas);
          } catch {}
        }
        URL.revokeObjectURL(objectUrl);
        // toDataURL encodes synchronously on the main thread (100–200ms of
        // frozen UI for a 3072px sheet). toBlob encodes off-thread, and the
        // FileReader turns the blob into the data URL the API expects.
        void (async () => {
          try {
            const encode = (quality: number) =>
              new Promise<string>((res, rej) => {
                canvas.toBlob(
                  (blob) => {
                    if (!blob) {
                      rej(new Error("Image encoding failed"));
                      return;
                    }
                    const reader = new FileReader();
                    reader.onloadend = () => res(String(reader.result || ""));
                    reader.onerror = () => rej(reader.error || new Error("Image read failed"));
                    reader.readAsDataURL(blob);
                  },
                  "image/jpeg",
                  quality
                );
              });

            let dataUrl = await encode(initialQuality);
            for (const q of [0.72, 0.62]) {
              if (dataUrl.length <= MAX_SCAN_IMAGE_BYTES) break;
              dataUrl = await encode(q);
            }
            if (!dataUrl) throw new Error("Empty image");
            rememberScanHints(dataUrl, imageHints);
            resolve(dataUrl);
          } catch {
            fallbackToOriginal();
          }
        })();
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        fallbackToOriginal();
      };
      img.src = objectUrl;
    });

  const applyScanImages = async (files: File[], type: "local" | "online") => {
    const imageFiles = files.filter((f) => f.type.startsWith("image/"));
    if (imageFiles.length === 0) return;
    const dataUrls = (
      await Promise.all(
        imageFiles.slice(0, MAX_BATCH_IMAGES).map((f) => optimizeScanImage(f, scanMode, type))
      )
    ).filter(Boolean);
    if (dataUrls.length === 0) return;
    if (type === "local") {
      try {
        const reports = await Promise.all(dataUrls.map((url) => analyzeScanImageQuality(url)));
        const merged = new Set<string>();
        for (const report of reports) for (const issue of report.issues) merged.add(issue);
        for (const url of dataUrls) {
          const hints = getScanHints(url);
          if (hints) for (const issue of hints.issues) merged.add(issue);
        }
        scanQualityIssuesRef.current = Array.from(merged);
        setScanQualityIssues(Array.from(merged));
      } catch {
        scanQualityIssuesRef.current = [];
        setScanQualityIssues([]);
      }
    }
    let clipped = imageFiles.length > MAX_BATCH_IMAGES;
    if (type === "local") {
      setLocalImages((prev) => {
        const next = [...prev, ...dataUrls];
        if (next.length > MAX_BATCH_IMAGES) clipped = true;
        return next.slice(0, MAX_BATCH_IMAGES);
      });
    } else {
      setOnlineImages((prev) => {
        const next = [...prev, ...dataUrls];
        if (next.length > MAX_BATCH_IMAGES) clipped = true;
        return next.slice(0, MAX_BATCH_IMAGES);
      });
    }
    if (clipped) {
      setToastMsg(
        language === "mm"
          ? `တစ်ကြိမ်လျှင် အများဆုံး ${MAX_BATCH_IMAGES} ပုံအထိသာ တင်နိုင်ပါသည်။`
          : `Maximum ${MAX_BATCH_IMAGES} images per sheet.`
      );
      window.setTimeout(() => setToastMsg(null), 2600);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>, type: "local" | "online") => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    void applyScanImages(files, type);
    e.target.value = "";
  };

  const handleImagePaste = (e: React.ClipboardEvent, type: "local" | "online") => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const pastedFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith("image/")) {
        const file = items[i].getAsFile();
        if (file) pastedFiles.push(file);
      }
    }
    if (pastedFiles.length > 0) {
      e.preventDefault();
      void applyScanImages(pastedFiles, type);
    }
  };

  const handleImageDrop = (e: React.DragEvent, type: "local" | "online") => {
    e.preventDefault();
    e.stopPropagation();
    setDragTarget(null);
    const files = Array.from(e.dataTransfer?.files || []).filter((file) =>
      file.type.startsWith("image/")
    );
    if (files.length === 0) return;
    void applyScanImages(files, type);
  };

  const handleClipboardPasteClick = async (type: "local" | "online") => {
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.read !== "function") {
        setToastMsg(
          language === "mm"
            ? "Ctrl+V (သို့) ပုံဖိုင်ရွေးချယ်တင်ပေးပါ။"
            : "Use Ctrl+V or select an image file."
        );
        window.setTimeout(() => setToastMsg(null), 2600);
        return;
      }
      const items = await navigator.clipboard.read();
      const files: File[] = [];
      for (const item of items) {
        const imageType = item.types.find((mime) => mime.startsWith("image/"));
        if (!imageType) continue;
        const blob = await item.getType(imageType);
        const ext = imageType.split("/")[1]?.replace(/[^a-z0-9]/gi, "") || "png";
        files.push(new File([blob], `clipboard-${Date.now()}.${ext}`, { type: imageType }));
      }
      if (files.length === 0) {
        setToastMsg(
          language === "mm"
            ? "Clipboard ထဲမှာ ပုံမရှိသေးပါ။"
            : "No image found in clipboard."
        );
        window.setTimeout(() => setToastMsg(null), 2400);
        return;
      }
      void applyScanImages(files, type);
    } catch {
      setToastMsg(
        language === "mm"
          ? "Clipboard ခွင့်ပြုချက်မရပါ။ Ctrl+V ကိုသုံးပါ။"
          : "Clipboard blocked. Try Ctrl+V instead."
      );
      window.setTimeout(() => setToastMsg(null), 2800);
    }
  };

  const downscaleDataUrlForMode = (
    dataUrl: string | null,
    mode: "fast" | "balanced" | "accurate",
    sheetType: "local" | "online" = "local"
  ): Promise<string | null> => {
    if (!dataUrl || !/^data:image\/[a-z0-9.+-]+;base64,/i.test(dataUrl)) {
      return Promise.resolve(dataUrl);
    }
    const maxSide = mode === "fast" ? 2000 : mode === "accurate" ? 3200 : 2560;
    const minWidth = mode === "fast" ? 1280 : mode === "accurate" ? 1600 : 1500;
    const quality = mode === "fast" ? 0.76 : mode === "balanced" ? 0.82 : 0.92;
    const targetBytes = mode === "fast" ? 750_000 : mode === "balanced" ? 1_600_000 : 3_000_000;

    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        const longestSide = Math.max(w, h);
        const needsResize = longestSide > maxSide;
        // Balanced and Accurate send the untouched original image bytes when they
        // already fit under the upload cap — avoiding double JPEG loss and harsh
        // contrast halos (matching direct Gemini Web uploads).
        const shouldEnhance = sheetType === "local" && mode === "fast";
        // For accurate mode, upscale small/medium screenshots so tiny odds digits are readable.
        const wantsUpscale =
          mode === "accurate" && sheetType === "local" && longestSide > 0 && longestSide < 2400;
        if (!needsResize && !shouldEnhance && !wantsUpscale && dataUrl.length <= targetBytes) {
          resolve(dataUrl);
          return;
        }
        let scale = needsResize ? maxSide / longestSide : 1;
        if (wantsUpscale) {
          const upscale = Math.min(2, 2600 / Math.max(1, longestSide));
          scale = Math.max(scale, upscale);
        }
        if (w * scale < minWidth) {
          scale = Math.min(1, minWidth / w);
        }
        if (longestSide * scale > MAX_SCAN_CANVAS_SIDE) {
          scale = MAX_SCAN_CANVAS_SIDE / longestSide;
        }
        const sourceIsPng = /^data:image\/png;base64,/i.test(dataUrl);
        const preferPng = sheetType === "local" && mode === "accurate" && sourceIsPng;
        const renderAndEncode = (drawScale: number, q: number, fmt: "image/jpeg" | "image/png" = "image/jpeg") =>
          new Promise<string>((res, rej) => {
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(w * drawScale));
            canvas.height = Math.max(1, Math.round(h * drawScale));
            const ctx = canvas.getContext("2d");
            if (!ctx) {
              rej(new Error("Canvas unavailable"));
              return;
            }
            ctx.imageSmoothingQuality = "high";
            if ("filter" in ctx) {
              // Gentle contrast tweak preserves faint strikethrough lines, +/-/= signs,
              // and Burmese vowel diacritics without amplifying JPEG compression noise.
              if (sheetType === "local") {
                ctx.filter =
                  mode === "accurate"
                    ? "contrast(1.06) brightness(1.01)"
                    : mode === "balanced"
                      ? "contrast(1.05)"
                      : "contrast(1.08)";
              } else {
                ctx.filter = "contrast(1.04)";
              }
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            canvas.toBlob(
              (blob) => {
                if (!blob) {
                  rej(new Error("Image encoding failed"));
                  return;
                }
                const reader = new FileReader();
                reader.onloadend = () => res(String(reader.result || ""));
                reader.onerror = () => rej(reader.error || new Error("Image read failed"));
                reader.readAsDataURL(blob);
              },
              fmt,
              fmt === "image/jpeg" ? q : undefined
            );
          });

        void (async () => {
          try {
            let best = "";
            if (preferPng) {
              const png = await renderAndEncode(scale, quality, "image/png");
              if (png && png.length <= MAX_SCAN_IMAGE_BYTES) {
                best = png;
              }
            }
            if (!best) {
              best = await renderAndEncode(scale, quality, "image/jpeg");
              for (const q of [0.82, 0.72, 0.62, 0.52]) {
                if (best.length <= MAX_SCAN_IMAGE_BYTES) break;
                const next = await renderAndEncode(scale, q, "image/jpeg");
                if (next && next.length < best.length) best = next;
              }
            }
            // If a dense tall screenshot is still over the safe upload cap,
            // shrink dimensions once more rather than sending an oversized raw file.
            if (best.length > MAX_SCAN_IMAGE_BYTES) {
              const shrunk = await renderAndEncode(scale * 0.82, 0.62, "image/jpeg");
              if (shrunk && shrunk.length < best.length) best = shrunk;
            }
            const fitsCap = best && best.length <= MAX_SCAN_IMAGE_BYTES;
            resolve(
              best && (fitsCap ? shouldEnhance || wantsUpscale || best.length < dataUrl.length : best.length < dataUrl.length)
                ? best
                : dataUrl
            );
          } catch {
            resolve(dataUrl);
          }
        })();
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  };

  const encodeCanvasJpeg = (canvas: HTMLCanvasElement, quality: number): Promise<string> =>
    new Promise((resolve) => {
      try {
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve("");
              return;
            }
            const reader = new FileReader();
            reader.onloadend = () => resolve(String(reader.result || ""));
            reader.onerror = () => resolve("");
            reader.readAsDataURL(blob);
          },
          "image/jpeg",
          quality
        );
      } catch {
        resolve("");
      }
    });

  /**
   * Dense tall local sheets are split into overlapping horizontal strips so
   * each API call only has to read ~30 rows, which sharpens tiny rows. Overlap
   * rows are deduplicated later by mergeScannedBatches.
   */
  const buildLocalScanTiles = async (
    dataUrl: string,
    hints: ScanImageHints | null,
    mode: "fast" | "balanced" | "accurate"
  ): Promise<string[]> => {
    if (!hints || !hints.expectedRows) return [dataUrl];
    const dense = hints.expectedRows >= 34;
    const veryDense = hints.expectedRows >= 65;
    const tiny = hints.sourceRowPitchPx > 0 && hints.sourceRowPitchPx < 15;
    const lowQuality = hints.issues.length > 0;
    if (!dense) return [dataUrl];
    if (mode === "fast" && !lowQuality) return [dataUrl];
    // Accurate mode only tiles when rows are genuinely tiny, ultra-dense, or
    // low-quality; crisp ~30-55 row sheets scan far faster and more accurately
    // as a single whole image.
    if (!tiny && !veryDense && !lowQuality) return [dataUrl];
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = dataUrl;
    });
    if (!img) return [dataUrl];
    const maxTiles = hints.expectedRows >= 80 ? 3 : 2;
    const tileCount = Math.max(2, Math.min(maxTiles, Math.ceil(hints.expectedRows / 36)));
    const totalHeight = img.naturalHeight;
    if (totalHeight < tileCount * 260) return [dataUrl];
    const overlapPx = Math.max(28, Math.round((hints.rowPitchPx || 26) * 2));
    const tiles: string[] = [];
    for (let i = 0; i < tileCount; i += 1) {
      const rawStart = Math.round((totalHeight * i) / tileCount);
      const rawEnd = Math.round((totalHeight * (i + 1)) / tileCount);
      const y0 = Math.max(0, rawStart - (i > 0 ? overlapPx : 0));
      const y1 = Math.min(totalHeight, rawEnd + (i < tileCount - 1 ? overlapPx : 0));
      const tileH = y1 - y0;
      const scale = Math.min(1, MAX_SCAN_IMAGE_SIDE / Math.max(img.naturalWidth, tileH));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(tileH * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return [dataUrl];
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, y0, img.naturalWidth, tileH, 0, 0, canvas.width, canvas.height);
      let url = await encodeCanvasJpeg(canvas, 0.86);
      if (!url) return [dataUrl];
      if (url.length > MAX_SCAN_IMAGE_BYTES) {
        url = await encodeCanvasJpeg(canvas, 0.7);
      }
      if (!url) return [dataUrl];
      rememberScanHints(url, {
        expectedRows: Math.max(1, Math.round((hints.expectedRows * tileH) / totalHeight)),
        rowPitchPx: hints.rowPitchPx,
        sourceRowPitchPx: hints.sourceRowPitchPx,
        issues: hints.issues,
        upscaled: hints.upscaled,
        tiled: true,
        tileCount,
      });
      tiles.push(url);
    }
    return tiles.length >= 2 ? tiles : [dataUrl];
  };

  /** Closed vocabulary for the scanner: Local registry (555mix-enriched) + 555mix catalog/today's clubs, including all aliases. */
  const buildScanVocabulary = (): Array<{
    league: string;
    name: string;
    engName: string;
    aliases?: string[];
    leagueAliases?: string[];
    source: "local" | "mix555";
  }> => {
    const out: Array<{
      league: string;
      name: string;
      engName: string;
      aliases?: string[];
      leagueAliases?: string[];
      source: "local" | "mix555";
    }> = [];
    const seen = new Set<string>();
    const push = (
      league: string,
      name: string,
      engName: string,
      source: "local" | "mix555",
      aliases?: string[],
      leagueAliases?: string[]
    ) => {
      if (!name || out.length >= 2400) return;
      const key = `${source}::${teamKey(league)}::${teamKey(name)}`;
      if (seen.has(key)) return;
      seen.add(key);
      const cleanAliases = (aliases ?? []).filter(Boolean).slice(0, 16);
      const cleanLgAliases = (leagueAliases ?? []).filter(Boolean).slice(0, 10);
      out.push({
        league,
        name,
        engName,
        ...(cleanAliases.length ? { aliases: cleanAliases } : {}),
        ...(cleanLgAliases.length ? { leagueAliases: cleanLgAliases } : {}),
        source,
      });
    };
    for (const lg of leagueTeamsRef.current) {
      for (const t of lg.teams) {
        const eng =
          t.aliases.find((a) => /[a-z]/i.test(a) && !/[\u1000-\u109F]/.test(a)) ?? "";
        push(lg.league, t.name, eng, "local", t.aliases, lg.leagueAliases);
      }
    }
    for (const lg of mix555CatalogLeaguesRef.current ?? []) {
      const league = lg.league || lg.engName || "";
      const lgAliases = [lg.engName, ...(lg.aliases ?? [])].filter(Boolean);
      for (const t of lg.teams ?? []) {
        const custom =
          mix555AliasesRef.current[mix555TeamAliasKey(lg.league, t.name, t.engName)] ??
          mix555AliasesRef.current[mix555TeamAliasKey(lg.engName || lg.league, t.name, t.engName)] ??
          [];
        const teamAliases = [t.engName, ...(t.aliases ?? []), ...custom].filter(Boolean);
        push(league, t.name || "", t.engName || "", "mix555", teamAliases, lgAliases);
      }
    }
    for (const row of mix555ScannedRef.current ?? []) {
      const lg = row.league || row.leagueEn || "";
      const lgAliases = row.leagueEn ? [row.leagueEn] : [];
      push(lg, row.homeTeam || "", row.homeTeamEn || "", "mix555", row.homeTeamEn ? [row.homeTeamEn] : [], lgAliases);
      push(lg, row.awayTeam || "", row.awayTeamEn || "", "mix555", row.awayTeamEn ? [row.awayTeamEn] : [], lgAliases);
    }
    return out;
  };

  const executeScan = async (image: string | null, text: string, type: "local" | "online") => {
    const imageHints = getScanHints(image);
    const mergedQualityIssues = Array.from(
      new Set([...(imageHints?.issues ?? []), ...scanQualityIssuesRef.current])
    );
    const qualityHints =
      type === "local" && (imageHints || mergedQualityIssues.length > 0)
        ? {
            expectedRows: imageHints?.expectedRows || undefined,
            rowPitchPx: imageHints ? Math.round(imageHints.rowPitchPx) : undefined,
            issues: mergedQualityIssues,
            upscaled: imageHints?.upscaled === true,
            tiled: imageHints?.tiled === true,
            tileCount: imageHints?.tileCount,
          }
        : undefined;
    const sendScanRequest = async (preparedImage: string | null, effectiveMode: "fast" | "balanced" | "accurate") => {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 62_000);
      try {
        return await apiFetch("/api/scan-sheet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            image: preparedImage,
            text,
            type,
            customApiKey: apiProvider === "openrouter" ? "" : geminiApiKey,
            apiProvider,
            ...(apiProvider === "openrouter"
              ? { openRouterEntries: serializeOpenRouterConnections(openRouterConnections) }
              : {}),
            scanMode: effectiveMode,
            ...(type === "local" ? { localScanEngine } : {}),
            vocabulary: buildScanVocabulary(),
            ...(qualityHints ? { qualityHints } : {}),
            teamOverrides: teamOverridesRef.current.slice(0, 500).map((ov) => ({
              action: ov.action,
              league: ov.league,
              teamName: ov.teamName,
              originalName: ov.originalName,
              aliases: ov.aliases,
              updatedAtMs: ov.updatedAtMs ?? 0,
            })),
          }),
          signal: controller.signal,
        });
      } finally {
        window.clearTimeout(timeout);
      }
    };

    const isFetchDrop = (err: any) =>
      err?.name !== "AbortError" &&
      /failed to fetch|networkerror|load failed|network request failed/i.test(String(err?.message || err));

    const preparedImage = await downscaleDataUrlForMode(image, scanMode, type);
    let response: Response;
    try {
      response = await sendScanRequest(preparedImage, scanMode);
    } catch (err: any) {
      const shouldRetry =
        Boolean(image) && (isFetchDrop(err) || (err?.name === "AbortError" && scanMode !== "fast"));
      if (shouldRetry) {
        // Retry without silently collapsing Balanced/Accurate down to Fast lite-model:
        // Accurate steps down to Balanced; Balanced retries with Balanced sizing.
        const fallbackMode: "fast" | "balanced" = scanMode === "fast" ? "fast" : "balanced";
        try {
          const retryImage = await downscaleDataUrlForMode(image, fallbackMode, type);
          response = await sendScanRequest(retryImage, fallbackMode);
          if (scanMode === "accurate" && fallbackMode === "balanced") {
            flashToast(
              language === "mm"
                ? "Accurate အချိန်ကျော်လို့ Balanced mode နဲ့ အလိုအလျောက် ပြန်ဖတ်ပေးပြီးပါပြီ။"
                : "Accurate timed out; retried automatically in Balanced mode.",
              4200
            );
          }
        } catch (retryErr: any) {
          if (retryErr?.name === "AbortError") {
            throw new Error(
              language === "mm"
                ? "Scan ဖတ်ချိန် ကျော်သွားပါသည် — Fast သို့မဟုတ် Balanced mode ဖြင့် ထပ်စမ်းကြည့်ပါ။"
                : "Scan timed out — try Fast or Balanced mode."
            );
          }
          if (isFetchDrop(retryErr)) {
            throw new Error(
              language === "mm"
                ? "Server သို့ ချိတ်ဆက်မှု ပြတ်တောက်သွားပါသည် (ပုံဆိုဒ်ကြီးခြင်း သို့မဟုတ် လိုင်း/Server အချိန်ကြာခြင်းကြောင့်) — Fast သို့မဟုတ် Balanced mode ဖြင့် ထပ်စမ်းပါ။"
                : "Connection to server dropped (payload too large or slow response) — try Fast or Balanced mode."
            );
          }
          throw retryErr;
        }
      } else if (err?.name === "AbortError") {
        throw new Error(
          language === "mm"
            ? "Scan ဖတ်ချိန် ကျော်သွားပါသည် — Fast သို့မဟုတ် Balanced mode ဖြင့် ထပ်စမ်းကြည့်ပါ။"
            : "Scan timed out — try Fast or Balanced mode."
        );
      } else if (isFetchDrop(err)) {
        throw new Error(
          language === "mm"
            ? "Server သို့ ချိတ်ဆက်မှု ပြတ်တောက်သွားပါသည် — အင်တာနက်လိုင်းကို စစ်ပြီး ထပ်စမ်းကြည့်ပါ။"
            : "Connection to server dropped — check your connection and retry."
        );
      } else {
        throw err;
      }
    }
    const { data, raw } = await readJson(response);
    if (!data) throw new Error(describeBadResponse(response, raw));
    if (!response.ok) throw new Error(data.error || `Failed to scan ${type} sheet`);
    if (data.scanDebug) {
      console.info(`[scan ${type}] rows=${data.scanDebug.rows} G↑=${data.scanDebug.goalUpFilled} G↓=${data.scanDebug.goalDownFilled}`);
      if (data.scanDebug.nameCheckRan) {
        console.info(
          `[scan ${type}] name check: ${data.scanDebug.nameCheckAgree} agree, ${data.scanDebug.nameCheckDiffer} differ`
        );
      }
      if (type === "local" && data.scanDebug.rows > 0 && data.scanDebug.goalDownFilled === 0) {
        console.warn(`[scan ${type}] the model returned no G ↓ values at all — check the sheet or retry the scan.`);
      }
    }
    // For Local Anchored scans, avoid fuzzy/short-code auto-substitution before
    // `enrichLocalScanWithMix555` checks Team Names > Local Scan, today's
    // 555mix live fixtures, and the 555mix API catalog.
    const normalizedRows = normalizeRows(data.scannedMatches);
    return type === "local" && localScanEngine === "anchored"
      ? applyStrictSavedTeamNames(normalizedRows)
      : applySavedTeamNames(normalizedRows);
  };

  const executeBatchScan = async (
    images: string[],
    text: string,
    type: "local" | "online",
    onProgress?: (current: number, total: number) => void
  ): Promise<ScannedMatch[]> => {
    if (images.length <= 1) {
      if (images.length === 1) onProgress?.(1, 1);
      const single = await executeScan(images[0] ?? null, text, type);
      return mergeScannedBatches([single]);
    }
    const batches: ScannedMatch[][] = [];
    for (let i = 0; i < images.length; i++) {
      onProgress?.(i + 1, images.length);
      const batchRows = await executeScan(images[i], i === 0 ? text : "", type);
      batches.push(batchRows);
    }
    const merged = mergeScannedBatches(batches);
    return type === "local" && localScanEngine === "anchored"
      ? applyStrictSavedTeamNames(merged)
      : applySavedTeamNames(merged);
  };

  const handleScanLocal = async () => {
    if (localImages.length === 0) {
      setError(
        language === "mm"
          ? "ကျေးဇူးပြု၍ Local ကြေးစာရွက် ပုံထည့်သွင်းပါ။"
          : "Please upload a Local odds sheet image."
      );
      return;
    }
    setLoadingLocal(true);
    setLocalBatchStatus(localImages.length > 1 ? { current: 1, total: localImages.length } : null);
    setError(null);
    try {
      // Very dense sheets are split into overlapping strips so each request
      // reads fewer rows at full resolution (upscaled earlier in optimize).
      let scanInputs = localImages;
      if (localImages.length === 1) {
        const baseHints = getScanHints(localImages[0]);
        const mergedHints = baseHints
          ? {
              ...baseHints,
              issues: Array.from(new Set([...baseHints.issues, ...scanQualityIssuesRef.current])),
            }
          : null;
        scanInputs = await buildLocalScanTiles(localImages[0], mergedHints, scanMode);
        if (scanInputs.length > 1) setLocalBatchStatus({ current: 1, total: scanInputs.length });
      }
      // Ensure today's 555mix Odds Sheet is fresh in parallel with OCR so
      // cross-checking runs immediately without adding wait time or failing
      // if 555mix is unreachable.
      const mix555Stale =
        mix555ScannedRef.current.length === 0 ||
        !mix555UpdatedAt ||
        Date.now() - mix555UpdatedAt > 30 * 60_000;
      const mix555EnsurePromise = mix555Stale
        ? Promise.race([
            pullMix555().catch(() => {}),
            new Promise<void>((resolve) => window.setTimeout(resolve, 6_000)),
          ])
        : Promise.resolve();
      const [matches] = await Promise.all([
        executeBatchScan(scanInputs, "", "local", (current, total) => {
          if (total > 1) setLocalBatchStatus({ current, total });
        }),
        mix555EnsurePromise,
      ]);
      const enriched = enrichLocalScanWithMix555({
        rows: matches,
        mix555Rows: [...mix555ScannedRef.current, ...mix555ArchiveRowsRef.current],
        mix555Catalog: mix555CatalogLeaguesRef.current,
        localRegistry: { schemaVersion: 1, updatedAt: "", leagues: leagueTeamsRef.current },
        userOverrides: teamOverridesRef.current,
      });
      // Compare with the sheet that was on screen before this scan so changed
      // prices keep the old struck-through value and the new red one.
      const comparedLocal = applyBaselineToScan(localScanned, enriched.rows);
      if (comparedLocal.length === 0) {
        setError(
          language === "mm"
            ? "Scan ရလဒ် မတွေ့ပါ — ပုံကို ပိုကြည်လင်အောင် ပြန်စစ်ပြီး ထပ် Scan လုပ်ပါ။"
            : "No rows were detected. Try a clearer image and scan again."
        );
        return;
      }
      // Draft gate: do NOT commit to Local Odds Sheet until Arzin confirms.
      const mix555Options: LocalScanMix555Option[] = (mix555ScannedRef.current ?? [])
        .map((row, idx) => {
          const rawLeague = row.league || row.leagueEn || "";
          const localLeague =
            findMatchingLeague(rawLeague, leagueTeamsRef.current)?.league || rawLeague;
          return {
            id: String(idx),
            league: localLeague,
            leagueEn: row.leagueEn || rawLeague,
            time: row.time || "",
            homeTeam: row.homeTeam || "",
            homeTeamEn: row.homeTeamEn || "",
            awayTeam: row.awayTeam || "",
            awayTeamEn: row.awayTeamEn || "",
          };
        })
        .filter((o) => o.homeTeam && o.awayTeam);
      setLocalScanDraftRows(comparedLocal);
      setLocalScanDraftStats(enriched.stats);
      setLocalScanRowChecks(enriched.rowChecks ?? []);
      setLocalScanMix555Options(mix555Options);
      setLocalScanReviewItems(enriched.suggestions);
      setLocalScanReviewAutoPairs(enriched.stats.autoLinkedPairs);
      setLocalScanReviewOpen(true);
      setScanSubTab("local");
      setRefImageIdx(0);
      setActiveTab("scan");
    } catch (err: any) {
      setError(err.message || "Local Scan error");
    } finally {
      setLoadingLocal(false);
      setLocalBatchStatus(null);
    }
  };

  const handleApproveLocalScanReview = async (
    selectedItems: LocalMix555ReviewItem[],
    rowFixes: LocalScanRowFix[] = [],
    excludedRowIndices: number[] = []
  ) => {
    const draft = localScanDraftRows;
    if (!draft) {
      setLocalScanReviewOpen(false);
      setLocalScanReviewItems([]);
      return;
    }

    // Apply selected alias/name corrections to the draft, then any explicit
    // 555mix picks / adopted odds chosen in the verification tab.
    let updated: ScannedMatch[] = selectedItems.length > 0
      ? applyApprovedLocalMix555Matches(draft, selectedItems)
      : draft;
    if (rowFixes.length > 0) {
      const patched = updated.map((r) => ({ ...r }));
      for (const fix of rowFixes) {
        const target = patched[fix.rowIndex];
        if (!target) continue;
        if (fix.league !== undefined) target.league = fix.league;
        if (fix.leagueEn !== undefined) target.leagueEn = fix.leagueEn;
        if (fix.homeTeam !== undefined) target.homeTeam = fix.homeTeam;
        if (fix.homeTeamEn !== undefined) target.homeTeamEn = fix.homeTeamEn;
        if (fix.awayTeam !== undefined) target.awayTeam = fix.awayTeam;
        if (fix.awayTeamEn !== undefined) target.awayTeamEn = fix.awayTeamEn;
        if (fix.homeTeam !== undefined || fix.awayTeam !== undefined) {
          target.nameCheck = "ok";
          target.nameAltHome = "";
          target.nameAltAway = "";
          if (Array.isArray(target.scanIssues) && target.scanIssues.length > 0) {
            target.scanIssues = target.scanIssues.filter((issue) => {
              if (issue.code !== "wrong-league-team" && issue.code !== "unknown-league-team") return true;
              if (fix.homeTeam !== undefined && issue.field === "homeTeam") return false;
              if (fix.awayTeam !== undefined && issue.field === "awayTeam") return false;
              return true;
            });
          }
        }
        if (fix.handicap !== undefined) target.handicap = fix.handicap;
        if (fix.awayOdds !== undefined) target.awayOdds = fix.awayOdds;
        if (fix.goalLine !== undefined) target.goalLine = fix.goalLine;
        if (fix.goalDown !== undefined) target.goalDown = fix.goalDown;
        if (fix.prevHandicap !== undefined) target.prevHandicap = fix.prevHandicap;
        if (fix.prevAwayOdds !== undefined) target.prevAwayOdds = fix.prevAwayOdds;
        if (fix.prevGoalLine !== undefined) target.prevGoalLine = fix.prevGoalLine;
        if (fix.prevGoalDown !== undefined) target.prevGoalDown = fix.prevGoalDown;
      }
      updated = patched;
    }
    // Strictly exclude rows held back by the review gate (foreign-script,
    // wrong/unknown-league, duplicate, missing-team, no-match, or user-skipped).
    const skippedRows = excludedRowIndices.length;
    if (skippedRows > 0) {
      const excluded = new Set(excludedRowIndices);
      updated = updated.filter((_, idx) => !excluded.has(idx));
    }
    // Hard final safety gate: never save foreign-script text (e.g. Malayalam/
    // Thai/Khmer) into Local Odds Sheet even if a row bypassed review exclusion.
    const safeUpdated = updated.filter(
      (r) =>
        !hasForeignScript(r.league) &&
        !hasForeignScript(r.homeTeam) &&
        !hasForeignScript(r.awayTeam)
    );
    const foreignDropped = updated.length - safeUpdated.length;
    const revalidated = safeUpdated.map((r) => {
      const nextIssues = validateScannedRow(r, "local");
      const preservedLeagueIssues = (r.scanIssues ?? []).filter(
        (iss) => iss.code === "wrong-league-team" || iss.code === "unknown-league-team"
      );
      const mergedIssues = [...nextIssues];
      for (const li of preservedLeagueIssues) {
        if (!mergedIssues.some((iss) => iss.code === li.code && iss.field === li.field)) {
          mergedIssues.push(li);
        }
      }
      return mergedIssues.length > 0 ? { ...r, scanIssues: mergedIssues } : { ...r, scanIssues: undefined };
    });
    // Always deduplicate AFTER canonical 555mix names are applied so two OCR
    // variants resolving to the same fixture never appear twice in one league.
    updated = mergeScannedBatches([revalidated]);
    const compared = applyBaselineToScan(localScanned, updated);
    setLocalScanned(compared);
    safeSetLocalStorage("odds_local_scanned", JSON.stringify(compared));
    safeSetLocalStorage("odds_local_scanned_at", String(Date.now()));
    void foreignDropped;

    const closeDraft = (msg: string, ms = 4000) => {
      setLocalScanReviewOpen(false);
      setLocalScanReviewItems([]);
      setLocalScanDraftRows(null);
      setLocalScanDraftStats(null);
      setLocalScanRowChecks([]);
      setLocalScanMix555Options([]);
      flashToast(msg, ms);
    };

    // Rows where the user picked a different 555mix fixture also teach the
    // scanned spellings as aliases of the picked club (post-confirm learning).
    const syntheticItems: LocalMix555ReviewItem[] = [];
    for (const fix of rowFixes) {
      if (!fix.homeTeam && !fix.awayTeam) continue;
      const check = localScanRowChecks.find((c) => c.rowIndex === fix.rowIndex);
      if (!check) continue;
      const addSide = (
        side: "home" | "away",
        scannedName: string,
        canonicalTeam?: string,
        engName?: string
      ) => {
        if (!canonicalTeam || !scannedName) return;
        if (teamKey(canonicalTeam) === teamKey(scannedName)) return;
        // Never save garbage OCR (e.g. `စက်ဗင်အေ` for `အက်စတွန်ဗီလာ`) or a club
        // name belonging to another league as an alias of the picked club.
        const targetLeague = fix.league || check.scanned.league;
        const otherLeagueHit = findTeamInOtherLeague(
          { leagues: leagueTeamsRef.current },
          targetLeague,
          scannedName
        );
        if (otherLeagueHit) return;
        const sim = Math.max(
          myanmarSimilarity(scannedName, canonicalTeam),
          engName ? myanmarSimilarity(scannedName, engName) : 0
        );
        if (sim < 0.45) return;
        syntheticItems.push({
          id: `fix-${side}-${fix.rowIndex}`,
          rowIndices: [{ rowIndex: fix.rowIndex, side }],
          scannedName,
          scannedLeague: check.scanned.league,
          canonicalTeam,
          engName: engName ?? "",
          canonicalLeague: fix.league || check.scanned.league,
          leagueEn: fix.leagueEn ?? "",
          source: "mix555-pair",
          confidence: 1,
          leagueInLocal: true,
          selected: true,
        });
      };
      addSide("home", check.scanned.homeTeam, fix.homeTeam, fix.homeTeamEn);
      addSide("away", check.scanned.awayTeam, fix.awayTeam, fix.awayTeamEn);
    }
    const approvalItems = [...selectedItems, ...syntheticItems];

    const skippedNoteMm = skippedRows > 0 ? ` (ရွေးထားတဲ့ ${skippedRows} ပွဲ ချန်ထားသည်)` : "";
    const skippedNoteEn = skippedRows > 0 ? ` (${skippedRows} row${skippedRows === 1 ? "" : "s"} skipped)` : "";

    if (approvalItems.length === 0) {
      closeDraft(
        language === "mm"
          ? `Local Odds Sheet ထဲ ${compared.length} ပွဲ ထည့်ပြီးပါပြီ${skippedNoteMm}`
          : `Added ${compared.length} row${compared.length === 1 ? "" : "s"} to Local Odds Sheet${skippedNoteEn}`,
        3500
      );
      return;
    }

    if (!firebaseUid) {
      closeDraft(
        language === "mm"
          ? `Local ထဲ ${compared.length} ပွဲ ထည့်ပြီးပါပြီ${skippedNoteMm} (Alias ${approvalItems.length} ခုက ဒီစက်ထဲပဲ ပြောင်းထားသည် — Sign-in ဝင်ရင် သိမ်းမယ်)`
          : `Added ${compared.length} rows to Local${skippedNoteEn} (${approvalItems.length} alias fix${approvalItems.length === 1 ? "" : "es"} applied locally; sign in to save aliases)`,
        4500
      );
      return;
    }

    setLocalScanReviewSaving(true);
    try {
      // Group approved items by canonical (league, team) so multiple OCR
      // spellings of the same club merge into one override write.
      const grouped = new Map<
        string,
        {
          targetLeague: string;
          canonicalTeam: string;
          rawAliases: string[];
        }
      >();
      // Resolve the 555mix canonical spelling back to an existing Local team
      // (by name, English name, or one of its aliases) so approving an alias
      // never adds a duplicate club to the league. Unknown clubs still land
      // as new entries.
      const findExistingTeam = (canonicalTeam: string, engName: string, scannedName: string, canonicalLeague: string) => {
        const groups = leagueTeamsRef.current;
        const preferred = findMatchingLeague(canonicalLeague, groups);
        // Never leak alias approval into a different league when the row's league exists.
        const ordered = preferred ? [preferred] : groups;
        const exactKey = teamKey(canonicalTeam);
        for (const g of ordered) {
          const hit = g.teams.find((t) => teamKey(t.name) === exactKey);
          if (hit) return { league: g.league, team: hit };
        }
        const lookupKeys = [canonicalTeam, engName, scannedName]
          .map((s) => teamKey(s))
          .filter(Boolean);
        for (const key of lookupKeys) {
          for (const g of ordered) {
            const hit = g.teams.find(
              (t) => teamKey(t.name) === key || t.aliases.some((a) => teamKey(a) === key)
            );
            if (hit) return { league: g.league, team: hit };
          }
        }
        return null;
      };

      for (const item of approvalItems) {
        const rawCanonicalTeam = item.canonicalTeam.trim();
        const rawCanonicalLeague = item.canonicalLeague.trim();
        if (!rawCanonicalTeam || !rawCanonicalLeague) continue;
        const existingTeam = findExistingTeam(
          rawCanonicalTeam,
          item.engName.trim(),
          item.scannedName.trim(),
          rawCanonicalLeague
        );
        const canonicalTeam = existingTeam ? existingTeam.team.name : rawCanonicalTeam;
        const canonicalLeague = existingTeam ? existingTeam.league : rawCanonicalLeague;
        const targetLeague =
          findMatchingLeague(canonicalLeague, leagueTeamsRef.current)?.league || canonicalLeague;
        const groupKey = `${teamKey(targetLeague)}::${teamKey(canonicalTeam)}`;
        const existing = grouped.get(groupKey);
        const candidates = [item.scannedName, item.engName, ...(existingTeam ? [rawCanonicalTeam] : [])]
          .map((s) => s.trim())
          .filter(Boolean);
        if (existing) {
          existing.rawAliases.push(...candidates);
        } else {
          grouped.set(groupKey, {
            targetLeague,
            canonicalTeam,
            rawAliases: candidates,
          });
        }
      }

      const targets = Array.from(grouped.values());
      const currentOverrides = teamOverridesRef.current;
      const results = await Promise.allSettled(
        targets.map((entry) => {
          const lk = teamKey(entry.targetLeague);
          const tk = teamKey(entry.canonicalTeam);
          const existingOv = currentOverrides.find(
            (ov) =>
              ov.action === "upsert" &&
              teamKey(ov.league) === lk &&
              teamKey(ov.teamName) === tk
          );
          const mergedAliases = parseAliasesInput(
            [...(existingOv?.aliases ?? []), ...entry.rawAliases].filter(Boolean).join(", "),
            entry.canonicalTeam
          ).slice(0, 32);
          return saveTeamOverride(
            firebaseUid,
            {
              action: "upsert",
              league: entry.targetLeague,
              teamName: entry.canonicalTeam,
              originalName: existingOv?.originalName || "",
              aliases: mergedAliases,
            },
            existingOv?.id
          );
        })
      );

      const savedOverrides: TeamOverride[] = [];
      let failedCount = 0;
      results.forEach((outcome) => {
        if (outcome.status === "fulfilled") savedOverrides.push(outcome.value);
        else failedCount += 1;
      });

      if (savedOverrides.length > 0) {
        const savedIds = new Set(savedOverrides.map((ov) => ov.id));
        applyLocalOverride([
          ...teamOverridesRef.current.filter((item) => !savedIds.has(item.id)),
          ...savedOverrides,
        ]);
      }

      setLocalScanReviewOpen(false);
      setLocalScanReviewItems([]);
      setLocalScanDraftRows(null);
      setLocalScanDraftStats(null);
      setLocalScanRowChecks([]);
      setLocalScanMix555Options([]);

      if (failedCount > 0) {
        flashToast(
          language === "mm"
            ? `Local ထဲ ${compared.length} ပွဲ ထည့်ပြီး${skippedNoteMm}၊ Alias ${savedOverrides.length} ခု သိမ်းပြီး ${failedCount} ခု မအောင်မြင်ပါ`
            : `Added ${compared.length} rows${skippedNoteEn}; saved ${savedOverrides.length} alias${savedOverrides.length === 1 ? "" : "es"}, ${failedCount} failed`,
          4500
        );
      } else {
        flashToast(
          language === "mm"
            ? `Local ထဲ ${compared.length} ပွဲ ထည့်ပြီး${skippedNoteMm}၊ Alias ${savedOverrides.length} ခု သိမ်းပြီးပါပြီ`
            : `Added ${compared.length} rows${skippedNoteEn} and saved ${savedOverrides.length} alias${savedOverrides.length === 1 ? "" : "es"}`,
          4000
        );
      }
    } finally {
      setLocalScanReviewSaving(false);
    }
  };

  const handleScanOnline = async () => {
    if (onlineImages.length === 0) {
      setError(
        language === "mm"
          ? "ကျေးဇူးပြု၍ Online ကြေးစာရွက် ပုံထည့်သွင်းပါ။"
          : "Please upload an Online odds sheet image."
      );
      return;
    }
    setLoadingOnline(true);
    setOnlineBatchStatus(onlineImages.length > 1 ? { current: 1, total: onlineImages.length } : null);
    setError(null);
    try {
      const matches = await executeBatchScan(onlineImages, "", "online", (current, total) => {
        if (total > 1) setOnlineBatchStatus({ current, total });
      });
      const compared = applyBaselineToScan(onlineScanned, matches);
      setOnlineScanned(compared);
      safeSetLocalStorage("odds_online_scanned", JSON.stringify(compared));
      setScanSubTab("online");
      setRefImageIdx(0);
      setActiveTab("scan");
    } catch (err: any) {
      setError(err.message || "Online Scan error");
    } finally {
      setLoadingOnline(false);
      setOnlineBatchStatus(null);
    }
  };

  const handleScanBoth = async () => {
    if (localImages.length === 0 || onlineImages.length === 0) {
      setError(
        language === "mm"
          ? "Scan Both အတွက် Local နှင့် Online စာရွက်နှစ်ခုလုံး ပူးတွဲတင်ပေးရန် လိုအပ်ပါသည်။"
          : "Scan Both requires both Local and Online sheets."
      );
      return;
    }
    setLoadingBoth(true);
    setLocalBatchStatus(localImages.length > 1 ? { current: 1, total: localImages.length } : null);
    setOnlineBatchStatus(onlineImages.length > 1 ? { current: 1, total: onlineImages.length } : null);
    setError(null);
    try {
      let localMatches: ScannedMatch[];
      let onlineMatches: ScannedMatch[];
      if (scanMode === "accurate") {
        // In Accurate mode, scan sequentially so both heavy vision requests
        // do not hit the same API key simultaneously and trigger 429/timeouts.
        localMatches = await executeBatchScan(localImages, "", "local", (current, total) => {
          if (total > 1) setLocalBatchStatus({ current, total });
        });
        onlineMatches = await executeBatchScan(onlineImages, "", "online", (current, total) => {
          if (total > 1) setOnlineBatchStatus({ current, total });
        });
      } else {
        [localMatches, onlineMatches] = await Promise.all([
          executeBatchScan(localImages, "", "local", (current, total) => {
            if (total > 1) setLocalBatchStatus({ current, total });
          }),
          executeBatchScan(onlineImages, "", "online", (current, total) => {
            if (total > 1) setOnlineBatchStatus({ current, total });
          }),
        ]);
      }

      const comparedLocal = applyBaselineToScan(localScanned, localMatches);
      const comparedOnline = applyBaselineToScan(onlineScanned, onlineMatches);
      setLocalScanned(comparedLocal);
      setOnlineScanned(comparedOnline);
      safeSetLocalStorage("odds_local_scanned", JSON.stringify(comparedLocal));
      safeSetLocalStorage("odds_local_scanned_at", String(Date.now()));
      safeSetLocalStorage("odds_online_scanned", JSON.stringify(comparedOnline));

      setScanSubTab("local");
      setRefImageIdx(0);
      setActiveTab("scan");
    } catch (err: any) {
      setError(err.message || "Scan Both error");
    } finally {
      setLoadingBoth(false);
      setLocalBatchStatus(null);
      setOnlineBatchStatus(null);
    }
  };

  const handleCompareScanned = async (overrideTarget?: "online" | "mix555") => {
    if (localScanned.length === 0) {
      setError(
        language === "mm"
          ? "Local Scan ဒေတာ မရှိသေးပါ။ Local ကို အရင် Scan ဖတ်ပါ။"
          : "Please scan Local baseline first."
      );
      return;
    }
    const targetSource: "online" | "mix555" | null =
      overrideTarget === "online" && onlineScanned.length > 0
        ? "online"
        : overrideTarget === "mix555" && mix555Scanned.length > 0
        ? "mix555"
        : effectiveCompareTarget;
    if (!targetSource) {
      setError(
        language === "mm"
          ? "တိုက်စစ်ရန် 555mix သို့မဟုတ် Online ဒေတာ မရှိသေးပါ။ 555mix ဆွဲယူပါ (သို့) Online Scan ဖတ်ပါ။"
          : "Please pull 555mix or scan Online website odds before comparing."
      );
      return;
    }
    const rawTargetRows = targetSource === "mix555" ? mix555Scanned : onlineScanned;
    // Backend /api/compare-scanned enforces a 300-row cap per sheet. When a large
    // 555mix slate exceeds that cap, prioritize rows whose teams/leagues match
    // the Local sheet so every relevant fixture is included.
    const MAX_CLIENT_COMPARE_ROWS = 300;
    let targetRows = rawTargetRows;
    if (rawTargetRows.length > MAX_CLIENT_COMPARE_ROWS) {
      const localLeagueSet = new Set(
        localScanned.map((r) => normalizeTeamKey(r.league || "")).filter(Boolean)
      );
      const localTeamSet = new Set<string>();
      for (const r of localScanned) {
        const h = normalizeTeamKey(r.homeTeam || "");
        const a = normalizeTeamKey(r.awayTeam || "");
        if (h) localTeamSet.add(h);
        if (a) localTeamSet.add(a);
      }
      const scored = rawTargetRows.map((row, idx) => {
        const h = normalizeTeamKey(row.homeTeam || "");
        const a = normalizeTeamKey(row.awayTeam || "");
        const lg = normalizeTeamKey(row.league || "");
        const score =
          (h && localTeamSet.has(h) ? 4 : 0) +
          (a && localTeamSet.has(a) ? 4 : 0) +
          (lg && localLeagueSet.has(lg) ? 2 : 0);
        return { row, idx, score };
      });
      scored.sort((x, y) => y.score - x.score || x.idx - y.idx);
      targetRows = scored.slice(0, MAX_CLIENT_COMPARE_ROWS).map((s) => s.row);
    }
    const localRowsForCompare =
      localScanned.length > MAX_CLIENT_COMPARE_ROWS
        ? localScanned.slice(0, MAX_CLIENT_COMPARE_ROWS)
        : localScanned;

    setCompareLoading(true);
    setError(null);

    try {
      const response = await apiFetch("/api/compare-scanned", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          localScanned: localRowsForCompare,
          onlineScanned: targetRows,
          customApiKey: apiProvider === "openrouter" ? "" : geminiApiKey,
          apiProvider,
          ...(apiProvider === "openrouter"
            ? { openRouterEntries: serializeOpenRouterConnections(openRouterConnections) }
            : {}),
          language,
          teamOverrides: teamOverridesRef.current.slice(0, 500).map((ov) => ({
            action: ov.action,
            league: ov.league,
            teamName: ov.teamName,
            originalName: ov.originalName,
            aliases: ov.aliases,
            updatedAtMs: ov.updatedAtMs ?? 0,
          })),
          mix555CustomAliases: mix555AliasesRef.current,
        }),
      });

      const { data, raw } = await readJson(response);
      if (!data) throw new Error(describeBadResponse(response, raw));
      if (!response.ok) throw new Error(data.error || "Failed to compare");

      const labeledResult: ComparisonResult = {
        ...data,
        comparedSource: targetSource,
      };
      setResult(labeledResult);
      safeSetLocalStorage("odds_compare_result", JSON.stringify(labeledResult));
      setActiveTab("compare");

      const newHistoryItem: SavedHistoryItem = {
        id: Date.now().toString(),
        date: new Date().toLocaleString(),
        summary: labeledResult.summary || "တိုက်စစ်ပြီးစီးပါပြီ",
        count: labeledResult.matches?.length || 0,
        result: labeledResult,
        localScanned: [...localRowsForCompare],
        onlineScanned: [...targetRows],
      };
      const updatedHistory = [newHistoryItem, ...history.slice(0, 19)];
      setHistory(updatedHistory);
      safeSetLocalStorage("odds_saved_history_tables_v3", JSON.stringify(updatedHistory));
    } catch (err: any) {
      setError(err.message || "Comparison error");
    } finally {
      setCompareLoading(false);
    }
  };

  const handleMatchFieldChange = (
    subTab: ScanSubTab,
    index: number,
    field: keyof ScannedMatch,
    value: string
  ) => {
    const side = scanSide(subTab);
    const updated = [...side.list];
    if (!updated[index]) return;
    updated[index] = { ...updated[index], [field]: value };
    // A manual name edit settles the "read twice, differs" flag.
    if (field === "homeTeam" || field === "awayTeam") {
      updated[index].nameCheck = "ok";
      updated[index].nameAltHome = "";
      updated[index].nameAltAway = "";
    }
    side.saveSoon(updated);
  };

  /**
   * Renames a league section, carrying every row in it to the new spelling.
   *
   * A row must never be left behind under the old heading: the league is what
   * the live feed is compared against, so a section is renamed as a whole.
   */
  const handleLeagueRename = (subTab: ScanSubTab, from: string, to: string) => {
    const next = to.trim();
    const previous = from.trim();
    if (!next || next === previous) return;
    // A row without a league is grouped under a placeholder ("General League"),
    // so editing that heading must reach the empty rows themselves rather than a
    // group label that no row actually carries.
    const isPlaceholder =
      previous === "အထွေထွေလိဂ်" || previous === "General League";
    const side = scanSide(subTab);
    const updated = side.list.map((row) => {
      const league = (row.league ?? "").trim();
      const matches = isPlaceholder ? !league : league === previous;
      return matches ? { ...row, league: next } : row;
    });
    side.saveSoon(updated);
  };

  /**
   * Toggles which team carries the "↑". Clicking the already-active side turns
   * the arrow off so the user has full manual control over Home / Away / None.
   */
  const handlePickArrow = (index: number, onAway: boolean) => {
    const side = scanSide(scanSubTab);
    const updated = side.list.map((row, i) => {
      if (i !== index) return row;
      const alreadyActive = isSet(row.arrowPicked) && Boolean(row.awayHasArrow) === onAway;
      if (alreadyActive) {
        return { ...row, homeHasArrow: false, awayHasArrow: false, arrowPicked: false };
      }
      return { ...row, homeHasArrow: !onAway, awayHasArrow: onAway, arrowPicked: true };
    });
    side.save(updated);
  };

  /* ---------------------------------------------------------------- *
   * Team names, per league
   * ---------------------------------------------------------------- */

  const activeTeams = (groups: LeagueTeamNames[] = leagueTeams): TeamName[] => {
    const group = groups.find((g) => leagueKey(g.league) === leagueKey(activeTeamLeague));
    return group ? group.teams : [];
  };

  /**
   * Case-insensitive search across team names AND their aliases, plus the
   * league name. Myanmar has no case, so a plain lowercase compare is enough.
   * `searchHits` is how many entries matched — the caller uses it to tell
   * "no leagues at all" apart from "nothing matched this search".
   */
  const normSearch = (s: string) =>
    normalizeTeamKey(s)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .normalize("NFC")
      .toLocaleLowerCase();
  const compactSearch = (s: string) => normSearch(s).replace(/[\s\-_.'"/]+/g, "");
  const deferredTeamSearch = useDeferredValue(teamSearch);
  const teamSearchText = useMemo(() => normSearch(deferredTeamSearch), [deferredTeamSearch]);
  const teamSearchCompact = useMemo(() => compactSearch(deferredTeamSearch), [deferredTeamSearch]);
  const hintedSearchLeague = useMemo(
    () => (teamSearchText ? findMatchingLeague(deferredTeamSearch, leagueTeams) : null),
    [teamSearchText, deferredTeamSearch, leagueTeams]
  );
  const filteredLeagueGroups = useMemo(() => {
    const activeKey = leagueKey(activeTeamLeague);
    const pool = activeTeamLeague
      ? leagueTeams.filter((g) => leagueKey(g.league) === activeKey)
      : leagueTeams;
    const sortTeams = (teams: TeamName[]) =>
      teamSortMode === "az"
        ? [...teams].sort((a, b) => compareAzLabel(localTeamSortKey(a), localTeamSortKey(b)))
        : teams;
    const finalize = <T extends { league: string; teams: TeamName[] }>(groups: T[]): T[] =>
      teamSortMode === "az"
        ? [...groups].sort((a, b) => compareAzLabel(a.league, b.league))
        : groups;
    if (!teamSearchText) {
      return finalize(
        pool.map((g) => ({ league: g.league, teams: sortTeams(g.teams), leagueMatched: false }))
      );
    }
    const extraAliasesByLeague = new Map<string, string[]>();
    for (const [aliasKey, canonical] of Object.entries(leagueAliasesMap)) {
      const targetKey = leagueKey(canonical);
      const list = extraAliasesByLeague.get(targetKey) ?? [];
      list.push(aliasKey);
      extraAliasesByLeague.set(targetKey, list);
    }
    const matchesQuery = (candidate: string) => {
      const n = normSearch(candidate);
      if (n.includes(teamSearchText)) return true;
      if (teamSearchCompact.length >= 2 && compactSearch(candidate).includes(teamSearchCompact)) {
        return true;
      }
      return false;
    };
    const hintedKey = hintedSearchLeague ? leagueKey(hintedSearchLeague.league) : "";
    return finalize(
      pool
        .map((g) => {
          const gKey = leagueKey(g.league);
          const leagueCandidates = [
            g.league,
            ...(g.leagueAliases ?? []),
            ...(extraAliasesByLeague.get(gKey) ?? []),
          ];
          const leagueMatched =
            Boolean(hintedKey && hintedKey === gKey) ||
            leagueCandidates.some(matchesQuery);
          return {
            league: g.league,
            leagueMatched,
            teams: sortTeams(
              leagueMatched
                ? g.teams
                : g.teams.filter(
                    (team) =>
                      matchesQuery(team.name) || team.aliases.some(matchesQuery)
                  )
            ),
          };
        })
        .filter((g) => g.leagueMatched || g.teams.length > 0)
    );
  }, [leagueTeams, activeTeamLeague, teamSearchText, teamSearchCompact, leagueAliasesMap, hintedSearchLeague, teamSortMode]);
  const searchHitCount = useMemo(
    () => filteredLeagueGroups.reduce((sum, g) => sum + g.teams.length, 0),
    [filteredLeagueGroups]
  );
  const matchedLeagueCount = useMemo(
    () => filteredLeagueGroups.filter((g) => g.leagueMatched).length,
    [filteredLeagueGroups]
  );

  /**
   * Rewrites scanned team names to the registry's spelling, inside each row's
   * own league. Names the registry does not know are left exactly as scanned —
   * the Missing Teams report lists them so they can be added to the text list.
   *
   * One pass only. A second "snap to the canonical spelling" pass used to run
   * here, and on a real 47-row sheet it was measured to lose cells: the fuzzy
   * pass alone named 49 of 94 name cells, the fuzzy pass followed by the snap
   * named 35. The snap never rescued a single cell and rewrote 14 that were
   * already right, because the sheet prints short names ("မန်စီးတီး",
   * "နယူးကာဆယ်") while the registry stores long ones ("မန်ချက်စတာ စီးတီး",
   * "နယူးကာဆယ် ယူနိုက်တက်"). Comparison does not need the canonical spelling:
   * `matchRowsDeterministically` resolves aliases through
   * `buildTeamAliasIndex` on its own.
   */
  const applySavedTeamNames = (list: ScannedMatch[]): ScannedMatch[] => {
    const groups = leagueTeamsRef.current;
    if (!groups.length) return list;
    const normalizedGroups = groups.map((g) => ({
      league: g.league,
      leagueAliases: g.leagueAliases ?? [],
      teams: g.teams,
    }));
    const normalizedRows = list.map((row) => ({ ...row, league: row.league || "" }));
    // Cross-check short-code candidates against Team Names, Local and 555mix
    // team-name lists instead of guessing a lookalike club.
    const flatten = (leagues: LeagueTeamNames[]) =>
      leagues.flatMap((g) => g.teams.flatMap((t) => [t.name, ...(t.aliases ?? [])]));
    const shortCodeSources = {
      teamNames: flatten(baseLeagueTeams),
      local: flatten(groups),
      mix555: [
        ...(mix555CatalogLeaguesRef.current ?? []).flatMap((lg) =>
          (lg.teams ?? []).flatMap((t) => [t.name, t.engName, ...(t.aliases ?? [])])
        ),
        ...(mix555ScannedRef.current ?? []).flatMap((row) => [
          row.homeTeam,
          row.homeTeamEn || "",
          row.awayTeam,
          row.awayTeamEn || "",
        ]),
      ].filter(Boolean),
    };
    return applyRegistryAutoCorrection(
      normalizedRows,
      {
        schemaVersion: 1,
        updatedAt: "",
        leagues: normalizedGroups,
      },
      shortCodeSources
    ).rows;
  };

  /**
   * Strict variant for Local Anchored scans: checks Team Names > Local Scan
   * and 555mix API leagues/teams using Unicode normalization + exact/skeleton
   * matching within the matched league only — never fuzzy or short-code guesses.
   */
  const applyStrictSavedTeamNames = (list: ScannedMatch[]): ScannedMatch[] => {
    const groups = leagueTeamsRef.current;
    const normalizedGroups = groups.map((g) => ({
      league: g.league,
      leagueAliases: g.leagueAliases ?? [],
      teams: g.teams,
    }));
    const catalogGroups = (mix555CatalogLeaguesRef.current ?? []).map((lg) => ({
      league: lg.league || lg.engName || "",
      leagueAliases: [lg.engName, ...(lg.aliases ?? [])].filter(
        (v): v is string => Boolean(v)
      ),
      teams: (lg.teams ?? []).map((t) => ({
        name: t.name || t.engName || "",
        aliases: [t.engName, ...(t.aliases ?? [])].filter(
          (v): v is string => Boolean(v)
        ),
      })),
    }));
    const normalizedRows = list.map((row) => ({ ...row, league: row.league || "" }));
    return applyStrictLocalNameNormalization(normalizedRows, {
      schemaVersion: 1,
      updatedAt: "",
      leagues: [...normalizedGroups, ...catalogGroups],
    }).rows;
  };

  /* ── Registry sync ───────────────────────────────────────────────────
   * data/team-names.txt is compiled into a validated JSON file before deploy.
   * This browser never writes a team name; it only pulls `GET /api/team-names`
   * and keeps the result as a cache for the next page load. */

  const syncTeamNames = async (manual = true) => {
    setRegistryLoading(true);
    setRegistryError(null);
    try {
      const res = await apiFetch("/api/team-names", {
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      const { data: parsedData, raw } = await readJson(res);
      const data: any = parsedData;
      if (!res.ok || !data || data.ok !== true) {
        // A 503 carries the validator's list, which is far more useful than
        // "HTTP 503". Anything else falls back to the generic description.
        const details =
          data && Array.isArray(data.errors) && data.errors.length
            ? data.errors.map((line: any) => String(line)).join("\n")
            : describeBadResponse(res, raw);
        throw new Error(details);
      }

      const groups = normalizeRegistryGroups(data.leagues);
      const nextMeta: RegistryMeta = {
        sha: typeof data.sha === "string" ? data.sha : "",
        updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : "",
        source: data.source === "bundled" ? "bundled" : "file",
        stale: Boolean(data.stale),
        warnings: Array.isArray(data.warnings) ? data.warnings.map(String) : [],
        errors: Array.isArray(data.errors) ? data.errors.map(String) : [],
        syncedAt: new Date().toISOString(),
      };

      setBaseLeagueTeams(groups);
      setRegistryMeta(nextMeta);
      safeSetLocalStorage(TEAM_NAMES_CACHE_KEY, JSON.stringify({ meta: nextMeta, leagues: groups }));
      if (firebaseUid) {
        const freshOverrides = await loadTeamOverrides(firebaseUid).catch(() => null);
        if (freshOverrides) setTeamOverrides(freshOverrides);
      }

      if (manual) {
        const teamCount = groups.reduce((sum, group) => sum + group.teams.length, 0);
        setToastMsg(
          nextMeta.stale
            ? language === "mm"
              ? "Registry ဖိုင် မှားနေသည် — နောက်ဆုံး မိတ္တူဟောင်းကို သုံးနေသည်"
              : "The registry file is broken — using the last good copy"
            : language === "mm"
            ? `Sync ပြီးပါပြီ — လိဂ် ${groups.length}၊ အသင်း ${teamCount}`
            : `Synced ${groups.length} league(s), ${teamCount} team(s)`
        );
        setTimeout(() => setToastMsg(null), nextMeta.stale ? 4200 : 2600);
      }
    } catch (err) {
      const message = err instanceof Error && err.message ? err.message : String(err);
      setRegistryError(message);
      if (manual) {
        setToastMsg(language === "mm" ? "Registry sync မအောင်မြင်ပါ" : "Registry sync failed");
        setTimeout(() => setToastMsg(null), 3000);
      }
    } finally {
      setRegistryLoading(false);
    }
  };

  // Refresh once auth settles. The cached copy is already on screen, so a
  // failure here only changes the status line — it never empties the team list.
  useEffect(() => {
    if (isCheckingAuth || needsAuth || didInitialTeamSyncRef.current) return;
    didInitialTeamSyncRef.current = true;
    void syncTeamNames(false);
    // Intentionally once per authenticated load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCheckingAuth, needsAuth]);

  /* ── Missing teams ───────────────────────────────────────────────────
   * Every scanned spelling the registry cannot resolve is listed per league,
   * so the text file can be updated with a concrete to-do list. */

  type MissingTeamEntry = {
    key: string;
    league: string;
    /** false = the league itself is not in the registry yet. */
    leagueKnown: boolean;
    name: string;
    /** How many rows printed this spelling. */
    count: number;
    sources: { local: boolean; online: boolean; mix555: boolean };
    sampleMatches: Array<{ source: "local" | "online" | "mix555"; homeTeam: string; awayTeam: string }>;
    /** Closest existing canonical club in the same league when likely a typo/alias. */
    suggestedAliasTarget?: string;
  };

  const dismissedMissingSet = useMemo(() => new Set(dismissedMissingKeys), [dismissedMissingKeys]);

  const dismissMissingKey = (key: string) => {
    setDismissedMissingKeys((prev) => {
      if (prev.includes(key)) return prev;
      const next = [...prev, key].slice(-300);
      safeSetLocalStorage("odds_dismissed_missing_teams", JSON.stringify(next));
      return next;
    });
    setExpandedMissingKey((cur) => (cur === key ? null : cur));
  };

  const restoreAllDismissedMissing = () => {
    setDismissedMissingKeys([]);
    safeRemoveLocalStorage("odds_dismissed_missing_teams");
  };

  const { missingTeams, dismissedMissingCount } = useMemo(() => {
    const found = new Map<string, MissingTeamEntry>();

    // Cross-league index used only when a scanned row's league label is not yet
    // recognized in the registry (e.g. a club was saved via AI under its clean
    // English league while the sheet still carries an older Burmese/short label).
    const byTeamKey = new Map<string, Set<LeagueTeamNames>>();
    const byTeamSkeleton = new Map<string, Set<LeagueTeamNames>>();
    const addToIndex = (map: Map<string, Set<LeagueTeamNames>>, k: string, grp: LeagueTeamNames) => {
      if (!k) return;
      let bucket = map.get(k);
      if (!bucket) {
        bucket = new Set();
        map.set(k, bucket);
      }
      bucket.add(grp);
    };
    for (const grp of leagueTeams) {
      for (const team of grp.teams) {
        for (const sp of [team.name, ...(team.aliases || [])]) {
          addToIndex(byTeamKey, teamKey(sp), grp);
          const skel = comparisonSkeleton(sp);
          if (skel.length >= 2) addToIndex(byTeamSkeleton, skel, grp);
        }
      }
    }
    const lookupGroupsForTeam = (name: string): Set<LeagueTeamNames> => {
      const k = teamKey(name);
      const exact = k ? byTeamKey.get(k) : undefined;
      if (exact && exact.size > 0) return exact;
      const skel = comparisonSkeleton(name);
      if (skel.length >= 2) {
        const fuzzy = byTeamSkeleton.get(skel);
        if (fuzzy && fuzzy.size > 0) return fuzzy;
      }
      return new Set();
    };
    const resolveGroupForRow = (
      rawLeague: string,
      homeClean: string,
      awayClean: string
    ): LeagueTeamNames | null => {
      const direct = findLeagueGroupCached(rawLeague, leagueTeams);
      if (direct) return direct;
      const aliased = leagueAliasesMap[teamKey(rawLeague)];
      if (aliased) {
        const viaAlias = findLeagueGroupCached(aliased, leagueTeams);
        if (viaAlias) return viaAlias;
      }
      // If both clubs on this row exist in the exact same registry league,
      // that league is unambiguously the right group even if the header spelling differed.
      if (homeClean && awayClean) {
        const homeGroups = lookupGroupsForTeam(homeClean);
        const awayGroups = lookupGroupsForTeam(awayClean);
        const shared: LeagueTeamNames[] = [];
        homeGroups.forEach((g) => {
          if (awayGroups.has(g)) shared.push(g);
        });
        if (shared.length === 1) return shared[0];
      }
      return null;
    };

    const scanSources: Array<{ source: "local" | "online" | "mix555"; rows: ScannedMatch[] }> = [
      { source: "local", rows: localScanned },
      { source: "online", rows: onlineScanned },
      { source: "mix555", rows: mix555Scanned },
    ];
    scanSources.forEach(({ source, rows }) => {
      rows.forEach((row) => {
        const league = normalizeTeamKey(row.league);
        if (!league) return;
        const homeClean = normalizeTeamKey(row.homeTeam);
        const awayClean = normalizeTeamKey(row.awayTeam);
        const matchedLeague = resolveGroupForRow(league, homeClean, awayClean);
        const canonicalLeague = matchedLeague ? matchedLeague.league : league;
        [homeClean, awayClean].forEach((name) => {
          if (!name) return;
          if (matchedLeague) {
            if (findRegistryTeam(name, matchedLeague.league, leagueTeams)) return;
          } else {
            // Club already saved under a standardized league name (only 1 matching league globally).
            if (lookupGroupsForTeam(name).size === 1) return;
          }
          const key = `${teamKey(canonicalLeague)}|${teamKey(name)}`;
          const existing = found.get(key);
          if (existing) {
            existing.count += 1;
            existing.sources[source] = true;
            if (
              existing.sampleMatches.length < 3 &&
              !existing.sampleMatches.some(
                (s) => s.source === source && s.homeTeam === homeClean && s.awayTeam === awayClean
              )
            ) {
              existing.sampleMatches.push({ source, homeTeam: homeClean, awayTeam: awayClean });
            }
            return;
          }
          // Look for a close existing club inside the same known league so the
          // user can link a spelling variant as an alias instead of creating a duplicate.
          let suggestedAliasTarget: string | undefined;
          if (matchedLeague && matchedLeague.teams.length > 0) {
            let bestScore = 0;
            let bestName: string | undefined;
            const normKey = teamKey(name);
            for (const candidate of matchedLeague.teams) {
              for (const spelling of [candidate.name, ...candidate.aliases]) {
                const score = myanmarSimilarity(name, spelling);
                const spKey = teamKey(spelling);
                const boost =
                  normKey.length >= 3 && spKey.length >= 3 && (spKey.includes(normKey) || normKey.includes(spKey))
                    ? Math.max(score, 0.8)
                    : score;
                if (boost > bestScore) {
                  bestScore = boost;
                  bestName = candidate.name;
                }
              }
            }
            if (bestScore >= 0.72 && bestName) suggestedAliasTarget = bestName;
          }
          found.set(key, {
            key,
            league: canonicalLeague,
            leagueKnown: Boolean(matchedLeague),
            name,
            count: 1,
            sources: {
              local: source === "local",
              online: source === "online",
              mix555: source === "mix555",
            },
            sampleMatches: [{ source, homeTeam: homeClean, awayTeam: awayClean }],
            suggestedAliasTarget,
          });
        });
      });
    });

    const allSorted = [...found.values()].sort(
      (a, b) =>
        Number(a.leagueKnown) - Number(b.leagueKnown) ||
        a.league.localeCompare(b.league) ||
        b.count - a.count ||
        a.name.localeCompare(b.name)
    );
    const visible: MissingTeamEntry[] = [];
    let hiddenCount = 0;
    for (const entry of allSorted) {
      if (dismissedMissingSet.has(entry.key)) hiddenCount += 1;
      else visible.push(entry);
    }
    return { missingTeams: visible, dismissedMissingCount: hiddenCount };
  }, [localScanned, onlineScanned, mix555Scanned, leagueTeams, leagueAliasesMap, dismissedMissingSet]);

  const missingByLeague = useMemo(() => {
    const groups = new Map<string, { league: string; leagueKnown: boolean; teams: MissingTeamEntry[] }>();
    missingTeams.forEach((entry) => {
      const key = teamKey(entry.league);
      const existing = groups.get(key);
      if (existing) existing.teams.push(entry);
      else groups.set(key, { league: entry.league, leagueKnown: entry.leagueKnown, teams: [entry] });
    });
    return [...groups.values()];
  }, [missingTeams]);

  // Startup Firestore connection check + subscribe to Firebase Auth UID for syncing overrides.
  useEffect(() => {
    testFirestoreConnection();
    const unsub = subscribeFirebaseUser((user) => {
      const uid = user?.uid ?? null;
      setFirebaseUid(uid);
      if (!uid) {
        setTeamOverrides([]);
        return;
      }
      const cached = readCachedTeamOverrides(uid);
      if (cached.length) setTeamOverrides(cached);
      void loadTeamOverrides(uid)
        .then((items) => setTeamOverrides(items))
        .catch(() => {});
    });
    return unsub;
  }, []);

  /**
   * Pulls 555mix alias edits stored in D1 once the user is signed in, and
   * pushes local edits when this device is newer. The local copy stays intact
   * when the server is unreachable or D1 is not configured.
   */
  useEffect(() => {
    mix555SignedInRef.current = Boolean(firebaseUid);
    if (!firebaseUid) {
      mix555AliasesLoadedRef.current = false;
      return;
    }
    if (mix555AliasesLoadedRef.current) return;
    let cancelled = false;
    const load = async () => {
      try {
        const response = await apiFetch("/api/mix555/aliases", {
          headers: { Accept: "application/json" },
          cache: "no-store",
        });
        if (cancelled) return;
        if (!response.ok) {
          mix555AliasesLoadedRef.current = true;
          return;
        }
        const payload = (await response.json()) as {
          ok?: boolean;
          aliases?: unknown;
          updatedAt?: number;
        };
        if (!payload?.ok) return;
        const serverAliases = migrateMix555CustomAliases(payload.aliases);
        const serverUpdatedAt = Number(payload.updatedAt) || 0;
        const localAliases = mix555AliasesRef.current;
        const localUpdatedAt = mix555AliasesUpdatedRef.current;
        const hasLocal = Object.keys(localAliases).length > 0;
        const hasServer = Object.keys(serverAliases).length > 0;
        mix555AliasesLoadedRef.current = true;

        if (hasServer && (serverUpdatedAt >= localUpdatedAt || !hasLocal)) {
          mix555AliasesRef.current = serverAliases;
          mix555AliasesUpdatedRef.current = serverUpdatedAt;
          setMix555CustomAliases(serverAliases);
          setMix555LocalAliasesUpdatedAt(serverUpdatedAt);
          safeSetLocalStorage(MIX555_ALIASES_KEY, JSON.stringify(serverAliases));
          safeSetLocalStorage(MIX555_ALIASES_UPDATED_KEY, String(serverUpdatedAt));
        } else if (hasLocal && (localUpdatedAt > serverUpdatedAt || !hasServer)) {
          queueMix555AliasSync(localAliases);
        }
      } catch {
        mix555AliasesLoadedRef.current = true;
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseUid]);

  /**
   * Real-time cross-device notice sync via Firebase Firestore. Keeps 555mix
   * odds-move notices, Kick-off/Goal/FT match notices, read/clear watermarks,
   * and alert preferences identical across Desktop, Tablet, and Phone.
   */
  useEffect(() => {
    firebaseUidRef.current = firebaseUid;
    if (!firebaseUid) {
      syncedNoticeIdsRef.current.clear();
      noticeCloudHydratedRef.current = false;
      return;
    }

    const unsubState = subscribeNoticeAppState(firebaseUid, (remote) => {
      if (!remote) return;
      noticeAppStateRef.current = remote;
      setNoticeAppState(remote);
      safeSetLocalStorage(NOTICE_APP_STATE_KEY, JSON.stringify(remote));

      setMix555Notices((prev) => {
        const next = mergeSyncedNoticeLists(prev, [], remote.clearedAtMs, remote.readAtMs);
        scheduleLocalStorageWrite("odds_mix555_notices", JSON.stringify(next));
        return next;
      });
      setMatchNotices((prev) => {
        const next = mergeSyncedNoticeLists(prev, [], remote.clearedAtMs, remote.readAtMs);
        scheduleLocalStorageWrite("odds_match_notices", JSON.stringify(next));
        return next;
      });

      const nextPrefs: MatchAlertPreferences = {
        enabled: remote.matchEnabled,
        kickoff: remote.matchKickoff,
        score: remote.matchScore,
        finished: remote.matchFinished,
      };
      setMix555NoticeEnabled(remote.oddsEnabled);
      safeSetLocalStorage("odds_mix555_notice_enabled", remote.oddsEnabled ? "1" : "0");
      setMatchAlertPrefs(nextPrefs);
      safeSetLocalStorage("odds_match_alert_prefs", JSON.stringify(nextPrefs));
      setMix555NoticeFilter(remote.filter);
      safeSetLocalStorage("odds_mix555_notice_filter", remote.filter);

      if (!dirtyNotificationsRef.current) {
        setDraftMix555NoticeEnabled(remote.oddsEnabled);
        setDraftMatchAlertPrefs(nextPrefs);
        setDraftMix555NoticeFilter(remote.filter);
      }
    });

    const unsubNotices = subscribeSyncedNotices(firebaseUid, ({ mix555, match }) => {
      const { clearedAtMs, readAtMs } = noticeAppStateRef.current;
      const now = Date.now();
      const recentWindowMs = 5 * 60 * 1000;
      const isLivePush = noticeCloudHydratedRef.current;

      const freshMix555: Mix555NoticeItem[] = [];
      for (const item of mix555) {
        syncedNoticeIdsRef.current.add(item.id);
        if (!mix555NoticeSeenIdsRef.current.has(item.id)) {
          mix555NoticeSeenIdsRef.current.add(item.id);
          if (isLivePush && !item.read && item.at > clearedAtMs && now - item.at < recentWindowMs) {
            freshMix555.push(item);
          }
        }
      }

      const freshMatch: MatchNoticeItem[] = [];
      for (const item of match) {
        syncedNoticeIdsRef.current.add(item.id);
        if (!matchNoticeSeenIdsRef.current.has(item.id)) {
          matchNoticeSeenIdsRef.current.add(item.id);
          if (isLivePush && !item.read && item.at > clearedAtMs && now - item.at < recentWindowMs) {
            freshMatch.push(item);
          }
        }
      }

      setMix555Notices((prev) => {
        const next = mergeSyncedNoticeLists(prev, mix555, clearedAtMs, readAtMs);
        scheduleLocalStorageWrite("odds_mix555_notices", JSON.stringify(next));
        return next;
      });
      setMatchNotices((prev) => {
        const next = mergeSyncedNoticeLists(prev, match, clearedAtMs, readAtMs);
        scheduleLocalStorageWrite("odds_match_notices", JSON.stringify(next));
        return next;
      });

      noticeCloudHydratedRef.current = true;

      if (isLivePush && (freshMix555.length > 0 || freshMatch.length > 0)) {
        const activeFilter = mix555NoticeFilterRef.current;
        const oddsEnabled = mix555NoticeEnabledRef.current;
        const prefs = matchAlertPrefsRef.current;
        const toastItems: UnifiedNoticeItem[] = [];

        if (prefs.enabled) {
          for (const item of freshMatch) {
            const kindAllowed =
              (item.kind === "kickoff" && prefs.kickoff) ||
              (item.kind === "score" && prefs.score) ||
              (item.kind === "finished" && prefs.finished);
            if (kindAllowed && (activeFilter === "all" || activeFilter === "match")) {
              toastItems.push(item);
            }
          }
        }
        if (oddsEnabled) {
          for (const item of freshMix555) {
            if (activeFilter === "all" || activeFilter === item.kind) {
              toastItems.push(item);
            }
          }
        }

        if (toastItems.length > 0) {
          toastItems.sort((a, b) => b.at - a.at);
          showUnifiedNoticeToast(toastItems, 6000);
        }
      }
    });

    return () => {
      unsubState();
      unsubNotices();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseUid]);

  /**
   * Cross-device mirror for scan results, settings, prefs and rolling history.
   *
   * On sign-in each slot is read once; a slot the cloud already has replaces
   * what this device held (cloud wins), and a slot the cloud has never seen is
   * created from this device. After that, local edits are pushed after a short
   * debounce and saves from another device are applied live, so phone and
   * desktop stay on the same sheet without a reload.
   */
  const appDataExistsRef = useRef<Record<AppDataSlot, boolean>>({
    scan: false,
    settings: false,
    prefs: false,
    history: false,
  });
  const appDataLastPushedRef = useRef<Record<AppDataSlot, string>>({
    scan: "",
    settings: "",
    prefs: "",
    history: "",
  });
  const appDataLastWriteMsRef = useRef<Record<AppDataSlot, number>>({
    scan: 0,
    settings: 0,
    prefs: 0,
    history: 0,
  });
  const appDataTimersRef = useRef<Partial<Record<AppDataSlot, number>>>({});
  const appDataHydratedRef = useRef(false);

  const appDataKeysForSlot = (slot: AppDataSlot): readonly string[] => {
    if (slot === "scan") return SCAN_KEYS;
    if (slot === "prefs") return PREF_KEYS;
    if (slot === "history") return HISTORY_KEYS;
    return [APP_SETTINGS_SYNC_KEY];
  };

  /** Keep only the keys a slot owns, in a fixed order, so equal content compares equal. */
  const normalizeAppDataSnapshot = (
    slot: AppDataSlot,
    snapshot: AppDataSnapshot
  ): AppDataSnapshot => {
    const out: AppDataSnapshot = {};
    for (const key of appDataKeysForSlot(slot)) {
      if (key in snapshot && snapshot[key] !== undefined) out[key] = snapshot[key];
    }
    return out;
  };

  /** Read the current local state of a slot; settings are rebuilt from React state. */
  const snapshotAppDataSlot = (slot: AppDataSlot): AppDataSnapshot => {
    if (slot !== "settings") return snapshotLocalKeys(appDataKeysForSlot(slot));
    const allowed = new Set([
      "apiProvider",
      "language",
      "theme",
      "fontScale",
      "fontScalePercent",
      "followSystemFontSize",
      "scanMode",
      "localScanEngine",
      "rememberApiKey",
    ]);
    let parsed: Record<string, unknown> = {};
    try {
      const raw = localStorage.getItem(APP_SETTINGS_SYNC_KEY);
      if (raw) {
        const value = JSON.parse(raw);
        if (value && typeof value === "object" && !Array.isArray(value)) {
          parsed = value as Record<string, unknown>;
        }
      }
    } catch {}
    const picked: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (allowed.has(key)) picked[key] = value;
    }
    if (
      typeof picked.fontScalePercent !== "number" ||
      !Number.isFinite(picked.fontScalePercent)
    ) {
      picked.fontScalePercent = fontScaleToPercent(fontScale);
    }
    return picked && Object.keys(picked).length > 0
      ? { [APP_SETTINGS_SYNC_KEY]: JSON.stringify(picked) }
      : {};
  };

  /** Write one slot's current local state to Firestore. */
  const pushAppDataSlot = async (slot: AppDataSlot, onlyIfChanged = true): Promise<boolean> => {
    const uid = firebaseUidRef.current;
    if (!uid) return false;
    const raw = snapshotAppDataSlot(slot);
    const snapshot = normalizeAppDataSnapshot(slot, raw);
    const serialized = snapshotContentKey(snapshot);
    if (onlyIfChanged && serialized === appDataLastPushedRef.current[slot]) return true;
    const limited = limitPayload(snapshot);
    const exists = appDataExistsRef.current[slot];
    appDataLastWriteMsRef.current[slot] = Date.now();
    const savedAtMs = await writeAppData(uid, slot, limited, !exists);
    if (!savedAtMs) {
      appDataLastWriteMsRef.current[slot] = 0;
      return false;
    }
    appDataLastPushedRef.current[slot] = snapshotContentKey(limited);
    appDataLastWriteMsRef.current[slot] = savedAtMs;
    appDataExistsRef.current[slot] = true;
    return true;
  };

  /**
   * Push one slot right away instead of waiting for the 1.5s debounce. A
   * destructive edit (row delete / clear) must reach the cloud before the user
   * can refresh, or the stale cloud copy would restore the deleted rows.
   */
  const pushAppDataSlotNow = (slot: AppDataSlot) => {
    if (!firebaseUidRef.current || !appDataHydratedRef.current) return;
    const existingTimer = appDataTimersRef.current[slot];
    if (existingTimer) {
      window.clearTimeout(existingTimer);
      delete appDataTimersRef.current[slot];
    }
    markAppDataLocalChanged(slot);
    void pushAppDataSlot(slot, false);
  };

  /** Put a cloud slot into localStorage and the matching React state. */
  const applyAppDataSlot = (slot: AppDataSlot, snapshot: AppDataSnapshot) => {
    const normalized = normalizeAppDataSnapshot(slot, snapshot);
    restoreLocalKeys(normalized);
    const readJson = (key: string): any => {
      const value = normalized[key];
      if (typeof value !== "string") return null;
      try {
        return JSON.parse(value);
      } catch {
        return null;
      }
    };

    if (slot === "settings") {
      const parsed = readJson(APP_SETTINGS_SYNC_KEY);
      if (parsed && typeof parsed === "object") {
        if (parsed.apiProvider === "gemini" || parsed.apiProvider === "openrouter") {
          setApiProvider(parsed.apiProvider);
          setDraftApiProvider(parsed.apiProvider);
        }
        if (parsed.language === "mm" || parsed.language === "en") {
          setLanguage(parsed.language);
          setDraftLanguage(parsed.language);
        }
        if (
          parsed.theme === "light" ||
          parsed.theme === "dark" ||
          parsed.theme === "system"
        ) {
          setTheme(parsed.theme);
          setDraftTheme(parsed.theme);
        }
        if (
          (typeof parsed.fontScalePercent === "number" && Number.isFinite(parsed.fontScalePercent)) ||
          (typeof parsed.fontScale === "number" && Number.isFinite(parsed.fontScale))
        ) {
          const pct =
            typeof parsed.fontScalePercent === "number" && Number.isFinite(parsed.fontScalePercent)
              ? parsed.fontScalePercent
              : migrateLegacyScaleToPercent(parsed.fontScale);
          const nextScale = resolveFontScaleFromPercent(pct);
          setFontScale(nextScale);
          setDraftFontScale(nextScale);
        }
        if (typeof parsed.followSystemFontSize === "boolean") {
          setFollowSystemFontSize(parsed.followSystemFontSize);
          setDraftFollowSystemFontSize(parsed.followSystemFontSize);
        }
        if (
          parsed.scanMode === "fast" ||
          parsed.scanMode === "balanced" ||
          parsed.scanMode === "accurate"
        ) {
          setScanMode(parsed.scanMode);
          setDraftScanMode(parsed.scanMode);
        }
        if (
          parsed.localScanEngine === "anchored" ||
          parsed.localScanEngine === "legacy"
        ) {
          setLocalScanEngine(parsed.localScanEngine);
          setDraftLocalScanEngine(parsed.localScanEngine);
        }
        if (typeof parsed.rememberApiKey === "boolean") {
          setRememberApiKey(parsed.rememberApiKey);
          setDraftRememberApiKey(parsed.rememberApiKey);
        }
      }
      return;
    }

    if (slot === "prefs") {
      const savedOrder = localStorage.getItem(MIX555_ORDER_KEY);
      if (isMix555Order(savedOrder)) {
        setMix555Order(savedOrder);
        mix555OrderRef.current = savedOrder;
      }
      const aliases = readJson(MIX555_ALIASES_KEY);
      if (aliases) {
        const migrated = migrateMix555CustomAliases(aliases);
        mix555AliasesRef.current = migrated;
        setMix555CustomAliases(migrated);
      } else if (normalized[MIX555_ALIASES_KEY] === null) {
        mix555AliasesRef.current = {};
        setMix555CustomAliases({});
      }
      const localAliases = readJson(LOCAL_TEAM_ALIASES_KEY);
      if (localAliases && typeof localAliases === "object" && !Array.isArray(localAliases)) {
        const learned: Record<string, string> = {};
        for (const [k, v] of Object.entries(localAliases)) {
          if (typeof k === "string" && k.trim() && typeof v === "string" && v.trim()) learned[k] = v;
        }
        setLocalTeamAliases(learned);
      } else if (normalized[LOCAL_TEAM_ALIASES_KEY] === null) {
        setLocalTeamAliases({});
      }
      const aliasesUpdatedAt = Number(normalized[MIX555_ALIASES_UPDATED_KEY]);
      if (Number.isFinite(aliasesUpdatedAt) && aliasesUpdatedAt > 0) {
        mix555AliasesUpdatedRef.current = aliasesUpdatedAt;
        setMix555LocalAliasesUpdatedAt(aliasesUpdatedAt);
      }
      const firstSeen = readJson(MIX555_FIRST_SEEN_KEY);
      if (firstSeen && typeof firstSeen === "object" && !Array.isArray(firstSeen)) {
        setMix555LocalFirstSeen(firstSeen as Record<string, number>);
      } else if (normalized[MIX555_FIRST_SEEN_KEY] === null) {
        setMix555LocalFirstSeen({});
      }
      const dismissed = readJson("odds_dismissed_missing_teams");
      if (Array.isArray(dismissed)) {
        setDismissedMissingKeys(dismissed.filter((k): k is string => typeof k === "string"));
      } else if (normalized["odds_dismissed_missing_teams"] === null) {
        setDismissedMissingKeys([]);
      }
      const leagueAliases = readJson("odds_league_aliases");
      if (leagueAliases && typeof leagueAliases === "object" && !Array.isArray(leagueAliases)) {
        const out: Record<string, string> = {};
        for (const [k, v] of Object.entries(leagueAliases)) {
          if (typeof v === "string" && k.trim() && v.trim()) out[k] = v;
        }
        setLeagueAliasesMap(out);
      } else if (normalized["odds_league_aliases"] === null) {
        setLeagueAliasesMap({});
      }
      const viewMode = normalized[TEAM_VIEW_KEY];
      if (viewMode === "list" || viewMode === "grid") setTeamViewMode(viewMode);
      else if (viewMode === null) setTeamViewMode("list");
      const collapsed = normalized[SIDEBAR_COLLAPSED_KEY];
      if (collapsed === "1" || collapsed === "0") setSidebarCollapsed(collapsed === "1");
      else if (collapsed === null) setSidebarCollapsed(false);
      const alertTemplatesRaw = readJson("odds_alert_templates_v1");
      if (alertTemplatesRaw && typeof alertTemplatesRaw === "object" && !Array.isArray(alertTemplatesRaw)) {
        const nextTemplates = normalizeAlertTemplates(alertTemplatesRaw, DEFAULT_ALERT_TEMPLATES_MM);
        alertTemplatesRef.current = nextTemplates;
        setAlertTemplates(nextTemplates);
      } else if (normalized["odds_alert_templates_v1"] === null) {
        const defaults = { ...DEFAULT_ALERT_TEMPLATES_MM };
        alertTemplatesRef.current = defaults;
        setAlertTemplates(defaults);
      }
      return;
    }

    if (slot === "scan") {
      const isEmpty = (key: string) => normalized[key] === null;
      const localRows = readJson("odds_local_scanned");
      if (Array.isArray(localRows)) setLocalScanned(normalizeRows(localRows));
      else if (isEmpty("odds_local_scanned")) setLocalScanned([]);
      const localBaselineRows = readJson("odds_local_baseline");
      if (Array.isArray(localBaselineRows)) setLocalBaseline(normalizeRows(localBaselineRows));
      else if (isEmpty("odds_local_baseline")) setLocalBaseline(null);
      const onlineRows = readJson("odds_online_scanned");
      if (Array.isArray(onlineRows)) setOnlineScanned(normalizeRows(onlineRows));
      else if (isEmpty("odds_online_scanned")) setOnlineScanned([]);
      const onlineBaselineRows = readJson("odds_online_baseline");
      if (Array.isArray(onlineBaselineRows)) setOnlineBaseline(normalizeRows(onlineBaselineRows));
      else if (isEmpty("odds_online_baseline")) setOnlineBaseline(null);
      const mix555Rows = readJson("odds_mix555_scanned");
      if (Array.isArray(mix555Rows)) {
        const savedOrder = localStorage.getItem(MIX555_ORDER_KEY);
        const order = isMix555Order(savedOrder) ? savedOrder : mix555OrderRef.current;
        setMix555Scanned(orderMix555Rows(normalizeRows(mix555Rows), order));
      } else if (isEmpty("odds_mix555_scanned")) setMix555Scanned([]);
      const mix555BaselineRows = readJson("odds_mix555_baseline");
      if (Array.isArray(mix555BaselineRows)) {
        setMix555Baseline(normalizeRows(mix555BaselineRows));
      } else if (isEmpty("odds_mix555_baseline")) setMix555Baseline(null);
      const savedHistory = readJson("odds_saved_history_tables_v3");
      if (Array.isArray(savedHistory)) setHistory(savedHistory);
      else if (isEmpty("odds_saved_history_tables_v3")) setHistory([]);
      return;
    }

    if (slot === "history") {
      const mix555HistoryValue = readJson("odds_mix555_history");
      if (mix555HistoryValue && typeof mix555HistoryValue === "object") {
        setMix555History(mix555HistoryValue as Mix555History);
      } else if (normalized["odds_mix555_history"] === null) {
        setMix555History({});
      }
      const compareResult = readJson("odds_compare_result");
      if (compareResult && Array.isArray(compareResult.matches)) {
        setResult(compareResult as ComparisonResult);
      } else if (normalized["odds_compare_result"] === null) {
        setResult(null);
      }
    }
  };

  useEffect(() => {
    appDataHydratedRef.current = false;
    const timers = appDataTimersRef.current;
    for (const slot of Object.keys(timers) as AppDataSlot[]) {
      if (timers[slot]) window.clearTimeout(timers[slot]);
      delete timers[slot];
    }
    appDataLastPushedRef.current = { scan: "", settings: "", prefs: "", history: "" };
    appDataLastWriteMsRef.current = { scan: 0, settings: 0, prefs: 0, history: 0 };
    appDataExistsRef.current = {
      scan: false,
      settings: false,
      prefs: false,
      history: false,
    };
    if (!firebaseUid) return;

    const uid = firebaseUid;
    const slots: AppDataSlot[] = ["prefs", "settings", "scan", "history"];
    const unsubscribers: Array<() => void> = [];
    let cancelled = false;

    const load = async () => {
      const remoteSlots: Array<{
        slot: AppDataSlot;
        remote: Awaited<ReturnType<typeof readAppData>>;
      }> = [];
      for (const slot of slots) {
        const remote = await readAppData(uid, slot);
        remoteSlots.push({ slot, remote });
      }
      if (cancelled) return;

      for (const { slot, remote } of remoteSlots) {
        if (remote) {
          const normalized = normalizeAppDataSnapshot(slot, remote.payload);
          const localSnapshot = normalizeAppDataSnapshot(slot, snapshotAppDataSlot(slot));
          appDataExistsRef.current[slot] = true;
          if (
            localSnapshotSupersedesRemote(
              localSnapshot,
              normalized,
              getAppDataLocalStamp(slot),
              remote.savedAtMs || 0
            )
          ) {
            // The local copy changed more recently than the cloud document
            // (e.g. rows were deleted right before reloading). Keep it and
            // write it back instead of restoring the stale cloud rows.
            appDataLastPushedRef.current[slot] = snapshotContentKey(normalized);
            appDataLastWriteMsRef.current[slot] = Date.now();
            applyAppDataSlot(slot, localSnapshot);
            const limited = limitPayload(localSnapshot);
            void writeAppData(uid, slot, limited, false).then((savedAtMs) => {
              if (!savedAtMs) return;
              appDataLastPushedRef.current[slot] = snapshotContentKey(limited);
              appDataLastWriteMsRef.current[slot] = savedAtMs;
            });
          } else {
            appDataLastPushedRef.current[slot] = snapshotContentKey(normalized);
            appDataLastWriteMsRef.current[slot] = remote.savedAtMs || 0;
            applyAppDataSlot(slot, normalized);
          }
        } else {
          appDataExistsRef.current[slot] = false;
          const snapshot = normalizeAppDataSnapshot(slot, snapshotAppDataSlot(slot));
          if (Object.keys(snapshot).length > 0) {
            appDataLastPushedRef.current[slot] = snapshotContentKey(snapshot);
            appDataLastWriteMsRef.current[slot] = Date.now();
            void writeAppData(uid, slot, limitPayload(snapshot), true).then(() => {
              appDataExistsRef.current[slot] = true;
            });
          } else {
            appDataLastPushedRef.current[slot] = snapshotContentKey(snapshot);
          }
        }
      }
      if (cancelled) return;
      appDataHydratedRef.current = true;

      for (const slot of slots) {
        unsubscribers.push(
          subscribeAppData(uid, slot, (remote) => {
            if (remote.savedAtMs > 0 && remote.savedAtMs <= appDataLastWriteMsRef.current[slot]) {
              return;
            }
            const normalized = normalizeAppDataSnapshot(
              slot,
              limitPayload(normalizeAppDataSnapshot(slot, remote.payload))
            );
            const serialized = snapshotContentKey(normalized);
            if (serialized === appDataLastPushedRef.current[slot]) return;
            const localSnapshot = normalizeAppDataSnapshot(slot, snapshotAppDataSlot(slot));
            appDataExistsRef.current[slot] = true;
            if (
              localSnapshotSupersedesRemote(
                localSnapshot,
                normalized,
                getAppDataLocalStamp(slot),
                remote.savedAtMs || 0
              )
            ) {
              // Do not overwrite newer local edits with an older cloud copy.
              pushAppDataSlotNow(slot);
              return;
            }
            appDataLastPushedRef.current[slot] = serialized;
            appDataLastWriteMsRef.current[slot] = remote.savedAtMs;
            applyAppDataSlot(slot, normalized);
          })
        );
      }
    };
    void load();

    return () => {
      cancelled = true;
      for (const unsubscribe of unsubscribers) unsubscribe();
      const activeTimers = appDataTimersRef.current;
      for (const slot of Object.keys(activeTimers) as AppDataSlot[]) {
        if (activeTimers[slot]) window.clearTimeout(activeTimers[slot]);
        delete activeTimers[slot];
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firebaseUid]);

  /** Debounced push of every slot whose local content changed after hydration. */
  useEffect(() => {
    if (!firebaseUid || !appDataHydratedRef.current) return;
    const slots: AppDataSlot[] = ["scan", "settings", "prefs", "history"];
    for (const slot of slots) {
      const snapshot = normalizeAppDataSnapshot(slot, snapshotAppDataSlot(slot));
      const serialized = snapshotContentKey(snapshot);
      if (serialized === appDataLastPushedRef.current[slot]) continue;
      markAppDataLocalChanged(slot);
      const existingTimer = appDataTimersRef.current[slot];
      if (existingTimer) window.clearTimeout(existingTimer);
      appDataTimersRef.current[slot] = window.setTimeout(() => {
        delete appDataTimersRef.current[slot];
        void pushAppDataSlot(slot);
      }, 1500);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    firebaseUid,
    localScanned,
    localBaseline,
    onlineScanned,
    onlineBaseline,
    mix555Scanned,
    mix555Baseline,
    history,
    mix555History,
    result,
    mix555Order,
    mix555CustomAliases,
    mix555LocalAliasesUpdatedAt,
    localTeamAliases,
    autoDiagnosticsVersion,
    mix555LocalFirstSeen,
    dismissedMissingKeys,
    leagueAliasesMap,
    teamViewMode,
    sidebarCollapsed,
    language,
    theme,
    fontScale,
    followSystemFontSize,
    scanMode,
    localScanEngine,
    apiProvider,
    rememberApiKey,
    alertTemplates,
  ]);

  /**
   * Real-time custom broadcast notices from Admin to Web and Users App.
   * Non-admins receive active-only notices enforced by Firestore rules.
   */
  useEffect(() => {
    if (!firebaseUid) {
      setBroadcastNotices([]);
      setBroadcastLoading(false);
      broadcastReadyRef.current = false;
      broadcastSeenIdsRef.current.clear();
      if (liveBroadcastToastTimerRef.current) {
        window.clearTimeout(liveBroadcastToastTimerRef.current);
        liveBroadcastToastTimerRef.current = null;
      }
      setLiveBroadcastToast(null);
      return;
    }

    setBroadcastLoading(true);
    broadcastReadyRef.current = false;
    broadcastSeenIdsRef.current.clear();

    const unsub = subscribeBroadcastNotices(
      { isAdmin: isBroadcastAdmin },
      (items) => {
        setBroadcastLoading(false);
        setBroadcastNotices(items);

        if (!broadcastReadyRef.current) {
          for (const item of items) broadcastSeenIdsRef.current.add(item.id);
          broadcastReadyRef.current = true;
          return;
        }

        const fresh: BroadcastNotice[] = [];
        for (const item of items) {
          if (!broadcastSeenIdsRef.current.has(item.id)) {
            broadcastSeenIdsRef.current.add(item.id);
            if (
              item.active &&
              (item.audience === "all" ||
                item.audience === "web" ||
                item.audience === "app" ||
                item.audience === "vip")
            ) {
              fresh.push(item);
            }
          }
        }

        if (fresh.length > 0) {
          const newest = fresh[0];
          setLiveBroadcastToast(newest);
          if (liveBroadcastToastTimerRef.current) {
            window.clearTimeout(liveBroadcastToastTimerRef.current);
          }
          liveBroadcastToastTimerRef.current = window.setTimeout(() => {
            setLiveBroadcastToast(null);
            liveBroadcastToastTimerRef.current = null;
          }, 7000);

          if (mix555NoticeSoundRef.current) {
            playNoticeSound(
              mix555NoticeSoundToneRef.current,
              newest.tone === "alert" ? "down" : newest.tone === "important" ? "up" : "flat"
            );
          }

          if (
            typeof window !== "undefined" &&
            "Notification" in window &&
            Notification.permission === "granted"
          ) {
            void showLocalDesktopNotification({
              title: newest.title,
              body: newest.body,
              tag: `broadcast-${newest.id}`.slice(0, 64),
              lang: languageRef.current === "mm" ? "my" : "en",
            });
          }
        }
      },
      () => {
        setBroadcastLoading(false);
      }
    );

    return () => {
      unsub();
      if (liveBroadcastToastTimerRef.current) {
        window.clearTimeout(liveBroadcastToastTimerRef.current);
        liveBroadcastToastTimerRef.current = null;
      }
    };
  }, [firebaseUid, isBroadcastAdmin]);

  const handleCreateBroadcast = async (
    input: CreateBroadcastInput,
    opts?: { sendPush: boolean }
  ): Promise<string | void> => {
    if (!firebaseUid) {
      throw new Error("not-signed-in");
    }
    const created = await createBroadcastNotice(firebaseUid, input);
    broadcastSeenIdsRef.current.add(created.id);

    const mm = languageRef.current === "mm";
    if (!opts?.sendPush) {
      return mm
        ? "Notice ခေါင်းလောင်း၊ Users App နဲ့ Web ဆီ ပို့ပြီးပါပြီ။"
        : "Sent live to Notice Bell, Users App, and Web.";
    }

    const pushRes = await sendBroadcastPush({
      id: created.id,
      title: created.title,
      body: created.body,
      tone: created.tone,
      linkUrl: created.linkUrl,
      senderName: input.senderName,
    });

    if (pushRes.ok) {
      if (pushRes.total === 0) {
        return mm
          ? "Notice ခေါင်းလောင်းနဲ့ App/Web ထဲ ပို့ပြီးပါပြီ (Push စာရင်းသွင်းထားတဲ့စက် မရှိသေးပါ)။"
          : "Sent to Notice Bell and App/Web (no subscribed push devices yet).";
      }
      return mm
        ? `In-App နဲ့ Web Push ပို့ပြီးပါပြီ (${pushRes.sent}/${pushRes.total} စက်)။`
        : `Sent to Notice Bell, App/Web, and Web Push (${pushRes.sent}/${pushRes.total} devices).`;
    }

    if (pushRes.status === 404) {
      return mm
        ? "Notice ခေါင်းလောင်းနဲ့ App/Web ထဲ ပို့ပြီးပါပြီ — Closed-app Push ရဖို့ Worker bundle အသစ်ကို ပြန်တင်ပေးပါ။"
        : "Sent to Notice Bell and App/Web — redeploy the Cloudflare Worker bundle to enable closed-app push.";
    }

    return mm
      ? `Notice ခေါင်းလောင်းနဲ့ App/Web ထဲ ပို့ပြီးပါပြီ (Web Push မရသေး: ${pushRes.error || pushRes.status})။`
      : `Sent to Notice Bell and App/Web (Web Push skipped: ${pushRes.error || pushRes.status}).`;
  };

  const handleToggleBroadcastPin = async (notice: BroadcastNotice) => {
    await updateBroadcastNotice(notice, { pinned: !notice.pinned });
  };

  const handleToggleBroadcastActive = async (notice: BroadcastNotice) => {
    await updateBroadcastNotice(notice, { active: !notice.active });
  };

  const handleDeleteBroadcast = async (noticeId: string) => {
    await deleteBroadcastNotice(noticeId);
    broadcastSeenIdsRef.current.delete(noticeId);
    setLiveBroadcastToast((prev) => (prev?.id === noticeId ? null : prev));
  };

  const handleSelectBroadcastFromBell = (notice: BroadcastNotice) => {
    setReadBroadcastIds((prev) => {
      const next = new Set(prev);
      next.add(notice.id);
      saveReadBroadcastIds(next);
      return next;
    });
    setLiveBroadcastToast((prev) => (prev?.id === notice.id ? null : prev));
  };

  const handleDismissBroadcast = (id: string) => {
    setDismissedBroadcastIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      saveDismissedBroadcastIds(next);
      return next;
    });
    setLiveBroadcastToast((prev) => (prev?.id === id ? null : prev));
  };

  const findOverrideForTeam = (league: string, teamName: string): TeamOverride | undefined => {
    const lk = teamKey(league);
    const tk = teamKey(teamName);
    return teamOverrides.find(
      (ov) =>
        ov.action === "upsert" &&
        teamKey(ov.league) === lk &&
        teamKey(ov.teamName) === tk
    );
  };

  const getTeamBadge = (league: string, teamName: string): "custom" | "edited" | undefined => {
    const ov = findOverrideForTeam(league, teamName);
    if (!ov) return undefined;
    const baseIdx = findLeagueGroupIndex(baseLeagueTeams, league);
    if (baseIdx === -1) return "custom";
    const lookupName = ov.originalName || ov.teamName;
    const existsInBase = baseLeagueTeams[baseIdx].teams.some(
      (t) => teamKey(t.name) === teamKey(lookupName)
    );
    return existsInBase ? "edited" : "custom";
  };

  const openAddTeamModal = (prefillLeague = "", prefillName = "", prefillAliases = "") => {
    setTeamEditorError(null);
    setTeamEditorDraft({
      mode: "add",
      league: prefillLeague || activeTeamLeague || "",
      teamName: prefillName,
      originalName: "",
      aliasesText: prefillAliases,
      hasOverride: false,
    });
    setTeamEditorOpen(true);
  };

  const openEditTeamModal = (league: string, team: TeamName) => {
    const existingOv = findOverrideForTeam(league, team.name);
    setTeamEditorError(null);
    setTeamEditorDraft({
      mode: "edit",
      league,
      teamName: team.name,
      originalName: existingOv?.originalName || team.name,
      aliasesText: team.aliases.join(", "),
      hasOverride: Boolean(existingOv),
      overrideId: existingOv?.id,
    });
    setTeamEditorOpen(true);
  };

  /**
   * Applies a name edit to the tables that are already on screen.
   *
   * The registry merge only reaches the *next* scan, so without this the sheet
   * under the user's eyes kept the old spelling until they scanned again — the
   * "it does not take effect immediately" complaint. Every visible list is
   * rewritten here, including the baseline: leaving the old spelling in the
   * baseline would make the next scan compare a renamed club against itself and
   * report a brand-new fixture.
   *
   * Saved history is deliberately not rewritten. A history entry records what a
   * scan actually found at that moment; editing it would erase the evidence.
   */
  const remapVisibleTables = (overrides: TeamOverride[], leagueRemap?: Map<string, string>) => {
    const remap = buildTeamOverrideRemap(overrides);
    const hasLeagueRemap = Boolean(leagueRemap && leagueRemap.size > 0);
    if (remap.size === 0 && !hasLeagueRemap) return;

    const rewriteList = (list: ScannedMatch[]): ScannedMatch[] =>
      list.map((row) => {
        const homeTeam = remapTeamName(row.homeTeam, remap);
        const awayTeam = remapTeamName(row.awayTeam, remap);
        const nextLeague = hasLeagueRemap ? leagueRemap!.get(teamKey(row.league)) : undefined;
        const league = nextLeague && nextLeague !== row.league ? nextLeague : row.league;
        return homeTeam === row.homeTeam && awayTeam === row.awayTeam && league === row.league
          ? row
          : { ...row, league, homeTeam, awayTeam };
      });

    const rewriteFormat = <T extends { homeTeam: string; awayTeam: string }>(item: T): T => {
      const homeTeam = remapTeamName(item.homeTeam, remap);
      const awayTeam = remapTeamName(item.awayTeam, remap);
      return homeTeam === item.homeTeam && awayTeam === item.awayTeam
        ? item
        : { ...item, homeTeam, awayTeam };
    };

    const nextLocal = rewriteList(localScanned);
    const nextOnline = rewriteList(onlineScanned);
    const nextMix555 = rewriteList(mix555Scanned);
    const localDirty = nextLocal.some((row, i) => row !== localScanned[i]);
    const onlineDirty = nextOnline.some((row, i) => row !== onlineScanned[i]);
    const mix555Dirty = nextMix555.some((row, i) => row !== mix555Scanned[i]);

    if (localDirty) {
      setLocalScanned(nextLocal);
      scheduleLocalStorageWrite("odds_local_scanned", JSON.stringify(nextLocal));
      safeSetLocalStorage("odds_local_scanned_at", String(Date.now()));
    }
    if (onlineDirty) {
      setOnlineScanned(nextOnline);
      scheduleLocalStorageWrite("odds_online_scanned", JSON.stringify(nextOnline));
    }
    if (mix555Dirty) {
      setMix555Scanned(nextMix555);
      scheduleLocalStorageWrite("odds_mix555_scanned", JSON.stringify(nextMix555));
      safeSetLocalStorage("odds_mix555_scanned_at", String(Date.now()));
    }

    if (localBaseline) {
      const nextBase = rewriteList(localBaseline);
      if (nextBase.some((row, i) => row !== localBaseline[i])) {
        setLocalBaseline(nextBase);
        safeSetLocalStorage("odds_local_baseline", JSON.stringify(nextBase));
      }
    }
    if (onlineBaseline) {
      const nextBase = rewriteList(onlineBaseline);
      if (nextBase.some((row, i) => row !== onlineBaseline[i])) {
        setOnlineBaseline(nextBase);
        safeSetLocalStorage("odds_online_baseline", JSON.stringify(nextBase));
      }
    }
    if (mix555Baseline) {
      const nextBase = rewriteList(mix555Baseline);
      if (nextBase.some((row, i) => row !== mix555Baseline[i])) {
        setMix555Baseline(nextBase);
        safeSetLocalStorage("odds_mix555_baseline", JSON.stringify(nextBase));
      }
    }

    if (result) {
      const nextMatches = result.matches.map(rewriteFormat);
      if (nextMatches.some((row, i) => row !== result.matches[i])) {
        const nextResult = { ...result, matches: nextMatches };
        setResult(nextResult);
        safeSetLocalStorage("odds_compare_result", JSON.stringify(nextResult));
      }
    }
  };

  const applyLocalOverride = (nextList: TeamOverride[], leagueRemap?: Map<string, string>) => {
    setTeamOverrides(nextList);
    if (firebaseUid) writeCachedTeamOverrides(firebaseUid, nextList);
    remapVisibleTables(nextList, leagueRemap);
  };

  /**
   * Photograph of every table an edit can rewrite.
   *
   * A save now closes the dialog straight away and writes to Firestore behind
   * the user's back. If that write fails, the tables have to go back exactly as
   * they were — and the remap is one-way, so the old rows cannot be recomputed
   * from the new ones. Keeping a copy is what makes the rollback honest.
   */
  const captureTableSnapshot = () => ({
    localScanned,
    onlineScanned,
    localBaseline,
    onlineBaseline,
    result,
  });

  const restoreTableSnapshot = (snap: ReturnType<typeof captureTableSnapshot>) => {
    setLocalScanned(snap.localScanned);
    setOnlineScanned(snap.onlineScanned);
    setLocalBaseline(snap.localBaseline);
    setOnlineBaseline(snap.onlineBaseline);
    setResult(snap.result);
    if (snap.result) {
      safeSetLocalStorage("odds_compare_result", JSON.stringify(snap.result));
    } else {
      safeRemoveLocalStorage("odds_compare_result");
    }
    scheduleLocalStorageWrite("odds_local_scanned", JSON.stringify(snap.localScanned));
    if (snap.localScanned.length > 0) {
      safeSetLocalStorage("odds_local_scanned_at", String(Date.now()));
    } else {
      safeRemoveLocalStorage("odds_local_scanned_at");
    }
    scheduleLocalStorageWrite("odds_online_scanned", JSON.stringify(snap.onlineScanned));
    if (snap.localBaseline) {
      safeSetLocalStorage("odds_local_baseline", JSON.stringify(snap.localBaseline));
    }
    if (snap.onlineBaseline) {
      safeSetLocalStorage("odds_online_baseline", JSON.stringify(snap.onlineBaseline));
    }
  };

  /** Briefly shows a toast; the timer for the previous one is left to expire. */
  const flashToast = (message: string, ms = 2800) => {
    setToastMsg(message);
    setTimeout(() => setToastMsg(null), ms);
  };

  const handleSaveTeamOverride = async (payload: {
    league: string;
    teamName: string;
    originalName: string;
    aliases: string[];
    overrideId?: string;
    previousLeague?: string;
  }) => {
    if (!firebaseUid) {
      setTeamEditorError(
        language === "mm"
          ? "အရင်ဆုံး Google Account ဝင်ပေးပါ။"
          : "Please sign in with Google first."
      );
      return;
    }
    setTeamEditorSaving(true);
    setTeamEditorError(null);

    const prevLeague = payload.previousLeague?.trim() || "";
    const movingLeague = Boolean(prevLeague && teamKey(prevLeague) !== teamKey(payload.league));
    const oldBaseName = payload.originalName || payload.teamName;
    const oldBaseIdx = movingLeague ? findLeagueGroupIndex(baseLeagueTeams, prevLeague) : -1;
    const oldInBase =
      movingLeague &&
      oldBaseIdx >= 0 &&
      baseLeagueTeams[oldBaseIdx].teams.some((t) => teamKey(t.name) === teamKey(oldBaseName));
    const nowMs = Date.now();

    // Write the optimistic entry first and let Firestore catch up. When moving a
    // club to a different league, also clear the old slot so no duplicate stays behind.
    const optimisticNewId = movingLeague
      ? buildTeamOverrideId(payload.league, payload.teamName)
      : payload.overrideId || buildTeamOverrideId(payload.league, payload.teamName);
    const optimistic: TeamOverride = {
      id: optimisticNewId,
      ownerId: firebaseUid,
      action: "upsert",
      league: payload.league,
      teamName: payload.teamName,
      originalName: movingLeague ? "" : payload.originalName,
      aliases: payload.aliases,
      updatedAtMs: nowMs,
    };
    const oldDeleteId =
      movingLeague && oldInBase
        ? payload.overrideId || buildTeamOverrideId(prevLeague, oldBaseName)
        : undefined;
    const optimisticDelete: TeamOverride | null =
      movingLeague && oldInBase && oldDeleteId
        ? {
            id: oldDeleteId,
            ownerId: firebaseUid,
            action: "delete",
            league: prevLeague,
            teamName: oldBaseName,
            originalName: oldBaseName,
            aliases: [],
            updatedAtMs: nowMs - 1,
          }
        : null;

    const previousOverrides = teamOverrides;
    const previousTables = captureTableSnapshot();

    const matchedBadgeFile = findLeagueBadgeFile(payload.league);
    if (matchedBadgeFile) rememberLeagueBadge(payload.league, matchedBadgeFile);

    const dropIds = new Set<string>([optimistic.id]);
    if (movingLeague && payload.overrideId) dropIds.add(payload.overrideId);
    if (optimisticDelete) dropIds.add(optimisticDelete.id);
    const nextOptimisticList = [
      ...previousOverrides.filter((item) => !dropIds.has(item.id)),
      ...(optimisticDelete ? [optimisticDelete] : []),
      optimistic,
    ];
    applyLocalOverride(nextOptimisticList);
    setTeamEditorOpen(false);
    setTeamEditorSaving(false);
    flashToast(
      language === "mm"
        ? movingLeague
          ? `"${payload.teamName}" ကို "${payload.league}" သို့ ပြောင်းနေသည်…`
          : `"${payload.teamName}" ကို သိမ်းနေသည်…`
        : movingLeague
        ? `Moving "${payload.teamName}" to "${payload.league}"…`
        : `Saving "${payload.teamName}"…`,
      6000
    );

    try {
      const saved = await saveTeamOverride(
        firebaseUid,
        {
          action: "upsert",
          league: payload.league,
          teamName: payload.teamName,
          originalName: movingLeague ? "" : payload.originalName,
          aliases: payload.aliases,
        },
        movingLeague ? undefined : payload.overrideId
      );
      let savedDelete: TeamOverride | null = null;
      if (movingLeague) {
        if (oldInBase) {
          savedDelete = await saveTeamOverride(
            firebaseUid,
            {
              action: "delete",
              league: prevLeague,
              teamName: oldBaseName,
              originalName: oldBaseName,
              aliases: [],
            },
            oldDeleteId
          );
        } else if (payload.overrideId && payload.overrideId !== saved.id) {
          await removeTeamOverride(firebaseUid, payload.overrideId);
        }
      }
      const removeIds = new Set<string>([saved.id, optimistic.id]);
      if (movingLeague && payload.overrideId) removeIds.add(payload.overrideId);
      if (savedDelete) removeIds.add(savedDelete.id);
      if (optimisticDelete) removeIds.add(optimisticDelete.id);
      applyLocalOverride([
        ...previousOverrides.filter((item) => !removeIds.has(item.id)),
        ...(savedDelete ? [savedDelete] : []),
        saved,
      ]);
      flashToast(
        language === "mm"
          ? movingLeague
            ? `"${saved.teamName}" ကို "${saved.league}" သို့ ပြောင်းသိမ်းပြီးပါပြီ`
            : `"${saved.teamName}" ကို သိမ်းပြီးပါပြီ (ဖုန်း/PC sync ပြီး)`
          : movingLeague
          ? `Moved "${saved.teamName}" to "${saved.league}"`
          : `Saved "${saved.teamName}" (synced)`
      );
    } catch (err) {
      // Nothing reached Firestore, so the screen must not keep claiming it did.
      setTeamOverrides(previousOverrides);
      if (firebaseUid) writeCachedTeamOverrides(firebaseUid, previousOverrides);
      restoreTableSnapshot(previousTables);
      flashToast(
        language === "mm"
          ? "မသိမ်းနိုင်ပါ — ပြောင်းလဲမှုကို ပြန်ဖျက်လိုက်ပါပြီ"
          : "Could not save — the change was rolled back",
        4000
      );
      setTeamEditorError(err instanceof Error ? err.message : String(err));
      setTeamEditorOpen(true);
    }
  };

  const handleAutoFillTeamEditor = async (
    league: string,
    teamName: string
  ): Promise<{ league: string; teamName: string; aliasesText: string }> => {
    const providerToUse =
      apiProvider === "openrouter"
        ? "openrouter"
        : teamProviderInfo?.serverOpenRouterConfigured && !geminiApiKey.trim()
          ? "openrouter"
          : apiProvider;
    const keyForProvider = providerToUse === "openrouter" ? "" : geminiApiKey.trim();

    const liveHints: Array<{ league: string; country?: string; teams: string[] }> = [];
    if (liveDay) {
      const leagueMeta = new Map<string, { name: string; country?: string }>();
      for (const l of liveDay.leagues) leagueMeta.set(l.id, { name: l.name, country: l.country });
      const teamsByLeague = new Map<string, Set<string>>();
      for (const m of liveDay.matches) {
        let bucket = teamsByLeague.get(m.leagueId);
        if (!bucket) {
          bucket = new Set<string>();
          teamsByLeague.set(m.leagueId, bucket);
        }
        if (m.home?.name) bucket.add(m.home.name);
        if (m.away?.name) bucket.add(m.away.name);
      }
      for (const [leagueId, teamSet] of teamsByLeague.entries()) {
        if (liveHints.length >= 60) break;
        const meta = leagueMeta.get(leagueId);
        if (!meta?.name || teamSet.size === 0) continue;
        liveHints.push({
          league: meta.name,
          country: meta.country,
          teams: Array.from(teamSet).slice(0, 40),
        });
      }
    }

    const response = await apiFetch("/api/resolve-missing-teams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [{ league: league.trim(), teamName: teamName.trim() }],
        liveHints,
        apiProvider: providerToUse,
        customApiKey: keyForProvider,
        ...(providerToUse === "openrouter"
          ? { openRouterEntries: serializeOpenRouterConnections(openRouterConnections) }
          : {}),
      }),
    });
    const { data, raw } = await readJson(response);
    if (!response.ok || !data) throw new Error(data?.error || describeBadResponse(response, raw));
    const entry = Array.isArray(data.teams) ? data.teams[0] : null;
    if (!entry) {
      throw new Error(
        language === "mm"
          ? "AI မှ အသင်းအချက်အလက် မရရှိပါ။"
          : "The AI returned no suggestion for this team."
      );
    }
    const nextLeague = String(entry.league || league).trim();
    const nextBurmese = String(entry.burmese || teamName).trim();
    const engName = String(entry.name || "").trim();
    const rawAliases = Array.isArray(entry.aliases)
      ? entry.aliases.map((a: unknown) => String(a || "").trim()).filter(Boolean)
      : [];
    const mergedAliases = parseAliasesInput(
      [teamName, engName, ...rawAliases].filter(Boolean).join(", "),
      nextBurmese
    );
    return {
      league: nextLeague,
      teamName: nextBurmese,
      aliasesText: mergedAliases.join(", "),
    };
  };

  const handleDeleteTeamOverride = async (payload: {
    league: string;
    teamName: string;
    originalName: string;
    overrideId?: string;
  }) => {
    if (!firebaseUid) return;
    setTeamEditorSaving(true);
    setTeamEditorError(null);

    const baseIdx = findLeagueGroupIndex(baseLeagueTeams, payload.league);
    const baseName = payload.originalName || payload.teamName;
    const inBase =
      baseIdx >= 0 &&
      baseLeagueTeams[baseIdx].teams.some((t) => teamKey(t.name) === teamKey(baseName));
    const docId = payload.overrideId || buildTeamOverrideId(payload.league, baseName);

    // Same reasoning as saving: the list this UI shows is already decided, so
    // closing first and writing afterwards is what the user expects.
    const previousOverrides = teamOverrides;
    const previousTables = captureTableSnapshot();

    if (!inBase && payload.overrideId) {
      applyLocalOverride(previousOverrides.filter((item) => item.id !== payload.overrideId));
    } else {
      applyLocalOverride([
        ...previousOverrides.filter((item) => item.id !== docId),
        {
          id: docId,
          ownerId: firebaseUid,
          action: "delete",
          league: payload.league,
          teamName: baseName,
          originalName: payload.originalName,
          aliases: [],
          updatedAtMs: Date.now(),
        },
      ]);
    }
    setTeamEditorOpen(false);
    setTeamEditorSaving(false);
    flashToast(
      language === "mm"
        ? `"${payload.teamName}" ကို ဖယ်ရှားနေသည်…`
        : `Removing "${payload.teamName}"…`,
      6000
    );

    try {
      if (!inBase && payload.overrideId) {
        await removeTeamOverride(firebaseUid, payload.overrideId);
      } else {
        const saved = await saveTeamOverride(
          firebaseUid,
          {
            action: "delete",
            league: payload.league,
            teamName: baseName,
            originalName: payload.originalName,
            aliases: [],
          },
          docId
        );
        applyLocalOverride([
          ...previousOverrides.filter((item) => item.id !== saved.id && item.id !== docId),
          saved,
        ]);
      }
      flashToast(
        language === "mm"
          ? `"${payload.teamName}" ကို ဖယ်ရှားပြီးပါပြီ`
          : `Removed "${payload.teamName}"`
      );
    } catch (err) {
      setTeamOverrides(previousOverrides);
      if (firebaseUid) writeCachedTeamOverrides(firebaseUid, previousOverrides);
      restoreTableSnapshot(previousTables);
      flashToast(
        language === "mm"
          ? "မဖယ်ရှားနိုင်ပါ — ပြောင်းလဲမှုကို ပြန်ဖျက်လိုက်ပါပြီ"
          : "Could not remove — the change was rolled back",
        4000
      );
      setTeamEditorError(err instanceof Error ? err.message : String(err));
      setTeamEditorOpen(true);
    }
  };

  const handleResetTeamOverride = async (overrideId: string) => {
    if (!firebaseUid) return;
    setTeamEditorSaving(true);
    setTeamEditorError(null);

    const previousOverrides = teamOverrides;
    const previousTables = captureTableSnapshot();

    applyLocalOverride(previousOverrides.filter((item) => item.id !== overrideId));
    setTeamEditorOpen(false);
    setTeamEditorSaving(false);
    flashToast(language === "mm" ? "မူလအတိုင်း ပြန်ထားနေသည်…" : "Restoring…", 6000);

    try {
      await removeTeamOverride(firebaseUid, overrideId);
      flashToast(
        language === "mm" ? "မူလစာရင်းအတိုင်း ပြန်ထားပြီးပါပြီ" : "Restored base registry entry",
        2600
      );
    } catch (err) {
      setTeamOverrides(previousOverrides);
      writeCachedTeamOverrides(firebaseUid, previousOverrides);
      restoreTableSnapshot(previousTables);
      flashToast(
        language === "mm"
          ? "မပြန်ထားနိုင်ပါ — ပြောင်းလဲမှုကို ပြန်ဖျက်လိုက်ပါပြီ"
          : "Could not restore — the change was rolled back",
        4000
      );
      setTeamEditorError(err instanceof Error ? err.message : String(err));
      setTeamEditorOpen(true);
    }
  };

  const handleQuickAddMissingTeam = async (league: string, teamName: string) => {
    const matched = findMatchingLeague(league, leagueTeamsRef.current);
    const targetLeague = matched ? matched.league : normalizeTeamKey(league);
    if (!targetLeague) {
      openAddTeamModal("", teamName);
      return;
    }
    if (!firebaseUid) {
      openAddTeamModal(targetLeague, teamName);
      return;
    }
    const key = `${teamKey(targetLeague)}::${teamKey(teamName)}`;
    setQuickAddingKey(key);
    try {
      const saved = await saveTeamOverride(firebaseUid, {
        action: "upsert",
        league: targetLeague,
        teamName,
        originalName: "",
        aliases: [],
      });
      applyLocalOverride([...teamOverrides.filter((item) => item.id !== saved.id), saved]);
      setToastMsg(
        language === "mm"
          ? `"${saved.teamName}" ကို ${saved.league} ထဲ ထည့်ပြီးပါပြီ`
          : `Added "${saved.teamName}" to ${saved.league}`
      );
      setTimeout(() => setToastMsg(null), 2800);
    } catch {
      setToastMsg(
        language === "mm" ? "အသင်းထည့်မရပါ — ထပ်စမ်းပါ" : "Could not add team"
      );
      setTimeout(() => setToastMsg(null), 3000);
    } finally {
      setQuickAddingKey(null);
    }
  };

  /**
   * Saves the spelling a sheet printed as an alias of the registry team it was
   * corrected to. `saveTeamOverride` replaces the override entry outright, so
   * the existing aliases are carried forward — otherwise remembering one
   * spelling would forget every other one the team already accepted.
   *
   * The override's document ID is derived from `league::originalName`, so the
   * original name of an existing override has to be reused. Passing the team's
   * current canonical name instead created a second document for the same club
   * and left the first one behind.
   *
   * This is what makes a name fix stick: the server merges these overrides into
   * the registry before it corrects a scan, so the next sheet is read right
   * without anyone retyping it.
   */
  const resolveScanTeamEntry = (
    rawName: string,
    rawLeague: string
  ): { group: LeagueTeamNames; team: TeamName } | null => {
    const cleanName = normalizeTeamKey(rawName);
    if (!cleanName) return null;
    const key = teamKey(cleanName);
    const skel = comparisonSkeleton(cleanName);
    const scopedGroup = findLeagueGroupCached(rawLeague, leagueTeams);
    if (scopedGroup) {
      const hit = scopedGroup.teams.find(
        (t) =>
          [t.name, ...(t.aliases || [])].some(
            (sp) =>
              teamKey(sp) === key ||
              (skel.length >= 2 && comparisonSkeleton(sp) === skel)
          )
      );
      if (hit) return { group: scopedGroup, team: hit };
    }
    // Fall back to exact global lookup when unambiguous.
    const matches: Array<{ group: LeagueTeamNames; team: TeamName }> = [];
    for (const grp of leagueTeams) {
      const hit = grp.teams.find((t) =>
        [t.name, ...(t.aliases || [])].some(
          (sp) =>
            teamKey(sp) === key ||
            (skel.length >= 2 && comparisonSkeleton(sp) === skel)
        )
      );
      if (hit) matches.push({ group: grp, team: hit });
    }
    return matches.length === 1 ? matches[0] : null;
  };

  const openEditForScannedName = (rawName: string, rawLeague: string) => {
    const entry = resolveScanTeamEntry(rawName, rawLeague);
    if (entry) {
      openEditTeamModal(entry.group.league, entry.team);
    } else {
      setScanAliasTarget({ league: rawLeague, scannedName: rawName });
    }
  };

  const handleSaveAlias = async (
    scannedName: string,
    targetName: string,
    targetLeague?: string
  ) => {
    let target: { group: LeagueTeamNames; team: TeamName } | null = null;
    if (targetLeague) {
      const grp = findLeagueGroupCached(targetLeague, leagueTeams);
      const tKey = teamKey(targetName);
      const foundTeam = grp?.teams.find((t) => teamKey(t.name) === tKey);
      if (grp && foundTeam) target = { group: grp, team: foundTeam };
    }
    if (!target) {
      target = findTeamEntryByName(targetName, leagueTeams);
    }
    if (!target) return;

    const pending = buildAliasSaveInput(scannedName, target.team);
    if ("error" in pending) return;

    if (!firebaseUid) {
      openEditTeamModal(target.group.league, target.team);
      return;
    }

    const existing = findOverrideForTeam(target.group.league, target.team.name);
    const key = `alias::${teamKey(target.group.league)}::${teamKey(targetName)}`;
    setAliasSavingKey(key);
    try {
      const saved = await saveTeamOverride(
        firebaseUid,
        {
          action: "upsert",
          league: target.group.league,
          teamName: target.team.name,
          originalName: existing?.originalName || target.team.name,
          aliases: pending.aliases,
        },
        existing?.id
      );
      applyLocalOverride([...teamOverrides.filter((item) => item.id !== saved.id), saved]);
      setToastMsg(
        language === "mm"
          ? `"${scannedName}" ကို "${saved.teamName}" အဖြစ် မှတ်ထားပြီးပါပြီ`
          : `Remembered "${scannedName}" as "${saved.teamName}"`
      );
      setTimeout(() => setToastMsg(null), 2800);
    } catch {
      setToastMsg(
        language === "mm" ? "မှတ်မထားနိုင်ပါ — နောက်မှ ပြန်ကြိုးစားပါ" : "Could not remember the name"
      );
      setTimeout(() => setToastMsg(null), 3000);
    } finally {
      setAliasSavingKey(null);
    }
  };

  useEffect(() => {
    if (isCheckingAuth || needsAuth) return;
    let active = true;
    apiFetch("/api/team-name-providers")
      .then((response) => (response.ok ? readJson(response) : null))
      .then((result: any) => {
        const data = result?.data;
        if (!active || !data?.ok) return;
        setTeamProviderInfo({
          defaultProvider: data.defaultProvider === "openrouter" ? "openrouter" : "gemini",
          serverOpenRouterConfigured: Boolean(data.serverOpenRouterConfigured),
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isCheckingAuth, needsAuth]);

  const runGenerateTeamSuggestions = async (providerOverride?: "gemini" | "openrouter") => {
    const league = teamListLeague.trim();
    if (!league) {
      setTeamGenerationError(language === "mm" ? "လိဂ်အမည်ကို အရင်ဖြည့်ပါ။" : "Enter a league name first.");
      return;
    }
    // Honor the user's explicit OpenRouter selection (and custom OpenRouter key)
    // in Settings; only auto-switch to server OpenRouter when the user has not
    // provided their own Gemini key.
    const providerToUse =
      providerOverride ||
      (apiProvider === "openrouter"
        ? "openrouter"
        : teamProviderInfo?.serverOpenRouterConfigured && !geminiApiKey.trim()
          ? "openrouter"
          : apiProvider);
    const keyForProvider = providerToUse === "openrouter" ? "" : geminiApiKey.trim();
    setTeamGenerationLoading(true);
    setTeamGenerationError(null);
    setTeamSaveError(null);
    setTeamSaveMessage(null);
    try {
      // Stop before the browser or a proxy reports an opaque network error.
      // The server already answers inside this budget, so an empty timeout
      // here always becomes a readable message in the Team Names panel.
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 55_000);
      let response: Response;
      try {
        response = await apiFetch("/api/generate-team-names", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            league,
            season: teamListSeason.trim(),
            apiProvider: providerToUse,
            customApiKey: keyForProvider,
            ...(providerToUse === "openrouter"
              ? { openRouterEntries: serializeOpenRouterConnections(openRouterConnections) }
              : {}),
          }),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeout);
      }
      const { data, raw } = await readJson(response);
      if (!response.ok || !data) throw new Error(data?.error || describeBadResponse(response, raw));
      if (!Array.isArray(data.teams) || !data.teams.length) throw new Error(language === "mm" ? "AI မှ အသင်းစာရင်း မရရှိပါ။" : "The AI returned no teams.");
      const generatedLeague = String(data.league || league);
      setTeamListLeague(generatedLeague);
      setTeamSuggestionsLeague(generatedLeague);
      setTeamSuggestionsSeason(String(data.season || ""));
      setTeamSuggestions(data.teams.map((team: any) => ({
        name: String(team.name || ""),
        burmese: String(team.burmese || ""),
        aliases: Array.isArray(team.aliases)
          ? team.aliases.map(String).map(normalizeTeamKey).filter(Boolean)
          : String(team.aliases || "").split(/[;,]/).map(normalizeTeamKey).filter(Boolean),
      })));
    } catch (err: any) {
      if (err?.name === "AbortError") {
        setTeamGenerationError(
          language === "mm"
            ? "AI မှ ၄၂ စက္ကန့်အတွင်း အသင်းစာရင်း မရလာပါ။ ထပ်မံကြိုးစားပါ သို့မဟုတ် ဆက်တင်မှာ အခြား AI ဝန်ဆောင်မှုကို ရွေးပါ။"
            : "The AI did not return a team list within 42 seconds. Try again or switch the AI provider in Settings."
        );
      } else {
        setTeamGenerationError(err?.message || (language === "mm" ? "စာရင်းထုတ်ရာတွင် အမှားဖြစ်သည်။" : "Could not generate the team list."));
      }
    } finally {
      setTeamGenerationLoading(false);
    }
  };

  const generateTeamSuggestions = async (providerOverride?: "gemini" | "openrouter") => {
    const league = teamListLeague.trim();
    if (!league) {
      setTeamGenerationError(language === "mm" ? "လိဂ်အမည်ကို အရင်ဖြည့်ပါ။" : "Enter a league name first.");
      return;
    }
    if (teamSuggestions.length > 0) {
      setConfirmRequest({
        title: language === "mm" ? "အသင်းစာရင်း အစားထိုးမည်လား?" : "Replace the team list?",
        description:
          language === "mm"
            ? `လက်ရှိ ရေးထားသော အသင်း ${teamSuggestions.length} သင်း၏ စာရင်းကို AI အကြံပြုစာရင်းအသစ်ဖြင့် အစားထိုးမည်ဖြစ်သည်။`
            : `The current draft of ${teamSuggestions.length} team${teamSuggestions.length === 1 ? "" : "s"} will be replaced with a new AI-generated list.`,
        confirmLabel: language === "mm" ? "အစားထိုးမည်" : "Replace list",
        cancelLabel: language === "mm" ? "မလုပ်တော့ပါ" : "Cancel",
        tone: "primary",
        icon: <Sparkles className="h-5 w-5" />,
        onConfirm: () => {
          void runGenerateTeamSuggestions(providerOverride);
        },
      });
      return;
    }
    await runGenerateTeamSuggestions(providerOverride);
  };

  const changeTeamSaveMode = (mode: "auto" | "key" | "open") => {
    setTeamSaveMode(mode);
    setTeamSaveError(null);
    try {
      localStorage.setItem(TEAM_SAVE_MODE_KEY, mode);
    } catch {}
  };

  const handleGoogleSheetsSignIn = async () => {
    if (googleAuthLoading) return;
    setGoogleAuthLoading(true);
    setTeamSaveError(null);
    setAuthNotice(null);
    let redirecting = false;
    try {
      const result = await signInWithGoogleSheets();
      if (result.status === "redirecting") {
        // The page is navigating to Google and back; keep the button in its
        // loading state until the redirect takes over.
        redirecting = true;
        return;
      }
      setGoogleAuthUser(result.user);
      setGoogleAccessToken(result.accessToken);
      setNeedsAuth(false);
      setIsCheckingAuth(false);
    } catch (err) {
      const msg = googleSignInErrorMessage(err, language);
      setTeamSaveError(msg);
      setAuthNotice(msg);
    } finally {
      if (!redirecting) setGoogleAuthLoading(false);
    }
  };

  const handleGoogleSheetsSignOut = async () => {
    setTeamSaveError(null);
    setAuthNotice(null);
    try {
      await signOutGoogleSheets();
    } catch {}
    setGoogleAuthUser(null);
    setGoogleAccessToken(null);
    setNeedsAuth(true);
  };

  /** Sign-out always asks first: on a phone the sidebar profile and the header
   *  avatar sit next to normal taps, and an accidental sign-out costs a full
   *  Google re-login. */
  const requestGoogleSignOut = () => {
    setConfirmRequest({
      title: language === "mm" ? "Google အကောင့်မှ ထွက်မည်လား?" : "Sign out of Google?",
      description:
        language === "mm"
          ? "ထွက်လိုက်လျှင် ဒီစက်ပေါ်ရှိ Google Sheet ချိတ်ဆက်မှု ပြတ်သွားပြီး၊ ပြန်အသုံးပြုရန် Google ဖြင့် ထပ်ဝင်ရပါမည်။ သိမ်းထားသော ကြေးစာရွက်၊ မှတ်တမ်းနှင့် အသင်းစာရင်းများ မပျက်သွားပါ။"
          : "The Google Sheet connection on this device will be disconnected and you will need to sign in again to keep scanning. Your saved scans, history and team lists are not deleted.",
      confirmLabel: language === "mm" ? "ထွက်မည်" : "Sign out",
      cancelLabel: language === "mm" ? "မထွက်တော့ပါ" : "Stay signed in",
      tone: "danger",
      icon: <LogOut className="h-5 w-5" />,
      onConfirm: () => void handleGoogleSheetsSignOut(),
    });
  };

  const handleCreateGoogleSheet = async () => {
    const token = getGoogleSheetsAccessToken();
    if (!token) {
      setGoogleAccessToken(null);
      setNeedsAuth(true);
      setAuthNotice(language === "mm" ? "အရင်ဆုံး Google ဖြင့် Sign in ဝင်ပါ။" : "Please sign in with Google first.");
      return;
    }
    if (creatingGoogleSheet) return;
    setCreatingGoogleSheet(true);
    setTeamSaveError(null);
    try {
      const created = await createTeamRegistrySpreadsheet(token, "Football Team Names Registry");
      setGoogleSpreadsheetRef(created.spreadsheetUrl);
      try {
        localStorage.setItem(GOOGLE_SPREADSHEET_REF_KEY, created.spreadsheetUrl);
      } catch {}
    } catch (err: any) {
      if (err instanceof GoogleAuthExpiredError) {
        clearGoogleSheetsAccessToken();
        setGoogleAccessToken(null);
        setNeedsAuth(true);
        setAuthNotice(err.message);
      }
      setTeamSaveError(String(err?.message || (language === "mm" ? "Google Sheet အသစ် ဖန်တီး၍ မရပါ။" : "Could not create a new Google Sheet.")));
    } finally {
      setCreatingGoogleSheet(false);
    }
  };

  const handleCopyTeamSuggestionsCsv = async () => {
    const league = teamSuggestionsLeague.trim();
    if (!league || !teamSuggestions.length) return;
    const csvEscape = (val: string) => (/[",\n\r]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val);
    const lines = ["league,team,alias"];
    for (const team of teamSuggestions) {
      const canonical = team.burmese.trim() || team.name.trim();
      if (!canonical) continue;
      const allAliases = [team.name.trim(), ...team.aliases.map((a) => a.trim())]
        .filter((a, idx, arr) => a && a.toLocaleLowerCase() !== canonical.toLocaleLowerCase() && arr.findIndex((x) => x.toLocaleLowerCase() === a.toLocaleLowerCase()) === idx);
      for (const alias of allAliases) {
        lines.push(`${csvEscape(league)},${csvEscape(canonical)},${csvEscape(alias)}`);
      }
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedSheetCsv(true);
      setTimeout(() => setCopiedSheetCsv(false), 2200);
    } catch {
      setTeamSaveError(language === "mm" ? "CSV ကို Copy ကူးမရပါ။" : "Could not copy CSV.");
    }
  };

  const saveApprovedTeamSuggestions = async () => {
    const league = teamSuggestionsLeague.trim();
    const cleanTeams = teamSuggestions.map((team) => ({
      name: team.name.trim(),
      burmese: team.burmese.trim(),
      aliases: team.aliases.map((alias) => alias.trim()).filter(Boolean),
    }));
    const seen = new Set<string>();
    const invalid = cleanTeams.some((team) => {
      const key = team.name.toLocaleLowerCase();
      if (!team.name || !team.burmese || seen.has(key)) return true;
      seen.add(key);
      return false;
    });

    if (teamSheetSaveChannel === "google") {
      const token = getGoogleSheetsAccessToken();
      if (!token) {
        setGoogleAccessToken(null);
        setNeedsAuth(true);
        setAuthNotice(
          language === "mm"
            ? "Google Sheet ထဲ တိုက်ရိုက်သိမ်းရန် Google Account ဖြင့် Sign in ဝင်ပါ။"
            : "Sign in with your Google Account to save directly to Google Sheets."
        );
        return;
      }
      const sheetId = extractSpreadsheetId(googleSpreadsheetRef);
      if (!sheetId) {
        setTeamSaveError(
          language === "mm"
            ? "သိမ်းမည့် Google Sheet လိပ်စာ (docs.google.com/spreadsheets/d/...) ကို ထည့်ပါ — သို့မဟုတ် “Sheet အသစ် ဖန်တီးမည်” ကို နှိပ်ပါ။"
            : "Paste a Google Sheet URL (docs.google.com/spreadsheets/d/...) or click “Create new Sheet”."
        );
        return;
      }
      if (!league || invalid || !teamSuggestions.length) {
        setTeamSaveError(
          language === "mm"
            ? "လိဂ်နှင့် အသင်းတိုင်း၏ အင်္ဂလိပ်/မြန်မာအမည် နှစ်မျိုးလုံး ဖြည့်ထားရမည်။"
            : "Every team needs both an English and a Burmese name, plus the league."
        );
        return;
      }
      if (teamSaveFocusedRef.current) return;
      teamSaveFocusedRef.current = true;
      setTeamSaveFocused(true);
      setTeamSaveLoading(true);
      setTeamSaveError(null);
      try {
        localStorage.setItem(GOOGLE_SPREADSHEET_REF_KEY, googleSpreadsheetRef.trim());
      } catch {}
      try {
        const result = await saveTeamNamesViaGoogleSheetsApi(token, googleSpreadsheetRef, league, cleanTeams);
        setLastSavedSheetUrl(result.spreadsheetUrl);
        setTeamSaveMessage(
          language === "mm"
            ? `"${result.spreadsheetTitle}" Google Sheet ထဲသိမ်းပြီးပါပြီ — အသင်း ${result.addedTeams} သင်း၊ အခြားအမည် ${result.addedAliases} ခု အသစ်ထည့်ခဲ့သည်။`
            : `Saved to "${result.spreadsheetTitle}" — added ${result.addedTeams} teams and ${result.addedAliases} alternate names.`
        );
        setTeamSaveDialogOpen(false);
      } catch (err: any) {
        if (err instanceof GoogleAuthExpiredError) {
          clearGoogleSheetsAccessToken();
          setGoogleAccessToken(null);
          setNeedsAuth(true);
          setAuthNotice(err.message);
        }
        setTeamSaveError(String(err?.message || (language === "mm" ? "Google Sheet ထဲသိမ်းမရပါ။" : "Could not save to Google Sheet.")));
      } finally {
        setTeamSaveLoading(false);
        teamSaveFocusedRef.current = false;
        setTeamSaveFocused(false);
      }
      return;
    }

    const customWebAppUrl = teamWebAppUrl.trim();
    if (!sheetWebAppConfigured && !customWebAppUrl) {
      setTeamSaveError(
        language === "mm"
          ? "Apps Script Web App လိပ်စာ (https://script.google.com/macros/s/.../exec) ကို ထည့်ပါ — သို့မဟုတ် Google Sign-In ဖြင့် တိုက်ရိုက်သိမ်းပါ။"
          : "Enter your Apps Script Web App URL (https://script.google.com/macros/s/.../exec), or switch to Google Sign-In."
      );
      return;
    }
    // "key" here means the user chose to type one; the server's own token is
    // sent by the route and never asked for.
    const keyRequired = effectiveTeamSaveMode === "key" && !teamUnlockToken;
    if (!league || invalid || (keyRequired && !teamSaveToken.trim()) || !teamSuggestions.length) {
      // The dialog names its own missing piece: a blank key looks like a dead
      // button otherwise.
      setTeamSaveError(
        keyRequired && !teamSaveToken.trim()
          ? language === "mm" ? "အတည်ပြုသော့ ထည့်ပါ — သို့မဟုတ် “သော့မပါဘဲ သိမ်းမည်” ကို ရွေးပါ။" : "Enter the approval key — or pick “Save without a key”."
          : language === "mm" ? "လိဂ်နှင့် အသင်းတိုင်း၏ အင်္ဂလိပ်/မြန်မာအမည် နှစ်မျိုးလုံး ဖြည့်ထားရမည်။" : "Every team needs both an English and a Burmese name, plus the league."
      );
      return;
    }
    if (teamSaveFocusedRef.current) return;
    teamSaveFocusedRef.current = true;
    setTeamSaveFocused(true);
    setTeamSaveLoading(true);
    setTeamSaveError(null);
    // The key field and the "no key" mode share one input, so route by what
    // was actually typed: a signed u1.* unlock redeems itself, an empty value
    // lets the route use the token it already holds, and anything else is a
    // key the user rotated by hand.
    const typed = teamSaveToken.trim();
    const approveWithUnlock = /^u1\./.test(typed);
    if (customWebAppUrl) {
      try {
        localStorage.setItem(TEAM_WEB_APP_URL_KEY, customWebAppUrl);
      } catch {}
    }
    try {
      const response = await apiFetch("/api/save-team-names", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(approveWithUnlock
          ? { league, teams: cleanTeams, saveMode: effectiveTeamSaveMode, unlockToken: typed || teamUnlockToken, ...(customWebAppUrl ? { webAppUrl: customWebAppUrl } : {}) }
          : { league, teams: cleanTeams, saveMode: effectiveTeamSaveMode, approvalToken: typed, unlockToken: !typed ? teamUnlockToken : "", ...(customWebAppUrl ? { webAppUrl: customWebAppUrl } : {}) }),
      });
      const { data, raw } = await readJson(response);
      if (!response.ok || !data?.ok) throw new Error(data?.error || describeBadResponse(response, raw));
      if (data.mode === "open") changeTeamSaveMode("open");
      if (typeof data.unlockToken === "string" && data.unlockToken) {
        setTeamUnlockToken(data.unlockToken);
        try {
          localStorage.setItem(TEAM_UNLOCK_KEY, data.unlockToken);
        } catch {}
      }
      setLastSavedSheetUrl(null);
      setTeamSaveMessage(language === "mm"
        ? `Sheet ထဲသိမ်းပြီးပါပြီ — အသင်း ${Number(data.addedTeams) || 0} သင်း၊ အခြားအမည် ${Number(data.addedAliases) || 0} ခု အသစ်ထည့်ခဲ့သည်။${data.mode === "open" ? " (သော့မပါဘဲ သိမ်းထားသည် — ဒီစက်တွင် အလုပ်ဖြစ်နေသည်။)" : ""}`
        : `Saved to the sheet — added ${Number(data.addedTeams) || 0} teams and ${Number(data.addedAliases) || 0} other names.${data.mode === "open" ? " (Saved without a key — this browser now remembers the unlock.)" : ""}`);
      setTeamSaveToken("");
      setTeamSaveDialogOpen(false);
    } catch (err: any) {
      const message = String(err?.message || "");
      // A key typed by hand (or a stale remember-unlock) is worth switching to
      // the key field for; a failure the server's own token caused is not.
      if (typed || ((approveWithUnlock || teamUnlockToken) && /unlock|Unauthorized|authorize/i.test(message)) || /needsKey|သော့ ထည့်မည်/.test(message)) {
        changeTeamSaveMode("key");
        setTeamUnlockToken("");
        try {
          localStorage.removeItem(TEAM_UNLOCK_KEY);
        } catch {}
      }
      setTeamSaveError(message || (language === "mm" ? "Sheet ထဲသိမ်းမရပါ။" : "Could not save to the sheet."));
    } finally {
      setTeamSaveLoading(false);
      teamSaveFocusedRef.current = false;
      setTeamSaveFocused(false);
    }
  };

  const handleCopyMissingTeams = async () => {
    if (!missingTeams.length) return;
    // Paste these league sections directly into data/team-names.txt.
    const text = missingByLeague
      .map((group) => `[${group.league}]\n${group.teams.map((team) => team.name).join(", ")}`)
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMissing(true);
      setTimeout(() => setCopiedMissing(false), 2000);
    } catch {
      setToastMsg(language === "mm" ? "Copy မလုပ်နိုင်ပါ" : "Could not copy");
      setTimeout(() => setToastMsg(null), 2400);
    }
  };

  const handleAddMatchRow = (subTab: ScanSubTab) => {
    const blankRow: ScannedMatch = {
      league: language === "mm" ? "အထွေထွေလိဂ် (General League)" : "General League",
      time: "",
      homeTeam: "",
      awayTeam: "",
      handicap: "",
      homeOdds: "",
      awayOdds: "",
      goalLine: "",
      overOdds: "",
      underOdds: "",
    };
    const side = scanSide(subTab);
    side.save([...side.list, blankRow]);
    setIsEditMode(true);
  };

  const handleDeleteMatchRow = (subTab: ScanSubTab, index: number) => {
    const side = scanSide(subTab);
    side.save(side.list.filter((_, i) => i !== index));
    // Persist the deletion to the cloud immediately so a refresh cannot bring
    // the deleted row back from the previous snapshot.
    pushAppDataSlotNow("scan");
  };

  const clearScannedData = (target: ScanSubTab = scanSubTab) => {
    const isLocal = target === "local";
    const isMix555 = target === "mix555";
    const sideLabel = scanSide(target).sideLabel;
    const otherLabels = isLocal
      ? "Online / 555mix"
      : isMix555
      ? "Local / Online"
      : "Local / 555mix";
    setConfirmRequest({
      title:
        language === "mm"
          ? `${sideLabel} စကန်ရလဒ်များ ဖျက်မည်လား?`
          : `Delete ${sideLabel} scan results?`,
      description:
        language === "mm"
          ? `ဒီဇယား၏ ရလဒ်များ${isMix555 ? " နှင့် ကြေးပြောင်းမှတ်တမ်းများ" : " နှင့် တင်ထားသော ပုံများ"}ကိုသာ ဖျက်မည်ဖြစ်သည်။ ${otherLabels} ဒေတာများ မပျက်ပါ။`
          : `Only ${sideLabel} rows${isMix555 ? " and their change history" : " and uploaded images"} will be deleted. ${otherLabels} data will stay untouched.`,
      confirmLabel:
        language === "mm"
          ? isLocal
            ? "Local ဖျက်မည်"
            : isMix555
            ? "555mix ဖျက်မည်"
            : "Online ဖျက်မည်"
          : isLocal
          ? "Delete Local"
          : isMix555
          ? "Delete 555mix"
          : "Delete Online",
      cancelLabel: language === "mm" ? "မဖျက်တော့ပါ" : "Cancel",
      tone: "danger",
      onConfirm: () => {
        if (isLocal) {
          setLocalScanned([]);
          setLocalImages([]);
          safeRemoveLocalStorage("odds_local_scanned");
          safeRemoveLocalStorage("odds_local_scanned_at");
          safeRemoveLocalStorage("odds_local_text");
        } else if (isMix555) {
          setMix555Scanned([]);
          // The history is keyed by fixture, so leaving it behind would show
          // change badges on rows the user just deleted.
          setMix555History({});
          safeRemoveLocalStorage("odds_mix555_scanned");
          safeRemoveLocalStorage("odds_mix555_scanned_at");
          safeRemoveLocalStorage("odds_mix555_baseline");
          safeRemoveLocalStorage("odds_mix555_history");
        } else {
          setOnlineScanned([]);
          setOnlineImages([]);
          safeRemoveLocalStorage("odds_online_scanned");
          safeRemoveLocalStorage("odds_online_text");
        }
        if (scanSubTab === target) setRefImageIdx(0);
        // Make the clear durable right away; otherwise a refresh before the
        // debounced sync fires restores the deleted rows from the cloud copy.
        pushAppDataSlotNow("scan");
        if (isMix555) pushAppDataSlotNow("history");
      },
    });
  };

  const handleExportScanCsv = () => {
    if (currentScannedList.length === 0) return;
    const dateSlug = new Date().toISOString().slice(0, 10);
    const baseHeaders =
      scanSubTab === "local"
        ? ["League", "Time", "Home Team", "Body 1", "Away Team", "Body 2", "G Up", "G Down"]
        : ["League", "Time", "Home Team", "Home Body", "Away Team", "Away Body", "Goal Line", "Over", "Under"];
    /**
     * The 555mix column carries two extra facts the scanned sheets have no
     * equivalent for: how often its price moved and whether the fixture pays
     * the higher tax. They are appended rather than woven in, so columns 1-9
     * keep the same positions as an Online export and the two files can be
     * read side by side. `Last Move` is left blank for a fixture that has not
     * moved yet — a zero would read as a real midnight timestamp.
     */
    const isMix555 = scanSubTab === "mix555";
    const headers = isMix555 ? [...baseHeaders, "Moves", "Last Move", "High Tax"] : baseHeaders;
    const lines = [
      headers.map(escapeCsvCell).join(","),
      ...currentScannedList.map((r) => {
        const homeArrow = r.homeHasArrow ? " ↑" : "";
        const awayArrow = r.awayHasArrow ? " ↑" : "";
        const cells =
          scanSubTab === "local"
            ? [
                r.league || "",
                r.time || "",
                `${r.homeTeam || ""}${homeArrow}`,
                r.handicap || r.homeOdds || "",
                `${r.awayTeam || ""}${awayArrow}`,
                r.awayOdds || "",
                r.goalLine || r.overOdds || "",
                r.goalDown || r.underOdds || "",
              ]
            : [
                r.league || "",
                r.time || "",
                `${r.homeTeam || ""}${homeArrow}`,
                r.handicap || r.homeOdds || "",
                `${r.awayTeam || ""}${awayArrow}`,
                r.awayOdds || "",
                r.goalLine || "",
                r.overOdds || "",
                r.underOdds || "",
              ];
        if (isMix555) {
          const move = summarizeMix555Change(mix555History, r);
          cells.push(
            move ? String(move.count) : "0",
            move ? formatMix555ClockFromMs(move.lastChangedAt) : "",
            r.highTax === false ? "8%" : "5%"
          );
        }
        return cells.map(escapeCsvCell).join(",");
      }),
    ];
    downloadBlobFile(
      `${scanSubTab}-odds-${dateSlug}.csv`,
      `\uFEFF${lines.join("\n")}`,
      "text/csv;charset=utf-8;"
    );
    setToastMsg(language === "mm" ? "CSV ဖိုင် ထုတ်ပြီးပါပြီ" : "Exported CSV");
    window.setTimeout(() => setToastMsg(null), 2200);
  };

  const handleExportCompareCsv = () => {
    if (!result || !Array.isArray(result.matches) || result.matches.length === 0) return;
    const dateSlug = new Date().toISOString().slice(0, 10);
    const headers = [
      "Time",
      "Home Team",
      "Away Team",
      "Local Body",
      "Local Home",
      "Local Away",
      "Local G Up",
      "Local G Down",
      "Online Body",
      "Online Home",
      "Online Away",
      "Online Goal",
      "Online Over",
      "Online Under",
      "Status",
      "Body Edge",
      "Goal Edge",
      "Analysis",
    ];
    const lines = [
      headers.map(escapeCsvCell).join(","),
      ...result.matches.map((m) => {
        const badges = resolveWaterBadges(m, language);
        const bodyBadge = badges.find((b) => b.label.startsWith("Body"));
        const goalBadge = badges.find((b) => b.label.startsWith("Goal"));
        const statusText =
          m.status === "UNMATCHED_ONLINE"
            ? "Unmatched"
            : m.hasDiscrepancy
              ? "Discrepant"
              : "Matched";
        return [
          m.time || "",
          m.homeTeam || "",
          m.awayTeam || "",
          m.local?.handicap || "",
          m.local?.homeOdds || "",
          m.local?.awayOdds || "",
          m.local?.goalLine || "",
          m.local?.goalDown || "",
          m.online?.handicap || "",
          m.online?.homeOdds || "",
          m.online?.awayOdds || "",
          m.online?.goalLine || "",
          m.online?.overOdds || "",
          m.online?.underOdds || "",
          statusText,
          bodyBadge ? `${bodyBadge.label} ${bodyBadge.value}` : "",
          goalBadge ? `${goalBadge.label} ${goalBadge.value}` : "",
          m.discrepancyNote || "",
        ]
          .map(escapeCsvCell)
          .join(",");
      }),
    ];
    downloadBlobFile(
      `odds-comparison-${dateSlug}.csv`,
      `\uFEFF${lines.join("\n")}`,
      "text/csv;charset=utf-8;"
    );
    setToastMsg(language === "mm" ? "Comparison CSV ထုတ်ပြီးပါပြီ" : "Exported comparison CSV");
    window.setTimeout(() => setToastMsg(null), 2200);
  };

  const handleExportHistoryBackup = () => {
    const dateSlug = new Date().toISOString().slice(0, 10);
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      history,
      localScanned,
      onlineScanned,
      result,
    };
    downloadBlobFile(
      `odds-history-backup-${dateSlug}.json`,
      JSON.stringify(payload, null, 2),
      "application/json;charset=utf-8;"
    );
    setToastMsg(
      language === "mm"
        ? `Backup ဖိုင် ထုတ်ပြီးပါပြီ (မှတ်တမ်း ${history.length} ခု)`
        : `Backup exported (${history.length} records)`
    );
    window.setTimeout(() => setToastMsg(null), 2400);
  };

  const handleImportHistoryBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const rawList = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.history)
          ? parsed.history
          : null;
      if (!rawList) {
        throw new Error(language === "mm" ? "Backup JSON ပုံစံ မမှန်ပါ။" : "Invalid backup JSON format.");
      }
      const validItems: SavedHistoryItem[] = rawList
        .filter((item: any) => item && typeof item === "object" && item.result && Array.isArray(item.result.matches))
        .map((item: any, idx: number) => ({
          id: String(item.id || `imported-${Date.now()}-${idx}`),
          date: String(item.date || new Date().toLocaleString()),
          summary: String(item.summary || item.result?.summary || ""),
          count: Number.isFinite(Number(item.count)) ? Number(item.count) : item.result.matches.length,
          result: item.result,
          localScanned: Array.isArray(item.localScanned) ? normalizeRows(item.localScanned) : [],
          onlineScanned: Array.isArray(item.onlineScanned) ? normalizeRows(item.onlineScanned) : [],
        }));

      const mergedMap = new Map<string, SavedHistoryItem>();
      [...validItems, ...history].forEach((item) => {
        if (!mergedMap.has(item.id)) mergedMap.set(item.id, item);
      });
      const mergedHistory = Array.from(mergedMap.values()).slice(0, 25);
      setHistory(mergedHistory);
      safeSetLocalStorage("odds_saved_history_tables_v3", JSON.stringify(mergedHistory));

      if (localScanned.length === 0 && Array.isArray(parsed?.localScanned) && parsed.localScanned.length > 0) {
        const normalizedLocal = normalizeRows(parsed.localScanned);
        setLocalScanned(normalizedLocal);
        safeSetLocalStorage("odds_local_scanned", JSON.stringify(normalizedLocal));
      }
      if (onlineScanned.length === 0 && Array.isArray(parsed?.onlineScanned) && parsed.onlineScanned.length > 0) {
        const normalizedOnline = normalizeRows(parsed.onlineScanned);
        setOnlineScanned(normalizedOnline);
        safeSetLocalStorage("odds_online_scanned", JSON.stringify(normalizedOnline));
      }
      if (!result && parsed?.result && Array.isArray(parsed.result.matches)) {
        setResult(parsed.result);
        safeSetLocalStorage("odds_compare_result", JSON.stringify(parsed.result));
      }

      setToastMsg(
        language === "mm"
          ? `Backup ပြန်တင်ပြီးပါပြီ (မှတ်တမ်း ${validItems.length} ခု)`
          : `Imported ${validItems.length} history record(s)`
      );
      window.setTimeout(() => setToastMsg(null), 2600);
    } catch (err: any) {
      setError(err?.message || (language === "mm" ? "Backup ဖိုင် ဖတ်မရပါ။" : "Failed to read backup JSON."));
    }
  };

  const clearHistory = () => {
    setConfirmRequest({
      title: language === "mm" ? "မှတ်တမ်းအားလုံး ဖျက်မည်လား?" : "Delete all history?",
      description:
        language === "mm"
          ? "သိမ်းထားသော မှတ်တမ်းအားလုံးကို ဖျက်မည်ဖြစ်ပြီး ပြန်လည်ရယူနိုင်မည် မဟုတ်ပါ။"
          : "Every saved history record will be deleted. This cannot be undone.",
      confirmLabel: language === "mm" ? "ဖျက်မည်" : "Delete",
      cancelLabel: language === "mm" ? "မဖျက်တော့ပါ" : "Cancel",
      tone: "danger",
      onConfirm: () => {
        setHistory([]);
        safeRemoveLocalStorage("odds_saved_history_tables_v3");
      },
    });
  };

  const handleCopyComparisonSummary = async () => {
    if (!result) return;
    const discrepantMatches = result.matches?.filter((m) => m.hasDiscrepancy) || [];
    const lines = [
      `📊 Football Odds Comparison (${new Date().toLocaleString()})`,
      `Summary: ${result.summary}`,
      "",
      ...(discrepantMatches.length > 0
        ? [
            `⚠️ Discrepant Matches (${discrepantMatches.length}):`,
            ...discrepantMatches.map(
              (m, idx) =>
                `${idx + 1}. [${m.time}] ${m.homeTeam} vs ${m.awayTeam}\n   Local: Body ${m.local?.handicap || "-"} (${m.local?.homeOdds || "-"}/${m.local?.awayOdds || "-"}) | G ${m.local?.goalLine || "-"}\n   Online: Body ${m.online?.handicap || "-"} (${m.online?.homeOdds || "-"}/${m.online?.awayOdds || "-"}) | G ${m.online?.goalLine || "-"}\n   Note: ${m.discrepancyNote}`
            ),
          ]
        : ["✅ No major discrepancies found."]),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };

  const resolvedTheme: "dark" | "light" =
    theme === "system" ? (systemPrefersLight ? "light" : "dark") : theme;
  const isLight = resolvedTheme === "light";

  /**
   * The 555mix pull button, its "last pulled" line and the order switch.
   *
   * Phone/tablet and desktop are two separate headers, but they must show the
   * *same* controls — the first version of the switch lived only in the phone
   * block, so on a desktop the 555mix tab looked like it had no filter at all.
   * One block, rendered in both places, keeps them from drifting apart again.
   */
  const mix555OrderOptions: Array<{
    id: Mix555Order;
    label: string;
    short: string;
    icon: typeof List;
  }> = [
    {
      id: "default",
      label: language === "mm" ? "မူရင်း (Default)" : "Feed order",
      short: language === "mm" ? "မူရင်း" : "Default",
      icon: List,
    },
    {
      id: "time",
      label: language === "mm" ? "အချိန်အရ (Time)" : "By time",
      short: language === "mm" ? "အချိန်" : "Time",
      icon: Clock3,
    },
    {
      id: "headline",
      label: language === "mm" ? "လိဂ်အကြီး အရင် (Big leagues)" : "Big leagues",
      short: language === "mm" ? "လိဂ်အကြီး" : "Big",
      icon: Trophy,
    },
  ];
  const activeMix555Order =
    mix555OrderOptions.find((opt) => opt.id === mix555Order) ?? mix555OrderOptions[1];

  const mix555ArchiveLabel = (slate: Mix555SlateSummary, idx: number) => {
    if (idx === 0) return language === "mm" ? `ဒီနေ့${slate.slateDate ? ` (${slate.slateDate})` : ""}` : `Today${slate.slateDate ? ` (${slate.slateDate})` : ""}`;
    if (idx === 1) return language === "mm" ? `မနေ့က${slate.slateDate ? ` (${slate.slateDate})` : ""}` : `Yesterday${slate.slateDate ? ` (${slate.slateDate})` : ""}`;
    return slate.slateDate || `#${slate.collectionId}`;
  };

  const mix555SelectedSlate =
    mix555SelectedSlateId !== null
      ? mix555Slates.find((s) => s.collectionId === mix555SelectedSlateId) ?? null
      : null;

  const mix555IsArchive = mix555SelectedSlateId !== null;
  const activeMix555History = mix555IsArchive ? mix555ArchiveHistory : mix555History;

  /**
   * Where an open 555mix menu is painted.
   *
   * The date and order menus used to be `absolute` inside the pull card, and the
   * card is clipped by its own rounded border and by the scroll container above
   * it. On a phone the dropdown opened off the right edge and under the sticky
   * header, so the tiles were unreachable. Both menus are now rendered in a
   * portal at viewport coordinates: the width is clamped to the screen, the
   * height to the room below the button, and the card's clipping can no longer
   * touch them.
   */
  const mix555DateBtnRef = useRef<HTMLButtonElement | null>(null);
  const mix555OrderBtnRef = useRef<HTMLButtonElement | null>(null);
  const mix555MenuPanelRef = useRef<HTMLDivElement | null>(null);
  const [mix555MenuAnchor, setMix555MenuAnchor] = useState<{
    menu: "date" | "order";
    left: number;
    top: number;
    width: number;
    maxHeight: number;
  } | null>(null);

  const visibleMix555MenuButton = (
    menu: "date" | "order",
    preferred?: HTMLElement | null
  ): HTMLElement | null => {
    if (preferred && preferred.getBoundingClientRect().width > 0) return preferred;
    const ref = menu === "date" ? mix555DateBtnRef.current : mix555OrderBtnRef.current;
    if (ref && ref.getBoundingClientRect().width > 0) return ref;
    if (typeof document === "undefined") return null;
    const all = document.querySelectorAll<HTMLElement>(`[data-mix555-menu="${menu}"]`);
    for (const el of Array.from(all)) {
      if (el.getBoundingClientRect().width > 0) return el;
    }
    return null;
  };

  /** Measure synchronously before opening so the menu renders in place on frame 1. */
  const measureMix555MenuAnchor = (menu: "date" | "order", preferred?: HTMLElement | null) => {
    const el = visibleMix555MenuButton(menu, preferred);
    if (!el || typeof window === "undefined") return null;
    const rect = el.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const preferredWidth = menu === "order" ? 264 : 232;
    const width = Math.min(preferredWidth, viewportWidth - 16);
    const left = Math.max(8, Math.min(rect.right - width, viewportWidth - width - 8));
    const top = rect.bottom + 6;
    const maxHeight = Math.max(180, viewportHeight - top - 88);
    return { menu, left, top, width, maxHeight };
  };

  const toggleMix555Menu = (menu: "date" | "order", triggerEl: HTMLElement | null) => {
    const isCurrentlyOpen = menu === "date" ? mix555DateMenuOpen : mix555OrderMenuOpen;
    if (isCurrentlyOpen) {
      setMix555DateMenuOpen(false);
      setMix555OrderMenuOpen(false);
      return;
    }
    const anchor = measureMix555MenuAnchor(menu, triggerEl);
    if (anchor) setMix555MenuAnchor(anchor);
    if (menu === "date") {
      setMix555OrderMenuOpen(false);
      setMix555DateMenuOpen(true);
      if (mix555Slates.length === 0 && !mix555SlatesLoading) {
        void fetchMix555Slates();
      } else if (mix555Slates.length <= 1 && !mix555SlatesLoading) {
        void fetchMix555Slates({ silent: true });
      }
    } else {
      setMix555DateMenuOpen(false);
      setMix555OrderMenuOpen(true);
    }
  };

  const mix555MenuPanelClass = `mix555-menu-panel liquid-glass-menu fixed z-40 overflow-y-auto rounded-2xl p-1.5 ${
    isLight ? "text-[#111113]" : "text-[#f5f5f7]"
  }`;

  const renderMix555PullBlock = (liveCount: number) => (
    <div className="liquid-glass-card rounded-2xl px-3.5 py-2.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setScanLiveOnly((on) => !on)}
            aria-pressed={scanLiveOnly}
            className={`inline-flex sm:hidden h-9 shrink-0 items-center gap-2 rounded-full px-3.5 text-[12.5px] font-semibold transition active:scale-[0.98] ${
              scanLiveOnly
                ? "liquid-active-item"
                : isLight
                ? "bg-black/[0.045] text-[#1c1c1e] hover:bg-black/[0.08]"
                : "bg-white/[0.06] text-[#e5e5ea] hover:bg-white/[0.11]"
            }`}
          >
            <span
              className={
                liveCount > 0
                  ? `live-blink-dot ${!isLight ? "live-blink-dot-dark" : ""}`
                  : `h-1.5 w-1.5 rounded-full shrink-0 ${
                      isLight ? "bg-black/25" : "bg-white/25"
                    }`
              }
              aria-hidden="true"
            />
            <span className="whitespace-nowrap">Live</span>
            <span className="font-mono text-[12px] font-medium tabular-nums opacity-70">
              {liveCount}
            </span>
          </button>

          <span
            className={`hidden sm:inline-flex items-center gap-1.5 min-w-0 truncate text-[12px] tabular-nums ${
              isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
            }`}
          >
            {(mix555IsArchive ? mix555ArchiveLoading : mix555Loading) && (
              <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin opacity-75" />
            )}
            {mix555IsArchive ? (
              <span className={`font-semibold truncate ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}>
                {mix555ArchiveDate || `#${mix555SelectedSlateId}`}
              </span>
            ) : mix555UpdatedAt ? (
              <span className="truncate">
                {language === "mm" ? "ရယူချိန်" : "Updated"} {formatMix555ClockFromMs(mix555UpdatedAt)}
                {mix555SyncSource === "cloud"
                  ? " · Cloud"
                  : mix555SyncSource === "direct"
                  ? " · Proxy"
                  : ""}
              </span>
            ) : (
              <span>15s auto</span>
            )}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Date / Result History switcher */}
          <div className="relative shrink-0">
            <button
              type="button"
              ref={mix555DateBtnRef}
              data-mix555-menu="date"
              onClick={(e) => toggleMix555Menu("date", e.currentTarget)}
              aria-haspopup="menu"
              aria-expanded={mix555DateMenuOpen}
              aria-label={
                mix555IsArchive
                  ? language === "mm"
                    ? "Result မှတ်တမ်း: မနေ့က"
                    : "Result history: Yesterday"
                  : language === "mm"
                  ? "Result မှတ်တမ်း: ဒီနေ့"
                  : "Result history: Today"
              }
              title={language === "mm" ? "နေ့စွဲအလိုက် Result မှတ်တမ်း" : "Result history by date"}
              className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition ${
                mix555IsArchive || mix555DateMenuOpen
                  ? "liquid-active-item"
                  : isLight
                  ? "bg-black/[0.045] text-[#3a3a3c] hover:bg-black/[0.08]"
                  : "bg-white/[0.06] text-[#d1d1d6] hover:bg-white/[0.11]"
              }`}
            >
              <Calendar className="h-3.5 w-3.5 shrink-0 opacity-85" />
              <span className="hidden sm:inline whitespace-nowrap">
                {mix555IsArchive
                  ? language === "mm"
                    ? "မနေ့က"
                    : "Yesterday"
                  : language === "mm"
                  ? "ဒီနေ့"
                  : "Today"}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 opacity-70 transition-transform duration-150 ${
                  mix555DateMenuOpen ? "rotate-180" : ""
                }`}
              />
            </button>
          </div>

          {/* Compact sort/filter dropdown */}
          <div className="relative shrink-0">
            <button
              type="button"
              ref={mix555OrderBtnRef}
              data-mix555-menu="order"
              onClick={(e) => toggleMix555Menu("order", e.currentTarget)}
              aria-haspopup="menu"
              aria-expanded={mix555OrderMenuOpen}
              aria-label={language === "mm" ? `အစီအစဉ်: ${activeMix555Order.label}` : `Order: ${activeMix555Order.label}`}
              title={activeMix555Order.label}
              className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition ${
                mix555OrderMenuOpen
                  ? "liquid-active-item"
                  : isLight
                  ? "bg-black/[0.045] text-[#3a3a3c] hover:bg-black/[0.08]"
                  : "bg-white/[0.06] text-[#d1d1d6] hover:bg-white/[0.11]"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 opacity-85" />
              <span className="hidden sm:inline whitespace-nowrap">{activeMix555Order.short}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 opacity-70 transition-transform duration-150 ${
                  mix555OrderMenuOpen ? "rotate-180" : ""
                }`}
              />
            </button>
          </div>

          {/* Odds-change Notice Bell anchored at far right */}
          <button
            type="button"
            onClick={() => setMix555NoticeOpen(true)}
            aria-label={language === "mm" ? "ကြေးပြောင်း အသိပေးချက်များ" : "Odds change notices"}
            title={language === "mm" ? "ကြေးပြောင်း အသိပေးချက်များ" : "Odds change notices"}
            className={`relative inline-flex h-9 w-9 items-center justify-center rounded-full transition ${
              isLight
                ? "bg-black/[0.045] text-[#3a3a3c] hover:bg-black/[0.08]"
                : "bg-white/[0.06] text-[#d1d1d6] hover:bg-white/[0.11]"
            }`}
          >
            <Bell className="h-4 w-4 shrink-0 opacity-85" />
            {mix555UnreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-[#EF4444] px-1 font-mono text-[11px] font-bold leading-none text-white shadow-sm">
                {mix555UnreadCount > 99 ? "99+" : mix555UnreadCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {mix555IsArchive && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-[12px] leading-[1.4] ${
            isLight
              ? "bg-black/[0.035] text-[#3a3a3c]"
              : "bg-white/[0.05] text-[#d1d1d6]"
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <History className="h-3.5 w-3.5 shrink-0 opacity-75" />
            <span className="font-semibold truncate">
              {language === "mm" ? "မနေ့က Result မှတ်တမ်း" : "Yesterday's Result History"}
            </span>
            <span className="font-mono tabular-nums opacity-75">
              · {mix555ArchiveDate || mix555SelectedSlate?.slateDate || `#${mix555SelectedSlateId}`} ·{" "}
              {mix555ArchiveRows.length} {language === "mm" ? "ပွဲ" : "matches"}
            </span>
          </span>
          <button
            type="button"
            onClick={() => void selectMix555Slate(null)}
            className={`shrink-0 font-semibold underline underline-offset-2 hover:opacity-75 ${
              isLight ? "text-[#111113]" : "text-[#f5f5f7]"
            }`}
          >
            {language === "mm" ? "ဒီနေ့သို့ ပြန်" : "Back to Today"}
          </button>
        </div>
      )}

      {mix555IsArchive && mix555ArchiveError && (
        <p className="text-[12px] font-medium text-bad leading-[1.45]">{mix555ArchiveError}</p>
      )}
      {!mix555IsArchive && mix555SyncSource === "direct" && mix555SyncNote && (
        <p className={`text-[12px] leading-[1.45] font-mono break-all ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
          {mix555SyncNote}
        </p>
      )}
      {mix555Error && (
        <p className="text-[12px] leading-[1.45] text-bad">{mix555Error}</p>
      )}
    </div>
  );


  /**
   * Paint the browser chrome to match the app.
   *
   * iOS colours the status bar from the page background and the `theme-color`
   * meta tag, and until now both were left at their defaults: a white strip
   * above a near-black app. Setting `--app-bg` also covers the brief window
   * before React mounts and any overscroll/rubber-band area.
   */
  useEffect(() => {
    const shell = isLight ? "#f2f2f7" : "#09090b";
    document.documentElement.style.setProperty("--app-bg", shell);
    document.documentElement.style.colorScheme = isLight ? "light" : "dark";
    // Drives the status-tone palette in index.css. Kept on <html> rather than
    // the React root so it also reaches dialogs, tooltips and anything
    // portalled out of the tree.
    document.documentElement.dataset.theme = isLight ? "light" : "dark";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", shell);
  }, [isLight]);

  /**
   * Everything the top-bar search can find: pages, teams, scanned rows and
   * saved history, flattened into one list so the search component only has to
   * filter it. `t` is deliberately not a dependency (it is rebuilt every
   * render); `language` changes are what actually require a rebuild.
   */
  const searchHits = useMemo<SearchHit[]>(() => {
    const hits: SearchHit[] = [];

    const pages: Array<[AppTab, string]> = [
      ["dashboard", t("dash")],
      ["scan", t("scan")],
      ["compare", t("compare")],
      ["history", t("history")],
      ["teamNames", language === "mm" ? "အသင်းနာမည်များ" : "Team Names"],
      ["users", language === "mm" ? "Users & ခွင့်ပြုချက်" : "Users & Access"],
      ["settings", t("settings")],
    ];
    pages.forEach(([tab, label]) => hits.push({ id: `page-${tab}`, kind: "page", tab, label }));

    leagueTeams.forEach((group) =>
      group.teams.forEach((team) =>
        hits.push({
          id: `team-${leagueKey(group.league)}-${team.name}`,
          kind: "team",
          tab: "teamNames",
          label: team.name,
          sub: group.league,
          terms: `${team.name} ${team.aliases.join(" ")} ${group.league}`,
          query: team.name,
        })
      )
    );

    const addScanRows = (rows: ScannedMatch[], source: "local" | "mix555" | "online") => {
      const sourceLabel =
        source === "local" ? "Local Baseline" : source === "mix555" ? "555mix" : "Online Website";
      const sourceTerms =
        source === "local" ? "local baseline" : source === "mix555" ? "555mix live feed" : "online website";
      rows.forEach((row, index) =>
        hits.push({
          id: `scan-${source}-${index}`,
          kind: "scan",
          tab: "scan",
          label: `${row.homeTeam} vs ${row.awayTeam}`,
          sub: [row.league, row.time, sourceLabel].filter(Boolean).join(" · "),
          terms: `${row.homeTeam} ${row.awayTeam} ${row.league || ""} ${row.time || ""} ${sourceTerms}`,
          scanSource: source,
        })
      );
    };
    addScanRows(localScanned, "local");
    addScanRows(mix555Scanned, "mix555");
    addScanRows(onlineScanned, "online");

    history.forEach((item) =>
      hits.push({
        id: `history-${item.id}`,
        kind: "history",
        tab: "history",
        label: item.summary || item.date,
        sub: `${item.date} · ${item.count} ${language === "mm" ? "ပွဲစဉ်" : "matches"}`,
        terms: `${item.summary} ${item.date} ${(item.result?.matches || [])
          .map((match) => `${match.homeTeam} ${match.awayTeam} ${match.time}`)
          .join(" ")}`,
        query: item.date,
      })
    );

    return hits;
  }, [leagueTeams, localScanned, mix555Scanned, onlineScanned, history, language]);

  /** Jump to a result's page and pre-fill that page's filter when it has one.
   *  Scan rows deliberately do not filter the table: editing and deleting use
   *  the row index, so a filtered list would point at the wrong record. */
  const handleSearchSelect = (hit: SearchHit) => {
    setActiveTab(hit.tab);
    setMobileMenuOpen(false);
    if (hit.kind === "team" && hit.query) setTeamSearch(hit.query);
    if (hit.kind === "scan" && hit.scanSource) setScanSubTab(hit.scanSource);
    if (hit.kind === "history" && hit.query) setHistoryQuery(hit.query);
  };

  const historySearchText = historyQuery.trim().toLowerCase();
  const visibleHistory = historySearchText
    ? history.filter((item) =>
        `${item.summary} ${item.date} ${(item.result?.matches || [])
          .map((match) => `${match.homeTeam} ${match.awayTeam} ${match.time}`)
          .join(" ")}`
          .toLowerCase()
          .includes(historySearchText)
      )
    : history;

  /** Rows are displayed grouped under their league header, in the order the
   *  sheet prints them. */
  const groupByDefaultLeague = (matches: ScannedMatch[]) => {
    const groups: { [league: string]: Array<{ match: ScannedMatch; globalIndex: number }> } = {};
    matches.forEach((match, globalIndex) => {
      const league = match.league?.trim() || (language === "mm" ? "အထွေထွေလိဂ်" : "General League");
      if (!groups[league]) groups[league] = [];
      groups[league].push({ match, globalIndex });
    });
    return groups;
  };

  const currentScannedList =
    scanSubTab === "local"
      ? localScanned
      : scanSubTab === "mix555"
      ? mix555IsArchive
        ? mix555ArchiveRows
        : mix555Scanned
      : onlineScanned;

  /**
   * How the scan list is split into boxes.
   *
   * Every column groups rows under their league header, including the 555mix
   * column in both orders. "လိဂ်အကြီး အရင်" changes which leagues come first —
   * the list itself is already sorted by tier before it reaches here, so the
   * headers simply appear in that order — never how the rows are drawn.
   *
   * Indexes are the positions in `currentScannedList`, so editing, arrow-picking
   * and CSV export keep hitting the row they point at.
   */
  const scanLeagueGroups = (matches: ScannedMatch[], allowedIndexes?: Set<number> | null) => {
    const groups: { [league: string]: Array<{ match: ScannedMatch; globalIndex: number }> } = {};
    const canonicalCache = new Map<string, string>();
    const registry = leagueTeams;
    matches.forEach((match, globalIndex) => {
      if (allowedIndexes && !allowedIndexes.has(globalIndex)) return;
      const rawLeague = match.league?.trim() || "";
      let league = rawLeague || (language === "mm" ? "အထွေထွေလိဂ်" : "General League");
      if (rawLeague && registry.length > 0) {
        const cached = canonicalCache.get(rawLeague);
        if (cached) {
          league = cached;
        } else {
          const matched = findMatchingLeague(rawLeague, registry);
          const resolved = matched?.league || rawLeague;
          canonicalCache.set(rawLeague, resolved);
          league = resolved;
        }
      }
      if (!groups[league]) groups[league] = [];
      groups[league].push({ match, globalIndex });
    });
    return Object.entries(groups);
  };

  /**
   * The Live column is the expensive part of this table: every row is paired
   * against the whole matchday, and the pairing used to re-run on *every*
   * keystroke while a team name was being edited. Backspacing one character
   * therefore blocked the input until the whole day had been scanned again,
   * which read as the entire sheet going slow the moment Edit was pressed.
   *
   * The link now runs against a settled copy of the list: while typing, the
   * scores already on screen stay (dimmed), and exactly one recompute happens
   * shortly after the last keystroke. Outside Edit Mode nothing changes.
   */
  const [liveSettledList, setLiveSettledList] = useState<ScannedMatch[]>(currentScannedList);
  useEffect(() => {
    if (liveSettledList === currentScannedList) return;
    if (!isEditMode) {
      setLiveSettledList(currentScannedList);
      return;
    }
    const timer = setTimeout(() => setLiveSettledList(currentScannedList), 350);
    return () => clearTimeout(timer);
  }, [currentScannedList, isEditMode, liveSettledList]);
  /** True while the scores shown belong to the previous edit. */
  const liveScoresPending = liveSettledList !== currentScannedList;

  /**
   * The screenshots behind the sheet on screen. The 555mix column is pulled as
   * JSON and has never had a screenshot, so it resolves to an empty list rather
   * than falling through to Online's — that fallthrough made the 555mix tab
   * offer a button labelled "Online Website Image", which was simply wrong.
   * An empty list also switches off the viewer, its thumbnails and its labels.
   */
  const currentReferenceImages =
    scanSubTab === "local" ? localImages : scanSubTab === "online" ? onlineImages : [];
  const safeRefImageIdx = Math.min(refImageIdx, Math.max(0, currentReferenceImages.length - 1));
  const currentReferenceImage = currentReferenceImages[safeRefImageIdx] ?? null;

  /**
   * "ပြောင်း ၃ ကြိမ် · ၁၄:၃၂" for one 555mix row, or null when it never moved.
   *
   * Only the 555mix column carries this: the history is keyed by the feed's own
   * match id, and a scanned Local / Online row has no such id, so the lookup
   * would always come back empty there. Rows that never moved show nothing at
   * all, which keeps the sheet the same height as before for a quiet match.
   */
  const mix555MoveColorClass = (dir: Mix555MoveDirection): string =>
    dir === "up"
      ? isLight
        ? "text-[#10B981]"
        : "text-[#10B981]"
      : dir === "down"
      ? isLight
        ? "text-[#EF4444]"
        : "text-[#EF4444]"
      : "text-warn";

  const mix555MoveArrow = (dir: Mix555MoveDirection): string =>
    dir === "up" ? "▲" : dir === "down" ? "▼" : "•";

  const mix555ChangeBadge = (
    row: ScannedMatch
  ): { moves: Mix555RowMoves; clock: string; title: string } | null => {
    const moves = summarizeMix555Moves(activeMix555History, row);
    if (!moves) return null;
    const clock = formatMix555ClockFromMs(moves.lastChangedAt);
    const bucket = activeMix555History[String(row.mix555Id ?? "")];
    const openingLine = bucket?.opening
      ? `${language === "mm" ? "အထိုင်" : "Open"}: B ${bucket.opening.handicap || "—"} · G ${bucket.opening.goalLine || "—"} (${formatMix555ClockFromMs(bucket.opening.recordedAt)})`
      : "";
    const detail = (bucket?.changes ?? [])
      .slice(0, 6)
      .map((change) => {
        const label = change.kind === "body" ? "Body" : change.kind === "goal" ? "Goal" : "Side";
        const dir = change.kind === "side" ? "" : `${mix555MoveArrow(mix555MoveDirection(change.from, change.to))} `;
        const fromText =
          change.kind === "side"
            ? change.from === "home"
              ? "Home ↑"
              : "Away ↑"
            : change.from || "—";
        const toText =
          change.kind === "side"
            ? change.to === "home"
              ? "Home ↑"
              : "Away ↑"
            : change.to || "—";
        return `${label}: ${dir}${fromText} → ${toText}  ${formatMix555ClockFromMs(change.at)}`;
      })
      .join("\n");
    const tooltip = [openingLine, detail].filter(Boolean).join("\n");
    return {
      moves,
      clock,
      title: tooltip || (language === "mm" ? "555mix ကြေးပြောင်းမှတ်တမ်း" : "555mix odds change history"),
    };
  };

  const openMix555MoveModal = (row: ScannedMatch) => {
    setMix555MoveTarget({
      id: String(row.mix555Id ?? ""),
      homeTeam: row.homeTeam || "—",
      awayTeam: row.awayTeam || "—",
      league: row.league || "",
    });
  };

  const renderMix555MoveBadgeContent = (badge: { moves: Mix555RowMoves; clock: string }) => {
    const { totalCount } = badge.moves;
    return (
      <span className="font-semibold text-warn">
        {language === "mm"
          ? `ပြောင်း ${totalCount} ကြိမ် · ${badge.clock}`
          : `moved ${totalCount}× · ${badge.clock}`}
      </span>
    );
  };

  const renderMix555CellValue = (
    row: ScannedMatch,
    value: string,
    move: Mix555MarketMove | null,
    compact = false
  ) => {
    if (!value) return <span>-</span>;
    if (!move) {
      return (
        <span
          className={
            compact
              ? `font-mono text-[13px] sm:text-[13.5px] font-semibold tabular-nums leading-none ${
                  isLight ? "text-[#111113]" : "text-[#f5f5f7]"
                }`
              : ""
          }
        >
          {value}
        </span>
      );
    }
    const arrow = mix555MoveArrow(move.direction);
    const colorClass = mix555MoveColorClass(move.direction);
    const label = move.kind === "body" ? "Body" : "Goal";
    const bgHover =
      move.direction === "up"
        ? "hover:bg-[#10B981]/[0.12]"
        : move.direction === "down"
        ? isLight
          ? "hover:bg-[#EF4444]/[0.1]"
          : "hover:bg-[#EF4444]/[0.14]"
        : "hover:bg-[#ffd60a]/[0.12]";
    return (
      <button
        type="button"
        onClick={() => openMix555MoveModal(row)}
        title={`${label}: ${move.from || "—"} → ${move.to || "—"} · ${formatMix555ClockFromMs(move.at)}`}
        className={`inline-flex items-center justify-center gap-1 rounded-md px-1 py-0.5 font-mono font-bold tabular-nums transition ${colorClass} ${bgHover} ${
          compact ? "text-[13px] sm:text-[13.5px] leading-none" : ""
        }`}
      >
        <span>{value}</span>
        <span aria-hidden="true" className="text-[11px] leading-none">
          {arrow}
        </span>
      </button>
    );
  };

  /**
   * Scanned row index → the live fixture carrying the same two clubs.
   *
   * The link runs through the team-name registry, so a sheet that prints
   * "ဘရိုက်တန်" finds "Brighton & Hove Albion". Rows whose clubs are not in the
   * registry stay unlinked rather than guessed, and the Today card lists them
   * so a short spelling can be taught once and fix every later sheet.
   */
  const localAliasRegistry = useMemo(() => {
    // Expand each learned English name with every spelling the other registries
    // already know for that club ("Saint Gilloise" -> also "Union St.Gilloise").
    const knownEnglish = new Map<string, string[]>();
    for (const group of [...leagueTeams, ...mix555Registry]) {
      for (const team of group.teams ?? []) {
        const englishNames = [team.name, ...(team.aliases ?? [])].filter(
          (value) => value && /[a-z]/i.test(value)
        );
        if (englishNames.length === 0) continue;
        for (const english of englishNames) {
          const key = liveNameKey(english);
          if (key && !knownEnglish.has(key)) knownEnglish.set(key, englishNames);
        }
      }
    }
    const teams = Object.entries(localTeamAliases)
      .filter(([name, english]) => name.trim() && english.trim())
      .map(([name, english]) => {
        const extra = knownEnglish.get(liveNameKey(english)) ?? [];
        return { name, aliases: Array.from(new Set([english, ...extra])) };
      });
    return teams.length > 0 ? [{ league: "", leagueAliases: [], teams }] : [];
  }, [localTeamAliases, leagueTeams, mix555Registry]);

  // The base registry stays first so its canonical spellings always win;
  // 555mix's bilingual catalog and the self-learned Local aliases are appended
  // as fallbacks for clubs the base registry has not learned yet.
  const activeLiveRegistry = useMemo(
    () => [...leagueTeams, ...mix555Registry, ...localAliasRegistry],
    [mix555Registry, leagueTeams, localAliasRegistry]
  );

  const activeLiveDay =
    scanSubTab === "mix555" && mix555IsArchive ? mix555ArchiveLiveDay : liveDay;

  const liveHits = useMemo(() => {
    if (!activeLiveDay)
      return {
        hits: new Map(),
        unresolved: [] as number[],
        reasons: new Map<number, "registry" | "no-fixture" | "ambiguous" | "duplicate">(),
        reasonMeta: new Map<number, "upcoming" | "non-senior" | "missing">(),
        timeMatched: new Set<number>(),
        bridged: new Map<number, { homeTeamEn: string; awayTeamEn: string }>(),
      };
    const result = linkScannedFixtures({
      rows: liveSettledList,
      registry: activeLiveRegistry,
      fixtures: activeLiveDay.matches,
      leagues: activeLiveDay.leagues,
      companions:
        scanSubTab === "local" ? [...mix555Scanned, ...mix555ArchiveRows] : undefined,
    });
    if (scanSubTab === "local") {
      const companions = [...mix555Scanned, ...mix555ArchiveRows];
      const companionHits = linkScannedFixtures({
        rows: companions,
        registry: activeLiveRegistry,
        fixtures: activeLiveDay.matches,
        leagues: activeLiveDay.leagues,
      }).hits;
      for (const [index, row] of liveSettledList.entries()) {
        if (!Number.isFinite(row.mix555Id)) continue;
        const companionIndex = companions.findIndex(
          (companion) => companion.mix555Id === row.mix555Id
        );
        if (companionIndex < 0) continue;
        const hit = companionHits.get(companionIndex);
        if (!hit) continue;
        result.hits.set(index, hit);
        result.reasons.delete(index);
        const unresolvedAt = result.unresolved.indexOf(index);
        if (unresolvedAt >= 0) result.unresolved.splice(unresolvedAt, 1);
      }
    }
    return result;
  }, [
    activeLiveDay,
    liveSettledList,
    activeLiveRegistry,
    scanSubTab,
    mix555Scanned,
    mix555ArchiveRows,
  ]);

  const hasLiveNow = useMemo(() => {
    for (const hit of liveHits.hits.values()) {
      if (hit?.fixture?.status === "live") return true;
    }
    return false;
  }, [liveHits]);

  const homeLiveNowCount = useMemo(() => {
    if (!Array.isArray(liveDay?.matches)) return 0;
    let count = 0;
    for (const f of liveDay.matches) {
      if (f?.status === "live") count += 1;
    }
    return count;
  }, [liveDay]);

  const homeLocalMix555LiveCount = useMemo(() => {
    if (!liveDay || !Array.isArray(liveDay.matches) || liveDay.matches.length === 0) return 0;
    const liveIds = new Set<string>();
    const collect = (rows: ScannedMatch[], companions?: ScannedMatch[]) => {
      if (!Array.isArray(rows) || rows.length === 0) return;
      const res = linkScannedFixtures({
        rows,
        registry: activeLiveRegistry,
        fixtures: liveDay.matches,
        leagues: liveDay.leagues,
        companions,
      });
      for (const hit of res.hits.values()) {
        if (hit?.fixture?.status === "live") {
          const fid = String((hit.fixture as any)?.fixtureId ?? (hit.fixture as any)?.id ?? `${hit.fixture.homeTeam}__${hit.fixture.awayTeam}`);
          liveIds.add(fid);
        }
      }
    };
    collect(Array.isArray(mix555Scanned) ? mix555Scanned : [], undefined);
    collect(Array.isArray(localScanned) ? localScanned : [], Array.isArray(mix555Scanned) ? mix555Scanned : undefined);
    return liveIds.size;
  }, [liveDay, activeLiveRegistry, localScanned, mix555Scanned]);

  const currentLiveIndexes = useMemo(() => {
    const set = new Set<number>();
    for (const [idx, hit] of liveHits.hits.entries()) {
      if (hit?.fixture?.status === "live") set.add(idx);
    }
    return set;
  }, [liveHits]);

  const liveOnlyActive =
    scanLiveOnly && (scanSubTab === "local" || scanSubTab === "mix555");

  const isScanDataFreshToday = (rows: ScannedMatch[], savedAtMs?: number | null) => {
    if (!Array.isArray(rows) || rows.length === 0) return false;
    const now = new Date();
    const todayStartMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    let latestStartMs = 0;
    let hasStart = false;
    for (const row of rows) {
      const raw = String((row as any)?.startTime ?? "").trim();
      if (!raw) continue;
      const ms = Date.parse(raw);
      if (!Number.isFinite(ms)) continue;
      hasStart = true;
      if (ms > latestStartMs) latestStartMs = ms;
    }
    if (hasStart) return latestStartMs >= todayStartMs;
    const saved = Number(savedAtMs ?? 0);
    return Number.isFinite(saved) && saved >= todayStartMs;
  };

  const homeMix555Highlights = useMemo(() => {
    const localSavedAt = Number(window.localStorage.getItem("odds_local_scanned_at") || 0);
    const localFresh = isScanDataFreshToday(localScanned, Number.isFinite(localSavedAt) ? localSavedAt : 0);
    const mix555Fresh = isScanDataFreshToday(mix555Scanned, mix555UpdatedAt);
    const canLinkLive = activeTab === "dashboard" && !!(liveDay && homeLiveNowCount > 0);
    const localLiveHits =
      canLinkLive && localFresh && Array.isArray(localScanned) && localScanned.length > 0
        ? linkScannedFixtures({
            rows: localScanned,
            registry: activeLiveRegistry,
            fixtures: liveDay!.matches,
            leagues: liveDay!.leagues,
            companions: mix555Scanned,
          }).hits
        : null;
    const mix555LiveHits =
      canLinkLive && mix555Fresh && Array.isArray(mix555Scanned) && mix555Scanned.length > 0
        ? linkScannedFixtures({
            rows: mix555Scanned,
            registry: activeLiveRegistry,
            fixtures: liveDay!.matches,
            leagues: liveDay!.leagues,
          }).hits
        : null;
    const localLiveCount = localLiveHits
      ? Array.from(localLiveHits.values()).filter((hit) => hit?.fixture?.status === "live").length
      : 0;
    const mix555LiveCount = mix555LiveHits
      ? Array.from(mix555LiveHits.values()).filter((hit) => hit?.fixture?.status === "live").length
      : 0;
    // Prefer Local only when it actually has live matches; if Local has no live but
    // 555mix does, show 555mix live. Otherwise keep freshness priority (Local first).
    const source: "local" | "mix555" | null =
      localFresh && localLiveCount > 0
        ? "local"
        : mix555Fresh && mix555LiveCount > 0
        ? "mix555"
        : localFresh
        ? "local"
        : mix555Fresh
        ? "mix555"
        : null;
    const sourceRows = source === "local" ? localScanned : source === "mix555" ? mix555Scanned : [];
    const sourceUpdatedAt =
      source === "local"
        ? (Number.isFinite(localSavedAt) && localSavedAt > 0 ? localSavedAt : null)
        : source === "mix555"
        ? mix555UpdatedAt
        : null;

    if (activeTab !== "dashboard" || !source || sourceRows.length === 0) {
      return {
        items: [] as Array<{
          index: number;
          row: ScannedMatch;
          isLive: boolean;
          liveScore: string;
          liveState: string;
          bigScore: number;
          leagueRank: number;
          feedOrder: number;
        }>,
        liveCount: 0,
        source,
        sourceRowsCount: sourceRows.length,
        sourceUpdatedAt,
      };
    }

    const BIG_CLUB_EN_RES: RegExp[] = [
      /\breal madrid\b/i,
      /\bbarcelona\b/i,
      /\batletico(?:\s+madrid)?\b|\batl\.\s*madrid\b/i,
      /\barsenal\b/i,
      /\bliverpool\b/i,
      /\bmanchester city\b|\bman\.?\s*city\b/i,
      /\bmanchester united\b|\bmanchester utd\b|\bman\.?\s*utd\b|\bman\.?\s*united\b/i,
      /\bchelsea\b/i,
      /\btottenham\b|\bspurs\b/i,
      /\bnewcastle\b/i,
      /\baston villa\b/i,
      /\bbayern(?:\s+munich|\s+munchen|\s+münchen)?\b/i,
      /\b(?:borussia\s+)?dortmund\b/i,
      /\b(?:bayer\s+)?leverkusen\b/i,
      /\brb\s*leipzig\b|\bleipzig\b/i,
      /\bparis\s*(?:saint[\s-]*germain|sg)\b|\bpsg\b/i,
      /\b(?:fc\s+)?inter(?:nazionale)?\s+(?:milan|milano)\b|\binternazionale\b|^inter$/i,
      /\bac\s*milan\b/i,
      /\bjuventus\b/i,
      /\bnapoli\b/i,
      /\b(?:as\s+)?roma\b/i,
    ];
    const BIG_CLUB_MM_NAMES = [
      "ရီးရဲ",
      "ဘာစီလိုနာ",
      "အက်သလက်တီကို",
      "အာဆင်နယ်",
      "လီဗာပူး",
      "မန်စီးတီး",
      "မန်ယူ",
      "ချဲလ်ဆီး",
      "စပါး",
      "တော့တင်ဟမ်",
      "နယူးကာဆယ်",
      "အက်စတွန်ဗီလာ",
      "ဘိုင်ယန်",
      "ဒေါ့မွန်",
      "လေဗာကူဆင်",
      "လိုက်ပ်ဇစ်",
      "ပီအက်စ်ဂျီ",
      "အင်တာမီလန်",
      "အေစီမီလန်",
      "ဂျူဗင်တပ်",
      "နာပိုလီ",
      "ရိုးမား",
    ];
    const NON_SENIOR_RE =
      /\(\s*w\s*\)|\bwomen\b|\bfemenino\b|\bfeminine\b|\bfrauen\b|\bu-?(?:17|18|19|20|21|23)\b|\byouth\b|\bacademy\b|\breserves?\b|\bii\b|\s+b$/i;

    const isBigClub = (enRaw?: string, mmRaw?: string) => {
      const en = String(enRaw ?? "").trim();
      const mm = String(mmRaw ?? "").trim();
      if (!en && !mm) return false;
      if (NON_SENIOR_RE.test(en) || NON_SENIOR_RE.test(mm)) return false;
      if (en && BIG_CLUB_EN_RES.some((re) => re.test(en))) return true;
      if (mm && BIG_CLUB_MM_NAMES.some((k) => mm.includes(k))) return true;
      return false;
    };

    const liveMap =
      source === "local" ? localLiveHits : source === "mix555" ? mix555LiveHits : null;

    const candidates = sourceRows.map((row, index) => {
      const fixture = liveMap?.get(index)?.fixture ?? null;
      const isLive = fixture?.status === "live";
      const info = isLive && fixture ? describeLiveFixture(fixture, language) : null;
      const bigScore =
        (isBigClub(row.homeTeamEn, row.homeTeam) ? 1 : 0) +
        (isBigClub(row.awayTeamEn, row.awayTeam) ? 1 : 0);
      const leagueRank = mix555LeagueRank(row.league || "", row.leagueEn);
      const feedOrder =
        typeof row.mix555FeedIndex === "number" && Number.isFinite(row.mix555FeedIndex)
          ? row.mix555FeedIndex
          : index;
      return {
        index,
        row,
        isLive,
        liveScore: info?.score ?? "",
        liveState: info?.state ?? "LIVE",
        bigScore,
        leagueRank,
        feedOrder,
      };
    });

    // Live-first: when any fixture is live the box lists live fixtures only.
    // Famous leagues/clubs lead in marquee order, the rest follows the raw
    // 555mix API order; if no eligible fixture is famous, the API order stays.
    const picked = pickMix555Highlights(candidates);
    return {
      items: picked.items,
      liveCount: picked.liveCount,
      source,
      sourceRowsCount: sourceRows.length,
      sourceUpdatedAt,
    };
  }, [activeTab, localScanned, mix555Scanned, mix555UpdatedAt, liveDay, homeLiveNowCount, activeLiveRegistry, language]);

  /**
   * A dash in the Live column is honest but silent. When the reader asks it why,
   * the answer differs: the club may simply not be taught to the registry yet,
   * which is fixable by editing the row and saving the spelling once.
   */
  // Automatically remember safe English aliases discovered via kickoff-time matching on 555mix.
  const autoLearnedAliasSigRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (scanSubTab !== "mix555" || mix555IsArchive) return;
    if (!liveHits.timeMatched || liveHits.timeMatched.size === 0) return;
    const additions: Array<{ key: string; alias: string }> = [];
    for (const idx of liveHits.timeMatched) {
      const row = liveSettledList[idx];
      const hit = liveHits.hits.get(idx);
      if (!row || !hit) continue;
      const hEn = String(row.homeTeamEn ?? "").trim();
      const aEn = String(row.awayTeamEn ?? "").trim();
      const fHome = String(hit.fixture.home?.name ?? "").trim();
      const fAway = String(hit.fixture.away?.name ?? "").trim();
      if (!hEn || !aEn || !fHome || !fAway) continue;
      // Only learn when the orientation matches normally (never risk swapping home/away aliases).
      const hKey = liveNameKey(hEn);
      const aKey = liveNameKey(aEn);
      const fhKey = liveNameKey(fHome);
      const faKey = liveNameKey(fAway);
      const leagueLabel = String(row.leagueEn || row.league || "").trim();
      const samePairLikely =
        (hKey === fhKey && aKey !== faKey) || (aKey === faKey && hKey !== fhKey);
      if (!samePairLikely) continue;
      if (hKey !== fhKey) {
        const aliasKey = mix555TeamAliasKey(leagueLabel, String(row.homeTeam ?? ""), hEn);
        const dedupe = `${aliasKey}|${fhKey}`;
        if (!autoLearnedAliasSigRef.current.has(dedupe)) {
          autoLearnedAliasSigRef.current.add(dedupe);
          additions.push({ key: aliasKey, alias: fHome });
        }
      }
      if (aKey !== faKey) {
        const aliasKey = mix555TeamAliasKey(leagueLabel, String(row.awayTeam ?? ""), aEn);
        const dedupe = `${aliasKey}|${faKey}`;
        if (!autoLearnedAliasSigRef.current.has(dedupe)) {
          autoLearnedAliasSigRef.current.add(dedupe);
          additions.push({ key: aliasKey, alias: fAway });
        }
      }
    }
    if (additions.length === 0) return;
    updateMix555CustomAliases((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const { key, alias } of additions) {
        const list = next[key] ?? [];
        if (list.some((item) => item.toLowerCase() === alias.toLowerCase())) continue;
        next[key] = [...list, alias];
        changed = true;
      }
      return changed ? next : prev;
    });
  }, [scanSubTab, mix555IsArchive, liveHits, liveSettledList]);

  /**
   * Self-learning aliases: when a Local row was rescued by a bilingual 555mix
   * companion, remember the pair (Burmese spelling → English name) so the next
   * sheet resolves it directly even without that companion row present.
   */
  useEffect(() => {
    if (scanSubTab !== "local") return;
    const bridged = liveHits.bridged;
    if (!bridged || bridged.size === 0) return;
    setLocalTeamAliases((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const [idx, pair] of bridged.entries()) {
        const row = liveSettledList[idx];
        if (!row) continue;
        const home = String(row.homeTeam ?? "").trim();
        const away = String(row.awayTeam ?? "").trim();
        // Only remember a side whose English field was blank: a side that
        // already carries English links directly and must not shadow the base
        // registry with a duplicate spelling.
        if (home && pair.homeTeamEn && !String(row.homeTeamEn ?? "").trim() && next[home] !== pair.homeTeamEn) {
          next[home] = pair.homeTeamEn;
          changed = true;
        }
        if (away && pair.awayTeamEn && !String(row.awayTeamEn ?? "").trim() && next[away] !== pair.awayTeamEn) {
          next[away] = pair.awayTeamEn;
          changed = true;
        }
      }
      if (!changed) return prev;
      const capped = Object.fromEntries(Object.entries(next).slice(-800));
      safeSetLocalStorage(LOCAL_TEAM_ALIASES_KEY, JSON.stringify(capped));
      return capped;
    });
  }, [scanSubTab, liveHits, liveSettledList]);

  const unmatchedMix555Pool = useMemo(() => {
    const seen = new Set<string>();
    const combined: ScannedMatch[] = [];
    for (const row of [...mix555Scanned, ...mix555ArchiveRows]) {
      const home = String(row.homeTeamEn || row.homeTeam || "").trim();
      const away = String(row.awayTeamEn || row.awayTeam || "").trim();
      if (!home || !away) continue;
      const key = `${liveNameKey(home)}::${liveNameKey(away)}::${String(row.time || "").trim()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(row);
    }
    return combined;
  }, [mix555Scanned, mix555ArchiveRows]);

  const handleLinkUnmatchedLocalRowToMix555 = (rowIndex: number, mixRow: ScannedMatch) => {
    const current = localScanned[rowIndex];
    if (!current) return;
    const mixHomeEn = String(mixRow.homeTeamEn || mixRow.homeTeam || "").trim();
    const mixAwayEn = String(mixRow.awayTeamEn || mixRow.awayTeam || "").trim();
    const mixLeagueEn = String(mixRow.leagueEn || mixRow.league || "").trim();
    const updated = localScanned.map((r, i) =>
      i !== rowIndex
        ? r
        : {
            ...r,
            homeTeamEn: mixHomeEn || r.homeTeamEn,
            awayTeamEn: mixAwayEn || r.awayTeamEn,
            leagueEn: mixLeagueEn || r.leagueEn,
            startTime: mixRow.startTime || r.startTime,
          }
    );
    setLocalScanned(updated);
    safeSetLocalStorage("odds_local_scanned", JSON.stringify(updated));
    safeSetLocalStorage("odds_local_scanned_at", String(Date.now()));

    const mmHome = String(current.homeTeam ?? "").trim();
    const mmAway = String(current.awayTeam ?? "").trim();
    if ((mmHome && mixHomeEn) || (mmAway && mixAwayEn)) {
      setLocalTeamAliases((prev) => {
        const next = { ...prev };
        if (mmHome && mixHomeEn && /[\u1000-\u109F]/.test(mmHome)) next[mmHome] = mixHomeEn;
        if (mmAway && mixAwayEn && /[\u1000-\u109F]/.test(mmAway)) next[mmAway] = mixAwayEn;
        const capped = Object.fromEntries(Object.entries(next).slice(-800));
        safeSetLocalStorage(LOCAL_TEAM_ALIASES_KEY, JSON.stringify(capped));
        return capped;
      });
    }
    setUnmatchedMix555PickRow(null);
    flashToast(
      language === "mm"
        ? `555mix ပွဲ (${mixRow.homeTeam} vs ${mixRow.awayTeam}) နဲ့ ချိတ်ပြီးပါပြီ`
        : `Linked with 555mix (${mixRow.homeTeam} vs ${mixRow.awayTeam})`,
      3200
    );
  };

  const mergeMix555LinksIntoLocalRows = (
    baseRows: ScannedMatch[],
    matchedByRow: Map<number, LocalMix555RowCheck>
  ) => {
    let linkedCount = 0;
    const nextRows = baseRows.map((r, i) => {
      const check = matchedByRow.get(i);
      if (!check?.match) return r;
      const m = check.match;
      const source =
        check.fixtureRowIndex === null ? undefined : unmatchedMix555Pool[check.fixtureRowIndex];
      const nextHome = String(m.homeTeam || r.homeTeam || "").trim();
      const nextAway = String(m.awayTeam || r.awayTeam || "").trim();
      const namesReplaced =
        nextHome !== String(r.homeTeam || "").trim() ||
        nextAway !== String(r.awayTeam || "").trim();
      const next: ScannedMatch = {
        ...r,
        homeTeam: nextHome,
        awayTeam: nextAway,
        homeTeamEn: String(m.homeTeamEn || m.homeTeam || r.homeTeamEn || "").trim(),
        awayTeamEn: String(m.awayTeamEn || m.awayTeam || r.awayTeamEn || "").trim(),
        league: String(m.league || r.league || "").trim(),
        leagueEn: String(m.leagueEn || m.league || r.leagueEn || "").trim(),
        startTime: source?.startTime || r.startTime,
        ...(source && Number.isFinite(source.mix555Id) ? { mix555Id: source.mix555Id } : {}),
        ...(namesReplaced
          ? { nameCheck: "ok" as const, nameAltHome: "", nameAltAway: "" }
          : {}),
      };
      // 555mix is authoritative for league/team names and kick-off time only.
      // Never stamp 555mix prices into Local sheet odds cells, so OCR issues
      // stay visible and Local vs 555mix price comparisons remain authentic.
      if (r.scanIssues?.length) {
        const issues = validateScannedRow(next, "local").filter(
          (issue) =>
            issue.code !== "missing-body-line" || (!next.handicap && !next.awayOdds)
        );
        next.scanIssues = issues.length > 0 ? issues : undefined;
      }
      if (JSON.stringify(next) === JSON.stringify(r)) return r;
      linkedCount += 1;
      return next;
    });
    if (linkedCount === 0) return { nextRows: baseRows, linkedCount: 0 };
    const dedupedRows = mergeScannedBatches([nextRows]);
    setLocalScanned(dedupedRows);
    safeSetLocalStorage("odds_local_scanned", JSON.stringify(dedupedRows));
    safeSetLocalStorage("odds_local_scanned_at", String(Date.now()));
    return { nextRows: dedupedRows, linkedCount };
  };

  const handleRecheckUnmatchedWithMix555 = () => {
    if (unmatchedMix555Pool.length === 0) {
      flashToast(
        language === "mm"
          ? "555mix ပွဲစာရင်း မရှိသေးပါ — အရင်ဆုံး 555mix ကို ဖတ်ပေးပါ"
          : "No 555mix fixtures loaded yet — load 555mix first.",
        3500
      );
      return;
    }
    const activeGroups = leagueTeamsRef.current;
    const targetIdxSet = new Set<number>(liveHits.reasons.keys());
    for (let i = 0; i < localScanned.length; i += 1) {
      const row = localScanned[i];
      if (!row) continue;
      if (
        row.scanIssues?.some(
          (iss) =>
            iss.code === "foreign-script" ||
            iss.code === "wrong-league-team" ||
            iss.code === "unknown-league-team"
        ) ||
        hasForeignScript(row.homeTeam) ||
        hasForeignScript(row.awayTeam) ||
        hasForeignScript(row.league)
      ) {
        targetIdxSet.add(i);
        continue;
      }
      if (activeGroups.length > 0) {
        const leagueLabel = String(row.league || row.leagueEn || "").trim();
        const group = leagueLabel ? findLeagueGroupCached(leagueLabel, activeGroups) : null;
        if (group) {
          const homeKnown = row.homeTeam
            ? Boolean(findRegistryTeam(row.homeTeam, leagueLabel, activeGroups)) ||
              Boolean(row.homeTeamEn && findRegistryTeam(row.homeTeamEn, leagueLabel, activeGroups))
            : true;
          const awayKnown = row.awayTeam
            ? Boolean(findRegistryTeam(row.awayTeam, leagueLabel, activeGroups)) ||
              Boolean(row.awayTeamEn && findRegistryTeam(row.awayTeamEn, leagueLabel, activeGroups))
            : true;
          if (!homeKnown || !awayKnown) targetIdxSet.add(i);
        }
      }
    }
    if (targetIdxSet.size === 0) return;
    const enriched = enrichLocalScanWithMix555({
      rows: localScanned,
      mix555Rows: unmatchedMix555Pool,
      mix555Catalog: mix555CatalogLeaguesRef.current,
      localRegistry: { schemaVersion: 1, updatedAt: "", leagues: activeGroups },
      userOverrides: teamOverridesRef.current,
    });
    const matchedByRow = new Map<number, LocalMix555RowCheck>();
    for (const check of enriched.rowChecks ?? []) {
      if (check.match && targetIdxSet.has(check.rowIndex)) {
        matchedByRow.set(check.rowIndex, check);
      }
    }
    if (matchedByRow.size === 0) {
      flashToast(
        language === "mm"
          ? "အလိုအလျောက် တူညီသော 555mix ပွဲ မတွေ့ပါ — row တစ်ခုချင်းစီက '555mix ချိတ်' ကို နှိပ်ပြီး ရွေးနိုင်ပါတယ်"
          : "No automatic 555mix match found — use 'Link 555mix' on each row to pick manually.",
        4200
      );
      return;
    }
    mergeMix555LinksIntoLocalRows(localScanned, matchedByRow);
    setLocalTeamAliases((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const [idx, check] of matchedByRow.entries()) {
        const orig = localScanned[idx];
        const m = check.match;
        if (!orig || !m) continue;
        const mmHome = String(orig.homeTeam ?? "").trim();
        const mmAway = String(orig.awayTeam ?? "").trim();
        const enHome = String(m.homeTeamEn || m.homeTeam || "").trim();
        const enAway = String(m.awayTeamEn || m.awayTeam || "").trim();
        if (mmHome && enHome && /[\u1000-\u109F]/.test(mmHome) && next[mmHome] !== enHome) {
          next[mmHome] = enHome;
          changed = true;
        }
        if (mmAway && enAway && /[\u1000-\u109F]/.test(mmAway) && next[mmAway] !== enAway) {
          next[mmAway] = enAway;
          changed = true;
        }
      }
      if (!changed) return prev;
      const capped = Object.fromEntries(Object.entries(next).slice(-800));
      safeSetLocalStorage(LOCAL_TEAM_ALIASES_KEY, JSON.stringify(capped));
      return capped;
    });
    flashToast(
      language === "mm"
        ? `555mix နှင့် တိုက်စစ်ပြီး ${matchedByRow.size} ပွဲ ချိတ်ပေးပြီးပါပြီ`
        : `Cross-checked with 555mix and linked ${matchedByRow.size} row${matchedByRow.size === 1 ? "" : "s"}`,
      3800
    );
  };

  /**
   * Automatic 555mix reconciliation: the 555mix sheet is API-fed, so whenever
   * its data arrives/changes (or a local scan lands in the sheet) any row still
   * without a result is checked against the same matching engine. A pair match
   * is emitted only after the engine has rejected ambiguous alternatives, so a
   * spelling review must not block automatic identity/result linking.
   */
  const autoMix555RunSigRef = useRef<string>("");
  useEffect(() => {
    if (isEditMode || loadingLocal || mix555Loading || localScanReviewOpen) return;
    if (localScanned.length === 0 || unmatchedMix555Pool.length === 0) {
      autoMix555RunSigRef.current = "";
      return;
    }
    const useLiveReasons = scanSubTab === "local" && liveSettledList === localScanned;
    const identityRepairIndices = new Set<number>();
    const activeGroups = leagueTeamsRef.current;
    for (let i = 0; i < localScanned.length; i += 1) {
      const row = localScanned[i];
      if (!row) continue;
      if (
        row.scanIssues?.some(
          (iss) =>
            iss.code === "foreign-script" ||
            iss.code === "wrong-league-team" ||
            iss.code === "unknown-league-team"
        ) ||
        hasForeignScript(row.homeTeam) ||
        hasForeignScript(row.awayTeam) ||
        hasForeignScript(row.league)
      ) {
        identityRepairIndices.add(i);
        continue;
      }
      if (activeGroups.length > 0) {
        const leagueLabel = String(row.league || row.leagueEn || "").trim();
        const group = leagueLabel ? findLeagueGroupCached(leagueLabel, activeGroups) : null;
        if (group) {
          const homeKnown = row.homeTeam
            ? Boolean(findRegistryTeam(row.homeTeam, leagueLabel, activeGroups)) ||
              Boolean(row.homeTeamEn && findRegistryTeam(row.homeTeamEn, leagueLabel, activeGroups))
            : true;
          const awayKnown = row.awayTeam
            ? Boolean(findRegistryTeam(row.awayTeam, leagueLabel, activeGroups)) ||
              Boolean(row.awayTeamEn && findRegistryTeam(row.awayTeamEn, leagueLabel, activeGroups))
            : true;
          if (!homeKnown || !awayKnown) {
            identityRepairIndices.add(i);
          }
        }
      }
    }
    const targetIdxSet = new Set<number>([
      ...(useLiveReasons ? liveHits.reasons.keys() : []),
      ...identityRepairIndices,
    ]);
    if (targetIdxSet.size === 0) return;
    const reasonRows = useLiveReasons
      ? Array.from(liveHits.reasons.entries())
          .sort((a, b) => a[0] - b[0])
          .map(([idx, reason]) => {
            const row = localScanned[idx];
            return `${idx}:${reason}:${row?.homeTeamEn ?? ""}:${row?.awayTeamEn ?? ""}:${row?.leagueEn ?? ""}:${
              row?.startTime ?? ""
            }`;
          })
      : [];
    const repairRows = Array.from(identityRepairIndices)
      .sort((a, b) => a - b)
      .map((idx) => {
        const row = localScanned[idx];
        return `${idx}:${row?.league ?? ""}:${row?.homeTeam ?? ""}:${row?.awayTeam ?? ""}:${
          row?.homeTeamEn ?? ""
        }:${row?.awayTeamEn ?? ""}:${row?.startTime ?? ""}:${(row?.scanIssues ?? [])
          .map((iss) => iss.code)
          .join(",")}`;
      });
    const sig = JSON.stringify({
      reasonRows,
      repairRows,
      leagueCount: activeGroups.length,
      rows: localScanned.length,
      poolCount: unmatchedMix555Pool.length,
      pool: unmatchedMix555Pool.map(
        (row) =>
          `${row.mix555Id ?? ""}:${row.homeTeam}:${row.awayTeam}:${row.time}:${row.startTime ?? ""}`
      ),
      catalogCount: mix555CatalogLeaguesRef.current.length,
      catalogAt: mix555CatalogUpdatedAt,
    });
    if (autoMix555RunSigRef.current === sig) return;
    const timer = setTimeout(() => {
      if (autoMix555RunSigRef.current === sig) return;
      autoMix555RunSigRef.current = sig;
      const enriched = enrichLocalScanWithMix555({
        rows: localScanned,
        mix555Rows: unmatchedMix555Pool,
        mix555Catalog: mix555CatalogLeaguesRef.current,
        localRegistry: { schemaVersion: 1, updatedAt: "", leagues: leagueTeamsRef.current },
        userOverrides: teamOverridesRef.current,
      });
      const matchedByRow = new Map<number, LocalMix555RowCheck>();
      for (const check of enriched.rowChecks ?? []) {
        if (!check.match) continue;
        if (!targetIdxSet.has(check.rowIndex)) continue;
        if (check.status !== "auto" && check.status !== "conflict" && check.status !== "review") continue;
        matchedByRow.set(check.rowIndex, check);
      }
      if (matchedByRow.size === 0) return;
      const { linkedCount } = mergeMix555LinksIntoLocalRows(localScanned, matchedByRow);
      if (linkedCount === 0) return;
      flashToast(
        language === "mm"
          ? `555mix နှင့် အလိုအလျောက် တိုက်စစ်ပြီး ${linkedCount} ပွဲ ချိတ်ပေးပြီးပါပြီ`
          : `Auto-checked with 555mix and linked ${linkedCount} row${linkedCount === 1 ? "" : "s"}`,
        3800
      );
    }, 350);
    return () => clearTimeout(timer);
  }, [
    scanSubTab,
    isEditMode,
    loadingLocal,
    mix555Loading,
    localScanReviewOpen,
    liveSettledList,
    localScanned,
    unmatchedMix555Pool,
    liveHits,
    leagueTeams,
    mix555CatalogUpdatedAt,
  ]);

  /**
   * Scan-time English fill: once a Local/Online row links to a fixture, a
   * missing English club name is copied from that fixture so the stored sheet
   * carries it for next time. 555mix rows are never touched.
   */
  useEffect(() => {
    if (isEditMode || liveScoresPending) return;
    if (scanSubTab !== "local" && scanSubTab !== "online") return;
    if (liveHits.hits.size === 0) return;
    const list = scanSubTab === "local" ? localScanned : onlineScanned;
    let changed = false;
    const next = list.map((row, idx) => {
      const hit = liveHits.hits.get(idx);
      if (!hit) return row;
      const fixtureHome = String(hit.fixture.home?.name ?? "").trim();
      const fixtureAway = String(hit.fixture.away?.name ?? "").trim();
      const hasHome = Boolean(String(row.homeTeamEn ?? "").trim());
      const hasAway = Boolean(String(row.awayTeamEn ?? "").trim());
      const homeTeamEn = hasHome || !fixtureHome ? row.homeTeamEn : fixtureHome;
      const awayTeamEn = hasAway || !fixtureAway ? row.awayTeamEn : fixtureAway;
      if (homeTeamEn === row.homeTeamEn && awayTeamEn === row.awayTeamEn) return row;
      changed = true;
      return { ...row, homeTeamEn, awayTeamEn };
    });
    if (!changed) return;
    if (scanSubTab === "local") {
      setLocalScanned(next);
      scheduleLocalStorageWrite("odds_local_scanned", JSON.stringify(next));
    } else {
      setOnlineScanned(next);
      scheduleLocalStorageWrite("odds_online_scanned", JSON.stringify(next));
    }
  }, [
    isEditMode,
    liveScoresPending,
    scanSubTab,
    liveHits,
    localScanned,
    onlineScanned,
  ]);

  /**
   * Auto diagnostics: when more than five rows have no result, keep a compact
   * report (counts + sample rows) in synced prefs and notify the owner locally
   * at most once per six hours.  No row text is edited.
   */
  useEffect(() => {
    if (!liveDay || liveHits.reasons.size <= 5) return;
    const byReason: Record<string, number> = {};
    const sample: Array<Record<string, string>> = [];
    for (const [idx, reason] of liveHits.reasons.entries()) {
      byReason[reason] = (byReason[reason] || 0) + 1;
      if (sample.length < 10) {
        const row = liveSettledList[idx];
        if (row) {
          sample.push({
            league: String(row.league || ""),
            home: String(row.homeTeam || ""),
            away: String(row.awayTeam || ""),
            homeEn: String(row.homeTeamEn || ""),
            awayEn: String(row.awayTeamEn || ""),
            reason: String(liveHits.reasonMeta?.get(idx) || reason),
          });
        }
      }
    }
    const sig = JSON.stringify({ day: liveDay.date, count: liveHits.reasons.size, byReason, sample });
    if (sig === autoDiagSigRef.current) return;
    autoDiagSigRef.current = sig;
    const report = {
      at: Date.now(),
      day: liveDay.date,
      count: liveHits.reasons.size,
      byReason,
      sample,
    };
    safeSetLocalStorage(AUTO_DIAGNOSTICS_KEY, JSON.stringify(report));
    setAutoDiagnosticsVersion((v) => v + 1);
    console.warn("[auto-diagnostics] unresolved rows", report);
    let lastNotified = 0;
    try {
      lastNotified = Number(localStorage.getItem("odds_auto_diag_notify_at_v1")) || 0;
    } catch {}
    if (Date.now() - lastNotified > 6 * 60 * 60_000) {
      try {
        localStorage.setItem("odds_auto_diag_notify_at_v1", String(Date.now()));
      } catch {}
      void showLocalDesktopNotification({
        title:
          languageRef.current === "mm"
            ? "ရလဒ်မရသော ပွဲများ စစ်ဆေးရန်"
            : "Rows without a result need a look",
        body:
          languageRef.current === "mm"
            ? `ပွဲ ${liveHits.reasons.size} ပွဲ မချိတ်နိုင်ပါ — အကြောင်းရင်းနှင့် နမူနာကို Diagnostics မှာ သိမ်းထားပြီးပါပြီ`
            : `${liveHits.reasons.size} rows could not be linked — the reasons and samples were saved to Diagnostics`,
        tag: "auto-diagnostics",
        lang: languageRef.current === "mm" ? "my" : "en",
      });
    }
  }, [liveDay, liveHits, liveSettledList]);

  const liveEmptyReason = (index: number) => {
    const reason = liveHits.reasons.get(index);
    if (reason === "registry")
      return language === "mm"
        ? "ဒီအသင်းနာမည်ကို Team Names မှာ မရှိသေးလို့ မချိတ်နိုင်ပါ — နာမည်ကို ပြင်ပြီး သိမ်းပါ"
        : "This club is not in the team registry yet — save its name once to link it";
    if (reason === "ambiguous")
      return language === "mm"
        ? "တူတဲ့ပွဲ နှစ်ပွဲ တွေ့နေလို့ မည်သည့်ပွဲမှန် မသေချာပါ"
        : "Two fixtures look equally likely, so no score is shown";
    if (reason === "no-fixture") {
      const detail = liveHits.reasonMeta?.get(index);
      if (detail === "upcoming") {
        return language === "mm"
          ? "မနက်ဖြန်/မစသေးသော ပွဲဖြစ်၍ Live feed တွင် မတင်သေးပါ"
          : "Upcoming match not yet listed in the Live feed";
      }
      if (detail === "non-senior") {
        return language === "mm"
          ? "လူငယ် / အမျိုးသမီး / အရန်ပွဲဖြစ်၍ LiveScore/Flashscore တွင် မတွေ့ပါ"
          : "Youth / women's / reserve match not found in LiveScore or Flashscore";
      }
      return language === "mm"
        ? "LiveScore နဲ့ Flashscore နှစ်ခုလုံးတွင် ဤပွဲစဉ် မပါသေးပါ"
        : "Not listed in LiveScore or Flashscore right now";
    }
    if (reason === "duplicate")
      return language === "mm"
        ? "အိမ်ရှင်နဲ့ ဧည့်သည် အသင်းနာမည် တူနေပါတယ် — စာဖတ်မှားထားလို့ ပြင်ပါ"
        : "The home and away cells print the same club — one cell was misread";
    return language === "mm" ? "ဒီပွဲကို Live မှာ မတွေ့ပါ" : "No live fixture for this row";
  };

  /**
   * Resolve the best competition logo filename for a registry league label:
   * today's/yesterday's live feed wins (including fuzzy league-name matches
   * like "La Liga" ↔ "LaLiga" or "Saudi Pro League" ↔ "Saudi Professional
   * League"), falling back to previously learned live-feed logos.
   */
  const liveLeagueBadgeIndex = useMemo(() => {
    const exact = new Map<string, string>();
    const entries: Array<{ candidate: string; nameOnly: string; badge: string }> = [];
    for (const l of liveDay?.leagues ?? []) {
      const badge = sanitizeLeagueBadgeFile(l?.badgeUrl);
      if (!badge) continue;
      const candidate = `${l?.country ?? ""} ${l?.name ?? ""}`.trim();
      const nameOnly = !l?.country ? String(l?.name ?? "").trim() : "";
      entries.push({ candidate, nameOnly, badge });
      const ck = liveNameKey(candidate);
      if (ck && !exact.has(ck)) exact.set(ck, badge);
      if (nameOnly) {
        const nk = liveNameKey(nameOnly);
        if (nk && !exact.has(nk)) exact.set(nk, badge);
      }
    }
    return { exact, entries, cache: new Map<string, string | null>() };
  }, [liveDay?.leagues]);

  const findLeagueBadgeFile = useCallback((label: string): string | null => {
    const clean = String(label || "").trim();
    if (!clean) return null;
    if (liveLeagueBadgeIndex.cache.has(clean)) {
      return liveLeagueBadgeIndex.cache.get(clean) ?? null;
    }
    let resolved: string | null = null;
    if (liveLeagueBadgeIndex.entries.length > 0) {
      const direct = liveLeagueBadgeIndex.exact.get(liveNameKey(clean));
      if (direct) {
        resolved = direct;
      } else {
        for (const entry of liveLeagueBadgeIndex.entries) {
          if (
            leaguesLikelySame(clean, entry.candidate) ||
            (entry.nameOnly && leaguesLikelySame(clean, entry.nameOnly))
          ) {
            resolved = entry.badge;
            break;
          }
        }
      }
    }
    if (!resolved) resolved = resolveCachedLeagueBadgeFile(clean);
    liveLeagueBadgeIndex.cache.set(clean, resolved);
    return resolved;
  }, [liveLeagueBadgeIndex]);

  /**
   * Resolve the best competition logo/flag for a Scan Result league group.
   * Besides matching the heading text against Team Names, it inspects the
   * linked Live fixture hits inside that group so even Burmese, abbreviated,
   * or newly-added leagues immediately display their real LiveScore logo or
   * country flag.
   */
  const resolveScanLeagueBadge = (
    leagueName: string,
    entries: Array<{ match: ScannedMatch; globalIndex: number }>
  ): { league: string; file: string | null } => {
    const matched = findMatchingLeague(leagueName, leagueTeams)?.league;
    if (matched) {
      const file = findLeagueBadgeFile(matched);
      return { league: matched, file };
    }

    const rawFile = findLeagueBadgeFile(leagueName);
    if (rawFile) return { league: leagueName, file: rawFile };

    if (liveDay?.leagues?.length && entries.length > 0) {
      const counts = new Map<string, number>();
      for (const { globalIndex } of entries) {
        const hit = liveHits.hits.get(globalIndex);
        const lid = hit?.fixture?.leagueId;
        if (!lid) continue;
        counts.set(lid, (counts.get(lid) ?? 0) + 1);
      }
      let bestId = "";
      let bestCount = 0;
      for (const [lid, count] of counts.entries()) {
        if (count > bestCount) {
          bestId = lid;
          bestCount = count;
        }
      }
      if (bestId) {
        const liveLeague = liveDay.leagues.find((l) => l.id === bestId);
        if (liveLeague) {
          const label = `${liveLeague.country ?? ""} ${liveLeague.name ?? ""}`.trim() || leagueName;
          const file = sanitizeLeagueBadgeFile(liveLeague.badgeUrl) || findLeagueBadgeFile(label);
          if (file) rememberLeagueBadge(leagueName, file);
          return { league: label, file };
        }
      }
    }

    return { league: leagueName, file: null };
  };

  /**
   * For every Scan Result row flagged as "registry" missing, figure out which
   * club name(s) are absent from the team-name registry index so the user can
   * either add one club manually or resolve all missing clubs via AI (Eng/MM).
   */
  const { missingByRowIndex, missingRegistryEntries } = useMemo(() => {
    const byRow = new Map<number, string[]>();
    const unique: Array<{ league: string; teamName: string }> = [];
    const seen = new Set<string>();
    if (!liveDay || liveHits.reasons.size === 0) {
      return { missingByRowIndex: byRow, missingRegistryEntries: unique };
    }
    const index = buildLiveTeamNameIndex(activeLiveRegistry);
    liveSettledList.forEach((row, idx) => {
      if (liveHits.reasons.get(idx) !== "registry") return;
      const league = String(row.league || "").trim();
      const home = String(row.homeTeam || "").trim();
      const away = String(row.awayTeam || "").trim();
      const missing: string[] = [];
      if (home && !index.has(liveNameKey(home)) && !row.homeTeamEn) missing.push(home);
      if (
        away &&
        !index.has(liveNameKey(away)) &&
        !row.awayTeamEn &&
        liveNameKey(away) !== liveNameKey(home)
      ) {
        missing.push(away);
      }
      // Fallback if the linker flagged the row but both names exist in index
      // (e.g. an entry lacking English aliases): expose both names for repair.
      if (missing.length === 0) {
        if (home) missing.push(home);
        if (away && liveNameKey(away) !== liveNameKey(home)) missing.push(away);
      }
      if (missing.length === 0) return;
      byRow.set(idx, missing);
      for (const teamName of missing) {
        const key = `${liveNameKey(league)}\u0000${liveNameKey(teamName)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        unique.push({ league, teamName });
      }
    });
    return { missingByRowIndex: byRow, missingRegistryEntries: unique };
  }, [liveDay, liveHits, liveSettledList, activeLiveRegistry]);

  const handleResolveMissingTeams = async (
    providerOverride?: "gemini" | "openrouter",
    customItems?: Array<{ league: string; teamName: string }>
  ) => {
    const targetItems =
      customItems ??
      (lastMissingResolveItemsRef.current.length > 0
        ? lastMissingResolveItemsRef.current
        : missingRegistryEntries);
    if (targetItems.length === 0) return;
    lastMissingResolveItemsRef.current = targetItems;
    setMissingTeamsOpen(true);
    setMissingTeamsLoading(true);
    setMissingTeamsError(null);
    setMissingTeamsRows([]);

    const providerToUse =
      providerOverride ||
      (apiProvider === "openrouter"
        ? "openrouter"
        : teamProviderInfo?.serverOpenRouterConfigured && !geminiApiKey.trim()
          ? "openrouter"
          : apiProvider);
    const keyForProvider = providerToUse === "openrouter" ? "" : geminiApiKey.trim();

    // Compact live-feed hint list so the AI returns exact English spellings
    // used by today's live competitions and clubs.
    const liveHints: Array<{ league: string; country?: string; teams: string[] }> = [];
    if (liveDay) {
      const leagueMeta = new Map<string, { name: string; country?: string }>();
      for (const l of liveDay.leagues) {
        leagueMeta.set(l.id, { name: l.name, country: l.country });
      }
      const teamsByLeague = new Map<string, Set<string>>();
      for (const m of liveDay.matches) {
        let bucket = teamsByLeague.get(m.leagueId);
        if (!bucket) {
          bucket = new Set<string>();
          teamsByLeague.set(m.leagueId, bucket);
        }
        if (m.home?.name) bucket.add(m.home.name);
        if (m.away?.name) bucket.add(m.away.name);
      }
      for (const [leagueId, teamSet] of teamsByLeague.entries()) {
        if (liveHints.length >= 60) break;
        const meta = leagueMeta.get(leagueId);
        if (!meta?.name || teamSet.size === 0) continue;
        liveHints.push({
          league: meta.name,
          country: meta.country,
          teams: Array.from(teamSet).slice(0, 40),
        });
      }
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 55_000);
      let response: Response;
      try {
        response = await apiFetch("/api/resolve-missing-teams", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: targetItems,
            liveHints,
            apiProvider: providerToUse,
            customApiKey: keyForProvider,
            ...(providerToUse === "openrouter"
              ? { openRouterEntries: serializeOpenRouterConnections(openRouterConnections) }
              : {}),
          }),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeout);
      }
      const { data, raw } = await readJson(response);
      if (!response.ok || !data) throw new Error(data?.error || describeBadResponse(response, raw));
      if (!Array.isArray(data.teams) || data.teams.length === 0) {
        throw new Error(
          language === "mm"
            ? "AI မှ မရှိသေးသော အသင်းအချက်အလက် မရရှိပါ။"
            : "The AI returned no team suggestions."
        );
      }
      const reviewRows: MissingTeamReviewRow[] = data.teams.map((entry: any, i: number) => {
        const sourceLeague = String(entry?.sourceLeague || "").trim();
        const sourceName = String(entry?.sourceName || "").trim();
        const league = String(entry?.league || sourceLeague).trim();
        const burmese = String(entry?.burmese || sourceName).trim();
        const name = String(entry?.name || "").trim();
        const rawAliases: string[] = Array.isArray(entry?.aliases)
          ? entry.aliases.map((a: unknown) => String(a || "").trim()).filter(Boolean)
          : [];
        const dedupedAliases: string[] = [];
        const seenAlias = new Set<string>([burmese.toLocaleLowerCase()]);
        for (const candidate of [name, sourceName, ...rawAliases]) {
          const k = candidate.toLocaleLowerCase();
          if (!candidate || seenAlias.has(k)) continue;
          seenAlias.add(k);
          dedupedAliases.push(candidate);
        }
        return {
          id: `mt-${i}-${liveNameKey(sourceLeague || league)}-${liveNameKey(sourceName || burmese)}`,
          selected: Boolean(league && burmese),
          sourceLeague,
          sourceName,
          league,
          burmese,
          name,
          aliasesText: dedupedAliases.join(", "),
        };
      });
      setMissingTeamsRows(reviewRows);
    } catch (err: any) {
      if (err?.name === "AbortError") {
        setMissingTeamsError(
          language === "mm"
            ? "AI မှ အချိန်မီ မပြန်နိုင်ပါ။ ထပ်မံကြိုးစားပါ သို့မဟုတ် အခြား AI ဝန်ဆောင်မှုကို ရွေးပါ။"
            : "The AI timed out. Please try again or switch the AI provider in Settings."
        );
      } else {
        setMissingTeamsError(
          err?.message ||
            (language === "mm"
              ? "မရှိသေးသော အသင်းများကို ရှာဖွေရာတွင် အမှားဖြစ်သည်။"
              : "Could not resolve missing teams.")
        );
      }
    } finally {
      setMissingTeamsLoading(false);
    }
  };

  const handleSaveMissingTeams = async () => {
    if (!firebaseUid) {
      setMissingTeamsError(
        language === "mm"
          ? "အရင်ဆုံး Google Account ဝင်ပေးပါ။"
          : "Please sign in with Google first."
      );
      return;
    }
    const toSave = missingTeamsRows.filter(
      (row) => row.selected && row.league.trim() && row.burmese.trim()
    );
    if (toSave.length === 0) return;

    setMissingTeamsSaving(true);
    setMissingTeamsError(null);

    const results = await Promise.allSettled(
      toSave.map((row) => {
        const league = row.league.trim();
        const teamName = row.burmese.trim();
        const englishName = row.name.trim();
        const sourceName = row.sourceName.trim();
        const combinedAliases = parseAliasesInput(
          [sourceName, englishName, row.aliasesText].filter(Boolean).join(", "),
          teamName
        );
        const existingOv = findOverrideForTeam(league, teamName);
        return saveTeamOverride(
          firebaseUid,
          {
            action: "upsert",
            league,
            teamName,
            originalName: existingOv?.originalName || "",
            aliases: combinedAliases,
          },
          existingOv?.id
        );
      })
    );

    const savedOverrides: TeamOverride[] = [];
    const savedRows: MissingTeamReviewRow[] = [];
    const failedIds = new Set<string>();
    let firstError = "";
    results.forEach((outcome, idx) => {
      if (outcome.status === "fulfilled") {
        savedOverrides.push(outcome.value);
        savedRows.push(toSave[idx]);
      } else {
        failedIds.add(toSave[idx].id);
        if (!firstError) {
          firstError = outcome.reason instanceof Error ? outcome.reason.message : String(outcome.reason);
        }
      }
    });

    if (savedOverrides.length > 0) {
      const leagueRemap = new Map<string, string>();
      for (const row of savedRows) {
        const cleanLeague = row.league.trim();
        const cleanSourceLeague = row.sourceLeague.trim();
        const badge = findLeagueBadgeFile(cleanLeague);
        if (badge) {
          rememberLeagueBadge(cleanLeague, badge);
          if (cleanSourceLeague) rememberLeagueBadge(cleanSourceLeague, badge);
        }
        if (cleanSourceLeague && cleanLeague && teamKey(cleanSourceLeague) !== teamKey(cleanLeague)) {
          leagueRemap.set(teamKey(cleanSourceLeague), cleanLeague);
        }
      }
      if (leagueRemap.size > 0) {
        setLeagueAliasesMap((prev) => {
          const next: Record<string, string> = { ...prev };
          leagueRemap.forEach((canonical, aliasKey) => {
            next[aliasKey] = canonical;
          });
          const entries = Object.entries(next).slice(-200);
          const capped = Object.fromEntries(entries);
          safeSetLocalStorage("odds_league_aliases", JSON.stringify(capped));
          return capped;
        });
      }
      const savedIds = new Set(savedOverrides.map((item) => item.id));
      applyLocalOverride(
        [
          ...teamOverrides.filter((item) => !savedIds.has(item.id)),
          ...savedOverrides,
        ],
        leagueRemap
      );
      flashToast(
        language === "mm"
          ? `အသင်း ${savedOverrides.length} သင်းကို သိမ်းပြီး Live Scores နှင့် ပြန်ချိတ်ပြီးပါပြီ`
          : `Saved ${savedOverrides.length} team${savedOverrides.length === 1 ? "" : "s"} and updated Live links`,
        3600
      );
    }

    setMissingTeamsSaving(false);
    if (failedIds.size === 0) {
      setMissingTeamsOpen(false);
      setMissingTeamsRows([]);
    } else {
      setMissingTeamsRows((prev) => prev.filter((row) => failedIds.has(row.id)));
      setMissingTeamsError(
        language === "mm"
          ? `အသင်း ${failedIds.size} သင်း မသိမ်းနိုင်ပါ: ${firstError}`
          : `Could not save ${failedIds.size} team${failedIds.size === 1 ? "" : "s"}: ${firstError}`
      );
    }
  };

  /**
   * Background auto Fill-Missing.
   *
   * The same AI endpoint behind the manual button is called quietly for new
   * registry-missing clubs, results are saved overrides, and a name that has
   * already been attempted is skipped for six hours (and failed names do not
   * loop).  This is what lets an unseen lower-league club teach itself without
   * the reader pressing anything.
   */
  const requestMissingTeamsAuto = async (
    targetItems: Array<{ league: string; teamName: string }>
  ): Promise<MissingTeamReviewRow[]> => {
    const providerToUse =
      apiProvider === "openrouter"
        ? "openrouter"
        : teamProviderInfo?.serverOpenRouterConfigured && !geminiApiKey.trim()
          ? "openrouter"
          : apiProvider;
    const keyForProvider = providerToUse === "openrouter" ? "" : geminiApiKey.trim();
    const liveHints: Array<{ league: string; country?: string; teams: string[] }> = [];
    if (liveDay) {
      const leagueMeta = new Map<string, { name: string; country?: string }>();
      for (const l of liveDay.leagues) leagueMeta.set(l.id, { name: l.name, country: l.country });
      const teamsByLeague = new Map<string, Set<string>>();
      for (const m of liveDay.matches) {
        let bucket = teamsByLeague.get(m.leagueId);
        if (!bucket) {
          bucket = new Set<string>();
          teamsByLeague.set(m.leagueId, bucket);
        }
        if (m.home?.name) bucket.add(m.home.name);
        if (m.away?.name) bucket.add(m.away.name);
      }
      for (const [leagueId, teamSet] of teamsByLeague.entries()) {
        if (liveHints.length >= 60) break;
        const meta = leagueMeta.get(leagueId);
        if (!meta?.name || teamSet.size === 0) continue;
        liveHints.push({
          league: meta.name,
          country: meta.country,
          teams: Array.from(teamSet).slice(0, 40),
        });
      }
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 55_000);
    let response: Response;
    try {
      response = await apiFetch("/api/resolve-missing-teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: targetItems,
          liveHints,
          apiProvider: providerToUse,
          customApiKey: keyForProvider,
          ...(providerToUse === "openrouter"
            ? { openRouterEntries: serializeOpenRouterConnections(openRouterConnections) }
            : {}),
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
    const { data, raw } = await readJson(response);
    if (!response.ok || !data) throw new Error(data?.error || describeBadResponse(response, raw));
    if (!Array.isArray(data.teams) || data.teams.length === 0) return [];
    return data.teams.map((entry: any, i: number) => {
      const sourceLeague = String(entry?.sourceLeague || "").trim();
      const sourceName = String(entry?.sourceName || "").trim();
      const league = String(entry?.league || sourceLeague).trim();
      const burmese = String(entry?.burmese || sourceName).trim();
      const name = String(entry?.name || "").trim();
      const rawAliases: string[] = Array.isArray(entry?.aliases)
        ? entry.aliases.map((a: unknown) => String(a || "").trim()).filter(Boolean)
        : [];
      const dedupedAliases: string[] = [];
      const seenAlias = new Set<string>([burmese.toLocaleLowerCase()]);
      for (const candidate of [name, sourceName, ...rawAliases]) {
        const k = candidate.toLocaleLowerCase();
        if (!candidate || seenAlias.has(k)) continue;
        seenAlias.add(k);
        dedupedAliases.push(candidate);
      }
      return {
        id: `auto-mt-${i}-${liveNameKey(sourceLeague || league)}-${liveNameKey(sourceName || burmese)}`,
        selected: Boolean(league && burmese),
        sourceLeague,
        sourceName,
        league,
        burmese,
        name,
        aliasesText: dedupedAliases.join(", "),
      };
    });
  };

  const persistMissingTeamsAuto = async (toSave: MissingTeamReviewRow[]): Promise<number> => {
    const uid = firebaseUidRef.current;
    if (!uid) return 0;
    const results = await Promise.allSettled(
      toSave.map((row) => {
        const league = row.league.trim();
        const teamName = row.burmese.trim();
        const englishName = row.name.trim();
        const sourceName = row.sourceName.trim();
        const combinedAliases = parseAliasesInput(
          [sourceName, englishName, row.aliasesText].filter(Boolean).join(", "),
          teamName
        );
        const existingOv = findOverrideForTeam(league, teamName);
        return saveTeamOverride(
          uid,
          {
            action: "upsert",
            league,
            teamName,
            originalName: existingOv?.originalName || "",
            aliases: combinedAliases,
          },
          existingOv?.id
        );
      })
    );
    const savedOverrides: TeamOverride[] = [];
    const savedRows: MissingTeamReviewRow[] = [];
    results.forEach((outcome, idx) => {
      if (outcome.status === "fulfilled") {
        savedOverrides.push(outcome.value);
        savedRows.push(toSave[idx]);
      }
    });
    if (savedOverrides.length === 0) return 0;
    const leagueRemap = new Map<string, string>();
    for (const row of savedRows) {
      const cleanLeague = row.league.trim();
      const cleanSourceLeague = row.sourceLeague.trim();
      const badge = findLeagueBadgeFile(cleanLeague);
      if (badge) {
        rememberLeagueBadge(cleanLeague, badge);
        if (cleanSourceLeague) rememberLeagueBadge(cleanSourceLeague, badge);
      }
      if (cleanSourceLeague && cleanLeague && teamKey(cleanSourceLeague) !== teamKey(cleanLeague)) {
        leagueRemap.set(teamKey(cleanSourceLeague), cleanLeague);
      }
    }
    if (leagueRemap.size > 0) {
      setLeagueAliasesMap((prev) => {
        const next: Record<string, string> = { ...prev };
        leagueRemap.forEach((canonical, aliasKey) => {
          next[aliasKey] = canonical;
        });
        const capped = Object.fromEntries(Object.entries(next).slice(-200));
        safeSetLocalStorage("odds_league_aliases", JSON.stringify(capped));
        return capped;
      });
    }
    const savedIds = new Set(savedOverrides.map((item) => item.id));
    applyLocalOverride(
      [
        ...teamOverridesRef.current.filter((item) => !savedIds.has(item.id)),
        ...savedOverrides,
      ],
      leagueRemap
    );
    return savedOverrides.length;
  };

  useEffect(() => {
    if (!firebaseUid) return;
    if (missingTeamsOpen || missingTeamsLoading || missingTeamsSaving) return;
    if (missingRegistryEntries.length === 0) return;
    if (autoFillBusyRef.current) return;
    const hasProvider = Boolean(
      geminiApiKey.trim() ||
        (apiProvider === "openrouter" && openRouterConnections.length > 0) ||
        teamProviderInfo?.serverOpenRouterConfigured
    );
    if (!hasProvider) return;
    if (Object.keys(autoFillAttemptsRef.current).length === 0) {
      try {
        const raw = localStorage.getItem(AUTO_FILL_ATTEMPTS_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          const loaded: Record<string, number> = {};
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === "number" && Number.isFinite(v)) loaded[k] = v;
          }
          autoFillAttemptsRef.current = loaded;
        }
      } catch {}
    }
    const now = Date.now();
    const freshItems = missingRegistryEntries
      .filter((item) => {
        const key = `${liveNameKey(item.league)}\u0000${liveNameKey(item.teamName)}`;
        const last = autoFillAttemptsRef.current[key];
        return !last || now - last > 6 * 60 * 60_000;
      })
      .slice(0, 12);
    if (freshItems.length === 0) return;
    const timer = window.setTimeout(async () => {
      if (autoFillBusyRef.current) return;
      autoFillBusyRef.current = true;
      const stamped = { ...autoFillAttemptsRef.current };
      for (const item of freshItems) {
        stamped[`${liveNameKey(item.league)}\u0000${liveNameKey(item.teamName)}`] = now;
      }
      const cappedAttempts = Object.fromEntries(
        Object.entries(stamped)
          .sort((a, b) => a[1] - b[1])
          .slice(-300)
      );
      autoFillAttemptsRef.current = cappedAttempts;
      safeSetLocalStorage(AUTO_FILL_ATTEMPTS_KEY, JSON.stringify(cappedAttempts));
      try {
        const rows = await requestMissingTeamsAuto(freshItems);
        const valid = rows.filter((row) => row.selected && row.league.trim() && row.burmese.trim());
        if (valid.length > 0) {
          const savedCount = await persistMissingTeamsAuto(valid);
          if (savedCount > 0) {
            flashToast(
              languageRef.current === "mm"
                ? `အသင်းအသစ် ${savedCount} သင်းကို အလိုအလျောက် ဖြည့်ပြီး ပြန်ချိတ်ပြီးပါပြီ`
                : `Auto-filled ${savedCount} team${savedCount === 1 ? "" : "s"} and re-linked`,
              4200
            );
          }
        }
      } catch {
        // Silent: a failed attempt waits for the six-hour cooldown.
      } finally {
        autoFillBusyRef.current = false;
      }
    }, 5000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    firebaseUid,
    missingRegistryEntries,
    missingTeamsOpen,
    missingTeamsLoading,
    missingTeamsSaving,
    geminiApiKey,
    apiProvider,
    openRouterConnections,
    teamProviderInfo,
  ]);

  /**
   * The sheet prints an "↑" immediately to the RIGHT of the team name that owns
   * Body 2. We render that arrow inline after the team name, so no extra column
   * is needed — the arrow alone tells you which side carries the price.
   */

  /** Body 1 and Body 2 are printed in the same unit (e.g. "1 -70"), so a
   *  price change is simply "did the text change?". */
  const hasChange = (current?: string, previous?: string) => {
    const a = (current || "").trim();
    const b = (previous || "").trim();
    return !!b && a !== b;
  };

  const TRACKED_FIELDS = ["handicap", "awayOdds", "goalLine", "goalDown"] as const;

  const changedFields = (m: ScannedMatch) =>
    TRACKED_FIELDS.filter((f) => hasChange(m[f], m[`prev${f[0].toUpperCase()}${f.slice(1)}` as keyof ScannedMatch] as string));

  const changedCount = (list: ScannedMatch[]) => list.filter((m) => changedFields(m).length > 0).length;

  const currentChangedCount = changedCount(currentScannedList);

  /**
   * Freezes the current prices as "before 5:30pm" so the next scan can be
   * compared against them. Call this before re-scanning.
   *
   * The baseline is stored separately from the scanned list, because the next
   * scan replaces that list from top to bottom — anything kept only inside it
   * would be lost exactly when it is needed. The list itself also keeps the
   * prices in its `prev*` slots, so a hand edit straight after saving still
   * shows up as a change.
   */
  /**
   * The menu shows whether the selected provider actually has a key. Only a
   * masked tail is ever rendered, so nothing usable leaks on screen.
   */
  const activeKeys =
    apiProvider === "openrouter"
      ? openRouterConnections.map((connection) => connection.apiKey)
      : splitApiKeys(geminiApiKey);
  const keyActive = activeKeys.length > 0;
  const maskedKey = keyActive
    ? activeKeys.length === 1
      ? maskApiKey(activeKeys[0])
      : `${activeKeys.length} keys · ${maskApiKey(activeKeys[0])}`
    : "";

  /**
   * Light mode has a white page, so the 400/500 emerald and amber the dark
   * theme uses fall to ~2:1 contrast and read as washed-out. These pair helpers
   * keep the same hue but drop to the 600/700 shade on light backgrounds.
   */
  const accent = (dark: string, light: string) => (isLight ? light : dark);
  const GOOD = "text-good";
  const WARN = "text-warn";
  const goodText = accent("text-good", GOOD);
  const goodSoftText = accent("text-good", GOOD);
  const warnText = accent("text-warn", WARN);
  const goodChip = isLight
    ? "bg-[#10B981]/[0.08] text-good-ink border-[#10B981]/30"
    : "bg-fill/15 text-good border-[#10B981]/30";
  const warnChip = isLight
    ? "bg-amber-50 text-warn border-amber-300"
    : "bg-amber-500/15 text-warn border-amber-500/30";

  const pageTitle =
    activeTab === "dashboard"
      ? t("dash")
      : activeTab === "scan"
      ? t("scan")
      : activeTab === "compare"
      ? t("compare")
      : activeTab === "history"
      ? t("history")
      : activeTab === "teamNames"
      ? language === "mm"
        ? "အသင်းနာမည်များ"
        : "Team Names"
      : activeTab === "liveScores"
      ? language === "mm"
        ? "Live ရလဒ်"
        : "Live Scores"
      : activeTab === "prediction"
      ? language === "mm"
        ? "ခန့်မှန်းချက်"
        : "Prediction"
      : activeTab === "users"
      ? language === "mm"
        ? "Users & ခွင့်ပြုချက်"
        : "Users & Access"
      : activeTab === "broadcast"
      ? language === "mm"
        ? "Notice ပို့ရန်"
        : "Send Notice"
      : activeTab === "userPreview"
      ? language === "mm"
        ? "User App Preview"
        : "User App Preview"
      : t("settings");

  const compareDiffCount = result?.matches?.filter((m) => m.hasDiscrepancy).length || 0;
  /* Which of the five bottom-bar slots is selected. The drawer tabs
     (history / team names / settings) all live behind Menu, so they light the
     fifth slot up rather than inventing a position for themselves. */
  const mobileNavSlot: string =
    activeTab === "dashboard" ||
    activeTab === "scan" ||
    activeTab === "compare" ||
    activeTab === "liveScores"
      ? activeTab
      : "menu";
  const totalTeamCount = leagueTeams.reduce((sum, g) => sum + g.teams.length, 0);
  const todayLabel = useMemo(() => {
    try {
      return new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      }).format(new Date());
    } catch {
      return "";
    }
  }, []);

  const pageSubtitle =
    activeTab === "dashboard"
      ? [
          todayLabel,
          localScanned.length > 0 || onlineScanned.length > 0
            ? `Local ${localScanned.length} · Online ${onlineScanned.length}`
            : "",
        ]
          .filter(Boolean)
          .join(" · ")
      : activeTab === "scan"
      ? `Local ${localScanned.length} · Online ${onlineScanned.length}`
      : activeTab === "compare" && (result?.matches?.length || 0) > 0
      ? language === "mm"
        ? `စုစုပေါင်း ${result?.matches?.length || 0} ပွဲ · ကွာဟချက် ${compareDiffCount}`
        : `${result?.matches?.length || 0} matched · ${compareDiffCount} diff`
      : activeTab === "teamNames"
      ? `${leagueTeams.length}L · ${totalTeamCount}T`
      : activeTab === "prediction"
      ? "Market % · Poisson · Calibration"
      : activeTab === "users"
      ? language === "mm"
        ? `အဖွဲ့ဝင် ${managedMembers.length} ဦး · စောင့်ဆိုင်း ${pendingUsersCount}`
        : `${managedMembers.length} members · ${pendingUsersCount} pending`
      : activeTab === "broadcast"
      ? language === "mm"
        ? `လက်ရှိပြသနေသော Notice ${activeBroadcastCount} ခု`
        : `${activeBroadcastCount} active broadcast notices`
      : activeTab === "userPreview"
      ? language === "mm"
        ? "Users အတွက် Web & APK UI အစမ်းမြင်ကွင်း"
        : "Interactive preview for Web & APK users"
      : activeTab === "history" && history.length > 0
      ? language === "mm"
        ? `သိမ်းထားသော ဇယား ${history.length} ခု`
        : `${history.length} saved sheets`
      : "";

  /** Shared look for the round 44px glass controls in the tablet/desktop top
   *  bar, matching the phone greeting buttons. The display utility is set per
   *  button: mixing `hidden` with a base `inline-flex` here would let the base
   *  class win and leak the desktop toggle onto mobile. */
  const headerIconButton = `h-11 w-11 items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus shrink-0 ${
    isLight
      ? "bg-black/[0.05] text-[#3a3a3c] hover:bg-black/[0.09]"
      : "bg-white/[0.08] text-[#d1d1d6] hover:bg-white/[0.14]"
  }`;

  /** The phone drawer is a full-height overlay, so close it on Escape and stop
   *  the page behind it from scrolling while it is open. */
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!zoomedUpload) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setZoomedUpload(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [zoomedUpload]);

  useEffect(() => {
    const media = window.matchMedia?.("(min-width: 1280px)");
    if (!media) return;
    const sync = () => setIsXlViewport(media.matches);
    sync();
    media.addEventListener?.("change", sync);
    return () => media.removeEventListener?.("change", sync);
  }, []);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setSplashMinElapsed(true), prefersReduced ? 120 : 1800);
    return () => window.clearTimeout(timer);
  }, []);

  const splashExiting = splashMinElapsed && !isCheckingAuth;

  useEffect(() => {
    if (!splashExiting) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setSplashUnmounted(true), prefersReduced ? 20 : 300);
    return () => window.clearTimeout(timer);
  }, [splashExiting]);

  /** Keep the app underneath out of the tab order only while the splash is
   *  actually covering it — on xl the splash is `display: none`. */
  const splashBlocksApp = !splashUnmounted && !isXlViewport;

  const splashOverlay = !splashUnmounted ? (
    <MobileSplashScreen
      isLight={isLight}
      language={language}
      appName={t("appName")}
      appSub={t("appSub")}
      exiting={splashExiting}
    />
  ) : null;

  if (isCheckingAuth) {
    return (
      <>
        {splashOverlay}
        <div
          inert={splashBlocksApp}
          className={`min-h-dvh flex items-center justify-center p-6 ${
            isLight ? "bg-slate-50 text-slate-900" : "bg-slate-950 text-slate-100"
          }`}
        >
          <div className="flex flex-col items-center gap-3.5 text-center">
            <div className="relative flex items-center justify-center">
              <BrandLogo size={52} className="drop-shadow-lg" />
            </div>
            <div className="flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-good animate-spin" />
              <p className={`text-sm font-medium ${isLight ? "text-slate-600" : "text-slate-300"}`}>
                {language === "mm" ? "Google အကောင့် အခြေအနေ စစ်ဆေးနေသည်…" : "Checking Google account session…"}
              </p>
            </div>
          </div>
        </div>
      </>
    );
  }

  // Only unauthenticated visitors see the full sign-in screen. A signed-in
  // user whose Google Sheets token expired keeps using the app; the Sheets
  // save panel asks them to reconnect the scope there.
  if (needsAuth && !googleAuthUser) {
    return (
      <>
        {splashOverlay}
        <div
        inert={splashBlocksApp}
        className={`relative min-h-dvh flex flex-col overflow-x-hidden transition-colors duration-200 ${
          isLight ? "bg-slate-50 text-slate-900" : "bg-slate-950 text-slate-100"
        }`}
      >
        {/* Atmospheric field + football pitch lines */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 ${
            isLight
              ? "bg-[radial-gradient(ellipse_68%_50%_at_18%_38%,_rgba(16,185,129,0.085),_transparent_70%),radial-gradient(ellipse_50%_40%_at_84%_16%,_rgba(15,23,42,0.045),_transparent_70%),radial-gradient(ellipse_52%_42%_at_76%_88%,_rgba(16,185,129,0.045),_transparent_68%)]"
              : "bg-[radial-gradient(ellipse_62%_56%_at_20%_42%,_rgba(16,185,129,0.135),_transparent_70%),radial-gradient(ellipse_48%_38%_at_82%_14%,_rgba(255,255,255,0.06),_transparent_68%),radial-gradient(ellipse_46%_40%_at_78%_88%,_rgba(16,185,129,0.055),_transparent_68%)]"
          }`}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 ${
            isLight
              ? "opacity-[0.35] [background-image:radial-gradient(rgba(15,23,42,0.10)_0.7px,transparent_0.7px)] [background-size:24px_24px]"
              : "opacity-[0.18] [background-image:radial-gradient(rgba(148,163,184,0.35)_0.7px,transparent_0.7px)] [background-size:24px_24px]"
          }`}
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMinYMid slice"
          fill="none"
          className={`pointer-events-none absolute inset-0 h-full w-full ${
            isLight ? "text-slate-900/[0.04]" : "text-good/[0.06]"
          }`}
        >
          {/* Pitch outline */}
          <rect x="60" y="180" width="740" height="540" rx="28" stroke="currentColor" strokeWidth="1.2" />
          {/* Halfway line */}
          <line x1="430" y1="180" x2="430" y2="720" stroke="currentColor" strokeWidth="1.2" />
          {/* Center circle */}
          <circle cx="430" cy="450" r="95" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="430" cy="450" r="5" fill="currentColor" />

          {/* Left penalty box */}
          <path d="M 60 285 H 172 A 18 18 0 0 1 190 303 V 597 A 18 18 0 0 1 172 615 H 60" stroke="currentColor" strokeWidth="1.2" />
          {/* Left goal area */}
          <path d="M 60 365 H 101 A 14 14 0 0 1 115 379 V 521 A 14 14 0 0 1 101 535 H 60" stroke="currentColor" strokeWidth="1.2" />
          {/* Left goal (inside) */}
          <path d="M 60 410 H 74 A 8 8 0 0 1 82 418 V 482 A 8 8 0 0 1 74 490 H 60" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="165" cy="450" r="4" fill="currentColor" />

          {/* Right penalty box */}
          <path d="M 800 285 H 688 A 18 18 0 0 0 670 303 V 597 A 18 18 0 0 0 688 615 H 800" stroke="currentColor" strokeWidth="1.2" />
          {/* Right goal area */}
          <path d="M 800 365 H 759 A 14 14 0 0 0 745 379 V 521 A 14 14 0 0 0 759 535 H 800" stroke="currentColor" strokeWidth="1.2" />
          {/* Right goal (inside) */}
          <path d="M 800 410 H 786 A 8 8 0 0 0 778 418 V 482 A 8 8 0 0 0 786 490 H 800" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="695" cy="450" r="4" fill="currentColor" />
        </svg>

        {/* Minimal single-row utility bar. The title hides on the narrowest
            phones so the logo and the two controls never fight for space. */}
        <header className="relative z-10 w-full max-w-6xl mx-auto px-3 sm:px-6 lg:px-10 pt-[max(1.25rem,env(safe-area-inset-top))] pb-2 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandLogo size={38} className="shrink-0 drop-shadow-sm" />
            <span className={`hidden truncate text-sm font-bold tracking-tight min-[380px]:block sm:text-sm ${isLight ? "text-slate-900" : "text-white"}`}>
              {t("appName")}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => saveSettings({ theme: isLight ? "dark" : "light" })}
              aria-label={isLight ? "Switch to dark mode" : "Switch to light mode"}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-full border transition ${
                isLight
                  ? "border-slate-200 bg-white/80 text-slate-600 hover:bg-white"
                  : "border-slate-800 bg-slate-900/80 text-slate-300 hover:bg-slate-800"
              }`}
            >
              {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => saveSettings({ language: language === "mm" ? "en" : "mm" })}
              aria-label={language === "mm" ? "Switch to English" : "Switch to Myanmar"}
              title={language === "mm" ? "English" : "မြန်မာ"}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-full border transition ${
                isLight
                  ? "border-slate-200 bg-white/80 text-slate-700 hover:bg-white"
                  : "border-slate-800 bg-slate-900/80 text-slate-200 hover:bg-slate-800"
              }`}
            >
              <Languages className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Centered editorial stage.
            Phone portrait: stacked, centred. Generous vertical rhythm so the
            headline, the tagline and the card breathe instead of reading as one
            squeezed block. From `md` up it becomes two columns. */}
        <main className="relative z-10 flex-1 flex items-center justify-center px-3 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-8 sm:px-6 sm:py-12 lg:px-12 lg:py-16">
          <div className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-12 items-center gap-10 sm:gap-14 md:gap-10 lg:gap-20">
            <div className="md:col-span-7 space-y-6 text-center sm:space-y-7 md:text-left">
              <div className="hidden sm:flex justify-center md:justify-start">
                <BrandLogo size={56} className="drop-shadow-[0_16px_20px_rgba(2,6,23,0.35)] lg:hidden" />
                <BrandLogo size={64} className="hidden drop-shadow-[0_16px_20px_rgba(2,6,23,0.35)] lg:block" />
              </div>
              <div className="space-y-4 sm:space-y-5">
                <h1
                  className={`text-[26px] leading-[1.28] font-bold tracking-tight [text-wrap:balance] min-[400px]:text-[28px] sm:text-4xl lg:text-5xl ${
                    isLight ? "text-slate-900" : "text-white"
                  }`}
                >
                  {t("appName")}
                </h1>
                <p
                  className={`mx-auto max-w-lg text-[15px] leading-[1.75] sm:text-lg lg:text-xl ${
                    isLight ? "text-slate-600" : "text-slate-400"
                  }`}
                >
                  {t("appSub")}
                </p>
              </div>

              <div
                className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 pt-1 text-xs font-medium sm:text-sm md:justify-start ${
                  isLight ? "text-slate-500" : "text-slate-400"
                }`}
              >
                <span>{language === "mm" ? "ကြေးစာရွက် Scan" : "Odds Sheet Scan"}</span>
                <span aria-hidden="true">·</span>
                <span>{language === "mm" ? "ပွဲစဉ် နှိုင်းယှဉ်ချက်" : "Match Comparison"}</span>
                <span aria-hidden="true">·</span>
                <span>Google Sheets</span>
              </div>
            </div>

            <div className="md:col-span-5">
              <div
                className={`relative w-full max-w-md mx-auto overflow-hidden rounded-[28px] border p-6 sm:p-8 shadow-2xl backdrop-blur-xl ${
                  isLight
                    ? "bg-white/80 border-white/70 shadow-slate-300/40"
                    : "bg-white/[0.06] border-white/[0.10] shadow-black/40"
                }`}
              >
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 glass-tint-auth" />

                <div className="relative space-y-6">
                  <div className="space-y-2">
                    <div className="space-y-1.5">
                      <h2 className={`text-2xl sm:text-[28px] font-bold tracking-tight ${isLight ? "text-slate-900" : "text-white"}`}>
                        {language === "mm" ? "အကောင့်ဝင်ရောက်ရန်" : "Sign in"}
                      </h2>
                      <p className={`text-sm leading-relaxed ${isLight ? "text-slate-600" : "text-slate-300/80"}`}>
                        {language === "mm"
                          ? "သင့် Google Account ဖြင့် ဆက်လက်ဝင်ရောက်ပြီး စတင်အသုံးပြုပါ"
                          : "Continue with your Google account to get started"}
                      </p>
                    </div>
                  </div>

                  {authNotice && (
                    <p
                      className={`rounded-2xl px-4 py-3 text-xs border ${
                        isLight
                          ? "bg-red-50 border-red-200 text-bad"
                          : "bg-red-500/10 border-red-500/30 text-bad"
                      }`}
                    >
                      {authNotice}
                    </p>
                  )}

                  <div className="space-y-4">
                    <GoogleSignInButton
                      onClick={() => void handleGoogleSheetsSignIn()}
                      disabled={googleAuthLoading}
                      label={
                        googleAuthLoading
                          ? language === "mm"
                            ? "ဝင်ရောက်နေသည်…"
                            : "Signing in…"
                          : language === "mm"
                          ? "Google ဖြင့် ဝင်ရောက်ရန်"
                          : "Sign in with Google"
                      }
                      className="w-full h-12 text-sm font-semibold !rounded-2xl"
                    />

                    <div className={`flex items-center gap-3 text-[11px] ${isLight ? "text-slate-400" : "text-slate-500"}`}>
                      <div className={`h-px flex-1 ${isLight ? "bg-slate-200" : "bg-white/10"}`} />
                      <span className="shrink-0">{language === "mm" ? "လုံခြုံစိတ်ချရသော ဝင်ရောက်မှု" : "Secure sign-in"}</span>
                      <div className={`h-px flex-1 ${isLight ? "bg-slate-200" : "bg-white/10"}`} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
      </>
    );
  }

  return (
    <>
      {splashOverlay}
      <div
      inert={splashBlocksApp}
      /* `100dvh` (not `h-screen`) so the iOS/Android browser toolbar collapsing
         neither clips the last row nor leaves a strip of dead space. Desktop
         keeps the plain viewport height, where no dynamic chrome exists. */
      className={`liquid-canvas h-[100dvh] md:h-screen overflow-hidden flex flex-col md:flex-row font-sans text-base transition-colors duration-200 pt-[env(safe-area-inset-top)] md:pt-0 ${
        isLight
          ? "text-[#111113]"
          : "text-[#f5f5f7] selection:bg-white/25 selection:text-white"
      }`}
    >
      {/* LEFT SIDEBAR MENU — pinned: it never scrolls with the page. */}
      <Sidebar
        language={language}
        isLight={isLight}
        activeTab={activeTab}
        mobileMenuOpen={mobileMenuOpen}
        onToggleMobile={() => setMobileMenuOpen((open) => !open)}
        onToggleCollapse={toggleSidebar}
        collapsed={sidebarCollapsed}
        onSelect={(tab) => {
          setMobileMenuOpen(false);
          if (tab === "settings") {
            pendingSettingsSectionRef.current = null;
            setSettingsSection(null);
          }
          startTransition(() => setActiveTab(tab));
        }}
        t={t}
        scanCount={localScanned.length + mix555Scanned.length + onlineScanned.length}
        compareCount={result?.matches?.filter((m) => m.hasDiscrepancy).length || 0}
        historyCount={history.length}
        teamCount={leagueTeams.reduce((sum, g) => sum + g.teams.length, 0)}
        usersCount={managedMembers.length}
        usersPendingCount={pendingUsersCount}
        broadcastCount={activeBroadcastCount}
        apiProvider={apiProvider}
        keyActive={keyActive}
        maskedKey={maskedKey}
        apiSettingsActive={activeTab === "settings" && settingsSection === "api"}
        onOpenApiSettings={() => {
          setMobileMenuOpen(false);
          openSettingsSection("api");
        }}
      />

      {/* Main Content Area — the only column that scrolls. */}
      <div ref={scrollRef} className="flex-1 flex flex-col min-w-0 overflow-y-auto overflow-x-hidden">
        {/* Top bar — desktop/tablet only. Phones get the slim app bar below
            instead: title + a search icon that opens the search overlay. */}
        <header
          className="hidden md:flex h-header px-4 lg:px-shell-lg items-center justify-between gap-3 sticky top-0 z-20 shrink-0 liquid-glass-bar"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex flex-col justify-center min-w-0 leading-tight">
              <span
                className={`text-base font-bold tracking-tight truncate ${
                  isLight ? "text-[#111113]" : "text-[#f5f5f7]"
                }`}
              >
                {pageTitle}
              </span>
              {pageSubtitle && (
                <span
                  className={`text-xs truncate mt-0.5 ${
                    isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
                  }`}
                >
                  {pageSubtitle}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-1 items-center justify-end gap-2 min-w-0">
            <GlobalSearch
              hits={searchHits}
              language={language}
              isLight={isLight}
              onSelect={handleSearchSelect}
              showShortcutHint
              className="hidden xl:block w-64 xl:w-80"
            />
            <button
              type="button"
              onClick={() => setMobileSearchOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={mobileSearchOpen}
              aria-label={language === "mm" ? "ရှာရန်" : "Search"}
              title={language === "mm" ? "ရှာရန်" : "Search"}
              className={`inline-flex xl:hidden ${headerIconButton}`}
            >
              <Search className="h-[18px] w-[18px]" strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={() => setMix555NoticeOpen(true)}
              aria-label={language === "mm" ? "ကြေးပြောင်း အသိပေးချက်များ" : "Odds change notices"}
              title={language === "mm" ? "ကြေးပြောင်း အသိပေးချက်များ" : "Odds change notices"}
              className={`relative inline-flex ${headerIconButton}`}
            >
              <Bell className="h-[18px] w-[18px]" strokeWidth={2} />
              {mix555UnreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-[#EF4444] px-1 font-mono text-[10.5px] font-bold leading-none text-white tabular-nums shadow-sm">
                  {mix555UnreadCount > 99 ? "99+" : mix555UnreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => saveSettings({ theme: isLight ? "dark" : "light" })}
              aria-label={
                isLight
                  ? language === "mm" ? "အမှောင်သို့ ပြောင်းရန်" : "Switch to dark theme"
                  : language === "mm" ? "အလင်းသို့ ပြောင်းရန်" : "Switch to light theme"
              }
              title={isLight ? "Dark mode" : "Light mode"}
              className={`inline-flex ${headerIconButton}`}
            >
              {isLight ? <Moon className="h-[18px] w-[18px]" strokeWidth={2} /> : <Sun className="h-[18px] w-[18px]" strokeWidth={2} />}
            </button>
            <button
              type="button"
              onClick={() => saveSettings({ language: language === "mm" ? "en" : "mm" })}
              aria-label={language === "mm" ? "Switch to English" : "မြန်မာဘာသာသို့ ပြောင်းရန်"}
              title={language === "mm" ? "English" : "မြန်မာ"}
              className={`inline-flex text-xs font-bold tracking-wide ${headerIconButton}`}
            >
              {language === "mm" ? "EN" : "MM"}
            </button>
            <button
              type="button"
              onClick={() => openSettingsSection("account")}
              aria-label={
                googleAuthUser
                  ? `${googleAuthUser.displayName || googleAuthUser.email || "Account"} — ${
                      language === "mm" ? "အကောင့်ကြည့်ရန်" : "View account"
                    }`
                  : language === "mm"
                  ? "အကောင့်ဝင်ရန်"
                  : "Sign in"
              }
              className={`group relative hidden lg:inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-[transform,background-color,box-shadow] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                googleAuthUser
                  ? isLight
                    ? "bg-black/[0.05] ring-1 ring-[#10B981]/35 hover:bg-black/[0.09]"
                    : "bg-white/[0.08] ring-1 ring-[#10B981]/40 hover:bg-white/[0.14]"
                  : headerIconButton
              }`}
            >
              <span
                className={`flex h-9 w-9 items-center justify-center overflow-hidden rounded-full text-[13.5px] font-bold ${
                  googleAuthUser
                    ? isLight
                      ? "bg-[#10B981]/12 text-[#10B981]"
                      : "bg-[#10B981]/18 text-[#10B981]"
                    : ""
                }`}
              >
                {googleAuthUser?.photoURL ? (
                  <img
                    src={googleAuthUser.photoURL}
                    alt={googleAuthUser.displayName || "Account"}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : googleAuthUser ? (
                  <span>
                    {(
                      googleAuthUser.displayName?.[0] ||
                      googleAuthUser.email?.[0] ||
                      "U"
                    ).toUpperCase()}
                  </span>
                ) : (
                  <User className="h-[18px] w-[18px]" strokeWidth={2} />
                )}
              </span>
              {googleAuthUser && (
                <span
                  className={`absolute bottom-0.5 right-0.5 h-2.5 w-2.5 rounded-full bg-[#10B981] ring-2 ${
                    isLight ? "ring-white" : "ring-[#1c1c1e]"
                  }`}
                />
              )}
              <span
                role="tooltip"
                className={`pointer-events-none absolute top-full right-0 mt-2 z-50 whitespace-nowrap rounded-2xl px-3 py-2 text-left opacity-0 liquid-glass-menu transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 ${
                  isLight ? "text-[#111113]" : "text-[#f5f5f7]"
                }`}
              >
                <span className="block text-[12.5px] font-semibold leading-tight">
                  {googleAuthUser
                    ? googleAuthUser.displayName ||
                      googleAuthUser.email?.split("@")[0] ||
                      "Google Account"
                    : language === "mm"
                    ? "အကောင့်မဝင်ရသေးပါ"
                    : "Not signed in"}
                </span>
                {googleAuthUser?.email && (
                  <span
                    className={`mt-0.5 block text-[11px] font-mono leading-tight ${
                      isLight ? "text-[#6e6e73]" : "text-[#a1a1aa]"
                    }`}
                  >
                    {googleAuthUser.email}
                  </span>
                )}
              </span>
            </button>
          </div>
        </header>

        {/* Content Body: the scan tab spans the full width on desktop so the
            odds table fits; below md the sheet renders as stacked cards. */}
        <main
          className={`flex-1 min-w-0 pt-3.5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] md:px-4 md:py-6 lg:p-shell-lg w-full mx-auto space-y-6 lg:space-y-8 ${
            activeTab === "scan" ? "max-w-none" : "max-w-7xl"
          }`}
        >
          {toastMsg && (
            <div
              role="status"
              aria-live="polite"
              className={`fixed left-3 right-3 sm:left-auto bottom-[calc(5.75rem+env(safe-area-inset-bottom))] md:bottom-6 md:right-6 z-50 max-w-sm rounded-2xl pl-3.5 pr-4 py-3 text-sm font-medium liquid-glass animate-fadeIn sm:w-auto flex items-center gap-2.5 ${
                isLight ? "text-good-ink" : "text-good"
              }`}
            >
              {/* The accent survives as a badge rather than a whole border:
                  a coloured outline on glass reads as a plastic sticker. */}
              <span
                aria-hidden="true"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#10B981] text-[12px] font-bold text-white"
              >
                ✓
              </span>
              <span className="min-w-0">{toastMsg}</span>
            </div>
          )}
          <ConfirmDialog
            open={confirmRequest !== null}
            isLight={isLight}
            title={confirmRequest?.title ?? ""}
            description={confirmRequest?.description ?? ""}
            confirmLabel={confirmRequest?.confirmLabel ?? ""}
            cancelLabel={confirmRequest?.cancelLabel ?? ""}
            tone={confirmRequest?.tone}
            icon={confirmRequest?.icon}
            onConfirm={() => {
              const request = confirmRequest;
              setConfirmRequest(null);
              request?.onConfirm();
            }}
            onCancel={() => setConfirmRequest(null)}
          />
          {error && (
            <div
              role="alert"
              aria-live="assertive"
              className={`rounded-2xl p-4 text-sm flex items-center justify-between gap-3 border ${
                isLight
                  ? "bg-red-50 border-red-200 text-bad"
                  : "bg-red-950/40 border-red-500/30 text-bad"
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <ShieldAlert className="w-5 h-5 text-bad shrink-0" />
                <div className="min-w-0 space-y-1">
                  <p className="break-words">{friendlyErrorText(error)}</p>
                  {/* Which provider/model was asked, so a timeout is actionable:
                      "switch model" needs to show what is currently selected.
                      Hidden for network errors: the provider is not the fault
                      and the label only adds noise. */}
                  {(() => {
                    const label = providerLabelForError(
                      error,
                      apiProvider,
                      openRouterConnections[0]?.model || DEFAULT_OPENROUTER_MODEL
                    );
                    return label ? (
                      <p className="text-[11px] text-bad">
                        {label}
                      </p>
                    ) : null;
                  })()}
                </div>
              </div>
              <button
                onClick={() => setError(null)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-red-500/10 md:h-auto md:w-auto md:p-1"
                aria-label="Dismiss error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* One tab crashing must not blank the shell: the boundary below keeps
              the sidebar and tab bar usable and clears on a tab switch. */}
          <ErrorBoundary
            label={
              activeTab === "dashboard"
                ? language === "mm" ? "ပင်မစာမျက်နှာ" : "Home"
                : activeTab === "scan"
                  ? language === "mm" ? "စကင်န်" : "Scan"
                  : activeTab === "compare"
                    ? language === "mm" ? "နှိုင်းယှဉ်ချက်" : "Compare"
                    : activeTab === "liveScores"
                      ? language === "mm" ? "တိုက်ရိုက်ရလဒ်" : "Live scores"
                      : activeTab === "prediction"
                        ? language === "mm" ? "ခန့်မှန်းချက်" : "Prediction"
                        : activeTab === "history"
                        ? language === "mm" ? "မှတ်တမ်း" : "History"
                        : activeTab === "teamNames"
                          ? language === "mm" ? "အသင်းနာမည်များ" : "Team names"
                          : activeTab === "users"
                            ? language === "mm" ? "Users & ခွင့်ပြုချက်" : "Users & Access"
                            : activeTab === "broadcast"
                              ? language === "mm" ? "Notice ပို့ရန်" : "Send Notice"
                              : activeTab === "userPreview"
                                ? language === "mm" ? "User App Preview" : "User App Preview"
                                : language === "mm" ? "ဆက်တင်" : "Settings"
            }
            language={language}
            isLight={isLight}
            resetKey={activeTab}
          >
          {/* TAB 1: DASHBOARD */}
          {activeTab === "dashboard" && (() => {
            const showFullOnlineCard =
              homeOnlineExpanded || onlineImages.length > 0 || loadingOnline;
            const bothReady = localImages.length > 0 && onlineImages.length > 0;
            const liveTotalCount = Array.isArray(liveDay?.matches) ? liveDay.matches.length : 0;
            const hasResult = (result?.matches?.length || 0) > 0;
            const glassIconBtn = isLight
              ? "bg-black/[0.05] text-[#3a3a3c] hover:bg-black/[0.09]"
              : "bg-white/[0.08] text-[#d1d1d6] hover:bg-white/[0.14]";
            const tonalPillBtn = isLight
              ? "bg-black/[0.05] text-[#111113] hover:bg-black/[0.1]"
              : "bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.14]";
            const primaryPillBtn = isLight
              ? "bg-[#111113]/[0.9] text-white hover:bg-[#111113] shadow-sm"
              : "bg-white/[0.14] text-[#f5f5f7] ring-1 ring-white/[0.18] hover:bg-white/[0.2] backdrop-blur-md";

            return (
            <div className="space-y-4 sm:space-y-5 animate-fadeIn">
              {/* Greeting row (phone & tablet) */}
              <div className="pt-1 xl:pl-[env(safe-area-inset-left)] xl:pr-[env(safe-area-inset-right)]">
                <HomeGreeting
                  language={language}
                  isLight={isLight}
                  profile={googleAuthUser}
                  onOpenAccount={() => openSettingsSection("account")}
                  identity={
                    googleAuthUser?.displayName?.trim() ||
                    googleAuthUser?.email?.trim() ||
                    ""
                  }
                  trailing={
                    <div className="flex md:hidden items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setMix555NoticeOpen(true)}
                        aria-label={language === "mm" ? "ကြေးပြောင်း အသိပေးချက်များ" : "Odds change notices"}
                        className={`relative inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${glassIconBtn}`}
                      >
                        <Bell className="h-[18px] w-[18px]" strokeWidth={2} />
                        {mix555UnreadCount > 0 && (
                          <span className="absolute -top-0.5 -right-0.5 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-[#EF4444] px-1 font-mono text-[10.5px] font-bold leading-none text-white tabular-nums shadow-sm">
                            {mix555UnreadCount > 99 ? "99+" : mix555UnreadCount}
                          </span>
                        )}
                      </button>
                      <button
                        ref={mobileSearchTriggerRef}
                        type="button"
                        onClick={() => setMobileSearchOpen(true)}
                        aria-haspopup="dialog"
                        aria-expanded={mobileSearchOpen}
                        aria-label={language === "mm" ? "ရှာရန်" : "Search"}
                        title={language === "mm" ? "ရှာရန်" : "Search"}
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${glassIconBtn}`}
                      >
                        <Search className="h-[18px] w-[18px]" strokeWidth={2.2} />
                      </button>
                    </div>
                  }
                />
              </div>

              {/* Broadcast / Alert banner — above the 4 status tiles, no tone label, refined Liquid Glass */}
              {dashboardBroadcast && (
                <div
                  role="region"
                  aria-label={dashboardBroadcast.title || (language === "mm" ? "အသိပေးချက်" : "Announcement")}
                  className={`liquid-glass-card rounded-[20px] px-3.5 py-3 sm:px-4 sm:py-3.5 transition-all duration-150 ${
                    isLight ? "text-[#111113]" : "text-[#f5f5f7]"
                  }`}
                >
                  <div className={`flex gap-3 ${dashboardBroadcast.body?.trim() ? "items-start" : "items-center"}`}>
                    <span
                      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                        dashboardBroadcast.body?.trim() ? "mt-0.5" : ""
                      } ${
                        isLight
                          ? "bg-black/[0.055] text-[#1c1c1e]"
                          : "bg-white/[0.1] text-[#f5f5f7]"
                      }`}
                    >
                      <Megaphone className="h-[17px] w-[17px]" strokeWidth={2} />
                    </span>

                    <div className="min-w-0 flex-1">
                      {dashboardBroadcast.title && (
                        <p className={`text-[13.5px] sm:text-[14px] font-semibold leading-snug tracking-[-0.01em] break-words ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}>
                          {dashboardBroadcast.title}
                        </p>
                      )}
                      {dashboardBroadcast.body?.trim() && (
                        <p className={`${dashboardBroadcast.title ? "mt-0.5" : ""} text-[12.5px] sm:text-[13px] leading-relaxed whitespace-pre-line break-words ${isLight ? "text-[#48484a]" : "text-[#c7c7cc]"}`}>
                          {dashboardBroadcast.body}
                        </p>
                      )}
                      {dashboardBroadcast.linkUrl && (
                        <a
                          href={dashboardBroadcast.linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`mt-2.5 inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition active:scale-[0.98] ${tonalPillBtn}`}
                        >
                          <span>{language === "mm" ? "ဆက်ကြည့်ရန်" : "Open link"}</span>
                          <ExternalLink className="h-3.5 w-3.5 opacity-75" />
                        </a>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDismissBroadcast(dashboardBroadcast.id)}
                      aria-label={language === "mm" ? "ပိတ်ရန်" : "Dismiss"}
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                        isLight
                          ? "bg-black/[0.04] text-[#57575c] hover:bg-black/[0.09] hover:text-[#111113]"
                          : "bg-white/[0.06] text-[#a1a1aa] hover:bg-white/[0.12] hover:text-white"
                      }`}
                    >
                      <X className="h-4 w-4" strokeWidth={2} />
                    </button>
                  </div>
                </div>
              )}

              {/* 4 separate Liquid Glass status tiles (Local · 555mix · Live · Diff) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setScanSubTab("local");
                    setActiveTab("scan");
                  }}
                  className={`group relative overflow-hidden liquid-glass-card rounded-2xl p-3.5 sm:p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0 active:scale-[0.985] flex flex-col justify-between min-h-[104px] ${
                    isLight ? "hover:bg-white/90" : "hover:bg-white/[0.08]"
                  }`}
                >
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 glass-tint-silver" />
                  <div className="relative flex items-center justify-between gap-2">
                    <span className={`min-w-0 truncate text-[12px] sm:text-[13px] font-semibold tracking-[-0.01em] ${isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]"}`}>
                      Local
                    </span>
                    <span
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-1 ${
                        isLight
                          ? "bg-sky-500/10 text-sky-700 ring-sky-500/15"
                          : "bg-sky-400/12 text-sky-300 ring-sky-300/15"
                      }`}
                    >
                      <FileText className="h-4 w-4" strokeWidth={2.1} />
                    </span>
                  </div>
                  <div className="relative mt-3">
                    <div className={`font-mono text-[28px] sm:text-[30px] font-bold tabular-nums leading-none tracking-[-0.02em] ${isLight ? "text-[#111113]" : "text-[#ffffff]"}`}>
                      {localScanned.length}
                    </div>
                    <div className={`mt-1.5 text-[11px] sm:text-[11.5px] font-medium truncate ${isLight ? "text-[#6e6e73]" : "text-[#a1a1aa]"}`}>
                      {localScanned.length > 0
                        ? (language === "mm" ? "အဆင်သင့်" : "Ready")
                        : localImages.length > 0
                        ? (language === "mm" ? `${localImages.length} ပုံ စောင့်နေ` : `${localImages.length} queued`)
                        : (language === "mm" ? "မရှိသေး" : "Empty")}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setScanSubTab("mix555");
                    setActiveTab("scan");
                  }}
                  className={`group relative overflow-hidden liquid-glass-card rounded-2xl p-3.5 sm:p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0 active:scale-[0.985] flex flex-col justify-between min-h-[104px] ${
                    isLight ? "hover:bg-white/90" : "hover:bg-white/[0.08]"
                  }`}
                >
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 glass-tint-amber" />
                  <div className="relative flex items-center justify-between gap-2">
                    <span className={`min-w-0 truncate text-[12px] sm:text-[13px] font-semibold tracking-[-0.01em] ${isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]"}`}>
                      555mix
                    </span>
                    <span
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-1 ${
                        isLight
                          ? "bg-amber-500/12 text-amber-700 ring-amber-500/15"
                          : "bg-amber-400/12 text-amber-300 ring-amber-300/15"
                      }`}
                    >
                      <Zap className="h-4 w-4" strokeWidth={2.1} />
                    </span>
                  </div>
                  <div className="relative mt-3">
                    <div className={`font-mono text-[28px] sm:text-[30px] font-bold tabular-nums leading-none tracking-[-0.02em] ${isLight ? "text-[#111113]" : "text-[#ffffff]"}`}>
                      {mix555Scanned.length}
                    </div>
                    <div className={`mt-1.5 text-[11px] sm:text-[11.5px] font-medium truncate ${isLight ? "text-[#6e6e73]" : "text-[#a1a1aa]"}`}>
                      {mix555UpdatedAt
                        ? formatMix555ClockFromMs(mix555UpdatedAt)
                        : "Auto · 15s"}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("scan");
                    setScanSubTab(mix555Scanned.length > 0 ? "mix555" : "local");
                    setScanLiveOnly(true);
                  }}
                  className={`group relative overflow-hidden liquid-glass-card rounded-2xl p-3.5 sm:p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0 active:scale-[0.985] flex flex-col justify-between min-h-[104px] ${
                    homeLocalMix555LiveCount > 0
                      ? (isLight ? "ring-1 ring-[#10B981]/20 hover:bg-[#10B981]/[0.06]" : "ring-1 ring-[#10B981]/20 hover:bg-[#10B981]/[0.06]")
                      : (isLight ? "hover:bg-white/90" : "hover:bg-white/[0.08]")
                  }`}
                >
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 ${
                      homeLocalMix555LiveCount > 0 ? "glass-tint-emerald" : "glass-tint-emerald-idle"
                    }`}
                  />
                  <div className="relative flex items-center justify-between gap-2">
                    <span className={`min-w-0 inline-flex items-center gap-1.5 text-[12px] sm:text-[13px] font-semibold tracking-[-0.01em] ${isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]"}`}>
                      {homeLocalMix555LiveCount > 0 && (
                        <span className={`live-blink-dot shrink-0 ${isLight ? "" : "live-blink-dot-dark"}`} aria-hidden="true" />
                      )}
                      <span className="truncate">Live</span>
                    </span>
                    <span
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-1 ${
                        homeLocalMix555LiveCount > 0
                          ? (isLight ? "bg-[#10B981]/12 text-[#10B981] ring-[#10B981]/20" : "bg-[#10B981]/14 text-[#10B981] ring-[#10B981]/20")
                          : (isLight ? "bg-black/[0.04] text-[#3a3a3c] ring-black/[0.06]" : "bg-white/[0.06] text-[#d1d1d6] ring-white/[0.08]")
                      }`}
                    >
                      <Radio className="h-4 w-4" strokeWidth={2.1} />
                    </span>
                  </div>
                  <div className="relative mt-3">
                    <div className={`font-mono text-[28px] sm:text-[30px] font-bold tabular-nums leading-none tracking-[-0.02em] ${
                      homeLocalMix555LiveCount > 0
                        ? (isLight ? "text-[#10B981]" : "text-[#10B981]")
                        : (isLight ? "text-[#111113]" : "text-[#ffffff]")
                    }`}>
                      {homeLocalMix555LiveCount > 0 ? homeLocalMix555LiveCount : "-"}
                    </div>
                    <div className={`mt-1.5 text-[11px] sm:text-[11.5px] font-medium truncate ${isLight ? "text-[#6e6e73]" : "text-[#a1a1aa]"}`}>
                      {homeLocalMix555LiveCount > 0
                        ? (language === "mm" ? "Local + 555Mix ကစားနေဆဲ" : "Local + 555Mix live")
                        : (language === "mm" ? "Local + 555Mix Live မရှိ" : "No Local + 555Mix live")}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab(hasResult ? "compare" : "scan")}
                  className={`group relative overflow-hidden liquid-glass-card rounded-2xl p-3.5 sm:p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0 active:scale-[0.985] flex flex-col justify-between min-h-[104px] ${
                    isLight ? "hover:bg-white/90" : "hover:bg-white/[0.08]"
                  }`}
                >
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 ${
                      hasResult && compareDiffCount > 0 ? "glass-tint-crimson" : "glass-tint-graphite"
                    }`}
                  />
                  <div className="relative flex items-center justify-between gap-2">
                    <span className={`min-w-0 truncate text-[12px] sm:text-[13px] font-semibold tracking-[-0.01em] ${isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]"}`}>
                      {language === "mm" ? "ကွာခြား" : "Diff"}
                    </span>
                    <span
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-1 ${
                        hasResult && compareDiffCount > 0
                          ? (isLight ? "bg-red-500/10 text-red-700 ring-red-500/18" : "bg-red-400/14 text-red-300 ring-red-400/22")
                          : (isLight ? "bg-black/[0.045] text-[#3a3a3c] ring-black/[0.07]" : "bg-white/[0.07] text-[#d1d1d6] ring-white/[0.09]")
                      }`}
                    >
                      <Scale className="h-4 w-4" strokeWidth={2.1} />
                    </span>
                  </div>
                  <div className="relative mt-3">
                    <div
                      className={`font-mono text-[28px] sm:text-[30px] font-bold tabular-nums leading-none tracking-[-0.02em] ${
                        hasResult && compareDiffCount > 0
                          ? "text-warn"
                          : isLight
                          ? "text-[#111113]"
                          : "text-[#ffffff]"
                      }`}
                    >
                      {hasResult ? compareDiffCount : "-"}
                    </div>
                    <div className={`mt-1.5 text-[11px] sm:text-[11.5px] font-medium truncate ${isLight ? "text-[#6e6e73]" : "text-[#a1a1aa]"}`}>
                      {hasResult
                        ? compareDiffCount > 0
                          ? (language === "mm" ? "မကိုက်ညီ" : "Mismatch")
                          : (language === "mm" ? "အားလုံးကိုက်" : "All match")
                        : (language === "mm" ? "စောင့်နေ" : "Pending")}
                    </div>
                  </div>
                </button>
              </div>

              {/* Main 2-column daily workflow grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
                {/* Local Upload (order-2 so 555mix sits first on phone & left on desktop) */}
                <div
                  onPaste={(e) => handleImagePaste(e, "local")}
                  className={`order-2 liquid-glass-card rounded-2xl p-4 sm:p-5 relative overflow-hidden transition-all duration-200 flex flex-col ${
                    dragTarget === "local"
                      ? isLight
                        ? "ring-2 ring-black/20"
                        : "ring-2 ring-white/25"
                      : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-3.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <h3 className={`font-bold text-[15px] leading-snug ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}>
                          {t("localTitle")}
                        </h3>
                        <span className={`text-[10.5px] font-medium uppercase tracking-wider whitespace-nowrap ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                          {t("localBadge")}
                        </span>
                      </div>
                      <p className={`text-xs mt-0.5 ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                        {t("localSub")}
                      </p>
                      <button
                        type="button"
                        onClick={() => openSettingsSection("scan")}
                        title={
                          language === "mm"
                            ? "Scan အမြန်နှုန်း ပြောင်းရန် နှိပ်ပါ"
                            : "Click to change Scan Speed"
                        }
                        className={`mt-1 inline-flex items-center gap-1.5 text-[11.5px] font-medium transition-opacity hover:opacity-80 cursor-pointer ${
                          isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]"
                        }`}
                      >
                        <Zap
                          className={`h-3 w-3 shrink-0 ${
                            scanMode === "accurate"
                              ? "text-[#10B981]"
                              : scanMode === "fast"
                              ? "text-sky-500"
                              : "text-amber-500"
                          }`}
                          strokeWidth={2.2}
                        />
                        <span className={isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}>
                          Scan Speed
                        </span>
                        <span className="opacity-50">·</span>
                        <span
                          className={
                            scanMode === "accurate"
                              ? "font-semibold text-[#10B981]"
                              : scanMode === "fast"
                              ? isLight
                                ? "font-semibold text-sky-600"
                                : "font-semibold text-sky-400"
                              : isLight
                              ? "font-semibold text-amber-600"
                              : "font-semibold text-amber-400"
                          }
                        >
                          {scanMode === "fast"
                            ? t("scanModeFast")
                            : scanMode === "accurate"
                            ? t("scanModeAccurate")
                            : t("scanModeBalanced")}
                        </span>
                        <ChevronRight className="h-3 w-3 opacity-50" />
                      </button>
                    </div>
                    {localScanned.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setScanSubTab("local");
                          setActiveTab("scan");
                        }}
                        className={`shrink-0 inline-flex items-center gap-0.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${tonalPillBtn}`}
                      >
                        <span className="tabular-nums">{localScanned.length}</span>
                        <ChevronRight className="h-3 w-3 opacity-70" />
                      </button>
                    )}
                  </div>

                  <div
                    onDragEnter={(e) => {
                      e.preventDefault();
                      setDragTarget("local");
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragTarget !== "local") setDragTarget("local");
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                        setDragTarget((prev) => (prev === "local" ? null : prev));
                      }
                    }}
                    onDrop={(e) => handleImageDrop(e, "local")}
                    className={`border border-dashed rounded-xl p-4 sm:p-5 text-center transition-all duration-200 cursor-pointer relative ${
                      dragTarget === "local"
                        ? isLight
                          ? "border-black/35 bg-black/[0.04]"
                          : "border-white/35 bg-white/[0.06]"
                        : isLight
                        ? "border-black/[0.12] bg-black/[0.015] hover:bg-black/[0.03]"
                        : "border-white/[0.12] bg-white/[0.02] hover:bg-white/[0.04]"
                    }`}
                  >
                    <input
                      ref={localMoreInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) => handleImageUpload(e, "local")}
                      className="absolute inset-0 opacity-0 cursor-pointer"
                    />
                    {localImages.length > 0 ? (
                      <div className="space-y-3 relative z-10 pointer-events-none">
                        {localImages.length === 1 ? (
                          <div className="relative mx-auto max-w-xs overflow-hidden rounded-xl pointer-events-auto group">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setZoomedUpload({ src: localImages[0], label: `${t("localTitle")} #1` });
                              }}
                              className="block w-full overflow-hidden rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                              title={language === "mm" ? "ပုံချဲ့ကြည့်ရန်" : "Preview image"}
                            >
                              <img
                                src={localImages[0]}
                                alt="Local"
                                className="max-h-36 w-full rounded-xl object-contain mx-auto transition-transform duration-200 group-hover:scale-[1.02]"
                              />
                            </button>
                            <span className="pointer-events-none absolute top-2 left-2 rounded-full bg-black/65 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-white backdrop-blur-sm">
                              #1
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setZoomedUpload({ src: localImages[0], label: `${t("localTitle")} #1` });
                              }}
                              aria-label={language === "mm" ? "ပုံချဲ့ကြည့်ရန်" : "Zoom image"}
                              className="absolute top-2 right-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm transition hover:bg-black/80"
                            >
                              <ZoomIn className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pointer-events-auto">
                            {localImages.map((src, idx) => (
                              <div key={idx} className="relative group rounded-xl overflow-hidden bg-black/10">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setZoomedUpload({ src, label: `${t("localTitle")} #${idx + 1}` });
                                  }}
                                  className="block w-full"
                                  title={language === "mm" ? "ပုံချဲ့ကြည့်ရန်" : "Preview image"}
                                >
                                  <img src={src} alt={`Local ${idx + 1}`} className="h-20 w-full object-cover transition-transform duration-200 group-hover:scale-105" />
                                </button>
                                <span className="pointer-events-none absolute top-1 left-1 px-1.5 py-0.5 rounded-full bg-black/65 text-[10.5px] font-mono text-white">
                                  #{idx + 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setLocalImages((prev) => prev.filter((_, i) => i !== idx));
                                  }}
                                  className="absolute top-1 right-1 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white hover:bg-[#EF4444]"
                                  title={language === "mm" ? "ဖယ်ရှားရန်" : "Remove"}
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center justify-center gap-1.5 pointer-events-auto">
                          <span className={`text-[11px] font-medium mr-1 ${isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]"}`}>
                            {language === "mm"
                              ? `${localImages.length} ပုံ (${MAX_BATCH_IMAGES} ပုံအထိ)`
                              : `${localImages.length} queued`}
                          </span>
                          {localImages.length < MAX_BATCH_IMAGES && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                localMoreInputRef.current?.click();
                              }}
                              className={`inline-flex h-8 items-center justify-center px-3 rounded-full text-xs font-medium transition ${tonalPillBtn}`}
                            >
                              + {language === "mm" ? "ထပ်ထည့်" : "Add"}
                            </button>
                          )}
                          {localImages.length < MAX_BATCH_IMAGES && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleClipboardPasteClick("local");
                              }}
                              className={`inline-flex h-8 items-center justify-center gap-1 px-3 rounded-full text-xs font-medium transition ${tonalPillBtn}`}
                            >
                              <ClipboardPaste className="w-3.5 h-3.5 opacity-80" />
                              <span>Paste</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setLocalImages([]);
                              setScanQualityIssues([]);
                            }}
                            className={`inline-flex h-8 items-center justify-center px-3 rounded-full text-xs font-medium transition ${
                              isLight
                                ? "bg-black/[0.04] text-[#EF4444] hover:bg-[#EF4444]/[0.08]"
                                : "bg-white/[0.06] text-[#EF4444] hover:bg-[#EF4444]/[0.14]"
                            }`}
                          >
                            {localImages.length > 1
                              ? language === "mm" ? "အားလုံးဖယ်" : "Clear"
                              : language === "mm" ? "ဖယ်ရန်" : "Remove"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2 py-3 sm:py-5">
                        <div
                          className={`mx-auto flex h-10 w-10 items-center justify-center rounded-full ${
                            isLight ? "bg-black/[0.05] text-[#3a3a3c]" : "bg-white/[0.07] text-[#d1d1d6]"
                          }`}
                        >
                          <ImageIcon className="w-4.5 h-4.5" />
                        </div>
                        <p className={`text-sm font-medium ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}>
                          {dragTarget === "local"
                            ? language === "mm" ? "ဒီနေရာမှာ လွှတ်ချပါ" : "Drop images here"
                            : t("localUploadPrompt")}
                        </p>
                        <p className={`text-[11px] ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                          {language === "mm"
                            ? "၂–၅ ပုံ · Drag & Drop · Ctrl+V"
                            : "2–5 images · Drag & Drop · Ctrl+V"}
                        </p>
                        <div className="pt-1 flex items-center justify-center relative z-10 pointer-events-auto">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleClipboardPasteClick("local");
                            }}
                            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition ${tonalPillBtn}`}
                          >
                            <ClipboardPaste className="w-3.5 h-3.5 opacity-80" />
                            <span>{language === "mm" ? "ပုံ Paste လုပ်မည်" : "Paste image"}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {localImages.length > 0 && scanQualityIssues.length > 0 && (
                    <div
                      className={`mt-2.5 rounded-xl px-3 py-2 text-[11.5px] leading-relaxed ${
                        isLight
                          ? "bg-[#ff9f0a]/12 text-[#8a4a00]"
                          : "bg-[#ff9f0a]/16 text-[#ffd60a]"
                      }`}
                    >
                      <span className="font-semibold">
                        {language === "mm" ? "ပုံအရည်အသွေး — " : "Photo quality — "}
                      </span>
                      {language === "mm"
                        ? `${scanQualityIssues
                            .map((issue) =>
                              issue === "blurry"
                                ? "မှုန်ဝါးနေသည်"
                                : issue === "dark"
                                ? "အလင်းနည်းသည်"
                                : issue === "bright"
                                ? "အလင်းလွန်ကဲသည်"
                                : issue === "low-contrast"
                                ? "အရောင်ကွာခြားမှုနည်းသည်"
                                : issue === "tiny-rows"
                                ? "စာလုံးအလွန်သေးသည်"
                                : issue === "small-text"
                                ? "စာလုံးသေးသည်"
                                : issue === "low-res"
                                ? "ပုံပြတ်သားမှုနည်းသည်"
                                : issue
                            )
                            .join(" · ")} — ထပ်ရိုက်သင့်နိုင်သည်။ စနစ်က အလိုအလျောက် ချဲ့/အပိုင်းခွဲပြီး နှစ်ခါဖတ်စစ်ပေးပါမည်။ မဖြစ်မနေ စစ်ပြီးမှ သိမ်းပါ။`
                        : `${scanQualityIssues.join(", ")} — consider retaking; the scanner will upscale/split and double-check automatically.`}
                    </div>
                  )}

                  <div className="mt-auto pt-3.5">
                    <button
                      type="button"
                      onClick={handleScanLocal}
                      disabled={loadingLocal || loadingBoth}
                      className={`w-full h-10 rounded-full font-semibold text-sm leading-none transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer relative overflow-hidden active:scale-[0.98] ${
                        loadingLocal
                          ? "scan-btn-orbit scan-btn-orbit-local cursor-wait"
                          : localImages.length > 0
                          ? primaryPillBtn
                          : isLight
                          ? "bg-black/[0.04] text-[#8e8e93] hover:bg-black/[0.07] hover:text-[#3a3a3c]"
                          : "bg-white/[0.05] text-[#8e8e93] hover:bg-white/[0.09] hover:text-[#d1d1d6]"
                      }`}
                    >
                      {loadingLocal ? (
                        <span className="scan-btn-inner">
                          <Sparkles className="w-4 h-4 shrink-0 animate-spin opacity-80" />
                          <span className="truncate">
                            {language === "mm" ? "Local စကန်ဖတ်နေသည်..." : "Scanning Local..."}
                            {localBatchStatus ? ` (${localBatchStatus.current}/${localBatchStatus.total})` : ""}
                          </span>
                          <span className="font-mono shrink-0 text-xs opacity-75">{scanElapsed}s</span>
                        </span>
                      ) : (
                        <>
                          <ScanText className="w-4 h-4 shrink-0 opacity-85" />
                          <span>
                            {t("scanLocalBtn")}
                            {localImages.length > 0 ? ` (${localImages.length})` : ""}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Primary column (order-1): Local & 555mix live summary card OR expanded Online upload */}
                {!showFullOnlineCard ? (
                  (() => {
                    const isLocalSrc = homeMix555Highlights.source === "local";
                    const isMixSrc = homeMix555Highlights.source === "mix555";
                    const showMixSpinner = mix555Loading && !isLocalSrc;
                    const showMixError = Boolean(mix555Error) && !isLocalSrc;
                    const srcLabel = isLocalSrc ? "Local" : isMixSrc ? "555mix" : null;
                    const updatedLabel = homeMix555Highlights.sourceUpdatedAt
                      ? isLocalSrc
                        ? `${language === "mm" ? "စကန်ဖတ်ချိန်" : "Scanned"} ${formatMix555ClockFromMs(homeMix555Highlights.sourceUpdatedAt)}`
                        : `${language === "mm" ? "နောက်ဆုံးရယူချိန်" : "Updated"} ${formatMix555ClockFromMs(homeMix555Highlights.sourceUpdatedAt)}${mix555SyncSource === "cloud" ? " · Cloud" : mix555SyncSource === "direct" ? " · Proxy" : ""}`
                      : isLocalSrc
                      ? (language === "mm" ? "Local Scan data" : "Local Scan data")
                      : (language === "mm" ? "Screenshot မလိုဘဲ တိုက်ရိုက်ကြေးများ" : "Live odds feed — no screenshot needed");
                    return (
                      <div className="order-1 liquid-glass-card rounded-2xl p-4 sm:p-5 flex flex-col">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <h3 className={`font-bold text-[15px] leading-snug ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}>
                                Local &amp; 555mix
                              </h3>
                              {srcLabel && (
                                <span
                                  className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold leading-none ${
                                    isMixSrc
                                      ? isLight
                                        ? "bg-[#10B981]/12 text-[#10B981]"
                                        : "bg-[#10B981]/18 text-[#10B981]"
                                      : isLight
                                      ? "bg-black/[0.06] text-[#3a3a3c]"
                                      : "bg-white/[0.1] text-[#d1d1d6]"
                                  }`}
                                >
                                  {srcLabel}
                                </span>
                              )}
                              {!isLocalSrc && (
                                <span className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1 text-[10.5px] font-medium uppercase tracking-wider ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                                  {showMixSpinner && <RefreshCw className="h-3 w-3 animate-spin opacity-80" />}
                                  <span>Auto-sync · 15s</span>
                                </span>
                              )}
                            </div>
                            <p className={`text-[12px] mt-1 leading-[1.55] tabular-nums ${isLight ? "text-[#57575c]" : "text-[#a1a1aa]"}`}>
                              {updatedLabel}
                            </p>
                          </div>

                          {homeMix555Highlights.sourceRowsCount > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setScanSubTab(isLocalSrc ? "local" : "mix555");
                                setActiveTab("scan");
                              }}
                              aria-label={`${srcLabel ? `${srcLabel} ` : ""}${homeMix555Highlights.sourceRowsCount}`}
                              className={`shrink-0 whitespace-nowrap inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-semibold tabular-nums transition ${tonalPillBtn}`}
                            >
                              <span>{homeMix555Highlights.sourceRowsCount}</span>
                              <ChevronRight className="h-3 w-3 opacity-70" />
                            </button>
                          )}
                        </div>

                        {/* Live-first, famous leagues/clubs first, raw API order fallback */}
                        {homeMix555Highlights.items.length > 0 ? (
                          <div
                            className={`mt-3.5 rounded-xl overflow-hidden ${
                              isLight ? "bg-black/[0.025]" : "bg-white/[0.04]"
                            }`}
                          >
                            <div className={`divide-y ${isLight ? "divide-black/[0.05]" : "divide-white/[0.06]"}`}>
                              {homeMix555Highlights.items.map(({ index, row, isLive, liveScore, liveState }) => {
                                const homeFav = Boolean(row.homeHasArrow && !row.awayHasArrow);
                                const awayFav = Boolean(row.awayHasArrow && !row.homeHasArrow);
                                const bodyOdds = awayFav
                                  ? row.awayOdds || row.handicap || "—"
                                  : row.handicap || row.awayOdds || "—";
                                const goalOdds = row.goalLine || row.goalDown || "";
                                return (
                                  <button
                                    key={row.mix555Id ?? `${row.homeTeam}-${row.awayTeam}-${index}`}
                                    type="button"
                                    onClick={() => {
                                      setScanSubTab(isLocalSrc ? "local" : "mix555");
                                      setScanLiveOnly(isLive);
                                      setActiveTab("scan");
                                    }}
                                    className={`w-full px-3 sm:px-3.5 py-2.5 flex items-center gap-2.5 text-left transition ${
                                      isLight ? "hover:bg-black/[0.035]" : "hover:bg-white/[0.05]"
                                    }`}
                                  >
                                    <div className="w-[56px] sm:w-[68px] shrink-0 text-[11px] font-mono tabular-nums leading-snug">
                                      {isLive ? (
                                        <span className={`inline-flex items-start gap-1.5 font-semibold ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}>
                                          <span
                                            className={`live-blink-dot mt-[5px] ${isLight ? "" : "live-blink-dot-dark"}`}
                                            aria-hidden="true"
                                          />
                                          <span className="min-w-0 break-words">{liveState}</span>
                                        </span>
                                      ) : (
                                        <span className={`whitespace-nowrap ${isLight ? "text-[#57575c]" : "text-[#a1a1aa]"}`}>
                                          {row.time || "—"}
                                        </span>
                                      )}
                                    </div>

                                    <div className="min-w-0 flex-1 py-0.5">
                                      <div className={`text-[13px] font-semibold leading-[1.5] break-words ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}>
                                        <span className={homeFav ? "text-[#10B981] font-bold" : ""}>
                                          {homeFav ? "↑ " : ""}{row.homeTeam}
                                        </span>{" "}
                                        <span className={`font-normal ${isLight ? "text-[#8e8e93]" : "text-[#6e6e73]"}`}>vs</span>{" "}
                                        <span className={awayFav ? "text-[#10B981] font-bold" : ""}>
                                          {awayFav ? "↑ " : ""}{row.awayTeam}
                                        </span>
                                      </div>
                                      {row.league && (
                                        <div className={`mt-0.5 text-[11.5px] leading-[1.45] truncate ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                                          {row.league}
                                        </div>
                                      )}
                                      {!isLive && (() => {
                                        const bodyP = impliedFromWaterPair(row.handicap, row.awayOdds);
                                        const ouP = impliedFromOverUnder(row.overOdds, row.underOdds);
                                        if (!bodyP && !ouP) return null;
                                        return (
                                          <div className={`mt-0.5 text-[10.5px] leading-snug truncate ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                                            {bodyP ? `Mkt ${formatPct(bodyP.homeFairPct)}-${formatPct(bodyP.awayFairPct)}%` : ""}
                                            {bodyP && ouP ? " · " : ""}
                                            {ouP ? `O/U ${formatPct(ouP.homeFairPct)}-${formatPct(ouP.awayFairPct)}%` : ""}
                                          </div>
                                        );
                                      })()}
                                    </div>

                                    <div className="shrink-0 text-right font-mono tabular-nums leading-[1.35]">
                                      {isLive ? (
                                        <div className={`whitespace-nowrap text-[13.5px] font-bold ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}>
                                          {liveScore || "LIVE"}
                                        </div>
                                      ) : (
                                        <>
                                          <div className={`whitespace-nowrap text-[11.5px] font-medium ${isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]"}`}>
                                            {bodyOdds}
                                          </div>
                                          {goalOdds && (
                                            <div className={`whitespace-nowrap text-[10.5px] ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                                              G {goalOdds}
                                            </div>
                                          )}
                                        </>
                                      )}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <div
                            className={`mt-3.5 flex flex-1 flex-col items-center justify-center rounded-xl px-4 py-7 text-center ${
                              isLight ? "bg-black/[0.025]" : "bg-white/[0.035]"
                            }`}
                          >
                            {showMixSpinner ? (
                              <>
                                <RefreshCw className={`h-5 w-5 animate-spin mb-2 ${isLight ? "text-[#57575c]" : "text-[#a1a1aa]"}`} />
                                <p className={`text-[12.5px] font-medium ${isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]"}`}>
                                  {language === "mm" ? "555mix ကြေးများ ဆွဲယူနေသည်..." : "Loading 555mix odds..."}
                                </p>
                              </>
                            ) : showMixError ? (
                              <>
                                <p className="text-[12px] font-medium text-[#EF4444] leading-relaxed max-w-xs">
                                  {mix555Error}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => void pullMix555Ref.current()}
                                  className={`mt-2.5 inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition ${tonalPillBtn}`}
                                >
                                  <RefreshCw className="h-3.5 w-3.5" />
                                  <span>{language === "mm" ? "ပြန်ကြိုးစားရန်" : "Retry"}</span>
                                </button>
                              </>
                            ) : (
                              <>
                                <p className={`text-[13px] font-medium ${isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]"}`}>
                                  {language === "mm" ? "ယနေ့အတွက် ကြေးစာရင်း မရှိသေးပါ" : "No fixtures available today"}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => void pullMix555Ref.current()}
                                  className={`mt-2.5 inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition ${tonalPillBtn}`}
                                >
                                  <RefreshCw className="h-3.5 w-3.5" />
                                  <span>{language === "mm" ? "555mix ဆွဲယူမည်" : "Sync 555mix"}</span>
                                </button>
                              </>
                            )}
                          </div>
                        )}

                        {showMixError && homeMix555Highlights.items.length > 0 && (
                          <p className="mt-2.5 text-[11px] text-[#EF4444]">{mix555Error}</p>
                        )}

                        {/* Compact footer trigger for optional Online Website OCR */}
                        <div
                          className={`mt-auto pt-3 border-t ${
                            isLight ? "border-black/[0.06]" : "border-white/[0.07]"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setHomeOnlineExpanded(true)}
                            className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-[11.5px] font-medium transition ${
                              isLight
                                ? "text-[#57575c] hover:bg-black/[0.04] hover:text-[#111113]"
                                : "text-[#a1a1aa] hover:bg-white/[0.06] hover:text-[#f5f5f7]"
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                              <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-70" />
                              <span className="truncate">
                                {language === "mm"
                                  ? "Online Website Screenshot တင်မည်"
                                  : "Upload Online Website screenshot"}
                                {onlineScanned.length > 0 ? ` (${onlineScanned.length})` : ""}
                              </span>
                            </span>
                            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
                          </button>
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div
                    onPaste={(e) => handleImagePaste(e, "online")}
                    className={`order-1 liquid-glass-card rounded-2xl p-4 sm:p-5 relative overflow-hidden transition-all duration-200 flex flex-col ${
                      dragTarget === "online"
                        ? isLight
                          ? "ring-2 ring-black/20"
                          : "ring-2 ring-white/25"
                        : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3 mb-3.5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <h3 className={`font-bold text-[15px] leading-snug ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}>
                            {t("onlineTitle")}
                          </h3>
                          <span className={`text-[10.5px] font-medium uppercase tracking-wider whitespace-nowrap ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                            {t("onlineBadge")}
                          </span>
                        </div>
                        <p className={`text-xs mt-0.5 ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                          {t("onlineSub")}
                        </p>
                      </div>
                      {onlineImages.length === 0 && !loadingOnline && (
                        <button
                          type="button"
                          onClick={() => setHomeOnlineExpanded(false)}
                          className={`shrink-0 inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium transition ${tonalPillBtn}`}
                        >
                          <span>{language === "mm" ? "ခေါက်မည်" : "Hide"}</span>
                        </button>
                      )}
                    </div>

                    <div
                      onDragEnter={(e) => {
                        e.preventDefault();
                        setDragTarget("online");
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragTarget !== "online") setDragTarget("online");
                      }}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                          setDragTarget((prev) => (prev === "online" ? null : prev));
                        }
                      }}
                      onDrop={(e) => handleImageDrop(e, "online")}
                      className={`border border-dashed rounded-xl p-4 sm:p-5 text-center transition-all duration-200 cursor-pointer relative ${
                        dragTarget === "online"
                          ? isLight
                            ? "border-black/35 bg-black/[0.04]"
                            : "border-white/35 bg-white/[0.06]"
                          : isLight
                          ? "border-black/[0.12] bg-black/[0.015] hover:bg-black/[0.03]"
                          : "border-white/[0.12] bg-white/[0.02] hover:bg-white/[0.04]"
                      }`}
                    >
                      <input
                        ref={onlineMoreInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={(e) => handleImageUpload(e, "online")}
                        className="absolute inset-0 opacity-0 cursor-pointer"
                      />
                      {onlineImages.length > 0 ? (
                        <div className="space-y-3 relative z-10 pointer-events-none">
                          {onlineImages.length === 1 ? (
                            <div className="relative mx-auto max-w-xs overflow-hidden rounded-xl pointer-events-auto group">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setZoomedUpload({ src: onlineImages[0], label: `${t("onlineTitle")} #1` });
                                }}
                                className="block w-full overflow-hidden rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                                title={language === "mm" ? "ပုံချဲ့ကြည့်ရန်" : "Preview image"}
                              >
                                <img
                                  src={onlineImages[0]}
                                  alt="Online"
                                  className="max-h-36 w-full rounded-xl object-contain mx-auto transition-transform duration-200 group-hover:scale-[1.02]"
                                />
                              </button>
                              <span className="pointer-events-none absolute top-2 left-2 rounded-full bg-black/65 px-2 py-0.5 font-mono text-[10px] font-semibold text-white backdrop-blur-sm">
                                #1
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setZoomedUpload({ src: onlineImages[0], label: `${t("onlineTitle")} #1` });
                                }}
                                aria-label={language === "mm" ? "ပုံချဲ့ကြည့်ရန်" : "Zoom image"}
                                className="absolute top-2 right-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm transition hover:bg-black/80"
                              >
                                <ZoomIn className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pointer-events-auto">
                              {onlineImages.map((src, idx) => (
                                <div key={idx} className="relative group rounded-xl overflow-hidden bg-black/10">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setZoomedUpload({ src, label: `${t("onlineTitle")} #${idx + 1}` });
                                    }}
                                    className="block w-full"
                                    title={language === "mm" ? "ပုံချဲ့ကြည့်ရန်" : "Preview image"}
                                  >
                                    <img src={src} alt={`Online ${idx + 1}`} className="h-20 w-full object-cover transition-transform duration-200 group-hover:scale-105" />
                                  </button>
                                  <span className="pointer-events-none absolute top-1 left-1 px-1.5 py-0.5 rounded-full bg-black/65 text-[10px] font-mono text-white">
                                    #{idx + 1}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOnlineImages((prev) => prev.filter((_, i) => i !== idx));
                                    }}
                                    className="absolute top-1 right-1 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white hover:bg-[#EF4444]"
                                    title={language === "mm" ? "ဖယ်ရှားရန်" : "Remove"}
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                          <div className="flex flex-wrap items-center justify-center gap-1.5 pointer-events-auto">
                            <span className={`text-[11px] font-medium mr-1 ${isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]"}`}>
                              {language === "mm"
                                ? `${onlineImages.length} ပုံ (${MAX_BATCH_IMAGES} ပုံအထိ)`
                                : `${onlineImages.length} queued`}
                            </span>
                            {onlineImages.length < MAX_BATCH_IMAGES && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onlineMoreInputRef.current?.click();
                                }}
                                className={`inline-flex h-8 items-center justify-center px-3 rounded-full text-xs font-medium transition ${tonalPillBtn}`}
                              >
                                + {language === "mm" ? "ထပ်ထည့်" : "Add"}
                              </button>
                            )}
                            {onlineImages.length < MAX_BATCH_IMAGES && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleClipboardPasteClick("online");
                                }}
                                className={`inline-flex h-8 items-center justify-center gap-1 px-3 rounded-full text-xs font-medium transition ${tonalPillBtn}`}
                              >
                                <ClipboardPaste className="w-3.5 h-3.5 opacity-80" />
                                <span>Paste</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOnlineImages([]);
                              }}
                              className={`inline-flex h-8 items-center justify-center px-3 rounded-full text-xs font-medium transition ${
                                isLight
                                  ? "bg-black/[0.04] text-[#EF4444] hover:bg-[#EF4444]/[0.08]"
                                  : "bg-white/[0.06] text-[#EF4444] hover:bg-[#EF4444]/[0.14]"
                              }`}
                            >
                              {onlineImages.length > 1
                                ? language === "mm" ? "အားလုံးဖယ်" : "Clear"
                                : language === "mm" ? "ဖယ်ရန်" : "Remove"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2 py-3 sm:py-5">
                          <div
                            className={`mx-auto flex h-10 w-10 items-center justify-center rounded-full ${
                              isLight ? "bg-black/[0.05] text-[#3a3a3c]" : "bg-white/[0.07] text-[#d1d1d6]"
                            }`}
                          >
                            <ImageIcon className="w-4.5 h-4.5" />
                          </div>
                          <p className={`text-sm font-medium ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}>
                            {dragTarget === "online"
                              ? language === "mm" ? "ဒီနေရာမှာ လွှတ်ချပါ" : "Drop images here"
                              : t("onlineUploadPrompt")}
                          </p>
                          <p className={`text-[11px] ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                            {language === "mm"
                              ? "၂–၅ ပုံ · Drag & Drop · Ctrl+V"
                              : "2–5 images · Drag & Drop · Ctrl+V"}
                          </p>
                          <div className="pt-1 flex items-center justify-center relative z-10 pointer-events-auto">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleClipboardPasteClick("online");
                              }}
                              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition ${tonalPillBtn}`}
                            >
                              <ClipboardPaste className="w-3.5 h-3.5 opacity-80" />
                              <span>{language === "mm" ? "ပုံ Paste လုပ်မည်" : "Paste image"}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-auto pt-3.5">
                      <button
                        type="button"
                        onClick={handleScanOnline}
                        disabled={loadingOnline || loadingBoth}
                        className={`w-full h-10 rounded-full font-semibold text-sm leading-none transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer relative overflow-hidden active:scale-[0.98] ${
                          loadingOnline
                            ? "scan-btn-orbit scan-btn-orbit-online cursor-wait"
                            : onlineImages.length > 0
                            ? primaryPillBtn
                            : isLight
                            ? "bg-black/[0.04] text-[#8e8e93] hover:bg-black/[0.07] hover:text-[#3a3a3c]"
                            : "bg-white/[0.05] text-[#8e8e93] hover:bg-white/[0.09] hover:text-[#d1d1d6]"
                        }`}
                      >
                        {loadingOnline ? (
                          <span className="scan-btn-inner">
                            <Sparkles className="w-4 h-4 shrink-0 animate-spin opacity-80" />
                            <span className="truncate">
                              {language === "mm" ? "Online စကန်ဖတ်နေသည်..." : "Scanning Online..."}
                              {onlineBatchStatus ? ` (${onlineBatchStatus.current}/${onlineBatchStatus.total})` : ""}
                            </span>
                            <span className="font-mono shrink-0 text-xs opacity-75">{scanElapsed}s</span>
                          </span>
                        ) : (
                          <>
                            <ScanText className="w-4 h-4 shrink-0 opacity-85" />
                            <span>
                              {t("scanOnlineBtn")}
                              {onlineImages.length > 0 ? ` (${onlineImages.length})` : ""}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Scan Both primary pill — only shown when both queues are ready or scanning */}
              {(bothReady || loadingBoth) && (
                <div className="flex flex-col items-center pt-1">
                  <button
                    type="button"
                    onClick={handleScanBoth}
                    disabled={loadingBoth || loadingLocal || loadingOnline}
                    className={`w-full sm:max-w-sm h-11 rounded-full font-semibold text-sm leading-none transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer relative overflow-hidden active:scale-[0.98] ${
                      loadingBoth
                        ? "scan-btn-orbit scan-btn-orbit-both cursor-wait"
                        : primaryPillBtn
                    }`}
                  >
                    {loadingBoth ? (
                      <span className="scan-btn-inner">
                        <Sparkles className="w-4 h-4 shrink-0 animate-spin opacity-80" />
                        <span className="truncate">
                          {language === "mm" ? "စာရွက်နှစ်ခုလုံး စကန်ဖတ်နေသည်..." : "Scanning Both Sheets..."}
                        </span>
                        <span className="font-mono shrink-0 text-xs opacity-75">{scanElapsed}s</span>
                      </span>
                    ) : (
                      <>
                        <ScanText className="w-4 h-4 shrink-0 opacity-85" />
                        <span>{t("scanBothBtn")}</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
            );
          })()}

          {/* TAB 2: SCAN RESULT & SEAMLESS EDIT MODE — Apple Liquid Glass Redesign */}
          {activeTab === "scan" && (
            <div className="space-y-5 animate-fadeIn">
              <div className="space-y-3">
                {/* Compact header: typographic title + crystal Tools button */}
                <div className="space-y-3">
                  <div>
                    <h2
                      className={`text-[17px] sm:text-[18px] font-bold tracking-[-0.015em] leading-[1.35] truncate ${
                        isLight ? "text-[#111113]" : "text-[#f5f5f7]"
                      }`}
                    >
                      {language === "mm" ? "စကန်ဖတ်ထားသော ဇယား" : "Scan Results"}
                    </h2>
                    <p
                      className={`hidden sm:block mt-0.5 text-[12.5px] sm:text-[13px] leading-[1.5] truncate ${
                        isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
                      }`}
                    >
                      {language === "mm"
                        ? "စာရွက်မှားဖတ်မိပါက Edit ကိုနှိပ်၍ အတန်းများကို တိုက်ရိုက်ပြင်ဆင်/ထပ်ထည့်နိုင်သည်"
                        : "Tap Edit to correct the sheet in place"}
                    </p>
                  </div>

                  {/* Compact Team Names-style segmented tab switcher + inline filters & Tools */}
                  <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                    <div
                      className={`flex max-w-full items-center gap-1 rounded-full p-1 ${
                        isLight ? "bg-black/[0.045]" : "bg-white/[0.06]"
                      }`}
                      role="tablist"
                      aria-label={language === "mm" ? "စကန်ဇယား ရင်းမြစ်" : "Scan results source"}
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={scanSubTab === "local"}
                        onClick={() => {
                          setScanSubTab("local");
                          setRefImageIdx(0);
                        }}
                        className={`inline-flex h-9 items-center justify-center gap-1.5 sm:gap-2 rounded-full px-3 sm:px-4 text-[12px] sm:text-[12.5px] font-semibold leading-[1.45] whitespace-nowrap transition-all duration-150 ${
                          scanSubTab === "local"
                            ? "liquid-active-item"
                            : isLight
                            ? "text-[#3a3a3c] opacity-80 hover:opacity-100"
                            : "text-[#d1d1d6] opacity-80 hover:opacity-100"
                        }`}
                      >
                        <span>Local</span>
                        <span className="font-mono text-[11.5px] tabular-nums opacity-70">
                          {localScanned.length}
                        </span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={scanSubTab === "mix555"}
                        onClick={() => {
                          setScanSubTab("mix555");
                          setRefImageIdx(0);
                        }}
                        className={`inline-flex h-9 items-center justify-center gap-1.5 sm:gap-2 rounded-full px-3 sm:px-4 text-[12px] sm:text-[12.5px] font-semibold leading-[1.45] whitespace-nowrap transition-all duration-150 ${
                          scanSubTab === "mix555"
                            ? "liquid-active-item"
                            : isLight
                            ? "text-[#3a3a3c] opacity-80 hover:opacity-100"
                            : "text-[#d1d1d6] opacity-80 hover:opacity-100"
                        }`}
                      >
                        <span>555mix</span>
                        <span className="font-mono text-[11.5px] tabular-nums opacity-70">
                          {mix555Scanned.length}
                        </span>
                      </button>
                      {showOnlineTab && (
                        <button
                          type="button"
                          role="tab"
                          aria-selected={scanSubTab === "online"}
                          onClick={() => {
                            setScanSubTab("online");
                            setRefImageIdx(0);
                          }}
                          className={`inline-flex h-9 items-center justify-center gap-1.5 sm:gap-2 rounded-full px-3 sm:px-4 text-[12px] sm:text-[12.5px] font-semibold leading-[1.45] whitespace-nowrap transition-all duration-150 ${
                            scanSubTab === "online"
                              ? "liquid-active-item"
                              : isLight
                              ? "text-[#3a3a3c] opacity-80 hover:opacity-100"
                              : "text-[#d1d1d6] opacity-80 hover:opacity-100"
                          }`}
                        >
                          <span>Online</span>
                          <span className="font-mono text-[11.5px] tabular-nums opacity-70">
                            {onlineScanned.length}
                          </span>
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      {(scanSubTab === "mix555" ||
                        (scanSubTab === "local" && currentScannedList.length > 0)) && (
                        <button
                          type="button"
                          onClick={() => setScanLiveOnly((on) => !on)}
                          aria-pressed={scanLiveOnly}
                          className={`${
                            scanSubTab === "mix555" ? "hidden sm:inline-flex" : "inline-flex"
                          } h-9 items-center gap-1.5 rounded-full px-3 text-[12px] sm:text-[12.5px] font-semibold transition active:scale-[0.98] ${
                            scanLiveOnly
                              ? "liquid-active-item"
                              : isLight
                              ? "bg-black/[0.045] text-[#1c1c1e] hover:bg-black/[0.08]"
                              : "bg-white/[0.06] text-[#e5e5ea] hover:bg-white/[0.11]"
                          }`}
                        >
                          <span
                            className={
                              currentLiveIndexes.size > 0
                                ? `live-blink-dot ${!isLight ? "live-blink-dot-dark" : ""}`
                                : `h-1.5 w-1.5 rounded-full shrink-0 ${
                                    isLight ? "bg-black/25" : "bg-white/25"
                                  }`
                            }
                            aria-hidden="true"
                          />
                          <span>Live</span>
                          <span className="font-mono text-[11.5px] font-medium tabular-nums opacity-70">
                            {currentLiveIndexes.size}
                          </span>
                        </button>
                      )}

                      {scanSubTab === "local" && currentScannedList.length > 0 && (
                        <button
                          type="button"
                          onClick={toggleShowLocalOldOdds}
                          aria-pressed={showLocalOldOdds}
                          title={
                            language === "mm"
                              ? showLocalOldOdds
                                ? "ကြေးဟောင်း အနက်ရောင်နှင့် ခြစ်ထားတာကို ပိတ်ရန်"
                                : "ကြေးဟောင်း အနက်ရောင်နှင့် ခြစ်ထားတာကို ပြရန်"
                              : showLocalOldOdds
                              ? "Hide struck-through old odds"
                              : "Show struck-through old odds"
                          }
                          className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12px] sm:text-[12.5px] font-semibold transition active:scale-[0.98] ${
                            showLocalOldOdds
                              ? "liquid-active-item"
                              : isLight
                              ? "bg-black/[0.045] text-[#6e6e73] hover:bg-black/[0.08] hover:text-[#111113]"
                              : "bg-white/[0.06] text-[#8e8e93] hover:bg-white/[0.11] hover:text-[#f5f5f7]"
                          }`}
                        >
                          {showLocalOldOdds ? (
                            <Eye className="w-3.5 h-3.5 shrink-0 opacity-80" strokeWidth={2.1} />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5 shrink-0 opacity-75" strokeWidth={2.1} />
                          )}
                          <span className="whitespace-nowrap">{language === "mm" ? "ကြေးဟောင်း" : "Old Odds"}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setScanToolsOpen((open) => !open)}
                        aria-expanded={scanToolsOpen}
                        className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition active:scale-[0.98] ${
                          scanToolsOpen
                            ? "liquid-active-item"
                            : isLight
                            ? "bg-black/[0.045] text-[#3a3a3c] hover:bg-black/[0.08]"
                            : "bg-white/[0.06] text-[#d1d1d6] hover:bg-white/[0.11]"
                        }`}
                      >
                        <span>{language === "mm" ? "လုပ်ဆောင်ချက်" : "Tools"}</span>
                        <ChevronDown className={`w-3.5 h-3.5 opacity-75 transition-transform duration-150 ${scanToolsOpen ? "rotate-180" : ""}`} />
                      </button>
                    </div>
                  </div>

                  {/* 555mix toolbar: updated time (and Live Only on mobile) on the left; History, Sort & Notice Bell on the right */}
                  {scanSubTab === "mix555" && renderMix555PullBlock(currentLiveIndexes.size)}

                  {/* Collapsible secondary toolbar — calm neutral Liquid Glass */}
                  {scanToolsOpen && (
                    <div
                      className={`liquid-glass-card grid grid-cols-2 ${
                        currentReferenceImage ? "sm:grid-cols-4" : "sm:grid-cols-3"
                      } gap-2 rounded-2xl p-2`}
                    >
                      <button
                        type="button"
                        onClick={() => handleAddMatchRow(scanSubTab)}
                        className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-[12.5px] font-medium transition ${
                          isLight
                            ? "bg-black/[0.04] text-[#111113] hover:bg-black/[0.08]"
                            : "bg-white/[0.06] text-[#f5f5f7] hover:bg-white/[0.11]"
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0 opacity-80" />
                        <span>{language === "mm" ? "ပွဲထည့်" : "Add Match"}</span>
                      </button>

                      {currentReferenceImage && (
                        <button
                          type="button"
                          onClick={() => setShowReferenceImage(!showReferenceImage)}
                          className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-[12.5px] font-medium transition ${
                            showReferenceImage
                              ? "liquid-active-item"
                              : isLight
                              ? "bg-black/[0.04] text-[#111113] hover:bg-black/[0.08]"
                              : "bg-white/[0.06] text-[#f5f5f7] hover:bg-white/[0.11]"
                          }`}
                        >
                          <ZoomIn className="w-3.5 h-3.5 shrink-0 opacity-80" />
                          <span>{language === "mm" ? "မူရင်းပုံ" : "Image"}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleExportScanCsv}
                        disabled={currentScannedList.length === 0}
                        className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-[12.5px] font-medium transition disabled:opacity-35 disabled:cursor-not-allowed ${
                          isLight
                            ? "bg-black/[0.04] text-[#111113] hover:bg-black/[0.08]"
                            : "bg-white/[0.06] text-[#f5f5f7] hover:bg-white/[0.11]"
                        }`}
                      >
                        <Download className="w-3.5 h-3.5 shrink-0 opacity-80" />
                        <span>{language === "mm" ? "CSV ထုတ်" : "CSV"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => clearScannedData(scanSubTab)}
                        disabled={
                          scanSubTab === "mix555"
                            ? true
                            : scanSubTab === "local"
                            ? localScanned.length === 0 && localImages.length === 0
                            : onlineScanned.length === 0 && onlineImages.length === 0
                        }
                        title={
                          scanSubTab === "local"
                            ? language === "mm"
                              ? "Local ဒေတာ ဖျက်မည်"
                              : "Clear Local data"
                            : scanSubTab === "mix555"
                            ? language === "mm"
                              ? "555mix ဒေတာကို lock လုပ်ထားသည်"
                              : "555mix data is locked"
                            : language === "mm"
                            ? "Online Website ဖျက်မည်"
                            : "Clear Online Website"
                        }
                        className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-[12.5px] font-medium transition disabled:opacity-35 disabled:cursor-not-allowed ${
                          isLight
                            ? "bg-black/[0.04] text-[#EF4444] hover:bg-[#EF4444]/[0.08]"
                            : "bg-white/[0.06] text-[#EF4444] hover:bg-[#EF4444]/[0.14]"
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {scanSubTab === "local"
                            ? language === "mm"
                              ? "Local ဖျက်"
                              : "Clear Local"
                            : scanSubTab === "mix555"
                            ? language === "mm"
                              ? "555mix Lock"
                              : "555mix Locked"
                            : language === "mm"
                            ? "Online ဖျက်"
                            : "Clear Online"}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {showReferenceImage && currentReferenceImage && (
                <div className="liquid-glass-card rounded-2xl p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-[13px] font-semibold ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}>
                        {scanSubTab === "local" ? "Local Reference Image" : "Online Website Image"}
                      </span>
                      {currentReferenceImages.length > 1 && (
                        <div className="flex items-center gap-1">
                          {currentReferenceImages.map((_, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setRefImageIdx(idx)}
                              className={`inline-flex min-h-9 min-w-9 md:min-h-7 md:min-w-7 items-center justify-center px-2.5 py-0.5 rounded-full text-[12px] font-mono font-semibold transition ${
                                safeRefImageIdx === idx
                                  ? "liquid-active-item"
                                  : isLight
                                  ? "bg-black/[0.045] text-[#3a3a3c] hover:bg-black/[0.08]"
                                  : "bg-white/[0.06] text-[#d1d1d6] hover:bg-white/[0.11]"
                              }`}
                            >
                              #{idx + 1}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowReferenceImage(false)}
                      className={`inline-flex h-8 items-center rounded-full px-3 text-[12.5px] font-medium transition ${
                        isLight
                          ? "bg-black/[0.045] text-[#3a3a3c] hover:bg-black/[0.08]"
                          : "bg-white/[0.06] text-[#d1d1d6] hover:bg-white/[0.11]"
                      }`}
                    >
                      {language === "mm" ? "ပိတ်ရန်" : "Close"}
                    </button>
                  </div>
                  <img
                    src={currentReferenceImage}
                    alt="Reference"
                    className={`max-h-96 mx-auto rounded-xl object-contain border ${
                      isLight ? "border-black/[0.08]" : "border-white/[0.08]"
                    }`}
                  />
                </div>
              )}

              {localScanLoading && (
                <div
                  className="liquid-glass-card rounded-2xl overflow-hidden"
                  aria-busy="true"
                  aria-live="polite"
                >
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b ${
                      isLight ? "border-black/[0.06] bg-[#10B981]/[0.05]" : "border-white/[0.07] bg-[#10B981]/[0.06]"
                    }`}
                  >
                    <span className={`inline-flex items-center gap-2 text-[13px] font-semibold ${isLight ? "text-[#10B981]" : "text-[#10B981]"}`}>
                      <Sparkles className="w-4 h-4 animate-spin shrink-0" />
                      {language === "mm" ? "Local ဒေတာ ဖတ်နေသည်..." : "Loading Local data..."}
                      {localBatchStatus ? ` (${localBatchStatus.current}/${localBatchStatus.total})` : ""}
                    </span>
                    <span className={`font-mono text-[12.5px] tabular-nums ${isLight ? "text-[#10B981]" : "text-[#10B981]"}`}>
                      {scanElapsed}s
                    </span>
                  </div>
                  <div className="px-4 py-1">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <div
                        key={i}
                        className={`flex items-center gap-3 py-3 border-b last:border-b-0 ${
                          isLight ? "border-black/[0.05]" : "border-white/[0.06]"
                        }`}
                      >
                        <div
                          className={`shimmer-bone h-4 w-12 sm:w-16 rounded-md shrink-0 ${
                            isLight ? "bg-black/[0.06]" : "bg-white/[0.08]"
                          }`}
                        />
                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex items-center gap-2">
                            <div
                              className={`shimmer-bone h-3.5 rounded-md ${
                                ["w-[38%]", "w-[46%]", "w-[42%]", "w-[50%]", "w-[36%]", "w-[44%]"][i]
                              } ${isLight ? "bg-black/[0.07]" : "bg-white/[0.09]"}`}
                            />
                            <div
                              className={`shimmer-bone h-3 w-9 rounded-full shrink-0 ${
                                isLight ? "bg-black/[0.05]" : "bg-white/[0.06]"
                              }`}
                            />
                          </div>
                          <div
                            className={`shimmer-bone h-3 rounded-md ${
                              ["w-[30%]", "w-[36%]", "w-[28%]", "w-[40%]", "w-[32%]", "w-[34%]"][i]
                            } ${isLight ? "bg-black/[0.04]" : "bg-white/[0.05]"}`}
                          />
                        </div>
                        <div className="hidden sm:flex items-center gap-2 shrink-0">
                          <div
                            className={`shimmer-bone h-7 w-14 sm:w-16 rounded-lg ${
                              isLight ? "bg-black/[0.06]" : "bg-white/[0.07]"
                            }`}
                          />
                          <div
                            className={`shimmer-bone h-7 w-14 sm:w-16 rounded-lg ${
                              isLight ? "bg-black/[0.045]" : "bg-white/[0.055]"
                            }`}
                          />
                        </div>
                        <div
                          className={`shimmer-bone h-8 w-14 sm:w-20 rounded-xl shrink-0 ${
                            isLight ? "bg-[#10B981]/[0.12]" : "bg-[#10B981]/[0.14]"
                          }`}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {currentScannedList.length === 0 ? (
                localScanLoading ? null : (
                <div className="liquid-glass-card rounded-2xl text-center px-6 sm:px-8 py-14 sm:py-20">
                  <div
                    className={`mx-auto mb-3.5 inline-flex h-14 w-14 items-center justify-center rounded-2xl ${
                      isLight ? "bg-black/[0.045] text-[#6e6e73]" : "bg-white/[0.07] text-[#8e8e93]"
                    }`}
                  >
                    <ScanText className="w-7 h-7" />
                  </div>
                  <p className={`text-[15px] sm:text-[16px] font-semibold leading-[1.4] break-words ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}>
                    {language === "mm" ? "ဒေတာ မရှိသေးပါ။" : "No matches yet."}
                  </p>
                  <p className={`mt-1.5 mx-auto max-w-[19rem] sm:max-w-sm text-[13px] leading-[1.6] text-balance break-words ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                    {language === "mm"
                      ? "Dashboard တွင် Scan ဖတ်ပါ (သို့) 'ပွဲထည့်မည်' ဖြင့် ကိုယ်တိုင်ထည့်ပါ။"
                      : "Scan from Dashboard or click 'Add Match'."}
                  </p>
                </div>
                )
              ) : (
                <div className="space-y-4 xl:space-y-5">
                  <div
                    className={
                      isWideLayout
                        ? "liquid-glass-card rounded-2xl p-5 overflow-hidden"
                        : ""
                    }
                  >
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2.5 mb-3 xl:mb-4 pb-3 border-b ${
                        isLight ? "border-black/[0.06]" : "border-white/[0.07]"
                      }`}
                    >
                      <h3
                        className={`font-bold text-[14.5px] sm:text-[15px] tracking-[-0.01em] flex items-center gap-2 ${
                          isLight ? "text-[#111113]" : "text-[#f5f5f7]"
                        }`}
                      >
                        <FileText className="w-4 h-4 opacity-65 shrink-0" />
                        <span>
                          {scanSubTab === "local"
                            ? "Local Odds Sheet"
                            : scanSubTab === "mix555"
                            ? "555mix Odds Sheet"
                            : "Online Website Odds Sheet"}
                        </span>
                      </h3>
                      <div className="flex items-center gap-2.5 ml-auto">
                        <span className={`hidden md:inline text-[12px] font-medium ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                          {isEditMode
                            ? language === "mm"
                              ? "ပြင်ဆင်နေသည်"
                              : "Editing"
                            : language === "mm"
                            ? "Clean View Mode"
                            : "View Mode"}
                        </span>
                        {currentChangedCount > 0 && (
                          <span
                            className={`hidden sm:inline-flex items-center gap-1.5 text-[12px] font-medium tabular-nums ${
                              isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]"
                            }`}
                          >
                            <span className="h-1.5 w-1.5 rounded-full bg-[#EF4444] shrink-0" aria-hidden="true" />
                            <span>
                              {currentChangedCount} {t("changedRows")}
                            </span>
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setIsEditMode((on) => !on)}
                          aria-pressed={isEditMode}
                          className={`hidden xl:inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold transition active:scale-[0.98] ${
                            isEditMode
                              ? "liquid-active-item"
                              : isLight
                              ? "bg-black/[0.045] text-[#111113] hover:bg-black/[0.08]"
                              : "bg-white/[0.06] text-[#f5f5f7] hover:bg-white/[0.11]"
                          }`}
                        >
                          {isEditMode ? <Check className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                          <span>
                            {isEditMode
                              ? language === "mm"
                                ? "ပြင်ဆင်မှု ပြီးပါပြီ"
                                : "Done"
                              : language === "mm"
                              ? "ပြင်ဆင်ရန်"
                              : "Edit"}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Desktop (xl and up): fixed 8-column Apple Liquid Glass ledger */}
                    {isWideLayout && (
                    <div className="hidden xl:block">
                    <div
                      className={`w-full overflow-x-auto rounded-2xl border ${
                        isLight ? "border-black/[0.06] bg-white/40" : "border-white/[0.07] bg-white/[0.015]"
                      }`}
                    >
                      <table className="w-full min-w-[940px] text-left border-collapse table-fixed">
                        {/* One grid for both modes: entering or leaving edit
                            mode must not shift a single column, so the widths
                            never depend on isEditMode. */}
                        <colgroup>
                          {/* 8 + 17 + 17 + 12 + 11.5 + 11.5 + 11 + 12 = 100 */}
                          <col className="w-[8%]" />
                          <col className="w-[17%]" />
                          <col className="w-[17%]" />
                          <col className="w-[12%]" />
                          <col className="w-[11.5%]" />
                          <col className="w-[11.5%]" />
                          <col className="w-[11%]" />
                          <col className="w-[12%]" />
                        </colgroup>
                        <thead>
                          <tr
                            className={`border-b text-[13.5px] leading-[1.45] font-semibold tracking-[0.005em] ${
                              isLight
                                ? "bg-black/[0.025] text-[#6e6e73] border-black/[0.06]"
                                : "bg-white/[0.03] text-[#8e8e93] border-white/[0.07]"
                            }`}
                          >
                            <th className="py-3 px-2 text-center font-semibold whitespace-nowrap">အချိန်</th>
                            <th className="py-3 px-3 font-semibold whitespace-nowrap">အိမ်ရှင် (Home)</th>
                            <th className="py-3 px-3 font-semibold whitespace-nowrap">ဧည့်သည် (Away)</th>
                            <th className="py-3 px-2 text-center font-semibold whitespace-nowrap">Body 1</th>
                            <th className="py-3 px-2 text-center font-semibold whitespace-nowrap">Body 2</th>
                            <th className="py-3 px-2 text-center font-semibold whitespace-nowrap">G ↑</th>
                            <th className="py-3 px-2 text-center font-semibold whitespace-nowrap">G ↓</th>
                            <th className="py-3 px-2 text-center font-semibold whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5">
                                {hasLiveNow && (
                                  <span
                                    className={`live-blink-dot ${isLight ? "" : "live-blink-dot-dark"}`}
                                    aria-hidden="true"
                                  />
                                )}
                                <span>{language === "mm" ? "Live / ရလဒ်" : "Live / Result"}</span>
                              </span>
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {(() => {
                            const desktopGroups = scanLeagueGroups(
                              currentScannedList,
                              liveOnlyActive ? currentLiveIndexes : null
                            );
                            if (liveOnlyActive && desktopGroups.length === 0) {
                              return (
                                <tr>
                                  <td colSpan={8} className="py-14 px-4 text-center">
                                    <p className={`text-[14px] font-medium ${isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]"}`}>
                                      {language === "mm"
                                        ? "လက်ရှိ ကစားနေဆဲ Live ပွဲစဉ် မရှိပါ"
                                        : "No live matches right now"}
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => setScanLiveOnly(false)}
                                      className={`mt-3 inline-flex h-9 items-center justify-center rounded-full px-4 text-[12.5px] font-medium transition ${
                                        isLight
                                          ? "bg-black/[0.05] text-[#111113] hover:bg-black/[0.09]"
                                          : "bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.14]"
                                      }`}
                                    >
                                      {language === "mm" ? "အားလုံး ပြန်ပြမည်" : "Show all matches"}
                                    </button>
                                  </td>
                                </tr>
                              );
                            }
                            return desktopGroups.map(([leagueName, entries]) => (
                            <React.Fragment key={leagueName || "__flat"}>
                              {/* League header spans the whole 8-column grid. */}
                              {leagueName && (
                              <tr
                                className={`border-b ${
                                  isLight
                                    ? "bg-black/[0.025] border-black/[0.055] text-[#111113]"
                                    : "bg-white/[0.035] border-white/[0.065] text-[#f5f5f7]"
                                }`}
                              >
                                <td
                                  colSpan={8}
                                  className="py-2.5 px-4 text-[13px] font-bold tracking-[0.005em] select-none"
                                >
                                  <div className="flex items-center justify-center gap-2">
                                    {(() => {
                                      const badgeInfo = resolveScanLeagueBadge(leagueName, entries);
                                      return (
                                        <LeagueBadge
                                          league={badgeInfo.league}
                                          file={badgeInfo.file}
                                          size={18}
                                          isLight={isLight}
                                        />
                                      );
                                    })()}
                                    <LeagueNameField
                                      leagueName={leagueName}
                                      isEditMode={isEditMode}
                                      isLight={isLight}
                                      language={language}
                                      onCommit={(next) => handleLeagueRename(scanSubTab, leagueName, next)}
                                    />
                                    <span className={`text-[12px] font-mono font-normal tabular-nums ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                                      ({entries.length})
                                    </span>
                                  </div>
                                </td>
                              </tr>
                              )}
                              {entries.map(({ match: m, globalIndex }) => {
                                const inputClass = `scan-edit-field w-full rounded-lg px-2 py-1 focus:outline-none focus:ring-1 transition ${
                                  isLight
                                    ? "bg-black/[0.03] text-[#111113] focus:bg-white focus:ring-black/25"
                                    : "bg-white/[0.05] text-[#f5f5f7] focus:bg-white/[0.09] focus:ring-white/30"
                                }`;
                                const bodyChanged = hasChange(m.handicap, m.prevHandicap);
                                const priceChanged = hasChange(m.awayOdds, m.prevAwayOdds);
                                const goalUpChanged = hasChange(m.goalLine, m.prevGoalLine);
                                const goalDownChanged = hasChange(m.goalDown, m.prevGoalDown);
                                const rowWarnings: string[] = [];
                                if (scanSubTab === "local") {
                                  if (!m.handicap && !m.awayOdds)
                                    rowWarnings.push(language === "mm" ? "Body 1/2 ဗလာ" : "Body 1/2 blank");
                                  if (!m.homeHasArrow && !m.awayHasArrow)
                                    rowWarnings.push(language === "mm" ? "↑ မပါ" : "no ↑");
                                  if (!m.goalLine && !m.goalDown)
                                    rowWarnings.push(language === "mm" ? "G ↑/↓ ဗလာ" : "G ↑/↓ blank");
                                  if (Array.isArray((m as any).scanIssues) && (m as any).scanIssues.length > 0) {
                                    const codes = new Set(((m as any).scanIssues as any[]).map((i: any) => i.code));
                                    if (codes.has("invalid-price") || codes.has("invalid-prev-price"))
                                      rowWarnings.push(language === "mm" ? "odds ဖတ်မရ" : "unreadable odds");
                                    if (codes.has("base-mismatch"))
                                      rowWarnings.push(language === "mm" ? "base မကိုက်" : "base mismatch");
                                    if (codes.has("price-gap"))
                                      rowWarnings.push(language === "mm" ? "price gap ကြီး" : "large price gap");
                                    if (codes.has("wrong-league-team"))
                                      rowWarnings.push(language === "mm" ? "လိဂ်မှားအသင်း" : "wrong-league team");
                                    if (codes.has("unknown-league-team"))
                                      rowWarnings.push(language === "mm" ? "လိဂ်ထဲ မရှိ" : "not in league");
                                    if (codes.has("foreign-script"))
                                      rowWarnings.push(language === "mm" ? "ဘာသာစကားမှား" : "foreign script");
                                    if (codes.has("duplicate-fixture"))
                                      rowWarnings.push(language === "mm" ? "ပွဲထပ်နေ" : "duplicate");
                                  }
                                  if (hasForeignScript(m.league) || hasForeignScript(m.homeTeam) || hasForeignScript(m.awayTeam)) {
                                    if (!rowWarnings.some((w) => w.includes("ဘာသာစကား") || w.includes("foreign"))) {
                                      rowWarnings.push(language === "mm" ? "ဘာသာစကားမှား (Foreign script)" : "Invalid foreign script");
                                    }
                                  }
                                  const rowLeagueGroup = findLeagueGroupCached(m.league || "", leagueTeamsRef.current);
                                  if (rowLeagueGroup && (rowLeagueGroup.teams?.length ?? 0) >= 6) {
                                    const homeMissing = Boolean(m.homeTeam && !findRegistryTeam(m.homeTeam, rowLeagueGroup.league, leagueTeamsRef.current));
                                    const awayMissing = Boolean(m.awayTeam && !findRegistryTeam(m.awayTeam, rowLeagueGroup.league, leagueTeamsRef.current));
                                    if (homeMissing || awayMissing) {
                                      const badNames = [homeMissing ? m.homeTeam : "", awayMissing ? m.awayTeam : ""].filter(Boolean).join(", ");
                                      const otherHit =
                                        (homeMissing ? findTeamInOtherLeague({ leagues: leagueTeamsRef.current }, rowLeagueGroup.league, m.homeTeam) : null) ||
                                        (awayMissing ? findTeamInOtherLeague({ leagues: leagueTeamsRef.current }, rowLeagueGroup.league, m.awayTeam) : null);
                                      const msg = otherHit
                                        ? (language === "mm" ? `လိဂ်မှားအသင်း: ${badNames} (${otherHit.league})` : `Wrong league: ${badNames} (${otherHit.league})`)
                                        : (language === "mm" ? `လိဂ်ထဲ မရှိ: ${badNames}` : `Not in league: ${badNames}`);
                                      if (!rowWarnings.some((w) => w.includes(badNames))) {
                                        rowWarnings.push(msg);
                                      }
                                    }
                                  }
                                }
                                return (
                                  <tr
                                    key={globalIndex}
                                    className={`border-b last:border-b-0 transition-colors ${
                                      isLight ? "border-black/[0.05]" : "border-white/[0.06]"
                                    } ${
                                      isEditMode
                                        ? isLight
                                          ? "hover:bg-black/[0.025]"
                                          : "hover:bg-white/[0.035]"
                                        : isLight
                                        ? "hover:bg-black/[0.02]"
                                        : "hover:bg-white/[0.025]"
                                    }`}
                                  >
                                    <td
                                      className={`py-3 px-2 text-center font-mono text-[12.5px] tabular-nums whitespace-nowrap align-middle ${
                                        isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
                                      }`}
                                    >
                                      {isEditMode ? (
                                        <input
                                          type="text"
                                          value={m.time}
                                          onChange={(e) =>
                                            handleMatchFieldChange(scanSubTab, globalIndex, "time", e.target.value)
                                          }
                                          className={`${inputClass} text-center font-mono`}
                                        />
                                      ) : (
                                        <div className="flex flex-col items-center justify-center gap-0.5">
                                          <span className="truncate">{localTimeOnly(m.time)}</span>
                                          {(() => {
                                            const rowLiveHit = liveHits.hits.get(globalIndex);
                                            if (rowLiveHit?.fixture.status !== "live") return null;
                                            const rowLiveInfo = describeLiveFixture(rowLiveHit.fixture, language);
                                            if (!rowLiveInfo.state) return null;
                                            return (
                                              <span className="inline-flex items-center justify-center gap-1 text-[11px] font-semibold leading-none text-[#10B981]">
                                                <span
                                                  className={`live-blink-dot !h-1.5 !w-1.5 ${isLight ? "" : "live-blink-dot-dark"}`}
                                                  aria-hidden="true"
                                                />
                                                <span>{rowLiveInfo.state}</span>
                                              </span>
                                            );
                                          })()}
                                        </div>
                                      )}
                                      {rowWarnings.length > 0 && (
                                        <span
                                          title={rowWarnings.join(" · ")}
                                          className="block mt-1 text-[11.5px] leading-tight font-sans font-semibold text-warn"
                                        >
                                          ⚠ {rowWarnings.length}
                                        </span>
                                      )}
                                    </td>
                                    <td
                                      className={`py-3 px-3 text-[13.5px] leading-[1.45] align-middle ${
                                        isSet(m.homeHasArrow) ? "font-semibold" : "font-medium"
                                      } ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}
                                    >
                                      {isEditMode ? (
                                        <div className="flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => handlePickArrow(globalIndex, false)}
                                            title="နှိပ်ရင် ↑ ဤအသင်း (ပေါ်အသင်း) ဘက်သို့ ရောက်မည်"
                                            className={`shrink-0 w-7 h-7 rounded-lg text-[12.5px] font-bold border transition ${
                                              isSet(m.homeHasArrow)
                                                ? "liquid-active-item border-transparent"
                                                : isLight
                                                ? "border-dashed border-black/20 text-[#8e8e93] hover:text-[#111113]"
                                                : "border-dashed border-white/20 text-[#636366] hover:text-[#f5f5f7]"
                                            }`}
                                          >
                                            ↑
                                          </button>
                                          <TeamNameField
                                            value={m.homeTeam}
                                            league={m.league ?? ""}
                                            groups={leagueTeams}
                                            isLight={isLight}
                                            language={language}
                                            placeholder="Home team"
                                            inputClassName={inputClass}
                                            onSaveAlias={(scanned, target) =>
                                              void handleSaveAlias(scanned, target)
                                            }
                                            onEditTeam={(name) =>
                                              openEditForScannedName(name, m.league ?? "")
                                            }
                                            onLinkOther={(scanned) =>
                                              setScanAliasTarget({
                                                league: m.league ?? "",
                                                scannedName: scanned,
                                              })
                                            }
                                            savingAlias={aliasSavingKey !== null}
                                            onChange={(next) =>
                                              handleMatchFieldChange(scanSubTab, globalIndex, "homeTeam", next)
                                            }
                                          />
                                        </div>
                                      ) : (
                                        <span className="inline-flex items-center gap-1.5 min-w-0">
                                          {isSet(m.homeHasArrow) && (
                                            <span
                                              className="text-info font-bold leading-none shrink-0"
                                              title="ကြေးရှိသော အပေါ်အသင်း"
                                            >
                                              ↑
                                            </span>
                                          )}
                                          <span className="truncate">{m.homeTeam || "-"}</span>
                                        </span>
                                      )}
                                      {!leagueName && m.league && (
                                        <span
                                          title={m.league}
                                          className={`mt-0.5 flex min-w-0 items-center gap-1.5 text-[11.5px] font-normal leading-tight ${
                                            isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
                                          }`}
                                        >
                                          <LeagueBadge
                                            league={m.league}
                                            file={findLeagueBadgeFile(m.league)}
                                            size={13}
                                            isLight={isLight}
                                          />
                                          <span className="truncate">{m.league}</span>
                                        </span>
                                      )}
                                      {m.nameCheck === "diff" &&
                                        m.nameAltHome &&
                                        String(m.nameAltHome).trim() !== String(m.homeTeam).trim() && (
                                        <span
                                          className="block mt-0.5 text-[11.5px] leading-tight text-warn/90"
                                          title={
                                            language === "mm"
                                              ? "ဒုတိယအကြိမ်ဖတ်တာ — ဒီစာလုံးနဲ့ မတူပါ"
                                              : "Second read disagreed — it saw this instead"
                                          }
                                        >
                                          2nd: {m.nameAltHome}
                                        </span>
                                      )}
                                    </td>
                                    <td
                                      className={`py-3 px-3 text-[13.5px] leading-[1.45] align-middle ${
                                        isSet(m.awayHasArrow) ? "font-semibold" : "font-medium"
                                      } ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}
                                    >
                                      {isEditMode ? (
                                        <div className="flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => handlePickArrow(globalIndex, true)}
                                            title="နှိပ်ရင် ↑ ဤအသင်း (ပေါ်အသင်း) ဘက်သို့ ရောက်မည်"
                                            className={`shrink-0 w-7 h-7 rounded-lg text-[12.5px] font-bold border transition ${
                                              isSet(m.awayHasArrow)
                                                ? "liquid-active-item border-transparent"
                                                : isLight
                                                ? "border-dashed border-black/20 text-[#8e8e93] hover:text-[#111113]"
                                                : "border-dashed border-white/20 text-[#636366] hover:text-[#f5f5f7]"
                                            }`}
                                          >
                                            ↑
                                          </button>
                                          <TeamNameField
                                            value={m.awayTeam}
                                            league={m.league ?? ""}
                                            groups={leagueTeams}
                                            isLight={isLight}
                                            language={language}
                                            placeholder="Away team"
                                            inputClassName={inputClass}
                                            onSaveAlias={(scanned, target) =>
                                              void handleSaveAlias(scanned, target)
                                            }
                                            onEditTeam={(name) =>
                                              openEditForScannedName(name, m.league ?? "")
                                            }
                                            onLinkOther={(scanned) =>
                                              setScanAliasTarget({
                                                league: m.league ?? "",
                                                scannedName: scanned,
                                              })
                                            }
                                            savingAlias={aliasSavingKey !== null}
                                            onChange={(next) =>
                                              handleMatchFieldChange(scanSubTab, globalIndex, "awayTeam", next)
                                            }
                                          />
                                        </div>
                                      ) : (
                                        <span className="inline-flex items-center gap-1.5 min-w-0">
                                          {isSet(m.awayHasArrow) && (
                                            <span
                                              className="text-info font-bold leading-none shrink-0"
                                              title="ကြေးရှိသော အပေါ်အသင်း"
                                            >
                                              ↑
                                            </span>
                                          )}
                                          <span className="truncate">{m.awayTeam || "-"}</span>
                                        </span>
                                      )}
                                      {/* Tap-to-view odds-change badge for 555mix rows. */}
                                      {scanSubTab === "mix555" &&
                                        (() => {
                                          const changeBadge = mix555ChangeBadge(m);
                                          if (!changeBadge) return null;
                                          return (
                                            <div className="mt-0.5">
                                              <button
                                                type="button"
                                                title={changeBadge.title}
                                                onClick={() => openMix555MoveModal(m)}
                                                className={`inline-flex flex-wrap items-center gap-1 rounded-md px-1 py-0.5 -ml-1 text-[11.5px] leading-tight tabular-nums transition ${
                                                  isLight ? "hover:bg-black/[0.05]" : "hover:bg-white/[0.08]"
                                                }`}
                                              >
                                                {renderMix555MoveBadgeContent(changeBadge)}
                                              </button>
                                            </div>
                                          );
                                        })()}
                                      {m.nameCheck === "diff" &&
                                        m.nameAltAway &&
                                        String(m.nameAltAway).trim() !== String(m.awayTeam).trim() && (
                                        <span
                                          className="block mt-0.5 text-[11.5px] leading-tight text-warn/90"
                                          title={
                                            language === "mm"
                                              ? "ဒုတိယအကြိမ်ဖတ်တာ — ဒီစာလုံးနဲ့ မတူပါ"
                                              : "Second read disagreed — it saw this instead"
                                          }
                                        >
                                          2nd: {m.nameAltAway}
                                        </span>
                                      )}
                                    </td>
                                    {/* Body 1 — မူလဂိုးလိုင်းကြေး */}
                                    <td
                                      className={`py-3 px-2 text-center font-mono text-[13px] font-medium tabular-nums whitespace-nowrap align-middle ${
                                        isLight ? "text-[#111113]" : "text-[#f5f5f7]"
                                      }`}
                                    >
                                      {isEditMode ? (
                                        <input
                                          type="text"
                                          value={m.handicap}
                                          onChange={(e) =>
                                            handleMatchFieldChange(scanSubTab, globalIndex, "handicap", e.target.value)
                                          }
                                          className={`${inputClass} text-center font-mono`}
                                        />
                                      ) : bodyChanged ? (
                                        <PriceChange
                                          previous={m.prevHandicap || ""}
                                          current={m.handicap || ""}
                                          isLight={isLight}
                                          showPrevious={scanSubTab !== "local" || showLocalOldOdds}
                                        />
                                      ) : scanSubTab === "mix555" && m.handicap ? (
                                        renderMix555CellValue(
                                          m,
                                          m.handicap,
                                          summarizeMix555Moves(activeMix555History, m)?.body ?? null
                                        )
                                      ) : (
                                        <span>{m.handicap || <span className="opacity-35">-</span>}</span>
                                      )}
                                    </td>
                                    {/* Body 2 — that team's price */}
                                    <td
                                      className={`py-3 px-2 text-center font-mono text-[13px] font-medium tabular-nums whitespace-nowrap align-middle ${
                                        isLight ? "text-[#111113]" : "text-[#f5f5f7]"
                                      }`}
                                    >
                                      {isEditMode ? (
                                        <input
                                          type="text"
                                          value={m.awayOdds}
                                          onChange={(e) =>
                                            handleMatchFieldChange(scanSubTab, globalIndex, "awayOdds", e.target.value)
                                          }
                                          className={`${inputClass} text-center font-mono`}
                                        />
                                      ) : priceChanged ? (
                                        <PriceChange
                                          previous={m.prevAwayOdds || ""}
                                          current={m.awayOdds || ""}
                                          isLight={isLight}
                                          showPrevious={scanSubTab !== "local" || showLocalOldOdds}
                                        />
                                      ) : scanSubTab === "mix555" && m.awayOdds ? (
                                        renderMix555CellValue(
                                          m,
                                          m.awayOdds,
                                          summarizeMix555Moves(activeMix555History, m)?.body ?? null
                                        )
                                      ) : (
                                        <span>{m.awayOdds || <span className="opacity-35">-</span>}</span>
                                      )}
                                    </td>
                                    {/* G ↑ — left-hand progress column, owned by the ↑ side */}
                                    <td
                                      className={`py-3 px-2 text-center font-mono text-[13px] font-medium tabular-nums whitespace-nowrap align-middle ${
                                        isLight ? "text-[#111113]" : "text-[#f5f5f7]"
                                      }`}
                                    >
                                      {isEditMode ? (
                                        <input
                                          type="text"
                                          value={m.goalLine || ""}
                                          onChange={(e) =>
                                            handleMatchFieldChange(scanSubTab, globalIndex, "goalLine", e.target.value)
                                          }
                                          className={`${inputClass} text-center font-mono`}
                                        />
                                      ) : goalUpChanged ? (
                                        <PriceChange
                                          previous={m.prevGoalLine || ""}
                                          current={m.goalLine || ""}
                                          isLight={isLight}
                                          showPrevious={scanSubTab !== "local" || showLocalOldOdds}
                                        />
                                      ) : scanSubTab === "mix555" && m.goalLine ? (
                                        renderMix555CellValue(
                                          m,
                                          m.goalLine,
                                          summarizeMix555Moves(activeMix555History, m)?.goal ?? null
                                        )
                                      ) : (
                                        <span>{m.goalLine || <span className="opacity-35">-</span>}</span>
                                      )}
                                    </td>
                                    {/* G ↓ — far-right column: the Goal Under line (ဂိုးအောက်) */}
                                    <td
                                      className={`py-3 px-2 text-center font-mono text-[13px] font-medium tabular-nums whitespace-nowrap align-middle ${
                                        isLight ? "text-[#111113]" : "text-[#f5f5f7]"
                                      }`}
                                    >
                                      {isEditMode ? (
                                        <input
                                          type="text"
                                          value={m.goalDown || ""}
                                          onChange={(e) =>
                                            handleMatchFieldChange(scanSubTab, globalIndex, "goalDown", e.target.value)
                                          }
                                          className={`${inputClass} text-center font-mono`}
                                        />
                                      ) : goalDownChanged ? (
                                        <PriceChange
                                          previous={m.prevGoalDown || ""}
                                          current={m.goalDown || ""}
                                          isLight={isLight}
                                          showPrevious={scanSubTab !== "local" || showLocalOldOdds}
                                        />
                                      ) : (
                                        <span>{m.goalDown || <span className="opacity-35">-</span>}</span>
                                      )}
                                    </td>
                                    {/* Live / Result score */}
                                    <td
                                      className={`relative w-[12%] py-2 px-1.5 text-center align-middle ${
                                        isEditMode ? "pr-9" : ""
                                      } ${
                                        isLight ? "text-[#111113]" : "text-[#f5f5f7]"
                                      }`}
                                    >
                                      <div
                                        className={`mx-auto inline-flex max-w-full flex-col items-center px-1 py-0.5 transition-opacity ${
                                          liveScoresPending ? "opacity-40" : ""
                                        }`}
                                      >
                                        <LiveResult
                                          fixture={liveHits.hits.get(globalIndex)?.fixture}
                                          language={language}
                                          isLight={isLight}
                                          emptyReason={liveEmptyReason(globalIndex)}
                                        />
                                      </div>
                                      {isEditMode && (
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteMatchRow(scanSubTab, globalIndex)}
                                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-bad hover:bg-[#EF4444]/[0.12] transition"
                                          title="Delete row"
                                          aria-label="Delete row"
                                        >
                                          <Trash2 className="w-4 h-4" />
                                        </button>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </React.Fragment>
                          ));
                          })()}
                        </tbody>
                      </table>
                    </div>
                    </div>
                    )}

                    {/* Phone & Tablet (below xl): Collapsible Liquid Glass card per
                        league containing its header and matches divided by
                        crisp neutral hairlines. */}
                    {!isWideLayout && (() => {
                      const leagueGroups = scanLeagueGroups(
                        currentScannedList,
                        liveOnlyActive ? currentLiveIndexes : null
                      );
                      const flatGroups = leagueGroups.length === 1 && leagueGroups[0][0] === "";
                      const allCollapsed =
                        leagueGroups.length > 0 &&
                        leagueGroups.every(([name]) => collapsedLeagues.has(name));
                      const toggleLeague = (name: string) => {
                        setCollapsedLeagues((prev) => {
                          const next = new Set(prev);
                          if (next.has(name)) next.delete(name);
                          else next.add(name);
                          return next;
                        });
                      };
                      const toggleAllLeagues = () => {
                        if (allCollapsed) {
                          setCollapsedLeagues(new Set());
                        } else {
                          setCollapsedLeagues(new Set(leagueGroups.map(([name]) => name)));
                        }
                      };

                      return (
                        <div className="xl:hidden space-y-3 pb-24">
                          {/* League count + expand/collapse controls for grouped scan lists. */}
                          {(flatGroups || leagueGroups.length >= 2) && (
                            <div className="flex items-center justify-between gap-2 px-1">
                              <span
                                className={`text-[12px] font-medium tabular-nums ${
                                  isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
                                }`}
                              >
                                {flatGroups
                                  ? language === "mm"
                                    ? `${currentScannedList.length} ပွဲ`
                                    : `${currentScannedList.length} matches`
                                  : language === "mm"
                                  ? `${leagueGroups.length} လိဂ် · ${currentScannedList.length} ပွဲ`
                                  : `${leagueGroups.length} leagues · ${currentScannedList.length} matches`}
                              </span>
                              {!flatGroups && (
                                <button
                                  type="button"
                                  onClick={toggleAllLeagues}
                                  className={`inline-flex h-8 items-center gap-1 rounded-full px-3 text-[12px] font-medium transition ${
                                    isLight
                                      ? "bg-black/[0.045] text-[#3a3a3c] hover:bg-black/[0.08]"
                                      : "bg-white/[0.06] text-[#d1d1d6] hover:bg-white/[0.11]"
                                  }`}
                                >
                                  <ChevronDown
                                    className={`w-3.5 h-3.5 transition-transform ${
                                      allCollapsed ? "-rotate-90" : ""
                                    }`}
                                  />
                                  <span>
                                    {allCollapsed
                                      ? language === "mm"
                                        ? "အားလုံးဖွင့်"
                                        : "Expand all"
                                      : language === "mm"
                                      ? "အားလုံးခေါက်"
                                      : "Collapse all"}
                                  </span>
                                </button>
                              )}
                            </div>
                          )}

                          {liveOnlyActive && leagueGroups.length === 0 && (
                            <div className="liquid-glass-card rounded-2xl px-5 py-12 text-center">
                              <p className={`text-[14px] font-medium ${isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]"}`}>
                                {language === "mm"
                                  ? "လက်ရှိ ကစားနေဆဲ Live ပွဲစဉ် မရှိပါ"
                                  : "No live matches right now"}
                              </p>
                              <button
                                type="button"
                                onClick={() => setScanLiveOnly(false)}
                                className={`mt-3 inline-flex h-9 items-center justify-center rounded-full px-4 text-[12.5px] font-medium transition ${
                                  isLight
                                    ? "bg-black/[0.05] text-[#111113] hover:bg-black/[0.09]"
                                    : "bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.14]"
                                }`}
                              >
                                {language === "mm" ? "အားလုံး ပြန်ပြမည်" : "Show all matches"}
                              </button>
                            </div>
                          )}

                          {leagueGroups.map(([leagueName, entries]) => {
                            const badgeInfo = resolveScanLeagueBadge(leagueName, entries);
                            const isCollapsed = !flatGroups && collapsedLeagues.has(leagueName);
                            const liveCount = entries.reduce(
                              (acc, { globalIndex }) =>
                                acc + (liveHits.hits.get(globalIndex)?.fixture.status === "live" ? 1 : 0),
                              0
                            );
                            const lastIdx = entries.length - 1;
                            const hasOddCount = entries.length % 2 === 1;
                            const dividerColor = isLight ? "border-black/[0.055]" : "border-white/[0.065]";

                            return (
                              <div
                                key={leagueName}
                                className="liquid-glass-card rounded-2xl overflow-hidden"
                              >
                                {/* Collapsible league header inside the same Liquid Glass card. */}
                                {leagueName && (
                                <div
                                  className={`flex items-center justify-between gap-2 select-none ${
                                    !isCollapsed ? "border-b" : ""
                                  } ${
                                    isLight
                                      ? "bg-black/[0.025] border-black/[0.06] text-[#111113]"
                                      : "bg-white/[0.035] border-white/[0.07] text-[#f5f5f7]"
                                  }`}
                                >
                                  {isEditMode ? (
                                    <>
                                      <div className="flex min-w-0 flex-1 items-center gap-2 pl-3.5 py-2.5">
                                        <LeagueBadge
                                          league={badgeInfo.league}
                                          file={badgeInfo.file}
                                          size={20}
                                          isLight={isLight}
                                        />
                                        <div className="min-w-0 flex-1 text-[13.5px] font-bold tracking-[0.005em]">
                                          <LeagueNameField
                                            leagueName={leagueName}
                                            isEditMode={isEditMode}
                                            isLight={isLight}
                                            language={language}
                                            onCommit={(next) => handleLeagueRename(scanSubTab, leagueName, next)}
                                          />
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => toggleLeague(leagueName)}
                                        aria-expanded={!isCollapsed}
                                        aria-label={isCollapsed ? "Expand league" : "Collapse league"}
                                        className={`inline-flex h-10 shrink-0 items-center gap-1.5 px-3.5 transition ${
                                          isLight ? "text-[#6e6e73] hover:text-[#111113]" : "text-[#8e8e93] hover:text-[#f5f5f7]"
                                        }`}
                                      >
                                        <span className="text-[12px] font-mono tabular-nums">
                                          ({entries.length})
                                        </span>
                                        <ChevronDown
                                          className={`w-4 h-4 transition-transform ${
                                            isCollapsed ? "-rotate-90" : ""
                                          }`}
                                        />
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => toggleLeague(leagueName)}
                                      aria-expanded={!isCollapsed}
                                      className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition active:opacity-80"
                                    >
                                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                        <LeagueBadge
                                          league={badgeInfo.league}
                                          file={badgeInfo.file}
                                          size={20}
                                          isLight={isLight}
                                        />
                                        <span className="min-w-0 flex-1 break-words text-[13.5px] font-bold tracking-[0.005em] leading-[1.35]">
                                          {leagueName}
                                        </span>
                                      </div>
                                      <div className="flex shrink-0 items-center gap-2">
                                        {isCollapsed && liveCount > 0 && (
                                          <span
                                            className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-none tabular-nums ${
                                              isLight
                                                ? "bg-[#10B981]/[0.14] text-[#10B981]"
                                                : "bg-[#10B981]/[0.16] text-[#10B981]"
                                            }`}
                                          >
                                            <span
                                              className={`live-blink-dot ${isLight ? "" : "live-blink-dot-dark"}`}
                                              aria-hidden="true"
                                            />
                                            {liveCount}
                                          </span>
                                        )}
                                        <span
                                          className={`text-[12px] font-mono tabular-nums ${
                                            isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
                                          }`}
                                        >
                                          ({entries.length})
                                        </span>
                                        <ChevronDown
                                          className={`w-4 h-4 transition-transform ${
                                            isLight ? "text-[#8e8e93]" : "text-[#636366]"
                                          } ${isCollapsed ? "-rotate-90" : ""}`}
                                        />
                                      </div>
                                    </button>
                                  )}
                                </div>
                                )}

                                {/* Matches packed cleanly inside the Liquid Glass league card */}
                                {!isCollapsed && (
                                  <div className="grid grid-cols-1 md:grid-cols-2">
                                    {entries.map(({ match: m, globalIndex }, entryIdx) => {
                                      const cardInputBase = `scan-edit-field min-w-0 w-full rounded-xl border px-2.5 py-2 focus:outline-none focus:ring-1 transition ${
                                        isLight
                                          ? "bg-white/80 border-black/[0.1] text-[#111113] placeholder:text-[#8e8e93] focus:ring-black/25"
                                          : "bg-white/[0.06] border-white/[0.12] text-[#f5f5f7] placeholder:text-[#636366] focus:ring-white/30"
                                      }`;
                                      const rowWarnings: string[] = [];
                                      if (scanSubTab === "local") {
                                        if (!m.handicap && !m.awayOdds)
                                          rowWarnings.push(language === "mm" ? "B1/B2 ဗလာ" : "B1/B2 blank");
                                        if (!m.homeHasArrow && !m.awayHasArrow)
                                          rowWarnings.push(language === "mm" ? "↑ မပါ" : "no ↑");
                                        if (!m.goalLine && !m.goalDown)
                                          rowWarnings.push(language === "mm" ? "G ဗလာ" : "G blank");
                                        if (Array.isArray((m as any).scanIssues) && (m as any).scanIssues.length > 0) {
                                          const codes = new Set(((m as any).scanIssues as any[]).map((i: any) => i.code));
                                          if (codes.has("invalid-price") || codes.has("invalid-prev-price"))
                                            rowWarnings.push(language === "mm" ? "odds ဖတ်မရ" : "unreadable odds");
                                          if (codes.has("base-mismatch"))
                                            rowWarnings.push(language === "mm" ? "base မကိုက်" : "base mismatch");
                                          if (codes.has("price-gap"))
                                            rowWarnings.push(language === "mm" ? "price gap ကြီး" : "large price gap");
                                          if (codes.has("wrong-league-team"))
                                            rowWarnings.push(language === "mm" ? "လိဂ်မှားအသင်း" : "wrong-league team");
                                          if (codes.has("unknown-league-team"))
                                            rowWarnings.push(language === "mm" ? "လိဂ်ထဲ မရှိ" : "not in league");
                                          if (codes.has("foreign-script"))
                                            rowWarnings.push(language === "mm" ? "ဘာသာစကားမှား" : "foreign script");
                                          if (codes.has("duplicate-fixture"))
                                            rowWarnings.push(language === "mm" ? "ပွဲထပ်နေ" : "duplicate");
                                        }
                                        if (hasForeignScript(m.league) || hasForeignScript(m.homeTeam) || hasForeignScript(m.awayTeam)) {
                                          if (!rowWarnings.some((w) => w.includes("ဘာသာစကား") || w.includes("foreign"))) {
                                            rowWarnings.push(language === "mm" ? "ဘာသာစကားမှား" : "foreign script");
                                          }
                                        }
                                        const rowLeagueGroup = findLeagueGroupCached(m.league || "", leagueTeamsRef.current);
                                        if (rowLeagueGroup && (rowLeagueGroup.teams?.length ?? 0) >= 6) {
                                          const homeMissing = Boolean(m.homeTeam && !findRegistryTeam(m.homeTeam, rowLeagueGroup.league, leagueTeamsRef.current));
                                          const awayMissing = Boolean(m.awayTeam && !findRegistryTeam(m.awayTeam, rowLeagueGroup.league, leagueTeamsRef.current));
                                          if (homeMissing || awayMissing) {
                                            const badNames = [homeMissing ? m.homeTeam : "", awayMissing ? m.awayTeam : ""].filter(Boolean).join(", ");
                                            const otherHit =
                                              (homeMissing ? findTeamInOtherLeague({ leagues: leagueTeamsRef.current }, rowLeagueGroup.league, m.homeTeam) : null) ||
                                              (awayMissing ? findTeamInOtherLeague({ leagues: leagueTeamsRef.current }, rowLeagueGroup.league, m.awayTeam) : null);
                                            const msg = otherHit
                                              ? (language === "mm" ? `လိဂ်မှား: ${badNames} (${otherHit.league})` : `Wrong league: ${badNames} (${otherHit.league})`)
                                              : (language === "mm" ? `လိဂ်ထဲ မရှိ: ${badNames}` : `Not in league: ${badNames}`);
                                            if (!rowWarnings.some((w) => w.includes(badNames))) {
                                              rowWarnings.push(msg);
                                            }
                                          }
                                        }
                                      }
                                      const arrowButtonClass = (on: boolean) =>
                                        `inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[13.5px] font-bold border transition ${
                                          on
                                            ? "liquid-active-item border-transparent"
                                            : isLight
                                            ? "border-dashed border-black/20 text-[#8e8e93] hover:text-[#111113]"
                                            : "border-dashed border-white/20 text-[#636366] hover:text-[#f5f5f7]"
                                        }`;
                                      const editPriceCellClass = `min-w-0 px-2.5 py-2 ${
                                        isLight ? "bg-black/[0.02]" : "bg-white/[0.025]"
                                      }`;
                                      const editPriceLabelClass = `shrink-0 text-[11px] font-semibold uppercase tracking-[0.02em] ${
                                        isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
                                      }`;
                                      const liveHit = liveHits.hits.get(globalIndex);
                                      const isLiveNow = liveHit?.fixture.status === "live";
                                      const liveInfo = liveHit ? describeLiveFixture(liveHit.fixture, language) : null;
                                      const homeScore = liveHit?.fixture.home?.score;
                                      const awayScore = liveHit?.fixture.away?.score;
                                      const hasNumericScore =
                                        typeof homeScore === "number" && typeof awayScore === "number";
                                      const scoreInk = (side: "home" | "away") => {
                                        if (isLiveNow || liveInfo?.tone === "done") {
                                          if (
                                            !liveInfo ||
                                            liveInfo.winner === null ||
                                            liveInfo.winner === "draw" ||
                                            liveInfo.winner === side
                                          ) {
                                            return isLight
                                              ? "text-[#111113] font-bold"
                                              : "text-[#f5f5f7] font-bold";
                                          }
                                          return isLight
                                            ? "text-[#8e8e93] font-normal"
                                            : "text-[#636366] font-normal";
                                        }
                                        return isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
                                      };
                                      const isLastOnPhone = entryIdx === lastIdx;
                                      const isInLastTabletRow = hasOddCount
                                        ? entryIdx === lastIdx
                                        : entryIdx >= entries.length - 2;
                                      const isLeftColTablet = entryIdx % 2 === 0;
                                      const isSpanningTabletCol =
                                        hasOddCount && entryIdx === lastIdx;

                                      const bodyChanged = hasChange(m.handicap, m.prevHandicap);
                                      const priceChanged = hasChange(m.awayOdds, m.prevAwayOdds);
                                      const goalUpChanged = hasChange(m.goalLine, m.prevGoalLine);
                                      const goalDownChanged = hasChange(m.goalDown, m.prevGoalDown);
                                      const oddsItems = [
                                        {
                                          label: "B1",
                                          val: m.handicap,
                                          prev: m.prevHandicap,
                                          changed: bodyChanged,
                                          field: "handicap" as const,
                                        },
                                        {
                                          label: "B2",
                                          val: m.awayOdds,
                                          prev: m.prevAwayOdds,
                                          changed: priceChanged,
                                          field: "awayOdds" as const,
                                        },
                                        {
                                          label: "G ↑",
                                          val: m.goalLine,
                                          prev: m.prevGoalLine,
                                          changed: goalUpChanged,
                                          field: "goalLine" as const,
                                        },
                                        {
                                          label: "G ↓",
                                          val: m.goalDown,
                                          prev: m.prevGoalDown,
                                          changed: goalDownChanged,
                                          field: "goalDown" as const,
                                        },
                                      ];

                                      // Compact inline Live/Result readout for Edit Mode top bar
                                      const editLiveBadge = (() => {
                                        if (!liveHit || !liveInfo) {
                                          return (
                                            <span
                                              className={`text-[12px] font-mono ${
                                                isLight ? "text-[#8e8e93]" : "text-[#636366]"
                                              }`}
                                              title={liveEmptyReason(globalIndex)}
                                            >
                                              Live —
                                            </span>
                                          );
                                        }
                                        const liveClockState =
                                          liveInfo.state && liveInfo.state.trim().toUpperCase() !== "LIVE"
                                            ? liveInfo.state
                                            : "";
                                        return (
                                          <span
                                            className={`inline-flex items-center gap-1.5 text-[12px] leading-none ${
                                              isLight ? "text-[#111113]" : "text-[#f5f5f7]"
                                            }`}
                                          >
                                            {!isLiveNow && liveInfo.state && (
                                              <span className="font-semibold opacity-75">{liveInfo.state}</span>
                                            )}
                                            {isLiveNow && liveClockState && (
                                              <span className={`font-semibold ${isLight ? "text-[#10B981]" : "text-[#10B981]"}`}>
                                                {liveClockState}
                                              </span>
                                            )}
                                            {hasNumericScore && (
                                              <span className="font-mono tabular-nums font-bold">
                                                {homeScore}-{awayScore}
                                              </span>
                                            )}
                                          </span>
                                        );
                                      })();

                                      return (
                                        <div
                                          key={globalIndex}
                                          className={`px-3.5 py-3 flex flex-col gap-2.5 ${
                                            isSpanningTabletCol ? "md:col-span-2" : ""
                                          } ${
                                            !isLastOnPhone ? `border-b ${dividerColor}` : ""
                                          } ${isInLastTabletRow ? "md:border-b-0" : `md:border-b ${dividerColor}`} ${
                                            isLeftColTablet && !isSpanningTabletCol
                                              ? `md:border-r ${dividerColor}`
                                              : ""
                                          }`}
                                        >
                                          {isEditMode ? (
                                            <>
                                              {/* Edit Mode top row: Time input + Live readout + Delete */}
                                              <div className="flex items-center justify-between gap-2">
                                                <input
                                                  type="text"
                                                  value={m.time}
                                                  autoComplete="off"
                                                  onChange={(e) =>
                                                    handleMatchFieldChange(scanSubTab, globalIndex, "time", e.target.value)
                                                  }
                                                  aria-label={language === "mm" ? "ပွဲချိန်" : "Kick-off time"}
                                                  className={`${cardInputBase} !w-24 shrink-0 text-center font-mono`}
                                                />
                                                <div className="flex items-center gap-1.5">
                                                  {editLiveBadge}
                                                  <button
                                                    type="button"
                                                    onClick={() => handleDeleteMatchRow(scanSubTab, globalIndex)}
                                                    title="Delete row"
                                                    aria-label="Delete row"
                                                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-bad hover:bg-[#EF4444]/[0.12] transition -mr-1"
                                                  >
                                                    <Trash2 className="w-4 h-4" />
                                                  </button>
                                                </div>
                                              </div>

                                              {rowWarnings.length > 0 && (
                                                <p className="text-[11.5px] leading-[1.4] text-warn flex items-start gap-1">
                                                  <span aria-hidden="true" className="shrink-0">⚠</span>
                                                  <span className="break-words">{rowWarnings.join(" · ")}</span>
                                                </p>
                                              )}

                                              <div className="space-y-1.5">
                                                <div className="flex items-center gap-2">
                                                  <button
                                                    type="button"
                                                    onClick={() => handlePickArrow(globalIndex, false)}
                                                    title="နှိပ်ရင် ↑ ဤအသင်း (ပေါ်အသင်း) ဘက်သို့ ရောက်မည်"
                                                    className={arrowButtonClass(isSet(m.homeHasArrow))}
                                                  >
                                                    ↑
                                                  </button>
                                                  <TeamNameField
                                                    value={m.homeTeam}
                                                    league={m.league ?? ""}
                                                    groups={leagueTeams}
                                                    isLight={isLight}
                                                    language={language}
                                                    placeholder="Home team"
                                                    inputClassName={`${cardInputBase} font-medium`}
                                                    onSaveAlias={(scanned, target) =>
                                                      void handleSaveAlias(scanned, target)
                                                    }
                                                    onEditTeam={(name) =>
                                                      openEditForScannedName(name, m.league ?? "")
                                                    }
                                                    onLinkOther={(scanned) =>
                                                      setScanAliasTarget({
                                                        league: m.league ?? "",
                                                        scannedName: scanned,
                                                      })
                                                    }
                                                    savingAlias={aliasSavingKey !== null}
                                                    onChange={(next) =>
                                                      handleMatchFieldChange(scanSubTab, globalIndex, "homeTeam", next)
                                                    }
                                                  />
                                                </div>
                                                {m.nameCheck === "diff" &&
                                                  m.nameAltHome &&
                                                  String(m.nameAltHome).trim() !== String(m.homeTeam).trim() && (
                                                  <p className="pl-12 text-[11.5px] leading-tight text-warn/90">
                                                    2nd: {m.nameAltHome}
                                                  </p>
                                                )}
                                                <div className="flex items-center gap-2">
                                                  <button
                                                    type="button"
                                                    onClick={() => handlePickArrow(globalIndex, true)}
                                                    title="နှိပ်ရင် ↑ ဤအသင်း (ပေါ်အသင်း) ဘက်သို့ ရောက်မည်"
                                                    className={arrowButtonClass(isSet(m.awayHasArrow))}
                                                  >
                                                    ↑
                                                  </button>
                                                  <TeamNameField
                                                    value={m.awayTeam}
                                                    league={m.league ?? ""}
                                                    groups={leagueTeams}
                                                    isLight={isLight}
                                                    language={language}
                                                    placeholder="Away team"
                                                    inputClassName={`${cardInputBase} font-medium`}
                                                    onSaveAlias={(scanned, target) =>
                                                      void handleSaveAlias(scanned, target)
                                                    }
                                                    onEditTeam={(name) =>
                                                      openEditForScannedName(name, m.league ?? "")
                                                    }
                                                    onLinkOther={(scanned) =>
                                                      setScanAliasTarget({
                                                        league: m.league ?? "",
                                                        scannedName: scanned,
                                                      })
                                                    }
                                                    savingAlias={aliasSavingKey !== null}
                                                    onChange={(next) =>
                                                      handleMatchFieldChange(scanSubTab, globalIndex, "awayTeam", next)
                                                    }
                                                  />
                                                </div>
                                                {m.nameCheck === "diff" &&
                                                  m.nameAltAway &&
                                                  String(m.nameAltAway).trim() !== String(m.awayTeam).trim() && (
                                                  <p className="pl-12 text-[11.5px] leading-tight text-warn/90">
                                                    2nd: {m.nameAltAway}
                                                  </p>
                                                )}
                                              </div>

                                              <div
                                                className={`grid grid-cols-2 overflow-hidden rounded-xl border ${
                                                  isLight ? "border-black/[0.06]" : "border-white/[0.07]"
                                                }`}
                                              >
                                                {oddsItems.map(({ label, val, field }, idx) => (
                                                  <div
                                                    key={field}
                                                    className={`${editPriceCellClass} ${
                                                      idx % 2 === 0
                                                        ? `border-r ${isLight ? "border-black/[0.06]" : "border-white/[0.07]"}`
                                                        : ""
                                                    } ${
                                                      idx < 2
                                                        ? `border-b ${isLight ? "border-black/[0.06]" : "border-white/[0.07]"}`
                                                        : ""
                                                    }`}
                                                  >
                                                    <label className="block space-y-1">
                                                      <span className={editPriceLabelClass}>{label}</span>
                                                      <input
                                                        type="text"
                                                        autoComplete="off"
                                                        spellCheck={false}
                                                        value={val || ""}
                                                        onChange={(e) =>
                                                          handleMatchFieldChange(
                                                            scanSubTab,
                                                            globalIndex,
                                                            field,
                                                            e.target.value
                                                          )
                                                        }
                                                        className={`${cardInputBase} font-mono`}
                                                      />
                                                    </label>
                                                  </div>
                                                ))}
                                              </div>
                                            </>
                                          ) : (
                                            <>
                                              {flatGroups && m.league && (
                                                <div
                                                  className={`flex min-w-0 items-center gap-1.5 text-[11.5px] font-medium leading-tight ${
                                                    isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
                                                  }`}
                                                >
                                                  <LeagueBadge
                                                    league={m.league}
                                                    file={findLeagueBadgeFile(m.league)}
                                                    size={14}
                                                    isLight={isLight}
                                                  />
                                                  <span className="truncate">{m.league}</span>
                                                </div>
                                              )}
                                              {/* View Mode: Left Time+Status rail | Center Teams | Right Live/Result Scores */}
                                              <div className="flex items-center gap-2.5">
                                                <div
                                                  className={`w-[58px] shrink-0 flex flex-col items-center justify-center gap-0.5 pr-2.5 border-r text-center ${
                                                    isLight ? "border-black/[0.06]" : "border-white/[0.07]"
                                                  }`}
                                                >
                                                  <span
                                                    className={`text-[12px] font-mono font-medium tabular-nums leading-tight ${
                                                      isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]"
                                                    }`}
                                                  >
                                                    {localTimeOnly(m.time) || "—"}
                                                  </span>
                                                  {isLiveNow ? (
                                                    <span className="inline-flex items-center justify-center gap-1 text-[11px] font-semibold leading-none truncate text-[#10B981]">
                                                      <span
                                                        className={`live-blink-dot !h-1.5 !w-1.5 ${isLight ? "" : "live-blink-dot-dark"}`}
                                                        aria-hidden="true"
                                                      />
                                                      <span className="truncate">{liveInfo?.state || "LIVE"}</span>
                                                    </span>
                                                  ) : liveInfo?.tone === "done" ? (
                                                    <span
                                                      className={`text-[11px] font-semibold leading-none ${
                                                        isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
                                                      }`}
                                                    >
                                                      {liveInfo.state}
                                                    </span>
                                                  ) : liveInfo?.tone === "wait" ? (
                                                    <span
                                                      className={`text-[11px] font-medium leading-none ${
                                                        isLight ? "text-[#8e8e93]" : "text-[#636366]"
                                                      }`}
                                                    >
                                                      {liveInfo.state}
                                                    </span>
                                                  ) : null}
                                                </div>

                                                <div
                                                  className="min-w-0 flex-1 flex items-center gap-2"
                                                  title={
                                                    liveHit
                                                      ? `${liveHit.fixture.home?.name ?? ""} ${homeScore ?? "-"} - ${
                                                          awayScore ?? "-"
                                                        } ${liveHit.fixture.away?.name ?? ""}`
                                                      : liveEmptyReason(globalIndex)
                                                  }
                                                >
                                                  <div className="min-w-0 flex-1 space-y-1">
                                                    <div className="flex items-baseline gap-1.5">
                                                      <span
                                                        title={isSet(m.homeHasArrow) ? "ကြေးရှိသော အပေါ်အသင်း" : undefined}
                                                        className={`w-3 shrink-0 text-center text-[12.5px] font-bold leading-none ${
                                                          isSet(m.homeHasArrow) ? "text-info" : "opacity-0"
                                                        }`}
                                                      >
                                                        ↑
                                                      </span>
                                                      <span
                                                        className={`min-w-0 flex-1 break-words text-[14px] leading-[1.4] ${
                                                          isSet(m.homeHasArrow) ? "font-semibold" : "font-medium"
                                                        } ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}
                                                      >
                                                        {m.homeTeam || "-"}
                                                      </span>
                                                    </div>
                                                    <div className="flex items-baseline gap-1.5">
                                                      <span
                                                        title={isSet(m.awayHasArrow) ? "ကြေးရှိသော အပေါ်အသင်း" : undefined}
                                                        className={`w-3 shrink-0 text-center text-[12.5px] font-bold leading-none ${
                                                          isSet(m.awayHasArrow) ? "text-info" : "opacity-0"
                                                        }`}
                                                      >
                                                        ↑
                                                      </span>
                                                      <span
                                                        className={`min-w-0 flex-1 break-words text-[14px] leading-[1.4] ${
                                                          isSet(m.awayHasArrow) ? "font-semibold" : "font-medium"
                                                        } ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}
                                                      >
                                                        {m.awayTeam || "-"}
                                                      </span>
                                                    </div>
                                                    {/* Tap-friendly badge: opens the odds change history modal on phones. */}
                                                    {scanSubTab === "mix555" &&
                                                      (() => {
                                                        const changeBadge = mix555ChangeBadge(m);
                                                        if (!changeBadge) return null;
                                                        return (
                                                          <button
                                                            type="button"
                                                            title={changeBadge.title}
                                                            onClick={() => openMix555MoveModal(m)}
                                                            className={`mt-0.5 inline-flex flex-wrap items-center gap-1 rounded-md px-1 py-0.5 -ml-1 text-[11.5px] leading-tight tabular-nums transition ${
                                                              isLight ? "hover:bg-black/[0.05] active:bg-black/[0.08]" : "hover:bg-white/[0.08] active:bg-white/[0.12]"
                                                            }`}
                                                          >
                                                            {renderMix555MoveBadgeContent(changeBadge)}
                                                          </button>
                                                        );
                                                      })()}
                                                    {(() => {
                                                      const bodyP = impliedFromWaterPair(m.handicap, m.awayOdds);
                                                      const ouP = impliedFromOverUnder(m.overOdds, m.underOdds);
                                                      if (!bodyP && !ouP) return null;
                                                      return (
                                                        <div
                                                          className={`mt-1 inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] leading-[1.35] tabular-nums ${
                                                            isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
                                                          }`}
                                                        >
                                                          <span className={`font-semibold ${isLight ? "text-[#8e8e93]" : "text-[#636366]"}`}>
                                                            Mkt%
                                                          </span>
                                                          {bodyP && <span>Body {formatPct(bodyP.homeFairPct)}-{formatPct(bodyP.awayFairPct)}</span>}
                                                          {ouP && <span>O/U {formatPct(ouP.homeFairPct)}-{formatPct(ouP.awayFairPct)}</span>}
                                                        </div>
                                                      );
                                                    })()}
                                                  </div>

                                                  {/* Live / Result score column aligned straight across Home & Away */}
                                                  {hasNumericScore ? (
                                                    <div className="shrink-0 flex items-center gap-2 pl-1 pr-1 sm:pr-2">
                                                      {isLiveNow && (
                                                        <span
                                                          className={`live-blink-dot shrink-0 ${isLight ? "" : "live-blink-dot-dark"}`}
                                                          aria-label={language === "mm" ? "တိုက်ရိုက်ကစားနေသည်" : "Match in progress"}
                                                        />
                                                      )}
                                                      <div className="min-w-[22px] flex flex-col items-end justify-center gap-1 py-0.5 font-mono text-[14px] tabular-nums leading-[1.4]">
                                                        <span className={scoreInk("home")}>{homeScore}</span>
                                                        <span className={scoreInk("away")}>{awayScore}</span>
                                                      </div>
                                                    </div>
                                                  ) : isLiveNow ? (
                                                    <div className="shrink-0 flex items-center justify-center min-w-[26px] pl-1 pr-1 sm:pr-2">
                                                      <span
                                                        className={`live-blink-dot shrink-0 ${isLight ? "" : "live-blink-dot-dark"}`}
                                                        aria-label={language === "mm" ? "တိုက်ရိုက်ကစားနေသည်" : "Match in progress"}
                                                      />
                                                    </div>
                                                  ) : (
                                                    <span
                                                      className={`shrink-0 min-w-[26px] pr-1 sm:pr-2 text-center font-mono text-[13px] ${
                                                        isLight ? "text-[#c7c7cc]" : "text-[#48484a]"
                                                      }`}
                                                    >
                                                      —
                                                    </span>
                                                  )}
                                                </div>
                                              </div>

                                              {/* Second-read mismatch notes (kept under teams so scores stay locked to team rows) */}
                                              {(() => {
                                                const altHome =
                                                  m.nameCheck === "diff" &&
                                                  m.nameAltHome &&
                                                  String(m.nameAltHome).trim() !== String(m.homeTeam).trim()
                                                    ? String(m.nameAltHome)
                                                    : "";
                                                const altAway =
                                                  m.nameCheck === "diff" &&
                                                  m.nameAltAway &&
                                                  String(m.nameAltAway).trim() !== String(m.awayTeam).trim()
                                                    ? String(m.nameAltAway)
                                                    : "";
                                                if (!altHome && !altAway) return null;
                                                return (
                                                  <p className="pl-[68px] text-[11.5px] leading-tight text-warn/90">
                                                    2nd: {altHome || "-"} / {altAway || "-"}
                                                  </p>
                                                );
                                              })()}

                                              {/* Concise warning line */}
                                              {rowWarnings.length > 0 && (
                                                <p className="text-[11.5px] leading-[1.4] text-warn flex items-start gap-1">
                                                  <span aria-hidden="true" className="shrink-0">⚠</span>
                                                  <span className="break-words">{rowWarnings.join(" · ")}</span>
                                                </p>
                                              )}

                                              {/* Clean frosted 4-column odds strip with hairline dividers */}
                                              <div
                                                className={`mt-auto grid grid-cols-4 overflow-hidden rounded-xl border divide-x ${
                                                  isLight
                                                    ? "bg-black/[0.025] border-black/[0.055] divide-black/[0.055]"
                                                    : "bg-white/[0.035] border-white/[0.065] divide-white/[0.065]"
                                                }`}
                                              >
                                                {oddsItems.map(({ label, val, prev, changed, field }) => (
                                                  <div
                                                    key={field}
                                                    className="flex flex-col items-center justify-center px-1 py-2 text-center"
                                                  >
                                                    <span
                                                      className={`text-[11px] font-semibold leading-none tracking-[0.02em] ${
                                                        isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
                                                      }`}
                                                    >
                                                      {label}
                                                    </span>
                                                    <div className="mt-1.5 min-h-[18px] flex items-center justify-center">
                                                      {changed ? (
                                                        <PriceChange
                                                          previous={prev || ""}
                                                          current={val || ""}
                                                          isLight={isLight}
                                                          bold
                                                          stacked
                                                          showPrevious={scanSubTab !== "local" || showLocalOldOdds}
                                                        />
                                                      ) : scanSubTab === "mix555" &&
                                                      val &&
                                                      (field === "handicap" ||
                                                        field === "awayOdds" ||
                                                        field === "goalLine") ? (
                                                        (() => {
                                                          const rowMoves = summarizeMix555Moves(activeMix555History, m);
                                                          const mv =
                                                            field === "goalLine"
                                                              ? rowMoves?.goal ?? null
                                                              : rowMoves?.body ?? null;
                                                          return renderMix555CellValue(m, val, mv, true);
                                                        })()
                                                      ) : (
                                                        <span
                                                          className={`font-mono text-[13px] sm:text-[13.5px] font-semibold tabular-nums leading-none ${
                                                            val
                                                              ? isLight
                                                                ? "text-[#111113]"
                                                                : "text-[#f5f5f7]"
                                                              : "opacity-35"
                                                          }`}
                                                        >
                                                          {val || "-"}
                                                        </span>
                                                      )}
                                                    </div>
                                                  </div>
                                                ))}
                                              </div>
                                            </>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}

                    {/* Thumb-zone circular icon-only Edit / Done button on phones & tablets */}
                    {!mobileMenuOpen && (
                      <button
                        type="button"
                        onClick={() => setIsEditMode((on) => !on)}
                        aria-pressed={isEditMode}
                        aria-label={
                          isEditMode
                            ? language === "mm"
                              ? "ပြင်ဆင်မှု ပြီးပါပြီ"
                              : "Done editing"
                            : language === "mm"
                            ? "ပြင်ဆင်ရန်"
                            : "Edit"
                        }
                        title={
                          isEditMode
                            ? language === "mm"
                              ? "ပြီးပြီ"
                              : "Done"
                            : language === "mm"
                            ? "ပြင်မည်"
                            : "Edit"
                        }
                        className={`xl:hidden fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] md:bottom-5 right-4 md:right-5 z-30 inline-flex h-12 w-12 items-center justify-center rounded-full shadow-lg backdrop-blur-xl transition active:scale-95 ${
                          isEditMode
                            ? "liquid-active-item"
                            : isLight
                            ? "bg-white/88 text-[#111113] ring-1 ring-black/[0.08] shadow-black/15"
                            : "bg-[#1c1c1e]/85 text-[#f5f5f7] ring-1 ring-white/[0.14] shadow-black/45"
                        }`}
                      >
                        {isEditMode ? <Check className="w-5 h-5" /> : <Pencil className="w-5 h-5" />}
                      </button>
                    )}
                  </div>

                  {/* Unmatched rows explanation panel — Apple Liquid Glass */}
                  {liveDay && liveHits.reasons.size > 0 && (
                    <div className="liquid-glass-card rounded-2xl p-4 sm:p-5">
                      <div
                        className={`flex flex-wrap items-center justify-between gap-2.5 text-[14px] font-bold pb-3 border-b ${
                          isLight ? "text-[#111113] border-black/[0.06]" : "text-[#f5f5f7] border-white/[0.07]"
                        }`}
                      >
                        <span>
                          {language === "mm"
                            ? `ရလဒ် မရသေးသော ပွဲ ${liveHits.reasons.size} ပွဲ`
                            : `${liveHits.reasons.size} rows without a result`}
                        </span>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {scanSubTab === "local" && unmatchedMix555Pool.length > 0 && (
                            <button
                              type="button"
                              onClick={handleRecheckUnmatchedWithMix555}
                              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-focus ${
                                isLight
                                  ? "bg-[#10B981]/12 text-[#10B981] hover:bg-[#10B981]/20"
                                  : "bg-[#10B981]/18 text-[#10B981] hover:bg-[#10B981]/26"
                              }`}
                            >
                              <Link2 className="w-3.5 h-3.5" />
                              <span>
                                {language === "mm"
                                  ? "555mix နှင့် တိုက်စစ်မည်"
                                  : "Check with 555mix"}
                              </span>
                            </button>
                          )}
                          {missingRegistryEntries.length > 0 && (
                            <button
                              type="button"
                              onClick={() => void handleResolveMissingTeams(undefined, missingRegistryEntries)}
                              disabled={missingTeamsLoading}
                              className="liquid-active-item inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-focus disabled:opacity-50"
                            >
                              <Sparkles className={`w-3.5 h-3.5 ${missingTeamsLoading ? "animate-spin" : ""}`} />
                              <span>
                                {language === "mm"
                                  ? `မရှိသေးတဲ့ အသင်းများ Eng/MM ထုတ်မည် (${missingRegistryEntries.length})`
                                  : `Fill Missing (Eng/MM) · ${missingRegistryEntries.length}`}
                              </span>
                            </button>
                          )}
                          <span className={`text-[12px] font-normal ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                            {language === "mm" ? "အကြောင်းရင်း" : "Reason"}
                          </span>
                        </div>
                      </div>
                      <ul className={`mt-2 divide-y ${isLight ? "divide-black/[0.05]" : "divide-white/[0.06]"}`}>
                        {currentScannedList.map((row, index) => {
                          const reason = liveHits.reasons.get(index);
                          if (!reason) return null;
                          const rowMissing = reason === "registry" ? (missingByRowIndex.get(index) ?? []) : [];
                          return (
                            <li
                              key={`miss-${index}`}
                              className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2.5 text-[12.5px] leading-[1.45] ${
                                isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]"
                              }`}
                            >
                              <span className="min-w-0">
                                <span className={`font-semibold ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}>
                                  {row.homeTeam || "—"}
                                </span>
                                <span className="opacity-45"> v </span>
                                <span className={`font-semibold ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}>
                                  {row.awayTeam || "—"}
                                </span>
                                <span className={`ml-2 text-[12px] ${isLight ? "text-[#8e8e93]" : "text-[#636366]"}`}>
                                  {row.league}
                                </span>
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`text-[12px] ${
                                    reason === "registry"
                                      ? isLight
                                        ? "text-[#9a5200]"
                                        : "text-[#ffd60a]"
                                      : isLight
                                      ? "text-[#6e6e73]"
                                      : "text-[#8e8e93]"
                                  }`}
                                >
                                  {liveEmptyReason(index)}
                                </span>
                                {reason === "registry"
                                  ? rowMissing.map((missingName) => (
                                      <div
                                        key={`add-${index}-${missingName}`}
                                        className={`inline-flex items-center overflow-hidden rounded-full border ${
                                          isLight ? "border-black/[0.1]" : "border-white/[0.12]"
                                        }`}
                                      >
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setScanAliasTarget({
                                              league: row.league || "",
                                              scannedName: missingName,
                                            })
                                          }
                                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-[12px] font-medium transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-focus ${
                                            isLight
                                              ? "bg-black/[0.03] text-[#111113] hover:bg-black/[0.07]"
                                              : "bg-white/[0.06] text-[#f5f5f7] hover:bg-white/[0.11]"
                                          }`}
                                          title={
                                            language === "mm"
                                              ? `"${missingName}" ကို ရှိပြီးသား အသင်းနှင့် Alias ချိတ်မည်`
                                              : `Link "${missingName}" as an alias of an existing team`
                                          }
                                        >
                                          <Link2 className="w-3 h-3 shrink-0 opacity-75" />
                                          <span className="max-w-[9rem] truncate">{missingName}</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => openAddTeamModal(row.league || "", missingName, "")}
                                          className={`inline-flex items-center justify-center border-l px-2 py-1 text-[12px] transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-focus ${
                                            isLight
                                              ? "border-black/[0.08] bg-black/[0.03] text-[#3a3a3c] hover:bg-black/[0.08]"
                                              : "border-white/[0.1] bg-white/[0.06] text-[#d1d1d6] hover:bg-white/[0.12]"
                                          }`}
                                          title={
                                            language === "mm"
                                              ? `"${missingName}" ကို အသင်းအသစ် ထည့်မည်`
                                              : `Add "${missingName}" as a new team`
                                          }
                                          aria-label={
                                            language === "mm"
                                              ? `${missingName} အသင်းအသစ် ထည့်ရန်`
                                              : `Add ${missingName} as new team`
                                          }
                                        >
                                          <Plus className="w-3 h-3" />
                                        </button>
                                      </div>
                                    ))
                                  : [row.homeTeam, row.awayTeam]
                                      .map((n) => normalizeTeamKey(n))
                                      .filter((n, i, arr) => Boolean(n) && arr.indexOf(n) === i)
                                      .map((teamName) => {
                                        const foundEntry = resolveScanTeamEntry(teamName, row.league || "");
                                        return (
                                          <button
                                            key={`fix-${index}-${teamName}`}
                                            type="button"
                                            onClick={() => openEditForScannedName(teamName, row.league || "")}
                                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[12px] font-medium transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-focus ${
                                              isLight
                                                ? "border-black/[0.1] bg-black/[0.03] text-[#111113] hover:bg-black/[0.07]"
                                                : "border-white/[0.12] bg-white/[0.06] text-[#f5f5f7] hover:bg-white/[0.11]"
                                            }`}
                                            title={
                                              foundEntry
                                                ? language === "mm"
                                                  ? `"${foundEntry.team.name}" ၏ Alias / English နာမည် ပြင်မည်`
                                                  : `Edit aliases for "${foundEntry.team.name}"`
                                                : language === "mm"
                                                ? `"${teamName}" ကို Registry အသင်းနှင့် Alias ချိတ်မည်`
                                                : `Link "${teamName}" as an alias`
                                            }
                                          >
                                            {foundEntry ? (
                                              <Pencil className="w-3 h-3 shrink-0 opacity-75" />
                                            ) : (
                                              <Link2 className="w-3 h-3 shrink-0 opacity-75" />
                                            )}
                                            <span className="max-w-[8rem] truncate">{teamName}</span>
                                          </button>
                                        );
                                      })}
                                {scanSubTab === "local" && unmatchedMix555Pool.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setUnmatchedMix555PickRow((cur) => (cur === index ? null : index))
                                    }
                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-focus ${
                                      unmatchedMix555PickRow === index
                                        ? isLight
                                          ? "bg-[#10B981]/18 text-[#10B981]"
                                          : "bg-[#10B981]/24 text-[#10B981]"
                                        : isLight
                                        ? "bg-[#10B981]/10 text-[#10B981] hover:bg-[#10B981]/18"
                                        : "bg-[#10B981]/14 text-[#10B981] hover:bg-[#10B981]/22"
                                    }`}
                                  >
                                    <Link2 className="w-3 h-3 shrink-0" />
                                    <span>{language === "mm" ? "555mix ချိတ်" : "Link 555mix"}</span>
                                  </button>
                                )}
                              </div>
                              {scanSubTab === "local" &&
                                unmatchedMix555Pool.length > 0 &&
                                unmatchedMix555PickRow === index && (
                                  <div className="w-full pt-1">
                                    <select
                                      defaultValue=""
                                      onChange={(e) => {
                                        const pickedIdx = Number(e.target.value);
                                        if (!Number.isInteger(pickedIdx) || pickedIdx < 0) return;
                                        const mixRow = unmatchedMix555Pool[pickedIdx];
                                        if (mixRow) handleLinkUnmatchedLocalRowToMix555(index, mixRow);
                                      }}
                                      className={`w-full h-9 rounded-full border px-3 text-[12px] focus:outline-none focus:ring-2 focus:ring-focus ${
                                        isLight
                                          ? "bg-white border-black/[0.12] text-[#111113]"
                                          : "bg-black/30 border-white/[0.14] text-[#f5f5f7]"
                                      }`}
                                    >
                                      <option value="">
                                        {language === "mm"
                                          ? "— 555mix ပွဲစာရင်းထဲမှ ရွေးချိတ်ပါ —"
                                          : "— Select matching 555mix fixture —"}
                                      </option>
                                      {unmatchedMix555Pool.map((mRow, mIdx) => (
                                        <option key={`mix-pick-${index}-${mIdx}`} value={mIdx}>
                                          {mRow.league || mRow.leagueEn || "-"} · {mRow.homeTeam} vs {mRow.awayTeam}
                                          {mRow.time ? ` · ${mRow.time}` : ""}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {/* Proceed to Compare Button — supports Local vs 555mix even when Online Scan is hidden */}
                  <div className="flex flex-col items-center gap-3 pt-4">
                    {onlineScanned.length > 0 && mix555Scanned.length > 0 && scanSubTab === "local" && (
                      <div className="liquid-glass-card inline-flex items-center gap-1 rounded-full p-1 text-[12.5px] font-semibold">
                        {(["mix555", "online"] as const).map((src) => (
                          <button
                            key={src}
                            type="button"
                            onClick={() => setCompareTargetChoice(src)}
                            className={`rounded-full px-3.5 py-1.5 transition ${
                              compareTargetChoice === src
                                ? "liquid-active-item"
                                : isLight
                                ? "text-[#6e6e73] hover:text-[#111113]"
                                : "text-[#8e8e93] hover:text-[#f5f5f7]"
                            }`}
                          >
                            {src === "mix555" ? "555mix" : "Online"}
                          </button>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCompareScanned()}
                      disabled={compareLoading}
                      className={`h-11 rounded-full font-semibold text-[13.5px] leading-none transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer relative overflow-hidden active:scale-[0.98] ${
                        compareLoading
                          ? "min-w-[17rem] scan-btn-orbit scan-btn-orbit-both cursor-wait"
                          : isLight
                          ? "px-7 bg-[#111113]/[0.92] text-white hover:bg-[#111113] shadow-sm"
                          : "liquid-active-item px-7 hover:brightness-110"
                      }`}
                    >
                      {compareLoading ? (
                        <span className="scan-btn-inner">
                          <Sparkles className="w-4 h-4 shrink-0 animate-spin opacity-80" />
                          <span className="truncate">
                            {language === "mm" ? "ဒေတာများကို တိုက်စစ်နေသည်..." : "Comparing verified data..."}
                          </span>
                          <span className="font-mono shrink-0 text-[12px] opacity-75">{scanElapsed}s</span>
                        </span>
                      ) : (
                        <>
                          <CheckCheck className="w-4 h-4 shrink-0 opacity-85" />
                          <span>
                            {effectiveCompareTarget === "mix555"
                              ? language === "mm"
                                ? "Local နှင့် 555mix တိုက်စစ်မည်"
                                : "Compare Local vs 555mix"
                              : effectiveCompareTarget === "online"
                              ? language === "mm"
                                ? "Local နှင့် Online တိုက်စစ်မည်"
                                : "Compare Local vs Online"
                              : t("compareVerifiedBtn")}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: ODDS COMPARISON TABLE — Apple Liquid Glass Redesign */}
          {activeTab === "compare" && (() => {
            const allMatches = result?.matches || [];
            const totalCount = allMatches.length;
            const discrepantCount = allMatches.filter((m) => m.hasDiscrepancy).length;
            const matchedCount = allMatches.filter((m) => !m.hasDiscrepancy && m.status !== "UNMATCHED_ONLINE").length;
            const unmatchedCount = allMatches.filter((m) => m.status === "UNMATCHED_ONLINE").length;
            const targetLabel = result?.comparedSource === "mix555" ? "555mix" : "Online Website";
            const targetShort = result?.comparedSource === "mix555" ? "555mix" : "Online";

            const filteredMatches = allMatches.filter((m) => {
              if (comparisonFilter === "discrepancy") return m.hasDiscrepancy;
              if (comparisonFilter === "matched") return !m.hasDiscrepancy && m.status !== "UNMATCHED_ONLINE";
              if (comparisonFilter === "unmatched") return m.status === "UNMATCHED_ONLINE";
              return true;
            });

            const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
            const inkSecondary = isLight ? "text-[#48484a]" : "text-[#c7c7cc]";
            const inkMuted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
            const hairline = isLight ? "border-black/[0.06]" : "border-white/[0.07]";
            const divideLine = isLight ? "divide-black/[0.055]" : "divide-white/[0.065]";
            const tonalPill = isLight
              ? "bg-black/[0.05] text-[#1c1c1e] hover:bg-black/[0.09]"
              : "bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.14]";

            const formatBadgeLabel = (label: string) =>
              result?.comparedSource === "mix555"
                ? label.replace(/Online/g, "555mix")
                : label;

            const renderStatusBadge = (m: MatchComparison) => {
              if (m.status === "UNMATCHED_ONLINE") {
                return (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium leading-[1.35] whitespace-nowrap ${
                      isLight ? "bg-black/[0.045] text-[#57575c]" : "bg-white/[0.07] text-[#a1a1aa]"
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${isLight ? "bg-black/30" : "bg-white/30"}`} aria-hidden="true" />
                    <span>{language === "mm" ? "မတွေ့ပါ" : "Unmatched"}</span>
                  </span>
                );
              }
              if (m.hasDiscrepancy) {
                return (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold leading-[1.35] whitespace-nowrap ${
                      isLight ? "bg-[#ff9f0a]/[0.14] text-[#9a5200]" : "bg-[#ff9f0a]/[0.16] text-[#ffd60a]"
                    }`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-[#ff9f0a] shrink-0" aria-hidden="true" />
                    <span>{language === "mm" ? "ကြေးဟ" : "Discrepant"}</span>
                  </span>
                );
              }
              return (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium leading-[1.35] whitespace-nowrap ${
                    isLight ? "bg-black/[0.045] text-[#1c1c1e]" : "bg-white/[0.07] text-[#e5e5ea]"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${isLight ? "bg-[#10B981]" : "bg-[#10B981]"}`} aria-hidden="true" />
                  <span>{language === "mm" ? "ကြေးတူ" : "Matched"}</span>
                </span>
              );
            };

            const renderWaterBadgeRow = (m: MatchComparison) => {
              const badges = resolveWaterBadges(m, language);
              if (badges.length === 0) return null;
              return (
                <div className="flex flex-wrap items-center gap-1.5 mb-2">
                  {badges.map((badge, bIdx) => {
                    const cls =
                      badge.tone === "flip"
                        ? isLight
                          ? "bg-[#EF4444]/[0.12] text-[#EF4444]"
                          : "bg-[#EF4444]/[0.16] text-[#EF4444]"
                        : badge.tone === "local"
                        ? isLight
                          ? "bg-[#10B981]/[0.12] text-[#10B981]"
                          : "bg-[#10B981]/[0.15] text-[#10B981]"
                        : isLight
                        ? "bg-black/[0.05] text-[#1c1c1e]"
                        : "bg-white/[0.09] text-[#e5e5ea]";
                    return (
                      <span
                        key={bIdx}
                        title={badge.sub ? formatBadgeLabel(badge.sub) : undefined}
                        className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] leading-[1.4] tabular-nums ${cls}`}
                      >
                        <span className="font-sans font-medium">{formatBadgeLabel(badge.label)}</span>
                        <span className="font-mono font-bold">{badge.value}</span>
                      </span>
                    );
                  })}
                </div>
              );
            };

            const renderOutcomeBreakdownBlock = (m: MatchComparison) => {
              const rows = Array.isArray(m.outcomeRows) ? m.outcomeRows : [];
              if (rows.length === 0) return null;
              const fmtSignedPct = (v: number | null | undefined) => {
                if (typeof v !== "number") return "—";
                return `${v > 0 ? "+" : ""}${v}%`;
              };
              const pctColor = (v: number | null | undefined) => {
                if (typeof v !== "number") return inkMuted;
                if (v > 0) return "text-[#10B981]";
                if (v < 0) return "text-[#EF4444]";
                return inkSecondary;
              };
              return (
                <details className="mt-2 group">
                  <summary
                    className={`inline-flex cursor-pointer list-none items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors select-none ${
                      isLight
                        ? "bg-black/[0.045] text-[#3a3a3c] hover:bg-black/[0.08]"
                        : "bg-white/[0.07] text-[#d1d1d6] hover:bg-white/[0.12]"
                    }`}
                  >
                    <span>{language === "mm" ? "ရလဒ် % ကြည့်ရန်" : "Outcome %"}</span>
                    <span className="font-mono text-[10px] opacity-70">{rows.length}</span>
                  </summary>
                  <div
                    className={`mt-1.5 rounded-xl border px-2.5 py-2 space-y-1.5 text-[11px] font-mono tabular-nums ${
                      isLight
                        ? "border-black/[0.07] bg-black/[0.025]"
                        : "border-white/[0.08] bg-white/[0.03]"
                    }`}
                  >
                    {rows.map((row, rIdx) => {
                      const mktLabel = row.market === "body" ? "Body" : "Goal";
                      const sideTag =
                        row.perspective === "away"
                          ? language === "mm" ? "အဝေး" : "A"
                          : row.perspective === "home"
                          ? language === "mm" ? "အိမ်" : "H"
                          : "G↑";
                      return (
                        <div
                          key={`${row.market}-${rIdx}`}
                          className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 leading-[1.45]"
                        >
                          <span className={`font-sans font-semibold ${inkSecondary}`}>
                            {mktLabel} ({sideTag}) · {row.label}
                          </span>
                          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            <span className={inkMuted}>L:</span>
                            <span className={`font-semibold ${pctColor(row.localPct)}`}>
                              {fmtSignedPct(row.localPct)}
                            </span>
                            <span className="opacity-35">|</span>
                            <span className={inkMuted}>{targetShort}:</span>
                            <span className={`font-semibold ${pctColor(row.onlinePct)}`}>
                              {fmtSignedPct(row.onlinePct)}
                            </span>
                            {typeof row.diffPct === "number" && row.diffPct > 0 && (
                              <span
                                className={`ml-0.5 font-bold ${
                                  row.diffPct >= 15
                                    ? isLight
                                      ? "text-[#9a5200]"
                                      : "text-[#ffd60a]"
                                    : inkMuted
                                }`}
                              >
                                ({row.diffPct}%)
                              </span>
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </details>
              );
            };

            const renderFairOddsBlock = (m: MatchComparison) => {
              const localBody = impliedFromWaterPair(m.local?.handicap, m.local?.awayOdds);
              const onlineBody = impliedFromWaterPair(m.online?.handicap, m.online?.awayOdds);
              const localOU = impliedFromOverUnder(m.local?.overOdds, m.local?.underOdds);
              const onlineOU = impliedFromOverUnder(m.online?.overOdds, m.online?.underOdds);
              if (!localBody && !onlineBody && !localOU && !onlineOU) return null;
              return (
                <div className={`mt-2 space-y-0.5 font-mono text-[11px] tabular-nums leading-[1.6] ${inkMuted}`}>
                  {(localBody || localOU) && (
                    <div>
                      <span className="font-sans font-medium opacity-80">Local:</span>{" "}
                      {localBody ? `${formatPct(localBody.homeFairPct)}–${formatPct(localBody.awayFairPct)}%` : ""}
                      {localBody && localOU ? " · " : ""}
                      {localOU ? `O/U ${formatPct(localOU.homeFairPct)}–${formatPct(localOU.awayFairPct)}%` : ""}
                    </div>
                  )}
                  {(onlineBody || onlineOU) && (
                    <div>
                      <span className="font-sans font-medium opacity-80">{targetShort}:</span>{" "}
                      {onlineBody ? `${formatPct(onlineBody.homeFairPct)}–${formatPct(onlineBody.awayFairPct)}%` : ""}
                      {onlineBody && onlineOU ? " · " : ""}
                      {onlineOU ? `O/U ${formatPct(onlineOU.homeFairPct)}–${formatPct(onlineOU.awayFairPct)}%` : ""}
                    </div>
                  )}
                </div>
              );
            };

            const renderOddsSideCell = (odds: OddsDetail | undefined, isTarget: boolean) => {
              const bodyMain = odds?.handicap || "-";
              const homeWater = isTarget ? odds?.homeOdds || "-" : odds?.homeOdds || odds?.handicap || "-";
              const awayWater = odds?.awayOdds || "-";
              const hasGoal = Boolean(odds?.goalLine || odds?.goalDown || odds?.overOdds || odds?.underOdds);

              return (
                <div className="space-y-1.5 font-mono tabular-nums">
                  <div className="flex items-baseline gap-2 leading-[1.4]">
                    <span className={`font-sans text-[11px] font-medium uppercase tracking-wide ${inkMuted}`}>
                      Body
                    </span>
                    <span className={`text-[13.5px] font-bold ${inkPrimary}`}>
                      {bodyMain}
                    </span>
                  </div>
                  <div className={`text-[12px] leading-[1.6] font-sans ${inkSecondary}`}>
                    <span>{language === "mm" ? "အိမ်" : "H"} </span>
                    <span className="font-mono font-semibold">{homeWater}</span>
                    <span className={`mx-1.5 opacity-40`}>/</span>
                    <span>{language === "mm" ? "ဧည့်" : "A"} </span>
                    <span className="font-mono font-semibold">{awayWater}</span>
                  </div>
                  {hasGoal && (
                    <div className={`text-[11.5px] leading-[1.55] font-mono ${inkMuted}`}>
                      {!isTarget ? (
                        <>
                          <span>G ↑ </span>
                          <span className={`font-semibold ${inkSecondary}`}>{odds?.goalLine || "-"}</span>
                          <span className="mx-1.5 opacity-40">/</span>
                          <span>↓ </span>
                          <span className={`font-semibold ${inkSecondary}`}>{odds?.goalDown || "-"}</span>
                        </>
                      ) : (
                        <>
                          <span>G </span>
                          <span className={`font-semibold ${inkSecondary}`}>{odds?.goalLine || "-"}</span>
                          {(odds?.overOdds || odds?.underOdds) && (
                            <span className="ml-1 opacity-85">
                              (↑{odds?.overOdds || "-"} / ↓{odds?.underOdds || "-"})
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            };

            return (
              <div className="space-y-4 sm:space-y-5 animate-fadeIn">
                {/* Header & Calm Liquid Glass Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className={`text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.45] ${inkPrimary}`}>
                      {t("compare")}
                    </h2>
                    <p className={`mt-0.5 text-[12.5px] sm:text-[13px] leading-[1.6] ${inkMuted}`}>
                      {language === "mm"
                        ? result?.comparedSource === "mix555"
                          ? "Local Baseline နှင့် 555mix ကြေး နှိုင်းယှဉ်ဇယား"
                          : "Local Baseline နှင့် Online Website ကြေး နှိုင်းယှဉ်ဇယား"
                        : result?.comparedSource === "mix555"
                        ? "Local Baseline vs 555mix odds comparison"
                        : "Local Baseline vs Online Website odds comparison"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {result && (
                      <>
                        <button
                          type="button"
                          onClick={handleExportCompareCsv}
                          className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition active:scale-[0.98] ${tonalPill}`}
                        >
                          <Download className="h-3.5 w-3.5 opacity-80 shrink-0" />
                          <span>{language === "mm" ? "CSV ထုတ်" : "CSV"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleCopyComparisonSummary}
                          className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition active:scale-[0.98] ${tonalPill}`}
                        >
                          {copiedSummary ? (
                            <Check className="h-3.5 w-3.5 text-[#10B981] shrink-0" />
                          ) : (
                            <Copy className="h-3.5 w-3.5 opacity-80 shrink-0" />
                          )}
                          <span>
                            {copiedSummary
                              ? language === "mm" ? "ကူးပြီးပါပြီ" : "Copied"
                              : language === "mm" ? "Copy ကူးရန်" : "Copy"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResult(null);
                            safeRemoveLocalStorage("odds_compare_result");
                            const pending = appDataTimersRef.current.history;
                            if (pending) {
                              window.clearTimeout(pending);
                              delete appDataTimersRef.current.history;
                            }
                            void pushAppDataSlot("history", false);
                          }}
                          className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition active:scale-[0.98] ${
                            isLight
                              ? "bg-[#EF4444]/[0.08] text-[#EF4444] hover:bg-[#EF4444]/[0.14]"
                              : "bg-[#EF4444]/[0.12] text-[#EF4444] hover:bg-[#EF4444]/[0.18]"
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5 shrink-0" />
                          <span>{language === "mm" ? "ဖျက်မည်" : "Clear"}</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveTab("scan")}
                      className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition active:scale-[0.98] ${tonalPill}`}
                    >
                      <ChevronLeft className="h-3.5 w-3.5 opacity-80 shrink-0" />
                      <span>{t("backToScan")}</span>
                    </button>
                  </div>
                </div>

                {/* Empty State */}
                {!result ? (
                  <div className="liquid-glass-card rounded-2xl px-6 py-16 sm:py-20 text-center">
                    <div
                      className={`mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-full ${
                        isLight ? "bg-black/[0.05] text-[#57575c]" : "bg-white/[0.08] text-[#a1a1aa]"
                      }`}
                    >
                      <Scale className="h-5 w-5" strokeWidth={2} />
                    </div>
                    <p className={`text-[15px] font-semibold leading-[1.5] ${inkPrimary}`}>
                      {language === "mm" ? "တိုက်စစ်ရလဒ် မရှိသေးပါ" : "No comparison results yet"}
                    </p>
                    <p className={`mt-1.5 mx-auto max-w-sm text-[12.5px] leading-[1.65] ${inkMuted}`}>
                      {language === "mm"
                        ? "Local နှင့် 555mix ဒေတာများကို တိုက်စစ်ပြီးပါက ဤနေရာတွင် အသေးစိတ် ဖော်ပြပေးပါမည်။"
                        : "Run a comparison between Local and 555mix or Online to inspect odds differences here."}
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab("scan")}
                      className={`mt-5 inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold transition active:scale-[0.98] ${
                        isLight
                          ? "bg-[#111113] text-white hover:bg-black"
                          : "bg-white/[0.14] text-[#f5f5f7] ring-1 ring-white/[0.18] hover:bg-white/[0.2]"
                      }`}
                    >
                      <span>{t("backToScan")}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* 4-Tile Liquid Glass KPI Strip */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                      <button
                        type="button"
                        onClick={() => setComparisonFilter("all")}
                        className={`liquid-glass-card rounded-2xl p-3.5 text-left transition-all duration-150 hover:scale-[1.01] active:scale-[0.98] flex flex-col justify-between min-h-[82px] ${
                          comparisonFilter === "all"
                            ? isLight
                              ? "ring-[1.5px] ring-black/20"
                              : "ring-[1.5px] ring-white/25"
                            : ""
                        }`}
                      >
                        <span className={`text-[12px] font-medium leading-[1.45] ${inkMuted}`}>
                          {language === "mm" ? "စုစုပေါင်း" : "Total"}
                        </span>
                        <span className={`mt-2 font-mono text-2xl font-bold tabular-nums leading-none ${inkPrimary}`}>
                          {totalCount}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setComparisonFilter("discrepancy")}
                        className={`liquid-glass-card rounded-2xl p-3.5 text-left transition-all duration-150 hover:scale-[1.01] active:scale-[0.98] flex flex-col justify-between min-h-[82px] ${
                          comparisonFilter === "discrepancy"
                            ? isLight
                              ? "ring-[1.5px] ring-[#ff9f0a]/50"
                              : "ring-[1.5px] ring-[#ff9f0a]/50"
                            : ""
                        }`}
                      >
                        <span className={`inline-flex items-center gap-1.5 text-[12px] font-medium leading-[1.45] ${inkMuted}`}>
                          <span className="h-1.5 w-1.5 rounded-full bg-[#ff9f0a] shrink-0" aria-hidden="true" />
                          <span>{language === "mm" ? "ကြေးဟ" : "Discrepant"}</span>
                        </span>
                        <span
                          className={`mt-2 font-mono text-2xl font-bold tabular-nums leading-none ${
                            discrepantCount > 0 ? "text-warn" : inkPrimary
                          }`}
                        >
                          {discrepantCount}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setComparisonFilter("matched")}
                        className={`liquid-glass-card rounded-2xl p-3.5 text-left transition-all duration-150 hover:scale-[1.01] active:scale-[0.98] flex flex-col justify-between min-h-[82px] ${
                          comparisonFilter === "matched"
                            ? isLight
                              ? "ring-[1.5px] ring-black/20"
                              : "ring-[1.5px] ring-white/25"
                            : ""
                        }`}
                      >
                        <span className={`inline-flex items-center gap-1.5 text-[12px] font-medium leading-[1.45] ${inkMuted}`}>
                          <span
                            className={`h-1.5 w-1.5 rounded-full shrink-0 ${isLight ? "bg-[#10B981]" : "bg-[#10B981]"}`}
                            aria-hidden="true"
                          />
                          <span>{language === "mm" ? "ကြေးတူ" : "Matched"}</span>
                        </span>
                        <span className={`mt-2 font-mono text-2xl font-bold tabular-nums leading-none ${inkPrimary}`}>
                          {matchedCount}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setComparisonFilter("unmatched")}
                        className={`liquid-glass-card rounded-2xl p-3.5 text-left transition-all duration-150 hover:scale-[1.01] active:scale-[0.98] flex flex-col justify-between min-h-[82px] ${
                          comparisonFilter === "unmatched"
                            ? isLight
                              ? "ring-[1.5px] ring-black/20"
                              : "ring-[1.5px] ring-white/25"
                            : ""
                        }`}
                      >
                        <span className={`inline-flex items-center gap-1.5 text-[12px] font-medium leading-[1.45] ${inkMuted}`}>
                          <span
                            className={`h-1.5 w-1.5 rounded-full shrink-0 ${isLight ? "bg-black/25" : "bg-white/25"}`}
                            aria-hidden="true"
                          />
                          <span>{language === "mm" ? "မတွေ့ပါ" : "Unmatched"}</span>
                        </span>
                        <span className={`mt-2 font-mono text-2xl font-bold tabular-nums leading-none ${inkPrimary}`}>
                          {unmatchedCount}
                        </span>
                      </button>
                    </div>

                    {/* Clean Frosted Summary Card — no nested boxes */}
                    {result.summary && (
                      <div className="liquid-glass-card rounded-2xl px-4 py-3.5 sm:px-5 sm:py-4">
                        <div className={`flex items-center gap-2 text-[12px] font-semibold tracking-wide mb-1.5 ${inkMuted}`}>
                          <TrendingUp className="h-3.5 w-3.5 opacity-80 shrink-0" />
                          <span>{language === "mm" ? "ခြုံငုံသုံးသပ်ချက်" : "Summary"}</span>
                        </div>
                        <p className={`text-[13px] sm:text-[13.5px] leading-[1.75] whitespace-pre-line break-words ${inkPrimary}`}>
                          {result.summary}
                        </p>
                      </div>
                    )}

                    {/* Segmented Liquid Glass Filter Bar + Source Caption */}
                    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2 sm:gap-2.5">
                      <div
                        className={`grid grid-cols-4 w-full sm:inline-flex sm:w-auto items-center gap-1 rounded-2xl sm:rounded-full p-1 ${
                          isLight ? "bg-black/[0.05]" : "bg-white/[0.07]"
                        }`}
                      >
                        {([
                          ["all", language === "mm" ? "အားလုံး" : "All", totalCount],
                          ["discrepancy", language === "mm" ? "ကြေးဟ" : "Discrepant", discrepantCount],
                          ["matched", language === "mm" ? "ကြေးတူ" : "Matched", matchedCount],
                          ["unmatched", language === "mm" ? "မတွေ့ပါ" : "Unmatched", unmatchedCount],
                        ] as const).map(([key, label, count]) => {
                          const active = comparisonFilter === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setComparisonFilter(key)}
                              className={`min-w-0 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-xl sm:rounded-full py-1.5 px-1 sm:py-0 sm:px-3.5 min-h-[44px] sm:min-h-0 sm:h-9 text-[11.5px] sm:text-[12px] font-semibold leading-[1.3] sm:leading-[1.45] transition ${
                                active
                                  ? isLight
                                    ? "bg-white text-[#111113] shadow-[0_1px_3px_rgba(0,0,0,0.1)]"
                                    : "bg-white/[0.16] text-white shadow-[0_1px_4px_rgba(0,0,0,0.3)]"
                                  : isLight
                                  ? "text-[#57575c] hover:text-[#111113]"
                                  : "text-[#a1a1aa] hover:text-white"
                              }`}
                            >
                              <span className="truncate max-w-full">{label}</span>
                              <span className="font-mono text-[10.5px] sm:text-[11px] leading-none tabular-nums opacity-65">
                                {count}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <span className={`px-1 text-[11.5px] font-medium tabular-nums ${inkMuted}`}>
                        Local vs {targetLabel}
                      </span>
                    </div>

                    {/* Desktop & Tablet Landscape Table (md and up) */}
                    <div className="hidden md:block liquid-glass-card rounded-2xl overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[820px] table-fixed text-left border-collapse">
                          <colgroup>
                            <col className="w-[9%]" />
                            <col className="w-[22%]" />
                            <col className="w-[18%]" />
                            <col className="w-[18%]" />
                            <col className="w-[12%]" />
                            <col className="w-[21%]" />
                          </colgroup>
                          <thead>
                            <tr className={`border-b ${hairline} ${isLight ? "bg-black/[0.025]" : "bg-white/[0.03]"}`}>
                              <th className={`py-3 px-4 text-[11.5px] font-semibold uppercase tracking-[0.04em] leading-[1.4] ${inkMuted}`}>
                                {language === "mm" ? "အချိန်" : "Time"}
                              </th>
                              <th className={`py-3 px-4 text-[11.5px] font-semibold uppercase tracking-[0.04em] leading-[1.4] ${inkMuted}`}>
                                {language === "mm" ? "ပွဲစဉ်" : "Match"}
                              </th>
                              <th className={`py-3 px-4 text-[11.5px] font-semibold uppercase tracking-[0.04em] leading-[1.4] ${inkPrimary}`}>
                                Local
                              </th>
                              <th className={`py-3 px-4 text-[11.5px] font-semibold uppercase tracking-[0.04em] leading-[1.4] ${inkPrimary}`}>
                                {targetLabel}
                              </th>
                              <th className={`py-3 px-4 text-[11.5px] font-semibold uppercase tracking-[0.04em] leading-[1.4] ${inkMuted}`}>
                                {language === "mm" ? "အခြေအနေ" : "Status"}
                              </th>
                              <th className={`py-3 px-4 text-[11.5px] font-semibold uppercase tracking-[0.04em] leading-[1.4] ${inkMuted}`}>
                                {language === "mm" ? "သုံးသပ်ချက်" : "Analysis"}
                              </th>
                            </tr>
                          </thead>
                          <tbody className={`divide-y ${divideLine}`}>
                            {filteredMatches.length === 0 ? (
                              <tr>
                                <td colSpan={6} className={`py-14 px-4 text-center text-[13px] leading-[1.6] ${inkMuted}`}>
                                  {language === "mm"
                                    ? "ဤ filter နှင့် ကိုက်ညီသော ပွဲစဉ် မရှိပါ"
                                    : "No matches in this filter"}
                                </td>
                              </tr>
                            ) : (
                              filteredMatches.map((m, idx) => (
                                <tr
                                  key={m.id || idx}
                                  className={`align-top transition-colors ${
                                    m.hasDiscrepancy
                                      ? isLight
                                        ? "bg-[#ff9f0a]/[0.04] hover:bg-[#ff9f0a]/[0.075]"
                                        : "bg-[#ff9f0a]/[0.045] hover:bg-[#ff9f0a]/[0.08]"
                                      : isLight
                                      ? "hover:bg-black/[0.02]"
                                      : "hover:bg-white/[0.03]"
                                  }`}
                                >
                                  <td className={`py-4 px-4 font-mono text-[12px] tabular-nums leading-[1.6] ${inkMuted}`}>
                                    {m.time || "—"}
                                  </td>
                                  <td className="py-4 px-4">
                                    <div className={`text-[13.5px] font-semibold leading-[1.55] break-words ${inkPrimary}`}>
                                      {m.homeTeam}
                                    </div>
                                    <div className={`mt-0.5 text-[13.5px] font-semibold leading-[1.55] break-words ${inkPrimary}`}>
                                      {m.awayTeam}
                                    </div>
                                  </td>
                                  <td className="py-4 px-4">
                                    {renderOddsSideCell(m.local, false)}
                                  </td>
                                  <td className="py-4 px-4">
                                    {renderOddsSideCell(m.online, true)}
                                  </td>
                                  <td className="py-4 px-4">
                                    {renderStatusBadge(m)}
                                  </td>
                                  <td className="py-4 px-4">
                                    {renderWaterBadgeRow(m)}
                                    <p className={`text-[12.5px] leading-[1.65] break-words ${inkSecondary}`}>
                                      {m.discrepancyNote || "—"}
                                    </p>
                                    {renderOutcomeBreakdownBlock(m)}
                                    {renderFairOddsBlock(m)}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Phone & Compact Tablet Cards (below md) */}
                    <div className="md:hidden space-y-3">
                      {filteredMatches.length === 0 ? (
                        <div className={`liquid-glass-card rounded-2xl px-4 py-12 text-center text-[13px] leading-[1.6] ${inkMuted}`}>
                          {language === "mm"
                            ? "ဤ filter နှင့် ကိုက်ညီသော ပွဲစဉ် မရှိပါ"
                            : "No matches in this filter"}
                        </div>
                      ) : (
                        filteredMatches.map((m, idx) => (
                          <div
                            key={m.id || idx}
                            className={`liquid-glass-card rounded-2xl p-4 space-y-3 ${
                              m.hasDiscrepancy
                                ? isLight
                                  ? "bg-[#ff9f0a]/[0.035]"
                                  : "bg-[#ff9f0a]/[0.04]"
                                : ""
                            }`}
                          >
                            {/* Top Row: Time + Status */}
                            <div className="flex items-center justify-between gap-2">
                              <span className={`font-mono text-[12px] tabular-nums ${inkMuted}`}>
                                {m.time || "—"}
                              </span>
                              {renderStatusBadge(m)}
                            </div>

                            {/* Matchup — generous vertical rhythm for Myanmar text */}
                            <div className="space-y-0.5">
                              <div className={`text-[14.5px] font-bold leading-[1.55] break-words ${inkPrimary}`}>
                                {m.homeTeam}
                              </div>
                              <div className={`text-[14.5px] font-bold leading-[1.55] break-words ${inkPrimary}`}>
                                {m.awayTeam}
                              </div>
                            </div>

                            {/* Side-by-side Odds Wells — clean tonal frosted surfaces */}
                            <div className="grid grid-cols-2 gap-2.5">
                              <div
                                className={`rounded-xl p-3 ${
                                  isLight ? "bg-black/[0.03]" : "bg-white/[0.045]"
                                }`}
                              >
                                <div className={`mb-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] ${inkMuted}`}>
                                  Local
                                </div>
                                {renderOddsSideCell(m.local, false)}
                              </div>

                              <div
                                className={`rounded-xl p-3 ${
                                  isLight ? "bg-black/[0.03]" : "bg-white/[0.045]"
                                }`}
                              >
                                <div className={`mb-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] ${inkMuted}`}>
                                  {targetShort}
                                </div>
                                {renderOddsSideCell(m.online, true)}
                              </div>
                            </div>

                            {/* Analysis Footer */}
                            <div className={`pt-2.5 border-t ${hairline}`}>
                              {renderWaterBadgeRow(m)}
                              <p className={`text-[12.5px] leading-[1.65] break-words ${inkSecondary}`}>
                                {m.discrepancyNote || "—"}
                              </p>
                              {renderOutcomeBreakdownBlock(m)}
                              {renderFairOddsBlock(m)}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* TAB 4: SAVED HISTORY — Apple Liquid Glass Redesign */}
          {activeTab === "history" && (() => {
            const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
            const inkSecondary = isLight ? "text-[#48484a]" : "text-[#c7c7cc]";
            const inkMuted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
            const hairline = isLight ? "border-black/[0.06]" : "border-white/[0.07]";
            const tonalPill = isLight
              ? "bg-black/[0.05] text-[#1c1c1e] hover:bg-black/[0.09]"
              : "bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.14]";

            return (
              <div className="space-y-5 animate-fadeIn max-w-5xl mx-auto">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <h2 className={`text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.45] ${inkPrimary}`}>
                      {t("history")}
                    </h2>
                    <p className={`text-[13px] leading-[1.6] ${inkMuted}`}>
                      {language === "mm"
                        ? "ယခင်က သိမ်းဆည်းခဲ့သော မှတ်တမ်းဇယားများ"
                        : "Previously saved comparison records"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={historyImportRef}
                      type="file"
                      accept="application/json,.json"
                      onChange={handleImportHistoryBackup}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={handleExportHistoryBackup}
                      className={`inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium leading-[1.45] whitespace-nowrap transition-colors duration-150 ${tonalPill}`}
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span>{language === "mm" ? "Backup ထုတ်" : "Export"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => historyImportRef.current?.click()}
                      className={`inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium leading-[1.45] whitespace-nowrap transition-colors duration-150 ${tonalPill}`}
                    >
                      <Upload className="w-3.5 h-3.5 shrink-0" />
                      <span>{language === "mm" ? "Backup တင်" : "Import"}</span>
                    </button>
                    {history.length > 0 && (
                      <button
                        type="button"
                        onClick={clearHistory}
                        className={`inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium leading-[1.45] whitespace-nowrap transition-colors duration-150 ${
                          isLight
                            ? "bg-[#EF4444]/[0.09] text-[#EF4444] hover:bg-[#EF4444]/[0.16]"
                            : "bg-[#EF4444]/[0.14] text-[#EF4444] hover:bg-[#EF4444]/[0.22]"
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{t("clearHistory")}</span>
                      </button>
                    )}
                  </div>
                </div>

                {historySearchText && (
                  <div className="liquid-glass-card rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3">
                    <span className={`min-w-0 truncate text-[13px] leading-[1.55] ${inkSecondary}`}>
                      {language === "mm"
                        ? `"${historyQuery}" နှင့် ကိုက်ညီသော မှတ်တမ်းများ`
                        : `Records matching "${historyQuery}"`}
                      <span className={`ml-2 font-mono text-[12px] tabular-nums ${inkMuted}`}>
                        {visibleHistory.length}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setHistoryQuery("")}
                      className={`inline-flex h-8 shrink-0 items-center justify-center rounded-full px-3 text-[12px] font-medium leading-[1.4] transition-colors ${tonalPill}`}
                    >
                      {language === "mm" ? "ရှင်းမည်" : "Clear"}
                    </button>
                  </div>
                )}

                {visibleHistory.length === 0 ? (
                  <div className="liquid-glass-card rounded-2xl px-6 py-16 text-center space-y-3">
                    <div
                      className={`mx-auto flex h-12 w-12 items-center justify-center rounded-full ${
                        isLight ? "bg-black/[0.045] text-[#6e6e73]" : "bg-white/[0.07] text-[#8e8e93]"
                      }`}
                    >
                      <History className="w-5 h-5" />
                    </div>
                    <p className={`text-[14.5px] font-semibold leading-[1.55] ${inkPrimary}`}>
                      {history.length === 0
                        ? t("noHistory")
                        : language === "mm"
                        ? `"${historyQuery}" နှင့် ကိုက်ညီသော မှတ်တမ်း မတွေ့ပါ`
                        : `No saved records match "${historyQuery}".`}
                    </p>
                    <p className={`mx-auto max-w-sm text-[13px] leading-[1.65] ${inkMuted}`}>
                      {history.length === 0
                        ? language === "mm"
                          ? "ကြေးတိုက်စစ်မှု ပြုလုပ်ပြီးတိုင်း ဤနေရာတွင် အလိုအလျောက် သိမ်းဆည်းပေးပါမည်။"
                          : "Completed odds comparisons will be saved here automatically."
                        : language === "mm"
                        ? "အခြားစာလုံးဖြင့် ပြန်လည်ရှာဖွေကြည့်ပါ။"
                        : "Try clearing or changing your search keyword."}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {visibleHistory.map((h) => {
                      const discrepantInRecord = (h.result?.matches || []).filter(
                        (m: MatchComparison) => m.hasDiscrepancy
                      ).length;
                      return (
                        <article
                          key={h.id}
                          className="liquid-glass-card rounded-2xl p-4 sm:p-5 space-y-3 transition-transform duration-150 hover:scale-[1.004]"
                        >
                          <div className={`flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b ${hairline}`}>
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                              <span className={`font-mono text-[13.5px] font-semibold tabular-nums ${inkPrimary}`}>
                                {h.date}
                              </span>
                              <span aria-hidden="true" className={inkMuted}>·</span>
                              <span className={`text-[12.5px] tabular-nums leading-[1.5] ${inkSecondary}`}>
                                {h.count} {language === "mm" ? "ပွဲ" : h.count === 1 ? "match" : "matches"}
                              </span>
                              {discrepantInRecord > 0 && (
                                <>
                                  <span aria-hidden="true" className={inkMuted}>·</span>
                                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium tabular-nums text-warn leading-[1.5]">
                                    <span className="h-1.5 w-1.5 rounded-full bg-[#ff9f0a] shrink-0" aria-hidden="true" />
                                    {discrepantInRecord} {language === "mm" ? "ကြေးဟ" : "discrepant"}
                                  </span>
                                </>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setResult(h.result);
                                safeSetLocalStorage("odds_compare_result", JSON.stringify(h.result));
                                setLocalScanned(h.localScanned || []);
                                setOnlineScanned(h.onlineScanned || []);
                                safeSetLocalStorage("odds_local_scanned", JSON.stringify(h.localScanned || []));
                                safeSetLocalStorage("odds_online_scanned", JSON.stringify(h.onlineScanned || []));
                                setActiveTab("compare");
                              }}
                              className={`inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-full px-3.5 text-[12.5px] font-semibold leading-[1.45] whitespace-nowrap transition-colors duration-150 ${tonalPill}`}
                            >
                              <span>{t("viewTable")}</span>
                              <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" />
                            </button>
                          </div>
                          <p className={`text-[13.5px] leading-[1.7] ${inkSecondary}`}>{h.summary}</p>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* TAB 5: TEAM NAMES — Apple Liquid Glass Redesign */}
          {activeTab === "teamNames" && (() => {
            const inkPrimary = isLight ? "text-[#111113]" : "text-[#f5f5f7]";
            const inkSecondary = isLight ? "text-[#48484a]" : "text-[#c7c7cc]";
            const inkMuted = isLight ? "text-[#6e6e73]" : "text-[#8e8e93]";
            const hairline = isLight ? "border-black/[0.06]" : "border-white/[0.07]";
            const divideLine = isLight ? "divide-black/[0.055]" : "divide-white/[0.065]";
            const tonalPill = isLight
              ? "bg-black/[0.05] text-[#1c1c1e] hover:bg-black/[0.09]"
              : "bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.14]";
            const primaryPill = isLight
              ? "bg-[#111113] text-white hover:bg-[#2c2c2e]"
              : "bg-[#f5f5f7] text-[#111113] hover:bg-white";
            const inputSurface = isLight
              ? "bg-black/[0.03] border-black/[0.08] text-[#111113] placeholder:text-[#8e8e93] focus:ring-black/[0.12]"
              : "bg-white/[0.06] border-white/[0.1] text-[#f5f5f7] placeholder:text-[#6e6e73] focus:ring-white/[0.18]";
            const rowHover = isLight ? "hover:bg-black/[0.035]" : "hover:bg-white/[0.05]";

            return (
              <div className="space-y-4 sm:space-y-5 animate-fadeIn max-w-5xl mx-auto">
                <div className="min-w-0 space-y-0.5">
                  <h2 className={`text-lg sm:text-xl font-bold tracking-[-0.015em] leading-[1.45] ${inkPrimary}`}>
                    {language === "mm" ? "အသင်းနာမည်များ" : "Team Names"}
                  </h2>
                  <p className={`text-[13px] leading-[1.6] ${inkMuted}`}>
                    {language === "mm"
                      ? "Local စာရင်းနှင့် 555mix API အသင်းနာမည်များ စီမံရန်"
                      : "Manage Local registry and auto-collected 555mix API team names"}
                  </p>
                </div>

                {/* Liquid Glass Segmented Source Switch + Primary Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
                  <div
                    className={`flex w-full sm:w-auto items-center gap-1 rounded-full p-1 ${
                      isLight ? "bg-black/[0.045]" : "bg-white/[0.06]"
                    }`}
                    role="tablist"
                    aria-label={language === "mm" ? "အသင်းနာမည် ရင်းမြစ်" : "Team names source"}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={teamNamesSubTab === "local"}
                      onClick={() => startTransition(() => setTeamNamesSubTab("local"))}
                      className={`min-w-0 flex-1 sm:flex-none inline-flex h-10 sm:h-9 items-center justify-center gap-1.5 sm:gap-2 rounded-full px-3 sm:px-4 text-[12px] sm:text-[12.5px] font-semibold leading-[1.45] whitespace-nowrap transition-all duration-150 ${
                        teamNamesSubTab === "local"
                          ? "liquid-active-item"
                          : `${inkSecondary} hover:opacity-100 opacity-80`
                      }`}
                    >
                      <span className="sm:hidden">Local</span>
                      <span className="hidden sm:inline">{language === "mm" ? "Local (Scan / OCR)" : "Local (Scan / OCR)"}</span>
                      <span className="font-mono text-[11.5px] tabular-nums opacity-70">{leagueTeams.length}</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={teamNamesSubTab === "mix555"}
                      onClick={() => {
                        startTransition(() => setTeamNamesSubTab("mix555"));
                        if (mix555CloudCatalog.length === 0 && !mix555CatalogLoading) {
                          void fetchMix555Catalog(false);
                        }
                      }}
                      className={`min-w-0 flex-1 sm:flex-none inline-flex h-10 sm:h-9 items-center justify-center gap-1.5 sm:gap-2 rounded-full px-3 sm:px-4 text-[12px] sm:text-[12.5px] font-semibold leading-[1.45] whitespace-nowrap transition-all duration-150 ${
                        teamNamesSubTab === "mix555"
                          ? "liquid-active-item"
                          : `${inkSecondary} hover:opacity-100 opacity-80`
                      }`}
                    >
                      <span>555mix API</span>
                      <span className="font-mono text-[11.5px] tabular-nums opacity-70">{mix555CatalogLeagues.length}</span>
                      {mix555NewToday.newTeams > 0 && (
                        <span className="font-mono text-[11px] tabular-nums opacity-75">
                          +{mix555NewToday.newTeams}
                        </span>
                      )}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openAddTeamModal()}
                      className={`inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold leading-[1.45] whitespace-nowrap transition-opacity duration-150 ${primaryPill}`}
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>{language === "mm" ? "အသင်းထည့်ရန်" : "Add team"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void syncTeamNames(true)}
                      disabled={registryLoading}
                      className={`inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium leading-[1.45] whitespace-nowrap transition-colors duration-150 disabled:cursor-wait disabled:opacity-60 ${tonalPill}`}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${registryLoading ? "animate-spin" : ""}`} />
                      <span>
                        {registryLoading
                          ? language === "mm"
                            ? "Sync လုပ်နေသည်…"
                            : "Syncing…"
                          : language === "mm"
                          ? "ယခု Sync"
                          : "Sync now"}
                      </span>
                    </button>
                  </div>
                </div>

                {teamNamesSubTab === "mix555" ? (
                  <Mix555TeamsPanel
                    leagues={mix555CatalogLeagues}
                    source={mix555CatalogSource}
                    updatedAt={mix555CatalogUpdatedAt || mix555UpdatedAt || 0}
                    loading={mix555CatalogLoading}
                    error={mix555CatalogError}
                    customAliases={mix555CustomAliases}
                    liveMatches={liveDay?.matches}
                    liveLeagues={liveDay?.leagues}
                    isLight={isLight}
                    language={language}
                    viewMode={teamViewMode}
                    onChangeViewMode={changeTeamView}
                    sortMode={teamSortMode}
                    onChangeSortMode={changeTeamSort}
                    onRefresh={() => void fetchMix555Catalog(true)}
                    onAddAlias={addMix555CustomAlias}
                    onRemoveAlias={removeMix555CustomAlias}
                    findLeagueBadgeFile={findLeagueBadgeFile}
                  />
                ) : (
                  <>
                {mix555CatalogLeagues.length > 0 && (
                  <section className="liquid-glass-card rounded-2xl p-4 sm:p-5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className={`text-[14.5px] font-semibold leading-[1.5] ${inkPrimary}`}>
                        {language === "mm" ? "555mix ↔ Local အသင်းနာမည် တိုက်စစ်ချက်" : "555mix ↔ Local team name sync"}
                      </h3>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold tabular-nums ${isLight ? "bg-black/[0.05] text-[#3a3a3c]" : "bg-white/[0.08] text-[#d1d1d6]"}`}>
                        {leagueTeams.length} {language === "mm" ? "လိဂ်" : "leagues"} ·{" "}
                        {leagueTeams.reduce((sum, g) => sum + g.teams.length, 0)} {language === "mm" ? "အသင်း" : "teams"}
                      </span>
                    </div>
                    <p className={`text-[12px] leading-[1.6] ${inkMuted}`}>
                      {language === "mm"
                        ? `555mix catalog (${mix555CatalogLeagues.length} လိဂ်) မှ နာမည်များကို Local registry ထဲ အလိုအလျောက် ဖြည့်ထားသည် — လိဂ်အသစ် ${mix555SyncStats.addedLeagues}၊ အသင်းအသစ် ${mix555SyncStats.addedTeams}၊ alias ${mix555SyncStats.addedAliases} ခု ထပ်ဖြည့်ပြီး။`
                        : `555mix catalog (${mix555CatalogLeagues.length} leagues) names are folded into Local automatically — added ${mix555SyncStats.addedLeagues} league(s), ${mix555SyncStats.addedTeams} team(s), ${mix555SyncStats.addedAliases} alias(es).`}
                    </p>
                    {(mix555SyncStats.addedTeamNames.length > 0 || mix555SyncStats.addedAliasNames.length > 0) && (
                      <details className={`rounded-xl px-3 py-2 text-[11.5px] ${isLight ? "bg-black/[0.03]" : "bg-white/[0.04]"}`}>
                        <summary className={`cursor-pointer font-semibold ${inkSecondary}`}>
                          {language === "mm" ? "ထပ်ဖြည့်ထားသော နာမည်များ" : "Names added from 555mix"}
                        </summary>
                        <div className="mt-2 space-y-1">
                          {mix555SyncStats.addedTeamNames.slice(0, 12).map((item) => (
                            <div key={`${item.league}::${item.name}`} className={inkMuted}>
                              <span className={inkSecondary}>{item.league}</span> — {item.name}
                            </div>
                          ))}
                          {mix555SyncStats.addedTeamNames.length > 12 && (
                            <div className={inkMuted}>+{mix555SyncStats.addedTeamNames.length - 12} …</div>
                          )}
                        </div>
                      </details>
                    )}
                  </section>
                )}
                <section className="liquid-glass-card rounded-2xl p-4 sm:p-5 space-y-4">
                  <div className="space-y-0.5">
                    <h3 className={`text-[14.5px] font-semibold leading-[1.5] ${inkPrimary}`}>
                      {language === "mm" ? "AI ဖြင့် အသင်းစာရင်း ပြုစုရန်" : "Build a team list with AI"}
                    </h3>
                    <p className={`text-[12.5px] leading-[1.6] ${inkMuted}`}>
                      {language === "mm"
                        ? "လိဂ်အမည်နှင့် ရာသီရွေးပြီး မြန်မာ/အင်္ဂလိပ် အသင်းစာရင်း ထုတ်ယူနိုင်ပါသည်။"
                        : "Enter a league and season to generate bilingual team names and aliases."}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_170px_auto] gap-2.5 items-end">
                    <label className="space-y-1.5">
                      <span className={`block text-[12px] font-medium leading-[1.45] ${inkSecondary}`}>
                        {language === "mm" ? "လိဂ်အမည်" : "League"}
                      </span>
                      <input
                        value={teamListLeague}
                        onChange={(event) => { setTeamListLeague(event.target.value); setTeamSaveMessage(null); }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" && teamListLeague.trim() && !teamGenerationLoading) {
                            event.preventDefault();
                            setTeamGenerationError(null);
                            void generateTeamSuggestions();
                          }
                        }}
                        placeholder={language === "mm" ? "ဥပမာ — အင်္ဂလန် ပရီမီယာလိဂ်" : "e.g. English Premier League"}
                        maxLength={120}
                        className={`w-full h-10 rounded-full px-4 text-[13.5px] leading-[1.5] border focus:outline-none focus:ring-2 ${inputSurface}`}
                      />
                    </label>
                    <div className="space-y-1.5">
                      <span className={`block text-[12px] font-medium leading-[1.45] ${inkSecondary}`}>
                        {language === "mm" ? "ရာသီ" : "Season"}
                      </span>
                      <div className="relative">
                        <button
                          type="button"
                          aria-label={language === "mm" ? "ရာသီ ရွေးချယ်ရန်" : "Select season"}
                          aria-expanded={teamSeasonMenuOpen}
                          onClick={() => setTeamSeasonMenuOpen((open) => !open)}
                          className={`flex h-10 w-full items-center justify-between gap-2 rounded-full border px-4 text-[13.5px] text-left focus:outline-none focus:ring-2 ${inputSurface}`}
                        >
                          <span className="font-mono tabular-nums">{teamListSeason}</span>
                          <ChevronDown className={`w-3.5 h-3.5 shrink-0 ${inkMuted} transition-transform ${teamSeasonMenuOpen ? "rotate-180" : ""}`} />
                        </button>
                        {teamSeasonMenuOpen && (
                          <>
                            <div className="fixed inset-0 z-30" onClick={() => setTeamSeasonMenuOpen(false)} />
                            <ul
                              role="listbox"
                              aria-label={language === "mm" ? "ရာသီများ" : "Seasons"}
                              className="liquid-glass-menu team-season-menu absolute left-0 right-0 z-40 mt-1.5 max-h-56 overflow-y-auto rounded-2xl p-1.5"
                            >
                              {TEAM_SEASON_OPTIONS.map((season) => {
                                const active = season === teamListSeason;
                                return (
                                  <li key={season}>
                                    <button
                                      type="button"
                                      role="option"
                                      aria-selected={active}
                                      onClick={() => { setTeamListSeason(season); setTeamSeasonMenuOpen(false); setTeamSaveMessage(null); }}
                                      className={`flex min-h-10 md:min-h-0 w-full items-center justify-between rounded-xl px-3 py-1.5 text-[13px] font-mono tabular-nums transition-colors ${
                                        active
                                          ? isLight ? "bg-black/[0.07] text-[#111113] font-semibold" : "bg-white/[0.12] text-white font-semibold"
                                          : `${inkSecondary} ${rowHover}`
                                      }`}
                                    >
                                      <span>{season}</span>
                                      {season === DEFAULT_TEAM_SEASON && (
                                        <span className={`font-sans text-[11px] font-medium ${inkMuted}`}>
                                          {language === "mm" ? "လက်ရှိ" : "Current"}
                                        </span>
                                      )}
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          </>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setTeamGenerationError(null); void generateTeamSuggestions(); }}
                      disabled={teamGenerationLoading || !teamListLeague.trim()}
                      className={`flex h-10 items-center justify-center gap-2 rounded-full text-[13px] font-semibold leading-[1.45] whitespace-nowrap transition-opacity relative overflow-hidden ${
                        teamGenerationLoading
                          ? "scan-btn-orbit scan-btn-orbit-local text-good cursor-wait"
                          : `px-5 ${primaryPill} disabled:opacity-45 disabled:cursor-not-allowed`
                      }`}
                    >
                      {teamGenerationLoading ? (
                        <span className="scan-btn-inner">
                          <Sparkles className="w-4 h-4 shrink-0 animate-pulse" />
                          <span>{language === "mm" ? "ပြုစုနေသည်…" : "Generating…"}</span>
                        </span>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4 shrink-0" />
                          <span>{language === "mm" ? "အမည်ထုတ်ရန်" : "Generate"}</span>
                        </>
                      )}
                    </button>
                  </div>

                  {teamGenerationError && (
                    <div className={`rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-[1.6] ${isLight ? "bg-[#EF4444]/[0.07] text-[#EF4444]" : "bg-[#EF4444]/[0.12] text-[#EF4444]"}`}>
                      <p>{teamGenerationError}</p>
                      {teamProviderInfo?.serverOpenRouterConfigured && (
                        <button
                          type="button"
                          onClick={() => { setTeamGenerationError(null); window.setTimeout(() => void generateTeamSuggestions("openrouter"), 0); }}
                          className="mt-1 inline-flex min-h-9 md:min-h-0 items-center text-[12px] font-semibold underline underline-offset-2"
                        >
                          {language === "mm" ? "OpenRouter နဲ့ ထပ်စမ်းရန်" : "Try with OpenRouter"}
                        </button>
                      )}
                    </div>
                  )}
                  {teamSaveError && !teamSaveDialogOpen && (
                    <p className={`rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-[1.6] ${isLight ? "bg-[#EF4444]/[0.07] text-[#EF4444]" : "bg-[#EF4444]/[0.12] text-[#EF4444]"}`}>
                      {teamSaveError}
                    </p>
                  )}
                  {teamSaveMessage && (
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-[1.6] ${
                        isLight
                          ? "bg-[#10B981]/[0.1] text-[#10B981]"
                          : "bg-[#10B981]/[0.14] text-[#10B981]"
                      }`}
                    >
                      <span>{teamSaveMessage}</span>
                      {lastSavedSheetUrl && (
                        <a
                          href={lastSavedSheetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold underline underline-offset-2 hover:opacity-80"
                        >
                          {language === "mm" ? "Google Sheet ဖွင့်ရန်" : "Open Google Sheet"}
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  )}

                  {teamSuggestions.length > 0 && (
                    <div className={`space-y-3 border-t pt-4 ${hairline}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <p className={`text-[14.5px] font-semibold leading-[1.5] ${inkPrimary}`}>
                            {teamSuggestionsLeague}
                            {teamSuggestionsSeason ? (
                              <span className={`font-mono font-normal ${inkMuted}`}> · {teamSuggestionsSeason}</span>
                            ) : null}
                          </p>
                          <p className={`text-[12.5px] leading-[1.6] ${inkMuted}`}>
                            {language === "mm"
                              ? `${teamSuggestions.length} သင်း — ကွက်လပ်ကို နှိပ်ပြီး တိုက်ရိုက် ပြင်နိုင်သည်။`
                              : `${teamSuggestions.length} teams — click any line to edit in place.`}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => { setTeamSaveMessage(null); setTeamSuggestions((current) => [...current, { name: "", burmese: "", aliases: [] }]); }}
                          className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold leading-[1.45] transition-colors ${tonalPill}`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{language === "mm" ? "အသင်းထည့်" : "Add team"}</span>
                        </button>
                      </div>

                      <div className={`team-draft-scroll max-h-[520px] overflow-y-auto rounded-2xl border ${hairline} ${isLight ? "bg-black/[0.02]" : "bg-white/[0.025]"}`}>
                        <ul className={`divide-y ${divideLine}`}>
                          {teamSuggestions.map((team, index) => (
                            <li
                              key={`suggestion-${index}`}
                              className={`group px-3.5 py-3 transition-colors duration-150 ${rowHover}`}
                            >
                              <div className="flex items-start gap-2">
                                <span className={`mt-2 w-6 shrink-0 text-right text-[11.5px] font-mono tabular-nums ${inkMuted}`}>
                                  {index + 1}
                                </span>
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <input
                                    aria-label={language === "mm" ? `အသင်း ${index + 1} မြန်မာအမည်` : `Team ${index + 1} Burmese name`}
                                    value={team.burmese}
                                    onChange={(event) => { setTeamSaveMessage(null); setTeamSuggestions((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, burmese: event.target.value } : item)); }}
                                    maxLength={120}
                                    placeholder={language === "mm" ? "မြန်မာအမည်" : "Burmese name"}
                                    className={`w-full min-w-0 rounded-lg border border-transparent bg-transparent px-2 py-1 text-[14px] font-semibold leading-[1.55] outline-none transition hover:border-current/15 focus:ring-2 ${
                                      isLight ? "text-[#111113] placeholder:text-[#8e8e93] focus:ring-black/[0.12]" : "text-[#f5f5f7] placeholder:text-[#6e6e73] focus:ring-white/[0.18]"
                                    }`}
                                  />
                                  <input
                                    aria-label={language === "mm" ? `အသင်း ${index + 1} အင်္ဂလိပ်အမည်` : `Team ${index + 1} English name`}
                                    value={team.name}
                                    onChange={(event) => { setTeamSaveMessage(null); setTeamSuggestions((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item)); }}
                                    maxLength={120}
                                    placeholder={language === "mm" ? "အင်္ဂလိပ်အမည်" : "English name"}
                                    className={`w-full min-w-0 rounded-lg border border-transparent bg-transparent px-2 py-1 text-[13px] leading-[1.5] outline-none transition hover:border-current/15 focus:ring-2 ${
                                      isLight ? "text-[#48484a] placeholder:text-[#8e8e93] focus:ring-black/[0.12]" : "text-[#c7c7cc] placeholder:text-[#6e6e73] focus:ring-white/[0.18]"
                                    }`}
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => { setTeamSaveMessage(null); setTeamSuggestions((current) => current.filter((_, itemIndex) => itemIndex !== index)); }}
                                  aria-label={language === "mm" ? "အသင်းကို ဖယ်ရှားရန်" : "Remove team"}
                                  className={`mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full opacity-55 transition md:h-8 md:w-8 hover:opacity-100 group-hover:opacity-100 ${
                                    isLight ? "text-[#6e6e73] hover:bg-[#EF4444]/[0.09] hover:text-[#EF4444]" : "text-[#8e8e93] hover:bg-[#EF4444]/[0.15] hover:text-[#EF4444]"
                                  }`}
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-8">
                                <span className={`text-[11.5px] leading-[1.45] ${inkMuted}`}>
                                  {language === "mm" ? "အခြားအမည်" : "Aliases"}
                                </span>
                                {team.aliases.map((alias) => (
                                  <span
                                    key={alias}
                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] leading-[1.45] ${
                                      isLight ? "bg-black/[0.045] text-[#3a3a3c]" : "bg-white/[0.07] text-[#e5e5ea]"
                                    }`}
                                  >
                                    <span>{alias}</span>
                                    <button
                                      type="button"
                                      onClick={() => { setTeamSaveMessage(null); setTeamSuggestions((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, aliases: item.aliases.filter((value) => value !== alias) } : item)); }}
                                      aria-label={language === "mm" ? `${alias} ကို ဖယ်ရှားရန်` : `Remove ${alias}`}
                                      className="inline-flex items-center justify-center opacity-60 transition hover:opacity-100"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </span>
                                ))}
                                <DraftAliasAdder
                                  isLight={isLight}
                                  language={language}
                                  taken={[team.name, team.burmese, ...team.aliases]}
                                  onAdd={(alias) => { setTeamSaveMessage(null); setTeamSuggestions((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, aliases: [...item.aliases, alias] } : item)); }}
                                />
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <p className={`text-[12px] leading-[1.6] max-w-xl ${inkMuted}`}>
                          {language === "mm"
                            ? "AI အမည်များ မှားနိုင်ပါသည်။ လိုအပ်ရင် + အမည်ထည့် ဖြင့် ထပ်ထည့်နိုင်ပါသည်။"
                            : "AI names may need review. Add aliases whenever needed."}
                        </p>
                        <button
                          type="button"
                          onClick={() => { setTeamSaveError(null); setTeamSaveDialogOpen(true); }}
                          disabled={!teamSuggestionsLeague.trim() || !teamSuggestions.length || teamSaveLoading || teamSaveFocused}
                          className={`inline-flex h-10 items-center justify-center gap-2 rounded-full px-5 text-[13px] font-semibold leading-[1.45] transition-opacity ${primaryPill} disabled:opacity-45 disabled:cursor-not-allowed`}
                        >
                          <CheckCheck className="w-4 h-4" />
                          <span>{language === "mm" ? "စစ်ဆေးပြီး Sheet သိမ်းရန်" : "Review & save"}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </section>

                {teamSaveDialogOpen && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 pt-[max(0.75rem,env(safe-area-inset-top))]" role="presentation">
                    <div
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="team-save-title"
                      className="liquid-glass-menu w-full max-w-lg max-h-[calc(100dvh-2rem-env(safe-area-inset-top))] overflow-y-auto overscroll-contain rounded-3xl p-5 space-y-4"
                    >
                      <div className="space-y-1">
                        <h3 id="team-save-title" className={`text-[16px] font-bold leading-[1.45] ${inkPrimary}`}>
                          {language === "mm" ? "Google Sheet ထဲ သိမ်းရန် အတည်ပြုပါ" : "Confirm saving to Google Sheet"}
                        </h3>
                        <p className={`text-[13px] leading-[1.6] ${inkSecondary}`}>
                          {language === "mm"
                            ? `${teamSuggestionsLeague} အတွက် အသင်း ${teamSuggestions.length} သင်းကို Leagues, Teams, Aliases tab များထဲသို့ သိမ်းပါမည်။`
                            : `Save ${teamSuggestions.length} teams for ${teamSuggestionsLeague} into your Google Sheet's Leagues, Teams, and Aliases tabs.`}
                        </p>
                      </div>

                      <div className={`grid grid-cols-2 gap-1 rounded-full p-1 ${isLight ? "bg-black/[0.045]" : "bg-white/[0.07]"}`}>
                        <button
                          type="button"
                          onClick={() => { setTeamSheetSaveChannel("google"); setTeamSaveError(null); }}
                          className={`rounded-full px-3 py-2 text-[12px] font-semibold leading-[1.45] transition-all ${
                            teamSheetSaveChannel === "google"
                              ? "liquid-active-item"
                              : inkSecondary
                          }`}
                        >
                          {language === "mm" ? "Google Sign-In" : "Google Sign-In"}
                        </button>
                        <button
                          type="button"
                          onClick={() => { setTeamSheetSaveChannel("apps_script"); setTeamSaveError(null); }}
                          className={`rounded-full px-3 py-2 text-[12px] font-semibold leading-[1.45] transition-all ${
                            teamSheetSaveChannel === "apps_script"
                              ? "liquid-active-item"
                              : inkSecondary
                          }`}
                        >
                          {language === "mm" ? "Apps Script (/exec)" : "Apps Script (/exec)"}
                        </button>
                      </div>

                      {teamSheetSaveChannel === "google" ? (
                        <div className="space-y-3">
                          {!googleAccessToken ? (
                            <div className={`rounded-2xl p-4 space-y-3 ${isLight ? "bg-black/[0.03]" : "bg-white/[0.05]"}`}>
                              <p className={`text-[12.5px] leading-[1.65] ${inkSecondary}`}>
                                {googleAuthUser
                                  ? language === "mm"
                                    ? `${googleAuthUser.email || "Google Account"} အတွက် Google Sheets ခွင့်ပြုချက် ပြန်လည်အတည်ပြုရန် “Sign in with Google” ကို နှိပ်ပါ။`
                                    : `Re-authorize Google Sheets access for ${googleAuthUser.email || "your account"} by clicking Sign in with Google.`
                                  : language === "mm"
                                  ? "Apps Script / သော့များ ထည့်စရာမလိုဘဲ သင့် Google Account ဖြင့် ဝင်ရောက်ပြီး Google Sheet ထဲ တိုက်ရိုက်သိမ်းနိုင်ပါသည်။"
                                  : "Sign in with your Google account to save directly to Google Sheets without Apps Script URLs or approval keys."}
                              </p>
                              <GoogleSignInButton
                                onClick={() => void handleGoogleSheetsSignIn()}
                                disabled={googleAuthLoading}
                                label={
                                  googleAuthLoading
                                    ? language === "mm" ? "Google ချိတ်ဆက်နေသည်…" : "Signing in…"
                                    : language === "mm" ? "Google ဖြင့် Sign in ဝင်ရန်" : "Sign in with Google"
                                }
                                className="w-full"
                              />
                            </div>
                          ) : (
                            <>
                              <div className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-[12.5px] ${isLight ? "bg-black/[0.035]" : "bg-white/[0.06]"}`}>
                                <div className="min-w-0">
                                  <span className={`block text-[11px] leading-[1.4] ${inkMuted}`}>
                                    {language === "mm" ? "ချိတ်ဆက်ထားသော Google Account" : "Signed in as"}
                                  </span>
                                  <span className={`block truncate font-semibold ${inkPrimary}`}>
                                    {googleAuthUser?.email || googleAuthUser?.displayName || "Google Account"}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={requestGoogleSignOut}
                                  className={`inline-flex h-8 items-center gap-1 rounded-full px-3 text-[11.5px] font-medium transition-colors ${tonalPill}`}
                                >
                                  <LogOut className="w-3 h-3" />
                                  {language === "mm" ? "ထွက်မည်" : "Sign out"}
                                </button>
                              </div>

                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <label
                                    htmlFor="google-sheet-ref-input"
                                    className={`text-[12px] font-medium ${inkSecondary}`}
                                  >
                                    {language === "mm" ? "Google Sheet လိပ်စာ (သို့) ID" : "Google Sheet URL or ID"}
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => void handleCreateGoogleSheet()}
                                    disabled={creatingGoogleSheet || teamSaveLoading}
                                    className={`inline-flex items-center gap-1 text-[11.5px] font-semibold underline underline-offset-2 disabled:opacity-50 ${inkPrimary}`}
                                  >
                                    <FileSpreadsheet className="w-3.5 h-3.5" />
                                    {creatingGoogleSheet
                                      ? language === "mm" ? "ဖန်တီးနေသည်…" : "Creating…"
                                      : language === "mm" ? "Sheet အသစ်" : "Create new"}
                                  </button>
                                </div>
                                <div className="flex items-center gap-2">
                                  <input
                                    id="google-sheet-ref-input"
                                    type="text"
                                    value={googleSpreadsheetRef}
                                    onChange={(event) => {
                                      const val = event.target.value;
                                      setGoogleSpreadsheetRef(val);
                                      try {
                                        localStorage.setItem(GOOGLE_SPREADSHEET_REF_KEY, val);
                                      } catch {}
                                    }}
                                    placeholder="https://docs.google.com/spreadsheets/d/.../edit"
                                    className={`w-full h-10 rounded-full px-4 text-[12.5px] border focus:outline-none focus:ring-2 ${inputSurface}`}
                                  />
                                  {extractSpreadsheetId(googleSpreadsheetRef) && (
                                    <a
                                      href={`https://docs.google.com/spreadsheets/d/${extractSpreadsheetId(googleSpreadsheetRef)}/edit`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title={language === "mm" ? "Google Sheet ဖွင့်ရန်" : "Open Google Sheet"}
                                      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${tonalPill}`}
                                    >
                                      <ExternalLink className="w-4 h-4" />
                                    </a>
                                  )}
                                </div>
                                <p className={`text-[11.5px] leading-[1.6] ${inkMuted}`}>
                                  {language === "mm"
                                    ? "သင့် Google Sheet လိပ်စာကို ကူးထည့်ပါ — သို့မဟုတ် “Sheet အသစ်” ကိုနှိပ်ပြီး ဇယားအသစ် ဖန်တီးနိုင်ပါသည်။"
                                    : "Paste your existing Google Sheet link, or click “Create new” to create one automatically."}
                                </p>
                              </div>
                            </>
                          )}
                        </div>
                      ) : (
                        <>
                          {effectiveTeamSaveMode === "auto" ? (
                            <p className={`text-[12.5px] leading-[1.6] ${inkMuted}`}>
                              {language === "mm"
                                ? "သင့်ဆာဗာက သိမ်းပေးပါမည် — သော့ ရိုက်ထည့်ရန် မလိုပါ။"
                                : "Your server writes it for you — no key to type."}
                            </p>
                          ) : (
                            <p className="text-[12.5px] leading-[1.6] text-warn">
                              {language === "mm"
                                ? "ဒီသော့က AI key မဟုတ်ပါ။ ဆာဗာ၏ TEAM_SHEETS_WRITE_TOKEN နှင့် Apps Script Script Properties ထဲက တူညီသောတန်ဖိုးကို ရိုက်ထည့်ပါ။"
                                : "This is not your AI key. Enter the same value as TEAM_SHEETS_WRITE_TOKEN and the Apps Script Script Property."}
                            </p>
                          )}
                          {!sheetWebAppConfigured && (
                            <label className="block space-y-1.5">
                              <span className={`text-[12px] font-medium ${inkSecondary}`}>
                                {language === "mm" ? "Apps Script Web App လိပ်စာ" : "Apps Script Web App URL"}
                              </span>
                              <input
                                type="url"
                                value={teamWebAppUrl}
                                onChange={(event) => {
                                  const val = event.target.value;
                                  setTeamWebAppUrl(val);
                                  try {
                                    localStorage.setItem(TEAM_WEB_APP_URL_KEY, val);
                                  } catch {}
                                }}
                                placeholder="https://script.google.com/macros/s/.../exec"
                                className={`w-full h-10 rounded-full px-4 text-[12.5px] border focus:outline-none focus:ring-2 ${inputSurface}`}
                              />
                            </label>
                          )}
                          {effectiveTeamSaveMode !== "auto" && (
                            <>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={`text-[12px] ${inkMuted}`}>
                                  {language === "mm" ? "အတည်ပြုနည်း" : "Approval mode"}
                                </span>
                                {(["key", "open"] as const).map((mode) => (
                                  <button
                                    key={mode}
                                    type="button"
                                    onClick={() => changeTeamSaveMode(mode)}
                                    className={`inline-flex h-8 items-center rounded-full px-3 text-[11.5px] font-semibold transition-colors ${
                                      effectiveTeamSaveMode === mode
                                        ? "liquid-active-item"
                                        : tonalPill
                                    }`}
                                  >
                                    {mode === "key"
                                      ? language === "mm" ? "သော့နှင့်" : "With key"
                                      : language === "mm" ? "သော့မပါဘဲ" : "Without key"}
                                  </button>
                                ))}
                              </div>
                              {effectiveTeamSaveMode === "open" ? (
                                <p className={`rounded-2xl px-3.5 py-2.5 text-[12px] leading-[1.6] ${isLight ? "bg-[#ff9f0a]/[0.1] text-[#9a5200]" : "bg-[#ff9f0a]/[0.14] text-[#ffd60a]"}`}>
                                  {language === "mm"
                                    ? "သော့မပါဘဲ သိမ်းလျှင် Web App လိပ်စာသိသူတိုင်း ရေးနိုင်ပါမည်။ ကိုယ်ပိုင်စက်အတွက်သာ သုံးပါ။"
                                    : "Without a key, anyone with the Web App URL can write to this sheet."}
                                </p>
                              ) : (
                                <label className="block space-y-1.5">
                                  <span className={`text-[12px] font-medium ${inkSecondary}`}>
                                    {language === "mm" ? "လျှို့ဝှက်အတည်ပြုသော့" : "Private approval key"}
                                  </span>
                                  <input
                                    type="password"
                                    autoComplete="off"
                                    value={teamSaveToken}
                                    onChange={(event) => setTeamSaveToken(event.target.value)}
                                    onKeyDown={(event) => { if (event.key === "Enter" && !teamSaveLoading) void saveApprovedTeamSuggestions(); }}
                                    className={`w-full h-10 rounded-full px-4 text-[13.5px] border focus:outline-none focus:ring-2 ${inputSurface}`}
                                  />
                                </label>
                              )}
                            </>
                          )}
                        </>
                      )}

                      {teamSaveError && (
                        <p className={`rounded-2xl px-3.5 py-2.5 text-[12px] leading-[1.6] ${isLight ? "bg-[#EF4444]/[0.07] text-[#EF4444]" : "bg-[#EF4444]/[0.12] text-[#EF4444]"}`}>
                          {teamSaveError}
                        </p>
                      )}
                      <div className={`flex flex-wrap items-center justify-between gap-2 pt-2 border-t ${hairline}`}>
                        <button
                          type="button"
                          onClick={() => void handleCopyTeamSuggestionsCsv()}
                          className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold transition-colors ${tonalPill}`}
                        >
                          {copiedSheetCsv ? <Check className="w-3.5 h-3.5 text-good" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedSheetCsv
                            ? language === "mm" ? "CSV ကူးပြီး" : "Copied"
                            : language === "mm" ? "CSV ကူးရန်" : "Copy CSV"}
                        </button>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => { setTeamSaveDialogOpen(false); setTeamSaveToken(""); setTeamSaveError(null); }}
                            disabled={teamSaveLoading}
                            className={`inline-flex h-9 items-center justify-center rounded-full px-4 text-[12.5px] font-medium transition-colors ${tonalPill}`}
                          >
                            {language === "mm" ? "မသိမ်းတော့ပါ" : "Cancel"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void saveApprovedTeamSuggestions()}
                            disabled={teamSaveLoading || teamSaveFocused || (teamSheetSaveChannel === "google" && !googleAccessToken)}
                            className={`inline-flex h-9 items-center justify-center rounded-full px-4 text-[12.5px] font-semibold transition-opacity ${primaryPill} disabled:opacity-45`}
                          >
                            {teamSaveLoading
                              ? language === "mm" ? "သိမ်းနေသည်…" : "Saving…"
                              : language === "mm" ? "အတည်ပြုပြီး သိမ်းမည်" : "Approve & save"}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── Registry status strip (quiet unboxed metadata) ── */}
                <div className="liquid-glass-card rounded-2xl px-4 py-3 space-y-2">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] leading-[1.55]">
                    <span className={`inline-flex items-center gap-1.5 font-semibold ${inkPrimary}`}>
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          registryMeta.stale || registryError
                            ? "bg-[#ff9f0a]"
                            : registryMeta.sha
                            ? isLight ? "bg-[#10B981]" : "bg-[#10B981]"
                            : isLight ? "bg-black/25" : "bg-white/25"
                        }`}
                        aria-hidden="true"
                      />
                      {registryMeta.stale
                        ? language === "mm"
                          ? "မိတ္တူဟောင်း"
                          : "Stale copy"
                        : registryError && registryMeta.sha
                        ? language === "mm"
                          ? "Sync မရ"
                          : "Sync failed"
                        : registryError
                        ? language === "mm"
                          ? "မရသေးပါ"
                          : "Not synced"
                        : registryMeta.sha
                        ? language === "mm"
                          ? "စစ်ပြီး"
                          : "Validated"
                        : language === "mm"
                        ? "မရသေးပါ"
                        : "Not synced"}
                    </span>
                    <span aria-hidden="true" className={inkMuted}>·</span>
                    <span className={`font-mono tabular-nums ${inkSecondary}`}>
                      {leagueTeams.length}L · {leagueTeams.reduce((sum, group) => sum + group.teams.length, 0)}T
                    </span>
                    <span aria-hidden="true" className={inkMuted}>·</span>
                    <span className={inkMuted}>
                      {language === "mm" ? "ပြင်ရက်" : "Date"} {registryMeta.updatedAt || "—"}
                    </span>
                    <span aria-hidden="true" className={inkMuted}>·</span>
                    <span className={inkMuted}>
                      {language === "mm" ? "Sync" : "Synced"} {formatSyncTime(registryMeta.syncedAt)}
                    </span>
                    {registryMeta.sha && (
                      <>
                        <span aria-hidden="true" className={inkMuted}>·</span>
                        <span title={registryMeta.sha} className={`font-mono text-[11.5px] tabular-nums ${inkMuted}`}>
                          {registryMeta.sha.slice(0, 7)}
                        </span>
                      </>
                    )}
                    {registryMeta.source === "bundled" && (
                      <>
                        <span aria-hidden="true" className={inkMuted}>·</span>
                        <span className="text-[11.5px] text-warn">bundled snapshot</span>
                      </>
                    )}
                  </div>

                  {registryMeta.warnings.length > 0 && (
                    <div className="text-[12px] leading-[1.6] space-y-1 text-warn">
                      {registryMeta.warnings.map((warning) => (
                        <p key={warning}>{warning}</p>
                      ))}
                    </div>
                  )}

                  {(registryError || registryMeta.errors.length > 0) && (
                    <div className={`rounded-2xl p-3 text-[12px] leading-[1.6] space-y-1 ${isLight ? "bg-[#EF4444]/[0.07] text-[#EF4444]" : "bg-[#EF4444]/[0.12] text-[#EF4444]"}`}>
                      <p className="font-semibold">
                        {language === "mm"
                          ? "Registry ကို မဖတ်နိုင်ပါ — အောက်က error ကို ပြင်ပါ"
                          : "Registry could not be read — fix the errors below"}
                      </p>
                      {(registryError ? [registryError] : registryMeta.errors).map((line, index) => (
                        <p key={`${index}-${line.slice(0, 24)}`} className="font-mono whitespace-pre-wrap break-words">
                          {line}
                        </p>
                      ))}
                    </div>
                  )}

                  {leagueTeams.length === 0 && !registryError && (
                    <p className={`text-[12.5px] leading-[1.6] ${inkMuted}`}>
                      {language === "mm"
                        ? "data/team-names.txt ထဲ အသင်းနာမည်ထည့် → npm run teams:compile → စစ်ပြီး deploy လုပ်ပါ။"
                        : "Add names to data/team-names.txt → run npm run teams:compile → validate and deploy."}
                    </p>
                  )}
                </div>

                {/* ── Missing teams report ── */}
                <div className="liquid-glass-card rounded-2xl overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                    <div className="min-w-0 flex-1 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setMissingTeamsReportOpen((v) => !v)}
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${tonalPill}`}
                        aria-expanded={missingTeamsReportOpen}
                        aria-controls="missing-teams-report-panel"
                        aria-label={language === "mm" ? "Missing teams panel toggle" : "Toggle missing teams panel"}
                      >
                        <ChevronDown className={`h-4 w-4 transition-transform ${missingTeamsReportOpen ? "" : "-rotate-90"}`} />
                      </button>
                      <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <button
                          type="button"
                          onClick={() => setMissingTeamsReportOpen((v) => !v)}
                          className="text-left"
                        >
                          <h3 className={`text-[14.5px] font-semibold leading-[1.5] ${inkPrimary}`}>
                            {language === "mm" ? "Registry ထဲ မပါသေးသော အသင်းများ" : "Missing teams"}
                          </h3>
                        </button>
                        <span
                          className={`font-mono text-[12.5px] tabular-nums font-semibold ${
                            missingTeams.length > 0 ? "text-warn" : inkMuted
                          }`}
                        >
                          {missingTeams.length}
                        </span>
                        {dismissedMissingCount > 0 && (
                          <button
                            type="button"
                            onClick={restoreAllDismissedMissing}
                            className={`text-[11.5px] font-medium underline underline-offset-2 transition ${inkMuted} hover:opacity-100`}
                          >
                            {language === "mm"
                              ? `ဖယ်ထားသည် ${dismissedMissingCount} · ပြန်ပြ`
                              : `Hidden ${dismissedMissingCount} · Show`}
                          </button>
                        )}
                      </div>
                    </div>
                    {missingTeamsReportOpen && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void handleResolveMissingTeams(
                              undefined,
                              missingTeams.map((t) => ({ league: t.league, teamName: t.name }))
                            )
                          }
                          disabled={!missingTeams.length || missingTeamsLoading}
                          className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold leading-[1.45] transition-opacity ${primaryPill} disabled:opacity-40 disabled:cursor-not-allowed`}
                        >
                          <Sparkles className={`h-3.5 w-3.5 shrink-0 ${missingTeamsLoading ? "animate-spin" : ""}`} />
                          <span>{language === "mm" ? "AI Eng/MM ဖြည့်" : "AI Fill"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyMissingTeams()}
                          disabled={!missingTeams.length}
                          className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-medium leading-[1.45] transition-colors ${tonalPill} disabled:opacity-40 disabled:cursor-not-allowed`}
                        >
                          {copiedMissing ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          <span>
                            {copiedMissing
                              ? language === "mm"
                                ? "ကူးပြီး"
                                : "Copied"
                              : language === "mm"
                              ? "TXT ကူး"
                              : "Copy TXT"}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                  {missingTeamsReportOpen && missingTeams.length === 0 && (
                    <div id="missing-teams-report-panel" className={`border-t ${hairline} px-4 py-3.5 text-[13px] leading-[1.6] ${inkMuted}`}>
                      {language === "mm" ? "Registry နဲ့ မကိုက်သေးတဲ့ အသင်းနာမည် မရှိပါ။" : "No unmatched team names."}
                    </div>
                  )}
                  {missingTeamsReportOpen && missingTeams.length > 0 && (
                    <div
                      id="missing-teams-report-panel"
                      className={`border-t ${hairline} divide-y ${divideLine} max-h-96 overflow-auto`}
                    >
                      {missingByLeague.map((group) => {
                        const expandedInGroup = group.teams.find((t) => t.key === expandedMissingKey);
                        const aliasSuggestions = group.teams.filter((t) => Boolean(t.suggestedAliasTarget));
                        return (
                          <div key={group.league} className="px-4 py-3.5 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <LeagueBadge
                                  league={group.league}
                                  file={findLeagueBadgeFile(group.league)}
                                  size={20}
                                  isLight={isLight}
                                />
                                <span className={`text-[14px] font-semibold leading-[1.5] truncate ${inkPrimary}`}>
                                  {group.league}
                                </span>
                                {!group.leagueKnown && (
                                  <span className="text-[11.5px] font-medium text-warn">
                                    · {language === "mm" ? "လိဂ်အသစ်" : "new league"}
                                  </span>
                                )}
                                <span className={`text-[12px] font-mono tabular-nums ${inkMuted}`}>
                                  · {group.teams.length}
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={missingTeamsLoading}
                                onClick={() =>
                                  void handleResolveMissingTeams(
                                    undefined,
                                    group.teams.map((t) => ({ league: t.league, teamName: t.name }))
                                  )
                                }
                                className={`inline-flex h-8 items-center gap-1 rounded-full px-3 text-[11.5px] font-medium leading-[1.45] transition-colors ${tonalPill} disabled:opacity-40`}
                              >
                                <Sparkles className="w-3 h-3" />
                                <span>{language === "mm" ? "ဒီလိဂ် AI ထုတ်" : "AI fill league"}</span>
                              </button>
                            </div>

                            <div className="flex flex-wrap gap-2">
                              {group.teams.map((team) => {
                                const addKey = `${teamKey(group.league)}::${teamKey(team.name)}`;
                                const busy = quickAddingKey === addKey;
                                const isExpanded = expandedMissingKey === team.key;
                                const sourceTag = [
                                  team.sources.local ? "L" : "",
                                  team.sources.mix555 ? "M" : "",
                                  team.sources.online ? "O" : "",
                                ]
                                  .filter(Boolean)
                                  .join("·");
                                return (
                                  <div
                                    key={team.key}
                                    className={`inline-flex items-stretch overflow-hidden rounded-full border divide-x transition-colors ${
                                      isExpanded
                                        ? isLight
                                          ? "border-black/20 divide-black/10 bg-black/[0.07]"
                                          : "border-white/25 divide-white/12 bg-white/[0.12]"
                                        : isLight
                                        ? "border-black/[0.07] divide-black/[0.06] bg-black/[0.03]"
                                        : "border-white/[0.09] divide-white/[0.08] bg-white/[0.05]"
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedMissingKey((cur) => (cur === team.key ? null : team.key))
                                      }
                                      title={language === "mm" ? "မူရင်းပွဲစဉ် ကြည့်ရန်" : "Show source match"}
                                      className={`inline-flex min-h-8 items-center gap-1.5 text-[12.5px] pl-3 pr-2.5 py-1 leading-[1.45] transition-colors ${inkPrimary} ${rowHover}`}
                                    >
                                      <span>{team.name}</span>
                                      <span className={`font-mono text-[10.5px] tabular-nums ${inkMuted}`}>
                                        {sourceTag}
                                      </span>
                                      {team.count > 1 && (
                                        <span className={`font-mono text-[10.5px] tabular-nums ${inkMuted}`}>
                                          ×{team.count}
                                        </span>
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleQuickAddMissingTeam(group.league, team.name)}
                                      title={language === "mm" ? "တစ်ချက်နှိပ်ပြီး စာရင်းထဲ ထည့်ရန်" : "Quick add to registry"}
                                      aria-label={language === "mm" ? `${team.name} ထည့်ရန်` : `Add ${team.name}`}
                                      className={`inline-flex w-8 items-center justify-center transition-colors disabled:opacity-50 ${inkSecondary} ${rowHover}`}
                                    >
                                      <Plus className="w-3.5 h-3.5 shrink-0" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openAddTeamModal(group.league, team.name)}
                                      title={language === "mm" ? "အမည်ခွဲထည့်ပြီး သိမ်းရန်" : "Edit aliases before adding"}
                                      aria-label={language === "mm" ? `${team.name} ပြင်ပြီးထည့်ရန်` : `Edit ${team.name} before adding`}
                                      className={`inline-flex w-8 items-center justify-center transition-colors ${inkMuted} ${rowHover}`}
                                    >
                                      <Pencil className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => dismissMissingKey(team.key)}
                                      title={language === "mm" ? "ဖယ်ထားရန် (OCR အမှား)" : "Dismiss (ignore noise)"}
                                      aria-label={language === "mm" ? `${team.name} ဖယ်ထားရန်` : `Dismiss ${team.name}`}
                                      className={`inline-flex w-8 items-center justify-center transition-colors ${
                                        isLight
                                          ? "text-[#8e8e93] hover:bg-[#EF4444]/[0.09] hover:text-[#EF4444]"
                                          : "text-[#6e6e73] hover:bg-[#EF4444]/[0.15] hover:text-[#EF4444]"
                                      }`}
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>

                            {aliasSuggestions.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-0.5">
                                {aliasSuggestions.map((team) => {
                                  const aliasKey = `alias::${teamKey(group.league)}::${teamKey(team.suggestedAliasTarget!)}`;
                                  const savingAlias = aliasSavingKey === aliasKey;
                                  return (
                                    <button
                                      key={`alias-hint-${team.key}`}
                                      type="button"
                                      disabled={savingAlias}
                                      onClick={() => void handleSaveAlias(team.name, team.suggestedAliasTarget!)}
                                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11.5px] font-medium leading-[1.45] transition-colors ${tonalPill} disabled:opacity-50`}
                                    >
                                      <span>
                                        “{team.name}” ≈ <span className="font-semibold">{team.suggestedAliasTarget}</span>
                                      </span>
                                      <span className="opacity-50">·</span>
                                      <span className="font-semibold">
                                        {savingAlias
                                          ? language === "mm"
                                            ? "ချိတ်နေသည်…"
                                            : "Linking…"
                                          : language === "mm"
                                          ? "ချိတ်မည်"
                                          : "Link"}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            {expandedInGroup && (
                              <div className={`rounded-2xl px-3.5 py-3 text-[12.5px] leading-[1.6] space-y-1.5 ${isLight ? "bg-black/[0.03]" : "bg-white/[0.045]"}`}>
                                <div className="flex items-center justify-between gap-2">
                                  <span className={`font-semibold ${inkPrimary}`}>
                                    {expandedInGroup.name}{" "}
                                    <span className={`font-normal ${inkMuted}`}>
                                      ({language === "mm" ? "တွေ့ရှိသော ပွဲစဉ်များ" : "Source matches"})
                                    </span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setExpandedMissingKey(null)}
                                    className={`inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors ${tonalPill}`}
                                    aria-label={language === "mm" ? "ပိတ်ရန်" : "Close preview"}
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <ul className="space-y-1">
                                  {expandedInGroup.sampleMatches.map((sample, sIdx) => (
                                    <li
                                      key={`${expandedInGroup.key}-s-${sIdx}`}
                                      className="flex flex-wrap items-center justify-between gap-2"
                                    >
                                      <span className={`min-w-0 truncate ${inkSecondary}`}>
                                        {sample.homeTeam || "—"} <span className={inkMuted}>v</span>{" "}
                                        {sample.awayTeam || "—"}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setScanSubTab(sample.source);
                                          setActiveTab("scan");
                                        }}
                                        className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium transition-colors ${tonalPill}`}
                                      >
                                        <span>
                                          {sample.source === "local"
                                            ? "Local"
                                            : sample.source === "mix555"
                                            ? "555mix"
                                            : "Online"}
                                        </span>
                                        <ChevronRight className="w-3 h-3 opacity-60" />
                                      </button>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* ── Search + Liquid Glass View Switch ── */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <label
                    className={`liquid-glass-card flex h-11 min-w-[200px] flex-1 items-center gap-2.5 rounded-full border border-transparent px-4 transition-colors duration-150 focus-within:ring-2 ${
                      isLight ? "focus-within:ring-black/[0.1]" : "focus-within:ring-white/[0.18]"
                    }`}
                  >
                    <Search className={`h-4 w-4 shrink-0 ${inkMuted}`} strokeWidth={2.2} />
                    <input
                      type="text"
                      value={teamSearch}
                      onChange={(e) => setTeamSearch(e.target.value)}
                      placeholder={
                        language === "mm"
                          ? "လိဂ် / အသင်းနာမည် / alias ရှာရန်"
                          : "Search league, team, or alias"
                      }
                      className={`h-full w-full min-w-0 bg-transparent text-[13.5px] leading-[1.5] outline-none placeholder:opacity-60 ${inkPrimary}`}
                    />
                    {teamSearch && (
                      <button
                        type="button"
                        onClick={() => setTeamSearch("")}
                        title={language === "mm" ? "ရှာဖွေမှု ရှင်းရန်" : "Clear search"}
                        className={`-mr-1.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${tonalPill}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </label>

                  {teamSearch && (
                    <span className={`text-[12.5px] font-mono tabular-nums ${inkMuted}`}>
                      {searchHitCount} {language === "mm" ? "ခု" : "found"}
                    </span>
                  )}

                  <div
                    className={`inline-flex items-center rounded-full p-1 ${
                      isLight ? "bg-black/[0.045]" : "bg-white/[0.06]"
                    }`}
                    role="group"
                    aria-label={language === "mm" ? "စီရန် အစီအစဉ်" : "Sort order"}
                  >
                    <button
                      type="button"
                      onClick={() => changeTeamSort("default")}
                      title={language === "mm" ? "မူလအစီအစဉ်" : "Default order"}
                      aria-pressed={teamSortMode === "default"}
                      className={`flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold leading-[1.45] whitespace-nowrap transition-all ${
                        teamSortMode === "default"
                          ? "liquid-active-item"
                          : inkSecondary
                      }`}
                    >
                      <span>{language === "mm" ? "မူလ" : "Default"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => changeTeamSort("az")}
                      title={language === "mm" ? "A–Z အစဉ်လိုက်" : "Sort A–Z"}
                      aria-pressed={teamSortMode === "az"}
                      className={`flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold leading-[1.45] whitespace-nowrap transition-all ${
                        teamSortMode === "az"
                          ? "liquid-active-item"
                          : inkSecondary
                      }`}
                    >
                      <ArrowDownAZ className="w-3.5 h-3.5 shrink-0" />
                      <span>A–Z</span>
                    </button>
                  </div>

                  <div
                    className={`inline-flex items-center rounded-full p-1 ${
                      isLight ? "bg-black/[0.045]" : "bg-white/[0.06]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => changeTeamView("list")}
                      title={language === "mm" ? "စာရင်းပုံစံ" : "List view"}
                      className={`flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold leading-[1.45] transition-all ${
                        teamViewMode === "list"
                          ? "liquid-active-item"
                          : inkSecondary
                      }`}
                    >
                      <List className="w-3.5 h-3.5" />
                      <span>{language === "mm" ? "စာရင်း" : "List"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => changeTeamView("grid")}
                      title={language === "mm" ? "ဇယားကွက်ပုံစံ" : "Grid view"}
                      className={`flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold leading-[1.45] transition-all ${
                        teamViewMode === "grid"
                          ? "liquid-active-item"
                          : inkSecondary
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span>{language === "mm" ? "ဇယားကွက်" : "Grid"}</span>
                    </button>
                  </div>
                </div>

                {/* ── League picker / search results / open league ── */}
                {!activeTeamLeague && teamSearchText && filteredLeagueGroups.length > 0 ? (
                  <div className="space-y-4">
                    {matchedLeagueCount > 1 && (
                      <div className="liquid-glass-card rounded-2xl p-3 flex flex-wrap items-center gap-2">
                        {filteredLeagueGroups
                          .filter((g) => g.leagueMatched)
                          .map((g) => (
                            <button
                              key={`lm-${g.league}`}
                              type="button"
                              onClick={() => setActiveTeamLeague(g.league)}
                              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-medium leading-[1.45] transition-colors ${tonalPill}`}
                            >
                              <LeagueBadge
                                league={g.league}
                                file={findLeagueBadgeFile(g.league)}
                                size={16}
                                isLight={isLight}
                              />
                              <span className="truncate max-w-[14rem]">{g.league}</span>
                              <span className="font-mono text-[11px] tabular-nums opacity-65">{g.teams.length}</span>
                            </button>
                          ))}
                      </div>
                    )}
                    {filteredLeagueGroups.map((group) => (
                      <div key={group.league} className="liquid-glass-card rounded-2xl p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`flex items-center gap-2.5 text-[14.5px] font-semibold leading-[1.5] min-w-0 ${inkPrimary}`}>
                            <LeagueBadge
                              league={group.league}
                              file={findLeagueBadgeFile(group.league)}
                              size={22}
                              isLight={isLight}
                            />
                            <span className="truncate">{group.league}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setActiveTeamLeague(group.league)}
                            className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[12px] font-medium leading-[1.4] transition-colors ${tonalPill}`}
                          >
                            <span>{language === "mm" ? "အားလုံး ဖွင့်" : "Open all"}</span>
                            <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                          </button>
                        </div>
                        <div
                          key={`${teamViewMode}-${teamSortMode}`}
                          className={`fade-swap ${
                            teamViewMode === "grid"
                              ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2"
                              : "space-y-2"
                          }`}
                        >
                          {group.teams.map((team, index) => (
                            <TeamDisplay
                              key={`${team.name}-${index}`}
                              team={team}
                              index={index}
                              league={group.league}
                              isLight={isLight}
                              language={language}
                              view={teamViewMode}
                              showLeague={false}
                              badge={getTeamBadge(group.league, team.name)}
                              onEdit={() => openEditTeamModal(group.league, team)}
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : !activeTeamLeague ? (
                  <div className="liquid-glass-card rounded-2xl p-3 sm:p-4">
                    <div
                      key={`${teamViewMode}-${teamSortMode}`}
                      className={`fade-swap ${
                        teamViewMode === "grid"
                          ? "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2"
                          : `divide-y ${divideLine}`
                      }`}
                    >
                    {leagueTeams.length === 0 ? (
                      <p className={`text-[13.5px] leading-[1.6] py-10 text-center col-span-full ${inkMuted}`}>
                        {language === "mm" ? "အသင်းနာမည် မရှိသေးပါ။" : "No team names yet."}
                      </p>
                    ) : filteredLeagueGroups.length === 0 ? (
                      <p className={`text-[13.5px] leading-[1.6] py-10 text-center col-span-full ${inkMuted}`}>
                        {language === "mm"
                          ? `"${teamSearch}" နှင့် ကိုက်ညီသော အသင်းနာမည် မတွေ့ပါ။`
                          : `No team matches "${teamSearch}".`}
                      </p>
                    ) : (
                      filteredLeagueGroups.map((group) => (
                        <button
                          key={group.league}
                          type="button"
                          onClick={() => startTransition(() => setActiveTeamLeague(group.league))}
                          className={`cv-auto flex items-center justify-between transition-all duration-150 ${
                            teamViewMode === "grid"
                              ? `flex-col items-center justify-center gap-2 px-3 py-4 rounded-2xl border text-center h-full hover:scale-[1.01] ${
                                  isLight
                                    ? "bg-black/[0.025] border-black/[0.05] hover:bg-black/[0.05]"
                                    : "bg-white/[0.035] border-white/[0.06] hover:bg-white/[0.065]"
                                }`
                              : `w-full px-3 py-3 rounded-xl ${rowHover}`
                          }`}
                        >
                          <span className={`flex items-center gap-3 ${teamViewMode === "grid" ? "flex-col gap-2" : "min-w-0"}`}>
                            <LeagueBadge
                              league={group.league}
                              file={findLeagueBadgeFile(group.league)}
                              size={teamViewMode === "grid" ? 30 : 22}
                              isLight={isLight}
                            />
                            <span
                              className={`text-[14px] font-semibold leading-[1.55] ${inkPrimary} ${
                                teamViewMode === "grid" ? "break-words" : "truncate text-left"
                              }`}
                            >
                              {group.league}
                            </span>
                          </span>
                          <span className="flex items-center gap-2 shrink-0">
                            <span className={`text-[12.5px] font-mono tabular-nums ${inkMuted}`}>
                              {teamSearch
                                ? `${group.teams.length}/${
                                    leagueTeams.find((g) => g.league === group.league)?.teams.length ?? 0
                                  }`
                                : group.teams.length}
                            </span>
                            {teamViewMode === "list" && <ChevronRight className={`w-4 h-4 ${inkMuted} opacity-70`} />}
                          </span>
                        </button>
                      ))
                    )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* open league header */}
                    <div className="liquid-glass-card rounded-2xl flex flex-wrap items-center justify-between gap-2.5 px-4 py-3">
                      <div className="flex items-center gap-3 flex-wrap min-w-0">
                        <button
                          type="button"
                          onClick={() => setActiveTeamLeague("")}
                          className={`inline-flex h-9 items-center gap-1 rounded-full px-3 text-[12.5px] font-medium leading-[1.45] transition-colors ${tonalPill}`}
                        >
                          <ChevronLeft className="w-4 h-4 shrink-0" />
                          <span>{language === "mm" ? "League များ" : "Leagues"}</span>
                        </button>
                        <span className={`flex items-center gap-2 text-[15px] font-bold leading-[1.5] min-w-0 ${inkPrimary}`}>
                          <LeagueBadge
                            league={activeTeamLeague}
                            file={findLeagueBadgeFile(activeTeamLeague)}
                            size={22}
                            isLight={isLight}
                          />
                          <span className="truncate">{activeTeamLeague}</span>
                        </span>
                        <span className={`text-[12.5px] font-mono tabular-nums ${inkMuted}`}>
                          · {activeTeams().length} {language === "mm" ? "သင်း" : "teams"}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openAddTeamModal(activeTeamLeague)}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold leading-[1.45] transition-opacity ${primaryPill}`}
                      >
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        <span>{language === "mm" ? "အသင်းထည့်ရန်" : "Add team"}</span>
                      </button>
                    </div>

                    <div className="liquid-glass-card rounded-2xl p-4 sm:p-5 space-y-3.5">
                      <p className={`text-[12.5px] leading-[1.6] ${inkMuted}`}>
                        {language === "mm"
                          ? "အသင်းတစ်ခုချင်းစီဘေးက ခဲတံပုံလေးနှိပ်ပြီး နာမည်/အတိုကောက် ပြင်နိုင်၊ ဖျက်နိုင်ပါတယ်။"
                          : "Tap the pencil icon next to any team to edit names, aliases, or delete it."}
                      </p>

                      {activeTeams().length === 0 ? (
                        <p className={`text-[13.5px] leading-[1.6] py-8 text-center ${inkMuted}`}>
                          {language === "mm"
                            ? "ဤ League အတွက် အသင်းနာမည် မရှိသေးပါ။"
                            : "No team names in this league yet."}
                        </p>
                      ) : filteredLeagueGroups.length === 0 || filteredLeagueGroups[0].teams.length === 0 ? (
                        <div className="py-8 text-center space-y-3">
                          <p className={`text-[13.5px] leading-[1.6] ${inkMuted}`}>
                            {language === "mm"
                              ? `"${teamSearch}" နှင့် ကိုက်ညီသော အသင်းနာမည် မတွေ့ပါ။`
                              : `No team matches "${teamSearch}".`}
                          </p>
                          {teamSearchText && (
                            <button
                              type="button"
                              onClick={() => setActiveTeamLeague("")}
                              className={`inline-flex h-9 items-center gap-1 rounded-full px-4 text-[12.5px] font-semibold transition-colors ${tonalPill}`}
                            >
                              {language === "mm" ? "လိဂ်အားလုံးထဲ ရှာမည်" : "Search all leagues"}
                            </button>
                          )}
                        </div>
                      ) : (
                        <div
                          key={`${teamViewMode}-${teamSortMode}`}
                          className={`fade-swap ${
                            teamViewMode === "grid" ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2" : "space-y-2"
                          }`}
                        >
                          {filteredLeagueGroups[0].teams.map((team, index) => (
                            <TeamDisplay
                              key={`${team.name}-${index}`}
                              team={team}
                              index={index}
                              league={activeTeamLeague}
                              isLight={isLight}
                              language={language}
                              view={teamViewMode}
                              showLeague={false}
                              badge={getTeamBadge(activeTeamLeague, team.name)}
                              onEdit={() => openEditTeamModal(activeTeamLeague, team)}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
                  </>
                )}
              </div>
            );
          })()}


          {activeTab === "liveScores" && (
            <div className="mx-auto max-w-3xl animate-fadeIn">
              <LiveScores
                isLight={isLight}
                language={language}
                teamFilterSets={liveTeamFilterSets}
              />
            </div>
          )}

          {activeTab === "prediction" && (() => {
            const seen = new Set<string>();
            const marketRows: PredictionMarketRow[] = [];
            const aliasByKey = new Map<
              string,
              { league?: string; leagueEn?: string; homeTeamEn?: string; awayTeamEn?: string }
            >();
            [...mix555Scanned, ...localScanned].forEach((sm) => {
              const keys = [
                `${String(sm.homeTeam || "").trim().toLowerCase()}__${String(sm.awayTeam || "").trim().toLowerCase()}`,
                `${String(sm.homeTeamEn || "").trim().toLowerCase()}__${String(sm.awayTeamEn || "").trim().toLowerCase()}`,
              ];
              const info = {
                league: sm.league || sm.leagueEn,
                leagueEn: sm.leagueEn,
                homeTeamEn: sm.homeTeamEn,
                awayTeamEn: sm.awayTeamEn,
              };
              keys.forEach((k) => {
                if (k !== "__" && !aliasByKey.has(k)) {
                  aliasByKey.set(k, info);
                }
              });
            });

            const pushRow = (row: PredictionMarketRow) => {
              const home = row.homeTeam.trim();
              const away = row.awayTeam.trim();
              if (!home || !away) return;
              const key = `${home.toLowerCase()}__${away.toLowerCase()}`;
              if (seen.has(key)) return;
              seen.add(key);
              marketRows.push({ ...row, homeTeam: home, awayTeam: away });
            };

            // Prefer fresh scan rows over saved compare snapshots (compare can be stale).
            mix555Scanned.forEach((m, idx) => {
              pushRow({
                id: `mix-${m.mix555Id ?? idx}`,
                league: m.league || m.leagueEn,
                leagueEn: m.leagueEn,
                homeTeam: String(m.homeTeam || m.homeTeamEn || ""),
                awayTeam: String(m.awayTeam || m.awayTeamEn || ""),
                homeTeamEn: m.homeTeamEn,
                awayTeamEn: m.awayTeamEn,
                time: m.time,
                startTime: m.startTime,
                handicap: m.handicap,
                awayOdds: m.awayOdds,
                overOdds: m.overOdds,
                underOdds: m.underOdds,
                source: "mix555",
              });
            });

            localScanned.forEach((m, idx) => {
              pushRow({
                id: `loc-${idx}`,
                league: m.league,
                leagueEn: m.leagueEn,
                homeTeam: String(m.homeTeam || ""),
                awayTeam: String(m.awayTeam || ""),
                homeTeamEn: m.homeTeamEn,
                awayTeamEn: m.awayTeamEn,
                time: m.time,
                handicap: m.handicap,
                awayOdds: m.awayOdds,
                overOdds: m.overOdds,
                underOdds: m.underOdds,
                source: "local",
              });
            });

            (result?.matches || []).forEach((m, idx) => {
              const k = `${String(m.homeTeam || "").trim().toLowerCase()}__${String(m.awayTeam || "").trim().toLowerCase()}`;
              const alias = aliasByKey.get(k);
              pushRow({
                id: `cmp-${m.id || idx}`,
                league: alias?.league,
                leagueEn: alias?.leagueEn,
                homeTeam: String(m.homeTeam || ""),
                awayTeam: String(m.awayTeam || ""),
                homeTeamEn: alias?.homeTeamEn,
                awayTeamEn: alias?.awayTeamEn,
                time: m.time,
                handicap: m.local?.handicap || m.online?.handicap,
                awayOdds: m.local?.awayOdds || m.online?.awayOdds,
                overOdds: m.local?.overOdds || m.online?.overOdds,
                underOdds: m.local?.underOdds || m.online?.underOdds,
                source: "compare",
              });
            });

            return (
              <div className="mx-auto max-w-5xl animate-fadeIn">
                <PredictionScreen
                  isLight={isLight}
                  language={language}
                  marketRows={marketRows}
                  geminiApiKey={geminiApiKey}
                />
              </div>
            );
          })()}

          {activeTab === "users" && (
            <UsersAccessPanel
              isLight={isLight}
              language={language}
              members={managedMembers}
              permissions={rolePermissions}
              currentAdminEmail={googleAuthUser?.email ?? null}
              onSaveMembers={handleSaveMembers}
              onSavePermissions={handleSavePermissions}
              onResetPermissions={handleResetPermissions}
            />
          )}

          {activeTab === "broadcast" && (
            <BroadcastNoticePanel
              isLight={isLight}
              language={language}
              notices={broadcastNotices}
              loading={broadcastLoading}
              isAdmin={isBroadcastAdmin}
              signedInEmail={googleAuthUser?.email ?? null}
              onCreate={handleCreateBroadcast}
              onTogglePin={handleToggleBroadcastPin}
              onToggleActive={handleToggleBroadcastActive}
              onDelete={handleDeleteBroadcast}
              onOpenSignIn={() => openSettingsSection("account")}
              alertTemplates={alertTemplates}
              onSaveAlertTemplates={async (next) => {
                const cleaned = next;
                setAlertTemplates(cleaned);
                alertTemplatesRef.current = cleaned;
                saveAlertTemplates(cleaned);
                pushSyncSigRef.current = "";

                let cloudSynced = false;
                if (firebaseUidRef.current) {
                  cloudSynced = await pushAppDataSlot("prefs");
                }

                let pushSynced = false;
                if (pushPrefsRef.current.enabled && !pushPrefsRef.current.desktopFallback) {
                  pushSynced = await ensurePushSubscription({
                    kinds: pushKinds(pushPrefsRef.current),
                    uid: firebaseUidRef.current ?? undefined,
                    templates: cleaned as unknown as Record<string, string>,
                  });
                }

                return cloudSynced || pushSynced;
              }}
            />
          )}

          {activeTab === "userPreview" && (
            <UserAppPreview
              language={language}
              isLight={isLight}
              localRows={localScanned}
              mix555Rows={mix555Scanned}
              mix555History={mix555History}
              localRegistry={leagueTeams}
              mix555Registry={mix555Registry}
              liveFixtures={liveDay?.matches ?? []}
              liveLeagues={liveDay?.leagues ?? []}
              unreadCount={mix555UnreadCount}
              oddsAlertsEnabled={mix555NoticeEnabled}
              matchAlertPrefs={matchAlertPrefs}
              userEmail={googleAuthUser?.email ?? null}
              findLeagueBadgeFile={findLeagueBadgeFile}
              onOpenNotices={() => setMix555NoticeOpen(true)}
              onOpenSettings={() => setActiveTab("settings")}
              onToggleOddsAlerts={toggleMix555NoticeEnabled}
              onToggleMatchAlert={toggleMatchAlertPref}
              onBackToAdmin={() => setActiveTab("dashboard")}
              broadcasts={broadcastNotices}
              dismissedBroadcastIds={dismissedBroadcastIds}
              onDismissBroadcast={handleDismissBroadcast}
            />
          )}

          {activeTab === "settings" && (
            <SettingsView
              isLight={isLight}
              language={language}
              draftLanguage={draftLanguage}
              draftTheme={draftTheme}
              resolvedTheme={resolvedTheme}
              draftFontScale={draftFontScale}
              draftFollowSystemFontSize={draftFollowSystemFontSize}
              systemFontRatio={systemFontExtraRatio}
              systemFontPercent={systemFontPercent}
              draftScanMode={draftScanMode}
              draftLocalScanEngine={draftLocalScanEngine}
              draftMix555NoticeEnabled={draftMix555NoticeEnabled}
              draftMatchAlertPrefs={draftMatchAlertPrefs}
              draftMix555NoticeFilter={draftMix555NoticeFilter}
              draftMix555NoticeSound={draftMix555NoticeSound}
              draftMix555NoticeSoundTone={draftMix555NoticeSoundTone}
              apiProviderKind={draftApiProvider}
              apiProviderSummary={
                draftApiProvider === "openrouter"
                  ? `OpenRouter · ${draftOpenRouterConnections.length} connection${draftOpenRouterConnections.length === 1 ? "" : "s"}`
                  : "Google Gemini API"
              }
              scanLabels={{
                fast: t("scanModeFast"),
                balanced: t("scanModeBalanced"),
                accurate: t("scanModeAccurate"),
                help: t("scanModeHelp"),
                modelsGemini: t("scanModeModels"),
                modelsOpenRouter: t("scanModeModelsOpenRouter"),
              }}
              googleAuthUser={googleAuthUser}
              googleAuthLoading={googleAuthLoading}
              onGoogleSignIn={() => void handleGoogleSheetsSignIn()}
              onGoogleSignOut={requestGoogleSignOut}
              totalNoticesCount={allNotices.length}
              unreadNoticesCount={mix555UnreadCount}
              recentNotices={allNotices}
              onMarkAllRead={markAllMix555NoticesRead}
              onClearAll={clearMix555Notices}
              activeSection={settingsSection}
              onSelectSection={setSettingsSection}
              onChangeDraftLanguage={setDraftLanguage}
              onChangeDraftTheme={setDraftTheme}
              onChangeDraftFontScale={(next) => setDraftFontScale(clampFontScale(next))}
              onChangeDraftFollowSystemFontSize={setDraftFollowSystemFontSize}
              onChangeDraftScanMode={setDraftScanMode}
              onChangeDraftLocalScanEngine={setDraftLocalScanEngine}
              onToggleDraftMix555NoticeEnabled={() => setDraftMix555NoticeEnabled((prev) => !prev)}
              onToggleDraftMatchAlertPref={(key) =>
                setDraftMatchAlertPrefs((prev) => ({ ...prev, [key]: !prev[key] }))
              }
              onChangeDraftMix555NoticeFilter={setDraftMix555NoticeFilter}
              onToggleDraftMix555NoticeSound={() => setDraftMix555NoticeSound((prev) => !prev)}
              onChangeDraftMix555NoticeSoundTone={setDraftMix555NoticeSoundTone}
              pushPrefs={pushPrefs}
              pushSupported={pushSupported}
              pushUnavailableReason={pushUnavailable}
              pushPermission={pushPerm}
              pushBusy={pushBusy}
              pushMessage={pushMessage}
              onTogglePushEnabled={handleTogglePushEnabled}
              onTogglePushKind={handleTogglePushKind}
              onSendTestPush={handleSendTestPush}
              dirty={dirtySettings}
              settingsSavedMsg={settingsSavedMsg}
              onSaveAll={handleSaveAllSettings}
              onDiscardAll={handleDiscardAllSettings}
              apiContent={
                <>
                <div className="liquid-glass-card rounded-[24px] p-4 sm:p-5 space-y-5">
                  {/* Frosted hero status header */}
                  <div
                    className={`flex flex-wrap items-center justify-between gap-3 pb-4 border-b ${
                      isLight ? "border-black/[0.06]" : "border-white/[0.08]"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${
                          draftApiProvider === "gemini"
                            ? isLight
                              ? "bg-black/[0.04] border-black/[0.06] text-[#111113]"
                              : "bg-white/[0.07] border-white/[0.1] text-[#f5f5f7]"
                            : isLight
                            ? "bg-black/[0.04] border-black/[0.06] text-[#111113]"
                            : "bg-white/[0.07] border-white/[0.1] text-[#f5f5f7]"
                        }`}
                      >
                        {draftApiProvider === "gemini" ? (
                          <Sparkles className="h-5 w-5" strokeWidth={1.9} />
                        ) : (
                          <Globe className="h-5 w-5" strokeWidth={1.9} />
                        )}
                      </span>
                      <div className="min-w-0">
                        <h4
                          className={`text-[15.5px] font-bold leading-snug truncate ${
                            isLight ? "text-[#111113]" : "text-[#f5f5f7]"
                          }`}
                        >
                          {draftApiProvider === "gemini" ? "Google Gemini API" : "OpenRouter API"}
                        </h4>
                        <p
                          className={`text-[12px] leading-snug truncate ${
                            isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
                          }`}
                        >
                          {draftApiProvider === "gemini"
                            ? language === "mm"
                              ? "Scan နှင့် AI ခန့်မှန်းချက်အတွက် ပင်မ Key"
                              : "Primary key for scanning and AI predictions"
                            : language === "mm"
                            ? "Multi-key rotation နှင့် အလိုအလျောက် ပြောင်းသုံးစနစ်"
                            : "Multi-key rotation with automatic failover"}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold border tabular-nums ${
                        (draftApiProvider === "gemini"
                          ? Boolean(draftGeminiApiKey.trim() || keyActive)
                          : draftOpenRouterConnections.length > 0)
                          ? isLight
                            ? "bg-[#10B981]/10 text-[#10B981] border-[#10B981]/25"
                            : "bg-[#10B981]/14 text-[#10B981] border-[#10B981]/30"
                          : isLight
                          ? "bg-[#ff9f0a]/10 text-[#9a5200] border-[#ff9f0a]/25"
                          : "bg-[#ff9f0a]/12 text-[#ffd60a] border-[#ff9f0a]/25"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          (draftApiProvider === "gemini"
                            ? Boolean(draftGeminiApiKey.trim() || keyActive)
                            : draftOpenRouterConnections.length > 0)
                            ? "bg-[#10B981]"
                            : "bg-[#ff9f0a]"
                        }`}
                      />
                      {draftApiProvider === "gemini"
                        ? draftGeminiApiKey.trim()
                          ? language === "mm"
                            ? "Custom Key"
                            : "Custom Key"
                          : keyActive
                          ? language === "mm"
                            ? "အဆင်သင့်"
                            : "Active"
                          : language === "mm"
                          ? "Key မရှိသေး"
                          : "No key"
                        : `${draftOpenRouterConnections.length} / ${MAX_OPENROUTER_CONNECTIONS}`}
                    </span>
                  </div>

                  {/* Provider segmented control */}
                  <div>
                    <label
                      className={`block text-[12px] font-semibold mb-2 tracking-[0.01em] ${
                        isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
                      }`}
                    >
                      {t("apiProviderLabel")}
                    </label>
                    <div
                      className={`grid grid-cols-2 gap-1 rounded-full p-1 border ${
                        isLight
                          ? "bg-black/[0.04] border-black/[0.05]"
                          : "bg-white/[0.05] border-white/[0.06]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setDraftApiProvider("gemini");
                          setTestResult(null);
                        }}
                        className={`h-11 sm:h-10 rounded-full text-[13.5px] font-semibold flex items-center justify-center gap-2 transition active:scale-[0.98] ${
                          draftApiProvider === "gemini"
                            ? "liquid-active-item"
                            : isLight
                            ? "text-[#6e6e73] hover:text-[#111113]"
                            : "text-[#8e8e93] hover:text-[#f5f5f7]"
                        }`}
                      >
                        <Sparkles className="w-4 h-4 shrink-0" />
                        <span className="truncate">Gemini</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDraftApiProvider("openrouter");
                          setTestResult(null);
                        }}
                        className={`h-11 sm:h-10 rounded-full text-[13.5px] font-semibold flex items-center justify-center gap-2 transition active:scale-[0.98] ${
                          draftApiProvider === "openrouter"
                            ? "liquid-active-item"
                            : isLight
                            ? "text-[#6e6e73] hover:text-[#111113]"
                            : "text-[#8e8e93] hover:text-[#f5f5f7]"
                        }`}
                      >
                        <Globe className="w-4 h-4 shrink-0" />
                        <span className="truncate">OpenRouter</span>
                      </button>
                    </div>
                  </div>

                  {draftApiProvider === "gemini" ? (
                    <div className="space-y-2.5">
                      <label
                        className={`block text-[13px] font-semibold ${
                          isLight ? "text-[#3a3a3c]" : "text-[#e5e5ea]"
                        }`}
                      >
                        {t("customApiKeyLabel")}
                      </label>
                      <div className="relative">
                        <input
                          type={showApiKey ? "text" : "password"}
                          value={draftGeminiApiKey}
                          onChange={(e) => {
                            setDraftGeminiApiKey(e.target.value);
                            setTestResult(null);
                          }}
                          placeholder="AIza... (blank = server .env)"
                          spellCheck={false}
                          autoComplete="off"
                          className={`prediction-field w-full h-12 rounded-2xl pl-4 pr-14 text-[13.5px] border font-mono outline-none transition ${
                            isLight
                              ? "bg-black/[0.03] border-black/[0.08] text-[#111113] placeholder:text-[#8e8e93] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20 focus:bg-white"
                              : "bg-white/[0.05] border-white/[0.1] text-[#f5f5f7] placeholder:text-[#6e6e73] focus:border-[#10B981]/80 focus:ring-2 focus:ring-[#10B981]/20 focus:bg-white/[0.07]"
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowApiKey(!showApiKey)}
                          aria-label={
                            showApiKey
                              ? language === "mm" ? "API Key ဖျောက်ရန်" : "Hide API key"
                              : language === "mm" ? "API Key ပြရန်" : "Show API key"
                          }
                          title={
                            showApiKey
                              ? language === "mm" ? "ဖျောက်ရန်" : "Hide"
                              : language === "mm" ? "ပြရန်" : "Show"
                          }
                          className={`absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]/50 ${
                            isLight
                              ? "bg-black/[0.06] text-[#111113] hover:bg-black/[0.11]"
                              : "bg-white/[0.1] text-[#f5f5f7] hover:bg-white/[0.17]"
                          }`}
                        >
                          {showApiKey ? (
                            <EyeOff className="h-[18px] w-[18px]" strokeWidth={1.9} />
                          ) : (
                            <Eye className="h-[18px] w-[18px]" strokeWidth={1.9} />
                          )}
                        </button>
                      </div>
                      <p
                        className={`rounded-2xl border px-3.5 py-2.5 text-[12px] leading-relaxed ${
                          isLight
                            ? "bg-black/[0.02] border-black/[0.05] text-[#6e6e73]"
                            : "bg-white/[0.03] border-white/[0.06] text-[#a1a1aa]"
                        }`}
                      >
                        {language === "mm"
                          ? "ကွက်လပ်ထားပါက ဆာဗာ .env ထဲက Key ကို အလိုအလျောက် သုံးမည် (ဖွင့်ထားလျှင်)။"
                          : "Leave blank to automatically use the server .env key when enabled."}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3.5">
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            className={`text-[13px] font-semibold ${
                              isLight ? "text-[#3a3a3c]" : "text-[#e5e5ea]"
                            }`}
                          >
                            OpenRouter / Custom Connections
                          </label>
                          <span
                            className={`text-[11.5px] font-mono tabular-nums px-2.5 py-0.5 rounded-full border ${
                              draftOpenRouterConnections.length > 0
                                ? isLight
                                  ? "bg-[#10B981]/10 text-[#10B981] border-[#10B981]/25"
                                  : "bg-[#10B981]/14 text-[#10B981] border-[#10B981]/30"
                                : isLight
                                ? "bg-black/[0.04] text-[#6e6e73] border-black/[0.08]"
                                : "bg-white/[0.05] text-[#8e8e93] border-white/[0.1]"
                            }`}
                          >
                            {draftOpenRouterConnections.length} / {MAX_OPENROUTER_CONNECTIONS}
                          </span>
                        </div>

                        {draftOpenRouterConnections.length === 0 && !connectionForm && (
                          <div
                            className={`rounded-2xl border border-dashed p-4 text-[12.5px] leading-relaxed ${
                              isLight
                                ? "border-black/[0.14] bg-black/[0.02] text-[#6e6e73]"
                                : "border-white/[0.14] bg-white/[0.03] text-[#a1a1aa]"
                            }`}
                          >
                            {language === "mm"
                              ? "Connection မရှိသေးပါ။ အောက်က ခလုတ်ကိုနှိပ်ပြီး Key + URL + Model ထည့်ပါ။"
                              : "No connections yet. Add a Key, URL, and Model below."}
                          </div>
                        )}

                        {draftOpenRouterConnections.length > 0 && (
                          <div className="space-y-2.5">
                            {draftOpenRouterConnections.map((connection, index) => (
                              <div
                                key={connection.id}
                                className={`rounded-2xl border p-3.5 transition ${
                                  connectionForm?.id === connection.id
                                    ? "border-[#10B981]/45 bg-[#10B981]/[0.08]"
                                    : isLight
                                    ? "border-black/[0.07] bg-black/[0.025]"
                                    : "border-white/[0.08] bg-white/[0.04]"
                                }`}
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span
                                        className={`shrink-0 text-[11px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                                          isLight
                                            ? "bg-white/85 border-black/[0.08] text-[#3a3a3c]"
                                            : "bg-white/[0.08] border-white/[0.1] text-[#e5e5ea]"
                                        }`}
                                      >
                                        #{index + 1}
                                      </span>
                                      <span
                                        className={`truncate text-[13px] font-mono font-semibold ${
                                          isLight ? "text-[#111113]" : "text-[#f5f5f7]"
                                        }`}
                                        title={connection.model}
                                      >
                                        {connection.model}
                                      </span>
                                    </div>
                                    <div
                                      className={`truncate text-[11.5px] font-mono ${
                                        isLight ? "text-[#6e6e73]" : "text-[#a1a1aa]"
                                      }`}
                                    >
                                      {maskApiKey(connection.apiKey)}
                                    </div>
                                    <div
                                      className={`truncate text-[11.5px] font-mono ${
                                        isLight ? "text-[#8e8e93]" : "text-[#8e8e93]"
                                      }`}
                                      title={connection.endpoint}
                                    >
                                      {connection.endpoint}
                                    </div>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openEditConnectionForm(connection)}
                                      title={language === "mm" ? "ပြင်ဆင်ရန်" : "Edit connection"}
                                      aria-label={language === "mm" ? "ပြင်ဆင်ရန်" : "Edit connection"}
                                      className={`inline-flex h-10 w-10 md:h-8 md:w-8 items-center justify-center rounded-full border transition active:scale-95 ${
                                        isLight
                                          ? "border-black/[0.08] bg-white/85 text-[#3a3a3c] hover:bg-black/[0.05]"
                                          : "border-white/[0.1] bg-white/[0.06] text-[#d1d1d6] hover:bg-white/[0.12]"
                                      }`}
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveConnection(connection.id)}
                                      title={language === "mm" ? "ဖျက်ရန်" : "Remove connection"}
                                      aria-label={language === "mm" ? "ဖျက်ရန်" : "Remove connection"}
                                      className={`inline-flex h-10 w-10 md:h-8 md:w-8 items-center justify-center rounded-full border transition active:scale-95 ${
                                        isLight
                                          ? "border-black/[0.08] bg-white/85 text-[#EF4444] hover:bg-[#EF4444]/[0.08]"
                                          : "border-white/[0.1] bg-white/[0.06] text-[#EF4444] hover:bg-[#EF4444]/[0.14]"
                                      }`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {!connectionForm && draftOpenRouterConnections.length < MAX_OPENROUTER_CONNECTIONS && (
                          <button
                            type="button"
                            onClick={openNewConnectionForm}
                            className="liquid-active-item h-11 px-5 rounded-full text-[13.5px] font-semibold inline-flex items-center justify-center gap-1.5 w-full sm:w-auto transition active:scale-[0.98]"
                          >
                            <Plus className="w-4 h-4" />
                            {draftOpenRouterConnections.length === 0
                              ? language === "mm"
                                ? "Connection ထည့်ရန်"
                                : "Add connection"
                              : language === "mm"
                              ? "နောက်တစ်ခု ထပ်ထည့်"
                              : "Add another"}
                          </button>
                        )}

                        <p className={`text-[12px] leading-relaxed ${isLight ? "text-[#6e6e73]" : "text-[#a1a1aa]"}`}>
                          {language === "mm"
                            ? "Key များကို အလှည့်ကျသုံးပြီး တစ်ခုကုန်/ပျက်ပါက နောက်တစ်ခုသို့ အလိုအလျောက် ကူးပြောင်းပေးမည်။"
                            : "Requests rotate across keys and automatically fail over if one is exhausted or invalid."}
                        </p>
                      </div>

                      {connectionForm && (
                        <div
                          className={`space-y-3.5 rounded-[22px] border p-4 ${
                            isLight
                              ? "border-black/[0.09] bg-black/[0.025]"
                              : "border-white/[0.1] bg-white/[0.035]"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <span
                                className={`block text-[14.5px] font-bold ${
                                  isLight ? "text-[#111113]" : "text-[#f5f5f7]"
                                }`}
                              >
                                {connectionForm.id
                                  ? language === "mm"
                                    ? "Connection ပြင်ဆင်ရန်"
                                    : "Edit connection"
                                  : language === "mm"
                                  ? `Connection #${draftOpenRouterConnections.length + 1} အသစ်`
                                  : `New connection #${draftOpenRouterConnections.length + 1}`}
                              </span>
                              <span className={`block mt-0.5 text-[12px] ${isLight ? "text-[#6e6e73]" : "text-[#a1a1aa]"}`}>
                                Key → URL → Model → {language === "mm" ? "စာရင်းထဲထည့်" : "Add to list"}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={closeConnectionForm}
                              aria-label={language === "mm" ? "ပိတ်ရန်" : "Close"}
                              className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition active:scale-95 ${
                                isLight
                                  ? "bg-black/[0.05] text-[#3a3a3c] hover:bg-black/[0.09]"
                                  : "bg-white/[0.08] text-[#d1d1d6] hover:bg-white/[0.14]"
                              }`}
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          <div>
                            <label className={`block text-[12.5px] font-semibold mb-1.5 ${isLight ? "text-[#3a3a3c]" : "text-[#e5e5ea]"}`}>
                              Custom API Key
                            </label>
                            <div className="relative">
                              <input
                                type={showApiKey ? "text" : "password"}
                                value={connectionForm.apiKey}
                                onChange={(e) => updateConnectionForm({ apiKey: e.target.value })}
                                placeholder="sk-or-v1-..."
                                spellCheck={false}
                                autoComplete="off"
                                className={`prediction-field w-full h-12 rounded-2xl pl-4 pr-14 text-[13.5px] border font-mono outline-none transition ${
                                  isLight
                                    ? "bg-white border-black/[0.09] text-[#111113] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20"
                                    : "bg-white/[0.06] border-white/[0.1] text-[#f5f5f7] focus:border-[#10B981]/80 focus:ring-2 focus:ring-[#10B981]/20"
                                }`}
                              />
                              <button
                                type="button"
                                onClick={() => setShowApiKey(!showApiKey)}
                                aria-label={
                                  showApiKey
                                    ? language === "mm" ? "API Key ဖျောက်ရန်" : "Hide API key"
                                    : language === "mm" ? "API Key ပြရန်" : "Show API key"
                                }
                                title={
                                  showApiKey
                                    ? language === "mm" ? "ဖျောက်ရန်" : "Hide"
                                    : language === "mm" ? "ပြရန်" : "Show"
                                }
                                className={`absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]/50 ${
                                  isLight
                                    ? "bg-black/[0.06] text-[#111113] hover:bg-black/[0.11]"
                                    : "bg-white/[0.1] text-[#f5f5f7] hover:bg-white/[0.17]"
                                }`}
                              >
                                {showApiKey ? (
                                  <EyeOff className="h-[18px] w-[18px]" strokeWidth={1.9} />
                                ) : (
                                  <Eye className="h-[18px] w-[18px]" strokeWidth={1.9} />
                                )}
                              </button>
                            </div>
                          </div>

                          <div>
                            <label className={`block text-[12.5px] font-semibold mb-1.5 ${isLight ? "text-[#3a3a3c]" : "text-[#e5e5ea]"}`}>
                              Endpoint URL
                            </label>
                            <input
                              type="url"
                              value={connectionForm.endpoint}
                              onChange={(e) => updateConnectionForm({ endpoint: e.target.value })}
                              placeholder={DEFAULT_OPENROUTER_ENDPOINT}
                              spellCheck={false}
                              className={`prediction-field w-full h-12 rounded-2xl px-4 text-[13.5px] border font-mono outline-none transition ${
                                isLight
                                  ? "bg-white border-black/[0.09] text-[#111113] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20"
                                  : "bg-white/[0.06] border-white/[0.1] text-[#f5f5f7] focus:border-[#10B981]/80 focus:ring-2 focus:ring-[#10B981]/20"
                              }`}
                            />
                          </div>

                          <div>
                            <label className={`block text-[12.5px] font-semibold mb-1.5 ${isLight ? "text-[#3a3a3c]" : "text-[#e5e5ea]"}`}>
                              Model ID
                            </label>
                            <input
                              type="text"
                              value={connectionForm.model}
                              onChange={(e) => updateConnectionForm({ model: e.target.value })}
                              placeholder={DEFAULT_OPENROUTER_MODEL}
                              spellCheck={false}
                              className={`prediction-field w-full h-12 rounded-2xl px-4 text-[13.5px] border font-mono outline-none transition ${
                                isLight
                                  ? "bg-white border-black/[0.09] text-[#111113] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20"
                                  : "bg-white/[0.06] border-white/[0.1] text-[#f5f5f7] focus:border-[#10B981]/80 focus:ring-2 focus:ring-[#10B981]/20"
                              }`}
                            />
                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={handleLoadOpenRouterModels}
                                disabled={modelsLoading || !connectionForm.apiKey.trim()}
                                className={`h-10 px-4 rounded-full text-[12.5px] font-semibold border transition active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed ${
                                  isLight
                                    ? "bg-black/[0.05] border-black/[0.08] text-[#111113] hover:bg-black/[0.09]"
                                    : "bg-white/[0.08] border-white/[0.1] text-[#f5f5f7] hover:bg-white/[0.14]"
                                }`}
                              >
                                {modelsLoading
                                  ? language === "mm"
                                    ? "ဖတ်နေသည်..."
                                    : "Loading..."
                                  : language === "mm"
                                  ? "Model စာရင်းဖတ်"
                                  : "Load models"}
                              </button>
                              {openRouterModels.length > 0 && !modelPickerOpen && (
                                <button
                                  type="button"
                                  onClick={() => setModelPickerOpen(true)}
                                  className={`h-10 px-4 rounded-full text-[12.5px] font-semibold border transition active:scale-[0.98] ${
                                    isLight
                                      ? "bg-black/[0.05] border-black/[0.08] text-[#111113] hover:bg-black/[0.09]"
                                      : "bg-white/[0.08] border-white/[0.1] text-[#f5f5f7] hover:bg-white/[0.14]"
                                  }`}
                                >
                                  {language === "mm" ? "စာရင်းပြန်ဖွင့်" : "Show models"}
                                </button>
                              )}
                            </div>
                            <p className={`mt-2 text-[12px] leading-relaxed ${isLight ? "text-[#6e6e73]" : "text-[#a1a1aa]"}`}>
                              {language === "mm"
                                ? "ပုံ Scan အတွက် (image) အမှတ်အသားပါသော model ကို ရွေးပါ။"
                                : "Pick an (image) model for image scanning."}
                            </p>
                            {openRouterModels.length > 0 && modelPickerOpen && (
                              <div
                                className={`mt-2.5 rounded-2xl border overflow-hidden ${
                                  isLight
                                    ? "bg-white/95 border-black/[0.08]"
                                    : "bg-black/45 border-white/[0.1]"
                                }`}
                              >
                                <div
                                  className={`flex flex-wrap items-center gap-2 p-2.5 border-b ${
                                    isLight ? "border-black/[0.06]" : "border-white/[0.08]"
                                  }`}
                                >
                                  <div className="relative flex-1 min-w-[160px]">
                                    <Search className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none ${isLight ? "text-[#8e8e93]" : "text-[#6e6e73]"}`} />
                                    <input
                                      type="text"
                                      value={modelSearch}
                                      onChange={(e) => setModelSearch(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                          e.preventDefault();
                                          const query = e.currentTarget.value.trim().toLowerCase();
                                          const firstMatch = query
                                            ? openRouterModels.find(
                                                (m) =>
                                                  (!modelVisionOnly || m.vision) &&
                                                  (m.id.toLowerCase().includes(query) ||
                                                    m.name.toLowerCase().includes(query))
                                              )
                                            : filteredOpenRouterModels[0];
                                          if (firstMatch) {
                                            updateConnectionForm({ model: firstMatch.id });
                                            setModelPickerOpen(false);
                                          }
                                        }
                                      }}
                                      placeholder={
                                        language === "mm" ? "Model ရှာရန်..." : "Search models..."
                                      }
                                      className={`prediction-field w-full rounded-xl pl-9 pr-3 py-2 text-[13px] border font-mono outline-none ${
                                        isLight
                                          ? "bg-black/[0.03] border-black/[0.08] text-[#111113]"
                                          : "bg-white/[0.06] border-white/[0.1] text-[#f5f5f7]"
                                      }`}
                                    />
                                  </div>
                                  <div
                                    className={`inline-flex rounded-full p-0.5 text-[12px] font-semibold ${
                                      isLight ? "bg-black/[0.05]" : "bg-white/[0.06]"
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => setModelVisionOnly(false)}
                                      className={`inline-flex min-h-8 items-center px-3 py-1 rounded-full transition ${
                                        !modelVisionOnly
                                          ? "liquid-active-item"
                                          : isLight
                                          ? "text-[#6e6e73] hover:text-[#111113]"
                                          : "text-[#8e8e93] hover:text-[#f5f5f7]"
                                      }`}
                                    >
                                      {language === "mm" ? "အားလုံး" : "All"}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setModelVisionOnly(true)}
                                      className={`inline-flex min-h-8 items-center px-3 py-1 rounded-full transition ${
                                        modelVisionOnly
                                          ? "liquid-active-item"
                                          : isLight
                                          ? "text-[#6e6e73] hover:text-[#111113]"
                                          : "text-[#8e8e93] hover:text-[#f5f5f7]"
                                      }`}
                                    >
                                      image only
                                    </button>
                                  </div>
                                </div>
                                <div className="model-picker-list max-h-56 overflow-y-auto p-1.5">
                                  {filteredOpenRouterModels.length === 0 ? (
                                    <p className={`px-3 py-2 text-[13px] ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                                      {language === "mm" ? "ရှာတွေ့သော Model မရှိပါ" : "No models found"}
                                    </p>
                                  ) : (
                                    filteredOpenRouterModels.map((m) => {
                                      const selected = m.id === connectionForm.model;
                                      return (
                                        <button
                                          key={m.id}
                                          type="button"
                                          title={m.name}
                                          onClick={() => {
                                            updateConnectionForm({ model: m.id });
                                            setModelPickerOpen(false);
                                          }}
                                          onKeyDown={(e) => {
                                            if (e.key === "Enter") {
                                              e.preventDefault();
                                              updateConnectionForm({ model: m.id });
                                              setModelPickerOpen(false);
                                            }
                                          }}
                                          className={`flex min-h-11 md:min-h-0 w-full items-center justify-between gap-2 text-left px-3 py-2 rounded-xl text-[12.5px] font-mono transition ${
                                            selected
                                              ? isLight
                                                ? "bg-[#10B981]/12 text-[#10B981]"
                                                : "bg-[#10B981]/16 text-[#10B981]"
                                              : isLight
                                              ? "text-[#3a3a3c] hover:bg-black/[0.04]"
                                              : "text-[#d1d1d6] hover:bg-white/[0.06]"
                                          }`}
                                        >
                                          <span className="truncate">{m.id}</span>
                                          {m.vision && (
                                            <span
                                              className={`shrink-0 text-[11px] font-sans font-medium px-2 py-0.5 rounded-full ${
                                                isLight
                                                  ? "bg-black/[0.06] text-[#3a3a3c]"
                                                  : "bg-white/[0.09] text-[#d1d1d6]"
                                              }`}
                                            >
                                              image
                                            </span>
                                          )}
                                        </button>
                                      );
                                    })
                                  )}
                                </div>
                                <div
                                  className={`px-3 py-2 border-t text-[11.5px] font-mono tabular-nums ${
                                    isLight ? "border-black/[0.06] text-[#6e6e73]" : "border-white/[0.08] text-[#8e8e93]"
                                  }`}
                                >
                                  {filteredOpenRouterModels.length} / {openRouterModels.length}
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2 pt-1.5">
                            <button
                              type="button"
                              onClick={closeConnectionForm}
                              className={`h-11 px-4 rounded-full text-[13.5px] font-medium transition active:scale-[0.98] ${
                                isLight
                                  ? "bg-black/[0.06] text-[#111113] hover:bg-black/[0.1]"
                                  : "bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.12]"
                              }`}
                            >
                              {language === "mm" ? "ပယ်ဖျက်" : "Cancel"}
                            </button>
                            <button
                              type="button"
                              onClick={handleSaveConnection}
                              disabled={!connectionForm.apiKey.trim() || !connectionForm.model.trim()}
                              className="liquid-active-item h-11 px-5 rounded-full text-[13.5px] font-semibold transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.98]"
                            >
                              {connectionForm.id
                                ? language === "mm" ? "ပြင်ဆင်မှုထည့်" : "Update item"
                                : language === "mm" ? "စာရင်းထဲထည့်" : "Add to list"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* iOS Liquid Glass switch row for Remember API key */}
                  <div
                    className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 ${
                      isLight
                        ? "border-black/[0.06] bg-black/[0.025]"
                        : "border-white/[0.07] bg-white/[0.035]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-[13.5px] font-semibold leading-snug ${
                          isLight ? "text-[#111113]" : "text-[#f5f5f7]"
                        }`}
                      >
                        {language === "mm"
                          ? "ဤစက်တွင် API Key မှတ်ထားမည်"
                          : "Remember API key on this device"}
                      </p>
                      <p
                        className={`mt-0.5 text-[12px] leading-relaxed ${
                          isLight ? "text-[#6e6e73]" : "text-[#a1a1aa]"
                        }`}
                      >
                        {language === "mm"
                          ? "မရွေးပါက Tab ပိတ်သည်အထိသာ သိမ်းထားမည်။"
                          : "Off = stored for this browser tab only."}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={draftRememberApiKey}
                      aria-label={
                        language === "mm"
                          ? "ဤစက်တွင် API Key မှတ်ထားမည်"
                          : "Remember API key on this device"
                      }
                      onClick={() => setDraftRememberApiKey(!draftRememberApiKey)}
                      className={`liquid-switch shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
                        draftRememberApiKey
                          ? "bg-[#10B981]"
                          : isLight
                          ? "bg-black/[0.16]"
                          : "bg-white/[0.2]"
                      }`}
                    >
                      <span className="liquid-switch-thumb" />
                    </button>
                  </div>

                  {testResult && (
                    <div
                      className={`text-[13px] px-4 py-3 rounded-2xl border font-medium ${
                        testResult.ok
                          ? isLight
                            ? "bg-[#10B981]/10 text-[#10B981] border-[#10B981]/30"
                            : "bg-[#10B981]/14 text-[#10B981] border-[#10B981]/35"
                          : isLight
                          ? "bg-[#EF4444]/[0.08] text-[#EF4444] border-[#EF4444]/25"
                          : "bg-[#EF4444]/[0.14] text-[#EF4444] border-[#EF4444]/30"
                      }`}
                    >
                      <div>
                        {testResult.ok ? "✓ " : "✕ "}
                        {testResult.ok ? testResult.message : friendlyErrorText(testResult.message)}
                      </div>
                      {testResult.keys && testResult.keys.length > 0 && (
                        <div className="mt-2 space-y-1 font-mono text-[11.5px] font-normal opacity-95">
                          {testResult.keys.map((key) => (
                            <div key={key.index} className="flex items-start gap-1.5">
                              <span
                                className={
                                  key.ok
                                    ? isLight
                                      ? "text-[#10B981]"
                                      : "text-[#10B981]"
                                    : isLight
                                    ? "text-[#EF4444]"
                                    : "text-[#EF4444]"
                                }
                              >
                                {key.ok ? "✓" : "✕"}
                              </span>
                              <span className="shrink-0">
                                #{key.index}
                                {key.model ? ` · ${key.model}` : ""}
                              </span>
                              <span className="min-w-0 break-words">{key.message}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div
                    className={`flex items-center justify-between gap-2.5 pt-3.5 border-t ${
                      isLight ? "border-black/[0.06]" : "border-white/[0.08]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={handleTestConnection}
                      disabled={testLoading}
                      className="liquid-active-item w-full sm:w-auto h-11 px-5 rounded-full text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]"
                    >
                      <RefreshCw className={`w-4 h-4 ${testLoading ? "animate-spin" : ""}`} />
                      {testLoading
                        ? language === "mm"
                          ? "စမ်းသပ်နေသည်..."
                          : "Testing..."
                        : language === "mm"
                        ? "ချိတ်ဆက်မှု စမ်းသပ်ရန်"
                        : "Test Connection"}
                    </button>
                  </div>
                </div>
                <div className="liquid-glass-card rounded-[24px] p-4 sm:p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className={`text-[15.5px] font-bold leading-snug ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}>
                        555mix API Source
                      </h4>
                      <p className={`text-[12px] leading-snug mt-0.5 ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                        {language === "mm"
                          ? "555mix sync/snapshot API base URL ကို သိမ်းထားနိုင်သည် (ဖျက်မိလျှင် ပြန်မထည့်ရအောင်)။"
                          : "Save the 555mix sync/snapshot API base URL so it won't be lost."}
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold border tabular-nums ${
                        (draftMix555SyncUrl.trim() || MIX555_SYNC_URL_DEFAULT)
                          ? isLight
                            ? "bg-[#10B981]/10 text-[#10B981] border-[#10B981]/25"
                            : "bg-[#10B981]/14 text-[#10B981] border-[#10B981]/30"
                          : isLight
                          ? "bg-[#ff9f0a]/10 text-[#9a5200] border-[#ff9f0a]/25"
                          : "bg-[#ff9f0a]/12 text-[#ffd60a] border-[#ff9f0a]/25"
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${(draftMix555SyncUrl.trim() || MIX555_SYNC_URL_DEFAULT) ? "bg-[#10B981]" : "bg-[#ff9f0a]"}`} />
                      {draftMix555SyncUrl.trim()
                        ? (language === "mm" ? "Saved" : "Saved")
                        : MIX555_SYNC_URL_DEFAULT
                        ? (language === "mm" ? "Default" : "Default")
                        : (language === "mm" ? "မရှိ" : "Empty")}
                    </span>
                  </div>

                  <div>
                    <label className={`block text-[12px] font-semibold mb-2 tracking-[0.01em] ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                      {language === "mm" ? "API Base URL" : "API Base URL"}
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        inputMode="url"
                        value={draftMix555SyncUrl}
                        onChange={(e) => setDraftMix555SyncUrl(e.target.value)}
                        placeholder={MIX555_SYNC_URL_DEFAULT || "https://your-555mix-sync.example"}
                        className={`flex-1 min-w-0 rounded-xl border px-3.5 py-2.5 text-[13px] outline-none transition ${
                          isLight
                            ? "bg-black/[0.035] border-black/[0.08] text-[#111113] placeholder:text-[#8e8e93] focus:border-black/20"
                            : "bg-white/[0.05] border-white/[0.1] text-[#f5f5f7] placeholder:text-[#8e8e93] focus:border-white/25"
                        }`}
                      />
                      {draftMix555SyncUrl.trim() && (
                        <button
                          type="button"
                          onClick={() => setDraftMix555SyncUrl("")}
                          className={`shrink-0 rounded-xl px-3 text-[12px] font-semibold transition ${
                            isLight ? "bg-black/[0.05] text-[#3a3a3c] hover:bg-black/[0.09]" : "bg-white/[0.07] text-[#d1d1d6] hover:bg-white/[0.12]"
                          }`}
                        >
                          {language === "mm" ? "ရှင်း" : "Clear"}
                        </button>
                      )}
                    </div>
                    <p className={`mt-2 text-[11.5px] leading-[1.55] ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                      {MIX555_SYNC_URL_DEFAULT
                        ? (language === "mm"
                          ? `Default (env): ${MIX555_SYNC_URL_DEFAULT}`
                          : `Default (env): ${MIX555_SYNC_URL_DEFAULT}`)
                        : (language === "mm"
                          ? "Env default မရှိပါ။ URL ထည့်ပြီး အပေါ်က Save All နဲ့ သိမ်းပါ။"
                          : "No env default set. Enter a URL and save with Save All above.")}
                    </p>
                  </div>
                </div>
                {isBroadcastAdmin && (
                  <Mix555AdminConfigCard
                    language={language}
                    isLight={isLight}
                    onSaved={() => void pullMix555Ref.current()}
                  />
                )}
                </>
              }
            />
          )}
          </ErrorBoundary>
        </main>
      </div>
      {/* Mobile iPhone-style floating glass capsule Tab Bar */}
      <nav
        aria-label={language === "mm" ? "အောက်ခြေ မီနူး" : "Bottom navigation"}
        className="md:hidden fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 mx-auto max-w-md pointer-events-none"
      >
        <div
          className="pointer-events-auto liquid-glass relative grid grid-cols-5 items-center gap-0.5 rounded-full p-1.5"
          style={
            {
              "--nav-index": [
                "dashboard",
                "scan",
                "compare",
                "liveScores",
                "menu",
              ].indexOf(mobileNavSlot),
            } as React.CSSProperties
          }
        >
          {/* The slab travels between slots; it is not a per-tab background. */}
          <span aria-hidden="true" className="liquid-pill-indicator" />
          {[
            { id: "dashboard" as const, icon: LayoutDashboard, label: "Home", badge: 0, badgeTone: "" },
            { id: "scan" as const, icon: ScanText, label: "Scan", badge: localScanned.length + mix555Scanned.length + onlineScanned.length, badgeTone: "bg-fill text-on-fill" },
            { id: "compare" as const, icon: Scale, label: "Compare", badge: compareDiffCount, badgeTone: "bg-amber-500 text-slate-950" },
            { id: "liveScores" as const, icon: Radio, label: "Live", badge: 0, badgeTone: "" },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                aria-current={active ? "page" : undefined}
                className={`relative z-10 flex h-[52px] flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-semibold transition-[color,transform] duration-200 active:scale-95 ${
                  active
                    ? isLight ? "text-[#111113]" : "text-white"
                    : isLight
                    ? "text-[#6e6e73] hover:text-[#111113]"
                    : "text-[#a1a1a6] hover:text-white"
                }`}
              >
                <span className="relative flex items-center justify-center">
                  <Icon className="h-[20px] w-[20px]" strokeWidth={active ? 2.3 : 1.85} />
                  {item.badge > 0 && (
                    <span
                      className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-mono font-bold leading-4 text-center tabular-nums shadow-[0_1px_3px_rgba(0,0,0,0.4)] ${item.badgeTone}`}
                    >
                      {item.badge > 99 ? "99+" : item.badge}
                    </span>
                  )}
                </span>
                <span className="truncate max-w-full leading-tight tracking-tight">{item.label}</span>
              </button>
            );
          })}
          {(() => {
            const menuActive =
              mobileMenuOpen ||
              activeTab === "prediction" ||
              activeTab === "history" ||
              activeTab === "teamNames" ||
              activeTab === "users" ||
              activeTab === "broadcast" ||
              activeTab === "userPreview" ||
              activeTab === "settings";
            return (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label={language === "mm" ? "ဘေးဘက်ဘား ဖွင့်ရန်" : "Open menu"}
                className={`relative z-10 flex h-[52px] flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-semibold transition-[color,transform] duration-200 active:scale-95 ${
                  menuActive
                    ? isLight ? "text-[#111113]" : "text-white"
                    : isLight
                    ? "text-[#6e6e73] hover:text-[#111113]"
                    : "text-[#a1a1a6] hover:text-white"
                }`}
              >
                <Menu className="h-[20px] w-[20px]" strokeWidth={menuActive ? 2.35 : 1.85} />
                <span className="truncate max-w-full leading-tight tracking-tight">Menu</span>
              </button>
            );
          })()}
        </div>
      </nav>

      {/* Upload Preview Lightbox */}
      {zoomedUpload && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={zoomedUpload.label}
          onClick={() => setZoomedUpload(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-4 backdrop-blur-sm animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl max-h-[90vh] w-full flex flex-col items-center gap-3"
          >
            <div className="w-full flex items-center justify-between text-slate-200 px-1">
              <span className="text-sm font-semibold truncate">{zoomedUpload.label}</span>
              <button
                type="button"
                onClick={() => setZoomedUpload(null)}
                aria-label={language === "mm" ? "ပိတ်ရန်" : "Close preview"}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800/90 text-slate-100 hover:bg-slate-700 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={zoomedUpload.src}
              alt={zoomedUpload.label}
              className="max-h-[80vh] w-auto max-w-full rounded-xl border border-slate-700 object-contain shadow-xl bg-slate-950"
            />
          </div>
        </div>
      )}

      {/* Full-screen home search sheet (phone + tablet, where the greeting
          row shows). Mounted only while open, so the field starts empty and
          autofocuses each time; Escape or the close button dismisses it. */}
      {mobileSearchOpen && (
        <HomeSearchOverlay
          hits={searchHits}
          language={language}
          isLight={isLight}
          onClose={closeMobileSearch}
          onSelect={(hit) => {
            setMobileSearchOpen(false);
            handleSearchSelect(hit);
          }}
        />
      )}

      <TeamEditorModal
        open={teamEditorOpen}
        draft={teamEditorDraft}
        leagues={leagueTeams.map((g) => g.league)}
        isLight={isLight}
        language={language}
        saving={teamEditorSaving}
        signedIn={Boolean(firebaseUid)}
        error={teamEditorError}
        onClose={() => setTeamEditorOpen(false)}
        onSignIn={() => void handleGoogleSheetsSignIn()}
        onSave={(payload) => void handleSaveTeamOverride(payload)}
        onDelete={(payload) => void handleDeleteTeamOverride(payload)}
        onResetOverride={(id) => void handleResetTeamOverride(id)}
        onAutoFill={handleAutoFillTeamEditor}
      />

      <MissingTeamsModal
        open={missingTeamsOpen}
        isLight={isLight}
        language={language}
        loading={missingTeamsLoading}
        saving={missingTeamsSaving}
        signedIn={Boolean(firebaseUid)}
        error={missingTeamsError}
        leagues={leagueTeams.map((g) => g.league)}
        items={missingTeamsRows}
        canSwitchOpenRouter={Boolean(teamProviderInfo?.serverOpenRouterConfigured || openRouterConnections.length > 0)}
        resolveBadgeFile={findLeagueBadgeFile}
        onClose={() => {
          if (!missingTeamsSaving) setMissingTeamsOpen(false);
        }}
        onRetry={() => void handleResolveMissingTeams()}
        onSwitchOpenRouter={() => void handleResolveMissingTeams("openrouter")}
        onSignIn={() => void handleGoogleSheetsSignIn()}
        onToggleItem={(id) =>
          setMissingTeamsRows((prev) =>
            prev.map((row) => (row.id === id ? { ...row, selected: !row.selected } : row))
          )
        }
        onToggleAll={(selected) =>
          setMissingTeamsRows((prev) => prev.map((row) => ({ ...row, selected })))
        }
        onChangeItem={(id, patch) =>
          setMissingTeamsRows((prev) =>
            prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
          )
        }
        onSaveSelected={() => void handleSaveMissingTeams()}
      />

      <ScanAliasModal
        open={Boolean(scanAliasTarget)}
        isLight={isLight}
        language={language}
        saving={aliasSavingKey !== null}
        signedIn={Boolean(firebaseUid)}
        scannedName={scanAliasTarget?.scannedName || ""}
        league={scanAliasTarget?.league || ""}
        groups={leagueTeams}
        resolveBadgeFile={findLeagueBadgeFile}
        onClose={() => {
          if (aliasSavingKey === null) setScanAliasTarget(null);
        }}
        onSignIn={() => void handleGoogleSheetsSignIn()}
        onLinkAlias={(scanned, target, targetLeague) =>
          handleSaveAlias(scanned, target, targetLeague)
        }
        onAddNew={(league, scannedName) => openAddTeamModal(league, scannedName, "")}
        onEditExisting={(league, team) => {
          setScanAliasTarget(null);
          openEditTeamModal(league, team);
        }}
      />

      <LocalScanReviewModal
        open={localScanReviewOpen}
        items={localScanReviewItems}
        autoLinkedPairs={localScanReviewAutoPairs}
        draftRowCount={localScanDraftRows?.length ?? 0}
        rowChecks={localScanRowChecks}
        mix555Options={localScanMix555Options}
        stats={localScanDraftStats}
        saving={localScanReviewSaving}
        signedIn={Boolean(firebaseUid)}
        isLight={isLight}
        language={language}
        onSkip={() => {
          if (!localScanReviewSaving) {
            setLocalScanReviewOpen(false);
            setLocalScanReviewItems([]);
            setLocalScanDraftRows(null);
            setLocalScanDraftStats(null);
            setLocalScanRowChecks([]);
            setLocalScanMix555Options([]);
          }
        }}
        onApprove={(selected, fixes, excluded) =>
          void handleApproveLocalScanReview(selected, fixes, excluded)
        }
      />

      {mix555MoveTarget && (() => {
        const bucket = activeMix555History[mix555MoveTarget.id];
        const opening = bucket?.opening;
        const changes = bucket?.changes ?? [];
        const bodyChanges = changes.filter((c) => c.kind === "body");
        const goalChanges = changes.filter((c) => c.kind === "goal");
        const sideChanges = changes.filter((c) => c.kind === "side");
        const currentBody = bucket?.last?.handicap || "";
        const currentGoal = bucket?.last?.goalLine || "";
        const formatSide = (val: string) =>
          val === "home"
            ? language === "mm"
              ? "အိမ် ↑"
              : "Home ↑"
            : language === "mm"
            ? "ဧည့် ↑"
            : "Away ↑";

        const moveDotClass = (dir: Mix555MoveDirection) =>
          dir === "up"
            ? isLight
              ? "bg-[#10B981]"
              : "bg-[#10B981]"
            : dir === "down"
            ? isLight
              ? "bg-[#EF4444]"
              : "bg-[#EF4444]"
            : isLight
            ? "bg-slate-400"
            : "bg-slate-500";

        const renderSlashedValue = (val: string, className = "text-[12.5px] font-mono tabular-nums leading-tight") => (
          <span
            className={`relative inline-flex items-center justify-center px-0.5 ${className} ${
              isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
            }`}
          >
            {val || "—"}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute -inset-x-0.5 top-1/2 h-[1px] -translate-y-1/2 -rotate-[14deg] rounded-full ${
                isLight ? "bg-black/35" : "bg-white/40"
              }`}
            />
          </span>
        );

        const renderMarketSection = (
          _market: "body" | "goal",
          title: string,
          subtitle: string,
          items: typeof bodyChanges,
          openingValue?: string,
          openingSide?: string
        ) => {
          const lineCls = isLight ? "bg-black/[0.08]" : "bg-white/[0.1]";

          return (
            <section className="flex flex-col">
              <div
                className={`flex items-center justify-between gap-2 pb-2 border-b ${
                  isLight ? "border-black/[0.07]" : "border-white/[0.08]"
                }`}
              >
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                  <span className={`text-[13px] font-bold tracking-tight ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}>
                    {title}
                  </span>
                  <span className={`text-[11px] ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                    {subtitle}
                  </span>
                  {openingValue ? (
                    <span className="inline-flex items-baseline gap-1.5 font-mono tabular-nums">
                      <span className={`text-[12px] font-semibold ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}>{openingValue}</span>
                      {openingSide ? (
                        <span className={`font-sans text-[10px] ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>({openingSide})</span>
                      ) : null}
                    </span>
                  ) : null}
                </div>
                <span
                  className={`shrink-0 font-mono text-[11px] tabular-nums ${
                    isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"
                  }`}
                >
                  {items.length}
                  {language === "mm" ? " ကြိမ်" : "×"}
                </span>
              </div>

              <div className="flex-1">
                {items.length === 0 ? (
                  <p className={`py-6 text-center text-xs ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                    {language === "mm"
                      ? `${title} ကြေးမပြောင်းသေးပါ။`
                      : `No ${title} changes yet.`}
                  </p>
                ) : (
                  <ul className="py-1.5">
                    {items.map((change, idx) => {
                      const dir = mix555MoveDirection(change.from, change.to);
                      const isLatest = idx === 0;
                      const isLast = idx === items.length - 1;
                      return (
                        <li
                          key={`${_market}-${change.at}-${idx}`}
                          className="relative flex items-center justify-between gap-3 py-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="relative flex h-5 w-2 shrink-0 items-center justify-center">
                              {idx > 0 && (
                                <span
                                  aria-hidden="true"
                                  className={`absolute -top-2.5 bottom-1/2 w-px ${lineCls}`}
                                />
                              )}
                              {!isLast && (
                                <span
                                  aria-hidden="true"
                                  className={`absolute top-1/2 -bottom-2.5 w-px ${lineCls}`}
                                />
                              )}
                              <span
                                aria-hidden="true"
                                className={`relative z-10 h-1.5 w-1.5 rounded-full ${moveDotClass(dir)} ${
                                  isLatest ? "scale-125" : "opacity-75"
                                }`}
                              />
                            </span>
                            <div className="flex items-center gap-2 min-w-0 font-mono tabular-nums">
                              {renderSlashedValue(change.from)}
                              <span
                                aria-hidden="true"
                                className={`text-[11px] leading-none ${isLight ? "text-black/25" : "text-white/25"}`}
                              >
                                →
                              </span>
                              <span
                                className={`text-[13.5px] leading-tight whitespace-nowrap ${
                                  isLatest ? "font-bold" : "font-semibold"
                                } ${mix555MoveColorClass(dir)}`}
                              >
                                {change.to || "—"}
                              </span>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 font-mono text-[11px] tabular-nums ${
                              isLatest
                                ? isLight
                                  ? "font-medium text-[#3a3a3c]"
                                  : "font-medium text-[#d1d1d6]"
                                : isLight
                                ? "text-[#8e8e93]"
                                : "text-[#636366]"
                            }`}
                          >
                            {formatMix555ClockFromMs(change.at)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>
          );
        };

        return (
          <div
            role="presentation"
            onClick={() => setMix555MoveTarget(null)}
            className="confirm-dialog-backdrop fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 p-0 md:p-4 backdrop-blur-[3px]"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={language === "mm" ? "555mix ကြေးပြောင်းမှတ်တမ်း" : "555mix odds change history"}
              onClick={(e) => e.stopPropagation()}
              className={`mix555-sheet-panel liquid-glass-sheet flex w-full max-w-none md:max-w-xl max-h-[86dvh] md:max-h-[calc(100dvh-2rem-env(safe-area-inset-top))] flex-col overflow-hidden rounded-t-[28px] md:rounded-3xl ${
                isLight ? "text-[#111113]" : "text-[#f5f5f7]"
              }`}
            >
              {/* Drag handle indicator for mobile bottom sheet */}
              <div className="flex shrink-0 justify-center pt-2.5 pb-1 md:hidden">
                <span
                  aria-hidden="true"
                  className={`h-1 w-10 rounded-full ${isLight ? "bg-[#d1d1d6]" : "bg-[#48484a]"}`}
                />
              </div>

              {/* Clean open header — sits directly on the frosted glass sheet */}
              <div
                className={`flex shrink-0 items-start justify-between gap-3 border-b px-5 pt-2 pb-3.5 md:py-4 ${
                  isLight ? "border-black/[0.06]" : "border-white/[0.07]"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
                    <span className={isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}>
                      {language === "mm" ? "555mix ကြေးပြောင်းမှတ်တမ်း" : "555mix odds history"}
                    </span>
                    {mix555MoveTarget.league && (
                      <>
                        <span aria-hidden="true" className={isLight ? "text-black/20" : "text-white/20"}>·</span>
                        <span className={`truncate ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                          {mix555MoveTarget.league}
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="mt-1 text-[16px] sm:text-lg font-bold leading-snug tracking-tight lg:truncate">
                    {mix555MoveTarget.homeTeam}{" "}
                    <span className={`mx-0.5 font-normal ${isLight ? "text-[#8e8e93]" : "text-[#636366]"}`}>vs</span>{" "}
                    {mix555MoveTarget.awayTeam}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setMix555MoveTarget(null)}
                  aria-label={language === "mm" ? "ပိတ်ရန်" : "Close"}
                  className={`shrink-0 rounded-full p-2 transition ${
                    isLight
                      ? "bg-black/[0.05] text-[#3a3a3c] hover:bg-black/[0.1]"
                      : "bg-white/[0.08] text-[#d1d1d6] hover:bg-white/[0.14]"
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-3.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:pb-5 space-y-5">
                {/* Inline opening odds strip — zero nested boxes or amber tint */}
                {opening && (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 pb-3 border-b text-xs ${
                      isLight ? "border-black/[0.06]" : "border-white/[0.07]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span className={`text-[11px] font-medium ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                        {language === "mm" ? "အထိုင်ကြေး" : "Opening"}
                      </span>
                      <span className="inline-flex items-baseline gap-1.5 font-mono tabular-nums">
                        <span className={`font-sans text-[11px] ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>Body</span>
                        <span className="font-semibold">{opening.handicap || "—"}</span>
                        <span className={`font-sans text-[10px] ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                          ({opening.homeUpper ? (language === "mm" ? "အိမ် ↑" : "H ↑") : (language === "mm" ? "ဧည့် ↑" : "A ↑")})
                        </span>
                      </span>
                      <span className="inline-flex items-baseline gap-1.5 font-mono tabular-nums">
                        <span className={`font-sans text-[11px] ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>Goal</span>
                        <span className="font-semibold">{opening.goalLine || "—"}</span>
                      </span>
                    </div>
                    <span className={`font-mono text-[11px] tabular-nums ${isLight ? "text-[#8e8e93]" : "text-[#636366]"}`}>
                      {formatMix555ClockFromMs(opening.recordedAt)}
                    </span>
                  </div>
                )}

                {changes.length === 0 && !opening ? (
                  <p className={`py-10 text-center text-sm ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                    {language === "mm" ? "ကြေးပြောင်းမှတ်တမ်း မရှိသေးပါ။" : "No odds changes recorded yet."}
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-start">
                      {renderMarketSection(
                        "body",
                        "Body",
                        language === "mm" ? "ဘော်ဒီ" : "Handicap",
                        bodyChanges,
                        opening?.handicap || undefined,
                        opening ? (opening.homeUpper ? (language === "mm" ? "အိမ် ↑" : "H ↑") : (language === "mm" ? "ဧည့် ↑" : "A ↑")) : undefined
                      )}
                      {renderMarketSection(
                        "goal",
                        "Goal",
                        language === "mm" ? "ဂိုးပေါင်း" : "Total",
                        goalChanges,
                        opening?.goalLine || undefined
                      )}
                    </div>

                    {sideChanges.length > 0 && (
                      <section className="pt-1">
                        <div
                          className={`flex items-center justify-between gap-2 pb-2 border-b ${
                            isLight ? "border-black/[0.07]" : "border-white/[0.08]"
                          }`}
                        >
                          <span className={`text-[13px] font-bold tracking-tight ${isLight ? "text-[#111113]" : "text-[#f5f5f7]"}`}>
                            {language === "mm" ? "ဘက်ပြောင်းမှတ်တမ်း" : "Side Flip History"}
                          </span>
                          <span className={`font-mono text-[11px] tabular-nums ${isLight ? "text-[#6e6e73]" : "text-[#8e8e93]"}`}>
                            {sideChanges.length}
                            {language === "mm" ? " ကြိမ်" : "×"}
                          </span>
                        </div>
                        <ul className={`divide-y ${isLight ? "divide-black/[0.05]" : "divide-white/[0.06]"}`}>
                          {sideChanges.map((change, idx) => (
                            <li
                              key={`side-${change.at}-${idx}`}
                              className="flex items-center justify-between gap-2 py-2.5 text-sm"
                            >
                              <span className="flex items-center gap-2 font-medium">
                                {renderSlashedValue(formatSide(change.from), "text-xs font-sans")}
                                <span aria-hidden="true" className={`text-[11px] ${isLight ? "text-black/25" : "text-white/25"}`}>→</span>
                                <span className={`text-[13px] font-semibold ${isLight ? "text-[#111113]" : "text-white"}`}>{formatSide(change.to)}</span>
                              </span>
                              <span className={`shrink-0 font-mono text-[11px] tabular-nums ${isLight ? "text-[#8e8e93]" : "text-[#636366]"}`}>
                                {formatMix555ClockFromMs(change.at)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}
      <Mix555NoticePanel
        open={mix555NoticeOpen}
        isLight={isLight}
        language={language}
        items={allNotices}
        broadcasts={bellBroadcasts}
        enabled={mix555NoticeEnabled}
        matchAlertsEnabled={matchAlertPrefs.enabled}
        filter={mix555NoticeFilter}
        onClose={() => setMix555NoticeOpen(false)}
        onOpenSettings={() => {
          setMix555NoticeOpen(false);
          setActiveTab("settings");
        }}
        onSelectNotice={handleSelectMix555Notice}
        onSelectBroadcast={handleSelectBroadcastFromBell}
        onMarkAllRead={markAllMix555NoticesRead}
      />

      {activeTab === "scan" &&
        scanSubTab === "mix555" &&
        (mix555DateMenuOpen || mix555OrderMenuOpen) &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            <div
              role="presentation"
              onClick={() => {
                setMix555DateMenuOpen(false);
                setMix555OrderMenuOpen(false);
              }}
              className="fixed inset-0 z-30"
            />
            {mix555DateMenuOpen && (
              <div
                ref={mix555MenuPanelRef}
                role="menu"
                aria-label={language === "mm" ? "555mix နေ့စွဲရွေးရန်" : "Select 555mix date"}
                style={
                  mix555MenuAnchor?.menu === "date"
                    ? {
                        left: mix555MenuAnchor.left,
                        top: mix555MenuAnchor.top,
                        width: mix555MenuAnchor.width,
                        maxHeight: mix555MenuAnchor.maxHeight,
                      }
                    : { left: 8, top: 64, width: 232, maxHeight: 288 }
                }
                className={mix555MenuPanelClass}
              >
                <div
                  className={`px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wide ${
                    isLight ? "text-slate-400" : "text-slate-500"
                  }`}
                >
                  {language === "mm" ? "Result မှတ်တမ်း" : "Result history"}
                </div>
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={!mix555IsArchive}
                  onClick={() => void selectMix555Slate(null)}
                  className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition-colors ${
                    !mix555IsArchive
                      ? isLight
                        ? "bg-black/[0.06] text-[#111113]"
                        : "bg-white/[0.12] text-white"
                      : isLight
                      ? "text-slate-700 hover:bg-slate-100"
                      : "text-slate-200 hover:bg-slate-800"
                  }`}
                >
                  <span>{language === "mm" ? "ဒီနေ့ (Live)" : "Today (Live)"}</span>
                  {!mix555IsArchive && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>

                {mix555SlatesLoading && mix555Slates.length === 0 ? (
                  <p className={`px-2.5 py-2 text-center text-[11px] ${isLight ? "text-slate-400" : "text-slate-500"}`}>
                    {language === "mm" ? "ဆွဲယူနေသည်…" : "Loading…"}
                  </p>
                ) : mix555Slates.length <= 1 ? (
                  <p className={`px-2.5 py-2 text-center text-[11px] ${isLight ? "text-slate-400" : "text-slate-500"}`}>
                    {language === "mm" ? "မနေ့က မှတ်တမ်း မရှိသေးပါ။" : "No record yet."}
                  </p>
                ) : (
                  mix555Slates.slice(1, 2).map((slate) => {
                    const active = mix555SelectedSlateId === slate.collectionId;
                    return (
                      <button
                        key={slate.collectionId}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        title={slate.slateDate ? `${slate.slateDate} · ${slate.matchCount}` : undefined}
                        onClick={() => void selectMix555Slate(slate.collectionId)}
                        className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition-colors ${
                          active
                            ? isLight
                              ? "bg-black/[0.06] text-[#111113]"
                              : "bg-white/[0.12] text-white"
                            : isLight
                            ? "text-slate-700 hover:bg-slate-100"
                            : "text-slate-200 hover:bg-slate-800"
                        }`}
                      >
                        <span className="truncate">
                          {language === "mm" ? "မနေ့က" : "Yesterday"}
                          {slate.slateDate ? ` (${slate.slateDate.slice(5)})` : ""}
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          <span className={`font-mono text-[10px] font-normal tabular-nums ${isLight ? "text-slate-400" : "text-slate-500"}`}>
                            {slate.matchCount}
                          </span>
                          {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
            {mix555OrderMenuOpen && (
              <div
                ref={mix555MenuPanelRef}
                role="menu"
                aria-label={language === "mm" ? "အစီအစဉ် ရွေးရန်" : "Select order"}
                style={
                  mix555MenuAnchor?.menu === "order"
                    ? {
                        left: mix555MenuAnchor.left,
                        top: mix555MenuAnchor.top,
                        width: mix555MenuAnchor.width,
                        maxHeight: mix555MenuAnchor.maxHeight,
                      }
                    : { left: 8, top: 64, width: 264, maxHeight: 288 }
                }
                className={mix555MenuPanelClass}
              >
                <div
                  className={`px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wide ${
                    isLight ? "text-slate-400" : "text-slate-500"
                  }`}
                >
                  {language === "mm" ? "စီစဉ်မှု ပုံစံ" : "Sort order"}
                </div>
                {mix555OrderOptions.map((opt) => {
                  const Icon = opt.icon;
                  const active = mix555Order === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      onClick={() => {
                        changeMix555Order(opt.id);
                        setMix555OrderMenuOpen(false);
                      }}
                      className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition-colors ${
                        active
                          ? isLight
                            ? "bg-black/[0.06] text-[#111113]"
                            : "bg-white/[0.12] text-white"
                          : isLight
                          ? "text-slate-700 hover:bg-slate-100"
                          : "text-slate-200 hover:bg-slate-800"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{opt.label}</span>
                      </span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </>,
          document.body
        )}

      {mix555NoticeToast && mix555NoticeToast.items.length > 0 && (() => {
        const first = mix555NoticeToast.items[0];
        const count = mix555NoticeToast.items.length;
        const firstIsMatch = isMatchNoticeItem(first);
        const greenText = isLight ? "text-[#10B981]" : "text-[#10B981]";
        const crimsonText = isLight ? "text-[#EF4444]" : "text-[#EF4444]";
        const warnText = isLight ? "text-[#9a5200]" : "text-[#ffd60a]";
        const firstScoreInfo =
          firstIsMatch && first.kind === "score" ? resolveGoalScoreDisplay(first) : null;
        const dirColor = firstIsMatch
          ? first.kind === "kickoff"
            ? greenText
            : first.kind === "score"
            ? firstScoreInfo?.isMultiSide
              ? warnText
              : firstScoreInfo?.isScoreCorrection
              ? isLight
                ? "text-[#3a3a3c]"
                : "text-[#d1d1d6]"
              : greenText
            : isLight
            ? "text-[#3a3a3c]"
            : "text-[#d1d1d6]"
          : first.kind === "side"
          ? warnText
          : first.direction === "up"
          ? greenText
          : first.direction === "down"
          ? crimsonText
          : warnText;
        const dotColor = firstIsMatch
          ? first.kind === "kickoff"
            ? "bg-[#10B981]"
            : first.kind === "score"
            ? firstScoreInfo?.isMultiSide
              ? "bg-[#ff9f0a]"
              : firstScoreInfo?.isScoreCorrection
              ? isLight
                ? "bg-black/30"
                : "bg-white/35"
              : "bg-[#10B981]"
            : isLight
            ? "bg-black/30"
            : "bg-white/35"
          : first.kind === "side"
          ? "bg-[#ff9f0a]"
          : first.direction === "up"
          ? "bg-[#10B981]"
          : first.direction === "down"
          ? isLight
            ? "bg-[#EF4444]"
            : "bg-[#EF4444]"
          : "bg-[#ff9f0a]";
        return (
          <div
            role="status"
            aria-live="polite"
            className={`liquid-glass-sheet fixed left-3 right-3 sm:left-auto sm:right-5 top-[max(0.75rem,env(safe-area-inset-top))] md:top-auto md:bottom-6 z-50 sm:w-96 rounded-2xl overflow-hidden animate-fadeIn ${
              isLight ? "text-[#111113]" : "text-[#f5f5f7]"
            }`}
          >
            <div className="flex items-start gap-3 px-4 py-3.5">
              <span aria-hidden="true" className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${dotColor}`} />
              <button
                type="button"
                onClick={() => {
                  if (count === 1) {
                    handleSelectMix555Notice(first);
                  } else {
                    setMix555NoticeToast(null);
                    setMix555NoticeOpen(true);
                  }
                }}
                className="min-w-0 flex-1 text-left"
              >
                {count === 1 ? (
                  firstIsMatch ? (() => {
                    const displayTo = firstScoreInfo
                      ? firstScoreInfo.homeScored &&
                        firstScoreInfo.homeTo !== null &&
                        firstScoreInfo.awayTo !== null
                        ? `[${firstScoreInfo.homeTo}] - ${firstScoreInfo.awayTo}`
                        : firstScoreInfo.awayScored &&
                          firstScoreInfo.homeTo !== null &&
                          firstScoreInfo.awayTo !== null
                        ? `${firstScoreInfo.homeTo} - [${firstScoreInfo.awayTo}]`
                        : firstScoreInfo.cleanTo
                      : first.to;
                    const tplVars = {
                      home: first.homeTeam,
                      away: first.awayTeam,
                      league: first.league,
                      from: firstScoreInfo?.cleanFrom || first.from,
                      to: displayTo,
                      score: displayTo || "0 - 0",
                      minute: first.minute ? `${first.minute}'` : "",
                      kind:
                        first.kind === "kickoff"
                          ? language === "mm" ? "ပွဲစ" : "Kick-off"
                          : first.kind === "score"
                          ? firstScoreInfo?.isMultiSide
                            ? language === "mm" ? "ရလဒ်" : "Score"
                            : firstScoreInfo?.isScoreCorrection
                            ? language === "mm" ? "ပြင်ဆင်" : "Corrected"
                            : language === "mm" ? "ဂိုး" : "Goal"
                          : language === "mm" ? "ပွဲပြီး" : "FT",
                    };
                    const tplTitle = renderAlertTemplate(
                      first.kind === "kickoff"
                        ? alertTemplates.kickoffTitle
                        : first.kind === "score"
                        ? alertTemplates.scoreTitle
                        : alertTemplates.finishedTitle,
                      tplVars
                    );
                    const tplBody = renderAlertTemplate(
                      first.kind === "kickoff"
                        ? alertTemplates.kickoffBody
                        : first.kind === "score"
                        ? alertTemplates.scoreBody
                        : alertTemplates.finishedBody,
                      tplVars
                    );
                    return (
                      <>
                        <p className="text-[13.5px] font-bold leading-snug truncate">{tplTitle || `${first.homeTeam} Vs ${first.awayTeam}`}</p>
                        <p className="mt-0.5 text-[12px] font-mono tabular-nums truncate">
                          <span className={dirColor}>{tplBody || first.to || "0 - 0"}</span>
                          <span className="font-sans opacity-60 ml-1.5">
                            · {formatMatchAlertSource(first.source, language)}
                          </span>
                        </p>
                      </>
                    );
                  })() : (() => {
                    const fromFmt =
                      first.kind === "side"
                        ? first.from === "home"
                          ? language === "mm" ? "အိမ် ↑" : "Home ↑"
                          : language === "mm" ? "ဧည့် ↑" : "Away ↑"
                        : first.from || "—";
                    const toFmt =
                      first.kind === "side"
                        ? first.to === "home"
                          ? language === "mm" ? "အိမ် ↑" : "Home ↑"
                          : language === "mm" ? "ဧည့် ↑" : "Away ↑"
                        : first.to || "—";
                    const kindFmt = first.kind === "body" ? "Body" : first.kind === "goal" ? "Goal" : "Side";
                    const tplVars = {
                      home: first.homeTeam,
                      away: first.awayTeam,
                      league: first.league,
                      from: fromFmt,
                      to: toFmt,
                      kind: kindFmt,
                    };
                    const tplTitle = renderAlertTemplate(alertTemplates.oddsTitle, tplVars);
                    const tplBody = renderAlertTemplate(alertTemplates.oddsBody, tplVars);
                    return (
                      <>
                        <p className="text-[13.5px] font-bold leading-snug truncate">{tplTitle || `${first.homeTeam} Vs ${first.awayTeam}`}</p>
                        <p className="mt-0.5 text-[12px] font-mono tabular-nums truncate">
                          <span className={`font-bold ${dirColor}`}>{tplBody || `${fromFmt} → ${toFmt}`}</span>
                        </p>
                      </>
                    );
                  })()
                ) : (
                  <>
                    <p className="text-[13.5px] font-bold leading-snug">
                      {firstIsMatch
                        ? language === "mm"
                          ? `ပွဲစဉ် အသိပေးချက် ${count} ခု အသစ်ရောက်ပါပြီ`
                          : `${count} new match updates`
                        : language === "mm"
                        ? `555mix ကြေးပြောင်းမှု ${count} ခု အသစ်ရောက်ပါပြီ`
                        : `${count} new 555mix odds changes`}
                    </p>
                    <p className="mt-0.5 text-[12px] opacity-70 truncate">
                      {language === "mm" ? "နှိပ်ပြီး စာရင်းအပြည့်ကြည့်ရန်" : "Tap to view all notices"}
                    </p>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setMix555NoticeToast(null)}
                aria-label={language === "mm" ? "ပိတ်ရန်" : "Dismiss"}
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
                  isLight ? "text-[#6e6e73] hover:bg-black/[0.06]" : "text-[#8e8e93] hover:bg-white/[0.1]"
                }`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        );
      })()}
      {liveBroadcastToast && (
        <div
          role="status"
          aria-live="polite"
          className={`liquid-glass-sheet fixed left-3 right-3 sm:left-auto sm:right-5 ${
            mix555NoticeToast
              ? "top-[max(5.5rem,calc(env(safe-area-inset-top)+4.75rem))] md:top-auto md:bottom-28"
              : "top-[max(0.75rem,env(safe-area-inset-top))] md:top-auto md:bottom-6"
          } z-50 sm:w-96 rounded-2xl overflow-hidden animate-fadeIn ${
            isLight ? "text-[#111113]" : "text-[#f5f5f7]"
          }`}
        >
          <div className="flex items-start gap-3 px-4 py-3.5">
            <Megaphone
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                liveBroadcastToast.tone === "alert"
                  ? isLight ? "text-[#EF4444]" : "text-[#EF4444]"
                  : liveBroadcastToast.tone === "important"
                  ? isLight ? "text-[#9a5200]" : "text-[#ffd60a]"
                  : liveBroadcastToast.tone === "promo"
                  ? isLight ? "text-[#10B981]" : "text-[#10B981]"
                  : "opacity-75"
              }`}
            />
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-bold leading-snug break-words">{liveBroadcastToast.title}</p>
              <p className={`mt-0.5 text-[12px] leading-relaxed line-clamp-3 break-words ${isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]"}`}>
                {liveBroadcastToast.body}
              </p>
              {liveBroadcastToast.linkUrl && (
                <a
                  href={liveBroadcastToast.linkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`mt-1.5 inline-flex items-center gap-1 text-[12px] font-semibold underline underline-offset-2 ${isLight ? "text-[#10B981]" : "text-[#10B981]"}`}
                >
                  {language === "mm" ? "ဆက်ကြည့်ရန်" : "Open link"}
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={() => setLiveBroadcastToast(null)}
              aria-label={language === "mm" ? "ပိတ်ရန်" : "Dismiss"}
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
                isLight ? "text-[#6e6e73] hover:bg-black/[0.06]" : "text-[#8e8e93] hover:bg-white/[0.1]"
              }`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
    </>
  );
}
