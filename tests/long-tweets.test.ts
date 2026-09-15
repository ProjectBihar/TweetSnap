import assert from "node:assert/strict";
import { test } from "node:test";
import fixture from "./fixtures/02-note-tweet-long.json";
import { normalizeSyndication } from "../src/lib/fetch/normalize";

test("long-form note text wins over a shortened fallback", () => {
  const fullText = "Complete long-form sentence. ".repeat(30).trim();
  const result = normalizeSyndication({
    ...fixture,
    note_tweet: { ...fixture.note_tweet, text: fullText },
  });
  assert.equal(result?.text, fullText);
  assert.equal(result?.textMayBeTruncated, false);
});

test("an incomplete syndication note is clearly marked", () => {
  const result = normalizeSyndication(fixture);
  assert.equal(result?.text.length, 276);
  assert.equal(result?.textMayBeTruncated, true);
});
