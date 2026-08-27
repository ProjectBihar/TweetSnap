/**
 * Test the x.com scraper against a known note tweet.
 */

import { scrapeXTweet, scrapeFullTweetText } from "../src/lib/fetch/xcom-scraper";

async function main() {
  const username = "naveen";
  const id = "2088320737413333446";

  console.log(`Testing scrapeFullTweetText(@${username}, ${id})...`);
  const text = await scrapeFullTweetText(username, id);
  console.log(`Result length: ${text?.length ?? 0}`);
  console.log(`Result:\n${text ?? "(null)"}`);

  console.log("\n" + "=".repeat(60) + "\n");

  console.log(`Testing scrapeXTweet(@${username}, ${id})...`);
  const result = await scrapeXTweet(username, id);
  if (result) {
    console.log(`main.text length: ${result.main.text.length}`);
    console.log(`main.authorName: ${result.main.authorName}`);
    console.log(`main.authorUsername: ${result.main.authorUsername}`);
    console.log(`main.createdAt: ${result.main.createdAt}`);
    console.log(`quoted present: ${!!result.quoted}`);
    console.log(`thread posts: ${result.thread?.length ?? 0}`);
  } else {
    console.log("(null)");
  }
}

main().catch(console.error);
