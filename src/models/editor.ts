import type { PostModel } from "./post";

export type OutputRatioId =
  | "compact"
  | "standard"
  | "wide"
  | "9-16"
  | "1-1"
  | "4-5"
  | "best-fit";

export type ExportFormat = "png" | "pdf" | "mp4";

export type ThemeMode = "light" | "dark";

export type LogoStyle = "classic" | "current";

export type StylePreset = "standard" | "minimalist";

export type ThreadMode = "this-post" | "full-thread";

/**
 * The full editor state. Designed to be JSON-serializable so that future
 * niceties (saved presets, shareable config via URL query) remain cheap.
 */
export type EditorState = {
  sourceUrl: string;
  post: PostModel | null;

  content: {
    text: string;
    displayName: string;
    username: string;
    avatarUrl?: string;
    verified?: boolean;
    replies?: number;
    reposts?: number;
    likes?: number;
    views?: number;
    timeLabel: string;
    dateLabel: string;
  };

  output: {
    ratio: OutputRatioId;
    format: ExportFormat;
  };

  appearance: {
    theme: ThemeMode;
    curve: number; // corner radius in px
    logoStyle: LogoStyle;
    style: StylePreset;
    textSize: number; // px
    padding: number; // px
  };

  thread: {
    mode: ThreadMode;
    showParentPost: boolean;
    showParentMedia: boolean;
    showQuotedPost: boolean;
  };
};

export const DEFAULT_EDITOR_STATE: EditorState = {
  sourceUrl: "",
  post: null,
  content: {
    text: "",
    displayName: "",
    username: "",
    avatarUrl: undefined,
    verified: false,
    replies: undefined,
    reposts: undefined,
    likes: undefined,
    views: undefined,
    timeLabel: "",
    dateLabel: "",
  },
  output: {
    ratio: "standard",
    format: "png",
  },
  appearance: {
    theme: "light",
    curve: 16,
    logoStyle: "current",
    style: "standard",
    textSize: 15,
    padding: 100,
  },
  thread: {
    mode: "this-post",
    showParentPost: false,
    showParentMedia: false,
    showQuotedPost: true,
  },
};
