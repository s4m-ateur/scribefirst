import { describe, expect, it } from "vitest";
import { BENCHMARK_SEEDS, createBenchmarkCase, runBenchmarkCase } from "../lib/benchmark";
import { daysBetween, isSunday, validateState } from "../lib/engine";

// The generator is checked with seeds outside 1 to 50, so that its results were not seen while it was written.
describe("the benchmark's generator", () => {
  it("uses seeds 1 to 50, all of them", () => {
    expect(BENCHMARK_SEEDS).toHaveLength(50);
    expect(BENCHMARK_SEEDS[0]).toBe(1);
    expect(BENCHMARK_SEEDS[49]).toBe(50);
    expect(new Set(BENCHMARK_SEEDS).size).toBe(50);
  });

  it("gives the same timetable for the same seed", () => {
    expect(createBenchmarkCase(1001)).toEqual(createBenchmarkCase(1001));
    expect(createBenchmarkCase(1001)).not.toEqual(createBenchmarkCase(1002));
  });

  it.each([1001, 1002, 1003, 1004, 1005])("makes a draft that follows every timetable rule: seed %i", (seed) => {
    const state = createBenchmarkCase(seed);
    expect(validateState(state)).toEqual([]);
    for (const a of state.exams) {
      expect(isSunday(a.date) || state.settings.holidays.includes(a.date)).toBe(false);
      expect(state.exams.filter((b) => b.date === a.date && b.slot === a.slot).length).toBeLessThanOrEqual(state.settings.maxExamsPerSlot);
      const others = state.exams.filter((b) => b.programmeId === a.programmeId && b.id !== a.id);
      for (const b of others) expect(daysBetween(a.date, b.date)).toBeGreaterThanOrEqual(state.settings.minGapDays);
    }
  });

  it("never does worse with more moves allowed", () => {
    const { best } = runBenchmarkCase(1001);
    expect(best[1].noScribe).toBeLessThanOrEqual(best[0].noScribe);
    expect(best[2].noScribe).toBeLessThanOrEqual(best[1].noScribe);
    expect(new Set(best.map((c) => c.total)).size).toBe(1);
  });
});
