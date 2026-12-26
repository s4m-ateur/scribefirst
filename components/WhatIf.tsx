import { useState } from "react";
import { openSlots, SLOTS, type Engine, type Move, type Slot, type TimetableState } from "@/lib/engine";
import { formatDate, SLOT_NAMES, statusSentence } from "@/lib/format";
import { Button, CountsTable, Panel } from "./ui";

const FIELD = "mt-1 block min-h-11 w-full rounded-md border border-ink bg-surface px-2";

export function WhatIf({
  state,
  engine,
  examId,
  onExamChange,
  onApprove,
}: {
  state: TimetableState;
  engine: Engine;
  examId: string;
  onExamChange: (examId: string) => void;
  onApprove: (moves: Move[]) => void;
}) {
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState<Slot>("AM");
  const exam = state.exams.find((e) => e.id === examId);
  const dates = [...new Set(openSlots(state.settings).map((s) => s.date))];
  const move: Move | null = exam && date ? { examId: exam.id, toDate: date, toSlot: slot } : null;
  const test = move ? engine.testChange([move]) : null;
  const allowed = test !== null && test.violations.length === 0;

  return (
    <Panel labelledBy="whatif-title">
      <h2 id="whatif-title" className="text-xl font-bold">
        What if?
      </h2>
      <p>Try one exam on another date. Nothing changes until you approve.</p>
      <div className="mt-3 space-y-3">
        <label className="block">
          Exam
          <select id="whatif-exam" className={FIELD} value={examId} onChange={(e) => onExamChange(e.target.value)}>
            <option value="">Choose an exam</option>
            {state.exams.map((e) => (
              <option key={e.id} value={e.id}>
                {e.subject}, now {formatDate(e.date)}
                {e.locked ? " (locked)" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          New date
          <select className={FIELD} value={date} onChange={(e) => setDate(e.target.value)}>
            <option value="">Choose a date</option>
            {dates.map((d) => (
              <option key={d} value={d}>
                {formatDate(d)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          Session
          <select className={FIELD} value={slot} onChange={(e) => setSlot(e.target.value as Slot)}>
            {SLOTS.map((s) => (
              <option key={s} value={s}>
                {SLOT_NAMES[s]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div role="status" className="mt-4">
        {test && !allowed && (
          <>
            <p className="font-bold">This change is not possible.</p>
            <ul className="list-disc pl-5">
              {test.violations.map((v, i) => (
                <li key={i}>{v.message}</li>
              ))}
            </ul>
          </>
        )}
        {test && allowed && (
          <>
            <p className="font-bold">{statusSentence(test.plan.after)}.</p>
            <CountsTable
              caption={`Effect on all ${test.plan.after.total} sittings`}
              rows={[
                { name: "Now", counts: test.plan.before },
                { name: "With this change", counts: test.plan.after, strong: true },
              ]}
            />
          </>
        )}
      </div>
      {move && allowed && (
        <div className="mt-3">
          <Button onClick={() => onApprove([move])}>Approve this change</Button>
        </div>
      )}
    </Panel>
  );
}
