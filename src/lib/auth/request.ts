import "server-only";
import { headers } from "next/headers";

const IP_PATTERN =
  /^(?:(?:\d{1,3}\.){3}\d{1,3}|(?:[0-9a-fA-F]{1,4}:){1,7}[0-9a-fA-F]{1,4}|::1)$/;
export function extractClientIp(headerStore: {
  get(name: string): string | null;
}): string {
  const trustedIp =
    headerStore.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    headerStore.get("cf-connecting-ip")?.trim();
  if (trustedIp && trustedIp !== "unknown" && IP_PATTERN.test(trustedIp))
    return trustedIp;
  const standardIp =
    headerStore.get("x-real-ip")?.trim() ||
    headerStore.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (standardIp && standardIp !== "unknown" && IP_PATTERN.test(standardIp))
    return standardIp;
  return "127.0.0.1";
}
export async function getClientIp(): Promise<string> {
  try {
    const headerStore = await headers();
    return extractClientIp(headerStore);
  } catch {
    return "127.0.0.1";
  }
}
