"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { StateStorage } from "zustand/middleware";
import type { EditorState, OutputRatioId, ExportFormat, QuotedPostDisplay } from "@/models/editor";
import { BrandingMode } from "@/models/editor";
import { DEFAULT_EDITOR_STATE } from "@/models/editor";
import type { PostModel } from "@/models/post";
import { formatTimeLabel, formatDateLabel, clamp } from "@/lib/sanitize";
import {
  CORNER_RADIUS_RANGE,
  TEXT_SIZE_RANGE,
  PADDING_RANGE,
} from "@/config/themes";

const serverStorage: StateStorage = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
};

/**
 * Zustand store for the editor.
 *
 * Holds the *full* editor state and exposes granular setters so any control
 * can update one field without re-rendering the rest. Persisted to localStorage
 * (theme + last-appearance prefs only — source URL & fetched post are NOT
 * persisted, to avoid stale cache across sessions).
 */

export type PostEditTarget =
  | { kind: "focal" }
  | { kind: "ancestor"; index: number }
  | { kind: "descendant"; index: number };

export type PostPatch = {
  text?: string;
  displayName?: string;
  username?: string;
  avatarUrl?: string;
  verified?: boolean;
  replies?: number | undefined;
  reposts?: number | undefined;
  likes?: number | undefined;
  views?: number | undefined;
  customDateLabel?: string;
  customTimeLabel?: string;
};

function applyPostPatch(post: PostModel, patch: PostPatch): PostModel {
  const nextAuthor = { ...post.author };
  if ("displayName" in patch) nextAuthor.name = patch.displayName ?? "";
  if ("username" in patch) nextAuthor.username = patch.username ?? "";
  if ("avatarUrl" in patch) nextAuthor.avatarUrl = patch.avatarUrl || undefined;
  if ("verified" in patch) {
    nextAuthor.verified = !!patch.verified;
    if (!patch.verified) nextAuthor.verifiedVariant = undefined;
  }

  const nextMetrics = { ...post.metrics };
  if ("replies" in patch) nextMetrics.replies = patch.replies;
  if ("reposts" in patch) nextMetrics.reposts = patch.reposts;
  if ("likes" in patch) nextMetrics.likes = patch.likes;
  if ("views" in patch) nextMetrics.views = patch.views;

  return {
    ...post,
    text: "text" in patch ? (patch.text ?? "") : post.text,
    author: nextAuthor,
    metrics: nextMetrics,
    customDateLabel: "customDateLabel" in patch ? patch.customDateLabel : post.customDateLabel,
    customTimeLabel: "customTimeLabel" in patch ? patch.customTimeLabel : post.customTimeLabel,
  };
}

function updatePostAtTarget(
  focal: PostModel,
  target: PostEditTarget,
  updater: (post: PostModel) => PostModel,
): PostModel {
  if (target.kind === "focal") {
    return updater(focal);
  }
  if (target.kind === "ancestor") {
    const chain = focal.parentChain ?? [];
    if (target.index < 0 || target.index >= chain.length) return focal;
    const nextChain = chain.map((item, idx) => (idx === target.index ? updater(item) : item));
    return {
      ...focal,
      parentChain: nextChain,
      parentPost: nextChain[nextChain.length - 1],
    };
  }
  const descendants = focal.threadPosts ?? [];
  if (target.index < 0 || target.index >= descendants.length) return focal;
  const nextDescendants = descendants.map((item, idx) =>
    idx === target.index ? updater(item) : item,
  );
  return {
    ...focal,
    threadPosts: nextDescendants,
  };
}

type Store = {
  state: EditorState;
  // Bulk setters
  setPost: (post: PostModel) => void;
  resetEditor: () => void;
  setSourceUrl: (url: string) => void;
  loadPostIntoEditor: (post: PostModel) => void;
  // Field setters — content
  setText: (text: string) => void;
  setDisplayName: (name: string) => void;
  setUsername: (username: string) => void;
  setAvatarUrl: (url: string) => void;
  setVerified: (v: boolean) => void;
  setMetric: (key: "replies" | "reposts" | "likes" | "views", value: number | undefined) => void;
  setTimeLabel: (s: string) => void;
  setDateLabel: (s: string) => void;
  // Field setters — output
  setRatio: (r: OutputRatioId) => void;
  setFormat: (f: ExportFormat) => void;
  // Field setters — appearance
  setTheme: (t: "light" | "dark") => void;
  setCurve: (n: number) => void;
  setBrandingMode: (m: BrandingMode) => void;
  setStylePreset: (s: "standard" | "minimalist") => void;
  setTextSize: (n: number) => void;
  setPadding: (n: number) => void;
  // Field setters — thread
  setThreadMode: (m: "this-post" | "full-thread") => void;
  setShowParentPost: (b: boolean) => void;
  setShowParentMedia: (b: boolean) => void;
  setShowQuotedPost: (b: boolean) => void;
  setQuotedPostDisplay: (m: QuotedPostDisplay) => void;
  // Granular thread & quoted-post editing
  updateThreadPost: (target: PostEditTarget, patch: PostPatch) => void;
  updateQuotedPost: (target: PostEditTarget, patch: PostPatch) => void;
  updatePostCard: (target: PostEditTarget, card: PostModel["card"] | undefined) => void;
  fetchStatus: "idle" | "loading" | "ok" | "error";
  setFetchStatus: (s: "idle" | "loading" | "ok" | "error") => void;
};

export const useEditorStore = create<Store>()(
  persist(
    (set) => ({
      state: { ...DEFAULT_EDITOR_STATE },
      fetchStatus: "idle",
      setFetchStatus: (fetchStatus) => set({ fetchStatus }),

      setPost: (post) =>
        set((s) => ({ state: { ...s.state, post } })),

      resetEditor: () =>
        set(() => ({ state: { ...DEFAULT_EDITOR_STATE } })),

      setSourceUrl: (url) =>
        set((s) => ({ state: { ...s.state, sourceUrl: url } })),

      /**
       * Replace the entire editor state from a freshly fetched (or fixture) post.
       * Time/date labels are derived from createdAt so the user can edit them
       * later if they want a different formatting.
       *
       * THREAD MODE AUTO-SELECTION:
       *   - If post has threadPosts (descendants) → auto-enable "full-thread"
       *     so the user sees the full thread by default.
       *   - Else if post has parentChain (ancestors) but no descendants →
       *     stay in "this-post" mode but auto-enable showParentPost so the
       *     user sees the ancestor context (3 most recent ancestors above).
       *   - Else (no thread at all) → "this-post" mode, no parent shown.
       *
       * The user can always override via the Thread Controls panel.
       */
      loadPostIntoEditor: (post) =>
        set((s) => {
          const descendantCount = post.threadPosts?.length ?? 0;
          const ancestorCount = post.parentChain?.length ?? 0;
          // Auto-enable full-thread mode when there are descendants (forward
          // thread continuation). When only ancestors exist, stay in
          // this-post mode with parent context shown until the user clicks Full thread.
          const autoMode = descendantCount > 0 ? "full-thread" : "this-post";
          const autoShowParent = ancestorCount > 0;

          return {
            state: {
              ...s.state,
              post,
              sourceUrl: s.state.sourceUrl,
              content: {
                ...s.state.content,
                text: post.text,
                displayName: post.author.name,
                username: post.author.username,
                avatarUrl: post.author.avatarUrl,
                verified: post.author.verified ?? false,
                replies: post.metrics.replies,
                reposts: post.metrics.reposts,
                likes: post.metrics.likes,
                views: post.metrics.views,
                timeLabel: formatTimeLabel(post.createdAt),
                dateLabel: formatDateLabel(post.createdAt),
              },
              thread: {
                ...s.state.thread,
                mode: autoMode,
                showParentPost: autoShowParent,
                showQuotedPost: !!post.quotedPost || s.state.thread.showQuotedPost,
              },
            },
          };
        }),

      setText: (text) =>
        set((s) => ({ state: { ...s.state, content: { ...s.state.content, text } } })),
      setDisplayName: (displayName) =>
        set((s) => ({ state: { ...s.state, content: { ...s.state.content, displayName } } })),
      setUsername: (username) =>
        set((s) => ({ state: { ...s.state, content: { ...s.state.content, username } } })),
      setAvatarUrl: (avatarUrl) =>
        set((s) => ({
          state: { ...s.state, content: { ...s.state.content, avatarUrl: avatarUrl || undefined } },
        })),
      setVerified: (verified) =>
        set((s) => ({ state: { ...s.state, content: { ...s.state.content, verified } } })),
      setMetric: (key, value) =>
        set((s) => ({
          state: {
            ...s.state,
            content: { ...s.state.content, [key]: value },
          },
        })),
      setTimeLabel: (timeLabel) =>
        set((s) => ({ state: { ...s.state, content: { ...s.state.content, timeLabel } } })),
      setDateLabel: (dateLabel) =>
        set((s) => ({ state: { ...s.state, content: { ...s.state.content, dateLabel } } })),

      setRatio: (ratio) =>
        set((s) => ({ state: { ...s.state, output: { ...s.state.output, ratio } } })),
      setFormat: (format) =>
        set((s) => ({ state: { ...s.state, output: { ...s.state.output, format } } })),

      setTheme: (theme) =>
        set((s) => ({ state: { ...s.state, appearance: { ...s.state.appearance, theme } } })),
      setCurve: (n) =>
        set((s) => ({
          state: {
            ...s.state,
            appearance: { ...s.state.appearance, curve: clamp(n, CORNER_RADIUS_RANGE.min, CORNER_RADIUS_RANGE.max) },
          },
        })),
      setBrandingMode: (brandingMode) =>
        set((s) => ({ state: { ...s.state, appearance: { ...s.state.appearance, brandingMode } } })),
      setStylePreset: (style) =>
        set((s) => ({ state: { ...s.state, appearance: { ...s.state.appearance, style } } })),
      setTextSize: (n) =>
        set((s) => ({
          state: {
            ...s.state,
            appearance: { ...s.state.appearance, textSize: clamp(n, TEXT_SIZE_RANGE.min, TEXT_SIZE_RANGE.max) },
          },
        })),
      setPadding: (n) =>
        set((s) => ({
          state: {
            ...s.state,
            appearance: { ...s.state.appearance, padding: clamp(n, PADDING_RANGE.min, PADDING_RANGE.max) },
          },
        })),

      setThreadMode: (mode) =>
        set((s) => ({ state: { ...s.state, thread: { ...s.state.thread, mode } } })),
      setShowParentPost: (showParentPost) =>
        set((s) => ({ state: { ...s.state, thread: { ...s.state.thread, showParentPost } } })),
      setShowParentMedia: (showParentMedia) =>
        set((s) => ({ state: { ...s.state, thread: { ...s.state.thread, showParentMedia } } })),
      setShowQuotedPost: (showQuotedPost) =>
        set((s) => ({ state: { ...s.state, thread: { ...s.state.thread, showQuotedPost } } })),
      setQuotedPostDisplay: (quotedPostDisplay) =>
        set((s) => ({ state: { ...s.state, thread: { ...s.state.thread, quotedPostDisplay } } })),

      updateThreadPost: (target, patch) =>
        set((s) => {
          if (target.kind === "focal") {
            const nextContent = { ...s.state.content };
            if ("text" in patch) nextContent.text = patch.text ?? "";
            if ("displayName" in patch) nextContent.displayName = patch.displayName ?? "";
            if ("username" in patch) nextContent.username = patch.username ?? "";
            if ("avatarUrl" in patch) nextContent.avatarUrl = patch.avatarUrl || undefined;
            if ("verified" in patch) nextContent.verified = !!patch.verified;
            if ("replies" in patch) nextContent.replies = patch.replies;
            if ("reposts" in patch) nextContent.reposts = patch.reposts;
            if ("likes" in patch) nextContent.likes = patch.likes;
            if ("views" in patch) nextContent.views = patch.views;
            const nextPost = s.state.post ? applyPostPatch(s.state.post, patch) : null;
            return {
              state: {
                ...s.state,
                post: nextPost,
                content: nextContent,
              },
            };
          }
          if (!s.state.post) return s;
          return {
            state: {
              ...s.state,
              post: updatePostAtTarget(s.state.post, target, (item) => applyPostPatch(item, patch)),
            },
          };
        }),

      updateQuotedPost: (target, patch) =>
        set((s) => {
          if (!s.state.post) return s;
          return {
            state: {
              ...s.state,
              post: updatePostAtTarget(s.state.post, target, (item) => {
                if (!item.quotedPost) return item;
                return {
                  ...item,
                  quotedPost: applyPostPatch(item.quotedPost, patch),
                };
              }),
            },
          };
        }),

      updatePostCard: (target, card) =>
        set((s) => {
          if (!s.state.post) return s;
          return {
            state: {
              ...s.state,
              post: updatePostAtTarget(s.state.post, target, (item) => ({
                ...item,
                card,
              })),
            },
          };
        }),
    }),
    {
      name: "tweetsnap-editor",
      storage: createJSONStorage(() =>
        typeof window === "undefined" ? serverStorage : window.localStorage,
      ),
      // Only persist appearance prefs — never persist fetched post / source URL.
      partialize: (s) => ({
        state: {
          ...DEFAULT_EDITOR_STATE,
          appearance: s.state.appearance,
          output: s.state.output,
          thread: s.state.thread,
        },
      }),
      // Migrate legacy `logoStyle: "classic" | "current"` → `brandingMode`.
      // Existing X-logo users (logoStyle: "current") → BrandingMode.X_LOGO.
      // Existing classic-bird users (logoStyle: "classic") → BrandingMode.TWITTER_BIRD.
      // State versions before this change don't have a `version` field, so we
      // treat any state with `logoStyle` as v0 and migrate it to v1.
      version: 1,
      migrate: (persisted: any, version: number) => {
        if (version < 1 && persisted?.state?.appearance) {
          const app = persisted.state.appearance;
          if ("logoStyle" in app && !("brandingMode" in app)) {
            app.brandingMode =
              app.logoStyle === "classic"
                ? BrandingMode.TWITTER_BIRD
                : BrandingMode.X_LOGO;
            delete app.logoStyle;
          }
        }
        if (persisted?.state?.thread && !persisted.state.thread.quotedPostDisplay) {
          persisted.state.thread.quotedPostDisplay = "full";
        }
        return persisted;
      },
      // Skip hydration during SSR to avoid mismatch.
      skipHydration: true,
    }
  )
);
