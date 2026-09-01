"use client";

import type { EditorState } from "@/models/editor";
import { collectFontFaceCss, prepareUnscaledClone, measureCard } from "@/lib/rendering/clone-card";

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
  const canvasW = cardEl.offsetWidth;
  const canvasH = cardEl.offsetHeight;
  const title = pdfDocumentTitle(state);
  const fontCss = collectFontFaceCss();

  const clone = prepareUnscaledClone(cardEl);
  const m = measureCard(clone);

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
        size: ${pxToMm(m.width)}mm ${pxToMm(m.height)}mm;
        margin: 0;
      }
      html, body {
        margin: 0;
        padding: 0;
        background: ${m.backgroundColor || "#ffffff"};
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      body {
        width: ${m.width}px;
        height: ${m.height}px;
      }
      button { display: none !important; }
    </style>
  </head>
  <body></body>
</html>`);
          doc.close();
          doc.body.appendChild(clone);

          setTimeout(() => {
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
          }, 250);
        } catch (e) {
          iframe.remove();
          reject(e);
        }
      };

      iframe.onerror = () => {
        iframe.remove();
        reject(new Error("Print iframe failed to load"));
      };

      document.body.appendChild(iframe);
    } catch (e) {
      reject(e);
    }
  });
}
