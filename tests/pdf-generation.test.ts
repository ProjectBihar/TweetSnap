import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument } from "pdf-lib";

import { createPdfFromPng } from "../src/lib/rendering/to-pdf";

// A valid 1 × 1 transparent PNG. The snapshot dimensions passed below model a
// full TweetSnap card and let this test verify that the PDF page matches it.
const ONE_PIXEL_PNG = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+XQ9WAAAAAElFTkSuQmCC",
    "base64",
  ),
);

test("PDF generation creates one edge-to-edge page at the card aspect ratio", async () => {
  const bytes = await createPdfFromPng(ONE_PIXEL_PNG, 720, 1280, "TweetSnap test");
  assert.equal(Buffer.from(bytes.subarray(0, 4)).toString("ascii"), "%PDF");

  const document = await PDFDocument.load(bytes);
  assert.equal(document.getPageCount(), 1);
  const page = document.getPage(0);
  assert.equal(page.getWidth(), 540);
  assert.equal(page.getHeight(), 960);
  assert.equal(document.getTitle(), "TweetSnap test");
});
