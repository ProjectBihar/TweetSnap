"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useEditorStore, type PostEditTarget } from "@/store/editor-store";
import { COMPACT_QUOTE_MAX_CHARS } from "@/lib/editor-view";
import { formatCount, formatDateLabel, formatRelativeTime } from "@/lib/sanitize";
import type { PostModel } from "@/models/post";
import { cn } from "@/lib/utils";

type EditableEntry = {
  key: string;
  target: PostEditTarget;
  position: number;
  role: "Parent" | "Main" | "Thread";
  post: PostModel | null;
};

export function EditDetails() {
  const state = useEditorStore((s) => s.state);
  const setTimeLabel = useEditorStore((s) => s.setTimeLabel);
  const setDateLabel = useEditorStore((s) => s.setDateLabel);
  const setQuotedPostDisplay = useEditorStore((s) => s.setQuotedPostDisplay);
  const updateThreadPost = useEditorStore((s) => s.updateThreadPost);
  const updateQuotedPost = useEditorStore((s) => s.updateQuotedPost);
  const updatePostCard = useEditorStore((s) => s.updatePostCard);

  const [selectedKey, setSelectedKey] = useState<string>("focal");

  const entries = useMemo<EditableEntry[]>(() => {
    const post = state.post;
    if (!post) {
      return [{ key: "focal", target: { kind: "focal" }, position: 1, role: "Main", post: null }];
    }
    const list: EditableEntry[] = [];
    const ancestors = post.parentChain ?? [];
    ancestors.forEach((item, index) => {
      list.push({
        key: `ancestor-${index}`,
        target: { kind: "ancestor", index },
        position: list.length + 1,
        role: "Parent",
        post: item,
      });
    });
    list.push({
      key: "focal",
      target: { kind: "focal" },
      position: list.length + 1,
      role: "Main",
      post,
    });
    const descendants = post.threadPosts ?? [];
    descendants.forEach((item, index) => {
      list.push({
        key: `descendant-${index}`,
        target: { kind: "descendant", index },
        position: list.length + 1,
        role: "Thread",
        post: item,
      });
    });
    return list;
  }, [state.post]);

  const activeEntry = entries.find((e) => e.key === selectedKey) ?? entries.find((e) => e.key === "focal") ?? entries[0];
  const isFocal = activeEntry.target.kind === "focal";
  const isThread = entries.length > 1;

  // Resolve current field values for the selected tweet.
  const text = isFocal ? state.content.text : (activeEntry.post?.text ?? "");
  const displayName = isFocal ? state.content.displayName : (activeEntry.post?.author.name ?? "");
  const username = isFocal ? state.content.username : (activeEntry.post?.author.username ?? "");
  const avatarUrl = isFocal ? (state.content.avatarUrl ?? "") : (activeEntry.post?.author.avatarUrl ?? "");
  const verified = isFocal ? !!state.content.verified : !!activeEntry.post?.author.verified;
  const metrics = isFocal
    ? {
        replies: state.content.replies,
        reposts: state.content.reposts,
        likes: state.content.likes,
        views: state.content.views,
      }
    : {
        replies: activeEntry.post?.metrics.replies,
        reposts: activeEntry.post?.metrics.reposts,
        likes: activeEntry.post?.metrics.likes,
        views: activeEntry.post?.metrics.views,
      };
  const relativeTimeValue =
    activeEntry.post?.customTimeLabel !== undefined
      ? activeEntry.post.customTimeLabel
      : activeEntry.post?.createdAt
        ? formatRelativeTime(activeEntry.post.createdAt)
        : "";

  const quotedPost = activeEntry.post?.quotedPost;
  const quotedDisplay = state.thread.quotedPostDisplay ?? "full";
  const quotedDateValue = quotedPost
    ? quotedPost.customDateLabel !== undefined
      ? quotedPost.customDateLabel
      : quotedPost.createdAt
        ? formatDateLabel(quotedPost.createdAt)
        : ""
    : "";

  return (
    <div className="space-y-3">
      {/* Tweet-by-tweet selector when the post is part of a thread */}
      {isThread && (
        <div className="space-y-1.5 pb-2 border-b border-border">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-medium text-foreground">
              Editing tweet {activeEntry.position} of {entries.length}
            </Label>
            <span className="text-[11px] text-muted-foreground">
              {activeEntry.role}
              {username ? ` · @${username}` : ""}
            </span>
          </div>
          <div className="flex flex-wrap gap-1">
            {entries.map((entry) => {
              const selected = entry.key === activeEntry.key;
              return (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => setSelectedKey(entry.key)}
                  aria-pressed={selected}
                  className={cn(
                    "h-7 px-2 rounded-md text-xs font-medium border transition-colors",
                    selected
                      ? "bg-foreground text-background border-foreground"
                      : "bg-background text-foreground/75 border-border hover:bg-muted"
                  )}
                >
                  #{entry.position}
                  {entry.role === "Main" ? " Main" : ""}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="tweet-text" className="text-xs text-muted-foreground">Tweet text</Label>
        <Textarea
          id="tweet-text"
          rows={4}
          value={text}
          onChange={(e) => updateThreadPost(activeEntry.target, { text: e.target.value })}
          placeholder="What's happening?"
          className="resize-y text-sm"
        />
        <div className="flex justify-between text-[11px] text-muted-foreground">
          <span>{text.length} chars</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1.5">
          <Label htmlFor="display-name" className="text-xs text-muted-foreground">Display name</Label>
          <Input
            id="display-name"
            value={displayName}
            onChange={(e) => updateThreadPost(activeEntry.target, { displayName: e.target.value })}
            placeholder="Display name"
            className="h-8 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="username" className="text-xs text-muted-foreground">Username</Label>
          <Input
            id="username"
            value={username}
            onChange={(e) =>
              updateThreadPost(activeEntry.target, { username: e.target.value.replace(/^@/, "") })
            }
            placeholder="username"
            className="h-8 text-sm"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="avatar-url" className="text-xs text-muted-foreground">Avatar URL</Label>
        <Input
          id="avatar-url"
          type="url"
          value={avatarUrl}
          onChange={(e) => updateThreadPost(activeEntry.target, { avatarUrl: e.target.value })}
          placeholder="https://…"
          className="h-8 text-sm"
        />
      </div>

      <div className="flex items-center justify-between py-1">
        <Label htmlFor="verified-switch" className="text-xs">Verified badge</Label>
        <Switch
          id="verified-switch"
          checked={verified}
          onCheckedChange={(v) => updateThreadPost(activeEntry.target, { verified: v })}
        />
      </div>

      <div className="grid grid-cols-4 gap-2">
        {(["replies", "reposts", "likes", "views"] as const).map((key) => (
          <div key={key} className="space-y-1">
            <Label htmlFor={`metric-${key}`} className="text-[11px] text-muted-foreground capitalize">
              {key}
            </Label>
            <Input
              id={`metric-${key}`}
              type="number"
              inputMode="numeric"
              min={0}
              value={metrics[key] ?? ""}
              onChange={(e) => {
                const v = e.target.value === "" ? undefined : Number(e.target.value);
                updateThreadPost(activeEntry.target, { [key]: v });
              }}
              placeholder="0"
              className="h-8 text-xs"
            />
            <p className="text-[10px] text-muted-foreground">{formatCount(metrics[key])}</p>
          </div>
        ))}
      </div>

      {isFocal ? (
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1.5">
            <Label htmlFor="time-label" className="text-xs text-muted-foreground">Time</Label>
            <Input
              id="time-label"
              value={state.content.timeLabel}
              onChange={(e) => setTimeLabel(e.target.value)}
              placeholder="3:32 PM"
              className="h-8 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="date-label" className="text-xs text-muted-foreground">Date</Label>
            <Input
              id="date-label"
              value={state.content.dateLabel}
              onChange={(e) => setDateLabel(e.target.value)}
              placeholder="Aug 27, 2026"
              className="h-8 text-sm"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <Label htmlFor="thread-time-label" className="text-xs text-muted-foreground">
            Timestamp label
          </Label>
          <Input
            id="thread-time-label"
            value={relativeTimeValue}
            onChange={(e) =>
              updateThreadPost(activeEntry.target, { customTimeLabel: e.target.value })
            }
            placeholder="2h"
            className="h-8 text-sm"
          />
        </div>
      )}

      {/* Quoted post editor — works in both Full and Compact quote display modes */}
      {quotedPost && (
        <div className="space-y-3 pt-3 border-t border-border">
          <div className="flex items-center justify-between gap-2">
            <Label className="text-xs font-semibold text-foreground">Quoted post</Label>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setQuotedPostDisplay("full")}
                aria-pressed={quotedDisplay === "full"}
                className={cn(
                  "h-6 px-2 rounded text-[11px] font-medium border transition-colors",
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
                  "h-6 px-2 rounded text-[11px] font-medium border transition-colors",
                  quotedDisplay === "compact"
                    ? "bg-foreground text-background border-foreground"
                    : "bg-background text-foreground/70 border-border hover:bg-muted"
                )}
              >
                Compact
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="quoted-text" className="text-xs text-muted-foreground">Quoted text</Label>
            <Textarea
              id="quoted-text"
              rows={4}
              value={quotedPost.text}
              onChange={(e) => updateQuotedPost(activeEntry.target, { text: e.target.value })}
              placeholder="Quoted post text"
              className="resize-y text-sm"
            />
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>{quotedPost.text.length} chars</span>
              {quotedDisplay === "compact" && quotedPost.text.length > COMPACT_QUOTE_MAX_CHARS && (
                <span>Compact shows first {COMPACT_QUOTE_MAX_CHARS} chars</span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="quoted-display-name" className="text-xs text-muted-foreground">
                Display name
              </Label>
              <Input
                id="quoted-display-name"
                value={quotedPost.author.name}
                onChange={(e) =>
                  updateQuotedPost(activeEntry.target, { displayName: e.target.value })
                }
                placeholder="Display name"
                className="h-8 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="quoted-username" className="text-xs text-muted-foreground">
                Username
              </Label>
              <Input
                id="quoted-username"
                value={quotedPost.author.username}
                onChange={(e) =>
                  updateQuotedPost(activeEntry.target, {
                    username: e.target.value.replace(/^@/, ""),
                  })
                }
                placeholder="username"
                className="h-8 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="quoted-avatar-url" className="text-xs text-muted-foreground">
              Avatar URL
            </Label>
            <Input
              id="quoted-avatar-url"
              type="url"
              value={quotedPost.author.avatarUrl ?? ""}
              onChange={(e) =>
                updateQuotedPost(activeEntry.target, { avatarUrl: e.target.value })
              }
              placeholder="https://…"
              className="h-8 text-sm"
            />
          </div>

          <div className="flex items-center justify-between py-1">
            <Label htmlFor="quoted-verified-switch" className="text-xs">Verified badge</Label>
            <Switch
              id="quoted-verified-switch"
              checked={!!quotedPost.author.verified}
              onCheckedChange={(v) => updateQuotedPost(activeEntry.target, { verified: v })}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="quoted-date-label" className="text-xs text-muted-foreground">
              Quoted date
            </Label>
            <Input
              id="quoted-date-label"
              value={quotedDateValue}
              onChange={(e) =>
                updateQuotedPost(activeEntry.target, { customDateLabel: e.target.value })
              }
              placeholder="Dec 29, 2026"
              className="h-8 text-sm"
            />
          </div>
        </div>
      )}

      {/* Link preview / OG card editor — edit, add, or remove manually */}
      {activeEntry.post && (
        <details className="border rounded-md p-2 space-y-2" open={!!activeEntry.post.card}>
          <summary className="cursor-pointer text-xs font-semibold text-foreground select-none flex items-center justify-between">
            <span>Link preview card</span>
            {activeEntry.post.card && (
              <span className="text-[11px] font-normal text-muted-foreground">
                {activeEntry.post.card.siteName || "Active"}
              </span>
            )}
          </summary>
          <div className="space-y-2 pt-2">
            <div className="space-y-1">
              <Label htmlFor="card-title" className="text-xs text-muted-foreground">Title</Label>
              <Input
                id="card-title"
                value={activeEntry.post.card?.title ?? ""}
                onChange={(e) => {
                  const prev = activeEntry.post?.card;
                  const title = e.target.value;
                  if (!title && !prev?.siteName && !prev?.description && !prev?.imageUrl && !prev?.url) {
                    updatePostCard(activeEntry.target, undefined);
                    return;
                  }
                  updatePostCard(activeEntry.target, {
                    url: prev?.url ?? "",
                    title,
                    description: prev?.description,
                    imageUrl: prev?.imageUrl,
                    imageWidth: prev?.imageWidth,
                    imageHeight: prev?.imageHeight,
                    siteName: prev?.siteName,
                    layout: prev?.layout,
                  });
                }}
                placeholder="Article or page title"
                className="h-8 text-sm"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="card-domain" className="text-xs text-muted-foreground">Domain</Label>
              <Input
                id="card-domain"
                value={activeEntry.post.card?.siteName ?? ""}
                onChange={(e) => {
                  const prev = activeEntry.post?.card;
                  const siteName = e.target.value;
                  if (!siteName && !prev?.title && !prev?.description && !prev?.imageUrl) {
                    updatePostCard(activeEntry.target, undefined);
                    return;
                  }
                  updatePostCard(activeEntry.target, {
                    url: prev?.url ?? "",
                    title: prev?.title ?? "",
                    description: prev?.description,
                    imageUrl: prev?.imageUrl,
                    imageWidth: prev?.imageWidth,
                    imageHeight: prev?.imageHeight,
                    siteName: siteName || undefined,
                    layout: prev?.layout,
                  });
                }}
                placeholder="example.com"
                className="h-8 text-sm"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="card-image-url" className="text-xs text-muted-foreground">Cover image URL</Label>
              <Input
                id="card-image-url"
                type="url"
                value={activeEntry.post.card?.imageUrl ?? ""}
                onChange={(e) => {
                  const prev = activeEntry.post?.card;
                  const imageUrl = e.target.value.trim();
                  if (!imageUrl && !prev?.title && !prev?.description && !prev?.siteName) {
                    updatePostCard(activeEntry.target, undefined);
                    return;
                  }
                  updatePostCard(activeEntry.target, {
                    url: prev?.url ?? "",
                    title: prev?.title ?? "",
                    description: prev?.description,
                    imageUrl: imageUrl || undefined,
                    siteName: prev?.siteName,
                    layout: prev?.layout,
                  });
                }}
                placeholder="https://pbs.twimg.com/…"
                className="h-8 text-sm"
              />
            </div>
            {activeEntry.post.card && (
              <>
                <div className="grid grid-cols-2 gap-1.5">
                  {(["large", "summary"] as const).map((layout) => {
                    const active = (activeEntry.post?.card?.layout ?? "large") === layout;
                    return (
                      <button
                        key={layout}
                        type="button"
                        onClick={() => {
                          if (!activeEntry.post?.card) return;
                          updatePostCard(activeEntry.target, {
                            ...activeEntry.post.card,
                            layout,
                          });
                        }}
                        aria-pressed={active}
                        className={cn(
                          "h-7 rounded text-[11px] font-medium border capitalize transition-colors",
                          active
                            ? "bg-foreground text-background border-foreground"
                            : "bg-background text-foreground/70 border-border hover:bg-muted"
                        )}
                      >
                        {layout}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => updatePostCard(activeEntry.target, undefined)}
                  className="text-[11px] text-muted-foreground hover:text-foreground underline"
                >
                  Remove link card
                </button>
              </>
            )}
          </div>
        </details>
      )}
    </div>
  );
}
