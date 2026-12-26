import { describe, it } from "vitest";
import { applyEvent } from "../lib/agent/progress";
import { expectCorrectEnd, fresh, play, startOf } from "./failure-helpers";
import { goodRun, type ScriptStep } from "./fake-model";

/** After an interruption the model reads first, then goes on as usual. */
const resumed: ScriptStep[] = [goodRun[2], goodRun[3], goodRun[4], goodRun[5]];

describe("a lost connection", async () => {
  const { events: whole } = await play(goodRun);
  const last = whole.findIndex((e) => e.type === "proposal");
  const cuts = Array.from({ length: last + 1 }, (_, i) => i);

  it.each(cuts.filter((c) => c % 3 === 0 || c === last))("after event %i: the AI continues on the server", async (cut) => {
    const before = whole.slice(0, cut);
    const { events } = await play(resumed, { ...fresh, ...before.reduce(applyEvent, startOf()) });
    expectCorrectEnd([...before, ...events], "ai");
  });
});
