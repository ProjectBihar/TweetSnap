import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MinimalistPostCard, MinimalistThreadStack } from "../src/components/preview/minimalist-post-card";
import { PostCard, ThreadStack } from "../src/components/preview/post-card";
import { parseTweetSegments } from "../src/components/preview/tweet-text";
import { resolveRenderPost, selectThreadPosts, truncateQuotedText } from "../src/lib/editor-view";
import { useEditorStore } from "../src/store/editor-store";
import { editorState, post } from "./test-helpers";

test("manual focal edits override fetched content in Standard and Minimalist", () => {
  const state = editorState();
  state.content.text = "Edited by the user";
  state.content.displayName = "Edited name";
  state.content.username = "edited_handle";
  state.content.verified = false;

  const resolved = resolveRenderPost(state, state.post, true);
  assert.equal(resolved.text, "Edited by the user");
  assert.equal(resolved.verified, false);

  const standard = renderToStaticMarkup(<PostCard state={state} />);
  const minimalist = renderToStaticMarkup(<MinimalistPostCard state={state} />);
  for (const markup of [standard, minimalist]) {
    assert.match(markup, /Edited by the user/);
    assert.match(markup, /Edited name/);
    assert.doesNotMatch(markup, /Original focal text/);
  }
});

test("clearing a focal field does not restore the fetched value", () => {
  const state = editorState();
  state.content.text = "";
  state.content.displayName = "";
  const resolved = resolveRenderPost(state, state.post, true);
  assert.equal(resolved.text, "");
  assert.equal(resolved.displayName, "");
  assert.doesNotMatch(renderToStaticMarkup(<PostCard state={state} />), /Original focal text/);
});

test("full thread includes ancestors, edited focal post, and descendants", () => {
  const focal = post("2", "Original focal text");
  focal.parentChain = [post("1", "Ancestor text")];
  focal.threadPosts = [post("3", "Descendant text")];
  focal.isThread = true;
  const state = editorState(focal);
  state.thread.mode = "full-thread";
  state.content.text = "Edited focal text";

  assert.deepEqual(selectThreadPosts(state).map((item) => item.id), ["1", "2", "3"]);
  const standard = renderToStaticMarkup(<ThreadStack state={state} />);
  const minimalist = renderToStaticMarkup(<MinimalistThreadStack state={state} />);
  for (const markup of [standard, minimalist]) {
    assert.match(markup, /Ancestor text/);
    assert.match(markup, /Edited focal text/);
    assert.match(markup, /Descendant text/);
    assert.doesNotMatch(markup, /Original focal text/);
  }
  assert.equal((standard.match(/data-tweetsnap-thread-item/g) ?? []).length, 3);
});

test("fixed-ratio cards merge into the canvas while quoted cards remain nested", () => {
  const focal = post("2", "Outer post");
  focal.quotedPost = post("1", "Quoted post");
  const state = editorState(focal);

  const standard = renderToStaticMarkup(<PostCard state={state} integratedCanvas />);
  assert.match(standard, /^<div style="[^"]*border-radius:0[^"]*box-shadow:none;border:none/);
  assert.match(standard, /Quoted post/);
  assert.match(standard, /border:1px solid #CFD9DE/);

  const minimalist = renderToStaticMarkup(<MinimalistPostCard state={state} integratedCanvas />);
  assert.match(minimalist, /^<div style="[^"]*border-radius:0/);
  assert.match(minimalist, /Quoted post/);
  assert.match(minimalist, /border:1px solid #CFD9DE/);
});

test("parseTweetSegments does not duplicate URLs", () => {
  const segments = parseTweetSegments("Read https://www.theindiaforum.in/society/test now");
  assert.deepEqual(segments, [
    { kind: "text", value: "Read " },
    {
      kind: "url",
      value: "https://www.theindiaforum.in/society/test",
      url: "https://www.theindiaforum.in/society/test",
      display: "theindiaforum.in/society/test",
    },
    { kind: "text", value: " now" },
  ]);
});

test("link preview cover cards render across Standard, Minimalist, and Thread views", () => {
  const focal = post("2", "Raniganj coalfields");
  focal.card = {
    url: "https://www.theindiaforum.in/society/lights",
    title: "The Lights in Homes",
    siteName: "theindiaforum.in",
    imageUrl: "https://pbs.twimg.com/card_img/123/img?format=jpg&name=600x314",
  };
  focal.parentChain = [post("1", "Context")];
  focal.isThread = true;
  const state = editorState(focal);
  state.thread.mode = "full-thread";

  for (const markup of [
    renderToStaticMarkup(<PostCard state={state} />),
    renderToStaticMarkup(<MinimalistPostCard state={state} />),
    renderToStaticMarkup(<ThreadStack state={state} />),
  ]) {
    assert.match(markup, /data-tweetsnap-link-card/);
    assert.match(markup, /pbs\.twimg\.com\/card_img\/123\/img/);
    assert.match(markup, /The Lights in Homes/);
    assert.match(markup, /From theindiaforum\.in/);
  }
});

test("compact quoted post mode truncates long quoted text while keeping quoted media", () => {
  const longQuoteText =
    "In 1979, Communist secret police threw an English philosopher down a flight of stairs in Prague for giving a secret lecture. He responded by learning Czech and building an underground university behind the Iron Curtain.\n\nHis name was Sir Roger Scruton (1944 to 2020), one of the sharpest conservative thinkers of the modern era. Raised by a left-wing teacher in England, his awakening came in May 1968 in Paris.";
  const shortened = truncateQuotedText(longQuoteText);
  assert.ok(shortened.length <= 281);
  assert.ok(shortened.endsWith("…"));
  assert.doesNotMatch(shortened, /May 1968 in Paris/);
  assert.equal(truncateQuotedText("Short quote"), "Short quote");

  const quoted = post("1", longQuoteText);
  quoted.media = [{ type: "image", url: "https://pbs.twimg.com/media/quoted-photo.jpg" }];
  const focal = post("2", "My own recent account of Scruton's achievements.");
  focal.quotedPost = quoted;

  const fullState = editorState(focal);
  fullState.thread.quotedPostDisplay = "full";
  const fullMarkup = renderToStaticMarkup(<PostCard state={fullState} />);
  assert.match(fullMarkup, /data-tweetsnap-quoted-mode="full"/);
  assert.match(fullMarkup, /May 1968 in Paris/);
  assert.match(fullMarkup, /quoted-photo\.jpg/);

  const compactState = editorState(focal);
  compactState.thread.quotedPostDisplay = "compact";
  for (const markup of [
    renderToStaticMarkup(<PostCard state={compactState} />),
    renderToStaticMarkup(<MinimalistPostCard state={compactState} />),
  ]) {
    assert.match(markup, /data-tweetsnap-quoted-mode="compact"/);
    assert.match(markup, /In 1979, Communist secret police/);
    assert.doesNotMatch(markup, /May 1968 in Paris/);
    assert.match(markup, /quoted-photo\.jpg/);
  }
});

test("store supports editing thread tweets individually and editing quoted posts in full and compact modes", () => {
  const ancestor = post("1", "Original parent");
  const quoted = post("99", "Original quoted text");
  const focal = post("2", "Original focal");
  focal.quotedPost = quoted;
  focal.parentChain = [ancestor];
  focal.parentPost = ancestor;
  focal.threadPosts = [post("3", "Original descendant")];
  focal.isThread = true;

  const store = useEditorStore.getState();
  store.resetEditor();
  store.loadPostIntoEditor(focal);
  store.setThreadMode("full-thread");

  store.updateThreadPost(
    { kind: "ancestor", index: 0 },
    { text: "Edited parent", displayName: "Parent Author", customTimeLabel: "3h" },
  );
  store.updateThreadPost(
    { kind: "descendant", index: 0 },
    { text: "Edited descendant", username: "reply_user" },
  );
  store.updateQuotedPost(
    { kind: "focal" },
    {
      text: "Edited quoted text",
      displayName: "Quoted Author",
      username: "quoted_handle",
      customDateLabel: "Jan 1, 2027",
    },
  );

  const nextState = useEditorStore.getState().state;
  assert.equal(nextState.post?.parentPost?.text, "Edited parent");
  assert.equal(nextState.post?.threadPosts[0]?.author.username, "reply_user");
  assert.equal(nextState.post?.quotedPost?.text, "Edited quoted text");

  const fullMarkup = renderToStaticMarkup(<ThreadStack state={nextState} />);
  assert.match(fullMarkup, /Edited parent/);
  assert.match(fullMarkup, /Parent Author/);
  assert.match(fullMarkup, /3h/);
  assert.match(fullMarkup, /Edited descendant/);
  assert.match(fullMarkup, /@reply_user/);
  assert.match(fullMarkup, /Edited quoted text/);
  assert.match(fullMarkup, /Quoted Author/);
  assert.match(fullMarkup, /Jan 1, 2027/);

  useEditorStore.getState().setQuotedPostDisplay("compact");
  const compactMarkup = renderToStaticMarkup(<PostCard state={useEditorStore.getState().state} />);
  assert.match(compactMarkup, /data-tweetsnap-quoted-mode="compact"/);
  assert.match(compactMarkup, /Edited quoted text/);
  assert.match(compactMarkup, /Quoted Author/);
});

test("TweetText supports balanced-paren URLs and Unicode hashtags", () => {
  const segments = parseTweetSegments(
    "See https://en.wikipedia.org/wiki/Bihar_(disambiguation). #बिहार #History",
  );
  assert.ok(
    segments.some(
      (s) => s.kind === "url" && s.url === "https://en.wikipedia.org/wiki/Bihar_(disambiguation)",
    ),
  );
  assert.ok(segments.some((s) => s.kind === "hashtag" && s.value === "#बिहार"));
  assert.ok(segments.some((s) => s.kind === "hashtag" && s.value === "#History"));
});

test("summary link cards and polls render cleanly", () => {
  const focal = post("10", "Academic link and poll");
  focal.card = {
    url: "https://link.springer.com/book/123",
    title: "Art and Politics",
    siteName: "link.springer.com",
    imageUrl: "https://pbs.twimg.com/card_img/123/thumb?format=jpg&name=280x280_2",
    imageWidth: 153,
    imageHeight: 153,
    layout: "summary",
  };
  focal.poll = {
    choices: [
      { label: "Option A", count: 70, percent: 70 },
      { label: "Option B", count: 30, percent: 30 },
    ],
    totalVotes: 100,
    ended: true,
  };
  const state = editorState(focal);
  const markup = renderToStaticMarkup(<PostCard state={state} />);
  assert.match(markup, /data-tweetsnap-card-layout="summary"/);
  assert.match(markup, /Art and Politics/);
  assert.match(markup, /data-tweetsnap-poll/);
  assert.match(markup, /Option A/);
  assert.match(markup, /70%/);
  assert.match(markup, /100 votes/);
  assert.match(markup, /Final results/);
});
