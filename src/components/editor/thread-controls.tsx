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
  const post = useEditorStore((s) => s.state.post);
  const hasThread = (post?.threadPosts?.length ?? 0) > 0;
  const hasParent = !!post?.inReplyToId;
  const hasQuote = !!post?.quotedPost;

  return (
    <section className="space-y-2" aria-label="Thread & quote">
      <h2 className="text-sm font-semibold text-foreground">Thread &amp; quote</h2>

      {/* Thread detected section — only shows when thread posts are found */}
      {hasThread && (
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-foreground">Thread detected</Label>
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
              Full thread ({post?.threadPosts.length})
            </button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Includes same-author posts above and below.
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

      {/* Parent post toggle */}
      <div className="flex items-center justify-between py-1">
        <div className="space-y-0.5">
          <Label htmlFor="parent-post-switch" className="text-xs">Show parent post</Label>
          <p className="text-[11px] text-muted-foreground">
            {hasParent ? "Post is a reply" : "Not a reply"}
          </p>
        </div>
        <Switch
          id="parent-post-switch"
          checked={thread.showParentPost}
          onCheckedChange={setShowParentPost}
          disabled={!hasParent}
        />
      </div>

      {/* Parent media toggle */}
      <div className="flex items-center justify-between py-1">
        <div className="space-y-0.5">
          <Label htmlFor="parent-media-switch" className="text-xs">Show parent media</Label>
          <p className="text-[11px] text-muted-foreground">Embed parent&apos;s media</p>
        </div>
        <Switch
          id="parent-media-switch"
          checked={thread.showParentMedia}
          onCheckedChange={setShowParentMedia}
          disabled={!hasParent}
        />
      </div>

      {/* Quoted post toggle */}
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
    </section>
  );
}
