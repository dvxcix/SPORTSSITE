import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type MorphicCommandItem = {
  /** Stable and unique across the palette, nested items included. */
  id: string;
  /** Row text, matched by search and marked where it matches. */
  label: string;
  /** Secondary line on the row, also matched by search. */
  description?: string;
  /** Group heading for top-level items. Defaults to the commands label. */
  group?: string;
  /** Icon in the row chip. Defaults to a command icon. */
  icon?: LucideIcon;
  /** Extra search terms that match the item without being shown. */
  keywords?: string[];
  /** Keys shown as chips, such as ["⌘", "⇧", "N"]. Display only. */
  shortcut?: string[];
  /** Display hint only; prefer `shortcut` for keys. */
  hint?: string;
  /** Sub-commands. Selecting this item opens them as a page. */
  children?: MorphicCommandItem[];
  /** Called when the item runs. Items with children open a page instead. */
  onSelect?: () => void;
};

export type MorphicCommandPaletteProps = {
  /** Commands listed in the palette, with optional nested pages. */
  items: readonly MorphicCommandItem[];
  children: ReactNode;
  /** Controlled open state. */
  open?: boolean;
  /** Initial open state when uncontrolled. */
  defaultOpen?: boolean;
  /** Called with the next open state when the palette opens or closes. */
  onOpenChange?: (open: boolean) => void;
  /** Called with the item after a command without children runs. */
  onSelect?: (item: MorphicCommandItem) => void;
  /** Cmd/Ctrl + this key. Pass false to disable the global shortcut. */
  shortcut?: string | false;
  /** Ids shown under "Recent" before the first search. */
  defaultRecent?: string[];
  /** How many recent commands to keep. 0 turns the section off. */
  recentLimit?: number;
  /** Overrides for interface copy. */
  labels?: Partial<MorphicCommandLabels>;
};

export const DEFAULT_COMMAND_LABELS = {
  title: "Command palette",
  placeholder: "Search commands…",
  pagePlaceholder: "Filter…",
  searchIn: "Search",
  emptyTitle: "No results for",
  emptyHint: "Try a different word.",
  recent: "Recent",
  commands: "Commands",
  navigate: "Move",
  select: "Open",
  back: "Back",
  close: "Close",
  clear: "Clear search",
  result: "result",
  results: "results",
  found: "found",
};

export type MorphicCommandLabels = typeof DEFAULT_COMMAND_LABELS;

/** A row as rendered: the item plus where it came from. */
export type CommandRow = {
  /** Unique per list; recent rows are prefixed so they can repeat. */
  key: string;
  item: MorphicCommandItem;
  group: string;
};
