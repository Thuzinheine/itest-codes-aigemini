import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { greetingForHour } from "../src/lib/greeting.ts";

describe("greetingForHour", () => {
  it("shows the morning greeting before noon", () => {
    assert.equal(greetingForHour(0, "mm"), "မင်္ဂလာနံနက်ခင်းပါ");
    assert.equal(greetingForHour(11, "mm"), "မင်္ဂလာနံနက်ခင်းပါ");
    assert.equal(greetingForHour(9, "en"), "Good morning");
  });

  it("shows the afternoon greeting from 12:00 up to 17:00", () => {
    assert.equal(greetingForHour(12, "mm"), "မင်္ဂလာနေ့လည်ခင်းပါ");
    assert.equal(greetingForHour(16, "mm"), "မင်္ဂလာနေ့လည်ခင်းပါ");
    assert.equal(greetingForHour(14, "en"), "Good afternoon");
  });

  it("shows the evening greeting from 17:00 onward", () => {
    assert.equal(greetingForHour(17, "mm"), "မင်္ဂလာညနေခင်းပါ");
    assert.equal(greetingForHour(23, "mm"), "မင်္ဂလာညနေခင်းပါ");
    assert.equal(greetingForHour(19, "en"), "Good evening");
  });
});
