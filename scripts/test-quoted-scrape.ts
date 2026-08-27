import { scrapeFullTweetText } from "../src/lib/fetch/xcom-scraper";

async function main() {
  // The quoted tweet is by @david_perell, ID 2092732617028472987
  const text = await scrapeFullTweetText("david_perell", "2092732617028472987");
  console.log("Scraped text length:", text?.length ?? 0);
  console.log("Scraped text:", text);
}

main().catch(console.error);
