import {
  effectiveAvailability,
  schoolEventKeys,
  slotKey,
  type Scribe,
  type Slot,
  type SlotKey,
  type TimetableState,
} from "../engine";
import { createRandom } from "../random";
import { isOpenDate, WEEKDAY_NAMES, weekdayDate } from "./replies";

/**
 * Stand-ins for real scribes. Each has a hidden true availability, fixed by the
 * scribe and the session, so the same question always gets the same answer.
 * The agent never sees this file's decisions, only the reply text.
 */

type Voice = "English" | "Hinglish" | "Hindi";

const HINDI_DAYS = ["सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"];

const LINES: Record<Voice, { yes: string[]; no: string[]; unclear: string[]; other: string[] }> = {
  English: {
    yes: ["Yes, I am free then.", "Sure, I can come."],
    no: ["Sorry, I am busy that day.", "I can't come, I have tuition then."],
    unclear: ["Maybe after 2?", "Not sure yet, let me check with my mother."],
    other: ["I'm busy that day, but I am free on {day}."],
  },
  Hinglish: {
    yes: ["Haan, main free hoon.", "Theek hai, main aa sakti hoon."],
    no: ["Us din nahi ho payega, tuition hai.", "Sorry, us din main busy hoon."],
    unclear: ["Shayad aa jaun, pakka nahi pata.", "Shayad, ghar pe puchna padega."],
    other: ["Us din mera school exam hai, {day} chalega."],
  },
  Hindi: {
    yes: ["हाँ, मैं आ सकती हूँ।", "हाँ, मैं उस समय खाली हूँ।"],
    no: ["माफ़ कीजिए, मैं उस दिन व्यस्त हूँ।", "मैं उस दिन नहीं आ पाऊँगी।"],
    unclear: ["शायद आ जाऊँ, अभी पक्का नहीं है।"],
    other: ["उस दिन मैं व्यस्त हूँ, {day} चलेगा।"],
  },
};

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The hidden truth. */
export const trulyFree = (scribeId: string, key: SlotKey): boolean => createRandom(hash(`${scribeId}|${key}`)).next() < 0.65;

function voiceOf(scribe: Scribe): Voice {
  if (!scribe.languages.includes("Hindi")) return "English";
  return (["English", "Hinglish", "Hindi"] as const)[hash(scribe.id) % 3];
}

/** Another day of the same week when this scribe really is free, if nothing on record says otherwise. */
function otherDay(state: TimetableState, scribe: Scribe, date: string, slot: Slot): number {
  const events = schoolEventKeys(state);
  return WEEKDAY_NAMES.findIndex((weekday) => {
    const other = weekdayDate(weekday, date);
    const key = slotKey(other, slot);
    return (
      other !== date &&
      isOpenDate(other, state.settings) &&
      effectiveAvailability(scribe, key, events).status === "unknown" &&
      trulyFree(scribe.id, key)
    );
  });
}

export function simulateReply(
  state: TimetableState,
  scribe: Scribe,
  date: string,
  slot: Slot,
  isFollowUp: boolean,
): string {
  const key = slotKey(date, slot);
  const voice = voiceOf(scribe);
  const lines = LINES[voice];
  const random = createRandom(hash(`${scribe.id}|${key}|words`));
  const style = random.next();
  if (!isFollowUp && style < 0.3) return random.pick(lines.unclear);
  if (trulyFree(scribe.id, key)) return random.pick(lines.yes);
  const other = style < 0.7 ? otherDay(state, scribe, date, slot) : -1;
  if (other === -1) return random.pick(lines.no);
  return random.pick(lines.other).replace("{day}", voice === "Hindi" ? HINDI_DAYS[other] : WEEKDAY_NAMES[other]);
}
