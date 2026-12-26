import type { Emit, ToolName } from "./types";
import type { Toolbox } from "./toolbox";

/** Runs one tool and shows it on the screen. */
export function runStep(toolbox: Toolbox, emit: Emit, id: string, tool: ToolName, args: unknown) {
  emit({ type: "tool_call", id, tool, args });
  const outcome = toolbox.run(tool, args);
  emit({ type: "tool_result", id, tool, ok: outcome.ok, summary: outcome.summary, data: outcome.data });
  return outcome;
}
