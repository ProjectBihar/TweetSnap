"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { useEditorStore } from "@/store/editor-store";
import { formatCount } from "@/lib/sanitize";

export function EditDetails() {
  const state = useEditorStore((s) => s.state);
  const setText = useEditorStore((s) => s.setText);
  const setDisplayName = useEditorStore((s) => s.setDisplayName);
  const setUsername = useEditorStore((s) => s.setUsername);
  const setAvatarUrl = useEditorStore((s) => s.setAvatarUrl);
  const setVerified = useEditorStore((s) => s.setVerified);
  const setMetric = useEditorStore((s) => s.setMetric);
  const setTimeLabel = useEditorStore((s) => s.setTimeLabel);
  const setDateLabel = useEditorStore((s) => s.setDateLabel);

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="tweet-text" className="text-xs text-muted-foreground">Tweet text</Label>
        <Textarea
          id="tweet-text"
          rows={4}
          value={state.content.text}
          onChange={(e) => setText(e.target.value)}
          placeholder="What's happening?"
          className="resize-y text-sm"
        />
        <div className="flex justify-between text-[11px] text-muted-foreground">
          <span>{state.content.text.length} chars</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1.5">
          <Label htmlFor="display-name" className="text-xs text-muted-foreground">Display name</Label>
          <Input
            id="display-name"
            value={state.content.displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Display name"
            className="h-8 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="username" className="text-xs text-muted-foreground">Username</Label>
          <Input
            id="username"
            value={state.content.username}
            onChange={(e) => setUsername(e.target.value.replace(/^@/, ""))}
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
          value={state.content.avatarUrl ?? ""}
          onChange={(e) => setAvatarUrl(e.target.value)}
          placeholder="https://…"
          className="h-8 text-sm"
        />
      </div>

      <div className="flex items-center justify-between py-1">
        <Label htmlFor="verified-switch" className="text-xs">Verified badge</Label>
        <Switch
          id="verified-switch"
          checked={!!state.content.verified}
          onCheckedChange={setVerified}
        />
      </div>

      <div className="grid grid-cols-4 gap-2">
        {(["replies", "reposts", "likes", "views"] as const).map((key) => (
          <div key={key} className="space-y-1">
            <Label htmlFor={`metric-${key}`} className="text-[11px] text-muted-foreground capitalize">{key}</Label>
            <Input
              id={`metric-${key}`}
              type="number"
              inputMode="numeric"
              min={0}
              value={state.content[key] ?? ""}
              onChange={(e) => {
                const v = e.target.value === "" ? undefined : Number(e.target.value);
                setMetric(key, v);
              }}
              placeholder="0"
              className="h-8 text-xs"
            />
            <p className="text-[10px] text-muted-foreground">{formatCount(state.content[key])}</p>
          </div>
        ))}
      </div>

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
    </div>
  );
}
