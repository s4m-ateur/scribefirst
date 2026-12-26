import { useRef, useState } from "react";
import type { Avoid } from "@/lib/agent/avoid";
import { finishByRules } from "@/lib/agent/planner";
import { applyEvent, type Progress } from "@/lib/agent/progress";
import { createToolbox } from "@/lib/agent/toolbox";
import type { Recording } from "@/lib/agent/recording";
import type { AgentEvent, AgentRequest, InboxMessage, Trigger } from "@/lib/agent/types";
import { effectiveAvailability, schoolEventKeys, type Move, type SlotKey } from "@/lib/engine";
import { DRAFT, getState, setState } from "@/lib/store";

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

export type RunEnd =
  | { kind: "proposal"; moves: Move[]; by: "ai" | "rules" | "recorded"; avoid?: Avoid }
  | { kind: "no_plan"; text: string };

/**
 * Runs the agent on the server and applies what scribes said as it streams in.
 * If the connection is lost, the run continues from the last event: first on the
 * server, and if that fails too, with the rule-based planner in this browser.
 */
export function useAgent(onEnd: (end: RunEnd, rejected: Move[][]) => void) {
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [running, setRunning] = useState(false);
  const [recorded, setRecorded] = useState(false);
  const [inbox, showInbox] = useState<InboxMessage[]>([]);
  /** The same messages, for code that runs between two renders. */
  const latestInbox = useRef<InboxMessage[]>([]);
  const rejected = useRef<AgentRequest["rejected"]>([]);
  const abort = useRef<AbortController | null>(null);

  function stop() {
    abort.current?.abort();
    abort.current = null;
    setRunning(false);
  }

  function setInbox(messages: InboxMessage[]) {
    latestInbox.current = messages;
    showInbox(messages);
  }

  async function run(trigger: Trigger) {
    stop();
    setRecorded(false);
    const control = new AbortController();
    abort.current = control;
    setEvents([]);
    setRunning(true);

    let progress: Progress = { state: getState(), inbox: latestInbox.current, messagesSent: 0 };
    let end: RunEnd | null = null;
    const show = (event: AgentEvent) => {
      const before = progress.state;
      progress = applyEvent(progress, event);
      if (progress.inbox !== latestInbox.current) setInbox(progress.inbox);
      if (progress.state !== before) setState(progress.state);
      if (event.type === "proposal") end = { kind: "proposal", moves: event.moves, by: event.by, avoid: event.avoid };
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

  /** Shows a saved Gemini run at its real pace. The caller resets the demo first. */
  async function play(recording: Recording) {
    stop();
    const control = new AbortController();
    abort.current = control;
    setInbox([]);
    setEvents([]);
    setRecorded(true);
    setRunning(true);
    let progress: Progress = { state: DRAFT, inbox: [], messagesSent: 0 };
    const started = Date.now();
    for (const { ms, event } of recording.events) {
      await new Promise((resolve) => setTimeout(resolve, started + ms - Date.now()));
      if (control.signal.aborted) return;
      progress = applyEvent(progress, event);
      setInbox(progress.inbox);
      setState(progress.state);
      setEvents((all) => [...all, event]);
      if (event.type === "proposal") {
        setRunning(false);
        onEnd({ kind: "proposal", moves: event.moves, by: "recorded" }, []);
      }
    }
  }

  return {
    events,
    running,
    recorded,
    inbox,
    play,
    stop,
    run,
    reject(moves: Move[], reason: string) {
      rejected.current = [...rejected.current, { moves, reason }].slice(-5);
      void run("proposal_rejected");
    },
    /** The visitor answers for a scribe. The agent reads it like any other reply. */
    reply(scribeId: string, slotKey: SlotKey, text: string) {
      const state = getState();
      const scribe = state.scribes.find((s) => s.id === scribeId)!;
      const wasFree = effectiveAvailability(scribe, slotKey, schoolEventKeys(state)).status === "free";
      const id = `m${1 + Math.max(0, ...latestInbox.current.map((m) => Number(m.id.slice(1)) || 0))}`;
      setInbox([...latestInbox.current, { id, scribeId, slotKey, from: "scribe", text, read: false, typed: true }]);
      void run(wasFree ? "scribe_dropped_out" : "scribe_replied");
    },
    /** For a new timetable, where the old reasons may no longer hold. */
    forgetRejected() {
      rejected.current = [];
    },
    clear() {
      stop();
      setEvents([]);
      setRecorded(false);
      setInbox([]);
      rejected.current = [];
    },
  };
}
