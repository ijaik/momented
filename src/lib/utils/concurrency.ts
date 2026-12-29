export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T, index: number, signal: AbortSignal) => Promise<R>,
): Promise<R[]> {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError("limit must be a positive integer");
  }
  const controller = new AbortController();
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  let hasError = false;
  let firstError: unknown;
  async function worker() {
    while (!controller.signal.aborted && nextIndex < items.length) {
      const index = nextIndex++;
      try {
        results[index] = await task(items[index], index, controller.signal);
      } catch (err) {
        if (!hasError) {
          hasError = true;
          firstError = err;
          controller.abort(err);
        }
        return;
      }
    }
  }
  const poolSize = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: poolSize }, worker));
  if (hasError) throw firstError;
  return results;
}
