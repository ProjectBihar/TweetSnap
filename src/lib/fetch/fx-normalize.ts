import type { Author, MediaItem, Metrics, PollModel, PostModel, VerifiedVariant, VideoVariant } from "@/models/post";

export type FxStatus = {
  type?: string;
  id?: string;
  text?: string;
  raw_text?: unknown;
  created_at?: string;
  created_timestamp?: number;
  replies?: unknown;
  reposts?: unknown;
  retweets?: unknown;
  likes?: unknown;
  bookmarks?: unknown;
  quotes?: unknown;
  views?: unknown;
  lang?: string;
  source?: string;
  replying_to?: unknown;
  replying_to_status?: unknown;
  author?: unknown;
  media?: unknown;
  quote?: unknown;
  card?: unknown;
  article?: unknown;
  poll?: unknown;
};

export type FxEnvelope = {
  code?: number;
  status?: FxStatus;
  tweet?: FxStatus;
  thread?: unknown;
  author?: unknown;
};

export function asRecord(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

export function asArray(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

export function asString(v: unknown, max = 50_000): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t ? t.slice(0, max) : undefined;
}

export function asCount(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const cleaned = v.replace(/,/g, "").trim();
    if (!cleaned) return undefined;
    const n = Number(cleaned);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

export function replyToIdOf(raw: FxStatus): string | undefined {
  const nested = asRecord(raw.replying_to);
  const fromObj = asString(nested.status) ?? asString(nested.id);
  if (fromObj && /^\d+$/.test(fromObj)) return fromObj;
  const direct = asString(raw.replying_to);
  if (direct && /^\d+$/.test(direct)) return direct;
  const legacy = asString(raw.replying_to_status);
  if (legacy && /^\d+$/.test(legacy)) return legacy;
  return undefined;
}

function replyToHandle(raw: FxStatus): string | undefined {
  const nested = asRecord(raw.replying_to);
  const handle = asString(nested.screen_name) ?? asString(nested.username);
  if (handle) return handle.replace(/^@+/, "");
  const s = asString(raw.replying_to);
  if (s && !/^\d+$/.test(s)) return s.replace(/^@+/, "");
  return undefined;
}

function verifiedVariant(verification: Record<string, unknown>, verifiedFlag: boolean): VerifiedVariant | undefined {
  const type = asString(verification.type)?.toLowerCase();
  if (type === "government" || type === "government_organization") return "gray";
  if (type === "business" || type === "organization") return "gold";
  if (verifiedFlag || type === "individual") return "blue";
  return undefined;
}

function upgradeAvatar(url?: string): string | undefined {
  if (!url) return undefined;
  return url.replace(
    /_(normal|mini|bigger|200x200|400x400|reasonably_small|x96)\./,
    "_400x400."
  );
}

function createdAtIso(raw: FxStatus): string {
  if (typeof raw.created_timestamp === "number" && Number.isFinite(raw.created_timestamp)) {
    const ms = raw.created_timestamp > 1e12 ? raw.created_timestamp : raw.created_timestamp * 1000;
    return new Date(ms).toISOString();
  }
  if (raw.created_at) {
    const d = new Date(raw.created_at);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return new Date().toISOString();
}

function pickVideoUrl(item: Record<string, unknown>): string | undefined {
  const formats = asArray(item.formats)
    .map(asRecord)
    .map((f) => ({
      url: asString(f.url),
      bitrate: asCount(f.bitrate) ?? 0,
      container: asString(f.container),
      codec: asString(f.codec),
    }))
    .filter((f) => f.url && (f.container === "mp4" || f.url!.includes(".mp4")))
    .sort((a, b) => b.bitrate - a.bitrate);
  const h264 = formats.filter((f) => !f.codec || f.codec.toLowerCase() === "h264");
  const pool = h264.length ? h264 : formats;
  const mid = pool.find((f) => f.bitrate > 0 && f.bitrate <= 3_000_000) ?? pool[0];
  return mid?.url ?? asString(item.url);
}

/**
 * ALL downloadable MP4 renditions, highest bitrate first — the quality
 * picker in the MP4 export section is built from this. Resolution is parsed
 * from the CDN path (/vid/avc1/1280x720/…); fxtwitter format objects don't
 * carry per-variant dimensions.
 */
function collectVideoVariants(item: Record<string, unknown>): VideoVariant[] {
  return asArray(item.formats)
    .map(asRecord)
    .map((f) => ({
      url: asString(f.url) ?? "",
      bitrate: asCount(f.bitrate) ?? 0,
      container: asString(f.container),
    }))
    .filter((f) => f.url && (f.container === "mp4" || f.url.includes(".mp4")))
    .sort((a, b) => b.bitrate - a.bitrate)
    .map((f) => {
      const dims = /\/(\d+)x(\d+)\//.exec(f.url);
      return {
        url: f.url,
        bitrate: f.bitrate,
        width: dims ? Number(dims[1]) : undefined,
        height: dims ? Number(dims[2]) : undefined,
      };
    });
}

export function normalizeFxMedia(raw: FxStatus): MediaItem[] {
  const media = asRecord(raw.media);
  const photos = asArray(media.photos).map(asRecord);
  const videos = asArray(media.videos).map(asRecord);
  const all = asArray(media.all).map(asRecord);
  const out: MediaItem[] = [];
  const seen = new Set<string>();

  const videoItems = videos.length
    ? videos
    : all.filter((m) => {
        const t = asString(m.type);
        return t === "video" || t === "gif" || t === "animated_gif";
      });

  for (const v of videoItems) {
    const url = pickVideoUrl(v);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const t = asString(v.type);
    const isGif = t === "gif" || t === "animated_gif";
    const variants = collectVideoVariants(v);
    out.push({
      type: isGif ? "gif" : "video",
      url,
      width: asCount(v.width),
      height: asCount(v.height),
      posterUrl: asString(v.thumbnail_url) ?? asString(v.thumbnail),
      duration: asCount(v.duration) ?? asCount(v.durationSeconds),
      videoVariants: variants.length ? variants : undefined,
    });
  }

  const photoItems = photos.length
    ? photos
    : all.filter((m) => asString(m.type) === "photo" || !asString(m.type));

  for (const p of photoItems) {
    const url = asString(p.url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({
      type: "image",
      url,
      width: asCount(p.width),
      height: asCount(p.height),
    });
    if (out.filter((m) => m.type === "image").length >= 4) break;
  }

  if (out.length === 0) {
    const mosaic = asRecord(media.mosaic);
    const formats = asRecord(mosaic.formats);
    const fallback =
      asString(formats.jpeg) ??
      asString(mosaic.url) ??
      asString(asRecord(media.external).thumbnail_url);
    if (fallback) out.push({ type: "image", url: fallback });
  }

  return out;
}

export function normalizeFxAuthor(rawAuthor: unknown, fallbackHandle?: string): Author {
  const a = asRecord(rawAuthor);
  const verification = asRecord(a.verification);
  const verifiedFlag = a.verified === true || verification.verified === true;
  const username =
    asString(a.screen_name) ??
    asString(a.username) ??
    fallbackHandle ??
    "unknown";
  const variant = verifiedVariant(verification, verifiedFlag);
  return {
    id: asString(a.id) ?? asString(a.user_id) ?? "",
    name: asString(a.name) ?? asString(a.display_name) ?? username,
    username: username.replace(/^@+/, ""),
    avatarUrl: upgradeAvatar(asString(a.avatar_url) ?? asString(a.avatar)),
    verified: verifiedFlag || !!variant,
    verifiedVariant: variant,
  };
}

export function normalizeFxMetrics(raw: FxStatus): Metrics {
  return {
    replies: asCount(raw.replies),
    reposts: asCount(raw.reposts) ?? asCount(raw.retweets),
    likes: asCount(raw.likes),
    views: asCount(raw.views),
    bookmarks: asCount(raw.bookmarks),
    quotes: asCount(raw.quotes),
  };
}

function cleanDomain(domain?: string, fallbackUrl?: string): string | undefined {
  const raw = domain?.trim();
  if (raw) return raw.replace(/^www\./i, "");
  if (fallbackUrl) {
    try {
      return new URL(fallbackUrl).hostname.replace(/^www\./i, "");
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function cardLayoutForImage(width?: number, height?: number): "large" | "summary" {
  if (!width || !height) return "large";
  // Square/small thumbnails (e.g. 153×153 academic links) look blurry when
  // stretched full-width — render X's horizontal summary layout instead.
  const aspect = width / height;
  if (width < 320 || aspect < 1.25) return "summary";
  return "large";
}

export function normalizeFxCard(raw: FxStatus): PostModel["card"] | undefined {
  const card = asRecord(raw.card);
  if (Object.keys(card).length > 0) {
    const url = asString(card.url) ?? "";
    const title = asString(card.title) ?? "";
    const description = asString(card.description);
    const imageObj = asRecord(card.image);
    const imageUrl =
      asString(imageObj.url) ??
      asString(card.image) ??
      asString(card.thumbnail_url);
    const imageWidth = asCount(imageObj.width);
    const imageHeight = asCount(imageObj.height);
    const siteName = cleanDomain(asString(card.domain) ?? asString(card.site_name), url);

    if (title || description || imageUrl) {
      return {
        url,
        title,
        description,
        imageUrl,
        imageWidth,
        imageHeight,
        siteName,
        layout: imageUrl ? cardLayoutForImage(imageWidth, imageHeight) : "summary",
      };
    }
  }

  return normalizeFxArticle(raw);
}

export function normalizeFxArticle(raw: FxStatus): PostModel["card"] | undefined {
  const article = asRecord(raw.article);
  if (Object.keys(article).length === 0) return undefined;
  const title = asString(article.title) ?? "";
  const description = asString(article.preview_text) ?? asString(article.description);
  const cover = asRecord(article.cover_media);
  const mediaInfo = asRecord(cover.media_info);
  const imageUrl =
    asString(mediaInfo.original_img_url) ??
    asString(cover.url) ??
    asString(article.cover_image);
  const imageWidth = asCount(mediaInfo.original_img_width);
  const imageHeight = asCount(mediaInfo.original_img_height);
  const id = asString(article.id);
  const url = asString(article.url) ?? (id ? `https://x.com/i/article/${id}` : "");

  if (!title && !description && !imageUrl) return undefined;
  return {
    url,
    title,
    description,
    imageUrl,
    imageWidth,
    imageHeight,
    siteName: "x.com",
    layout: imageUrl ? "large" : "summary",
  };
}

export function normalizeFxPoll(raw: FxStatus): PollModel | undefined {
  const poll = asRecord(raw.poll);
  const rawChoices = asArray(poll.choices).map(asRecord);
  if (rawChoices.length === 0) return undefined;
  const choices = rawChoices
    .map((c) => ({
      label: asString(c.label) ?? "",
      count: asCount(c.count) ?? 0,
      percent: asCount(c.percentage) ?? asCount(c.percent) ?? 0,
    }))
    .filter((c) => c.label.length > 0);
  if (choices.length === 0) return undefined;
  const totalVotes =
    asCount(poll.total_votes) ?? choices.reduce((sum, c) => sum + c.count, 0);
  const endsAt = asString(poll.ends_at);
  const ended = endsAt ? Date.parse(endsAt) < Date.now() : undefined;
  return { choices, totalVotes, ended };
}

function comparableUrlKey(input: string): string {
  try {
    const u = new URL(input);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    const path = u.pathname.replace(/\/+$/, "").toLowerCase();
    return `${host}${path}`;
  } catch {
    return input.replace(/\/+$/, "").toLowerCase();
  }
}

function stripTrailingCardUrl(text: string, cardUrl?: string, raw?: FxStatus): string {
  if (!text || !cardUrl) return text;
  const trimmed = text.trimEnd();
  const match = /(https?:\/\/[^\s]+)$/.exec(trimmed);
  if (!match) return text;
  const trailing = match[1];
  const targetKey = comparableUrlKey(cardUrl);
  const trailingKey = comparableUrlKey(trailing);
  if (trailingKey === targetKey) {
    return trimmed.slice(0, match.index).trimEnd();
  }
  // Check raw_text.facets in case the trailing URL is a t.co shortlink or redirected URL.
  const facets = asArray(asRecord(raw?.raw_text).facets).map(asRecord);
  const matchesFacet = facets.some((f) => {
    if (asString(f.type) !== "url") return false;
    const replacement = asString(f.replacement);
    const original = asString(f.original);
    return (
      (original && comparableUrlKey(original) === trailingKey && replacement && comparableUrlKey(replacement) === targetKey) ||
      (replacement && comparableUrlKey(replacement) === trailingKey)
    );
  });
  if (matchesFacet) {
    return trimmed.slice(0, match.index).trimEnd();
  }
  return text;
}

/** Intermediate node used by the thread graph (ids + authors, no nested thread). */
export type FxNode = {
  id: string;
  text: string;
  author: Author;
  metrics: Metrics;
  createdAt: string;
  media: MediaItem[];
  card?: PostModel["card"];
  poll?: PollModel;
  inReplyToId?: string;
  inReplyToUsername?: string;
  quoted?: FxStatus;
  lang?: string;
  source?: string;
};

export function fxStatusToNode(raw: FxStatus, fallbackHandle?: string): FxNode | null {
  if (asString(raw.type) === "tombstone") return null;
  const id = asString(raw.id);
  const author = normalizeFxAuthor(raw.author, fallbackHandle);
  const card = normalizeFxCard(raw);
  const poll = normalizeFxPoll(raw);
  const text = stripTrailingCardUrl(asString(raw.text) ?? "", card?.url, raw);
  const media = normalizeFxMedia(raw);
  if (!id) return null;
  if (!text && media.length === 0 && !card && !poll) return null;
  if (!author.username) return null;
  return {
    id,
    text,
    author,
    metrics: normalizeFxMetrics(raw),
    createdAt: createdAtIso(raw),
    media,
    card,
    poll,
    inReplyToId: replyToIdOf(raw),
    inReplyToUsername: replyToHandle(raw),
    quoted: raw.quote && typeof raw.quote === "object" ? (raw.quote as FxStatus) : undefined,
    lang: asString(raw.lang),
    source: asString(raw.source),
  };
}

export function nodeToPost(node: FxNode, quotedPost?: PostModel): PostModel {
  return {
    id: node.id,
    text: node.text,
    author: node.author,
    metrics: node.metrics,
    createdAt: node.createdAt,
    media: node.media,
    card: node.card,
    poll: node.poll,
    inReplyToId: node.inReplyToId,
    inReplyToUsername: node.inReplyToUsername,
    quotedPost,
    isThread: false,
    threadPosts: [],
    lang: node.lang,
    source: node.source,
  };
}

export function collectFxStatuses(envelope: FxEnvelope): { focal: FxStatus | null; extras: FxStatus[] } {
  const focal = envelope.status ?? envelope.tweet ?? null;
  const extras: FxStatus[] = [];
  for (const item of asArray(envelope.thread)) {
    extras.push(item as FxStatus);
  }
  return { focal, extras };
}
