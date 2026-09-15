"use client";

import type { EditorState } from "@/models/editor";
import { renderCardPng } from "@/lib/rendering/to-png";

function pdfDocumentTitle(state: EditorState): string {
  const handle = (state.content.username || state.post?.author.username || "tweet").replace(
    /[^a-zA-Z0-9_-]+/g,
    "-",
  );
  const id = (state.post?.id || String(Date.now())).replace(/[^a-zA-Z0-9_-]+/g, "-");
  return `tweetsnap-${handle}-${id}`.slice(0, 120);
}

/**
 * Create a real PDF file from the exact high-resolution card snapshot used by
 * PNG export. This avoids browser print-dialog and iframe inconsistencies and
 * works for single cards, threads, images, quotes and video poster frames.
 */
export async function exportPdf(cardEl: HTMLElement, state: EditorState): Promise<Blob> {
  const rendered = await renderCardPng(cardEl, state);
  const pngBytes = await (await fetch(rendered.dataUrl)).arrayBuffer();
  const bytes = await createPdfFromPng(
    pngBytes,
    rendered.width,
    rendered.height,
    pdfDocumentTitle(state),
  );
  return new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
}

/** Build one edge-to-edge PDF page from a rendered card snapshot. */
export async function createPdfFromPng(
  pngBytes: ArrayBuffer | Uint8Array,
  pixelWidth: number,
  pixelHeight: number,
  title = "TweetSnap export",
): Promise<Uint8Array> {
  const { PDFDocument } = await import("pdf-lib");
  const document = await PDFDocument.create();
  const image = await document.embedPng(pngBytes);
  const pointsPerPixel = 72 / 96;
  const pageWidth = pixelWidth * pointsPerPixel;
  const pageHeight = pixelHeight * pointsPerPixel;
  const page = document.addPage([pageWidth, pageHeight]);
  page.drawImage(image, { x: 0, y: 0, width: pageWidth, height: pageHeight });
  document.setTitle(title);
  document.setCreator("TweetSnap");
  document.setProducer("TweetSnap / pdf-lib");
  return document.save({ useObjectStreams: true });
}
