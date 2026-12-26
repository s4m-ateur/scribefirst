import { writeFileSync } from "node:fs";
import { chromium, type Page } from "@playwright/test";
import { applyEvent, type Progress } from "../lib/agent/progress";
import { createToolbox } from "../lib/agent/toolbox";
import type { AgentEvent } from "../lib/agent/types";
import { createEngine } from "../lib/engine/engine";
import { createScenario } from "../lib/scenario";

/**
 * Presses the real button on the live site several times and checks each result
 * against the engine. Every run is printed and saved, failures included.
 * Usage: npm run live-runs -- [runs] [seconds between starts]
 */
const SITE = process.env.E2E_URL ?? "https://scribefirst.vercel.app";
const runs = Number(process.argv[2] ?? 8);
const gapMs = Number(process.argv[3] ?? 110) * 1000;

/** Keeps a copy of everything the agent route sends, even if the connection breaks. */
async function record(page: Page) {
  await page.addInitScript(() => {
    const store = ((window as unknown as { agentText: string[] }).agentText = []) as string[];
    const real = window.fetch;
    window.fetch = async (...args) => {
      const response = await real(...args);
      if (!String(args[0]).includes("/api/agent") || !response.body) return response;
      const [mine, theirs] = response.body.tee();
      const at = store.push("") - 1;
      void (async () => {
        const reader = mine.pipeThrough(new TextDecoderStream()).getReader();
        try {
          for (let r = await reader.read(); !r.done; r = await reader.read()) store[at] += r.value;
        } catch {}
      })();
      return new Response(theirs, { status: response.status, headers: response.headers });
    };
  });
}

const browser = await chromium.launch({ channel: "msedge" });
const results = [];
for (let n = 1; n <= runs; n++) {
  const started = Date.now();
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  let result: Record<string, unknown> = { run: n, at: new Date().toISOString() };
  try {
    await record(page);
    await page.goto(SITE);
    const pressed = Date.now();
    await page.getByRole("button", { name: "Check timetable" }).click();
    await page.locator("#proposal-title").waitFor({ timeout: 130_000 });
    const seconds = Math.round((Date.now() - pressed) / 100) / 10;
    const label = await page.locator("section[aria-labelledby=proposal-title]").innerText();
    const steps = await page.getByRole("group", { name: "Agent steps" }).innerText();
    const texts = await page.evaluate(() => (window as unknown as { agentText: string[] }).agentText);
    const events = texts.flatMap((t) => t.split("\n").filter((l) => l.startsWith("{") && l.endsWith("}")).map((l) => JSON.parse(l) as AgentEvent));

    // What the browser saved must hold every clear answer, and the plan must be the best one for it.
    const scenario = createScenario();
    const start: Progress = { state: scenario, inbox: [], messagesSent: 0 };
    const seen = events.reduce(applyEvent, start);
    const saved = await page.evaluate(() => localStorage.getItem("scribefirst:state:v1"));
    const state = saved ? JSON.parse(saved) : scenario;
    const unused = createToolbox({ trigger: "check_timetable", rejected: [], ...seen, state }, () => {}).unsaved();
    const best = createEngine(state).findSmallestFix().plans[0];
    const cells = (await page.locator("section[aria-labelledby=proposal-title] tbody tr").last().locator("td").allInnerTexts()).map(Number);
    const correct = unused.length === 0 && cells[0] === best.after.noScribe && cells[1] === best.after.waiting;
    result = {
      ...result,
      seconds,
      finishedBy: label.includes("Planned by the AI agent") ? "Gemini" : "rules",
      correct,
      noScribe: cells[0],
      waiting: cells[1],
      messages: seen.messagesSent,
      replies: seen.inbox.filter((m) => m.from === "scribe").length,
      saved: events.filter((e) => e.type === "state_patch").length,
      unusedClearReplies: unused.length,
      models: events.flatMap((e) => (e.type === "start" ? [e.model] : [])),
      connections: texts.length,
      takeover: /.*took over.*/.exec(steps)?.[0] ?? null,
      refusedSteps: events.flatMap((e) => (e.type === "tool_result" && !e.ok ? [e.summary] : [])),
    };
    await page.screenshot({ path: `.cache/shots/live-${n}.png`, fullPage: true });
  } catch (error) {
    result = { ...result, finishedBy: "nobody", correct: false, problem: String(error).slice(0, 200) };
  }
  await page.close();
  results.push(result);
  console.log(JSON.stringify(result));
  writeFileSync(".cache/live-runs.json", JSON.stringify(results, null, 1));
  if (n < runs) await new Promise((resolve) => setTimeout(resolve, Math.max(0, gapMs - (Date.now() - started))));
}
await browser.close();
const gemini = results.filter((r) => r.finishedBy === "Gemini").length;
console.log(`Finished by Gemini: ${gemini} of ${runs}. Correct: ${results.filter((r) => r.correct).length} of ${runs}.`);
