/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * In-app confirmation dialog for destructive or irreversible actions.
 *
 * Replaces window.confirm(), which draws the browser's own unstyled prompt and
 * ignores the app's light/dark theme. Focus starts on Cancel so Enter or an
 * accidental tap never deletes anything; Escape, the backdrop and Cancel all
 * dismiss without running onConfirm.
 */

import { useEffect, useId, useRef, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";

export type ConfirmDialogTone = "danger" | "primary";

export interface ConfirmDialogProps {
  open: boolean;
  isLight: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  tone?: ConfirmDialogTone;
  icon?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  isLight,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = "danger",
  icon,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId().replace(/:/g, "");
  const descriptionId = useId().replace(/:/g, "");
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  // Keep the latest handler without re-running the mount effect (and stealing
  // focus back) on every parent render.
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      const currentPadding = Number.parseFloat(window.getComputedStyle(document.body).paddingRight) || 0;
      document.body.style.paddingRight = `${currentPadding + scrollbarWidth}px`;
    }

    const focusTimer = window.setTimeout(() => cancelRef.current?.focus(), 0);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancelRef.current();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => element.getClientRects().length > 0);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !panelRef.current.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !panelRef.current.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
      if (previousFocus && document.contains(previousFocus)) previousFocus.focus();
    };
  }, [open]);

  if (!open) return null;

  const isDanger = tone === "danger";
  const iconTone = isDanger
    ? isLight
      ? "bg-[#EF4444]/12 text-[#EF4444]"
      : "bg-[#EF4444]/18 text-[#EF4444]"
    : isLight
    ? "bg-black/[0.06] text-[#111113]"
    : "bg-white/[0.12] text-white";

  return (
    <div
      className="confirm-dialog-backdrop fixed inset-0 z-[60] flex items-end justify-center bg-black/45 p-4 backdrop-blur-[8px] sm:items-center sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="confirm-dialog-panel liquid-glass-sheet max-h-[calc(100dvh-2rem-env(safe-area-inset-top))] w-full max-w-sm overflow-y-auto overscroll-contain rounded-3xl"
      >
        <div className="px-6 pb-6 pt-7">
          <div className="flex flex-col items-center text-center">
            <div className={`mb-4 flex h-12 w-12 items-center justify-center rounded-full ${iconTone}`}>
              {icon ?? <AlertTriangle className="h-5 w-5" />}
            </div>
            <h2
              id={titleId}
              className={`text-lg font-semibold leading-snug tracking-tight ${
                isLight ? "text-[#111113]" : "text-[#f5f5f7]"
              }`}
            >
              {title}
            </h2>
            <p
              id={descriptionId}
              className={`mt-2 max-w-xs text-sm leading-relaxed ${
                isLight ? "text-[#3a3a3c]" : "text-[#d1d1d6]"
              }`}
            >
              {description}
            </p>
          </div>

          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              ref={cancelRef}
              type="button"
              onClick={onCancel}
              className={`inline-flex min-h-10 flex-1 items-center justify-center rounded-full px-5 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/50 ${
                isLight
                  ? "bg-black/[0.06] text-[#111113] hover:bg-black/[0.1]"
                  : "bg-white/[0.08] text-[#f5f5f7] hover:bg-white/[0.12]"
              }`}
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className={`inline-flex min-h-10 flex-1 items-center justify-center rounded-full px-5 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-[0.98] ${
                isDanger
                  ? `bg-[#EF4444] text-white hover:bg-[#EF4444]/90 focus-visible:ring-[#EF4444] ${
                      isLight ? "focus-visible:ring-offset-white" : "focus-visible:ring-offset-[#1c1c1e]"
                    }`
                  : `bg-fill text-on-fill hover:opacity-90 focus-visible:ring-focus ${
                      isLight ? "focus-visible:ring-offset-white" : "focus-visible:ring-offset-[#1c1c1e]"
                    }`
              }`}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
