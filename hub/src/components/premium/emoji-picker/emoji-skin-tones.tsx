"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { Button } from "@/components/motion/button";
import { EASE_IN, SPRING_BOUNCE } from "@/lib/ease";
import { cn } from "@/lib/utils";
import { SKIN_TONES, type SkinTone } from "./emoji-data";

/*
 * Storyboard
 * The current swatch opens a row of six; they pop out right to left from
 * the swatch, 25ms apart. Picking one collapses the row back into it.
 * Reduced motion: the row fades in and out.
 */
export function EmojiSkinTones({
  tone,
  onToneChange,
  label,
}: {
  tone: SkinTone;
  onToneChange: (tone: SkinTone) => void;
  label: string;
}) {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const current = SKIN_TONES[tone];

  return (
    <div className="relative flex items-center">
      <AnimatePresence initial={false}>
        {open ? (
          <motion.fieldset
            key="tones"
            aria-label={label}
            className="absolute right-0 flex items-center gap-1 rounded-full border border-border bg-background p-1"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.12, ease: EASE_IN } }}
          >
            {SKIN_TONES.map((option, index) => (
              <motion.span
                key={option.tone}
                initial={reduce ? false : { scale: 0, x: 8 }}
                animate={{ scale: 1, x: 0 }}
                transition={{
                  ...SPRING_BOUNCE,
                  delay: reduce ? 0 : (SKIN_TONES.length - 1 - index) * 0.025,
                }}
              >
                <Button
                  type="button"
                  variant="plain"
                  aria-label={option.label}
                  aria-pressed={option.tone === tone}
                  onClick={() => {
                    onToneChange(option.tone);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex size-7 items-center justify-center hover:bg-muted",
                    option.tone === tone && "bg-muted",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="size-4 rounded-full ring-1 ring-foreground/15"
                    style={{ backgroundColor: option.swatch }}
                  />
                </Button>
              </motion.span>
            ))}
          </motion.fieldset>
        ) : null}
      </AnimatePresence>
      <Button
        type="button"
        variant="plain"
        aria-label={`${label}: ${current.label}`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "flex size-9 items-center justify-center hover:bg-muted",
          open && "invisible",
        )}
      >
        <span
          aria-hidden="true"
          className="size-4 rounded-full ring-1 ring-foreground/15"
          style={{ backgroundColor: current.swatch }}
        />
      </Button>
    </div>
  );
}
