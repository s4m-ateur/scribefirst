import type { TimetableState } from "./engine";
import { createScenario } from "./scenario";
import { parseState } from "./schema";

/** Change the version whenever the scenario or the state shape changes. */
const STORAGE_KEY = "scribefirst:state:v1";

/** The draft timetable as it was before any approved change. */
export const DRAFT: TimetableState = createScenario();

let current: TimetableState | null = null;
const listeners = new Set<() => void>();

function load(): TimetableState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return (saved && parseState(JSON.parse(saved))) || DRAFT;
  } catch {
    return DRAFT; // Storage can be blocked or damaged. The demo still works without it.
  }
}

export const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const getState = (): TimetableState => (current ??= load());
export const getServerState = (): TimetableState => DRAFT;

export function setState(next: TimetableState): void {
  current = next;
  try {
    if (next === DRAFT) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Keep working from memory.
  }
  listeners.forEach((listener) => listener());
}
