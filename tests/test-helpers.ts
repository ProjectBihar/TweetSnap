import { DEFAULT_EDITOR_STATE, type EditorState } from "../src/models/editor";
import type { PostModel } from "../src/models/post";

export function post(id: string, text: string, username = "alice"): PostModel {
  return {
    id,
    text,
    author: { id: `author-${username}`, name: username === "alice" ? "Alice" : username, username },
    metrics: { replies: 1, reposts: 2, likes: 3, views: 4 },
    createdAt: "2026-01-02T12:00:00.000Z",
    media: [],
    isThread: false,
    threadPosts: [],
  };
}
export function editorState(focal = post("2", "Original focal text")): EditorState {
  return {
    ...DEFAULT_EDITOR_STATE,
    post: focal,
    content: {
      ...DEFAULT_EDITOR_STATE.content,
      text: focal.text,
      displayName: focal.author.name,
      username: focal.author.username,
      verified: focal.author.verified ?? false,
      replies: focal.metrics.replies,
      reposts: focal.metrics.reposts,
      likes: focal.metrics.likes,
      views: focal.metrics.views,
      timeLabel: "5:30 PM",
      dateLabel: "Jan 2, 2026",
    },
    output: { ...DEFAULT_EDITOR_STATE.output },
    appearance: { ...DEFAULT_EDITOR_STATE.appearance },
    thread: { ...DEFAULT_EDITOR_STATE.thread },
  };
}
