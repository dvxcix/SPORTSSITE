"use client";

import { SmilePlus } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { Button } from "@/components/motion/button";
import { DigitSwap } from "@/components/motion/digit-swap";
import { EASE_IN, SPRING_BOUNCE, SPRING_LAYOUT } from "@/lib/ease";
import { cn } from "@/lib/utils";
import {
  EmojiPickerPopover,
  type EmojiPickerPopoverProps,
} from "./emoji-picker-popover";

export type Reaction = {
  /** Emoji character shown in the pill. */
  emoji: string;
  /** Number of people who reacted with this emoji. */
  count: number;
  /** Whether the viewer has reacted with this emoji. */
  mine: boolean;
};

export type EmojiReactionsProps = {
  /** Controlled list of reaction pills, in display order. */
  reactions?: readonly Reaction[];
  /** Starting reactions when uncontrolled. Defaults to none. */
  defaultReactions?: readonly Reaction[];
  /** Called with the full updated list when a reaction is toggled or added. */
  onReactionsChange?: (reactions: Reaction[]) => void;
  /** Props passed to the picker, such as a skin tone or storage key. */
  pickerProps?: Omit<EmojiPickerPopoverProps, "trigger" | "onSelect">;
  /** Accessible label for the add reaction button. */
  addLabel?: string;
  className?: string;
};

/*
 * Storyboard
 * Toggling a reaction rolls its count and pops the pill; a new reaction
 * pops in at the end while the add button glides over. A reaction that
 * drops to zero shrinks away.
 * Reduced motion: pills fade and counts change in place.
 */
export function EmojiReactions({
  reactions: controlled,
  defaultReactions = [],
  onReactionsChange,
  pickerProps,
  addLabel = "Add reaction",
  className,
}: EmojiReactionsProps) {
  const reduce = useReducedMotion();
  const [internal, setInternal] = useState<Reaction[]>(() => [
    ...defaultReactions,
  ]);
  const reactions = controlled ?? internal;

  const commit = (next: Reaction[]) => {
    if (controlled === undefined) setInternal(next);
    onReactionsChange?.(next);
  };

  const toggle = (emoji: string) => {
    const existing = reactions.find((reaction) => reaction.emoji === emoji);
    if (!existing) {
      commit([...reactions, { emoji, count: 1, mine: true }]);
      return;
    }
    commit(
      reactions
        .map((reaction) =>
          reaction.emoji === emoji
            ? {
                ...reaction,
                mine: !reaction.mine,
                count: reaction.count + (reaction.mine ? -1 : 1),
              }
            : reaction,
        )
        .filter((reaction) => reaction.count > 0),
    );
  };

  // Picking one you already reacted with keeps it rather than undoing it.
  const add = (emoji: string) => {
    if (reactions.some((reaction) => reaction.emoji === emoji && reaction.mine))
      return;
    toggle(emoji);
  };

  return (
    <ul className={cn("flex flex-wrap items-center gap-1.5", className)}>
      <AnimatePresence initial={false} mode="popLayout">
        {reactions.map((reaction) => (
          <motion.li
            key={reaction.emoji}
            layout={reduce ? false : "position"}
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{
              opacity: 0,
              scale: reduce ? 1 : 0.6,
              transition: { duration: 0.15, ease: EASE_IN },
            }}
            transition={reduce ? { duration: 0.15 } : SPRING_BOUNCE}
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-pressed={reaction.mine}
              aria-label={`${reaction.emoji} ${reaction.count}${reaction.mine ? ", including you" : ""}`}
              onClick={() => toggle(reaction.emoji)}
              whileTap={reduce ? undefined : { scale: 0.92 }}
              className={cn(
                "h-8 gap-1.5 px-2.5",
                reaction.mine &&
                  "border-sky-500/40 bg-sky-500/10 text-sky-700 hover:bg-sky-500/15 dark:text-sky-300",
              )}
            >
              <span aria-hidden="true" className="text-base leading-none">
                {reaction.emoji}
              </span>
              <span
                aria-hidden="true"
                className="font-mono text-xs tabular-nums"
              >
                <DigitSwap
                  value={String(reaction.count)}
                  direction={reaction.mine ? "up" : "down"}
                />
              </span>
            </Button>
          </motion.li>
        ))}
        <motion.li
          key="add"
          layout={reduce ? false : "position"}
          transition={SPRING_LAYOUT}
        >
          <EmojiPickerPopover
            {...pickerProps}
            onSelect={(char) => add(char)}
            trigger={
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={addLabel}
                className="size-8"
              >
                <SmilePlus className="size-4" aria-hidden="true" />
              </Button>
            }
          />
        </motion.li>
      </AnimatePresence>
    </ul>
  );
}
