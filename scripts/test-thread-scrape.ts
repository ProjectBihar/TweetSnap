/**
 * Test the x.com scraper against a known thread tweet.
 * Prints what sameAuthorArticles the scraper finds.
 */

import { scrapeXTweet } from "../src/lib/fetch/xcom-scraper";

async function main() {
  const username = "naval";
  const id = "1002103360646823936"; // "How to Get Rich" thread root

  console.log(`Testing scrapeXTweet(@${username}, ${id})...`);
  const result = await scrapeXTweet(username, id);
  if (!result) {
    console.log("(null)");
    return;
  }

  console.log(`\nmainText length: ${result.mainText.length}`);
  console.log(`mainText (first 100): ${result.mainText.slice(0, 100)}`);
  console.log(`articles count: ${result.articles.length}`);
  console.log(`sameAuthorArticles count: ${result.sameAuthorArticles.length}`);
  console.log(`quotedText: ${result.quotedText?.slice(0, 60) ?? "(none)"}`);

  console.log(`\nMetrics: ${JSON.stringify(result.metrics)}`);

  console.log(`\n--- Articles ---`);
  for (let i = 0; i < result.articles.length; i++) {
    const a = result.articles[i];
    console.log(
      `  [${i}] @${a.authorUsername} (isMain=${a.isMain}) ` +
      `id=${a.tweetId ?? "(none)"} ` +
      `created=${a.createdAt ?? "(none)"}\n` +
      `      text: ${a.text.slice(0, 80)}...`
    );
  }

  console.log(`\n--- Same-author articles (thread posts) ---`);
  for (let i = 0; i < result.sameAuthorArticles.length; i++) {
    const a = result.sameAuthorArticles[i];
    console.log(
      `  [${i}] id=${a.tweetId ?? "(none)"} ` +
      `created=${a.createdAt ?? "(none)"}\n` +
      `      text: ${a.text.slice(0, 80)}...`
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
