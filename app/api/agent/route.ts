import { createCallModel, modelList } from "@/lib/agent/gemini";
import { allowRun } from "@/lib/agent/limits";
import { parseRequest } from "@/lib/agent/request";
import { runAgent } from "@/lib/agent/run";
import type { AgentEvent } from "@/lib/agent/types";

export const maxDuration = 60;

const line = (event: AgentEvent) => `${JSON.stringify(event)}\n`;
const HEADERS = { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" };

function refuse(status: number, code: "too_many_runs" | "bad_request" | "ai_unavailable", text: string) {
  return new Response(line({ type: "error", code, text }) + line({ type: "done" }), { status, headers: HEADERS });
}

export async function POST(request: Request) {
  // Other websites may not use this route from a visitor's browser.
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) {
    return refuse(403, "bad_request", "This request came from another website.");
  }
  const parsed = parseRequest(await request.text());
  if (!parsed) return refuse(400, "bad_request", "The timetable data was not valid.");

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return refuse(503, "ai_unavailable", "The AI is not set up on this server.");

  const address = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  if (!allowRun(address)) {
    return refuse(429, "too_many_runs", "The AI has been used many times from this connection. Try again in a few minutes.");
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const emit = (event: AgentEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(line(event)));
        } catch {
          open = false; // The visitor left.
        }
      };
      try {
        await runAgent(parsed, { models: modelList(), callModel: createCallModel(apiKey), emit });
      } catch (error) {
        console.error("Agent run failed:", error instanceof Error ? error.name : "unknown error");
        emit({ type: "error", code: "ai_unavailable", text: "The AI is unavailable right now." });
        emit({ type: "done" });
      }
      if (open) controller.close();
    },
  });
  return new Response(stream, { headers: HEADERS });
}
