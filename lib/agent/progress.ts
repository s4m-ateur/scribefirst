import type { TimetableState } from "../engine";
import type { AgentEvent, InboxMessage } from "./types";

/** What the browser knows about a run. It is enough to continue the run from any point. */
export interface Progress {
  state: TimetableState;
  inbox: InboxMessage[];
  messagesSent: number;
}

/** Adds one event. Returns the same `state` object unless a scribe's availability changed. */
export function applyEvent(progress: Progress, event: AgentEvent): Progress {
  if (event.type === "state_patch") {
    const { scribeId, slotKey, availability } = event;
    const scribes = progress.state.scribes.map((s) =>
      s.id === scribeId ? { ...s, availability: { ...s.availability, [slotKey]: availability } } : s,
    );
    return { ...progress, state: { ...progress.state, scribes } };
  }
  if (event.type !== "message_sent" && event.type !== "reply_received") return progress;
  return {
    ...progress,
    // A reply typed by the visitor is already here, unread. Replace it instead of adding it twice.
    inbox: [...progress.inbox.filter((m) => m.id !== event.message.id), event.message],
    messagesSent: progress.messagesSent + (event.type === "message_sent" ? 1 : 0),
  };
}
