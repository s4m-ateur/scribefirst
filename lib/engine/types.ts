export type Slot = "AM" | "PM"; // AM 09:00-13:00, PM 14:00-18:00
export type SlotKey = `${string}|${Slot}`; // "2027-02-08|AM"

export interface Exam {
  id: string;
  subject: string;
  programmeId: string;
  date: string;
  slot: Slot;
  durationMin: number;
  locked: boolean;
  lockReason?: string;
}

/** A student who needs a scribe. */
export interface Candidate {
  id: string;
  name: string;
  programmeId: string;
  examIds: string[];
  /** Class 10 = 10, class 12 = 12, UG year 1 = 13. */
  academicYear: number;
  language: string;
  city: string;
}

export type AvailabilityStatus = "free" | "busy" | "unknown";

export interface Availability {
  status: AvailabilityStatus;
  source: "calendar" | "reply" | "none";
  /** Exact words from the scribe's reply. */
  quote?: string;
}

export interface Scribe {
  id: string;
  name: string;
  academicYear: number;
  languages: string[];
  city: string;
  schoolId?: string;
  /** A missing key means unknown. */
  availability: Record<SlotKey, Availability>;
}

export interface SchoolEvent {
  schoolId: string;
  date: string;
  slot: Slot;
  title: string;
}

export interface RulePack {
  id: string;
  label: string;
  minYearsBelow: number;
  maxYearsBelow: number | null;
}

export interface Settings {
  windowStart: string;
  windowEnd: string;
  holidays: string[];
  maxExamsPerSlot: number;
  /** Smallest allowed difference in days between two exams of one programme. */
  minGapDays: number;
  /** 0, 1 or 2. The search covers single moves and pairs. */
  maxMoves: number;
  messageBudget: number;
  rulePackId: string;
}

export interface NamedItem {
  id: string;
  name: string;
}

export interface TimetableState {
  collegeName: string;
  programmes: NamedItem[];
  schools: NamedItem[];
  exams: Exam[];
  candidates: Candidate[];
  scribes: Scribe[];
  schoolEvents: SchoolEvent[];
  rulePacks: RulePack[];
  settings: Settings;
}

export type SittingLabel = "Covered" | "Waiting for reply" | "No scribe";

/** One candidate taking one exam. */
export interface Sitting {
  id: string;
  candidateId: string;
  examId: string;
}

export interface SittingResult extends Sitting {
  slotKey: SlotKey;
  label: SittingLabel;
  /** Covered: the scribe who takes it. Waiting: the one unknown scribe whose yes would settle it. */
  scribeId: string | null;
}

export interface Counts {
  total: number;
  /** Size of the best matching that uses only free scribes. */
  confirmed: number;
  /** Size of the best matching that also uses unknown scribes. */
  possible: number;
  covered: number;
  waiting: number;
  noScribe: number;
}

export interface Coverage {
  counts: Counts;
  sittings: SittingResult[];
}

export interface Move {
  examId: string;
  toDate: string;
  toSlot: Slot;
}

export type RuleCode =
  | "unknown_exam"
  | "duplicate_exam"
  | "no_change"
  | "locked"
  | "invalid_date"
  | "outside_window"
  | "sunday"
  | "holiday"
  | "slot_full"
  | "programme_clash"
  | "programme_gap";

export interface RuleViolation {
  code: RuleCode;
  examId: string;
  message: string;
}

export interface Plan {
  moves: Move[];
  before: Counts;
  after: Counts;
  totalDaysMoved: number;
  /** Sittings with no scribe after the plan. */
  unresolved: SittingResult[];
  /** Sittings that still depend on a reply after the plan. */
  waiting: SittingResult[];
}

export interface FixResult {
  before: Counts;
  /** Up to three plans, best first. Empty when no change helps. */
  plans: Plan[];
  /** Students with a "No scribe" sitting in the current timetable. */
  affectedCandidateIds: string[];
}

export interface Question {
  scribeId: string;
  slotKey: SlotKey;
  /** Different uncovered sittings that this scribe could take. One yes settles one of them per timetable. */
  sittingIds: string[];
  score: number;
  /** True when a yes adds one confirmed sitting to the current timetable. */
  helpsCurrent: boolean;
  /** How many of the best plans gain one confirmed sitting from a yes. */
  plansHelped: number;
}
