import { checkCoverage } from "@/lib/engine";
import { createScenario } from "@/lib/scenario";

export default function Home() {
  const { counts } = checkCoverage(createScenario());

  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="text-2xl font-bold">ScribeFirst</h1>
      <p className="mt-2">
        Checks a draft exam timetable for scribe shortages before it is published.
      </p>
      <p className="mt-6 tabular-nums">
        {counts.noScribe} of {counts.total} exam sittings have no scribe.{" "}
        {counts.waiting} are waiting for a reply.
      </p>
    </main>
  );
}
