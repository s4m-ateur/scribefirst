import { describe, expect, it } from "vitest";
import { applyMoves, checkCoverage, explainSitting } from "../lib/engine";
import { formatDate, statusSentence } from "../lib/format";
import { createScenario } from "../lib/scenario";
import { parseState } from "../lib/schema";

const state = createScenario();

describe("reasons shown for a sitting", () => {
  it("add up to the scribes who fit", () => {
    for (const sitting of checkCoverage(state).sittings) {
      const r = explainSitting(state, sitting);
      expect(r.atSchoolEvent + r.otherwiseBusy + r.free + r.unknown).toBe(r.fitting);
      if (sitting.label !== "No scribe") expect(r.free + r.unknown).toBeGreaterThan(0);
    }
  });
});

describe("saved data", () => {
  const copy = () => structuredClone(state);

  it("accepts the scenario, also after a move", () => {
    expect(parseState(JSON.parse(JSON.stringify(state)))).toEqual(state);
    const moved = { ...state, exams: applyMoves(state.exams, [{ examId: "com-2", toDate: "2027-02-08", toSlot: "PM" }]) };
    expect(parseState(moved)).toEqual(moved);
  });

  it("rejects damaged data", () => {
    const longName = copy();
    longName.scribes[0].name = "x".repeat(201);
    const wrongExam = copy();
    wrongExam.candidates[0].examIds = ["nope"];
    const tooLong = copy();
    tooLong.exams[0].durationMin = 200;
    for (const bad of [null, {}, { ...state, exams: "none" }, longName, wrongExam, tooLong]) {
      expect(parseState(bad)).toBeNull();
    }
  });
});

describe("wording", () => {
  it("writes dates and the status line", () => {
    expect(formatDate("2027-02-08")).toBe("Mon 8 Feb");
    const counts = { total: 5, confirmed: 5, possible: 5, covered: 5, waiting: 0, noScribe: 0 };
    expect(statusSentence(counts)).toBe("All 5 exam sittings have a scribe");
    expect(statusSentence({ ...counts, noScribe: 1 })).toBe("1 of 5 exam sittings has no scribe");
    expect(statusSentence({ ...counts, waiting: 2 })).toBe("2 of 5 exam sittings still wait for a scribe to reply");
  });
});
