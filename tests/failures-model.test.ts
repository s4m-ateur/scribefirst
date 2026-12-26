import { describe, expect, it } from "vitest";
import { expectCorrectEnd, play } from "./failure-helpers";
import { goodRun, httpError } from "./fake-model";

/** How many steps the unbroken run really takes. */
const goodSteps = (await play(goodRun)).model.models.length;
const kinds: [string, () => Error][] = [
  ["overload", () => httpError(503)],
  ["rate limit", () => Object.assign(new Error('"retryDelay":"37s"'), { status: 429 })],
  ["timeout", () => new DOMException("x", "TimeoutError") as unknown as Error],
];

describe.each(kinds)("%s", (_, error) => {
  const at = Array.from({ length: goodSteps }, (_, i) => i);

  it.each(at)("once at step %i: the AI continues from the same step", async (i) => {
    const { events, model } = await play([...goodRun.slice(0, i), error, ...goodRun.slice(i)]);
    expectCorrectEnd(events, "ai");
    expect(events.some((e) => e.type === "takeover")).toBe(false);
    // The next call gets exactly the same conversation, so nothing starts again.
    expect(model.contents[i + 1]).toEqual(model.contents[i]);
  });

  it.each(at)("for good from step %i: the rules finish and lose nothing", async (i) => {
    const { events } = await play([...goodRun.slice(0, i), ...Array.from({ length: 9 }, () => error)]);
    // The scripted run is over after its last step, so a later failure cannot happen.
    const by = events.some((e) => e.type === "takeover") ? "rules" : "ai";
    if (i < goodSteps - 1) expect(by).toBe("rules");
    expectCorrectEnd(events, by);
  });
});

it("uses replies that arrived just before the AI stopped", async () => {
  const afterReading = [...goodRun.slice(0, 3), ...Array.from({ length: 9 }, () => () => httpError(503))];
  const { events } = await play(afterReading);
  const stopped = events.findIndex((e) => e.type === "takeover");
  expect(events.slice(0, stopped).some((e) => e.type === "reply_received")).toBe(true);
  expect(events.slice(0, stopped).some((e) => e.type === "state_patch")).toBe(false);
  expect(events.slice(stopped).some((e) => e.type === "state_patch")).toBe(true);
  expectCorrectEnd(events, "rules");
});
