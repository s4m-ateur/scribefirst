import type { Move, Slot } from "../engine";
import { plural } from "../format";
import { runStep } from "./step";
import type { Toolbox } from "./toolbox";
import type { Emit, ToolName } from "./types";


/**
 * The backup for when the AI stops. It uses the same tools and the same checks,
 * continues from whatever is already known, and never calls a model. It saves
 * only clear yes and no answers. Everything else stays unknown.
 */
export function finishByRules(toolbox: Toolbox, emit: Emit, why: string): void {
  toolbox.switchToRules();
  emit({ type: "takeover", text: `${why} The rule-based planner took over from here. It is not AI.` });
  if (toolbox.hasReasons) {
    emit({ type: "takeover", text: "It cannot read your reason. It only leaves out the plans that you rejected." });
  }
  let count = 0;
  const step = (tool: ToolName, args: unknown = {}) => runStep(toolbox, emit, `rules-${++count}`, tool, args);

  const readAndSave = () => {
    step("read_replies");
    for (const { replyId, day, status, quote } of toolbox.unsaved()) {
      step("record_availability", { replyId, day, status, quote });
    }
  };

  readAndSave();
  // Every round uses up messages, so this ends when nobody useful is left or the budget is spent.
  while (toolbox.toAsk() > 0) {
    const before = toolbox.messagesLeft;
    const { askThese } = step("rank_questions").data as {
      askThese: { scribeId: string; date: string; slot: Slot }[];
    };
    for (const { scribeId, date, slot } of askThese) {
      step("message_scribe", { scribeId, date, slot, text: "" });
    }
    if (toolbox.messagesLeft === before) break;
    readAndSave();
  }

  const { plans } = step("find_smallest_fix").data as {
    plans: { moves: Move[]; after: { noScribe: number; waiting: number } }[];
  };
  if (plans.length > 0) {
    const [{ moves, after }] = plans;
    step("propose_plan", {
      moves: moves.map(({ examId, toDate, toSlot }) => ({ examId, toDate, toSlot })),
      expectedNoScribe: after.noScribe,
      expectedWaiting: after.waiting,
    });
  }
  if (!toolbox.proposed) emit({ type: "needs_human", text: noPlanText(toolbox) });
}

export function noPlanText(toolbox: Toolbox): string {
  const { noScribe, waiting } = toolbox.counts();
  if (noScribe + waiting === 0) return "Every sitting has a scribe. No timetable change is needed.";
  const start = noScribe > 0 ? "No allowed change makes this timetable better." : "";
  if (waiting === 0) return start;
  const left = toolbox.neverAsked();
  const next =
    left === 0
      ? "Every useful scribe was asked."
      : `${plural(left, "more scribe", "more scribes")} could still be asked${toolbox.messagesLeft === 0 ? ", but this run has no messages left" : ""}.`;
  return `${start} ${plural(waiting, "sitting still waits", "sittings still wait")} for a clear yes. ${next}`.trim();
}
