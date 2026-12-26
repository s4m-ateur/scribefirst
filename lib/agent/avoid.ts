import type { Move } from "../engine";
import { formatDate } from "../format";
import { WEEKDAY_NAMES, type Weekday } from "./replies";

/** Limits that the agent reads from the coordinator's reason. Code applies them. */
export interface Avoid {
  weekdays?: Weekday[];
  dates?: string[];
  slots?: ("AM" | "PM")[];
  /** Exams that must stay where they are. */
  examIds?: string[];
}

export const weekdayOf = (date: string): string =>
  ["Sunday", ...WEEKDAY_NAMES][new Date(`${date}T00:00:00Z`).getUTCDay()];

export const allows = (avoid: Avoid, move: Move): boolean =>
  !avoid.weekdays?.some((d) => d === weekdayOf(move.toDate)) &&
  !avoid.dates?.includes(move.toDate) &&
  !avoid.slots?.includes(move.toSlot) &&
  !avoid.examIds?.includes(move.examId);

/** Plain words for the screen, such as "Saturdays and Mon 8 Feb". Empty when there are no limits. */
export function describeAvoid(avoid: Avoid, subjectOf: (examId: string) => string): string {
  const parts = [
    ...(avoid.weekdays ?? []).map((d) => `${d}s`),
    ...(avoid.dates ?? []).map(formatDate),
    ...(avoid.slots ?? []).map((s) => (s === "AM" ? "mornings" : "afternoons")),
    ...(avoid.examIds ?? []).map((id) => `moving ${subjectOf(id)}`),
  ];
  return parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}
