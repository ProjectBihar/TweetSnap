/**
 * Lightweight HTML sanitization for untrusted post text.
 *
 * The official X/Twitter text already arrives with entities, but the
 * syndication endpoint occasionally includes raw characters that need
 * escaping before injection into the DOM. We do not use a heavyweight
 * sanitizer like DOMPurify here because we never render raw HTML — we
 * only render text. So the only job is to escape the five significant
 * HTML characters.
 *
 * Hashtags, @-mentions, $-cashtags and URLs are still linkified at render
 * time inside PostCard via React (not via innerHTML), so we keep them as
 * plain strings here.
 */
export function escapeHtml(input: string): string {
  if (typeof input !== "string") return "";
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Split tweet text into renderable segments (plain text + link tokens).
 * Recognizes: @mentions, #hashtags, $cashtags, and bare URLs.
 *
 * Returns segments suitable for rendering as React nodes — never HTML strings.
 */
export type TextSegment =
  | { kind: "text"; value: string }
  | { kind: "mention"; value: string }
  | { kind: "hashtag"; value: string }
  | { kind: "cashtag"; value: string }
  | { kind: "url"; value: string };

const URL_RE = /(https?:\/\/[^\s<]+[^\s<.)])/i;
const MENTION_RE = /(^|\s)@[A-Za-z0-9_]+/i;
const HASHTAG_RE = /(^|\s)#[A-Za-z0-9_]+/i;
const CASHTAG_RE = /(^|\s)\$[A-Za-z]{1,8}/i;

export function parseTweetSegments(text: string): TextSegment[] {
  if (!text) return [];
  const segments: TextSegment[] = [];
  let cursor = 0;
  // Combine all matchers into one pass — pick the earliest match.
  const patterns: { re: RegExp; kind: TextSegment["kind"]; stripLeading: boolean }[] = [
    { re: URL_RE, kind: "url", stripLeading: false },
    { re: MENTION_RE, kind: "mention", stripLeading: true },
    { re: HASHTAG_RE, kind: "hashtag", stripLeading: true },
    { re: CASHTAG_RE, kind: "cashtag", stripLeading: true },
  ];
  while (cursor < text.length) {
    let best: { idx: number; len: number; kind: TextSegment["kind"]; value: string } | null = null;
    for (const p of patterns) {
      const slice = text.slice(cursor);
      const re = new RegExp(p.re.source, p.re.flags);
      const m = slice.match(re);
      if (m && m.index !== undefined) {
        const idx = cursor + m.index;
        let value = m[0];
        if (p.stripLeading && /^\s/.test(value)) {
          // Keep the leading space attached to the preceding text segment.
          const leadingSpace = value[0];
          const body = value.slice(1);
          if (body.length === 0) continue;
          if (best === null || idx < best.idx) {
            best = { idx: idx + 1, len: body.length, kind: p.kind, value: body };
            // Also remember to emit the leading space as text first.
            // We handle this by slicing text up to idx+1 below.
          }
        } else if (best === null || idx < best.idx) {
          best = { idx, len: value.length, kind: p.kind, value };
        }
      }
    }
    if (!best) {
      segments.push({ kind: "text", value: text.slice(cursor) });
      break;
    }
    if (best.idx > cursor) {
      segments.push({ kind: "text", value: text.slice(cursor, best.idx) });
    }
    segments.push({ kind: best.kind, value: best.value });
    cursor = best.idx + best.len;
  }
  return segments;
}

/**
 * Format an integer as a short display string (1.2K, 12.4K, 1.1M).
 * Used by metrics row and best-fit calculations.
 */
export function formatCount(n: number | undefined): string {
  if (n === undefined || n === null || Number.isNaN(n)) return "";
  if (n < 1000) return String(n);
  if (n < 1_000_000) {
    const v = n / 1000;
    return (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + "K";
  }
  const v = n / 1_000_000;
  return (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + "M";
}

/**
 * Produce "3:32 PM" style time label from an ISO timestamp.
 * Returns empty string for invalid input.
 */
export function formatTimeLabel(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

/**
 * Produce "Aug 27, 2026" style date label from an ISO timestamp.
 */
export function formatDateLabel(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/**
 * Produce a relative time string like "3w", "2d", "5h", "30m", "now"
 * (matching Twitter's compact timeline format).
 *
 * Used in minimalist style where space is tight.
 */
export function formatRelativeTime(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = Date.now();
  const then = d.getTime();
  const diff = Math.max(0, now - then);
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return "now";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d`;
  const week = Math.floor(day / 7);
  if (week < 52) return `${week}w`;
  const yr = Math.floor(day / 365);
  return `${yr}y`;
}

/**
 * Clamp a number into [min, max]. Defensive against bad manual input.
 */
export function clamp(n: number, min: number, max: number): number {
  if (Number.isNaN(n)) return min;
  return Math.max(min, Math.min(max, n));
}
