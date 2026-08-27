/**
 * Capture raw syndication JSON responses for regression fixtures.
 *
 * Run: npx tsx scripts/capture-fixtures.ts
 *
 * Outputs to tests/fixtures/*.json — these are committed to the repo so the
 * normalizer can be tested against real data without hitting the network.
 */

import * as fs from "node:fs";
import * as path from "node:path";

function computeToken(id: string): string {
  return ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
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

async function fetchRaw(id: string): Promise<any | null> {
  const token = computeToken(id);
  const url = `https://cdn.syndication.twimg.com/tweet-result?id=${id}&lang=en&features=${FEATURES}&token=${token}`;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)" },
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (!text || text.startsWith("<") || text === "{}") return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const FIXTURES = [
  { file: "01-short-control.json", id: "20", label: "Short tweet (control)" },
  { file: "02-note-tweet-long.json", id: "2088320737413333446", label: "Long note tweet (>280 chars)" },
  { file: "03-quote-tweet.json", id: "2093063226351136958", label: "Tweet with quoted tweet" },
  { file: "04-quote-with-media.json", id: "2093063226351136958", label: "Quote tweet where quoted has image" },
  { file: "05-multiple-photos.json", id: "2092663545431572514", label: "Post with photos" },
  { file: "06-regular-medium.json", id: "2092667713948918036", label: "Regular medium-length tweet" },
];

async function main() {
  const outDir = path.join(process.cwd(), "tests", "fixtures");
  fs.mkdirSync(outDir, { recursive: true });

  for (const f of FIXTURES) {
    console.log(`Capturing ${f.file} (${f.label})...`);
    const raw = await fetchRaw(f.id);
    if (!raw) {
      console.log(`  ❌ Failed to fetch id=${f.id}`);
      continue;
    }
    const outPath = path.join(outDir, f.file);
    fs.writeFileSync(outPath, JSON.stringify(raw, null, 2));
    console.log(`  ✅ Saved (${JSON.stringify(raw).length} bytes)`);
  }

  console.log("\nDone. Fixtures saved to tests/fixtures/");
}

main().catch(console.error);
