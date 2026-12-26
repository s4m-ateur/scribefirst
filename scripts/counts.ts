import { createEngine, type Counts, type Plan, type SittingLabel } from "../lib/engine";
import { createScenario, SCENARIO_SEED } from "../lib/scenario";

const state = createScenario();
const started = performance.now();
const engine = createEngine(state);
const current = engine.coverage();
const fix = engine.findSmallestFix();
const options = [0, 1, 2].map((k) => engine.bestWithMoves(k));
const questions = engine.rankQuestions();
const elapsed = Math.round(performance.now() - started);

const examById = new Map(state.exams.map((e) => [e.id, e]));
const nameOf = new Map([...state.candidates, ...state.scribes].map((p) => [p.id, p.name]));
const day = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const when = (date: string, slot: string) => `${day.format(new Date(`${date}T00:00:00Z`))} ${slot}`;
const line = (c: Counts) => `Covered ${c.covered}, Waiting for reply ${c.waiting}, No scribe ${c.noScribe} (of ${c.total})`;
const moves = (plan: Plan) =>
  plan.moves
    .map((m) => {
      const e = examById.get(m.examId)!;
      return `${e.subject}: ${when(e.date, e.slot)} to ${when(m.toDate, m.toSlot)}`;
    })
    .join("; ") || "no change";

console.log(`Demo timetable (fictional, seed ${SCENARIO_SEED})`);
console.log(
  `${state.exams.length} exams, ${state.candidates.length} candidates, ${state.scribes.length} scribes, ${state.schools.length} schools\n`,
);
console.log(`${current.counts.noScribe} of ${current.counts.total} exam sittings have no scribe.`);
console.log(line(current.counts));

console.log("\nBy exam");
const count = (examId: string, label: SittingLabel) =>
  current.sittings.filter((s) => s.examId === examId && s.label === label).length;
console.table(
  [...state.exams]
    .sort((a, b) => (`${a.date}${a.slot}` < `${b.date}${b.slot}` ? -1 : 1))
    .map((e) => ({
      When: when(e.date, e.slot),
      Exam: e.subject + (e.locked ? " (locked)" : ""),
      Covered: count(e.id, "Covered"),
      Waiting: count(e.id, "Waiting for reply"),
      "No scribe": count(e.id, "No scribe"),
    })),
);

console.log("Best result by number of moves");
options.forEach((plan, k) => console.log(`  ${k === 0 ? "0 moves" : `Up to ${k}`}: ${line(plan.after)}\n    ${moves(plan)}`));

console.log("\nSmallest fixes, best first");
if (fix.plans.length === 0) {
  console.log(`  No change helps. Affected: ${fix.affectedCandidateIds.map((id) => nameOf.get(id)).join(", ")}`);
}
fix.plans.forEach((plan, i) => console.log(`  ${i + 1}. ${line(plan.after)}, ${plan.totalDaysMoved} ${plan.totalDaysMoved === 1 ? "day" : "days"} moved\n     ${moves(plan)}`));

console.log("\nMost useful scribes to ask");
for (const q of questions.slice(0, 5)) {
  const [date, slot] = q.slotKey.split("|");
  console.log(`  ${nameOf.get(q.scribeId)}, ${when(date, slot)}: could take any 1 of ${q.score} uncovered sittings`);
}
console.log(`\nWorked out in ${elapsed} ms.`);
