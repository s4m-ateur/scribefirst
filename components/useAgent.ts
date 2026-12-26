import { useRef, useState } from "react";
import { finishByRules } from "@/lib/agent/planner";
import { applyEvent, type Progress } from "@/lib/agent/progress";
import { createToolbox } from "@/lib/agent/toolbox";
import type { AgentEvent, AgentRequest, InboxMessage, Trigger } from "@/lib/agent/types";
import type { Move } from "@/lib/engine";
import { getState, setState } from "@/lib/store";

/** The server sends something every three seconds, so a longer silence means that the connection is dead. */
const SILENCE_MS = 10_000;

function readWithLimit<T>(read: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const silence = new Promise<never>((_, fail) => {
    timer = setTimeout(() => fail(new Error("The connection went silent.")), SILENCE_MS);
  });
  return Promise.race([read, silence]).finally(() => clearTimeout(timer));
}

async function* readEvents(response: Response): AsyncGenerator<AgentEvent> {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  while (true) {
    const { value, done } = await readWithLimit(reader.read());
    const lines = (rest + (value ?? "")).split("\n");
    rest = lines.pop()!; // An unfinished last line is dropped if the connection ends here.
    for (const line of lines) if (line.trim()) yield JSON.parse(line) as AgentEvent;
    if (done) return;
  }
}

export type RunEnd = { kind: "proposal"; moves: Move[]; by: "ai" | "rules" } | { kind: "no_plan"; text: string };

/**
 * Runs the agent on the server and applies what scribes said as it streams in.
 * If the connection is lost, the run continues from the last event: first on the
 * server, and if that fails too, with the rule-based planner in this browser.
 */
export function useAgent(onEnd: (end: RunEnd, rejected: Move[][]) => void) {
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

    let progress: Progress = { state: getState(), inbox: inbox.current, messagesSent: 0 };
    let end: RunEnd | null = null;
    const show = (event: AgentEvent) => {
      const before = progress.state;
      progress = applyEvent(progress, event);
      inbox.current = progress.inbox;
      if (progress.state !== before) setState(progress.state);
      if (event.type === "proposal") end = { kind: "proposal", moves: event.moves, by: event.by };
      if (event.type === "needs_human") end = { kind: "no_plan", text: event.text };
      setEvents((all) => [...all, event]);
    };
    const body = (): AgentRequest => ({ trigger, ...progress, rejected: rejected.current });

    let problem = "The connection to the AI was lost twice.";
    for (let attempt = 0; attempt < 2 && !end; attempt++) {
      if (attempt > 0) show({ type: "reconnecting" });
      let refused = false;
      try {
        const response = await fetch("/api/agent", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body()),
          signal: control.signal,
        });
        for await (const event of readEvents(response)) {
          if (control.signal.aborted) return;
          if (event.type === "error") {
            problem = event.text;
            refused = true;
          } else show(event);
        }
      } catch {
        // The connection failed or went silent. Try again, then use the rules.
      }
      if (control.signal.aborted) return;
      if (refused) break;
    }
    if (!end) {
      const request = body();
      finishByRules(createToolbox(request, show), show, problem);
    }
    setRunning(false);
    if (end) onEnd(end, rejected.current.map((r) => r.moves));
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
    /** For a new timetable, where the old reasons may no longer hold. */
    forgetRejected() {
      rejected.current = [];
    },
    clear() {
      stop();
      setEvents([]);
      inbox.current = [];
      rejected.current = [];
    },
  };
}
