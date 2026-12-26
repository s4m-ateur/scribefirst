import type { Content, FunctionCall, GenerateContentResponse } from "@google/genai";
import { clearFacts } from "../lib/agent/replies";
import type { CallModel } from "../lib/agent/run";

/** What the model has been told so far: each tool's latest result. */
export type Seen = Record<string, Record<string, unknown> | undefined>;
export type ScriptStep = (seen: Seen) => FunctionCall[] | string | Error;

/** Stands in for Gemini in tests. Each step may look at earlier tool results, like a model would. */
export function fakeModel(steps: ScriptStep[]): { callModel: CallModel; models: string[]; contents: Content[][] } {
  const seen: Seen = {};
  const models: string[] = [];
  const seenContents: Content[][] = [];
  let at = 0;
  return {
    models,
    contents: seenContents,
    callModel: async (model, { contents }) => {
      models.push(model);
      seenContents.push([...contents]);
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

const toMessages = (questions: unknown): FunctionCall[] =>
  (questions as { scribeId: string; date: string; slot: string; name: string }[]).map((q) =>
    call("message_scribe", { scribeId: q.scribeId, date: q.date, slot: q.slot, text: `Hi ${q.name}, could you be a scribe for a student on {when}?` }),
  );

const saveAndSearch: ScriptStep = (seen) => {
  const replies = seen.read_replies!.replies as { replyId: string; text: string }[];
  seen.handled = seen.read_replies;
  return [
    ...replies.flatMap((r) => clearFacts(r.text).map((fact) => call("record_availability", { replyId: r.replyId, ...fact }))),
    call("find_smallest_fix", { why: "Replies changed what we know." }),
  ];
};

/** What a sensible model does next: save new replies, then ask who is left, then propose. */
export const next: ScriptStep = (seen) => {
  if (seen.read_replies !== seen.handled) return saveAndSearch(seen);
  const { askThese, plans } = seen.find_smallest_fix as {
    askThese: unknown[];
    plans: { moves: { examId: string; toDate: string; toSlot: string }[]; after: { noScribe: number; waiting: number } }[];
  };
  if (askThese.length > 0) return [...toMessages(askThese), call("read_replies")];
  if (plans.length === 0) return "Nothing helps.";
  return [
    call("propose_plan", {
      moves: plans[0].moves.map(({ examId, toDate, toSlot }) => ({ examId, toDate, toSlot })),
      expectedNoScribe: plans[0].after.noScribe,
      expectedWaiting: plans[0].after.waiting,
    }),
  ];
};

/** A sensible run: check, ask, read, save what is clear, search, ask again while it helps, and propose. */
export const goodRun: ScriptStep[] = [
  () => [call("check_shortages", { why: "I want to see where help is missing." }), call("rank_questions")],
  (seen) => toMessages(seen.rank_questions!.askThese),
  () => [call("read_replies")],
  ...Array.from({ length: 8 }, () => next),
];
