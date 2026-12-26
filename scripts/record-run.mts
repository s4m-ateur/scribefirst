import { writeFileSync } from "node:fs";
import type { Recording } from "../lib/agent/recording";
import type { AgentEvent, AgentRequest } from "../lib/agent/types";
import { createScenario } from "../lib/scenario";

/** Saves one real Gemini run from the deployed site, for "Play a recorded run". Uses quota. */
const site = process.env.E2E_URL ?? "https://scribefirst.vercel.app";
const request: AgentRequest = { trigger: "check_timetable", state: createScenario(), inbox: [], rejected: [], messagesSent: 0 };
const started = Date.now();
const response = await fetch(`${site}/api/agent`, { method: "POST", body: JSON.stringify(request) });
const events: Recording["events"] = [];
let rest = "";
const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
for (let read = await reader.read(); !read.done; read = await reader.read()) {
  const lines = (rest + read.value).split("\n");
  rest = lines.pop()!;
  for (const line of lines) if (line.trim()) events.push({ ms: Date.now() - started, event: JSON.parse(line) as AgentEvent });
}
const proposal = events.map((e) => e.event).find((e) => e.type === "proposal");
const models = events.flatMap(({ event }) => (event.type === "start" ? [event.model] : []));
if (proposal?.by !== "ai" || events.some((e) => e.event.type === "takeover")) {
  const reason = events.flatMap(({ event }) => (event.type === "error" || event.type === "takeover" ? [event.text] : []));
  throw new Error(`Not saved, because Gemini did not finish this run. ${reason.join(" ")}`);
}
const recording: Recording = { recordedAt: new Date().toISOString(), model: models.at(-1)!, events };
writeFileSync("lib/agent/recorded-run.json", `${JSON.stringify(recording, null, 1)}\n`);
console.log(`Saved ${events.length} events from ${recording.model}, ${events.at(-1)!.ms} ms.`);
