import { NextRequest, NextResponse } from "next/server";

/**
 * Media Proxy — fetches video/image media from Twitter's CDN server-side,
 * stripping the Referer header that causes 403 errors.
 *
 * WHY THIS EXISTS:
 *   video.twimg.com returns 403 when the Referer header is from a non-Twitter
 *   domain (localhost, vercel.app, etc.). Browsers automatically send the
 *   Referer header, so direct <video src="https://video.twimg.com/..."> fails.
 *
 *   This proxy fetches the media server-side (where we control headers) and
 *   streams it to the client. The browser sees a same-origin URL and loads it
 *   without sending a Referer to Twitter's CDN.
 *
 * USAGE:
 *   <video src="/api/media-proxy?url=ENCODED_VIDEO_URL" />
 *
 * SUPPORTS:
 *   - Range requests (for video seeking)
 *   - Content-Type passthrough
 *   - Streaming (doesn't buffer entire file in memory)
 */

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ALLOWED_HOSTS = [
  "video.twimg.com",
  "pbs.twimg.com",
  "ton.twimg.com",
];

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url");
  if (!url) {
    return NextResponse.json({ error: "Missing url parameter" }, { status: 400 });
  }

  // Validate the URL is from Twitter's CDN
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    return NextResponse.json({ error: "Invalid URL" }, { status: 400 });
  }

  if (!ALLOWED_HOSTS.includes(parsedUrl.hostname)) {
    return NextResponse.json({ error: "Host not allowed" }, { status: 403 });
  }

  // Forward Range header for video seeking
  const headers: Record<string, string> = {
    "User-Agent": "Mozilla/5.0 (compatible; TweetSnap/1.0)",
  };

  // Don't send Referer — this is what causes 403 from Twitter's CDN
  // Copy Range header for video seeking support
  const range = req.headers.get("range");
  if (range) {
    headers["Range"] = range;
  }

  try {
    const upstream = await fetch(parsedUrl.toString(), { headers });

    if (!upstream.ok && upstream.status !== 206) {
      return NextResponse.json(
        { error: `Upstream returned ${upstream.status}` },
        { status: upstream.status }
      );
    }

    // Build response headers — pass through Content-Type, Content-Length, Content-Range
    const responseHeaders: Record<string, string> = {};

    const contentType = upstream.headers.get("content-type");
    if (contentType) responseHeaders["content-type"] = contentType;

    const contentLength = upstream.headers.get("content-length");
    if (contentLength) responseHeaders["content-length"] = contentLength;

    const contentRange = upstream.headers.get("content-range");
    if (contentRange) responseHeaders["content-range"] = contentRange;

    responseHeaders["accept-ranges"] = "bytes";
    responseHeaders["cache-control"] = "public, max-age=86400";

    // Stream the response body
    const status = upstream.status === 206 ? 206 : 200;
    return new NextResponse(upstream.body, {
      status,
      headers: responseHeaders,
    });
  } catch (e) {
    return NextResponse.json(
      { error: "Failed to fetch media" },
      { status: 502 }
    );
  }
}
