"use client";

/*
 * Storyboard
 * 1. Open: search is focused; the grid fills in once the emoji set loads
 *    (a soft placeholder grid stands in for the first frame).
 * 2. Browse: category tabs slide their indicator as you scroll, and jump
 *    to a category when clicked. Hover or focus previews an emoji below.
 * 3. Search: results replace the categories as you type; Enter picks the
 *    first match and Arrow Down moves into the grid.
 * 4. Skin tone: the swatch opens six tones that pop out in sequence.
 * Reduced motion: no lifts, pops, or slides; content swaps in place.
 */

import { Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Input } from "@/components/motion/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { cn } from "@/lib/utils";
import {
  EMOJI_CATEGORIES,
  EMOJI_PICKER_LABELS,
  type Emoji,
  type EmojiPickerLabels,
  emojiChar,
  loadEmojis,
  RECENT_CATEGORY,
  type SkinTone,
  searchEmojis,
} from "./emoji-data";
import { EmojiGrid, type EmojiGridHandle, type GridRow } from "./emoji-grid";
import { EmojiPreviewBar } from "./emoji-preview-bar";
import { EmojiSkinTones } from "./emoji-skin-tones";
import { useEmojiSupport } from "./use-emoji-support";
import { useRecentEmojis } from "./use-recent-emojis";

export type EmojiPickerProps = {
  /** Receives the emoji character in the chosen skin tone. */
  onSelect: (char: string, emoji: Emoji) => void;
  /** Controlled skin tone, from 0 (default yellow) to 5 (dark). */
  skinTone?: SkinTone;
  /** Starting skin tone when uncontrolled. Defaults to 0. */
  defaultSkinTone?: SkinTone;
  /** Called with the new tone when the user picks a skin tone. */
  onSkinToneChange?: (tone: SkinTone) => void;
  /** localStorage key for recent emoji; pass null to keep them in memory. */
  recentStorageKey?: string | null;
  /** Emojis per grid row; also sets the picker width. Defaults to 8. */
  columns?: number;
  /** Focus the search field on mount. */
  autoFocus?: boolean;
  /** Overrides for the search, status, and accessibility text. */
  labels?: Partial<EmojiPickerLabels>;
  className?: string;
};

const CELL = 44;

function chunk<T>(items: readonly T[], size: number) {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size)
    rows.push(items.slice(i, i + size));
  return rows;
}

export function EmojiPicker({
  onSelect,
  skinTone,
  defaultSkinTone = 0,
  onSkinToneChange,
  recentStorageKey = "beui-pro-emoji-recent",
  columns = 8,
  autoFocus = true,
  labels: labelOverrides,
  className,
}: EmojiPickerProps) {
  const labels = { ...EMOJI_PICKER_LABELS, ...labelOverrides };
  const supported = useEmojiSupport();
  const [emojis, setEmojis] = useState<Emoji[] | null>(null);
  const [query, setQuery] = useState("");
  const [internalTone, setInternalTone] = useState<SkinTone>(defaultSkinTone);
  const tone = skinTone ?? internalTone;
  const [preview, setPreview] = useState<Emoji | null>(null);
  const [category, setCategory] = useState(RECENT_CATEGORY);
  const [recent, remember] = useRecentEmojis(recentStorageKey);
  const gridRef = useRef<EmojiGridHandle>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    loadEmojis().then((data) => {
      if (alive) setEmojis(data);
    });
    return () => {
      alive = false;
    };
  }, []);

  const available = useMemo(
    () =>
      emojis && supported !== null
        ? emojis.filter((emoji) => emoji.version <= supported)
        : null,
    [emojis, supported],
  );
  const byId = useMemo(
    () => new Map((available ?? []).map((emoji) => [emoji.id, emoji])),
    [available],
  );

  const results = useMemo(
    () => (available && query.trim() ? searchEmojis(available, query) : null),
    [available, query],
  );

  const resultsLabel = labels.results;
  const rows = useMemo<GridRow[]>(() => {
    if (!available) return [];
    const section = (id: string, label: string, items: Emoji[]): GridRow[] =>
      items.length
        ? [
            { kind: "header", key: `h-${id}`, categoryId: id, label },
            ...chunk(items, columns).map((row, index) => ({
              kind: "emojis" as const,
              key: `${id}-${index}`,
              categoryId: id,
              items: row,
            })),
          ]
        : [];
    if (results)
      return section("results", resultsLabel(results.length), results);
    return EMOJI_CATEGORIES.flatMap((item) =>
      section(
        item.id,
        item.label,
        item.id === RECENT_CATEGORY
          ? recent.flatMap((id) => byId.get(id) ?? [])
          : available.filter((emoji) => emoji.group === item.group),
      ),
    );
  }, [available, results, recent, byId, columns, resultsLabel]);

  const setTone = (next: SkinTone) => {
    if (skinTone === undefined) setInternalTone(next);
    onSkinToneChange?.(next);
  };

  const pick = (emoji: Emoji) => {
    remember(emoji.id);
    onSelect(emojiChar(emoji, tone), emoji);
  };

  const onCategoryInView = useCallback(
    (id: string) => {
      if (!results) setCategory(id);
    },
    [results],
  );

  return (
    <div
      className={cn("flex flex-col text-foreground", className)}
      style={{ width: columns * CELL + 16 }}
    >
      <div className="p-2 pb-1">
        <Input
          ref={searchRef}
          aria-label={labels.search}
          placeholder={labels.search}
          value={query}
          onChange={setQuery}
          autoFocus={autoFocus}
          leftIcon={<Search />}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              gridRef.current?.focusFirst();
            }
            if (event.key === "Enter" && results?.[0]) {
              event.preventDefault();
              pick(results[0]);
            }
          }}
        />
      </div>

      <Tabs
        value={results ? "" : category}
        onValueChange={(id) => {
          setCategory(id);
          gridRef.current?.scrollToCategory(id);
        }}
        className={cn("px-2", results && "pointer-events-none opacity-40")}
      >
        <TabsList
          aria-label="Emoji categories"
          className="w-full p-0.5 *:flex-1"
        >
          {EMOJI_CATEGORIES.map((item) => (
            <TabsTrigger
              key={item.id}
              value={item.id}
              aria-label={item.label}
              title={item.label}
              className="h-8 w-full min-w-0 justify-center px-0"
            >
              <item.icon className="size-4" aria-hidden="true" />
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {available ? (
        rows.length ? (
          <EmojiGrid
            rows={rows}
            columns={columns}
            tone={tone}
            handleRef={gridRef}
            onPick={pick}
            onPreview={setPreview}
            onCategoryInView={onCategoryInView}
            onEscapeUp={() => searchRef.current?.focus()}
            label={labels.pick}
          />
        ) : (
          <p className="flex h-64 items-center justify-center px-6 text-center text-sm text-muted-foreground">
            {labels.noResults(query.trim())}
          </p>
        )
      ) : (
        <output
          aria-label={labels.loading}
          className="grid h-64 content-start gap-y-2 overflow-hidden px-3 pt-4"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: columns * 6 }, (_, index) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: static placeholder cells.
              key={index}
              className="size-8 animate-pulse justify-self-center rounded-full bg-muted motion-reduce:animate-none"
            />
          ))}
        </output>
      )}

      <div className="flex items-center gap-2 border-t border-border px-3 py-2">
        <EmojiPreviewBar
          emoji={preview}
          tone={tone}
          placeholder={labels.pick}
        />
        <EmojiSkinTones
          tone={tone}
          onToneChange={setTone}
          label={labels.skinTone}
        />
      </div>
    </div>
  );
}
