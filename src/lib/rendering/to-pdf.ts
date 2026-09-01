"use client";

import type { EditorState } from "@/models/editor";
import { collectFontFaceCss, mountUnscaledCard, waitForExportMedia } from "@/lib/rendering/clone-card";

const pxToMm = (px: number) => (px * 25.4) / 96;

function pdfDocumentTitle(state: EditorState): string {
  const handle = (state.content.username || state.post?.author.username || "tweet").replace(
    /[^a-zA-Z0-9_-]+/g,
    "-",
  );
  const id = (state.post?.id || String(Date.now())).replace(/[^a-zA-Z0-9_-]+/g, "-");
  return `tweetsnap-${handle}-${id}`.slice(0, 120);
}

export async function exportPdf(cardEl: HTMLElement, state: EditorState): Promise<void> {
  const title = pdfDocumentTitle(state);
  const fontCss = collectFontFaceCss();

  // Mount an unscaled clone in the live document, wait for images + fonts,
  // then measure its real rendered size. Measuring a detached clone yields 0,
  // which used to produce a 0.26mm print page (broken PDF export).
  const { clone, width, height, backgroundColor, cleanup } = await mountUnscaledCard(cardEl);

  // Force-load every image eagerly and pin it to its already-resolved
  // absolute URL. The print iframe has a 0x0 viewport, so `loading="lazy"`
  // images would NEVER start loading there — which hung Chrome's print
  // preview forever (and blocked print() → stuck export spinner).
  // srcset/sizes are stripped so the 0px viewport can't re-select a
  // different (uncached) candidate.
  clone.querySelectorAll("img").forEach((img) => {
    img.loading = "eager";
    img.decoding = "sync";
    img.removeAttribute("srcset");
    img.removeAttribute("sizes");
    const abs = img.currentSrc || img.getAttribute("src") || "";
    if (abs) img.setAttribute("src", abs);
  });
  // Print videos as their poster frame — a pending <video> in the print
  // document can hang the preview the same way.
  clone.querySelectorAll("video").forEach((v) => {
    if (v.poster) v.removeAttribute("src");
  });

  // The live card's layout box is the export canvas (same source of truth as
  // the PNG export). Fixed-height ratios (9:16, 1:1, 4:5) render a canvas
  // taller than the auto-collapsed clone — use the live box height so portrait
  // PDFs keep their full ratio.
  const boxH = cardEl.offsetHeight;
  const pageW = width;
  const pageH = Math.max(boxH, height);
  if (boxH > height + 2) clone.style.height = `${pageH}px`;

  return new Promise<void>((resolve, reject) => {
    try {
      const iframe = document.createElement("iframe");
      iframe.setAttribute("aria-hidden", "true");
      Object.assign(iframe.style, {
        position: "fixed",
        right: "0",
        bottom: "0",
        width: "0",
        height: "0",
        border: "0",
        pointerEvents: "none",
      });

      iframe.onload = () => {
        try {
          const doc = iframe.contentDocument;
          if (!doc) {
            iframe.remove();
            cleanup();
            reject(new Error("Couldn't open print iframe"));
            return;
          }

          doc.open();
          doc.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${title}</title>
    <style>
      ${fontCss}
      @page {
        size: ${pxToMm(pageW)}mm ${pxToMm(pageH)}mm;
        margin: 0;
      }
      html, body {
        margin: 0;
        padding: 0;
        background: ${backgroundColor || "#ffffff"};
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      body {
        width: ${pageW}px;
        height: ${pageH}px;
      }
      button { display: none !important; }
    </style>
  </head>
  <body></body>
</html>`);
          doc.close();
          // Adopt the clone into the print document — images are already
          // loaded, so nothing re-fetches.
          doc.body.appendChild(clone);
          cleanup();

          // Wait for the iframe's images + fonts + two frames, then print.
          // CAP the wait at 2.5s: a stalled image re-fetch must never block
          // printing (an uncapped wait leaves the export spinner stuck).
          const printNow = () => {
            try {
              iframe.contentWindow?.focus();
              iframe.contentWindow?.print();
              setTimeout(() => {
                iframe.remove();
                resolve();
              }, 500);
            } catch (e) {
              iframe.remove();
              reject(e);
            }
          };
          const waitCap = new Promise<void>((done) => setTimeout(done, 2500));
          Promise.race([waitForExportMedia(doc.body, doc), waitCap]).then(printNow);
        } catch (e) {
          iframe.remove();
          cleanup();
          reject(e);
        }
      };

      iframe.onerror = () => {
        iframe.remove();
        cleanup();
        reject(new Error("Print iframe failed to load"));
      };

      document.body.appendChild(iframe);
    } catch (e) {
      cleanup();
      reject(e);
    }
  });
}
