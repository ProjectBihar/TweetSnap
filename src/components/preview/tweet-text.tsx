"use client";

import { memo, type ReactNode } from "react";

/**
 * Parse tweet text into renderable segments (text + link tokens).
 *
 * Recognizes: @mentions, #hashtags, $cashtags, and bare URLs.
 * Returns segments suitable for rendering as React nodes — never HTML strings.
 *
 * The renderer applies color #1D9BF0 (Twitter blue) to mentions/hashtags/URLs
 * per the reference. Mentions and hashtags are bold by default.
 */
export type TextSegment =
  | { kind: "text"; value: string }
  | { kind: "mention"; value: string; url: string }
  | { kind: "hashtag"; value: string; url: string }
  | { kind: "cashtag"; value: string; url: string }
  | { kind: "url"; value: string; url: string; display: string };

// Compiled-once regexes. URL must be matched first (longest prefix).
const URL_RE = /(https?:\/\/[^\s<]+)/gi;
const MENTION_RE = /(^|\s)(@[A-Za-z0-9_]{1,15})/g;
const HASHTAG_RE = /(^|\s)(#[\p{L}\p{M}\p{N}_]+)/gu;
const CASHTAG_RE = /(^|\s)(\$[A-Za-z]{1,8})/g;

/** Trim trailing punctuation from URLs while keeping balanced parentheses (e.g. Wikipedia). */
function trimUrlTail(raw: string): string {
  let url = raw;
  while (url.length > 0) {
    const last = url[url.length - 1];
    if (/[.,!?;:'"\]}>]/.test(last)) {
      url = url.slice(0, -1);
      continue;
    }
    if (last === ")") {
      const opens = (url.match(/\(/g) ?? []).length;
      const closes = (url.match(/\)/g) ?? []).length;
      if (closes > opens) {
        url = url.slice(0, -1);
        continue;
      }
    }
    break;
  }
  return url;
}

type Match = {
  start: number;
  end: number;
  kind: TextSegment["kind"];
  value: string;
  url?: string;
  display?: string;
  /** Leading whitespace prefix (kept as text). */
  prefix: string;
};

function findAll(text: string, re: RegExp, kind: TextSegment["kind"]): Match[] {
  const out: Match[] = [];
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const fullMatch = m[0];
    const hasPrefixGroup = m.length > 2;
    const leadingSpace = hasPrefixGroup ? (m[1] || "") : ""; // (^|\s) group
    const rawBody = hasPrefixGroup ? m[2] : (m[1] || fullMatch);
    const body = kind === "url" ? trimUrlTail(rawBody) : rawBody;
    if (!body) continue;
    const matchStart = m.index + leadingSpace.length;
    const matchEnd = matchStart + body.length;
    let url: string | undefined;
    let display: string | undefined;
    if (kind === "mention") url = `https://x.com/${body.slice(1)}`;
    else if (kind === "hashtag") url = `https://x.com/hashtag/${body.slice(1)}`;
    else if (kind === "cashtag") url = `https://x.com/search?q=%24${body.slice(1)}`;
    else if (kind === "url") {
      url = body;
      // Strip the protocol and trailing path for display brevity, like Twitter does.
      display = body
        .replace(/^https?:\/\//, "")
        .replace(/^www\./, "")
        .replace(/\/$/, "");
    }
    out.push({
      start: matchStart,
      end: matchEnd,
      kind,
      value: body,
      url,
      display,
      prefix: leadingSpace,
    });
    if (m.index === re.lastIndex) re.lastIndex++; // avoid zero-length loop
  }
  return out;
}

export function parseTweetSegments(text: string): TextSegment[] {
  if (!text) return [];

  // Find all matches across all four patterns.
  const all: Match[] = [
    ...findAll(text, URL_RE, "url"),
    ...findAll(text, MENTION_RE, "mention"),
    ...findAll(text, HASHTAG_RE, "hashtag"),
    ...findAll(text, CASHTAG_RE, "cashtag"),
  ];

  // Sort by start index; on overlap (e.g. URL ending in @), earliest wins.
  all.sort((a, b) => a.start - b.start);

  // Walk through, emitting text + token segments. Drop overlaps.
  const segments: TextSegment[] = [];
  let cursor = 0;
  for (const m of all) {
    if (m.start < cursor) continue; // overlap; skip
    // Emit any preceding text (including the leading space prefix).
    if (m.start > cursor) {
      segments.push({ kind: "text", value: text.slice(cursor, m.start) });
    }
    // Leading whitespace from the (^|\s) group was already emitted as text
    // via the slice above (since m.start includes the prefix length only when
    // prefix was non-empty; otherwise start === start of body). Actually, we
    // need to be careful: m.start is the start of the body (post-prefix).
    // So `text.slice(cursor, m.start)` includes the prefix already. Good.
    if (m.kind === "url") {
      segments.push({
        kind: "url",
        value: m.url!,
        url: m.url!,
        display: m.display!,
      });
    } else {
      segments.push({
        kind: m.kind,
        value: m.value,
        url: m.url!,
      } as TextSegment);
    }
    cursor = m.end;
  }
  if (cursor < text.length) {
    segments.push({ kind: "text", value: text.slice(cursor) });
  }
  return segments;
}

/**
 * Render tweet text with proper link coloring, paragraph/line-break handling,
 * and zero truncation.
 *
 * - \n\n → paragraph break (renders as a margin between blocks)
 * - \n   → line break (<br/>)
 * - URLs / mentions / hashtags / cashtags → colored span (no actual <a> —
 *   we want the export to be screenshot-safe, color is the affordance)
 *
 * The renderer NEVER truncates: it renders the complete text. There is no
 * max-height, no overflow:hidden, no line-clamp.
 */
type TweetTextProps = {
  text: string;
  /** Color applied to links/mentions/hashtags. Default Twitter blue. */
  accentColor: string;
  /** Base text color. */
  textColor: string;
  /** Font size in px. */
  fontSize: number;
  /** Line height (default 1.4). */
  lineHeight?: number;
  /** Paragraph spacing multiplier on fontSize (default 0.4). */
  paragraphSpacing?: number;
  /** Optional font weight (default 400). */
  fontWeight?: number;
  /** Optional className override. */
  className?: string;
};

function renderSegment(seg: TextSegment, accentColor: string): ReactNode {
  switch (seg.kind) {
    case "text":
      return seg.value;
    case "mention":
    case "hashtag":
    case "cashtag":
      return (
        <span style={{ color: accentColor, fontWeight: 400 }}>
          {seg.value}
        </span>
      );
    case "url":
      return (
        <span style={{ color: accentColor, fontWeight: 400 }}>
          {seg.display || seg.value}
        </span>
      );
    default:
      return null;
  }
}

function TweetTextBase({
  text,
  accentColor,
  textColor,
  fontSize,
  lineHeight = 1.4,
  paragraphSpacing = 0.4,
  fontWeight = 400,
  className,
}: TweetTextProps) {
  if (!text) return null;

  // Split on paragraph breaks (\n\n) first.
  const paragraphs = text.split(/\n{2,}/);

  return (
    <div
      className={className}
      style={{
        color: textColor,
        fontSize,
        fontWeight,
        lineHeight: typeof lineHeight === "number" && lineHeight > 3 ? `${lineHeight}px` : lineHeight,
        letterSpacing: "normal",
        whiteSpace: "pre-wrap",
        wordBreak: "break-word",
        overflowWrap: "anywhere",
      }}
    >
      {paragraphs.map((para, i) => {
        const segments = parseTweetSegments(para);
        return (
          <p
            key={i}
            style={{
              margin: 0,
              // Tight paragraph spacing — match Twitter's actual density.
              marginBottom: i < paragraphs.length - 1 ? `${fontSize * paragraphSpacing}px` : 0,
              whiteSpace: "pre-wrap",
            }}
          >
            {segments.length === 0 && para === ""
              ? "\u00A0"
              : segments.map((seg, j) => (
                  <span key={j}>{renderSegment(seg, accentColor)}</span>
                ))}
          </p>
        );
      })}
    </div>
  );
}

export const TweetText = memo(TweetTextBase);
