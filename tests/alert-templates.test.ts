import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_ALERT_TEMPLATES_MM,
  normalizeAlertTemplates,
  parseAlertTemplatesJson,
  renderAlertTemplate,
} from "../lib/alertTemplates";

test("renderAlertTemplate substitutes emojis, Myanmar text, and tokens cleanly", () => {
  const title = renderAlertTemplate("🔥⚽ ဂိုးဝင်ပြီ! {home} vs {away}", {
    home: "Arsenal",
    away: "Chelsea",
  });
  assert.equal(title, "🔥⚽ ဂိုးဝင်ပြီ! Arsenal vs Chelsea");

  const body = renderAlertTemplate("{league} · {from} → {to} · {minute}", {
    league: "EPL",
    from: "1 - 0",
    to: "2 - 0",
    minute: "67'",
  });
  assert.equal(body, "EPL · 1 - 0 → 2 - 0 · 67'");
});

test("renderAlertTemplate cleans dangling separators when optional tokens are missing", () => {
  const body = renderAlertTemplate("{league} · {from} → {to} · {minute}", {
    league: "",
    from: "0 - 0",
    to: "1 - 0",
    minute: "",
  });
  assert.equal(body, "0 - 0 → 1 - 0");
});

test("normalizeAlertTemplates falls back on blank values and strips newlines", () => {
  const normalized = normalizeAlertTemplates({
    scoreTitle: "  🚨\nဂိုး\t{home}  ",
    scoreBody: "   ",
    kickoffTitle: "a".repeat(200),
  });
  assert.equal(normalized.scoreTitle, "🚨 ဂိုး {home}");
  assert.equal(normalized.scoreBody, DEFAULT_ALERT_TEMPLATES_MM.scoreBody);
  assert.equal(normalized.kickoffTitle.length, 120);
});

test("parseAlertTemplatesJson tolerates invalid JSON gracefully", () => {
  assert.deepEqual(parseAlertTemplatesJson("{bad json"), DEFAULT_ALERT_TEMPLATES_MM);
  assert.deepEqual(parseAlertTemplatesJson(""), DEFAULT_ALERT_TEMPLATES_MM);
  const parsed = parseAlertTemplatesJson(JSON.stringify({ finishedTitle: "🎉 ပြီးပြီ {home} vs {away}" }));
  assert.equal(parsed.finishedTitle, "🎉 ပြီးပြီ {home} vs {away}");
});
