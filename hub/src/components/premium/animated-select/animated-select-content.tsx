"use client";

import { Portal } from "@headlessui/react";
import { Search } from "lucide-react";
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useReducedMotion,
} from "motion/react";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
} from "react";
import { createPortal } from "react-dom";
import { Input } from "@/components/motion/input";
import { useDismiss } from "@/lib/hooks/use-dismiss";
import { cn } from "@/lib/utils";
import styles from "../MenuInteraction.module.css";
import {
  CollectingContext,
  HighlightContext,
  useAnimatedSelect,
} from "./animated-select-context";
import {
  createTypeahead,
  enabledValues,
  KEY_MOVES,
  step,
} from "./animated-select-keyboard";
import { menuMotion } from "./animated-select-motion";
import { useAnchoredPosition } from "./use-anchored-position";

export type AnimatedSelectContentProps = {
  children: ReactNode;
  /** Adds a search field above the items, for long lists. */
  searchable?: boolean;
  /** Placeholder and accessible label for the search field. Defaults to "Search". */
  searchPlaceholder?: string;
  /** Shown when a search matches nothing. */
  emptyText?: ReactNode;
  /** Space between the trigger and the menu, in px. */
  sideOffset?: number;
  /** The menu is at least this wide, and never narrower than the trigger. */
  minWidth?: number;
  /** Line the menu up with the trigger's start or end edge. Default start. */
  align?: "start" | "end";
  /** Tallest the menu gets in px, shrunk to fit the viewport. Defaults to 320. */
  maxHeight?: number;
  /** Explicit host, then nearest `[data-portal-container]`, else the enclosing Headless UI portal group. */
  container?: HTMLElement | null;
  className?: string;
};

/**
 * The menu. While closed it renders its items invisibly so the trigger knows
 * their labels; while open it portals out of any scrolling container.
 */
export function AnimatedSelectContent({
  children,
  searchable = false,
  searchPlaceholder = "Search",
  emptyText = "Nothing matches",
  sideOffset = 6,
  minWidth = 208,
  align = "start",
  maxHeight = 320,
  container,
  className,
}: AnimatedSelectContentProps) {
  const select = useAnimatedSelect("AnimatedSelectContent");
  const position = useAnchoredPosition(select.triggerRef, select.open, {
    gap: sideOffset,
    minWidth,
    maxHeight,
    align,
  });
  // Geometry is available only after mounting. Avoid a portal and an extra
  // hydration render for every menu that the member never opens.
  const portalContainer = container ?? position?.portalHost;
  const menu = (
    <AnimatePresence>
      {select.open && position ? (
        <Menu
          key="menu"
          position={position}
          searchable={searchable}
          searchPlaceholder={searchPlaceholder}
          emptyText={emptyText}
          className={className}
        >
          {children}
        </Menu>
      ) : null}
    </AnimatePresence>
  );

  return (
    <>
      {select.open ? null : (
        <CollectingContext.Provider value={true}>
          {children}
        </CollectingContext.Provider>
      )}
      {!position ? null : portalContainer ? (
        createPortal(menu, portalContainer)
      ) : (
        <Portal>{menu}</Portal>
      )}
    </>
  );
}

type MenuProps = {
  children: ReactNode;
  position: NonNullable<ReturnType<typeof useAnchoredPosition>>;
  searchable: boolean;
  searchPlaceholder: string;
  emptyText: ReactNode;
  className?: string;
};

function Menu({
  children,
  position,
  searchable,
  searchPlaceholder,
  emptyText,
  className,
}: MenuProps) {
  const select = useAnimatedSelect("AnimatedSelectContent");
  const reduce = useReducedMotion();
  const highlightId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const typeahead = useRef(createTypeahead());
  const { activeValue, setActiveValue, value, setOpen, choose } = select;
  const activeId = activeValue === undefined ? undefined : select.optionId(activeValue);
  const followSelection = useRef(true);

  // Keep the highlight on something listed: on open the chosen item (else the
  // first that can be picked), and the first match as a search narrows.
  const { query, registryVersion } = select;
  useEffect(() => {
    const values = enabledValues(listRef.current);
    if (activeValue !== undefined && values.includes(activeValue)) return;
    const start = query.trim() ? undefined : value;
    // An empty string is a real value (an "Unassigned" item, say).
    setActiveValue(
      start !== undefined && values.includes(start) ? start : values[0],
    );
  }, [query, activeValue, value, setActiveValue, registryVersion]);

  useEffect(() => {
    // Touch users can browse the choices before bringing up the software keyboard.
    const touchOnly = window.matchMedia?.("(hover: none) and (pointer: coarse)").matches;
    (searchable && !touchOnly ? searchRef.current : listRef.current)?.focus({
      preventScroll: true,
    });
  }, [searchable]);

  // Never scroll the page or an enclosing drawer to reveal a choice.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!activeId || !list || !followSelection.current) return;
    const row = document.getElementById(activeId);
    if (!row || !list.contains(row)) return;
    const bounds = list.getBoundingClientRect();
    const item = row.getBoundingClientRect();
    const scale = list.offsetHeight && bounds.height ? bounds.height / list.offsetHeight : 1;
    if (item.top < bounds.top) list.scrollTop += (item.top - bounds.top) / scale;
    else if (item.bottom > bounds.bottom) list.scrollTop += (item.bottom - bounds.bottom) / scale;
  }, [activeId, query, position.maxHeight]);

  const inside = useCallback(
    (target: Element) => Boolean(menuRef.current?.contains(target)),
    [],
  );
  useDismiss(
    true,
    () => setOpen(false, { refocus: false }),
    select.triggerRef,
    {
      escape: false,
      ignore: inside,
    },
  );

  const onKeyDown = (event: KeyboardEvent) => {
    // The menu is portalled, but React key events still reach its parent
    // (e.g. player-drawer shortcuts or the enclosing dialog’s Escape).
    event.stopPropagation();
    if (event.nativeEvent.isComposing) return;
    followSelection.current = true;
    const editingSearch = event.currentTarget === searchRef.current;
    const move = KEY_MOVES[event.key];
    if (move) {
      event.preventDefault();
      setActiveValue(step(enabledValues(listRef.current), activeValue, move));
    } else if (event.key === "Enter" || (!editingSearch && event.key === " ")) {
      event.preventDefault();
      if (activeValue !== undefined && enabledValues(listRef.current).includes(activeValue)) choose(activeValue);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === "Tab") {
      event.preventDefault();
      setOpen(false);
    } else if (!editingSearch && event.key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const match = typeahead.current(
        event.key,
        enabledValues(listRef.current),
        (option) => select.entry(option)?.textValue ?? "",
        activeValue,
      );
      if (match !== undefined) setActiveValue(match);
    }
  };

  return (
    <motion.div
      ref={menuRef}
      onClick={event => event.stopPropagation()}
      {...menuMotion(reduce, position.side)}
      style={{
        left: position.left,
        zIndex: position.zIndex,
        width: position.width,
        top: position.top,
        bottom: position.bottom,
        maxHeight: position.maxHeight,
        transformOrigin: position.side === "bottom" ? "top" : "bottom",
      }}
      className={cn(
        "fixed z-[120] flex flex-col overflow-hidden rounded-2xl border border-border bg-background text-foreground",
        styles.surface,
        className,
      )}
    >
      {searchable ? (
        <div className="shrink-0 border-border border-b p-1.5">
          <Input
            ref={searchRef}
            type="text"
            role="combobox"
            aria-label={searchPlaceholder}
            aria-controls={select.listId}
            aria-expanded
            aria-autocomplete="list"
            aria-activedescendant={activeId}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            enterKeyHint="go"
            spellCheck={false}
            placeholder={searchPlaceholder}
            value={select.query}
            onChange={(next) => {
              followSelection.current = true;
              select.setQuery(next);
            }}
            onKeyDown={onKeyDown}
            leftIcon={<Search aria-hidden="true" className="size-4" />}
            classNames={{ field: cn("h-9 border-0 bg-transparent", styles.search) }}
          />
        </div>
      ) : null}
      <div
        ref={listRef}
        id={select.listId}
        role="listbox"
        aria-labelledby={select.triggerId}
        aria-activedescendant={activeId}
        aria-required={select.required || undefined}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        onPointerMoveCapture={() => { followSelection.current = false; }}
        onMouseDown={event => {
          // Keep the keyboard in place until the tapped row receives its click.
          if (document.activeElement === searchRef.current && (event.target as Element).closest('[role="option"]')) event.preventDefault();
        }}
        className="min-h-0 overflow-y-auto overscroll-contain p-1 outline-none"
      >
        <HighlightContext.Provider value={highlightId}>
          <LayoutGroup id={highlightId}>{children}</LayoutGroup>
        </HighlightContext.Provider>
        {/* Only matching items render. Reuse that result, including disabled options. */}
        <p data-empty="" role="status" className="px-3 py-6 text-center text-muted-foreground text-sm">
          {emptyText}
        </p>
      </div>
    </motion.div>
  );
}
