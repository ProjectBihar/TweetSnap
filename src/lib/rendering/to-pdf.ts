"use client";

import type { EditorState } from "@/models/editor";

/**
 * PDF export — uses the browser's native print pipeline via window.print().
 *
 * Strategy:
 * 1. Mount a hidden iframe with a print stylesheet that sets @page size to
 *    the chosen ratio, with margin: 0.
 * 2. Copy the PostCard DOM into the iframe body.
 * 3. Call iframe.contentWindow.print() — the browser shows its native "Save
 *    as PDF" dialog, and the resulting PDF is vector, with selectable text.
 *
 * This produces a vector PDF using the browser's own rendering engine —
 * matching what a server-side headless renderer would give, with zero server
 * involvement and zero cost.
 */

export async function exportPdf(cardEl: HTMLElement, _state: EditorState): Promise<void> {
  // CSS uses mm — we treat the ratio as pixels-at-96dpi, so convert: 1px = 0.264583mm
  const pxToMm = (px: number) => (px * 25.4) / 96;
  // Use the canvas wrapper's actual dimensions (which may have grown for
  // landscape ratios, or be fixed for portrait ratios).
  const canvasW = cardEl.offsetWidth;
  const canvasH = cardEl.offsetHeight;
  const wMm = pxToMm(canvasW);
  const hMm = pxToMm(canvasH);

  return new Promise<void>((resolve, reject) => {
    try {
      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      iframe.setAttribute("aria-hidden", "true");
      iframe.onload = () => {
        try {
          const doc = iframe.contentWindow?.document;
          if (!doc) {
            reject(new Error("Couldn't open print iframe"));
            return;
          }
          const cardClone = cardEl.cloneNode(true) as HTMLElement;
          cardClone.style.width = `${canvasW}px`;
          cardClone.style.height = `${canvasH}px`;
          cardClone.style.transform = "none";
          cardClone.style.boxShadow = "none";
          // Preserve the card's borderRadius (don't override to "0").
          // The card's borderRadius comes from appearance.curve (user-controlled).

          doc.open();
          doc.write(`
            <!doctype html>
            <html>
              <head>
                <meta charset="utf-8" />
                <title>TweetSnap Export</title>
                <style>
                  @page {
                    size: ${wMm}mm ${hMm}mm;
                    margin: 0;
                  }
                  html, body {
                    margin: 0;
                    padding: 0;
                    background: #ffffff;
                    -webkit-print-color-adjust: exact;
                    print-color-adjust: exact;
                  }
                  body {
                    width: ${canvasW}px;
                    height: ${canvasH}px;
                  }
                </style>
              </head>
              <body></body>
            </html>
          `);
          doc.close();
          doc.body.appendChild(cardClone);

          // Defer print slightly so layout settles.
          setTimeout(() => {
            try {
              iframe.contentWindow?.focus();
              iframe.contentWindow?.print();
              // Clean up after print dialog dismisses (best-effort).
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
