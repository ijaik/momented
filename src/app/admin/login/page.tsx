import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  formatLockoutMessage,
  getGlobalLoginLockout,
} from "@/lib/auth/rateLimit";
import LoginForm from "./LoginForm";
export const metadata: Metadata = {
  title: "Admin Login",
  robots: { index: false, follow: false },
};
function LoginCardSkeleton() {
  return (
    <main
      aria-busy="true"
      aria-label="Loading sign in"
      className="flex min-h-screen items-center justify-center bg-paper px-6 py-16"
    >
      <div className="w-full max-w-sm rounded-2xl border border-line/70 bg-surface/85 p-8 sm:p-9 shadow-[0_4px_24px_rgba(0,0,0,0.04)] animate-pulse">
        <div className="flex flex-col items-center gap-3">
          <div className="h-7 w-28 rounded-xs bg-soft" />
          <div className="h-6 w-20 rounded-xs bg-soft" />
          <div className="h-3.5 w-36 rounded-xs bg-soft" />
        </div>
        <div className="mt-8 space-y-5">
          <div className="h-11 w-full rounded-xl bg-soft" />
          <div className="h-10 w-full rounded-full bg-soft" />
        </div>
      </div>
    </main>
  );
}
async function LoginPageContent() {
  await connection();
  const initialRetryAfterSeconds = await getGlobalLoginLockout();
  return (
    <LoginForm
      initialRetryAfterSeconds={initialRetryAfterSeconds}
      initialError={
        initialRetryAfterSeconds > 0
          ? formatLockoutMessage(initialRetryAfterSeconds)
          : undefined
      }
    />
  );
}
export default function LoginPage() {
  return (
    <Suspense fallback={<LoginCardSkeleton />}>
      <LoginPageContent />
    </Suspense>
  );
}
