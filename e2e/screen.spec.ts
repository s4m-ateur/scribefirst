import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createEngine } from "../lib/engine";
import { statusSentence } from "../lib/format";
import { createScenario } from "../lib/scenario";

const engine = createEngine(createScenario());
const best = engine.findSmallestFix().plans[0];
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

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("checks, proposes, and changes the timetable only after approval", async ({ page }) => {
  await expect(statusLine(page)).toHaveText(start);
  await page.getByRole("button", { name: "Check timetable" }).click();
  await expect(page.getByRole("heading", { name: /Suggested change/ })).toBeVisible();
  await expect(statusLine(page)).toHaveText(start);

  await page.getByRole("button", { name: "Approve plan 1" }).click();
  await expect(statusLine(page)).toHaveText(fixed);
  await expect(statusLine(page)).toBeFocused();
  await expect(page.getByRole("heading", { name: /Suggested change/ })).toBeHidden();
  for (const move of best.moves) await expect(card(page, move.examId)).toContainText("Moved from");

  await page.reload();
  await expect(statusLine(page)).toHaveText(fixed);
  await page.getByRole("button", { name: "Reset demo" }).click();
  await expect(statusLine(page)).toHaveText(start);
});

test("shows why a student has no scribe, by keyboard", async ({ page }) => {
  await card(page, "com-2").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Business Law" })).toBeFocused();
  await expect(page.getByText(/school exam/).first()).toBeVisible();
  await page.getByRole("button", { name: "Close details" }).press("Enter");
  await expect(card(page, "com-2")).toBeFocused();
});

test("What if shows the effect, refuses a broken rule, and saves on approval", async ({ page }) => {
  const effect = engine.testChange([{ examId: "com-2", toDate: "2027-02-08", toSlot: "PM" }]).plan.after;
  await page.getByRole("combobox", { name: "Exam", exact: true }).selectOption("com-2");
  await page.getByRole("combobox", { name: "New date" }).selectOption("2027-02-04");
  await expect(page.getByText("This change is not possible.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve this change" })).toHaveCount(0);

  await page.getByRole("combobox", { name: "New date" }).selectOption("2027-02-08");
  await page.getByRole("combobox", { name: "Session" }).selectOption("PM");
  await expect(page.getByText(`${statusSentence(effect)}.`)).toBeVisible();
  await expect(statusLine(page)).toHaveText(start);
  await page.getByRole("button", { name: "Approve this change" }).click();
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
    await page.screenshot({ path: `.cache/shots/${name}-start.png` });

    await page.getByRole("button", { name: "Check timetable" }).click();
    await expect(page.getByRole("heading", { name: /Suggested change/ })).toBeVisible();
    await card(page, "com-2").click();
    await expectNoSeriousProblems(page);
    expect(await noSidewaysScroll(page)).toBe(true);
    await page.screenshot({ path: `.cache/shots/${name}-open.png`, fullPage: true });

    await page.getByRole("button", { name: "Approve plan 1" }).click();
    await expect(statusLine(page)).toHaveText(fixed);
    await expectNoSeriousProblems(page);
    await page.screenshot({ path: `.cache/shots/${name}-approved.png`, fullPage: true });
  });
}
