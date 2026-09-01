/**
 * Shared fetch helpers for the acquisition layer (browser + Node).
 * Retries only transient failures. Never retries 404 / 401 / 403.
 */

export class FetchTimeoutError extends Error {
  constructor(message = "Request timed out") {
    super(message);
    this.name = "FetchTimeoutError";
  }
}

export function isAbortError(e: unknown): boolean {
  if (typeof DOMException !== "undefined" && e instanceof DOMException && e.name === "AbortError") {
    return true;
  }
  return e instanceof Error && (e.name === "AbortError" || e.name === "FetchTimeoutError");
}

export type JsonFetchOptions = {
  timeoutMs?: number;
  signal?: AbortSignal;
  maxBytes?: number;
  retries?: number;
  headers?: Record<string, string>;
};

const RETRYABLE = new Set([408, 425, 429, 500, 502, 503, 504]);

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
      return;
    }
    const id = setTimeout(resolve, ms);
    const onAbort = () => {
      clearTimeout(id);
      reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function jitter(attempt: number): number {
  const base = 250 * 2 ** attempt;
  return Math.min(2000, base + Math.floor(Math.random() * 400));
}

export async function fetchJson(
  url: string,
  options: JsonFetchOptions = {}
): Promise<{ ok: true; status: number; json: unknown } | { ok: false; status: number | null }> {
  const timeoutMs = options.timeoutMs ?? 8000;
  const maxBytes = options.maxBytes ?? 4 * 1024 * 1024;
  const retries = options.retries ?? 2;
  const parent = options.signal;

  for (let attempt = 0; attempt <= retries; attempt++) {
    if (parent?.aborted) throw parent.reason ?? new DOMException("Aborted", "AbortError");

    const controller = new AbortController();
    const onParentAbort = () => controller.abort(parent?.reason);
    parent?.addEventListener("abort", onParentAbort, { once: true });
    const timer = setTimeout(() => controller.abort(new FetchTimeoutError()), timeoutMs);

    try {
      const res = await fetch(url, {
        cache: "no-store",
        credentials: "omit",
        redirect: "follow",
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          ...options.headers,
        },
      });

      if (RETRYABLE.has(res.status) && attempt < retries) {
        await sleep(jitter(attempt), parent);
        continue;
      }

      if (!res.ok) {
        return { ok: false, status: res.status };
      }

      const json = await readJsonCapped(res, maxBytes);
      return { ok: true, status: res.status, json };
    } catch (e) {
      const aborted = e instanceof Error && (e.name === "AbortError" || e.name === "FetchTimeoutError");
      if (parent?.aborted) throw e;
      if (aborted && attempt < retries) {
        await sleep(jitter(attempt), parent);
        continue;
      }
      if (aborted) return { ok: false, status: null };
      if (attempt < retries) {
        await sleep(jitter(attempt), parent);
        continue;
      }
      return { ok: false, status: null };
    } finally {
      clearTimeout(timer);
      parent?.removeEventListener("abort", onParentAbort);
    }
  }

  return { ok: false, status: null };
}

async function readJsonCapped(res: Response, maxBytes: number): Promise<unknown> {
  const len = Number(res.headers.get("content-length") ?? 0);
  if (Number.isFinite(len) && len > maxBytes) {
    throw new Error("Response too large");
  }
  const text = await res.text();
  if (text.length > maxBytes) throw new Error("Response too large");
  if (!text || text.startsWith("<")) throw new Error("Non-JSON response");
  return JSON.parse(text);
}
