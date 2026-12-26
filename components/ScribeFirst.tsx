"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { applyMoves, createEngine, type Move, type TimetableState } from "@/lib/engine";
import { plural, statusSentence } from "@/lib/format";
import { DRAFT, getServerState, getState, setState, subscribe } from "@/lib/store";
import { Calendar, ExamList } from "./Calendar";
import type { ExamView } from "./ExamButton";
import { ExamDetails } from "./ExamDetails";
import { Proposal, type CheckResult } from "./Proposal";
import { Rules } from "./Rules";
import { Status } from "./Status";
import { Button } from "./ui";
import { WhatIf } from "./WhatIf";

/** Shows exam cards travelling to their new place, unless the user prefers less motion. */
function withMotion(update: () => void) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (still || !document.startViewTransition) update();
  else document.startViewTransition(() => flushSync(update));
}

export function ScribeFirst() {
  const state = useSyncExternalStore(subscribe, getState, getServerState);
  const engine = useMemo(() => createEngine(state), [state]);
  const coverage = useMemo(() => engine.coverage(), [engine]);

  const [view, setView] = useState<"calendar" | "list">("calendar");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [whatIfExam, setWhatIfExam] = useState("");
  const [checking, setChecking] = useState(false);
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
  const selected = views.find((v) => v.exam.id === selectedId);

  function runCheck() {
    setChecking(true);
    setAnnouncement("Checking the timetable.");
    // Let the browser show the busy state before the search starts.
    setTimeout(() => {
      const fix = engine.findSmallestFix();
      const options = Array.from({ length: state.settings.maxMoves + 1 }, (_, k) => engine.bestWithMoves(k));
      setCheck({ state, result: { fix, options } });
      setChecking(false);
      const best = fix.plans[0];
      setAnnouncement(
        best
          ? `Check finished. Moving ${plural(best.moves.length, "exam", "exams")} changes sittings with no scribe from ${best.before.noScribe} to ${best.after.noScribe}.`
          : "Check finished. No helpful change found.",
      );
    }, 50);
  }

  function approve(moves: Move[]) {
    // Test again at the moment of approval, so that only a valid change is saved.
    const { violations, plan } = engine.testChange(moves);
    if (violations.length > 0) {
      setAnnouncement(`Not saved. ${violations[0].message}`);
      return;
    }
    withMotion(() => {
      setState({ ...state, exams: applyMoves(state.exams, moves) });
      setWhatIfExam("");
      setAnnouncement(`Timetable updated. ${statusSentence(plan.after)}.`);
    });
    statusHeading.current?.focus();
  }

  function reset() {
    withMotion(() => {
      setState(DRAFT);
      setCheck(null);
      setSelectedId(null);
      setWhatIfExam("");
      setView("calendar");
      setAnnouncement("Demo reset to the draft timetable.");
    });
  }

  function closeDetails() {
    const examId = selectedId;
    setSelectedId(null);
    const cards = document.querySelectorAll<HTMLElement>(`[data-exam="${examId}"]`);
    [...cards].find((card) => card.offsetParent !== null)?.focus();
  }

  function tryDate(examId: string) {
    setWhatIfExam(examId);
    document.getElementById("whatif-exam")?.focus();
  }

  const listProps = { views, settings: state.settings, selectedId, onSelect: setSelectedId };

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-10 focus:bg-surface focus:p-3"
      >
        Skip to the timetable
      </a>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-[90rem] flex-wrap items-center justify-between gap-4 px-4 py-4 md:px-6">
          <div>
            <h1 className="text-2xl font-bold">ScribeFirst</h1>
            <p>Finds exams that clash with scribes&apos; school exams, and the smallest date change that fixes it.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button primary onClick={runCheck} disabled={checking} aria-busy={checking}>
              {checking ? "Checking…" : "Check timetable"}
            </Button>
            <Button onClick={reset}>Reset demo</Button>
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto max-w-[90rem] space-y-6 px-4 py-6 md:px-6">
        <section aria-labelledby="status-title">
          <h2 id="status-title" ref={statusHeading} tabIndex={-1} className="text-2xl font-bold tabular-nums md:text-3xl">
            {statusSentence(coverage.counts)}
          </h2>
          <p className="mt-2 flex flex-wrap gap-2">
            <Status label="No scribe" count={coverage.counts.noScribe} />
            <Status label="Waiting for reply" count={coverage.counts.waiting} />
            <Status label="Covered" count={coverage.counts.covered} />
          </p>
          <p className="mt-2">
            {state.collegeName}, draft timetable. Demo data: all people, schools and colleges are fictional.
          </p>
        </section>

        <p role="status" className="sr-only">
          {announcement}
        </p>

        {result && <Proposal key={JSON.stringify(result.fix.plans[0]?.moves)} state={state} result={result} onApprove={approve} />}

        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <section aria-labelledby="timetable-title">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 id="timetable-title" className="text-xl font-bold">
                Exam timetable
              </h2>
              <div role="group" aria-label="Timetable view" className="hidden md:flex">
                {(["calendar", "list"] as const).map((name) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={view === name}
                    onClick={() => setView(name)}
                    className={`min-h-11 border border-ink px-4 first:rounded-l-md last:-ml-px last:rounded-r-md ${
                      view === name ? "bg-ink font-bold text-white" : "bg-surface"
                    }`}
                  >
                    {name === "calendar" ? "Calendar" : "List"}
                  </button>
                ))}
              </div>
            </div>
            <p className="mb-3">Select an exam to see its students and why any of them has no scribe.</p>
            {view === "calendar" && (
              <div className="hidden md:block">
                <Calendar {...listProps} />
              </div>
            )}
            <div className={view === "calendar" ? "md:hidden" : ""}>
              <ExamList {...listProps} />
            </div>
          </section>

          <div className="space-y-6">
            {selected && (
              <ExamDetails view={selected} state={state} onClose={closeDetails} onTryDate={tryDate} />
            )}
            <WhatIf
              state={state}
              engine={engine}
              examId={whatIfExam}
              onExamChange={setWhatIfExam}
              onApprove={approve}
            />
          </div>
        </div>

        <Rules
          state={state}
          onPackChange={(rulePackId) => setState({ ...state, settings: { ...state.settings, rulePackId } })}
        />
      </main>
    </>
  );
}
