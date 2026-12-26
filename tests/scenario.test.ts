import { describe, expect, it } from "vitest";
import {
  checkMoves,
  createEngine,
  effectiveAvailability,
  isSunday,
  schoolEventKeys,
  slotKey,
  validateState,
} from "../lib/engine";
import { createScenario } from "../lib/scenario";

const state = createScenario();
const engine = createEngine(state);

describe("demo scenario", () => {
  it("has the planned size and is valid", () => {
    expect(validateState(state)).toEqual([]);
    expect(state.programmes).toHaveLength(4);
    expect(state.exams).toHaveLength(12);
    expect(state.candidates).toHaveLength(24);
    expect(state.scribes).toHaveLength(40);
    expect(state.schools).toHaveLength(4);
  });

  it("starts from a timetable that already follows the hard rules", () => {
    for (const exam of state.exams) {
      expect(isSunday(exam.date)).toBe(false);
      expect(state.settings.holidays).not.toContain(exam.date);
      // Take the exam out, then put it back: its own slot must be allowed.
      const others = { ...state, exams: state.exams.map((e) => (e.id === exam.id ? { ...e, locked: false, date: "2027-01-01" } : e)) };
      expect(checkMoves(others, [{ examId: exam.id, toDate: exam.date, toSlot: exam.slot }])).toEqual([]);
    }
  });

  it("starts with at least 5 sittings that have no scribe", () => {
    expect(engine.coverage().counts.noScribe).toBeGreaterThanOrEqual(5);
  });

  it("has unknown availability in the exam slots", () => {
    const keys = schoolEventKeys(state);
    const unknown = state.exams.flatMap((e) =>
      state.scribes.filter((s) => effectiveAvailability(s, slotKey(e.date, e.slot), keys).status === "unknown"),
    );
    expect(unknown.length).toBeGreaterThan(0);
  });

  it("can be fixed with 1 or 2 moves", () => {
    const [best] = engine.findSmallestFix().plans;
    expect(best.moves.length).toBeGreaterThanOrEqual(1);
    expect(best.moves.length).toBeLessThanOrEqual(2);
    expect(best.after.noScribe).toBe(0);
  });
});
