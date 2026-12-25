# Data Schema — Field တစ်ခုချင်း အဓိပ္ပာယ်

> ဒီဖိုင်က app ထဲ စီးဆင်းနေတဲ့ **data shape တစ်ခုချင်း** ကို ဖော်ပြထားသည်။
> Field အမည်တူရင် type အမည်လည်း အတူတူပဲ — `lib/` က server/CLI/test အတွက်၊ `src/App.tsx` က UI အတွက် (တူညီသော်လည်း သီးခြား declare ထားသည်)။
>
> အားလုံး **string အဖြစ်သာ** သိမ်းသည် (ကြေးက "3 -50" ကဲ့သို့ စာသား)။ ဂဏန်းပြောင်းခြင်းကို `lib/odds-math.ts` ကသာ လုပ်သည်။

---

## ၁။ `ScannedMatchRow` — scan တစ်ကြောင်း

အတိအကျ သတ်မှတ်ချက် — `lib/scan-utils.ts:7`
UI အတွက် မိတ္တူ — `src/App.tsx:118` (`ScannedMatch`, `prevHomeOdds`/`prevOverOdds`/`prevUnderOdds`/`nameCheck`/`nameAltHome`/`nameAltAway` ပိုပါသည်)

| Field | Type | မဖြစ်မနေ | အဓိပ္ပာယ် |
|---|---|---|---|
| `league` | string | ✅ (server) | ပြိုင်ပွဲအမည် — စာရွက်မှာ **time ကော်လံ** ပေါ်မှာ ပုံနှိပ်။ နောက်လိုင်းများသို့ ဆက်သယ်သည်။ UI တွင် optional |
| `time` | string | ✅ | ပွဲချိန်။ Local: `"12:15"`။ Online: `"6:00 PM"` (ရက်စွဲ ဖြုတ်သည်) |
| `homeTeam` | string | ✅ | ဘယ်ဘက်အသင်း — မြန်မာ/English ရိုက်ထားတိုင်း |
| `awayTeam` | string | ✅ | ညာဘက်အသင်း |
| `handicap` | string | ✅ | **Body 1 = Home ၏ Body ကြေး၊ အမြဲ**။ `"1 -70"`, `"= -60"`, `"3 ="`, `"2 -"` |
| `homeOdds` | string | ✅ | Local မှာ **အမြဲ `""`**။ Online မှာ Body 1 နှင့် တူညီ (server က ဖြည့်သည်) |
| `awayOdds` | string | ✅ | **Body 2 = Away ၏ Body ကြေး၊ အမြဲ** |
| `homeHasArrow` | boolean | ✅ | `↑` က Home ဘက်ရှိ။ **`"↑"` သည် team cell ရှေ့မှာ** ပုံနှိပ် |
| `awayHasArrow` | boolean | ✅ | `↑` က Away ဘက်ရှိ။ **`"↑"` သည် Body 2 ရှေ့မှာ** ပုံနှိပ် (အသင်းနာမည်ရှေ့ မဟုတ်) |
| `arrowPicked` | boolean | ✅ | တစ်ဖက်ဖက် `↑` ရှိလျှင် `true` (scan သို့ user ရွေးချယ်မှု) |
| `goalLine` | string | ✅ | **`G ↑` — ဘယ်ဘက်ဆုံးကော်လံ = ဂိုးပေါ် (Over)** |
| `goalDown` | string | ✅ | **`G ↓` — ညာဘက်ဆုံးကော်လံ = ဂိုးအောက် (Under)**။ အကျဉ်းဆုံးကော်လံ — ကျော်လွဲလွယ်သည် |
| `overOdds` | string | ✅ | Local: အမြဲ `""`။ Online: `goalLine` နှင့် တူ |
| `underOdds` | string | ✅ | Local & Online နှစ်မျိုးလုံး **အမြဲ `""`** |
| `prevHandicap` | string | ✅ | 5:30pm update မတိုင်မီ Body 1 — ခြစ်ထားသော အနက်ကြေး |
| `prevAwayOdds` | string | ✅ | မတိုင်မီ Body 2 |
| `prevGoalLine` | string | ✅ | မတိုင်မီ `G ↑` |
| `prevGoalDown` | string | ✅ | မတိုင်မီ `G ↓` |
| `prevHomeOdds` | string | UI သာ | Online အတွက် `prevHandicap` မိတ္တူ |
| `prevOverOdds` / `prevUnderOdds` | string | UI သာ | Online အတွက် `prevGoalLine`/`prevGoalDown` မိတ္တူ |
| `nameCheck` | `"ok"` \| `"diff"` \| `"unchecked"` | UI သာ | ဒုတိယဖတ်ရလဒ် — `diff` ဖြစ်ရင် အနီဖြင့် သတိပေး |
| `nameAltHome` / `nameAltAway` | string | UI သာ | ဒုတိယဖတ်က မတူခဲ့ရင် သူမြင်တာ (user နှိုင်းယှဉ်ရန်) |

### မဖြစ်မနေ လိုက်နာရမည့် စည်းမျဉ်း

1. **`handicap`/`awayOdds` က `↑` နေရာနှင့် မသက်ဆိုင်** — Home/Away အလိုက် အမြဲ။
2. **`goalLine`/`goalDown` က `↑` နှင့် မသက်ဆိုင်** — ကော်လံအတိုင်း အမြဲ။
3. **`G ↑` ကို `G ↓` သို့ မကူးရ**၊ **Body 1 ကို Body 2 သို့ မကူးရ**။
4. **ဗလာ ကော်လံ ကို `""`** — ဂဏန်း ခန့်မှန်း မဖြည့်ရ။
5. **Key အားလုံး ပါရမည်** — key ချန်ထားတာ `""` ထက် ဆိုးသည်။

### Local vs Online — ကွာဟချက်

| | Local (ကြေးစာရွက်) | Online (screenshot) |
|---|---|---|
| `handicap` (Body 1) | နှစ်ဖက်လုံး ပုံနှိပ် | **Home က အပေါ်အသင်းမှသာ** |
| `awayOdds` (Body 2) | နှစ်ဖက်လုံး ပုံနှိပ် | **Away က အပေါ်အသင်းမှသာ** |
| `goalLine` (`G ↑`) | ဘယ်ဘက်ဆုံး Over ကြေး | Line 2 အလယ် Over/Under ကြေး |
| `goalDown` (`G ↓`) | ညာဘက်ဆုံး Under ကြေး | **အမြဲ `""`** |
| `overOdds` | `""` | `= goalLine` |
| `underOdds` | `""` | `""` |
| `prev*` | update ရှိရင် ပြည့် | **အမြဲ `""`** |

> ဒါကြောင့် **Local နှင့် Online ကို ကော်လံတူ တစ်ဇယားအဖြစ် ရေးထားတာ** — compare လုပ်ရလွယ်ဖို့။

---

## ၂။ `/api/scan-sheet` — Request / Response

**Request** (`server.ts:2503`)

```jsonc
{
  "image": "data:image/webp;base64,...",  // သို့ text လိုသည် (တစ်ခုခု)
  "text": "user မှတ်ချက် (≤20,000 chars, optional)",
  "type": "local" | "online",             // မဖြစ်မနေ
  "customApiKey": "...",                  // user ရဲ့ key (optional)
  "apiProvider": "gemini" | "openrouter",
  "scanMode": "fast" | "balanced" | "accurate",
  "teamOverrides": [...]                  // per-user registry ထပ်ဆောင်း
}
```

**ကန့်သတ်:** image ≤ 4.5 MB (data URL အပါး) · text ≤ 20,000 chars · JSON body ≤ 6 MB

**Response**

```jsonc
{
  "scannedMatches": [ /* ScannedMatchRow[] */ ],
  "ocrText": "...",           // Step 1 က ဖတ်ထားတဲ့ စာသား (debug)
  "pipeline": "cloud-vision" | "two-step-fast" | "two-step" | "single-pass",
  "modelUsed": "...",
  "fallbackNote": "...",      // model ကျော်ခဲ့ရင်
  "teamNames": { ... }        // registry snap အချက်အလက်
}
```

---

## ၃။ `/api/compare-scanned` — Request / Response

**Request** (`server.ts:3445`)

```jsonc
{
  "localScanned": ScannedMatchRow[],   // ≤ 300 rows
  "onlineScanned": ScannedMatchRow[],  // ≤ 300 rows
  "customApiKey": "...",
  "apiProvider": "gemini" | "openrouter",
  "language": "mm" | "en",
  "teamOverrides": [...]
}
```

> Row တစ်ခုချင်းကို **field သတ်မှတ်ထားတာသာ** ယူသည် (`league`≤120, `time`≤40, team≤120, odds≤40) — client က ကျန်တာ ထည့်လို့ မရ။

**Response — `ComparisonSummaryOutput`** (`lib/odds-math.ts:58`)

```jsonc
{
  "summary": "မြန်မာ/English အနှစ်ချုပ် စာသား",
  "matches": [ MatchComparisonItem ],
  "stats": { "totalLocal": 0, "matched": 0, "unmatched": 0, "discrepant": 0, "aiMatchedCount": 0 }
}
```

### `MatchComparisonItem` (`lib/odds-math.ts:38`)

| Field | အဓိပ္ပာယ် |
|---|---|
| `id` | ထူးခြားသော key |
| `time` / `homeTeam` / `awayTeam` | တွဲထားသော ပွဲ |
| `local` / `online` | `OddsComparisonDetail` — handicap, homeOdds, awayOdds, goalLine, goalDown, overOdds, underOdds |
| `status` | `"MATCHED"` \| `"UNMATCHED_ONLINE"` |
| `hasDiscrepancy` | ကြေးကွာဟမှု ရှိ/မရှိ |
| `discrepancyNote` | လူဖတ်ရလွယ်သော ရှင်းလင်းချက် |
| `bodyGapWater` | Body ကွာဟချက် — **200-point/goal scale** (10 = 0.05 goal) |
| `goalGapWater` | Goal ကွာဟချက် |
| `bodyAdvantageSide` | `"local"` \| `"online"` \| `"even"` \| `"flip"` |
| `bodyAdvantagePct` | အားသာချက် ရာခိုင်နှုန်း |
| `bodyFavSide` | `"home"` \| `"away"` \| `"level"` — ကြေးအရ ဘယ်ဖက်ကို ပေးထားလဲ |
| `goalAdvantageSide` / `goalAdvantagePct` | Goal အတွက် အလားတူ |
| `matchMethod` | `"exact"` \| `"registry"` \| `"fuzzy"` \| `"ai"` \| `"unmatched"` — ဘယ်လို တွဲခဲ့လဲ |

### ကြေးတွက်ချက် စကေးကန့် — အရေးကြီး

**1 goal = 200 water points** (100% water = 0.5 goal line step)

```
"= -50"   → 0.25 goal
"1 +50"   → 0.75 goal
"1 ="     → 1.00 goal
"= -100"  → 0.50 goal
```

`parseOddsLine()` → `{ raw, format, baseGoals, water, score200, sign }`
`format`: `"myanmar"` \| `"asian"` (Asian: `"-0.75"`, `"0/0.5"`, `"2.5/3"`)

> တွက်ချက်မှု **အားလုံး ကုဒ်ထဲမှာ deterministic** — LLM က ဂဏန်း မတွက်ရ။

---

## ၄။ Team-Names Registry — `data/team-names.json`

`lib/team-names-types.ts`

```ts
type TeamNamesRegistry = {
  schemaVersion: 1;
  updatedAt: string;        // "YYYY-MM-DD"
  leagues: LeagueTeamNames[];
};

type LeagueTeamNames = {
  league: string;           // canonical: "England Premier League"
  leagueAliases: string[];  // ["အင်္ဂလန် ပရီးမီးယားလိဂ်", "EPL"]
  teams: TeamName[];
};

type TeamName = {
  name: string;             // canonical English: "Arsenal"
  aliases: string[];        // ["Arsenal FC", "အာဆင်နယ်", "ဂန်းနားများ"]
};
```

### Normalization — နှိုင်းယှဉ်ချိန် အမြဲ run သည်

```ts
normalizeRegistryText(raw)  // NFC → zero-width ဖျက် → whitespace ချုံ့ → trim
registryKey(raw)            // normalize → toLocaleLowerCase
```

> မြန်မာစာ ကုဒ်ပွိုင့် အစီအစဉ် ကွာခြားမှု (keyboard အလိုက်) ကို NFC + zero-width scrub က ဖြေရှင်းသည်။

### Per-User Override — Firestore (`lib/team-overrides.ts`)

```ts
type TeamOverride = {
  action?: "upsert" | "delete";
  league: string;
  teamName: string;
  aliases: string[];
};
```

- `buildTeamOverrideId(league, teamName)` — document id
- `mergeTeamRegistry(base, overrides)` — base registry ပေါ် override ထပ်သည်
- Firestore path: `users/{uid}/…` — **uid မရှိရင် override မရ**
- Browser cache: `teamOverridesStore.readCachedTeamOverrides(uid)`

---

## ၅။ Live Scores — `lib/livescores.ts`

| Type | Field အဓိက |
|---|---|
| `LiveScoresPayload` | `date`, `leagues[]`, `matches[]` |
| `LiveLeague` | `id`, `name`, `country`, `logo`, `tier` |
| `LiveMatch` | `id`, `home`, `away`, `status`, `minute`, `score`, `kickoff`, `leagueId` |
| `LiveTeam` | `name`, `logo`, `color` |
| `MatchStatus` | `"live"` \| `"scheduled"` \| `"finished"` \| `"other"` |

**Upstream:** `https://prod-cdn-public-api.livescore.com/v1/api/app/date/soccer/{date}`

- Logo base: `https://storage.lsmedia1.com/images/team/medium`
- `leagueTier(country, name)` → `0` (top) \| `1` \| `2`
- `filterLiveMatches()` — အသက်အရွယ် (`isNonSeniorFixture`) ဖြတ်သည်

**Flashscore fallback (`lib/flashscore.ts`):** `/api/live-scores?date=…&fallback=1` မှာ LiveScore မပါတဲ့ ပွဲ (ဥပမာ UAE Pro League U23) ကို Flashscore day feed ကနေ ဖြည့်သည်။ Server ကနေပဲ ခေါ်ပြီး CSP မပြောင်း။ LiveLeague/LiveMatch ပုံစံအတိုင်း normalize လုပ်သည်။ ပွဲတစ်ပွဲချင်း — LiveScore မှာရှိပြီးသား ကလပ်တွဲ/အချိန်တူပွဲကို ဖယ်သည်။ LiveScore မှာ လိဂ်ရှိပြီးသားဖြစ်ရင် (သို့) ထပ်နေတဲ့ပွဲနဲ့ လိဂ်တူမှန်း သိရရင် Flashscore ပွဲကို LiveScore လိဂ် id အောက်မှာ ထည့်သည်။ `fallback` မပါရင် LiveScore response မပြောင်း။

`src/lib/liveFixtureLink.ts` — scan row ↔ fixture တွဲခြင်း
- `linkScannedFixtures()` → `LinkResult { hits[], unmatched[] }`
- `matchMethod` ရဲ့ အလားတူ: exact → registry → fuzzy
- `leaguesLikelySame(a, b)` — လိဂ်နာမည် နှိုင်းယှဉ်
- U23 fixture ကို link pool ထဲထည့်ပြီး row ရဲ့ age group (U23/senior) နဲ့ တူမှသာ တွဲသည် — senior row က U23 side နဲ့ မတွဲ။

---

## ၅.၁။ 555mix Odds — `lib/mix555.ts`

Scan tab ရဲ့ **တတိယ ကော်လံ**။ Local (စာရွက်ဓာတ်ပုံ) နဲ့ Online (screenshot) က OCR ကနေ လာတယ်။ 555mix က **JSON** ကနေ တိုက်ရိုက် လာတယ် — ပုံ မရှိ၊ OCR မဖြတ်။

**Upstream:** `https://api.555mix.com/api/collections/last/all`

| | |
|---|---|
| Auth | မလို |
| CORS | `Access-Control-Allow-Origin: *` — browser ကနေ တိုက်ရိုက် ခေါ်လို့ရ |
| Cache | `no-cache, no-store, must-revalidate` |
| စာရွက်စာတမ်း | **မရှိ** — undocumented public endpoint |

**Sync:** pull က `/api/mix555/snapshot` (Cloudflare D1 ⭢ REST) ကို အရင်စမ်းသည်။ မရ/ပွဲ ၀ ဖြစ်ရင် `MIX555_ENDPOINT` ကို browser ကနေ တိုက်ရိုက်ခေါ်သည်။ Screen မှာ `· Cloud` / `· Direct` ပြသည်။ Worker/D1 code က `workers/mix555/` မှာ။ Server ဘက်မှာ `CF_ACCOUNT_ID`, `CF_D1_DATABASE_ID`, `CF_API_TOKEN` မထည့်ရသေးရင် `/api/mix555/snapshot`, `/api/mix555/teams`, `/api/mix555/aliases` တို့က `503` ပြန်ပြီး app က direct feed + local alias နဲ့ ဆက်အလုပ်လုပ်သည်။

**Archive (မနေ့က):** `/api/mix555/slates`, `/api/mix555/snapshot` က `mix555_matches` ထဲက သိမ်းထားသမျှ ပွဲအားလုံးနဲ့ ပြန်တည်ဆောက်သည် — live feed က ပွဲပြီးလို့ ဖျက်သွားတာတွေလည်း ပါဝင်သည်။ Worker ကလည်း slate snapshot ကို ပွဲအသစ်/ကြေးရွေ့တိုင်း အဟောင်းမဖျက်ဘဲ စုထားသည်။ `slate_date` ကို ISO timestamp ကနေ `YYYY-MM-DD` ပြန်ညှိပြီး မနေ့က archive အတွက် LiveScores/Flashscore FT ရလဒ်ကို ထို day နဲ့ နောက်တစ်နေ့ကနေ ဆွဲသည်။

> Endpoint URL က `MIX555_ENDPOINT` တစ်နေရာတည်းမှာသာ။ ပြောင်းရင် တစ်လိုင်းပဲ။

### Payload

```json
{ "id": "…", "date": "2026-12-22", "completed": false,
  "matches": [ { … } ] }
```

### Match field အဓိပ္ပာယ် (ScannedMatch သို့ ပြောင်းပုံ)

| 555mix field | အနက် | → `ScannedMatch` |
|---|---|---|
| `home.name` / `home.engName` | မြန်မာ / English အသင်းနာမည် | `homeTeam` (မြန်မာ) ၊ `homeTeamEn` |
| `away.name` / `away.engName` | ကွာ | `awayTeam` ၊ `awayTeamEn` |
| `match.league.name` / `.engName` | ပွဲရဲ့ ပြိုင်ပွဲ (fallback `home.league`) | `league` / `leagueEn` |
| `odds` + `price` | **Body line** (ဥပမာ `2 -50`) — `formatMix555Line` | ↑ (Upper) ရှိတဲ့အသင်းရဲ့ ကော်လံ — home Upper ဆို `handicap`၊ away Upper ဆို `awayOdds` |
| `homeUpper` | `↑` က ဘယ်ဘက်/ညာဘက် | `homeHasArrow` / `awayHasArrow` |
| `goalTotal` | **Over လိုင်း** | `goalLine` |
| `goalTotalPrice` | Over ကြေး | `overOdds` |
| `highTax` | `true` = ပွဲကြီး (၅%) ၊ `false` = ပွဲသေး (၈%) | `highTax` |
| `startTime` | ပွဲချိန် | `time` ၊ `startTime` |
| `id` | 555mix ရဲ့ ကိုယ်ပိုင် id | `mix555Id` — ကြေးရွေ့မှတ်တမ်း key |

> `odds`/`price` ကို **string အဖြစ်** သိမ်းသည် (ကျန်တဲ့ scan row အားလုံးနဲ့ တူအောင်)။ ဂဏန်းပြောင်းခြင်းကို `lib/odds-math.ts` ကသာ။

### ကြေးရွေ့မှတ်တမ်း — `Mix555History`

```ts
Mix555History = {
  [mix555Id: string]: {
    count: number;              // total moves ever seen
    lastChangedAt: number;
    changes: { kind: "body" | "goal" | "side"; from: string; to: string; at: number }[];
    opening?: { handicap: string; goalLine: string; homeUpper: boolean; recordedAt: number };
    last: { handicap: string; goalLine: string; homeUpper?: boolean };
  }
}
```

- Poll တစ်ခါ ဆွဲတိုင်း အရင် ကြေးနဲ့ ယှဉ်၊ မတူရင် `changes` ထဲ ထည့်
- `body` = Body line၊ `goal` = goal line၊ `side` = ↑ ဘက်ပြောင်း
- `opening` က ပွဲကို ပထမဆုံးတွေ့ချိန်မှာ lock; **ပွဲတစ်ခုလျှင် အများဆုံး ၂၀** (`pruneMix555History`)
- `summarizeMix555Change()` → `{ count, lastChangedAt }` — badge အတွက်
- `formatMix555ClockFromMs()` → `"14:32"`

### Poll စည်းမျဉ်း

| | |
|---|---|
| ကြာချိန် | **၆၀ စက္ကန့်** (`MIX555_POLL_INTERVAL_MS`) |
| ဘယ်အခါ | app ဖွင့်ထားရင်း **မျက်နှာပြင် မြင်ရနေသရွေ့** — 555mix tab ရွေးထားမှ မဟုတ် |
| မျက်နှာပြင် ကွယ် | ရပ်သည်။ `visibilitychange` ပြန်ပေါ်ရင် ချက်ချင်း တစ်ခါ ဆွဲ |
| Manual | "555mix မှ ဆွဲယူ" ခလုတ် — in-flight guard ပါ |

> Tab ရွေးထားမှ ဆွဲရင် ကြေးရွေ့တာ လွတ်သွားမည်။ ဒီ feature ရဲ့ တန်ဖိုးက "ဘယ်လောက် မကြာခဏ ရွေ့နေလဲ" ဆိုတာမို့ အမြဲ ဆွဲရမည်။

### အစီအစဉ် (sort)

555mix ကော်လံကို နည်းသုံးမျိုးနဲ့ ဖတ်နိုင်တယ်။ Local/Online ကော်လံကို ဒီခလုတ်က မထိပါ။

| Order | အနက် |
|---|---|
| `default` (default) | **မူရင်း** — 555mix feed ပေးပို့တဲ့ အစီအစဉ်အတိုင်း (မစီ) |
| `time` | kick-off အစောဆုံး အရင် — start time မပါတဲ့ row နောက်ဆုံး |
| `headline` | လိဂ်အကြီးတွေ အပေါ်ကို တင်၊ တူတဲ့ band ထဲမှာ kick-off အရ |

**Tier — `mix555LeagueTier(leagueName)`**

`0` = ခေါင်းကြီး (Serie A, England Premier League, UCL, …)၊ `1` = ဒုတိယ band (Turkey Super Lig, England Championship, Portugal Primera Liga, …)၊ `2` = ကျန်။

> Feed ရဲ့ league object မှာ **`country` မပါ**၊ `name` တစ်ခုတည်း။ ဒါကြောင့် tier ကို English အမည် အပြည့်နဲ့ တိုက်တယ် — `"Premier League"` ကို မယုံပါ (Egypt, Belarus, Kazakhstan တို့မှာလည်း ရှိ)၊ `"Egyptian Premier League"` က tier `2`။

**စီပုံ — `orderMix555Rows(rows, order)`**

- `default` → feed order အတိုင်း copy တစ်ခုပြန် (မစီ)
- `time` / `headline` →
  1. tier အတိုးအလှန် (0 → 1 → 2 — `headline` သာ tier စစ်သည်)
  2. tier တူရင် kick-off အစောဆုံး အရင်
  3. kick-off မပါတဲ့ row နောက်ဆုံး
  4. အားလုံး တူရင် feed ရဲ့ မူလ အစီအစဉ် (stable)

> Array ကို မပြောင်း (immutable)၊ row အရေအတွက် မပြောင်း — ဒါကြောင့် editing/arrow-pick/CSV က ညွှန်းတဲ့ index က မျက်နှာပြင်နဲ့ အမြဲ ကိုက်နေတယ်။

**ဘယ်နေရာမှာ စီသလဲ**

| အချိန် | နေရာ |
|---|---|
| Pull/restore | fetch ပြီးချင်း၊ merge/baseline/save မတိုင်မီ (`pullMix555`) |
| App ပြန်ဖွင့် | `odds_mix555_scanned` ကို restore လုပ်တဲ့ block |
| ခလုတ်နှိပ် | `changeMix555Order()` — state + ref + key + list ကို ချက်ချင်း re-sort (refetch မလို) |

**မျက်နှာပြင်**

- `default`, `time`, `headline` သုံးမျိုးလုံးမှာ league header အလိုက် စုပြသည် — header အစီအစဉ်က sort order အတိုင်း။
- league မရှိတဲ့ row က `အထွေထွေလိဂ်` / `General League` အောက်မှာ။
- Row ရဲ့ league badge/flag ကို `resolveScanLeagueBadge()` က LiveScores/registry ကနေ ရှာသည်။

**ခလုတ်**

Dropdown menu (၃ ရွေးချယ်စရာ) — ဖုန်း/desktop နှစ်ခုလုံး `mix555PullBlock` တူတူ။

| မျက်နှာပြင် | နေရာ |
|---|---|
| ဖုန်း/tablet | pull row ထဲ၊ pull ခလုတ်ဘေး |
| Desktop | tab toggle အောက် ကိုယ်ပိုင် row |

### မဖြစ်မနေ စည်းမျဉ်း

1. **OCR ကို မထိရ** — endpoint ကျိုး/ပြောင်း/ပိတ်ရင် Local နဲ့ Online scan ဆက်အလုပ်လုပ်ရမည်။ Error ကို 555mix tab မှာသာ ပြမည်၊ scan data ကို မဖျက်ရ။
2. **အသင်းနာမည် မပြင်ရ** — 555mix ရဲ့ မြန်မာ/English ကို အတိုင်း သိမ်း။ alias ဖြေရှင်းတာကို `matchRowsDeterministically` က လုပ်ပြီးသား။
3. **Badge က 555mix tab မှာသာ** — history key က `mix555Id`၊ Local/Online row မှာ မပါ။
4. **Endpoint တစ်နေရာတည်း** — `MIX555_ENDPOINT`။
5. **LiveScores နာမည်ကွဲမှု** — `mix555CatalogToRegistry()` က `MIX555_LIVE_LEAGUE_NAMES` / `MIX555_LIVE_TEAM_NAMES` ကနေ လိဂ်/အသင်းနာမည်ကို LiveScores နာမည်ပြောင်းပြီး **link registry** ထဲမှာသာ ထည့်သည်။ Row ပေါ်မှာ 555mix နာမည်အတိုင်း ပြသည်။
6. **555mix Catalog** — `/api/mix555/teams` (D1) က cloud catalog နဲ့ `mix555Scanned` ကနေ `buildMix555Catalog` တည်ဆောက်တဲ့ live catalog ကို `mergeMix555Catalogs` ဖြင့် ပေါင်းသည်။ Dedup key က NFKC/အသံသင်္ကေတ/ပုဒ်ဖြတ်သင်္ကေတ နဲ့ FC/AFC/CF စတဲ့ အသင်းရှေ့/အနောက်စကားလုံးများကို ဖျောက်ထားသည်။ Custom alias ကို `odds_mix555_team_aliases_v1` (team-only key) မှာ သိမ်းပြီး ဝင်ရောက်ထားရင် `GET/PUT /api/mix555/aliases` ကတဆင့် D1 `mix555_meta (key='team_aliases')` နဲ့ device အားလုံးသို့ sync လုပ်သည်။

**555mix Team Names နှင့် Link အခြေအနေ**

- **New today** — `firstSeenAt` က Myanmar ရက်စွဲနဲ့ တွက်သည်။ D1 မရတဲ့ fallback တွင် device ရဲ့ ပထမဆုံးတွေ့ချိန်ကို `odds_mix555_first_seen_v1` မှာ သိမ်းထားသဖြင့် poll တိုင်း အသင်းအားလုံး "အသစ်" မဖြစ်တော့ပါ။ ပထမဆုံးအကြိမ် baseline မရှိသေးရင် လက်ရှိအသင်းများကို ယမန်နေ့အဖြစ် သတ်မှတ်ပြီး နောက်မှရောက်လာတဲ့အသင်းကိုသာ "အသစ်" ပြသည်။
- **Alias key** — `mix555TeamAliasKey()` က အသင်းနာမည်တစ်ခုတည်းကို ယူသည် (`FC`/punctuation စသည်ဖြင့် normalize)။ League နာမည်ပြောင်းလည်း alias မပျောက်ပါ။ ဟောင်း `league::team` key များကို load ချိန်တွင် `migrateMix555CustomAliases()` က အလိုအလျောက် ပြောင်းပေးသည်။
- **Sync** — Sign-in ဝင်ထားရင် alias ကို D1 `mix555_meta` မှာ သိမ်းပြီး device အားလုံးမှာ ရသည်။ D1 မရ/offline ဆိုရင် localStorage copy ဆက်သုံးသည်။
- **Teams panel** — အသင်းတစ်သင်းစီတွင် `Linked` / `Unlinked` / `No live data` badge၊ ကိုက်နေတဲ့ LiveScores နာမည်နှင့် မကိုက်ရင် အကြောင်းပြချက်ပြသည်။ Unlinked ဖြစ်ပြီး နာမည်တူ/နီးစပ်တဲ့ LiveScores အသင်းရှိရင် အကြံပြုချက်ကို နှိပ်ရုံနဲ့ alias အဖြစ် သိမ်းပြီး ချိတ်နိုင်သည်။
- **အသင်းအသစ်ရောက်လာလျှင်** — 555mix tab ပေါ် `+N` badge နှင့် panel summary မှာ ပြပြီး initial load ပြီးနောက် အသင်း/လိဂ်အသစ်ဝင်လာရင် toast ပြသည်။

---

## ၆။ `src/App.tsx` — localStorage Keys

| Key | Value | အသုံး |
|---|---|---|
| `odds_app_settings` | JSON — provider, model, scanMode, language, theme | Settings |
| `odds_app_secrets` | JSON — API keys (**"Remember" ရွေးမှ localStorage၊ မဟုတ်ရင် sessionStorage**) | Settings |
| `odds_team_names_cache_v3` | JSON — registry + ETag | Registry cache |
| `odds_team_names_v2` | JSON — legacy (cache မရှိရင် read) | Migration |
| `odds_sidebar_collapsed` | `"1"` | Sidebar |
| `odds_team_view_mode` | `"list"` \| `"grid"` | Team Names tab |
| `odds_team_save_mode` | `"auto"` \| `"key"` \| `"open"` | Sheet save |
| `odds_team_sheet_unlock_v1` | token (`u1.…`) | Sheet save (unlock) |
| `odds_team_sheet_web_app_url` | URL | Apps Script |
| `odds_google_spreadsheet_ref` | URL / id | Google Sheets |
| `odds_saved_history_tables_v3` | JSON — `SavedHistoryItem[]` | History tab |
| `odds_local_scanned` | JSON — `ScannedMatch[]` | Scan tab |
| `odds_online_scanned` | JSON — `ScannedMatch[]` | Scan tab |
| `odds_local_baseline` | JSON — `ScannedMatch[]` | Baseline (မူလကြေး) |
| `odds_online_baseline` | JSON — `ScannedMatch[]` | Baseline |
| `odds_mix555_scanned` | JSON — `ScannedMatch[]` | Scan tab — 555mix column |
| `odds_mix555_baseline` | JSON — `ScannedMatch[]` | Baseline — 555mix column |
| `odds_mix555_history` | JSON — `Mix555History` (match id → `{ changes[] }`) | ကြေးရွေ့မှတ်တမ်း (ပွဲတစ်ခုလျှင် အများဆုံး ၂၀) |
| `odds_mix555_order` | `"default"` \| `"time"` \| `"headline"` (default `"default"`) | 555mix ကော်လံ အစီအစဉ် |
| `odds_mix555_team_aliases_v1` | JSON — `Record<aliasKey, string[]>` (team-only key) | 555mix Team Names custom aliases (local fallback, D1 နဲ့ sync) |
| `odds_mix555_team_aliases_updated_at_v1` | timestamp (ms) | Last alias edit time — server/local conflict ဆုံးဖြတ်ရန် |
| `odds_mix555_first_seen_v1` | JSON — `Record<league::team, number>` | Fallback mode တွင် အသင်းတစ်သင်းကို ပထမဆုံးတွေ့ချိန် |

> **အရေးကြီး:** ကြေးဒေတာ (scan rows, comparison, baseline) က **browser ထဲသာ**။ Server/DB သို့ မပို့။ Firebase ကို **override + auth** အတွက်သာ သုံးသည်။

### Storage helper

```ts
safeSetLocalStorage(key, value): boolean    // quota error ကို event ပစ်
safeSetSessionStorage(key, value): boolean
scheduleLocalStorageWrite(key, value, delay) // debounce 400ms
flushScheduledStorageWrites()
```

Quota ပြည့်ရင် `odds-storage-error` event ကို window ပေါ် ပစ်သည် → UI toast။

---

## ၇။ `SavedHistoryItem`

```ts
{
  id: string;
  date: string;
  summary: string;
  count: number;
  result: ComparisonResult;      // §3 တစ်ခုလုံး
  localScanned: ScannedMatch[];  // ပြန်ဖွင့်ရန်
  onlineScanned: ScannedMatch[];
}
```

History backup/restore — `handleExportHistoryBackup()` / `handleImportHistoryBackup()`

---

## ၈။ Baseline — "မူလကြေး သိမ်းမည်"

`lib/scan-utils.ts`

```ts
snapshotBaselineRows(rows)              // deep copy သိမ်း
applyBaselineToScan(rows, baseline)     // scan အသစ်ပေါ် မူလကြေး တွဲ
baselineRowKey(row)                     // league+time+teams
splitPricePair(raw)                     // "~~old~~ new" → { current, prev }
```

**`~~` ပုံစံ:** Step 1 OCR က ကြေးနှစ်ခုကို `~~2 +60~~ 2 +80` (ခြစ်ထား → အသစ်) အနေဖြင့် ရေးသည်။ `splitPricePair()` က ခွဲပြီး `current` ကို `handicap`၊ `prev` ကို `prevHandicap` ထဲ ထည့်သည်။

---

## ၉။ Scan Mode Presets

`lib/gemini-models.ts`

```ts
SCAN_MODE_PRESETS = {
  fast:      { models: [lite → 3.6],          thinkingLevel: "minimal", runNameCheck: false },
  balanced:  { models: [lite → 3.6 → 3.8],    thinkingLevel: "minimal", runNameCheck: true },
  accurate:  { models: [3.8 → 3.6 → lite],    thinkingLevel: "medium",  runNameCheck: true }
}
```

| Preset | Step 1 budget | အသုံး |
|---|---|---|
| `fast` | 58% (≤26s) | ရှင်းသောပုံ |
| `balanced` | 58% (≤26s) | နေ့စဉ် |
| `accurate` | 72% (≤34s) | မှုန်သောပုံ |

`RETIRED_GEMINI_MODEL_RE = /^gemini-2\.5(?:-|$)|^gemini-4-argon$/i` — ဟာင်းပြီး model ကို အလိုအလျောက် ဖြုတ်။
