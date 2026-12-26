import { datesInRange, daysBetween, isSunday, isValidDate, slotKey, SLOTS } from "./dates";
import type { Exam, Move, RuleViolation, Settings, Slot, TimetableState } from "./types";

/** Every slot an exam may move into, before looking at the other exams. */
export function openSlots(settings: Settings): { date: string; slot: Slot }[] {
  return datesInRange(settings.windowStart, settings.windowEnd)
    .filter((date) => !isSunday(date) && !settings.holidays.includes(date))
    .flatMap((date) => SLOTS.map((slot) => ({ date, slot })));
}

export function applyMoves(exams: Exam[], moves: Move[]): Exam[] {
  const moveFor = new Map(moves.map((m) => [m.examId, m]));
  return exams.map((exam) => {
    const move = moveFor.get(exam.id);
    return move ? { ...exam, date: move.toDate, slot: move.toSlot } : exam;
  });
}

/**
 * The hard timetable rules, checked on the timetable after all moves together,
 * so that two exams can swap places. An empty list means the moves are allowed.
 */
export function checkMoves(state: TimetableState, moves: Move[]): RuleViolation[] {
  const { settings } = state;
  const violations: RuleViolation[] = [];
  const add = (code: RuleViolation["code"], examId: string, message: string) =>
    violations.push({ code, examId, message });
  const seen = new Set<string>();

  for (const move of moves) {
    const exam = state.exams.find((e) => e.id === move.examId);
    if (!exam) {
      add("unknown_exam", move.examId, `There is no exam with the id ${move.examId}.`);
      continue;
    }
    if (seen.has(exam.id)) add("duplicate_exam", exam.id, `${exam.subject} is moved twice.`);
    seen.add(exam.id);
    if (exam.locked) {
      add("locked", exam.id, `${exam.subject} is locked${exam.lockReason ? `: ${exam.lockReason}` : ""}.`);
    }
    if (exam.date === move.toDate && exam.slot === move.toSlot) {
      add("no_change", exam.id, `${exam.subject} is already in that slot.`);
    }
    if (!isValidDate(move.toDate)) {
      add("invalid_date", exam.id, `${move.toDate} is not a valid date.`);
      continue;
    }
    if (move.toDate < settings.windowStart || move.toDate > settings.windowEnd) {
      add("outside_window", exam.id, `${move.toDate} is outside the exam window.`);
    }
    if (isSunday(move.toDate)) add("sunday", exam.id, `${move.toDate} is a Sunday.`);
    if (settings.holidays.includes(move.toDate)) add("holiday", exam.id, `${move.toDate} is a holiday.`);
  }
  if (violations.length > 0) return violations;

  const exams = applyMoves(state.exams, moves);
  const moved = exams.filter((e) => seen.has(e.id));

  for (const key of new Set(moved.map((e) => slotKey(e.date, e.slot)))) {
    const inSlot = exams.filter((e) => slotKey(e.date, e.slot) === key);
    if (inSlot.length > settings.maxExamsPerSlot) {
      const exam = inSlot.find((e) => seen.has(e.id))!;
      add("slot_full", exam.id, `${exam.date} ${exam.slot} would hold ${inSlot.length} exams. The limit is ${settings.maxExamsPerSlot}.`);
    }
  }

  for (const programmeId of new Set(moved.map((e) => e.programmeId))) {
    const programme = exams.filter((e) => e.programmeId === programmeId);
    for (let i = 0; i < programme.length; i++) {
      for (let j = i + 1; j < programme.length; j++) {
        const [a, b] = [programme[i], programme[j]];
        if (a.date === b.date && a.slot === b.slot) {
          add("programme_clash", a.id, `${a.subject} and ${b.subject} would be at the same time.`);
        } else if (daysBetween(a.date, b.date) < settings.minGapDays) {
          add("programme_gap", a.id, `${a.subject} and ${b.subject} would be less than ${settings.minGapDays} days apart.`);
        }
      }
    }
  }
  return violations;
}
