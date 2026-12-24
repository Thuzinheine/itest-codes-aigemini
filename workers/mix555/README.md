# 555mix ကြေးမှတ်တမ်း Collector (Cloudflare Workers + D1)

ဒီ Worker က `https://api.555mix.com/api/collections/last/all` ကို **၁ မိနစ်တစ်ကြိမ် (၂၄ နာရီ)** အလိုအလျောက် စောင့်ဆွဲပြီး—
- ပွဲအသစ် / နေ့သစ် slate ပေါ်လာတာနဲ့ ပထမဆုံးတွေ့တဲ့ကြေးကို **`opening` (အထိုင်ကြေး)** အဖြစ် ၁ ကြိမ်တည်း Lock ချသိမ်းပါတယ်။ (`INSERT OR IGNORE` သုံးထားလို့ နောက်ပိုင်း ဘယ်တော့မှ overwrite မလုပ်ပါဘူး။)
- ဘော်လုံးပွဲတွေ ပြီးလို့ 555mix API ဗလာဖြစ်သွားချိန်မှာလည်း **အရင်နေ့ မှတ်တမ်းတွေကို မဖျက်ဘဲ** ဆက်သိမ်းထားပါတယ်။
- `Body` / `Goal` / `ဘက်ပြောင်း (Upper/Lower flip)` တစ်ခုခု ပြောင်းမှသာ D1 ထဲ ရေးတာကြောင့် Free quota ကို အများကြီး သက်သာစေပါတယ်။
- ဖုန်း/ကွန်ပျူတာ Device အားလုံးက `GET /api/mix555/snapshot` ကနေပဲ ဖတ်တာကြောင့် Opening ကြေးနဲ့ ကြေးရွေ့မှတ်တမ်း **၁၀၀% တူညီ** ပါတယ်။

---

## လိုအပ်ချက်များ
- ရှိပြီးသား အခမဲ့ **Cloudflare အကောင့်** (Credit card မလိုပါ)
- ကွန်ပျူတာမှာ **Node.js (v18+ သို့မဟုတ် v22)** သွင်းထားပြီးသားဖြစ်ရပါမယ်

---

## နည်းလမ်း (၁) — Command မရိုက်ဘဲ Cloudflare Dashboard ကနေ တိုက်ရိုက်လုပ်နည်း ⭐ အလွယ်ဆုံး

Terminal လုံးဝ မသုံးဘဲ browser ထဲကနေ အောက်က **၅ ဆင့်** ပဲ နှိပ်လုပ်လို့ ရပါတယ်—

1. **D1 Database ဖန်တီးပါ**
   - Cloudflare Dashboard → **Storage & Databases → D1 SQL Database → Create** နှိပ်ပါ။
   - နာမည်ကို **`mix555-odds`** လို့ ပေးပြီး Create နှိပ်ပါ။
2. **Table တွေ တည်ဆောက်ပါ**
   - ဖန်တီးပြီးသား `mix555-odds` ထဲဝင် → **Console** tab ကို ဖွင့်ပါ။
   - `workers/mix555/schema.sql` ထဲက စာသားအားလုံးကို copy ယူပြီး paste ချကာ **Execute** နှိပ်ပါ။
3. **Worker ဖန်တီးပြီး Code Paste ချပါ**
   - **Workers & Pages → Create → Create Worker → Deploy** (Hello World နဲ့ အရင် ဖန်တီး) နှိပ်ပါ။
   - ပြီးရင် **Edit code** နှိပ်ပြီး ရှိပြီးသား code ကို အကုန်ဖျက်ကာ **`workers/mix555/worker.bundle.js`** ထဲက စာသားအားလုံးကို paste ချပြီး **Deploy** နှိပ်ပါ။
4. **D1 Database ကို ချိတ်ပါ (Binding)**
   - Worker ရဲ့ **Settings → Bindings → Add → D1 Database** ကို ရွေးပါ။
   - **Variable name**: `DB` *(စာလုံးအကြီး)*
   - **D1 database**: `mix555-odds` → **Save / Deploy** နှိပ်ပါ။
   - *(Optional: `COLLECT_SECRET` ထည့်ချင်ရင် Settings → Variables and Secrets → Add Secret မှာ ထည့်ပါ။)*
5. **၁ မိနစ်တစ်ကြိမ် Cron Trigger ဖွင့်ပါ**
   - Worker ရဲ့ **Settings → Trigger Events → Add Cron Trigger** နှိပ်ပါ။
   - **`* * * * *`** လို့ ရွေး/ရိုက်ပြီး **Add Trigger** နှိပ်ပါ။

ပြီးရင် Worker URL (`https://<name>.<subdomain>.workers.dev`) ကို Vercel → Environment Variables ရဲ့ **`VITE_MIX555_SYNC_URL`** မှာ ထည့်ပြီး Redeploy လုပ်လိုက်ရုံပါပဲ။ *(App က same-origin `/api/mix555/snapshot` ကို အရင်စမ်းပြီး မရမှသာ ဒီ URL ကို သုံးပါတယ်။)*

*(မှတ်ချက်: Worker code ပြင်ပြီးတိုင်း `npx esbuild workers/mix555/src/index.ts --bundle --format=esm --target=es2022 --outfile=workers/mix555/worker.bundle.js` နဲ့ bundle ပြန်ထုတ်ထားဖို့ လိုပါတယ်။)*

---

## နည်းလမ်း (၂) — Terminal / Command Prompt နဲ့ Setup လုပ်နည်း

### အဆင့် (၁) — `workers/mix555` ဖိုဒါထဲ ဝင်ပြီး Cloudflare Login ဝင်ပါ
Project ဖိုဒါအောက်ကနေ အောက်က command တွေကို ရိုက်ပါ—

```bash
cd workers/mix555
npx wrangler login
```

- Browser အလိုအလျောက် ပွင့်လာပါမယ်။
- ရှိပြီးသား Cloudflare အကောင့်နဲ့ Login ဝင်ပြီး **Allow** နှိပ်ပေးပါ။
- *(ပထမဆုံး `npx wrangler` ခေါ်ချိန်မှာ `Ok to proceed? (y)` လို့ မေးရင် `y` ရိုက်ပြီး Enter နှိပ်ပါ။)*

---

### အဆင့် (၂) — D1 Database ဖန်တီးပြီး `database_id` ထည့်ပါ

```bash
npx wrangler d1 create mix555-odds
```

အောင်မြင်ရင် Terminal မှာ အောက်ကလို ပြလာပါမယ်—

```toml
[[d1_databases]]
binding = "DB"
database_name = "mix555-odds"
database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

1. အဲဒီ **`database_id`** တန်ဖိုးကို ကူးယူပါ။
2. `workers/mix555/wrangler.toml` ဖိုင်ကို ဖွင့်ပါ။
3. `REPLACE_WITH_D1_DATABASE_ID` နေရာမှာ ကူးထားတဲ့ `database_id` အစစ်ကို အစားထိုးပြီး Save လုပ်ပါ။

*(မှတ်ချက်: Cloudflare Dashboard ထဲမှာ `Workers & Pages → D1 SQL Database → Create` ကနေလည်း ဖန်တီးပြီး `Database ID` ကို ကူးထည့်လို့ ရပါတယ်။)*

---

### အဆင့် (၃) — Database Table (`schema.sql`) တည်ဆောက်ပါ

```bash
npx wrangler d1 execute mix555-odds --remote --file=./schema.sql
```

- **`--remote`** ကို မမေ့ပါနဲ့ (ဒါမှ Cloudflare အပေါ်က D1 အစစ်ထဲမှာ table တွေ တည်ဆောက်မှာပါ)။
- `mix555_slates`, `mix555_matches`, `mix555_changes`, `mix555_meta` ဆိုတဲ့ table ၄ ခု အလိုအလျောက် ဖြစ်သွားပါမယ်။

---

### အဆင့် (၄) — Secret key သတ်မှတ်ပါ *(ချက်ချင်း စမ်းဆွဲချင်ရင် သုံးရန် · Optional)*

```bash
npx wrangler secret put COLLECT_SECRET
```

- ကိုယ်ကြိုက်တဲ့ လျှို့ဝှက်စာသား အရှည်တစ်ခု (ဥပမာ random string) ရိုက်ပြီး Enter နှိပ်ပါ။
- ဒါက `POST /api/mix555/collect` ကို သူစိမ်းတွေ မခေါ်နိုင်အောင် ကာကွယ်ပေးတဲ့ key ပါ (ဘယ်သူ့ကိုမှ မမျှပါနဲ့)။

---

### အဆင့် (၅) — Worker ကို Deploy တင်ပါ

```bash
npx wrangler deploy
```

- Deploy ပြီးတာနဲ့ Terminal အောက်ဆုံးမှာ သင့် Worker ရဲ့ URL ပေါ်လာပါမယ်—
  ```
  https://mix555-odds-tracker.<your-subdomain>.workers.dev
  ```
- အဲဒီ URL ကို သေချာမှတ်ထားပါ။
- ၁ မိနစ်တစ်ကြိမ် run မယ့် Cron Trigger (`* * * * *`) ပါ အလိုအလျောက် ဖွင့်ပြီးသား ဖြစ်သွားပါမယ်။

*(ပထမဆုံးအကြိမ် `workers.dev` subdomain မဖွင့်ရသေးရင် Cloudflare Dashboard → `Workers & Pages` မှာ subdomain နာမည်လေးတစ်ခု ရွေးပေးရတတ်ပါတယ်။)*

---

## အဆင့် (၆) — အလုပ်လုပ်/မလုပ် ချက်ချင်း စစ်ဆေးပါ

1. **ချက်ချင်း ၁ ကြိမ် ဆွဲခိုင်းကြည့်ပါ** *(အဆင့် ၄ လုပ်ထားရင်)*—
   ```bash
   curl -X POST https://mix555-odds-tracker.<your-subdomain>.workers.dev/api/mix555/collect \
     -H "Authorization: Bearer <သင့် COLLECT_SECRET>"
   ```
   *(အဆင့် ၄ မလုပ်ထားလည်း ၁–၂ မိနစ်စောင့်လိုက်ရင် Cron က အလိုအလျောက် ဆွဲပေးပါမယ်။)*

2. **Health စစ်ပါ** (Browser ထဲ တိုက်ရိုက်ဖွင့်လို့ရ)—
   ```
   https://mix555-odds-tracker.<your-subdomain>.workers.dev/api/mix555/health
   ```
   - `ok: true` နဲ့ `lastError: null` ဖြစ်ပြီး `latestCollectionId` နံပါတ်ပေါ်နေရင် **Cloudflare ကနေ `api.555mix.com` ကို အောင်မြင်စွာ ဆွဲယူနိုင်ပါပြီ**။
   - `lastError` ထဲမှာ error စာသား (ဥပမာ `HTTP 403` သို့မဟုတ် timeout) ပေါ်နေရင် Cloudflare IP ကို 555mix က ပိတ်ထားတာ ဖြစ်နိုင်ပါတယ်။

3. **Opening ကြေးနဲ့ မှတ်တမ်း စစ်ပါ**—
   ```
   https://mix555-odds-tracker.<your-subdomain>.workers.dev/api/mix555/snapshot
   ```

---

## အဆင့် (၇) — Main App (Vercel / Local) နဲ့ ချိတ်ဆက်ပါ

Vercel Project → **Settings → Environment Variables** ထဲမှာ အောက်က variable အသစ် ထည့်ပြီး **Redeploy** လုပ်ပါ—

- **Name**: `VITE_MIX555_SYNC_URL` *(optional — app က same-origin `/api/mix555/snapshot` ကို အရင်စမ်းသည်)*
- **Value**: `https://mix555-odds-api.<your-subdomain>.workers.dev` *(နောက်ဆုံး `/` မထည့်ပါနဲ့)*

Local မှာ စမ်းချင်ရင်လည်း `.env` ဖိုင်ထဲမှာ ထည့်ပြီး dev server ပြန်စပါ—

```env
VITE_MIX555_SYNC_URL="https://mix555-odds-api.<your-subdomain>.workers.dev"
```

### အဆင့် (၈) — Main Server ကို D1 နဲ့ တိုက်ရိုက်ချိတ်ပါ (Multi-day Catalog, History, Alias Sync)

App ရဲ့ backend (`server.ts`) က Cloudflare D1 ကို REST API နဲ့ တိုက်ရိုက်ဖတ်ရေးဖို့ အောက်က variable ၃ ခု လိုပါတယ်။ မထည့်ထားရင် 555mix tab က direct feed နဲ့ပဲ အလုပ်လုပ်မြဲဖြစ်ပြီး catalog/history က ယနေ့ feed သာ ပြပါမယ်။

| Variable | ဘယ်ကရမလဲ | ဥပမာ |
|---|---|---|
| `CF_ACCOUNT_ID` | Cloudflare Dashboard → ညာဘက် sidebar ရဲ့ **Account ID** (သို့) `npx wrangler whoami` | `a1b2c3d4…` |
| `CF_D1_DATABASE_ID` | Dashboard → **Storage & Databases → D1 SQL Database → `mix555-odds`** ရဲ့ **Database ID** (သို့) `npx wrangler d1 list` | `xxxxxxxx-xxxx-…` |
| `CF_API_TOKEN` | Cloudflare Dashboard → **My Profile → API Tokens → Create Token → Create Custom Token**၊ Permission မှာ **Account → D1 → Edit** ရွေးပြီး ကိုယ့် account ကိုပဲ ကန့်သတ်ပါ | တစ်ကြိမ်ပဲ ပြမယ့် token |

1. `.env` (local) ထဲ ထည့်ပါ—
   ```env
   CF_ACCOUNT_ID="..."
   CF_D1_DATABASE_ID="..."
   CF_API_TOKEN="..."
   ```
2. Vercel → **Settings → Environment Variables** မှာလည်း အပေါ်က ၃ ခု (နဲ့ `VITE_MIX555_SYNC_URL`) ထည့်ပြီး **Redeploy** လုပ်ပါ။
3. `schema.sql` ကို အရင် run ထားပြီးသားဖြစ်ရမည် (`mix555_meta` table ရှိပြီးသား ဖြစ်လို့ alias အတွက် table အသစ် မလိုပါ)။
4. Local dev server ကို **ပြန်စ**ပါ။ Sign-in ဝင်ပြီး **Team Names → 555mix API** ကို ဖွင့်ရင် အောက်ခြေက `Cloudflare D1 · Auto-collected` ပြရမည်။ Error မရှိရင် `/api/mix555/teams` နဲ့ `/api/mix555/snapshot` တို့ `200` ပြန်နေပြီဖြစ်သည်။ (Browser ကနေ တိုက်ရိုက်ဖွင့်ကြည့်ရင် `/api/*` က Firebase login လိုတာကြောင့် `401` တွေ့ရနိုင်သည် — app ထဲကနေ စစ်ပါ။)
5. Alias တစ်ခုထည့်ပြီး နောက် device တစ်ခုမှာ login ဝင်ကြည့်ရင် အလိုအလျောက် ရောက်နေပါမည်။

### ချိတ်မိပြီဆိုတာ ဘယ်လိုသိမလဲ?
- App ရဲ့ **Scan → 555mix** tab မှာ `ရယူချိန် HH:MM AM/PM · Cloud` ဆိုပြီး **`· Cloud`** ပေါ်နေပါမယ်။
- ကြေးရွေ့ပြီးသား ပွဲတစ်ပွဲရဲ့ badge ကို နှိပ်ကြည့်ရင် အပေါ်ဆုံးမှာ **အထိုင်ကြေး (Opening Locked)** ကတ်ကို Device အားလုံးမှာ တစ်ထပ်တည်း မြင်ရပါမယ်။
- Worker URL မထည့်ရသေးရင် (သို့) ယာယီပြတ်နေရင် App က browser direct fetch ကို အလိုအလျောက် fallback သုံးပေးပါတယ်။

---

## ပြဿနာဖြေရှင်းရန် (Troubleshooting)

- **`wrangler` command ရှာမတွေ့ / error တက်ရင်**: `npx wrangler@latest ...` လို့ သုံးကြည့်ပါ။
- **`database_id` မေ့သွားရင်**: `npx wrangler d1 list` ရိုက်ပြီး ပြန်ကြည့်လို့ရပါတယ်။
- **Cron run တာကို live စောင့်ကြည့်ချင်ရင်**: `npx wrangler tail` ရိုက်ပြီး ၁–၂ မိနစ် စောင့်ကြည့်နိုင်ပါတယ်။
- **`CORS` error တက်ရင်**: `wrangler.toml` ထဲက `ALLOWED_ORIGINS = "*"` ဖြစ်နေသလား စစ်ပါ (ကိုယ့် domain ပဲ ကန့်သတ်ချင်ရင် `"https://your-app.vercel.app,http://localhost:3000"` လို ရေးပြီး `npx wrangler deploy` ပြန်လုပ်ပါ)။
- **`/api/mix555/health` မှာ `lastError` ပေါ်နေရင်**: Cloudflare Edge IP ကို `api.555mix.com` က block ထားတာ ဖြစ်နိုင်တဲ့အတွက် error စာသားကို ကူးပို့ပေးပါ — အဲဒီအခါ Node/VPS collector အဖြစ် ပြောင်းချိတ်ပေးလို့ ရပါတယ်။
- **`*.workers.dev` က HTTP 500 `error code: 1101` ပြန်ရင်**: Cron က D1 ထဲ ဆက်ရေးနေပေမယ့် fetch URL က ပျက်နေတတ်ပါတယ်။ ဒါပေမယ့် App ရဲ့ backend (`/api/mix555/snapshot`, `/api/mix555/teams`, `/api/mix555/aliases`) က Cloudflare D1 REST API ကနေ တိုက်ရိုက်ဖတ်တာမို့ `CF_ACCOUNT_ID`, `CF_D1_DATABASE_ID`, `CF_API_TOKEN` ထည့်ထားရင် Worker fetch URL မလိုဘဲ ပုံမှန်အလုပ်လုပ်ပါတယ်။
