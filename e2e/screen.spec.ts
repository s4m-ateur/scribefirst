import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { finishByRules } from "../lib/agent/planner";
import { applyEvent } from "../lib/agent/progress";
import { firstRole } from "../lib/agent/reply-choice";
import { runAgent } from "../lib/agent/run";
import { createToolbox } from "../lib/agent/toolbox";
import type { AgentEvent, AgentRequest } from "../lib/agent/types";
import { applyMoves, createEngine } from "../lib/engine";
import { statusSentence } from "../lib/format";
import { createScenario } from "../lib/scenario";
import { fakeModel, goodRun } from "../tests/fake-model";

const engine = createEngine(createScenario());

/** What the rule-based planner should reach when the AI is down: the default in these tests. */
const byRules: AgentEvent[] = [];
const collect = (e: AgentEvent) => void byRules.push(e);
const fresh: AgentRequest = { trigger: "check_timetable", state: createScenario(), inbox: [], rejected: [], messagesSent: 0 };
finishByRules(createToolbox(fresh, collect), collect, "");
const after = byRules.reduce(applyEvent, { state: fresh.state, inbox: [], messagesSent: 0 });
const best = createEngine(after.state).findSmallestFix().plans[0];
const start = statusSentence(engine.coverage().counts);
const fixed = statusSentence(best.after);

const statusLine = (page: Page) => page.locator("#status-title");
const card = (page: Page, examId: string) => page.locator(`[data-exam="${examId}"]:visible`);

async function expectNoSeriousProblems(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`)).toEqual([]);
}

const noSidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

const ndjson = (events: AgentEvent[]) => events.map((e) => JSON.stringify(e)).join("\n") + "\n";

/** Answers with a real agent run driven by a scripted model, so that tests use no quota. */
async function withAgent(page: Page) {
  const requests: AgentRequest[] = [];
  await page.route("**/api/agent", async (route) => {
    const request = route.request().postDataJSON() as AgentRequest;
    requests.push(request);
    const events: AgentEvent[] = [];
    await runAgent(request, { models: ["gemini-test"], callModel: fakeModel(goodRun).callModel, emit: (e) => events.push(e) });
    await route.fulfill({ contentType: "application/x-ndjson", body: ndjson(events) });
  });
  return requests;
}

test.beforeEach(async ({ page }) => {
  // By default the AI is down, which also checks that the plain-code check still works.
  await page.route("**/api/agent", (route) =>
    route.fulfill({
      status: 503,
      body: ndjson([{ type: "error", code: "ai_unavailable", text: "The AI is unavailable right now." }, { type: "done" }]),
    }),
  );
  await page.goto("/");
});

test("checks, proposes, and changes the timetable only after approval", async ({ page }) => {
  await expect(statusLine(page)).toHaveText(start);
  await page.getByRole("button", { name: "Check timetable" }).click();
  await expect(page.getByRole("heading", { name: /Smallest fix/ })).toBeVisible();
  await expect(statusLine(page)).toHaveText(start);

  await page.getByRole("button", { name: "Approve this change" }).click();
  await expect(statusLine(page)).toHaveText(fixed);
  await expect(statusLine(page)).toBeFocused();
  await expect(page.getByRole("heading", { name: /Smallest fix/ })).toBeHidden();
  for (const move of best.moves) await expect(card(page, move.examId)).toContainText("Moved from");

  await page.reload();
  await expect(statusLine(page)).toHaveText(fixed);
  await page.getByRole("button", { name: "Reset demo" }).click();
  await expect(statusLine(page)).toHaveText(start);
});

test("opens on the worst exam and explains it, then follows the keyboard", async ({ page }) => {
  const details = page.locator("#details-title");
  await expect(details).toHaveText("Business Law");
  await expect(page.getByText(/scribes have a school exam at this time/).first()).toBeVisible();

  await card(page, "his-2").focus();
  await page.keyboard.press("Enter");
  await expect(details).toHaveText("World History");
  await expect(details).toBeFocused();
});

const boxOf = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!;

test("wide laptops keep the details in view beside the timetable, even for the last week", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await card(page, "csc-3").click();
  await expect(page.locator("#details-title")).toHaveText("Discrete Mathematics");
  await expect(page.locator("#details-title")).toBeInViewport();
  const [details, exam] = [await boxOf(page, "#details-title"), await boxOf(page, '[data-exam="csc-3"]:visible')];
  expect(details.x).toBeGreaterThan(exam.x + exam.width);
});

test("narrower laptops show the details directly under the selected week", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 720 });
  for (const [examId, weekIndex] of [["his-1", 0], ["his-2", 1]] as const) {
    await card(page, examId).click();
    await expect(page.locator("#details-title")).toBeInViewport();
    const details = await boxOf(page, "#details-title");
    const tables = await page.locator("table:has([data-exam])").all();
    const [week, next] = [await tables[weekIndex].boundingBox(), await tables[weekIndex + 1].boundingBox()];
    expect(details.y).toBeGreaterThan(week!.y + week!.height);
    expect(details.y - (week!.y + week!.height)).toBeLessThan(60);
    expect(details.y).toBeLessThan(next!.y);
  }
});

test("phones show the details directly under the selected exam", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await card(page, "his-2").click();
  await expect(page.locator("#details-title")).toBeFocused();
  const [details, exam] = [await boxOf(page, "#details-title"), await boxOf(page, '[data-exam="his-2"]:visible')];
  expect(details.y - (exam.y + exam.height)).toBeLessThan(60);
});

test("cards show every problem, and add up to the summary table", async ({ page }) => {
  await expect(card(page, "his-2")).toContainText("2 no scribe");
  await expect(card(page, "his-2")).toContainText("3 waiting");
  await page.getByRole("button", { name: "Check timetable" }).click();
  const texts = await page.locator("[data-exam]:visible").allInnerTexts();
  const total = (word: string) =>
    texts.reduce((sum, text) => sum + Number(text.match(new RegExp(`(\\d+) ${word}`))?.[1] ?? 0), 0);
  const now = page.getByRole("region", { name: /Smallest fix/ }).getByRole("row", { name: /^Now/ }).getByRole("cell");
  await expect(now.nth(0)).toHaveText(String(total("no scribe")));
  await expect(now.nth(1)).toHaveText(String(total("waiting")));
});

test("a scribe who covers one student is not also named for another", async ({ page }) => {
  await card(page, "his-2").click();
  const students = await page.getByRole("region", { name: "World History" }).getByRole("listitem").allInnerTexts();
  const names = students.map((text) => text.match(/(?:with|if) (\w+)/)![1]);
  expect(names.length).toBe(4);
  expect(new Set(names).size).toBe(names.length);
});

for (const [name, width, height] of [["laptop", 1366, 768], ["small laptop", 1100, 650], ["phone", 360, 740]] as const) {
  test(`the agent's steps are visible without scrolling: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await withAgent(page);
    await page.getByRole("button", { name: "Check timetable" }).click();
    await expect(page.getByRole("heading", { name: /The agent suggests/ })).toBeVisible();
    await expect(page.getByRole("group", { name: "Agent steps" })).toBeInViewport({ ratio: 0.95 });
    await expect(page.getByText("Sent you a plan to approve.")).toBeInViewport();
    await page.screenshot({ path: `.cache/shots/agent-${name.replace(" ", "-")}.png` });
    await expectNoSeriousProblems(page);
    expect(await noSidewaysScroll(page)).toBe(true);
  });
}

test("the agent asks, saves replies and proposes, and a rejection makes it plan again", async ({ page }) => {
  const requests = await withAgent(page);
  await page.getByRole("button", { name: "Check timetable" }).click();
  const proposal = page.getByRole("region", { name: /The agent suggests/ });
  await expect(proposal).toContainText("Planned by the AI agent. Counts checked by plain code.");
  await expect(page.getByText(/^Asked /).first()).toBeAttached();
  await expect(page.getByText("Simulated messages. No real person is contacted.")).toBeVisible();
  const first = await proposal.getByRole("list").textContent();

  await page.getByRole("button", { name: "Reject with a reason" }).click();
  await page.getByLabel("Why does this not work?").fill("The hall is closed that day.");
  await page.getByRole("button", { name: "Send to the agent" }).click();
  await expect(proposal.getByRole("list")).not.toHaveText(first!);
  expect(requests[1].trigger).toBe("proposal_rejected");
  expect(requests[1].rejected[0].reason).toBe("The hall is closed that day.");

  await page.getByRole("button", { name: "Approve this change" }).click();
  await expect(statusLine(page)).not.toHaveText(start);
});

test("says when the AI is unavailable, and the rule-based planner finishes", async ({ page }) => {
  await page.getByRole("button", { name: "Check timetable" }).click();
  await expect(page.getByText(/The AI is unavailable right now. The rule-based planner took over/)).toBeAttached();
  await expect(page.getByText("The AI stopped. The rule-based planner took over.", { exact: true })).toBeInViewport();
  await expect(page.getByText("The AI stopped, so the rule-based planner made this plan.")).toBeVisible();
  await expect(page.getByText(/^Saved: /).first()).toBeAttached();
});

for (const [name, recovers] of [["continues with the AI", true], ["finishes with the rules", false]] as const) {
  test(`a connection that breaks after the replies ${name}, and loses nothing`, async ({ page }) => {
    const requests: AgentRequest[] = [];
    await page.route("**/api/agent", async (route) => {
      const request = route.request().postDataJSON() as AgentRequest;
      requests.push(request);
      const again = requests.length > 1;
      if (again && !recovers) return route.abort("connectionreset");
      const events: AgentEvent[] = [];
      const steps = again ? goodRun.slice(2) : goodRun;
      await runAgent(request, { models: ["gemini-test"], callModel: fakeModel(steps).callModel, emit: (e) => events.push(e) });
      const cut = events.findIndex((e) => e.type === "state_patch");
      await route.fulfill({ contentType: "application/x-ndjson", body: ndjson(again ? events : events.slice(0, cut)) });
    });
    await page.getByRole("button", { name: "Check timetable" }).click();
    await expect(page.getByRole("heading", { name: recovers ? /The agent suggests/ : /Smallest fix/ })).toBeVisible();
    await expect(page.getByText("The connection was lost. Continuing from the last step.")).toBeAttached();
    expect(requests).toHaveLength(2);
    const replies = requests[1].inbox.filter((m) => m.from === "scribe");
    expect(replies.length).toBeGreaterThan(0);
    expect(requests[1].messagesSent).toBe(replies.length);
    for (const { text } of replies) await expect(page.getByText(text).first()).toBeAttached();
    await expect(page.getByText(/^Saved: /).first()).toBeAttached();
  });
}

test("a visitor replies as a scribe, and the agent reads it and plans again", async ({ page }) => {
  await page.getByRole("button", { name: "Check timetable" }).click();
  const panel = page.getByRole("region", { name: "Reply as a scribe" });
  const asked = after.inbox.find((m) => m.from === "coordinator")!;
  await panel.getByRole("combobox").selectOption(`${asked.scribeId}#${asked.slotKey}`);
  await expect(panel).toContainText(asked.text);
  await panel.getByRole("button", { name: "I'm busy that day, maybe Wednesday?" }).click();
  await panel.getByRole("button", { name: "Send reply" }).click();
  const steps = page.getByRole("group", { name: "Agent steps" });
  await expect(steps).toContainText("I'm busy that day, maybe Wednesday?");
  await expect(steps).toBeInViewport({ ratio: 0.95 });
  await expect(page.locator("#proposal-title")).toBeVisible();
  await expectNoSeriousProblems(page);
  await page.screenshot({ path: ".cache/shots/reply.png", fullPage: true });
});

test("a scribe who drops out changes the timetable's status, and the agent plans again", async ({ page }) => {
  await page.getByRole("button", { name: "Check timetable" }).click();
  await page.getByRole("button", { name: "Approve this change" }).click();
  await expect(statusLine(page)).toHaveText(fixed);
  const panel = page.getByRole("region", { name: "Reply as a scribe" });
  const choice = panel.getByRole("combobox");
  const covering = choice.locator('optgroup[label="Already covering an exam"] option').first();
  const name = (await covering.textContent())!.split(",")[0];
  await choice.selectOption(await covering.getAttribute("value"));
  await expect(panel).toContainText(`${name} is writing for`);
  await panel.getByRole("button", { name: "Sorry, I can't come." }).click();
  await panel.getByRole("button", { name: "Send reply" }).click();
  await expect(page.getByText(new RegExp(`^Saved: ${name} is busy`))).toBeAttached();
  await expect(page.locator("#proposal-title")).toBeVisible();
});

test("plays a recorded run and says that it is not live", async ({ page }) => {
  test.setTimeout(45_000);
  let calls = 0;
  page.on("request", (r) => void (calls += r.url().includes("/api/agent") ? 1 : 0));
  await page.getByRole("button", { name: /Play a recorded run/ }).click();
  await expect(page.getByRole("heading", { name: "Recorded run, not live" })).toBeInViewport();
  await expect(page.getByText("From a recorded Gemini run. Counts checked by plain code.")).toBeVisible({ timeout: 30_000 });
  await expectNoSeriousProblems(page);
  expect(calls).toBe(0);
  await page.getByRole("button", { name: "Approve this change" }).click();
  await expect(statusLine(page)).not.toHaveText(start);
});

test("shows a different option before approval", async ({ page }) => {
  await page.getByRole("button", { name: "Check timetable" }).click();
  const moves = page.getByRole("region", { name: /Smallest fix/ }).getByRole("list");
  const first = await moves.textContent();
  await page.getByRole("button", { name: /Show another option/ }).click();
  await expect(moves).not.toHaveText(first!);
});

test("the list view shows the same exams", async ({ page }) => {
  const subjects = async () => (await page.locator("[data-exam]:visible").allTextContents()).sort();
  const calendar = await subjects();
  expect(calendar).toHaveLength(12);
  await page.getByRole("button", { name: "Show as a list" }).click();
  expect(await subjects()).toEqual(calendar);
});

test("What if shows the effect, refuses a broken rule, and saves on approval", async ({ page }) => {
  const effect = engine.testChange([{ examId: "com-2", toDate: "2027-02-08", toSlot: "PM" }]).plan.after;
  const target = page.getByRole("combobox", { name: /What if/ });
  const approve = page.getByRole("button", { name: "Approve this date" });
  await target.selectOption("2027-02-04|AM");
  await expect(page.getByText(/Not possible/)).toBeVisible();
  await expect(approve).toHaveCount(0);

  await target.selectOption("2027-02-08|PM");
  await expect(page.getByRole("row", { name: /If it moves/ })).toContainText(String(effect.noScribe));
  await expect(statusLine(page)).toHaveText(start);
  await approve.click();
  await expect(statusLine(page)).toHaveText(statusSentence(effect));
});

test("damaged saved data falls back to the demo", async ({ page }) => {
  await page.evaluate(() => localStorage.setItem("scribefirst:state:v1", '{"exams":[]}'));
  await page.reload();
  await expect(statusLine(page)).toHaveText(start);
});

for (const [name, width, height] of [
  ["desktop", 1366, 900],
  ["phone", 360, 740],
] as const) {
  test(`has no serious accessibility problems or sideways scrolling: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expectNoSeriousProblems(page);
    expect(await noSidewaysScroll(page)).toBe(true);
    await page.screenshot({ path: `.cache/shots/${name}-start.png`, fullPage: true });

    await page.getByRole("button", { name: "Check timetable" }).click();
    await expect(page.getByRole("heading", { name: /Smallest fix/ })).toBeVisible();
    await expectNoSeriousProblems(page);
    expect(await noSidewaysScroll(page)).toBe(true);
    await page.screenshot({ path: `.cache/shots/${name}-open.png`, fullPage: true });

    await page.getByRole("button", { name: "Approve this change" }).click();
    await expect(statusLine(page)).toHaveText(fixed);
    await expectNoSeriousProblems(page);
    await page.screenshot({ path: `.cache/shots/${name}-approved.png`, fullPage: true });
  });
}

test("a button near the top jumps to the reply box after a check, by mouse and keyboard", async ({ page }) => {
  for (const [width, height] of [[1366, 768], [360, 740]]) {
    await page.setViewportSize({ width, height });
    const jump = page.getByRole("button", { name: "Reply as a scribe" });
    await expect(jump).toHaveCount(0);
    await page.getByRole("button", { name: "Check timetable" }).click();
    await page.evaluate(() => scrollTo(0, 0));
    await expect(jump).toBeEnabled();
    await expect(jump).toBeInViewport();
    await jump.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#reply-title")).toBeFocused();
    await expect(page.locator("#reply-title")).toBeInViewport();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("combobox", { name: "You are" })).toBeFocused();
    await page.getByRole("button", { name: "Reset demo" }).click();
  }
});

/** Controls smaller than 44px, and text smaller than 16px. */
const tooSmall = (page: Page) =>
  page.evaluate(() => {
    const seen = (e: Element) => e.checkVisibility() && !e.closest(".sr-only") && e.getBoundingClientRect().width > 1;
    const controls = [...document.querySelectorAll("button, a, select, textarea, summary")].filter(seen);
    const texts = [...document.querySelectorAll("body *")].filter(
      (e) => seen(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()),
    );
    const name = (e: Element) => `${e.tagName} ${e.textContent!.trim().slice(0, 40)}`;
    return [
      ...controls.filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => `short: ${name(e)}`),
      ...texts.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => `small text: ${name(e)}`),
    ];
  });

// 640px is what a 1280px laptop shows at 200% zoom.
for (const [name, width, height] of [["phone", 360, 740], ["200% zoom", 640, 384], ["laptop", 1280, 768]] as const) {
  test(`touch targets, text size and width are right everywhere: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.getByRole("button", { name: "Check timetable" }).click();
    await expect(page.locator("#proposal-title")).toBeVisible();
    await page.getByRole("button", { name: "Reject with a reason" }).click();
    await page.getByText("Rules used").click();
    expect(await tooSmall(page)).toEqual([]);
    expect(await noSidewaysScroll(page)).toBe(true);
    await expectNoSeriousProblems(page);

    await page.goto("/results");
    await expect(page.getByRole("row")).toHaveCount(4 + 51);
    expect(await tooSmall(page)).toEqual([]);
    expect(await noSidewaysScroll(page)).toBe(true);
    await expectNoSeriousProblems(page);
    await page.screenshot({ path: `.cache/shots/results-${width}.png` });
  });
}

test("the whole flow works with the keyboard alone, starting from the skip link", async ({ page }) => {
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to the timetable" })).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Check timetable" })).toBeFocused();
  await page.keyboard.press("Enter");
  const approve = page.getByRole("button", { name: "Approve this change" });
  await expect(approve).toBeVisible();
  for (let i = 0; i < 40 && !(await approve.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press("Tab");
  await expect(approve).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(statusLine(page)).toHaveText(fixed);
  await expect(statusLine(page)).toBeFocused();
});

test("phones get a button to the plan, and the page does not scroll by itself", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const see = page.getByRole("button", { name: "See the plan" });
  let finish = () => {};
  const held = new Promise<void>((resolve) => (finish = resolve));
  await page.route("**/api/agent", async (route) => {
    const events: AgentEvent[] = [];
    await runAgent(route.request().postDataJSON() as AgentRequest, { models: ["gemini-test"], callModel: fakeModel(goodRun).callModel, emit: (e) => events.push(e) });
    await held;
    await route.fulfill({ contentType: "application/x-ndjson", body: ndjson(events) });
  });
  await page.getByRole("button", { name: "Check timetable" }).click();
  await expect(page.getByText("Working…")).toBeVisible();
  await expect(see).toHaveCount(0);
  await page.waitForTimeout(300);
  const before = await page.evaluate(() => scrollY);
  finish();
  await expect(see).toBeInViewport({ ratio: 1 });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => scrollY)).toBe(before);
  await page.screenshot({ path: ".cache/shots/phone-plan-ready.png" });

  await see.click();
  await expect(page.locator("#proposal-title")).toBeFocused();
  await expect(page.locator("#proposal-title")).toBeInViewport();
  await expect(page.getByRole("button", { name: "Approve this change" })).toBeInViewport();
  await page.screenshot({ path: ".cache/shots/phone-plan-jump.png" });
  await expectNoSeriousProblems(page);

  await page.setViewportSize({ width: 1366, height: 768 });
  await expect(see).toHaveCount(0);
});

test("the reply box starts on a scribe who said yes, and their \"no\" makes the agent plan again", async ({ page }) => {
  await page.getByRole("button", { name: "Check timetable" }).click();
  await page.getByRole("button", { name: "Approve this change" }).click();
  await expect(statusLine(page)).toHaveText(fixed);
  const role = firstRole({ ...after.state, exams: applyMoves(after.state.exams, best.moves) }, after.inbox, [])!;
  const panel = page.getByRole("region", { name: "Reply as a scribe" });
  const choice = panel.getByRole("combobox");
  await expect(choice).toHaveValue(`${role.scribeId}#${role.slotKey}`);
  await panel.getByRole("button", { name: "Sorry, I can't come." }).click();
  await panel.getByRole("button", { name: "Send reply" }).click();
  const name = after.state.scribes.find((s) => s.id === role.scribeId)!.name;
  const steps = page.getByRole("group", { name: "Agent steps" });
  await expect(steps).toContainText(`Saved: ${name} is busy`);
  await expect(steps).toContainText(/Asked \w+ about/);
  await expect(page.locator("#proposal-title")).toBeVisible();
  await expect(choice).toHaveValue(`${role.scribeId}#${role.slotKey}`);
});
