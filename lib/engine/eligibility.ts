import { slotKey } from "./dates";
import type { Availability, Candidate, RulePack, Scribe, SlotKey, TimetableState } from "./types";

const UNKNOWN: Availability = { status: "unknown", source: "none" };
const BUSY_AT_SCHOOL: Availability = { status: "busy", source: "calendar" };

export function getRulePack(state: TimetableState): RulePack {
  const pack = state.rulePacks.find((p) => p.id === state.settings.rulePackId);
  if (!pack) throw new Error(`Unknown rule pack: ${state.settings.rulePackId}`);
  return pack;
}

/** City, language and academic year. Availability is checked separately. */
export function fitsCandidate(scribe: Scribe, candidate: Candidate, pack: RulePack): boolean {
  const yearsBelow = candidate.academicYear - scribe.academicYear;
  return (
    scribe.city === candidate.city &&
    scribe.languages.includes(candidate.language) &&
    yearsBelow >= pack.minYearsBelow &&
    (pack.maxYearsBelow === null || yearsBelow <= pack.maxYearsBelow)
  );
}

export function schoolEventKeys(state: TimetableState): Set<string> {
  return new Set(state.schoolEvents.map((e) => `${e.schoolId}|${slotKey(e.date, e.slot)}`));
}

/** A school event always wins over what is stored for the scribe. */
export function effectiveAvailability(
  scribe: Scribe,
  key: SlotKey,
  eventKeys: ReadonlySet<string>,
): Availability {
  if (scribe.schoolId !== undefined && eventKeys.has(`${scribe.schoolId}|${key}`)) {
    return BUSY_AT_SCHOOL;
  }
  return scribe.availability[key] ?? UNKNOWN;
}
