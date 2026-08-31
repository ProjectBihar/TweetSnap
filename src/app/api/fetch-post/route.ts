import { NextRequest, NextResponse } from "next/server";
import { parseTweetUrl } from "@/lib/fetch/urls";
import {
  normalizeSyndication,
  normalizeOEmbed,
  chooseFullText,
} from "@/lib/fetch/normalize";
import { parseRawTweet, type RawTweet } from "@/lib/fetch/schema";
import { scrapeXTweet, scrapeFullTweetText } from "@/lib/fetch/xcom-scraper";
import { fetchAncestorChain } from "@/lib/fetch/thread";
import type { PostModel } from "@/models/post";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * /api/fetch-post
 *
 * Three-tier fetch pipeline:
 *
 *   Tier 1: Syndication (primary) — returns all metadata + quoted_tweet embedded.
 *           May truncate note tweets (>280 chars) to ~280 chars.
 *
 *   Tier 2: x.com HTML scraping (for note tweets) — when syndication returns
 *           `note_tweet: { id }` without `text`, scrape x.com for the full text.
 *           Also used for thread reconstruction (same-author replies).
 *
 *   Tier 3: oEmbed (last-resort fallback) — author + text only, may be truncated.
 *
 * Post-fetch enrichment:
 *   - If `quoted_tweet` is absent but a URL entity points at another status,
 *     fetch the quoted tweet independently (recursion cap: 2 levels).
 *   - If `parent` is absent but `in_reply_to_status_id_str` is present,
 *     fetch the parent tweet.
 *   - If `self_thread` is present OR `conversation_count > 1` AND the user
 *     wants the thread, scrape x.com for same-author replies.
 *
 * Caching: in-memory LRU, TTL 10 min, max 64 entries.
 */

type CacheEntry = { post: PostModel | null; at: number };
const CACHE = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX = 64;

function cacheGet(id: string): PostModel | null | undefined {
  const e = CACHE.get(id);
  if (!e) return undefined;
  if (Date.now() - e.at > CACHE_TTL_MS) {
    CACHE.delete(id);
    return undefined;
  }
  return e.post;
}

function cacheSet(id: string, post: PostModel | null) {
  if (CACHE.size >= CACHE_MAX) {
    const oldest = CACHE.entries().next();
    if (!oldest.done) CACHE.delete(oldest.value[0]);
  }
  CACHE.set(id, { post, at: Date.now() });
}

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 60;
const RATE_LIMIT: Map<string, { count: number; at: number }> = new Map();

function rateLimitOk(ip: string): boolean {
  const now = Date.now();
  const e = RATE_LIMIT.get(ip);
  if (!e || now - e.at > RATE_LIMIT_WINDOW_MS) {
    RATE_LIMIT.set(ip, { count: 1, at: now });
    return true;
  }
  if (e.count >= RATE_LIMIT_MAX) return false;
  e.count++;
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// Syndication fetch — uses react-tweet's token + features algorithm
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

async function fetchSyndicationRaw(
  id: string,
  username?: string
): Promise<RawTweet | null> {
  const token = computeToken(id);
  const url = `https://cdn.syndication.twimg.com/tweet-result?id=${encodeURIComponent(
    id
  )}&lang=en&features=${FEATURES}&token=${token}`;

  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "application/json, text/javascript, */*; q=0.01",
        "Accept-Language": "en-US,en;q=0.5",
      },
      cache: "no-store",
    });
    if (!res.ok) {
      console.warn(`[syndication] HTTP ${res.status} for id=${id}`);
      return null;
    }
    const text = await res.text();
    if (!text || text.startsWith("<") || text === "{}") {
      console.warn(`[syndication] empty/HTML response for id=${id}`);
      return null;
    }
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      console.warn(`[syndication] invalid JSON for id=${id}`);
      return null;
    }
    return parseRawTweet(json);
  } catch (e: any) {
    console.warn(`[syndication] error for id=${id}: ${e.message}`);
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// oEmbed fallback
// ─────────────────────────────────────────────────────────────────────────────

async function fetchOEmbed(
  postId: string,
  username?: string
): Promise<PostModel | null> {
  try {
    const screenName = username || "i";
    const url = `https://publish.twitter.com/oembed?url=https://twitter.com/${screenName}/status/${postId}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json();
    return normalizeOEmbed(json, postId);
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Full pipeline — syndication → scrape for note text → quote/parent/thread
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Fetch a tweet by ID, with all enrichment (scraping for note tweets,
 * quote URL fallback, parent fetch, thread reconstruction).
 *
 * Recursion cap: `depth` prevents infinite loops on quote-of-quote chains.
 * Cap at 2 levels (a quote of a quote).
 */
async function fetchTweetEnriched(
  id: string,
  username?: string,
  depth = 0
): Promise<PostModel | null> {
  if (depth > 2) {
    console.log(`[fetch] recursion cap hit at depth ${depth} for id=${id}`);
    return null;
  }

  // Check cache first.
  const cached = cacheGet(id);
  if (cached !== undefined) return cached;

  // Tier 1: Syndication.
  const raw = await fetchSyndicationRaw(id, username);
  if (!raw) {
    cacheSet(id, null);
    return null;
  }

  const post = normalizeSyndication(raw);
  if (!post) {
    cacheSet(id, null);
    return null;
  }

  // Tier 2: If note_tweet is present but .text is missing, scrape x.com.
  // Also scrape for metrics if syndication didn't return them.
  const needsTextScrape = raw.note_tweet && !raw.note_tweet.text;
  const needsMetricsScrape =
    post.metrics.replies === undefined ||
    post.metrics.reposts === undefined;

  if ((needsTextScrape || needsMetricsScrape) && depth < 2) {
    const authorUsername = post.author.username || username;
    if (authorUsername) {
      if (needsTextScrape) {
        console.log(
          `[fetch] note_tweet.text missing for id=${id} — scraping x.com/@${authorUsername}`
        );
      }
      if (needsMetricsScrape) {
        console.log(
          `[fetch] metrics missing for id=${id} — scraping x.com/@${authorUsername}`
        );
      }

      // Use the full scrape (not just text) so we can also get metrics.
      const scrapeResult = await scrapeXTweet(authorUsername, id);
      if (scrapeResult) {
        // CRITICAL: Only overwrite text if needsTextScrape was true.
        // If syndication already has the complete text (no note_tweet
        // truncation), we must NEVER overwrite it with scraped text —
        // the scraper can pick up the wrong article on the page (e.g.
        // the quoted tweet's text instead of the main tweet's text).
        if (needsTextScrape && scrapeResult.mainText && scrapeResult.mainText.length > post.text.length) {
          console.log(
            `[fetch] scraped full text: ${scrapeResult.mainText.length} chars (was ${post.text.length})`
          );
          post.text = scrapeResult.mainText;
        }

        // Merge scraped metrics — only fill in missing ones.
        if (scrapeResult.metrics) {
          if (post.metrics.replies === undefined && scrapeResult.metrics.replies !== undefined) {
            post.metrics.replies = scrapeResult.metrics.replies;
          }
          if (post.metrics.reposts === undefined && scrapeResult.metrics.reposts !== undefined) {
            post.metrics.reposts = scrapeResult.metrics.reposts;
          }
          if (post.metrics.likes === undefined && scrapeResult.metrics.likes !== undefined) {
            post.metrics.likes = scrapeResult.metrics.likes;
          }
          if (post.metrics.bookmarks === undefined && scrapeResult.metrics.bookmarks !== undefined) {
            post.metrics.bookmarks = scrapeResult.metrics.bookmarks;
          }
          if (post.metrics.views === undefined && scrapeResult.metrics.views !== undefined) {
            post.metrics.views = scrapeResult.metrics.views;
          }
          console.log(
            `[fetch] merged scraped metrics:`,
            JSON.stringify(post.metrics)
          );
        }

        // Merge scraped media — if syndication didn't return media but the
        // scraper found image URLs on x.com, use them.
        if (scrapeResult.articles.length > 0) {
          const mainArticle = scrapeResult.articles.find((a) => a.isMain) || scrapeResult.articles[0];
          if (mainArticle.mediaUrls && mainArticle.mediaUrls.length > 0 && post.media.length === 0) {
            post.media = mainArticle.mediaUrls.map((url) => ({
              url,
              type: "image" as const,
            }));
            console.log(
              `[fetch] merged scraped media: ${post.media.length} images`
            );
          }
        }
      } else {
        // Fallback: try just the text scrape (older code path)
        // CRITICAL: Only overwrite text if needsTextScrape was true.
        if (needsTextScrape) {
          const scrapedText = await scrapeFullTweetText(authorUsername, id);
          if (scrapedText && scrapedText.length > post.text.length) {
            console.log(
              `[fetch] scraped full text (fallback): ${scrapedText.length} chars (was ${post.text.length})`
            );
            post.text = scrapedText;
          }
        }
      }
    }
  }

  // Tier 2c: ALWAYS scrape x.com for thread detection.
  // Even if syndication returned text + metrics, we need to scrape to
  // detect if this tweet is part of a thread (same-author articles).
  // This is independent of conversation_count/self_thread from syndication.
  if (!post.isThread && depth === 0) {
    const authorUsername = post.author.username || username;
    if (authorUsername) {
      // Check if we already scraped (Tier 2 might have scraped)
      // If not, scrape now specifically for thread detection
      let scrapeResult: Awaited<ReturnType<typeof scrapeXTweet>> = null;

      // Re-scrape only if we didn't already scrape in Tier 2
      // (the Tier 2 scrapeResult is in scope but not accessible here, so
      // we check if threadPosts are already populated)
      if (!post.isThread) {
        console.log(`[fetch] checking for thread via x.com/@${authorUsername}`);
        scrapeResult = await scrapeXTweet(authorUsername, id);
      }

      if (scrapeResult && scrapeResult.sameAuthorArticles.length > 0) {
        // Thread detected! Same-author articles found in x.com HTML.
        // Sort by createdAt ascending (fallback to snowflake ID, which is
        // chronologically ordered — Twitter snowflake IDs encode timestamps).
        const sortedArticles = scrapeResult.sameAuthorArticles
          .filter((a) => a.text && a.text.length > 0)
          .sort((a, b) => {
            // Prefer createdAt if both have it.
            if (a.createdAt && b.createdAt) {
              return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
            }
            // Fallback: snowflake ID (numeric string, chronologically ordered).
            // These are 18-19 digit strings; numeric comparison works.
            if (a.tweetId && b.tweetId) {
              if (a.tweetId.length !== b.tweetId.length) {
                return a.tweetId.length - b.tweetId.length;
              }
              return a.tweetId < b.tweetId ? -1 : a.tweetId > b.tweetId ? 1 : 0;
            }
            return 0;
          });
        const threadPosts = sortedArticles
          .slice(0, 25) // cap at 25
          .map((a, idx) => {
            const trimmedText = a.text.trimEnd();
            const endsWithEllipsis = trimmedText.endsWith("…") || trimmedText.endsWith("...");
            if (endsWithEllipsis) {
              console.log(`[fetch] thread post text might be truncated (${a.text.length} chars)`);
            }
            // Derive createdAt from snowflake ID if missing.
            // Twitter snowflake: first 41 bits = ms since Twitter epoch (1288834974657).
            const snowflakeCreatedAt = a.tweetId && !a.createdAt
              ? new Date(Number(BigInt(a.tweetId) >> 22n) + 1288834974657).toISOString()
              : a.createdAt;
            return {
              id: a.tweetId || `scraper-${idx}-${a.createdAt || snowflakeCreatedAt}`,
              text: a.text,
              author: {
                id: "",
                name: a.authorName || post.author.name,
                username: a.authorUsername,
                avatarUrl: a.authorAvatarUrl || post.author.avatarUrl,
                verified: post.author.verified,
                verifiedVariant: post.author.verifiedVariant,
              },
              metrics: a.metrics || {},
              createdAt: snowflakeCreatedAt!,
              media: a.mediaUrls
                ? a.mediaUrls.map((url) => ({ url, type: "image" as const }))
                : [],
              isThread: true,
              threadPosts: [],
            };
          });

        if (threadPosts.length > 0) {
          post.isThread = true;
          post.threadPosts = threadPosts;
          // Thread root fallback: if we don't have a parentChain (i.e. focal
          // is the root or no ancestors were fetched), treat focal as root.
          // The ancestor walker (later in the pipeline) will overwrite this
          // with the true root ID if it walks up successfully.
          if (!post.threadRootId) {
            post.threadRootId = post.id;
          }
          console.log(
            `[fetch] thread detected via scraper: ${threadPosts.length} posts, ` +
            `root=${post.threadRootId}`
          );
        }
      }
    }
  }

  // Tier 2b: Try to scrape the QUOTED tweet's full text if it might be truncated.
  //
  // The syndication endpoint embeds `quoted_tweet` in the response, but:
  //   - If the quoted tweet is a note tweet (>280 chars), its `text` field is
  //     truncated to ~280 chars.
  //   - The `note_tweet` field is NOT included in the embedded `quoted_tweet`
  //     object — so we can't detect truncation via `note_tweet`.
  //
  // Truncation detection heuristic:
  //   1. Text ends with "…" (ellipsis) → definitely truncated
  //   2. Text is >= 180 chars → MIGHT be truncated (truncation kicks in at ~280)
  //   3. Text is < 180 chars → definitely complete
  //
  // CRITICAL: Only overwrite if the scraped text is LONGER than what we already
  // have. Never overwrite with shorter text (the scraper might pick up the wrong
  // article or return incomplete text from the HTML).
  if (post.quotedPost && post.quotedPost.id && post.quotedPost.author.username) {
    const quotedUsername = post.quotedPost.author.username;
    const quotedId = post.quotedPost.id;
    const quotedTextLen = post.quotedPost.text.length;
    const quotedText = post.quotedPost.text;

    // Scrape if text might be truncated: ends with ellipsis OR is >= 180 chars.
    const endsWithEllipsis = quotedText.trimEnd().endsWith("…") || quotedText.trimEnd().endsWith("...");
    const mightBeTruncated = endsWithEllipsis || quotedTextLen >= 180;

    if (mightBeTruncated) {
      console.log(
        `[fetch] quoted tweet text might be truncated (${quotedTextLen} chars${endsWithEllipsis ? ", ends with …" : ""}) — scraping x.com/@${quotedUsername}`
      );
      const scrapedQuotedText = await scrapeFullTweetText(quotedUsername, quotedId);
      if (scrapedQuotedText && scrapedQuotedText.length > quotedTextLen) {
        console.log(
          `[fetch] scraped quoted full text: ${scrapedQuotedText.length} chars (was ${quotedTextLen})`
        );
        post.quotedPost.text = scrapedQuotedText;
      } else if (scrapedQuotedText) {
        console.log(
          `[fetch] quoted text already complete (${quotedTextLen} chars, scrape gave ${scrapedQuotedText.length})`
        );
      } else {
        console.warn(`[fetch] quoted scrape failed for id=${quotedId}`);
      }
    } else {
      console.log(`[fetch] quoted text is short (${quotedTextLen} chars) — no scrape needed`);
    }
  }

  // Quote fallback: if quoted_tweet is absent but a URL entity points at
  // another status, fetch the quoted tweet independently.
  if (!post.quotedPost && depth < 2) {
    const statusUrlEntity = raw.entities?.urls?.find((u) =>
      /\/status\/\d+/.test(u.expanded_url || u.url || "")
    );
    if (statusUrlEntity) {
      const quoteIdMatch = /\/status\/(\d+)/.exec(
        statusUrlEntity.expanded_url || statusUrlEntity.url || ""
      );
      if (quoteIdMatch) {
        const quoteId = quoteIdMatch[1];
        if (quoteId !== id) {
          console.log(`[fetch] fetching quoted tweet id=${quoteId}`);
          const quoted = await fetchTweetEnriched(quoteId, undefined, depth + 1);
          if (quoted) {
            post.quotedPost = quoted;
          } else {
            // Render an explicit "unavailable" placeholder — never silent.
            post.quotedPost = {
              id: quoteId,
              text: "Quoted post unavailable",
              author: {
                id: "",
                name: "Unavailable",
                username: "unavailable",
                verified: false,
              },
              metrics: {},
              createdAt: new Date().toISOString(),
              media: [],
              isThread: false,
              threadPosts: [],
            };
          }
        }
      }
    }
  }

  // Parent fetch: if in_reply_to_status_id_str is present, fetch the parent.
  // (Don't auto-attach — just store the ID. The UI decides whether to show it.)
  // Note: syndication sometimes returns `parent` directly — check that first.
  if (!post.parentPost && raw.in_reply_to_status_id_str && depth < 2) {
    const parentId = raw.in_reply_to_status_id_str;
    if (raw.parent) {
      // Already embedded in the syndication response.
      post.parentPost = normalizeSyndication(raw.parent) || undefined;
    } else {
      console.log(`[fetch] fetching parent tweet id=${parentId}`);
      const parent = await fetchTweetEnriched(parentId, undefined, depth + 1);
      if (parent) post.parentPost = parent;
    }
  }

  // ── Ancestor chain walk ────────────────────────────────────────────────
  // Walk UP from focal via in_reply_to_status_id_str, fetching each ancestor.
  // Stops on: cross-author, deleted parent, cycle, depth cap (25), or
  // 8s time budget. Stores result in post.parentChain (chronological, oldest first).
  //
  // Only run at depth=0 (top-level focal). Nested fetches (quotes, parents)
  // don't need their own ancestor chains — the renderer only walks the
  // focal's chain.
  //
  // IMPORTANT: per user decision, we do NOT abort in-flight fetches when the
  // user pastes a new URL. The previous walk will complete in the background
  // and populate the cache; the new paste just starts a new walk.
  if (depth === 0 && post.inReplyToId && !post.parentChain) {
    console.log(
      `[fetch] walking ancestor chain for id=${post.id} ` +
      `(inReplyTo=${post.inReplyToId}, author=@${post.author.username})`
    );
    try {
      const chain = await fetchAncestorChain(post, async (ancestorId) => {
        // Reuse the enriched fetch — gives us full metrics, media, etc.
        return await fetchTweetEnriched(ancestorId, undefined, depth + 1);
      });

      if (chain.length > 0) {
        post.parentChain = chain;
        // Thread root = the oldest ancestor (or focal itself if no ancestors).
        post.threadRootId = chain[0].id;
        console.log(
          `[fetch] ancestor chain populated: ${chain.length} ancestors, ` +
          `root=${post.threadRootId}`
        );
      }
    } catch (e: any) {
      console.warn(
        `[fetch] ancestor chain walk failed for id=${post.id}: ${e.message}`
      );
    }
  }

  // Thread reconstruction: if the tweet has a self_thread OR conversation_count > 1,
  // try to fetch individual thread tweets via syndication first, then fall back
  // to scraping x.com.
  if ((raw.self_thread || (raw.conversation_count && raw.conversation_count > 1)) && depth === 0) {
    // Track thread root from syndication's self_thread field.
    if (raw.self_thread?.id_str && !post.threadRootId) {
      post.threadRootId = raw.self_thread.id_str;
    }
    const authorUsername = post.author.username || username;
    
    // Strategy 1: Try to fetch individual thread tweets via syndication API.
    // The conversation_count tells us how many tweets are in the thread.
    // We can try fetching the root tweet (self_thread.id_str) and then
    // following its threadPosts. But since syndication doesn't return
    // thread IDs directly, we fall back to scraping.
    
    // Strategy 2: Scrape x.com for same-author articles in the conversation.
    if (authorUsername) {
      console.log(
        `[fetch] scraping x.com for thread posts (conversation_count=${raw.conversation_count})`
      );
      const scrapeResult = await scrapeXTweet(authorUsername, id);
      if (scrapeResult && scrapeResult.sameAuthorArticles.length > 0) {
        // Filter to same-author articles, sort by createdAt (snowflake ID fallback),
        // cap at 25.
        const threadPosts: PostModel[] = scrapeResult.sameAuthorArticles
          .filter((a) => a.text && a.text.length > 0)
          .sort((a, b) => {
            if (a.createdAt && b.createdAt) {
              return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
            }
            if (a.tweetId && b.tweetId) {
              if (a.tweetId.length !== b.tweetId.length) {
                return a.tweetId.length - b.tweetId.length;
              }
              return a.tweetId < b.tweetId ? -1 : a.tweetId > b.tweetId ? 1 : 0;
            }
            return 0;
          })
          .slice(0, 25)
          .map((a, idx) => {
            // Truncation detection: if the scraped text ends with ellipsis
            // or is exactly ~280 chars, it might be truncated.
            const trimmedText = a.text.trimEnd();
            const endsWithEllipsis = trimmedText.endsWith("…") || trimmedText.endsWith("...");
            if (endsWithEllipsis) {
              console.log(
                `[fetch] thread post text might be truncated (${a.text.length} chars, ends with …)`
              );
            }

            // Derive createdAt from snowflake ID if missing.
            const snowflakeCreatedAt = a.tweetId && !a.createdAt
              ? new Date(Number(BigInt(a.tweetId) >> 22n) + 1288834974657).toISOString()
              : a.createdAt;

            return {
              id: a.tweetId || `scraper-${idx}-${a.createdAt || snowflakeCreatedAt}`,
              text: a.text,
              author: {
                id: "",
                name: a.authorName || post.author.name,
                username: a.authorUsername,
                avatarUrl: a.authorAvatarUrl || post.author.avatarUrl,
                verified: post.author.verified,
                verifiedVariant: post.author.verifiedVariant,
              },
              metrics: a.metrics || {},
              createdAt: snowflakeCreatedAt!,
              media: a.mediaUrls
                ? a.mediaUrls.map((url) => ({ url, type: "image" as const }))
                : [],
              isThread: true,
              threadPosts: [],
            };
          });

        if (threadPosts.length > 0) {
          post.isThread = true;
          post.threadPosts = threadPosts;
          console.log(
            `[fetch] reconstructed thread with ${threadPosts.length} posts`
          );
        }
      }
    }

    // Strategy 3: If scraping didn't find thread posts, but we know this is
    // a thread (self_thread exists), try fetching the thread root tweet
    // via syndication to see if it has more context.
    if (!post.isThread && raw.self_thread?.id_str && raw.self_thread.id_str !== id) {
      console.log(`[fetch] trying to fetch thread root ${raw.self_thread.id_str}`);
      const threadRoot = await fetchTweetEnriched(raw.self_thread.id_str, username, depth + 1);
      if (threadRoot && threadRoot.isThread && threadRoot.threadPosts.length > 0) {
        post.isThread = true;
        post.threadPosts = threadRoot.threadPosts;
        console.log(
          `[fetch] reconstructed thread from root: ${post.threadPosts.length} posts`
        );
      }
    }
  }

  // ── Deduplication: threadPosts vs parentChain ──────────────────────────
  // The x.com scraper returns ALL same-author articles on the page, which
  // includes ancestors (tweets BEFORE the focal) AND descendants (tweets
  // AFTER the focal). The ancestor walker separately populates `parentChain`
  // with the true ancestors.
  //
  // Without deduplication, an ancestor would appear BOTH in parentChain
  // (rendered above focal) AND in threadPosts (rendered below focal) —
  // producing a duplicate card in full-thread mode.
  //
  // Fix: remove any threadPost whose ID matches an ancestor's ID, OR matches
  // the focal's ID (the scraper excludes the focal, but be defensive).
  if (post.parentChain && post.parentChain.length > 0 && post.threadPosts.length > 0) {
    const ancestorIds = new Set(post.parentChain.map((a) => a.id));
    const before = post.threadPosts.length;
    post.threadPosts = post.threadPosts.filter((t) => {
      if (t.id === post.id) return false; // exclude focal
      if (ancestorIds.has(t.id)) return false; // exclude ancestors
      return true;
    });
    const removed = before - post.threadPosts.length;
    if (removed > 0) {
      console.log(
        `[fetch] dedup: removed ${removed} threadPosts that are ancestors or focal`
      );
    }
  }

  cacheSet(id, post);
  return post;
}

// ─────────────────────────────────────────────────────────────────────────────
// Route handler
// ─────────────────────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimitOk(ip)) {
    return NextResponse.json(
      {
        ok: false,
        error: "Too many requests. Wait a minute and try again.",
        reason: "rate_limited",
      },
      { status: 429 }
    );
  }

  let body: { url?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body", reason: "invalid_url" },
      { status: 400 }
    );
  }

  const parsed = parseTweetUrl(body.url || "");
  if (!parsed.ok || !parsed.postId) {
    return NextResponse.json(
      { ok: false, error: parsed.error || "Invalid URL", reason: "invalid_url" },
      { status: 400 }
    );
  }

  const postId = parsed.postId;

  // Tier 1 + 2: syndication (with scraping for note tweets).
  const post = await fetchTweetEnriched(postId, parsed.username);

  if (post) {
    return NextResponse.json({ ok: true, post });
  }

  // Tier 3: oEmbed fallback.
  const fromOEmbed = await fetchOEmbed(postId, parsed.username);
  if (fromOEmbed) {
    cacheSet(postId, fromOEmbed);
    return NextResponse.json({ ok: true, post: fromOEmbed });
  }

  cacheSet(postId, null);
  return NextResponse.json(
    {
      ok: false,
      error:
        "We couldn't load this post right now — you can fill in the details manually below.",
      reason: "unavailable",
    },
    { status: 404 }
  );
}
