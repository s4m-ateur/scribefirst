import { useState } from "react";
import {
  explainSitting,
  extendedMinutes,
  openSlots,
  SLOTS,
  type Engine,
  type Move,
  type SittingResult,
  type Slot,
  type TimetableState,
} from "@/lib/engine";
import { formatDate, formatDuration, formatWhen, SLOT_NAMES } from "@/lib/format";
import type { ExamView } from "./ExamButton";
import { Status } from "./Status";
import { Button, CountsTable } from "./ui";

/** Why nobody can write for a student in this language, in one sentence. */
function reason(state: TimetableState, sitting: SittingResult, language: string): string {
  const r = explainSitting(state, sitting);
  if (r.fitting === 0) return `No scribe here writes ${language} and fits the rules.`;
  if (r.atSchoolEvent === r.fitting && r.fitting > 1) {
    return `All ${r.fitting} ${language} scribes have a school exam at this time.`;
  }
  const parts = [
    r.atSchoolEvent > 0 && `${r.atSchoolEvent} at a school exam`,
    r.otherwiseBusy > 0 && `${r.otherwiseBusy} busy`,
    r.free + r.unknown > 0 && `${r.free + r.unknown} needed by other students`,
  ].filter(Boolean);
  return `${r.fitting} ${language} ${r.fitting === 1 ? "scribe" : "scribes"}: ${parts.join(", ")}.`;
}

/** Try the exam on another date. Shows the effect at once and saves nothing. */
function WhatIf({
  examId,
  state,
  engine,
  onApprove,
}: {
  examId: string;
  state: TimetableState;
  engine: Engine;
  onApprove: (moves: Move[]) => void;
}) {
  const [target, setTarget] = useState("");
  const [toDate, toSlot] = target.split("|") as [string, Slot];
  const move: Move | null = target ? { examId, toDate, toSlot } : null;
  const test = move && engine.testChange([move]);
  const allowed = test?.violations.length === 0;
  const dates = [...new Set(openSlots(state.settings).map((s) => s.date))];
  const exam = state.exams.find((e) => e.id === examId)!;

  return (
    <div className="mt-5 border-t border-line pt-4">
      <label className="block font-bold">
        What if it moves to
        <select
          className="mt-1 block min-h-11 w-full rounded-md border border-ink bg-surface px-2 font-normal"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
        >
          <option value="">Choose a date</option>
          {dates.flatMap((date) =>
            SLOTS.filter((slot) => date !== exam.date || slot !== exam.slot).map((slot) => (
              <option key={`${date}|${slot}`} value={`${date}|${slot}`}>
                {formatDate(date)}, {SLOT_NAMES[slot].toLowerCase()}
              </option>
            )),
          )}
        </select>
      </label>
      <div role="status" className="mt-3">
        {test && !allowed && <p>Not possible. {test.violations.map((v) => v.message).join(" ")}</p>}
        {test && allowed && (
          <CountsTable
            caption="Exam sittings that are not covered"
            rows={[
              { name: "Now", counts: test.plan.before },
              { name: "If it moves", counts: test.plan.after, strong: true },
            ]}
          />
        )}
      </div>
      {move && allowed && (
        <div className="mt-3">
          <Button onClick={() => onApprove([move])}>Approve this date</Button>
        </div>
      )}
    </div>
  );
}

export function ExamDetails({
  view,
  state,
  engine,
  onBack,
  onApprove,
}: {
  view: ExamView;
  state: TimetableState;
  engine: Engine;
  onBack: () => void;
  onApprove: (moves: Move[]) => void;
}) {
  const { exam, sittings } = view;
  const studentOf = (s: SittingResult) => state.candidates.find((c) => c.id === s.candidateId)!;
  const scribeOf = (s: SittingResult) => state.scribes.find((x) => x.id === s.scribeId)?.name;
  const inStatus = (label: SittingResult["label"]) => sittings.filter((s) => s.label === label);

  // Students who write in the same language have the same reason, so say it once.
  const missing = Map.groupBy(inStatus("No scribe"), (s) => studentOf(s).language);

  return (
    <section aria-labelledby="details-title" className="rounded-md border border-line bg-surface p-4">
      <h2 id="details-title" tabIndex={-1} className="text-xl font-bold">
        {exam.subject}
      </h2>
      <p>{formatWhen(exam.date, exam.slot)}</p>
      <p>{formatDuration(extendedMinutes(exam.durationMin))}, with extra time</p>

      {missing.size > 0 && (
        <div className="mt-4 space-y-2">
          <Status label="No scribe" />
          {[...missing].map(([language, group]) => (
            <p key={language}>
              <strong>{group.map((s) => studentOf(s).name).join(", ")}</strong>
              <br />
              {reason(state, group[0], language)}
            </p>
          ))}
        </div>
      )}
      {(["Waiting for reply", "Covered"] as const).map(
        (label) =>
          inStatus(label).length > 0 && (
            <div key={label} className="mt-4">
              <Status label={label} />
              <ul className="mt-1">
                {inStatus(label).map((s) => (
                  <li key={s.id}>
                    <strong>{studentOf(s).name}</strong>
                    {label === "Covered" ? ` with ${scribeOf(s)}` : `, if ${scribeOf(s)} says yes`}
                  </li>
                ))}
              </ul>
            </div>
          ),
      )}
      {sittings.length === 0 && <p className="mt-4">No student needs a scribe for this exam.</p>}

      {exam.locked ? (
        <p className="mt-5 border-t border-line pt-4">This date is locked. {exam.lockReason}.</p>
      ) : (
        <WhatIf key={exam.id} examId={exam.id} state={state} engine={engine} onApprove={onApprove} />
      )}
      <div className="mt-4 xl:hidden">
        <Button onClick={onBack}>Back to timetable</Button>
      </div>
    </section>
  );
}
