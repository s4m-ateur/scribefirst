import { datesInRange, isSecondSaturday, isSunday, slotKey, SLOTS } from "./engine/dates";
import type { Candidate, Exam, RulePack, SchoolEvent, Scribe, Slot, TimetableState } from "./engine/types";
import { createRandom } from "./random";

/**
 * The demo data. Every person, school, college and place here is made up.
 *
 * The shortage is not written in anywhere. Four schools hold half-yearly exams
 * in the same weeks as the college exams, and the engine works out the effect.
 */

/** Chosen from a few seeds because the demo needs at least 5 uncovered sittings that 1 or 2 moves can fix. */
export const SCENARIO_SEED = 3;

const CITY = "Veliyora";

export const RULE_PACKS: RulePack[] = [
  { id: "one-below", label: "One level below", minYearsBelow: 1, maxYearsBelow: null },
  { id: "two-to-three-below", label: "Two to three years below", minYearsBelow: 2, maxYearsBelow: 3 },
];

const PROGRAMMES = [
  { id: "ba-history", name: "BA History" },
  { id: "bcom", name: "BCom" },
  { id: "bsc-cs", name: "BSc Computer Science" },
  { id: "ba-economics", name: "BA Economics" },
];

const SCHOOLS = [
  { id: "marigold", name: "Marigold Hill School" },
  { id: "tamarind", name: "Tamarind Road School" },
  { id: "kingfisher", name: "Kingfisher Lane School" },
  { id: "banyan", name: "Banyan Court School" },
];

const exam = (
  id: string,
  programmeId: string,
  subject: string,
  date: string,
  slot: Slot,
  durationMin: number,
  lockReason?: string,
): Exam => ({
  id,
  subject,
  programmeId,
  date,
  slot,
  durationMin,
  locked: lockReason !== undefined,
  ...(lockReason === undefined ? {} : { lockReason }),
});

const EXAMS: Exam[] = [
  exam("his-1", "ba-history", "Medieval India", "2027-02-02", "AM", 180),
  exam("his-2", "ba-history", "World History", "2027-02-09", "AM", 180),
  exam("his-3", "ba-history", "Political Theory", "2027-02-17", "AM", 150),
  exam("com-1", "bcom", "Financial Accounting", "2027-02-03", "PM", 180),
  exam("com-2", "bcom", "Business Law", "2027-02-10", "AM", 180),
  exam("com-3", "bcom", "Business Statistics", "2027-02-18", "AM", 180),
  exam("csc-1", "bsc-cs", "Programming in C", "2027-02-04", "AM", 180),
  exam("csc-2", "bsc-cs", "Digital Electronics", "2027-02-11", "PM", 120, "The lab is booked for this session"),
  exam("csc-3", "bsc-cs", "Discrete Mathematics", "2027-02-19", "PM", 180),
  exam("eco-1", "ba-economics", "Microeconomics", "2027-02-05", "AM", 180),
  exam("eco-2", "ba-economics", "Indian Economy", "2027-02-12", "PM", 150),
  exam("eco-3", "ba-economics", "Statistics for Economics", "2027-02-20", "AM", 180, "The outside examiner can only come on this day"),
];

/** Half-yearly exam sessions at each school. */
const HALF_YEARLY: { schoolId: string; slot: Slot; from: string; to: string }[] = [
  { schoolId: "marigold", slot: "AM", from: "2027-02-08", to: "2027-02-13" },
  { schoolId: "marigold", slot: "PM", from: "2027-02-08", to: "2027-02-10" },
  { schoolId: "tamarind", slot: "AM", from: "2027-02-08", to: "2027-02-12" },
  { schoolId: "tamarind", slot: "PM", from: "2027-02-09", to: "2027-02-11" },
  { schoolId: "kingfisher", slot: "AM", from: "2027-02-09", to: "2027-02-12" },
  { schoolId: "kingfisher", slot: "PM", from: "2027-02-09", to: "2027-02-10" },
  { schoolId: "banyan", slot: "AM", from: "2027-02-10", to: "2027-02-16" },
];

const CANDIDATE_NAMES = [
  "Aarav N", "Bhavna K", "Charu S", "Dev P", "Esha R", "Farhan A", "Gauri M", "Harish T",
  "Ishita B", "Jatin D", "Kavya L", "Lokesh V", "Mitali G", "Naveen C", "Ojas H", "Pallavi J",
  "Qasim F", "Ritu W", "Sahil Y", "Tara U", "Uday E", "Vani O", "Waseem I", "Yamini Z",
];

const SCRIBE_NAMES = [
  "Meera", "Aditi", "Arjun", "Bilal", "Chitra", "Deepa", "Dhruv", "Fatima", "Ganesh", "Hema",
  "Imran", "Indu", "Jaya", "Kabir", "Kiran", "Lata", "Madhav", "Manju", "Nikhil", "Nisha",
  "Omkar", "Padma", "Pranav", "Rahul", "Rekha", "Rohan", "Sana", "Sanjay", "Shreya", "Simran",
  "Sunil", "Tanvi", "Tarun", "Uma", "Varun", "Vidya", "Vikram", "Yash", "Zara", "Zubin",
];

const LANGUAGES = ["English", "Hindi", "Malayalam"];

export function createScenario(seed: number = SCENARIO_SEED): TimetableState {
  const random = createRandom(seed);
  const windowStart = "2027-02-01";
  const windowEnd = "2027-02-20";
  const festival = "2027-02-15";
  const holidays = [...datesInRange(windowStart, windowEnd).filter(isSecondSaturday), festival];

  const schoolEvents: SchoolEvent[] = HALF_YEARLY.flatMap(({ schoolId, slot, from, to }) =>
    datesInRange(from, to)
      .filter((date) => !isSunday(date) && !holidays.includes(date))
      .map((date) => ({ schoolId, date, slot, title: "Half-yearly exam" })),
  );

  const candidates: Candidate[] = CANDIDATE_NAMES.map((name, i) => {
    const programme = PROGRAMMES[i % PROGRAMMES.length];
    const examIds = EXAMS.filter((e) => e.programmeId === programme.id).map((e) => e.id);
    // Not every student needs a scribe for all three papers.
    const roll = random.next();
    const papers = roll < 0.25 ? 1 : roll < 0.75 ? 2 : 3;
    while (examIds.length > papers) examIds.splice(random.int(examIds.length), 1);
    return {
      id: `c${String(i + 1).padStart(2, "0")}`,
      name,
      programmeId: programme.id,
      examIds,
      academicYear: 13,
      language: random.pick(LANGUAGES),
      city: CITY,
    };
  });

  const calendarDates = datesInRange(windowStart, windowEnd).filter((date) => !isSunday(date) && date !== festival);
  const scribes: Scribe[] = SCRIBE_NAMES.map((name, i) => {
    const first = random.int(LANGUAGES.length);
    const second = (first + 1 + random.int(LANGUAGES.length - 1)) % LANGUAGES.length;
    const availability: Scribe["availability"] = {};
    for (const date of calendarDates) {
      for (const slot of SLOTS) {
        // Scribes share part of their calendar. The rest stays unknown until someone asks.
        const roll = random.next();
        if (holidays.includes(date)) continue;
        if (roll < 0.15) availability[slotKey(date, slot)] = { status: "free", source: "calendar" };
        else if (roll < 0.45) availability[slotKey(date, slot)] = { status: "busy", source: "calendar" };
      }
    }
    return {
      id: `s${String(i + 1).padStart(2, "0")}`,
      name,
      academicYear: 9 + random.int(4),
      languages: [LANGUAGES[first], LANGUAGES[second]],
      city: CITY,
      schoolId: SCHOOLS[i % SCHOOLS.length].id,
      availability,
    };
  });

  return {
    collegeName: "Veliyora Arts and Science College",
    programmes: PROGRAMMES.map((p) => ({ ...p })),
    schools: SCHOOLS.map((s) => ({ ...s })),
    exams: EXAMS.map((e) => ({ ...e })),
    candidates,
    scribes,
    schoolEvents,
    rulePacks: RULE_PACKS.map((p) => ({ ...p })),
    settings: {
      windowStart,
      windowEnd,
      holidays,
      maxExamsPerSlot: 2,
      minGapDays: 2,
      maxMoves: 2,
      messageBudget: 6,
      rulePackId: "one-below",
    },
  };
}
