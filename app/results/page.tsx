import type { Metadata } from "next";
import Link from "next/link";
import { outcomeOf, summarise, type BenchmarkRow } from "@/lib/benchmark";
import results from "@/lib/benchmark-results.json";
import { plural } from "@/lib/format";

export const metadata: Metadata = {
  title: "Benchmark | ScribeFirst",
  description: "What moving up to two exams did in 50 random, made-up timetables.",
};

const rows = results as unknown as BenchmarkRow[];
const total = summarise(rows);
const short = total.timetables - total.noShortage;
const LABELS = { "no shortage": "No shortage", fixed: "Fixed", reduced: "Reduced", "not helped": "Not helped" };
const cell = "px-2 py-1.5 text-right";

export default function Results() {
  return (
    <>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto max-w-[60rem] px-4 py-4 md:px-6">
          <p className="text-xl font-bold">ScribeFirst</p>
          <Link href="/" className="inline-flex min-h-11 items-center text-action underline underline-offset-4">
            Back to the timetable
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-[60rem] space-y-8 px-4 py-8 md:px-6">
        <section>
          <h1 className="text-3xl font-bold md:text-4xl">
            Moving up to 2 exams fixed {total.fixed} of {plural(short, "shortage", "shortages")}
          </h1>
          <p className="mt-2 max-w-[42rem] text-lg">
            We tested {total.timetables} random, made-up timetables. {total.noShortage} had no shortage, so no exam needed to
            move. Of the other {short}, {total.fixed} were fixed, {total.reduced} still had some sittings with no scribe, and{" "}
            {total.notHelped} did not get better at all.
          </p>
        </section>

        <section aria-labelledby="totals">
          <h2 id="totals" className="text-xl font-bold">
            All {total.timetables} timetables together
          </h2>
          <table className="mt-2 w-full max-w-[36rem] border-collapse bg-surface tabular-nums">
            <caption className="pb-1 text-left">{total.sittings} exam sittings</caption>
            <thead>
              <tr className="border-b border-ink">
                <td />
                <th scope="col" className={`${cell} font-normal`}>No scribe</th>
                <th scope="col" className={`${cell} font-normal`}>Waiting</th>
              </tr>
            </thead>
            <tbody>
              {["Draft", "Up to 1 exam moved", "Up to 2 exams moved"].map((name, k) => (
                <tr key={name} className="border-b border-line">
                  <th scope="row" className="px-2 py-1.5 text-left font-normal">{name}</th>
                  <td className={`${cell} text-xl font-bold`}>{total.noScribe[k]}</td>
                  <td className={`${cell} text-xl`}>{total.waiting[k]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 max-w-[42rem]">
            &quot;Waiting&quot; means that a scribe could come but has not said yes, so it is not a confirmed scribe.
          </p>
        </section>

        <section aria-labelledby="method">
          <h2 id="method" className="text-xl font-bold">How it was measured</h2>
          <ul className="mt-2 max-w-[42rem] list-disc space-y-1 pl-5">
            <li>Plain code only. No AI was used and no scribe was asked.</li>
            <li>Seeds 1 to 50 were fixed before the first run. None was dropped or replaced.</li>
            <li>
              Each timetable has random exam dates, school exam weeks, students and scribes, and every draft follows the
              timetable rules.
            </li>
            <li>The same best-possible matching of scribes to students is used for the draft and for every change.</li>
          </ul>
        </section>

        <section aria-labelledby="limits">
          <h2 id="limits" className="text-xl font-bold">Limits</h2>
          <p className="mt-2 max-w-[42rem]">
            The data is made up. These numbers show what the search does on this kind of data. They do not prove results at
            a real college.
          </p>
        </section>

        <section aria-labelledby="every">
          <h2 id="every" className="text-xl font-bold">Every timetable</h2>
          <table className="mt-2 w-full border-collapse bg-surface tabular-nums">
            <caption className="pb-1 text-left">Sittings with no scribe, by the number of exams that may move</caption>
            <thead>
              <tr className="border-b border-ink">
                <th scope="col" className="px-2 py-1.5 text-left font-normal">Seed</th>
                <th scope="col" className={`${cell} hidden font-normal sm:table-cell`}>Sittings</th>
                <th scope="col" className={`${cell} font-normal`}>Draft</th>
                <th scope="col" className={`${cell} font-normal`}>1 move</th>
                <th scope="col" className={`${cell} font-normal`}>2 moves</th>
                <th scope="col" className="px-2 py-1.5 text-left font-normal">Result</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const outcome = outcomeOf(row);
                return (
                  <tr key={row.seed} className="border-b border-line">
                    <th scope="row" className="px-2 py-1.5 text-left font-normal">{row.seed}</th>
                    <td className={`${cell} hidden sm:table-cell`}>{row.best[0].total}</td>
                    {row.best.map((counts, k) => (
                      <td key={k} className={cell}>{counts.noScribe}</td>
                    ))}
                    <td className={`px-2 py-1.5 ${outcome === "no shortage" ? "" : "font-bold"}`}>{LABELS[outcome]}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </main>
    </>
  );
}
