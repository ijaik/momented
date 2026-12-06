"use client";
import { Maximize2 } from "lucide-react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef } from "react";
import {
  isEditableEventTarget,
  useFullscreenMaximize,
} from "@/lib/hooks/useFullscreenMaximize";

const FullscreenDialog = dynamic(
  () => import("@/components/ui/FullscreenDialog"),
  { ssr: false },
);
interface PhotoStageLightboxProps {
  title: string;
  maxWidthExpr: string;
  aspectRatio: number;
  prevHref?: string;
  nextHref?: string;
  fullscreenSrc: string;
  fullscreenAlt: string;
  description?: string | null;
  actions: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}
export default function PhotoStageLightbox({
  title,
  maxWidthExpr,
  aspectRatio,
  prevHref,
  nextHref,
  fullscreenSrc,
  fullscreenAlt,
  description,
  actions,
  footer,
  children,
}: PhotoStageLightboxProps) {
  const router = useRouter();
  const { isMaximized, toggleMaximize, exitMaximize } = useFullscreenMaximize();
  const maximizeButtonRef = useRef<HTMLButtonElement>(null);
  const handleExitMaximize = () => {
    void exitMaximize();
    maximizeButtonRef.current?.focus();
  };
  useEffect(() => {
    if (isMaximized) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableEventTarget(e.target)) return;
      if (e.key === "ArrowLeft" && prevHref) {
        e.preventDefault();
        router.push(prevHref);
      } else if (e.key === "ArrowRight" && nextHref) {
        e.preventDefault();
        router.push(nextHref);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [prevHref, nextHref, isMaximized, router]);
  return (
    <>
      <button
        ref={maximizeButtonRef}
        type="button"
        onClick={toggleMaximize}
        aria-label="Maximize photograph (Press F)"
        title="Maximize (F)"
        className="focus-media group relative mx-auto flex w-full max-w-full cursor-zoom-in items-center justify-center"
        style={{ maxWidth: maxWidthExpr }}
      >
        <div
          className="relative w-full overflow-hidden select-none"
          style={{
            aspectRatio: `${aspectRatio}`,
            maxHeight: "min(78vh, calc(100vh - 10rem))",
          }}
        >
          {children}
        </div>
        <span
          aria-hidden="true"
          className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/90 px-3 py-1.5 text-xs font-medium text-ink opacity-0 shadow-xs backdrop-blur-md transition-all duration-200 group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          <Maximize2 size={13} aria-hidden="true" />
          <span>Maximize</span>
        </span>
      </button>
      {isMaximized && (
        <FullscreenDialog
          isOpen={isMaximized}
          onClose={handleExitMaximize}
          title={title}
          subtitle={
            description ? (
              <p className="text-xs text-muted truncate max-w-md">
                {description}
              </p>
            ) : undefined
          }
          actions={actions}
          footer={footer}
          ariaLabel={`${title} fullscreen viewer`}
        >
          <button
            type="button"
            onClick={handleExitMaximize}
            aria-label="Minimize fullscreen view (Esc)"
            className="relative flex h-full w-full cursor-zoom-out items-center justify-center border-0 bg-transparent p-0"
          >
            <Image
              src={fullscreenSrc}
              alt={fullscreenAlt}
              fill
              loading="eager"
              fetchPriority="high"
              sizes="100vw"
              className="object-contain pointer-events-none select-none"
              draggable={false}
            />
          </button>
        </FullscreenDialog>
      )}
    </>
  );
}
