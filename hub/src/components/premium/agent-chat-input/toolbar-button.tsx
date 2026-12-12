"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/motion/button";
import { cn } from "@/lib/utils";

export interface ToolbarButtonProps {
  /** Accessible name for the button. */
  label: string;
  /** Shows the pressed style and sets aria-pressed when true. */
  active?: boolean;
  /** Disables the button when true. */
  disabled?: boolean;
  className?: string;
  children: ReactNode;
  /** Called when the button is clicked. */
  onClick?: () => void;
}

export function ToolbarButton({
  label,
  active = false,
  disabled,
  className,
  children,
  onClick,
}: ToolbarButtonProps) {
  return (
    <Button
      variant="plain"
      type="button"
      disabled={disabled}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-9 min-w-9 items-center justify-center rounded-full text-muted-foreground text-sm transition-colors",
        "hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        "data-[active=true]:bg-muted data-[active=true]:text-foreground",
        className,
      )}
      data-active={active}
    >
      {children}
    </Button>
  );
}
