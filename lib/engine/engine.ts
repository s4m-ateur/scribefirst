import { daysBetween, slotKey } from "./dates";
import { effectiveAvailability, fitsCandidate, getRulePack, schoolEventKeys } from "./eligibility";
import { maximumMatching, type Matching } from "./matching";
import { applyMoves, checkMoves, openSlots } from "./rules";
import type {
  Counts,
  Coverage,
  Exam,
  FixResult,
  Move,
  Plan,
  Question,
  RuleViolation,
  Sitting,
  SittingResult,
  SlotKey,
  TimetableState,
} from "./types";
import { assertValidState } from "./validate";

const MAX_PLANS = 3;

interface SlotResult {
  sittings: Sitting[];
  /** Scribe indexes that fit each sitting and are free. */
  freeEdges: number[][];
  confirmed: Matching;
  possible: Matching;
}

/** Only the numbers that ranking needs, so that the search stays cheap. */
interface Scored {
  moves: Move[];
  noScribe: number;
  waiting: number;
  daysMoved: number;
  tieBreak: string;
}

export interface Engine {
  coverage(moves?: Move[]): Coverage;
  testChange(moves: Move[]): { violations: RuleViolation[]; plan: Plan };
  /** The best plans in order, three unless `count` asks for more. `allow` leaves out some moves. */
  findSmallestFix(count?: number, allow?: (move: Move) => boolean): FixResult;
  /** The best timetable using at most `k` moves. With no useful move, `moves` is empty. */
  bestWithMoves(k: number): Plan;
  rankQuestions(): Question[];
}

function compareScored(a: Scored, b: Scored): number {
  return (
    a.noScribe - b.noScribe ||
    a.waiting - b.waiting ||
    a.moves.length - b.moves.length ||
    a.daysMoved - b.daysMoved ||
    (a.tieBreak < b.tieBreak ? -1 : a.tieBreak > b.tieBreak ? 1 : 0)
  );
}

const moveId = (m: Move) => `${m.examId}>${m.toDate}|${m.toSlot}`;

/**
 * Builds an engine for one fixed state. Slot results are cached inside it, so
 * create a new engine whenever the state changes.
 */
export function createEngine(state: TimetableState): Engine {
  assertValidState(state);

  const pack = getRulePack(state);
  const eventKeys = schoolEventKeys(state);
  const examById = new Map(state.exams.map((e) => [e.id, e]));

  // Everything except availability is the same in every slot.
  const fittingScribes = new Map(
    state.candidates.map((c) => [
      c.id,
      state.scribes.flatMap((s, i) => (fitsCandidate(s, c, pack) ? [i] : [])),
    ]),
  );
  const sittingsByExam = new Map<string, Sitting[]>(state.exams.map((e) => [e.id, []]));
  for (const c of state.candidates) {
    for (const examId of c.examIds) {
      sittingsByExam.get(examId)!.push({ id: `${c.id}:${examId}`, candidateId: c.id, examId });
    }
  }
  const total = state.candidates.reduce((sum, c) => sum + c.examIds.length, 0);

  const slotCache = new Map<string, SlotResult>();

  function solveSlot(key: SlotKey, examIds: string[]): SlotResult {
    const ids = [...examIds].sort();
    const cacheKey = `${key}#${ids.join(",")}`;
    const cached = slotCache.get(cacheKey);
    if (cached) return cached;

    const sittings = ids.flatMap((id) => sittingsByExam.get(id)!);
    const status = state.scribes.map((s) => effectiveAvailability(s, key, eventKeys).status);
    const freeEdges: number[][] = [];
    const possibleEdges: number[][] = [];
    for (const sitting of sittings) {
      const fitting = fittingScribes.get(sitting.candidateId)!;
      freeEdges.push(fitting.filter((i) => status[i] === "free"));
      possibleEdges.push(fitting.filter((i) => status[i] !== "busy"));
    }
    const confirmed = maximumMatching(freeEdges, state.scribes.length);
    const possible = maximumMatching(possibleEdges, state.scribes.length, confirmed);
    const result = { sittings, freeEdges, confirmed, possible };
    slotCache.set(cacheKey, result);
    return result;
  }

  function groupBySlot(exams: Exam[]): Map<SlotKey, string[]> {
    const groups = new Map<SlotKey, string[]>();
    for (const exam of exams) {
      const key = slotKey(exam.date, exam.slot);
      const group = groups.get(key);
      if (group) group.push(exam.id);
      else groups.set(key, [exam.id]);
    }
    return groups;
  }

  const currentSlots = groupBySlot(state.exams);

  /**
   * The possible matching may give a waiting student a scribe who now covers
   * someone else, and that someone else a new scribe, and so on. The last scribe
   * in that chain is the one nobody has heard from. Every chain ends at a
   * different scribe, so no scribe is named twice in a slot.
   */
  function scribeWaitedFor(slot: SlotResult, sitting: number): number {
    let scribe = slot.possible.rightOf[sitting];
    while (scribe !== -1 && slot.confirmed.leftOf[scribe] !== -1) {
      scribe = slot.possible.rightOf[slot.confirmed.leftOf[scribe]];
    }
    return scribe;
  }

  function coverage(moves: Move[] = []): Coverage {
    const sittings: SittingResult[] = [];
    const counts: Counts = { total, confirmed: 0, possible: 0, covered: 0, waiting: 0, noScribe: 0 };
    const slots = [...groupBySlot(applyMoves(state.exams, moves))].sort(([a], [b]) => (a < b ? -1 : 1));

    for (const [key, examIds] of slots) {
      const slot = solveSlot(key, examIds);
      counts.confirmed += slot.confirmed.size;
      counts.possible += slot.possible.size;
      slot.sittings.forEach((sitting, i) => {
        const covered = slot.confirmed.rightOf[i] !== -1;
        const possible = slot.possible.rightOf[i] !== -1;
        const scribe = covered ? slot.confirmed.rightOf[i] : scribeWaitedFor(slot, i);
        sittings.push({
          ...sitting,
          slotKey: key,
          label: covered ? "Covered" : possible ? "Waiting for reply" : "No scribe",
          scribeId: scribe === -1 ? null : state.scribes[scribe].id,
        });
      });
    }
    counts.covered = counts.confirmed;
    counts.waiting = counts.possible - counts.confirmed;
    counts.noScribe = total - counts.possible;
    return { counts, sittings };
  }

  const current = coverage();

  function score(moves: Move[]): Scored {
    // Only slots that lose or gain an exam can change.
    const changed = new Map<SlotKey, string[]>();
    const slotExams = (key: SlotKey) => {
      let ids = changed.get(key);
      if (!ids) changed.set(key, (ids = [...(currentSlots.get(key) ?? [])]));
      return ids;
    };
    let daysMoved = 0;
    for (const move of moves) {
      const exam = examById.get(move.examId)!;
      const from = slotExams(slotKey(exam.date, exam.slot));
      from.splice(from.indexOf(exam.id), 1);
      slotExams(slotKey(move.toDate, move.toSlot)).push(exam.id);
      daysMoved += daysBetween(exam.date, move.toDate);
    }
    let { confirmed, possible } = current.counts;
    for (const [key, ids] of changed) {
      const before = solveSlot(key, currentSlots.get(key) ?? []);
      const after = solveSlot(key, ids);
      confirmed += after.confirmed.size - before.confirmed.size;
      possible += after.possible.size - before.possible.size;
    }
    return {
      moves,
      noScribe: total - possible,
      waiting: possible - confirmed,
      daysMoved,
      tieBreak: moves.map(moveId).sort().join(","),
    };
  }

  const helps = (s: Scored) =>
    s.noScribe < current.counts.noScribe ||
    (s.noScribe === current.counts.noScribe && s.waiting < current.counts.waiting);

  /** Every allowed single move, and with `limit` 2 every allowed pair, that helps. Best first, at most `keep`. */
  const searchCache = new Map<string, Scored[]>();
  function search(limit: number, keep = MAX_PLANS, allow?: (move: Move) => boolean): Scored[] {
    const cacheKey = `${limit}|${keep}`;
    const cached = allow ? undefined : searchCache.get(cacheKey);
    if (cached) return cached;

    const best: Scored[] = [];
    const offer = (candidate: Scored) => {
      if (!helps(candidate)) return;
      if (best.length === keep && compareScored(candidate, best[keep - 1]) >= 0) return;
      best.push(candidate);
      best.sort(compareScored);
      if (best.length > keep) best.pop();
    };

    const targets = openSlots(state.settings);
    const options = state.exams
      .filter((e) => !e.locked)
      .map((e) =>
        targets
          .filter((t) => t.date !== e.date || t.slot !== e.slot)
          .map((t): Move => ({ examId: e.id, toDate: t.date, toSlot: t.slot }))
          .filter((m) => !allow || allow(m)),
      );

    const singles = new Map<string, Scored>();
    if (limit >= 1) {
      for (const move of options.flat()) {
        if (checkMoves(state, [move]).length > 0) continue;
        const scored = score([move]);
        singles.set(moveId(move), scored);
        offer(scored);
      }
    }
    if (limit >= 2) {
      for (let i = 0; i < options.length; i++) {
        for (let j = i + 1; j < options.length; j++) {
          for (const a of options[i]) {
            for (const b of options[j]) {
              const scored = score([a, b]);
              if (!helps(scored)) continue;
              if (best.length === keep && compareScored(scored, best[keep - 1]) >= 0) continue;
              // Skip a pair when one of its moves does the same work alone.
              const redundant = [a, b].some((m) => {
                const alone = singles.get(moveId(m));
                return (
                  alone !== undefined &&
                  (alone.noScribe < scored.noScribe ||
                    (alone.noScribe === scored.noScribe && alone.waiting <= scored.waiting))
                );
              });
              if (redundant || checkMoves(state, [a, b]).length > 0) continue;
              offer(scored);
            }
          }
        }
      }
    }
    if (!allow) searchCache.set(cacheKey, best);
    return best;
  }

  function toPlan(moves: Move[]): Plan {
    const after = coverage(moves);
    return {
      moves,
      before: current.counts,
      after: after.counts,
      totalDaysMoved: moves.reduce((sum, m) => {
        const exam = examById.get(m.examId);
        return exam ? sum + daysBetween(exam.date, m.toDate) : sum;
      }, 0),
      unresolved: after.sittings.filter((s) => s.label === "No scribe"),
      waiting: after.sittings.filter((s) => s.label === "Waiting for reply"),
    };
  }

  function findSmallestFix(count = MAX_PLANS, allow?: (move: Move) => boolean): FixResult {
    return {
      before: current.counts,
      plans: search(state.settings.maxMoves, count, allow).map((s) => toPlan(s.moves)),
      affectedCandidateIds: [
        ...new Set(current.sittings.filter((s) => s.label === "No scribe").map((s) => s.candidateId)),
      ],
    };
  }

  /**
   * Which uncovered sittings a yes from this scribe could reach. The walk follows
   * the confirmed matching, so it also finds a sitting that is settled by moving
   * another free scribe across. A non-empty result means exactly one more
   * confirmed sitting.
   */
  function sittingsSettledBy(slot: SlotResult, scribe: number): string[] {
    const reached = new Set<number>();
    const visitedScribes = new Set([scribe]);
    const queue = [scribe];
    const settled: string[] = [];
    while (queue.length > 0) {
      const right = queue.pop()!;
      slot.sittings.forEach((sitting, left) => {
        if (reached.has(left)) return;
        const usable =
          right === scribe
            ? fittingScribes.get(sitting.candidateId)!.includes(right)
            : slot.freeEdges[left].includes(right);
        if (!usable) return;
        reached.add(left);
        const matched = slot.confirmed.rightOf[left];
        if (matched === -1) settled.push(sitting.id);
        else if (!visitedScribes.has(matched)) {
          visitedScribes.add(matched);
          queue.push(matched);
        }
      });
    }
    return settled;
  }

  function rankQuestions(): Question[] {
    const timetables = [currentSlots, ...search(state.settings.maxMoves).map((s) => groupBySlot(applyMoves(state.exams, s.moves)))];
    const questions = new Map<string, { question: Question; ids: Set<string> }>();

    timetables.forEach((slots, index) => {
      for (const [key, examIds] of slots) {
        const slot = solveSlot(key, examIds);
        state.scribes.forEach((scribe, i) => {
          if (effectiveAvailability(scribe, key, eventKeys).status !== "unknown") return;
          const settled = sittingsSettledBy(slot, i);
          if (settled.length === 0) return;
          const id = `${scribe.id}|${key}`;
          let entry = questions.get(id);
          if (!entry) {
            entry = {
              question: { scribeId: scribe.id, slotKey: key, sittingIds: [], score: 0, helpsCurrent: false, plansHelped: 0 },
              ids: new Set(),
            };
            questions.set(id, entry);
          }
          settled.forEach((s) => entry.ids.add(s));
          if (index === 0) entry.question.helpsCurrent = true;
          else entry.question.plansHelped++;
        });
      }
    });

    const timetablesHelped = (q: Question) => q.plansHelped + (q.helpsCurrent ? 1 : 0);
    return [...questions.values()]
      .map(({ question, ids }) => ({ ...question, sittingIds: [...ids].sort(), score: ids.size }))
      .sort(
        (a, b) =>
          b.score - a.score ||
          timetablesHelped(b) - timetablesHelped(a) ||
          (a.slotKey < b.slotKey ? -1 : a.slotKey > b.slotKey ? 1 : 0) ||
          (a.scribeId < b.scribeId ? -1 : 1),
      );
  }

  return {
    coverage,
    testChange: (moves) => ({ violations: checkMoves(state, moves), plan: toPlan(moves) }),
    findSmallestFix,
    bestWithMoves(k) {
      if (![0, 1, 2].includes(k)) throw new Error("bestWithMoves supports 0, 1 or 2 moves.");
      return toPlan(search(k)[0]?.moves ?? []);
    },
    rankQuestions,
  };
}

export const checkCoverage = (state: TimetableState): Coverage => createEngine(state).coverage();
export const findSmallestFix = (state: TimetableState): FixResult => createEngine(state).findSmallestFix();
export const bestWithMoves = (state: TimetableState, k: number): Plan => createEngine(state).bestWithMoves(k);
export const rankQuestions = (state: TimetableState): Question[] => createEngine(state).rankQuestions();
