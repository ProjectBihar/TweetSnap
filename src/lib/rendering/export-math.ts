export const MAX_CANVAS_DIMENSION = 16_384;
export const APPLE_MAX_CANVAS_DIMENSION = 4_096;
export const APPLE_MAX_CANVAS_AREA = 16_777_216;

export type ExportDimensions = { width: number; height: number };

export function normalizeExportDimensions(width: number, height: number): ExportDimensions {
  return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
}

export function pngPixelRatio(
  dimensions: ExportDimensions,
  options: { threadCount?: number; isApple?: boolean } = {},
): number {
  const { width, height } = normalizeExportDimensions(dimensions.width, dimensions.height);
  const threadCount = Math.max(1, options.threadCount ?? 1);
  let ratio = threadCount > 1 ? (threadCount > 10 ? 3 : 5) : 3;
  // Allow fractional DPR (< 1) when very tall threads exceed browser canvas limits,
  // so 12+ tweet threads downscale cleanly instead of producing a blank PNG/PDF.
  const maxDim = options.isApple ? APPLE_MAX_CANVAS_DIMENSION : MAX_CANVAS_DIMENSION;
  const dimCap = maxDim / Math.max(width, height);
  ratio = Math.min(ratio, dimCap);
  if (options.isApple) {
    const areaCap = Math.sqrt(APPLE_MAX_CANVAS_AREA / (width * height));
    ratio = Math.min(ratio, areaCap);
  }
  if (ratio >= 1) return Math.floor(ratio);
  return Math.max(0.25, Math.floor(ratio * 100) / 100);
}

export function pxToMillimetres(px: number): number {
  return (px * 25.4) / 96;
}

export function pdfPageSize(dimensions: ExportDimensions): ExportDimensions {
  const normalized = normalizeExportDimensions(dimensions.width, dimensions.height);
  return { width: pxToMillimetres(normalized.width), height: pxToMillimetres(normalized.height) };
}

export type RecorderChoice = { mimeType: string; ext: "mp4" | "webm" };

export function chooseRecorderMime(
  candidates: readonly string[],
  isSupported: (mime: string) => boolean,
): RecorderChoice | null {
  const mimeType = candidates.find(isSupported);
  if (!mimeType) return null;
  return { mimeType, ext: mimeType.startsWith("video/mp4") ? "mp4" : "webm" };
}

export type RecordingTimeline = {
  introMs: number;
  mediaMs: number;
  outroMs: number;
  totalMs: number;
};

export function recordingTimeline(
  durationsMs: number[],
  options: { fallbackMs?: number; introMs?: number; outroMs?: number } = {},
): RecordingTimeline {
  const introMs = Math.max(0, options.introMs ?? 450);
  const outroMs = Math.max(0, options.outroMs ?? 300);
  const known = durationsMs.filter((value) => Number.isFinite(value) && value > 0);
  const mediaMs = known.length > 0 ? Math.max(...known) : (options.fallbackMs ?? 10_000);
  return { introMs, mediaMs, outroMs, totalMs: introMs + mediaMs + outroMs };
}
