import { writeFileSync } from "node:fs";
import { BENCHMARK_SEEDS, outcomeOf, runBenchmarkCase, summarise } from "../lib/benchmark";

/** Runs all 50 seeds with plain code and saves every row. Uses no AI and no network. */
const rows = BENCHMARK_SEEDS.map((seed) => {
  const row = runBenchmarkCase(seed);
  console.log(`Seed ${seed}: no scribe ${row.best.map((c) => c.noScribe).join(" > ")}, ${outcomeOf(row)}`);
  return row;
});
writeFileSync("lib/benchmark-results.json", `[\n${rows.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`);
console.log(summarise(rows));
