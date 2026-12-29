import { describe, expect, it } from "bun:test";
import { mapWithConcurrency } from "@/lib/utils/concurrency";

describe("mapWithConcurrency", () => {
  it("caps active concurrency and preserves input order", async () => {
    let active = 0;
    let maxActive = 0;
    const delays = [40, 10, 30, 5, 20];
    const results = await mapWithConcurrency(delays, 2, async (delay, idx) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await Bun.sleep(delay);
      active -= 1;
      return idx * 10;
    });
    expect(maxActive).toBe(2);
    expect(results).toEqual([0, 10, 20, 30, 40]);
  });
  it("aborts signal, skips unqueued items, and waits for active workers before rejecting", async () => {
    const started: number[] = [];
    const settled: number[] = [];
    let abortedSeen = false;
    const failure = new Error("slide-failed");
    await expect(
      mapWithConcurrency([0, 1, 2, 3, 4], 2, async (item, _idx, signal) => {
        started.push(item);
        if (item === 0) {
          await Bun.sleep(10);
          throw failure;
        }
        await Bun.sleep(40);
        if (signal.aborted) abortedSeen = true;
        settled.push(item);
        return item;
      }),
    ).rejects.toBe(failure);
    expect(started).toEqual([0, 1]);
    expect(abortedSeen).toBe(true);
    expect(settled).toEqual([1]);
  });
  it("throws RangeError for invalid concurrency limits", async () => {
    await expect(mapWithConcurrency([1], 0, async (x) => x)).rejects.toThrow(
      RangeError,
    );
    await expect(mapWithConcurrency([1], 1.5, async (x) => x)).rejects.toThrow(
      RangeError,
    );
  });
});
