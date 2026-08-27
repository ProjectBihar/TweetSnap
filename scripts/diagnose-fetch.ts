/**
 * Phase 1 Diagnostic Script
 *
 * Verifies the root cause of the truncated-tweet + missing-quote bug
 * before any code changes. Run with: node scripts/diagnose-fetch.ts
 *
 * Tests:
 *   1. Does `note_tweet.text` contain the full text when fetched with
 *      the correct token + features param?
 *   2. Does `quoted_tweet` get embedded in the syndication response?
 *   3. Does `mediaDetails` contain media (vs `extended_entities.media`)?
 *   4. Does `parent` get embedded for reply tweets?
 *
 * Also audits the current PostCard source code for truncation patterns.
 */

import * as fs from "node:fs";
import * as path from "node:path";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers — replicate react-tweet's token + features algorithm
// ─────────────────────────────────────────────────────────────────────────────

function computeToken(id: string): string {
  // Mirrors react-tweet's getToken() — uses JS Number (float64) precision loss
  // on snowflake IDs, which is intentional (matches what the endpoint expects).
  return ((Number(id) / 1e15) * Math.PI)
    .toString(36)
    .replace(/(0+|\.)/g, "");
}

const FEATURES = [
  "tfw_timeline_list:",
  "tfw_follower_count_sunset:true",
  "tfw_tweet_edit_backend:on",
  "tfw_refsrc_session:on",
  "tfw_fosnr_soft_interventions_enabled:on",
  "tfw_show_birdwatch_pivots_enabled:on",
  "tfw_show_business_verified_badge:on",
  "tfw_duplicate_scribes_to_settings:on",
  "tfw_use_profile_image_shape_enabled:on",
  "tfw_show_blue_verified_badge:on",
  "tfw_legacy_timeline_sunset:true",
  "tfw_show_gov_verified_badge:on",
  "tfw_show_business_affiliate_badge:on",
  "tfw_tweet_edit_frontend:on",
].join(";");

async function fetchSyndication(id: string): Promise<any | null> {
  const token = computeToken(id);
  const url = `https://cdn.syndication.twimg.com/tweet-result?id=${id}&lang=en&features=${FEATURES}&token=${token}`;
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "application/json, text/javascript, */*; q=0.01",
        "Accept-Language": "en-US,en;q=0.5",
      },
    });
    if (!res.ok) {
      console.log(`  ❌ HTTP ${res.status}`);
      return null;
    }
    const text = await res.text();
    if (!text || text.startsWith("<") || text === "{}") {
      console.log(`  ❌ Empty or HTML response`);
      return null;
    }
    return JSON.parse(text);
  } catch (e: any) {
    console.log(`  ❌ Error: ${e.message}`);
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Test cases — real tweet IDs scraped from x.com
// ─────────────────────────────────────────────────────────────────────────────

const TESTS = [
  {
    label: "Short tweet (control)",
    id: "20", // Jack Dorsey's first tweet
    expected: "just setting up my twttr",
  },
  {
    label: "Long note tweet (>280 chars)",
    id: "2088320737413333446", // @naveen — confirmed truncated by old pipeline
    expectFullTextContains: "recapture whenever possible",
  },
  {
    label: "Tweet with quoted tweet",
    id: "2093063226351136958", // NASA quoting another tweet
    expectQuoted: true,
  },
  {
    label: "Tweet with media",
    id: "2092663545431572514", // paulg with image
  },
];

async function runDiagnostics() {
  console.log("=".repeat(80));
  console.log("TweetSnap — Phase 1 Diagnostic");
  console.log("=".repeat(80));
  console.log();

  for (const test of TESTS) {
    console.log(`\n📋 ${test.label} (id=${test.id})`);
    console.log("-".repeat(60));

    const raw = await fetchSyndication(test.id);
    if (!raw) {
      console.log("  ⚠️  Could not fetch — skipping");
      continue;
    }

    console.log(`  Top-level keys: ${Object.keys(raw).sort().join(", ")}`);

    // ── Test 1: full text extraction ──────────────────────────────────────
    console.log("\n  1️⃣  Full text extraction:");
    const text = raw.text || "";
    const noteText = raw.note_tweet?.text;
    const fullText = raw.full_text;

    console.log(`     raw.text length:           ${text.length}`);
    console.log(`     raw.text (first 100):       ${JSON.stringify(text.substring(0, 100))}`);
    console.log(`     raw.note_tweet present:     ${!!raw.note_tweet}`);
    if (raw.note_tweet) {
      console.log(`     raw.note_tweet keys:        ${Object.keys(raw.note_tweet).sort().join(", ")}`);
      console.log(`     raw.note_tweet.text length: ${noteText?.length ?? 0}`);
      console.log(`     raw.note_tweet.text (first 200): ${JSON.stringify(noteText?.substring(0, 200) ?? "")}`);
    }
    console.log(`     raw.full_text present:      ${!!fullText}`);

    const candidates = [noteText, fullText, text].filter(Boolean) as string[];
    const longest = candidates.sort((a, b) => b.length - a.length)[0] ?? "";
    console.log(`     ✅ LONGEST candidate length: ${longest.length}`);

    if (test.expectFullTextContains) {
      const found = longest.includes(test.expectFullTextContains);
      console.log(`     ${found ? "✅" : "❌"} Contains expected phrase "${test.expectFullTextContains}": ${found}`);
    }

    // ── Test 2: quoted tweet ──────────────────────────────────────────────
    console.log("\n  2️⃣  Quoted tweet:");
    if (raw.quoted_tweet) {
      console.log(`     ✅ raw.quoted_tweet PRESENT`);
      console.log(`     quoted keys: ${Object.keys(raw.quoted_tweet).sort().join(", ")}`);
      console.log(`     quoted.text length: ${raw.quoted_tweet.text?.length ?? 0}`);
      console.log(`     quoted.text (first 200): ${JSON.stringify(raw.quoted_tweet.text?.substring(0, 200) ?? "")}`);
      console.log(`     quoted.note_tweet: ${!!raw.quoted_tweet.note_tweet}`);
      if (raw.quoted_tweet.note_tweet?.text) {
        console.log(`     quoted.note_tweet.text length: ${raw.quoted_tweet.note_tweet.text.length}`);
      }
      console.log(`     quoted.mediaDetails: ${raw.quoted_tweet.mediaDetails?.length ?? 0} items`);
      console.log(`     quoted.photos: ${raw.quoted_tweet.photos?.length ?? 0} items`);
    } else {
      console.log(`     ❌ raw.quoted_tweet ABSENT`);
    }

    // ── Test 3: media ─────────────────────────────────────────────────────
    console.log("\n  3️⃣  Media:");
    console.log(`     raw.mediaDetails: ${raw.mediaDetails?.length ?? 0} items`);
    console.log(`     raw.photos: ${raw.photos?.length ?? 0} items`);
    console.log(`     raw.extended_entities?.media: ${raw.extended_entities?.media?.length ?? 0} items`);
    console.log(`     raw.entities?.media: ${raw.entities?.media?.length ?? 0} items`);
    if (raw.mediaDetails?.[0]) {
      const m = raw.mediaDetails[0];
      console.log(`     first media type: ${m.type}`);
      console.log(`     first media url: ${m.media_url_https?.substring(0, 80) ?? "N/A"}`);
      console.log(`     first media alt: ${m.ext_alt_text ?? "N/A"}`);
    }

    // ── Test 4: parent + thread ───────────────────────────────────────────
    console.log("\n  4️⃣  Parent + thread:");
    console.log(`     raw.parent: ${!!raw.parent}`);
    console.log(`     raw.in_reply_to_status_id_str: ${raw.in_reply_to_status_id_str ?? "N/A"}`);
    console.log(`     raw.in_reply_to_screen_name: ${raw.in_reply_to_screen_name ?? "N/A"}`);
    console.log(`     raw.self_thread: ${JSON.stringify(raw.self_thread)}`);
    console.log(`     raw.conversation_count: ${raw.conversation_count ?? "N/A"}`);

    // ── Test 5: user verification ────────────────────────────────────────
    console.log("\n  5️⃣  User verification:");
    console.log(`     user.verified: ${raw.user?.verified}`);
    console.log(`     user.is_blue_verified: ${raw.user?.is_blue_verified}`);
    console.log(`     user.verified_type: ${raw.user?.verified_type ?? "N/A"}`);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // UI-layer audit
  // ─────────────────────────────────────────────────────────────────────────
  console.log("\n\n" + "=".repeat(80));
  console.log("UI-Layer Audit — searching for truncation patterns");
  console.log("=".repeat(80));

  const uiFiles = [
    "src/components/preview/post-card.tsx",
    "src/components/preview/tweet-text.tsx",
    "src/components/preview/media-block.tsx",
    "src/components/preview/metrics-row.tsx",
    "src/components/preview/preview-stage.tsx",
    "src/components/preview/author-row.tsx",
    "src/components/preview/verified-badge.tsx",
    "src/components/preview/twitter-icons.tsx",
    "src/lib/sanitize.ts",
    "src/lib/fetch/normalize.ts",
  ];

  const patterns = [
    { name: "-webkit-line-clamp", re: /-webkit-line-clamp|line-clamp-\d/g },
    { name: "overflow: hidden on text", re: /overflow:\s*['"]?hidden/g },
    { name: "max-height on text", re: /maxHeight|max-height/g },
    { name: ".slice() on text", re: /\.slice\(.*\)|\.substring\(.*\)/g },
    { name: "post.quoted (wrong name)", re: /post\.quoted(?!Post|Tweet)/g },
    { name: "post.thread (wrong name)", re: /post\.thread(?!Posts)/g },
  ];

  for (const file of uiFiles) {
    const fullPath = path.join(process.cwd(), file);
    if (!fs.existsSync(fullPath)) {
      console.log(`\n📁 ${file} — NOT FOUND`);
      continue;
    }
    const content = fs.readFileSync(fullPath, "utf8");
    console.log(`\n📁 ${file}`);
    for (const p of patterns) {
      const matches = content.match(p.re);
      if (matches) {
        console.log(`  ⚠️  ${p.name}: ${matches.length} match(es)`);
        // Print line numbers
        const lines = content.split("\n");
        lines.forEach((line, i) => {
          if (p.re.test(line)) {
            console.log(`     L${i + 1}: ${line.trim().substring(0, 100)}`);
          }
        });
      } else {
        console.log(`  ✅ ${p.name}: none`);
      }
    }
  }

  console.log("\n" + "=".repeat(80));
  console.log("Diagnostic complete. Review findings above before patching.");
  console.log("=".repeat(80));
}

runDiagnostics().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});
