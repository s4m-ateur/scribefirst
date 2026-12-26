/**
 * A slow second implementation, written without the engine's matching, rule or
 * search code, so that the tests compare two independent answers.
 */
import type { Exam, Move, Slot, TimetableState } from "../lib/engine/types";

const DAY = 86_400_000;
const time = (date: string) => new Date(`${date}T00:00:00Z`).getTime();

export interface BruteScore {
  noScribe: number;
  waiting: number;
  moves: number;
  days: number;
}

function status(state: TimetableState, scribeIndex: number, date: string, slot: Slot) {
  const scribe = state.scribes[scribeIndex];
  const atSchool = state.schoolEvents.some(
    (e) => e.schoolId === scribe.schoolId && e.date === date && e.slot === slot,
  );
  if (atSchool) return "busy";
  return scribe.availability[`${date}|${slot}`]?.status ?? "unknown";
}

/** Tries every assignment. */
function mostCovered(options: number[][], used = new Set<number>(), i = 0): number {
  if (i === options.length) return 0;
  let best = mostCovered(options, used, i + 1);
  for (const s of options[i]) {
    if (used.has(s)) continue;
    used.add(s);
    best = Math.max(best, 1 + mostCovered(options, used, i + 1));
    used.delete(s);
  }
  return best;
}

export function bruteCounts(state: TimetableState, exams: Exam[]) {
  const pack = state.rulePacks.find((p) => p.id === state.settings.rulePackId)!;
  let total = 0;
  let confirmed = 0;
  let possible = 0;
  for (const at of new Set(exams.map((e) => `${e.date}|${e.slot}`))) {
    const [date, slot] = at.split("|") as [string, Slot];
    const free: number[][] = [];
    const notBusy: number[][] = [];
    for (const e of exams.filter((x) => x.date === date && x.slot === slot)) {
      for (const c of state.candidates.filter((x) => x.examIds.includes(e.id))) {
        const fits = state.scribes.map((_, i) => i).filter((i) => {
          const s = state.scribes[i];
          const below = c.academicYear - s.academicYear;
          return (
            s.city === c.city &&
            s.languages.some((l) => l === c.language) &&
            below >= pack.minYearsBelow &&
            below <= (pack.maxYearsBelow ?? Infinity)
          );
        });
        free.push(fits.filter((i) => status(state, i, date, slot) === "free"));
        notBusy.push(fits.filter((i) => status(state, i, date, slot) !== "busy"));
        total++;
      }
    }
    confirmed += mostCovered(free);
    possible += mostCovered(notBusy);
  }
  return { total, confirmed, possible, noScribe: total - possible, waiting: possible - confirmed };
}

export function bruteAllowed(state: TimetableState, moves: Move[]): boolean {
  const { settings } = state;
  const after = state.exams.map((e) => {
    const m = moves.find((x) => x.examId === e.id);
    return m ? { ...e, date: m.toDate, slot: m.toSlot } : { ...e };
  });
  for (const m of moves) {
    const before = state.exams.find((e) => e.id === m.examId)!;
    if (before.locked) return false;
    if (before.date === m.toDate && before.slot === m.toSlot) return false;
    if (time(m.toDate) < time(settings.windowStart) || time(m.toDate) > time(settings.windowEnd)) return false;
    if (new Date(time(m.toDate)).getUTCDay() === 0 || settings.holidays.includes(m.toDate)) return false;
    if (after.filter((e) => e.date === m.toDate && e.slot === m.toSlot).length > settings.maxExamsPerSlot) return false;
    const programme = after.filter((e) => e.programmeId === before.programmeId);
    for (const a of programme) {
      for (const b of programme) {
        if (a.id === b.id) continue;
        if (a.date === b.date && a.slot === b.slot) return false;
        if (Math.abs(time(a.date) - time(b.date)) / DAY < settings.minGapDays) return false;
      }
    }
  }
  return true;
}

export function bruteBest(state: TimetableState, limit: 1 | 2): BruteScore {
  const targets: { toDate: string; toSlot: Slot }[] = [];
  for (let t = time(state.settings.windowStart); t <= time(state.settings.windowEnd); t += DAY) {
    const toDate = new Date(t).toISOString().slice(0, 10);
    targets.push({ toDate, toSlot: "AM" }, { toDate, toSlot: "PM" });
  }
  const singles = state.exams.flatMap((e) => targets.map((t): Move => ({ examId: e.id, ...t })));
  const plans: Move[][] = [[], ...singles.map((m) => [m])];
  if (limit === 2) {
    for (const a of singles) for (const b of singles) if (a.examId < b.examId) plans.push([a, b]);
  }

  const order = (s: BruteScore) => [s.noScribe, s.waiting, s.moves, s.days];
  let best: BruteScore | undefined;
  for (const moves of plans) {
    if (!bruteAllowed(state, moves)) continue;
    const exams = state.exams.map((e) => {
      const m = moves.find((x) => x.examId === e.id);
      return m ? { ...e, date: m.toDate, slot: m.toSlot } : e;
    });
    const { noScribe, waiting } = bruteCounts(state, exams);
    const days = moves.reduce(
      (sum, m) => sum + Math.abs(time(m.toDate) - time(state.exams.find((e) => e.id === m.examId)!.date)) / DAY,
      0,
    );
    const score = { noScribe, waiting, moves: moves.length, days };
    if (!best) best = score;
    else {
      const [x, y] = [order(score), order(best)];
      const at = x.findIndex((v, i) => v !== y[i]);
      if (at !== -1 && x[at] < y[at]) best = score;
    }
  }
  return best!;
}
