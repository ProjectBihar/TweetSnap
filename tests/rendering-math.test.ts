import assert from "node:assert/strict";
import { test } from "node:test";
import { computeBestFit, estimateContentHeight, shrinkToFit } from "../src/lib/rendering/best-fit";
import { chooseRecorderMime, pdfPageSize, pngPixelRatio, recordingTimeline } from "../src/lib/rendering/export-math";
import { getRatioComposition } from "../src/config/ratios";
import { editorState } from "./test-helpers";

test("Best Fit treats padding as a percentage and accounts for text wrapping", () => {
  const state = editorState();
  const shortHeight = estimateContentHeight(state, 550);
  assert.ok(shortHeight < 220, `default short card was unexpectedly ${shortHeight}px tall`);

  state.content.text = "Long-form post ".repeat(120);
  const longHeight = estimateContentHeight(state, 550);
  assert.ok(longHeight > shortHeight * 3);
  assert.ok(estimateContentHeight(state, 720) < longHeight);

  state.appearance.padding = 180;
  assert.ok(estimateContentHeight(state, 550) > longHeight);
});

test("Best Fit uses the available preview size", () => {
  const state = editorState();
  state.content.text = "A moderately long post. ".repeat(18);
  const small = computeBestFit(state, 390, 500);
  const large = computeBestFit(state, 1600, 1200);
  assert.ok(Number.isFinite(small.score));
  assert.ok(large.score > small.score);
});

test("shrinkToFit leaves auto-height ratios unchanged", () => {
  const state = editorState();
  state.appearance.textSize = 30;
  state.appearance.padding = 150;
  assert.deepEqual(shrinkToFit(state, "standard"), { textSize: 30, padding: 150 });
});

test("PNG calculation caps large and Apple canvases", () => {
  assert.equal(pngPixelRatio({ width: 550, height: 400 }), 3);
  assert.equal(pngPixelRatio({ width: 550, height: 2_000 }, { threadCount: 4 }), 5);
  // 5000px tall exceeds Apple's 4096px max canvas dimension, so DPR scales below 1 cleanly.
  assert.equal(pngPixelRatio({ width: 720, height: 5_000 }, { threadCount: 12, isApple: true }), 0.81);
  assert.equal(pngPixelRatio({ width: 720, height: 20_000 }, { threadCount: 20, isApple: false }), 0.81);
});

test("PDF and video exporter calculations are deterministic", () => {
  const pdf = pdfPageSize({ width: 960, height: 480 });
  assert.equal(pdf.width, 254);
  assert.equal(pdf.height, 127);

  const choice = chooseRecorderMime(
    ["video/mp4;codecs=avc1", "video/webm;codecs=vp9"],
    (mime) => mime.startsWith("video/webm"),
  );
  assert.deepEqual(choice, { mimeType: "video/webm;codecs=vp9", ext: "webm" });

  assert.deepEqual(recordingTimeline([10_401], { introMs: 450, outroMs: 300 }), {
    introMs: 450,
    mediaMs: 10_401,
    outroMs: 300,
    totalMs: 11_151,
  });
  assert.equal(recordingTimeline([205_000]).totalMs, 205_750);
});

test("portrait ratios use distinct intentional card compositions", () => {
  assert.deepEqual(getRatioComposition("9-16"), {
    canvasWidth: 720,
    canvasHeight: 1280,
    contentWidth: 600,
    paddingX: 60,
    paddingY: 88,
  });
  assert.equal(getRatioComposition("1-1").contentWidth, 648);
  assert.equal(getRatioComposition("4-5").contentWidth, 628);
  assert.ok(getRatioComposition("9-16").paddingY > getRatioComposition("4-5").paddingY);
});
