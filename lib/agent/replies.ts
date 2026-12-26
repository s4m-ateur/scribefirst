import { datesInRange, dayNumber, fromDayNumber, isSunday, type Settings } from "../engine";

/** Reading a scribe's words with plain code. The model suggests, this file checks. */

const WEEKDAYS: { day: number; words: string[] }[] = [
  { day: 1, words: ["monday", "mon", "somvaar", "somvar", "सोमवार"] },
  { day: 2, words: ["tuesday", "tue", "tues", "mangalvaar", "mangalvar", "मंगलवार"] },
  { day: 3, words: ["wednesday", "wed", "budhvaar", "budhvar", "बुधवार"] },
  { day: 4, words: ["thursday", "thu", "thurs", "guruvaar", "guruvar", "गुरुवार"] },
  { day: 5, words: ["friday", "fri", "shukravaar", "shukravar", "शुक्रवार"] },
  { day: 6, words: ["saturday", "sat", "shanivaar", "shanivar", "शनिवार"] },
];

export const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export type Weekday = (typeof WEEKDAY_NAMES)[number];

const HEDGES =
  /\?|\b(maybe|may be|perhaps|possibly|probably|might|not sure|unsure|depends|let me check|will check|will see|shayad|pata nahi|dekhta|dekhti|dekhna)\b|शायद|पता नहीं|देखता|देखती/iu;
const NO_WORDS =
  /\b(busy|can't|cannot|can not|won't|not free|not available|unavailable|sorry|exam|exams|nahi|nahin|no|tuition)\b|नहीं|व्यस्त|परीक्षा/iu;
const YES_WORDS =
  /\b(yes|yeah|sure|free|available|can come|can do|i can|okay|ok|works|haan|han|chalega|chalegi|aa sakta|aa sakti|theek)\b|हाँ|हां|खाली|आ सकता|आ सकती|चलेगा|ठीक/iu;

const tidy = (text: string) => text.normalize("NFC").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();

const wordsOf = (text: string) => tidy(text).split(/[^\p{L}\p{M}']+/u);

/** The whole clauses that a quote touches, with their punctuation. Null if the quote is not in the reply. */
function clausesAround(reply: string, quote: string): string | null {
  const text = tidy(reply);
  const wanted = tidy(quote);
  if (wanted.length < 2) return null;
  const at = text.indexOf(wanted);
  if (at === -1) return null;
  let start = 0;
  let found = "";
  for (const clause of text.match(/[^,.;!?।]+[,.;!?।]*|[,.;!?।]+/gu) ?? []) {
    const end = start + clause.length;
    if (start < at + wanted.length && end > at) found += clause;
    start = end;
  }
  return found;
}

export type QuoteProblem = "not_in_reply" | "unclear" | "contradicts";

/** Checks that a quote is the scribe's own words, is not a "maybe", and does not say the opposite. */
export function checkQuote(reply: string, quote: string, status: "free" | "busy"): QuoteProblem | null {
  const clauses = clausesAround(reply, quote);
  if (clauses === null) return "not_in_reply";
  if (HEDGES.test(clauses)) return "unclear";
  const no = NO_WORDS.test(clauses);
  const yes = YES_WORDS.test(clauses);
  if (status === "free" && no) return "contradicts";
  if (status === "free" && !yes) return "unclear";
  if (status === "busy" && !no) return yes ? "contradicts" : "unclear";
  return null;
}

export const mentionsWeekday = (text: string, weekday: Weekday): boolean => {
  const { words } = WEEKDAYS[WEEKDAY_NAMES.indexOf(weekday)];
  return wordsOf(text).some((word) => words.includes(word));
};

/** A weekday means the one in the same Monday-to-Saturday week as the exam being discussed. */
export function weekdayDate(weekday: Weekday, discussedDate: string): string {
  const day = dayNumber(discussedDate);
  const sinceMonday = (new Date(`${discussedDate}T00:00:00Z`).getUTCDay() + 6) % 7;
  return fromDayNumber(day - sinceMonday + WEEKDAY_NAMES.indexOf(weekday));
}

export const isOpenDate = (date: string, settings: Settings): boolean =>
  datesInRange(settings.windowStart, settings.windowEnd).includes(date) &&
  !isSunday(date) &&
  !settings.holidays.includes(date);
