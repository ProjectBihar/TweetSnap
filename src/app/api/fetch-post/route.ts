import { NextRequest, NextResponse } from "next/server";
import { parseTweetUrl } from "@/lib/fetch/urls";
import {
  normalizeSyndication,
  normalizeOEmbed,
  chooseFullText,
} from "@/lib/fetch/normalize";
import { parseRawTweet, type RawTweet } from "@/lib/fetch/schema";
import { scrapeXTweet, type ScrapeResult } from "@/lib/fetch/xcom-scraper";
import { fetchAncestorChain } from "@/lib/fetch/thread";
import type { PostModel } from "@/models/post";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Vercel maxDuration: 60s on Pro plan, 10s on Hobby (default).
// Set explicitly to 60 so the function doesn't get sandboxed/killed early
// on Vercel. Local dev ignores this.
export const maxDuration = 60;

// ─────────────────────────────────────────────────────────────────────────────
// PERFORMANCE TUNING
// ─────────────────────────────────────────────────────────────────────────────
//
// SERVERLESS BUDGET: Vercel default is 10s (hobby) or 60s (pro).
// We set maxDuration=60 above so Vercel won't kill us early on pro plans.
// Our internal budget is 8s to leave headroom for cold-start + serialization
// under the 10s hobby limit. On pro plans (60s), we still exit at 8s because
// there's no benefit to making the user wait longer than necessary.
//
// TIMEOUTS (per individual fetch):
//   syndication: 4s   — fast CDN, usually responds in <1s
//   x.com scrape: 5s   — slow HTML page, sometimes 3-5s
//   oEmbed:      4s   — fallback, usually fast
//
// GLOBAL BUDGET: 8s across the entire pipeline. If exceeded, return what we
// have immediately (partial result) instead of 504.
//
const SYNDICATION_TIMEOUT_MS = 4000;
const SCRAPE_TIMEOUT_MS = 5000;
const OEMBED_TIMEOUT_MS = 4000;
const GLOBAL_BUDGET_MS = 8000;
const GLOBAL_BUDGET_HEADROOM_MS = 1500; // stop adding new fetches when <1.5s left
// (was 1s — bumped to 1.5s to account for Vercel cold-start overhead on hobby)

// ─────────────────────────────────────────────────────────────────────────────
// CACHING
// ─────────────────────────────────────────────────────────────────────────────
// Three cache layers, all 10-min TTL, all in-memory LRU.
//
// CACHE_BY_ID:    postId → PostModel        (final normalized tweet)
// SCRAPE_CACHE:   username+id → ScrapeResult (raw x.com HTML parse)
// THREAD_GRAPH:   rootId → ThreadGraph      (full ancestor+descendant chain)
//
// The scrape cache is critical: a single x.com scrape serves all three
// code paths (note_tweet text, thread detection, thread posts). Without
// it, we'd scrape the same URL 3 times per fetch.
//
type CacheEntry<T> = { value: T; at: number };
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX = 128;

const CACHE_BY_ID = new Map<string, CacheEntry<PostModel | null>>();
const SCRAPE_CACHE = new Map<string, CacheEntry<ScrapeResult | null>>();
const THREAD_GRAPH = new Map<string, CacheEntry<PostModel>>();

function cacheGet<T>(cache: Map<string, CacheEntry<T>>, key: string): T | undefined {
  const e = cache.get(key);
  if (!e) return undefined;
  if (Date.now() - e.at > CACHE_TTL_MS) {
    cache.delete(key);
    return undefined;
  }
  return e.value;
}

function cacheSet<T>(cache: Map<string, CacheEntry<T>>, key: string, value: T) {
  if (cache.size >= CACHE_MAX) {
    // Evict oldest entry
    const oldest = cache.entries().next();
    if (!oldest.done) cache.delete(oldest.value[0]);
  }
  cache.set(key, { value, at: Date.now() });
}

// ─────────────────────────────────────────────────────────────────────────────
// RATE LIMITING
// ─────────────────────────────────────────────────────────────────────────────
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
// GLOBAL TIME BUDGET TRACKER
// ─────────────────────────────────────────────────────────────────────────────
// Tracks elapsed time across the pipeline. Call `hasBudget()` before starting
// any new fetch. When false, return what we have immediately (partial result).
//
class TimeBudget {
  private startedAt = Date.now();
  private abortAt = this.startedAt + GLOBAL_BUDGET_MS;

  /** Remaining ms in the budget. */
  remaining(): number {
    return Math.max(0, this.abortAt - Date.now());
  }

  /** True if we still have time to start a new fetch (with headroom). */
  hasBudget(): boolean {
    return this.remaining() > GLOBAL_BUDGET_HEADROOM_MS;
  }

  /** Elapsed ms since the budget started. */
  elapsed(): number {
    return Date.now() - this.startedAt;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// fetchWithTimeout — wraps fetch() with an AbortController
// ─────────────────────────────────────────────────────────────────────────────
// Prevents a single slow x.com response from blowing the entire request budget.
// If the timeout fires, we abort and return null (caller falls back gracefully).
//
async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number
): Promise<Response | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(timeoutId);
    return res;
  } catch (e: any) {
    clearTimeout(timeoutId);
    if (e.name === "AbortError") {
      console.warn(`[fetch] timeout after ${timeoutMs}ms: ${url.substring(0, 80)}`);
    } else {
      console.warn(`[fetch] error: ${e.message} (${url.substring(0, 80)})`);
    }
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Syndication fetch — uses react-tweet's token + features algorithm
// ─────────────────────────────────────────────────────────────────────────────

function computeToken(id: string): string {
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

  const res = await fetchWithTimeout(
    url,
    {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "application/json, text/javascript, */*; q=0.01",
        "Accept-Language": "en-US,en;q=0.5",
      },
      cache: "no-store",
    },
    SYNDICATION_TIMEOUT_MS
  );

  if (!res || !res.ok) {
    console.warn(`[syndication] HTTP ${res?.status ?? "timeout"} for id=${id}`);
    return null;
  }

  const text = await res.text();
  if (!text || text.startsWith("<") || text === "{}") {
    console.warn(`[syndication] empty/HTML response for id=${id}`);
    return null;
  }

  try {
    return parseRawTweet(JSON.parse(text));
  } catch {
    console.warn(`[syndication] invalid JSON for id=${id}`);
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
  const screenName = username || "i";
  const url = `https://publish.twitter.com/oembed?url=https://twitter.com/${screenName}/status/${postId}`;
  const res = await fetchWithTimeout(
    url,
    {
      headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
      cache: "no-store",
    },
    OEMBED_TIMEOUT_MS
  );
  if (!res || !res.ok) return null;
  try {
    const json = await res.json();
    return normalizeOEmbed(json, postId);
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Cached x.com scraper — SCRAPE_CACHE eliminates duplicate scrapes
// ─────────────────────────────────────────────────────────────────────────────
// Key insight: a single x.com status page contains ALL of:
//   - focal tweet (full text + metrics)
//   - quoted tweet (if any)
//   - ancestor tweets (if focal is a reply in a self-thread)
//   - descendant tweets (if focal is in a thread)
//
// Previously we scraped this same URL 3 times per fetch. Now we scrape once
// and reuse the result across all three code paths.
//
async function scrapeXTweetCached(
  username: string,
  id: string,
  budget: TimeBudget
): Promise<ScrapeResult | null> {
  const cacheKey = `${username}:${id}`;
  const cached = cacheGet(SCRAPE_CACHE, cacheKey);
  if (cached !== undefined) return cached;

  if (!budget.hasBudget()) {
    console.warn(`[scrape] no budget left for x.com/@${username}/status/${id}`);
    return null;
  }

  // The scraper itself uses fetchWithTimeout internally via fetchXComHtml.
  // We wrap the whole thing in a budget check + our own timeout.
  const result = await Promise.race([
    scrapeXTweet(username, id),
    new Promise<null>((resolve) =>
      setTimeout(() => {
        console.warn(`[scrape] global timeout for x.com/@${username}/status/${id}`);
        resolve(null);
      }, Math.min(SCRAPE_TIMEOUT_MS, budget.remaining()))
    ),
  ]);

  cacheSet(SCRAPE_CACHE, cacheKey, result);
  return result;
}

// ─────────────────────────────────────────────────────────────────────────────
// Derive ISO timestamp from Twitter snowflake ID
// ─────────────────────────────────────────────────────────────────────────────
// Twitter snowflake: first 41 bits = ms since Twitter epoch (1288834974657).
// Used when the scraper finds article IDs but no <time datetime="..."> tag.
//
function snowflakeToCreatedAt(id: string): string | undefined {
  if (!/^\d{15,25}$/.test(id)) return undefined;
  try {
    // Twitter snowflake: first 41 bits = ms since Twitter epoch (1288834974657).
    // BigInt needed because tweet IDs exceed JS Number precision (53 bits).
    const idNum = BigInt(id);
    const ms = Number(idNum >> 22n) + 1288834974657;
    return new Date(ms).toISOString();
  } catch {
    return undefined;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Build a PostModel from a scraped article (used for thread posts + ancestors)
// ─────────────────────────────────────────────────────────────────────────────
function buildPostFromArticle(
  article: NonNullable<ScrapeResult["sameAuthorArticles"]>[number],
  fallbackAuthor: PostModel["author"]
): PostModel {
  const createdAt = article.createdAt || snowflakeToCreatedAt(article.tweetId || "");
  return {
    id: article.tweetId || `scraper-${article.createdAt || ""}`,
    text: article.text,
    author: {
      id: "",
      name: article.authorName || fallbackAuthor.name,
      username: article.authorUsername,
      avatarUrl: article.authorAvatarUrl || fallbackAuthor.avatarUrl,
      verified: fallbackAuthor.verified,
      verifiedVariant: fallbackAuthor.verifiedVariant,
    },
    metrics: article.metrics || {},
    createdAt: createdAt || new Date().toISOString(),
    media: article.mediaUrls
      ? article.mediaUrls.map((url) => ({ url, type: "image" as const }))
      : [],
    isThread: true,
    threadPosts: [],
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// SPLIT scraped articles into ancestors + descendants based on focal tweet
// ─────────────────────────────────────────────────────────────────────────────
// The x.com status page shows ALL same-author articles in the conversation.
// We split them by comparing each article's createdAt (or snowflake ID) to
// the focal tweet's createdAt:
//   - articles BEFORE focal → ancestors (parentChain)
//   - articles AFTER focal  → descendants (threadPosts)
//
// This eliminates the recursive fetchAncestorChain call for self-threads —
// the scraper already gave us the ancestor data, no need to re-fetch.
//
function splitAncestorsAndDescendants(
  focal: PostModel,
  sameAuthorArticles: ScrapeResult["sameAuthorArticles"]
): { ancestors: PostModel[]; descendants: PostModel[] } {
  if (!sameAuthorArticles || sameAuthorArticles.length === 0) {
    return { ancestors: [], descendants: [] };
  }

  const focalTime = new Date(focal.createdAt).getTime();
  const focalId = focal.id;

  const ancestors: PostModel[] = [];
  const descendants: PostModel[] = [];

  for (const article of sameAuthorArticles) {
    if (!article.text || article.text.length === 0) continue;

    // Skip the focal tweet itself (the scraper excludes it via isMain, but be defensive)
    if (article.tweetId && article.tweetId === focalId) continue;

    const post = buildPostFromArticle(article, focal.author);

    // Determine if this article is an ancestor or descendant.
    // Prefer comparing createdAt timestamps; fall back to snowflake ID comparison.
    let isAncestor: boolean;
    const articleTime = article.createdAt
      ? new Date(article.createdAt).getTime()
      : article.tweetId
        ? (() => {
            // Snowflake: ms since Twitter epoch
            try {
              return Number(BigInt(article.tweetId) >> 22n) + 1288834974657;
            } catch {
              return 0;
            }
          })()
        : 0;

    if (articleTime > 0) {
      isAncestor = articleTime < focalTime;
    } else {
      // No timestamp — assume descendant (safer default; ancestors are rarer)
      isAncestor = false;
    }

    if (isAncestor) {
      ancestors.push(post);
    } else {
      descendants.push(post);
    }
  }

  // Sort both lists chronologically (oldest first)
  const sortByTime = (a: PostModel, b: PostModel) =>
    new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();

  ancestors.sort(sortByTime);
  descendants.sort(sortByTime);

  return { ancestors, descendants };
}

// ─────────────────────────────────────────────────────────────────────────────
// Full pipeline — syndication → single scrape → split ancestors/descendants
// ─────────────────────────────────────────────────────────────────────────────
//
// ARCHITECTURE (optimized):
//
//   1. Syndication fetch (4s timeout) → focal tweet metadata
//   2. Single x.com scrape (5s timeout, cached) → full text + metrics + thread context
//   3. Merge scrape data into focal (text, metrics, media)
//   4. Split sameAuthorArticles into ancestors + descendants based on focal.createdAt
//   5. Populate parentChain + threadPosts directly from scrape data (no recursive fetch!)
//   6. Fallback: if focal is a cross-author reply (scraper can't see parent),
//      walk the ancestor chain via fetchAncestorChain (only as fallback)
//   7. Quote + parent resolution (skipped if no budget)
//
// This reduces worst-case fetch time from ~20s to ~5s by:
//   - Eliminating 2 of 3 x.com scrapes (single scrape shared)
//   - Eliminating recursive ancestor fetches (scrape data has ancestors)
//   - Adding hard timeouts (no 504s from slow x.com)
//   - Adding a global budget (return partial results instead of 504)
//
async function fetchTweetEnriched(
  id: string,
  username?: string,
  depth = 0,
  budget = new TimeBudget()
): Promise<PostModel | null> {
  if (depth > 2) {
    console.log(`[fetch] recursion cap hit at depth ${depth} for id=${id}`);
    return null;
  }

  // Check cache first.
  const cached = cacheGet(CACHE_BY_ID, id);
  if (cached !== undefined) return cached;

  if (!budget.hasBudget()) {
    console.warn(`[fetch] no budget for id=${id} (elapsed=${budget.elapsed()}ms)`);
    return null;
  }

  // ── Tier 1: Syndication ──────────────────────────────────────────────────
  const raw = await fetchSyndicationRaw(id, username);
  if (!raw) {
    cacheSet(CACHE_BY_ID, id, null);
    return null;
  }

  const post = normalizeSyndication(raw);
  if (!post) {
    cacheSet(CACHE_BY_ID, id, null);
    return null;
  }

  console.log(
    `[fetch] id=${id} syndication OK (elapsed=${budget.elapsed()}ms, ` +
    `text=${post.text.length}chars, ` +
    `inReplyTo=${post.inReplyToId ?? "none"}, ` +
    `conv_count=${raw.conversation_count ?? "?"})`
  );

  // ── Tier 2: SINGLE scrape (used for text + metrics + thread detection) ──
  // Decide whether we need to scrape at all.
  //
  // Skip scraping entirely if ALL of:
  //   - syndication returned full text (no note_tweet truncation)
  //   - syndication returned all metrics (replies + reposts + likes)
  //   - conversation_count <= 1 (no self-thread continuation)
  //   - no self_thread marker
  //   - no in_reply_to_status_id_str (not a reply)
  //
  // IMPORTANT: a high conversation_count alone does NOT mean we should scrape.
  // conversation_count includes ALL replies (from other people), not just
  // self-thread continuations. Only scrape if:
  //   - note_tweet.text is missing (need full text)
  //   - metrics are missing (need engagement counts)
  //   - self_thread marker is present (syndication confirms self-thread)
  //   - in_reply_to_status_id_str is present (need to walk ancestor chain)
  //
  // This skips ~2s of scrape time for popular single tweets that just happen
  // to have many replies.
  const needsTextScrape = raw.note_tweet && !raw.note_tweet.text;
  const needsMetricsScrape =
    post.metrics.replies === undefined ||
    post.metrics.reposts === undefined;
  const hasSelfThread = !!raw.self_thread;
  const isReply = !!post.inReplyToId;
  const needsScrape = needsTextScrape || needsMetricsScrape || hasSelfThread || isReply;

  let scrapeResult: ScrapeResult | null = null;
  if (needsScrape && budget.hasBudget()) {
    const authorUsername = post.author.username || username;
    if (authorUsername) {
      console.log(`[fetch] scraping x.com/@${authorUsername} (elapsed=${budget.elapsed()}ms)`);
      scrapeResult = await scrapeXTweetCached(authorUsername, id, budget);

      if (scrapeResult) {
        // ── Merge: full text (only if syndication truncated it) ──
        if (needsTextScrape && scrapeResult.mainText && scrapeResult.mainText.length > post.text.length) {
          console.log(
            `[fetch] scraped full text: ${scrapeResult.mainText.length} chars (was ${post.text.length})`
          );
          post.text = scrapeResult.mainText;
        }

        // ── Merge: metrics (only fill in missing ones) ──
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
        }

        // ── Merge: media (only if syndication didn't return any) ──
        if (scrapeResult.articles.length > 0) {
          const mainArticle = scrapeResult.articles.find((a) => a.isMain) || scrapeResult.articles[0];
          if (mainArticle.mediaUrls && mainArticle.mediaUrls.length > 0 && post.media.length === 0) {
            post.media = mainArticle.mediaUrls.map((url) => ({
              url,
              type: "image" as const,
            }));
            console.log(`[fetch] merged scraped media: ${post.media.length} images`);
          }
        }
      }
    }
  } else {
    console.log(`[fetch] skipping scrape — syndication has everything (elapsed=${budget.elapsed()}ms)`);
  }

  // ── Tier 3: Thread reconstruction from scrape data ──────────────────────
  // The scraper's sameAuthorArticles contains BOTH ancestors and descendants.
  // Split them by comparing createdAt to the focal tweet's createdAt.
  // This eliminates the recursive ancestor walk for self-threads.
  if (scrapeResult && scrapeResult.sameAuthorArticles.length > 0) {
    const { ancestors, descendants } = splitAncestorsAndDescendants(
      post,
      scrapeResult.sameAuthorArticles
    );

    if (ancestors.length > 0) {
      // Cap at 25 ancestors (matches MAX_ANCESTOR_DEPTH)
      const cappedAncestors = ancestors.slice(-25);
      post.parentChain = cappedAncestors;
      // Thread root = the oldest ancestor (first in chronological order)
      post.threadRootId = cappedAncestors[0].id;
      post.isThread = true;
      console.log(
        `[fetch] ${ancestors.length} ancestors from scrape data, ` +
        `root=${post.threadRootId} (elapsed=${budget.elapsed()}ms)`
      );
    }

    if (descendants.length > 0) {
      // Cap at 25 descendants
      const cappedDescendants = descendants.slice(0, 25);
      post.threadPosts = cappedDescendants;
      post.isThread = true;
      if (!post.threadRootId) {
        post.threadRootId = post.id; // focal is root
      }
      console.log(
        `[fetch] ${descendants.length} descendants from scrape data ` +
        `(elapsed=${budget.elapsed()}ms)`
      );
    }

    // ── Tier 3a: Per-post enrichment (fix truncated text + missing metrics) ──
    // The x.com conversation page truncates thread post text to ~280 chars.
    // To get FULL text + per-tweet metrics, we fetch each thread post via
    // syndication individually. This is the only way to get untruncated text
    // and per-tweet engagement counts.
    //
    // We do this IN PARALLEL (Promise.all) with a concurrency limit to
    // keep total time low. If budget runs out, we stop enriching and keep
    // whatever we have (truncated text is better than no text).
    //
    // IMPORTANT: We use fetchSyndicationRaw directly (not the full
    // fetchTweetEnriched pipeline) to avoid re-scraping each post's x.com
    // page. Syndication alone gives us note_tweet.text (full untruncated
    // text) + metrics — that's all we need.
    //
    if (budget.hasBudget()) {
      const allPosts = [
        ...(post.parentChain ?? []),
        ...post.threadPosts,
      ].filter((p) => p.id && /^\d{15,25}$/.test(p.id)); // only real tweet IDs

      if (allPosts.length > 0) {
        console.log(
          `[fetch] enriching ${allPosts.length} thread posts via syndication ` +
          `(elapsed=${budget.elapsed()}ms)`
        );

        const CONCURRENCY = 3; // 3 parallel fetches (syndication is fast, x.com scrape is rate-limited)
        const enrichedCount = { value: 0 };

        async function enrichPost(threadPost: PostModel): Promise<void> {
          if (!budget.hasBudget()) return;
          try {
            const rawPost = await fetchSyndicationRaw(threadPost.id, post.author.username);
            if (!rawPost) return;
            const enriched = normalizeSyndication(rawPost);
            if (!enriched) return;

            let changed = false;
            // Overwrite metrics (syndication returns accurate per-tweet metrics).
            if (enriched.metrics && Object.keys(enriched.metrics).length > 0) {
              threadPost.metrics = enriched.metrics;
              changed = true;
            }
            // Overwrite media if enriched has more.
            if (enriched.media.length > threadPost.media.length) {
              threadPost.media = enriched.media;
              changed = true;
            }
            // Use enriched createdAt (more accurate than snowflake-derived).
            if (enriched.createdAt) {
              threadPost.createdAt = enriched.createdAt;
              changed = true;
            }
            // Use enriched author info (more accurate name, avatar, verified).
            if (enriched.author) {
              threadPost.author = enriched.author;
              changed = true;
            }

            // ── Text enrichment: scrape x.com if syndication truncated the text ──
            // Syndication returns truncated text (~280 chars) for note tweets
            // unless `note_tweet.text` is present. When it's missing, we MUST
            // scrape x.com to get the full text. This is the only way to get
            // untruncated thread post text.
            //
            // Detection: if note_tweet exists but .text is missing, OR the
            // current text ends mid-word/mid-sentence, scrape for full text.
            const needsTextScrape =
              (rawPost.note_tweet && !rawPost.note_tweet.text) ||
              (enriched.text.length >= 270 && !/[.!?…]\s*$/.test(enriched.text.trim()));

            if (needsTextScrape && budget.hasBudget()) {
              const scraped = await scrapeXTweetCached(
                post.author.username,
                threadPost.id,
                budget
              );
              if (scraped && scraped.mainText && scraped.mainText.length > enriched.text.length) {
                enriched.text = scraped.mainText;
                // Merge scraped metrics too (in case syndication missed some).
                if (scraped.metrics) {
                  enriched.metrics = { ...enriched.metrics, ...scraped.metrics };
                  threadPost.metrics = enriched.metrics;
                }
              }
            }

            // Now overwrite text if enriched (possibly scraped) is longer.
            if (enriched.text.length > threadPost.text.length) {
              threadPost.text = enriched.text;
              changed = true;
            }

            if (changed) enrichedCount.value++;
          } catch {
            // Silently skip — keep scrape data
          }
        }

        // Process in batches of CONCURRENCY
        for (let i = 0; i < allPosts.length; i += CONCURRENCY) {
          if (!budget.hasBudget()) break;
          const batch = allPosts.slice(i, i + CONCURRENCY);
          await Promise.all(batch.map(enrichPost));
        }

        console.log(
          `[fetch] enriched ${enrichedCount.value}/${allPosts.length} thread posts ` +
          `(elapsed=${budget.elapsed()}ms)`
        );
      }
    }
  }

  // ── Tier 3b: Fallback ancestor walk (cross-author replies only) ─────────
  // If the focal is a reply AND the scraper didn't find ancestors (meaning
  // the parent is from a DIFFERENT author — the x.com page won't show it),
  // fall back to the recursive ancestor walker.
  //
  // This is the ONLY case where we do recursive fetches. It's rare (cross-
  // author replies) and capped at 25 depth with its own 8s budget.
  if (
    post.inReplyToId &&
    (!post.parentChain || post.parentChain.length === 0) &&
    depth === 0 &&
    budget.hasBudget()
  ) {
    console.log(
      `[fetch] cross-author reply detected — walking ancestor chain ` +
      `(elapsed=${budget.elapsed()}ms)`
    );
    try {
      const chain = await fetchAncestorChain(post, async (ancestorId) => {
        if (!budget.hasBudget()) return null;
        return await fetchTweetEnriched(ancestorId, undefined, depth + 1, budget);
      });

      if (chain.length > 0) {
        post.parentChain = chain;
        post.threadRootId = chain[0].id;
        console.log(
          `[fetch] ancestor walk found ${chain.length} ancestors ` +
          `(elapsed=${budget.elapsed()}ms)`
        );
      }
    } catch (e: any) {
      console.warn(`[fetch] ancestor walk failed: ${e.message}`);
    }
  }

  // ── Tier 3c: Parent fetch (single-level, for backwards compat) ──────────
  // Keep parentPost populated for any code that still reads it.
  if (!post.parentPost && raw.in_reply_to_status_id_str && depth < 2 && budget.hasBudget()) {
    const parentId = raw.in_reply_to_status_id_str;
    if (raw.parent) {
      post.parentPost = normalizeSyndication(raw.parent) || undefined;
    } else if (post.parentChain && post.parentChain.length > 0) {
      // Use the last ancestor from parentChain as parentPost
      post.parentPost = post.parentChain[post.parentChain.length - 1];
    } else if (budget.hasBudget()) {
      // Last resort: fetch the parent directly
      const parent = await fetchTweetEnriched(parentId, undefined, depth + 1, budget);
      if (parent) post.parentPost = parent;
    }
  }

  // ── Tier 4: Quoted tweet fetch (only if budget allows) ──────────────────
  // Skip if budget is exhausted — partial result is better than 504.
  //
  // Also skip the quoted-tweet scrape if:
  //   - text is short (< 250 chars) AND doesn't end with ellipsis
  //   - we've already used >50% of the budget
  // The quoted text is usually complete when short; scraping just to verify
  // wastes ~2s and risks a 504.
  if (
    post.quotedPost &&
    post.quotedPost.id &&
    post.quotedPost.author.username &&
    budget.hasBudget()
  ) {
    const quotedUsername = post.quotedPost.author.username;
    const quotedId = post.quotedPost.id;
    const quotedTextLen = post.quotedPost.text.length;
    const quotedText = post.quotedPost.text;

    // Only scrape if text might be truncated.
    // Threshold: ends with ellipsis OR is >= 280 chars (the syndication truncation point).
    // (Previous threshold was 180 chars — too aggressive, caused unnecessary scrapes.)
    const endsWithEllipsis = quotedText.trimEnd().endsWith("…") || quotedText.trimEnd().endsWith("...");
    const mightBeTruncated = endsWithEllipsis || quotedTextLen >= 280;

    if (mightBeTruncated && budget.hasBudget()) {
      console.log(`[fetch] scraping quoted tweet id=${quotedId} (elapsed=${budget.elapsed()}ms)`);
      // Try the scrape cache first (the quoted tweet might be on the same x.com page)
      const quotedScrape = await scrapeXTweetCached(quotedUsername, quotedId, budget);
      if (quotedScrape && quotedScrape.mainText.length > quotedTextLen) {
        post.quotedPost.text = quotedScrape.mainText;
        console.log(
          `[fetch] scraped quoted text: ${quotedScrape.mainText.length} chars (was ${quotedTextLen})`
        );
      }
    } else {
      console.log(
        `[fetch] quoted text is short (${quotedTextLen} chars) — no scrape needed`
      );
    }
  } else if (!post.quotedPost && depth < 2 && budget.hasBudget()) {
    // Quote fallback: if quoted_tweet is absent but a URL entity points at
    // another status, fetch the quoted tweet independently.
    const statusUrlEntity = raw.entities?.urls?.find((u) =>
      /\/status\/\d+/.test(u.expanded_url || u.url || "")
    );
    if (statusUrlEntity) {
      const quoteIdMatch = /\/status\/(\d+)/.exec(
        statusUrlEntity.expanded_url || statusUrlEntity.url || ""
      );
      if (quoteIdMatch) {
        const quoteId = quoteIdMatch[1];
        if (quoteId !== id && budget.hasBudget()) {
          console.log(`[fetch] fetching quoted tweet id=${quoteId} (elapsed=${budget.elapsed()}ms)`);
          const quoted = await fetchTweetEnriched(quoteId, undefined, depth + 1, budget);
          if (quoted) {
            post.quotedPost = quoted;
          } else {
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

  cacheSet(CACHE_BY_ID, id, post);
  console.log(
    `[fetch] id=${id} complete (elapsed=${budget.elapsed()}ms, ` +
    `ancestors=${post.parentChain?.length ?? 0}, ` +
    `descendants=${post.threadPosts.length})`
  );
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
  const budget = new TimeBudget();

  // Tier 1 + 2: syndication (with single scrape for everything).
  const post = await fetchTweetEnriched(postId, parsed.username, 0, budget);

  if (post) {
    return NextResponse.json({
      ok: true,
      post,
      meta: {
        elapsed_ms: budget.elapsed(),
        partial: budget.elapsed() >= GLOBAL_BUDGET_MS - GLOBAL_BUDGET_HEADROOM_MS,
      },
    });
  }

  // Tier 3: oEmbed fallback (only if budget allows).
  if (budget.hasBudget()) {
    const fromOEmbed = await fetchOEmbed(postId, parsed.username);
    if (fromOEmbed) {
      cacheSet(CACHE_BY_ID, postId, fromOEmbed);
      return NextResponse.json({
        ok: true,
        post: fromOEmbed,
        meta: { elapsed_ms: budget.elapsed(), partial: true },
      });
    }
  }

  cacheSet(CACHE_BY_ID, postId, null);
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
