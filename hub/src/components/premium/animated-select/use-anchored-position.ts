"use client";

import { menuLayer, menuViewport, observeMenuViewport } from "../menu-viewport";
import { type RefObject, useLayoutEffect, useState } from "react";

export type AnchoredPosition = {
  portalHost: HTMLElement | null;
  zIndex?: number;
  left: number;
  width: number;
  /** Below the trigger: distance from the top. Above: from the bottom. */
  top?: number;
  bottom?: number;
  side: "top" | "bottom";
  maxHeight: number;
};

const EDGE = 8;

/**
 * Places a fixed menu under its trigger, or above it when there is more room
 * there, at least as wide as the trigger and kept inside the viewport. It
 * follows the trigger on scroll and resize while open.
 */
export function useAnchoredPosition(
  anchorRef: RefObject<HTMLElement | null>,
  open: boolean,
  {
    gap = 6,
    minWidth = 208,
    maxHeight = 320,
    align = "start" as "start" | "end",
  } = {},
) {
  const [position, setPosition] = useState<AnchoredPosition | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const zIndex = menuLayer(anchorRef.current);
    const update = () => {
      const anchor = anchorRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const view = menuViewport();
      const width = Math.min(
        Math.max(rect.width, minWidth),
        Math.max(1, view.right - view.left - EDGE * 2),
      );
      const start = align === "end" ? rect.right - width : rect.left;
      const left = Math.max(view.left + EDGE, Math.min(start, view.right - EDGE - width));
      const first = view.top + EDGE;
      const last = view.bottom - EDGE;
      const belowTop = Math.max(first, rect.bottom + gap);
      const aboveBottom = Math.min(last, rect.top - gap);
      const below = last - belowTop;
      const above = aboveBottom - first;
      const side =
        below < Math.min(maxHeight, 240) && above > below ? "top" : "bottom";
      // In landscape with a keyboard, neither side may fit a search field
      // and two rows. Let the menu cover its trigger within the visible area.
      const floating = Math.max(above, below) < Math.min(160, maxHeight);
      const room = floating ? last - first : side === "bottom" ? below : above;
      setPosition({
        portalHost: anchor.closest<HTMLElement>("[data-portal-container]"),
        zIndex,
        left,
        width,
        side,
        maxHeight: Math.max(1, Math.min(maxHeight, room)),
        ...(floating ? { top: first } : side === "bottom"
          ? { top: belowTop }
          : { bottom: window.innerHeight - aboveBottom }),
      });
    };
    const scroll = (event: Event) => {
      // Scrolling only the list must not move its anchor or restart layout.
      if (!(event.target instanceof Element) || event.target.contains(anchorRef.current)) update();
    };
    const stop = observeMenuViewport(update, anchorRef.current);
    window.addEventListener("scroll", scroll, true);
    return () => {
      stop();
      window.removeEventListener("scroll", scroll, true);
    };
  }, [anchorRef, open, gap, minWidth, maxHeight, align]);

  return position;
}
