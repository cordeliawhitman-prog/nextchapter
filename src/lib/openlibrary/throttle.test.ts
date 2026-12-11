import { describe, expect, it } from "vitest";
import { AbortedError, createThrottle } from "@/lib/openlibrary/throttle";
import { TtlCache } from "@/lib/openlibrary/ttl-cache";

/** A fake clock: sleeping just moves time forward, so tests run instantly. */
function fakeClock() {
  let time = 1000;
  return {
    now: () => time,
    sleep: async (ms: number) => {
      time += ms;
    },
    advance: (ms: number) => {
      time += ms;
    },
  };
}

describe("createThrottle", () => {
  it("starts calls at least the interval apart, in order", async () => {
    const clock = fakeClock();
    const schedule = createThrottle(400, clock);
    const starts: [string, number][] = [];
    const task = (name: string) => () => {
      starts.push([name, clock.now()]);
      return Promise.resolve(name);
    };

    const results = await Promise.all([schedule(task("a")), schedule(task("b")), schedule(task("c"))]);
    expect(results).toEqual(["a", "b", "c"]);
    expect(starts).toEqual([
      ["a", 1000],
      ["b", 1400],
      ["c", 1800],
    ]);
  });

  it("doesn't wait when enough time has already passed", async () => {
    const clock = fakeClock();
    const schedule = createThrottle(400, clock);
    await schedule(async () => "first");
    clock.advance(1000);
    let startedAt = 0;
    await schedule(async () => {
      startedAt = clock.now();
    });
    expect(startedAt).toBe(2000);
  });

  it("skips a cancelled call without blocking the next one", async () => {
    const clock = fakeClock();
    const schedule = createThrottle(400, clock);
    const controller = new AbortController();
    const first = schedule(async () => "first");
    const cancelled = schedule(async () => "never", controller.signal);
    controller.abort();
    const third = schedule(async () => "third");

    await expect(first).resolves.toBe("first");
    await expect(cancelled).rejects.toBeInstanceOf(AbortedError);
    await expect(third).resolves.toBe("third");
  });

  it("keeps going after a task fails", async () => {
    const schedule = createThrottle(400, fakeClock());
    await expect(schedule(async () => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    await expect(schedule(async () => "ok")).resolves.toBe("ok");
  });
});

describe("TtlCache", () => {
  it("returns values until they expire", () => {
    const clock = fakeClock();
    const cache = new TtlCache<string>(1000, 10, clock.now);
    cache.set("q", "results");
    clock.advance(999);
    expect(cache.get("q")).toBe("results");
    clock.advance(1);
    expect(cache.get("q")).toBeUndefined();
  });

  it("drops the least recently used entry when full", () => {
    const cache = new TtlCache<number>(60_000, 2);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.get("a"); // "a" is now the most recently used
    cache.set("c", 3);
    expect(cache.get("a")).toBe(1);
    expect(cache.get("b")).toBeUndefined();
    expect(cache.size).toBe(2);
  });
});
