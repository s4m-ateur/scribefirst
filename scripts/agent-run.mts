import { createCallModel, modelList } from "../lib/agent/gemini";
import { runAgent } from "../lib/agent/run";
import { createScenario } from "../lib/scenario";

/** One real Gemini run on the demo timetable, printed step by step. Uses quota. */
const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) throw new Error("Set GEMINI_API_KEY in .env.local first.");
const started = Date.now();
await runAgent(
  { trigger: "check_timetable", state: createScenario(), inbox: [], rejected: [], messagesSent: 0 },
  {
    models: modelList(),
    callModel: createCallModel(apiKey),
    log: (entry) => console.log(JSON.stringify(entry)),
    emit: (event) => {
      const time = `${((Date.now() - started) / 1000).toFixed(1)}s`;
      if (event.type === "tool_result") console.log(time, event.ok ? "  ok " : "  NO ", event.tool, "|", event.summary);
      else if (event.type === "message_sent" || event.type === "reply_received") console.log(time, event.type, event.message.scribeId, "|", event.message.text);
      else if (event.type !== "tool_call") console.log(time, JSON.stringify(event));
    },
  },
);
