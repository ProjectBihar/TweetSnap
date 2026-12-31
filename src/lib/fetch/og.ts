/**
 * Lightweight, SSRF-safe OpenGraph / Twitter Card metadata extractor.
 *
 * Used strictly as a fallback when a tweet contains an external URL and the
 * upstream tweet provider (FxTwitter / Syndication) omitted a `card` object.
 * Extracts only text metadata (`title`, `description`, `siteName`) — never
 * proxies remote images, keeping the app zero-cost and bandwidth-safe.
 */

const OG_TIMEOUT_MS = 3000;
const OG_MAX_BYTES = 128 * 1024; // Only read the start of the HTML (<head>)

export type OgCardMetadata = {
  url: string;
  title: string;
  description?: string;
  siteName?: string;
  layout: "summary";
};

function isTwitterHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === "x.com" ||
    h.endsWith(".x.com") ||
    h === "twitter.com" ||
    h.endsWith(".twitter.com") ||
    h === "t.co" ||
    h.endsWith(".twimg.com") ||
    h === "fxtwitter.com" ||
    h === "vxtwitter.com" ||
    h === "fixupx.com" ||
    h === "fixvx.com"
  );
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!h || h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local")) {
    return true;
  }
  // IPv4 literal checks
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }
  // IPv6 loopback / unique-local / link-local
  if (h.includes(":")) {
    if (h === "::" || h === "::1" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80")) {
      return true;
    }
  }
  return false;
}

export function extractFirstExternalUrl(text: string): string | null {
  if (!text) return null;
  const matches = text.match(/https?:\/\/[^\s<>"]+/gi) ?? [];
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,!?;:'"\])}>]+$/g, "");
    try {
      const u = new URL(cleaned);
      if (u.protocol !== "https:") continue;
      if (isTwitterHost(u.hostname)) continue;
      if (isPrivateOrBlockedHost(u.hostname)) continue;
      return u.toString();
    } catch {
      continue;
    }
  }
  return null;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/\s+/g, " ")
    .trim();
}

function findMetaContent(headHtml: string, keys: string[]): string | undefined {
  const keySet = new Set(keys.map((k) => k.toLowerCase()));
  const metaRe = /<meta\s+[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = metaRe.exec(headHtml)) !== null) {
    const tag = m[0];
    const nameMatch = /(?:property|name)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    const contentMatch = /content\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
    const key = (nameMatch?.[1] ?? nameMatch?.[2] ?? nameMatch?.[3] ?? "").toLowerCase();
    if (!keySet.has(key)) continue;
    const raw = contentMatch?.[1] ?? contentMatch?.[2] ?? contentMatch?.[3];
    if (raw) {
      const decoded = decodeHtmlEntities(raw);
      if (decoded) return decoded;
    }
  }
  return undefined;
}

export function parseOgHead(html: string, url: string): OgCardMetadata | null {
  const headEnd = html.search(/<\/head>/i);
  const head = headEnd >= 0 ? html.slice(0, headEnd) : html;

  let fallbackDomain = "";
  try {
    fallbackDomain = new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return null;
  }

  let title = findMetaContent(head, ["og:title", "twitter:title"]);
  if (!title) {
    const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(head);
    if (titleMatch?.[1]) {
      title = decodeHtmlEntities(titleMatch[1]);
    }
  }
  const description = findMetaContent(head, [
    "og:description",
    "twitter:description",
    "description",
  ]);
  const siteName =
    findMetaContent(head, ["og:site_name"]) || fallbackDomain || undefined;

  if (!title && !description) return null;
  return {
    url,
    title: (title || fallbackDomain).slice(0, 240),
    description: description?.slice(0, 320),
    siteName: fallbackDomain || siteName,
    layout: "summary",
  };
}

export async function fetchOgCard(
  url: string,
  signal?: AbortSignal
): Promise<OgCardMetadata | null> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || isTwitterHost(parsed.hostname) || isPrivateOrBlockedHost(parsed.hostname)) {
    return null;
  }

  const controller = new AbortController();
  const onParentAbort = () => controller.abort(signal?.reason);
  signal?.addEventListener("abort", onParentAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), OG_TIMEOUT_MS);

  try {
    const res = await fetch(parsed.toString(), {
      method: "GET",
      redirect: "follow",
      credentials: "omit",
      signal: controller.signal,
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "User-Agent": "Mozilla/5.0 (compatible; TweetSnapBot/1.0)",
      },
    });
    if (!res.ok) return null;
    // Re-check final redirected URL for SSRF safety
    const finalUrl = new URL(res.url || parsed.toString());
    if (finalUrl.protocol !== "https:" || isPrivateOrBlockedHost(finalUrl.hostname)) {
      return null;
    }
    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("text/html") && !contentType.toLowerCase().includes("xhtml")) {
      return null;
    }

    let html = "";
    if (res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder("utf-8", { fatal: false });
      let bytesRead = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytesRead += value.byteLength;
        html += decoder.decode(value, { stream: true });
        if (bytesRead >= OG_MAX_BYTES || /<\/head>/i.test(html)) {
          void reader.cancel().catch(() => {});
          break;
        }
      }
      html += decoder.decode();
    } else {
      html = (await res.text()).slice(0, OG_MAX_BYTES);
    }
    return parseOgHead(html, finalUrl.toString());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onParentAbort);
  }
}
