import { describe, expect, it } from "bun:test";
import bcrypt from "bcryptjs";
import { loginAction, logoutAllAction } from "@/actions/auth";
import { getDownloadUrlAction } from "@/actions/download";
import { deleteCloudinaryAssetAction, editPhotoAction } from "@/actions/photos";
import {
  checkRateLimit,
  clearGlobalLoginFailures,
  clearGlobalLoginLockoutForTest,
  formatLockoutMessage,
  GLOBAL_LOGIN_LOCKOUT_MS,
  GLOBAL_LOGIN_MAX_FAILURES,
  getGlobalLoginLockout,
  recordGlobalLoginFailure,
} from "@/lib/auth/rateLimit";
import {
  isCloudinaryPublicIdInFolder,
  parsePhotoEditInput,
  sanitizeExifFields,
} from "@/lib/utils/validation";

describe("Security & Rate Limiting", () => {
  it("allows requests under the rate limit threshold", async () => {
    const key = `test-user-${Date.now()}`;
    const res = await checkRateLimit(key);
    expect(res.limited).toBe(false);
    expect(res.retryAfterSeconds).toBe(0);
  });
  it("enforces global 1-hour lockout after 5 wrong passwords and preserves active lock on clearGlobalLoginFailures", async () => {
    expect(GLOBAL_LOGIN_MAX_FAILURES).toBe(5);
    expect(GLOBAL_LOGIN_LOCKOUT_MS).toBe(60 * 60 * 1000);
    clearGlobalLoginLockoutForTest();
    try {
      for (let i = 0; i < GLOBAL_LOGIN_MAX_FAILURES - 1; i++) {
        const res = await recordGlobalLoginFailure();
        expect(res.lockedOut).toBe(false);
        expect(res.retryAfterSeconds).toBe(0);
      }
      // Clearing partial failures resets the count before lockout trips.
      await clearGlobalLoginFailures();
      for (let i = 0; i < GLOBAL_LOGIN_MAX_FAILURES - 1; i++) {
        const res = await recordGlobalLoginFailure();
        expect(res.lockedOut).toBe(false);
      }
      const tripping = await recordGlobalLoginFailure();
      expect(tripping.lockedOut).toBe(true);
      expect(tripping.retryAfterSeconds).toBeGreaterThan(3590);
      expect(tripping.retryAfterSeconds).toBeLessThanOrEqual(3600);
      const lockout = await getGlobalLoginLockout();
      expect(lockout).toBeGreaterThan(3590);
      expect(lockout).toBeLessThanOrEqual(3600);
      const whileLocked = await recordGlobalLoginFailure();
      expect(whileLocked.lockedOut).toBe(true);
      expect(whileLocked.retryAfterSeconds).toBeGreaterThan(0);
      expect(whileLocked.retryAfterSeconds).toBeLessThanOrEqual(lockout);
      // Successful login racing with failure #5 must not wipe an active lock.
      await clearGlobalLoginFailures();
      expect(await getGlobalLoginLockout()).toBeGreaterThan(0);
    } finally {
      clearGlobalLoginLockoutForTest();
    }
    expect(await getGlobalLoginLockout()).toBe(0);
  });
  it("formats lockout retry durations cleanly", () => {
    expect(formatLockoutMessage(3600)).toBe(
      "Too many attempts. Try again in 1 hour.",
    );
    expect(formatLockoutMessage(120)).toBe(
      "Too many attempts. Try again in 2 minutes.",
    );
    expect(formatLockoutMessage(1)).toBe(
      "Too many attempts. Try again in 1 minute.",
    );
  });
  it("uses Upstash Redis pttl/eval/del with allow-key-locking and falls back on error", async () => {
    const origUrl = process.env.UPSTASH_REDIS_REST_URL;
    const origToken = process.env.UPSTASH_REDIS_REST_TOKEN;
    const origFetch = globalThis.fetch;
    const commands: unknown[][] = [];
    const responses: Response[] = [
      Response.json([{ result: -2 }]),
      Response.json([{ result: 3599500 }]),
      Response.json([{ result: [0, 0] }]),
      Response.json([{ result: [1, 3600000] }]),
      Response.json([{ result: 1 }]),
      Response.json({ error: "ERR simulated" }, { status: 500 }),
    ];
    process.env.UPSTASH_REDIS_REST_URL = "https://mock.upstash.test";
    process.env.UPSTASH_REDIS_REST_TOKEN = "mock-token";
    globalThis.fetch = (async (
      _input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      // @upstash/redis auto-pipelines commands as a nested JSON array.
      const batch = JSON.parse(String(init?.body)) as unknown[][];
      commands.push(...batch);
      const next = responses.shift();
      if (!next) throw new Error("Unexpected extra Redis request");
      return next;
    }) as typeof fetch;
    clearGlobalLoginLockoutForTest();
    try {
      expect(await getGlobalLoginLockout()).toBe(0);
      expect(commands[0]).toEqual(["pttl", "rl:{login:global}:lock"]);
      expect(await getGlobalLoginLockout()).toBe(3600);
      expect(await recordGlobalLoginFailure()).toEqual({
        lockedOut: false,
        retryAfterSeconds: 0,
      });
      expect(commands[2][0]).toBe("eval");
      expect(String(commands[2][1])).toStartWith(
        "#!lua flags=allow-key-locking",
      );
      expect(commands[2].slice(2)).toEqual([
        2,
        "rl:{login:global}:lock",
        "rl:{login:global}:failures",
        5,
        3600000,
      ]);
      expect(await recordGlobalLoginFailure()).toEqual({
        lockedOut: true,
        retryAfterSeconds: 3600,
      });
      await clearGlobalLoginFailures();
      expect(commands[4]).toEqual(["del", "rl:{login:global}:failures"]);
      // Redis HTTP error falls back to idle in-memory state instead of throwing.
      expect(await getGlobalLoginLockout()).toBe(0);
    } finally {
      globalThis.fetch = origFetch;
      if (origUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
      else process.env.UPSTASH_REDIS_REST_URL = origUrl;
      if (origToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
      else process.env.UPSTASH_REDIS_REST_TOKEN = origToken;
      clearGlobalLoginLockoutForTest();
    }
  });
  it("loginAction rejects even the correct admin password while locked out", async () => {
    const origHash = process.env.ADMIN_PASSWORD_HASH;
    process.env.ADMIN_PASSWORD_HASH = bcrypt.hashSync("correct-password", 4);
    clearGlobalLoginLockoutForTest();
    try {
      for (let i = 0; i < GLOBAL_LOGIN_MAX_FAILURES; i++) {
        await recordGlobalLoginFailure();
      }
      const formData = new FormData();
      formData.set("password", "correct-password");
      const res = await loginAction({}, formData);
      expect(res.lockedOut).toBe(true);
      expect(res.retryAfterSeconds).toBeGreaterThan(3590);
      expect(res.retryAfterSeconds).toBeLessThanOrEqual(3600);
      expect(res.error).toBe("Too many attempts. Try again in 1 hour.");
    } finally {
      if (origHash === undefined) delete process.env.ADMIN_PASSWORD_HASH;
      else process.env.ADMIN_PASSWORD_HASH = origHash;
      clearGlobalLoginLockoutForTest();
    }
  });
});
describe("Download Server Action Protections", () => {
  it("rejects non-Cloudinary or malicious URLs", async () => {
    const fakePhotoId = "00000000-0000-0000-0000-000000000001";
    expect(
      getDownloadUrlAction({
        photoId: fakePhotoId,
        cloudinaryUrl: "javascript:alert(1)",
      }),
    ).rejects.toThrow("Invalid Cloudinary URL");
    expect(
      getDownloadUrlAction({
        photoId: fakePhotoId,
        cloudinaryUrl: "https://evil-site.com/malicious.jpg",
      }),
    ).rejects.toThrow("Invalid Cloudinary URL");
    expect(
      getDownloadUrlAction({
        photoId: fakePhotoId,
        cloudinaryUrl:
          "https://res.cloudinary.com/attacker-cloud/image/upload/malicious.jpg",
      }),
    ).rejects.toThrow("Invalid Cloudinary URL");
    expect(
      getDownloadUrlAction({
        photoId: "invalid-uuid-string",
        cloudinaryUrl:
          "https://res.cloudinary.com/momented/image/upload/sample.jpg",
      }),
    ).rejects.toThrow("Invalid photo ID.");
  });
});
describe("Admin Auth Gates & Photo Validation", () => {
  const validPhotoId = "00000000-0000-4000-8000-000000000001";
  it("rejects unauthenticated logoutAllAction, editPhotoAction, and deleteCloudinaryAssetAction calls", async () => {
    expect(logoutAllAction()).rejects.toThrow();
    expect(
      editPhotoAction(validPhotoId, "Valid Title", "", [], []),
    ).rejects.toThrow();
    expect(
      deleteCloudinaryAssetAction("momented-dev/sample"),
    ).rejects.toThrow();
  });
  it("isCloudinaryPublicIdInFolder enforces folder prefix and safe characters", () => {
    expect(
      isCloudinaryPublicIdInFolder("momented-dev/abc_123", "momented-dev"),
    ).toBe(true);
    expect(
      isCloudinaryPublicIdInFolder("other-folder/abc_123", "momented-dev"),
    ).toBe(false);
    expect(
      isCloudinaryPublicIdInFolder("momented-dev/a..b", "momented-dev"),
    ).toBe(false);
    expect(isCloudinaryPublicIdInFolder(null, "momented-dev")).toBe(false);
  });
  it("parsePhotoEditInput rejects blank/whitespace titles and trims valid text", () => {
    expect(() =>
      parsePhotoEditInput({
        id: validPhotoId,
        title: "   ",
        description: "",
        collectionIds: [],
        ruleIds: [],
      }),
    ).toThrow("Title is required.");
    expect(
      parsePhotoEditInput({
        id: validPhotoId,
        title: "  Golden Light  ",
        description: "  Evening walk  ",
        collectionIds: [],
        ruleIds: [],
      }),
    ).toEqual({
      title: "Golden Light",
      description: "Evening walk",
      collectionIds: [],
      ruleIds: [],
    });
  });
  it("sanitizeExifFields drops invalid zero/negative ISO and empty/non-numeric focal length", () => {
    expect(sanitizeExifFields({ FocalLength: "auto", ISO: 0 })).toEqual({
      focalLength: null,
      iso: null,
    });
    expect(
      sanitizeExifFields({ FocalLength: "...", ISOSpeedRatings: -100 }),
    ).toEqual({
      focalLength: null,
      iso: null,
    });
    expect(
      sanitizeExifFields({ FocalLength: "35.0 mm", ISOSpeedRatings: "400" }),
    ).toEqual({
      focalLength: "35.0mm",
      iso: 400,
    });
  });
});
