import { applyMoves, createEngine, type Move, type SlotKey, type TimetableState } from "../engine";
import type { InboxMessage } from "./types";

export interface Role {
  scribeId: string;
  slotKey: SlotKey;
}

/**
 * Who the visitor plays first. Best is a scribe who said yes and whom the plan
 * cannot do without, so that dropping out makes the agent plan again. If there
 * is nobody like that, someone the plan still waits for.
 */
export function firstRole(state: TimetableState, inbox: InboxMessage[], planMoves: Move[]): Role | null {
  const planned = { ...state, exams: applyMoves(state.exams, planMoves) };
  const { sittings, counts } = createEngine(planned).coverage();
  const asked = new Set(inbox.map((m) => `${m.scribeId}#${m.slotKey}`));

  const saidYes = sittings.flatMap((s): Role[] => {
    if (s.label !== "Covered" || !s.scribeId || !asked.has(`${s.scribeId}#${s.slotKey}`)) return [];
    const known = state.scribes.find((x) => x.id === s.scribeId)?.availability[s.slotKey];
    return known?.status === "free" && known.source === "reply" ? [{ scribeId: s.scribeId, slotKey: s.slotKey }] : [];
  });
  const needed = saidYes.find(({ scribeId, slotKey }) => {
    const scribes = planned.scribes.map((s) =>
      s.id === scribeId
        ? { ...s, availability: { ...s.availability, [slotKey]: { status: "busy", source: "reply" } as const } }
        : s,
    );
    return createEngine({ ...planned, scribes }).coverage().counts.covered < counts.covered;
  });
  if (needed) return needed;

  const waiting = sittings.flatMap((s): Role[] =>
    s.label === "Waiting for reply" && s.scribeId ? [{ scribeId: s.scribeId, slotKey: s.slotKey }] : [],
  );
  return waiting.find((r) => asked.has(`${r.scribeId}#${r.slotKey}`)) ?? waiting[0] ?? null;
}
