import { expect } from "vitest";
import { applyEvent, type Progress } from "../lib/agent/progress";
import { runAgent } from "../lib/agent/run";
import { createToolbox } from "../lib/agent/toolbox";
import type { AgentEvent, AgentRequest } from "../lib/agent/types";
import { createEngine } from "../lib/engine";
import { createScenario } from "../lib/scenario";
import { fakeModel, type ScriptStep } from "./fake-model";

/** Breaks the run at every possible point and checks that the end result is still right. */

export const state = createScenario();
const BUDGET = state.settings.messageBudget;
export const fresh: AgentRequest = { trigger: "check_timetable", state, inbox: [], rejected: [], messagesSent: 0 };
export const startOf = (): Progress => ({ state, inbox: [], messagesSent: 0 });

export async function play(steps: ScriptStep[], request: AgentRequest = fresh) {
  const events: AgentEvent[] = [];
  const model = fakeModel(steps);
  await runAgent(request, { models: ["a", "b"], callModel: model.callModel, emit: (e) => events.push(e), retryDelayMs: 0 });
  return { events, model };
}

/** The result must be the engine's best plan for everything that the scribes clearly said. */
export function expectCorrectEnd(events: AgentEvent[], by: "ai" | "rules") {
  const end = events.reduce(applyEvent, startOf());
  const messages = end.inbox.filter((m) => m.from === "coordinator").map((m) => `${m.scribeId} ${m.slotKey} ${m.text}`);
  expect(new Set(messages).size, "a question was sent twice").toBe(messages.length);
  expect(end.messagesSent).toBeLessThanOrEqual(BUDGET);

  const replies = end.inbox.filter((m) => m.from === "scribe");
  expect(replies.length, "a reply was lost").toBe(end.messagesSent);
  expect(createToolbox({ ...fresh, ...end }, () => {}).unsaved(), "a clear reply was not used").toEqual([]);

  const proposals = events.filter((e) => e.type === "proposal");
  expect(proposals).toHaveLength(1);
  const best = createEngine(end.state).findSmallestFix().plans[0];
  expect(proposals[0].after).toEqual(best.after);
  expect(proposals[0].by).toBe(by);
  return end;
}

