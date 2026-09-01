"use client";

/**
 * Off-canvas clone of the live preview card with fit-to-screen CSS
 * transforms stripped, so PNG/PDF measure the natural content box.
 */

/**
 * Normalize a clone's images for OFFSCREEN rendering BEFORE it is mounted.
 *
 * The mount host sits at left:-10000px. A cloned <img loading="lazy"> that
 * is far offscreen is deferred by the browser INDEFINITELY (lazy-load
 * threshold), so `img.complete` stays false forever. Waiting for such an
 * image without a cap hung PDF export forever (spinner stuck, no print
 * dialog). Whether the cloned image resolves instantly from the image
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

export function prepareUnscaledClone(cardEl: HTMLElement): HTMLElement {
  const naturalWidth = Math.max(1, Math.round(cardEl.offsetWidth));
  const clone = cardEl.cloneNode(true) as HTMLElement;
  // MUST happen before mounting: once a lazy clone is parked offscreen its
  // load may never start (see normalizeCloneImages above).
  normalizeCloneImages(clone);
  Object.assign(clone.style, {
    transform: "none",
    transformOrigin: "top left",
    position: "static",
    top: "auto",
    left: "auto",
    right: "auto",
    bottom: "auto",
    margin: "0",
    overflow: "visible",
    width: `${naturalWidth}px`,
    height: "auto",
    maxHeight: "none",
    maxWidth: "none",
    boxShadow: "none",
  });
  return clone;
}

/**
 * Wait for images + fonts. HARD-CAPPED at `capMs` (default 2.5s): an export
 * must never hang forever on a stalled resource — it proceeds with whatever
 * is loaded, exactly like the print-document wait in to-pdf.ts.
 */
export async function waitForExportMedia(
  root: ParentNode,
  doc?: Document | null,
  capMs = 2500,
): Promise<void> {
  const work = (async () => {
    const imgs = Array.from(root.querySelectorAll("img"));
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.addEventListener("load", () => resolve(), { once: true });
              img.addEventListener("error", () => resolve(), { once: true });
            })
      )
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
  await Promise.race([work, new Promise<void>((done) => setTimeout(done, capMs))]);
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

/** Copy @font-face rules from the app document so a print iframe can use the same faces. */
export function collectFontFaceCss(): string {
  const chunks: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSFontFaceRule) {
        // Absolutize url(...) references: the print iframe is an about:blank
        // document, so relative font URLs (e.g. "../media/x.woff2" from the
        // Next.js CSS bundle) would resolve against the wrong base and 404,
        // silently degrading PDF text to fallback fonts.
        const css = rule.cssText.replace(
          /url\((['"]?)([^'")]+)\1\)/g,
          (match, quote: string, url: string) =>
            /^(data:|https?:)/i.test(url)
              ? match
              : `url(${quote}${new URL(url, document.baseURI).href}${quote})`,
        );
        chunks.push(css);
      }
    }
  }
  return chunks.join("\n");
}
