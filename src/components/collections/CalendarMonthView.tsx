"use client";
import { useId, useSyncExternalStore } from "react";
import PhotoGrid from "@/components/photos/PhotoGrid";
import type { Photo } from "@/types";

function subscribeToPopState(callback: () => void) {
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
}
function getSearchSnapshot(): string {
  return typeof window !== "undefined" ? window.location.search : "";
}
function getServerSearchSnapshot(): string {
  return "";
}
export interface YearGroup {
  year: number;
  photos: Photo[];
}
interface CalendarMonthViewProps {
  collectionTitle: string;
  structuredYears: YearGroup[];
  undatedPhotos: Photo[];
}
export default function CalendarMonthView({
  collectionTitle,
  structuredYears,
  undatedPhotos,
}: CalendarMonthViewProps) {
  const tabListId = useId();
  const yearTabs = structuredYears.map((group) => ({
    key: String(group.year),
    label: String(group.year),
    count: group.photos.length,
  }));
  const totalPhotos =
    structuredYears.reduce((sum, g) => sum + g.photos.length, 0) +
    undatedPhotos.length;
  const hasMultipleCategories =
    (structuredYears.length > 0 && undatedPhotos.length > 0) ||
    structuredYears.length > 1;
  const tabs: { key: string; label: string; count: number }[] = [];
  if (hasMultipleCategories) {
    tabs.push({
      key: "all",
      label: "All",
      count: totalPhotos,
    });
    tabs.push(...yearTabs);
    if (undatedPhotos.length > 0) {
      tabs.push({
        key: "lost",
        label: "Undated",
        count: undatedPhotos.length,
      });
    }
  }
  const validTabKeys = new Set(tabs.map((t) => t.key));
  const defaultTab =
    structuredYears.length === 0 && undatedPhotos.length > 0 ? "lost" : "all";
  const search = useSyncExternalStore(
    subscribeToPopState,
    getSearchSnapshot,
    getServerSearchSnapshot,
  );
  const paramTab = new URLSearchParams(search).get("tab");
  const activeTab =
    paramTab && validTabKeys.has(paramTab) ? paramTab : defaultTab;
  const handleTabChange = (key: string) => {
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (key === "all") {
        url.searchParams.delete("tab");
      } else {
        url.searchParams.set("tab", key);
      }
      window.history.replaceState(null, "", url.toString());
      window.dispatchEvent(new Event("popstate"));
      document.getElementById(`${tabListId}-tab-${key}`)?.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: "smooth",
      });
    }
  };
  const onTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    currentKey: string,
  ) => {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (dir === 0) return;
    e.preventDefault();
    const currentIndex = tabs.findIndex((t) => t.key === currentKey);
    if (currentIndex === -1) return;
    const nextTab = tabs[(currentIndex + dir + tabs.length) % tabs.length];
    handleTabChange(nextTab.key);
    document
      .getElementById(`${tabListId}-tab-${nextTab.key}`)
      ?.focus({ preventScroll: true });
  };
  const selectedYearGroup = structuredYears.find(
    (g) => String(g.year) === activeTab,
  );
  return (
    <div className="flex flex-col">
      {tabs.length > 0 && (
        <div
          role="tablist"
          aria-label={`Filter ${collectionTitle} photographs by year`}
          className="mb-10 -mt-2 flex gap-7 sm:gap-9 overflow-x-auto overflow-y-hidden border-b border-line/70"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                id={`${tabListId}-tab-${tab.key}`}
                aria-selected={isActive}
                aria-controls={`${tabListId}-panel-${tab.key}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => handleTabChange(tab.key)}
                onKeyDown={(e) => onTabKeyDown(e, tab.key)}
                className={`relative whitespace-nowrap pb-3.5 text-xs sm:text-sm font-medium uppercase tracking-wider transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink ${
                  isActive
                    ? "text-ink font-semibold after:absolute after:bottom-0 after:left-0 after:h-0.5 after:w-full after:rounded-full after:bg-ink"
                    : "text-muted hover:text-ink"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`ml-1.5 text-xs tabular-nums transition-colors ${
                    isActive ? "text-ink font-semibold" : "text-muted/70"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      )}
      <div
        role="tabpanel"
        id={`${tabListId}-panel-${activeTab}`}
        aria-labelledby={`${tabListId}-tab-${activeTab}`}
      >
        {activeTab === "all" && (
          <div className="flex flex-col gap-16 sm:gap-24">
            {structuredYears.map(({ year, photos }, yearIndex) => (
              <section key={year}>
                <h2 className="mb-8 border-b border-line/70 pb-3.5 editorial-label text-muted font-medium">
                  {year} — {photos.length}{" "}
                  {photos.length === 1 ? "photograph" : "photographs"}
                </h2>
                <PhotoGrid photos={photos} prioritizeFirst={yearIndex === 0} />
              </section>
            ))}
            {undatedPhotos.length > 0 && (
              <section key="undated-section">
                <div className="mb-8 flex flex-col gap-1.5 border-b border-line/70 pb-3.5 sm:flex-row sm:items-baseline sm:justify-between">
                  <h2 className="editorial-label text-ink font-medium flex items-center gap-2">
                    <span>Undated Archive</span>
                    <span className="text-muted">—</span>
                    <span className="text-muted font-normal">
                      {undatedPhotos.length}{" "}
                      {undatedPhotos.length === 1
                        ? "photograph"
                        : "photographs"}
                    </span>
                  </h2>
                  <span className="editorial-label text-muted/80">
                    EXIF capture date unavailable
                  </span>
                </div>
                <PhotoGrid
                  photos={undatedPhotos}
                  prioritizeFirst={structuredYears.length === 0}
                />
              </section>
            )}
          </div>
        )}
        {selectedYearGroup && (
          <section key={selectedYearGroup.year}>
            <h2 className="mb-8 border-b border-line/70 pb-3.5 editorial-label text-muted font-medium">
              {selectedYearGroup.year} — {selectedYearGroup.photos.length}{" "}
              {selectedYearGroup.photos.length === 1
                ? "photograph"
                : "photographs"}
            </h2>
            <PhotoGrid photos={selectedYearGroup.photos} />
          </section>
        )}
        {activeTab === "lost" && (
          <section key="undated-tab">
            <div className="mb-8 rounded-lg border border-line bg-surface/80 p-4 sm:p-5 shadow-xs backdrop-blur-xs">
              <div className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:justify-between">
                <div>
                  <h2 className="text-base font-serif text-ink flex items-center gap-2">
                    <span>Undated Archive</span>
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-muted">
                    These photographs don&apos;t have EXIF capture timestamps
                    preserved, so they couldn&apos;t be placed into a specific
                    year.
                  </p>
                </div>
                <span className="shrink-0 text-xs font-medium tabular-nums text-muted self-start sm:self-auto">
                  {undatedPhotos.length}{" "}
                  {undatedPhotos.length === 1 ? "photograph" : "photographs"}
                </span>
              </div>
            </div>
            <PhotoGrid photos={undatedPhotos} />
          </section>
        )}
      </div>
    </div>
  );
}
