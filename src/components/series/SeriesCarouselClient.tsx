"use client";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Maximize2,
} from "lucide-react";
import dynamic from "next/dynamic";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import {
  isEditableEventTarget,
  useFullscreenMaximize,
} from "@/lib/hooks/useFullscreenMaximize";

const FullscreenDialog = dynamic(
  () => import("@/components/ui/FullscreenDialog"),
  { ssr: false },
);
export interface SeriesCarouselFrame {
  id: string;
  aspect: number;
  aspectNum: number;
  maxPixelWidth: number;
  mobileMaxPixelWidth: number;
  slide: ReactNode;
  fullscreenSlide: ReactNode;
  header: ReactNode;
  actions: ReactNode;
  fullscreenActions: ReactNode;
  fullscreenCaption: ReactNode;
  photoPageLink: ReactNode;
  details: ReactNode;
}
interface SeriesCarouselClientProps {
  seriesTitle: string;
  createdAt: string;
  backLink: ReactNode;
  seriesHeader: ReactNode;
  frames: SeriesCarouselFrame[];
}
const DEFAULT_CONTAINER_WIDTH = 600;
const DRAG_LOCK_THRESHOLD_PX = 8;
const SWIPE_DISTANCE_PX = 40;
const FLICK_DISTANCE_PX = 20;
const FLICK_VELOCITY_PX_PER_MS = 0.25;
const FULLSCREEN_BUTTON_CLASS =
  "inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-xs font-medium uppercase tracking-wider text-ink transition-all duration-100 hover:bg-soft hover:border-ink/20 active:scale-98 cursor-pointer";
function rubberband(
  overshoot: number,
  dimension = DEFAULT_CONTAINER_WIDTH,
  constant = 0.55,
): number {
  return (
    (overshoot * dimension * constant) /
    (dimension + constant * Math.abs(overshoot))
  );
}
function applyBoundaryRubberband(
  deltaX: number,
  activeIndex: number,
  totalSlides: number,
  containerWidth: number,
): number {
  const atStart = activeIndex === 0 && deltaX > 0;
  const atEnd = activeIndex === totalSlides - 1 && deltaX < 0;
  return atStart || atEnd ? rubberband(deltaX, containerWidth) : deltaX;
}
function calculateNextSlideIndex(
  deltaX: number,
  elapsed: number,
  currentIndex: number,
  totalSlides: number,
): number {
  const velocity = Math.abs(deltaX) / Math.max(1, elapsed);
  if (deltaX < 0 && currentIndex < totalSlides - 1) {
    if (
      deltaX < -SWIPE_DISTANCE_PX ||
      (deltaX < -FLICK_DISTANCE_PX && velocity > FLICK_VELOCITY_PX_PER_MS)
    )
      return currentIndex + 1;
  } else if (deltaX > 0 && currentIndex > 0) {
    if (
      deltaX > SWIPE_DISTANCE_PX ||
      (deltaX > FLICK_DISTANCE_PX && velocity > FLICK_VELOCITY_PX_PER_MS)
    )
      return currentIndex - 1;
  }
  return currentIndex;
}
function SlideIndicatorDots({
  frames,
  activeIndex,
  keyPrefix,
  className = "",
  onSelect,
}: {
  frames: SeriesCarouselFrame[];
  activeIndex: number;
  keyPrefix: string;
  className?: string;
  onSelect: (index: number) => void;
}) {
  return (
    <nav
      aria-label="Slide indicators"
      className={`flex max-w-full items-center gap-0.5 overflow-x-auto scrollbar-none [&::-webkit-scrollbar]:hidden ${className}`}
    >
      {frames.map((frame, idx) => (
        <button
          key={`${keyPrefix}-${frame.id}`}
          type="button"
          onClick={() => onSelect(idx)}
          aria-label={`Go to frame ${idx + 1} of ${frames.length}`}
          aria-current={idx === activeIndex ? "true" : undefined}
          className="group flex min-h-6 min-w-6 shrink-0 items-center justify-center px-1 py-2 touch-manipulation cursor-pointer"
        >
          <span
            className={`h-0.5 rounded-full transition-all duration-300 ${
              idx === activeIndex
                ? "w-6 bg-ink"
                : "w-1.5 bg-line group-hover:bg-muted"
            }`}
          />
        </button>
      ))}
    </nav>
  );
}
type GesturePhase =
  | { status: "idle" }
  | {
      status: "detecting";
      pointerId: number;
      startX: number;
      startY: number;
      startTime: number;
    }
  | { status: "locked-vertical" }
  | {
      status: "dragging";
      pointerId: number;
      startX: number;
      startTime: number;
      offset: number;
    };
export default function SeriesCarouselClient({
  seriesTitle,
  createdAt,
  backLink,
  seriesHeader,
  frames,
}: SeriesCarouselClientProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [gesture, setGesture] = useState<GesturePhase>({ status: "idle" });
  const gestureRef = useRef<GesturePhase>({ status: "idle" });
  const { isMaximized, toggleMaximize, exitMaximize } = useFullscreenMaximize();
  const totalSlides = frames.length;
  const dragContainerWidthRef = useRef(DEFAULT_CONTAINER_WIDTH);
  const containerRef = useRef<HTMLDivElement>(null);
  const maxContainerRef = useRef<HTMLDivElement>(null);
  const maximizeButtonRef = useRef<HTMLButtonElement>(null);
  const prevButtonRef = useRef<HTMLButtonElement>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const focusRedirectRef = useRef<"prev" | "next" | null>(null);
  useEffect(() => {
    if (activeIndex === 0 && focusRedirectRef.current === "next") {
      focusRedirectRef.current = null;
      nextButtonRef.current?.focus();
    } else if (
      activeIndex === totalSlides - 1 &&
      focusRedirectRef.current === "prev"
    ) {
      focusRedirectRef.current = null;
      prevButtonRef.current?.focus();
    }
  }, [activeIndex, totalSlides]);
  const handleExitMaximize = useCallback(() => {
    void exitMaximize();
    maximizeButtonRef.current?.focus();
  }, [exitMaximize]);
  const updateGesture = useCallback((next: GesturePhase) => {
    gestureRef.current = next;
    setGesture(next);
  }, []);
  const isDragging = gesture.status === "dragging";
  const dragOffset = gesture.status === "dragging" ? gesture.offset : 0;
  const goToSlide = useCallback(
    (index: number, source?: "prev" | "next") => {
      const clamped = Math.max(0, Math.min(index, totalSlides - 1));
      if (source === "prev" && clamped === 0) focusRedirectRef.current = "next";
      else if (source === "next" && clamped === totalSlides - 1)
        focusRedirectRef.current = "prev";
      setActiveIndex(clamped);
      updateGesture({ status: "idle" });
    },
    [totalSlides, updateGesture],
  );
  const prevMaximizedRef = useRef(isMaximized);
  useEffect(() => {
    if (prevMaximizedRef.current !== isMaximized) {
      prevMaximizedRef.current = isMaximized;
      updateGesture({ status: "idle" });
    }
  }, [isMaximized, updateGesture]);
  const onWindowKeyDown = useEffectEvent((e: globalThis.KeyboardEvent) => {
    if (isEditableEventTarget(e.target)) return;
    if (
      document.querySelectorAll("dialog[open]").length > (isMaximized ? 1 : 0)
    )
      return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      goToSlide(activeIndex - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      goToSlide(activeIndex + 1);
    }
  });
  useEffect(() => {
    const handler = (e: globalThis.KeyboardEvent) => onWindowKeyDown(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  useEffect(() => {
    const updateWidth = () => {
      const el = isMaximized ? maxContainerRef.current : containerRef.current;
      if (el)
        dragContainerWidthRef.current =
          el.clientWidth || DEFAULT_CONTAINER_WIDTH;
    };
    updateWidth();
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, [isMaximized]);
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || totalSlides <= 1) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    dragContainerWidthRef.current =
      e.currentTarget.clientWidth || DEFAULT_CONTAINER_WIDTH;
    if (e.pointerType === "mouse") {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {}
      updateGesture({
        status: "dragging",
        pointerId: e.pointerId,
        startX: e.clientX,
        startTime: performance.now(),
        offset: 0,
      });
      return;
    }
    updateGesture({
      status: "detecting",
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
    });
  };
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const current = gestureRef.current;
    if (current.status === "detecting" && current.pointerId === e.pointerId) {
      const deltaX = e.clientX - current.startX;
      const deltaY = e.clientY - current.startY;
      if (
        Math.abs(deltaX) > DRAG_LOCK_THRESHOLD_PX ||
        Math.abs(deltaY) > DRAG_LOCK_THRESHOLD_PX
      ) {
        if (Math.abs(deltaY) >= Math.abs(deltaX)) {
          updateGesture({ status: "locked-vertical" });
          return;
        }
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        updateGesture({
          status: "dragging",
          pointerId: e.pointerId,
          startX: current.startX,
          startTime: current.startTime,
          offset: applyBoundaryRubberband(
            deltaX,
            activeIndex,
            totalSlides,
            dragContainerWidthRef.current,
          ),
        });
      }
      return;
    }
    if (current.status === "dragging" && current.pointerId === e.pointerId) {
      const deltaX = e.clientX - current.startX;
      updateGesture({
        ...current,
        offset: applyBoundaryRubberband(
          deltaX,
          activeIndex,
          totalSlides,
          dragContainerWidthRef.current,
        ),
      });
    }
  };
  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const current = gestureRef.current;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
    if (current.status === "dragging" && current.pointerId === e.pointerId) {
      const elapsed = Math.max(1, performance.now() - current.startTime);
      const nextIdx = calculateNextSlideIndex(
        current.offset,
        elapsed,
        activeIndex,
        totalSlides,
      );
      goToSlide(nextIdx);
    } else if (current.status !== "idle") {
      updateGesture({ status: "idle" });
    }
  };
  const handlePointerCancel = () => {
    updateGesture({ status: "idle" });
  };
  const pointerHandlers = {
    onPointerDown: handlePointerDown,
    onPointerMove: handlePointerMove,
    onPointerUp: handlePointerUp,
    onPointerCancel: handlePointerCancel,
  };
  const currentFrame = frames[activeIndex] || frames[0];
  if (!currentFrame) return null;
  const frameNumberLabel = String(activeIndex + 1).padStart(2, "0");
  const totalCountLabel = String(totalSlides).padStart(2, "0");
  return (
    <section aria-label={`${seriesTitle} photo carousel`}>
      <div className="mt-8 sm:mt-12 md:mt-14 flex items-center justify-between border-b border-line/60 pb-4">
        {backLink}
        {totalSlides > 1 && (
          <div className="flex items-center gap-3 text-xs font-mono uppercase tracking-wider">
            <span className="tabular-nums text-muted">
              {frameNumberLabel} / {totalCountLabel}
            </span>
            <button
              ref={prevButtonRef}
              type="button"
              onClick={() => goToSlide(activeIndex - 1, "prev")}
              disabled={activeIndex === 0}
              aria-label="Previous frame"
              className="group inline-flex items-center gap-1 text-muted transition-colors hover:text-ink disabled:cursor-not-allowed disabled:text-line touch-manipulation cursor-pointer"
            >
              <ArrowLeft
                size={12}
                className="transition-transform duration-150 group-hover:-translate-x-0.5"
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Prev</span>
            </button>
            <span className="text-line" aria-hidden="true">
              /
            </span>
            <button
              ref={nextButtonRef}
              type="button"
              onClick={() => goToSlide(activeIndex + 1, "next")}
              disabled={activeIndex === totalSlides - 1}
              aria-label="Next frame"
              className="group inline-flex items-center gap-1 text-muted transition-colors hover:text-ink disabled:cursor-not-allowed disabled:text-line touch-manipulation cursor-pointer"
            >
              <span className="hidden sm:inline">Next</span>
              <ArrowRight
                size={12}
                className="transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          </div>
        )}
      </div>
      <div className="grid grid-cols-1 gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start xl:gap-x-16 mt-6 md:mt-10">
        <figure className="min-w-0 lg:sticky lg:top-24">
          <div
            className="relative mx-auto w-full overflow-hidden rounded-xs transition-[max-width,aspect-ratio] duration-300 ease-out select-none touch-pan-y max-h-[min(56svh,440px)] sm:max-h-[min(68vh,580px)] lg:max-h-[min(78vh,calc(100vh-12rem))] max-w-(--w-mobile) sm:max-w-(--w-desktop)"
            style={
              {
                aspectRatio: `${currentFrame.aspect}`,
                "--w-mobile": `min(100%, calc(56svh * ${currentFrame.aspectNum}), ${currentFrame.mobileMaxPixelWidth}px)`,
                "--w-desktop": `min(100%, calc(78vh * ${currentFrame.aspectNum}), ${currentFrame.maxPixelWidth}px)`,
              } as React.CSSProperties
            }
          >
            <div
              ref={containerRef}
              {...pointerHandlers}
              className="flex h-full w-full select-none cursor-grab active:cursor-grabbing"
              style={{
                transform: `translateX(calc(-${activeIndex * 100}% + ${dragOffset}px))`,
                transition: isDragging
                  ? "none"
                  : "transform 360ms cubic-bezier(0.16, 1, 0.3, 1)",
                willChange: isDragging ? "transform" : "auto",
              }}
            >
              {frames.map((frame) => frame.slide)}
            </div>
          </div>
          {totalSlides > 1 && (
            <div className="mt-4 flex items-center justify-center gap-3">
              <SlideIndicatorDots
                frames={frames}
                activeIndex={activeIndex}
                keyPrefix="indicator"
                onSelect={goToSlide}
              />
            </div>
          )}
        </figure>
        <aside className="flex min-w-0 flex-col gap-8 sm:gap-10">
          {seriesHeader}
          {currentFrame.header}
          <section aria-label="Actions" className="flex flex-col gap-3">
            {currentFrame.actions}
            <div className="grid grid-cols-2 gap-3">
              <button
                ref={maximizeButtonRef}
                type="button"
                onClick={toggleMaximize}
                title="Fullscreen (F)"
                className={FULLSCREEN_BUTTON_CLASS}
              >
                <Maximize2
                  size={15}
                  aria-hidden="true"
                  className="shrink-0 text-muted"
                />
                <span className="truncate">Fullscreen</span>
              </button>
              {currentFrame.photoPageLink}
            </div>
          </section>
          {currentFrame.details}
        </aside>
      </div>
      {isMaximized && (
        <FullscreenDialog
          isOpen={isMaximized}
          onClose={handleExitMaximize}
          ariaLabel={`${seriesTitle} fullscreen gallery`}
          title={seriesTitle}
          subtitle={<p className="text-xs font-mono text-muted">{createdAt}</p>}
          actions={currentFrame.fullscreenActions}
          footer={
            <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              {currentFrame.fullscreenCaption}
              {totalSlides > 1 && (
                <div className="flex items-center gap-3 self-end sm:self-center">
                  <span className="text-xs font-mono tabular-nums text-muted">
                    {frameNumberLabel} / {totalCountLabel}
                  </span>
                  <SlideIndicatorDots
                    frames={frames}
                    activeIndex={activeIndex}
                    keyPrefix="max-ind"
                    onSelect={goToSlide}
                  />
                </div>
              )}
            </div>
          }
        >
          {totalSlides > 1 && (
            <>
              <button
                type="button"
                onClick={() => goToSlide(activeIndex - 1)}
                disabled={activeIndex === 0}
                aria-label="Previous frame"
                className="absolute left-3 sm:left-6 z-20 hidden lg:inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface/90 text-ink shadow-md backdrop-blur-xs transition-colors hover:bg-soft disabled:pointer-events-none disabled:opacity-20 cursor-pointer"
              >
                <ChevronLeft size={22} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => goToSlide(activeIndex + 1)}
                disabled={activeIndex === totalSlides - 1}
                aria-label="Next frame"
                className="absolute right-3 sm:right-6 z-20 hidden lg:inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface/90 text-ink shadow-md backdrop-blur-xs transition-colors hover:bg-soft disabled:pointer-events-none disabled:opacity-20 cursor-pointer"
              >
                <ChevronRight size={22} aria-hidden="true" />
              </button>
            </>
          )}
          <div
            ref={maxContainerRef}
            {...pointerHandlers}
            className="flex h-full w-full select-none cursor-grab active:cursor-grabbing"
            style={{
              transform: `translateX(calc(-${activeIndex * 100}% + ${dragOffset}px))`,
              transition: isDragging
                ? "none"
                : "transform 320ms cubic-bezier(0.25, 1, 0.5, 1)",
              willChange: isDragging ? "transform" : "auto",
            }}
          >
            {frames.map((frame) => frame.fullscreenSlide)}
          </div>
        </FullscreenDialog>
      )}
    </section>
  );
}
