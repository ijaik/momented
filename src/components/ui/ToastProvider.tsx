"use client";
import { AlertCircle, Check, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useNativeDialog } from "@/lib/hooks/useNativeDialog";
import {
  type ConfirmActionOptions,
  registerConfirmHandler,
  registerToastListener,
  type ToastItem,
} from "./notifications";

const TOAST_DURATION_MS = 4000;
interface ToastTimerEntry {
  timeoutId?: ReturnType<typeof setTimeout>;
  remaining: number;
  startedAt: number | null;
}
export default function ToastProvider() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<{
    options: ConfirmActionOptions;
    resolve: (val: boolean) => void;
  } | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const toastRegionRef = useRef<HTMLElement>(null);
  const timersRef = useRef<Map<string, ToastTimerEntry>>(new Map());
  const dismissRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const toastsRef = useRef<ToastItem[]>([]);
  const pendingFocusRef = useRef<{ targetId: string | null } | null>(null);
  const confirmTitleId = useId();
  useEffect(() => {
    toastsRef.current = toasts;
    const pending = pendingFocusRef.current;
    if (!pending) return;
    pendingFocusRef.current = null;
    const target = pending.targetId
      ? (dismissRefs.current.get(pending.targetId) ?? previousFocusRef.current)
      : previousFocusRef.current;
    target?.focus();
  }, [toasts]);
  const clearToastTimer = useCallback((id: string) => {
    const entry = timersRef.current.get(id);
    if (entry?.timeoutId) clearTimeout(entry.timeoutId);
    timersRef.current.delete(id);
  }, []);
  const dismissToast = useCallback(
    (id: string) => {
      clearToastTimer(id);
      const current = toastsRef.current;
      const idx = current.findIndex((t) => t.id === id);
      if (idx !== -1) {
        const activeButton = dismissRefs.current.get(id);
        const wasFocusedInside =
          typeof document !== "undefined" &&
          activeButton &&
          (document.activeElement === activeButton ||
            activeButton
              .closest("[data-toast-item]")
              ?.contains(document.activeElement));
        if (wasFocusedInside) {
          const remaining = current.filter((t) => t.id !== id);
          const targetToast = remaining[idx] ?? remaining[idx - 1];
          pendingFocusRef.current = { targetId: targetToast?.id ?? null };
        }
      }
      setToasts((prev) => {
        const next = prev.filter((t) => t.id !== id);
        return next.length === prev.length ? prev : next;
      });
    },
    [clearToastTimer],
  );
  const startToastTimer = useCallback(
    (id: string, duration = TOAST_DURATION_MS) => {
      const existing = timersRef.current.get(id);
      if (existing?.timeoutId) clearTimeout(existing.timeoutId);
      const entry: ToastTimerEntry = {
        remaining: duration,
        startedAt: Date.now(),
      };
      entry.timeoutId = setTimeout(() => dismissToast(id), duration);
      timersRef.current.set(id, entry);
    },
    [dismissToast],
  );
  const pauseAllTimers = useCallback(() => {
    const now = Date.now();
    for (const [id, entry] of timersRef.current.entries()) {
      if (entry.startedAt === null) continue;
      if (entry.timeoutId) clearTimeout(entry.timeoutId);
      timersRef.current.set(id, {
        remaining: Math.max(0, entry.remaining - (now - entry.startedAt)),
        startedAt: null,
      });
    }
  }, []);
  const resumeAllTimers = useCallback(() => {
    for (const [id, entry] of timersRef.current.entries()) {
      if (entry.startedAt !== null) continue;
      startToastTimer(id, Math.max(500, entry.remaining));
    }
  }, [startToastTimer]);
  useEffect(() => {
    const region = toastRegionRef.current;
    if (!region) return;
    const onFocusOut = (e: FocusEvent) => {
      if (
        !e.relatedTarget ||
        !(e.relatedTarget instanceof Node) ||
        !region.contains(e.relatedTarget)
      )
        resumeAllTimers();
    };
    region.addEventListener("pointerenter", pauseAllTimers);
    region.addEventListener("pointerleave", resumeAllTimers);
    region.addEventListener("focusin", pauseAllTimers);
    region.addEventListener("focusout", onFocusOut);
    return () => {
      region.removeEventListener("pointerenter", pauseAllTimers);
      region.removeEventListener("pointerleave", resumeAllTimers);
      region.removeEventListener("focusin", pauseAllTimers);
      region.removeEventListener("focusout", onFocusOut);
    };
  }, [pauseAllTimers, resumeAllTimers]);
  useEffect(() => {
    const timers = timersRef.current;
    const unregisterToast = registerToastListener((toast) => {
      if (
        typeof document !== "undefined" &&
        document.activeElement instanceof HTMLElement &&
        !toastRegionRef.current?.contains(document.activeElement)
      )
        previousFocusRef.current = document.activeElement;
      setToasts((prev) => [...prev, toast]);
      startToastTimer(toast.id, TOAST_DURATION_MS);
    });
    const unregisterConfirm = registerConfirmHandler((options, resolve) => {
      setConfirmState({ options, resolve });
    });
    return () => {
      unregisterToast();
      unregisterConfirm();
      for (const entry of timers.values())
        if (entry.timeoutId) clearTimeout(entry.timeoutId);
      timers.clear();
    };
  }, [startToastTimer]);
  useEffect(() => {
    const region = toastRegionRef.current;
    if (!region || typeof region.showPopover !== "function") return;
    try {
      if (toasts.length > 0 && !region.matches(":popover-open"))
        region.showPopover();
      else if (toasts.length === 0 && region.matches(":popover-open"))
        region.hidePopover();
    } catch {}
  }, [toasts.length]);
  const handleCloseConfirm = useCallback(
    (confirmed: boolean) => {
      if (confirmState) {
        confirmState.resolve(confirmed);
        setConfirmState(null);
      }
    },
    [confirmState],
  );
  const canLightDismissConfirm = Boolean(
    confirmState && !confirmState.options.isDestructive,
  );
  useNativeDialog(
    dialogRef,
    Boolean(confirmState),
    () => handleCloseConfirm(false),
    canLightDismissConfirm,
  );
  return (
    <>
      <section
        ref={toastRegionRef}
        aria-label="Notifications"
        aria-live="polite"
        popover="manual"
        className="pointer-events-none fixed top-5 bottom-auto inset-x-0 m-0 border-0 bg-transparent p-0 z-100 hidden [&:popover-open]:flex flex-col items-center gap-2 px-4"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            data-toast-item
            className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-line bg-surface/95 px-4 py-2.5 text-xs font-sans text-ink shadow-lg backdrop-blur-md animate-[dialog-panel-in_180ms_cubic-bezier(0.16,1,0.3,1)] max-w-sm"
          >
            {toast.type === "success" ? (
              <Check
                size={14}
                className="shrink-0 text-ink"
                aria-hidden="true"
              />
            ) : (
              <AlertCircle
                size={14}
                className="shrink-0 text-danger"
                aria-hidden="true"
              />
            )}
            <span className="leading-snug">{toast.message}</span>
            <button
              ref={(el) => {
                if (el) dismissRefs.current.set(toast.id, el);
                else dismissRefs.current.delete(toast.id);
              }}
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="ml-2 text-muted hover:text-ink cursor-pointer"
            >
              <X size={12} aria-hidden="true" />
            </button>
          </div>
        ))}
      </section>
      <dialog
        ref={dialogRef}
        {...(canLightDismissConfirm
          ? ({ closedby: "any" } as Record<string, unknown>)
          : {})}
        aria-labelledby={confirmState ? confirmTitleId : undefined}
        onCancel={(e) => {
          e.preventDefault();
          handleCloseConfirm(false);
        }}
        className="top-layer-transition m-auto rounded-2xl border border-line bg-surface p-6 shadow-2xl text-ink backdrop:bg-black/40 backdrop:backdrop-blur-xs max-w-sm w-full outline-hidden"
      >
        {confirmState && (
          <div className="flex flex-col gap-4">
            <div>
              <h3
                id={confirmTitleId}
                className="font-serif text-lg font-semibold text-ink"
              >
                {confirmState.options.title}
              </h3>
              {confirmState.options.message && (
                <p className="mt-1.5 text-xs text-muted leading-relaxed">
                  {confirmState.options.message}
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-line/60">
              <button
                type="button"
                onClick={() => handleCloseConfirm(false)}
                className="rounded-full border border-line px-4 py-1.5 text-xs font-medium text-muted hover:bg-soft hover:text-ink cursor-pointer"
              >
                {confirmState.options.cancelLabel || "Cancel"}
              </button>
              <button
                type="button"
                onClick={() => handleCloseConfirm(true)}
                className={`rounded-full px-4 py-1.5 text-xs font-medium cursor-pointer ${
                  confirmState.options.isDestructive
                    ? "bg-danger text-white hover:bg-danger/90"
                    : "bg-solid text-on-solid hover:opacity-90"
                }`}
              >
                {confirmState.options.confirmLabel || "Confirm"}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
