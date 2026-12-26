import { useState } from "react";
import type { FixResult, Move, Plan, TimetableState } from "@/lib/engine";
import { formatWhen, plural } from "@/lib/format";
import { Button, CountsTable } from "./ui";

export interface CheckResult {
  fix: FixResult;
  /** The best timetable with 0, up to 1 and up to 2 moves. */
  options: Plan[];
}

const namesOf = (state: TimetableState, ids: string[]) =>
  [...new Set(ids)].map((id) => state.candidates.find((c) => c.id === id)?.name).join(", ");

export function Proposal({
  state,
  result,
  onApprove,
}: {
  state: TimetableState;
  result: CheckResult;
  onApprove: (moves: Move[]) => void;
}) {
  const [index, setIndex] = useState(0);
  const { fix, options } = result;
  const plan = fix.plans[index];
  const box = "rounded-md border-2 border-action bg-surface p-4 md:p-6";

  if (!plan) {
    const settled = fix.before.noScribe === 0 && fix.before.waiting === 0;
    return (
      <section aria-labelledby="proposal-title" className={box}>
        <h2 id="proposal-title" className="text-2xl font-bold">
          {settled ? "No change needed" : "No helpful change found"}
        </h2>
        <p className="mt-1">
          {settled
            ? "Every sitting has a scribe."
            : `Moving up to ${plural(state.settings.maxMoves, "exam", "exams")} does not improve this timetable.`}
        </p>
        {fix.affectedCandidateIds.length > 0 && (
          <p className="mt-1">Students with no scribe: {namesOf(state, fix.affectedCandidateIds)}.</p>
        )}
      </section>
    );
  }

  // Each step that really uses that many moves, ending with the plan on show.
  const steps = options.filter((o, k) => o.moves.length === k && k < plan.moves.length);

  return (
    <section aria-labelledby="proposal-title" className={box}>
      <div className="grid gap-x-12 gap-y-5 lg:grid-cols-2">
        <div>
          <h2 id="proposal-title" className="text-2xl font-bold">
            Smallest fix: move {plural(plan.moves.length, "exam", "exams")}
          </h2>
          <ul className="mt-3 space-y-3">
            {plan.moves.map((move) => {
              const exam = state.exams.find((e) => e.id === move.examId)!;
              return (
                <li key={move.examId}>
                  <span className="text-lg font-bold">
                    {exam.subject} to {formatWhen(move.toDate, move.toSlot)}
                  </span>
                  <br />
                  Now {formatWhen(exam.date, exam.slot)}
                </li>
              );
            })}
          </ul>
        </div>
        <CountsTable
          caption="Exam sittings that are not covered"
          rows={[
            ...steps.map((o, k) => ({ name: k === 0 ? "Now" : `Move ${plural(k, "exam", "exams")}`, counts: o.after })),
            { name: `Move ${plural(plan.moves.length, "exam", "exams")}`, counts: plan.after, strong: true },
          ]}
        />
      </div>

      {plan.unresolved.length > 0 && (
        <p className="mt-4">Still no scribe: {namesOf(state, plan.unresolved.map((s) => s.candidateId))}.</p>
      )}
      {plan.waiting.length > 0 && (
        <p className="mt-4">Still waiting for a reply: {namesOf(state, plan.waiting.map((s) => s.candidateId))}.</p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button primary onClick={() => onApprove(plan.moves)}>
          Approve this change
        </Button>
        {fix.plans.length > 1 && (
          <Button onClick={() => setIndex((index + 1) % fix.plans.length)}>
            Show another option ({index + 1} of {fix.plans.length})
          </Button>
        )}
        <p>Worked out by plain code, not AI.</p>
      </div>
    </section>
  );
}
