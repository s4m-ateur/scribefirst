import { useEffect, useRef } from "react";
import type { AgentEvent, InboxMessage, ToolName } from "@/lib/agent/types";

interface Step {
  id: string;
  text: string;
  tool?: ToolName;
  why?: string;
  data?: unknown;
  notice?: boolean;
  messages: InboxMessage[];
}

const modelName = (id: string) =>
  id
    .split("-")
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");

/** Turns the event stream into steps. The words come from code, and only "why" comes from the model. */
function toSteps(events: AgentEvent[]): Step[] {
  const steps: Step[] = [];
  let why: string | undefined;
  let messages: InboxMessage[] = [];
  events.forEach((event, i) => {
    if (event.type === "start") {
      const text = steps.length === 0 ? `Started ${modelName(event.model)}.` : steps.at(-1)?.notice
            ? `Continuing with ${modelName(event.model)}.`
            : `That model did not answer. ${modelName(event.model)} continues from the same step.`;
      steps.push({ id: `e${i}`, text, messages: [] });
    } else if (event.type === "thinking_summary") why = event.text;
    else if (event.type === "message_sent" || event.type === "reply_received") messages.push(event.message);
    else if (event.type === "tool_result") {
      const routine = ["message_scribe", "read_replies", "record_availability"].includes(event.tool);
      steps.push({ id: `e${i}`, tool: event.tool, text: event.summary, why: routine ? undefined : why, data: event.data, messages });
      why = undefined;
      messages = [];
    } else if (event.type === "takeover") {
      why = undefined;
      steps.push({ id: `e${i}`, text: event.text, notice: true, messages: [] });
    } else if (event.type === "reconnecting") {
      messages = [];
      steps.push({ id: `e${i}`, text: "The connection was lost. Continuing from the last step.", notice: true, messages: [] });
    } else if (event.type === "needs_human" || event.type === "error") steps.push({ id: `e${i}`, text: event.text, messages: [] });
  });
  return steps;
}

export function AgentActivity({
  events,
  running,
  recorded,
  nameOf,
}: {
  events: AgentEvent[];
  running: boolean;
  /** Where the steps come from when they are not live. */
  recorded: string | null;
  nameOf: (scribeId: string) => string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const steps = toSteps(events);

  useEffect(() => {
    if (running) panel.current?.scrollIntoView({ block: "nearest" });
  }, [running]);
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [steps.length, running]);

  return (
    <section ref={panel} aria-labelledby="activity-title" className="rounded-md border border-line bg-surface">
      <h2 id="activity-title" className="px-4 pt-3 text-xl font-bold">
        {recorded ? "Recorded run, not live" : "What the AI agent is doing"}
      </h2>
      <p className="px-4">{recorded ?? "Simulated messages. No real person is contacted."}</p>
      {events.some((e) => e.type === "takeover") && (
        <p className="mt-2 bg-waiting-tint px-4 py-1 font-bold">The AI stopped. The rule-based planner took over.</p>
      )}
      <div
        ref={box}
        tabIndex={0}
        role="group"
        aria-label="Agent steps"
        className="mt-2 h-40 overflow-y-auto border-t border-line px-4 py-2 lg:h-64"
      >
        <ol className="space-y-3">
          {steps.map((step) => (
            <li key={step.id} className={step.notice ? "bg-waiting-tint p-2" : undefined}>
              <p className="font-bold">{step.text}</p>
              {step.why && <p>{step.why}</p>}
              {step.messages.map((m) => (
                <p key={m.id} className="mt-1 border-l-4 border-line pl-2">
                  {m.from === "scribe" && <strong>{nameOf(m.scribeId)}: </strong>}
                  <span lang={/\p{Script=Devanagari}/u.test(m.text) ? "hi" : undefined}>{m.text}</span>
                </p>
              ))}
              {step.tool && (
                <details>
                  <summary className="-my-2 min-h-11 cursor-pointer py-2.5 text-action">Tool: {step.tool}</summary>
                  <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words bg-page p-2 font-sans" tabIndex={0}>
                    {JSON.stringify(step.data, null, 1)}
                  </pre>
                </details>
              )}
            </li>
          ))}
        </ol>
        {running && <p className="mt-3">Working…</p>}
      </div>
    </section>
  );
}
