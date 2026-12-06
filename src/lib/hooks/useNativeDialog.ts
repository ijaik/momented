"use client";
import { type RefObject, useEffect, useEffectEvent, useRef } from "react";

function isOutsideDialogBounds(
  e: PointerEvent,
  dialog: HTMLDialogElement,
): boolean {
  const r = dialog.getBoundingClientRect();
  return (
    e.clientX < r.left ||
    e.clientX > r.right ||
    e.clientY < r.top ||
    e.clientY > r.bottom
  );
}
export function useNativeDialog(
  dialogRef: RefObject<HTMLDialogElement | null>,
  isOpen = true,
  onDismiss?: () => void,
  enableLightDismiss = Boolean(onDismiss),
): void {
  const programmaticCloseRef = useRef(false);
  const hasDismiss = Boolean(onDismiss);
  const triggerDismiss = useEffectEvent(() => {
    onDismiss?.();
  });
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen) {
      programmaticCloseRef.current = false;
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      programmaticCloseRef.current = true;
      dialog.close();
    }
  }, [dialogRef, isOpen]);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !hasDismiss) return;
    const onNativeClose = () => {
      if (programmaticCloseRef.current) {
        programmaticCloseRef.current = false;
        return;
      }
      if (!dialog.open) triggerDismiss();
    };
    dialog.addEventListener("close", onNativeClose);
    return () => dialog.removeEventListener("close", onNativeClose);
  }, [dialogRef, hasDismiss]);
  useEffect(() => {
    if (!isOpen || !hasDismiss || !enableLightDismiss) return;
    if ("closedBy" in HTMLDialogElement.prototype) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutsideDialogBounds(e, dialog);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutsideDialogBounds(e, dialog)) triggerDismiss();
      pressedOutside = false;
    };
    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, [dialogRef, isOpen, hasDismiss, enableLightDismiss]);
}
