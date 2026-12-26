import type { TimetableState } from "@/lib/engine";
import { formatDate, plural } from "@/lib/format";

export function Rules({
  state,
  onPackChange,
}: {
  state: TimetableState;
  onPackChange: (rulePackId: string) => void;
}) {
  const { settings } = state;
  return (
    <details className="rounded-md border border-line bg-surface p-4">
      <summary className="min-h-11 cursor-pointer py-2 text-xl font-bold">Rules used</summary>
      <label className="mt-2 block max-w-md">
        How far below the student a scribe must study
        <select
          className="mt-1 block min-h-11 w-full rounded-md border border-ink bg-surface px-2"
          value={settings.rulePackId}
          onChange={(e) => onPackChange(e.target.value)}
        >
          {state.rulePacks.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <p className="mt-1">Simplified for this demo. Check your exam body&apos;s current rules.</p>
      <ul className="mt-3 list-disc pl-5">
        <li>
          Exams stay between {formatDate(settings.windowStart)} and {formatDate(settings.windowEnd)}.
        </li>
        <li>No exams on Sundays or holidays: {settings.holidays.map(formatDate).join(", ")}. Second Saturdays are holidays.</li>
        <li>At most {plural(settings.maxExamsPerSlot, "exam", "exams")} in one session.</li>
        <li>Exams of one programme are at least {plural(settings.minGapDays, "day", "days")} apart.</li>
        <li>Students who need a scribe get 20 extra minutes for each hour.</li>
        <li>A scribe takes one student in one session.</li>
      </ul>
    </details>
  );
}
