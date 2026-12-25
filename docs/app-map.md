# App Map — `App.tsx` ဘယ်နေရာမှာ ဘာရှိတယ်

> `src/App.tsx` သည် လိုင်း **၁၀,၃၃၀** ရှိသည်။ UI တစ်ခုလုံး (tab ၇ ခု၊ settings၊ history၊ registry) က ဒီဖိုင်တစ်ခုတည်းထဲမှာ ရှိသည်။
> ဒီဖိုင်က **နေရာရှာရန် index** ဖြစ်သည် — ကုဒ်အစစ်ကို ဖတ်ရန် လမ်းညွှန်။
>
> **အရေးကြီး:** လိုင်းနံပါတ်များသည် `HEAD e2a693f` အလိုက်။ `App.tsx` ပြင်လိုက်ရင် အောက်သို့ ရွေ့သွားမည် — **အမည်ဖြင့် ရှာပါ**၊ လိုင်းနံပါတ်ဖြင့် မမှီပါနဲ့။

---

## ၁။ ဖိုင်ဖွဲ့စည်းပုံ (အပေါ်မှ အောက်)

| လိုင်း | အပိုင်း | ဘာရှိသလဲ |
|---|---|---|
| 1–60 | imports | lucide icons, components, `apiFetch`, libs |
| 108–207 | interfaces | `OddsDetail`, `ScannedMatch`, `MatchComparison`, `ComparisonResult`, `SavedHistoryItem`, `OpenRouterConnection` |
| 215–313 | helper | connection id, storage wrapper, `normalizeRows` |
| 313–460 | helper | `isSet`, `localTimeOnly`, `rowCompletenessScore`, `mergeScannedBatches`, CSV/download |
| 463–700 | components | `PriceChange`, `LiveResult`, `LeagueNameField` |
| 700–860 | helper | `resolveWaterBadges`, `seasonLabel`, `readInitialTheme` |
| 782–830 | types | `TeamName`, `LeagueTeamNames`, `TeamNameSuggestion`, `RegistryMeta` |
| 884–1150 | helper | API key mask/split, `friendlyErrorText`, registry normalize, `findRegistryTeam` |
| 1150–1480 | components | `TeamDisplay`, `DraftAliasAdder` |
| 1471–1480 | type | `ConfirmRequest` |
| **1512** | **`export default function App()` စ** | component စတင် |
| 1512–1990 | **state** | အပိုင်း ၂ ကြည့် |
| 1990–2480 | **effects** | အပိုင်း ၃ ကြည့် |
| 2489–2750 | handlers | connections, API settings, model list, connection test |
| 2753–3070 | handlers | image upload/paste/drop, `executeScan`, `sendScanRequest`, `executeBatchScan` |
| 3071–3410 | handlers | `handleScanLocal`, `handleScanOnline`, `handleScanBoth`, `handleCompareScanned`, `handleMatchFieldChange`, `handleLeagueRename`, `handlePickArrow` |
| 3414–3960 | handlers | `syncTeamNames`, override save/delete/reset, quick add, `handleSaveAlias` |
| 3859–3960 | handlers | `runGenerateTeamSuggestions`, `generateTeamSuggestions` |
| 3968–4260 | handlers | Google sign-in/out, create sheet, suggestions CSV, `saveApprovedTeamSuggestions` |
| 4252–4560 | handlers | copy missing, add/delete row, export scan/compare/history CSV, import backup |
| 4544–4700 | handlers | copy summary, `searchHits` (4598), `handleSearchSelect` (4664) |
| 4846–4900 | useMemo | breadcrumb ခေါင်းစဉ်, tab counter |
| 4964–5300 | JSX shell | `MobileSplashScreen`, `Sidebar`, `GlobalSearch` (header), `ConfirmDialog` |
| **5357** | JSX | **`dashboard`** — Home |
| **6067** | JSX | **`scan`** — Scan Result |
| **7916** | JSX | **`compare`** — Comparison |
| **8236** | JSX | **`history`** — History |
| **8380** | JSX | **`teamNames`** — Team Names |
| **9575** | JSX | **`liveScores`** — Live Scores |
| **9581** | JSX | **`settings`** — Settings |
| 10623–10700 | JSX | `HomeSearchOverlay` (10684), `TeamEditorModal` (10696) |

---

## ၂။ State (111 ခု) — domain အလိုက်

> `useState` ၁၁၁ ခု၊ `useEffect` ၂၈ ခု၊ `useMemo` ၅ ခု။ အားလုံးကို မချရေးပါ — **ဘယ်အုပ်စုက ဘယ်နေရာ** ကို ပြသည်။

### (က) Navigation & layout — `App.tsx:1512–1545`

| State | အလုပ် |
|---|---|
| `activeTab` | `AppTab` — လက်ရှိ tab |
| `mobileMenuOpen` | Sidebar drawer (<md) |
| `sidebarCollapsed` | icon rail (md+) — localStorage `odds_sidebar_collapsed` |
| `isXlViewport` | ≥1280 — header search ပြမလား |
| `splashMinElapsed`, `splashUnmounted` | `MobileSplashScreen` ထိန်းချုပ် |
| `confirmRequest` | `ConfirmDialog` အခြေအနေ |
| `mobileSearchOpen` | `HomeSearchOverlay` — **<1280 တွင်သာ** |

### (ခ) Scan — `App.tsx:1614–1720`

| State | အလုပ် |
|---|---|
| `localImages` / `onlineImages` | base64 data URL array (ပုံတစ်ခုထက်ပို တင်နိုင်) |
| `refImageIdx` | ဘယ်ပုံကို ကြည့်မလဲ |
| `localScanned` / `onlineScanned` | `ScannedMatch[]` — ဖတ်ပြီးသော ဇယား |
| `localBaseline` / `onlineBaseline` | "မူလကြေး သိမ်းမည်" ရဲ့ snapshot — **list အပြင်မှာ** ထားသည် |
| `isEditMode` | ဇယား ပြင်နိုင်တဲ့ mode |
| `prevFieldsOpen` | `Set<number>` — ကြေးအဟောင်း ပြထားတဲ့ row |
| `scanSubTab` | `"local"` \| `"online"` |
| `loadingLocal` / `loadingOnline` / `loadingBoth` / `compareLoading` | လုပ်ငန်း အခြေအနေ |
| `localProgress` / `onlineProgress` / `bothProgress` / `scanElapsed` | အတုအယောင် progress bar + အချိန်အစစ် |
| `localBatchStatus` / `onlineBatchStatus` | `{ current, total }` — ပုံများစွာ scan |
| `dragTarget` | `"local"` \| `"online"` — drag&drop |
| `zoomedUpload` | ပုံ ချဲ့ကြည့် |

### (ဂ) Compare / Result — `App.tsx:1712–1720`

| State | အလုပ် |
|---|---|
| `result` | `ComparisonResult` — compare ရလဒ် |
| `comparisonFilter` | `"all"` \| `"discrepancy"` \| `"matched"` |
| `history` | `SavedHistoryItem[]` — localStorage `odds_saved_history_tables_v3` |

### (ဃ) Team registry — `App.tsx:1720–1900`

| State | အလုပ် |
|---|---|
| `baseLeagueTeams` | `/api/team-names` က လာတဲ့ registry |
| `teamOverrides` | Firestore per-user override |
| `leagueTeams` | **derived** — `mergeTeamRegistry(base, overrides)` (useMemo) |
| `registryMeta` | `{ updatedAt, etag, count }` |
| `registryLoading` / `registryError` | fetch အခြေအနေ |
| `teamEditorOpen` / `teamEditorDraft` | `TeamEditorModal` |
| `teamListLeague` / `teamSearch` / `teamViewMode` | Team Names tab UI |
| `teamSuggestions` / `teamSuggestionsLeague` / `teamSuggestionsSeason` | AI အကြံပြု |
| `activeTeamLeague` | ဖွင့်ထားတဲ့ လိဂ်အပိုင်း (`""` = လိဂ်စာရင်း) |
| `quickAddingKey` / `aliasSavingKey` | တစ်ခုချင်း row ရဲ့ spinner |

### (င) Sheet save — `App.tsx:1755–1800`

| State | အလုပ် |
|---|---|
| `teamSaveMode` | `"auto"` \| `"key"` \| `"open"` — `/api/sheet-status` က ဆုံးဖြတ် |
| `teamSaveToken` / `teamUnlockToken` | အတည်ပြုသော့ |
| `sheetWebAppConfigured` | Apps Script URL ရှိ/မရှိ |
| `teamSaveLoading` / `teamSaveError` / `teamSaveMessage` | dialog အခြေအနေ |

### (စ) Settings — `App.tsx:1552–1610`

| State | အလုပ် |
|---|---|
| `apiProvider` | `"gemini"` \| `"openrouter"` |
| `geminiApiKey` / `openRouterConnections` | user key |
| `draft*` (`draftApiProvider`, `draftGeminiApiKey`, ...) | **မသိမ်းရသေး draft** — Cancel က ဒါကို ဖျက်သည် |
| `rememberApiKey` | localStorage သိမ်းမလား |
| `language` / `theme` / `scanMode` | UI ရွေးချယ်မှု |
| `openRouterModels` / `modelPickerOpen` / `modelSearch` / `modelVisionOnly` | model ရွေးချယ်စနစ် |
| `testResult` / `testLoading` | key စမ်းသပ်မှု |

### (ဆ) Auth & Live — `App.tsx:1755–1780`, `1637`

| State | အလုပ် |
|---|---|
| `googleAuthUser` / `googleAccessToken` | Google account + token |
| `needsAuth` / `isCheckingAuth` / `authNotice` | ဝင်ရန် အခြေအနေ |
| `firebaseUid` | override ရဲ့ ပိုင်ရှင် |
| `liveDay` | ယနေ့ပွဲစဉ် — scan row ဘေးမှာ ရလဒ်ပြ |

---

## ၃။ Effects (၂၈ ခု) — အရေးကြီးဆုံး

| လိုင်း | အလုပ် |
|---|---|
| 1552→ | `mobileSearchOpen` — ≥1280 ရောက်ရင် ပိတ် |
| 1553→ | `activeTab !== "dashboard"` ဖြစ်ရင် search overlay ပိတ် |
| 1772→ | `initGoogleSheetsAuth` subscribe |
| 1795→ | `setApiAuthFailureHandler` — 401 ဆိုရင် sign-out |
| 1815→ | `/api/sheet-status` — auth ပြီးမှ ခေါ် (`didInitialSheetStatusRef`) |
| 1840→ | Google token expiry timer |
| 1868→ | `TEAM_UNLOCK_KEY` ပြန်ဖတ် |
| 1955→ | `scanElapsed` timer (500ms) |
| 1975→ / 1995→ | progress bar အလုပ် (loading ဖြစ်မှ ၁၂% တိုး၊ ≤95) |
| 2098→ | `odds_saved_history_tables_v3` ပြန်ဖတ် |
| 2113→ | registry cache + legacy migration |
| 2146–2170→ | scan rows / baseline ပြန်ဖတ် |
| 2183→ | **555mix poll** — ၆၀ စက္ကန့်တစ်ခါ `MIX555_ENDPOINT` ဆွဲသည်။ `document.visibilityState !== "visible"` ဆိုရင် မခေါ်။ မျက်နှာပြင် ပြန်ပေါ်ရင် (`visibilitychange`) တစ်ခါ ချက်ချင်း ဆွဲသည် |

> **သတိ:** `didInitialTeamSyncRef` / `didInitialSheetStatusRef` — နှစ်ခါ မခေါ်ရန် guard။ ဒါကို ဖျက်ရင် API ကို ထပ်ခါထပ်ခါ ခေါ်မည်။

---

## ၄။ Handlers — ၄၅ ခု

### Settings

| Handler | လိုင်း |
|---|---|
| `handleSaveConnection` | 2489 |
| `handleRemoveConnection` | 2504 |
| `handleSaveApiSettings` | 2522 |
| `handleCancelApiSettings` | 2542 |
| `handleLoadOpenRouterModels` | 2562 |
| `handleTestConnection` | 2608 |

### Scan

| Handler | လိုင်း | အလုပ် |
|---|---|---|
| `applyScanImages` | 2753 | ပုံ list ထည့် |
| `handleImageUpload` / `Paste` / `Drop` | 2782 / 2789 / 2805 | ပုံ လက်ခံ ၃ နည်း |
| `handleClipboardPasteClick` | 2816 | paste ခလုတ် |
| `executeScan` | 2951 | scan တစ်ခု အလုပ်လုပ် |
| `sendScanRequest` | 2952 | `/api/scan-sheet` ခေါ် |
| `executeBatchScan` | 3052 | ပုံများစွာ အစဉ်လိုက် |
| `handleScanLocal` | 3071 | Local scan |
| `handleScanOnline` | 3101 | Online scan |
| `handleScanBoth` | 3131 | နှစ်ခုလုံး **ပြိုင်တွဲ** |
| `handleCompareScanned` | 3186 | `/api/compare-scanned` |
| `handleMatchFieldChange` | 3256 | ဇယား cell ပြင် |
| `handleLeagueRename` | 3287 | လိဂ်အမည် အားလုံး ပြောင်း |
| `handlePickArrow` | 3317 | `↑` ကို ဘယ်/ညာ ရွေး |
| `handleAddMatchRow` | 4268 | row အသစ် |
| `handleDeleteMatchRow` | 4293 | row ဖျက် |

### Registry

| Handler | လိုင်း |
|---|---|
| `syncTeamNames` | 3414 |
| `handleSaveTeamOverride` | 3625 |
| `handleDeleteTeamOverride` | 3671 |
| `handleResetTeamOverride` | 3721 |
| `handleQuickAddMissingTeam` | 3743 |
| `handleSaveAlias` | 3796 |
| `runGenerateTeamSuggestions` | 3859 |
| `generateTeamSuggestions` | 3934 |
| `saveApprovedTeamSuggestions` | 4095 |
| `handleCopyTeamSuggestionsCsv` | 4072 |
| `handleCopyMissingTeams` | 4252 |

### Auth & Sheet

| Handler | လိုင်း |
|---|---|
| `handleGoogleSheetsSignIn` | 3968 |
| `handleGoogleSheetsSignOut` | 4013 |
| `handleCreateGoogleSheet` | 4042 |

### Export / History

| Handler | လိုင်း |
|---|---|
| `handleExportScanCsv` | 4329 |
| `handleExportCompareCsv` | 4376 |
| `handleExportHistoryBackup` | 4444 |
| `handleImportHistoryBackup` | 4467 |
| `handleCopyComparisonSummary` | 4544 |

### Search

| အမည် | လိုင်း | အလုပ် |
|---|---|---|
| `searchHits` (useMemo) | 4598 | `SearchHit[]` — page ၇ + team + scan row + history |
| `handleSearchSelect` | 4664 | ရလဒ် ရွေးရင် သက်ဆိုင်ရာ tab သို့ |

---

## ၅။ Components & Props

### `Sidebar.tsx`

```ts
type AppTab = "dashboard" | "scan" | "compare" | "history"
            | "teamNames" | "liveScores" | "settings";

interface SidebarProps {
  language: "mm" | "en";
  isLight: boolean;
  activeTab: AppTab;
  mobileMenuOpen: boolean;
  onToggleMobile: () => void;      // <md drawer
  onToggleCollapse: () => void;    // md+ icon rail
  onSelect: (tab: AppTab) => void;
  t: (key: string) => string;
  collapsed: boolean;
  scanCount: number; compareCount: number; historyCount: number; teamCount: number;
  apiProvider: "gemini" | "openrouter";
  keyActive: boolean;
  maskedKey: string;
}
```

Nav items: `dashboard`(chevron) · `scan`(emerald) · `compare`(amber) · `history`(neutral) · `teamNames` · `liveScores` · `settings`(chevron)
**Profile block မရှိ** (commit `1d54c81`) — Profile/API key ကို Settings tab တွင်သာ။

### `GlobalSearch.tsx` — **≥1280 only**

```ts
type SearchKind = "page" | "team" | "scan" | "history";
interface SearchHit {
  id: string; kind: SearchKind; tab: AppTab;
  label: string; sub?: string; terms?: string;
  query?: string; scaleSource?: "local" | "online";
}
interface GlobalSearchProps {
  hits: SearchHit[]; language: "mm" | "en"; isLight: boolean;
  onSelect: (hit: SearchHit) => void;
  className?: string; autoFocus?: boolean;
  showShortcutHint?: boolean;   // Ctrl+K keycap + shortcut
}
```
**`GlobalSearch` ကို header တွင် `hidden xl:block w-64 xl:w-80` ဖြင့် ထည့်ထားသည်။** `Ctrl+K` က ဒီနေရာမှာသာ bind ဖြစ်သည်။

### `HomeSearchOverlay.tsx` — **<1280 sheet**

```ts
interface HomeSearchOverlayProps {
  hits: SearchHit[]; language: "mm" | "en"; isLight: boolean;
  onClose: () => void; onSelect: (hit: SearchHit) => void;
}
```
- Quick tiles → grouped results → listbox semantics
- `↑`/`↓`/`Enter`၊ `Escape` (focus restore)၊ Tab trap၊ scroll lock
- Root `bg-[#070b14]` (dark sheet)

### `HomeGreeting.tsx` — **`xl:hidden`**

```ts
{ language: "mm" | "en"; isLight: boolean;
  identity?: string | null;       // Google name
  trailing?: ReactNode; }         // ← Home search icon ဒီမှာ
```
Greeting ကို 60s တစ်ခါ + `visibilitychange`/`focus` မှာ ပြန်စစ်သည်။

### `LiveScores.tsx`

```ts
{ isLight: boolean; language: "mm" | "en"; teamFilterSets?: LiveTeamFilterSets | null }
```
`POLL_MS = 30_000` — ပွဲရှိနေရင် ၃၀ စက္ကန့်။ `KICKOFF_WINDOW_MS = 2min`, `KICKOFF_GRACE_MS = 15min`။
> `App.tsx:9577` တွင် **`teamFilterSets` မပေးဘဲ** ခေါ်ထားသည် — filter chips အတွက် prop လိုအပ်ပါက ဒီနေရာ ချိတ်ရမည်။

### `TeamEditorModal.tsx`

```ts
{ open, draft, leagues, isLight, language, saving, signedIn, error,
  onClose, onSignIn,
  onSave: ({ league, teamName, originalName, aliases, overrideId? }) => void,
  onDelete: ({ league, teamName, originalName, overrideId? }) => void,
  onResetOverride?: (overrideId: string) => void }
```

### `TeamNameField.tsx`

```ts
{ value, onChange, groups: NameFieldGroup[], league, isLight, language,
  inputClassName, placeholder?,          // caller က styling ပေး
  onSaveAlias?: (scannedName, targetName) => void | Promise<void>,
  savingAlias? }
```
> Dropdown ကို **`position: fixed`** ဖြင့် portal လုပ်ထားသည် — ဇယားက `overflow-x-auto` ထဲမှာ ရှိလို့ ဖြတ်ခံရသည်။

### အခြား

| Component | Props အဓိက |
|---|---|
| `ConfirmDialog` | `{ open, title, description, confirmLabel, tone, onConfirm, onCancel }` — `tone: "danger" \| "primary"` |
| `LeagueBadge` | `{ label, size? }` — LiveScore CDN မှ logo |
| `LiveTeamFilterChips` | `{ sets, active, counts, onChange, isLight, language }` |
| `MobileSplashScreen` | `{ language, isLight, minElapsed, onMounted }` |
| `BrandLogo` | `{ size?, className?, title? }` |
| `GoogleSignInButton` | `{ language, isLight, loading, onClick }` |

---

## ၆။ Search — ဘယ် width မှာ ဘယ်ဟာ

| Width | Control | ဖိုင် |
|---|---|---|
| < 768 | Greeting row ရဲ့ search icon → sheet | `HomeGreeting.trailing` + `HomeSearchOverlay` |
| 768–1279 | အတူတူ (header `<GlobalSearch>` မရှိ) | အတူတူ |
| ≥ 1280 | header `GlobalSearch` + `Ctrl+K` | `GlobalSearch` |

**စည်းမျဉ်း:** width တစ်ခုစီမှာ search control **တစ်ခုတည်း** ရှိရမည်။ `xl:hidden` (greeting) ↔ `hidden xl:block` (header) က အဲဒါကို ထိန်းသည်။

---

## ၇။ `src/` lib — export တစ်ခုချင်း

| ဖိုင် | Export အဓိက |
|---|---|
| `apiFetch.ts` | `apiFetch`, `setApiAuthFailureHandler`, `isOwnApiRequest` — Firebase token ပါ fetch wrapper |
| `googleSheetsAuth.ts` | `initGoogleSheetsAuth`, `signInWithGoogleSheets`, `getFirebaseIdToken`, `signOutGoogleSheets`, `getStoredGoogleProfile` |
| `googleSheetsClient.ts` | `extractSpreadsheetId`, `createTeamRegistrySpreadsheet`, `saveTeamNamesViaGoogleSheetsApi` |
| `greeting.ts` | `greetingForHour(hour, language)` |
| `leagueBadges.ts` | `resolveLeagueBadge`, `resolveLeagueBadgeFile`, `leagueMonogram` — CDN `storage.lsmedia1.com` |
| `liveFixtureLink.ts` | `linkScannedFixtures`, `buildLiveTeamNameIndex`, `buildLiveLeagueIndex`, `leaguesLikelySame`, `describeLiveFixture`, `isNonSeniorFixture` |
| `liveTeamFilter.ts` | `buildLiveTeamFilterSets`, `liveMatchMatchesFilter`, `countLiveMatchesForFilter`, `liveNameKey`, `liveNameTokens` |
| `teamOverridesStore.ts` | `subscribeFirebaseUser`, `loadTeamOverrides`, `saveTeamOverride`, `removeTeamOverride`, `readCachedTeamOverrides`, `handleFirestoreError` |
| `mix555.ts` | `MIX555_ENDPOINT`, `MIX555_POLL_INTERVAL_MS`, `adaptMix555Matches`, `applyMix555Poll`, `summarizeMix555Change`, `pruneMix555History`, `formatMix555ClockFromMs`, `normalizeMix555Slates`, `mix555ArchiveScoreDates`, `parseMix555RawMatches` — 555mix JSON → `ScannedMatch[]` + ကြေးရွေ့မှတ်တမ်း (server မဖြတ်၊ browser ကနေ တိုက်ရိုက်) |

## ၈။ `lib/` (server + CLI) — export တစ်ခုချင်း

| ဖိုင် | Export အဓိက |
|---|---|
| `api-keys.ts` | `ApiKeyPool`, `parseApiKeyList`, `keyFingerprint`, `DEFAULT_KEY_COOLDOWN_MS` |
| `firebase-verify.ts` | `verifyFirebaseIdToken`, `resolveFirebaseProjectId`, `AuthTokenError` |
| `gemini-models.ts` | `DEFAULT_GEMINI_MODELS`, `SCAN_MODE_PRESETS`, `resolveScanMode`, `scanModelChain`, `teamNameModelChain`, `pruneRetiredGeminiModels` |
| `flashscore.ts` | `normalizeFlashscoreFeed`, `mergeLiveScorePayloads`, `flashscoreDayOffset`, `flashscoreFeedUrl`, `FLASHSCORE_FEED_BASE` |
| `livescores.ts` | `normalizeLiveScores`, `classifyStatus`, `parseMinute`, `leagueTier`, `filterLiveMatches`, `LIVESCORES_BASE` |
| `myanmar-ocr-fix.ts` | `normalizeMyanmarText`, `normalizeMyanmarDigits`, `comparisonSkeleton`, `myanmarSimilarity`, `findMatchingLeague`, `correctTeamNameWithRegistry`, `applyRegistryAutoCorrection` |
| `odds-math.ts` | `parseOddsLine`, `extractBodyPosition`, `extractGoalPosition`, `evaluateOddsPair`, `matchRowsDeterministically`, `buildDeterministicComparison`, `buildTeamAliasIndex` |
| `openrouter-models.ts` | `modelAcceptsImages`, `loadOpenRouterVisionMap`, `remapToScannableModel`, `isFreeOpenRouterModel`, `applyModelRemaps` |
| `runtime-store.ts` | `checkDistributedRateLimit`, `MemoryRateLimiter`, `ModelHealthTracker`, `resolveKvConfig` |
| `scan-utils.ts` | `normalizeScannedMatches`, `parseOcrPipeText`, `splitPricePair`, `snapshotBaselineRows`, `applyBaselineToScan`, `baselineRowKey`, `normalizeOddsToken`, `stripStrayWeekday`, `cleanClockOnly`, `teamNameKey`, `parseJsonStrict`, `PRICE_FIELDS` |
| `team-name-suggest.ts` | `rankTeamSuggestions`, `resolveNameStatus`, `buildAliasSaveInput`, `MAX_SUGGESTIONS = 6`, `MIN_SCORE = 0.45` |
| `team-names.ts` | `loadRegistry`, `readRegistry`, `validateRegistry`, `resetRegistryCache`, `DEFAULT_REGISTRY_FILE` |
| `team-names-types.ts` | `TeamName`, `LeagueTeamNames`, `TeamNamesRegistry`, `normalizeRegistryText`, `registryKey` |
| `team-overrides.ts` | `mergeTeamRegistry`, `buildTeamOverrideId`, `normalizeTeamOverrideInput`, `findLeagueGroupIndex`, `TEAM_OVERRIDE_LIMITS` |
| `vision-ocr.ts` | `callCloudVisionOcr`, `parseCloudVisionAnnotation` — DOCUMENT_TEXT_DETECTION |

---

## ၉။ Server functions — `server.ts`

| လိုင်း | Function | အလုပ် |
|---|---|---|
| 86 | `buildEffectiveRegistry` | registry + request override တွဲ |
| 171 | `asyncRoute` | async error wrapping |
| 204 | `serverApiKeysAllowed` | `ALLOW_SERVER_API_KEY` |
| 225–250 | `resolveGeminiKeys` / `resolveOpenRouterKeys` | key pool |
| 263–300 | `resolveOpenRouterEndpoint` | SSRF စစ် + allowlist |
| 352–470 | `isBlockedIp`, `assertSafeEndpoint` | private IP ပိတ် |
| 470 | `parseJsonStrict` | JSON ဖတ် (fence ဖြုတ်) |
| 621–660 | `resolveGeminiModels`, `getGeminiModelChain`, `rememberSlowModel` | model chain |
| 693–950 | `callGeminiModel`, `callGeminiWithRetry`, `callGeminiWithKeys` | Gemini ခေါ်ခြင်း |
| 997–1180 | `callOpenRouterModel`, `callOpenRouter` | OpenRouter ခေါ်ခြင်း |
| 1581 | `createRateLimiter` | per-IP rate limit |
| 1618 | `requireFirebaseAuth` | middleware |

### Route ↔ handler

| Route | လိုင်း | Limit |
|---|---|---|
| `GET /api/health` | 1715 | — (auth မလို) |
| `GET /api/team-logo` | 1731 | `teamLogoLimiter` |
| `GET /api/sheet-status` | 1785 | `teamNamesLimiter` |
| `GET /api/team-names` | 1803 | `teamNamesLimiter` · ETag |
| `GET /api/live-scores` | 1853 | `liveScoresLimiter` |
| `GET /api/team-name-providers` | 1905 | — |
| `POST /api/generate-team-names` | 1921 | `teamGenerationLimiter` |
| `POST /api/save-team-names` | 2104 | `teamSheetWriteLimiter` |
| `POST /api/test-connection` | 2265 | `testLimiter` |
| `POST /api/list-models` | 2425 | `testLimiter` |
| `POST /api/scan-sheet` | 2503 | `scanLimiter` 12/min |
| `POST /api/compare-scanned` | 3445 | `compareLimiter` 20/min |
| `GET *` | 3682 | SPA fallback |

---

## ၁၀။ ကုဒ် ပြင်ချင်ရင် — လမ်းညွှန်

| လုပ်ချင်တာ | ပြင်ရမည့်ဖိုင် |
|---|---|
| ကြေးဖတ်ပုံ ပြောင်း | `server.ts` `localPrompt`/`onlinePrompt` → `docs/scan-prompts.md` |
| စာလုံးဖတ်မှား ဖြေရှင်း | `lib/myanmar-ocr-fix.ts` |
| ကြေးတွက်ချက် စကေး | `lib/odds-math.ts` (`score200`) |
| ဇယားကော်လံ ထပ်ထည့် | `ScannedMatchRow` (3 နေရာ: `lib/scan-utils.ts`၊ `src/App.tsx`၊ prompt) |
| Tab အသစ် | `AppTab` (`Sidebar.tsx`) → `App.tsx` state + JSX + `searchHits` |
| Search ရလဒ် အသစ် | `searchHits` (`App.tsx:4598`) |
| ဒီဇိုင်း/animation | `src/index.css` (tokens + `@keyframes`) |
| Layout/breakpoint | `App.tsx` shell + `src/index.css` spacing tokens |
| API route အသစ် | `server.ts` (route + limiter) → `api/index.js` က အလိုအလျောက် ရ |
| Registry ပုံစံ | `data/team-names.txt` → `npm run teams:compile` |
