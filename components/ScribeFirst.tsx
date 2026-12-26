"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { applyMoves, createEngine, type Move, type TimetableState } from "@/lib/engine";
import { plural, statusSentence } from "@/lib/format";
import { DRAFT, getServerState, getState, setState, subscribe } from "@/lib/store";
import { Calendar, ExamList } from "./Calendar";
import { countOf, type ExamView } from "./ExamButton";
import { ExamDetails } from "./ExamDetails";
import { Proposal, type CheckResult } from "./Proposal";
import { Rules } from "./Rules";
import { Button } from "./ui";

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
  // Until someone picks an exam, show the one with the biggest problem.
  const selected =
    views.find((v) => v.exam.id === selectedId) ??
    [...views].sort(
      (a, b) =>
        countOf(b, "No scribe") - countOf(a, "No scribe") ||
        countOf(b, "Waiting for reply") - countOf(a, "Waiting for reply"),
    )[0];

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
      setSelectedId(selected?.exam.id ?? null);
      setState({ ...state, exams: applyMoves(state.exams, moves) });
      setAnnouncement(`Timetable updated. ${statusSentence(plan.after)}.`);
    });
    statusHeading.current?.focus();
  }

  function reset() {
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

  function backToTimetable() {
    const cards = document.querySelectorAll<HTMLElement>(`[data-exam="${selected?.exam.id}"]`);
    [...cards].find((card) => card.offsetParent !== null)?.focus();
  }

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
        <section aria-labelledby="status-title">
          <h2 id="status-title" ref={statusHeading} tabIndex={-1} className="text-3xl font-bold tabular-nums md:text-4xl">
            {statusSentence(coverage.counts)}
          </h2>
          <p className="mt-2 max-w-[42rem] text-lg">
            A sitting is one student taking one exam. A scribe writes down the student&apos;s answers. These scribes are
            school students, so they cannot come when their own school has exams.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button primary={!result} onClick={runCheck} disabled={checking} aria-busy={checking}>
              {checking ? "Checking…" : "Check timetable"}
            </Button>
            {state !== DRAFT && <Button onClick={reset}>Reset demo</Button>}
          </div>
        </section>

        <p role="status" className="sr-only">
          {announcement}
        </p>

        {result && (
          <Proposal key={JSON.stringify(result.fix.plans[0]?.moves)} state={state} result={result} onApprove={approve} />
        )}

        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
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
                <Calendar {...listProps} />
              </div>
            )}
            <div className={view === "calendar" ? "md:hidden" : ""}>
              <ExamList {...listProps} />
            </div>
          </section>

          {selected && (
            <ExamDetails view={selected} state={state} engine={engine} onBack={backToTimetable} onApprove={approve} />
          )}
        </div>

        <footer className="border-t border-line pt-4">
          <p>Demo data. All people, schools and colleges are fictional.</p>
          <Rules
            state={state}
            onPackChange={(rulePackId) => setState({ ...state, settings: { ...state.settings, rulePackId } })}
          />
        </footer>
      </main>
    </>
  );
}
