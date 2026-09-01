"use client";

/**
 * Off-canvas clone of the live preview card with fit-to-screen CSS
 * transforms stripped, so PNG/PDF measure the natural content box.
 */

export function prepareUnscaledClone(cardEl: HTMLElement): HTMLElement {
  const naturalWidth = Math.max(1, Math.round(cardEl.offsetWidth));
  const clone = cardEl.cloneNode(true) as HTMLElement;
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

export async function waitForExportMedia(root: ParentNode, doc?: Document | null): Promise<void> {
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
