"use client";

import { X } from "lucide-react";
import Image from "next/image";
import {
  AnimatedModal,
  AnimatedModalTitle,
} from "@/components/motion/animated-modal";
import { Button } from "@/components/motion/button";
import {
  type AgentChatInputLabels,
  DEFAULT_STUDIO_LABELS,
} from "./studio-labels";

export interface AgentChatAttachmentPreviewDialogProps {
  /** Image URL to show; the dialog is open while it is set. */
  src?: string;
  /** File name used as the dialog title and image alt text. */
  name?: string;
  /** Skips motion when true, usually from useReducedMotion. */
  reduce?: boolean | null;
  /** Called when the user closes the dialog. */
  onClose: () => void;
  /** Dialog copy; defaults to English. */
  labels?: Pick<AgentChatInputLabels, "attachmentPreview" | "closePreview">;
}

export function AgentChatAttachmentPreviewDialog({
  src,
  name,
  onClose,
  labels = DEFAULT_STUDIO_LABELS,
}: AgentChatAttachmentPreviewDialogProps) {
  return (
    <AnimatedModal
      open={Boolean(src)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      panelClassName="relative max-w-5xl rounded-2xl border border-border p-4"
    >
      <AnimatedModalTitle className="sr-only">
        {name ?? labels.attachmentPreview}
      </AnimatedModalTitle>
      {src ? (
        <Image
          src={src}
          alt={name ?? labels.attachmentPreview}
          width={960}
          height={720}
          unoptimized
          className="mx-auto max-h-[80dvh] w-auto max-w-full object-contain"
        />
      ) : null}
      <Button
        size="icon"
        variant="secondary"
        onClick={onClose}
        aria-label={labels.closePreview}
        data-autofocus
        className="absolute right-3 top-3"
      >
        <X aria-hidden className="size-4" />
      </Button>
    </AnimatedModal>
  );
}
