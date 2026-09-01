/**
 * Test the scraper against a quote tweet (NASA quoting another tweet).
 */

import { scrapeXTweet } from "../src/lib/fetch/xcom-scraper";

async function main() {
  // NASA tweet that quotes another tweet
  const username = "NASA";
  const id = "2093063226351136958";

  console.log(`Testing scrapeXTweet(@${username}, ${id})...`);
  const result = await scrapeXTweet(username, id);
  if (result) {
    console.log(`\n=== Main tweet ===`);
    console.log(`text length: ${result.main.text.length}`);
    console.log(`text: ${result.main.text.substring(0, 300)}`);
    console.log(`author: ${result.main.authorName} @${result.main.authorUsername}`);

    console.log(`\n=== Quoted tweet ===`);
    if (result.quoted) {
      console.log(`text length: ${result.quoted.text.length}`);
      console.log(`text: ${result.quoted.text.substring(0, 300)}`);
    } else {
      console.log("(none)");
    }

    console.log(`\n=== Thread posts ===`);
    console.log(`count: ${result.thread?.length ?? 0}`);
    if (result.thread) {
      for (let i = 0; i < Math.min(result.thread.length, 3); i++) {
        console.log(`\n[${i}] length: ${result.thread[i].text.length}`);
        console.log(`text: ${result.thread[i].text.substring(0, 200)}`);
      }
    }
  } else {
    console.log("(null)");
  }
}

main().catch(console.error);
