# Football Odds Matcher — Project Knowledge File

> **ဒီဖိုင်တစ်ခုတည်းနဲ့ project တစ်ခုလုံးကို ဆက်လုပ်နိုင်ရမည်။**
> ဒါက **handoff document** ဖြစ်သည် — ဒီ project ကို ပထမဆုံးမြင်ဖူးတဲ့ AI က ဒီဖိုင်ဖတ်ပြီး
> ကုဒ်တစ်ခုလုံးကို အစကနေ ပြန်ဖတ်စရာ မလိုဘဲ အလုပ်ဆက်လုပ်နိုင်ရမည်။
>
> **အခြေအနေ:** HEAD `e2a693f` · 2026-12-22 · tests 247/247 · `tsc` + `build` pass

---

## ၀။ မင်း (AI) ဒီဖိုင်ကို ဖတ်နေတယ်ဆိုရင် — ဒီလိုလုပ်ပါ

### အဆင့် ၀ — ၃ မိနစ်၊ ဒီအပိုင်း ၀ ကို အပြည့်ဖတ်ပါ

ဒီအပိုင်း ၀ က မင်းလိုအပ်တာ **အားလုံး** ပါတယ် —
app က ဘာလုပ် · ဘယ် stack · ဖိုင် ဘယ်နေရာ · ဘယ် command · ဘာမလုပ်ရ · ပြဿနာ ဘယ်လို ဖြေရှင်း။

### အဆင့် ၁ — လုပ်ငန်း အလိုက် အပိုင်းရွေးဖတ်ပါ (အားလုံး မဖတ်နဲ့)

| မင်း လုပ်ရမည့် အလုပ် | ဖတ်ရမည့် အပိုင်း | ဘာရမည် |
|---|---|---|
| Scan / prompt ပြင် | **နောက်ဆက်တွဲ က** | prompt ၇ ခုလုံးရဲ့ စာသားအစစ် + ဘယ်ပြဿနာကို ဘယ်လိုင်းမှာ ပြင်ရမလဲ |
| Field / ကြေးတွက်ချက် / data | **နောက်ဆက်တွဲ ခ** | `ScannedMatchRow` ၁၈ field၊ compare result၊ 200-point/goal စကေး၊ localStorage |
| UI / state / component | **နောက်ဆက်တွဲ ဂ** | `App.tsx` လိုင်းနံပါတ် index၊ state ၁၁၁၊ handler ၄၅၊ props |
| ဒီဇိုင်း / animation | §၁၅ | design system + `.search-ai-aura` |
| API / server logic | §၆ + နောက်ဆက်တွဲ ဂ §၉ | route ↔ function |
| Registry / အသင်းနာမည် | §၈ | TXT → JSON workflow |
| Bug / ဖြေရှင်းနည်း | §၁၇ + §၁၈ | gotchas + troubleshooting |

### အဆင့် ၂ — အလုပ်မစမီ "အစိမ်း" အတည်ပြုပါ

```bash
npm install
npx tsc --noEmit     # ရလဒ်: error မရှိ (exit 0)
npm test             # ရလဒ်: 247 tests / 65 suites pass
npm run build        # ရလဒ်: dist/ + server.js ထွက်
```

**သုံးခုလုံး အောင်မှ** ကုဒ် ပြင်စပါ။ မအောင်ရင် အရင်ဖြေရှင်းပါ — ဒါက baseline၊ မင်းရဲ့ ပြင်ဆင်မှုက ဒါကို မချိုးရ။

### အဆင့် ၃ — ကုဒ် လိုမလို ဆုံးဖြတ်ပါ

| တောင်းဆိုမှု | ကုဒ် မလို — data သာ | ကုဒ် လို |
|---|---|---|
| အသင်းနာမည် / alias ထည့်·ပြင် | ✅ `data/team-names.txt` → `npm run teams:compile` | — |
| လိဂ် အသစ် ထည့် | ✅ `data/team-names.txt` | — |
| Scan တိကျမှု တိုး / ဖတ်မှား | — | `server.ts` prompt → **နောက်ဆက်တွဲ က** |
| UI / layout / ဒီဇိုင်း | — | `src/App.tsx` / `src/index.css` → **နောက်ဆက်တွဲ ဂ** |
| API route အသစ် | — | `server.ts` |
| ကြေးတွက်ချက် / တိုက်စစ် | — | `lib/odds-math.ts` → **နောက်ဆက်တွဲ ခ** |

### အဆင့် ၄ — မလုပ်ရ (ဒီ repo မှာ ချိုးဖောက်ဖူးပြီး ပြဿနာ ဖြစ်ခဲ့တယ်)

1. **`server.ts` ပြင်ပြီး `npm run build` မလုပ်ဘဲ မထားပါ** — `npm start`/Vercel က `server.js` (compiled) ကို ဖတ်သည်။
2. **`ALLOW_UNAUTHENTICATED_API` ကို Vercel တွင် ဘယ်တော့မှ မသတ်မှတ်ရ** — API တစ်ခုလုံး auth မလိုတော့ဘူး။
3. **`data/team-names.txt` ပြင်ရင် JSON ပါ commit လုပ်ရမည်** — မဟုတ်ရင် app က ဟာင်း registry ဖတ်နေမည်။
4. **`dist/`, `server.js`, `index.server.js` ကို commit မလုပ်ရ** — build output။
5. **`SCAN_TIMEOUT_MS` ကို 60s မကျော်ရ** — Vercel function `maxDuration: 60`။
6. **PowerShell က မြန်မာစာ/regex inline ဖျက်တယ်** — ဖိုင်ရေးရင် `read`/`write`/`edit` tool သို့မဟုတ် Node script သုံးပါ။
7. **`\`stash@{0}\`` နှင့် `\`stash@{1}\`` ကို မဖော်ပါနဲ့** — လက်ရှိ `App.tsx`/`Sidebar.tsx` နှင့် ကွဲလွဲနေသည်။

### အဆင့် ၅ — ဒီ project ရဲ့ သဘောတရား (ဒါကို မလွဲရ)

1. **ကော်လံအစီအစဉ် အမြဲ:** `G ↑ | Body 1 | Home | time | Away | Body 2 | G ↓`
2. **`↑` က ကြေးကော်လံကို မပြောင်း** — Home/Away အလိုက်သာ။ `↑` က ဘယ်အသင်းက အပေါ်အသင်းလဲ ပြတာ။
3. **Local နဲ့ Online က ကော်လံတူ တစ်ဇယား** — ဒါကြောင့် compare လုပ်နိုင်တာ။
4. **ကြေး အားလုံး string** (`"3 -50"`) — ဂဏန်းပြောင်းတာ `lib/odds-math.ts` မှာသာ။
5. **LLM က ဂဏန်း မတွက်ရ** — တွက်ချက်မှု အားလုံး deterministic (1 goal = 200 points)။
6. **ကြေးဒေတာ browser ထဲသာ** — server/DB မရောက်။
7. **မြန်မာစာ OCR က ဖတ်မှားလွယ်တယ်** — `lib/myanmar-ocr-fix.ts` က ဖြေရှင်းသည် (consonant skeleton + Levenshtein)။

---

## ၀.၁။ Cheat Sheet — မေးခွန်း ၂၀ ခု

| မေးခွန်း | အဖြေ |
|---|---|
| App က ဘာလုပ်တာလဲ? | ကြေးစာရွက် + betting screenshot → ဇယား → local vs online တိုက်စစ် |
| Entry point? | `dev-server.ts` (dev) · `index.server.ts` → `server.js` (prod) · `api/index.js` (Vercel) |
| UI အားလုံး ဘယ်မှာ? | `src/App.tsx` (၁၀,၃၃၀ လိုင်း) — tab ၇ ခုလုံး၊ settings၊ history |
| Scan prompt ဘယ်မှာ? | `server.ts` 2543 / 2689 / 2784 / 2822 → **နောက်ဆက်တွဲ က** |
| ကြေးတွက်ချက် ဘယ်မှာ? | `lib/odds-math.ts` → **နောက်ဆက်တွဲ ခ §၃** |
| Data shape ဘယ်မှာ? | `lib/scan-utils.ts:7` → **နောက်ဆက်တွဲ ခ** |
| Registry ဘယ်မှာ? | `data/team-names.txt` (source) → `.json` (app ဖတ်) → §၈ |
| ကြေးဒေတာ ဘယ်မှာ သိမ်း? | **browser localStorage သာ** (§၁၄) |
| Auth? | `/api/health` မှလွဲရင် အားလုံး Firebase ID token |
| Rate limit? | scan 12/min · compare 20/min · team-gen 5/min |
| Tests? | 247 / 65 suites · `npm test` |
| ဘယ် commit? | `e2a693f` (§၁၆) |
| Tab ဘယ်နှခု? | ၇ — dashboard, scan, compare, history, teamNames, liveScores, settings |
| API route ဘယ်နှခု? | ၁၃ (§၆) |
| လိဂ် / အသင်း ဘယ်နှခု? | ၂၇ လိဂ် / ~၄၅၀ အသင်း (§၈) |
| Search ဘယ်နှခု? | width တစ်ခုစီမှာ တစ်ခုတည်း — <1280 greeting icon, ≥1280 header (§၁၅) |
| Theme? | dark default · light က အစိမ်းရောင် မပါ |
| Deploy? | Vercel (`vercel.json`) + GitHub Pages (§၁၃) |
| Server key? | deploy host တွင် default ပိတ် (`ALLOW_SERVER_API_KEY=false`) |
| Secret ဘယ်မှာ? | `.env*` gitignored · `.env.example` သာ |

---

## ၀.၂။ ဖိုင်တည်နေရာ အညွှန်း (ဖိုင်ဖတ်ရန် မလိုဘဲ သိထားရမည်)

| လိုအပ်တာ | ဖိုင် |
|---|---|
| UI တစ်ခုလုံး | `src/App.tsx` |
| ဒီဇိုင်း tokens + animation | `src/index.css` |
| Components ၁၃ ခု | `src/components/*.tsx` |
| Browser-side logic | `src/lib/*.ts` (၈ ဖိုင်) |
| Server + AI | `server.ts` (၃,၅၀၅ လိုင်း) |
| Pure logic (test ရန် လွယ်) | `lib/*.ts` (၁၄ ဖိုင်) |
| Registry source | `data/team-names.txt` |
| Registry compiled | `data/team-names.json` |
| Tests ၁၉ ဖိုင် | `tests/*.test.ts` |
| Scripts ၅ ဖိုင် | `scripts/*.ts` |
| CI/CD ၄ workflow | `.github/workflows/*.yml` |
| Deploy config | `vercel.json` |

---

## ၁။ Project အကြောင်း

**Football Odds Matcher** သည် ဘော်လုံးပွဲ ကြေးတိုက်စစ်စနစ် ဖြစ်သည်။

- **Local ကြေးစာရွက်** (ပုံနှိပ်ထားသော ကြေးဇယား) နှင့် **Online Website ကြေး** ကို AI ဖြင့် ဖတ်သည်။
- ဖတ်ပြီးသော ကြေးကို ကော်လံ ၇ ခုအဖြစ် ခွဲထုတ်ပြီး၊ နှစ်ဖက် ကြေးကို တိုက်စစ်ပေးသည်။
- ကြေးပြောင်းလဲမှုကို ခြေရာခံပြီး မူလကြေး → အသစ်ကြေး ကွာဟချက်ကို ပြသည်။
- ကြေးဒေတာကို **browser ထဲမှာသာ** (localStorage) သိမ်းသည် — server/database သို့ မပို့ပါ။

**Repo:** `Thuzinheine/itest-codes-aigemini` · **Branch:** `main` · **Commits:** 92 · **Latest:** `e2a693f`

---

## ၂။ နည်းပညာ Stack

| အလွှာ | နည်းပညာ | Version |
|---|---|---|
| Package manager | npm | — |
| Runtime | Node.js | `>=22` (`.nvmrc` = 22) |
| Language | TypeScript | `^7.0.2` |
| Frontend | React | `^19.0.1` |
| Bundler | Vite | `^8.3.0` |
| Styling | Tailwind CSS + `@tailwindcss/vite` | `^4.3.3` |
| Icons | lucide-react | `^0.546.0` |
| Backend | Express | `^4.21.2` |
| Dev runner | tsx | `^4.21.0` |
| Server bundler | esbuild | `^0.28.0` |
| AI (primary) | Google Gemini (`@google/genai`) | `^2.4.0` |
| AI (alternative) | OpenRouter / OpenAI-compatible | — |
| Auth + DB | Firebase (Auth, Firestore) | `^13.5.1` |
| Config | dotenv | `^17.2.3` |

---

## ၃။ Folder တည်ဆောက်ပုံ

```
itest-codes-ai/
├── src/
│   ├── App.tsx                  # UI တစ်ခုလုံး (~10,330 လိုင်း) — tabs, settings, history
│   ├── main.tsx                 # React entry point
│   ├── index.css                # Tailwind v4 + tokens + animations (~860 လိုင်း)
│   ├── components/              # 13 components (အောက်တွင် ကြည့်)
│   ├── hooks/
│   │   └── useHideOnScroll.ts
│   └── lib/                     # browser-side logic (8 ဖိုင်)
│       ├── apiFetch.ts          # Firebase token ပါတဲ့ fetch wrapper
│       ├── googleSheetsAuth.ts  # Google OAuth (Sheets)
│       ├── googleSheetsClient.ts# Sheets read/write
│       ├── greeting.ts          # time-of-day greeting
│       ├── leagueBadges.ts      # league → badge mapping
│       ├── liveFixtureLink.ts   # scanned row ↔ feed fixture တွဲခြင်း
│       ├── liveTeamFilter.ts    # team filter chips
│       └── teamOverridesStore.ts# user-level team name overrides
│
├── lib/                         # server + CLI အတူသုံး pure logic (15 ဖိုင်)
│   ├── api-keys.ts              # key pool + fingerprint
│   ├── firebase-verify.ts       # Firebase ID token verification
│   ├── flashscore.ts            # Flashscore fallback feed + merge
│   ├── gemini-models.ts         # Gemini model chain & health
│   ├── livescores.ts            # LiveScore feed normalize
│   ├── myanmar-ocr-fix.ts       # မြန်မာစာ OCR ပြုပြင် + similarity
│   ├── odds-math.ts             # ကြေးတွက်ချက်မှု
│   ├── openrouter-models.ts     # OpenRouter model discovery
│   ├── runtime-store.ts         # KV store (Upstash/Vercel KV/in-memory)
│   ├── scan-utils.ts            # scan normalization
│   ├── team-name-suggest.ts     # AI အသင်းနာမည် အကြံပြု
│   ├── team-names.ts            # registry validator
│   ├── team-names-types.ts
│   ├── team-overrides.ts
│   └── vision-ocr.ts            # Google Cloud Vision OCR
│
├── data/
│   ├── team-names.txt           # မူရင်း registry (Notepad ဖြင့် ပြင်)
│   ├── team-names.json          # compile လုပ်ပြီး app ဖတ်တဲ့ file
│   ├── team-names.schema.json
│   ├── README.md
│   └── sheets/                  # Google Apps Script + CSV + လမ်းညွှန်
│
├── tests/                       # 19 test file, 247 tests
├── scripts/                     # build + team-name tooling (5 ဖိုင်)
├── api/index.js                 # Vercel serverless entry
├── docs/scan-skill.md           # စာရွက်ဖတ်နည်း reference
├── .github/workflows/           # CI/CD 4 workflow
├── server.ts                    # Express + AI API (~3,505 လိုင်း)
├── dev-server.ts                # `npm run dev` entry
├── index.server.ts              # `npm start` entry
├── vite.config.ts / tsconfig.json / vercel.json
├── firebase-applet-config.json
└── package.json
```

### Components (13)

| ဖိုင် | အလုပ် |
|---|---|
| `App.tsx` | တစ်ခုတည်းသော page container — tab routing, state အားလုံး |
| `Sidebar.tsx` | Navigation drawer (7 tab) |
| `GlobalSearch.tsx` | Desktop (xl+) header search + Ctrl+K |
| `HomeSearchOverlay.tsx` | Phone/tablet full-screen search sheet |
| `HomeGreeting.tsx` | Home greeting row + search trigger |
| `LiveScores.tsx` | LiveScore ပွဲစဉ်၊ filter chips၊ fixture link |
| `LiveTeamFilterChips.tsx` | Team filter chips |
| `LeagueBadge.tsx` | လိဂ် badge |
| `TeamEditorModal.tsx` | အသင်းနာမည် editor |
| `TeamNameField.tsx` | အသင်းနာမည် input + AI suggest |
| `ConfirmDialog.tsx` | အတည်ပြု dialog |
| `MobileSplashScreen.tsx` | Phone launch splash |
| `BrandLogo.tsx` | Logo / mark |
| `GoogleSignInButton.tsx` | Google sign-in |

---

## ၄။ Tab များ (7)

| `id` | အမည် | အလုပ် |
|---|---|---|
| `dashboard` | Home | Greeting, upload, scan, ခြုံငုံမြင်ကွင်း |
| `scan` | Scan Result | Local / Online ကြေးစာရွက် ဖတ်ခြင်း၊ edit mode |
| `compare` | Comparison | Local vs Online တိုက်စစ်၊ ကွာဟမှု filter |
| `history` | History | သိမ်းထားတဲ့ scan မှတ်တမ်း |
| `teamNames` | Team Names | Registry ကြည့်/ပြင်/ထည့်၊ AI suggest၊ Sheet sync |
| `liveScores` | Live Scores | ပွဲစဉ်နှင့် ကြေး တွဲခြင်း |
| `settings` | Settings | API key၊ model၊ scan speed၊ theme၊ language |

---

## ၅။ စာရွက်ဖတ်နည်း (စည်းမျဉ်းများ)

ကော်လံအစီအစဉ် — **`G ↑ | Body 1 | Home | time | Away | Body 2 | G ↓`**

| ကော်လံ | အဓိပ္ပာယ် |
|---|---|
| `G ↑` | ဂိုးပေါ် (Over) လိုင်း — ဘယ်ဘက်ဆုံး |
| `Body 1` | **Home** အသင်း၏ Body ကြေး |
| `Home` | ဘယ်ဘက်အသင်း |
| `time` | ပွဲချိန် (လိဂ် header လည်း ဒီကော်လံမှာ ပုံနှိပ်) |
| `Away` | ညာဘက်အသင်း |
| `Body 2` | **Away** အသင်း၏ Body ကြေး |
| `G ↓` | ဂိုးအောက် (Under) လိုင်း — ညာဘက်ဆုံး၊ အကျဉ်းဆုံးကော်လံ |

**အရေးကြီး စည်းမျဉ်းများ**

1. `↑` သည် **အပေါ်အသင်း (upper team)** ကို ပြတယ် — Home ဖြစ်ရင် နာမည်ရှေ့၊ Away ဖြစ်ရင် **Body 2 ဂဏန်းရှေ့**။
2. `Body 1`/`Body 2` သည် `↑` နေရာနှင့် မသက်ဆိုင်ပါ — Home/Away အလိုက် အမြဲ။
3. လိဂ် header ကို **time ကော်လံ** တွင် ပုံနှိပ်သည်၊ အသင်းမဟုတ်ဘဲ ပြိုင်ပွဲအမည်သာ။
4. လိဂ် ၂ ခန်း ရှိရင် `- 2` ပါတယ် (ဥပမာ `ဂျာမန် ဘွန်ဒက်လီဂါ - 2`)။
5. `2 -`, `3 =`, `= -`, `1 =` ကဲ့သို့ သုည-ရေ သင်္ကေတများကို **မဖြုတ်ရ**။
6. ဗလာ ကော်လံ ရှိနိုင်သည် — `""` ပြန်ပေးရမည်။
7. Footer (`( 6 ) တစ်စုံ...` စသည်) သည် ကြေးမဟုတ်ပါ။
8. **Body pair (အိမ်/ဧည့်) နှင့် Goal pair (G↑/G↓)** သည် ပုံမှန် **20 (2 ချက်)** gap ကွာသည် (bookmaker margin) — တွက်နည်းအသေးစိတ် `နောက်ဆက်တွဲ ခ၃.၁`။

**ကြေးပြောင်းလဲမှု:** အနီရောင် = ကြေးအသစ် · ခြစ်ထားသော အနက် = ကြေးမူလ။

> အသေးစိတ် — [`docs/scan-skill.md`](docs/scan-skill.md) (server prompt များရဲ့ reference)

---

## ၆။ API Endpoints (17)

| Method | Path | Rate limit | အလုပ် |
|---|---|---|---|
| `GET` | `/api/health` | — | Health check (`{"ok":true}`) — auth မလိုပါ |
| `GET` | `/api/team-logo` | `teamLogoLimiter` | အသင်း logo proxy |
| `GET` | `/api/sheet-status` | `teamNamesLimiter` | Google Sheet ချိတ်ဆက်မှု အခြေအနေ |
| `GET` | `/api/team-names` | `teamNamesLimiter` | Registry (ETag ပါ၊ မပြောင်းရင် `304`) |
| `GET` | `/api/live-scores` | `liveScoresLimiter` | LiveScore ပွဲစဉ် (date param; `fallback=1` ဆို Flashscore ဖြည့်) |
| `GET` | `/api/mix555/snapshot` | `liveScoresLimiter` | 555mix snapshot (D1 REST) — CF env မရှိရင် `503` |
| `GET` | `/api/mix555/teams` | `liveScoresLimiter` | 555mix catalog (D1) — CF env မရှိရင် `503` |
| `GET` | `/api/mix555/aliases` | `mix555AliasesLimiter` | 555mix custom aliases (D1 `mix555_meta`) |
| `PUT` | `/api/mix555/aliases` | `mix555AliasesLimiter` | 555mix custom aliases သိမ်း/sync |
| `GET` | `/api/team-name-providers` | — | အသုံးပြုနိုင်သော AI provider စာရင်း |
| `POST` | `/api/generate-team-names` | `teamGenerationLimiter` | အင်္ဂလိပ်/မြန်မာ အသင်းစာရင်း AI အကြံပြု |
| `POST` | `/api/save-team-names` | `teamSheetWriteLimiter` | အတည်ပြုသော့မှန်မှ Sheet ရေး |
| `POST` | `/api/test-connection` | `testLimiter` | API key စမ်းသပ် |
| `POST` | `/api/list-models` | `testLimiter` | OpenRouter model စာရင်းဖတ် |
| `POST` | `/api/scan-sheet` | `scanLimiter` (12/min) | စာရွက်ပုံ/စာသား → ဇယား |
| `POST` | `/api/compare-scanned` | `compareLimiter` (20/min) | Local vs Online တိုက်စစ် |
| `GET` | `*` | — | SPA fallback |

**Auth:** `/api/health` မှလွဲရင် အားလုံး **Firebase ID token** လိုသည်။
Local dev တွင် `ALLOW_UNAUTHENTICATED_API=true` (dev-server.ts က အလိုအလျောက် သတ်မှတ်)။

---

## ၇။ Scan Pipeline (အဆင့်ဆင့်)

```
ပုံ/စာသား တင်ခြင်း
      ↓
[1] Google Cloud Vision OCR  (key ရှိရင် → မြန်မာစာ တိကျ)
      ↓ (မရှိရင် LLM fallback)
[2] Gemini / OpenRouter — JSON pass (ကော်လံခွဲ)
      ↓
[3] Myanmar OCR fix — စာလုံးပေါင်း ပြုပြင်
      ↓
[4] Registry snap — ဖတ်ထားတဲ့ အသင်းနာမည်ကို registry နှင့် တိုက်
      ↓ (မတိကျရင် consonant skeleton + Levenshtein ≥ 0.75, margin 0.05)
[5] League header snap (≥ 0.82, margin 0.04)
      ↓
[6] ဇယား ပြသ → Edit Mode
      ↓
[7] မူလကြေး သိမ်း → ပြန်စကန် → diff ပြ
      ↓
[8] Compare Verified Data (Local vs Online)
```

**Scan Speed Presets**

| Preset | Models | Thinking | အသုံး |
|---|---|---|---|
| `fast` | lite → 3.6 | minimal | ရှင်းသောပုံ |
| `balanced` (default) | lite → 3.6 → 3.8 | minimal | နေ့စဉ် |
| `accurate` | 3.8 → 3.6 → lite | medium | မှုန်သောပုံ |

**Model Fallback:** `SCAN_MODEL_FAILOVER_MS` (8000–15000) ကျော်ရင် နောက် model ကို **ပြိုင်တွဲ** ခေါ်သည် (parallel hedging)။ နှေးသော model ကို `SLOW_MODEL_MS` အရ နောက်စကန်တွင် ကျော်သည်။

---

## ၈။ အသင်းနာမည် Registry Workflow

```
data/team-names.txt   (လူက ရိုက်ထည့် — source of truth)
        │  npm run teams:compile
        ▼
data/team-names.json  (app ဖတ်တဲ့ စစ်ဆေးပြီး file)
        │  npm run validate:teams
        ▼
   commit / deploy  →  App → Team Names tab → Sync now
```

**TXT ပုံစံ**
```
[England Premier League | Premier League; EPL; ပရီးမီးယားလိဂ်]
အာဆင်နယ် | Arsenal; Arsenal FC; ဂန်းနားများ
ချဲလ်ဆီး | Chelsea; Chelsea FC
```

- လိဂ်တစ်ခုစီကို `[အမည် | alias1; alias2]` ဖြင့် စသည်
- အသင်းတစ်လိုင်း = `မြန်မာအမည် | English; alias2; alias3`
- `#` ဖြင့်စတဲ့ မှတ်ချက်နှင့် အလွတ်လိုင်း ကျော်သည်
- Alias ထည့်မည့်အသင်းကို **အရင်** စာရင်းသွင်းရမည်

**လက်ရှိ အခြေအနေ:** လိဂ် **၂၇ ခု**၊ အသင်း **~450**

| လိဂ် | အသင်း |
|---|---|
| England Premier League / Championship | 20 / 24 |
| Italy Serie A / Serie B | 20 / 20 |
| Spain La Liga / La Liga 2 | 20 / 22 |
| Germany Bundesliga / Bundesliga 2 | 18 / 18 |
| France Ligue 1 | 18 |
| Netherlands Eredivisie | 18 |
| Portugal Primeira Liga / Liga Portugal 2 | 18 / 18 |
| Belgium Pro League | 18 |
| Turkey Super Lig | 18 |
| Egypt Premier League | 20 |
| Austria Bundesliga / 2. Liga | 12 / 16 |
| Cyprus First Division | 14 |
| Morocco Botola Pro | 16 |
| FIFA Intercontinental Cup | 6 |
| Indonesia Super League | 18 |
| South Korea K League 1 | 12 |
| Japan J1 League | 20 |
| India Super League | 14 |
| Poland Ekstraklasa | 18 |
| Ukraine Premier League | 16 |
| Switzerland Super League | 12 |

**Registry ပြင်လိုက်ရင် app ဘယ်လို သိနိုင်လဲ** — `GET /api/team-names` က ETag ပြန်ပေးတယ်၊ file မပြောင်းရင် `304 Not Modified`။

---

## ၉။ Environment Variables

| Variable | မူလ | အလုပ် |
|---|---|---|
| `GEMINI_API_KEY` | — | Gemini (server-side) |
| `GEMINI_API_KEYS` | — | Key pool (ကော်မာ) |
| `GEMINI_MODELS` | `gemini-helium,…,gemini-3.5-flash-lite` | Fallback အစဉ် |
| `SCAN_MODE` | `balanced` | `fast`/`balanced`/`accurate` |
| `SCAN_TIMEOUT_MS` | `75000` | Scan တစ်ခုလုံး |
| `GEMINI_TIMEOUT_MS` | `60000` | Model တစ်ခု |
| `SCAN_MODEL_FAILOVER_MS` | `8000` | ပြိုင်တွဲ ခေါ်ချိန် (min 5000) |
| `SLOW_MODEL_MS` | `15000` | နှေးသော model ကျော်ချိန် |
| `NAME_CHECK_TIMEOUT_MS` | `18000` | အသင်းနာမည် ဒုတိယဖတ် (0=ပိတ်) |
| `GOOGLE_CLOUD_VISION_API_KEY` | — | Vision OCR (free 1,000/လ) |
| `OPENROUTER_API_KEY(S)` | — | OpenRouter key (pool) |
| `OPENROUTER_BASE_URL` | `https://openrouter.ai/api/v1/chat/completions` | Endpoint |
| `OPENROUTER_MODEL` | `google/gemini-3.8-flash` | Model |
| `OPENROUTER_TIMEOUT_MS` | `28000` | Timeout |
| `OPENROUTER_MAX_TOKENS` | `8192` | Max tokens |
| `OPENROUTER_REASONING` | `off` | Reasoning |
| `OPENROUTER_ALLOWED_HOSTS` | — | Custom host allowlist |
| `ALLOW_PRIVATE_AI_ENDPOINTS` | `false` | localhost/LAN model |
| `ALLOW_SERVER_API_KEY` | local `true`, Vercel `false` | Server key သုံးခွင့် |
| `ALLOW_UNAUTHENTICATED_API` | local `true` | Auth ပိတ် (**Vercel တွင် မသတ်မှတ်ရ**) |
| `FIREBASE_PROJECT_ID` | `firebase-applet-config.json` | Auth project |
| `TEAM_NAMES_SHEET_ID` | — | Sheet id |
| `TEAM_SHEETS_WEB_APP_URL` | — | Apps Script Web App |
| `TEAM_SHEETS_WRITE_TOKEN` | — | Sheet အတည်ပြုသော့ |
| `TEAM_NAME_DEFAULT_PROVIDER` | `gemini` | Default provider |
| `TEAM_NAME_MODELS` | `gemini-3.5-flash-lite,gemini-4-hydrogen` | Model chain |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` | — | Shared KV (rate limit/health) |
| `MAX_JSON_BODY_SIZE` | `6mb` | Body limit |
| `PORT` | `3000` | Port |
| `APP_URL` | — | Host URL |

---

## ၁၀။ Command များ

| Command | အလုပ် |
|---|---|
| `npm run dev` | Dev server → http://localhost:3000 (Vite middleware + HMR) |
| `npm run build` | `vite build` + `scripts/build-server.mjs` → `dist/` `server.js` `index.server.js` |
| `npm run build:web` | `build` နှင့် တူ (Vercel buildCommand) |
| `npm start` | `node index.server.js` (build ပြီးမှ) |
| `npm test` | `node ./node_modules/tsx/dist/cli.mjs --test tests/*.test.ts` |
| `npm run lint` | `tsc --noEmit` |
| `npm run preview` | Vite preview |
| `npm run clean` | `dist/ server.js index.server.js` ဖျက် |
| `npm run validate:teams` | Registry schema/duplicate စစ် |
| `npm run teams:compile` | TXT → JSON |
| `npm run teams:pull` | ရှိပြီးသား Sheet မှ တင်သွင်း |
| `npm run teams:livescores` | LiveScore ကလပ် ပျောက်နေတာ report |

---

## ၁၁။ Testing

- **Framework:** Node.js built-in test runner (`node --test`) + tsx
- **ဖိုင်:** 19 · **Test:** 247 · **Suite:** 65 (လက်ရှိ အားလုံး pass)

| Test file | ဖုံးလွှမ်းမှု |
|---|---|
| `scan-utils.test.ts` | Scan normalization |
| `scan-real-sheet.test.ts` | တကယ့် စာရွက်တစ်ခုလုံး regression |
| `myanmar-ocr-fix.test.ts` | မြန်မာစာ ပြုပြင်/similarity |
| `odds-math.test.ts` | ကြေးတွက်ချက် |
| `live-fixture-link.test.ts` | Row ↔ fixture တွဲခြင်း |
| `livescores.test.ts` | Feed normalize |
| `openrouter-models.test.ts` | Model discovery |
| `gemini-models.test.ts` | Gemini chain |
| `vision-ocr.test.ts` | Vision OCR |
| `firebase-verify.test.ts` | Token verification |
| `google-sheets-client.test.ts` | Sheets client |
| `team-names.test.ts` | Registry validator |
| `team-name-suggest.test.ts` | AI suggest |
| `team-overrides.test.ts` | User overrides |
| `api-keys.test.ts` | Key pool |
| `runtime-store.test.ts` | KV store |
| `league-badges.test.ts` | Badge mapping |
| `live-team-filter.test.ts` | Filter chips |
| `greeting.test.ts` | Greeting logic |

---

## ၁၂။ CI/CD (GitHub Actions)

| Workflow | Trigger | အလုပ် |
|---|---|---|
| `ci.yml` | push (`main`/`master`) + PR | `tsc --noEmit` → `npm test` → `vite build` |
| `pages.yml` | push `main` | CI + GitHub Pages deploy (`dist/`) |
| `teams-compile.yml` | `data/team-names.txt` ပြောင်း | TXT → JSON အလိုအလျောက် compile + commit |
| `teams-scan.yml` | manual / script ပြောင်း | LiveScore ကလပ် report → `livescore-report` branch |

> **သတိ:** `main` တွင် required check `verify` ရှိသည်။ Push တစ်ခါမှာ bypass ဖြစ်ခဲ့ဖူးသည် (`e2a693f`) — deploy မတိုင်မီ CI ရလဒ်ကို စစ်သင့်သည်။

---

## ၁၃။ Deploy

**Vercel** (`vercel.json`)

- `buildCommand`: `npm run build:web` · `outputDirectory`: `dist`
- Function `api/index.js` — `maxDuration: 60`
- `/api/:path*` → `/api` rewrite
- **Security headers:** CSP (tight allowlist), `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` (camera only), HSTS 2 နှစ်, `COOP: same-origin-allow-popups`
- Cache: `/assets/*` 1 နှစ် immutable · `/icons/*` 7 ရက်

**Build output** (`server.js`, `index.server.js`, `dist/`) — git တွင် မပါ (`.gitignore`)။ **`server.ts` ပြင်တိုင်း `npm run build` ပြန်ရမည်။**

---

## ၁၄။ လုံခြုံရေး

| အချက် | အခြေအနေ |
|---|---|
| API key များ | `.env*` gitignored၊ `.env.example` သာ |
| Server key | Deploy host တွင် default **ပိတ်** (`ALLOW_SERVER_API_KEY=false`) |
| SSRF | localhost / LAN / `169.254.169.254` ပိတ် |
| Rate limit | scan 12/min, compare 20/min, team-gen 5/min (per IP) |
| API auth | Firebase ID token လိုသည် |
| Sheet write | သီးခြား အတည်ပြုသော့ |
| Key storage | default `sessionStorage` — "Remember" ရွေးမှ `localStorage` |
| ကြေးဒေတာ | browser localStorage သာ — server မရောက် |
| Registry write | browser မှ တိုက်ရိုက် မပြင်နိုင် — `GET /api/team-names` read-only |

---

## ၁၅။ ဒီဇိုင်းစနစ်

`src/index.css` တွင် Tailwind v4 `@theme` tokens ဖြင့် သတ်မှတ်ထားသည်။

**Theme**
- Dark (default): `bg-[#070b14]` shell, `bg-slate-900` cards
- Light: `bg-slate-50/90` shell — **အစိမ်းရောင် လုံးဝမပါ** (graphite accent)
- Theme switch: View Transitions cross-fade
- OS setting: `prefers-reduced-motion` → animation ရပ်

**Typography**
- မြန်မာ: **Z06-Walone Myanmar** (`fonts/` — Thin/Regular/Bold)
- Digital readouts (clock, odds, shortcuts): monospace

**Spacing / targets**
- Breakpoints: `md` 768 · `xl` 1280
- Phone/tablet target ≥ **44px** · input font **16px** (iOS zoom မဖြစ်ရန်)
- Horizontal overflow **0** ဖြစ်ရမည်

**Home Search Pill (2026-12-21 လက်ရာ)**
- `.search-ai-aura::before` — **ပါးသော soft halo** (inset -4px, padding 6px, blur 7px) + glow ၃ ထပ်
- `.search-ai-aura::after` — **1px conic gradient border ring** (sweep ၏ 148° ကို transparent ထားလို့ အပြည့်ဘောင် မဖြစ်)
- Animation: `@property --search-beam-angle` 0°→360° (3.2s, linear)
- Shadow: `search-pill-breathe` 3.6s
- Fallback: `@property` မပံ့ပိုးသော browser တွင် ငြိမ် glint (လက်ခံနိုင်)

**Search control — width တစ်ခုစီမှာ တစ်ခုတည်း**

| Width | Control |
|---|---|
| < 768 | Greeting row search icon → overlay |
| 768–1279 | Greeting row search icon → overlay |
| ≥ 1280 | Header `GlobalSearch` + Ctrl+K |

---

## ၁၆။ လက်ရှိ အခြေအနေ (2026-12-22)

**Branch:** `main` @ `e2a693f` (origin/main နှင့် တူ)

| Commit | ရက်စွဲ | အလုပ် |
|---|---|---|
| `e2a693f` | 12-21 | Full-screen home search sheet + animated beam pill |
| `1d54c81` | 12-21 | Sidebar က profile ဖျက်၊ API key row disable |
| `bb5df51` | 12-21 | Home greeting identity, tablet home stack |
| `ede01f9` | 12-21 | Light theme green ဖျက်, splash a11y |
| `7899a46` | 12-21 | Mobile splash screen |
| `b2a93e7` | 12-21 | Theme switch View Transitions |
| `b6fbaa2` | 12-21 | Global search shortcut |
| `97df764` | 12-20 | League header အပြည့်ဖတ် + စာလုံးပေါင်း ၂ မျိုး |
| `aa41f6c` | 12-20 | Misread row နှစ်ခုလုံး နေရာချ |
| `0d0ab49` | 12-20 | LiveScore ကလပ် မြန်မာလို ထည့် |
| `316b6f7` | 12-20 | လိဂ် ၁၀ ခု ဖုံးအုပ် (+674 လိုင်း) |

**လက်ရှိ စစ်ဆေးမှု:** `tsc` ✅ · `247/247` tests ✅ · `build` ✅ · overflowX 0 ✅

---

## ၁၇။ သိထားသင့်တဲ့ အချက်များ (Gotchas)

1. **`server.ts` ပြင်ရင် `npm run build` ပြန်ရမည်** — `npm start` နှင့် Vercel က compiled `server.js` ကိုသာ ဖတ်သည်။
2. **`SCAN_TIMEOUT_MS` ကို Vercel 60s ထက် မကျော်ရ** — function `maxDuration: 60`။
3. **`ALLOW_UNAUTHENTICATED_API` ကို Vercel တွင် ဘယ်တော့မှ မသတ်မှတ်ရ။**
4. **Sheet ထဲ သိမ်းခြင်းက `team-names.json` ကို မပြောင်း** — TXT → compile → commit ကို သီးခြား လုပ်ရမည်။
5. **Registry မှာ alias ထည့်ရင် အသင်းကို အရင် စာရင်းသွင်းရမည်** — မဟုတ်ရင် compile က JSON ကို မပြောင်းဘဲ ငြင်း။
6. **PowerShell က မြန်မာစာ/regex inline ဖျက်တယ်** — ဖိုင်ရေးရင် `read`/`write`/`edit` သို့မဟုတ် Node script သုံးရမည်။
7. **မြန်မာ OCR misread များ ရှိသည်** — `ျ/ှ/ီ/ု` လွဲခြင်း၊ နာမည်ကျော် ကလပ် အစားထိုးခြင်း။ `myanmar-ocr-fix.ts` က consonant skeleton နှင့် ဖြေရှင်းသည်။
8. **`dist/`, `server.js`, `index.server.js` ကို commit မလုပ်ရ** — build output ဖြစ်သည်။
9. **`data/team-names.txt` ကို ပြင်ရင် JSON ကို ပါ commit လုပ်ရမည်** — မဟုတ်ရင် app က ဟာင်းတဲ့ registry ဖတ်နေမည်။
10. **`npm run teams:compile` က `.git/hooks`/workflow ပါ အလိုအလျောက် run** ဖြစ်နိုင်သည် (`teams-compile.yml`)။

---

## ၁၈။ Troubleshooting

| ပြဿနာ | ဖြေရှင်းနည်း |
|---|---|
| `GEMINI_API_KEY` မရှိ | Settings → Gemini API Key သို့မဟုတ် `.env` |
| Scan နှေး | Scan Speed → `fast` |
| `G ↓` ဗလာ | `accurate` mode သို့မဟုတ် ပိုရှင်းသောပုံ |
| Model 404 | `GEMINI_MODELS` တွင် ရှိသေးသော model ထည့် |
| Port 3000 အသုံးပြုနေပြီး | `PORT=3001 npm run dev` |
| ဇယား မမြင်ရ | Hard refresh (Ctrl+F5) |
| Registry ပြောင်းပြီး app မသိ | Team Names tab → **Sync now** |
| Build ပြီး server အဟာင်း | `npm run build` ပြန် |

---

## ၁၉။ လိုင်စင်

ကိုယ်ပိုင် အသုံးပြုရန် ရည်ရွယ်ထားသည်။

---

## နောက်ဆက်တွဲ က — Scan Prompt (စာသားအစစ်)

ဒီအပိုင်းက `server.ts` ထဲက prompt စာသား အတိအကျ မိတ္တူပါ။ Prompt ပြင်မည်ဆိုရင် **`server.ts` မှာသာ ပြင်ပါ** — ဒီအပိုင်းက ကိုးကားရန်သာ။ Prompt ပြင်တိုင်း ဒီမိတ္တူကို လက်ဖြင့် update လုပ်ပါ။

### က၁။ `localPrompt` — Local စာရွက် JSON pass

```text
You are an expert sports betting OCR parser specializing in traditional Burmese football odds sheets (ကြေးစာရွက်).
Thoroughly and meticulously parse EVERY single match visible in this printed LOCAL sheet.

THE COLUMN ORDER IS FIXED — read the sheet strictly left to right:
  G ↑ | Body 1 | Home team | (blank) | time | (blank) | Away team | Body 2 | G ↓

Each row is a single match. The two team cells sit either side of the time cell, and the
league header is printed over the time column. A row therefore reads:

  G ↑   | Body 1 | Home team    | time  | Away team   | Body 2 | G ↓
  3 -50 | 1 -70  | ↑အယ်ခမာ      | 12:15 | စတမ်းဂရုပ်   | 1 +50  | 3 +30
  3 +60 | = -60  | ↑မာဆေး       | 12:15 | ဆယ်တာဘိဂို   | = +40  | 3 -80
  3 -10 | 1 -50  | ဘီလီစတုန်း    | 12:15 | ပွဲလှ        | ↑1 +30 | 3 -10
        | 2 -60  | ဂျူဗင်တပ်     | 12:15 | ပဲလေ့        | ↑2 +40 |

FIELD RULES — these are absolute, there are no exceptions:
- league: Exact tournament/league name as printed (e.g. UEFA Europa League, UEFA Conference League,
  English Premier League). The league header sits in the TIME column above the first match of that
  league. Carry the last seen league name forward onto every following row until a new header
  appears. Never leave league empty on a row that follows a header.
- time: Match time (e.g. 12:15, 02:30, 10-12-2026 12:15 AM).
- homeTeam: Exact Home team name — the LEFT team cell (Burmese or English as written).
- awayTeam: Exact Away team name — the RIGHT team cell (Burmese or English as written).
- handicap: Body 1 — the LEFT Body column. It is ALWAYS the HOME team's Body price, on every row,
  whether or not the arrow is on the Home side. Both Body cells are printed for every match on this
  sheet, so read BOTH of them. Example values: "1 -70", "= -60", "2 -60", "= -", "1 =".
- awayOdds: Body 2 — the RIGHT Body column. It is ALWAYS the AWAY team's Body price, on every row,
  whether or not the arrow is on the Away side. Example values: "1 +50", "= +40", "2 +40", "= -".
- goalLine: The "G ↑" column — the FAR-LEFT column of the sheet. It is the GOAL OVER line
  (ဂိုးပေါ်). It does NOT depend on which team carries the arrow. Example values: "3 -50", "3 =",
  "2 -", "3 +30".
- goalDown: The "G ↓" column — the FAR-RIGHT column of the sheet. It is the GOAL UNDER line
  (ဂိုးအောက်). It does NOT depend on which team carries the arrow. Example values: "3 +30", "3 -",
  "2 +90".
- overOdds / underOdds: This sheet has NO separate Over/Under column — always return "".
- homeHasArrow: true when the HOME team (left team cell) carries the "↑", otherwise false.
- awayHasArrow: true when the AWAY team (right team cell) carries the "↑", otherwise false.
  If neither team carries "↑" (a true level-ball row such as "= -10" / "= -10"), both are false.
- prevHandicap / prevAwayOdds / prevGoalLine / prevGoalDown: ONLY for updated sheets (see below).

WHERE THE "↑" IS PRINTED — read this carefully, it moves from row to row:
- Arrow on the HOME (left) team: the "↑" is printed immediately BEFORE the home team name,
  e.g. "↑အယ်ခမာ". → homeHasArrow = true, awayHasArrow = false.
- Arrow on the AWAY (right) team: the "↑" is NOT before the team name. It is printed immediately
  BEFORE the Body 2 value, i.e. to the RIGHT of the away team name, e.g. "ပွဲလှ | ↑1 +30".
  → homeHasArrow = false, awayHasArrow = true.
- Never assume the arrow is always on one side: check every row individually.
- The arrow does NOT change which column a value belongs to. Body 1 is always Home, Body 2 is
  always Away, G ↑ is always the far-left goal line, G ↓ is always the far-right goal line.

BLANK CELLS — never invent a value:
- Some rows genuinely have NO G ↑ and NO G ↓ printed (the goal-line cells are empty for that
  match). When a cell is visually empty, return "" for it. Do NOT fill it with a number from a
  neighbouring row and do NOT guess.
- Never copy G ↑ into G ↓ or the other way round, and never copy a Body value across to the other
  Body column.
- Omitting a key is worse than returning "": EVERY row must contain all of these keys —
  league, time, homeTeam, awayTeam, handicap, goalLine, goalDown, awayOdds, homeHasArrow,
  awayHasArrow, prevHandicap, prevAwayOdds, prevGoalLine, prevGoalDown.

ZERO-WATER NOTATION — these are real values, never drop the trailing sign:
- "2 -" and "3 -" mean a whole-number line with zero water (the "0" is simply not printed).
  Return them exactly as "2 -" / "3 -". Do NOT shorten them to "2" / "3".
- "3 =" means a whole-number line with "=" water. Return "3 =". Do NOT strip the "=".
- "= -" means level ball with zero water. Return "= -". Keep BOTH characters.
- "1 =" means a one-goal line with "=" water. Return "1 =". Do NOT turn it into "1".
- Preserve every sign (+, -, =) and the spacing exactly as printed.

READING THE PRICE-UPDATE MARKUP (very important):
- A price written in RED was updated after ~5:30pm. The BLACK price struck through
  (~~strikethrough~~) next to it is the ORIGINAL price.
  Put the NEW (red) value in handicap/awayOdds/goalLine/goalDown and the OLD (struck-through)
  value in the matching prev* field.
- A value with no strikethrough and no red colour did NOT change: leave the prev* field empty ("").
- Never mix up the two: red → current field, struck-through → prev* field.

SHEET STRUCTURE — do not lose rows or invent them:
- One sheet can hold many leagues and many matches (dozens of rows). Read every single row.
- The league header is printed in the TIME column, above the first match of that league.
- Skip the footer line at the very bottom of the sheet (a note such as
  "စာရွက်ထဲတွင်မပါသောပွဲများအလျော်အစားမလုပ်ပါ" and any trailing "( 6 )"). It is NOT a match row.
- Never add a match that is not printed on the sheet.

CRITICAL ACCURACY RULES:
- Never swap Home and Away teams or swap Body (Handicap) with Goal Line (G).
- Preserve signs (+, -, =) accurately.
- Read the row from LEFT to RIGHT and from RIGHT to LEFT separately: the far-right "G ↓" column is
  the narrowest column of the sheet and is easy to skip.
- Return ONLY valid JSON with key "scannedMatches".

LEAGUE HEADER READING — read the competition, not a near miss of it:
- A league header is printed in the TIME column. Copy the printed competition name in full.
- These four headers are printed on this sheet and are commonly misread. Read them exactly:
    "စပိန် လာလီဂါ"        (Spain La Liga — note လာလီဂါ, NOT "လီဂ" and NOT "လီဂါ" alone)
    "စပိန် လာလီဂါ - ၂"    (Spain La Liga 2 — the division is a separate printed number)
    "ဆွစ်ဇာလန် စူပါလိဂ်"   (Switzerland Super League — လိဂ်, NOT လီဂ်)
    "ဘယ်လ်ဂျီယမ်လိဂ်"     (Belgium Pro League — လိဂ်, NOT လစ်ဂ်)
- DO NOT SHORTEN A COMPETITION. Dropping "လာလီ" from "စပိန် လာလီဂါ" produces "စပိန် လီဂ - 2", which is
  a different competition as far as a reader is concerned. Keep every printed word.
- DO NOT CHANGE လိဂ် INTO လီဂ်. The Burmese word here ends in ဂ် (asat on ga): "လိဂ်". "လီဂ်"
  (long ii) is a misreading of the same glyphs and it will not match the sheet's own header.
- A trailing division number belongs to the league it is printed against, so "စပိန် လာလီဂါ - ၂"
  is the second division and never the first.

TEAM NAME READING — the four mistakes this sheet actually produces:
1. DO NOT INVENT A CLUB. If the glyphs are unfamiliar, copy what is printed. Do NOT replace them with
   a famous club that "fits the space". A printed name you cannot place is still the right answer.
2. DO NOT REPEAT ONE CLUB TWICE. Home and Away are two different cells; if you find yourself writing
   the same name in both, you misread one of them. Look again at both cells before writing the row.
3. DO NOT DROP THE DISCRIMINATING TAIL. "ဘရစ္စတိုး စီးတီး", "ကာဒစ်ဖ် စီးတီး", "ဟားလ်စီးတီး"
   keep the city and the club word together. Reading only "စီးတီး" (City) is not a team name.
4. KEEP THE SCRIPT. Burmese cells stay in Myanmar Unicode (U+1000–U+109F). English abbreviations
   printed in Latin letters ("QPR", "AC", "RB", "RAAL", "B", "RC") stay in Latin letters exactly as
   printed — do not transliterate them and do not expand them.
- Team cells carry no weekday, no date and no odds. If your reading of a team cell contains the day
  of the week, you have slipped a column.
- The league header names a competition, never a team. Do not leak a country word into a team cell.

Worked examples (exact column order: G ↑ | Body 1 | Home | time | Away | Body 2 | G ↓):
  "3 -50 | 1 -70 | ↑အယ်ခမာ | 12:15 | စတမ်းဂရုပ် | 1 +50 | 3 +30"
    → homeTeam="အယ်ခမာ", awayTeam="စတမ်းဂရုပ်",
      goalLine="3 -50", handicap="1 -70", awayOdds="1 +50", goalDown="3 +30",
      homeHasArrow=true, awayHasArrow=false
  "3 +60 | = -60 | ↑မာဆေး | 12:15 | ဆယ်တာဘိဂို | = +40 | 3 -80"
    → goalLine="3 +60", handicap="= -60", awayOdds="= +40", goalDown="3 -80",
      homeHasArrow=true, awayHasArrow=false
  "3 -10 | 1 -50 | ဘီလီစတုန်း | 12:15 | ပွဲလှ | ↑1 +30 | 3 -10"
    → arrow on the AWAY team (printed before Body 2), so: homeTeam="ဘီလီစတုန်း",
      awayTeam="ပွဲလှ", goalLine="3 -10", handicap="1 -50", awayOdds="1 +30", goalDown="3 -10",
      homeHasArrow=false, awayHasArrow=true
  "| 2 -60 | ဂျူဗင်တပ် | 12:15 | ပဲလေ့ | ↑2 +40 |"
    → both goal cells are blank, so: goalLine="", goalDown="", handicap="2 -60",
      awayOdds="2 +40", homeHasArrow=false, awayHasArrow=true
  "= -10 | = -10 | အန်ဒါလက် | 12:15 | ဟော်ဖန်ဟိမ်း | = -10 | = -10"
    → no arrow on either side: homeHasArrow=false, awayHasArrow=false
  "3 = | = - | အီမိုနီးယား | 12:15 | ရင်းနစ် | 1 = | 3 -"
    → zero-water values kept intact: goalLine="3 =", handicap="= -", awayOdds="1 =", goalDown="3 -"
```

---

### က၂။ `onlinePrompt` — Online screenshot JSON pass

```text
You are an expert sports betting OCR parser. Parse EVERY fixture visible in this ONLINE betting-site screenshot into the same 7-column table layout used for the Local sheet.

The online site lists each fixture as a PAIR of stacked lines inside a dark block:

  line 1 (teams):   [home team]        [home Body price?]        [away team]        [away Body price?]
  line 2 (goals):   Over               [Goal Over/Under price]   Under

HOW THE SITE SHOWS DIRECT ODDS (ဒဲ့ပေါက်ကြေး) & THE UPPER TEAM (အပေါ်အသင်း / ↑):
- Every fixture shows ONE direct Body price on Line 1, sitting immediately AFTER the upper team (အပေါ်အသင်း):
  1) Price printed BETWEEN the two teams (right after the LEFT / Home team):
     Example: "အင်တာမီလန်        2 +65        တိုရီနို        (blank)"
     → HOME team (အင်တာမီလန်) is the upper team (↑)!
     → homeHasArrow = true, awayHasArrow = false
     → handicap (Body 1) = "2 +65"
     → awayOdds (Body 2) = ""
  2) Price printed on the FAR RIGHT (right after the RIGHT / Away team):
     Example: "လာဇီယို        (blank)        ရိုးမား        = -65"
     → AWAY team (ရိုးမား) is the upper team (↑)!
     → homeHasArrow = false, awayHasArrow = true
     → handicap (Body 1) = ""
     → awayOdds (Body 2) = "= -65"   (KEEP the "=" sign verbatim! Do NOT strip "="!)
- Every fixture shows ONE direct Goal Over/Under price in the middle of Line 2 ("Over   [value]   Under"):
     Example: "Over        3 +10        Under"
     → goalLine (G ↑) = "3 +10"
     → goalDown (G ↓) = ""           (ALWAYS empty for online sheets!)
     → overOdds = "3 +10", underOdds = ""

Field mapping:
- league: Tournament title on its own grey banded header row (e.g. "Italy Serie A", "Spanish La Liga", "France Ligue 1", "English Premier League"). Applies to every fixture below it until the next league header row appears. Ignore star icons.
- A league title is copied whole. Never shorten it, never drop a word, and never rename an unfamiliar
  title to a competition you recognize. On the printed local sheet the same rule protects
  "စပိန် လာလီဂါ - ၂", "ဆွစ်ဇာလန် စူပါလိဂ်" and "ဘယ်လ်ဂျီယမ်လိဂ်" — including the လိဂ် ending, which
  must not become "လီဂ်".
- time: Clock ONLY, extracted from "ပွဲချိန် : DD-MM-YYYY H:MM PM" → return ONLY "6:00 PM", "7:30 PM", "8:30 PM". DROP "ပွဲချိန် :" and DROP the date.
- homeTeam: Exact LEFT team name (Burmese/English as written, e.g. "လာဇီယို", "အက်သလက်တီကို", "ဆန်းဒါးလန်း", "AFC ဘုန်းမောက်").
- awayTeam: Exact RIGHT team name (e.g. "ရိုးမား", "ဗလန်စီယာ", "နော်တင်ဟမ်ဖောရက်", "တိုရီနို").
- handicap (Body 1): Filled ONLY when the Body price is printed BETWEEN Home and Away (Home is upper team). Otherwise "".
- awayOdds (Body 2): Filled ONLY when the Body price is printed on the FAR RIGHT after Away (Away is upper team). Keep "=" verbatim (e.g. "= -65", "= -30"). Otherwise "".
- homeHasArrow: true when Body 1 (handicap) has the price; false otherwise.
- awayHasArrow: true when Body 2 (awayOdds) has the price; false otherwise.
- goalLine (G ↑): The yellow number in the middle of the "Over ... Under" line (e.g. "3 +10", "3 +65", "2 -25", "2 -15", "3 +80", "3 -55").
- goalDown (G ↓): ALWAYS "" for online screenshots.
- overOdds: Same value as goalLine.
- underOdds: ALWAYS "".
- prevHandicap / prevAwayOdds / prevGoalLine / prevGoalDown: ALWAYS "".

WORKED EXAMPLES FROM REAL SCREENSHOTS:
1) Italy Serie A | ပွဲချိန် : 13-12-2026 6:00 PM
   Line 1: "လာဇီယို  |  (blank)  |  ရိုးမား  |  = -65"
   Line 2: "Over     |  3 +10    |  Under"
   → league="Italy Serie A", time="6:00 PM", homeTeam="လာဇီယို", awayTeam="ရိုးမား",
     handicap="", awayOdds="= -65", homeHasArrow=false, awayHasArrow=true,
     goalLine="3 +10", goalDown="", overOdds="3 +10", underOdds=""

2) Spanish La Liga | ပွဲချိန် : 13-12-2026 7:30 PM
   Line 1: "အက်သလက်တီကို  |  1 -55  |  ဗလန်စီယာ  |  (blank)"
   Line 2: "Over          |  3 +65  |  Under"
   → league="Spanish La Liga", time="7:30 PM", homeTeam="အက်သလက်တီကို", awayTeam="ဗလန်စီယာ",
     handicap="1 -55", awayOdds="", homeHasArrow=true, awayHasArrow=false,
     goalLine="3 +65", goalDown="", overOdds="3 +65", underOdds=""

3) English Premier League | ပွဲချိန် : 13-12-2026 8:30 PM
   Line 1: "ဆန်းဒါးလန်း  |  (blank)  |  နော်တင်ဟမ်ဖောရက်  |  = -65"
   Line 2: "Over        |  2 -15    |  Under"
   → league="English Premier League", time="8:30 PM", homeTeam="ဆန်းဒါးလန်း", awayTeam="နော်တင်ဟမ်ဖောရက်",
     handicap="", awayOdds="= -65", homeHasArrow=false, awayHasArrow=true,
     goalLine="2 -15", goalDown="", overOdds="2 -15", underOdds=""

4) Italy Serie A | ပွဲချိန် : 13-12-2026 8:30 PM
   Line 1: "အင်တာမီလန်  |  2 +65  |  တိုရီနို  |  (blank)"
   Line 2: "Over       |  3 -55  |  Under"
   → league="Italy Serie A", time="8:30 PM", homeTeam="အင်တာမီလန်", awayTeam="တိုရီနို",
     handicap="2 +65", awayOdds="", homeHasArrow=true, awayHasArrow=false,
     goalLine="3 -55", goalDown="", overOdds="3 -55", underOdds=""

EVERY ROW MUST CONTAIN ALL OF THESE KEYS: league, time, homeTeam, awayTeam, handicap, awayOdds, homeHasArrow, awayHasArrow,
goalLine, goalDown, overOdds, underOdds, prevHandicap, prevAwayOdds, prevGoalLine, prevGoalDown.

CRITICAL ACCURACY RULES:
- Never swap the left (Home) and right (Away) team names.
- Never put an Away far-right price (like "= -65") into Body 1 (handicap) — it MUST go into Body 2 (awayOdds) with awayHasArrow=true.
- Never put a Home middle price (like "2 +65") into Body 2 (awayOdds) — it MUST go into Body 1 (handicap) with homeHasArrow=true.
- Never strip "=" from "= -65" or "= -30". Preserve signs (=, +, -) and digits verbatim.
- Copy numbers verbatim: "3 +10" stays "3 +10", "3 +65" stays "3 +65", "2 -25" stays "2 -25". Never add, round, or recalculate any number.
- "Over" and "Under" are labels, NOT team names.
- Read EVERY fixture in the screenshot from top to bottom; do not skip any row.
- Return ONLY valid JSON with key "scannedMatches".
```

---

### က၃။ `ocrLocalPrompt` — Step 1 verbatim transcription (Local)

```text
Copy EVERY line of text from this printed Burmese football odds sheet verbatim into plain text.
Do NOT output JSON, markdown fences, or explanations.
Skip top date banners like "( 12.12.2026 ) စနေနေ့" and column header rows like "G ↑ | Body | ... | Body | G ↓".
CRITICAL SCRIPT RULE: Every non-English character on this sheet is MYANMAR / BURMESE Unicode (U+1000–U+109F). NEVER output Khmer, Thai, Lao, or Devanagari characters.
CRITICAL ACCURACY RULE: Read ONLY the exact printed glyphs — do NOT guess or substitute a more famous club name (never swap an unfamiliar club name for Monaco, Bournemouth, Millwall, etc.).
Preserve exact Burmese spelling, English letters (e.g. "PSG", "QPR", "Utd", "RB လစ်ဇီ", "RAAL", "B", "RC"), digits, "=", "+", "-", "am/pm" (e.g. "3:00am"), and the "↑" arrow symbol.
Read strictly top to bottom, left to right. Use " | " between columns.
Put each league header on its own line starting with: [LEAGUE] <exact league name>
LEAGUE NAMES — copy the glyphs, do not repair them into something that looks tidier:
- A league header is printed in the time column. Copy every word of it.
- Never drop a word from a competition: "စပိန် လာလီဂါ" is not "စပိန် လီဂ", and "စပိန် လာလီဂါ - ၂"
  keeps both "လာလီဂါ" and the trailing "၂".
- "လိဂ်" (ending in asat ga) must not be copied as "လီဂ်" (long ii). They are different words.
- If you cannot place a league header, copy the unfamiliar glyphs as printed. Do not rename it to a
  competition you recognize.
Put each match on ONE line in this exact 7-column order (write (blank) if a cell such as G↑ or G↓ is empty):
G↑ | Body1 | HomeTeam | Time | AwayTeam | Body2 | G↓
DO NOT SKIP short two-symbol Body1 odds like "= -", "= =", "1 =", "2 -", "3 =", "4 -" right next to G↑ — never slide G↑ into Body1.
Check the narrow vertical arrow gap immediately left of EVERY HomeTeam AND immediately right of EVERY AwayTeam for "↑", and keep "↑" attached to whichever side it is printed on (e.g. "↑စတုဂတ်", "↑လီဗာပူး", "↑= -60", "↑1 +60").
Preserve zero-water values verbatim (e.g. "= =", "= -", "4 -", "3 -", "1 =", "3 =").
UPDATED PRICES — when a cell holds TWO prices:
- The sheet is updated after ~5:30pm by crossing out the old price and writing the new one beside it
  (the new price is printed in RED, the crossed-out one in BLACK).
- Copy BOTH values in the order printed, wrapped as: ~~old price~~ new price
  For example a Body cell printed as a struck "2 +60" with a red "2 +80" beside it becomes:
  ~~2 +60~~ 2 +80
- Use the SAME wrapping inside G↑, Body1, Body2 and G↓ cells. Never merge the two into one number and
  never drop the crossed-out value.
- A cell with a single unchanged price is copied as-is, with no ~~ mark.
NAME CELLS — read them, do not reconstruct them:
- A team cell is one printed line. Copy every glyph of that line and nothing from a neighbouring column: no
  weekday, no date, no odds, no country name.
- If the same name comes out for the Home and the Away cell of one match, one of the two readings is wrong.
  Re-read both cells; a match always has two different clubs.
- Never substitute a better-known club for an unfamiliar printed name. Copy the unfamiliar glyphs.
- Latin abbreviations print as Latin ("QPR", "AC", "RB", "RAAL", "RC", "B") — keep them, do not translate.
Copy every match row from top to bottom. Do not skip any row or recalculate any number.
```

---

### က၄။ `ocrOnlinePrompt` — Step 1 verbatim transcription (Online)

```text
Copy EVERY fixture from this betting-screen screenshot verbatim into plain text.
Do NOT output JSON, markdown fences, or explanations.
Preserve exact Burmese spelling, English letters, digits, "=", "+", "-".
Put each league header on its own line starting with: [LEAGUE] <exact league name>
For each fixture, output these lines verbatim (write (blank) for an empty price slot so position is preserved):
[TIME] <exact time text>
<LeftHomeTeam> | <MiddleBodyPriceOrBlank> | <RightAwayTeam> | <FarRightBodyPriceOrBlank>
Over | <GoalLineValue> | Under
Never strip "=" from "= -65". Copy every fixture from top to bottom. Do not skip any row.
```

---

### က၅။ `buildTextParsePrompt` — Step 2 (Step 1 စာသားကို prompt ထဲ ထည့်)

Step 1 က ထွက်လာတဲ့ plain text ကို Step 2 prompt ရဲ့ **အောက်ဆုံးမှာ** ကပ်ထည့်သည်။ စာသားအစစ် (§2543/§2589 လိုင်းတွေကို concatenate လုပ်တာမဟုတ်၊ template):

```text
<prompt>

TRANSCRIBED TEXT FROM THE IMAGE (Step 1 OCR output — use this text directly and preserve every spelling, digit, sign, and arrow verbatim):
---
<copiedText>
---

Additional <LOCAL|ONLINE> notes:
<user text>
```

`<copiedText>` က Cloud Vision သို့မဟုတ် `ocrLocalPrompt`/`ocrOnlinePrompt` က ထွက်လာတဲ့ စာသား။
	extit{Additional notes} က user က Scan screen မှာ ရိုက်ထည့်လျှင်သာ ပါသည်။

---

### က၆။ `localNamesPrompt` — Team-name ဒုတိယဖတ်

`NAME_CHECK_TIMEOUT_MS > 0` နဲ့ `local` စာရွက်ဖြစ်မှ run သည်။ `localPrompt` နဲ့ **ပြိုင်တွဲ** (parallel) ခေါ်သည် — နှစ်ဖက်ရလဒ် မတူရင် `nameCheck: "diff"` ဖြစ်ပြီး UI က "ပြန်စစ်ပါ" ပြသည်။

```text
You are reading ONLY the two team-name cells of a printed Burmese football odds sheet (ကြေးစာရွက်).
Do NOT read odds, goal lines, times or arrows. Team names only.

Every match row has a LEFT team cell (home) and a RIGHT team cell (away), with the time column
between them. Number the match rows from the top of the list starting at 0, in printed order.
Skip league header rows and the footer line — they are not matches.

For every match row return:
  index     the 0-based row number
  homeTeam  the LEFT team cell, exactly as printed
  awayTeam  the RIGHT team cell, exactly as printed

Copy the Burmese spelling character by character. Do not translate, do not romanise, do not add or
drop letters, and never append an English word (such as a weekday) that is not printed in that cell.
If a cell is hard to read, return the closest exact glyphs you can see — never leave it blank.
Return ONLY valid JSON with key "names".
```

---

### က၇။ `pairPrompt` — Local ↔ Online မတွဲနိုင်တဲ့ row တွဲခြင်း

`matchRowsDeterministically()` က မတွဲနိုင်တဲ့ row ကျန်မှသာ ခေါ်သည်။ `localIndex`/`onlineIndex` က **array index** (row တစ်ခုချင်း)။

```text
Match the following football fixtures between LOCAL and ONLINE lists by team names (including Burmese ↔ English transliterations such as "အာဆင်နယ်" ↔ "Arsenal", "ဗလန်စီယာ" ↔ "Valencia") and compatible match time.
Do NOT guess or swap home/away sides unless both team names match. Only include high-confidence pairs.

LOCAL unmatched:
${JSON.stringify(localCandidates)}

ONLINE unmatched:
${JSON.stringify(onlineCandidates)}

Return ONLY valid JSON: { "pairs": [ { "localIndex": number, "onlineIndex": number } ] }
```

---

### က၈။ Roster prompt — `/api/generate-team-names`

```text
Create a roster of the current teams in the football competition "${leagueName}"${seasonName ? ` for the ${seasonName} season` : ""}.
Important rules for interpreting the competition name:
- The user may request ANY football competition from ANY country worldwide — including top-flight leagues, lower divisions (2nd/3rd/4th tier, etc.), domestic cups, women's/youth leagues, continental tournaments (e.g. UEFA, AFC, CAF, CONMEBOL, CONCACAF), or national-team tournaments.
- The name may be written in Burmese, informal Burmese shorthand, English, or a mix of both.
- Match the EXACT country AND EXACT division/tier/cup requested. Never substitute a country's top division when the user asks for a lower tier, cup, or different region/country (for example: "Scottish Championship" is Scotland, not England; "AFC Champions League" is Asia, not UEFA; "အင်္ဂလန် ချန်ပီယံရှစ်" is England EFL Championship, not Premier League).
For each team/club, return:
- "burmese": the primary Burmese-script name commonly printed on Myanmar football odds sheets (ကြေးစာရွက်), e.g. "အတာလန္တာ", "ဘိုလော့ဂ်နာ", "အာဆင်နယ်". Must be written in Myanmar script, not romanized.
- "name": the clean standard English team name, e.g. "Atalanta", "Bologna", "Arsenal".
- "aliases": an array of common alternate spellings and nicknames in BOTH English and Burmese used on betting sites and printed sheets — include official full/short English names (e.g. "Atalanta BC", "Bologna FC", "Man Utd") AND alternate Burmese spellings or abbreviations (e.g. "အေတီစီ", "အတာလန္တာဘီစီ", "ဘိုလော့ညာ", "မန်ယူ"). Do not repeat the exact "name" or "burmese" value inside "aliases".
Include the full competition roster, not just famous teams. Do not invent clubs or include coaches or historical teams that are not in the requested season. If the season is ambiguous, use the latest completed or currently active season you know and return your best-known roster for human review.
Return JSON only with this shape: {"teams":[{"burmese":"အတာလန္တာ","name":"Atalanta","aliases":["Atalanta BC","အေတီစီ","အတာလန္တာဘီစီ"]},{"burmese":"ဘိုလော့ဂ်နာ","name":"Bologna","aliases":["Bologna FC","ဘိုလော့ညာ"]}]}. The user will review and edit every row before saving.
```

---

### က၉။ Prompt ပြင်ချင်ရင် — ဘယ်နေရာ ပြင်မလဲ

| ပြဿနာ | ပြင်ရန် နေရာ | သတိ |
|---|---|---|
| ကော်လံ လွဲဖတ် (G↑ ↔ Body1) | `localPrompt` — `THE COLUMN ORDER IS FIXED` ဘလောက် | လိုင်း 2546–2557 |
| `↑` ဘယ်ဘက်/ညာဘက် လွဲ | `localPrompt` — `WHERE THE ↑ IS PRINTED` + worked example ၃ | လိုင်း 2583–2591 |
| သုည-ရေ ("3 -", "= -") ပျောက် | `localPrompt` — `ZERO-WATER NOTATION` | `scan-utils.normalizeOddsToken` ပါ စစ်ပါ |
| ကြေးအဟောင်း (ခြစ်) ကို လွဲ | `localPrompt` — `READING THE PRICE-UPDATE MARKUP` | ~~old~~ new format |
| လိဂ်အမည် အတို | `localPrompt` — `LEAGUE HEADER READING` | `လိဂ်` vs `လီဂ်` ကွဲသည် |
| ကလပ် အမည် လွဲ / ဆင်တူကလပ် အစားထိုး | `localPrompt` — `TEAM NAME READING` ၄ ချက် | registry snap က နောက်မှ ဖမ်းသည် |
| Online `=` ပျောက် | `onlinePrompt` — `KEEP the "=" sign verbatim` | Body 2 ထဲ |
| Online Over/Under လွဲ | `onlinePrompt` — `HOW THE SITE SHOWS DIRECT ODDS` | `underOdds` အမြဲ `""` |
| စာလုံး ဖတ်မှားမှု (မြန်မာ) | `ocrLocalPrompt` | Step 1 ကို ပြင်တာ ပိုထိရောက်သည် |

**သတိ — prompt တစ်ခုကို ပြင်တိုင်း:**

1. ဒီဖိုင်ထဲက မိတ္တူကို **လက်ဖြင့် update** လုပ်ပါ (လိုင်းနံပါတ်လည်း)။
2. `npm test` — `scan-real-sheet.test.ts` က တကယ့်စာရွက်တစ်ခုလုံး regression ဖြစ်သည်။
3. `npm run build` — `npm start`/Vercel က `server.js` (compiled) ကို ဖတ်သည်။

---

## နောက်ဆက်တွဲ ခ — Data Schema (field တစ်ခုချင်း)

ဒီအပိုင်းက app ထဲ စီးဆင်းနေတဲ့ data shape တစ်ခုချင်း ဖော်ပြချက်ပါ။ Field အမည်တူရင် type လည်း အတူတူပဲ — `lib/` က server/CLI/test အတွက်၊ `src/App.tsx` က UI အတွက် (သီးခြား declare ထားသည်)။ ကြေးအားလုံးကို **string** အဖြစ်သာ သိမ်းသည်။

### ခ၁။ `ScannedMatchRow` — scan တစ်ကြောင်း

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

### ခ၂။ `/api/scan-sheet` — Request / Response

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

### ခ၃။ `/api/compare-scanned` — Request / Response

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

### ခ၃.၁။ Myanmar Local Odds — ဖတ်နည်း / ခြားနားချက် / 20-gap

> Local စာရွက် (Myanmar odds) ဖတ်တဲ့ စည်းမျဉ်း။ Body/Goal pair gap နားလည်ရန်။

**Notation**
- Format: `level + water` (ဥပမာ `1+80`, `1-50`, `=+30`, `2-`, `=-10`)
- `=` = level 0 (သရေ/draw level). `1,2,3...` = goal handicap level
- `+X` = plus water, `-X` = minus water, `-` / `=` (water နေရာ) = 0 (even)
- `=-` = သရေကျ (0-0/1-1) အားလုံးရှုံး — draw-all-lose base reference

**ခြားနားချက် (difference) တွက်နည်း**
- **Level တူ၊ တစ်ဖက်တည်း:** water ခြားနားချက် တိုက်ရိုက်နုတ်
  - `1+90` vs `1+50` = 40
  - `1-` vs `1+30` = 30
  - `2+80` vs `2-` = 20 (2+80 က 2- ပြည့်/next ဖြစ်ဖို့ 20 လို)
- **Level တူ၊ + / - နှစ်ဖက်ကွဲ:** နှစ်ဖက် water ပေါင်း
  - `1-10` vs `1+40` = 10 + 40 = 50
- **Level ကျော် (adjacent level):** တစ်ဖက်စီ next-level ကို လိုတဲ့ units ပေါင်း
  - `=-` vs `1+70` = 0 + 30 = 30
  - `=+90` vs `1+90` = 10 + 10 = 20 (1+90→2 လို 10, =+90→1 လို 10)

**Standard pair gap (juice/margin) = 20 (2 ချက်)**
- Local စာရွက်မှာ **Body pair (အိမ်/ဧည့်)** ရော **Goal pair (G↑ Over / G↓ Under)** ရော ပုံမှန် gap = **20**
- Opposite-sign pair: `= -80 / = +60` = 20, `1 +30 / 1 -50` = 20, `1 -80 / 1 +60` = 20
- Even/base pair: `1 +80 / 1 -` = 20 (1+80 က next level ကို 20 လို)
- Same-minus pair: `= -10 / = -10` = 10+10 = 20
- Cross-level pair: `= +90 / 1 +90` = 10+10 = 20, `3 +90 / 2 +90` = 10+10 = 20

**မှတ်ချက်**
- 1 ချက် = 10 units, 10 ချက် = 100 units = 1 level
- `+` water ကြီးလေ next level နဲ့ နီးလေ (`1+90` က 2 ကို 10 ပဲလို)
- Pair gap 20 သည် normal bookmaker margin; မတူတဲ့ gap (0/40/80...) တွေ့ရင် margin ပြောင်းနေတဲ့ case

---

### ခ၄။ Team-Names Registry — `data/team-names.json`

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

### ခ၅။ Live Scores — `lib/livescores.ts`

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

### ခ၅.၁။ 555mix Odds — `lib/mix555.ts`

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
> `apiFetch.ts` ကို မသုံးရ — အဲဒါက same-origin `/api/*` အတွက် Firebase token ပါတွဲသည်။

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

### မြင်ရမည့် အပိုင်း

| နေရာ | အကြောင်း |
|---|---|
| Scan tab toggle (ဖုန်း + desktop) | သုံးကော်လံ — Local (အစိမ်း) / **555mix (အဝါ `warn-fill`)** / Online (အပြာ၊ အရန်) |
| Pull row (555mix tab မှာသာ) | ဆွဲယူ ခလုတ် + "နောက်ဆုံး ရယူ ၁၄:၃၂" + error စာကြောင်း |
| ပွဲတန်း (table + ဖုန်း card) | badge **"ပြောင်း ၃ ကြိမ် · ၁၄:၃၂"** — အသင်းနာမည် အောက်၊ ကြေးမရွေ့သော ပွဲတွင် မပေါ်။ နှိပ်ရင် ကြေးရွေ့မှတ်တမ်း popover/modal ပွင့် (ဖုန်း/desktop နှစ်မျိုးလုံး သုံးနိုင်) |
| CSV | ကော်လံ ၁–၉ အတူ၊ အဆုံးတွင် **Moves / Last Move / High Tax** ထပ် |

### မဖြစ်မနေ စည်းမျဉ်း

1. **OCR ကို မထိရ** — endpoint ကျိုး/ပြောင်း/ပိတ်ရင် Local နဲ့ Online scan ဆက်အလုပ်လုပ်ရမည်။ Error ကို 555mix tab မှာသာ ပြမည်၊ scan data ကို မဖျက်ရ။
2. **အသင်းနာမည် မပြင်ရ** — 555mix ရဲ့ မြန်မာ/English ကို အတိုင်း သိမ်း။ alias ဖြေရှင်းတာကို `matchRowsDeterministically` က လုပ်ပြီးသား။
3. **Badge က 555mix tab မှာသာ** — history key က `mix555Id`၊ Local/Online row မှာ မပါ။
4. **Reference images မရှိ** — `currentReferenceImages` က 555mix တွင် `[]` ပြန်သည်။
5. **Endpoint တစ်နေရာတည်း** — `MIX555_ENDPOINT`။
6. **LiveScores နာမည်ကွဲမှု** — `mix555CatalogToRegistry()` က `MIX555_LIVE_LEAGUE_NAMES` / `MIX555_LIVE_TEAM_NAMES` ကနေ လိဂ်/အသင်းနာမည်ကို LiveScores နာမည်ပြောင်းပြီး **link registry** ထဲမှာသာ ထည့်သည်။ Row ပေါ်မှာ 555mix နာမည်အတိုင်း ပြသည်။
7. **555mix Catalog** — `/api/mix555/teams` (D1) က cloud catalog နဲ့ `mix555Scanned` ကနေ `buildMix555Catalog` တည်ဆောက်တဲ့ live catalog ကို `mergeMix555Catalogs` ဖြင့် ပေါင်းသည်။ Dedup key က NFKC/အသံသင်္ကေတ/ပုဒ်ဖြတ်သင်္ကေတ နဲ့ FC/AFC/CF စတဲ့ အသင်းရှေ့/အနောက်စကားလုံးများကို ဖျောက်ထားသည်။ Custom alias ကို `odds_mix555_team_aliases_v1` (team-only key) မှာ သိမ်းပြီး ဝင်ရောက်ထားရင် `GET/PUT /api/mix555/aliases` ကတဆင့် D1 `mix555_meta (key='team_aliases')` နဲ့ device အားလုံးသို့ sync လုပ်သည်။

**555mix Team Names နှင့် Link အခြေအနေ**

- **New today** — `firstSeenAt` က Myanmar ရက်စွဲနဲ့ တွက်သည်။ D1 မရတဲ့ fallback တွင် device ရဲ့ ပထမဆုံးတွေ့ချိန်ကို `odds_mix555_first_seen_v1` မှာ သိမ်းထားသဖြင့် poll တိုင်း အသင်းအားလုံး "အသစ်" မဖြစ်တော့ပါ။ ပထမဆုံးအကြိမ် baseline မရှိသေးရင် လက်ရှိအသင်းများကို ယမန်နေ့အဖြစ် သတ်မှတ်ပြီး နောက်မှရောက်လာတဲ့အသင်းကိုသာ "အသစ်" ပြသည်။
- **Alias key** — `mix555TeamAliasKey()` က အသင်းနာမည်တစ်ခုတည်းကို ယူသည် (`FC`/punctuation စသည်ဖြင့် normalize)။ League နာမည်ပြောင်းလည်း alias မပျောက်ပါ။ ဟောင်း `league::team` key များကို load ချိန်တွင် `migrateMix555CustomAliases()` က အလိုအလျောက် ပြောင်းပေးသည်။
- **Sync** — Sign-in ဝင်ထားရင် alias ကို D1 `mix555_meta` မှာ သိမ်းပြီး device အားလုံးမှာ ရသည်။ D1 မရ/offline ဆိုရင် localStorage copy ဆက်သုံးသည်။
- **Teams panel** — အသင်းတစ်သင်းစီတွင် `Linked` / `Unlinked` / `No live data` badge၊ ကိုက်နေတဲ့ LiveScores နာမည်နှင့် မကိုက်ရင် အကြောင်းပြချက်ပြသည်။ Unlinked ဖြစ်ပြီး နာမည်တူ/နီးစပ်တဲ့ LiveScores အသင်းရှိရင် အကြံပြုချက်ကို နှိပ်ရုံနဲ့ alias အဖြစ် သိမ်းပြီး ချိတ်နိုင်သည်။
- **အသင်းအသစ်ရောက်လာလျှင်** — 555mix tab ပေါ် `+N` badge နှင့် panel summary မှာ ပြပြီး initial load ပြီးနောက် အသင်း/လိဂ်အသစ်ဝင်လာရင် toast ပြသည်။

---

### ခ၆။ `src/App.tsx` — localStorage Keys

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

### ခ၇။ `SavedHistoryItem`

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

### ခ၈။ Baseline — "မူလကြေး သိမ်းမည်"

`lib/scan-utils.ts`

```ts
snapshotBaselineRows(rows)              // deep copy သိမ်း
applyBaselineToScan(rows, baseline)     // scan အသစ်ပေါ် မူလကြေး တွဲ
baselineRowKey(row)                     // league+time+teams
splitPricePair(raw)                     // "~~old~~ new" → { current, prev }
```

**`~~` ပုံစံ:** Step 1 OCR က ကြေးနှစ်ခုကို `~~2 +60~~ 2 +80` (ခြစ်ထား → အသစ်) အနေဖြင့် ရေးသည်။ `splitPricePair()` က ခွဲပြီး `current` ကို `handicap`၊ `prev` ကို `prevHandicap` ထဲ ထည့်သည်။

---

### ခ၉။ Scan Mode Presets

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

---

## နောက်ဆက်တွဲ ဂ — App Map (App.tsx index)

`src/App.tsx` သည် လိုင်း ၁၀,၃၃၀ ရှိသည် — UI တစ်ခုလုံး ဒီဖိုင်တစ်ခုတည်းထဲမှာ။ ဒီအပိုင်းက **နေရာရှာရန် index** ပါ။ လိုင်းနံပါတ်များက `HEAD e2a693f` အလိုက်ဖြစ်သည် — ကုဒ်ပြင်လိုက်ရင် ရွေ့သွားမည်ဖြစ်သောကြောင့် **အမည်ဖြင့် ရှာပါ**။

### ဂ၁။ ဖိုင်ဖွဲ့စည်းပုံ (အပေါ်မှ အောက်)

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

### ဂ၂။ State (111 ခု) — domain အလိုက်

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

### ဂ၃။ Effects (၂၈ ခု) — အရေးကြီးဆုံး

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

### ဂ၄။ Handlers — ၄၅ ခု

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

### ဂ၅။ Components & Props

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

### ဂ၆။ Search — ဘယ် width မှာ ဘယ်ဟာ

| Width | Control | ဖိုင် |
|---|---|---|
| < 768 | Greeting row ရဲ့ search icon → sheet | `HomeGreeting.trailing` + `HomeSearchOverlay` |
| 768–1279 | အတူတူ (header `<GlobalSearch>` မရှိ) | အတူတူ |
| ≥ 1280 | header `GlobalSearch` + `Ctrl+K` | `GlobalSearch` |

**စည်းမျဉ်း:** width တစ်ခုစီမှာ search control **တစ်ခုတည်း** ရှိရမည်။ `xl:hidden` (greeting) ↔ `hidden xl:block` (header) က အဲဒါကို ထိန်းသည်။

---

### ဂ၇။ `src/` lib — export တစ်ခုချင်း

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

### ဂ၈။ `lib/` (server + CLI) — export တစ်ခုချင်း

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

### ဂ၉။ Server functions — `server.ts`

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

### ဂ၁၀။ ကုဒ် ပြင်ချင်ရင် — လမ်းညွှန်

| လုပ်ချင်တာ | ပြင်ရမည့်ဖိုင် |
|---|---|
| ကြေးဖတ်ပုံ ပြောင်း | `server.ts` `localPrompt`/`onlinePrompt` → နောက်ဆက်တွဲ က |
| စာလုံးဖတ်မှား ဖြေရှင်း | `lib/myanmar-ocr-fix.ts` |
| ကြေးတွက်ချက် စကေး | `lib/odds-math.ts` (`score200`) |
| ဇယားကော်လံ ထပ်ထည့် | `ScannedMatchRow` (3 နေရာ: `lib/scan-utils.ts`၊ `src/App.tsx`၊ prompt) |
| Tab အသစ် | `AppTab` (`Sidebar.tsx`) → `App.tsx` state + JSX + `searchHits` |
| Search ရလဒ် အသစ် | `searchHits` (`App.tsx:4598`) |
| ဒီဇိုင်း/animation | `src/index.css` (tokens + `@keyframes`) |
| Layout/breakpoint | `App.tsx` shell + `src/index.css` spacing tokens |
| API route အသစ် | `server.ts` (route + limiter) → `api/index.js` က အလိုအလျောက် ရ |
| Registry ပုံစံ | `data/team-names.txt` → `npm run teams:compile` |

---

## အရေးကြီး လုပ်ဆောင်ရန် (Priority Reminder — 2026-12-25)

1. **Local Baseline နှင့် 555mix ကြား ကြေးအဟ (Odds Gap) တွက်ချက်ခြင်းနှင့် ထုတ်ယူခြင်း** *(အရေးကြီးဆုံး — မနက်ဖြန် ဆက်လုပ်ရန်)*
   - Local Baseline (`localScanned`) နှင့် 555mix (`mix555Scanned`) ပွဲစဉ်များကို တိုက်ဆိုင်ချိတ်ဆက်ပြီး **Body / Goal / Side Flip ကြေးအဟ (gap)** ကို အတိအကျ တွက်ချက်မည်။
   - တွက်ချက်ထွက်လာသော ကြေးအဟဒေတာကို user-facing Web / APK ဘက်သို့ သီးသန့် ယူထုတ် (extract / API / feed) သုံးနိုင်အောင် ပြင်ဆင်မည်။
2. **User-facing Web / APK App**
   - Admin / Scan tool များ မပါဝင်ဘဲ **Live Score၊ Result၊ ကြေးအဟ (Odds Gap)** တို့ကိုသာ ပြသမည်။
   - UI concept mockups saved at `/src/assets/images/user_app_mobile_v2_1798190812242.jpg` (Mobile/APK) and `/src/assets/images/user_app_web_mockup_1798190797571.jpg` (Web/Tablet 2-pane layout).

---

*Last verified: 2026-12-25 · Priority reminder saved for Local vs 555mix odds gap calculation & extraction*
