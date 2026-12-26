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

export const countOf = (view: ExamView, label: SittingLabel) => view.sittings.filter((s) => s.label === label).length;

/** Every problem with its count, so that the cards add up to the summary. */
function CardStatus({ view }: { view: ExamView }) {
  const problems = (["No scribe", "Waiting for reply"] as const).filter((label) => countOf(view, label) > 0);
  if (problems.length === 0) return <Status label="Covered" />;
  return (
    <span className="flex flex-col items-start gap-0.5">
      {problems.map((label) => (
        <Status key={label} label={label} count={countOf(view, label)} />
      ))}
    </span>
  );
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
  const { exam, programme, movedFrom } = view;
  return (
    <button
      type="button"
      data-exam={exam.id}
      aria-pressed={selected}
      onClick={() => onSelect(exam.id)}
      style={{ viewTransitionName: `exam-${exam.id}` }}
      className={`flex min-h-11 w-full flex-col items-start rounded-sm border bg-surface p-1.5 text-left leading-snug hover:border-action ${
        selected ? "border-action outline-2 outline-action" : "border-line"
      }`}
    >
      <span className="font-bold">{exam.subject}</span>
      <span>{programme}</span>
      <CardStatus view={view} />
      {movedFrom && (
        <span className="mt-1 text-action">
          Moved from {formatDate(movedFrom.date)}
          {movedFrom.date === exam.date && `, ${SLOT_NAMES[movedFrom.slot].toLowerCase()}`}
        </span>
      )}
    </button>
  );
}
