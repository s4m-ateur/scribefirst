import { describe, expect, it } from "vitest";
import {
  checkMoves,
  createEngine,
  effectiveAvailability,
  isSecondSaturday,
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

  it("gives every person a unique display name", () => {
    const names = [...state.scribes, ...state.candidates].map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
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

  it("treats second Saturdays as holidays", () => {
    expect(["2027-02-06", "2027-02-13", "2027-02-20", "2027-05-08", "2027-02-10"].map(isSecondSaturday)).toEqual([
      false, true, false, true, false,
    ]);
    expect(state.settings.holidays).toContain("2027-02-13");
    expect(checkMoves(state, [{ examId: "com-2", toDate: "2027-02-13", toSlot: "AM" }]).map((v) => v.code)).toEqual([
      "holiday",
    ]);
  });

  // These numbers are the story the demo tells. If one changes, check the README and the video too.
  it.each([
    ["now", 0, { covered: 34, waiting: 6, noScribe: 7 }],
    ["up to 1 move", 1, { covered: 39, waiting: 6, noScribe: 2 }],
    ["up to 2 moves", 2, { covered: 44, waiting: 3, noScribe: 0 }],
  ])("keeps the demo counts: %s", (_, moves, expected) => {
    const plan = engine.bestWithMoves(moves);
    expect(plan.after).toMatchObject(expected);
    expect(plan.moves.length).toBeLessThanOrEqual(moves);

    const sittings = state.candidates.reduce((sum, c) => sum + c.examIds.length, 0);
    expect(sittings).toBe(47);
    expect(plan.after.total).toBe(sittings);
    expect(plan.after.covered + plan.after.waiting + plan.after.noScribe).toBe(sittings);
  });
});
