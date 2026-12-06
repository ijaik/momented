import type { Metadata } from "next";
import { Suspense } from "react";
import ToastProvider from "@/components/ui/ToastProvider";
import { verifyAdminSession } from "@/lib/auth/auth";
import {
  getAdminCalendarCollections,
  getAdminCollections,
  getAdminPhotos,
  getAdminRuleCollections,
  getAdminSeries,
} from "@/lib/db/admin";
import DashboardTabs from "./_components/DashboardTabs";
export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};
function AdminStudioSkeleton() {
  return (
    <main
      aria-busy="true"
      aria-label="Loading Studio workspace"
      className="mx-auto w-full max-w-360 px-5 py-12 sm:px-8 lg:px-12 md:py-16 animate-pulse"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-line/70 pb-6">
        <div className="space-y-2">
          <div className="h-7 w-44 rounded-xs bg-soft" />
          <div className="h-3.5 w-40 rounded-xs bg-soft" />
        </div>
        <div className="flex gap-2">
          <div className="h-8 w-20 rounded-full bg-soft" />
          <div className="h-8 w-36 rounded-full bg-soft" />
        </div>
      </div>
      <div className="mt-8 h-11 w-full max-w-md rounded-full bg-soft/70" />
      <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-52 rounded-2xl bg-soft/70" />
        <div className="h-52 rounded-2xl bg-soft/70" />
        <div className="h-52 rounded-2xl bg-soft/70" />
      </div>
    </main>
  );
}
async function AdminStudioContent() {
  await verifyAdminSession();
  const [photos, collections, rules, calendars, series] = await Promise.all([
    getAdminPhotos(),
    getAdminCollections(),
    getAdminRuleCollections(),
    getAdminCalendarCollections(),
    getAdminSeries(),
  ]);
  return (
    <DashboardTabs
      photos={photos}
      collections={collections}
      rules={rules}
      calendars={calendars}
      series={series}
    />
  );
}
export default function AdminDashboard() {
  return (
    <>
      <ToastProvider />
      <Suspense fallback={<AdminStudioSkeleton />}>
        <AdminStudioContent />
      </Suspense>
    </>
  );
}
