import { useEffect, useRef } from "react";
import { explainSitting, extendedMinutes, type SittingResult, type TimetableState } from "@/lib/engine";
import { formatDuration, formatWhen, plural, SLOT_TIMES } from "@/lib/format";
import type { ExamView } from "./ExamButton";
import { Status } from "./Status";
import { Button, Panel } from "./ui";

function reason(state: TimetableState, sitting: SittingResult, language: string): string {
  const scribe = state.scribes.find((s) => s.id === sitting.scribeId)?.name;
  if (sitting.label === "Covered") return `Scribe: ${scribe}.`;
  if (sitting.label === "Waiting for reply") return `${scribe} fits, but we do not know yet if they are free.`;

  const r = explainSitting(state, sitting);
  if (r.fitting === 0) return `No scribe here writes ${language} and fits the rules.`;
  const intro = `${plural(r.fitting, "scribe writes", "scribes write")} ${language} and ${r.fitting === 1 ? "fits" : "fit"} the rules`;
  if (r.fitting > 1 && r.atSchoolEvent === r.fitting) return `${intro}, but they all have a school exam.`;
  const parts = [
    r.atSchoolEvent > 0 && `${r.atSchoolEvent} ${r.atSchoolEvent === 1 ? "has" : "have"} a school exam`,
    r.otherwiseBusy > 0 && `${r.otherwiseBusy} ${r.otherwiseBusy === 1 ? "is" : "are"} busy`,
    r.free + r.unknown > 0 && `${r.free + r.unknown} ${r.free + r.unknown === 1 ? "is" : "are"} needed by other students`,
  ].filter(Boolean);
  return `${intro}, but ${parts.join(", ")}.`;
}

export function ExamDetails({
  view,
  state,
  onClose,
  onTryDate,
}: {
  view: ExamView;
  state: TimetableState;
  onClose: () => void;
  onTryDate: (examId: string) => void;
}) {
  const { exam, programme, sittings } = view;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [exam.id]);

  return (
    <Panel labelledBy="details-title">
      <h2 id="details-title" ref={heading} tabIndex={-1} className="text-xl font-bold">
        {exam.subject}
      </h2>
      <p>{programme}</p>
      <p className="mt-2 tabular-nums">
        {formatWhen(exam.date, exam.slot)} ({SLOT_TIMES[exam.slot]})
      </p>
      <p>
        Paper: {formatDuration(exam.durationMin)}. With extra time: {formatDuration(extendedMinutes(exam.durationMin))}.
      </p>
      {exam.locked && <p className="mt-2">This date is locked. {exam.lockReason}.</p>}

      <h3 className="mt-4 font-bold">Students who need a scribe</h3>
      {sittings.length === 0 && <p>None for this exam.</p>}
      <ul className="divide-y divide-line">
        {sittings.map((sitting) => {
          const student = state.candidates.find((c) => c.id === sitting.candidateId)!;
          return (
            <li key={sitting.id} className="space-y-1 py-3">
              <p>
                <strong>{student.name}</strong>, writes in {student.language}
              </p>
              <Status label={sitting.label} />
              <p>{reason(state, sitting, student.language)}</p>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        {!exam.locked && <Button onClick={() => onTryDate(exam.id)}>Try another date</Button>}
        <Button onClick={onClose}>Close details</Button>
      </div>
    </Panel>
  );
}
