import type { Metadata } from "next";
import NotFoundContent from "@/components/ui/NotFoundContent";

export const metadata: Metadata = {
  title: "Page Not Found",
  robots: { index: false, follow: false },
};
export default function MainNotFound() {
  return <NotFoundContent />;
}
