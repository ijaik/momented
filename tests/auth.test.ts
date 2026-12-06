import { describe, expect, it, mock } from "bun:test";
import { SignJWT } from "jose";
import { NextRequest } from "next/server";

process.env.ADMIN_SESSION_SECRET =
  "this_is_a_secure_test_admin_session_secret_12345";
const mockSessions = new Map<
  string,
  { id: string; expires_at: string; ip_address: string | null }
>();
mock.module("@/lib/db/supabase-admin", () => ({
  getAdminDb: () => ({
    from: (table: string) => {
      if (table !== "admin_sessions") throw new Error("Unexpected table");
      return {
        insert: (row: {
          expires_at: string;
          ip_address?: string | null;
          user_agent?: string | null;
        }) => {
          const id = `session-${Date.now()}-${Math.random().toString(36).slice(2)}`;
          mockSessions.set(id, {
            id,
            expires_at: row.expires_at,
            ip_address: row.ip_address || null,
          });
          return {
            select: () => ({
              single: async () => ({
                data: { id },
                error: null,
              }),
            }),
          };
        },
        select: () => ({
          eq: (_col: string, val: string) => ({
            gt: (_expCol: string, expVal: string) => ({
              maybeSingle: async () => {
                const s = mockSessions.get(val);
                if (s && s.expires_at > expVal) {
                  return { data: s, error: null };
                }
                return { data: null, error: null };
              },
            }),
          }),
        }),
        delete: () => ({
          eq: async (_: string, val: string) => {
            mockSessions.delete(val);
            return { error: null };
          },
          lt: async (_: string, cutoff: string) => {
            for (const [id, session] of mockSessions.entries()) {
              if (session.expires_at < cutoff) mockSessions.delete(id);
            }
            return { error: null };
          },
          not: async () => {
            mockSessions.clear();
            return { error: null };
          },
        }),
      };
    },
  }),
}));
const {
  createAdminSession,
  parseAdminToken,
  isValidAdminToken,
  invalidateAdminSession,
  invalidateAllAdminSessions,
  SESSION_COOKIE,
} = await import("@/lib/auth/auth");
const { proxy } = await import("@/proxy");
describe("Database-Backed Admin Session Management", () => {
  it("creates a stateful session and signs a valid JWT", async () => {
    const token = await createAdminSession({ ip: "192.168.1.1" });
    expect(typeof token).toBe("string");
    const parsed = await parseAdminToken(token);
    expect(parsed).not.toBeNull();
    expect(parsed?.sessionId).toBeDefined();
    const isValid = await isValidAdminToken(token);
    expect(isValid).toBe(true);
  });
  it("defends against leaked ADMIN_SESSION_SECRET: forged JWT without DB session is rejected", async () => {
    const secret = new TextEncoder().encode(process.env.ADMIN_SESSION_SECRET);
    const forgedToken = await new SignJWT({
      admin: true,
      sessionId: "00000000-0000-0000-0000-000000000000",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("momented")
      .setAudience("momented-admin")
      .setIssuedAt()
      .setExpirationTime("100y")
      .sign(secret);
    const parsed = await parseAdminToken(forgedToken);
    expect(parsed?.sessionId).toBe("00000000-0000-0000-0000-000000000000");
    const isValid = await isValidAdminToken(forgedToken);
    expect(isValid).toBe(false);
  });
  it("rejects legacy stateless tokens lacking sessionId", async () => {
    const secret = new TextEncoder().encode(process.env.ADMIN_SESSION_SECRET);
    const legacyToken = await new SignJWT({ admin: true })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("momented")
      .setAudience("momented-admin")
      .setIssuedAt()
      .setExpirationTime("7d")
      .sign(secret);
    const parsed = await parseAdminToken(legacyToken);
    expect(parsed).toBeNull();
    const isValid = await isValidAdminToken(legacyToken);
    expect(isValid).toBe(false);
  });
  it("invalidates a specific session upon single-device logout", async () => {
    const token = await createAdminSession({ ip: "10.0.0.1" });
    const parsed = await parseAdminToken(token);
    expect(parsed?.sessionId).toBeDefined();
    if (!parsed?.sessionId)
      throw new Error("Parsed token sessionId is undefined");
    const isValidBefore = await isValidAdminToken(token);
    expect(isValidBefore).toBe(true);
    await invalidateAdminSession(parsed.sessionId);
    const isValidAfter = await isValidAdminToken(token);
    expect(isValidAfter).toBe(false);
  });
  it("invalidates all sessions upon global logout ('Logout from all devices')", async () => {
    const phoneToken = await createAdminSession({ ip: "phone-ip" });
    const laptopToken = await createAdminSession({ ip: "laptop-ip" });
    expect(await isValidAdminToken(phoneToken)).toBe(true);
    expect(await isValidAdminToken(laptopToken)).toBe(true);
    await invalidateAllAdminSessions();
    expect(await isValidAdminToken(phoneToken)).toBe(false);
    expect(await isValidAdminToken(laptopToken)).toBe(false);
  });
  it("rejects expired database sessions", async () => {
    const expiredId = "expired-session-id";
    mockSessions.set(expiredId, {
      id: expiredId,
      expires_at: new Date(Date.now() - 1000).toISOString(), // expired 1s ago
      ip_address: null,
    });
    const secret = new TextEncoder().encode(process.env.ADMIN_SESSION_SECRET);
    const token = await new SignJWT({ admin: true, sessionId: expiredId })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("momented")
      .setAudience("momented-admin")
      .setIssuedAt()
      .setExpirationTime("7d")
      .sign(secret);
    const isValid = await isValidAdminToken(token);
    expect(isValid).toBe(false);
  });
});
describe("Admin Proxy Session Validation", () => {
  it("redirects revoked DB session tokens from /admin to /admin/login and clears the cookie", async () => {
    const token = await createAdminSession({ ip: "10.0.0.2" });
    const parsed = await parseAdminToken(token);
    if (!parsed?.sessionId) throw new Error("Missing sessionId");
    await invalidateAdminSession(parsed.sessionId);
    const req = new NextRequest("http://localhost:3000/admin", {
      headers: { cookie: `${SESSION_COOKIE}=${token}` },
    });
    const res = await proxy(req);
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get("location") ?? "").pathname).toBe(
      "/admin/login",
    );
    expect(res.cookies.get(SESSION_COOKIE)?.value).toBe("");
  });
  it("keeps revoked DB session tokens on /admin/login and clears the stale cookie", async () => {
    const token = await createAdminSession({ ip: "10.0.0.3" });
    const parsed = await parseAdminToken(token);
    if (!parsed?.sessionId) throw new Error("Missing sessionId");
    await invalidateAdminSession(parsed.sessionId);
    const req = new NextRequest("http://localhost:3000/admin/login", {
      headers: { cookie: `${SESSION_COOKIE}=${token}` },
    });
    const res = await proxy(req);
    expect(res.status).toBe(200);
    expect(res.cookies.get(SESSION_COOKIE)?.value).toBe("");
  });
  it("allows valid active sessions into /admin and redirects them away from /admin/login", async () => {
    const token = await createAdminSession({ ip: "10.0.0.4" });
    const adminReq = new NextRequest("http://localhost:3000/admin", {
      headers: { cookie: `${SESSION_COOKIE}=${token}` },
    });
    const adminRes = await proxy(adminReq);
    expect(adminRes.status).toBe(200);
    const loginReq = new NextRequest("http://localhost:3000/admin/login", {
      headers: { cookie: `${SESSION_COOKIE}=${token}` },
    });
    const loginRes = await proxy(loginReq);
    expect(loginRes.status).toBe(307);
    expect(new URL(loginRes.headers.get("location") ?? "").pathname).toBe(
      "/admin",
    );
  });
});
