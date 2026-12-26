import { useRef, useState } from "react";
import type { Move, TimetableState } from "@/lib/engine";
import type { AgentEvent, AgentRequest, InboxMessage, Trigger } from "@/lib/agent/types";
import { getState, setState } from "@/lib/store";

async function* readEvents(response: Response): AsyncGenerator<AgentEvent> {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  while (true) {
    const { value, done } = await reader.read();
    const lines = (rest + (value ?? "")).split("\n");
    rest = done ? "" : lines.pop()!;
    for (const line of lines) if (line.trim()) yield JSON.parse(line) as AgentEvent;
    if (done) return;
  }
}

function applyPatch(state: TimetableState, patch: Extract<AgentEvent, { type: "state_patch" }>): TimetableState {
  return {
    ...state,
    scribes: state.scribes.map((s) =>
      s.id === patch.scribeId ? { ...s, availability: { ...s.availability, [patch.slotKey]: patch.availability } } : s,
    ),
  };
}

export type RunEnd = { kind: "proposal"; moves: Move[] } | { kind: "no_plan"; text: string } | { kind: "failed"; text: string };

/** Runs the agent on the server and applies what scribes said as it streams in. */
export function useAgent(onEnd: (end: RunEnd) => void) {
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [running, setRunning] = useState(false);
  const inbox = useRef<InboxMessage[]>([]);
  const rejected = useRef<AgentRequest["rejected"]>([]);
  const abort = useRef<AbortController | null>(null);

  function stop() {
    abort.current?.abort();
    abort.current = null;
    setRunning(false);
  }

  async function run(trigger: Trigger) {
    stop();
    const control = new AbortController();
    abort.current = control;
    setEvents([]);
    setRunning(true);
    let end: RunEnd = { kind: "failed", text: "The AI is unavailable right now." };
    try {
      const body: AgentRequest = { trigger, state: getState(), inbox: inbox.current, rejected: rejected.current };
      const response = await fetch("/api/agent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: control.signal,
      });
      for await (const event of readEvents(response)) {
        if (control.signal.aborted) return;
        setEvents((all) => [...all, event]);
        if (event.type === "state_patch") setState(applyPatch(getState(), event));
        if (event.type === "message_sent" || event.type === "reply_received") inbox.current = [...inbox.current, event.message];
        if (event.type === "proposal") end = { kind: "proposal", moves: event.moves };
        if (event.type === "needs_human") end = { kind: "no_plan", text: event.text };
        if (event.type === "error") end = { kind: "failed", text: event.text };
      }
    } catch {
      if (control.signal.aborted) return; // Stopped on purpose.
    }
    if (control.signal.aborted) return;
    setRunning(false);
    onEnd(end);
  }

  return {
    events,
    running,
    stop,
    run,
    reject(moves: Move[], reason: string) {
      rejected.current = [...rejected.current, { moves, reason }].slice(-5);
      void run("proposal_rejected");
    },
    clear() {
      stop();
      setEvents([]);
      inbox.current = [];
      rejected.current = [];
    },
  };
}
