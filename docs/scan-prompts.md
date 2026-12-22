# Scan Prompt — အပြည့်အစုံ (Verbatim Reference)

> ဒီဖိုင်က **`server.ts` ထဲက prompt စာသား အတိအကျ** ကို မိတ္တူကူးထားတာပါ။
> Prompt ကို ပြင်မယ်ဆိုရင် **`server.ts` မှာသာ ပြင်ပါ** — ဒီဖိုင်က ကိုးကားရန် (reference) သာ ဖြစ်သည်။
>
> | Prompt | `server.ts` လိုင်း | ဘယ်အခါ သုံးသလဲ |
> |---|---|---|
> | `localPrompt` | 2543–2679 (137 လိုင်း) | Local စာရွက် — JSON pass |
> | `onlinePrompt` | 2689–2775 (87 လိုင်း) | Online screenshot — JSON pass |
> | `ocrLocalPrompt` | 2784–2820 (37 လိုင်း) | Local — Step 1 verbatim base text |
> | `ocrOnlinePrompt` | 2822–2830 (9 လိုင်း) | Online — Step 1 verbatim base text |
> | `localNamesPrompt` | 1517–1532 (16 လိုင်း) | Team-name ဒုတိယဖတ် (row တစ်ခုချင်း) |
> | `pairPrompt` | 3532–3541 (10 လိုင်း) | Local ↔ Online မတွဲနိုင်တဲ့ row တွဲဖို့ |
> | roster prompt | 1941–1943 | `/api/generate-team-names` — အသင်းစာရင်း AI ရေးခိုင်း |

---

## ၁။ `localPrompt` — Local စာရွက် JSON pass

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

## ၂။ `onlinePrompt` — Online screenshot JSON pass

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

## ၃။ `ocrLocalPrompt` — Step 1 verbatim transcription (Local)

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

## ၄။ `ocrOnlinePrompt` — Step 1 verbatim transcription (Online)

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

## ၅။ `buildTextParsePrompt` — Step 2 (Step 1 စာသားကို prompt ထဲ ထည့်)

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

## ၆။ `localNamesPrompt` — Team-name ဒုတိယဖတ်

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

## ၇။ `pairPrompt` — Local ↔ Online မတွဲနိုင်တဲ့ row တွဲခြင်း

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

## ၈။ Roster prompt — `/api/generate-team-names`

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

## ၉။ Prompt ပြင်ချင်ရင် — ဘယ်နေရာ ပြင်မလဲ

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
