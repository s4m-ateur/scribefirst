import { isValidDate } from "./dates";
import type { TimetableState } from "./types";

export const SLOT_MINUTES = 240;
const EXTRA_MINUTES_PER_HOUR = 20;

export function extendedMinutes(durationMin: number): number {
  return (durationMin * (60 + EXTRA_MINUTES_PER_HOUR)) / 60;
}

export function fitsInSlot(durationMin: number): boolean {
  return durationMin > 0 && extendedMinutes(durationMin) <= SLOT_MINUTES;
}

/** Problems that make the state unusable. An empty list means the engine can run. */
export function validateState(state: TimetableState): string[] {
  const problems: string[] = [];
  const { settings } = state;
  const examById = new Map(state.exams.map((e) => [e.id, e]));

  if (examById.size !== state.exams.length) problems.push("Two exams share an id.");
  if (new Set(state.candidates.map((c) => c.id)).size !== state.candidates.length) {
    problems.push("Two candidates share an id.");
  }
  if (new Set(state.scribes.map((s) => s.id)).size !== state.scribes.length) {
    problems.push("Two scribes share an id.");
  }
  if (![0, 1, 2].includes(settings.maxMoves)) problems.push("maxMoves must be 0, 1 or 2.");
  if (!isValidDate(settings.windowStart) || !isValidDate(settings.windowEnd)) {
    problems.push("The exam window needs two valid dates.");
  } else if (settings.windowStart > settings.windowEnd) {
    problems.push("The exam window ends before it starts.");
  }
  if (!state.rulePacks.some((p) => p.id === settings.rulePackId)) {
    problems.push(`Unknown rule pack: ${settings.rulePackId}.`);
  }

  for (const exam of state.exams) {
    if (!isValidDate(exam.date)) problems.push(`${exam.subject} has an invalid date.`);
    if (!fitsInSlot(exam.durationMin)) {
      problems.push(
        `${exam.subject} lasts ${exam.durationMin} minutes, or ${extendedMinutes(exam.durationMin)} with extra time. A slot is ${SLOT_MINUTES} minutes.`,
      );
    }
  }
  for (const candidate of state.candidates) {
    if (new Set(candidate.examIds).size !== candidate.examIds.length) {
      problems.push(`${candidate.name} has the same exam twice.`);
    }
    for (const examId of candidate.examIds) {
      const exam = examById.get(examId);
      if (!exam) problems.push(`${candidate.name} has an unknown exam: ${examId}.`);
      else if (exam.programmeId !== candidate.programmeId) {
        problems.push(`${candidate.name} has an exam from another programme: ${exam.subject}.`);
      }
    }
  }
  return problems;
}

export function assertValidState(state: TimetableState): void {
  const problems = validateState(state);
  if (problems.length > 0) throw new Error(`Invalid timetable: ${problems.join(" ")}`);
}
