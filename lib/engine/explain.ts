import { slotKey } from "./dates";
import { effectiveAvailability, fitsCandidate, getRulePack, schoolEventKeys } from "./eligibility";
import type { SittingResult, TimetableState } from "./types";

/** Where the scribes who fit one student stand in one slot. The last four add up to `fitting`. */
export interface SittingReasons {
  /** Scribes who match on city, language and year. */
  fitting: number;
  atSchoolEvent: number;
  otherwiseBusy: number;
  free: number;
  unknown: number;
}

export function explainSitting(state: TimetableState, sitting: SittingResult): SittingReasons {
  const candidate = state.candidates.find((c) => c.id === sitting.candidateId);
  if (!candidate) throw new Error(`Unknown candidate: ${sitting.candidateId}`);
  const pack = getRulePack(state);
  const eventKeys = schoolEventKeys(state);
  const [date, slot] = sitting.slotKey.split("|") as [string, "AM" | "PM"];
  const key = slotKey(date, slot);
  const reasons: SittingReasons = { fitting: 0, atSchoolEvent: 0, otherwiseBusy: 0, free: 0, unknown: 0 };

  for (const scribe of state.scribes) {
    if (!fitsCandidate(scribe, candidate, pack)) continue;
    reasons.fitting++;
    if (scribe.schoolId !== undefined && eventKeys.has(`${scribe.schoolId}|${key}`)) {
      reasons.atSchoolEvent++;
      continue;
    }
    const { status } = effectiveAvailability(scribe, key, eventKeys);
    if (status === "busy") reasons.otherwiseBusy++;
    else reasons[status]++;
  }
  return reasons;
}
