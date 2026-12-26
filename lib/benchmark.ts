import {
  createEngine,
  daysBetween,
  datesInRange,
  isSecondSaturday,
  isSunday,
  SLOTS,
  slotKey,
  type Counts,
  type Exam,
  type SchoolEvent,
  type Scribe,
  type TimetableState,
} from "./engine";
import { createRandom } from "./random";
import { RULE_PACKS } from "./scenario";

/**
 * The benchmark: 50 random, made-up timetables. No AI and no messages are used.
 *
 * Unlike the demo, nothing here was chosen to show a shortage. The seeds are
 * fixed in advance as 1 to 50, and every result is kept.
 */
export const BENCHMARK_SEEDS = Array.from({ length: 50 }, (_, i) => i + 1);

export interface BenchmarkRow {
  seed: number;
  exams: number;
  students: number;
  scribes: number;
  /** The best result with 0 moves, up to 1 move and up to 2 moves. */
  best: [Counts, Counts, Counts];
  /** How many exams the best plan with up to 2 moves really moves. */
  moved: number;
}

const LANGUAGES = ["English", "Hindi", "Malayalam"];
const MIN_GAP_DAYS = 2;
const MAX_EXAMS_PER_SLOT = 2;

/** One random timetable. The same seed always gives the same one. */
export function createBenchmarkCase(seed: number): TimetableState {
  const random = createRandom(seed);
  const between = (min: number, max: number) => min + random.int(max - min + 1);
  const windowStart = "2027-02-01";
  const windowEnd = "2027-02-20";
  const holidays = datesInRange(windowStart, windowEnd).filter(isSecondSaturday);
  const openDates = datesInRange(windowStart, windowEnd).filter((d) => !isSunday(d) && !holidays.includes(d));

  // 3 to 5 programmes with 3 exams each, on random dates that follow the timetable rules.
  const programmes = Array.from({ length: between(3, 5) }, (_, i) => ({ id: `p${i + 1}`, name: `Programme ${i + 1}` }));
  const exams: Exam[] = [];
  for (const { id: programmeId } of programmes) {
    for (let n = 1; n <= 3; ) {
      const date = random.pick(openDates);
      const slot = random.pick(SLOTS);
      const clash =
        exams.filter((e) => e.date === date && e.slot === slot).length >= MAX_EXAMS_PER_SLOT ||
        exams.some((e) => e.programmeId === programmeId && daysBetween(e.date, date) < MIN_GAP_DAYS);
      if (clash) {
        // Three exams, two days apart, always fit in this window, so trying again always ends.
        continue;
      }
      const locked = random.next() < 0.15;
      exams.push({
        id: `${programmeId}-${n}`,
        subject: `Paper ${n}`,
        programmeId,
        date,
        slot,
        durationMin: random.pick([120, 150, 180]),
        locked,
        ...(locked && { lockReason: "Fixed date" }),
      });
      n++;
    }
  }

  // 3 to 5 schools. Each holds its own exams for 4 to 8 days in a row, in the morning, the afternoon or both.
  const schools = Array.from({ length: between(3, 5) }, (_, i) => ({ id: `h${i + 1}`, name: `School ${i + 1}` }));
  const schoolEvents: SchoolEvent[] = schools.flatMap(({ id: schoolId }) => {
    const length = between(4, 8);
    const first = random.int(openDates.length - length + 1);
    const slots = random.pick([["AM"], ["PM"], ["AM", "PM"]] as const);
    return openDates
      .slice(first, first + length)
      .flatMap((date) => slots.map((slot) => ({ schoolId, date, slot, title: "School exam" })));
  });

  const candidates = Array.from({ length: between(16, 32) }, (_, i) => {
    const programme = random.pick(programmes);
    const examIds = exams.filter((e) => e.programmeId === programme.id).map((e) => e.id);
    const papers = between(1, 3);
    while (examIds.length > papers) examIds.splice(random.int(examIds.length), 1);
    return {
      id: `c${i + 1}`,
      name: `Student ${i + 1}`,
      programmeId: programme.id,
      examIds,
      academicYear: 13,
      language: random.pick(LANGUAGES),
      city: "Veliyora",
    };
  });

  // Calendars follow the demo: 15% known free, 30% known busy, and the rest unknown.
  const scribes: Scribe[] = Array.from({ length: between(25, 45) }, (_, i) => {
    const first = random.int(LANGUAGES.length);
    const second = (first + 1 + random.int(LANGUAGES.length - 1)) % LANGUAGES.length;
    const availability: Scribe["availability"] = {};
    for (const date of openDates) {
      for (const slot of SLOTS) {
        const roll = random.next();
        if (roll < 0.15) availability[slotKey(date, slot)] = { status: "free", source: "calendar" };
        else if (roll < 0.45) availability[slotKey(date, slot)] = { status: "busy", source: "calendar" };
      }
    }
    return {
      id: `s${i + 1}`,
      name: `Scribe ${i + 1}`,
      academicYear: between(9, 12),
      languages: [LANGUAGES[first], LANGUAGES[second]],
      city: "Veliyora",
      schoolId: random.pick(schools).id,
      availability,
    };
  });

  return {
    collegeName: `Benchmark college ${seed}`,
    programmes,
    schools,
    exams,
    candidates,
    scribes,
    schoolEvents,
    rulePacks: RULE_PACKS.map((p) => ({ ...p })),
    settings: {
      windowStart,
      windowEnd,
      holidays,
      maxExamsPerSlot: MAX_EXAMS_PER_SLOT,
      minGapDays: MIN_GAP_DAYS,
      maxMoves: 2,
      messageBudget: 6,
      rulePackId: "one-below",
    },
  };
}

/** Uses the same optimal matching for 0, 1 and 2 moves, so that the comparison is fair. */
export function runBenchmarkCase(seed: number): BenchmarkRow {
  const state = createBenchmarkCase(seed);
  const engine = createEngine(state);
  const plans = [0, 1, 2].map((k) => engine.bestWithMoves(k));
  return {
    seed,
    exams: state.exams.length,
    students: state.candidates.length,
    scribes: state.scribes.length,
    best: plans.map((p) => p.after) as BenchmarkRow["best"],
    moved: plans[2].moves.length,
  };
}

/** What moving up to 2 exams did to the sittings that had no scribe. */
export function outcomeOf({ best: [draft, , two] }: BenchmarkRow): "no shortage" | "fixed" | "reduced" | "not helped" {
  if (draft.noScribe === 0) return "no shortage";
  if (two.noScribe === 0) return "fixed";
  return two.noScribe < draft.noScribe ? "reduced" : "not helped";
}

export function summarise(rows: BenchmarkRow[]) {
  const count = (outcome: ReturnType<typeof outcomeOf>) => rows.filter((r) => outcomeOf(r) === outcome).length;
  const sum = (k: 0 | 1 | 2, field: "noScribe" | "waiting" | "total") => rows.reduce((n, r) => n + r.best[k][field], 0);
  return {
    timetables: rows.length,
    sittings: sum(0, "total"),
    noScribe: [sum(0, "noScribe"), sum(1, "noScribe"), sum(2, "noScribe")] as const,
    waiting: [sum(0, "waiting"), sum(1, "waiting"), sum(2, "waiting")] as const,
    noShortage: count("no shortage"),
    fixed: count("fixed"),
    reduced: count("reduced"),
    notHelped: count("not helped"),
  };
}
