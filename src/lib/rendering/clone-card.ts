"use client";

/**
 * Off-canvas clone of the live preview card with fit-to-screen CSS
 * transforms stripped, so PNG/PDF capture the natural output canvas.
 */

/**
 * Normalize a clone's images for OFFSCREEN rendering BEFORE it is mounted.
 *
 * The mount host sits at left:-10000px. A cloned <img loading="lazy"> that
 * is far offscreen is deferred by the browser INDEFINITELY (lazy-load
 * threshold), so `img.complete` stays false forever. Waiting for such an
 * image without a cap hung export forever (spinner stuck). Whether the
 * cloned image resolves instantly from the image
 * cache or stays deferred is a race — it must never be one.
 *
 * eager + pinned absolute src (cache-warm) makes the load start
 * immediately and deterministically.
 */
export function normalizeCloneImages(clone: HTMLElement): void {
  clone.querySelectorAll("img").forEach((img) => {
    img.loading = "eager";
    img.decoding = "sync";
    img.removeAttribute("srcset");
    img.removeAttribute("sizes");
    const abs = img.currentSrc || img.getAttribute("src") || "";
    if (abs) img.setAttribute("src", abs);
  });
}

function waitForImage(img: HTMLImageElement, capMs = 2500): Promise<boolean> {
  if (img.complete) return Promise.resolve(img.naturalWidth > 0);
  return new Promise((resolve) => {
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };
    img.addEventListener("load", () => done(true), { once: true });
    img.addEventListener("error", () => done(false), { once: true });
    setTimeout(() => done(false), capMs);
  });
}

function drawableImageDataUrl(img: HTMLImageElement): string | undefined {
  if (!img.naturalWidth || !img.naturalHeight) return undefined;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext("2d")?.drawImage(img, 0, 0);
    return canvas.toDataURL("image/jpeg", 0.94);
  } catch {
    return undefined;
  }
}

async function representativeVideoFrame(video: HTMLVideoElement): Promise<string | undefined> {
  const waitForFrame = async () => {
    if (video.readyState >= 2) return;
    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      video.addEventListener("loadeddata", done, { once: true });
      video.addEventListener("error", done, { once: true });
      setTimeout(done, 3000);
    });
  };

  await waitForFrame();
  if (!video.videoWidth || !video.videoHeight) return undefined;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    return canvas.toDataURL("image/jpeg", 0.92);
  } catch {
    return undefined;
  }
}

/**
 * Replace cloned videos with their real X poster image before bitmap/print
 * export. If the provider omitted a poster, capture the corresponding live
 * video's current decoded frame. The replacement keeps the exact CSS box.
 */
export async function replaceCloneVideosWithPosters(
  clone: HTMLElement,
  liveRoot?: ParentNode,
): Promise<void> {
  const cloneVideos = Array.from(clone.querySelectorAll("video"));
  const liveVideos = liveRoot ? Array.from(liveRoot.querySelectorAll("video")) : [];

  await Promise.all(cloneVideos.map(async (video, index) => {
    const rect = video.getBoundingClientRect();
    const posterUrl = video.dataset.mediaPoster || video.poster;
    let source: string | undefined;

    if (posterUrl) {
      const poster = new Image();
      poster.crossOrigin = "anonymous";
      poster.referrerPolicy = "no-referrer";
      poster.decoding = "sync";
      poster.src = posterUrl;
      if (await waitForImage(poster)) {
        source = drawableImageDataUrl(poster) ?? posterUrl;
      }
    }

    if (!source) {
      const liveVideo = liveVideos[index];
      if (liveVideo) source = await representativeVideoFrame(liveVideo);
    }

    if (source) {
      const img = document.createElement("img");
      img.src = source;
      img.alt = "video thumbnail";
      img.crossOrigin = "anonymous";
      img.referrerPolicy = "no-referrer";
      img.loading = "eager";
      img.decoding = "sync";
      img.style.cssText = video.style.cssText;
      img.style.display = "block";
      video.replaceWith(img);
      return;
    }

    const fallback = document.createElement("div");
    fallback.style.cssText = video.style.cssText;
    fallback.style.width = `${Math.max(1, rect.width)}px`;
    fallback.style.height = `${Math.max(1, rect.height)}px`;
    fallback.style.background = "linear-gradient(135deg, #E7E2D8, #F6F3EC)";
    fallback.style.color = "#536471";
    fallback.style.display = "flex";
    fallback.style.alignItems = "center";
    fallback.style.justifyContent = "center";
    fallback.style.font = "500 13px/1.4 system-ui, sans-serif";
    fallback.style.textAlign = "center";
    fallback.style.padding = "16px";
    fallback.style.boxSizing = "border-box";
    fallback.textContent = "Video preview unavailable";
    video.replaceWith(fallback);
  }));
}

export function prepareUnscaledClone(cardEl: HTMLElement): HTMLElement {
  const naturalWidth = Math.max(1, Math.round(cardEl.offsetWidth));
  const naturalHeight = Math.max(1, Math.round(cardEl.offsetHeight));
  const originalOverflow = getComputedStyle(cardEl).overflow;
  const clone = cardEl.cloneNode(true) as HTMLElement;
  // MUST happen before mounting: once a lazy clone is parked offscreen its
  // load may never start (see normalizeCloneImages above).
  normalizeCloneImages(clone);
  clone.querySelectorAll("video").forEach((video) => {
    video.dataset.mediaSrc ||= video.src || video.querySelector("source")?.src || "";
    video.dataset.mediaPoster ||= video.poster || "";
    video.removeAttribute("src");
    video.querySelectorAll("source").forEach((source) => source.removeAttribute("src"));
    video.preload = "none";
  });
  Object.assign(clone.style, {
    transform: "none",
    transformOrigin: "top left",
    position: "static",
    top: "auto",
    left: "auto",
    right: "auto",
    bottom: "auto",
    margin: "0",
    overflow: originalOverflow,
    width: `${naturalWidth}px`,
    height: `${naturalHeight}px`,
    maxHeight: "none",
    maxWidth: "none",
    boxShadow: "none",
  });
  return clone;
}

/**
 * Wait for images + fonts. HARD-CAPPED at `capMs` (default 2.5s): an export
 * must never hang forever on a stalled resource — it proceeds with whatever
 * has loaded after the cap.
 */
export async function waitForExportMedia(
  root: ParentNode,
  doc?: Document | null,
  capMs = 2500,
): Promise<void> {
  const imgs = Array.from(root.querySelectorAll("img"));
  // Scale wait cap dynamically for multi-image threads (up to 6s).
  const effectiveCapMs = Math.min(6000, Math.max(capMs, 1500 + imgs.length * 400));
  const work = (async () => {
    await Promise.all(
      imgs.map(async (img) => {
        if (!img.complete) {
          await new Promise<void>((resolve) => {
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
          });
        }
        if (img.naturalWidth > 0 && typeof img.decode === "function") {
          try {
            await img.decode();
          } catch {
            /* ignore decode errors — export proceeds */
          }
        }
      })
    );
    if (doc?.fonts) {
      try {
        await doc.fonts.ready;
      } catch {
        /* ignore */
      }
    }
    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  })();
  await Promise.race([work, new Promise<void>((done) => setTimeout(done, effectiveCapMs))]);
}

export function measureCard(el: HTMLElement): { width: number; height: number; backgroundColor: string } {
  return {
    width: Math.max(1, Math.ceil(el.scrollWidth || el.offsetWidth)),
    height: Math.max(1, Math.ceil(el.scrollHeight || el.offsetHeight)),
    backgroundColor: getComputedStyle(el).backgroundColor || "#ffffff",
  };
}
export async function mountUnscaledCard(cardEl: HTMLElement): Promise<{
  host: HTMLElement;
  clone: HTMLElement;
  width: number;
  height: number;
  backgroundColor: string;
  cleanup: () => void;
}> {
  const naturalWidth = Math.max(1, Math.round(cardEl.offsetWidth));
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  Object.assign(host.style, {
    position: "fixed",
    left: "-10000px",
    top: "0",
    width: `${naturalWidth}px`,
    height: "auto",
    opacity: "1",
    pointerEvents: "none",
    zIndex: "-1",
    overflow: "visible",
  });

  const clone = prepareUnscaledClone(cardEl);
  host.appendChild(clone);
  document.body.appendChild(host);

  // Images are eager + pinned (normalizeCloneImages) and the wait is capped,
  // so this settles deterministically — it can no longer hang the export.
  await waitForExportMedia(clone, document);
  const { width, height, backgroundColor } = measureCard(clone);

  return {
    host,
    clone,
    width,
    height,
    backgroundColor,
    cleanup: () => host.remove(),
  };
}
