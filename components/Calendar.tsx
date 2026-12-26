import { Fragment, type ReactNode } from "react";
import { datesInRange, isSunday, SLOTS, type Settings } from "@/lib/engine";
import { formatDate, SLOT_NAMES } from "@/lib/format";
import { ExamButton, type ExamView } from "./ExamButton";

interface Props {
  views: ExamView[];
  settings: Settings;
  selectedId: string | null;
  onSelect: (examId: string) => void;
  /** The details of the selected exam, when they belong under its week or date. */
  details?: ReactNode;
}

function weeks(settings: Settings): string[][] {
  const result: string[][] = [[]];
  for (const date of datesInRange(settings.windowStart, settings.windowEnd)) {
    if (isSunday(date)) result.push([]);
    else result[result.length - 1].push(date);
  }
  return result.filter((week) => week.length > 0);
}

/** One table for each week: dates across, sessions down. */
export function Calendar({ views, settings, selectedId, onSelect, details }: Props) {
  const selectedDate = views.find((v) => v.exam.id === selectedId)?.exam.date;
  return (
    <div className="space-y-3">
      {weeks(settings).map((week, i) => (
        <Fragment key={week[0]}>
        <table className="w-full table-fixed border-collapse bg-surface">
          <caption className="sr-only">
            Week {i + 1}: {formatDate(week[0])} to {formatDate(week[week.length - 1])}
          </caption>
          <thead>
            <tr>
              <td className="w-[5.5rem] border border-line" />
              {week.map((date) => (
                <th key={date} scope="col" className="border border-line px-2 py-1 text-left tabular-nums">
                  {formatDate(date)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {SLOTS.map((slot) => (
              <tr key={slot}>
                <th scope="row" className="border border-line px-1.5 py-2 text-left align-top font-normal">
                  {SLOT_NAMES[slot]}
                </th>
                {week.map((date) => {
                  if (settings.holidays.includes(date)) {
                    return slot === SLOTS[0] ? (
                      <td key={date} rowSpan={SLOTS.length} className="border border-line bg-page px-2 py-1 align-top">
                        Holiday
                      </td>
                    ) : null;
                  }
                  return (
                    <td key={date} className="h-11 border border-line p-1 align-top">
                      <div className="space-y-1">
                        {views
                          .filter((v) => v.exam.date === date && v.exam.slot === slot)
                          .map((v) => (
                            <ExamButton key={v.exam.id} view={v} selected={v.exam.id === selectedId} onSelect={onSelect} />
                          ))}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {details && selectedDate && week.includes(selectedDate) && details}
        </Fragment>
      ))}
    </div>
  );
}

/** The same information as the calendar, in date order. */
export function ExamList({ views, settings, selectedId, onSelect, details }: Props) {
  const dates = datesInRange(settings.windowStart, settings.windowEnd).filter(
    (date) => settings.holidays.includes(date) || views.some((v) => v.exam.date === date),
  );
  return (
    <ul className="space-y-4">
      {dates.map((date) => (
        <li key={date}>
          <h3 className="mb-1 tabular-nums">
            {formatDate(date)}
            {settings.holidays.includes(date) && ", holiday"}
          </h3>
          {SLOTS.map((slot) =>
            views
              .filter((v) => v.exam.date === date && v.exam.slot === slot)
              .map((v) => (
                <div key={v.exam.id} className="mb-2 grid grid-cols-[5.5rem_minmax(0,1fr)]">
                  <p>{SLOT_NAMES[slot]}</p>
                  <ExamButton view={v} selected={v.exam.id === selectedId} onSelect={onSelect} />
                  {details && v.exam.id === selectedId && <div className="col-span-2 mt-2">{details}</div>}
                </div>
              )),
          )}
        </li>
      ))}
    </ul>
  );
}
