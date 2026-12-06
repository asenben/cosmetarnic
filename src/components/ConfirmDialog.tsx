"use client";

import AuthModal from "@/components/auth/AuthModal";
import { AuthHeader, submitButton } from "@/components/auth/AuthParts";

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  text: string;
  confirmLabel: string;
  cancelLabel?: string;
  // A red button, for something that cannot be undone, such as deleting.
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

// A question to answer with yes or no, in the same sliding panel as the sign-in forms, in place of
// the browser's own window.confirm().
export default function ConfirmDialog({
  open,
  title,
  text,
  confirmLabel,
  cancelLabel = "Отказ",
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <AuthModal open={open} onClose={onCancel} label={title}>
      <AuthHeader title={title} />
      <p className="mt-5 text-center text-sm leading-6 text-brand-ink/70">{text}</p>
      <div className="mt-8 space-y-3">
        <button
          type="button"
          onClick={onConfirm}
          // Spelled out rather than added to submitButton, whose pink background would compete with the red.
          className={
            danger
              ? "h-10 w-full cursor-pointer rounded-xl bg-red-600 text-sm font-semibold text-white transition-colors hover:bg-red-700"
              : submitButton
          }
        >
          {confirmLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="h-10 w-full cursor-pointer rounded-xl border border-black/10 bg-white text-sm font-semibold text-brand-ink transition-colors hover:border-brand-rose hover:text-brand-rose"
        >
          {cancelLabel}
        </button>
      </div>
    </AuthModal>
  );
}
