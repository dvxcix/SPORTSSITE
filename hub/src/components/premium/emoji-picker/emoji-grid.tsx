"use client";

import { useVirtualizer } from "@tanstack/react-virtual";
import { useReducedMotion } from "motion/react";
import {
  type KeyboardEvent,
  type RefObject,
  type ReactNode,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/motion/button";
import { useHoverCapable } from "@/lib/hooks/use-hover-capable";
import { cn } from "@/lib/utils";
import { type Emoji, type SkinTone } from "./emoji-data";

export type EmojiGridItem = Pick<Emoji, "id" | "char" | "label" | "skins">;
export type GridRow<T extends EmojiGridItem = Emoji> =
  | { kind: "header"; key: string; categoryId: string; label: string }
  | { kind: "emojis"; key: string; categoryId: string; items: T[] };

export type EmojiGridHandle = {
  /** Scrolls a category's header to the top. */
  scrollToCategory: (categoryId: string) => void;
  /** Moves keyboard focus to the first emoji. */
  focusFirst: () => void;
};

const HEADER_HEIGHT = 32;
const ROW_HEIGHT = 44;

/*
 * Storyboard
 * Emoji lift slightly under the pointer and dip when pressed. Only the rows
 * in view mount, so opening stays instant with the full set.
 * Reduced motion: no lift or dip.
 */
export function EmojiGrid<T extends EmojiGridItem = Emoji>({
  rows,
  columns,
  tone,
  handleRef,
  onPick,
  onPreview,
  onCategoryInView,
  onEscapeUp,
  label,
  renderEmoji,
}: {
  rows: readonly GridRow<T>[];
  columns: number;
  tone: SkinTone;
  handleRef: RefObject<EmojiGridHandle | null>;
  onPick: (emoji: T) => void;
  onPreview: (emoji: T | null) => void;
  /** The category whose rows sit at the top of the scroll area. */
  onCategoryInView: (categoryId: string) => void;
  /** Arrow-up from the first row hands focus back, for example to search. */
  onEscapeUp: () => void;
  label: string;
  /** Optional glyph rendering for an existing custom emoji catalog. */
  renderEmoji?: (emoji: T) => ReactNode;
}) {
  const reduce = useReducedMotion();
  const canHover = useHoverCapable();
  const scrollRef = useRef<HTMLElement>(null);
  // Roving focus: the one emoji that takes Tab, as [row index, column].
  const [active, setActive] = useState<[number, number] | null>(null);
  const pendingFocus = useRef(false);

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) =>
      rows[index].kind === "header" ? HEADER_HEIGHT : ROW_HEIGHT,
    overscan: 6,
  });

  const emojiRows = rows
    .map((row, index) => (row.kind === "emojis" ? index : -1))
    .filter((index) => index >= 0);
  const first = emojiRows[0];
  const current: [number, number] | null =
    active && rows[active[0]]?.kind === "emojis"
      ? active
      : first !== undefined
        ? [first, 0]
        : null;

  useImperativeHandle(
    handleRef,
    () => ({
      scrollToCategory: (categoryId) => {
        const index = rows.findIndex(
          (row) => row.kind === "header" && row.categoryId === categoryId,
        );
        if (index >= 0) virtualizer.scrollToIndex(index, { align: "start" });
      },
      focusFirst: () => {
        if (first === undefined) return;
        position.current = [first, 0];
        setActive([first, 0]);
        // The first row is normally mounted, so focus it now; otherwise
        // wait a frame for it to render.
        const cell = scrollRef.current?.querySelector<HTMLElement>(
          `[data-cell="${first}-0"]`,
        );
        if (cell) cell.focus({ preventScroll: true });
        else pendingFocus.current = true;
        virtualizer.scrollToIndex(first, { align: "auto" });
      },
    }),
    [rows, first, virtualizer],
  );

  // After a keyboard move, focus the cell once its row has rendered.
  useEffect(() => {
    if (!pendingFocus.current || !current) return;
    const frame = requestAnimationFrame(() => {
      const cell = scrollRef.current?.querySelector<HTMLElement>(
        `[data-cell="${current[0]}-${current[1]}"]`,
      );
      if (cell) {
        cell.focus({ preventScroll: true });
        pendingFocus.current = false;
      }
    });
    return () => cancelAnimationFrame(frame);
  });

  const items = virtualizer.getVirtualItems();
  const topRow = items.find(
    (item) => item.end > (scrollRef.current?.scrollTop ?? 0) + 4,
  );
  const topCategory = topRow ? rows[topRow.index]?.categoryId : undefined;
  useEffect(() => {
    if (topCategory) onCategoryInView(topCategory);
  }, [topCategory, onCategoryInView]);

  // Mirrors the active cell synchronously, so quick key repeats each move
  // from the cell the previous press reached rather than the last render.
  const position = useRef(current);
  position.current = position.current ?? current;
  // New rows (a search, say) invalidate the remembered cell.
  const seenRows = useRef(rows);
  if (seenRows.current !== rows) {
    seenRows.current = rows;
    position.current = current;
  }

  const move = useCallback(
    (rowIndex: number, column: number) => {
      const row = rows[rowIndex];
      if (row?.kind !== "emojis") return;
      const next: [number, number] = [
        rowIndex,
        Math.min(column, row.items.length - 1),
      ];
      position.current = next;
      setActive(next);
      virtualizer.scrollToIndex(rowIndex, { align: "auto" });
      // Visible cells take focus now; rows still mounting take it next frame.
      const cell = scrollRef.current?.querySelector<HTMLElement>(
        `[data-cell="${next[0]}-${next[1]}"]`,
      );
      if (cell) cell.focus({ preventScroll: true });
      else pendingFocus.current = true;
    },
    [rows, virtualizer],
  );

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const from = position.current ?? current;
    if (!from || rows[from[0]]?.kind !== "emojis") return;
    const [rowIndex, column] = from;
    const at = emojiRows.indexOf(rowIndex);
    const row = rows[rowIndex] as Extract<GridRow<T>, { kind: "emojis" }>;
    const keys: Record<string, () => void> = {
      ArrowRight: () =>
        column < row.items.length - 1
          ? move(rowIndex, column + 1)
          : emojiRows[at + 1] !== undefined && move(emojiRows[at + 1], 0),
      ArrowLeft: () =>
        column > 0
          ? move(rowIndex, column - 1)
          : emojiRows[at - 1] !== undefined &&
            move(emojiRows[at - 1], columns - 1),
      ArrowDown: () =>
        emojiRows[at + 1] !== undefined && move(emojiRows[at + 1], column),
      ArrowUp: () => (at > 0 ? move(emojiRows[at - 1], column) : onEscapeUp()),
      Home: () => move(emojiRows[0], 0),
      End: () => {
        const last = emojiRows.at(-1);
        if (last !== undefined) move(last, columns - 1);
      },
    };
    const action = keys[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  };

  return (
    <section
      ref={scrollRef}
      aria-label={label}
      onKeyDown={onKeyDown}
      onPointerLeave={() => onPreview(null)}
      className="relative h-64 overflow-y-auto overscroll-contain px-2"
    >
      <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
        {items.map((item) => {
          const row = rows[item.index];
          return (
            <div
              key={row.key}
              className="absolute inset-x-0"
              style={{ top: item.start, height: item.size }}
            >
              {row.kind === "header" ? (
                <p className="px-1.5 pt-3 pb-1 text-xs font-medium text-muted-foreground">
                  {row.label}
                </p>
              ) : (
                <div
                  className="grid"
                  style={{
                    gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                  }}
                >
                  {row.items.map((emoji, column) => {
                    const isActive =
                      current?.[0] === item.index && current[1] === column;
                    return (
                      <Button
                        key={emoji.id}
                        type="button"
                        variant="plain"
                        data-cell={`${item.index}-${column}`}
                        tabIndex={isActive ? 0 : -1}
                        aria-label={emoji.label}
                        onClick={() => onPick(emoji)}
                        onPointerEnter={() => onPreview(emoji)}
                        onFocus={() => {
                          position.current = [item.index, column];
                          setActive([item.index, column]);
                          onPreview(emoji);
                        }}
                        whileHover={
                          canHover && !reduce ? { scale: 1.18 } : undefined
                        }
                        whileTap={reduce ? undefined : { scale: 0.88 }}
                        className={cn(
                          "flex size-11 items-center justify-center justify-self-center text-2xl leading-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-offset-0",
                        )}
                      >
                        <span aria-hidden="true">{renderEmoji ? renderEmoji(emoji) : (tone && emoji.skins?.[tone]) || emoji.char}</span>
                      </Button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
