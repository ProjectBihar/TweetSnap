import { scrapeFullTweetText } from "../src/lib/fetch/xcom-scraper";

async function main() {
  const text = await scrapeFullTweetText("ProjectBihar", "2092712395877851407");
  console.log("scraped length:", text?.length ?? 0);
  console.log("scraped (first 200):", JSON.stringify(text?.substring(0, 200) ?? ""));
  console.log();
  console.log("starts with @JoeAgneya?", text?.startsWith("@JoeAgneya") ?? false);
}

main().catch(console.error);
