import { useState } from "react";
import type { FixResult, Move, Plan, TimetableState } from "@/lib/engine";
import { formatWhen, plural } from "@/lib/format";
import { Status } from "./Status";
import { Button, CountsTable, Panel } from "./ui";

export interface CheckResult {
  fix: FixResult;
  /** The best timetable with 0, up to 1 and up to 2 moves. */
  options: Plan[];
}

const namesOf = (state: TimetableState, ids: string[]) =>
  [...new Set(ids)].map((id) => state.candidates.find((c) => c.id === id)?.name).join(", ");

function MoveLine({ state, move }: { state: TimetableState; move: Move }) {
  const exam = state.exams.find((e) => e.id === move.examId)!;
  return (
    <>
      <strong>{exam.subject}</strong> from {formatWhen(exam.date, exam.slot)} to{" "}
      <strong>{formatWhen(move.toDate, move.toSlot)}</strong>
    </>
  );
}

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

  if (!plan) {
    const settled = fix.before.noScribe === 0 && fix.before.waiting === 0;
    return (
      <Panel labelledBy="proposal-title">
        <h2 id="proposal-title" className="text-xl font-bold">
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
      </Panel>
    );
  }

  return (
    <Panel labelledBy="proposal-title">
      <h2 id="proposal-title" className="text-xl font-bold">
        Suggested change: move {plural(plan.moves.length, "exam", "exams")}
      </h2>
      <p>Found by the timetable checker, which is plain code and not AI. Nothing changes until you approve.</p>

      <div className="mt-3 grid gap-x-8 gap-y-4 lg:grid-cols-2">
        <div>
          {fix.plans.length > 1 && (
            <fieldset className="mb-3">
              <legend className="font-bold">Choose a plan</legend>
              {fix.plans.map((p, i) => (
                <label key={i} className="flex min-h-11 items-center gap-2">
                  <input
                    type="radio"
                    name="plan"
                    className="size-5 shrink-0 accent-action"
                    checked={i === index}
                    onChange={() => setIndex(i)}
                  />
                  <span className="tabular-nums">
                    Plan {i + 1}: {plural(p.moves.length, "exam", "exams")} moved by{" "}
                    {plural(p.totalDaysMoved, "day", "days")} in total
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          <h3 className="font-bold">What moves</h3>
          <ul className="list-disc space-y-1 pl-5">
            {plan.moves.map((move) => (
              <li key={move.examId}>
                <MoveLine state={state} move={move} />
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-4">
          <CountsTable
            caption={`Before and after plan ${index + 1}, out of ${plan.after.total} sittings`}
            rows={[
              { name: "Before", counts: plan.before },
              { name: "After", counts: plan.after, strong: true },
            ]}
          />
          <CountsTable
            caption="Best result for each number of moves"
            rows={options.map((o, i) => ({
              name: i === 0 ? "No moves" : i === 1 ? "Up to 1 move" : `Up to ${i} moves`,
              counts: o.after,
            }))}
          />
        </div>
      </div>

      <h3 className="mt-3 font-bold">Still not covered after this plan</h3>
      {plan.unresolved.length + plan.waiting.length === 0 && <p>Nobody. Every sitting has a scribe.</p>}
      {plan.unresolved.length > 0 && (
        <p className="mt-1 flex flex-wrap gap-2">
          <Status label="No scribe" /> {namesOf(state, plan.unresolved.map((s) => s.candidateId))}
        </p>
      )}
      {plan.waiting.length > 0 && (
        <p className="mt-1 flex flex-wrap gap-2">
          <Status label="Waiting for reply" /> {namesOf(state, plan.waiting.map((s) => s.candidateId))}
        </p>
      )}
      <div className="mt-4">
        <Button primary onClick={() => onApprove(plan.moves)}>
          Approve plan {index + 1}
        </Button>
      </div>
    </Panel>
  );
}
