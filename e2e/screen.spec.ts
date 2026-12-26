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

test("on a phone, leads back from the details to the exam", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await card(page, "his-2").click();
  await expect(page.locator("#details-title")).toBeFocused();
  await page.getByRole("button", { name: "Back to timetable" }).click();
  await expect(card(page, "his-2")).toBeFocused();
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
