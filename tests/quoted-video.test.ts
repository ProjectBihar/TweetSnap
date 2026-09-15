import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeFxQuote } from "../src/lib/fetch/fxtwitter";
import type { FxStatus } from "../src/lib/fetch/fx-normalize";
import { selectRenderedVideos } from "../src/lib/editor-view";
import { editorState, post } from "./test-helpers";

const quoteVideo: FxStatus = {
  type: "status",
  id: "2099522280720322621",
  text: "Quoted post with video",
  created_timestamp: 1_789_400_093,
  author: { id: "quoted-author", screen_name: "natashaxtwts", name: "Natasha" },
  media: {
    videos: [{
      id: "2099522252358471680",
      type: "video",
      url: "https://video.twimg.com/amplify_video/example/720x1280/video.mp4",
      thumbnail_url: "https://pbs.twimg.com/amplify_video_thumb/example/poster.jpg",
      duration: 10.401,
      width: 720,
      height: 1280,
      formats: [
        {
          url: "https://video.twimg.com/amplify_video/example/720x1280/video.mp4",
          bitrate: 2_176_000,
          container: "mp4",
          codec: "h264",
        },
      ],
    }],
  },
};

test("FxTwitter quoted videos retain source, poster, variants and duration", () => {
  const quote = normalizeFxQuote(quoteVideo);
  assert.equal(quote?.media[0]?.type, "video");
  assert.equal(quote?.media[0]?.duration, 10.401);
  assert.match(quote?.media[0]?.posterUrl ?? "", /poster\.jpg/);
  assert.equal(quote?.media[0]?.videoVariants?.[0]?.height, 1280);
});

test("rendered-video selection descends through quotes and full threads", () => {
  const focal = post("focal", "Quoting a video");
  focal.quotedPost = normalizeFxQuote(quoteVideo);
  const threadVideo = post("thread-video", "Thread video");
  threadVideo.media = [{
    type: "video",
    url: "https://video.twimg.com/ext_tw_video/thread/640x360/video.mp4",
    duration: 95,
  }];
  focal.threadPosts = [threadVideo];
  focal.isThread = true;

  const state = editorState(focal);
  assert.equal(selectRenderedVideos(state).length, 1);
  assert.equal(selectRenderedVideos(state)[0]?.duration, 10.401);

  state.thread.mode = "full-thread";
  assert.deepEqual(selectRenderedVideos(state).map((media) => media.duration), [10.401, 95]);
});

test("nested quote media is preserved recursively", () => {
  const outer: FxStatus = {
    id: "outer",
    text: "outer quote",
    author: { id: "outer-author", screen_name: "outer", name: "Outer" },
    quote: quoteVideo,
  };
  assert.equal(normalizeFxQuote(outer)?.quotedPost?.media[0]?.type, "video");
});
