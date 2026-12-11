/**
 * Spaces out calls so they start at least `minIntervalMs` apart, one at a
 * time in arrival order. Open Library asks identified apps to stay under
 * about 3 requests per second; this keeps us comfortably below that.
 */
export class AbortedError extends Error {
  constructor() {
    super("The request was cancelled.");
    this.name = "AbortError";
  }
}

type Clock = { now: () => number; sleep: (ms: number) => Promise<void> };

const realClock: Clock = {
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

export function createThrottle(minIntervalMs: number, clock: Clock = realClock) {
  let queue: Promise<unknown> = Promise.resolve();
  let lastStart = -Infinity;

  /**
   * Runs `task` when its turn comes. If `signal` is aborted while waiting,
   * the task is skipped (so cancelled searches don't use up a turn).
   */
  return function schedule<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    const turn = queue.then(async () => {
      const wait = lastStart + minIntervalMs - clock.now();
      if (wait > 0) await clock.sleep(wait);
      if (signal?.aborted) throw new AbortedError();
      lastStart = clock.now();
    });
    // The next caller waits for this turn to start, whether it succeeds or not.
    queue = turn.catch(() => undefined);
    return turn.then(task);
  };
}
