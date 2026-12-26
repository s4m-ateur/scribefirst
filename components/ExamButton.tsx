import type { Exam, SittingLabel, SittingResult } from "@/lib/engine";
import { formatDate, SLOT_NAMES } from "@/lib/format";
import { Status } from "./Status";

export interface ExamView {
  exam: Exam;
  programme: string;
  sittings: SittingResult[];
  /** Where the exam was in the draft, if an approved change moved it. */
  movedFrom?: Exam;
}

const ORDER: SittingLabel[] = ["No scribe", "Waiting for reply", "Covered"];

export function StatusCounts({ sittings }: { sittings: SittingResult[] }) {
  if (sittings.length === 0) return <span>No students need a scribe</span>;
  return ORDER.map((label) => {
    const count = sittings.filter((s) => s.label === label).length;
    return count > 0 ? <Status key={label} label={label} count={count} /> : null;
  });
}

export function ExamButton({
  view,
  selected,
  onSelect,
}: {
  view: ExamView;
  selected: boolean;
  onSelect: (examId: string) => void;
}) {
  const { exam, programme, sittings, movedFrom } = view;
  return (
    <button
      type="button"
      data-exam={exam.id}
      aria-pressed={selected}
      onClick={() => onSelect(exam.id)}
      style={{ viewTransitionName: `exam-${exam.id}` }}
      className={`flex min-h-11 w-full flex-col items-start gap-1 rounded-md border bg-surface p-1.5 text-left hover:border-action ${
        selected ? "border-action outline-2 outline-action" : "border-line"
      }`}
    >
      <span className="font-bold leading-snug">{exam.subject}</span>
      <span className="leading-snug">{programme}</span>
      <StatusCounts sittings={sittings} />
      {exam.locked && <span className="leading-snug">Date locked</span>}
      {movedFrom && (
        <span className="border-l-4 border-action pl-2 leading-snug">
          Moved from {formatDate(movedFrom.date)}
          {movedFrom.slot !== exam.slot || movedFrom.date === exam.date
            ? `, ${SLOT_NAMES[movedFrom.slot].toLowerCase()}`
            : ""}
        </span>
      )}
    </button>
  );
}
