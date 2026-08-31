/**
 * x.com HTML scraper — fetches full tweet text for note tweets (long-form posts)
 * and reconstructs conversation threads.
 *
 * WHY THIS EXISTS:
 *   The syndication endpoint (cdn.syndication.twimg.com) truncates note tweets
 *   to ~280 chars and returns `note_tweet: { id }` without the `text` subfield.
 *   The full text is only available by scraping the x.com HTML page.
 *
 * WHAT THIS DOES:
 *   1. Fetches `https://x.com/{username}/status/{id}` with a browser User-Agent.
 *   2. Parses the HTML to extract:
 *      - Full tweet text (from the main <article> element)
 *      - Quoted tweet's full text (from the embedded quote <article>, if present)
 *      - All conversation articles with author info (for thread reconstruction)
 *   3. Returns structured data the normalizer can merge with syndication data.
 *
 * RATE LIMIT:
 *   10 req/min (separate from the main 60 req/min syndication limit).
 */

const SCRAPE_RATE_LIMIT_WINDOW_MS = 60_000;
const SCRAPE_RATE_LIMIT_MAX_PER_USER = 10;
// Per-username rate limit: { username: { timestamps: number[] } }
const scrapeLogByUsername = new Map<string, { timestamps: number[] }>();

function scrapeRateLimitOk(username?: string): boolean {
  const now = Date.now();
  const key = username || "_global";

  let entry = scrapeLogByUsername.get(key);
  if (!entry) {
    entry = { timestamps: [] };
    scrapeLogByUsername.set(key, entry);
  }

  // Prune old timestamps
  entry.timestamps = entry.timestamps.filter((t) => now - t < SCRAPE_RATE_LIMIT_WINDOW_MS);

  if (entry.timestamps.length >= SCRAPE_RATE_LIMIT_MAX_PER_USER) return false;
  entry.timestamps.push(now);
  return true;
}

export type ScrapedMetrics = {
  replies?: number;
  reposts?: number;
  likes?: number;
  bookmarks?: number;
  quotes?: number;
  views?: number;
};

export type ScrapedArticle = {
  authorUsername: string;
  authorName?: string;
  authorAvatarUrl?: string;
  text: string;
  createdAt?: string; // ISO 8601
  isMain: boolean;
  metrics?: ScrapedMetrics;
  /** Media URLs extracted from the article's HTML (pbs.twimg.com images). */
  mediaUrls?: string[];
  /** Tweet ID extracted from the article's permalink (e.g. /user/status/123). */
  tweetId?: string;
};

export type ScrapeResult = {
  /** All articles found on the page (main tweet + quoted tweet + replies). */
  articles: ScrapedArticle[];
  /** Convenience: the main tweet's full text. */
  mainText: string;
  /** Convenience: the quoted tweet's full text (if found). */
  quotedText?: string;
  /** Articles from the same author as the main tweet (thread posts). */
  sameAuthorArticles: ScrapedArticle[];
  /** Engagement metrics scraped from the x.com embedded JS data. */
  metrics?: ScrapedMetrics;
};

const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

function decodeEntities(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&hellip;/g, "…")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x2F;/g, "/")
    .replace(/&#47;/g, "/");
}

/**
 * Extract engagement metrics from the x.com HTML.
 *
 * The x.com page embeds an `ApiCounts` object in the server-rendered JavaScript
 * data with the pattern:
 *   __typename:"ApiCounts",bookmark_count:4,favorite_count:28,reply_count:2,retweet_count:5,quote_count:0
 *
 * We extract the FIRST ApiCounts block (which belongs to the main tweet) and
 * return the parsed metrics.
 */
function extractMetricsFromHtml(html: string): ScrapedMetrics | undefined {
  const countsRe = /ApiCounts,?\s*([^}]+)\}/;
  const match = countsRe.exec(html);
  if (!match) return undefined;

  const block = match[1];
  const replies = /reply_count:(\d+)/.exec(block)?.[1];
  const reposts = /retweet_count:(\d+)/.exec(block)?.[1];
  const likes = /favorite_count:(\d+)/.exec(block)?.[1];
  const bookmarks = /bookmark_count:(\d+)/.exec(block)?.[1];
  const quotes = /quote_count:(\d+)/.exec(block)?.[1];
  // view_count may be in the ApiCounts block or in a separate
  // "views":{"count":N} JSON object elsewhere in the HTML.
  const views = /view_count:(\d+)/.exec(block)?.[1];

  const metrics: ScrapedMetrics = {};
  if (replies) metrics.replies = Number(replies);
  if (reposts) metrics.reposts = Number(reposts);
  if (likes) metrics.likes = Number(likes);
  if (bookmarks) metrics.bookmarks = Number(bookmarks);
  if (quotes) metrics.quotes = Number(quotes);
  if (views) metrics.views = Number(views);

  // Also try extracting views from the separate "views":{"count":N} pattern
  // (X.com sometimes stores view counts separately from ApiCounts).
  if (!metrics.views) {
    const viewsMatch = /"views"\s*:\s*\{\s*"count"\s*:\s*(\d+)\s*\}/.exec(html);
    if (viewsMatch) {
      metrics.views = Number(viewsMatch[1]);
    }
  }

  // X.com's server-rendered HTML shows view counts in the analytics bar as:
  //   <span ...>91</span><span ...>Views</span>
  // The number is in a bold span immediately before the "Views" label span.
  // This is the most reliable source for view counts on logged-out pages.
  if (!metrics.views) {
    const viewsTextMatch = />(\d[\d.,]*)<\/span><span[^>]*>Views</.exec(html);
    if (viewsTextMatch) {
      const numStr = viewsTextMatch[1].replace(/[.,]/g, "");
      const num = Number(numStr);
      if (!isNaN(num) && num > 0) {
        metrics.views = num;
      }
    }
  }

  return Object.keys(metrics).length > 0 ? metrics : undefined;
}

/**
 * Extract media URLs from an article's HTML.
 *
 * x.com embeds media as <img> tags with src="https://pbs.twimg.com/media/..."
 * We extract these URLs and return them as a list. We filter out avatar
 * images (which come from pbs.twimg.com/profile_images/) and only keep
 * tweet media images (pbs.twimg.com/media/).
 *
 * We also convert the URL to use ?format=jpg&name=orig for the highest
 * quality version.
 */
function extractMediaFromHtml(articleHtml: string): string[] {
  const urls: string[] = [];

  // Match all <img> tags with pbs.twimg.com/media/ URLs
  const imgRe = /<img[^>]+src="(https?:\/\/pbs\.twimg\.com\/media\/[^"]+)"/gi;
  let match;
  while ((match = imgRe.exec(articleHtml)) !== null) {
    let url = match[1];
    // Strip any existing query params and add ?format=jpg&name=orig
    url = url.split("?")[0];
    url = `${url}?format=jpg&name=orig`;
    // Deduplicate
    if (!urls.includes(url)) {
      urls.push(url);
    }
  }

  return urls;
}

async function fetchXComHtml(username: string, id: string): Promise<string | null> {
  if (!scrapeRateLimitOk(username)) {
    console.warn(`[x.com scraper] rate limited for @${username} — skipping`);
    return null;
  }
  const url = `https://x.com/${username}/status/${id}`;

  // Hard timeout: x.com status pages can be 500KB+ for long threads.
  // Abort after 5 seconds to prevent one slow response from blowing the
  // entire serverless budget.
  const SCRAPE_TIMEOUT_MS = 5000;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), SCRAPE_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": BROWSER_UA,
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!res.ok) {
      console.warn(`[x.com scraper] HTTP ${res.status} for ${url}`);
      return null;
    }
    return await res.text();
  } catch (e: any) {
    clearTimeout(timeoutId);
    if (e.name === "AbortError") {
      console.warn(`[x.com scraper] timeout after ${SCRAPE_TIMEOUT_MS}ms for ${url}`);
    } else {
      console.warn(`[x.com scraper] error: ${e.message}`);
    }
    return null;
  }
}

/**
 * Extract the text content of a span element, handling nested spans.
 * Twitter wraps @mentions, #hashtags, and URLs in nested <span> or <a> tags
 * inside the tweet body span. We need to extract the full text including
 * these nested elements.
 */
function extractSpanText(html: string, startIdx: number): string {
  let depth = 1;
  let i = startIdx;
  const parts: string[] = [];
  while (i < html.length && depth > 0) {
    const nextOpen = html.indexOf("<span", i);
    const nextClose = html.indexOf("</span>", i);
    if (nextClose === -1) break;
    if (nextOpen !== -1 && nextOpen < nextClose) {
      parts.push(html.substring(i, nextOpen));
      const openTagEnd = html.indexOf(">", nextOpen);
      if (openTagEnd === -1) break;
      depth++;
      i = openTagEnd + 1;
    } else {
      parts.push(html.substring(i, nextClose));
      depth--;
      i = nextClose + "</span>".length;
    }
  }
  return parts.join("").replace(/<[^>]+>/g, "");
}

/**
 * Parse all <article> elements from the x.com HTML.
 * Each article is a tweet in the conversation (main tweet, quoted tweet, or reply).
 */
function parseArticles(html: string): ScrapedArticle[] {
  const articles: ScrapedArticle[] = [];
  const articleRe = /<article[^>]*>([\s\S]*?)<\/article>/gi;
  let m: RegExpExecArray | null;

  while ((m = articleRe.exec(html)) !== null) {
    const articleHtml = m[1];

    // Extract author username from the first href="/{username}" link.
    // Twitter renders the avatar as a link to the user's profile.
    const userMatch = articleHtml.match(
      /href="\/([A-Za-z0-9_]{1,15})"/
    );
    const authorUsername = userMatch?.[1] || "";

    // Extract the tweet body — longest whitespace-pre-wrap span in this article.
    //
    // IMPORTANT: @mentions are rendered as separate <a> tags BEFORE the
    // whitespace-pre-wrap span. We need to capture those too, otherwise the
    // extracted text will be missing leading @mentions (e.g. "@JoeAgneya, how do
    // you view..." would become just ", how do you view...").
    //
    // Strategy: find each whitespace-pre-wrap span, then look backwards for
    // any <a> tags with @mentions that immediately precede it.
    const spanRe = /<span[^>]*class="[^"]*whitespace-pre-wrap[^"]*"[^>]*>/gi;
    let spanM: RegExpExecArray | null;
    const spans: string[] = [];
    while ((spanM = spanRe.exec(articleHtml)) !== null) {
      // Get the text inside the span (handles nested spans).
      const spanText = extractSpanText(articleHtml, spanM.index + spanM[0].length);
      const decoded = decodeEntities(spanText).trim();

      // Look backwards from the span for @mention <a> tags.
      // Pattern: <a ... href="https://x.com/USERNAME">@<!-- -->USERNAME</a>
      // These appear immediately before the span and contain the mention text.
      const beforeSpan = articleHtml.substring(0, spanM.index);
      const mentionRe = /<a[^>]*href="https:\/\/x\.com\/([A-Za-z0-9_]{1,15})"[^>]*>@<!--\s*-->\1<\/a>/g;
      let mentionM: RegExpExecArray | null;
      const mentions: string[] = [];
      while ((mentionM = mentionRe.exec(beforeSpan)) !== null) {
        mentions.push(`@${mentionM[1]}`);
      }

      // Prepend any mentions found before this span to the text.
      // Only prepend mentions that are in the last 200 chars before the span
      // (to avoid picking up mentions from earlier in the article).
      const recentMentions = mentions.slice(-5); // last 5 mentions
      const fullText = recentMentions.length > 0
        ? recentMentions.join("") + decoded
        : decoded;

      if (fullText.length > 0) spans.push(fullText);
    }
    spans.sort((a, b) => b.length - a.length);
    const text = spans[0] || "";

    // Extract timestamp.
    // Try multiple patterns: <time datetime="...">, content="ISO_DATE", itemProp
    const timeMatch = articleHtml.match(
      /<time[^>]*datetime="([^"]+)"[^>]*>/
    );
    const contentDateMatch = articleHtml.match(
      /content="(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d+Z)"/
    );
    const createdAt = timeMatch?.[1] || contentDateMatch?.[1];

    // Extract avatar URL.
    const avatarMatch = articleHtml.match(
      /https:\/\/pbs\.twimg\.com\/profile_images\/[^"?\s]+/
    );
    const authorAvatarUrl = avatarMatch?.[0]?.replace(
      /_(normal|mini|bigger)\./,
      "_400x400."
    );

    // Extract display name (from og:title or from the article's first bold text).
    let authorName: string | undefined;
    const nameMatch = articleHtml.match(
      /class="[^"]*font-bold[^"]*"[^>]*>([^<]+)</
    );
    if (nameMatch) {
      authorName = decodeEntities(nameMatch[1].trim());
    }

    // Extract tweet ID from the article's permalink.
    // x.com articles contain <a href="/username/status/1234567890"> links.
    // We look for the longest status ID in the article (the main tweet's permalink).
    let tweetId: string | undefined;
    const statusLinkRe = /href="\/[A-Za-z0-9_]{1,15}\/status\/(\d{15,25})"/g;
    let statusM: RegExpExecArray | null;
    let longestId = "";
    while ((statusM = statusLinkRe.exec(articleHtml)) !== null) {
      const id = statusM[1];
      if (id.length > longestId.length) longestId = id;
    }
    if (longestId) tweetId = longestId;

    if (text && authorUsername) {
      const mediaUrls = extractMediaFromHtml(articleHtml);
      articles.push({
        authorUsername,
        authorName,
        authorAvatarUrl,
        text,
        createdAt,
        isMain: false, // set later
        mediaUrls: mediaUrls.length > 0 ? mediaUrls : undefined,
        tweetId,
      });
    }
  }

  // Deduplicate by (authorUsername, text) — Twitter renders the main tweet
  // multiple times (schema.org markup + visible tweet body).
  const seen = new Set<string>();
  const deduped: ScrapedArticle[] = [];
  for (const a of articles) {
    const key = `${a.authorUsername}:${a.text.substring(0, 100)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(a);
  }

  // Mark the first article (by position in the HTML) as the main tweet.
  if (deduped.length > 0) {
    deduped[0].isMain = true;
  }

  return deduped;
}

/**
 * Scrape the x.com HTML page for a tweet.
 * Returns all articles found, plus convenience fields for the main text,
 * quoted text, and same-author articles (for thread reconstruction).
 */
export async function scrapeXTweet(
  username: string,
  id: string
): Promise<ScrapeResult | null> {
  const html = await fetchXComHtml(username, id);
  if (!html) return null;

  const articles = parseArticles(html);
  if (articles.length === 0) return null;

  const mainArticle = articles[0];
  const mainText = mainArticle.text;

  // Extract engagement metrics from the embedded JS data.
  const metrics = extractMetricsFromHtml(html);
  if (metrics) {
    mainArticle.metrics = metrics;
  }

  // Find the quoted tweet — it's an article by a DIFFERENT author that appears
  // early in the page (right after the main tweet).
  const quotedArticle = articles.find(
    (a, i) => i > 0 && a.authorUsername !== mainArticle.authorUsername
  );
  const quotedText = quotedArticle?.text;

  // Same-author articles = thread posts (excluding the main tweet).
  const sameAuthorArticles = articles.filter(
    (a) => a.authorUsername === mainArticle.authorUsername && !a.isMain
  );

  return {
    articles,
    mainText,
    quotedText,
    sameAuthorArticles,
    metrics,
  };
}

/**
 * Scrape just the full text of a note tweet (when syndication returns
 * `note_tweet: { id }` without the text).
 */
export async function scrapeFullTweetText(
  username: string,
  id: string
): Promise<string | null> {
  const result = await scrapeXTweet(username, id);
  if (!result) return null;
  return result.mainText;
}
