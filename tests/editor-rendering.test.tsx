import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MinimalistPostCard, MinimalistThreadStack } from "../src/components/preview/minimalist-post-card";
import { PostCard, ThreadStack } from "../src/components/preview/post-card";
import { resolveRenderPost, selectThreadPosts } from "../src/lib/editor-view";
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
