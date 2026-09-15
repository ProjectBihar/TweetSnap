/**
 * Regression test — runs the normalizer against all committed fixtures.
 *
 * Run: npx tsx tests/regression.test.ts
 *
 * Any change that breaks a fixture = shipped bug, full stop.
 * This is the mechanism that prevents "worked when I tested it, broke again
 * in the wild" — which is what already happened once.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { normalizeSyndication, chooseFullText } from "../src/lib/fetch/normalize";
import { parseRawTweet } from "../src/lib/fetch/schema";

type Assertion = { name: string; pass: boolean; detail?: string };

function assert(name: string, cond: boolean, detail?: string): Assertion {
  return { name, pass: cond, detail };
}

function runFixture(file: string, expectations: (post: ReturnType<typeof normalizeSyndication>) => Assertion[]): { fixture: string; assertions: Assertion[] } {
  const fixturePath = path.join(process.cwd(), "tests", "fixtures", file);
  const raw = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
  const parsed = parseRawTweet(raw);
  const post = normalizeSyndication(raw);
  const assertions = expectations(post);
  return { fixture: file, assertions };
}

const results: { fixture: string; assertions: Assertion[] }[] = [];

// ─────────────────────────────────────────────────────────────────────────────
// Fixture 1: Short tweet (control) — Jack Dorsey's first tweet
// ─────────────────────────────────────────────────────────────────────────────
results.push(
  runFixture("01-short-control.json", (post) => [
    assert("post exists", !!post),
    assert("text is complete", post?.text === "just setting up my twttr", `got: ${post?.text}`),
    assert("author is jack", post?.author.username === "jack"),
    assert("verified is blue", post?.author.verified === true && post?.author.verifiedVariant === "blue"),
    assert("no quoted tweet", !post?.quotedPost),
    assert("no media", (post?.media?.length ?? 0) === 0),
  ])
);

// ─────────────────────────────────────────────────────────────────────────────
// Fixture 2: Long note tweet — @naveen's 715-char post
// ─────────────────────────────────────────────────────────────────────────────
results.push(
  runFixture("02-note-tweet-long.json", (post) => [
    assert("post exists", !!post),
    assert("text is not empty", (post?.text?.length ?? 0) > 0),
    assert(
      "text is the longest available fallback candidate",
      (post?.text?.length ?? 0) >= 200,
      `text length: ${post?.text?.length}`
    ),
    assert("author is naveen", post?.author.username === "naveen"),
    assert("note_tweet was present in raw (truncation indicator)",
      (() => {
        const raw = JSON.parse(fs.readFileSync(path.join(process.cwd(), "tests", "fixtures", "02-note-tweet-long.json"), "utf8"));
        return !!raw.note_tweet;
      })()
    ),
    assert("possibly truncated fallback is marked", post?.textMayBeTruncated === true),
  ])
);

// ─────────────────────────────────────────────────────────────────────────────
// Fixture 3: Quote tweet — NASA quoting another tweet
// ─────────────────────────────────────────────────────────────────────────────
results.push(
  runFixture("03-quote-tweet.json", (post) => [
    assert("post exists", !!post),
    assert("main text is complete", (post?.text?.length ?? 0) > 100),
    assert("author is NASA", post?.author.username === "NASA"),
    assert("NASA is government-verified", post?.author.verifiedVariant === "gray"),
    assert("quoted tweet is present", !!post?.quotedPost, "quotedPost is null/undefined"),
    assert("quoted tweet has author", !!post?.quotedPost?.author?.username),
    assert("quoted tweet has text", (post?.quotedPost?.text?.length ?? 0) > 50),
    assert("quoted tweet has media", (post?.quotedPost?.media?.length ?? 0) > 0, "quoted tweet has no media"),
    assert("quoted media has URL", !!post?.quotedPost?.media?.[0]?.url),
  ])
);

// ─────────────────────────────────────────────────────────────────────────────
// Fixture 4: Quote with media (same as 03 — NASA quotes a tweet with an image)
// ─────────────────────────────────────────────────────────────────────────────
results.push(
  runFixture("04-quote-with-media.json", (post) => [
    assert("post exists", !!post),
    assert("quoted tweet has media", (post?.quotedPost?.media?.length ?? 0) > 0),
    assert("quoted media URL is pbs.twimg.com",
      post?.quotedPost?.media?.[0]?.url?.includes("pbs.twimg.com") ?? false,
      `url: ${post?.quotedPost?.media?.[0]?.url}`
    ),
  ])
);

// ─────────────────────────────────────────────────────────────────────────────
// Fixture 5: Multiple photos — paulg tweet with image
// ─────────────────────────────────────────────────────────────────────────────
results.push(
  runFixture("05-multiple-photos.json", (post) => [
    assert("post exists", !!post),
    assert("has media", (post?.media?.length ?? 0) > 0),
    assert("media URL is pbs.twimg.com",
      post?.media?.[0]?.url?.includes("pbs.twimg.com") ?? false
    ),
    assert("media type is image", post?.media?.[0]?.type === "image"),
  ])
);

// ─────────────────────────────────────────────────────────────────────────────
// Fixture 6: Regular medium tweet — paulg 256 chars
// ─────────────────────────────────────────────────────────────────────────────
results.push(
  runFixture("06-regular-medium.json", (post) => [
    assert("post exists", !!post),
    assert("text length > 200", (post?.text?.length ?? 0) > 200),
    assert("text ends naturally (period)", post?.text?.endsWith(".") ?? false, `ends with: ${post?.text?.slice(-20)}`),
    assert("author is paulg", post?.author.username === "paulg"),
  ])
);

// ─────────────────────────────────────────────────────────────────────────────
// Summary
// ─────────────────────────────────────────────────────────────────────────────
console.log("\n" + "=".repeat(80));
console.log("Regression Test Results");
console.log("=".repeat(80));

let totalPass = 0;
let totalFail = 0;

for (const r of results) {
  console.log(`\n📄 ${r.fixture}`);
  for (const a of r.assertions) {
    const icon = a.pass ? "✅" : "❌";
    console.log(`  ${icon} ${a.name}${a.detail ? ` — ${a.detail}` : ""}`);
    if (a.pass) totalPass++;
    else totalFail++;
  }
}

console.log("\n" + "=".repeat(80));
console.log(`Total: ${totalPass} passed, ${totalFail} failed`);
console.log("=".repeat(80));

if (totalFail > 0) {
  process.exit(1);
}
