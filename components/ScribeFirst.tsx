"use client";

import Link from "next/link";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { applyMoves, createEngine, type Move, type TimetableState } from "@/lib/engine";
import { formatDate, plural, statusSentence } from "@/lib/format";
import { allows } from "@/lib/agent/avoid";
import { firstRole } from "@/lib/agent/reply-choice";
import type { Recording } from "@/lib/agent/recording";
import recordedRun from "@/lib/agent/recorded-run.json";
import { DRAFT, getServerState, getState, setState, subscribe } from "@/lib/store";
import { AgentActivity } from "./AgentActivity";
import { Calendar, ExamList } from "./Calendar";
import { countOf, type ExamView } from "./ExamButton";
import { ExamDetails } from "./ExamDetails";
import { ReplyAsScribe } from "./ReplyAsScribe";
import { Proposal, type CheckResult } from "./Proposal";
import { Rules } from "./Rules";
import { Button } from "./ui";
import { useAgent, type RunEnd } from "./useAgent";

const recording = recordedRun as unknown as Recording;
const RECORDED_LABEL = `Gemini did these steps on ${formatDate(recording.recordedAt.slice(0, 10))}. Simulated messages.`;

/** Shows exam cards travelling to their new place, unless the user prefers less motion. */
function withMotion(update: () => void) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still || !document.startViewTransition) update();
  else document.startViewTransition(() => flushSync(update));
}

function useMedia(query: string, onServer: boolean): boolean {
  return useSyncExternalStore(
    (listener) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", listener);
      return () => media.removeEventListener("change", listener);
    },
    () => window.matchMedia(query).matches,
    () => onServer,
  );
}

/** The agent's plan first, then the other plans that the checker found. */
function toResult(state: TimetableState, end: RunEnd, rejected: Move[][]): CheckResult {
  const engine = createEngine(state);
  const key = (moves: Move[]) => moves.map((m) => `${m.examId}${m.toDate}${m.toSlot}`).sort().join();
  const refused = new Set(rejected.map(key));
  // The other options respect the same limits as the agent's plan.
  const avoid = end.kind === "proposal" ? end.avoid : undefined;
  const found = engine.findSmallestFix(3 + rejected.length, avoid && ((move) => allows(avoid, move)));
  const fix = { ...found, plans: found.plans.filter((p) => !refused.has(key(p.moves))).slice(0, 3) };
  const options = Array.from({ length: state.settings.maxMoves + 1 }, (_, k) => engine.bestWithMoves(k));
  if (end.kind !== "proposal") return { fix, options, by: "search" };
  const tested = engine.testChange(end.moves);
  if (tested.violations.length > 0) return { fix, options, by: "search" };
  const others = fix.plans.filter((p) => key(p.moves) !== key(end.moves));
  return { fix: { ...fix, plans: [tested.plan, ...others].slice(0, 3) }, options, by: end.by };
}

export function ScribeFirst() {
  const state = useSyncExternalStore(subscribe, getState, getServerState);
  const engine = useMemo(() => createEngine(state), [state]);
  const coverage = useMemo(() => engine.coverage(), [engine]);

  const [view, setView] = useState<"calendar" | "list">("calendar");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [check, setCheck] = useState<{ state: TimetableState; result: CheckResult } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const statusHeading = useRef<HTMLHeadingElement>(null);

  // A result only counts for the timetable it was worked out from.
  const result = check?.state === state ? check.result : null;

  const views: ExamView[] = state.exams.map((exam) => {
    const draft = DRAFT.exams.find((e) => e.id === exam.id);
    const moved = draft && (draft.date !== exam.date || draft.slot !== exam.slot);
    return {
      exam,
      programme: state.programmes.find((p) => p.id === exam.programmeId)?.name ?? exam.programmeId,
      sittings: coverage.sittings.filter((s) => s.examId === exam.id),
      ...(moved ? { movedFrom: draft } : {}),
    };
  });
  // Until someone picks an exam, show the one with the biggest problem.
  const selected =
    views.find((v) => v.exam.id === selectedId) ??
    [...views].sort(
      (a, b) =>
        countOf(b, "No scribe") - countOf(a, "No scribe") ||
        countOf(b, "Waiting for reply") - countOf(a, "Waiting for reply"),
    )[0];

  const agent = useAgent((end, rejected) => {
    const latest = getState();
    const next = toResult(latest, end, rejected);
    setCheck({ state: latest, result: next });
    const best = next.fix.plans[0];
    const intro = end.kind === "no_plan" ? end.text : end.by !== "rules" ? "The agent has a plan." : "The AI stopped. The rule-based planner has a plan.";
    setAnnouncement(
      best
        ? `${intro} Moving ${plural(best.moves.length, "exam", "exams")} changes sittings with no scribe from ${best.before.noScribe} to ${best.after.noScribe}.`
        : intro,
    );
  });

  function runCheck() {
    setCheck(null);
    setAnnouncement("The agent is checking the timetable.");
    void agent.run("check_timetable");
  }

  function reject(moves: Move[], reason: string) {
    setCheck(null);
    setAnnouncement("Sent your reason. The agent is planning again.");
    agent.reject(moves, reason);
  }

  function reply(...args: Parameters<typeof agent.reply>) {
    setCheck(null);
    setAnnouncement("Reply sent. The agent is planning again.");
    agent.reply(...args);
  }

  function playRecording() {
    reset();
    setAnnouncement("Playing a recorded run. It is not live.");
    void agent.play(recording);
  }

  function approve(moves: Move[]) {
    // Test again at the moment of approval, so that only a valid change is saved.
    const { violations, plan } = engine.testChange(moves);
    if (violations.length > 0) {
      setAnnouncement(`Not saved. ${violations[0].message}`);
      return;
    }
    agent.stop();
    agent.forgetRejected();
    withMotion(() => {
      setSelectedId(selected?.exam.id ?? null);
      setState({ ...state, exams: applyMoves(state.exams, moves) });
      setAnnouncement(`Timetable updated. ${statusSentence(plan.after)}.`);
    });
    statusHeading.current?.focus();
  }

  function reset() {
    agent.clear();
    withMotion(() => {
      setState(DRAFT);
      setCheck(null);
      setSelectedId(null);
      setView("calendar");
      setAnnouncement("Demo reset to the draft timetable.");
    });
  }

  function select(examId: string) {
    flushSync(() => setSelectedId(examId));
    document.getElementById("details-title")?.focus();
  }

  const canReply = agent.events.length > 0 || agent.inbox.length > 0;
  const plan = result?.fix.plans[0];
  const first = useMemo(() => firstRole(state, agent.inbox, plan?.moves ?? []), [state, agent.inbox, plan]);
  function jumpTo(id: string) {
    const title = document.getElementById(id);
    title?.focus({ preventScroll: true });
    title?.scrollIntoView({ block: "start" });
  }

  // Wide screens show the details beside the timetable. Smaller ones show them under the selected week or exam.
  const wide = useMedia("(min-width: 1280px)", true);
  const phone = useMedia("(max-width: 767px)", false);
  const asList = phone || view === "list";
  const details = selected && (
    <ExamDetails view={selected} state={state} engine={engine} onApprove={approve} />
  );

  const listProps = { views, settings: state.settings, selectedId: selected?.exam.id ?? null, onSelect: select };

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-10 focus:bg-surface focus:p-3"
      >
        Skip to the timetable
      </a>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto max-w-[84rem] px-4 py-4 md:px-6">
          <h1 className="text-xl font-bold">ScribeFirst</h1>
          <p>Checks exam dates before they are published, so that every student who needs a scribe has one.</p>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto max-w-[84rem] space-y-8 px-4 py-8 md:px-6">
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <section aria-labelledby="status-title">
            <h2 id="status-title" ref={statusHeading} tabIndex={-1} className="text-3xl font-bold tabular-nums md:text-4xl">
              {statusSentence(coverage.counts)}
            </h2>
            <p className="mt-2 max-w-[42rem] text-lg">
              A sitting is one student taking one exam. A scribe writes down the student&apos;s answers. These scribes are
              school students, so they cannot come when their own school has exams.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button primary={!result} onClick={runCheck} disabled={agent.running} aria-busy={agent.running}>
                {agent.running ? "Checking…" : "Check timetable"}
              </Button>
              {/* Shown from the start of a run, so that nothing moves when it ends. */}
              {(agent.running || canReply) && (
                <Button onClick={() => jumpTo("reply-title")} disabled={agent.running}>
                  Reply as a scribe
                </Button>
              )}
              {(state !== DRAFT || agent.running || agent.events.length > 0) && <Button onClick={reset}>Reset demo</Button>}
              {plan && (
                <span className="md:hidden">
                  <Button primary onClick={() => jumpTo("proposal-title")}>
                    See the plan
                  </Button>
                </span>
              )}
            </div>
          </section>
          {(agent.running || agent.events.length > 0) && (
            <AgentActivity
              events={agent.events}
              running={agent.running}
              recorded={agent.recorded ? RECORDED_LABEL : null}
              nameOf={(id) => state.scribes.find((x) => x.id === id)?.name ?? id}
            />
          )}
        </div>

        <p role="status" className="sr-only">
          {announcement}
        </p>

        {result && (
          <Proposal
            key={JSON.stringify(result.fix.plans[0]?.moves)}
            state={state}
            result={result}
            onApprove={approve}
            onReject={reject}
          />
        )}

        {canReply && (
          <ReplyAsScribe
            state={state}
            coverage={coverage}
            first={first}
            inbox={agent.inbox}
            disabled={agent.running}
            onReply={reply}
          />
        )}

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_18rem]">
          <section aria-labelledby="timetable-title">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 id="timetable-title" className="text-xl font-bold">
                Exam timetable
              </h2>
              <button
                type="button"
                onClick={() => setView(view === "calendar" ? "list" : "calendar")}
                className="hidden min-h-11 px-2 text-action underline underline-offset-4 md:block"
              >
                {view === "calendar" ? "Show as a list" : "Show as a calendar"}
              </button>
            </div>
            {view === "calendar" && (
              <div className="hidden md:block">
                <Calendar {...listProps} details={!wide && !asList ? details : null} />
              </div>
            )}
            <div className={view === "calendar" ? "md:hidden" : ""}>
              <ExamList {...listProps} details={!wide && asList ? details : null} />
            </div>
          </section>

          {wide && <div className="sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto">{details}</div>}
        </div>

        <footer className="border-t border-line pt-4">
          <p>Demo data. All people, schools and colleges are fictional.</p>
          <div className="flex flex-wrap gap-x-6">
            <button type="button" onClick={playRecording} className="min-h-11 text-left text-action underline underline-offset-4">
              Play a recorded run (resets the demo)
            </button>
            <Link href="/results" className="inline-flex min-h-11 items-center text-action underline underline-offset-4">
              See the benchmark
            </Link>
          </div>
          <Rules
            state={state}
            onPackChange={(rulePackId) => {
              agent.stop();
              setState({ ...state, settings: { ...state.settings, rulePackId } });
            }}
          />
        </footer>
      </main>
    </>
  );
}
