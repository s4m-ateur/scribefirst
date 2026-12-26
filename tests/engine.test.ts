import { describe, expect, it } from "vitest";
import {
  checkCoverage,
  checkMoves,
  createEngine,
  effectiveAvailability,
  findSmallestFix,
  fitsCandidate,
  fitsInSlot,
  getRulePack,
  schoolEventKeys,
  slotKey,
  validateState,
  type Availability,
  type Plan,
  type TimetableState,
} from "../lib/engine";
import { createScenario } from "../lib/scenario";
import { bruteAllowed, bruteBest, bruteCounts } from "./brute-force";
import { makeCandidate, makeExam, makeScribe, makeState, PACK, randomState, SETTINGS } from "./helpers";

const FREE: Availability = { status: "free", source: "calendar" };
const BUSY: Availability = { status: "busy", source: "calendar" };
const KEY = "2027-02-01|AM" as const;
const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);

const scoreOf = (plan: Plan) => ({
  noScribe: plan.after.noScribe,
  waiting: plan.after.waiting,
  moves: plan.moves.length,
  days: plan.totalDaysMoved,
});

describe("coverage", () => {
  it("beats a greedy match", () => {
    // Greedy gives c1 the first scribe it can use, s1, and leaves c2 with nobody.
    const state = makeState({
      candidates: [makeCandidate({ id: "c1" }), makeCandidate({ id: "c2", language: "English" })],
      scribes: [
        makeScribe({ id: "s1", languages: ["Hindi", "English"], availability: { [KEY]: FREE } }),
        makeScribe({ id: "s2", availability: { [KEY]: FREE } }),
      ],
    });
    const used = new Set<string>();
    let greedy = 0;
    for (const c of state.candidates) {
      const scribe = state.scribes.find((s) => !used.has(s.id) && fitsCandidate(s, c, PACK));
      if (scribe) {
        used.add(scribe.id);
        greedy++;
      }
    }
    expect(greedy).toBe(1);
    expect(checkCoverage(state).counts.covered).toBe(2);
  });

  it("never matches an ineligible scribe", () => {
    const misfits = [
      makeScribe({ id: "city", city: "Y", availability: { [KEY]: FREE } }),
      makeScribe({ id: "language", languages: ["English"], availability: { [KEY]: FREE } }),
      makeScribe({ id: "year", academicYear: 13, availability: { [KEY]: FREE } }),
      makeScribe({ id: "busy", availability: { [KEY]: BUSY } }),
    ];
    for (const scribe of misfits) {
      const { counts } = checkCoverage(makeState({ candidates: [makeCandidate({ id: "c1" })], scribes: [scribe] }));
      expect(counts.noScribe, scribe.id).toBe(1);
    }

    for (const state of [createScenario(), ...SEEDS.map(randomState)]) {
      const keys = schoolEventKeys(state);
      const used = new Set<string>();
      for (const s of checkCoverage(state).sittings) {
        expect(s.scribeId === null).toBe(s.label === "No scribe");
        if (s.scribeId === null) continue;
        const scribe = state.scribes.find((x) => x.id === s.scribeId)!;
        const candidate = state.candidates.find((x) => x.id === s.candidateId)!;
        const { status } = effectiveAvailability(scribe, s.slotKey, keys);
        if (s.label === "Covered") expect(fitsCandidate(scribe, candidate, getRulePack(state))).toBe(true);
        expect(status).toBe(s.label === "Covered" ? "free" : "unknown");
        expect(used.has(`${s.scribeId}|${s.slotKey}`), "one scribe named twice in a slot").toBe(false);
        used.add(`${s.scribeId}|${s.slotKey}`);
      }
    }
  });

  it("respects an upper limit in the rule pack", () => {
    const pack = { ...PACK, minYearsBelow: 2, maxYearsBelow: 3 };
    const candidate = makeCandidate({ id: "c1" });
    const fits = [9, 10, 11, 12].filter((academicYear) =>
      fitsCandidate(makeScribe({ id: "s", academicYear }), candidate, pack),
    );
    expect(fits).toEqual([10, 11]);
  });

  it("blocks every scribe in a school during a school event, even one marked free", () => {
    const state = createScenario();
    const event = state.schoolEvents[0];
    const key = slotKey(event.date, event.slot);
    const pupils = state.scribes.filter((s) => s.schoolId === event.schoolId);
    expect(pupils.length).toBeGreaterThan(0);
    for (const scribe of pupils) {
      expect(effectiveAvailability({ ...scribe, availability: { [key]: FREE } }, key, schoolEventKeys(state))).toEqual({
        status: "busy",
        source: "calendar",
      });
    }

    const small = makeState({
      candidates: [makeCandidate({ id: "c1" })],
      scribes: ["s1", "s2"].map((id) => makeScribe({ id, schoolId: "sch", availability: { [KEY]: FREE } })),
    });
    expect(checkCoverage(small).counts.noScribe).toBe(0);
    small.schoolEvents = [{ schoolId: "sch", date: "2027-02-01", slot: "AM", title: "Exam" }];
    expect(checkCoverage(small).counts.noScribe).toBe(1);
  });

  it("labels a sitting that depends on a reply as waiting", () => {
    const { counts, sittings } = checkCoverage(
      makeState({ candidates: [makeCandidate({ id: "c1" })], scribes: [makeScribe({ id: "s1" })] }),
    );
    expect(sittings[0].label).toBe("Waiting for reply");
    expect(counts).toMatchObject({ confirmed: 0, possible: 1, waiting: 1, noScribe: 0 });
  });

  it("names the unknown scribe to wait for, not one who already covers somebody", () => {
    // Only s1 can write for c2, but s1 already covers c1. A yes from s2 frees s1.
    const state = makeState({
      candidates: [makeCandidate({ id: "c1" }), makeCandidate({ id: "c2", language: "English" })],
      scribes: [
        makeScribe({ id: "s1", languages: ["Hindi", "English"], availability: { [KEY]: FREE } }),
        makeScribe({ id: "s2" }),
      ],
    });
    expect(checkCoverage(state).sittings.map((s) => [s.candidateId, s.label, s.scribeId])).toEqual([
      ["c1", "Covered", "s1"],
      ["c2", "Waiting for reply", "s2"],
    ]);
  });

  it("covers everyone who waits when each named scribe says yes", () => {
    for (const state of [createScenario(), ...SEEDS.map(randomState)]) {
      const { counts, sittings } = checkCoverage(state);
      const scribes = structuredClone(state.scribes);
      for (const s of sittings) {
        if (s.label !== "Waiting for reply") continue;
        scribes.find((x) => x.id === s.scribeId)!.availability[s.slotKey] = FREE;
      }
      expect(checkCoverage({ ...state, scribes }).counts.covered).toBe(counts.covered + counts.waiting);
    }
  });

  it("matches a brute-force count on 30 random cases", () => {
    for (const state of SEEDS.map(randomState)) {
      const { counts } = checkCoverage(state);
      expect(counts).toMatchObject(bruteCounts(state, state.exams));
      expect(counts.covered + counts.waiting + counts.noScribe).toBe(counts.total);
    }
  });

  it("never increases when a scribe becomes busy", () => {
    const check = (state: TimetableState) => {
      const before = checkCoverage(state).counts;
      const slots = new Set(state.exams.map((e) => slotKey(e.date, e.slot)));
      for (const key of slots) {
        for (const scribe of state.scribes) {
          const scribes = state.scribes.map((s) =>
            s.id === scribe.id ? { ...s, availability: { ...s.availability, [key]: BUSY } } : s,
          );
          const after = checkCoverage({ ...state, scribes }).counts;
          expect(after.confirmed).toBeLessThanOrEqual(before.confirmed);
          expect(after.possible).toBeLessThanOrEqual(before.possible);
        }
      }
    };
    [createScenario(), ...SEEDS.map(randomState)].forEach(check);
  });
});

describe("hard timetable rules", () => {
  const state = makeState({
    exams: [
      makeExam({ id: "e1" }),
      makeExam({ id: "e2", date: "2027-02-03" }),
      makeExam({ id: "x1", programmeId: "other", date: "2027-02-05" }),
      makeExam({ id: "x2", programmeId: "third", date: "2027-02-05" }),
      makeExam({ id: "shut", programmeId: "fourth", locked: true }),
    ],
    settings: { ...SETTINGS, windowEnd: "2027-02-10", holidays: ["2027-02-08"], minGapDays: 2 },
  });
  const codes = (examId: string, toDate: string, toSlot: "AM" | "PM" = "AM") =>
    checkMoves(state, [{ examId, toDate, toSlot }]).map((v) => v.code);

  it.each([
    ["shut", "2027-02-02", "locked"],
    ["e1", "2027-02-11", "outside_window"],
    ["e1", "2027-02-07", "sunday"],
    ["e1", "2027-02-08", "holiday"],
    ["e1", "2027-02-05", "slot_full"],
    ["e1", "2027-02-03", "programme_clash"],
    ["e1", "2027-02-02", "programme_gap"],
    ["e1", "2027-02-01", "no_change"],
    ["e1", "2027-02-30", "invalid_date"],
    ["nope", "2027-02-02", "unknown_exam"],
  ])("%s to %s breaks %s", (examId, date, code) => {
    expect(codes(examId, date)).toEqual([code]);
  });

  it("allows a legal move and a swap", () => {
    expect(codes("e1", "2027-02-06")).toEqual([]);
    expect(
      checkMoves(state, [
        { examId: "e1", toDate: "2027-02-03", toSlot: "AM" },
        { examId: "e2", toDate: "2027-02-01", toSlot: "AM" },
      ]),
    ).toEqual([]);
  });

  it("rejects an exam whose extra time does not fit the slot", () => {
    expect(fitsInSlot(180)).toBe(true);
    expect(fitsInSlot(181)).toBe(false);
    const long = makeState({ exams: [makeExam({ id: "e1", durationMin: 210 })] });
    expect(validateState(long)).toHaveLength(1);
    expect(() => checkCoverage(long)).toThrow(/extra time/);
  });
});

describe("smallest fix", () => {
  it("never returns a plan that breaks a hard rule", () => {
    let plans = 0;
    for (const state of [createScenario(), ...SEEDS.map(randomState)]) {
      for (const plan of findSmallestFix(state).plans) {
        plans++;
        expect(checkMoves(state, plan.moves)).toEqual([]);
        expect(bruteAllowed(state, plan.moves)).toBe(true);
      }
    }
    expect(plans).toBeGreaterThan(0);
  });

  it.each(SEEDS)("single-move result equals brute force, case %i", (seed) => {
    const state = randomState(seed);
    expect(scoreOf(createEngine(state).bestWithMoves(1))).toEqual(bruteBest(state, 1));
  });

  it.each(SEEDS.slice(0, 10))("two-move result equals brute force, case %i", (seed) => {
    const state = randomState(seed);
    expect(scoreOf(createEngine(state).bestWithMoves(2))).toEqual(bruteBest(state, 2));
  });

  it("finds a swap that no single move can do", () => {
    // One exam fits each slot, and only two slots exist in the window.
    const state = makeState({
      exams: [makeExam({ id: "e1" }), makeExam({ id: "x1", programmeId: "other", slot: "PM" })],
      candidates: [
        makeCandidate({ id: "c1" }),
        makeCandidate({ id: "c2", programmeId: "other", examIds: ["x1"], language: "English" }),
      ],
      scribes: [
        makeScribe({ id: "s1", availability: { [KEY]: BUSY, "2027-02-01|PM": FREE } }),
        makeScribe({ id: "s2", languages: ["English"], availability: { [KEY]: FREE, "2027-02-01|PM": BUSY } }),
      ],
      settings: { ...SETTINGS, windowEnd: "2027-02-01", maxExamsPerSlot: 1 },
    });
    const engine = createEngine(state);
    expect(engine.bestWithMoves(1).moves).toEqual([]);
    expect(engine.bestWithMoves(2).moves).toHaveLength(2);
    expect(engine.findSmallestFix().plans[0].after).toMatchObject({ covered: 2, noScribe: 0 });
  });

  it("says so and names the students when nothing helps", () => {
    const result = findSmallestFix(makeState({ candidates: [makeCandidate({ id: "c1" })] }));
    expect(result.plans).toEqual([]);
    expect(result.affectedCandidateIds).toEqual(["c1"]);
  });

  it("orders up to three different plans and never gets worse with more moves", () => {
    for (const state of [createScenario(), ...SEEDS.map(randomState)]) {
      const engine = createEngine(state);
      const { plans } = engine.findSmallestFix();
      expect(plans.length).toBeLessThanOrEqual(3);
      expect(new Set(plans.map((p) => JSON.stringify(p.moves))).size).toBe(plans.length);
      const none = [0, 1, 2].map((k) => engine.bestWithMoves(k).after.noScribe);
      expect(none[1]).toBeLessThanOrEqual(none[0]);
      expect(none[2]).toBeLessThanOrEqual(none[1]);
    }
  });
});

describe("whom to ask", () => {
  it("lists exactly the scribes whose yes adds a confirmed sitting", () => {
    for (const state of [createScenario(), ...SEEDS.slice(0, 10).map(randomState)]) {
      const before = checkCoverage(state).counts.confirmed;
      const listed = new Set(
        createEngine(state).rankQuestions().filter((q) => q.helpsCurrent).map((q) => `${q.scribeId}|${q.slotKey}`),
      );
      const keys = schoolEventKeys(state);
      for (const key of new Set(state.exams.map((e) => slotKey(e.date, e.slot)))) {
        for (const scribe of state.scribes) {
          if (effectiveAvailability(scribe, key, keys).status !== "unknown") continue;
          const scribes = state.scribes.map((s) =>
            s.id === scribe.id ? { ...s, availability: { ...s.availability, [key]: FREE } } : s,
          );
          const gain = checkCoverage({ ...state, scribes }).counts.confirmed - before;
          expect(gain).toBe(listed.has(`${scribe.id}|${key}`) ? 1 : 0);
        }
      }
    }
  });
});

describe("repeatability", () => {
  it("gives the same result for the same seed and does not change its input", () => {
    const run = (state: TimetableState) => {
      const engine = createEngine(state);
      return JSON.stringify([engine.coverage(), engine.findSmallestFix(), engine.rankQuestions()]);
    };
    for (const make of [() => createScenario(), () => createScenario(7), () => randomState(5)]) {
      const state = make();
      const copy = JSON.stringify(state);
      expect(run(state)).toBe(run(make()));
      expect(JSON.stringify(state)).toBe(copy);
    }
  });
});
