/**
 * A simple limit on runs for each address, so that the public link cannot use up
 * the Gemini quota. It lives in memory, so each server instance counts alone.
 */
const WINDOW_MS = 10 * 60_000;
export const RUNS_PER_WINDOW = 6;

const runs = new Map<string, number[]>();

export function allowRun(address: string, now = Date.now()): boolean {
  if (runs.size > 5000) runs.clear();
  const recent = (runs.get(address) ?? []).filter((at) => now - at < WINDOW_MS);
  if (recent.length >= RUNS_PER_WINDOW) {
    runs.set(address, recent);
    return false;
  }
  runs.set(address, [...recent, now]);
  return true;
}
