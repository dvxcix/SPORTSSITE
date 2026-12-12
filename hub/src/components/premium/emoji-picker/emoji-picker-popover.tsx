"use client";

import { type ReactElement, useRef, useState } from "react";
import {
  MorphPopover,
  MorphPopoverContent,
  MorphPopoverTrigger,
} from "@/components/motion/popover-morph";
import { EmojiPicker, type EmojiPickerProps } from "./emoji-picker";

export type EmojiPickerPopoverProps = EmojiPickerProps & {
  /** The element that opens the picker, such as a shared Button. */
  trigger: ReactElement;
  /** Close after an emoji is picked. Defaults to true. */
  closeOnSelect?: boolean;
  /** Side of the trigger the popover opens on. Defaults to top. */
  side?: "top" | "bottom" | "left" | "right";
  /** Popover alignment along the trigger edge. Defaults to start. */
  align?: "start" | "center" | "end";
  /** Controlled open state of the popover. */
  open?: boolean;
  /** Called with the next open state when the popover opens or closes. */
  onOpenChange?: (open: boolean) => void;
};

/** The picker in a morphing popover anchored to any trigger. */
export function EmojiPickerPopover({
  trigger,
  closeOnSelect = true,
  side = "top",
  align = "start",
  open: openProp,
  onOpenChange,
  onSelect,
  ...pickerProps
}: EmojiPickerPopoverProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  // The panel portals out, so the only focusable element here is the trigger.
  const anchorRef = useRef<HTMLSpanElement>(null);
  const open = openProp ?? internalOpen;
  const setOpen = (next: boolean) => {
    if (openProp === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  };

  return (
    <span ref={anchorRef} className="contents">
      <MorphPopover open={open} onOpenChange={setOpen}>
        <MorphPopoverTrigger>{trigger}</MorphPopoverTrigger>
        <MorphPopoverContent
          side={side}
          align={align}
          radius={24}
          // Focus search once the panel is placed; autoFocus fires too early.
          onOpenAutoFocus={(content) => {
            if (pickerProps.autoFocus !== false)
              content.querySelector<HTMLInputElement>("input")?.focus();
          }}
        >
          <EmojiPicker
            {...pickerProps}
            autoFocus={false}
            onSelect={(char, emoji) => {
              onSelect(char, emoji);
              if (!closeOnSelect) return;
              setOpen(false);
              // Closing from here skips the popover's own focus return.
              anchorRef.current?.querySelector<HTMLElement>("button")?.focus();
            }}
          />
        </MorphPopoverContent>
      </MorphPopover>
    </span>
  );
}
