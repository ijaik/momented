"use client";
import {
  type KeyboardEvent,
  type ReactNode,
  useId,
  useSyncExternalStore,
} from "react";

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
export interface CalendarTabItem {
  key: string;
  label: string;
  count: number;
  panel: ReactNode;
}
interface CalendarMonthViewProps {
  collectionTitle: string;
  tabs: CalendarTabItem[];
  defaultTab: string;
}
export default function CalendarMonthView({
  collectionTitle,
  tabs,
  defaultTab,
}: CalendarMonthViewProps) {
  const tabListId = useId();
  const validTabKeys = new Set(tabs.map((t) => t.key));
  const search = useSyncExternalStore(
    subscribeToPopState,
    getSearchSnapshot,
    getServerSearchSnapshot,
  );
  const paramTab = new URLSearchParams(search).get("tab");
  const activeTab =
    paramTab && validTabKeys.has(paramTab) ? paramTab : defaultTab;
  const handleTabChange = (key: string) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (key === "all") url.searchParams.delete("tab");
    else url.searchParams.set("tab", key);
    window.history.replaceState(null, "", url.toString());
    window.dispatchEvent(new Event("popstate"));
    document.getElementById(`${tabListId}-tab-${key}`)?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: "smooth",
    });
  };
  const onTabKeyDown = (
    e: KeyboardEvent<HTMLButtonElement>,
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
  const activePanel =
    tabs.find((t) => t.key === activeTab)?.panel ?? tabs[0]?.panel;
  return (
    <div className="flex flex-col">
      <div
        role="tablist"
        aria-label={`Filter ${collectionTitle} photographs by year`}
        className="anchor-tabs mb-10 -mt-2 flex gap-7 sm:gap-9 overflow-x-auto overflow-y-hidden border-b border-line/70"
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
              className={`anchor-tab relative whitespace-nowrap pb-3.5 text-xs sm:text-sm font-medium uppercase tracking-wider transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink ${
                isActive
                  ? "text-ink font-semibold"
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
      <div
        role="tabpanel"
        id={`${tabListId}-panel-${activeTab}`}
        aria-labelledby={`${tabListId}-tab-${activeTab}`}
      >
        {activePanel}
      </div>
    </div>
  );
}
