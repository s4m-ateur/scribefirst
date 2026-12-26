import { useState } from "react";
import type { Role } from "@/lib/agent/reply-choice";
import type { InboxMessage } from "@/lib/agent/types";
import type { Coverage, Slot, SlotKey, TimetableState } from "@/lib/engine";
import { formatWhen } from "@/lib/format";
import { Button } from "./ui";

const SAMPLES = [
  "Yes, I am free then.",
  "Sorry, I can't come.",
  "I'm busy that day, maybe Wednesday?",
  "Us din mera school exam hai, Friday chalega.",
];

const MAX_REPLY = 300;

/** The visitor plays a scribe: answer the agent, or drop out of a sitting that is already covered. */
export function ReplyAsScribe({
  state,
  coverage,
  first,
  inbox,
  disabled,
  onReply,
}: {
  state: TimetableState;
  coverage: Coverage;
  /** Who to start on, until the visitor picks somebody. */
  first: Role | null;
  inbox: InboxMessage[];
  disabled: boolean;
  onReply: (scribeId: string, slotKey: SlotKey, text: string) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [text, setText] = useState("");
  const nameOf = (id: string) => state.scribes.find((s) => s.id === id)?.name ?? id;
  const when = (key: string) => formatWhen(...(key.split("|") as [string, Slot]));

  const threads = [...new Set(inbox.map((m) => `${m.scribeId}#${m.slotKey}`))];
  const messagesOf = (id: string) => inbox.filter((m) => `${m.scribeId}#${m.slotKey}` === id);
  const covering = coverage.sittings.filter((s) => s.label === "Covered" && !threads.includes(`${s.scribeId}#${s.slotKey}`));
  const known = [...threads, ...covering.map((s) => `${s.scribeId}#${s.slotKey}`)];
  const start = first && `${first.scribeId}#${first.slotKey}`;
  const notAsked = start && !known.includes(start) ? start : null;
  const options = notAsked ? [...known, notAsked] : known;
  const chosen = picked && options.includes(picked) ? picked : (start ?? options[0]);
  if (!chosen) return null;

  const [scribeId, slotKey] = chosen.split("#") as [string, SlotKey];
  const covers = coverage.sittings.find((s) => s.label === "Covered" && s.scribeId === scribeId && s.slotKey === slotKey);
  const studentOf = (id: string) => state.candidates.find((c) => c.id === id)?.name;

  return (
    <section aria-labelledby="reply-title" className="rounded-md border border-line bg-surface p-4 md:p-6">
      <h2 id="reply-title" tabIndex={-1} className="scroll-mt-6 text-xl font-bold">
        Reply as a scribe
      </h2>
      <p>Type any answer. The agent reads it and plans again.</p>
      <div className="mt-4 grid items-start gap-x-12 gap-y-4 lg:grid-cols-2">
        <div>
          <label className="block font-bold">
            You are
            <select
              className="mt-1 block min-h-11 w-full rounded-md border border-ink bg-surface px-2 font-normal"
              value={chosen}
              onChange={(e) => setPicked(e.target.value)}
            >
              {threads.length > 0 && (
                <optgroup label="Asked by the agent">
                  {threads.map((id) => {
                    const [scribe, key] = id.split("#");
                    return (
                      <option key={id} value={id}>
                        {nameOf(scribe)}, {when(key)}
                      </option>
                    );
                  })}
                </optgroup>
              )}
              {notAsked && (
                <optgroup label="Not asked yet">
                  <option value={notAsked}>
                    {nameOf(first!.scribeId)}, {when(first!.slotKey)}
                  </option>
                </optgroup>
              )}
              <optgroup label="Already covering an exam">
                {covering.map((s) => (
                  <option key={s.id} value={`${s.scribeId}#${s.slotKey}`}>
                    {nameOf(s.scribeId!)}, {when(s.slotKey)}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          <div className="mt-3 space-y-2">
            {messagesOf(chosen).map((m) => (
              <p key={m.id} className="border-l-4 border-line pl-2">
                <strong>{m.from === "scribe" ? nameOf(m.scribeId) : "Agent"}: </strong>
                <span lang={/\p{Script=Devanagari}/u.test(m.text) ? "hi" : undefined}>{m.text}</span>
              </p>
            ))}
            {covers && (
              <p>
                {nameOf(scribeId)} is writing for {studentOf(covers.candidateId)} on {when(slotKey)}.
              </p>
            )}
          </div>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim() || disabled) return;
            setPicked(chosen); // Stay with this scribe, so that the conversation stays in view.
            onReply(scribeId, slotKey, text.trim());
            setText("");
          }}
        >
          <label className="block font-bold">
            Your reply
            <textarea
              required
              rows={2}
              maxLength={MAX_REPLY}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="mt-1 block w-full rounded-md border border-ink bg-surface p-2 font-normal"
            />
          </label>
          <p className="mt-2">Or start from an example:</p>
          <ul className="flex flex-wrap gap-x-4">
            {SAMPLES.map((sample) => (
              <li key={sample}>
                <button
                  type="button"
                  onClick={() => setText(sample)}
                  className="min-h-11 text-left text-action underline underline-offset-4"
                >
                  {sample}
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-2">
            <Button type="submit" disabled={disabled}>
              Send reply
            </Button>
          </div>
        </form>
      </div>
    </section>
  );
}
