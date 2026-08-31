"use client";

import type { EditorState } from "@/models/editor";
import {
  collectFontFaceCss,
  measureCard,
  prepareUnscaledClone,
  waitForExportMedia,
} from "@/lib/rendering/clone-card";

/** Chrome/print engines struggle with extremely tall custom pages. */
const MAX_PAGE_MM = 2000;
const PRINT_FALLBACK_MS = 120_000;

const pxToMm = (px: number) => (px * 25.4) / 96;

function pdfDocumentTitle(state: EditorState): string {
  const handle = (state.content.username || state.post?.author.username || "tweet").replace(
    /[^a-zA-Z0-9_-]+/g,
    "-"
  );
  const id = (state.post?.id || String(Date.now())).replace(/[^a-zA-Z0-9_-]+/g, "-");
  return `tweetsnap-${handle}-${id}`.slice(0, 120);
}

function splitThreadPages(fullClone: HTMLElement, heightPx: number): HTMLElement[] {
  const items = Array.from(fullClone.querySelectorAll<HTMLElement>("[data-tweetsnap-thread-item]"));
  if (pxToMm(heightPx) <= MAX_PAGE_MM || items.length <= 1) {
    return [fullClone];
  }

  return items.map((_, i) => {
    const page = fullClone.cloneNode(true) as HTMLElement;
    Array.from(page.querySelectorAll("[data-tweetsnap-thread-item]")).forEach((el, j) => {
      if (j !== i) el.remove();
    });
    page.querySelectorAll("[data-tweetsnap-thread-connector]").forEach((el) => el.remove());
    const remaining = page.querySelector<HTMLElement>("[data-tweetsnap-thread-item]");
    if (remaining) remaining.style.paddingBottom = "0";
    return page;
  });
}

/**
 * Vector PDF via the browser print pipeline (no server renderer).
 * Prints an unscaled card clone in an off-screen iframe sized to the content.
 */
export async function exportPdf(cardEl: HTMLElement, state: EditorState): Promise<void> {
  const title = pdfDocumentTitle(state);
  const fontCss = collectFontFaceCss();
  const bgGuess = getComputedStyle(cardEl).backgroundColor || "#ffffff";

  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  Object.assign(iframe.style, {
    position: "fixed",
    left: "-10000px",
    top: "0",
    width: `${Math.max(cardEl.offsetWidth, 320)}px`,
    height: "800px",
    border: "0",
    opacity: "1",
    pointerEvents: "none",
  });
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  const doc = iframe.contentDocument;
  if (!win || !doc) {
    iframe.remove();
    throw new Error("Couldn't open print iframe");
  }

  doc.open();
  doc.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${title}</title>
    <style>
      ${fontCss}
      * {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      html, body {
        margin: 0;
        padding: 0;
        background: ${bgGuess};
      }
      button { display: none !important; }
      .print-page {
        page-break-after: always;
        break-after: page;
      }
      .print-page:last-child {
        page-break-after: auto;
        break-after: auto;
      }
    </style>
  </head>
  <body></body>
</html>`);
  doc.close();

  try {
    const clone = prepareUnscaledClone(cardEl);
    doc.body.appendChild(clone);
    await waitForExportMedia(doc.body, doc);

    const firstMeasure = measureCard(clone);
    const pages = splitThreadPages(clone, firstMeasure.height);

    doc.body.replaceChildren();
    for (const page of pages) {
      if (pages.length > 1) page.classList.add("print-page");
      doc.body.appendChild(page);
    }
    await waitForExportMedia(doc.body, doc);

    let pageW = 1;
    let pageH = 1;
    let bg = firstMeasure.backgroundColor;
    for (const page of Array.from(doc.body.children) as HTMLElement[]) {
      const m = measureCard(page);
      pageW = Math.max(pageW, m.width);
      pageH = Math.max(pageH, m.height);
      bg = m.backgroundColor || bg;
    }

    const wMm = pxToMm(pageW);
    const hMm = Math.min(MAX_PAGE_MM, pxToMm(pageH));

    const pageStyle = doc.createElement("style");
    pageStyle.textContent = `
      @page {
        size: ${wMm}mm ${hMm}mm;
        margin: 0;
      }
      html, body {
        background: ${bg};
        width: ${pageW}px;
      }
    `;
    doc.head.appendChild(pageStyle);

    iframe.style.width = `${pageW}px`;
    iframe.style.height = `${Math.min(pageH, 4000)}px`;

    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        win.removeEventListener("afterprint", finish);
        try {
          mql.removeEventListener("change", onPrintChange);
        } catch {
          /* older Safari */
        }
        iframe.remove();
        resolve();
      };
      const onPrintChange = (e: MediaQueryListEvent) => {
        if (!e.matches) finish();
      };
      const mql = win.matchMedia("print");
      win.addEventListener("afterprint", finish);
      try {
        mql.addEventListener("change", onPrintChange);
      } catch {
        /* ignore */
      }
      window.setTimeout(finish, PRINT_FALLBACK_MS);
      try {
        win.focus();
        win.print();
      } catch (e) {
        settled = true;
        iframe.remove();
        reject(e);
      }
    });
  } catch (e) {
    iframe.remove();
    throw e;
  }
}
