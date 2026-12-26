import { describe, it } from "vitest";
import { finishByRules } from "../lib/agent/planner";
import { applyEvent } from "../lib/agent/progress";
import { createToolbox } from "../lib/agent/toolbox";
import type { AgentEvent } from "../lib/agent/types";
import { expectCorrectEnd, fresh, play, startOf } from "./failure-helpers";
import { goodRun } from "./fake-model";

describe("a lost connection", async () => {
  const { events: whole } = await play(goodRun);
  const last = whole.findIndex((e) => e.type === "proposal");
  const cuts = Array.from({ length: last + 1 }, (_, i) => i);

  it.each(cuts)("after event %i: the rules in the browser finish", (cut) => {
    const events = whole.slice(0, cut);
    const emit = (e: AgentEvent) => void events.push(e);
    finishByRules(createToolbox({ ...fresh, ...events.reduce(applyEvent, startOf()) }, emit), emit, "Lost.");
    expectCorrectEnd(events, "rules");
  });
});
