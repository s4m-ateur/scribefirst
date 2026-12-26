import { datesInRange, isSunday, slotKey, SLOTS } from "../lib/engine";
import type { Candidate, Exam, RulePack, Scribe, Settings, TimetableState } from "../lib/engine";
import { createRandom } from "../lib/random";

export const PACK: RulePack = { id: "p", label: "Test", minYearsBelow: 1, maxYearsBelow: null };

export const SETTINGS: Settings = {
  windowStart: "2027-02-01",
  windowEnd: "2027-02-06",
  holidays: [],
  maxExamsPerSlot: 2,
  minGapDays: 1,
  maxMoves: 2,
  messageBudget: 6,
  rulePackId: "p",
};

export const makeExam = (over: Partial<Exam> & { id: string }): Exam => ({
  subject: over.id,
  programmeId: "prog",
  date: "2027-02-01",
  slot: "AM",
  durationMin: 180,
  locked: false,
  ...over,
});

export const makeCandidate = (over: Partial<Candidate> & { id: string }): Candidate => ({
  name: over.id,
  programmeId: "prog",
  examIds: ["e1"],
  academicYear: 13,
  language: "Hindi",
  city: "X",
  ...over,
});

export const makeScribe = (over: Partial<Scribe> & { id: string }): Scribe => ({
  name: over.id,
  academicYear: 11,
  languages: ["Hindi"],
  city: "X",
  availability: {},
  ...over,
});

export const makeState = (over: Partial<TimetableState>): TimetableState => ({
  collegeName: "Test",
  programmes: [{ id: "prog", name: "prog" }],
  schools: [],
  exams: [makeExam({ id: "e1" })],
  candidates: [],
  scribes: [],
  schoolEvents: [],
  rulePacks: [PACK],
  settings: SETTINGS,
  ...over,
});

/** A small random timetable that a slow, simple check can also solve. */
export function randomState(seed: number): TimetableState {
  const random = createRandom(seed);
  const windowStart = "2027-02-04"; // Thursday, so the window crosses a Sunday
  const windowEnd = "2027-02-09";
  const holidays = random.next() < 0.5 ? ["2027-02-08"] : [];
  const dates = datesInRange(windowStart, windowEnd).filter((d) => !isSunday(d) && !holidays.includes(d));
  const programmes = ["p1", "p2"];
  const languages = ["Hindi", "English"];
  const minGapDays = 1 + random.int(2);

  const exams = programmes.flatMap((programmeId) => {
    const first = random.int(dates.length - 2);
    return [dates[first], dates[first + 2]].map((date, i) =>
      makeExam({
        id: `${programmeId}-${i}`,
        programmeId,
        date,
        slot: random.pick(SLOTS),
        locked: random.next() < 0.2,
      }),
    );
  });
  const candidates = Array.from({ length: 6 }, (_, i) => {
    const programmeId = random.pick(programmes);
    const examIds = exams.filter((e) => e.programmeId === programmeId).map((e) => e.id);
    if (random.next() < 0.3) examIds.pop();
    return makeCandidate({ id: `c${i}`, programmeId, examIds, language: random.pick(languages) });
  });
  const schools = ["sch1", "sch2"];
  const schoolEvents = schools.map((schoolId) => ({
    schoolId,
    date: random.pick(dates),
    slot: random.pick(SLOTS),
    title: "School exam",
  }));
  const scribes = Array.from({ length: 5 }, (_, i) => {
    const availability: Scribe["availability"] = {};
    for (const date of dates) {
      for (const slot of SLOTS) {
        const roll = random.next();
        if (roll < 0.35) availability[slotKey(date, slot)] = { status: "free", source: "calendar" };
        else if (roll < 0.75) availability[slotKey(date, slot)] = { status: "busy", source: "calendar" };
      }
    }
    return makeScribe({
      id: `s${i}`,
      academicYear: 10 + random.int(4),
      languages: random.next() < 0.4 ? languages : [random.pick(languages)],
      schoolId: random.pick(schools),
      availability,
    });
  });

  return makeState({
    programmes: programmes.map((id) => ({ id, name: id })),
    schools: schools.map((id) => ({ id, name: id })),
    exams,
    candidates,
    scribes,
    schoolEvents,
    settings: { ...SETTINGS, windowStart, windowEnd, holidays, minGapDays, maxExamsPerSlot: 1 + random.int(2) },
  });
}
