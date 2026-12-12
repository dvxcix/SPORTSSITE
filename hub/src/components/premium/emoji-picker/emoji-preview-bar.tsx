"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { EASE_IN, EASE_OUT } from "@/lib/ease";
import { type Emoji, emojiChar, type SkinTone } from "./emoji-data";

/** Large preview of the hovered or focused emoji with its name and tags. */
export function EmojiPreviewBar({
  emoji,
  tone,
  placeholder,
}: {
  emoji: Emoji | null;
  tone: SkinTone;
  placeholder: string;
}) {
  const reduce = useReducedMotion();

  return (
    <div className="flex min-w-0 flex-1 items-center gap-3" aria-live="off">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={emoji?.id ?? "none"}
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center text-3xl leading-none"
          initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6, y: 4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: 0.1, ease: EASE_IN } }}
          transition={{ duration: 0.2, ease: EASE_OUT }}
        >
          {emoji ? emojiChar(emoji, tone) : "🙂"}
        </motion.span>
      </AnimatePresence>
      <div className="min-w-0">
        <p className="truncate text-sm first-letter:uppercase">
          {emoji ? emoji.label : placeholder}
        </p>
        {emoji?.tags.length ? (
          <p className="truncate font-mono text-xs text-muted-foreground">
            :{emoji.tags.slice(0, 3).join(": :")}:
          </p>
        ) : null}
      </div>
    </div>
  );
}
