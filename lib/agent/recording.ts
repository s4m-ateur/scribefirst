import type { AgentEvent } from "./types";

/** A real Gemini run on the draft timetable, saved by `npm run record`. */
export interface Recording {
  recordedAt: string;
  model: string;
  /** Each event with the milliseconds since the run started. */
  events: { ms: number; event: AgentEvent }[];
}
