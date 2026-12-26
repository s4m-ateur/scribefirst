import type { FunctionCall, GenerateContentResponse } from "@google/genai";
import type { CallModel } from "../lib/agent/run";

/** What the model has been told so far: each tool's latest result. */
export type Seen = Record<string, Record<string, unknown> | undefined>;
export type ScriptStep = (seen: Seen) => FunctionCall[] | string | Error;

/** Stands in for Gemini in tests. Each step may look at earlier tool results, like a model would. */
export function fakeModel(steps: ScriptStep[]): { callModel: CallModel; models: string[]; openings: string[] } {
  const seen: Seen = {};
  const models: string[] = [];
  const openings: string[] = [];
  let at = 0;
  return {
    models,
    openings,
    callModel: async (model, { contents }) => {
      models.push(model);
      openings.push(contents[0].parts?.[0].text ?? "");
      for (const part of contents.at(-1)?.parts ?? []) {
        if (part.functionResponse) seen[part.functionResponse.name!] = part.functionResponse.response;
      }
      const reply = steps[at++]?.(seen) ?? "Finished.";
      if (reply instanceof Error) throw reply;
      const parts = typeof reply === "string" ? [{ text: reply }] : reply.map((functionCall) => ({ functionCall }));
      return { candidates: [{ content: { role: "model", parts } }] } as GenerateContentResponse;
    },
  };
}

export const call = (name: string, args: Record<string, unknown> = {}): FunctionCall => ({ name, args });
export const httpError = (status: number) => Object.assign(new Error("secret request details"), { status });

/** A sensible run: check, ask two scribes, read, save what is clear, search and propose. */
export const goodRun: ScriptStep[] = [
  () => [call("check_shortages", { why: "I want to see where help is missing." }), call("rank_questions")],
  (seen) => {
    const questions = seen.rank_questions!.questions as { scribeId: string; date: string; slot: string }[];
    const sessions = new Map(questions.map((q) => [`${q.date}${q.slot}`, q]));
    return [...sessions.values()].map((q) =>
      call("message_scribe", { scribeId: q.scribeId, date: q.date, slot: q.slot, text: "Could you write for a student?" }),
    );
  },
  () => [call("read_replies")],
  (seen) => {
    const replies = seen.read_replies!.replies as { replyId: string; text: string }[];
    return [
      ...replies.map((r) =>
        call("record_availability", {
          replyId: r.replyId,
          day: "asked_day",
          status: /yes|free|haan|sure|theek|हाँ/i.test(r.text) ? "free" : "busy",
          quote: r.text,
        }),
      ),
      call("find_smallest_fix", { why: "Replies changed what we know." }),
    ];
  },
  (seen) => {
    const plan = (seen.find_smallest_fix!.plans as { moves: { examId: string; toDate: string; toSlot: string }[]; after: { noScribe: number; waiting: number } }[])[0];
    return [
      call("propose_plan", {
        moves: plan.moves.map(({ examId, toDate, toSlot }) => ({ examId, toDate, toSlot })),
        expectedNoScribe: plan.after.noScribe,
        expectedWaiting: plan.after.waiting,
      }),
    ];
  },
  // The first proposal may be held back once, so send it again.
  (seen) => {
    const plan = (seen.find_smallest_fix!.plans as { moves: { examId: string; toDate: string; toSlot: string }[]; after: { noScribe: number; waiting: number } }[])[0];
    return [
      call("propose_plan", {
        moves: plan.moves.map(({ examId, toDate, toSlot }) => ({ examId, toDate, toSlot })),
        expectedNoScribe: plan.after.noScribe,
        expectedWaiting: plan.after.waiting,
      }),
    ];
  },
];
