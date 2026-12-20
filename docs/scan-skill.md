# Odds sheet scanning — how to read the sheet, and how it is misread

This is the reference the scan prompts in `server.ts` are written against. Every
rule below was learned from a real scan of this project's own sheet, not from
theory. When a rule and a prompt disagree, the prompt wins; when a prompt and
this file disagree, this file is out of date — fix it.

Related code:

| What | Where |
| --- | --- |
| The prompts themselves | `server.ts` → `localPrompt`, `ocrLocalPrompt`, `onlinePrompt`, `ocrOnlinePrompt` |
| Linking a scanned row to a feed fixture | `src/lib/liveFixtureLink.ts` |
| Myanmar spelling distance | `lib/myanmar-ocr-fix.ts` → `myanmarSimilarity` |
| Club/league registry | `data/team-names.txt` → `npm run teams:compile` → `data/team-names.json` |
| Regression cover for a whole sheet | `tests/scan-real-sheet.test.ts` + `tests/fixtures/scan-real-sheet.json` |

## 1. The sheet's shape

The local sheet is a printed table. Column order is fixed:

```
G ↑ | Body 1 | Home | time | Away | Body 2 | G ↓
```

- The **league header is printed in the time column**, above the first match of
  that league. It names a competition, never a club.
- A league that has two divisions prints a number: `ဂျာမနီ ဘွန်ဒက်လီဂါ - 2`.
  The division number is part of the league, not decoration.
- The **upper team** (အပေါ်အသင်း) carries a `↑` immediately before its name. It
  can be either side, and it is what the handicap price refers to.
- `G ↓` is the narrowest column on the sheet and is routinely skipped.
- The footer (`စာရွက်ထဲတွင်မပါသောပွဲများအလျော်အစားမလုပ်ပါ`, trailing `( 6 )`) is
  **not** a match row.
- A team cell carries no weekday, no date and no odds. If a reading of a team
  cell contains a day name, a column was slipped.

## 2. The five misread classes this sheet actually produces

Measured on the 42-row sheet. These are the only mistakes worth writing prompt
rules against; anything else is speculative.

### 2.0 Damaged league headers

A competition name is read by its words, and a missing or altered word changes
which competition the row belongs to. Three headers on this sheet are read
wrong in exactly the same way every time:

| Printed (correct) | Read as | What went wrong |
| --- | --- | --- |
| `စပိန် လာလီဂါ - ၂` | `စပိန် လီဂ - 2` | `လာလီ` dropped, `ဂါ` shortened to `ဂ` |
| `ဆွစ်ဇာလန် စူပါလိဂ်` | `ဆွစ်ဇာလန် စူပါလီဂ်` | `လိဂ်` (asat ga) became `လီဂ်` (long ii) |
| `ဘယ်လ်ဂျီယမ်လိဂ်` | `ဘယ်လ်ဂျီယမ်လစ်ဂ်` | `လိဂ်` became `လစ်ဂ်` |

`လိဂ်` ends in the **ဂ်** asat; `လီဂ်` carries the long **ီ** vowel. They are
different words, and the second one matches no registry header.

**Rule:** copy every printed word of a competition, and keep `လိဂ်` as `လိဂ်`.
A trailing division number belongs to the header it sits on, so
`စပိန် လာလီဂါ - ၂` is the second division and never the first.

The registry carries both the correct spelling and the observed variants, so an
already-saved sheet still resolves — but the prompt is what stops the next scan
from producing the variant in the first place.

### 2.1 Inventing a club or a half-name

The OCR fills unfamiliar glyphs with a famous club that "fits the space", or
with plausible-looking words that are not part of any club.

| Printed cell | What came out | Why it is wrong |
| --- | --- | --- |
| a Vaduz row | `ထက္ချင်ဇင်` | no registry club is near this; it was never recovered |
| the same row's opponent | `ကိုင်တရိုဂျက်` | near "Petrojet" — an Egyptian club, in a Belgian row |
| a Spanish row | `ဗီလာရ excelencia` | `excelencia` is not a club word; it was invented alongside the Burmese |

**Rule:** copy what is printed. A name you cannot place is still the right
answer. Guessing a famous club is worse than an unplaceable string, because the
linker can often recover an unplaceable string and can never recover a
confidently wrong one.

A short Latin scrap printed inside a Burmese cell (`Atl တီကို`, `F တီးနား`,
`R မက်ဒရစ်`) is usually a real abbreviation of the real club — keep it as
printed rather than expanding it, because the linker's anchor pass can use it.

### 2.2 Repeating one club in both cells

Home and Away are two different cells. Writing the same club twice means one of
them was misread. The linker reports this as `duplicate` instead of `no-fixture`,
because a club cannot play itself.

**Rule:** if both cells come out the same, look at both again before writing the
row.

### 2.3 Dropping the discriminating tail

Burmese club names compose as `<city> <type>`. The type word alone is not a name.

| Printed | Wrong | Why |
| --- | --- | --- |
| `ဘရစ္စတိုး စီးတီး` | `စီးတီး` | "City" alone names a dozen clubs |
| `ကာဒစ်ဖ် စီးတီး` | `စီးတီး` | same |
| `ဟားလ်စီးတီး` | `စီးတီး` | same |

**Rule:** keep the whole printed cell, including the city and the word after it.

### 2.4 Transliterating printed Latin

The sheet prints some names in Latin letters — `QPR`, `AC`, `RB`, `RAAL`, `B`,
`RC`, `FC`, `KAA`, `Atl`, `F`, `R`. They are already readable.

| Printed | Wrong | Why |
| --- | --- | --- |
| `QPR` | `ကျူပီအာ` | the feed says QPR; a transliteration matches nothing |
| `AC` | `အေစီ` | same |
| `RB လစ်ဇီ` | `အာဘီ လစ်ဇီ` | keep `RB` in Latin, translate only the city if it is Burmese |

**Rule:** Latin stays Latin. Do not transliterate, do not expand an abbreviation
into a guessed full name.

## 3. What a dash means

A row ends in a dash for exactly one of four reasons. The UI names which.

| Reason | Meaning | Fixable from the app? |
| --- | --- | --- |
| `registry` | a club in the row is not in the registry | yes — add the club/alias to `data/team-names.txt` |
| `no-fixture` | both clubs are known, but the feed has no senior fixture carrying them on the chosen day | no — the match is on another day, or the feed does not cover it |
| `ambiguous` | the feed offers two equally good pairings | no — deliberately refused |
| `duplicate` | the row prints the same club twice | only by re-reading the sheet |

`no-fixture` is not a bug. A wrongly paired score is worse than a dash, because
the odds beside it would look authoritative while belonging to another match.

## 4. How a row is linked

Three passes, from strict to forgiving. Each later pass only sees what the
earlier one left unlinked.

1. **Exact / alias pass.** Both clubs must be registry spellings (Burmese or
   English) and the league must agree. A tie between two fixtures is refused.
2. **Calendar anchor.** Exactly one club is known. If the row's competition
   lists exactly one fixture containing that club, the opponent is determined by
   the calendar. Two candidates → still a dash.
3. **Pair pass.** Both clubs are misread. Accepted only when:
   - both clubs of the candidate fixture exist in the registry,
   - each side is at least 35 % recognizable on its own,
   - the two sides sum to at least 0.85,
   - the pair beats the runner-up by at least 0.3,
   - the fixture is not already claimed by another row,
   - a candidate whose two clubs share a registry league sits in that
     competition,
   - an **exact** spelling on either side is treated as a fact and rejects any
     candidate that substitutes a different club.

League equality is compared by competition, never by raw string:
`Spain LaLiga 2` ↔ `Spain La Liga 2` are the same division;
`La Liga` ↔ `La Liga 2` never merge. Demonyms are forgiven
(`Belgium Pro League` ↔ `Belgian Pro League`); division numbers never are.

## 5. Adding a club

Clubs are added to the registry, not to a prompt:

1. Add the canonical Burmese name plus every English spelling the feed uses:

   ```
   ဗားဇူး | FC Vaduz; Vaduz
   ```

2. A whole new competition needs its header line with its own aliases,
   including the Burmese spellings the sheet prints:

   ```
   [Switzerland Super League | Swiss Super League; ဆွစ်ဇာလန်; ဆွစ်ဇာလန် စူပါလီဂ်]
   ```

3. `npm run teams:compile`, then `npm test`.
4. `npm run teams:livescores` reports feed clubs that the registry still lacks
   for the leagues it tracks.

**Growing the registry is always better than loosening the linker.** A club that
is in the registry links by exact name forever; a looser threshold links one row
today and the wrong row tomorrow.

## 6. Measuring a change

Never judge a linking change by eye. Freeze a sheet and assert against it.

```
tests/fixtures/scan-real-sheet.json   # 42 rows + 83 fixtures + expected hits
tests/scan-real-sheet.test.ts         # asserts rows, dashes, no double claims
```

A change that links more rows is welcome. A change that moves a row onto a
different fixture, claims one fixture twice, or turns a dash into a guess fails
the test.

Current measured state of that sheet: **39 of 42 linked** — 9 exact, 8 alias,
22 recovered by the anchor and pair passes. The three remaining dashes are one
fixture played on a day outside the feed window and two unreadable rows.
