import { useState } from "react";
import type { FixResult, Move, Plan, TimetableState } from "@/lib/engine";
import { formatWhen, plural } from "@/lib/format";
import { Button, CountsTable } from "./ui";

export interface CheckResult {
  fix: FixResult;
  /** The best timetable with 0, up to 1 and up to 2 moves. */
  options: Plan[];
  /** Who proposed the first plan. The other options come from the plain search. */
  by: "ai" | "rules" | "recorded" | "search";
}

const namesOf = (state: TimetableState, ids: string[]) =>
  [...new Set(ids)].map((id) => state.candidates.find((c) => c.id === id)?.name).join(", ");

export function Proposal({
  state,
  result,
  onApprove,
  onReject,
}: {
  state: TimetableState;
  result: CheckResult;
  onApprove: (moves: Move[]) => void;
  onReject: (moves: Move[], reason: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const { fix, options } = result;
  const plan = fix.plans[index];
  const by = index === 0 ? result.by : "search";
  const box = "rounded-md border-2 border-action bg-surface p-4 md:p-6";

  if (!plan) {
    const { noScribe, waiting } = fix.before;
    return (
      <section aria-labelledby="proposal-title" className={box}>
        <h2 id="proposal-title" tabIndex={-1} className="scroll-mt-6 text-2xl font-bold">
          {noScribe > 0 ? "No helpful change found" : "No exam needs to move"}
        </h2>
        <p className="mt-1">
          {noScribe + waiting === 0
            ? "Every sitting has a scribe."
            : noScribe === 0
              ? `${plural(waiting, "sitting still waits", "sittings still wait")} for a reply.`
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
          <h2 id="proposal-title" tabIndex={-1} className="scroll-mt-6 text-2xl font-bold">
            {by === "ai" || by === "recorded" ? "The agent suggests" : "Smallest fix"}: move {plural(plan.moves.length, "exam", "exams")}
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
        {!rejecting && <Button onClick={() => setRejecting(true)}>Reject with a reason</Button>}
        <p>
          {by === "ai"
            ? "Planned by the AI agent. Counts checked by plain code."
            : by === "recorded"
              ? "From a recorded Gemini run. Counts checked by plain code."
              : by === "rules"
              ? "The AI stopped, so the rule-based planner made this plan."
              : "Worked out by plain code, not AI."}
        </p>
      </div>
      {rejecting && (
        <form
          className="mt-4 max-w-xl"
          onSubmit={(e) => {
            e.preventDefault();
            if (reason.trim()) onReject(plan.moves, reason.trim());
          }}
        >
          <label className="block font-bold">
            Why does this not work?
            <input
              autoFocus
              required
              maxLength={200}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1 block min-h-11 w-full rounded-md border border-ink bg-surface px-2 font-normal"
            />
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="submit">Send to the agent</Button>
            <Button onClick={() => setRejecting(false)}>Cancel</Button>
          </div>
        </form>
      )}
    </section>
  );
}
