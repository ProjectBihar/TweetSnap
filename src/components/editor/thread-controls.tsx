"use client";

import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useEditorStore } from "@/store/editor-store";
import { cn } from "@/lib/utils";

export function ThreadControls() {
  const thread = useEditorStore((s) => s.state.thread);
  const setThreadMode = useEditorStore((s) => s.setThreadMode);
  const setShowParentPost = useEditorStore((s) => s.setShowParentPost);
  const setShowParentMedia = useEditorStore((s) => s.setShowParentMedia);
  const setShowQuotedPost = useEditorStore((s) => s.setShowQuotedPost);
  const setQuotedPostDisplay = useEditorStore((s) => s.setQuotedPostDisplay);
  const post = useEditorStore((s) => s.state.post);

  // Thread detection: either provider-found descendants (threadPosts) OR
  // ancestor-chain walker found parents (parentChain). Either counts as
  // "this tweet is part of a thread".
  const descendantCount = post?.threadPosts?.length ?? 0;
  const ancestorCount = post?.parentChain?.length ?? 0;
  const hasThread = descendantCount > 0 || ancestorCount > 0;
  const hasParent = !!post?.inReplyToId;
  const hasQuote =
    !!post?.quotedPost ||
    (post?.parentChain ?? []).some((p) => !!p.quotedPost) ||
    (post?.threadPosts ?? []).some((p) => !!p.quotedPost);
  const quotedDisplay = thread.quotedPostDisplay ?? "full";

  // Total thread size for the "Full thread" button label.
  // = ancestors + focal (1) + descendants.
  const totalThreadCount = ancestorCount + 1 + descendantCount;

  // When in full-thread mode, the Reply Focus toggles are not applicable
  // (ancestors are already included in the full thread). Disable them with
  // a tooltip explaining why.
  const isFullThreadMode = thread.mode === "full-thread";
  const replyFocusDisabled = isFullThreadMode;

  return (
    <section className="space-y-2" aria-label="Thread & quote">
      <h2 className="text-sm font-semibold text-foreground">Thread &amp; quote</h2>

      {/* Thread detected section — only shows when thread posts OR ancestors are found */}
      {hasThread && (
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-foreground">
            Thread detected
            <span className="ml-1.5 text-muted-foreground font-normal">
              ({totalThreadCount} posts)
            </span>
          </Label>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setThreadMode("this-post")}
              aria-pressed={thread.mode === "this-post"}
              className={cn(
                "h-8 rounded-md text-xs font-medium border transition-colors",
                thread.mode === "this-post"
                  ? "bg-foreground text-background border-foreground"
                  : "bg-background text-foreground/70 border-border hover:bg-muted"
              )}
            >
              This tweet
            </button>
            <button
              type="button"
              onClick={() => setThreadMode("full-thread")}
              aria-pressed={thread.mode === "full-thread"}
              className={cn(
                "h-8 rounded-md text-xs font-medium border transition-colors",
                thread.mode === "full-thread"
                  ? "bg-foreground text-background border-foreground"
                  : "bg-background text-foreground/70 border-border hover:bg-muted"
              )}
            >
              Full thread ({totalThreadCount})
            </button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {ancestorCount > 0 && descendantCount > 0
              ? `${ancestorCount} above + ${descendantCount} below this tweet.`
              : ancestorCount > 0
                ? `${ancestorCount} posts above this tweet.`
                : descendantCount > 0
                  ? `${descendantCount} posts below this tweet.`
                  : "Includes same-author posts above and below."}
          </p>
        </div>
      )}

      {/* No thread detected — show disabled buttons */}
      {!hasThread && (
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled
            className="h-8 rounded-md text-xs font-medium border bg-background text-foreground/40 border-border opacity-50 cursor-not-allowed"
          >
            This post
          </button>
          <button
            type="button"
            disabled
            className="h-8 rounded-md text-xs font-medium border bg-background text-foreground/40 border-border opacity-50 cursor-not-allowed"
          >
            Full thread
          </button>
        </div>
      )}

      {/* Reply Focus section header — describes the controls below */}
      <div className="pt-2">
        <Label className="text-xs font-medium text-foreground">Reply focus</Label>
        <p className="text-[11px] text-muted-foreground mt-0.5">
          Choose whether to include the parent tweet or tweets above the pasted reply.
        </p>
      </div>

      {/* Parent post toggle.
          Disabled when:
          - !hasParent (focal isn't a reply)
          - isFullThreadMode (ancestors already included in full thread) */}
      <div
        className="flex items-center justify-between py-1"
        title={replyFocusDisabled ? "Ancestors are already included in Full Thread mode" : undefined}
      >
        <div className="space-y-0.5">
          <Label
            htmlFor="parent-post-switch"
            className={cn("text-xs", replyFocusDisabled && "text-muted-foreground/60")}
          >
            Show parent tweet(s)
          </Label>
          <p className="text-[11px] text-muted-foreground">
            {replyFocusDisabled
              ? "Included in full thread"
              : hasParent
                ? `${ancestorCount > 0 ? `${ancestorCount} ancestor${ancestorCount > 1 ? "s" : ""} available` : "Post is a reply"}`
                : "Not a reply"}
          </p>
        </div>
        <Switch
          id="parent-post-switch"
          checked={thread.showParentPost}
          onCheckedChange={setShowParentPost}
          disabled={!hasParent || replyFocusDisabled}
        />
      </div>

      {/* Parent media toggle.
          Disabled when:
          - !hasParent (focal isn't a reply)
          - isFullThreadMode (each ancestor renders its own media) */}
      <div
        className="flex items-center justify-between py-1"
        title={replyFocusDisabled ? "Each ancestor renders its own media in Full Thread mode" : undefined}
      >
        <div className="space-y-0.5">
          <Label
            htmlFor="parent-media-switch"
            className={cn("text-xs", replyFocusDisabled && "text-muted-foreground/60")}
          >
            Show parent media
          </Label>
          <p className="text-[11px] text-muted-foreground">
            {replyFocusDisabled ? "Per-tweet media" : "Embed parent's media"}
          </p>
        </div>
        <Switch
          id="parent-media-switch"
          checked={thread.showParentMedia}
          onCheckedChange={setShowParentMedia}
          disabled={!hasParent || replyFocusDisabled}
        />
      </div>

      {/* Quoted post toggle — independent of thread mode */}
      <div className="flex items-center justify-between py-1">
        <div className="space-y-0.5">
          <Label htmlFor="quote-switch" className="text-xs">Show quoted post</Label>
          <p className="text-[11px] text-muted-foreground">
            {hasQuote ? "Quote detected" : "No quote"}
          </p>
        </div>
        <Switch
          id="quote-switch"
          checked={thread.showQuotedPost}
          onCheckedChange={setShowQuotedPost}
          disabled={!hasQuote}
        />
      </div>

      {/* Quoted post display mode — Full vs Compact preview */}
      {hasQuote && thread.showQuotedPost && (
        <div className="space-y-1.5 pt-1">
          <Label className="text-xs font-medium text-foreground">Quoted post length</Label>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setQuotedPostDisplay("full")}
              aria-pressed={quotedDisplay === "full"}
              className={cn(
                "h-8 rounded-md text-xs font-medium border transition-colors",
                quotedDisplay === "full"
                  ? "bg-foreground text-background border-foreground"
                  : "bg-background text-foreground/70 border-border hover:bg-muted"
              )}
            >
              Full
            </button>
            <button
              type="button"
              onClick={() => setQuotedPostDisplay("compact")}
              aria-pressed={quotedDisplay === "compact"}
              className={cn(
                "h-8 rounded-md text-xs font-medium border transition-colors",
                quotedDisplay === "compact"
                  ? "bg-foreground text-background border-foreground"
                  : "bg-background text-foreground/70 border-border hover:bg-muted"
              )}
            >
              Compact
            </button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {quotedDisplay === "compact"
              ? "Shows a short preview of long quoted posts with their media."
              : "Shows the complete quoted post."}
          </p>
        </div>
      )}
    </section>
  );
}
